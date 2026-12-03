// Converts Rocketbox FBX people and walks to GLB, in headless Chrome with three.js.
// usage: node tools/convert.mjs <rocketbox folder> <skins folder> <output folder>
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [rb, skins, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const people = {
  hunter: ['Male_Adult_05', 'm009'],
  zombie1: ['Male_Adult_07', 'm013'],
  zombie2: ['Male_Adult_09', 'm017'],
  zombie3: ['Female_Adult_08', 'f008'],
  zombie4: ['Business_Male_03', 'm020'],
  zombie5: ['Gardener_Male_01', 'm106'],
};
const walks = ['m_walk_drunk', 'f_walk_injured', 'm_walk_bruised', 'm_run_injured'];

const server = await createServer({ server: { port: 4555 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
page.on('console', m => console.log('page:', m.text()));
page.on('pageerror', e => console.log('page error:', e.message));
const b64 = path => readFileSync(path).toString('base64');
await page.goto('http://localhost:4555/tools/convert.html');
await page.waitForFunction('window.ready');

async function save(name, result) {
  writeFileSync(`${out}/${name}.glb`, Buffer.from(result.glb, 'base64'));
  console.log(name, result.info);
}
for (const [name, [fbx, tex]] of Object.entries(people)) {
  const images = {};
  for (const k of ['head', 'body', 'head_n', 'body_n', 'opacity']) images[k] = 'data:image/png;base64,' + b64(`${skins}/${tex}_${k}.png`);
  await save(name, await page.evaluate(a => window.person(a), { fbx: b64(`${rb}/${fbx}.fbx`), images }));
}
await save('walks', await page.evaluate(a => window.walks(a), walks.map(w => ({ name: w, fbx: b64(`${rb}/anim/${w}.fbx`) }))));
await browser.close();
await server.close();
