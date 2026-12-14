// Escenarios 3D. Cada entorno se construye una sola vez (perezoso).
import * as THREE from 'three';
import * as T from './textures.js';
import * as Wd from './world.js';
import { Character } from './characters.js';
import { strataMaterial } from './strata.js';

const cache = {};
export function env(name) {
  if (!cache[name]) cache[name] = BUILDERS[name]();
  return cache[name];
}

function baseEnv({ fog = null, sky = {}, lights = {} } = {}) {
  const scene = new THREE.Scene();
  if (fog) scene.fog = fog;
  const skyM = Wd.makeSky(sky);
  scene.add(skyM);
  const L = Wd.sunLights(scene, lights);
  const chars = {};
  const e = {
    scene, L, sky: skyM, chars, updaters: [],
    addChar(key, name, opts) { const c = new Character(name, opts); scene.add(c.group); chars[key] = c; return c; },
    beforeRender(camera, t) {
      skyM.position.copy(camera.position);
      for (const c of Object.values(chars)) if (c.group.visible) c.face(camera);
      for (const u of e.updaters) u(t, camera);
    },
  };
  return e;
}

function ground(w, d, mat, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 1, 1), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  return m;
}

const PAL = {
  slot: ['#6e141c', '#9a2228', '#b8382f', '#7e1a22', '#c85a42', '#a02a2e'],
  rimWall: ['#f08a30', '#e8742a', '#d85a20', '#c8461c', '#f3a245', '#b23818', '#e06a26'],
  gorge: ['#e8583e', '#f2844e', '#c8402e', '#f4aa62', '#b03a48', '#ff9858', '#7e2c48', '#dc4c38'],
  farWall: ['#6a5aa0', '#5a4a8a', '#7a6ab0', '#4a3a7a', '#8a7ac0', '#5e4e96'],
  mesa: ['#c8643a', '#e08a4a', '#b04a2a', '#d87a40'],
};

const BUILDERS = {
  // ------------------------------------------------------------------ cañón estrecho (plano 1)
  slot() {
    const e = baseEnv({
      fog: new THREE.Fog(0x9a3a2c, 50, 240),
      sky: { seed: 3, top: '#3a6ad0', mid: '#7aa8e8', hor: '#b8d0f0' },
      lights: { sunDir: [-0.45, 1, -0.25], sunI: 3.0, hemiI: 1.5, sky: 0xffc8b8, ground: 0x9a3a24, shadowSize: 18 },
    });
    const { scene } = e;
    scene.add(ground(60, 400, Wd.texMat('slotSand', () => T.sandTexture({ base: '#b5533a', dark: '#7a2a1e', light: '#d07a52', seed: 31 }), { repeat: [8, 50] }), -0.02));
    scene.add(Wd.makeTrack({ len: 260, z0: 12, gap: 0.05, rocks: 10000, rockZone: 26, rockZ0: 8, seed: 3 }));
    // paredes rojas sinuosas
    const slotMat = strataMaterial({ palette: ['#8a1c22', '#b8302e', '#d8584a'], mode: 2, veinColor: '#ffb4a0', shadowColor: '#3a0610' });
    const wl = Wd.makeWall({ len: 420, height: 90, segX: 420, segY: 90, palette: PAL.slot, mat: slotMat, seed: 4, amp: 2.4, ledges: 0.3 });
    wl.position.set(-7.5, -1, -150); scene.add(wl);
    const wr = Wd.makeWall({ len: 420, height: 90, segX: 420, segY: 90, palette: PAL.slot, mat: slotMat, seed: 5, amp: 2.4, ledges: 0.3 });
    wr.rotation.y = Math.PI; wr.position.set(7.5, -1, -150); scene.add(wr);
    const back = Wd.makeWall({ len: 120, height: 110, palette: PAL.slot, mat: slotMat, seed: 6, amp: 3 });
    back.rotation.y = Math.PI / 2; back.position.set(0, -1, -175); scene.add(back);
    // voladizos que estrechan el cielo
    for (const [x, z, s] of [[-6, -30, 1], [6.5, -60, -1], [-6, -100, 1], [6, -130, -1]]) {
      const o = Wd.makeWall({ len: 40, height: 30, palette: PAL.slot, mat: slotMat, seed: 7 + z, amp: 3 });
      o.rotation.z = s * 0.35; o.rotation.y = s > 0 ? 0 : Math.PI; o.position.set(x + s * 4, 50, z); scene.add(o);
    }
    // vegetación
    const r = T.rng(8);
    for (let i = 0; i < 20; i++) { const c = (r() < 0.5 ? Wd.makeCactus(r) : Wd.makeShrub(r, 0x4a7a7a)); c.position.set((r() < 0.5 ? -1 : 1) * (4 + r() * 2.5), 0, 8 - r() * 150); scene.add(c); }
    // postes
    for (let z = 5; z > -200; z -= 26) { const p = Wd.makePole({ h: 7 }); p.position.set(4.4, 0, z); scene.add(p); }
    // tren
    const loco = Wd.makeLocomotive({ cab: 0x2a2a30 });
    loco.rotation.y = 0; scene.add(loco); e.loco = loco;
    const smoke = Wd.makeSmoke({ count: 70, dark: true, rise: 4.5, spread: 1.0, size: 2.6, grow: 4.5, life: 3.0 });
    scene.add(smoke); e.smoke = smoke;
    e.addChar('kid', 'kid', { height: 1.45 });
    e.L.focus(new THREE.Vector3(0, 0, -2), 14);
    return e;
  },

  // ------------------------------------------------------------------ borde del cañón
  rim() {
    const e = baseEnv({
      fog: new THREE.FogExp2(0x6a7ad8, 0.0016),
      sky: { seed: 21 },
      lights: { sunDir: [-0.55, 0.85, 0.45], sunI: 3.0, hemiI: 1.3, ground: 0xe0a070, shadowSize: 14 },
    });
    const { scene } = e;
    const sand = Wd.texMat('rimSand', () => T.sandTexture({ seed: 41 }), { repeat: [6, 60] });
    const g = ground(16, 600, sand, -0.02); g.position.x = 1; g.position.z = -200; scene.add(g);
    scene.add(Wd.makeTrack({ len: 400, z0: 30, gap: 0.04, rocks: 16000, rockZone: 40, rockZ0: 14, seed: 7 }));
    // pared naranja de bandas (lado +X)
    const wall = Wd.makeWall({ len: 600, height: 70, segX: 700, segY: 120, palette: PAL.rimWall, mat: strataMaterial({ palette: PAL.rimWall, mode: 0, bandH: 4.2, shadowColor: '#5a1408' }), seed: 12, amp: 1.2, ledges: 0.9, noiseScale: 3 });
    wall.rotation.y = Math.PI; wall.position.set(8.5, -0.5, -200); scene.add(wall);
    // borde y caída (lado -X)
    const lip = Wd.makeWall({ len: 600, height: 160, segX: 300, segY: 80, palette: PAL.gorge, mat: strataMaterial({ palette: PAL.gorge, mode: 1, bandH: 1.6, depth: [-8, -120], shadowColor: '#3a0a30' }), seed: 13, amp: 1.2 });
    lip.rotation.y = Math.PI; lip.position.set(-6.5, -160, -200); scene.add(lip);
    // pared lejana azul-violeta
    const far = Wd.makeWall({ len: 2000, height: 400, segX: 300, segY: 80, palette: PAL.farWall, mat: strataMaterial({ palette: PAL.farWall, mode: 1, bandH: 4, depth: [-30, -260], shadowColor: '#1a1040', blue: '#2a3aa8' }), seed: 14, amp: 6 });
    far.position.set(-110, -404, -300); scene.add(far);
    const plateau = ground(3000, 3000, Wd.texMat('plateauFar', () => T.sandTexture({ base: '#7a6aa8', dark: '#5a4a88', light: '#9a8ac0', seed: 15 }), { repeat: [30, 30] }), -4);
    plateau.position.x = -1610; scene.add(plateau);
    const abyss = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: 0x1d2f9e, fog: false }));
    abyss.rotation.x = -Math.PI / 2; abyss.position.set(-60, -170, 0); scene.add(abyss);
    // postes y cables junto a la pared
    const pts = [];
    for (let z = 20; z > -380; z -= 24) { const p = Wd.makePole({ h: 7.5 }); p.position.set(4.2, 0, z); scene.add(p); pts.push(new THREE.Vector3(4.2 - 0.7, 7.25, z)); }
    scene.add(Wd.makeWires(pts, 0.6)); scene.add(Wd.makeWires(pts.map(p => p.clone().setX(4.2 + 0.7)), 0.6));
    // vegetación
    const r = T.rng(17);
    for (let i = 0; i < 40; i++) { const c = r() < 0.55 ? Wd.makeCactus(r) : Wd.makeShrub(r, 0x8a9a5a); c.position.set(4.6 + r() * 3.2, 0, 25 - r() * 300); c.scale.setScalar(0.6 + r() * 0.6); scene.add(c); }
    // caballete del puente al fondo de la vía
    for (let i = 0; i < 6; i++) { const tw = Wd.makeTower({ w: 4, d: 3, h: 30, levels: 7, color: 0x5a5050 }); tw.position.set(0, -30, -330 - i * 18); scene.add(tw); }
    const tr = Wd.makeTruss({ len: 120, h: 3, w: 4.2, panels: 20 }); tr.position.set(0, 0, -320); scene.add(tr);
    // caseta verde con termómetro y calendario + bandera azul
    const box = makeStationBox(); box.scale.setScalar(0.7); box.position.set(5.2, 0, -7.0); box.rotation.y = -0.75; scene.add(box); e.box = box;
    const flag = makeFlag(); flag.position.set(6.6, 0, -8.9); scene.add(flag); e.flag = flag;
    // locomotora (plano 3)
    const loco = Wd.makeLocomotive({ cab: 0x5d7a2c }); scene.add(loco); e.loco = loco;
    const smoke = Wd.makeSmoke({ count: 40, dark: true, rise: 3, spread: 0.6, size: 1.8, grow: 3, life: 2.2, drift: [0, 0, 6] }); scene.add(smoke); e.smoke = smoke;
    // pájaros
    e.birds = makeBirds(scene, 4);
    e.addChar('kid', 'kid', { height: 1.45 });
    e.addChar('boss', 'boss', { height: 1.5 });
    return e;
  },

  // ------------------------------------------------------------------ garganta profunda (aéreo)
  gorge() {
    const e = baseEnv({
      fog: new THREE.FogExp2(0x5a78e0, 0.0010),
      sky: { seed: 33, clouds: 30 },
      lights: { sunDir: [-0.55, 0.75, 0.3], sunI: 3.2, hemiI: 1.3, sky: 0xb0c8ff, ground: 0x5060c0, shadowSize: 40 },
    });
    const { scene } = e;
    const gMat = strataMaterial({ palette: PAL.gorge, mode: 1, bandH: 2.4, depth: [-50, -330], shadowColor: '#3a0a30', blue: '#2236b8' });
    e.gMat = gMat;
    const mk = (seed) => Wd.makeWall({ len: 3000, height: 420, segX: 600, segY: 160, palette: PAL.gorge, mat: gMat, seed, amp: 3.5, ledges: 1.0, noiseScale: 2 });
    const wl = mk(21); wl.position.set(-45, -420, -1000); scene.add(wl);
    const wr = mk(22); wr.rotation.y = Math.PI; wr.position.set(45, -420, -1000); scene.add(wr);
    // mesetas superiores: desierto a +X, violeta a -X
    const desert = ground(4000, 4000, Wd.texMat('gorgeDesert', () => T.sandTexture({ seed: 51 }), { repeat: [80, 80] }), 0);
    desert.position.set(45 + 2000, 0, -400); scene.add(desert);
    const pl = ground(4000, 4000, Wd.texMat('gorgePlateau', () => T.sandTexture({ base: '#8a6ab0', dark: '#6a4a90', light: '#a88ac8', seed: 52 }), { repeat: [80, 80] }), 0);
    pl.position.set(-45 - 2000, 0, -400); scene.add(pl);
    const abyss = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial({ color: 0x1a2a98, fog: false }));
    abyss.rotation.x = -Math.PI / 2; abyss.position.y = -400; scene.add(abyss);
    // vía sobre el borde derecho
    const trk = Wd.makeTrack({ len: 900, z0: 200, rocks: 0, ballast: true, seed: 9 }); trk.position.x = 52; scene.add(trk);
    // mesas y pueblo en el desierto (dirección +X)
    const r = T.rng(61);
    for (let i = 0; i < 14; i++) { const m = Wd.makeMesa({ w: 60 + r() * 120, d: 40 + r() * 60, h: 10 + r() * 25, seed: 70 + i, palette: PAL.mesa }); m.position.set(700 + r() * 1200, 0, -400 + (r() - 0.5) * 1800); scene.add(m); }
    e.town = makeTown(); e.town.position.set(520, 0, -350); scene.add(e.town);
    // puentes en arco lejanos (en construcción desde ambos lados)
    for (const [z, f] of [[-520, 0.42], [-760, 0.5]]) {
      const a = Wd.makeArch({ span: 92, rise: 40, depth: 6, to: f, color: 0x3a3238, beam: 0.9, verticals: 22 }); a.position.set(0, -44, z); scene.add(a);
      const b = Wd.makeArch({ span: 92, rise: 40, depth: 6, to: f * 0.9, color: 0x3a3238, beam: 0.9, verticals: 22 }); b.rotation.y = Math.PI; b.position.set(0, -44, z - 6); scene.add(b);
    }
    // torres de andamio lejanas (claras)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const tw = Wd.makeTower({ w: 6, d: 6, h: 260, levels: 26, color: 0xb0a8b8, beam: 0.35, taper: 0.1 }); tw.position.set(-14 + i * 9, -290, -300 - j * 9); scene.add(tw); }
    // caballete cercano en construcción, grúa y obreros
    const site = new THREE.Group(); site.position.set(4, -6, -120); scene.add(site); e.site = site;
    for (const [x, z] of [[-6, 0], [6, 0], [-6, -14], [6, -14]]) { const tw = Wd.makeTower({ w: 3.4, d: 3.4, h: 300, levels: 40, color: 0x7a6e66, beam: 0.18, taper: 0.15 }); tw.position.set(x, -300, z); site.add(tw); }
    const deck = Wd.makeTruss({ len: 30, h: 2.2, w: 15, panels: 10, color: 0x6a5e58 }); deck.position.set(0, -2.2, 8); site.add(deck);
    const planks = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 22), Wd.texMat('sitePlanks', () => T.planksTexture({ planks: 10, base: '#8a6a50', seed: 23 }), { repeat: [1, 2] }));
    planks.position.set(0, 0.1, -6); planks.castShadow = planks.receiveShadow = true; site.add(planks);
    const trk2 = Wd.makeTrack({ len: 22, z0: 5, rocks: 0, ballast: false, seed: 4 }); trk2.position.y = 0.2; site.add(trk2);
    // vigas que sobresalen sobre el vacío
    const beamMat = Wd.texMat('beamWood', () => T.planksTexture({ w: 512, h: 128, planks: 1, base: '#9a7a5a', seed: 25 }), { emissive: 0x4a3020, emissiveIntensity: 0.6 });
    for (const [x, z, l, ry] of [[-7, -2, 12, 0.3], [-6, -10, 10, 0.1], [8, -4, 9, -0.2]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(l, 0.35, 0.45), beamMat); b.position.set(x, 0.3, z); b.rotation.y = ry; b.castShadow = true; site.add(b);
    }
    const crane = Wd.makeCrane({ h: 8, boom: 14, color: 0x6a5a50, boomAngle: 0.6 }); crane.position.set(3, 0.2, -12); site.add(crane); e.crane = crane;
    // tablón largo en picado (plano "can't see the bottom")
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 14), beamMat); plank.position.set(-9, 0.4, 4); plank.rotation.y = 0.5; plank.castShadow = true; site.add(plank); e.plank = plank;
    // obreros diminutos
    const workers = [];
    const wnames = ['workerA', 'workerB', 'workerD', 'workerC', 'workerA', 'workerB'];
    for (let i = 0; i < 6; i++) { const c = new Character(wnames[i], { height: 1.5 }); c.group.position.set(-3 + i * 1.2, 0.2, -4 - (i % 2) * 3); site.add(c.group); c.set({ expr: 'neutral', look: 0.2 }); workers.push(c); e.chars['w' + i] = c; }
    e.workers = workers;
    const walker = new Character('workerA', { height: 1.5 }); site.add(walker.group); e.chars.walker = walker; e.walker = walker;
    // viga horizontal para los obreros sentados (plano 6), adosada a la pared derecha
    const perch = new THREE.Group(); perch.position.set(40.5, -9, -60); scene.add(perch); e.perch = perch;
    const pb = new THREE.Mesh(new THREE.BoxGeometry(16, 0.45, 0.55), beamMat); pb.position.set(-4, 0, 0); pb.castShadow = pb.receiveShadow = true; perch.add(pb);
    const brace = Wd.makeTruss({ len: 12, h: 1.2, w: 1.0, panels: 6, color: 0x4a3e38 }); brace.rotation.y = -Math.PI / 2; brace.position.set(1, -1.3, 0); perch.add(brace);
    const sitters = ['workerA', 'workerB', 'workerC', 'kid'];
    e.sitters = sitters.map((n, i) => { const c = new Character(n, { height: n === 'kid' ? 1.45 : 1.5 }); c.group.position.set(-11.5 + i * 1.5 + (n === 'kid' ? 2.2 : 0), -0.3, -0.4); perch.add(c.group); e.chars['s' + i] = c; return c; });
    // tren Short Line sobre caballete propio (planos V/W)
    const line = new THREE.Group(); line.position.set(-2, -30, -240); scene.add(line); e.line = line;
    for (let i = 0; i < 6; i++) { const tw = Wd.makeTower({ w: 4, d: 4, h: 380, levels: 40, color: 0x6a5048, beam: 0.25, taper: 0.12 }); tw.rotation.y = Math.PI / 2; tw.position.set(0, -380, 40 - i * 22); line.add(tw); }
    const lt = Wd.makeTruss({ len: 160, h: 2.6, w: 4.6, panels: 40, color: 0x5a4038 }); lt.position.set(0, -2.6, 60); line.add(lt);
    const lineTrack = Wd.makeTrack({ len: 160, z0: 60, rocks: 0, ballast: false, seed: 5 }); line.add(lineTrack);
    const car = Wd.makePassengerCar({ kind: 'shortline', len: 15, windows: 8 }); line.add(car); e.car = car;
    e.birds = makeBirds(scene, 5, 30);
    return e;
  },

  // ------------------------------------------------------------------ estación
  station() {
    const e = baseEnv({
      fog: new THREE.Fog(0xc8b8a8, 80, 520),
      sky: { seed: 44 },
      lights: { sunDir: [0.4, 0.8, 0.55], sunI: 2.6, hemiI: 1.35, sky: 0xc8d8ff, ground: 0xb07850, shadowSize: 40, mapSize: 4096 },
    });
    const { scene } = e;
    buildStation(e);
    return e;
  },

  // ------------------------------------------------------------------ puente de la compañía rival
  deck() {
    const e = baseEnv({
      fog: new THREE.FogExp2(0x8a9ae0, 0.0022),
      sky: { seed: 55, clouds: 34 },
      lights: { sunDir: [-0.5, 0.75, 0.5], sunI: 2.8, hemiI: 1.3, shadowSize: 18 },
    });
    buildDeck(e);
    return e;
  },

  // ------------------------------------------------------------------ vagón Vandergold
  palace() {
    const e = baseEnv({
      fog: new THREE.FogExp2(0x6a7ad8, 0.0018),
      sky: { seed: 66 },
      lights: { sunDir: [0.6, 0.7, 0.4], sunI: 2.6, hemiI: 1.1, shadowSize: 14 },
    });
    buildPalace(e);
    return e;
  },
};

// ======================================================================
// piezas auxiliares
// ======================================================================
function makeBirds(scene, n = 4, y = 40) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x2a2a30, side: THREE.DoubleSide, fog: false });
  const birds = [];
  const r = T.rng(77);
  for (let i = 0; i < n; i++) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.9, 0.2, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.9, 0.2, 0), new THREE.Vector3(0, -0.1, 0)]);
    geo.setIndex([0, 1, 3, 1, 2, 3]);
    const b = new THREE.Mesh(geo, mat); b.userData = { x: (r() - 0.5) * 80, z: -60 - r() * 80, y: y + r() * 15, ph: r() * 6 };
    g.add(b); birds.push(b);
  }
  scene.add(g);
  g.update = t => { for (const b of birds) { const u = b.userData; b.position.set(u.x + Math.sin(t * 0.3 + u.ph) * 20, u.y, u.z + Math.cos(t * 0.3 + u.ph) * 10); b.scale.set(1, 1 + Math.sin(t * 9 + u.ph) * 0.8, 1); } };
  return g;
}

function makeTown() {
  const g = new THREE.Group();
  const r = T.rng(91);
  const cols = [0xb8a088, 0xc88a5a, 0x8a6a5a, 0xd8c0a0, 0x7a5a4a];
  for (let i = 0; i < 40; i++) {
    const w = 6 + r() * 10, h = 4 + r() * 10, d = 6 + r() * 10;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), Wd.std(cols[i % cols.length]));
    b.position.set((r() - 0.5) * 120, h / 2, (r() - 0.5) * 200); b.castShadow = b.receiveShadow = true; g.add(b);
  }
  return g;
}

function makeStationBox() {
  const g = new THREE.Group();
  const wood = Wd.texMat('boxGreen', () => T.planksTexture({ w: 512, h: 512, planks: 7, base: '#1f8a5a', seed: 81, grain: 0.35 }), { roughness: 0.7 });
  const dark = Wd.std(0x0e4a30);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.8), wood); body.position.y = 0.35; g.add(body);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.12), wood); back.position.set(0, 1.25, -0.34); g.add(back);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.85), dark); lid.position.set(0, 0.72, 0); g.add(lid);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.4), dark); roof.position.set(0, 1.84, -0.24); g.add(roof);
  // termómetro
  const th = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.8), Wd.texMat('thermo', () => {
    const c = T.canvas(64, 256), x = c.getContext('2d');
    x.fillStyle = '#f2ece0'; x.fillRect(0, 0, 64, 256); x.strokeStyle = '#8a2a20'; x.lineWidth = 4; x.strokeRect(2, 2, 60, 252);
    x.fillStyle = '#d8d8e0'; x.fillRect(26, 20, 12, 200); x.fillStyle = '#c8202a'; x.fillRect(27, 40, 10, 185); x.beginPath(); x.arc(32, 226, 14, 0, 6.28); x.fill();
    x.fillStyle = '#333'; for (let i = 0; i < 14; i++) x.fillRect(40, 30 + i * 13, i % 2 ? 6 : 12, 2);
    return c;
  }));
  th.position.set(-0.38, 1.27, -0.27); g.add(th);
  // calendario mayo 1880
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.66), Wd.texMat('calendar', () => {
    const c = T.canvas(256, 320), x = c.getContext('2d');
    x.fillStyle = '#f4efe4'; x.fillRect(0, 0, 256, 320);
    x.fillStyle = '#c8202a'; x.fillRect(0, 0, 256, 110);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 22px serif'; x.fillText('CALENDAR', 128, 30); x.font = 'italic 14px serif'; x.fillText('for the Year', 128, 50); x.font = '900 34px serif'; x.fillText('1880', 128, 92);
    x.fillStyle = '#c8202a'; x.font = '900 56px "Times New Roman", serif'; x.fillText('MAY', 128, 170);
    x.fillStyle = '#333'; x.font = '12px serif';
    for (let d = 0; d < 31; d++) { const col = (d + 6) % 7, row = Math.floor((d + 6) / 7); x.fillText(String(d + 1), 30 + col * 33, 200 + row * 22); }
    return c;
  }));
  cal.position.set(0.22, 1.27, -0.27); g.add(cal);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), Wd.std(0xc89a5a)); handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.8, 0.3); g.add(handle);
  g.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  return g;
}

function makeFlag() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.2, 8), Wd.std(0x3a2a1a)); pole.position.y = 1.1; g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45, 8, 2), Wd.std(0x2a5ad8, { side: THREE.DoubleSide }));
  cloth.position.set(-0.37, 1.95, 0); g.add(cloth); g.userData.cloth = cloth;
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  g.update = t => { const p = cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(t * 6 + x * 6) * 0.06 * (0.35 - x)); } p.needsUpdate = true; };
  return g;
}

// ---------------------------------------------------------------- estación
function buildStation(e) {
  const { scene } = e;
  const L = 320, Wh = 64; // nave: z de +40 a -280, x ±32
  // suelos
  const wood = Wd.texMat('stationFloor', () => T.planksTexture({ planks: 10, base: '#9a6a44', seed: 33, grain: 0.3 }), { repeat: [10, 30], roughness: 0.8 });
  const f = ground(Wh, L, wood, 0); f.position.z = 40 - L / 2; scene.add(f);
  const outside = ground(1200, 1200, Wd.texMat('stationSand', () => T.sandTexture({ seed: 35 }), { repeat: [40, 40] }), -0.05); scene.add(outside);
  const checker = ground(20, 34, Wd.texMat('checker', () => T.checkerTexture({ n: 8 }), { repeat: [4, 7], roughness: 0.4 }), 0.42);
  checker.position.set(-18, 0, -40); checker.rotation.z = Math.PI / 4 * 0; scene.add(checker); e.checker = checker;
  const andén = new THREE.Mesh(new THREE.BoxGeometry(20, 0.4, 34), Wd.std(0xe8e0d0)); andén.position.set(-18, 0.2, -40); andén.receiveShadow = true; scene.add(andén);
  // escenario del magnate (suelo claro + alfombra roja)
  const marble = ground(30, 30, Wd.texMat('marble', () => T.checkerTexture({ n: 8, a: '#e8e6e2', b: '#d4d0ca' }), { repeat: [6, 6], roughness: 0.3 }), 0.01); marble.position.set(0, 0, 0); scene.add(marble); e.marble = marble;
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(5, 0.35, 3.4), Wd.std(0xc8202a, { roughness: 1 })); carpet.position.set(0.5, 0.17, 1.5); carpet.castShadow = carpet.receiveShadow = true; scene.add(carpet);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.08, 3.45), Wd.std(0x2a3a8a)); trim.position.set(0.5, 0.06, 1.5); scene.add(trim);
  const pile = Wd.makeGoldPile({ w: 10, d: 4, levels: 6 }); pile.position.set(-1, 0, -2.5); scene.add(pile);
  const pile2 = Wd.makeGoldPile({ w: 6, d: 3, levels: 4 }); pile2.position.set(-6, 0, 1); scene.add(pile2);
  for (const [x, y, z, s] of [[-2.5, 1.35, -2.2, 0.8], [-0.8, 1.6, -2.8, 0.8], [1.5, 0.9, -1.2, 0.7], [-1.6, 0.35, 2.5, 1.0], [-4, 0.9, -1.5, 0.7], [-5.5, 0, 2.2, 0.9]]) { const b = Wd.makeMoneyBag(s); b.position.set(x, y, z); b.rotation.y = x * 0.3; scene.add(b); }
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), Wd.texMat('chestWood', () => T.planksTexture({ w: 256, h: 256, planks: 4, base: '#6a3a1a', seed: 37 }))); chest.position.set(-1.6, 0.4, 2.5); chest.castShadow = true; scene.add(chest);
  e.addChar('tycoon', 'tycoon', { height: 1.55 }).group.position.set(0.6, 0.35, 1.6);
  // pancarta y cartela UNION
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.4), Wd.texMat('banner', () => T.signTexture({ w: 1600, h: 400, bg: '#f2ece4', border: { color: '#2a3a8a', width: 14, inset: 8 }, lines: [
    { text: 'FIRST LINE IN', font: '900 150px "Rockwell", "Georgia", serif', color: '#2a3a8a', y: 120, stroke: '#ffffff', strokeWidth: 4, letterSpacing: '4px' },
    { text: 'GETS IT ALL!', font: '900 150px "Rockwell", "Georgia", serif', color: '#c82a2a', y: 290, stroke: '#ffffff', strokeWidth: 4, letterSpacing: '4px' },
  ] }), { roughness: 0.9 }));
  banner.position.set(0, 6.9, -7); banner.scale.setScalar(0.66); scene.add(banner); e.banner = banner;
  const header = new THREE.Mesh(new THREE.BoxGeometry(Wh * 0.62, 2.0, 1.2), Wd.texMat('unionHeader', () => T.signTexture({ w: 2048, h: 120, bg: '#2a2428', lines: [{ text: 'GRAND  UNION  TERMINAL', font: '400 92px "Times New Roman", serif', color: '#b8a888', y: 64, letterSpacing: '40px' }] }), { roughness: 0.6 }));
  header.position.set(0, 9.0, -7.3); scene.add(header);
  // fachadas laterales de ladrillo
  const brick = Wd.texMat('brickSide', () => T.brickFacade({ rows: 4, cols: 6, seed: 8 }), { repeat: [8, 1] });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(2, 22, L), brick); w.position.set(s * (Wh / 2 + 1), 11, 40 - L / 2); w.receiveShadow = true; scene.add(w);
    // arcadas del andén
    for (let z = 36; z > -276; z -= 8) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 7, 12), Wd.std(0x8a3a2a)); c.position.set(s * (Wh / 2 - 4), 3.5, z); c.castShadow = true; scene.add(c); }
    const gal = new THREE.Mesh(new THREE.BoxGeometry(6, 0.6, L), Wd.std(0x6a2a20)); gal.position.set(s * (Wh / 2 - 3), 7.2, 40 - L / 2); gal.castShadow = true; scene.add(gal);
  }
  // edificio principal con torre del reloj al fondo
  const mainB = new THREE.Mesh(new THREE.BoxGeometry(Wh, 30, 14), Wd.texMat('brickMain', () => T.brickFacade({ rows: 5, cols: 10, seed: 9 }), { repeat: [1, 1] }));
  mainB.position.set(0, 15, -288); mainB.castShadow = mainB.receiveShadow = true; scene.add(mainB);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 52, 14), Wd.texMat('brickTower', () => T.brickFacade({ rows: 7, cols: 2, seed: 10 }), {}));
  tower.position.set(0, 26, -282); tower.castShadow = true; scene.add(tower);
  const domeT = new THREE.Mesh(new THREE.SphereGeometry(7.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), Wd.std(0xb04a2a, { roughness: 0.5 })); domeT.position.set(0, 52, -282); scene.add(domeT);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.8, 6, 8), Wd.std(0xd9a640, { metalness: 0.8, roughness: 0.3 })); spire.position.set(0, 61, -282); scene.add(spire);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), Wd.texMat('clock', () => {
    const c = T.canvas(512, 512), x = c.getContext('2d');
    x.fillStyle = '#2a2420'; x.beginPath(); x.arc(256, 256, 256, 0, 6.28); x.fill();
    x.fillStyle = '#f4efe4'; x.beginPath(); x.arc(256, 256, 226, 0, 6.28); x.fill();
    x.fillStyle = '#222'; x.font = '700 44px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.fillText(R[i], 256 + Math.sin(a) * 180, 256 - Math.cos(a) * 180); }
    x.lineCap = 'round'; x.strokeStyle = '#111'; x.lineWidth = 14; x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + 70, 256 + 50); x.stroke();
    x.lineWidth = 9; x.beginPath(); x.moveTo(256, 256); x.lineTo(256 - 40, 256 - 140); x.stroke();
    return c;
  }));
  clock.position.set(0, 40, -274.9); scene.add(clock);
  // bóveda de cristal: arcos metálicos + paneles translúcidos
  const archMat = Wd.std(0x2a2a30, { roughness: 0.5, metalness: 0.6 });
  const R = Wh / 2, y0 = 20;
  for (let z = 40; z > -278; z -= 6) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(R, 0.22, 6, 48, Math.PI), archMat); a.position.set(0, y0, z); a.scale.set(1, 0.55, 1); scene.add(a);
  }
  for (let i = 1; i < 16; i++) {
    const ang = Math.PI * i / 16;
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, L), archMat); l.position.set(Math.cos(ang) * R, y0 + Math.sin(ang) * R * 0.55, 40 - L / 2); scene.add(l);
  }
  const gGeo = new THREE.CylinderGeometry(R, R, L, 48, 1, true, Math.PI / 2, Math.PI);
  gGeo.rotateX(Math.PI / 2); gGeo.scale(1, 0.55, 1);
  const glass = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: 0x9ab8e8, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.set(0, y0, 40 - L / 2); scene.add(glass);
  // fachada exterior (vista de aproximación) con gran ventanal
  const frontMat = Wd.texMat('brickFront', () => T.brickFacade({ rows: 3, cols: 8, seed: 11 }), {});
  const front = new THREE.Group();
  for (const [w, h, x, y] of [[(Wh + 6 - 26) / 2, 22, -(26 / 2 + (Wh + 6 - 26) / 4), 11], [(Wh + 6 - 26) / 2, 22, 26 / 2 + (Wh + 6 - 26) / 4, 11], [26, 6, 0, 19]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), frontMat); m.position.set(x, y, 44); m.castShadow = m.receiveShadow = true; front.add(m);
  }
  const gable = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 3, 48, 1, false, Math.PI / 2, Math.PI), frontMat); gable.rotation.x = Math.PI / 2; gable.scale.set(1, 1, 0.55); gable.position.set(0, 22, 44); front.add(gable);
  scene.add(front); e.front = front;
  // trenes estacionados
  for (const zc of [-50, -225]) {
    const tA = Wd.makeLocomotive({ cab: 0x2a4a2a, trim: 0xd88a2a }); tA.position.set(-27, 0, zc - 10); scene.add(tA);
    const tB = Wd.makeLocomotive({ cab: 0x6a2020, trim: 0xd8b040 }); tB.position.set(27, 0, zc); scene.add(tB);
    for (let i = 0; i < 3; i++) { const c = Wd.makePassengerCar({ kind: i % 2 ? 'shortline' : 'palace', len: 14 }); c.position.set(-27, 0, zc + 5 + i * 15.5); scene.add(c); }
    for (let i = 0; i < 3; i++) { const c = Wd.makePassengerCar({ kind: i % 2 ? 'palace' : 'shortline', len: 14 }); c.position.set(27, 0, zc + 15 + i * 15.5); scene.add(c); }
  }
  for (const x of [-27, 27]) { const t = Wd.makeTrack({ len: 320, z0: 40, rocks: 0, ballast: false, seed: 6 }); t.position.x = x; scene.add(t); }
  // farolas, plantas, bancos
  for (const [x, z] of [[-11, -22], [8, -36], [-8, -66], [8, -66], [-8, 10], [8, 10], [-8, -100], [8, -100]]) { const l = Wd.makeLamp({ h: 4 }); l.position.set(x, 0, z); scene.add(l); }
  const r = T.rng(5);
  for (const [x, z] of [[-10, -35], [10, -45], [-12, -55]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.7, 12), Wd.std(0xb85a2a)); pot.position.set(x, 0.35, z); scene.add(pot);
    for (let i = 0; i < 9; i++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.4, 4), Wd.std(0x2a7a3a, { flatShading: true })); lf.position.set(x + (r() - 0.5) * 0.4, 1.2, z + (r() - 0.5) * 0.4); lf.rotation.set((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2); scene.add(lf); }
  }
  for (const [x, z] of [[-7, -44], [-7, -50], [6, -70]]) {
    const b = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 2.4), Wd.std(0x6a3a1a)); seat.position.y = 0.5; b.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 2.4), Wd.std(0x6a3a1a)); back.position.set(-0.25, 0.85, 0); b.add(back);
    for (const dz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08), Wd.std(0x1a1a1a)); leg.position.set(0, 0.25, dz); b.add(leg); }
    b.position.set(x, 0, z); scene.add(b);
  }
  // guirnaldas rojas, blancas y azules en la fachada
  for (const y of [9, 16]) scene.add(Wd.makeBunting(new THREE.Vector3(-28, y, -280.5), new THREE.Vector3(28, y, -280.5), { n: 30, sag: 1.4, colors: [0xc82a2a, 0xf0f0f0, 0x2a3a8a] }));
  // personajes de la estación
  e.addChar('reader', 'reader', { height: 1.5 });
  e.addChar('bystander', 'passengerM1', { height: 1.55 });
  e.addChar('agent', 'agent', { height: 1.5 });
  const crowd = ['passengerF1', 'passengerM2', 'passengerF2', 'passengerM1', 'bowlerMan', 'passengerF1', 'passengerM2', 'workerD'];
  e.crowd = crowd.map((n, i) => { const c = e.addChar('c' + i, n, { height: 1.45 + (i % 3) * 0.05 }); return c; });
  // periódicos voladores
  e.papers = [];
  const pmat = new THREE.MeshStandardMaterial({ map: T.tex(T.newspaperCanvas()), side: THREE.DoubleSide, roughness: 0.9 });
  for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), pmat); p.castShadow = true; scene.add(p); e.papers.push(p); }
  const posterMat = new THREE.MeshStandardMaterial({ map: T.tex(T.newspaperCanvas()), roughness: 0.9 });
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.25), posterMat); poster.position.set(-2, 4.5, -228); scene.add(poster); e.poster = poster;
  // rodadora (tumbleweed)
  const tw = new THREE.Group();
  const twm = new THREE.LineBasicMaterial({ color: 0x6a4a2a });
  for (let i = 0; i < 60; i++) { const pts = []; const a = r() * 6.28, b = r() * 3.14; for (let k = 0; k < 8; k++) { const u = a + k * 0.5, v = b + Math.sin(k) * 0.6; pts.push(new THREE.Vector3(Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)).multiplyScalar(0.45 + r() * 0.1)); } tw.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), twm)); }
  const twb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), Wd.std(0x7a5a3a, { wireframe: true })); tw.add(twb);
  scene.add(tw); e.tumble = tw;
}

// ---------------------------------------------------------------- puente rival
function buildDeck(e) {
  const { scene } = e;
  const len = 140;
  const deckMat = Wd.texMat('deckPlanks', () => T.planksTexture({ planks: 12, base: '#a06a48', seed: 44, grain: 0.3 }), { repeat: [1, 10], roughness: 0.8 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, len), deckMat); deck.position.set(0, -0.15, -40); deck.receiveShadow = deck.castShadow = true; scene.add(deck);
  // vía azul marino sobre traviesas oscuras
  const trk = Wd.makeTrack({ len, z0: 30, rocks: 0, ballast: false, navy: true, sleeperColor: 0x5a4a44, sleeperGap: 0.75, seed: 8 }); scene.add(trk);
  // celosías bajo el tablero
  for (const x of [-3.6, 3.6]) { const t = Wd.makeTruss({ len, h: 3.2, w: 0.6, panels: 40, color: 0x2a2220 }); t.position.set(x, -3.5, 30); scene.add(t); }
  for (let z = 30; z > -110; z -= 14) { const tw = Wd.makeTower({ w: 7, d: 3, h: 200, levels: 20, color: 0x3a2e2a, beam: 0.3, taper: 0.2 }); tw.position.set(0, -203.5, z); scene.add(tw); }
  // barandillas
  for (const s of [-1, 1]) { const r = Wd.makeRailing({ len, post: 2.0 }); r.position.set(s * 4.4, 0, 30); scene.add(r); }
  // farolas
  for (let z = 20; z > -110; z -= 24) for (const s of [-1, 1]) { const l = Wd.makeLamp({ h: 3.6 }); l.position.set(s * 4.0, 0, z + (s > 0 ? 12 : 0) - 24); scene.add(l); }
  // tirantes desde el mástil de la grúa
  const cables = new THREE.Group();
  const cm = Wd.std(0x15151a, { roughness: 0.6 });
  const top = new THREE.Vector3(1.5, 16, -14);
  for (const p of [[-4.4, 1, 6], [4.4, 1, 6], [-4.4, 1, -2], [4.4, 1, -2], [-4.4, 1, -26], [4.4, 1, -26], [-4.4, 1, -34], [4.4, 1, -34]]) {
    const a = new THREE.Vector3(...p), L = a.distanceTo(top);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, L, 6), cm);
    c.position.copy(a).add(top).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(a).normalize()); cables.add(c);
  }
  scene.add(cables);
  // plataforma elevada con grúa amarilla y vapor
  const plat = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 6), deckMat); plat.position.set(1.5, 5.6, -14); plat.castShadow = plat.receiveShadow = true; scene.add(plat);
  const platRail = Wd.makeRailing({ len: 6, post: 1.5 }); platRail.position.set(5.5, 5.8, -11); scene.add(platRail);
  for (const [x, z] of [[-2, -11.5], [5, -11.5], [-2, -16.5], [5, -16.5]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.6, 0.3), Wd.std(0x2a2220)); leg.position.set(x, 2.8, z); leg.castShadow = true; scene.add(leg); }
  const crane = Wd.makeCrane({ h: 10.5, boom: 6, color: 0xe8b020, boomAngle: 1.2 }); crane.position.set(1.5, 5.8, -15); scene.add(crane); e.crane = crane;
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.6, 16), Wd.std(0x2a2a2a, { metalness: 0.5, roughness: 0.4 })); boiler.position.set(3.5, 6.6, -14); scene.add(boiler);
  const steam = Wd.makeSmoke({ count: 40, dark: false, rise: 3.5, spread: 0.6, size: 1.6, grow: 4, life: 3.2, drift: [-0.6, 0, 0] }); steam.position.set(3.5, 7.5, -14); scene.add(steam); e.steam = steam;
  const piles = new THREE.Mesh(new THREE.BoxGeometry(2, 0.6, 1.2), Wd.texMat('beamWood2', () => T.planksTexture({ w: 512, h: 128, planks: 3, base: '#a87a5a', seed: 26 }), {})); piles.position.set(-1, 6.1, -13); scene.add(piles);
  // banderines
  scene.add(Wd.makeBunting(new THREE.Vector3(-4.0, 4.9, 2), new THREE.Vector3(-4.0, 4.9, -10), { n: 14, sag: 0.6 }));
  scene.add(Wd.makeBunting(new THREE.Vector3(-4.0, 4.9, -10), new THREE.Vector3(4.0, 4.6, -8), { n: 14, sag: 0.8 }));
  scene.add(Wd.makeBunting(new THREE.Vector3(4.0, 4.6, 8), new THREE.Vector3(4.0, 4.6, -4), { n: 14, sag: 0.6 }));
  // carriles sueltos apilados y caja naranja
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), Wd.std(0xe07a20)); box.position.set(3.2, 0.35, -3); box.castShadow = true; scene.add(box);
  // paisaje de mesas estratificadas y fondo del cañón
  const r = T.rng(101);
  for (let i = 0; i < 18; i++) { const m = Wd.makeMesa({ w: 80 + r() * 160, d: 60 + r() * 80, h: 14 + r() * 30, seed: 120 + i, palette: ['#e86a3a', '#f09a5a', '#c84a3a', '#e8b080', '#a84a4a'] }); const a = r() * 6.28, d = 300 + r() * 700; m.position.set(Math.cos(a) * d, -40, Math.sin(a) * d); scene.add(m); }
  const floor = ground(5000, 5000, Wd.texMat('canyonFloor', () => T.strataTexture({ palette: PAL.gorge, mode: 'fine', bandCount: 30, seed: 131, w: 512, h: 512 }), { repeat: [20, 20] }), -60); scene.add(floor);
  // personajes
  e.addChar('tycoon', 'tycoon', { height: 1.5 });
  e.addChar('conductor', 'conductor', { height: 1.5 });
  e.addChar('w1', 'workerB', { height: 1.45 });
  e.addChar('w2', 'workerD', { height: 1.45 });
  // clavo de oro y chispas
  const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.3, 8), Wd.std(0xf2c230, { metalness: 0.9, roughness: 0.2, emissive: 0x6a4a00 })); spike.position.set(0.75, 0.3, -2); scene.add(spike); e.spike = spike;
  const sparks = new THREE.Group(); scene.add(sparks); e.sparks = sparks;
  const sm = new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false });
  for (let i = 0; i < 40; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.12), sm); sparks.add(s); }
  e.birds = makeBirds(scene, 6, 22);
}

// ---------------------------------------------------------------- vagón de lujo
function buildPalace(e) {
  const { scene } = e;
  // exterior: vagón sobre la vía con fondo de cañón
  const car = Wd.makePassengerCar({ kind: 'palace', len: 16, windows: 7 }); car.rotation.y = Math.PI / 2; scene.add(car); e.car = car;
  const trk = Wd.makeTrack({ len: 200, z0: 100, rocks: 0, ballast: true, seed: 12, ballastW: 3.4 }); trk.rotation.y = Math.PI / 2; scene.add(trk);
  const g = ground(400, 400, Wd.texMat('palaceSand', () => T.sandTexture({ seed: 61 }), { repeat: [40, 40] }), -0.02); scene.add(g);
  const r = T.rng(71);
  for (let i = 0; i < 10; i++) { const m = Wd.makeMesa({ w: 80 + r() * 120, d: 60, h: 20 + r() * 20, seed: 140 + i }); m.position.set((r() - 0.5) * 1200, 0, -400 - r() * 400); scene.add(m); }
  // interior (decorado separado, a la izquierda del mundo)
  const room = new THREE.Group(); room.position.set(0, 0, 200); scene.add(room); e.room = room;
  const Wr = 4.0, Lr = 14, Hr = 3.4;
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(Wr, 0.1, Lr), Wd.texMat('ceilWood', () => T.planksTexture({ planks: 8, base: '#d0782a', seed: 72, vertical: true }), { repeat: [1, 3], roughness: 0.6 }));
  ceil.position.y = Hr; room.add(ceil);
  for (let z = -Lr / 2; z < Lr / 2; z += 1.2) { const b = new THREE.Mesh(new THREE.BoxGeometry(Wr, 0.25, 0.18), Wd.std(0x8a3a12)); b.position.set(0, Hr - 0.15, z); room.add(b); }
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(Wr, 0.05, Lr), Wd.std(0x1a2a78, { roughness: 1 })); room.add(carpet);
  const wallMat = Wd.texMat('panelWood', () => T.planksTexture({ planks: 14, base: '#6a2a1a', seed: 73, vertical: true, grain: 0.25 }), { repeat: [2, 1], roughness: 0.5 });
  for (const s of [-1, 1]) {
    // pared con ventanas: segmentos
    for (let z = -Lr / 2; z < Lr / 2; z += 2.4) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, Hr, 1.0), wallMat); p.position.set(s * Wr / 2, Hr / 2, z + 0.5); room.add(p);
      const low = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.1, 1.4), wallMat); low.position.set(s * Wr / 2, 0.55, z + 1.7); room.add(low);
      const hi = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.7, 1.4), wallMat); hi.position.set(s * Wr / 2, Hr - 0.35, z + 1.7); room.add(hi);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 1.4), Wd.std(0xd9a640, { metalness: 0.8, roughness: 0.3 })); frame.position.set(s * Wr / 2, 1.12, z + 1.7); room.add(frame);
    }
    // asientos rojos de respaldo alto
    for (let z = -Lr / 2 + 1.2; z < Lr / 2; z += 2.4) {
      const seat = new THREE.Group();
      const red = Wd.texMat('velvet', () => { const c = T.canvas(256, 256), x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#d0222c'); gr.addColorStop(1, '#a01420'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); x.fillStyle = 'rgba(60,0,10,0.4)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(32 + i * 64, 32 + j * 64, 5, 0, 6.28); x.fill(); } return c; }, { roughness: 0.9 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 0.3), red); back.position.set(0, 1.35, 0); seat.add(back);
      const cush = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.8), red); cush.position.set(0, 0.55, 0.4); seat.add(cush);
      const trimG = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.36), Wd.std(0x2a6a3a)); trimG.position.set(0, 2.45, 0); seat.add(trimG);
      seat.position.set(s * 1.45, 0, z); seat.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; room.add(seat);
    }
  }
  // asiento central del magnate (frente a cámara)
  const throne = new THREE.Group();
  const red = Wd.texMat('velvet', () => null);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.2, 0.35), red); tb.position.y = 1.4; throne.add(tb);
  const tc = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 0.9), red); tc.position.set(0, 0.6, 0.45); throne.add(tc);
  const tt = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 0.4), Wd.std(0x2a6a3a)); tt.position.y = 2.55; throne.add(tt);
  throne.position.set(0, 0, -Lr / 2 + 0.6); room.add(throne);
  const endWall = new THREE.Mesh(new THREE.BoxGeometry(Wr, Hr, 0.15), wallMat); endWall.position.set(0, Hr / 2, -Lr / 2); room.add(endWall);
  // ventanas con vista (paneles luminosos)
  const view = Wd.texMat('viewSky', () => T.skyTexture({ w: 512, h: 256, seed: 5, clouds: 4 }), { basicMat: true });
  for (const s of [-1, 1]) { const v = new THREE.Mesh(new THREE.PlaneGeometry(Lr, 1.6), view); v.position.set(s * (Wr / 2 + 0.3), 1.9, 0); v.rotation.y = -s * Math.PI / 2; room.add(v); }
  // lámparas de latón
  for (const [x, z] of [[-1.1, -5.5], [1.1, -5.5], [-1.1, -3], [1.1, -3], [-1.1, -0.5], [1.1, -0.5], [0, -4.3]]) {
    const lp = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6), Wd.std(0xd9a640, { metalness: 0.9, roughness: 0.3 })); rod.position.y = -0.3; lp.add(rod);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffe8b0, toneMapped: false })); bulb.position.y = -0.65; lp.add(bulb);
    const shadeM = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.14, 16, 1, true), Wd.std(0xd9a640, { metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide })); shadeM.position.y = -0.5; lp.add(shadeM);
    lp.position.set(x, Hr, z); room.add(lp);
    const pl = new THREE.PointLight(0xffc880, 2.2, 5, 2); pl.position.set(x, Hr - 0.8, z); room.add(pl);
  }
  // mesita redonda
  const tbl = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 24), Wd.std(0x5a1a0a, { roughness: 0.4 })); top.position.y = 0.95; tbl.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 8), Wd.std(0x5a1a0a)); leg.position.y = 0.47; tbl.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 3), Wd.std(0x5a1a0a)); foot.position.y = 0.03; tbl.add(foot);
  const apple = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), Wd.std(0xc8202a)); apple.position.set(0.1, 1.03, 0); tbl.add(apple);
  tbl.position.set(-1.0, 0, -4.8); room.add(tbl);
  room.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  const amb = new THREE.PointLight(0xffb070, 6, 10, 1.5); amb.position.set(0, 2.8, -3); room.add(amb);
  e.addChar('tycoonP', 'tycoonPurple', { height: 1.45 });
  e.addChar('tycoonW', 'tycoon', { height: 1.45 });
}
