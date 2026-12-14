// Controlador de render.
//   node render.js --frames 15,300,512 --out qc/      → PNG sueltos (QC)
//   node render.js --range 0-1134 --workers 3         → segmentos MP4 en build/segments
// Requiere el servidor estático (tools/serve.py) en el puerto 8765.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]) : 0, a), []));
const URL = `http://127.0.0.1:${args.port || 8765}/index.html`;
const LAUNCH = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] };

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error('console:', m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 120000 });
  return page;
}

async function grab(page, f, type = 'image/png') {
  await page.evaluate(f => window.renderFrame(f), f);
  const b64 = await page.evaluate(t => window.frameData(t), type);
  return Buffer.from(b64, 'base64');
}

(async () => {
  const browser = await chromium.launch(LAUNCH);
  if (args.frames) {
    const out = args.out || 'qc';
    fs.mkdirSync(out, { recursive: true });
    const page = await openPage(browser);
    const frames = String(args.frames).split(',').map(s => s.includes('t') ? Math.round(parseFloat(s.replace('t', '')) * 30) : +s);
    for (const f of frames) {
      const t0 = Date.now();
      const buf = await grab(page, f);
      fs.writeFileSync(path.join(out, `f${String(f).padStart(4, '0')}.png`), buf);
      console.log(`frame ${f} ${(Date.now() - t0)}ms`);
    }
    await browser.close();
    return;
  }
  const [a, b] = String(args.range || '0-1134').split('-').map(Number);
  const workers = +(args.workers || 2);
  const segDir = 'build/segments';
  fs.mkdirSync(segDir, { recursive: true });
  const chunk = +(args.chunk || 60);
  const jobs = [];
  for (let s = a; s <= b; s += chunk) jobs.push([s, Math.min(b, s + chunk - 1)]);
  const t0 = Date.now(); let done = 0;
  async function worker(id) {
    const page = await openPage(browser);
    while (jobs.length) {
      const [s, e] = jobs.shift();
      const file = path.join(segDir, `seg_${String(s).padStart(4, '0')}.mkv`);
      if (fs.existsSync(file) && !args.force) { done += e - s + 1; continue; }
      const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-', '-c:v', 'ffv1', '-level', '3', '-pix_fmt', 'yuv444p', file + '.tmp.mkv']);
      for (let f = s; f <= e; f++) {
        const buf = await grab(page, f);
        if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
        if (f % 30 === 0) fs.writeFileSync(path.join('build/stills', `f${String(f).padStart(4, '0')}.png`), buf);
        done++;
      }
      ff.stdin.end();
      await new Promise(r => ff.on('close', r));
      fs.renameSync(file + '.tmp.mkv', file);
      const el = (Date.now() - t0) / 1000;
      console.log(`[w${id}] ${s}-${e} listo · ${done}/${b - a + 1} · ${(el / done).toFixed(2)} s/f · ETA ${((b - a + 1 - done) * el / done / 60).toFixed(1)} min`);
    }
  }
  fs.mkdirSync('build/stills', { recursive: true });
  await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));
  await browser.close();
})();
