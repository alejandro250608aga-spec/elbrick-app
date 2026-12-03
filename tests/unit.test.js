/**
 * Tests unitarios del núcleo y del motor (sin navegador ni dependencias).
 * Ejecutar:  node --test tests/
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine, syntheticChannel } = require('./helpers');

const EB = loadEngine();
const { text: T, model: MD, analysis: A, explorer: X } = EB;

test('segunda persona: pronombres, futuro y condicional', () => {
  for (const t of ['Nunca llegarás al suelo de Júpiter', '¿Qué le pasaría a tu cuerpo si cayeras en Júpiter?', 'Tú también tienes gravedad', '¿Sobrevivirías a Venus?'])
    assert.equal(T.featsFromTitle(t).segunda, true, t);
  for (const t of ['Einstein no ganó el Nobel por la relatividad', 'La tormenta más grande del Sistema Solar se está muriendo', 'Lo que quedó atrás de la Voyager'])
    assert.equal(T.featsFromTitle(t).segunda, false, t);
});

test('series, preguntas y peligro', () => {
  const f = T.featsFromTitle('¿Qué le pasaría a tu cuerpo si cayeras en Júpiter? (Parte 2)');
  assert.equal(f.serie, true); assert.equal(f.cliff, true); assert.equal(f.peligro, true);
  assert.equal(T.featsFromTitle('La tormenta más grande se está muriendo').peligro, true);
});

test('perfil por palabras completas', () => {
  assert.equal(T.guess('Solo tú puedes ver esto'), 'P0');      // "solo" ya no es "sol"
  assert.equal(T.guess('Stop: el top 5 de misterios'), 'P2');
  assert.equal(T.guess('El secreto de tu GPS'), 'P1');
});

test('temas: sin palabras vacías ni de plantilla', () => {
  const tk = T.toks('Nunca llegarás al suelo de Júpiter #jupiter #shorts');
  assert.ok(tk.includes('jupite'));
  assert.ok(!tk.includes('llegar') && !tk.includes('shorts') && !tk.includes('nunca'));
});

test('el modelo recupera el patrón escondido y supera a la media', () => {
  const videos = syntheticChannel(60);
  A.derive(videos);
  const M = MD.train(videos);
  for (const k of MD.KEYS) assert.ok(MD.improvement(M, k) > 0, `mejora en ${k}`);
  // P0 + Cinemático tiene el doble de vistas en los datos sintéticos
  const good = MD.run(M, 'Así es la Luna por dentro', 40, 'P0', '1'), bad = MD.run(M, 'Así es la Luna por dentro', 40, 'P0', '3');
  assert.ok(good.reach.pred > bad.reach.pred, 'Cinemático > HUD gamer para P0');
});

test('efecto controlado por perfil no se deja engañar por la mezcla de perfiles', () => {
  // P0 tiene muchas vistas y casi nunca usa "tú"; dentro de cada perfil, "tú" suma +0,2 en alcance.
  const vs = [];
  let i = 0;
  for (const [p, base, share] of [['P0', 0.5, 0.2], ['P1', -0.3, 0.8]]) for (let j = 0; j < 20; j++) {
    const tu = j < 20 * share;
    vs.push({ id: 'x' + i++, perfil: p, dur: 40, age: 30, reach: base + (tu ? 0.2 : 0) + ((j % 3) - 1) * 0.01, ft: { segunda: tu } });
  }
  const raw = vs.filter(v => v.ft.segunda).reduce((s, v) => s + v.reach, 0) / vs.filter(v => v.ft.segunda).length - vs.filter(v => !v.ft.segunda).reduce((s, v) => s + v.reach, 0) / vs.filter(v => !v.ft.segunda).length;
  const e = A.controlled(vs, v => v.ft.segunda, 'reach');
  assert.ok(raw < 0, 'sin controlar, "tú" parece malo');
  assert.ok(Math.abs(e.d - 0.2) < 0.02, 'controlando por perfil sale +0,2');
  assert.equal(e.strength, 'fuerte');
});

test('validación y calibración del sesgo', () => {
  const videos = syntheticChannel(30);
  videos.forEach((v, i) => { v.title = `Vídeo número ${i}: ${v.title}`; });   // títulos únicos para emparejar
  A.derive(videos);
  const preds = videos.slice(0, 6).map(v => ({ date: '2020-01-01', title: v.title, reach: v.reach + 0.2, raw_reach: v.reach + 0.2 }));
  const V = A.validation(preds, videos);
  assert.equal(V.n, 6);
  assert.ok(Math.abs(V.biasR + 0.2) < 1e-9, 'el predictor sobreestimaba 0,2');
  const c = A.calibration(V);
  assert.ok(c.reach < 0 && c.reach > -0.2, 'corrección parcial hacia abajo');
});

test('el explorador evalúa todas las combinaciones y propone apuestas y experimentos', () => {
  const videos = syntheticChannel(50);
  A.derive(videos);
  const M = MD.train(videos);
  const topics = X.topics(videos, null);
  const r = X.explore(M, { obj: 'reach', topics, demand: () => null, calib: {} });
  assert.equal(r.n, topics.length * X.HOOKS.length * 3 * 7 * X.DURS.length);
  assert.ok(r.bets.length > 0 && r.exps.length > 0);
  assert.ok(r.bets.every(b => b.cell >= 2) && r.exps.every(e => e.cell < 2));
});

test('ritmo hacia la meta', () => {
  const daily = Array.from({ length: 56 }, (_, i) => ({ day: 'd' + i, views: i < 28 ? 100 : 150, gained: 1, lost: 0 }));
  const p = A.pace(daily, 59, 100);
  assert.equal(p.net, 28); assert.equal(p.eta, 41); assert.ok(Math.abs(p.viewsChange - 0.5) < 1e-9);
});

test('hallazgos y recomendaciones con datos sintéticos', () => {
  const videos = syntheticChannel(40);
  A.derive(videos);
  const app = { videos, compData: null, daily: null, subsNow: 59, meta: 100, model: MD.train(videos), lastX: null };
  const f = A.findings(app);
  assert.ok(f.length > 0 && f.every(x => x.text && x.strength));
  assert.ok(Array.isArray(A.recommendations(app)));
});
