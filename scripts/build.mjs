// Builds dist/index.html: the whole app (UI + engine) in ONE self-contained file.
// It runs with no server: open it locally, host it on GitHub Pages, or publish it anywhere static.
// Needs esbuild (`npx esbuild` downloads it). The repo already ships a prebuilt dist/index.html.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(ROOT, 'dist');
fs.mkdirSync(out, { recursive: true });
const esbuild = process.env.ESBUILD || 'esbuild';
const js = execFileSync(esbuild, [path.join(ROOT, 'web/js/main.js'), '--bundle', '--format=iife', '--minify', '--target=es2020', '--legal-comments=none'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' });
const css = fs.readFileSync(path.join(ROOT, 'web/css/app.css'), 'utf8');
let html = fs.readFileSync(path.join(ROOT, 'web/index.html'), 'utf8');
html = html.replace('<link rel="stylesheet" href="./css/app.css">', () => `<style>${css}</style>`);
html = html.replace('<script type="module" src="./js/main.js"></script>', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`dist/index.html written (${Math.round(html.length / 1024)} KB)`);
