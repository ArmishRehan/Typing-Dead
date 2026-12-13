// Shrinks Kai's model (a GLB put together from two Rocketbox people) into public/models. usage: node tools/kai.mjs <kai.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, textureCompress, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
await doc.transform(
  weld(), dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [1024, 1024], quality: 80 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [512, 512], quality: 72 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }), unpartition(),
);
await io.write('public/models/kai.glb', doc);
console.log('kai', (statSync('public/models/kai.glb').size / 1024).toFixed(0) + ' KB');
