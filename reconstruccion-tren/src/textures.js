// Texturas procedurales pintadas en canvas (sin assets externos).
import * as THREE from 'three';

// ---------- utilidades ----------
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// ruido de valor 2D periódico (tileable)
export function makeNoise(seed = 7, period = 64) {
  const r = rng(seed);
  const g = new Float32Array(period * period).map(() => r());
  const at = (x, y) => g[((y % period + period) % period) * period + ((x % period + period) % period)];
  const sm = t => t * t * (3 - 2 * t);
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  n.fbm = (x, y, oct = 4) => {
    let v = 0, amp = 0.5, f = 1, tot = 0;
    for (let i = 0; i < oct; i++) { v += n(x * f, y * f) * amp; tot += amp; amp *= 0.5; f *= 2; }
    return v / tot;
  };
  return n;
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function tex(c, { repeat = [1, 1], srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

const hex = c => {
  const v = parseInt(c.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));

function gradientAt(stops, t) {
  t = ((t % 1) + 1) % 1;
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, c0] = stops[i], [p1, c1] = stops[i + 1];
    if (t >= p0 && t <= p1) return mix(c0, c1, (t - p0) / (p1 - p0 || 1));
  }
  return stops[stops.length - 1][1];
}

// ---------- paredes de cañón con estratos ----------
// palette: lista de colores para las bandas; mode: 'slot' (vetas onduladas),
// 'bands' (bandas anchas), 'fine' (estratos finos de la garganta profunda)
export function strataTexture({ w = 1024, h = 2048, palette, mode = 'bands', seed = 3, bandCount = 9, depthBlue = 0 } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  const n = makeNoise(seed, 64), n2 = makeNoise(seed + 11, 64);
  const cols = palette.map(hex);
  const blue = hex('#1d2f9e');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      let col;
      if (mode === 'slot') {
        // vetas ondulantes verticales/diagonales tipo arenisca
        const warp = n.fbm(u * 6, v * 3, 4) * 3.0;
        const vein = Math.sin((u * 18 + warp * 2.2 + v * 2) * Math.PI);
        const band = n2.fbm(u * 3, v * 8 + warp, 3);
        const t = band * 0.7 + 0.15;
        col = gradientAt(cols.map((cc, i) => [i / (cols.length - 1), cc]), t);
        const vv = Math.pow(Math.abs(vein), 18);
        col = mix(col, [255, 170, 150], vv * 0.55);
        col = mix(col, [60, 10, 20], Math.pow(Math.max(0, -vein), 30) * 0.5);
      } else if (mode === 'fine') {
        const warp = n.fbm(u * 2, v * 4, 4) * 0.08 + n2(u * 40, v * 2) * 0.004;
        const t = (v + warp) * bandCount;
        const k = Math.floor(t), f = t - k;
        const ci = Math.floor(n(k * 3.17, 1.3) * cols.length * 0.999 + k) % cols.length;
        col = cols[ci].slice();
        // líneas finas de estrato
        const line = Math.pow(Math.abs(Math.sin(t * Math.PI * 3 + n.fbm(u * 8, v * 30) * 4)), 30);
        col = mix(col, [255, 220, 200], line * 0.35);
        // estrías verticales de erosión
        const streak = n2.fbm(u * 60, v * 1.5, 3);
        col = mix(col, [40, 15, 50], Math.max(0, streak - 0.55) * 1.4);
        col = mix(col, [255, 200, 170], Math.max(0, 0.38 - streak) * 1.2);
        if (f < 0.04) col = mix(col, [30, 10, 30], 0.35);
      } else {
        // bandas anchas horizontales con manchas (pared naranja del borde)
        const warp = n.fbm(u * 3, v * 2, 4) * 0.12;
        const t = (v + warp) * bandCount;
        const k = Math.floor(t), f = t - k;
        col = cols[k % cols.length].slice();
        const next = cols[(k + 1) % cols.length];
        col = mix(col, next, Math.pow(f, 8));
        const mottle = n2.fbm(u * 10, v * 14, 4);
        col = mix(col, [70, 20, 10], Math.max(0, 0.45 - mottle) * 0.9);
        col = mix(col, [255, 210, 140], Math.max(0, mottle - 0.62) * 1.0);
        if (f > 0.96) col = mix(col, [60, 20, 10], 0.4);
      }
      if (depthBlue > 0) {
        const fade = clamp((v - (1 - depthBlue)) / depthBlue, 0, 1);
        col = mix(col, blue, Math.pow(fade, 0.8));
      }
      const i = (y * w + x) * 4;
      d[i] = clamp(col[0]); d[i + 1] = clamp(col[1]); d[i + 2] = clamp(col[2]); d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------- grava / balasto ----------
export function gravelTexture({ w = 1024, h = 1024, seed = 5, palette = ['#c98a5e', '#b06b4a', '#d9a27a', '#8e5a44', '#9a8f8a', '#c8b9ad', '#7f6d66', '#e0b493'], bg = '#6a4434', count = 7000, rmin = 4, rmax = 12 } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const r = rng(seed);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    const x = r() * w, y = r() * h, rad = rmin + Math.pow(r(), 1.8) * (rmax - rmin);
    const col = palette[Math.floor(r() * palette.length)];
    for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const cx = x + dx, cy = y + dy;
      if (cx < -rmax || cx > w + rmax || cy < -rmax || cy > h + rmax) continue;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(r() * 6.28);
      const sx = 1 + r() * 0.6;
      // sombra
      ctx.fillStyle = 'rgba(20,8,4,0.55)';
      ctx.beginPath(); ctx.ellipse(2, 3, rad * sx, rad, 0, 0, 6.283); ctx.fill();
      const g = ctx.createRadialGradient(-rad * 0.35, -rad * 0.4, rad * 0.1, 0, 0, rad * 1.1);
      const [R, G, B] = hex(col);
      g.addColorStop(0, `rgb(${clamp(R + 45)},${clamp(G + 40)},${clamp(B + 35)})`);
      g.addColorStop(0.6, col);
      g.addColorStop(1, `rgb(${R * 0.55 | 0},${G * 0.5 | 0},${B * 0.5 | 0})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, rad * sx, rad, 0, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  }
  return c;
}

// ---------- arena del desierto ----------
export function sandTexture({ w = 1024, h = 1024, seed = 9, base = '#e0954f', dark = '#c06a32', light = '#f2b878', specks = true } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  const n = makeNoise(seed, 32);
  const B = hex(base), D = hex(dark), L = hex(light);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = n.fbm(x / w * 8, y / h * 8, 5);
    let col = v < 0.5 ? mix(D, B, v * 2) : mix(B, L, (v - 0.5) * 2);
    const i = (y * w + x) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (specks) {
    const r = rng(seed + 1);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(120,50,20,0.5)' : 'rgba(255,220,170,0.5)';
      ctx.beginPath(); ctx.arc(r() * w, r() * h, 1 + r() * 2.5, 0, 6.28); ctx.fill();
    }
  }
  return c;
}

// ---------- madera (tablones) ----------
export function planksTexture({ w = 1024, h = 1024, planks = 8, base = '#8a5a3c', seed = 4, gap = '#2a160c', vertical = false, grain = 0.25 } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const r = rng(seed), n = makeNoise(seed, 64);
  const [R, G, B] = hex(base);
  const pw = (vertical ? w : h) / planks;
  const img = ctx.createImageData(w, h), d = img.data;
  const shade = Array.from({ length: planks }, () => 0.8 + r() * 0.35);
  const offs = Array.from({ length: planks }, () => r() * 100);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = vertical ? x : y, b = vertical ? y : x;
    const k = Math.floor(a / pw), f = (a % pw) / pw;
    const s = shade[k];
    const gr = n.fbm(b / 300 + offs[k], f * 2 + k * 3.1, 4);
    const lines = Math.pow(Math.abs(Math.sin((gr * 18 + f * 3) * Math.PI)), 6);
    let m = s * (1 - grain * lines) * (0.9 + gr * 0.2);
    if (f < 0.03 || f > 0.97) m *= 0.35;
    const i = (y * w + x) * 4;
    d[i] = clamp(R * m); d[i + 1] = clamp(G * m); d[i + 2] = clamp(B * m); d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // juntas transversales y clavos
  ctx.fillStyle = gap;
  for (let k = 0; k < planks; k++) {
    const pos = (offs[k] * 7) % (vertical ? h : w);
    if (vertical) ctx.fillRect(k * pw, pos, pw, 3); else ctx.fillRect(pos, k * pw, 3, pw);
    ctx.fillStyle = 'rgba(30,20,15,0.8)';
    for (const dd of [-10, 10]) {
      if (vertical) { ctx.beginPath(); ctx.arc(k * pw + pw * 0.3, pos + dd, 2.5, 0, 6.28); ctx.arc(k * pw + pw * 0.7, pos + dd, 2.5, 0, 6.28); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(pos + dd, k * pw + pw * 0.3, 2.5, 0, 6.28); ctx.arc(pos + dd, k * pw + pw * 0.7, 2.5, 0, 6.28); ctx.fill(); }
    }
    ctx.fillStyle = gap;
  }
  return c;
}

// ---------- traviesa ----------
export function sleeperTexture({ base = '#7a6a5e', seed = 2 } = {}) {
  return planksTexture({ w: 512, h: 128, planks: 1, base, seed, grain: 0.45 });
}

// ---------- cielo con nubes ----------
export function skyTexture({ w = 2048, h = 1024, seed = 12, top = '#2a62d2', mid = '#4f8ee8', hor = '#a6c6f0', clouds = 30 } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top); g.addColorStop(0.25, top); g.addColorStop(0.43, mid); g.addColorStop(0.5, hor); g.addColorStop(1, hor);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  // cúmulos estilizados
  for (let i = 0; i < clouds; i++) {
    const cx = r() * w, cy = h * (0.12 + Math.sqrt(r()) * 0.34), s = 30 + r() * 100;
    const puffs = 6 + Math.floor(r() * 8);
    for (const dx of [0, w, -w]) {
      for (let p = 0; p < puffs; p++) {
        const px = cx + dx + (r() - 0.5) * s * 3.2, py = cy + (r() - 0.6) * s * 0.6, pr = s * (0.35 + r() * 0.5);
        const gg = ctx.createRadialGradient(px, py - pr * 0.3, pr * 0.1, px, py, pr);
        gg.addColorStop(0, 'rgba(255,255,255,0.95)');
        gg.addColorStop(0.55, 'rgba(245,248,255,0.75)');
        gg.addColorStop(1, 'rgba(220,232,250,0)');
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.ellipse(px, py, pr * 1.6, pr * 0.75, 0, 0, 6.283); ctx.fill();
      }
      // base sombreada
      ctx.fillStyle = 'rgba(160,185,225,0.25)';
      ctx.beginPath(); ctx.ellipse(cx + dx, cy + s * 0.25, s * 1.9, s * 0.18, 0, 0, 6.283); ctx.fill();
    }
  }
  return c;
}

// ---------- fachada de ladrillo con ventanas en arco ----------
export function brickFacade({ w = 1024, h = 1024, rows = 4, cols = 6, seed = 8, brick = '#a8432f', trim = '#efe3cf', glass = '#2a3550' } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const r = rng(seed);
  ctx.fillStyle = brick; ctx.fillRect(0, 0, w, h);
  // ladrillos
  const bh = 10, bw = 28;
  for (let y = 0; y < h; y += bh) {
    const off = (y / bh) % 2 ? bw / 2 : 0;
    for (let x = -bw; x < w + bw; x += bw) {
      const v = 0.85 + r() * 0.3;
      const [R, G, B] = hex(brick);
      ctx.fillStyle = `rgb(${R * v | 0},${G * v | 0},${B * v | 0})`;
      ctx.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
    }
  }
  // cornisas
  const fh = h / rows;
  ctx.fillStyle = trim;
  for (let i = 0; i <= rows; i++) ctx.fillRect(0, i * fh - 6, w, 10);
  // ventanas en arco
  const cw = w / cols;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const x = j * cw + cw * 0.28, y = i * fh + fh * 0.22, ww = cw * 0.44, hh = fh * 0.6;
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.moveTo(x - 6, y + hh + 6); ctx.lineTo(x - 6, y + ww / 2); ctx.arc(x + ww / 2, y + ww / 2, ww / 2 + 6, Math.PI, 0); ctx.lineTo(x + ww + 6, y + hh + 6); ctx.fill();
    const gg = ctx.createLinearGradient(0, y, 0, y + hh);
    gg.addColorStop(0, '#5f7cb0'); gg.addColorStop(0.5, glass); gg.addColorStop(1, '#1a2133');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.moveTo(x, y + hh); ctx.lineTo(x, y + ww / 2); ctx.arc(x + ww / 2, y + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(x + ww, y + hh); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + ww / 2, y); ctx.lineTo(x + ww / 2, y + hh); ctx.moveTo(x, y + hh * 0.55); ctx.lineTo(x + ww, y + hh * 0.55); ctx.stroke();
    ctx.fillStyle = trim; ctx.fillRect(x - 10, y + hh + 4, ww + 20, 8);
  }
  return c;
}

// ---------- suelo de damero azul/blanco ----------
export function checkerTexture({ n = 8, a = '#f2f4f8', b = '#3d6fd0' } = {}) {
  const s = 512, c = canvas(s, s), ctx = c.getContext('2d');
  const k = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    ctx.fillStyle = (i + j) % 2 ? a : b; ctx.fillRect(i * k, j * k, k, k);
  }
  return c;
}

// ---------- texto / carteles ----------
export function signTexture({ w = 1024, h = 256, bg = '#f4ecd8', lines = [], border = null, radius = 0 }) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    if (radius) { ctx.beginPath(); ctx.roundRect(0, 0, w, h, radius); ctx.fill(); } else ctx.fillRect(0, 0, w, h);
  }
  if (border) {
    ctx.strokeStyle = border.color; ctx.lineWidth = border.width;
    ctx.strokeRect(border.inset, border.inset, w - 2 * border.inset, h - 2 * border.inset);
  }
  for (const L of lines) {
    ctx.save();
    ctx.font = L.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (L.letterSpacing) ctx.letterSpacing = L.letterSpacing;
    if (L.stroke) { ctx.lineWidth = L.strokeWidth || 6; ctx.strokeStyle = L.stroke; ctx.lineJoin = 'round'; ctx.strokeText(L.text, L.x ?? w / 2, L.y); }
    if (L.shadow) { ctx.fillStyle = L.shadow; ctx.fillText(L.text, (L.x ?? w / 2) + 3, L.y + 3); }
    ctx.fillStyle = L.color;
    ctx.fillText(L.text, L.x ?? w / 2, L.y);
    ctx.restore();
  }
  return c;
}

// periódico "The Red Mesa Herald"
export function newspaperCanvas() {
  const w = 512, h = 680, c = canvas(w, h), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#f6ecd4'); g.addColorStop(1, '#e8d8b6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#4a3a2a';
  ctx.textAlign = 'center';
  ctx.font = 'italic 600 44px "Times New Roman", serif';
  ctx.fillText('The Red Mesa Herald', w / 2, 62);
  ctx.fillRect(28, 82, w - 56, 3); ctx.fillRect(28, 90, w - 56, 1.5);
  ctx.font = '700 12px serif'; ctx.fillText('MAY 1880  ·  PRICE ONE CENT  ·  RED MESA TERRITORY', w / 2, 106);
  ctx.fillStyle = '#5a1e14';
  ctx.font = '900 54px "Times New Roman", serif';
  ctx.fillText('THE CLICKETY', w / 2, 175);
  ctx.fillText('CLACK LINE!', w / 2, 232);
  ctx.fillStyle = '#4a3a2a'; ctx.fillRect(28, 256, w - 56, 2);
  // grabado de locomotora
  ctx.strokeStyle = '#3c2e22'; ctx.lineWidth = 3;
  ctx.strokeRect(60, 280, w - 120, 190);
  ctx.save(); ctx.translate(110, 300);
  ctx.beginPath();
  ctx.rect(40, 50, 170, 60); ctx.rect(210, 20, 70, 90); ctx.rect(70, 15, 22, 35);
  ctx.moveTo(40, 110); ctx.lineTo(10, 140); ctx.lineTo(40, 140);
  ctx.stroke();
  for (const [x, rr] of [[80, 22], [140, 32], [215, 32], [265, 20]]) { ctx.beginPath(); ctx.arc(x, 132, rr, 0, 6.28); ctx.stroke(); ctx.beginPath(); ctx.arc(x, 132, rr * 0.3, 0, 6.28); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(60,45,30,0.45)'; ctx.lineWidth = 1.5;
  for (let col = 0; col < 3; col++) for (let i = 0; i < 12; i++) {
    const x = 34 + col * 150, y = 500 + i * 13;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 130 - (i % 4 === 3 ? 50 : 0), y); ctx.stroke();
  }
  return c;
}
