/**
 * Character Engine – the realistic 3D woman in the scene (spec §8).
 * Loads the Meshy-generated, rigged model at the LOD chosen by the
 * performance engine, installs the procedural face rig, body rig and skin
 * material, and drives everything through the CharacterController.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { characterAsset } from '../assets/registry';
import type { Appearance } from '../customization/types';
import { installFaceRig, applyFaceProfile } from './faceRig';
import { createBodyRig } from './bodyRig';
import { resolveFace } from '../customization/faceProfiles';
import { CharacterController, type ControllerOptions } from '../animation/characterController';
import { computeRegions, skinTargetColor, upgradeSkinMaterial, type SkinUniforms } from './skinMaterial';
import { avatarBus } from './avatarBus';

export type Lod = 'mobile' | 'high' | 'ultra';

interface Props {
  appearance: Appearance;
  lod: Lod;
  position?: [number, number, number];
  rotationY?: number;
  smileBias?: number;
  gestureAmount?: number;
  registerAsActive?: boolean;
  controllerOptions?: ControllerOptions;
  onReady?(c: CharacterController): void;
}

export function Avatar({ appearance, lod, position = [0, 0, 0], rotationY = 0, smileBias = 0.3, gestureAmount = 0.5, registerAsActive = true, controllerOptions, onReady }: Props) {
  const asset = characterAsset(appearance.modelId);
  const url = asset.lods.find((l) => l.id === lod)?.url ?? asset.lods[0].url;
  const gltf = useGLTF(url);
  const animGltfs = useGLTF(asset.animations.map((a) => a.url));
  const camera = useThree((s) => s.camera);

  const built = useMemo(() => {
    const root = cloneSkinned(gltf.scene) as THREE.Object3D;
    let mesh: THREE.SkinnedMesh | undefined;
    root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh && !mesh) mesh = o as THREE.SkinnedMesh;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    });
    if (!mesh) throw new Error(`No skinned mesh in ${url}`);
    mesh.geometry = mesh.geometry.clone(); // per-instance geometry (face profile is baked)
    const q = lod === 'mobile' ? 'low' : lod === 'high' ? 'high' : 'ultra';
    const { material, uniforms } = upgradeSkinMaterial(mesh.material as THREE.MeshStandardMaterial, q);
    mesh.material = material;
    const faceRig = installFaceRig(mesh, asset.faceCalibration);
    const regions = faceRig ? computeRegions(mesh, faceRig.frame, asset.faceCalibration) : {};
    if (!faceRig) mesh.geometry.setAttribute('aRegion', new THREE.BufferAttribute(new Float32Array(mesh.geometry.getAttribute('position').count * 2), 2));
    // Normalise: feet on the floor, centred.
    const holder = new THREE.Group();
    holder.add(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true);
    root.position.y -= box.min.y;
    root.position.x -= (box.min.x + box.max.x) / 2;
    root.position.z -= (box.min.z + box.max.z) / 2;
    const scale = asset.heightMeters / (box.max.y - box.min.y);
    root.position.multiplyScalar(scale);
    root.scale.multiplyScalar(scale);
    const bodyRig = createBodyRig(holder);
    const clips: Record<string, THREE.AnimationClip> = {};
    asset.animations.forEach((a, i) => {
      const clip = animGltfs[i]?.animations[0];
      if (clip) clips[a.id] = clip;
    });
    return { holder, mesh, faceRig, bodyRig, clips, uniforms, hairSource: regions.hairSource };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf, animGltfs, lod]);

  const ctrl = useRef<CharacterController | null>(null);
  const uniforms = useRef<SkinUniforms>(built.uniforms);

  useEffect(() => {
    built.holder.position.set(...position);
    built.holder.rotation.y = rotationY;
    const c = new CharacterController(built.holder, built.mesh, built.clips, built.faceRig, built.bodyRig, controllerOptions);
    ctrl.current = c;
    uniforms.current = built.uniforms;
    if (registerAsActive) {
      // A rebuild (auto quality step, look change) must not teleport her back
      // to the spawn point or cancel what she is doing.
      const h = avatarBus.handoff;
      if (h && performance.now() - h.at < 4000) c.restore(h);
      avatarBus.handoff = null;
      avatarBus.set(c);
    }
    onReady?.(c);
    return () => {
      if (registerAsActive && avatarBus.get() === c) { avatarBus.handoff = c.snapshot(); avatarBus.set(null); }
      c.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built]);

  // Appearance → geometry / material.
  useEffect(() => {
    if (built.faceRig) applyFaceProfile(built.mesh, built.faceRig, resolveFace(appearance.faceProfileId, appearance.faceAdjust), asset.faceCalibration);
  }, [built, appearance.faceProfileId, appearance.faceAdjust, asset.faceCalibration]);

  useEffect(() => {
    const u = built.uniforms;
    u.uSkinTarget.value.copy(skinTargetColor(appearance.skinTone, appearance.skinLightness, appearance.undertone));
    u.uSkinSource.value.set(asset.skinSource ?? '#d8ad92');
    u.uSkinAmount.value = 1;
    u.uFreckles.value = appearance.freckles / 100;
    // Hair and eye colour (shader recolour of the Meshy texture).
    if (built.hairSource) u.uHairSource.value.copy(built.hairSource);
    u.uHairTarget.value.set(appearance.hair.color || '#000000');
    u.uHairAmount.value = built.hairSource && appearance.hair.color ? 1 : 0;
    u.uEyeTarget.value.set(appearance.eyeColor || '#4a7fb5');
    u.uEyeAmount.value = appearance.eyeColor && built.faceRig ? 0.9 : 0;
  }, [built, appearance.skinTone, appearance.skinLightness, appearance.undertone, appearance.freckles, appearance.hair.color, appearance.eyeColor, asset.skinSource]);

  useEffect(() => {
    if (ctrl.current) {
      ctrl.current.body = { shape: appearance.body, locks: appearance.bodyLocks };
      ctrl.current.smileBias = smileBias;
      ctrl.current.gestureAmount = gestureAmount;
    }
  }, [appearance.body, appearance.bodyLocks, smileBias, gestureAmount, built]);

  useFrame((_, dt) => ctrl.current?.update(dt, camera));

  return <primitive object={built.holder} />;
}

export function preloadCharacter(modelId: string, lod: Lod) {
  const a = characterAsset(modelId);
  const url = a.lods.find((l) => l.id === lod)?.url;
  if (url) useGLTF.preload(url);
  a.animations.forEach((x) => useGLTF.preload(x.url));
}
