// Measure the median skin colour of a character's base-colour texture using
// the same skin mask as the shader. Usage: node scripts/measure-skin.mjs model.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const mat = doc.getRoot().listMaterials()[0];
const img = mat.getBaseColorTexture().getImage();
const { data, info } = await sharp(Buffer.from(img)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const rs = [], gs = [], bs = [];
for (let i = 0; i < info.width * info.height; i += 7) {
  const r = lin(data[i * 3]), g = lin(data[i * 3 + 1]), b = lin(data[i * 3 + 2]);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), chroma = mx - mn, lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const minC = Number(process.argv[3] ?? 0.08);
  if (chroma > minC && b / r < 0.62 && lum > 0.24 && b <= g + 0.02 && g <= r + 0.02) { rs.push(r); gs.push(g); bs.push(b); }
}
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const hex = '#' + [med(rs), med(gs), med(bs)].map((v) => srgb(v).toString(16).padStart(2, '0')).join('');
console.log(process.argv[2], hex, `(${rs.length} skin samples)`);
