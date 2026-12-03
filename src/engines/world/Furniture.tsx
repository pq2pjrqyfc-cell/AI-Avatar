/**
 * Furniture renderer. Each object is drawn from its metadata until a Meshy
 * asset is registered for it (assetId), at which point the GLB is used.
 * Tapping an object opens its contextual action menu.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { propAsset } from '../assets/registry';
import type { ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import type { WorldObject } from './rooms';

interface Props { object: WorldObject; onTap?(o: WorldObject, screen: { x: number; y: number }): void }

/** A Meshy furniture asset fitted to the object's footprint and height. */
function AssetModel({ o, url }: { o: WorldObject; url: string }) {
  const { scene } = useGLTF(url);
  const fitted = useMemo(() => {
    const model = scene.clone(true);
    model.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const turn = new THREE.Group();
    turn.rotation.y = o.modelYaw ?? 0;
    turn.add(model);
    const fit = new THREE.Group();
    fit.add(turn);
    fit.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(fit);
    const size = box.getSize(new THREE.Vector3());
    const { w, d } = o.footprint;
    fit.scale.set(w / size.x, o.height / size.y, d / size.z);
    const c = box.getCenter(new THREE.Vector3());
    turn.position.set(-c.x, -box.min.y, -c.z);
    return fit;
  }, [scene, o]);
  return <primitive object={fitted} />;
}

export function FurnitureMesh({ object: o, onTap }: Props) {
  const asset = propAsset(o.assetId);
  const { x, z, w, d, rot = 0 } = o.footprint;
  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onTap?.(o, { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
  };
  const body = useMemo(() => {
    switch (o.kind) {
      case 'sofa':
      case 'armchair':
        return (
          <group>
            <RoundedBox args={[w, 0.42, d]} radius={0.06} position={[0, 0.21, 0]} castShadow receiveShadow>
              <meshStandardMaterial color={o.color} roughness={0.9} />
            </RoundedBox>
            <RoundedBox args={[w, 0.5, 0.2]} radius={0.06} position={[0, 0.62, -d / 2 + 0.1]} castShadow>
              <meshStandardMaterial color={o.color} roughness={0.9} />
            </RoundedBox>
            {[-1, 1].map((s) => (
              <RoundedBox key={s} args={[0.18, 0.62, d]} radius={0.06} position={[s * (w / 2 - 0.09), 0.31, 0]} castShadow>
                <meshStandardMaterial color={o.color} roughness={0.9} />
              </RoundedBox>
            ))}
          </group>
        );
      case 'coffee-table':
        return (
          <group>
            <RoundedBox args={[w, 0.05, d]} radius={0.015} position={[0, o.height, 0]} castShadow receiveShadow>
              <meshStandardMaterial color={o.color} roughness={0.4} />
            </RoundedBox>
            {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => (
              <mesh key={`${a}${b}`} position={[a * (w / 2 - 0.06), o.height / 2, b * (d / 2 - 0.06)]} castShadow>
                <cylinderGeometry args={[0.02, 0.02, o.height, 12]} />
                <meshStandardMaterial color="#2c2420" />
              </mesh>
            ))}
          </group>
        );
      case 'lamp':
        return (
          <group>
            <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.16, 0.16, 0.03, 24]} /><meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} /></mesh>
            <mesh position={[0, o.height / 2, 0]}><cylinderGeometry args={[0.012, 0.012, o.height, 8]} /><meshStandardMaterial color="#222" metalness={0.7} /></mesh>
            <mesh position={[0, o.height, 0]}><cylinderGeometry args={[0.13, 0.2, 0.28, 24, 1, true]} /><meshStandardMaterial color={o.color} emissive="#ffdca8" emissiveIntensity={0.6} side={2} /></mesh>
            <pointLight position={[0, o.height - 0.05, 0]} intensity={0.8} distance={4} color="#ffd9a0" />
          </group>
        );
      case 'plant':
        return (
          <group>
            <mesh position={[0, 0.2, 0]} castShadow><cylinderGeometry args={[0.18, 0.14, 0.4, 20]} /><meshStandardMaterial color="#c9b9a6" roughness={0.8} /></mesh>
            {Array.from({ length: 9 }).map((_, i) => (
              <mesh key={i} position={[Math.sin(i * 2.4) * 0.12, 0.6 + (i % 3) * 0.18, Math.cos(i * 2.4) * 0.12]} rotation={[Math.sin(i) * 0.6, i, Math.cos(i) * 0.6]} castShadow>
                <sphereGeometry args={[0.16, 10, 8]} />
                <meshStandardMaterial color={o.color} roughness={0.7} />
              </mesh>
            ))}
          </group>
        );
      case 'bookshelf':
        return (
          <group>
            <mesh position={[0, o.height / 2, 0]} castShadow receiveShadow><boxGeometry args={[w, o.height, d]} /><meshStandardMaterial color={o.color} roughness={0.7} /></mesh>
            {[0.35, 0.8, 1.25, 1.7].map((y) => (
              <group key={y}>
                {Array.from({ length: 10 }).map((_, i) => (
                  <mesh key={i} position={[0.06, y + 0.12, -d / 2 + 0.1 + i * 0.14]}>
                    <boxGeometry args={[0.2, 0.26 + (i % 3) * 0.03, 0.1]} />
                    <meshStandardMaterial color={['#7d2e2e', '#2e4f7d', '#c9b37a', '#3d6b47', '#6b4a7d'][i % 5]} roughness={0.8} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      case 'window':
        return (
          <mesh position={[0, 1.45, -0.02]} rotation-y={Math.PI}>
            <planeGeometry args={[w, o.height]} />
            <meshStandardMaterial color={o.color} emissive="#9ec3ea" emissiveIntensity={0.8} />
          </mesh>
        );
      default:
        return (
          <mesh position={[0, o.height / 2, 0]} castShadow><boxGeometry args={[w, o.height, d]} /><meshStandardMaterial color={o.color} /></mesh>
        );
    }
  }, [o, w, d]);
  return (
    <group position={[x, 0, z]} rotation-y={rot} onClick={tap} name={o.id}>
      {asset ? <AssetModel o={o} url={asset.url} /> : body}
      {asset && o.kind === 'lamp' && <pointLight position={[0, o.height - 0.1, 0]} intensity={0.8} distance={4} color="#ffd9a0" />}
    </group>
  );
}
