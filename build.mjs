// Membuat dist/sukaribut.html: satu berkas mandiri (CSS, huruf, dan kode di dalamnya).
import { build } from 'esbuild';
import fs from 'node:fs';
const r = await build({ entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'esm', write: false, alias: { three: './vendor/three.module.min.js' }, charset: 'utf8', legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const b64 = f => 'data:font/woff2;base64,' + fs.readFileSync(f).toString('base64');
let css = fs.readFileSync('css/ui.css', 'utf8').replace(/url\(["']?\.\.\/(fonts\/[\w.-]+)["']?\)/g, (_, f) => `url(${b64(f)})`);
let html = fs.readFileSync('index.html', 'utf8');
html = html.replace(/<link[^>]+ui\.css[^>]*>/, () => `<style>${css}</style>`).replace(/<link[^>]+(modulepreload|preload)[^>]*>\s*/g, '').replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '').replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">${js}</script>`);
if (process.argv[2] === 'portal') { // versi untuk portal game: ditambah SDK CrazyGames (jalankan: node build.mjs portal)
  fs.mkdirSync('dist/portal', { recursive: true }); fs.writeFileSync('dist/portal/index.html', html.replace('</title>', '</title>\n<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>')); console.log('dist/portal/index.html'); process.exit();
}
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/sukaribut.html', html);
console.log('dist/sukaribut.html', (html.length / 1024).toFixed(0) + ' KB');
