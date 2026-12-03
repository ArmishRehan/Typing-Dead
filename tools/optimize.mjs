// Shrinks the converted GLB files. usage: node tools/optimize.mjs <glb folder> <Poly Haven folder>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, simplify, textureCompress, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs';

const [glb, ph] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
mkdirSync('public/models', { recursive: true });

async function write(doc, name, ratio = 1, colorSize = 1024, otherSize = 512) {
  await doc.transform(
    weld(),
    ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 })] : []),
    dedup(), resample(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [colorSize, colorSize], quality: 78 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [otherSize, otherSize], quality: 72 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    unpartition(),
  );
  await io.write(`public/models/${name}.glb`, doc);
  console.log(name, (statSync(`public/models/${name}.glb`).size / 1024).toFixed(0) + ' KB');
}
for (const n of ['hunter', 'zombie1', 'zombie2', 'zombie3', 'zombie4', 'zombie5']) await write(await io.read(`${glb}/${n}.glb`), n);

// Walks: keep rotations of the main bones, plus the hips' movement.
const walks = await io.read(`${glb}/walks.glb`);
const main = /^Bip01_(Pelvis|Spine|Spine1|Spine2|Neck|Head|[LR]_(Thigh|Calf|Foot|Toe0|Clavicle|UpperArm|Forearm|Hand))$/;
for (const a of walks.getRoot().listAnimations()) {
  for (const c of a.listChannels()) {
    const node = c.getTargetNode()?.getName() ?? '', path = c.getTargetPath();
    if (!(main.test(node) && path === 'rotation') && !(node === 'Bip01' && path !== 'scale')) {
      c.getSampler()?.dispose(); c.dispose();
    }
  }
  console.log(a.getName(), a.listChannels().length);
}
await walks.transform(dedup(), resample(), prune(), meshopt({ encoder: MeshoptEncoder }));
await io.write('public/models/walks.glb', walks);
console.log('walks', (statSync('public/models/walks.glb').size / 1024).toFixed(0) + ' KB');

for (const [m, name, ratio, size] of [['bolt_action_rifle_7_62', 'rifle', 0.5, 1024], ['fern_02', 'fern', 0.35, 512], ['rock_moss_set_01', 'rocks', 0.08, 512], ['wooden_lantern_01', 'lantern', 0.6, 512], ['tree_stump_01', 'stump', 0.06, 512]])
  await write(await io.read(`${ph}/${m}/${m}.gltf`), name, ratio, size, 512);
mkdirSync('public/textures', { recursive: true });
for (const t of ['brown_mud_leaves_01', 'pine_bark', 'weathered_planks'])
  for (const k of ['Diffuse', 'nor_gl', 'Rough'])
    await sharp(`${ph}/${t}_${k}.jpg`).resize(t.startsWith('brown') ? 1024 : 512).webp({ quality: 74 }).toFile(`public/textures/${t}_${k.toLowerCase()}.webp`);
