// Secuencia de planos reconstruida a partir del vídeo de referencia.
// Tiempos en segundos globales (30 fps). Cada plano fija cámara, personajes y objetos.
import * as THREE from 'three';
import { env } from './envs.js';

// ---------------------------------------------------------------- utilidades
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeOut = x => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = x => Math.pow(clamp01(x), 3);
const lerp = (a, b, t) => a + (b - a) * t;

// interpolación por fotogramas clave: keys = [[t, {pos, look, fov, roll}], ...]
function camKeys(camera, keys, t, ease = smooth) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[Math.min(i + 1, keys.length - 1)];
  const u = t1 === t0 ? 1 : ease((t - t0) / (t1 - t0));
  const pos = a.pos.clone().lerp(b.pos, u), look = a.look.clone().lerp(b.look, u);
  camera.position.copy(pos);
  camera.fov = lerp(a.fov ?? 40, b.fov ?? 40, u);
  camera.lookAt(look);
  const roll = lerp(a.roll ?? 0, b.roll ?? 0, u);
  if (roll) camera.rotateZ(roll);
}
// expresión según tabla [[t, expr], ...]
const pick = (tab, t) => { let v = tab[0][1]; for (const [tt, e] of tab) if (t >= tt) v = e; return v; };
function hideAll(e, props = false) { if (e.loco) { e.loco.visible = false; if (e.smoke) e.smoke.visible = false; } if (e.gMat) e.gMat.userData.uniforms.uBandH.value = 2.4; for (const c of Object.values(e.chars)) { c.group.visible = false; c.billboard = true; } if (e.box) { e.box.visible = props; e.flag.visible = props; } }
function show(c, x, y, z) { c.group.visible = true; c.group.position.set(x, y, z); return c; }
// sacudida de cámara determinista
const shake = (t, amp, f = 23) => [Math.sin(t * f) * amp + Math.sin(t * f * 2.3 + 1) * amp * 0.5, Math.cos(t * f * 1.7) * amp];

// poses frecuentes (coordenadas del lienzo 512x1024; pies en y≈852)
const P = {
  stand: { footL: [218, 846], footR: [294, 846] },
  akimbo: { handL: [150, 560], elbowDir: [1, -1] },
  behind: { armsBehind: true, handL: [215, 560], handR: [297, 560] },
};

// ======================================================================
export const SHOTS = [];
const shot = (start, end, envName, update, extra = {}) => SHOTS.push({ start, end, env: () => env(envName), update, ...extra });

// ---------------------------------------------------------------- 1. El chico sierra el carril (0.00–1.85)
shot(0, 1.85, 'slot', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[0, { pos: V(-0.3, 0.72, 3.4), look: V(0.5, 1.45, -20), fov: 58 }], [1.85, { pos: V(-0.35, 0.7, 2.9), look: V(0.5, 1.5, -20), fov: 57 }]], t);
  const saw = Math.sin(t * 2 * Math.PI * 3.2);
  const kid = show(e.chars.kid, -0.55, 0, 0.55);
  kid.set({
    expr: pick([[0, 'smirk'], [0.36, 'happy'], [0.8, 'smug']], t), look: 0.55, tilt: 0.08 + saw * 0.02,
    crouch: 95, hipDX: -10, bodyRot: 0.25, footL: [175, 846], footR: [335, 846], kneeDir: 1,
    handL: [330 + saw * 22, 640], handR: [400 + saw * 22, 620], elbowDir: [1, 1],
    props: [{ type: 'saw', hand: 'R', angle: 0.25 + saw * 0.02 }],
  }, t);
  e.loco.visible = true; e.smoke.visible = true;
  e.loco.rotation.y = Math.PI;
  e.loco.position.set(0, 0, lerp(-46, -34, t / 1.85));
  e.smoke.position.set(0, 4.3, e.loco.position.z + 2.5); e.smoke.update(t);
  e.L.focus(V(-0.5, 0, -2), 10);
});

// ---------------------------------------------------------------- 2. Chico orgulloso frente a la pared (1.85–2.80)
shot(1.85, 2.8, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [
    [1.85, { pos: V(-1.6, 0.8, -0.2), look: V(3, 1.0, -0.5), fov: 48 }],
    [2.3, { pos: V(-1.3, 0.85, 0.6), look: V(3, 1.05, -1.2), fov: 48 }],
    [2.8, { pos: V(0.2, 1.35, 4.2), look: V(1.4, 1.3, -12), fov: 50 }],
  ], t);
  show(e.chars.kid, 2.2, 0, -0.6).set({ expr: 'smirk', look: 0.15, ...P.behind, ...P.stand }, t);
  e.loco.visible = false; e.smoke.visible = false;
  e.L.focus(V(2, 0, -1), 10);
});

// ---------------------------------------------------------------- 3. Pasa la locomotora rozándole (2.80–3.73)
shot(2.8, 3.73, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  const u = (t - 2.8) / 0.93;
  const [sx, sy] = shake(t, u > 0.2 ? 0.03 : 0);
  camKeys(camera, [[2.8, { pos: V(2.9 + sx, 1.25 + sy, 3.6), look: V(0.6, 1.5, -25), fov: 52 }], [3.73, { pos: V(2.5 + sx, 1.3 + sy, 2.6), look: V(0.2, 1.6, -25), fov: 52 }]], t);
  show(e.chars.kid, 2.05, 0, -0.2).set({ expr: u < 0.2 ? 'smug' : 'wince', look: -0.2, ...P.behind, ...P.stand, tilt: u > 0.2 ? -0.06 : 0 }, t);
  e.loco.visible = true; e.smoke.visible = true;
  e.loco.rotation.y = 0;
  e.loco.position.set(0, 0, lerp(16, -24, u));
  e.smoke.position.set(0, 4.3, e.loco.position.z - 2.5); e.smoke.update(t);
  e.L.focus(V(1, 0, -4), 16);
});

// ---------------------------------------------------------------- 4. La garganta: dos compañías compiten (3.73–8.43)
shot(3.73, 8.43, 'gorge', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [
    [3.73, { pos: V(58, 48, 120), look: V(38, -10, -120), fov: 48 }],
    [4.0, { pos: V(36, 26, 60), look: V(-6, -34, -400), fov: 46 }],
    [4.9, { pos: V(30, 18, 0), look: V(-8, -28, -420), fov: 44 }],
    [5.6, { pos: V(16, 12, -62), look: V(4, -14, -130), fov: 46 }],
    [6.6, { pos: V(8, 7, -90), look: V(1, -6, -128), fov: 48 }],
    [7.25, { pos: V(-3, 2.4, -108), look: V(-6, -4, -118), fov: 52 }],
    [7.6, { pos: V(-3.5, 2.6, -111), look: V(-9, -12, -116), fov: 58 }],
    [8.43, { pos: V(-3.2, 1.6, -112), look: V(-12, -40, -114), fov: 62 }],
  ], t);
  // obreros del caballete
  e.workers.forEach((w, i) => { w.group.visible = true; w.set({ expr: 'neutral', look: (i % 2 ? -0.3 : 0.3), ...P.stand, armL: [0.2 + Math.sin(t * 4 + i) * 0.3, 0.2], armR: [-0.3, -0.2] }, t); });
  // grúa girando con una viga
  e.crane.userData.pivot.rotation.y = 0.6 + Math.sin(t * 0.5) * 0.4;
  // obrero caminando por el tablón (tablón en site: (-9,0.4,4), rot 0.5)
  const wk = e.walker; wk.group.visible = t > 6.6;
  const s = clamp01((t - 6.6) / 1.8);
  const dd = -3 + s * 6;
  wk.group.position.set(-9 + 0.479 * dd, 0.55, 4 + 0.878 * dd);
  const st = Math.sin(t * 9);
  wk.set({ expr: 'worried', look: -0.4, footL: [218 + st * 30, 846], footR: [294 - st * 30, 846], handL: [120, 470], handR: [392, 470] }, t);
  e.birds.update(t);
  e.L.focus(camera.position.clone().add(V(0, -6, -12)), 40);
}, { blur: t => (t < 4.0 || (t > 4.6 && t < 5.8) ? 3 : 1) });

// ---------------------------------------------------------------- 5. Sube por la pared y vuela sobre el desierto (8.43–10.00)
shot(8.43, 10.0, 'gorge', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [
    [8.43, { pos: V(24, -24, -300), look: V(60, -18, -300), fov: 50 }],
    [8.85, { pos: V(26, -3, -300), look: V(60, 6, -300), fov: 48 }],
    [9.05, { pos: V(36, 9, -300), look: V(140, 2, -310), fov: 46 }],
    [9.7, { pos: V(150, 7, -320), look: V(400, 2, -340), fov: 46 }],
    [10.0, { pos: V(330, 5, -335), look: V(600, 3, -350), fov: 44 }],
  ], t);
  e.L.focus(camera.position.clone().add(V(20, -5, 0)), 60);
}, { blur: t => (t > 9.55 ? 6 : t < 8.6 ? 3 : 1) });

// ---------------------------------------------------------------- 6. La estación: "First line in gets it all" (10.00–11.57)
shot(10.0, 11.57, 'station', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [
    [10.0, { pos: V(0, 34, 260), look: V(0, 12, 0), fov: 46 }],
    [10.3, { pos: V(0, 12, 70), look: V(0, 8, -20), fov: 46 }],
    [10.55, { pos: V(0, 5, 26), look: V(0, 4.5, -20), fov: 44 }],
    [10.95, { pos: V(0.5, 2.6, 17), look: V(0.5, 4.4, -10), fov: 50 }],
    [11.57, { pos: V(0.6, 1.75, 6.0), look: V(0.55, 2.5, -6), fov: 48 }],
  ], t);
  const ty = show(e.chars.tycoon, 0.6, 0.35, 1.6);
  ty.set({ expr: pick([[10, 'grin'], [11.3, 'wink']], t), look: 0.15, ...P.stand, armL: [-0.7, -0.3], armR: [0.7 + Math.sin(t * 6) * 0.1, 0.4], props: [{ type: 'moneybag', hand: 'L' }] }, t);
  e.L.focus(V(0, 0, 0), 22);
}, { blur: t => (t < 10.6 ? 6 : 1) });

// ---------------------------------------------------------------- 7. Obreros sentados en la viga (11.57–13.33)
shot(11.57, 13.33, 'gorge', ({ t, camera, env: e }) => {
  hideAll(e);
  const o = e.perch.position;
  // viga en voladizo perpendicular a la pared (x=+45): obreros junto a la roca, el chico en la punta
  e.gMat.userData.uniforms.uBandH.value = 0.55; // estratos finos en el primer plano de la pared
  camKeys(camera, [[11.57, { pos: V(o.x - 3.6, o.y + 1.2, o.z - 6.4), look: V(o.x + 2.6, o.y + 2.4, o.z + 12), fov: 62, roll: -0.08 }], [13.33, { pos: V(o.x - 3.5, o.y + 1.2, o.z - 6.0), look: V(o.x + 2.6, o.y + 2.4, o.z + 12), fov: 61, roll: -0.08 }]], t);
  const sit = { sit: 1, crouch: 40, footL: [200, 900], footR: [300, 905], kneeDir: 1 };
  const xs = [0.3, -0.45, -1.2, -2.7];
  e.sitters.forEach((c, i) => {
    c.group.visible = true; c.group.position.set(xs[i], -0.26, -0.4);
    const kidE = pick([[11.57, 'grin'], [12.3, 'happy'], [12.7, 'wideGrin']], t);
    const sw = Math.sin(t * 3 + i * 1.3) * 12;
    const pose = { ...sit, footL: [200 + sw, 905], footR: [300 - sw, 905], look: i === 3 ? 0.1 : 0.35 };
    if (i === 3) c.set({ ...pose, expr: kidE, handL: t > 12.1 && t < 12.6 ? [190, 240] : [190, 600], handR: [330, 600] }, t);
    else c.set({ ...pose, expr: ['smirk', 'neutral', 'happy'][i], handL: [180, 610], handR: [340, 600], props: i === 2 ? [{ type: 'cup', hand: 'R' }] : [] }, t);
  });
  e.L.focus(o.clone().add(V(-3, 0, 0)), 14);
});

// ---------------------------------------------------------------- 8. Llega el jefe (13.33–14.13)
const J0 = -5.82; // junta con hueco en la vía del borde
// jefe asomado a la ventana en arco del vagón: escala del personaje y recorte (px del lienzo)
const WS = 1.4, WPX = 493 / WS;
const WIN = { type: 'arch', x: 256 - 0.36 * WPX, y: 852 - (0.44 + 1.241 * WS) * WPX, w: 0.72 * WPX, h: 0.98 * WPX };
const winFeet = () => 3.21 - 1.241 * WS;
shot(13.33, 14.13, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[13.33, { pos: V(0.15, 0.95, J0 + 4.6), look: V(0, 1.35, J0 - 14), fov: 48 }], [14.13, { pos: V(0.1, 0.92, J0 + 3.7), look: V(0, 1.35, J0 - 14), fov: 48 }]], t);
  const step = Math.sin(t * 7);
  show(e.chars.boss, 0.05, 0, J0 - 1.4).set({ expr: pick([[13.3, 'stern'], [13.85, 'glasses']], t), look: 0.1, footL: [218 + step * 10, 846], footR: [294 - step * 10, 846], ...P.akimbo, props: [{ type: 'cane', hand: 'R', dx: 20 }] }, t);
  show(e.chars.kid, -2.3, 0, J0 - 4.5).set({ expr: 'neutral', look: 0.3, ...P.behind, ...P.stand }, t);
  e.loco.visible = false; e.smoke.visible = false;
  e.L.focus(V(0, 0, J0), 10);
});

// ---------------------------------------------------------------- 9. El jefe examina el hueco (14.13–15.40)
shot(14.13, 15.4, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[14.13, { pos: V(2.3, 0.95, J0 + 0.2), look: V(-3, 0.75, J0 - 0.3), fov: 50 }], [15.4, { pos: V(2.2, 0.95, J0 + 0.15), look: V(-3, 0.77, J0 - 0.3), fov: 49 }]], t);
  const b = show(e.chars.boss, -0.2, 0, J0 - 1.05);
  b.set({ expr: pick([[14.13, 'glasses'], [14.45, 'suspicious'], [14.9, 'frown']], t), look: -0.25, lean: 0.95, tilt: -0.15, ...P.stand, handL: [160, 640], handR: [370, 600] }, t);
  e.L.focus(V(0, 0, J0), 6);
});

// ---------------------------------------------------------------- 10. Se incorpora, furioso (15.40–17.00)
shot(15.4, 17.0, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[15.4, { pos: V(0.95, 0.55, J0 + 2.7), look: V(-0.2, 1.2, J0 - 1.3), fov: 50 }], [16.2, { pos: V(1.05, 0.55, J0 + 2.5), look: V(-0.1, 1.2, J0 - 1.3), fov: 50 }], [17.0, { pos: V(1.9, 0.65, J0 + 1.6), look: V(-0.1, 1.25, J0 - 1.4), fov: 50 }]], t);
  const rise = smooth((t - 15.4) / 0.35);
  show(e.chars.boss, -0.1, 0, J0 - 1.2).set({ expr: pick([[15.4, 'frown'], [15.7, 'angry']], t), look: 0.2, lean: 0.5 * (1 - rise), ...P.stand, ...P.akimbo, props: [{ type: 'cane', hand: 'R', dx: 25 }] }, t);
  e.chars.kid.group.visible = false;
  e.loco.visible = false; e.smoke.visible = false;
  e.L.focus(V(0, 0, J0), 8);
});

// ---------------------------------------------------------------- 11. Se pone morado y grita (17.00–19.50)
shot(17.0, 19.5, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [
    [17.0, { pos: V(-2.4, 1.15, J0 - 1.2), look: V(2.0, 1.4, J0 - 1.5), fov: 46 }],
    [17.9, { pos: V(-2.2, 1.15, J0 - 0.6), look: V(2.0, 1.45, J0 - 1.7), fov: 46 }],
    [18.6, { pos: V(-0.6, 1.2, J0 + 1.6), look: V(0.8, 1.45, J0 - 3.0), fov: 47 }],
    [19.5, { pos: V(1.7, 1.25, J0 + 1.2), look: V(-1.2, 1.45, J0 - 2.6), fov: 48 }],
  ], t);
  const purple = smooth((t - 17.35) / 0.2);
  const face = new THREE.Color('#ffffff').lerp(new THREE.Color('#7a3fc0'), purple);
  const jab = Math.max(0, Math.sin(t * 9)) * (t > 18.6 ? 1 : 0);
  show(e.chars.boss, 0.5, 0, J0 - 1.5).set({
    expr: pick([[17.0, 'teeth'], [18.0, 'frown'], [18.1, 'yell'], [18.3, 'angry'], [18.6, 'yell'], [19.0, 'teeth']], t),
    faceColor: '#' + face.getHexString(), steam: purple, look: pick([[17, 0.1], [18.6, -0.3]], t),
    ...P.stand, ...P.akimbo, handR: [390 + jab * 20, 520 - jab * 40], props: [{ type: 'cane', hand: 'R', dx: 20 }],
  }, t);
  show(e.chars.kid, -1.3, 0, J0 - 2.2).set({ expr: 'smirk', look: 0.3, ...P.behind, ...P.stand }, t);
  e.L.focus(V(0, 0, J0), 8);
});

// ---------------------------------------------------------------- 12. "Pero no cierra ni uno" (19.50–21.30)
shot(19.5, 21.3, 'rim', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[19.5, { pos: V(1.9, 1.25, J0 + 0.9), look: V(-2.2, 1.35, J0 - 2.4), fov: 47 }], [21.0, { pos: V(1.5, 1.2, J0 + 0.5), look: V(-2.2, 1.35, J0 - 2.4), fov: 45 }]], t);
  const white = smooth((t - 19.85) / 0.25);
  const face = new THREE.Color('#7a3fc0').lerp(new THREE.Color('#ffffff'), white);
  show(e.chars.boss, 0.3, 0, J0 - 1.3).set({ expr: pick([[19.5, 'teeth'], [20.75, 'shock']], t), faceColor: '#' + face.getHexString(), steam: 1 - white, look: -0.4, ...P.stand, ...P.akimbo, props: [{ type: 'cane', hand: 'R', dx: 20 }] }, t);
  const shakeHand = t < 20.0 ? Math.sin(t * 20) * 8 : 0;
  show(e.chars.kid, -1.9, 0, J0 - 1.6).set({ expr: pick([[19.5, 'smirk'], [20.1, 'smug']], t), look: 0.4, ...P.stand, handL: [200, 560], handR: t < 20.1 ? [400 + shakeHand, 520] : [330, 590], elbowDir: [1, 1] }, t);
  e.L.focus(V(0, 0, J0), 8);
});

// ---------------------------------------------------------------- 13. La otra compañía tiende carriles (21.30–23.00)
shot(21.3, 23.0, 'deck', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[21.3, { pos: V(-3.0, 10.5, 9), look: V(0.5, 2.5, -10), fov: 52 }], [22.2, { pos: V(-2.6, 8.4, 6.5), look: V(0.2, 1.8, -8), fov: 52 }], [23.0, { pos: V(-2.2, 3.4, 3.6), look: V(-1.2, 0.6, -1.0), fov: 50 }]], t);
  show(e.chars.tycoon, 0.4, 5.8, -12.6).set({ expr: 'grin', look: 0.1, ...P.stand, armL: [-0.5, -0.4], props: [{ type: 'cane', hand: 'R', dx: 10 }] }, t);
  const lay = Math.sin(t * 5) * 15;
  show(e.chars.conductor, -1.0, 0.0, 0.2).set({ expr: 'stern', look: 0.3, crouch: 150, bodyRot: 0.55, hipDX: -20, footL: [170, 846], footR: [320, 846], kneeDir: 1, handL: [380 + lay, 800], handR: [440 + lay, 790], elbowDir: [1, 1] }, t);
  show(e.chars.w1, 2.6, 0, -24).set({ expr: 'neutral', look: -0.3, ...P.stand }, t);
  show(e.chars.w2, -2.4, 0, -30).set({ expr: 'neutral', look: 0.3, ...P.stand }, t);
  e.steam.update(t); e.birds.update(t);
  e.spike.visible = false; e.sparks.visible = false;
  e.L.focus(V(0, 2, -6), 18);
});

// ---------------------------------------------------------------- 14. El revisor se levanta satisfecho (23.00–23.90)
shot(23.0, 23.9, 'deck', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[23.0, { pos: V(-1.4, 1.2, 2.8), look: V(-2.0, 1.45, -1.2), fov: 48 }], [23.9, { pos: V(-1.2, 1.25, 2.3), look: V(-2.1, 1.5, -1.2), fov: 47 }]], t);
  const up = smooth((t - 23.0) / 0.4);
  show(e.chars.conductor, -1.9, 0, -0.1).set({ expr: 'stern', look: 0.25, crouch: 90 * (1 - up), bodyRot: 0.3 * (1 - up), ...P.stand, handL: [150, 640], handR: [360, 640] }, t);
  e.steam.update(t);
  e.spike.visible = false; e.sparks.visible = false;
  e.L.focus(V(-2, 0, 0), 8);
});

// ---------------------------------------------------------------- 15. Juntas perfectamente lisas (23.90–24.90)
shot(23.9, 24.9, 'deck', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[23.9, { pos: V(-0.4, 1.05, -2.2), look: V(-4.0, 1.25, -3.2), fov: 44 }], [24.9, { pos: V(-0.4, 1.05, -5.2), look: V(-4.0, 1.25, -5.0), fov: 44 }]], t, x => x);
  e.steam.update(t);
  e.spike.visible = false; e.sparks.visible = false;
  e.L.focus(V(-3, 0, -2), 8);
});

// ---------------------------------------------------------------- 16. El magnate clava el clavo de oro (24.90–26.30)
shot(24.9, 26.3, 'deck', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[24.9, { pos: V(0.9, 0.85, 7.5), look: V(-0.4, 1.3, -6), fov: 50 }], [26.3, { pos: V(0.75, 1.0, 1.6), look: V(0.0, 1.25, -3), fov: 50 }]], t);
  // golpe a 25.45 y 25.95
  const ph = ((t - 25.05) / 0.5) % 1;
  const swing = t < 25.05 ? 0 : (ph < 0.7 ? -Math.sin(ph / 0.7 * Math.PI / 2) : -1 + (ph - 0.7) / 0.3 * 2);
  const ang = 2.6 + swing * 1.4;
  show(e.chars.tycoon, 0.05, 0, -2.25).set({ expr: pick([[24.9, 'content'], [25.5, 'happy']], t), look: 0.3, ...P.stand, armR: [ang, 0.2], armL: [ang - 0.3, 0.4], props: [{ type: 'hammer', hand: 'R', angle: Math.PI - ang + 0.2 }] }, t);
  show(e.chars.conductor, 3.2, 0, -8).set({ expr: 'stern', look: -0.3, ...P.stand }, t);
  e.spike.visible = true; e.sparks.visible = true;
  const hitPh = (t - 25.4) % 0.5;
  e.sparks.children.forEach((s, i) => {
    const a = i * 2.39, sp = 1.5 + (i % 7) * 0.4, life = hitPh;
    s.visible = t > 25.4 && life < 0.35;
    s.position.set(0.75 + Math.cos(a) * sp * life, 0.35 + (2.2 * life - 6 * life * life) * (1 + (i % 3) * 0.3), -2 + Math.sin(a) * sp * life);
    s.lookAt(s.position.clone().add(V(Math.cos(a), 0.5, Math.sin(a))));
  });
  e.steam.update(t); e.birds.update(t);
  e.L.focus(V(0, 0, -2), 8);
});

// ---------------------------------------------------------------- 17. Vagón Vandergold (26.30–27.05)
shot(26.3, 27.05, 'palace', ({ t, camera, env: e }) => {
  hideAll(e);
  const carX = (t - 26.3) * 4;
  e.car.position.set(carX, 0, 0);
  camKeys(camera, [[26.3, { pos: V(carX - 0.9, 3.2, 10.5), look: V(carX - 0.2, 3.0, 0), fov: 46 }], [27.05, { pos: V(carX - 0.1, 3.15, 6.6), look: V(carX - 0.1, 3.05, 0), fov: 44 }]], t);
  // magnate visto por la ventana central (ventana 4 de 7, x = 0)
  const ty = show(e.chars.tycoonW, carX, 2.0, 1.49); // por delante del cristal, recortado al hueco de la ventana
  ty.billboard = false; ty.mesh.rotation.y = 0;
  ty.set({ expr: 'content', look: 0.1, sit: 1, crouch: 40, footL: [200, 900], footR: [300, 905], handL: [200, 600], handR: [300, 560], mask: { type: 'rect', x: 54, y: 39, w: 404, h: 483 } }, t);
  e.L.focus(V(carX, 2, 0), 12);
});

// ---------------------------------------------------------------- 18. Interior: té sin un ruido (27.05–28.55)
shot(27.05, 28.55, 'palace', ({ t, camera, env: e }) => {
  hideAll(e);
  const R = e.room.position;
  camKeys(camera, [[27.05, { pos: V(R.x + 0.15, 1.75, R.z - 0.8), look: V(R.x, 1.65, R.z - 7), fov: 68 }], [28.8, { pos: V(R.x + 0.1, 1.7, R.z - 1.6), look: V(R.x, 1.65, R.z - 7), fov: 66 }]], t);
  const sip = smooth((t - 27.9) / 0.3);
  show(e.chars.tycoonP, R.x, 0.72, R.z - 5.55).set({ expr: pick([[27.05, 'content'], [28.4, 'sleepy']], t), look: 0.05, sit: 1, crouch: 40, footL: [220, 900], footR: [290, 905], handL: [210, 600], handR: [300 - sip * 40, 540 - sip * 140], props: [{ type: 'cup', hand: 'R' }] }, t);
  e.L.focus(V(R.x, 0, R.z - 5), 8);
});

// ---------------------------------------------------------------- 19. El vagón Short Line traquetea (28.55–29.60)
shot(28.55, 29.6, 'gorge', ({ t, camera, env: e }) => {
  hideAll(e);
  const o = e.line.position;
  const cz = -(t - 28.8) * 7;
  e.car.position.set(0, 0, cz);
  const bump = Math.max(0, Math.sin(t * Math.PI * 6.5)) * 0.04;
  e.car.position.y = bump;
  camKeys(camera, [[28.55, { pos: V(o.x - 16, o.y + 9, o.z + cz - 15), look: V(o.x, o.y + 2.5, o.z + cz + 2), fov: 46 }], [28.85, { pos: V(o.x - 5.8, o.y + 3.6, o.z + cz - 7), look: V(o.x, o.y + 3, o.z + cz + 1), fov: 50 }], [29.6, { pos: V(o.x - 4.4, o.y + 3.4, o.z + cz - 3.8), look: V(o.x, o.y + 3.1, o.z + cz), fov: 48 }]], t);
  const boss = e.chars.boss || (e.chars.boss = e.addChar('boss', 'boss', { height: 1.5 }));
  // ventana 4 de 8 (z ≈ -0.94 rel. al vagón), lado +X
  show(boss, o.x - 1.49, o.y + winFeet() + bump, o.z + cz - 0.94).billboard = false; boss.group.scale.setScalar(WS);
  boss.mesh.rotation.y = -Math.PI / 2;
  boss.set({ expr: 'stern', look: 0.05, sit: 1, crouch: 40, footL: [220, 900], footR: [290, 905], handL: [200, 600], handR: [320, 600], mask: WIN }, t);
  e.L.focus(V(o.x, o.y, o.z + cz), 20);
});

// ---------------------------------------------------------------- 20. "Clickety clack" en la ventana (29.60–31.15)
shot(29.6, 31.15, 'gorge', ({ t, camera, env: e }) => {
  hideAll(e);
  const o = e.line.position;
  const cz = -(t - 28.8) * 7;
  e.car.position.set(0, 0, cz);
  // golpes de las juntas: "clickety" (29.80) "clack" (30.10) y siguiendo el ritmo
  const beat = t => { const k = [29.62, 29.82, 30.1, 30.38, 30.62, 30.9]; let v = 0; for (const b of k) { const d = t - b; if (d > 0 && d < 0.18) v = Math.max(v, Math.sin(d / 0.18 * Math.PI) * (1 - d / 0.18)); } return v; };
  const bump = beat(t);
  e.car.position.y = bump * 0.05;
  const [sx, sy] = shake(t, bump * 0.02, 40);
  camKeys(camera, [[29.6, { pos: V(o.x - 5.0 + sx, o.y + 3.3 + sy + bump * 0.03, o.z + cz - 1.1), look: V(o.x - 1.4, o.y + 3.25, o.z + cz - 0.94), fov: 46 }], [31.15, { pos: V(o.x - 4.6 + sx, o.y + 3.25 + sy + bump * 0.03, o.z + cz - 1.1), look: V(o.x - 1.4, o.y + 3.2, o.z + cz - 0.94), fov: 46 }]], t);
  const boss = e.chars.boss || (e.chars.boss = e.addChar('boss', 'boss', { height: 1.5 }));
  show(boss, o.x - 1.49, o.y + winFeet() + bump * 0.08, o.z + cz - 0.94).billboard = false; boss.group.scale.setScalar(WS);
  boss.mesh.rotation.y = -Math.PI / 2;
  boss.set({ expr: pick([[29.6, 'stern'], [29.8, 'glasses'], [30.1, 'scared']], t), look: -0.15, sweat: t > 30.0 ? 1 : 0, tilt: bump * 0.12, headDY: -bump * 20, sit: 1, crouch: 40, footL: [220, 900], footR: [290, 905], handR: [330, 600], handL: [150, 560 - bump * 30], props: [{ type: 'mug', hand: 'L', spill: bump > 0.2, angle: -0.2 - bump * 0.6 }], mask: WIN }, t);
  e.L.focus(V(o.x, o.y, o.z + cz), 12);
});

// ---------------------------------------------------------------- 21. Titular: "The Clickety Clack Line!" (31.15–33.67)
shot(31.15, 33.67, 'station', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[31.15, { pos: V(-1.2, 1.5, -30.4), look: V(-4.5, 1.3, -30.95), fov: 50 }], [33.0, { pos: V(-2.3, 1.45, -30.6), look: V(-4.5, 1.25, -30.95), fov: 50 }], [33.67, { pos: V(-2.45, 1.42, -30.62), look: V(-4.5, 1.25, -30.95), fov: 50 }]], t);
  const low = smooth((t - 33.35) / 0.25);
  show(e.chars.reader, -4.5, 0, -30.9).set({ expr: low > 0.5 ? 'blank' : 'blank', sweat: low > 0.5 ? 1 : 0, look: 0.1, ...P.stand, handL: [140, 560 + low * 220], handR: [372, 560 + low * 220], props: [{ type: 'newspaper', x: 256, y: 600 + low * 230, w: 310, rot: low * -0.15 }] }, t);
  show(e.chars.bystander, -7.2, 0, -33.2).set({ expr: 'neutral', look: -0.2, ...P.stand }, t);
  for (const p of e.papers) p.visible = false;
  e.tumble.visible = false;
  e.L.focus(V(-5, 0, -31), 12);
});

// ---------------------------------------------------------------- 22. Todos se cambian (33.67–34.90)
shot(33.67, 34.9, 'station', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[33.67, { pos: V(1.5, 2.4, -196.0), look: V(0, 11, -255.0), fov: 52 }], [34.9, { pos: V(1.2, 2.3, -200.0), look: V(-1, 10.5, -255.0), fov: 52 }]], t);
  const w = (t - 33.67);
  show(e.chars.reader, 2.4 + w * 0.6, 0, -201 - w * 1.2).set({ expr: 'stern', look: 0.4, footL: [218 + Math.sin(t * 8) * 25, 846], footR: [294 - Math.sin(t * 8) * 25, 846], handL: [150, 560], handR: [380, 540], props: [{ type: 'newspaper', x: 330, y: 560, w: 220, rot: 0.15 }] }, t);
  e.crowd.forEach((c, i) => {
    if (i > 4) return;
    const st = Math.sin(t * 8 + i);
    show(c, -6 - i * 1.7 - w * 1.4, 0, -214 - (i % 3) * 3).set({ expr: 'neutral', look: -0.5, footL: [218 + st * 25, 846], footR: [294 - st * 25, 846] }, t);
  });
  e.papers.forEach((p, i) => {
    p.visible = true;
    const u = (t * 0.6 + i * 0.37) % 1;
    p.position.set(-8 + i * 3.4 + u * 6, 1 + Math.sin(u * 6 + i) * 2 + u * 5, -210 - i * 2);
    p.rotation.set(t * 2 + i, t * 1.3 + i * 2, t * 0.7);
  });
  e.tumble.visible = false;
  e.L.focus(V(0, 0, -210.0), 20);
});

// ---------------------------------------------------------------- 23. "¡Todos a bordo!" (34.90–36.30)
shot(34.9, 36.3, 'station', ({ t, camera, env: e }) => {
  hideAll(e);
  camKeys(camera, [[34.9, { pos: V(2.2, 1.7, -202.5), look: V(-1.5, 2.6, -214.0), fov: 48 }], [36.3, { pos: V(1.7, 1.6, -204.0), look: V(-1.6, 2.5, -214.0), fov: 47 }]], t);
  show(e.chars.agent, -0.6, 0, -208.5).set({ expr: pick([[34.9, 'grin'], [35.4, 'smug'], [35.9, 'stern']], t), look: 0.1, ...P.stand, handR: [380, 430], handL: [150, 560], props: [{ type: 'sign', hand: 'R' }] }, t);
  e.crowd.forEach((c, i) => {
    const st = Math.sin(t * 7 + i * 2);
    show(c, -2.5 + (i % 4) * 1.1 - (t - 34.9) * 0.6, 0, -211 - Math.floor(i / 4) * 2.2 - (i % 2)).set({ expr: ['shock', 'glasses', 'neutral', 'worried', 'blank'][i % 5], look: -0.4, footL: [218 + st * 20, 846], footR: [294 - st * 20, 846] }, t);
  });
  e.tumble.visible = true;
  e.tumble.position.set(1.8 + (t - 34.9) * 1.1, 0.45 + Math.abs(Math.sin(t * 5)) * 0.2, -207);
  e.tumble.rotation.z = -(t - 34.9) * 2.5;
  e.papers.forEach((p, i) => { p.visible = i < 2; p.position.set(-3 + i * 4 + (t - 34.9) * 1.5, 3 + i + Math.sin(t * 2 + i), -212); p.rotation.set(t * 2 + i, t + i, 0.4); });
  e.L.focus(V(-1, 0, -209.0), 10);
});

// ---------------------------------------------------------------- 24. Calendario: mayo de 1880 (36.30–37.00)
shot(36.3, 37.0, 'rim', ({ t, camera, env: e }) => {
  hideAll(e, true);
  const b = e.box.position;
  const fwd = V(Math.sin(-0.75 + Math.PI), 0, Math.cos(-0.75 + Math.PI)).multiplyScalar(-1);
  camKeys(camera, [[36.3, { pos: V(b.x, 1.4, b.z).addScaledVector(V(-0.68, 0, 0.73), 1.5).add(V(-0.2, 0, 0)), look: V(b.x, 1.28, b.z).add(V(0.05, 0, 0)), fov: 40 }], [37.0, { pos: V(b.x, 1.3, b.z).addScaledVector(V(-0.68, 0, 0.73), 1.4), look: V(b.x, 0.55, b.z), fov: 42 }]], t);
  e.flag.update(t);
  e.loco.visible = false; e.smoke.visible = false;
  e.L.focus(b, 5);
});

// ---------------------------------------------------------------- 25. El chico, agotado por el calor (37.00–37.82)
shot(37.0, 37.83, 'rim', ({ t, camera, env: e }) => {
  hideAll(e, true);
  camKeys(camera, [[37.0, { pos: V(-1.9, 0.95, 2.0), look: V(4.6, 1.1, -6.6), fov: 50 }], [37.83, { pos: V(-1.8, 0.95, 1.8), look: V(4.6, 1.1, -6.6), fov: 50 }]], t);
  const wipe = Math.sin(t * 6) * 15;
  show(e.chars.kid, 1.2, 0, -3.3).set({ expr: 'hot', look: 0.15, sweat: 1, crouch: 160, footL: [190, 846], footR: [330, 830], kneeDir: 1, handL: [140 + wipe, 210], handR: [330, 640], elbowDir: [-1, 1] }, t);
  e.flag.update(t);
  e.loco.visible = false; e.smoke.visible = false;
  e.L.focus(V(2, 0, -3), 7);
});

// ---------------------------------------------------------------- transiciones
export const TRANSITIONS = [
  { at: 1.85, dur: 0.24, type: 'whip', dir: [1, 0], amount: 1.1 },
  { at: 2.8, dur: 0.16, type: 'whip', dir: [-1, 0], amount: 0.6 },
  { at: 3.73, dur: 0.24, type: 'whip', dir: [0, 1], amount: 1.0 },
  { at: 8.43, dur: 0.16, type: 'whip', dir: [0, -1], amount: 0.7 },
  { at: 10.0, dur: 0.2, type: 'push' },
  { at: 11.57, dur: 0.22, type: 'whip', dir: [1, 0], amount: 1.1 },
  { at: 13.33, dur: 0.36, type: 'fade' },
  { at: 14.13, dur: 0.2, type: 'whip', dir: [0, -1], amount: 0.6 },
  { at: 15.4, dur: 0.16, type: 'whip', dir: [0, 1], amount: 0.5 },
  { at: 17.0, dur: 0.2, type: 'whip', dir: [1, 0], amount: 0.8 },
  { at: 19.5, dur: 0.12, type: 'fade' },
  { at: 21.3, dur: 0.3, type: 'whip', dir: [0, -1], amount: 1.2 },
  { at: 23.0, dur: 0.16, type: 'whip', dir: [-1, 0], amount: 0.6 },
  { at: 23.9, dur: 0.2, type: 'whip', dir: [1, 0], amount: 0.9 },
  { at: 24.9, dur: 0.2, type: 'whip', dir: [1, 0], amount: 0.8 },
  { at: 26.3, dur: 0.22, type: 'whip', dir: [1, 0], amount: 1.0 },
  { at: 27.05, dur: 0.2, type: 'push' },
  { at: 28.55, dur: 0.3, type: 'fade' },
  { at: 29.6, dur: 0.16, type: 'push' },
  { at: 31.15, dur: 0.24, type: 'whip', dir: [1, 0], amount: 1.0 },
  { at: 33.67, dur: 0.2, type: 'whip', dir: [-1, 0], amount: 0.8 },
  { at: 34.9, dur: 0.2, type: 'whip', dir: [1, 0], amount: 0.8 },
  { at: 36.3, dur: 0.36, type: 'fade' },
  { at: 37.0, dur: 0.2, type: 'whip', dir: [0, -1], amount: 0.8 },
];
