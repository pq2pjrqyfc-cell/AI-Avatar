/**
 * Animation Engine (spec §13) + Facial Expression Engine (§8.4) runtime.
 *
 * Layers, evaluated every frame in this order:
 *  1. Body clips (Meshy library) through an AnimationMixer state machine
 *     with cross-fades: idle ↔ walk ↔ stand_to_sit → sit_idle → sit_to_stand,
 *     talk gestures, wave, confused.
 *  2. Locomotion: root follows a nav-mesh path at the clip's measured speed
 *     (no foot sliding), with smooth turning.
 *  3. Look-at: neck/head rotate towards the camera or a target (clamped).
 *  4. Face: blink, expression and viseme morphs on the procedural face rig.
 *  5. Body shape: bone scales re-applied after the mixer.
 */
import * as THREE from 'three';
import type { Vec2 } from '../world/navigation';
import { applyBody, type BodyRig } from '../character/bodyRig';
import type { FaceRig, DynamicTarget } from '../character/faceRig';
import type { BodyShape, BodyParam } from '../customization/types';
import { sampleTimeline } from '../lipsync/visemes';
import type { SpeakHandle } from '../voice/tts';

export type Expression = 'neutral' | 'joy' | 'smile' | 'laugh' | 'surprise' | 'concern' | 'thoughtful' | 'interest' | 'confusion' | 'serious' | 'relaxed';

const EXPRESSIONS: Record<Expression, Partial<Record<DynamicTarget, number>> & { tilt?: number }> = {
  neutral: {},
  relaxed: { smile: 0.15 },
  smile: { smile: 0.6 },
  joy: { smile: 0.85, browUp: 0.3 },
  laugh: { smile: 1, browUp: 0.35, jawOpen: 0.25 },
  surprise: { browUp: 1, jawOpen: 0.35, mouthRound: 0.3 },
  concern: { browDown: 0.5, browUp: 0.25, smile: -0.1 },
  thoughtful: { browDown: 0.35, mouthRound: 0.1, tilt: 0.08 },
  interest: { browUp: 0.4, smile: 0.25, tilt: 0.12 },
  confusion: { browDown: 0.55, mouthRound: 0.2, tilt: -0.15 },
  serious: { browDown: 0.3 },
};

type State = 'idle' | 'walking' | 'sitting-down' | 'seated' | 'standing-up';

export interface SitTarget { approach: Vec2; position: Vec2; facing: number }

export interface ControllerSnapshot { x: number; z: number; heading: number; state: string; path: Vec2[]; pendingSit?: SitTarget; at: number }

export interface ControllerOptions {
  onStateChange?(s: State): void;
  onArrive?(): void;
}

export class CharacterController {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  state: State = 'idle';
  private path: Vec2[] = [];
  private pendingSit?: SitTarget;
  private walkSpeed = 1.1;
  private heading = 0;
  private targetHeading?: number;
  lookTarget = new THREE.Vector3(0, 1.5, 3);
  lookWeight = 1;
  private headFwdLocal?: THREE.Vector3;
  private neckFwdLocal?: THREE.Vector3;
  private head?: THREE.Bone;
  private neck?: THREE.Bone;
  private expression: Expression = 'relaxed';
  private exprWeights: Partial<Record<DynamicTarget, number>> = {};
  private blinkT = 2;
  private blinkPhase = -1;
  speech?: SpeakHandle;
  private gestureCooldown = 0;
  gestureAmount = 0.5;
  smileBias = 0.3;
  body?: { shape: BodyShape; locks: BodyParam[] };

  constructor(
    readonly root: THREE.Object3D,
    readonly mesh: THREE.SkinnedMesh,
    clips: Record<string, THREE.AnimationClip>,
    readonly faceRig: FaceRig | null,
    readonly bodyRig: BodyRig | null,
    private opts: ControllerOptions = {},
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const [name, clip] of Object.entries(clips)) {
      const mode: RootMode = name === 'stand_to_sit' ? 'end' : name === 'sit_to_stand' ? 'start' : 'loop';
      const prepared = prepareClip(clip, name, mode);
      if (name === 'walk') this.walkSpeed = walkSpeedFromClip(clip);
      const a = this.mixer.clipAction(prepared);
      if (['stand_to_sit', 'sit_to_stand', 'wave', 'confused', 'turn_left', 'stretch', 'look_around'].includes(name)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      this.actions.set(name, a);
    }
    this.mixer.addEventListener('finished', (e) => this.onFinished((e as unknown as { action: THREE.AnimationAction }).action));
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone && o.name === 'Head') this.head = o as THREE.Bone;
      if ((o as THREE.Bone).isBone && o.name === 'neck') this.neck = o as THREE.Bone;
    });
    this.heading = root.rotation.y;
    this.calibrateLook();
    this.play('idle', 0);
  }

  private calibrateLook() {
    this.root.updateMatrixWorld(true);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
    const loc = (b?: THREE.Bone) => {
      if (!b) return undefined;
      const q = b.getWorldQuaternion(new THREE.Quaternion()).invert();
      return fwd.clone().applyQuaternion(q).normalize();
    };
    this.headFwdLocal = loc(this.head);
    this.neckFwdLocal = loc(this.neck);
  }

  has(name: string) {
    return this.actions.has(name);
  }

  play(name: string, fade = 0.35) {
    const next = this.actions.get(name) ?? this.actions.get('idle');
    if (!next || next === this.current) return;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (this.current) this.current.fadeOut(fade);
    this.current = next;
  }

  private setState(s: State) {
    this.state = s;
    this.opts.onStateChange?.(s);
  }

  /** State to carry over when the 3D model is rebuilt (quality or look change). */
  snapshot(): ControllerSnapshot {
    return { x: this.root.position.x, z: this.root.position.z, heading: this.heading, state: this.state, path: [...this.path], pendingSit: this.pendingSit, at: performance.now() };
  }

  /** Continue from a snapshot taken on the previous controller. */
  restore(s: ControllerSnapshot) {
    this.root.position.x = s.x;
    this.root.position.z = s.z;
    this.heading = s.heading;
    this.root.rotation.y = s.heading;
    if (s.state === 'seated' || s.state === 'sitting-down') {
      this.setState('seated');
      this.play('sit_idle', 0.01);
    } else if (s.state === 'walking' && s.path.length) {
      this.walkPath([{ x: s.x, z: s.z }, ...s.path], s.pendingSit);
    } else if (s.pendingSit && s.state === 'walking') {
      this.walkPath([{ x: s.x, z: s.z }], s.pendingSit);
    }
  }

  /** Walk along a path (world XZ). */
  walkPath(path: Vec2[], sit?: SitTarget) {
    if (this.state === 'seated' || this.state === 'sitting-down') {
      this.standUp(() => this.walkPath(path, sit));
      return;
    }
    this.path = path.slice(1);
    this.pendingSit = sit;
    if (!this.path.length) { this.arrive(); return; }
    this.setState('walking');
    this.play('walk', 0.3);
  }

  stop() {
    this.path = [];
    this.pendingSit = undefined;
    if (this.state === 'walking') { this.setState('idle'); this.play('idle', 0.4); }
  }

  /** Meters per hips-local unit (Meshy armatures are in centimetres). */
  private hipsUnit(): number {
    const hips = this.findBone('Hips');
    const p = hips?.parent;
    return p ? p.getWorldScale(new THREE.Vector3()).x / this.root.scale.x : 0.01;
  }

  private findBone(name: string): THREE.Bone | undefined {
    let b: THREE.Bone | undefined;
    this.root.traverse((o) => { if (!b && (o as THREE.Bone).isBone && o.name === name) b = o as THREE.Bone; });
    return b;
  }

  private rootInfo(name: string): RootInfo | undefined {
    return this.actions.get(name)?.getClip().userData?.root as RootInfo | undefined;
  }

  /**
   * Where the character must stand (and face) so that the stand-to-sit clip
   * ends exactly on the seat anchor.
   */
  sitApproach(seat: { position: Vec2; facing: number }): { point: Vec2; facing: number } {
    const info = this.rootInfo('stand_to_sit');
    if (!info) return { point: seat.position, facing: seat.facing };
    const k = this.hipsUnit() * this.root.scale.x;
    const [dx, dz] = info.startOffset;
    const c = Math.cos(seat.facing), s = Math.sin(seat.facing);
    return {
      point: { x: seat.position.x + (dx * c + dz * s) * k, z: seat.position.z + (-dx * s + dz * c) * k },
      facing: seat.facing + info.startYaw,
    };
  }

  sitDown(t: SitTarget) {
    this.heading = t.facing;
    this.targetHeading = undefined;
    this.root.rotation.y = t.facing;
    this.root.position.x = t.position.x;
    this.root.position.z = t.position.z;
    this.setState('sitting-down');
    this.play('stand_to_sit', 0.2);
  }

  private afterStand?: () => void;
  standUp(then?: () => void) {
    if (this.state !== 'seated' && this.state !== 'sitting-down') { then?.(); return; }
    this.afterStand = then;
    this.setState('standing-up');
    this.play('sit_to_stand', 0.25);
  }

  private afterTurn?: () => void;
  /** Turn in place (with a short stepping walk cycle) then continue. */
  turnThen(yaw: number, then: () => void) {
    if (Math.abs(angleDiff(this.heading, yaw)) < 0.05) { then(); return; }
    this.setState('idle');
    this.play('idle', 0.3);
    this.targetHeading = yaw;
    this.afterTurn = then;
  }

  faceTowards(p: Vec2) {
    this.targetHeading = Math.atan2(p.x - this.root.position.x, p.z - this.root.position.z);
  }

  gesture(name: 'wave' | 'confused') {
    if (this.state !== 'idle') return;
    this.play(name, 0.25);
  }

  setExpression(e: Expression) {
    this.expression = e;
  }

  private onFinished(a: THREE.AnimationAction) {
    const name = a.getClip().name;
    if (name === 'stand_to_sit') { this.setState('seated'); this.play('sit_idle', 0.4); }
    else if (name === 'sit_to_stand') {
      // Move the root to where the clip's hips ended so idle continues in place.
      const info = this.rootInfo('sit_to_stand');
      if (info) {
        const k = this.hipsUnit() * this.root.scale.x;
        const [dx, dz] = info.endOffset;
        const c = Math.cos(this.heading), s = Math.sin(this.heading);
        this.root.position.x += (dx * c + dz * s) * k;
        this.root.position.z += (-dx * s + dz * c) * k;
        this.heading += info.endYaw;
        this.root.rotation.y = this.heading;
      }
      this.setState('idle');
      this.play('idle', 0.3);
      const t = this.afterStand; this.afterStand = undefined; t?.();
    } else if (this.state === 'idle') this.play('idle', 0.4);
  }

  private arrive() {
    const sit = this.pendingSit;
    this.pendingSit = undefined;
    if (sit) {
      const a = this.sitApproach(sit);
      this.turnThen(a.facing, () => this.sitDown(sit));
      return;
    }
    else { this.setState('idle'); this.play('idle', 0.4); }
    this.opts.onArrive?.();
  }

  update(dt: number, camera?: THREE.Camera) {
    dt = Math.min(dt, 0.1);
    // Talking gestures while idle and speaking.
    if (this.state === 'idle') {
      const speaking = !!this.speech && this.speech.position() < this.speech.timeline.duration - 0.2;
      this.gestureCooldown -= dt;
      const cur = this.current?.getClip().name;
      if (speaking && this.gestureCooldown <= 0 && (cur === 'idle' || cur === 'idle_alt') && Math.random() < this.gestureAmount) {
        this.play(Math.random() < 0.5 ? 'talk_open' : 'talk_right', 0.5);
        this.gestureCooldown = 4 + Math.random() * 3;
      } else if (!speaking && (cur === 'talk_open' || cur === 'talk_right')) {
        this.play('idle', 0.6);
      } else if (speaking && this.gestureCooldown <= 0) {
        this.gestureCooldown = 3;
      }
    }

    this.mixer.update(dt);
    this.updateLocomotion(dt);
    if (this.bodyRig && this.body) applyBody(this.bodyRig, this.body.shape, this.body.locks);
    this.root.updateMatrixWorld(true);
    if (camera && this.state !== 'walking') this.lookTarget.lerp(camera.getWorldPosition(new THREE.Vector3()), Math.min(1, dt * 4));
    this.updateLook(dt);
    this.updateFace(dt);
  }

  private updateLocomotion(dt: number) {
    if (this.state === 'walking' && this.path.length) {
      const target = this.path[0];
      const dx = target.x - this.root.position.x, dz = target.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      this.heading = turnTowards(this.heading, want, dt * 5);
      const facingError = Math.abs(angleDiff(this.heading, want));
      const speed = this.walkSpeed * (facingError > 1.2 ? 0.25 : 1);
      const step = Math.min(dist, speed * dt);
      if (dist > 1e-4) {
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;
      }
      if (dist - step < 0.05) {
        this.path.shift();
        if (!this.path.length) this.arrive();
      }
    } else if (this.targetHeading !== undefined) {
      this.heading = turnTowards(this.heading, this.targetHeading, dt * 3.5);
      if (Math.abs(angleDiff(this.heading, this.targetHeading)) < 0.01) {
        this.targetHeading = undefined;
        const then = this.afterTurn; this.afterTurn = undefined; then?.();
      }
    }
    this.root.rotation.y = this.heading;
  }

  private updateLook(dt: number) {
    const w = this.state === 'walking' ? 0.3 : this.state === 'seated' ? 0.8 : 1;
    this.lookWeight += (w - this.lookWeight) * Math.min(1, dt * 3);
    const apply = (bone: THREE.Bone | undefined, fwdLocal: THREE.Vector3 | undefined, share: number, maxAngle: number) => {
      if (!bone || !fwdLocal) return;
      const bq = bone.getWorldQuaternion(new THREE.Quaternion());
      const bp = bone.getWorldPosition(new THREE.Vector3());
      const cur = fwdLocal.clone().applyQuaternion(bq).normalize();
      const want = this.lookTarget.clone().sub(bp).normalize();
      // clamp vertical component
      want.y = THREE.MathUtils.clamp(want.y, -0.45, 0.45);
      want.normalize();
      let delta = new THREE.Quaternion().setFromUnitVectors(cur, want);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(delta.w)));
      const limit = Math.min(1, maxAngle / Math.max(angle, 1e-6));
      delta = new THREE.Quaternion().slerp(delta, Math.min(1, limit) * share * this.lookWeight);
      const parentQ = (bone.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion());
      const newWorld = delta.multiply(bq);
      bone.quaternion.copy(parentQ.invert().multiply(newWorld));
      bone.updateMatrixWorld(true);
    };
    apply(this.neck, this.neckFwdLocal, 0.4, 0.6);
    apply(this.head, this.headFwdLocal, 0.6, 0.7);
  }

  private updateFace(dt: number) {
    const mesh = this.mesh;
    const infl = mesh.morphTargetInfluences;
    const dict = mesh.morphTargetDictionary;
    if (!infl || !dict || !this.faceRig) return;
    // Expression targets (eased).
    const target = { ...EXPRESSIONS[this.expression] } as Record<string, number>;
    target.smile = (target.smile ?? 0) + this.smileBias * 0.25;
    for (const k of ['smile', 'browUp', 'browDown', 'jawOpen', 'mouthWide', 'mouthRound'] as DynamicTarget[]) {
      const cur = this.exprWeights[k] ?? 0;
      this.exprWeights[k] = cur + ((target[k] ?? 0) - cur) * Math.min(1, dt * 6);
    }
    // Visemes.
    let mouth = { jawOpen: 0, mouthWide: 0, mouthRound: 0 };
    if (this.speech) {
      const pos = this.speech.position();
      if (pos > 0 && pos < this.speech.timeline.duration) mouth = sampleTimeline(this.speech.timeline, pos);
    }
    // Blink.
    this.blinkT -= dt;
    if (this.blinkT <= 0 && this.blinkPhase < 0) { this.blinkPhase = 0; this.blinkT = 2 + Math.random() * 4; }
    let blink = 0;
    if (this.blinkPhase >= 0) {
      this.blinkPhase += dt;
      const p = this.blinkPhase / 0.16;
      blink = p < 0.5 ? p * 2 : Math.max(0, 2 - p * 2);
      if (p >= 1) this.blinkPhase = -1;
    }
    const set = (name: DynamicTarget, v: number) => {
      const i = dict[name];
      if (i !== undefined) infl[i] = THREE.MathUtils.clamp(v, -0.3, 1);
    };
    const speakingSmile = mouth.jawOpen > 0 ? 0.5 : 1; // relax smile while articulating
    set('smile', (this.exprWeights.smile ?? 0) * speakingSmile);
    set('browUp', this.exprWeights.browUp ?? 0);
    set('browDown', this.exprWeights.browDown ?? 0);
    set('jawOpen', Math.max(mouth.jawOpen, this.exprWeights.jawOpen ?? 0));
    set('mouthWide', Math.max(mouth.mouthWide, this.exprWeights.mouthWide ?? 0));
    set('mouthRound', Math.max(mouth.mouthRound, this.exprWeights.mouthRound ?? 0));
    set('blink', blink);
  }

  dispose() {
    this.mixer.stopAllAction();
  }
}

function angleDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function turnTowards(cur: number, want: number, maxStep: number) {
  const d = angleDiff(cur, want);
  return cur + Math.sign(d) * Math.min(Math.abs(d), maxStep);
}

export type RootMode = 'loop' | 'end' | 'start';

export interface RootInfo {
  /** Hips XZ offset (armature units) of the first frame relative to the anchor frame. */
  startOffset: [number, number];
  endOffset: [number, number];
  startYaw: number;
  endYaw: number;
}

const yawOf = (x: number, y: number, z: number, w: number) => { void x; void z; return 2 * Math.atan2(y, w); };

/**
 * Make clips safe to blend and place: rename, drop scale tracks and normalise
 * the Hips root motion so every clip shares one anchor convention:
 *  • loop  – horizontal motion and yaw relative to the clip average (in place)
 *  • end   – the last frame is the anchor (e.g. stand_to_sit ends on the seat)
 *  • start – the first frame is the anchor (e.g. sit_to_stand starts on the seat)
 * The removed offsets are kept in `userData.root` so the controller can move
 * the character's root to match – no foot sliding and no pops.
 */
export function prepareClip(clip: THREE.AnimationClip, name: string, mode: RootMode = 'loop'): THREE.AnimationClip {
  const c = clip.clone();
  c.name = name;
  c.tracks = c.tracks.filter((t) => !t.name.endsWith('.scale'));
  const pos = c.tracks.find((t) => /(^|[/.])Hips\.position$/.test(t.name));
  const rot = c.tracks.find((t) => /(^|[/.])Hips\.quaternion$/.test(t.name));
  const info: RootInfo = { startOffset: [0, 0], endOffset: [0, 0], startYaw: 0, endYaw: 0 };
  // Reference yaw
  let refYaw = 0;
  if (rot) {
    const v = rot.values, n = v.length / 4;
    const yaws: number[] = [];
    for (let i = 0; i < n; i++) yaws.push(yawOf(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]));
    refYaw = mode === 'end' ? yaws[n - 1] : mode === 'start' ? yaws[0] : yaws.reduce((a, b) => a + b, 0) / n;
    info.startYaw = yaws[0] - refYaw;
    info.endYaw = yaws[n - 1] - refYaw;
    const inv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -refYaw);
    const q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      q.fromArray(v, i * 4).premultiply(inv).normalize();
      q.toArray(v, i * 4);
    }
  }
  if (pos) {
    const v = pos.values, n = v.length / 3;
    let rx: number, rz: number;
    if (mode === 'end') { rx = v[(n - 1) * 3]; rz = v[(n - 1) * 3 + 2]; }
    else if (mode === 'start') { rx = v[0]; rz = v[2]; }
    else { rx = 0; rz = 0; for (let i = 0; i < n; i++) { rx += v[i * 3]; rz += v[i * 3 + 2]; } rx /= n; rz /= n; }
    const cs = Math.cos(-refYaw), sn = Math.sin(-refYaw);
    for (let i = 0; i < n; i++) {
      const dx = v[i * 3] - rx, dz = v[i * 3 + 2] - rz;
      // rotate offsets into the anchor's facing
      v[i * 3] = dx * cs + dz * sn;
      v[i * 3 + 2] = -dx * sn + dz * cs;
    }
    info.startOffset = [v[0], v[2]];
    info.endOffset = [v[(n - 1) * 3], v[(n - 1) * 3 + 2]];
    if (mode === 'loop') {
      // fully in place for loops: keep only vertical bob + tiny sway
      for (let i = 0; i < n; i++) { v[i * 3] *= 0.3; v[i * 3 + 2] *= 0.3; }
    }
  }
  c.userData = { root: info };
  return c;
}

/** Walking speed (m/s at 1.70 m height) from the cycle duration: two steps per cycle. */
export function walkSpeedFromClip(clip: THREE.AnimationClip, stride = 0.62): number {
  return clip.duration > 0 ? (2 * stride) / clip.duration : 1.1;
}
