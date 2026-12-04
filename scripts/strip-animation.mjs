// Strip mesh/material/texture data from a Meshy animation GLB, keeping only
// the skeleton and its animation clip, then meshopt-compress it.
// Usage: node scripts/strip-animation.mjs in.glb out.glb clipName
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const [, , input, output, clip] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(input);
const root = doc.getRoot();
for (const node of root.listNodes()) { if (node.getMesh()) node.setMesh(null); if (node.getSkin()) node.setSkin(null); }
for (const m of root.listMeshes()) m.dispose();
for (const s of root.listSkins()) s.dispose();
for (const t of root.listTextures()) t.dispose();
for (const m of root.listMaterials()) m.dispose();
const anims = root.listAnimations();
if (clip && anims[0]) anims[0].setName(clip);
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, doc);
console.log(`${output}: ${anims.length} clip(s)`);
