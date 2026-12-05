// Shrinks the Poly Haven props used by levels 2 and 3. usage: node tools/optimize-props.mjs <Poly Haven folder>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt, unpartition, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';

const [ph] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const triangles = doc => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);

// [Poly Haven name, file name, share of triangles to keep, colour texture size]
for (const [m, name, ratio, size] of [
  ['covered_car', 'car', 0.25, 1024], ['Barrel_01', 'barrel', 0.5, 512], ['concrete_road_barrier', 'barrier', 0.15, 512],
  ['old_tyre', 'tyre', 0.2, 256], ['street_lamp_01', 'streetlamp', 0.3, 512],
]) {
  const doc = await io.read(`${ph}/${m}/${m}.gltf`);
  const before = triangles(doc);
  await doc.transform(
    weld(), flatten(), join(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }),
    dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [size, size], quality: 76 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [size / 2, size / 2], quality: 70 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }), unpartition(),
  );
  await io.write(`public/models/${name}.glb`, doc);
  console.log(name, before, '->', triangles(doc), 'triangles,', (statSync(`public/models/${name}.glb`).size / 1024).toFixed(0) + ' KB');
}
for (const t of ['asphalt_02', 'dirty_concrete', 'rusty_corrugated_iron', 'painted_metal_shutter'])
  for (const k of ['Diffuse', 'nor_gl', 'Rough'])
    await sharp(`${ph}/${t}_${k}.jpg`).resize(t === 'asphalt_02' || t === 'dirty_concrete' ? 1024 : 512).webp({ quality: 74 }).toFile(`public/textures/${t}_${k.toLowerCase()}.webp`);
