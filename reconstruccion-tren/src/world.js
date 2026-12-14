// Constructores de geometría y materiales para los escenarios.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';

// ---------------------------------------------------------------- materiales
const texCache = new Map();
export function cached(key, fn) { if (!texCache.has(key)) texCache.set(key, fn()); return texCache.get(key); }

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, ...o });
export const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

export function texMat(key, makeCanvas, { repeat = [1, 1], color = 0xffffff, roughness = 0.9, metalness = 0, side, emissive, emissiveIntensity, basicMat = false, transparent = false } = {}) {
  const c = cached(key, makeCanvas);
  const t = T.tex(c, { repeat });
  const o = { map: t, color };
  if (side !== undefined) o.side = side;
  if (transparent) o.transparent = true;
  if (basicMat) return new THREE.MeshBasicMaterial(o);
  return new THREE.MeshStandardMaterial({ ...o, roughness, metalness, ...(emissive ? { emissive, emissiveIntensity: emissiveIntensity ?? 1 } : {}) });
}

function shadowy(o, cast = true, recv = true) {
  o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } });
  return o;
}

// ---------------------------------------------------------------- cielo
export function makeSky({ seed = 12, radius = 3000, top, mid, hor, clouds } = {}) {
  const c = T.skyTexture({ seed, top, mid, hor, clouds });
  const t = T.tex(c, { repeat: [1, 1] });
  t.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  m.renderOrder = -10;
  return m;
}

// ---------------------------------------------------------------- luces
export function sunLights(scene, { sunDir = [0.5, 0.9, 0.35], sun = 0xfff0d8, sunI = 3.0, sky = 0xa8c8ff, ground = 0xd08050, hemiI = 1.15, shadowSize = 30, mapSize = 4096 } = {}) {
  const hemi = new THREE.HemisphereLight(sky, ground, hemiI);
  scene.add(hemi);
  const d = new THREE.DirectionalLight(sun, sunI);
  d.position.set(...sunDir).multiplyScalar(100);
  d.castShadow = true;
  d.shadow.mapSize.set(mapSize, mapSize);
  const s = d.shadow.camera;
  s.left = -shadowSize; s.right = shadowSize; s.top = shadowSize; s.bottom = -shadowSize; s.near = 1; s.far = 400;
  d.shadow.bias = -0.0004; d.shadow.normalBias = 0.03;
  d.shadow.radius = 3;
  scene.add(d); scene.add(d.target);
  const dir = new THREE.Vector3(...sunDir).normalize();
  return {
    hemi, sun: d,
    focus(p, size) { // centra el mapa de sombras en la zona de interés
      d.target.position.copy(p); d.position.copy(p).addScaledVector(dir, 150);
      if (size) { s.left = -size; s.right = size; s.top = size; s.bottom = -size; s.updateProjectionMatrix(); }
    },
  };
}

// ---------------------------------------------------------------- vía férrea
// Vía a lo largo de -Z desde z0 hasta z0-len. gaps: separación entre carriles.
export function makeTrack({ len = 120, z0 = 10, gauge = 1.5, railColor = 0x8a7a70, sleeperGap = 0.62, gap = 0, railSeg = 11.9, rocks = 9000, rockZone = 30, rockZ0 = 10, seed = 3, ballast = true, ballastW = 3.6, sleeperColor = 0x9b8b7c, rust = 0x7a4a34, navy = false } = {}) {
  const g = new THREE.Group();
  // traviesas instanciadas
  const n = Math.floor(len / sleeperGap);
  const sleeperMat = texMat('sleeper' + sleeperColor, () => T.planksTexture({ w: 512, h: 128, planks: 1, base: '#' + new THREE.Color(sleeperColor).getHexString(), seed: 2, grain: 0.5 }), { roughness: 1 });
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(gauge + 1.1, 0.16, 0.26), sleeperMat, n);
  const r = T.rng(seed), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    e.set((r() - 0.5) * 0.02, (r() - 0.5) * 0.06, (r() - 0.5) * 0.02); q.setFromEuler(e);
    m4.compose(new THREE.Vector3((r() - 0.5) * 0.06, 0.02, z0 - i * sleeperGap), q, new THREE.Vector3(1, 1, 1));
    sl.setMatrixAt(i, m4);
  }
  sl.castShadow = true; sl.receiveShadow = true; g.add(sl);
  // carriles: cabeza brillante + alma oxidada, con juntas
  const headMat = std(navy ? 0x2a3a6a : 0xb8b4b0, { metalness: navy ? 0.3 : 0.75, roughness: navy ? 0.45 : 0.35 });
  const webMat = std(navy ? 0x1a2650 : rust, { roughness: 0.8, metalness: 0.2 });
  const plateMat = std(0x4a3a34, { roughness: 0.7, metalness: 0.4 });
  const segs = [];
  for (let z = z0; z > z0 - len; z -= railSeg + gap) segs.push([z, Math.min(railSeg, z - (z0 - len))]);
  const heads = [], webs = [], plates = [];
  for (const [zs, l] of segs) for (const sx of [-1, 1]) {
    const x = sx * gauge / 2;
    const h = new THREE.BoxGeometry(0.11, 0.06, l); h.translate(x, 0.24, zs - l / 2); heads.push(h);
    const w = new THREE.BoxGeometry(0.05, 0.12, l); w.translate(x, 0.16, zs - l / 2); webs.push(w);
    const f = new THREE.BoxGeometry(0.16, 0.03, l); f.translate(x, 0.11, zs - l / 2); webs.push(f);
    const p = new THREE.BoxGeometry(0.15, 0.08, 0.5); p.translate(x + sx * 0.04, 0.17, zs - l + 0.25); plates.push(p);
  }
  const hm = new THREE.Mesh(mergeGeometries(heads), headMat), wm = new THREE.Mesh(mergeGeometries(webs), webMat), pm = new THREE.Mesh(mergeGeometries(plates), plateMat);
  for (const m of [hm, wm, pm]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  // balasto
  if (ballast) {
    const bm = texMat('gravel' + seed, () => T.gravelTexture({ seed }), { repeat: [ballastW / 1.6, len / 1.6], roughness: 1 });
    const shape = new THREE.Shape(); shape.moveTo(-ballastW / 2 - 0.9, -0.25); shape.lineTo(-ballastW / 2, 0.07); shape.lineTo(ballastW / 2, 0.07); shape.lineTo(ballastW / 2 + 0.9, -0.25);
    const bed = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false }), bm);
    bed.position.z = z0 - len;
    // UV planas para que la textura cubra bien la superficie
    const pos = bed.geometry.attributes.position, uv = bed.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.6, pos.getZ(i) / 1.6);
    bm.map.repeat.set(1, 1);
    bed.receiveShadow = true; g.add(bed);
    // piedras sueltas en 3D cerca de la cámara
    if (rocks > 0) {
      const rg = new THREE.DodecahedronGeometry(0.032, 0);
      const rm = std(0xffffff, { roughness: 0.95, flatShading: true });
      const im = new THREE.InstancedMesh(rg, rm, rocks);
      const pal = [0xd8a07a, 0xc07858, 0xe8b894, 0xa87060, 0xb8aca6, 0xdcd0c6, 0x9a8a84, 0xf0c8a8, 0xc0906c].map(c => new THREE.Color(c));
      for (let i = 0; i < rocks; i++) {
        const x = (r() - 0.5) * (ballastW + 0.8), z = rockZ0 - r() * rockZone;
        const sc = 0.6 + Math.pow(r(), 2) * 1.6;
        e.set(r() * 6, r() * 6, r() * 6); q.setFromEuler(e);
        const y = Math.abs(x) > ballastW / 2 ? 0.07 - (Math.abs(x) - ballastW / 2) * 0.35 : 0.08;
        m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sc * (0.8 + r() * 0.5), sc * 0.7, sc));
        im.setMatrixAt(i, m4); im.setColorAt(i, pal[Math.floor(r() * pal.length)]);
      }
      im.receiveShadow = true; im.castShadow = false; g.add(im);
    }
  }
  return g;
}

// ---------------------------------------------------------------- paredes de cañón
// Pared vertical desplazada por ruido. Se orienta mirando a +X (normal +X).
export function makeWall({ len = 200, height = 60, segX = 160, segY = 60, palette, mode = 'bands', bandCount = 9, seed = 3, amp = 1.6, texRepeat = [4, 1], depthBlue = 0, bottom = 0, roughness = 0.95, color = 0xffffff, ledges = 0.6, mat = null, noiseScale = 1 } = {}) {
  const geo = new THREE.PlaneGeometry(len, height, segX, segY);
  const n = T.makeNoise(seed, 64);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const u = x / len, v = (y + height / 2) / height;
    // salientes en bandas horizontales + ruido
    const band = Math.sin(v * bandCount * Math.PI * 2 + n.fbm(u * 6, v * 2) * 3) * ledges;
    const d = (n.fbm(u * 10 * noiseScale + 3, v * 4 * noiseScale, 4) - 0.5) * amp * 2 + band * amp * 0.25;
    pos.setZ(i, d);
  }
  geo.computeVertexNormals();
  geo.rotateY(Math.PI / 2); // normal → +X
  geo.translate(0, height / 2 + bottom, 0);
  const key = `wall-${mode}-${seed}-${palette.join()}-${depthBlue}-${bandCount}`;
  if (!mat) mat = texMat(key, () => T.strataTexture({ palette, mode, seed, bandCount, depthBlue, w: 1024, h: 1024 }), { repeat: texRepeat, roughness, color });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- poste telegráfico
export function makePole({ h = 7.5 } = {}) {
  const g = new THREE.Group();
  const wood = std(0x4a3426, { roughness: 1 });
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, h, 8), wood); p.position.y = h / 2; g.add(p);
  for (const [y, w] of [[h - 0.4, 1.6], [h - 1.0, 1.2]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), wood); b.position.y = y; g.add(b);
    for (const x of [-w / 2 + 0.1, -w / 4, w / 4, w / 2 - 0.1]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.12, 6), std(0x5aa0a0, { roughness: 0.3 })); ins.position.set(x, y + 0.1, 0); g.add(ins);
    }
  }
  return shadowy(g);
}

export function makeWires(points, sag = 0.5, color = 0x222222) {
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color });
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], pts = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; pts.push(p); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  }
  return g;
}

// ---------------------------------------------------------------- cactus / arbustos
export function makeCactus(r = T.rng(5)) {
  const g = new THREE.Group();
  const mat = std(0x3f7a4a, { roughness: 0.8, flatShading: true });
  const h = 0.8 + r() * 1.0;
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, h, 4, 8), mat); trunk.position.y = h / 2 + 0.1; g.add(trunk);
  for (const s of [-1, 1]) if (r() > 0.3) {
    const ah = 0.3 + r() * 0.4, y = h * (0.35 + r() * 0.3);
    const arm1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.25, 4, 6), mat); arm1.rotation.z = Math.PI / 2; arm1.position.set(s * 0.22, y, 0); g.add(arm1);
    const arm2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, ah, 4, 6), mat); arm2.position.set(s * 0.36, y + ah / 2, 0); g.add(arm2);
  }
  return shadowy(g);
}
export function makeShrub(r = T.rng(6), color = 0x7a8a4a) {
  const g = new THREE.Group();
  const mat = std(color, { roughness: 1, flatShading: true });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18 + r() * 0.15, 0), mat); m.position.set((r() - 0.5) * 0.5, 0.15 + r() * 0.15, (r() - 0.5) * 0.5); g.add(m); }
  return shadowy(g);
}

// ---------------------------------------------------------------- humo
export function puffTexture(dark = true) {
  return cached('puff' + dark, () => {
    const c = T.canvas(256, 256), ctx = c.getContext('2d');
    const r = T.rng(dark ? 3 : 4);
    for (let i = 0; i < 14; i++) {
      const x = 128 + (r() - 0.5) * 110, y = 128 + (r() - 0.5) * 110, rad = 40 + r() * 50;
      const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 2, x, y, rad);
      if (dark) { g.addColorStop(0, 'rgba(70,64,62,0.95)'); g.addColorStop(0.7, 'rgba(25,22,22,0.8)'); g.addColorStop(1, 'rgba(20,18,18,0)'); }
      else { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(235,240,248,0.85)'); g.addColorStop(1, 'rgba(220,228,240,0)'); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.283); ctx.fill();
    }
    return c;
  });
}
// columna de humo determinista: update(t) recoloca los sprites
export function makeSmoke({ count = 40, dark = true, rise = 3.0, spread = 0.6, size = 1.2, grow = 3.0, life = 3.0, drift = [0, 0, 0] } = {}) {
  const g = new THREE.Group();
  const tx = T.tex(puffTexture(dark), {});
  const sprites = [];
  const r = T.rng(dark ? 11 : 12);
  for (let i = 0; i < count; i++) {
    const m = new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, color: 0xffffff, rotation: r() * 6.28 });
    const s = new THREE.Sprite(m); s.userData = { ph: i / count, ox: (r() - 0.5), oz: (r() - 0.5), rs: 0.7 + r() * 0.6 }; g.add(s); sprites.push(s);
  }
  g.update = (t) => {
    for (const s of sprites) {
      const a = ((t / life + s.userData.ph) % 1);
      s.position.set(s.userData.ox * spread * (1 + a * 3) + drift[0] * a * life, a * rise * life * s.userData.rs, s.userData.oz * spread * (1 + a * 3) + drift[2] * a * life);
      const sc = size * (0.5 + a * grow);
      s.scale.set(sc, sc, 1);
      s.material.opacity = Math.min(1, a * 8) * (1 - Math.pow(a, 2));
    }
  };
  g.update(0);
  return g;
}

// ---------------------------------------------------------------- locomotora 4-4-0
export function makeLocomotive({ body = 0x1d1f24, cab = 0x5d7a2c, trim = 0xd88a2a, wheel = 0xb02a20, number = '7' } = {}) {
  const g = new THREE.Group();
  const black = std(body, { roughness: 0.45, metalness: 0.5 });
  const brass = std(0xd9a640, { roughness: 0.3, metalness: 0.9 });
  const orange = std(trim, { roughness: 0.5 });
  const red = std(wheel, { roughness: 0.6 });
  const green = std(cab, { roughness: 0.6 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // bastidor
  add(new THREE.BoxGeometry(1.5, 0.35, 8.5), black, 0, 0.95, 0.3);
  // caldera
  add(new THREE.CylinderGeometry(0.78, 0.78, 5.2, 28), black, 0, 2.0, 0.4, Math.PI / 2);
  for (const z of [-1.6, -0.3, 1.0, 2.2]) add(new THREE.CylinderGeometry(0.8, 0.8, 0.09, 28), brass, 0, 2.0, z, Math.PI / 2);
  // caja de humos
  add(new THREE.CylinderGeometry(0.84, 0.84, 1.2, 28), black, 0, 2.0, -2.4, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.6, 0.84, 0.08, 28), black, 0, 2.0, -3.02, Math.PI / 2);
  // chimenea en forma de embudo
  const stack = new THREE.LatheGeometry([[0.22, 0], [0.24, 0.7], [0.55, 1.4], [0.62, 1.6], [0.5, 1.62]].map(p => new THREE.Vector2(p[0], p[1])), 24);
  add(stack, black, 0, 2.7, -2.5);
  add(new THREE.TorusGeometry(0.6, 0.05, 8, 24), brass, 0, 4.3, -2.5, Math.PI / 2);
  // domos
  add(new THREE.CapsuleGeometry(0.34, 0.35, 6, 16), brass, 0, 2.95, -0.6);
  add(new THREE.CapsuleGeometry(0.3, 0.2, 6, 16), black, 0, 2.9, 0.9);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), brass, 0.25, 3.0, 1.5);
  // faro
  const lampBox = add(new THREE.BoxGeometry(0.75, 0.75, 0.75), black, 0, 3.15, -2.75);
  add(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 6), brass, 0, 3.6, -2.75);
  const glass = add(new THREE.CircleGeometry(0.28, 24), new THREE.MeshBasicMaterial({ color: 0xfff1b0, toneMapped: false }), 0, 3.15, -3.13);
  glass.rotation.y = Math.PI;
  g.userData.lamp = glass;
  // placa con número
  const plate = add(new THREE.CircleGeometry(0.42, 32), texMat('locoplate' + number, () => T.signTexture({ w: 256, h: 256, bg: '#1a1a1a', radius: 128, lines: [{ text: number, font: '900 160px serif', color: '#e8c050', y: 140 }] }), { roughness: 0.4 }), 0, 2.0, -3.07);
  plate.rotation.y = Math.PI;
  // quitapiedras
  const cc = new THREE.ConeGeometry(0.95, 1.1, 4, 1, false, Math.PI / 4);
  const cowc = add(cc, red, 0, 0.55, -3.6, -Math.PI / 2 + 0.55, 0, 0); cowc.scale.set(1, 1, 0.55);
  add(new THREE.BoxGeometry(1.8, 0.25, 0.3), red, 0, 1.0, -3.35);
  // cabina
  add(new THREE.BoxGeometry(2.1, 2.0, 2.0), green, 0, 2.6, 3.2);
  add(new THREE.BoxGeometry(2.5, 0.12, 2.6), black, 0, 3.66, 3.2);
  for (const s of [-1, 1]) {
    add(new THREE.PlaneGeometry(0.7, 0.7), basic(0xffe9a8, { toneMapped: false }), s * 1.06, 2.95, 3.2, 0, s * Math.PI / 2);
    add(new THREE.BoxGeometry(0.05, 0.12, 4.4), orange, s * 0.8, 1.32, 0.6);
    const num = add(new THREE.PlaneGeometry(0.6, 0.6), texMat('cabnum' + number, () => T.signTexture({ w: 128, h: 128, bg: null, lines: [{ text: number, font: '900 100px serif', color: '#f0c860', y: 70 }] }), { transparent: true }), s * 1.07, 2.2, 3.2, 0, s * Math.PI / 2);
  }
  // ténder
  add(new THREE.BoxGeometry(2.2, 1.6, 3.6), black, 0, 1.9, 6.4);
  add(new THREE.BoxGeometry(2.25, 0.1, 3.65), orange, 0, 2.7, 6.4);
  // ruedas
  const wheelGeo = (rad) => new THREE.CylinderGeometry(rad, rad, 0.12, 24);
  for (const s of [-1, 1]) {
    for (const [z, rad] of [[-2.6, 0.45], [-1.6, 0.45], [0.9, 0.85], [2.6, 0.85], [5.4, 0.45], [7.2, 0.45]]) {
      const w = add(wheelGeo(rad), red, s * 0.78, rad + 0.02, z, 0, 0, Math.PI / 2);
      add(new THREE.TorusGeometry(rad, 0.05, 6, 24), black, s * 0.86, rad + 0.02, z, 0, Math.PI / 2, 0);
    }
    add(new THREE.BoxGeometry(0.06, 0.12, 1.8), brass, s * 0.9, 0.9, 1.75);
    add(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 16), black, s * 0.85, 1.05, -2.3, Math.PI / 2);
  }
  // luz del faro
  const pl = new THREE.PointLight(0xffe0a0, 25, 18, 2); pl.position.set(0, 3.15, -3.6); g.add(pl);
  shadowy(g);
  glass.castShadow = false;
  return g;
}

// ---------------------------------------------------------------- caballete metálico (torre)
// Torre de celosía: 4 patas + cruces en X. Devuelve un grupo.
export function makeTower({ w = 3, d = 3, h = 40, levels = 10, color = 0x6a5e58, beam = 0.14, taper = 0.25 } = {}) {
  const mat = std(color, { roughness: 0.7, metalness: 0.3 });
  const geos = [];
  const bar = (a, b, t = beam) => {
    const len = a.distanceTo(b);
    const gg = new THREE.BoxGeometry(t, len, t);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    gg.applyQuaternion(q); gg.translate(mid.x, mid.y, mid.z); geos.push(gg);
  };
  const corner = (sx, sz, y) => { const k = 1 + taper * (1 - y / h); return new THREE.Vector3(sx * w / 2 * k, y, sz * d / 2 * k); };
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of cs) bar(corner(sx, sz, 0), corner(sx, sz, h), beam * 1.6);
  for (let i = 0; i < levels; i++) {
    const y0 = h * i / levels, y1 = h * (i + 1) / levels;
    for (let k = 0; k < 4; k++) {
      const [ax, az] = cs[k], [bx, bz] = cs[(k + 1) % 4];
      bar(corner(ax, az, y1), corner(bx, bz, y1));
      bar(corner(ax, az, y0), corner(bx, bz, y1), beam * 0.7);
      bar(corner(bx, bz, y0), corner(ax, az, y1), beam * 0.7);
    }
  }
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// celosía horizontal (viga en celosía de puente) a lo largo de -Z
export function makeTruss({ len = 30, h = 2.5, w = 3, color = 0x5a4e48, beam = 0.12, panels = 12, deck = true } = {}) {
  const mat = std(color, { roughness: 0.7, metalness: 0.3 });
  const geos = [];
  const bar = (a, b, t = beam) => {
    const L = a.distanceTo(b); const gg = new THREE.BoxGeometry(t, L, t);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    gg.applyQuaternion(q); const m = a.clone().add(b).multiplyScalar(0.5); gg.translate(m.x, m.y, m.z); geos.push(gg);
  };
  for (const sx of [-1, 1]) {
    const x = sx * w / 2;
    bar(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, 0, -len), beam * 1.5);
    bar(new THREE.Vector3(x, h, 0), new THREE.Vector3(x, h, -len), beam * 1.5);
    for (let i = 0; i <= panels; i++) {
      const z = -len * i / panels;
      bar(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, h, z));
      if (i < panels) bar(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, h, z - len / panels), beam * 0.7);
    }
  }
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// arco metálico de puente (vista lejana): en el plano XY, luz span
export function makeArch({ span = 120, rise = 30, depth = 4, color = 0x4a4048, beam = 0.5, verticals = 24, deckY = null, from = 0, to = 1 } = {}) {
  const mat = std(color, { roughness: 0.7, metalness: 0.3 });
  const geos = [];
  const bar = (a, b, t = beam) => {
    const L = a.distanceTo(b); if (L < 1e-3) return; const gg = new THREE.BoxGeometry(t, L, t);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    gg.applyQuaternion(q); const m = a.clone().add(b).multiplyScalar(0.5); gg.translate(m.x, m.y, m.z); geos.push(gg);
  };
  const dy = deckY ?? rise + 4;
  const P = (t, off = 0) => new THREE.Vector3(-span / 2 + span * t, 4 * rise * t * (1 - t) + off, 0);
  const N = verticals;
  for (const z of [-depth / 2, depth / 2]) {
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const inA = (t0 >= from && t1 <= from + (to - from)) || (t0 >= 1 - (to - from) && false);
      if (!(t1 <= to || t0 >= 1 - (1 - from) && false)) { }
      const vis = (t1 <= to) || (t0 >= 1 - to && from > 0); // construcción en voladizo desde ambos lados
      const left = t1 <= to * 0.5 + (from === 0 ? to * 0.5 : 0);
      if (!(t1 <= to)) continue;
      const a = P(t0), b = P(t1); a.z = b.z = z;
      bar(a, b); const a2 = P(t0, -2.2), b2 = P(t1, -2.2); a2.z = b2.z = z; bar(a2, b2, beam * 0.8);
      bar(a, b2, beam * 0.5);
      const top = a.clone(); top.y = dy; bar(a, top, beam * 0.6);
      const top2 = b.clone(); top2.y = dy; bar(top, top2, beam * 1.2);
    }
  }
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// barandilla con cruces (puente)
export function makeRailing({ len = 20, h = 1.0, color = 0x1d2747, post = 2.0 } = {}) {
  const mat = std(color, { roughness: 0.5, metalness: 0.4 });
  const geos = [];
  const bar = (a, b, t = 0.05) => {
    const L = a.distanceTo(b); const gg = new THREE.BoxGeometry(t, L, t);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    gg.applyQuaternion(q); const m = a.clone().add(b).multiplyScalar(0.5); gg.translate(m.x, m.y, m.z); geos.push(gg);
  };
  bar(new THREE.Vector3(0, h, 0), new THREE.Vector3(0, h, -len), 0.08);
  bar(new THREE.Vector3(0, 0.15, 0), new THREE.Vector3(0, 0.15, -len), 0.06);
  for (let z = 0; z >= -len; z -= post) {
    bar(new THREE.Vector3(0, 0, z), new THREE.Vector3(0, h, z), 0.08);
    if (z - post >= -len) { bar(new THREE.Vector3(0, 0.15, z), new THREE.Vector3(0, h, z - post)); bar(new THREE.Vector3(0, h, z), new THREE.Vector3(0, 0.15, z - post)); }
  }
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true;
  return m;
}

// farola azul marino con remate dorado
export function makeLamp({ h = 4.2 } = {}) {
  const g = new THREE.Group();
  const navy = std(0x1d2747, { roughness: 0.4, metalness: 0.5 });
  const brass = std(0xd9a640, { roughness: 0.3, metalness: 0.9 });
  const orange = std(0xe07a20, { roughness: 0.5 });
  const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.28, 0.36, 0.6, 16), navy, 0.3);
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 16), orange, 0.7);
  add(new THREE.CylinderGeometry(0.09, 0.12, h, 12), navy, h / 2 + 0.6);
  add(new THREE.CylinderGeometry(0.22, 0.14, 0.6, 8), navy, h + 0.9);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 8), basic(0xfff0c0, { toneMapped: false }), h + 1.3);
  add(new THREE.ConeGeometry(0.28, 0.35, 8), navy, h + 1.7);
  add(new THREE.SphereGeometry(0.08, 8, 8), brass, h + 1.95);
  return shadowy(g);
}

// banderines triangulares
export function makeBunting(a, b, { n = 14, sag = 0.8, colors = [0x2e6a3a, 0x1d2747, 0xe07a20, 0x2e6a3a] } = {}) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; pts.push(p); }
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
  const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.18, 0, 0), new THREE.Vector3(0.18, 0, 0), new THREE.Vector3(0, -0.45, 0)]);
  tri.computeVertexNormals();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag;
    const m = new THREE.Mesh(tri, std(colors[i % colors.length], { side: THREE.DoubleSide }));
    m.position.copy(p); m.lookAt(p.clone().add(new THREE.Vector3(b.z - a.z, 0, a.x - b.x))); g.add(m);
  }
  return g;
}

// grúa de celosía amarilla con pluma
export function makeCrane({ h = 9, boom = 9, color = 0xe0b020, boomAngle = 0.9 } = {}) {
  const g = new THREE.Group();
  const tower = makeTower({ w: 1.0, d: 1.0, h, levels: 9, color, beam: 0.07, taper: 0.0 });
  g.add(tower);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 2.0), std(0x2a2a2a, { roughness: 0.6, metalness: 0.4 })); base.position.y = -0.3; g.add(base);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 1.2), std(color)); cab.position.y = h + 0.5; g.add(cab);
  const pivot = new THREE.Group(); pivot.position.y = h + 1; g.add(pivot);
  const b = makeTower({ w: 0.5, d: 0.5, h: boom, levels: 10, color, beam: 0.05, taper: -0.4 });
  b.rotation.z = -boomAngle; pivot.add(b);
  g.userData.pivot = pivot; g.userData.boom = b;
  // cable y carga
  const tip = new THREE.Vector3(Math.sin(boomAngle) * boom, Math.cos(boomAngle) * boom, 0);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4, 4), std(0x111111)); cable.position.set(tip.x, tip.y - 2, 0); pivot.add(cable);
  const load = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 0.25), std(0x5a4a40)); load.position.set(tip.x, tip.y - 4.1, 0); pivot.add(load);
  g.userData.load = load; g.userData.cable = cable;
  return shadowy(g);
}

// montones de oro y sacos
export function makeGoldPile({ w = 8, d = 5, levels = 5 } = {}) {
  const g = new THREE.Group();
  const gold = std(0xf6c428, { roughness: 0.35, metalness: 0.25, emissive: 0x7a5200, emissiveIntensity: 0.45 });
  const geos = [];
  const r = T.rng(9);
  for (let l = 0; l < levels; l++) {
    const ww = w * (1 - l / levels), dd = d * (1 - l / levels);
    for (let x = -ww / 2; x < ww / 2; x += 0.62) for (let z = -dd / 2; z < dd / 2; z += 0.34) {
      const b = new THREE.BoxGeometry(0.58, 0.22, 0.3); b.rotateY((r() - 0.5) * 0.15); b.translate(x + 0.3, l * 0.23 + 0.11, z + 0.15); geos.push(b);
    }
  }
  const m = new THREE.Mesh(mergeGeometries(geos), gold); m.castShadow = true; m.receiveShadow = true; g.add(m);
  return g;
}
export function makeMoneyBag(scale = 1) {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.35, 0.05], [0.48, 0.3], [0.42, 0.6], [0.18, 0.8], [0.12, 0.9], [0.22, 1.0], [0.0, 1.02]].map(p => new THREE.Vector2(p[0], p[1]));
  const bag = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), std(0xa8743e, { roughness: 1 }));
  g.add(bag);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 16), std(0x5a3a1a)); tie.rotation.x = Math.PI / 2; tie.position.y = 0.86; g.add(tie);
  const lbl = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), texMat('dollar', () => T.signTexture({ w: 128, h: 128, bg: '#c8945a', radius: 64, lines: [{ text: '$', font: '900 100px serif', color: '#1a1008', y: 70 }] })));
  lbl.position.set(0, 0.42, 0.45); lbl.rotation.x = -0.1; g.add(lbl);
  g.scale.setScalar(scale);
  return shadowy(g);
}

// ---------------------------------------------------------------- vagones
export function makePassengerCar({ len = 14, kind = 'shortline', windows = 8 } = {}) {
  const g = new THREE.Group();
  const H = 3.0, Wd = 2.9;
  if (kind === 'shortline') {
    const wood = texMat('carwood', () => T.planksTexture({ w: 1024, h: 512, planks: 26, base: '#8a3e22', seed: 21, vertical: true, grain: 0.3 }), { repeat: [1, 1], roughness: 0.7 });
    const side = new THREE.Mesh(new THREE.BoxGeometry(Wd, H, len), wood); side.position.y = 1.6 + H / 2; g.add(side);
    const board = texMat('shortlineBoard', () => T.signTexture({ w: 2048, h: 160, bg: '#1d5a40', border: { color: '#d9b860', width: 6, inset: 10 }, lines: [{ text: 'RED CANYON SHORT LINE', font: '900 112px "Times New Roman", serif', color: '#f0e2c0', y: 86, letterSpacing: '22px', stroke: '#7a1a10', strokeWidth: 8 }] }));
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.92, 0.55), board); b.position.set(s * (Wd / 2 + 0.02), 1.6 + H + 0.05, 0); b.rotation.y = s * Math.PI / 2; g.add(b);
    }
  } else {
    const navy = std(0x162238, { roughness: 0.35, metalness: 0.3 });
    const side = new THREE.Mesh(new THREE.BoxGeometry(Wd, H, len), navy); side.position.y = 1.6 + H / 2; g.add(side);
    const gold = std(0xd9a640, { roughness: 0.3, metalness: 0.9 });
    for (const y of [1.75, 1.6 + H - 0.1, 1.6 + H * 0.55]) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, len), gold); b.position.set(s * (Wd / 2 + 0.02), y, 0); g.add(b); }
    const board = texMat('vanderBoard', () => T.signTexture({ w: 2048, h: 200, bg: null, lines: [{ text: 'VANDERGOLD PALACE', font: '400 150px "Times New Roman", serif', color: '#d9b14a', y: 108, letterSpacing: '18px', stroke: '#5a3a08', strokeWidth: 3 }] }), { transparent: true, roughness: 0.3, metalness: 0.6 });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.8, 0.8), board); b.position.set(s * (Wd / 2 + 0.03), 1.6 + H - 0.6, 0); b.rotation.y = s * Math.PI / 2; g.add(b); }
  }
  // techo
  const ra = Math.asin(1.6 / 2.2);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, len + 0.4, 32, 1, false, Math.PI - ra, 2 * ra), std(kind === 'shortline' ? 0x3a2a24 : 0x1a1a22, { roughness: 0.7, side: THREE.DoubleSide }));
  roof.rotation.x = Math.PI / 2; roof.position.y = 1.6 + H - 2.2 * Math.cos(ra); g.add(roof);
  // ventanas
  for (let i = 0; i < windows; i++) {
    const z = -len / 2 + (i + 0.5) * len / windows;
    for (const s of [-1, 1]) {
      const frame = new THREE.Mesh(kind === 'shortline' ? archShape(0.85, 1.1) : new THREE.PlaneGeometry(0.95, 1.1), kind === 'shortline' ? std(0x2a120a) : std(0xd9a640, { metalness: 0.8, roughness: 0.3 }));
      frame.position.set(s * (Wd / 2 + 0.015), 1.6 + H * 0.52, z); frame.rotation.y = s * Math.PI / 2; g.add(frame);
      const gl = new THREE.Mesh(kind === 'shortline' ? archShape(0.72, 0.98) : new THREE.PlaneGeometry(0.82, 0.98), basic(kind === 'shortline' ? 0x6a4a3a : 0xc8303a));
      gl.position.set(s * (Wd / 2 + 0.025), 1.6 + H * 0.52, z); gl.rotation.y = s * Math.PI / 2; g.add(gl);
    }
  }
  // bogies
  const dark = std(0x1a1414, { roughness: 0.6, metalness: 0.4 });
  for (const z of [-len / 2 + 2, len / 2 - 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 2.6), dark); b.position.set(0, 1.0, z); g.add(b);
    for (const dz of [-0.8, 0.8]) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 18), dark); w.rotation.z = Math.PI / 2; w.position.set(s * 0.78, 0.47, z + dz); g.add(w); }
  }
  const under = new THREE.Mesh(new THREE.BoxGeometry(Wd - 0.2, 0.3, len), dark); under.position.y = 1.45; g.add(under);
  return shadowy(g);
}
function archShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2); s.lineTo(-w / 2, h / 2 - w / 2); s.absarc(0, h / 2 - w / 2, w / 2, Math.PI, 0, true); s.lineTo(w / 2, -h / 2); s.closePath();
  return new THREE.ShapeGeometry(s, 16);
}
export { archShape };

// ---------------------------------------------------------------- mesas (relieve lejano)
export function makeMesa({ w = 60, d = 30, h = 12, seed = 4, palette = ['#c8643a', '#e08a4a', '#b04a2a', '#d87a40'] } = {}) {
  const geo = new THREE.CylinderGeometry(1, 1.25, 1, 7, 4);
  geo.scale(w / 2, h, d / 2); geo.translate(0, h / 2, 0);
  const n = T.makeNoise(seed, 32), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); const k = 1 + (n(x * 0.1 + 5, z * 0.1) - 0.5) * 0.3; pos.setX(i, x * k); pos.setZ(i, z * k); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, texMat('mesa' + seed, () => T.strataTexture({ palette, mode: 'bands', seed, bandCount: 5, w: 256, h: 256 }), { repeat: [3, 1] }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
