// Build a web LOD from a Meshy rigged character GLB. Usage:
//   node scripts/optimize-character.mjs rigged.glb out.glb <targetTriangles|0=keep> <textureSize>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, textureCompress, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [, , input, output, tri = '0', tex = '2048'] = process.argv;
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
// Drop any embedded animations – clips are shared and loaded separately.
doc.getRoot().listAnimations().forEach((a) => a.dispose());
const count = () => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const before = count();
const ratio = Number(tri) > 0 ? Math.min(1, Number(tri) / before) : 1;
await doc.transform(
  dedup(), weld(),
  ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.001, lockBorder: true })] : []),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [Number(tex), Number(tex)], quality: 90 }),
  prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(output, doc);
console.log(`${output}: ${Math.round(before)} → ${Math.round(count())} triangles, textures ${tex}px`);
