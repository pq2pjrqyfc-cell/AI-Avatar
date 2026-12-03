/**
 * Diagnostics view (?lab=face): renders the character in the studio with a
 * fixed camera, used by automated visual tests and for face-rig calibration.
 */
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { Avatar } from '../engines/character/Avatar';
import { newCharacter } from '../engines/customization/defaults';
import { LocalEnvironment } from '../engines/world/LocalEnvironment';
import { avatarBus } from '../engines/character/avatarBus';

declare global { interface Window { __lab?: Record<string, unknown> } }

export function FaceLab() {
  const q = new URLSearchParams(location.search);
  const [c] = useState(() => {
    const ch = newCharacter('Lab');
    ch.appearance.faceProfileId = Number(q.get('profile') ?? 1);
    if (q.get('model')) ch.appearance.modelId = q.get('model')!;
    ch.appearance.hair.color = q.has('hair') ? `#${q.get('hair')}` : '';
    ch.appearance.eyeColor = q.has('eye') ? `#${q.get('eye')}` : '';
    return ch;
  });
  const view = q.get('view') ?? 'face';
  const yaw = Number(q.get('yaw') ?? 0);
  const cam: [number, number, number] = view === 'face' ? [Math.sin(yaw) * 0.7, 1.56, Math.cos(yaw) * 0.7] : [Math.sin(yaw) * 3.4, 1.0, Math.cos(yaw) * 3.4];
  const target: [number, number, number] = view === 'face' ? [0, 1.55, 0] : [0, 0.9, 0];
  useEffect(() => {
    window.__lab = {
      morph: (name: string, v: number) => {
        const ctl = avatarBus.get();
        const m = ctl?.mesh;
        const i = m?.morphTargetDictionary?.[name];
        if (m && i !== undefined && m.morphTargetInfluences) { m.morphTargetInfluences[i] = v; }
      },
      freeze: () => { const ctl = avatarBus.get(); if (ctl) { ctl.update = () => {}; } },
      play: (n: string) => avatarBus.get()?.play(n, 0),
      ready: () => !!avatarBus.get(),
      ctl: () => avatarBus.get(),
    };
  }, []);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#111' }}>
      <Canvas dpr={1} gl={{ preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }} camera={{ position: cam, fov: view === 'face' ? 30 : 35 }} onCreated={({ camera }) => camera.lookAt(...target)}>
        <color attach="background" args={['#2a2833']} />
        <hemisphereLight args={['#ffffff', '#444444', 0.7]} />
        <directionalLight position={[1, 2, 3]} intensity={2} />
        <Suspense fallback={null}>
          <LocalEnvironment intensity={0.6} />
          <Avatar appearance={c.appearance} lod={(q.get('lod') as 'mobile' | 'high' | 'ultra') ?? 'high'} />
        </Suspense>
      </Canvas>
    </div>
  );
}
