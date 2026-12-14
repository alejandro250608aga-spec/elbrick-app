// Motor de render determinista: renderFrame(f) dibuja el fotograma f en #out.
import * as THREE from 'three';
import { SHOTS, TRANSITIONS } from './shots.js';
import { CAPTIONS } from './captions.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 37.82;
export const TOTAL_FRAMES = Math.round(DURATION * FPS); // 1135

const glCanvas = document.createElement('canvas');
glCanvas.width = W; glCanvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const out = document.getElementById('out');
out.width = W; out.height = H;
const octx = out.getContext('2d');
const acc = document.createElement('canvas'); acc.width = W; acc.height = H;
const actx = acc.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
const tctx = tmp.getContext('2d');

const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 6000);

// ---------------------------------------------------------------- utilidades
function shotAt(t) {
  for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i].start && t < SHOTS[i].end) return i;
  return SHOTS.length - 1;
}

// Dibuja la escena de un plano en el instante t (segundos globales) en ctx con alpha.
function renderShot(i, t, extra) {
  const s = SHOTS[i];
  const env = s.env();
  camera.fov = 40; camera.up.set(0, 1, 0); camera.near = 0.05; camera.far = 6000;
  const lt = (t - s.start) / (s.end - s.start);
  s.update({ t, lt, local: t - s.start, camera, env, shot: s });
  if (extra) extra(camera);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  if (env.beforeRender) env.beforeRender(camera, t);
  renderer.render(env.scene, camera);
}

// Desplazamiento de cámara para barridos (whip pan).
function whipOffset(tr, t) {
  // devuelve [yaw, pitch] en radianes para el plano saliente/entrante
  const u = (t - tr.at) / (tr.dur / 2); // -1..1
  const amt = tr.amount ?? 1.2;
  const [dx, dy] = tr.dir ?? [1, 0];
  if (u < 0) { const k = Math.pow(1 + u, 3); return { side: 'A', yaw: -dx * amt * k, pitch: dy * amt * k }; }
  const k = Math.pow(1 - u, 3); return { side: 'B', yaw: dx * amt * k, pitch: -dy * amt * k };
}

function gradeAndCopy(dst, alpha = 1, mode = 'source-over') {
  dst.save();
  dst.globalAlpha = alpha; dst.globalCompositeOperation = mode;
  dst.filter = 'saturate(1.12) contrast(1.04)';
  dst.drawImage(glCanvas, 0, 0);
  dst.restore();
}

// render de un instante con transiciones resueltas, sobre ctx destino
function renderInstant(t, dst) {
  // ¿estamos dentro de una transición?
  const tr = TRANSITIONS.find(x => t >= x.at - x.dur / 2 && t < x.at + x.dur / 2);
  if (!tr) {
    renderShot(shotAt(t), t);
    gradeAndCopy(dst, 1);
    return;
  }
  const ia = SHOTS.findIndex(s => Math.abs(s.end - tr.at) < 1e-6);
  const ib = ia + 1;
  if (tr.type === 'fade') {
    const u = (t - (tr.at - tr.dur / 2)) / tr.dur; // 0..1
    renderShot(ia, Math.min(t, SHOTS[ia].end - 1e-4) , null);
    gradeAndCopy(dst, 1);
    renderShot(ib, Math.max(t, SHOTS[ib].start), null);
    gradeAndCopy(dst, u * u * (3 - 2 * u));
    return;
  }
  if (tr.type === 'whip') {
    const w = whipOffset(tr, t);
    const idx = w.side === 'A' ? ia : ib;
    const tt = w.side === 'A' ? Math.min(t, SHOTS[ia].end - 1e-4) : Math.max(t, SHOTS[ib].start);
    renderShot(idx, tt, cam => { cam.rotateY(w.yaw); cam.rotateX(w.pitch); });
    gradeAndCopy(dst, 1);
    return;
  }
  if (tr.type === 'push') { // empuje rápido hacia delante (zoom) con fundido
    const u = (t - (tr.at - tr.dur / 2)) / tr.dur;
    renderShot(ia, Math.min(t, SHOTS[ia].end - 1e-4), cam => { cam.fov = Math.max(8, cam.fov * (1 - 0.6 * u * u)); });
    gradeAndCopy(dst, 1);
    renderShot(ib, Math.max(t, SHOTS[ib].start), cam => { cam.fov = cam.fov * (1 + 0.5 * (1 - u) * (1 - u)); });
    gradeAndCopy(dst, Math.min(1, Math.max(0, (u - 0.3) / 0.4)));
    return;
  }
}

// número de subfotogramas para desenfoque de movimiento
function blurSamples(t) {
  const tr = TRANSITIONS.find(x => t >= x.at - x.dur / 2 && t < x.at + x.dur / 2);
  if (tr && tr.type === 'whip') return 7;
  if (tr && tr.type === 'push') return 5;
  const s = SHOTS[shotAt(t)];
  if (s.blur) return typeof s.blur === 'function' ? s.blur(t) : s.blur;
  return 1;
}

// ---------------------------------------------------------------- subtítulos
function drawCaption(ctx, t) {
  let cur = null;
  for (const c of CAPTIONS) if (t >= c.t) cur = c; else break;
  if (!cur || t > DURATION) return;
  const age = t - cur.t;
  const pop = age < 0.07 ? 0.92 + 0.08 * (age / 0.07) : 1;
  ctx.save();
  ctx.translate(W / 2, 1352);
  ctx.scale(pop, pop);
  ctx.font = '800 72px "Montserrat"';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 15; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(cur.text, 4, 6); ctx.fillText(cur.text, 4, 6);
  ctx.lineWidth = 13; ctx.strokeStyle = '#000';
  ctx.strokeText(cur.text, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillText(cur.text, 0, 0);
  ctx.restore();
}

function vignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,0,20,0.22)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- API
window.TOTAL_FRAMES = TOTAL_FRAMES;
window.renderFrame = async function (f, { captions = true } = {}) {
  const t = f / FPS;
  const n = blurSamples(t);
  if (n <= 1) {
    renderInstant(t, octx);
  } else {
    // acumulación: obturador de 0.75 fotogramas
    actx.clearRect(0, 0, W, H);
    for (let k = 0; k < n; k++) {
      const ts = t + (k / n - 0.5) * 0.75 / FPS;
      tctx.clearRect(0, 0, W, H);
      renderInstant(Math.max(0, ts), tctx);
      actx.globalAlpha = 1 / (k + 1);
      actx.drawImage(tmp, 0, 0);
    }
    actx.globalAlpha = 1;
    octx.drawImage(acc, 0, 0);
  }
  vignette(octx);
  if (captions) drawCaption(octx, t);
  return true;
};
window.frameData = async function (type = 'image/png', q = 0.95) {
  const blob = await new Promise(r => out.convertToBlob ? out.convertToBlob({ type, quality: q }).then(r) : out.toBlob(r, type, q));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < buf.length; i += CH) s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
  return btoa(s);
};

await document.fonts.load('800 72px "Montserrat"');
document.title = 'ready';
