/**
 * The interactive 3D environment: room shell, furniture with tap targets,
 * lighting/shadows, camera modes and the active character.
 */
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, OrbitControls, useProgress } from '@react-three/drei';
import { LocalEnvironment } from './LocalEnvironment';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Avatar, type Lod } from '../character/Avatar';
import type { Character } from '../customization/types';
import { effectivePersonality, expressionBias } from '../personality/traits';
import type { Room, WorldObject } from './rooms';
import { FurnitureMesh } from './Furniture';
import { avatarBus } from '../character/avatarBus';
import type { CameraMode } from '../../state/store';
import { PerfMonitor } from '../performance/PerfMonitor';

interface Props {
  character: Character;
  appearanceOverride?: Character['appearance'];
  room?: Room;
  lod: Lod;
  dpr: [number, number];
  camera: CameraMode;
  showStats?: boolean;
  onObjectTap?(o: WorldObject, screen: { x: number; y: number }): void;
  onFloorTap?(p: { x: number; z: number }): void;
  studio?: boolean; // Create/Fashion: neutral studio, no furniture
}

function Loader() {
  // DOM overlay outside the canvas (drei <Html> inside a suspending tree can
  // break React's DOM bookkeeping when the scene unmounts mid-load).
  const { active, progress } = useProgress();
  if (!active) return null;
  return <div className="loader scene-loader" role="status">Loading 3D character… {progress.toFixed(0)}%</div>;
}

/** Last known viewer (camera) position on the floor plane – used by "come closer". */
export const viewer = { x: 0, z: 3.4 };

/** Free distance from p along dir until the room's walls. */
function roomRoom(b: { minX: number; minZ: number; maxX: number; maxZ: number }, p: THREE.Vector3, dir: THREE.Vector3) {
  const tx = dir.x > 1e-4 ? (b.maxX - p.x) / dir.x : dir.x < -1e-4 ? (b.minX - p.x) / dir.x : Infinity;
  const tz = dir.z > 1e-4 ? (b.maxZ - p.z) / dir.z : dir.z < -1e-4 ? (b.minZ - p.z) / dir.z : Infinity;
  return Math.min(tx, tz);
}

function CameraRig({ mode, bounds }: { mode: CameraMode; bounds?: { minX: number; minZ: number; maxX: number; maxZ: number } }) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { camera, gl, size } = useThree();
  const target = useRef(new THREE.Vector3(0, 1, 0));
  const desired = useRef(new THREE.Vector3(0, 1.1, 3.4));
  useFrame((_, dt) => {
    const c = avatarBus.get();
    const p = c?.root.position ?? new THREE.Vector3();
    const seated = c?.state === 'seated';
    const headY = seated ? 1.15 : 1.58;
    if (mode !== 'full') {
      const pc = camera as THREE.PerspectiveCamera;
      if (pc.isPerspectiveCamera && pc.fov !== 35) { pc.fov = 35; pc.updateProjectionMatrix(); }
    }
    if (mode === 'close') {
      target.current.lerp(new THREE.Vector3(p.x, headY - 0.02, p.z), Math.min(1, dt * 4));
      const fwd = new THREE.Vector3(Math.sin(c?.root.rotation.y ?? 0), 0, Math.cos(c?.root.rotation.y ?? 0));
      if (bounds && roomRoom(bounds, p, fwd) < 0.95) fwd.set(-p.x, 0, -p.z).normalize();
      desired.current.copy(target.current).addScaledVector(fwd, 0.75).add(new THREE.Vector3(0, 0.03, 0));
    } else if (mode === 'full') {
      // Phone portrait: the chat covers the lower third, so use a wider lens
      // and aim lower so her whole body sits in the visible upper part.
      const portrait = size.width / size.height < 0.8;
      const pc = camera as THREE.PerspectiveCamera;
      const fov = portrait ? 50 : 35;
      if (pc.isPerspectiveCamera && pc.fov !== fov) { pc.fov = fov; pc.updateProjectionMatrix(); }
      target.current.lerp(new THREE.Vector3(p.x, portrait ? (seated ? 0.45 : 0.62) : seated ? 0.7 : 0.95, p.z), Math.min(1, dt * 3));
      const fwd = new THREE.Vector3(Math.sin(c?.root.rotation.y ?? 0), 0, Math.cos(c?.root.rotation.y ?? 0));
      // Facing a wall: look at her from the room side instead of through the wall.
      if (bounds && roomRoom(bounds, p, fwd) < 2.6) fwd.set(-p.x, 0, -p.z).normalize();
      const dist = bounds ? Math.min(3.1, Math.max(1.2, roomRoom(bounds, p, fwd) - 0.15)) : 3.1;
      desired.current.copy(target.current).addScaledVector(fwd, dist).add(new THREE.Vector3(0, 0.35, 0));
    }
    if (mode !== 'free') {
      camera.position.lerp(desired.current, Math.min(1, dt * 2.5));
      controls.current?.target.copy(target.current);
    }
    controls.current?.update();
    viewer.x = camera.position.x;
    viewer.z = camera.position.z;
  });
  useEffect(() => {
    // Read-only projection helper for automated end-to-end tests (`?e2e=1`).
    if (!/[?&]e2e=1\b/.test(window.location.search)) return;
    const w = window as unknown as { __project?: (x: number, y: number, z: number) => { x: number; y: number } };
    w.__project = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    };
    return () => { delete w.__project; };
  }, [camera, gl]);
  return (
    <OrbitControls
      ref={controls as never}
      enablePan={mode === 'free'}
      enableZoom
      minDistance={0.4}
      maxDistance={8}
      maxPolarAngle={Math.PI * 0.53}
      target={[0, 1, 0]}
      makeDefault
    />
  );
}

function Shell({ room, onFloorTap }: { room: Room; onFloorTap?: Props['onFloorTap'] }) {
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const w = maxX - minX, d = maxZ - minZ, h = 2.8;
  const floorTex = useMemo(() => woodTexture(room.floor), [room.floor]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[(minX + maxX) / 2, 0, (minZ + maxZ) / 2]} receiveShadow
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onFloorTap?.({ x: e.point.x, z: e.point.z }); }}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={floorTex} roughness={0.55} />
      </mesh>
      <mesh position={[(minX + maxX) / 2, h / 2, minZ]} receiveShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={room.walls} roughness={0.95} />
      </mesh>
      <mesh position={[minX, h / 2, (minZ + maxZ) / 2]} rotation-y={Math.PI / 2} receiveShadow>
        <planeGeometry args={[d, h]} />
        <meshStandardMaterial color={room.walls} roughness={0.95} />
      </mesh>
      <mesh position={[maxX, h / 2, (minZ + maxZ) / 2]} rotation-y={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[d, h]} />
        <meshStandardMaterial color={room.walls} roughness={0.95} />
      </mesh>
    </group>
  );
}

function woodTexture(base: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(0,0,0,${0.04 + (i % 3) * 0.02})`;
    g.fillRect(0, i * 64, 512, 1.5);
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},0.03)`;
      g.fillRect(Math.random() * 512, i * 64 + Math.random() * 64, 60 + Math.random() * 120, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function StudioFloor() {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[3, 64]} />
        <meshStandardMaterial color="#1b1830" roughness={0.9} />
      </mesh>
      <ContactShadows position={[0, 0.002, 0]} opacity={0.55} scale={4} blur={2.4} far={2} />
    </>
  );
}

export function WorldScene(props: Props) {
  const { character, room, lod, dpr, camera, studio } = props;
  const p = effectivePersonality(character.personality, character.personalityDrift);
  const bias = expressionBias(p);
  const appearance = props.appearanceOverride ?? character.appearance;
  useEffect(() => { /* keep */ }, []);
  return (
    <>
    <Loader />
    <Canvas
      shadows
      dpr={dpr}
      camera={{ position: [0, 1.4, 3.4], fov: 35, near: 0.05, far: 60 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
    >
      <color attach="background" args={[studio ? '#0f0d1d' : '#15121f']} />
      <hemisphereLight args={['#f3eefc', '#3a3030', 0.55]} />
      <directionalLight position={[2.5, 4.5, 3]} intensity={2.1} castShadow shadow-mapSize={[lod === 'mobile' ? 1024 : 2048, lod === 'mobile' ? 1024 : 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 0.1, 15]} />
      </directionalLight>
      <directionalLight position={[-3, 2.5, -2]} intensity={0.7} color="#b9a8ff" />
      <pointLight position={[0, 2.2, 2.2]} intensity={0.6} color="#ffe2cf" />
      <Suspense fallback={null}>
        <LocalEnvironment intensity={0.55} />
        {studio || !room ? <StudioFloor /> : (
          <>
            <Shell room={room} onFloorTap={props.onFloorTap} />
            {room.objects.map((o) => (
              <FurnitureMesh key={o.id} object={o} onTap={props.onObjectTap} />
            ))}
          </>
        )}
        <Avatar
          key={`${appearance.modelId}-${lod}`}
          appearance={appearance}
          lod={lod}
          position={studio || !room ? [0, 0, 0] : [room.spawn.x, 0, room.spawn.z]}
          smileBias={bias.smile}
          gestureAmount={bias.gestureAmount}
        />
      </Suspense>
      <CameraRig mode={camera} bounds={room?.bounds} />
      <PerfMonitor show={!!props.showStats} />
    </Canvas>
    </>
  );
}
