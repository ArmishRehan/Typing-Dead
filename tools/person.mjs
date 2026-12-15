// Makes public/models/<name>.glb from a Rocketbox person and the skin painted for it (tools/announcer.py, tools/theo.py).
// usage: node tools/person.mjs <name> <folder> <file.fbx> <prefix of the painted .png files>
//   node tools/person.mjs announcer <folder> Male_Adult_03.fbx ann
//   node tools/person.mjs theo <folder> Male_Child_01.fbx theo
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, textureCompress, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, readFileSync, statSync } from 'node:fs';

const [name, dir, fbx, prefix] = process.argv.slice(2), b64 = path => readFileSync(path).toString('base64');
const server = await createServer({ server: { port: 4555 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage();
page.on('pageerror', e => console.log('page error:', e.message));
await page.goto('http://localhost:4555/tools/convert.html');
await page.waitForFunction('window.ready');
const images = Object.fromEntries(['head', 'body', 'head_n', 'body_n', 'opacity'].map(k => [k, `${dir}/${prefix}_${k}.png`])
  .filter(([, path]) => existsSync(path)).map(([k, path]) => [k, 'data:image/png;base64,' + b64(path)]));
const { glb, info } = await page.evaluate(a => window.person(a), { fbx: b64(`${dir}/${fbx}`), images });
console.log(info);
await browser.close();
await server.close();

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.readBinary(new Uint8Array(Buffer.from(glb, 'base64')));
await doc.transform(
  weld(), dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [1024, 1024], quality: 80 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [512, 512], quality: 72 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }), unpartition(),
);
await io.write(`public/models/${name}.glb`, doc);
console.log(name, (statSync(`public/models/${name}.glb`).size / 1024).toFixed(0) + ' KB');
