// Personajes 2D dibujados en canvas y montados como planos (billboards) en 3D.
// Proporciones: cabeza circular grande, cuerpo en forma de judía, extremidades
// de trazo fino, contorno negro grueso. Lienzo 512x1024 (pies en y≈930).
import * as THREE from 'three';
import { newspaperCanvas, signTexture } from './textures.js';

const W = 512, H = 1024;
const HEAD = { x: 256, y: 240, r: 128 };
const LINE = 8;
const INK = '#1b1414';
const FEET_Y = 852;

// --------------------------------------------------------------------------
// Catálogo de personajes (vestuario y colores de referencia)
// --------------------------------------------------------------------------
export const CAST = {
  kid: { hat: 'newsboy', hair: '#6b3a1c', outfit: 'vest', color: '#25b2a6', trim: '#126f69', tie: 'neckerchief', pants: '#4a2f22' },
  boss: { hat: 'bowler', hair: '#b9b4ae', outfit: 'suit', color: '#c99a1c', trim: '#7a5a08', tie: 'bow', chain: true, pants: '#3a2a1c', buttons: '#f0c23a' },
  tycoon: { hat: 'top', hair: null, outfit: 'suit', color: '#1f1d24', trim: '#000', tie: 'bow', buttons: '#e8b830', pants: '#1a181e', lapel: '#2c2a33' },
  tycoonPurple: { hat: 'top', hair: null, outfit: 'suit', color: '#5b4470', trim: '#2f2140', tie: 'bow', buttons: '#e8b830', pants: '#3d2c4f', lapel: '#6e5585' },
  conductor: { hat: 'conductor', hair: null, outfit: 'uniform', color: '#1f3566', trim: '#0e1a38', pants: '#16264a', buttons: '#f0c23a' },
  reader: { hat: 'bowlerGrey', hair: '#5a3418', outfit: 'suit', color: '#4a3527', trim: '#2a1c12', tie: 'bow', pants: '#2d2018', buttons: '#2a1c12' },
  agent: { hat: 'bowler', hair: null, outfit: 'vestYellow', color: '#c99a1c', trim: '#7a5a08', tie: 'bow', chain: true, pants: '#3b2a1e', buttons: '#f0c23a' },
  workerA: { hat: 'slouch', hatColor: '#6d5a3a', hair: '#3a2a1a', outfit: 'jacket', color: '#7a6a4a', trim: '#4a3d27', pants: '#4a3a2a' },
  workerB: { hat: 'flat', hatColor: '#4a4a4a', hair: '#3a2a1a', outfit: 'jacket', color: '#5e7d3a', trim: '#2f4a1a', pants: '#3a3a30' },
  workerC: { hat: 'slouch', hatColor: '#5a4a35', hair: '#c9c4bd', beard: '#d8d4cf', outfit: 'jacket', color: '#8a3a2a', trim: '#4a1a10', pants: '#3a2a20', plaid: true },
  workerD: { hat: 'slouch', hatColor: '#7a6040', hair: '#2a1a10', outfit: 'jacket', color: '#4a5a6a', trim: '#2a3440', pants: '#3a3a3a' },
  passengerF1: { hat: 'bonnet', hatColor: '#c9b48a', hair: '#e8e4e0', outfit: 'dress', color: '#8a4aa8', trim: '#4a2060', pants: '#5a2a70' },
  passengerF2: { hat: 'bonnet', hatColor: '#5a6a3a', hair: '#e8e4e0', outfit: 'dress', color: '#3a5a3a', trim: '#1a3a1a', pants: '#2a2a2a' },
  passengerM1: { hat: 'fedora', hatColor: '#c8a870', hair: '#3a2a1a', outfit: 'suit', color: '#3a5a8a', trim: '#1a2a4a', tie: 'bow', pants: '#2a2a3a', buttons: '#ddd' },
  passengerM2: { hat: 'bowler', hair: '#3a2a1a', outfit: 'suit', color: '#6a4a30', trim: '#3a2a1a', tie: 'bow', pants: '#3a2a1a', buttons: '#ddd' },
  bowlerMan: { hat: 'fedora', hatColor: '#c8a870', hair: '#3a2a1a', outfit: 'suit', color: '#3b3b44', trim: '#1a1a20', tie: 'bow', pants: '#2a2a2a', buttons: '#ddd' },
};

// --------------------------------------------------------------------------
// Primitivas de dibujo
// --------------------------------------------------------------------------
function stroke(ctx, w = LINE, col = INK) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
function fillStroke(ctx, fill, w = LINE) { ctx.fillStyle = fill; ctx.fill(); stroke(ctx, w); }
function shade(hexc, k) {
  const v = parseInt(hexc.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f((v >> 16) & 255)},${f((v >> 8) & 255)},${f(v & 255)})`;
}

// Extremidad de dos segmentos. ang: 0 = hacia abajo; positivo gira hacia +x.
function limb(ctx, x, y, a1, a2, l1, l2, w = 9) {
  const x1 = x + Math.sin(a1) * l1, y1 = y + Math.cos(a1) * l1;
  const x2 = x1 + Math.sin(a1 + a2) * l2, y2 = y1 + Math.cos(a1 + a2) * l2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2);
  stroke(ctx, w);
  return { x: x2, y: y2, ang: a1 + a2, ex: x1, ey: y1 };
}

// --------------------------------------------------------------------------
// Caras
// --------------------------------------------------------------------------
function eyeDot(ctx, x, y, r = 9) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = INK; ctx.fill(); }
function line(ctx, pts, w = 7) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); stroke(ctx, w); }
function curve(ctx, x0, y0, cx, cy, x1, y1, w = 7) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); stroke(ctx, w); }
function teeth(ctx, x, y, w, h, n = 4) {
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8); ctx.fillStyle = '#fff'; ctx.fill(); stroke(ctx, 6);
  ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y);
  for (let i = 1; i < n; i++) { const xx = x - w / 2 + (w * i) / n; ctx.moveTo(xx, y - h / 2); ctx.lineTo(xx, y + h / 2); }
  stroke(ctx, 4);
}
function ringEye(ctx, x, y, r = 22, pupil = 7) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill(); stroke(ctx, 6);
  eyeDot(ctx, x, y, pupil);
}

function drawFace(ctx, expr, o) {
  // origen en el centro de la cara (desplazada según la mirada)
  const E = 40; // separación de ojos
  switch (expr) {
    case 'smirk': // párpados caídos, ceja alzada, sonrisa ladeada
      eyeDot(ctx, -E, 2, 8); eyeDot(ctx, E, 2, 8);
      line(ctx, [-E - 18, -8, -E + 16, -6]); line(ctx, [E - 16, -6, E + 18, -8]);
      curve(ctx, -E - 16, -36, -E, -46, -E + 16, -40);
      curve(ctx, E - 16, -30, E, -34, E + 18, -28);
      curve(ctx, -22, 52, 8, 62, 36, 38);
      break;
    case 'smug': // satisfecho, ojos entornados, sonrisa amplia ladeada
      line(ctx, [-E - 16, 0, -E + 16, 0]); line(ctx, [E - 16, 0, E + 16, 0]);
      eyeDot(ctx, -E + 2, 8, 7); eyeDot(ctx, E + 2, 8, 7);
      curve(ctx, -E - 14, -30, -E, -40, -E + 14, -36);
      line(ctx, [E - 16, -36, E + 16, -30]);
      curve(ctx, -30, 44, 5, 66, 40, 40);
      break;
    case 'happy': // ojos ^ ^ y boca abierta
      curve(ctx, -E - 16, 6, -E, -14, -E + 16, 6); curve(ctx, E - 16, 6, E, -14, E + 16, 6);
      ctx.beginPath(); ctx.moveTo(-30, 38); ctx.quadraticCurveTo(0, 84, 30, 38); ctx.closePath(); fillStroke(ctx, '#5a1a1a', 6);
      break;
    case 'content': // ojos cerrados ‿ sonrisa suave
      curve(ctx, -E - 14, 0, -E, 12, -E + 14, 0); curve(ctx, E - 14, 0, E, 12, E + 14, 0);
      curve(ctx, -22, 44, 0, 60, 22, 44);
      break;
    case 'grin': // gran sonrisa con dientes
      eyeDot(ctx, -E, -2); eyeDot(ctx, E, -2);
      curve(ctx, -E - 14, -34, -E, -42, -E + 14, -36); curve(ctx, E - 14, -36, E, -42, E + 14, -34);
      ctx.beginPath(); ctx.moveTo(-48, 30); ctx.quadraticCurveTo(0, 104, 48, 30); ctx.closePath(); fillStroke(ctx, '#fff', 6);
      line(ctx, [-44, 44, 44, 44], 4);
      break;
    case 'wideGrin': // ojos redondos con pupila + sonrisa enorme (orgulloso)
      ringEye(ctx, -E, -4, 21, 8); ringEye(ctx, E, -4, 21, 8);
      ctx.beginPath(); ctx.moveTo(-46, 36); ctx.quadraticCurveTo(0, 100, 46, 36); ctx.closePath(); fillStroke(ctx, '#fff', 6);
      line(ctx, [-42, 48, 42, 48], 4);
      break;
    case 'wink':
      curve(ctx, -E - 16, 2, -E, -14, -E + 16, 2);
      eyeDot(ctx, E, -2);
      curve(ctx, E - 16, -34, E, -44, E + 16, -38);
      ctx.beginPath(); ctx.moveTo(-40, 34); ctx.quadraticCurveTo(0, 90, 44, 30); ctx.closePath(); fillStroke(ctx, '#fff', 6);
      break;
    case 'wince': // > < y dientes apretados
      line(ctx, [-E - 16, -14, -E + 12, 0, -E - 16, 14]); line(ctx, [E + 16, -14, E - 12, 0, E + 16, 14]);
      teeth(ctx, 0, 52, 70, 30, 5);
      break;
    case 'neutral':
      eyeDot(ctx, -E, 0); eyeDot(ctx, E, 0);
      line(ctx, [-16, 52, 16, 52]);
      break;
    case 'blank':
      eyeDot(ctx, -E, 0, 10); eyeDot(ctx, E, 0, 10);
      break;
    case 'stern': // cejas bajas, boca recta
      eyeDot(ctx, -E, 4); eyeDot(ctx, E, 4);
      line(ctx, [-E - 18, -30, -E + 16, -20]); line(ctx, [E - 16, -20, E + 18, -30]);
      line(ctx, [-18, 54, 18, 50]);
      break;
    case 'suspicious': // una ceja arriba, otra baja, boca torcida
      eyeDot(ctx, -E, 4, 8); eyeDot(ctx, E, 2, 9);
      line(ctx, [-E - 18, -22, -E + 16, -16]);
      curve(ctx, E - 18, -30, E, -46, E + 18, -36);
      curve(ctx, -20, 58, 0, 48, 20, 54);
      break;
    case 'angry':
      eyeDot(ctx, -E, 6); eyeDot(ctx, E, 6);
      line(ctx, [-E - 20, -30, -E + 16, -12], 9); line(ctx, [E - 16, -12, E + 20, -30], 9);
      curve(ctx, -22, 60, 0, 44, 22, 60);
      break;
    case 'teeth': // furia contenida
      eyeDot(ctx, -E, 6); eyeDot(ctx, E, 6);
      line(ctx, [-E - 22, -30, -E + 16, -10], 9); line(ctx, [E - 16, -10, E + 22, -30], 9);
      teeth(ctx, 0, 56, 64, 30, 4);
      break;
    case 'yell':
      eyeDot(ctx, -E, 4); eyeDot(ctx, E, 4);
      line(ctx, [-E - 22, -30, -E + 16, -10], 9); line(ctx, [E - 16, -10, E + 22, -30], 9);
      ctx.beginPath(); ctx.ellipse(0, 58, 26, 20, 0, 0, 6.283); fillStroke(ctx, '#3a0c0c', 6);
      break;
    case 'frown':
      eyeDot(ctx, -E, 4); eyeDot(ctx, E, 4);
      line(ctx, [-E - 18, -24, -E + 14, -16]); line(ctx, [E - 14, -16, E + 18, -24]);
      curve(ctx, -22, 62, 0, 46, 22, 62);
      break;
    case 'shock': // ◎ ◎ boca pequeña
      ringEye(ctx, -E, -2, 22, 8); ringEye(ctx, E, -2, 22, 8);
      ctx.beginPath(); ctx.ellipse(0, 58, 10, 12, 0, 0, 6.283); fillStroke(ctx, '#3a0c0c', 5);
      break;
    case 'glasses': // ojos redondos, boca plana (observando)
      ringEye(ctx, -E, -2, 22, 7); ringEye(ctx, E, -2, 22, 7);
      line(ctx, [-14, 56, 14, 56]);
      break;
    case 'scared': // ◎ ◎, bigote/boca ondulada
      ringEye(ctx, -E, -6, 22, 7); ringEye(ctx, E, -6, 22, 7);
      ctx.beginPath(); ctx.moveTo(-30, 52); ctx.bezierCurveTo(-18, 34, -6, 40, 0, 46); ctx.bezierCurveTo(6, 40, 18, 34, 30, 52);
      ctx.bezierCurveTo(18, 44, 6, 48, 0, 54); ctx.bezierCurveTo(-6, 48, -18, 44, -30, 52); ctx.fillStyle = INK; ctx.fill(); stroke(ctx, 4);
      curve(ctx, -8, 76, 0, 70, 8, 76, 5);
      break;
    case 'worried':
      eyeDot(ctx, -E, 4); eyeDot(ctx, E, 4);
      line(ctx, [-E - 16, -18, -E + 14, -28]); line(ctx, [E - 14, -28, E + 16, -18]);
      curve(ctx, -16, 58, 0, 50, 16, 58);
      break;
    case 'hot': // agotado por el calor: párpados caídos, boca ondulada
      line(ctx, [-E - 16, 0, -E + 14, 2]); line(ctx, [E - 14, 2, E + 16, 0]);
      eyeDot(ctx, -E, 8, 6); eyeDot(ctx, E, 8, 6);
      curve(ctx, -E - 14, -28, -E, -20, -E + 14, -24); curve(ctx, E - 14, -24, E, -20, E + 14, -28);
      ctx.beginPath(); ctx.moveTo(-26, 48); ctx.bezierCurveTo(-14, 36, -4, 40, 0, 46); ctx.bezierCurveTo(4, 40, 14, 36, 26, 48);
      ctx.bezierCurveTo(14, 42, 4, 48, 0, 52); ctx.bezierCurveTo(-4, 48, -14, 42, -26, 48); ctx.fillStyle = INK; ctx.fill(); stroke(ctx, 3);
      break;
    case 'sleepy':
      line(ctx, [-E - 16, 2, -E + 14, 2]); line(ctx, [E - 14, 2, E + 16, 2]);
      line(ctx, [-14, 52, 14, 52]);
      break;
    default:
      eyeDot(ctx, -E, 0); eyeDot(ctx, E, 0);
  }
}

// --------------------------------------------------------------------------
// Sombreros
// --------------------------------------------------------------------------
function drawHat(ctx, spec, dir, pose) {
  const R = HEAD.r;
  ctx.save();
  switch (spec.hat) {
    case 'newsboy': {
      // gorra de rayas azul/blanca abultada
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(dir * 6, -R * 0.62, R * 1.02, R * 0.5, dir * -0.06, Math.PI, 0);
      ctx.ellipse(dir * 6, -R * 0.62, R * 1.02, R * 0.2, dir * -0.06, 0, Math.PI);
      ctx.closePath();
      ctx.fillStyle = '#e9edf6'; ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#34508f';
      for (let i = -12; i < 12; i++) {
        ctx.beginPath();
        const x = i * 18 + dir * 6;
        ctx.moveTo(x, -R * 1.2); ctx.quadraticCurveTo(x * 1.15, -R * 0.75, x * 1.08, -R * 0.35); ctx.lineTo(x * 1.08 + 9, -R * 0.35); ctx.quadraticCurveTo(x * 1.15 + 9, -R * 0.75, x + 9, -R * 1.2);
        ctx.fill();
      }
      // sombreado inferior
      const g = ctx.createLinearGradient(0, -R * 1.1, 0, -R * 0.4);
      g.addColorStop(0, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(10,20,60,0.35)');
      ctx.fillStyle = g; ctx.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R);
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(dir * 6, -R * 0.62, R * 1.02, R * 0.5, dir * -0.06, Math.PI, 0);
      ctx.ellipse(dir * 6, -R * 0.62, R * 1.02, R * 0.2, dir * -0.06, 0, Math.PI);
      stroke(ctx, 7);
      // botón superior
      ctx.beginPath(); ctx.ellipse(dir * 8, -R * 1.1, 12, 7, 0, 0, 6.283); fillStroke(ctx, '#34508f', 5);
      // visera
      ctx.beginPath();
      ctx.ellipse(dir * R * 0.45, -R * 0.42, R * 0.5, R * 0.13, dir * 0.12, 0, Math.PI);
      ctx.closePath(); fillStroke(ctx, '#1e2b52', 6);
      break;
    }
    case 'bowler':
    case 'bowlerGrey': {
      const col = spec.hat === 'bowlerGrey' ? '#8d8d90' : '#2e2e33';
      const hi = spec.hat === 'bowlerGrey' ? '#c9c9cc' : '#6a6a72';
      ctx.beginPath(); ctx.ellipse(0, -R * 0.66, R * 1.02, R * 0.2, 0, 0, 6.283); fillStroke(ctx, col, 7);
      ctx.beginPath(); ctx.ellipse(0, -R * 0.72, R * 0.74, R * 0.62, 0, Math.PI, 0); ctx.closePath();
      const g = ctx.createRadialGradient(-dir * R * 0.25, -R * 1.1, 5, 0, -R * 0.8, R * 0.9);
      g.addColorStop(0, hi); g.addColorStop(0.5, col); g.addColorStop(1, shade(col.startsWith('#') ? col : '#2e2e33', 0.6));
      ctx.fillStyle = g; ctx.fill(); stroke(ctx, 7);
      ctx.beginPath(); ctx.moveTo(-R * 0.72, -R * 0.78); ctx.quadraticCurveTo(0, -R * 0.68, R * 0.72, -R * 0.78); stroke(ctx, 10, shade(col, 0.55));
      break;
    }
    case 'top': {
      ctx.beginPath(); ctx.ellipse(0, -R * 0.68, R * 0.95, R * 0.17, 0, 0, 6.283); fillStroke(ctx, '#18171c', 7);
      ctx.beginPath(); ctx.moveTo(-R * 0.6, -R * 0.72); ctx.lineTo(-R * 0.66, -R * 1.75); ctx.quadraticCurveTo(0, -R * 1.85, R * 0.66, -R * 1.75); ctx.lineTo(R * 0.6, -R * 0.72); ctx.quadraticCurveTo(0, -R * 0.62, -R * 0.6, -R * 0.72);
      const g = ctx.createLinearGradient(-R * 0.6, 0, R * 0.6, 0);
      g.addColorStop(0, '#0f0e12'); g.addColorStop(0.3 - dir * 0.1, '#3a3842'); g.addColorStop(1, '#0f0e12');
      ctx.fillStyle = g; ctx.fill(); stroke(ctx, 7);
      ctx.beginPath(); ctx.moveTo(-R * 0.61, -R * 0.82); ctx.lineTo(-R * 0.62, -R * 0.98); ctx.quadraticCurveTo(0, -R * 0.9, R * 0.62, -R * 0.98); ctx.lineTo(R * 0.61, -R * 0.82); ctx.quadraticCurveTo(0, -R * 0.74, -R * 0.61, -R * 0.82);
      fillStroke(ctx, '#e3b23c', 5);
      ctx.beginPath(); ctx.ellipse(0, -R * 1.76, R * 0.66, R * 0.12, 0, 0, 6.283); fillStroke(ctx, '#26252c', 6);
      break;
    }
    case 'conductor': {
      ctx.beginPath(); ctx.moveTo(-R * 0.82, -R * 0.62); ctx.lineTo(-R * 0.98, -R * 1.12); ctx.quadraticCurveTo(0, -R * 1.42, R * 0.98, -R * 1.12); ctx.lineTo(R * 0.82, -R * 0.62); ctx.closePath();
      const g = ctx.createLinearGradient(0, -R * 1.3, 0, -R * 0.6); g.addColorStop(0, '#3b5797'); g.addColorStop(1, '#1d3066');
      ctx.fillStyle = g; ctx.fill(); stroke(ctx, 7);
      ctx.beginPath(); ctx.rect(-R * 0.82, -R * 0.78, R * 1.64, R * 0.16); fillStroke(ctx, '#132147', 5);
      line(ctx, [-R * 0.78, -R * 0.72, R * 0.78, -R * 0.72], 4);
      ctx.beginPath(); ctx.moveTo(-R * 0.75, -R * 0.66); ctx.quadraticCurveTo(dir * R * 0.2, -R * 0.38, R * 0.85, -R * 0.62); ctx.closePath(); fillStroke(ctx, '#0b0b10', 6);
      // insignia dorada
      ctx.beginPath(); ctx.ellipse(dir * 10, -R * 0.95, 20, 13, 0, 0, 6.283); fillStroke(ctx, '#f0c23a', 4);
      line(ctx, [dir * 10 - 40, -R * 0.95, dir * 10 - 22, -R * 0.95], 4); line(ctx, [dir * 10 + 22, -R * 0.95, dir * 10 + 40, -R * 0.95], 4);
      break;
    }
    case 'flat': {
      const c = spec.hatColor || '#555';
      ctx.beginPath(); ctx.ellipse(0, -R * 0.62, R * 0.95, R * 0.42, 0, Math.PI, 0); ctx.closePath(); fillStroke(ctx, c, 7);
      ctx.beginPath(); ctx.ellipse(dir * R * 0.5, -R * 0.6, R * 0.5, R * 0.12, 0, 0, Math.PI); ctx.closePath(); fillStroke(ctx, shade(c, 0.6), 6);
      break;
    }
    case 'slouch': {
      const c = spec.hatColor || '#6d5a3a';
      ctx.beginPath(); ctx.ellipse(0, -R * 0.6, R * 1.18, R * 0.2, dir * 0.05, 0, 6.283); fillStroke(ctx, shade(c, 0.85), 7);
      ctx.beginPath(); ctx.moveTo(-R * 0.7, -R * 0.62); ctx.quadraticCurveTo(-R * 0.75, -R * 1.25, 0, -R * 1.2); ctx.quadraticCurveTo(R * 0.75, -R * 1.25, R * 0.7, -R * 0.62); ctx.closePath(); fillStroke(ctx, c, 7);
      line(ctx, [-R * 0.68, -R * 0.74, R * 0.68, -R * 0.74], 10);
      break;
    }
    case 'fedora': {
      const c = spec.hatColor || '#c8a870';
      ctx.beginPath(); ctx.ellipse(0, -R * 0.62, R * 1.1, R * 0.18, 0, 0, 6.283); fillStroke(ctx, shade(c, 0.9), 7);
      ctx.beginPath(); ctx.moveTo(-R * 0.62, -R * 0.64); ctx.lineTo(-R * 0.6, -R * 1.12); ctx.quadraticCurveTo(0, -R * 1.0, R * 0.6, -R * 1.12); ctx.lineTo(R * 0.62, -R * 0.64); ctx.closePath(); fillStroke(ctx, c, 7);
      ctx.beginPath(); ctx.rect(-R * 0.62, -R * 0.8, R * 1.24, R * 0.14); fillStroke(ctx, '#3a2a1a', 4);
      break;
    }
    case 'bonnet': {
      const c = spec.hatColor || '#c9b48a';
      ctx.beginPath(); ctx.arc(0, -R * 0.15, R * 1.08, Math.PI * 1.08, Math.PI * 1.92); ctx.quadraticCurveTo(0, -R * 0.5, -R * 1.0, -R * 0.5); fillStroke(ctx, c, 7);
      ctx.beginPath(); ctx.arc(dir * R * 0.8, -R * 0.65, 16, 0, 6.283); fillStroke(ctx, '#c94a4a', 4);
      break;
    }
  }
  ctx.restore();
}

// --------------------------------------------------------------------------
// Cuerpo / vestuario
// --------------------------------------------------------------------------
function bodyPath(ctx, x, y, w, h) {
  ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, h, [w * 0.42, w * 0.42, w * 0.5, w * 0.5]);
}

function drawBody(ctx, spec, pose) {
  const bx = 256, by = 352, bw = 200, bh = 248;
  const dir = pose.dir;
  // pantalón (parte baja del cuerpo)
  bodyPath(ctx, bx, by, bw, bh);
  ctx.fillStyle = spec.pants || '#3a2a20'; ctx.fill();
  ctx.save(); bodyPath(ctx, bx, by, bw, bh); ctx.clip();

  if (spec.outfit === 'dress') {
    ctx.fillStyle = spec.color; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = shade(spec.color, 0.75); ctx.fillRect(bx - bw / 2, by + bh * 0.45, bw, bh);
    ctx.fillStyle = '#f2efe8'; ctx.beginPath(); ctx.moveTo(bx - 30, by); ctx.lineTo(bx, by + 60); ctx.lineTo(bx + 30, by); ctx.fill();
  } else {
    // camisa blanca
    ctx.fillStyle = '#f4f1ea'; ctx.fillRect(bx - 50, by, 100, bh * 0.6);
    const top = by - 10, vBottom = by + (spec.outfit === 'uniform' ? 0 : 110);
    const cut = spec.outfit === 'vestYellow' ? bh * 0.86 : (spec.outfit === 'vest' ? bh * 0.72 : bh * 0.74);
    // prenda principal
    ctx.beginPath();
    if (spec.outfit === 'uniform') {
      ctx.rect(bx - bw / 2, top, bw, cut + 20);
    } else {
      ctx.moveTo(bx - bw / 2 - 5, top); ctx.lineTo(bx - 26, top); ctx.lineTo(bx, vBottom); ctx.lineTo(bx + 26, top); ctx.lineTo(bx + bw / 2 + 5, top);
      ctx.lineTo(bx + bw / 2 + 5, by + cut); ctx.lineTo(bx + 8, by + cut + 22); ctx.lineTo(bx, by + cut + 8); ctx.lineTo(bx - 8, by + cut + 22); ctx.lineTo(bx - bw / 2 - 5, by + cut);
      ctx.closePath();
    }
    const g = ctx.createLinearGradient(bx - bw / 2, 0, bx + bw / 2, 0);
    g.addColorStop(0, shade(spec.color, dir > 0 ? 0.78 : 1.08)); g.addColorStop(0.5, spec.color); g.addColorStop(1, shade(spec.color, dir > 0 ? 1.08 : 0.78));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = spec.trim; ctx.stroke();
    if (spec.plaid) {
      ctx.save(); ctx.clip();
      ctx.strokeStyle = 'rgba(20,10,10,0.35)'; ctx.lineWidth = 6;
      for (let i = -10; i < 10; i++) { ctx.beginPath(); ctx.moveTo(bx + i * 24, top); ctx.lineTo(bx + i * 24, by + bh); ctx.moveTo(bx - bw, by + i * 24 + 100); ctx.lineTo(bx + bw, by + i * 24 + 100); ctx.stroke(); }
      ctx.restore();
    }
    // solapas
    if (spec.outfit === 'suit' || spec.outfit === 'vestYellow') {
      ctx.fillStyle = spec.lapel || shade(spec.color, 0.8);
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(bx + s * 26, top); ctx.lineTo(bx + s * 6, vBottom - 6); ctx.lineTo(bx + s * 44, by + 60); ctx.lineTo(bx + s * 56, top); ctx.closePath();
        ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = spec.trim; ctx.stroke();
      }
    }
    if (spec.outfit === 'vest') {
      // ribete y bolsillos
      ctx.strokeStyle = spec.trim; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(bx - 26, top); ctx.lineTo(bx, vBottom); ctx.lineTo(bx + 26, top); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx, vBottom); ctx.lineTo(bx, by + cut + 8); ctx.stroke();
      for (const s of [-1, 1]) { ctx.strokeRect(bx + s * 55 - 22, by + 130, 44, 8); }
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(bx - bw / 2 + 10, top + 10); ctx.lineTo(bx - bw / 2 + 10, by + cut - 6); ctx.moveTo(bx + bw / 2 - 10, top + 10); ctx.lineTo(bx + bw / 2 - 10, by + cut - 6); ctx.stroke(); ctx.setLineDash([]);
    }
    // botones
    const bc = spec.buttons || shade(spec.trim, 0.8);
    const bxs = spec.outfit === 'uniform' ? [-22, 22] : [0];
    for (const ox of bxs) for (let i = 0; i < (spec.outfit === 'uniform' ? 4 : 3); i++) {
      const yy = (spec.outfit === 'uniform' ? by + 35 : vBottom + 12) + i * 38;
      if (yy > by + cut) continue;
      ctx.beginPath(); ctx.arc(bx + ox + (spec.outfit === 'uniform' ? 0 : 9), yy, 7, 0, 6.283); ctx.fillStyle = bc; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    }
    if (spec.outfit === 'uniform') {
      ctx.fillStyle = '#0b0b10'; ctx.fillRect(bx - bw / 2, by + cut - 18, bw, 24);
      ctx.fillStyle = '#f0c23a'; ctx.fillRect(bx - 14, by + cut - 20, 28, 28); ctx.fillStyle = '#0b0b10'; ctx.fillRect(bx - 7, by + cut - 13, 14, 14);
      ctx.fillStyle = '#132147'; ctx.beginPath(); ctx.moveTo(bx - 40, by - 12); ctx.lineTo(bx, by + 22); ctx.lineTo(bx + 40, by - 12); ctx.fill();
    }
    // cadena de reloj
    if (spec.chain) {
      ctx.strokeStyle = '#f4cf4a'; ctx.lineWidth = 4; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(bx - 70, by + 120); ctx.quadraticCurveTo(bx - 35, by + 175, bx + 2, by + 135); ctx.quadraticCurveTo(bx + 40, by + 175, bx + 72, by + 120); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
  bodyPath(ctx, bx, by, bw, bh); stroke(ctx, LINE);

  // cuello: pañuelo / pajarita
  if (spec.tie === 'neckerchief') {
    ctx.beginPath(); ctx.moveTo(bx - 34, by - 6); ctx.lineTo(bx + 34, by - 6); ctx.lineTo(bx + 4, by + 40); ctx.closePath(); fillStroke(ctx, '#d0303a', 5);
    ctx.beginPath(); ctx.moveTo(bx - 4, by + 18); ctx.lineTo(bx - 22, by + 52); ctx.lineTo(bx + 4, by + 44); ctx.closePath(); fillStroke(ctx, '#d0303a', 5);
    ctx.fillStyle = '#fff'; for (const [x, y] of [[-16, 4], [10, 4], [0, 20], [-12, 40]]) { ctx.beginPath(); ctx.arc(bx + x, by + y, 3, 0, 6.283); ctx.fill(); }
  } else if (spec.tie === 'bow') {
    ctx.beginPath(); ctx.moveTo(bx, by + 8); ctx.lineTo(bx - 26, by - 6); ctx.lineTo(bx - 26, by + 22); ctx.closePath(); ctx.moveTo(bx, by + 8); ctx.lineTo(bx + 26, by - 6); ctx.lineTo(bx + 26, by + 22); ctx.closePath();
    fillStroke(ctx, '#121114', 4);
  }
}

// --------------------------------------------------------------------------
// Accesorios
// --------------------------------------------------------------------------
let _paperCanvas = null;
function drawProp(ctx, prop, hand, pose, t) {
  if (!prop) return;
  ctx.save();
  switch (prop.type) {
    case 'saw': { // sierra de arco
      ctx.translate(hand.x, hand.y); ctx.rotate(prop.angle ?? 0.9);
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-8, 40); ctx.lineTo(200, 40); ctx.lineTo(200, 6); stroke(ctx, 9, '#3a3a40');
      ctx.beginPath(); ctx.moveTo(-6, 36); ctx.lineTo(196, 36); stroke(ctx, 4, '#c8ccd4');
      ctx.beginPath(); ctx.roundRect(-20, -12, 26, 46, 8); fillStroke(ctx, '#8a4a22', 5);
      break;
    }
    case 'cane': {
      ctx.beginPath(); ctx.moveTo(hand.x, hand.y - 10); ctx.lineTo(hand.x + (prop.dx ?? 30), FEET_Y); stroke(ctx, 7, '#2a1a10');
      ctx.beginPath(); ctx.arc(hand.x, hand.y - 14, 11, 0, 6.283); fillStroke(ctx, '#e8b830', 4);
      break;
    }
    case 'cup': {
      ctx.translate(hand.x, hand.y);
      ctx.beginPath(); ctx.ellipse(0, 8, 32, 8, 0, 0, 6.283); fillStroke(ctx, '#f4f4f4', 4);
      ctx.beginPath(); ctx.moveTo(-20, -24); ctx.lineTo(-14, 4); ctx.lineTo(14, 4); ctx.lineTo(20, -24); ctx.closePath(); fillStroke(ctx, '#ffffff', 5);
      ctx.beginPath(); ctx.arc(24, -12, 9, -1.4, 1.4); stroke(ctx, 4);
      break;
    }
    case 'mug': {
      ctx.translate(hand.x, hand.y); ctx.rotate(prop.angle ?? 0);
      ctx.beginPath(); ctx.roundRect(-26, -34, 52, 56, 6); fillStroke(ctx, '#2f5fb0', 5);
      ctx.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-14 + (i % 3) * 14, -18 + Math.floor(i / 3) * 22, 3, 0, 6.283); ctx.fill(); }
      ctx.beginPath(); ctx.arc(-30, -6, 13, 1.6, 4.7); stroke(ctx, 6, '#2f5fb0');
      if (prop.spill) {
        ctx.fillStyle = '#6b3a1a';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(10 + i * 9 + Math.sin(t * 20 + i) * 6, -44 - i * 10, 6 - i * 0.6, 0, 6.283); ctx.fill(); }
      }
      break;
    }
    case 'newspaper': {
      if (!_paperCanvas) _paperCanvas = newspaperCanvas();
      const w = prop.w ?? 300, h = w * 680 / 512;
      ctx.translate(prop.x ?? 256, prop.y ?? 610); ctx.rotate(prop.rot ?? 0);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
      ctx.drawImage(_paperCanvas, -w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(80,60,40,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(120,100,70,0.3)'; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
      break;
    }
    case 'hammer': {
      ctx.translate(hand.x, hand.y); ctx.rotate(prop.angle ?? 0);
      ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, -150); stroke(ctx, 10, '#8a5a2a');
      ctx.beginPath(); ctx.roundRect(-38, -175, 76, 34, 6); fillStroke(ctx, '#6c6c74', 6);
      break;
    }
    case 'sign': {
      if (!prop._c) prop._c = signTexture({ w: 360, h: 220, bg: '#e9d6a8', radius: 6, border: { color: '#7a5a3a', width: 6, inset: 10 }, lines: [
        { text: 'ALL ABOARD!', font: '900 56px "Times New Roman", serif', color: '#b0281e', y: 95, stroke: '#3a1a10', strokeWidth: 3 },
        { text: 'VANDERGOLD PALACE LINE', font: '700 20px serif', color: '#4a3020', y: 160 },
      ] });
      ctx.beginPath(); ctx.moveTo(hand.x, hand.y + 40); ctx.lineTo(hand.x - 10, hand.y - 230); stroke(ctx, 10, '#6a4a2a');
      ctx.translate(hand.x - 20, hand.y - 290); ctx.rotate(-0.25);
      ctx.drawImage(prop._c, -180, -110); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(-180, -110, 360, 220);
      break;
    }
    case 'moneybag': {
      ctx.translate(hand.x, hand.y + 40);
      ctx.beginPath(); ctx.moveTo(-14, -40); ctx.quadraticCurveTo(-60, 10, -40, 50); ctx.quadraticCurveTo(0, 70, 40, 50); ctx.quadraticCurveTo(60, 10, 14, -40); ctx.closePath(); fillStroke(ctx, '#9a6a3a', 6);
      ctx.font = '900 46px serif'; ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText('$', 0, 36);
      break;
    }
  }
  ctx.restore();
}

// --------------------------------------------------------------------------
// Dibujo completo de un personaje
// --------------------------------------------------------------------------
export const DEFAULT_POSE = {
  expr: 'neutral', look: 0.25, dir: 1, tilt: 0,
  headDX: 0, headDY: 0, bodyRot: 0, bob: 0,
  armL: [0.25, 0.15], armR: [-0.25, -0.15],
  legL: [0.06, 0], legR: [-0.06, 0],
  sit: 0, faceColor: '#ffffff', steam: 0, sweat: 0, props: [], blush: 0,
};

export function drawCharacter(ctx, spec, poseIn, t = 0) {
  const pose = { ...DEFAULT_POSE, ...poseIn };
  const dir = pose.dir = pose.look >= 0 ? 1 : -1;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  // giro global alrededor de la cadera; crouch baja tronco y cabeza
  const cr = pose.crouch || 0;
  const hip = { x: 256 + (pose.hipDX || 0), y: 585 + cr };
  ctx.translate(0, pose.bob);

  // Piernas: ángulos o, si hay objetivo de pie, cinemática inversa
  const legLen = pose.sit ? [125, 120] : [138, 128];
  const lL = pose.legL, lR = pose.legR;
  const leg = (hx, target, ang, bendSign) => target
    ? ik(ctx, hx, hip.y, target[0], target[1], legLen[0], legLen[1], bendSign)
    : limb(ctx, hx, hip.y, ang[0], ang[1], legLen[0], legLen[1]);
  const kneeDir = pose.kneeDir ?? dir;
  const footL = leg(hip.x - 38, pose.footL, lL, kneeDir);
  const footR = leg(hip.x + 38, pose.footR, lR, kneeDir);
  for (const f of [footL, footR]) { ctx.beginPath(); ctx.ellipse(f.x + dir * 8, f.y + 2, 17, 9, 0, 0, 6.283); fillStroke(ctx, INK, 3); }

  ctx.translate(hip.x, hip.y); ctx.rotate(pose.bodyRot); ctx.translate(-hip.x, -hip.y);
  ctx.translate(pose.hipDX || 0, cr);

  // accesorios por detrás del cuerpo
  const back = (pose.props || []).filter(p => p.behind);
  // brazos: hombros
  const shL = { x: 256 - 90, y: 415 }, shR = { x: 256 + 90, y: 415 };
  const drawArm = (sh, a, target, side) => {
    const h = target ? ik(ctx, sh.x, sh.y, target[0], target[1] - cr, 100, 92, pose.elbowDir?.[side < 0 ? 0 : 1] ?? -side)
      : limb(ctx, sh.x, sh.y, a[0], a[1], 100, 92);
    ctx.beginPath(); ctx.arc(h.x, h.y, 9, 0, 6.283); fillStroke(ctx, '#fff', 4);
    return h;
  };
  const handL0 = pose.handL ? { x: pose.handL[0], y: pose.handL[1] - cr } : fk(shL, pose.armL);
  const handR0 = pose.handR ? { x: pose.handR[0], y: pose.handR[1] - cr } : fk(shR, pose.armR);
  for (const p of back) drawProp(ctx, p, p.hand === 'L' ? handL0 : handR0, pose, t);
  let handL, handR;
  if (pose.armsBehind) { handL = drawArm(shL, pose.armL, pose.handL, -1); handR = drawArm(shR, pose.armR, pose.handR, 1); }

  drawBody(ctx, spec, pose);

  // Cabeza
  ctx.save();
  ctx.translate(HEAD.x + pose.headDX, HEAD.y + pose.headDY);
  ctx.rotate(pose.tilt);
  const R = HEAD.r;
  // pelo (detrás/lado)
  ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283);
  ctx.fillStyle = pose.faceColor; ctx.fill();
  if (spec.hair) {
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.clip();
    ctx.fillStyle = spec.hair;
    ctx.beginPath(); ctx.ellipse(-dir * R * 0.98, -R * 0.15, R * 0.42, R * 0.62, 0, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  // sombreado suave de la cabeza
  const sg = ctx.createRadialGradient(dir * R * 0.3, -R * 0.35, R * 0.2, 0, 0, R * 1.05);
  sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.8, 'rgba(0,0,0,0.0)'); sg.addColorStop(1, 'rgba(60,40,60,0.18)');
  ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fillStyle = sg; ctx.fill();
  if (spec.beard) {
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.clip();
    ctx.fillStyle = spec.beard; ctx.beginPath(); ctx.ellipse(pose.look * 40, R * 0.75, R * 0.85, R * 0.55, 0, 0, 6.283); ctx.fill(); ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); stroke(ctx, LINE);
  if (pose.blush) { ctx.fillStyle = 'rgba(240,120,120,0.35)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(pose.look * 45 + s * 62, 32, 18, 10, 0, 0, 6.283); ctx.fill(); } }
  ctx.save(); ctx.translate(pose.look * 45, 10);
  if (spec.beard) { // boca sobre la barba
    drawFace(ctx, pose.expr, pose);
    ctx.fillStyle = shade(spec.beard, 0.8); ctx.beginPath(); ctx.ellipse(0, 40, 40, 12, 0, 0, Math.PI); ctx.fill();
  } else drawFace(ctx, pose.expr, pose);
  ctx.restore();
  drawHat(ctx, spec, dir, pose);
  // gotas de sudor
  if (pose.sweat) {
    ctx.save(); ctx.translate(-dir * R * 0.75, -R * 0.15 + (pose.sweat % 1) * 0);
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(16, 4, 0, 12); ctx.quadraticCurveTo(-16, 4, 0, -22);
    ctx.fillStyle = '#a9dcff'; ctx.fill(); stroke(ctx, 4, '#2a5a9a');
    ctx.restore();
  }
  // vapor de enfado
  if (pose.steam > 0) {
    for (const s of [-1, 1]) {
      const k = pose.steam, ph = (t * 3 + (s > 0 ? 0.5 : 0)) % 1;
      ctx.save(); ctx.translate(s * (R * 1.05 + ph * 40), -R * 0.55 - ph * 60); ctx.scale(k * (0.7 + ph * 0.6), k * (0.7 + ph * 0.6));
      ctx.globalAlpha = 1 - Math.max(0, ph - 0.6) * 2;
      ctx.beginPath();
      for (const [x, y, r] of [[0, 0, 28], [26, -10, 24], [-24, -8, 22], [6, -28, 22], [-10, 16, 18], [22, 14, 18]]) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283); }
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#c9d2e0'; ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // brazos por delante
  if (!pose.armsBehind) { handL = drawArm(shL, pose.armL, pose.handL, -1); handR = drawArm(shR, pose.armR, pose.handR, 1); }
  for (const p of (pose.props || []).filter(p => !p.behind)) drawProp(ctx, p, p.hand === 'L' ? handL : handR, pose, t);
  ctx.restore();
  // recorte (p. ej. ventana en arco del vagón)
  if (pose.mask) {
    const m = pose.mask;
    ctx.save(); ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    if (m.type === 'arch') { ctx.moveTo(m.x, m.y + m.h); ctx.lineTo(m.x, m.y + m.w / 2); ctx.arc(m.x + m.w / 2, m.y + m.w / 2, m.w / 2, Math.PI, 0); ctx.lineTo(m.x + m.w, m.y + m.h); ctx.closePath(); }
    else ctx.rect(m.x, m.y, m.w, m.h);
    ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  }
}

// cinemática inversa de dos segmentos
function ik(ctx, sx, sy, tx, ty, l1, l2, bend = 1) {
  let dx = tx - sx, dy = ty - sy; let d = Math.hypot(dx, dy);
  const maxd = l1 + l2 - 0.5; if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const base = Math.atan2(dy, dx);
  const ang = base - bend * a;
  const ex = sx + Math.cos(ang) * l1, ey = sy + Math.sin(ang) * l1;
  const x2 = sx + dx, y2 = sy + dy;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(x2, y2); stroke(ctx, 9);
  return { x: x2, y: y2, ex, ey };
}

function fk(sh, a) {
  const x1 = sh.x + Math.sin(a[0]) * 100, y1 = sh.y + Math.cos(a[0]) * 100;
  return { x: x1 + Math.sin(a[0] + a[1]) * 92, y: y1 + Math.cos(a[0] + a[1]) * 92 };
}

// --------------------------------------------------------------------------
// Objeto 3D: plano con textura de canvas + sombra con recorte alfa
// --------------------------------------------------------------------------
export class Character {
  constructor(name, { height = 1.75, castShadow = true, billboard = true } = {}) {
    this.spec = CAST[name];
    this.name = name;
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    // altura visible (cabeza a pies = 805px de 1024)
    const planeH = height * H / (FEET_Y - 112);
    const planeW = planeH * W / H;
    const geo = new THREE.PlaneGeometry(planeW, planeH);
    geo.translate(0, planeH / 2 - planeH * (H - FEET_Y) / H, 0);
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.castShadow = castShadow;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.texture, alphaTest: 0.35 });
    this.mesh.renderOrder = 2;
    this.billboard = billboard;
    this.group = new THREE.Group();
    this.group.add(this.mesh);
    this.pose = { ...DEFAULT_POSE };
    this.tint = 1;
  }
  set(pose, t = 0) {
    this.pose = { ...DEFAULT_POSE, ...pose };
    drawCharacter(this.ctx, this.spec, this.pose, t);
    this.mesh.rotation.z = this.pose.lean || 0;
    this.texture.needsUpdate = true;
  }
  // luz ambiental aplicada al personaje (MeshBasic): multiplica el color
  light(k = 1, warm = [1, 1, 1]) { this.material.color.setRGB(k * warm[0], k * warm[1], k * warm[2]); }
  face(camera) {
    if (!this.billboard) return;
    const p = new THREE.Vector3(); this.group.getWorldPosition(p);
    const q = new THREE.Quaternion(); this.group.getWorldQuaternion(q);
    const yaw0 = new THREE.Euler().setFromQuaternion(q, 'YXZ').y;
    const c = camera.position;
    this.mesh.rotation.y = Math.atan2(c.x - p.x, c.z - p.z) - yaw0;
  }
}
