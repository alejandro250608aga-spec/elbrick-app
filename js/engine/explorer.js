/**
 * Explorador de combinaciones: evalúa tema × gancho × perfil × diseño × duración con el modelo entrenado.
 *
 * Como la distancia del modelo es una suma por dimensión, la contribución de cada valor de cada
 * dimensión se precalcula una vez y cada combinación cuesta solo unas sumas por vídeo de entrenamiento.
 */
(function (EB) {
  'use strict';

  const C = EB.config, T = EB.text, MD = EB.model;
  const X = EB.explorer = {};

  X.HOOKS = [
    { l: 'Pregunta en 2.ª persona', f: { segunda: 1, cliff: 1 }, ex: t => `¿Qué te pasaría si fueras a ${t}?` },
    { l: 'Peligro en 2.ª persona', f: { segunda: 1, cliff: 1, peligro: 1 }, ex: t => `¿Sobrevivirías a ${t}?` },
    { l: 'Afirmación en 2.ª persona', f: { segunda: 1 }, ex: t => `Nunca verás ${t} igual` },
    { l: 'Serie (Parte N)', f: { serie: 1, cliff: 1 }, ex: t => `${t}: parte 1` },
    { l: 'Récord con cifra', f: { superl: 1, numero: 1 }, ex: t => `${t}: el récord de 45 millones` },
    { l: 'Algo que verás en el cielo', f: { cielo: 1 }, ex: t => `Esta noche verás ${t} en el cielo` },
    { l: 'Dato o afirmación', f: {}, ex: t => `Así es ${t} por dentro` }
  ];
  X.DURS = [20, 30, 40, 50, 60];

  /** Temas candidatos: los tuyos (sin palabras de plantilla) + huecos de la competencia. */
  X.topics = (videos, gaps) => {
    const sh = videos.filter(v => v.dur <= C.SHORT_MAX), cnt = {};
    sh.forEach(v => v.tk.forEach(t => cnt[t] = (cnt[t] || 0) + 1));
    const maxDf = Math.max(3, sh.length * 0.25);   // una palabra en >25 % de títulos es de plantilla, no un tema
    const mine = Object.entries(cnt).filter(([, n]) => n <= maxDf).sort((a, b) => b[1] - a[1]).slice(0, 16)
      .map(([t, n]) => ({ tks: [t], l: T.label(t), src: 'tuyo', n }));
    const g = (gaps || []).slice(0, 8).map(s => ({ tks: s.ts, l: s.ts.map(T.label).join(' '), src: 'hueco', n: s.n }));
    return [...mine, ...g.filter(x => !mine.some(m => m.tks[0] === x.tks[0]))];
  };

  /**
   * @param {object} model modelo entrenado
   * @param {object} o {obj, topics, demand:(tks)=>dem, calib}
   */
  X.explore = (model, o) => {
    const topics = o.topics;
    if (!model || !topics.length || model.stats.reach.n < 3) return null;
    const B = T.BIN.length, PERF = C.PERFILES_BASE, DIS = Object.keys(C.DISENOS), pre = {};
    for (const k of MD.KEYS) {
      const idx = model.sets[k], W = model.W[k], its = idx.map(i => model.data[i].it);
      pre[k] = {
        hook: X.HOOKS.map(h => its.map(it => T.BIN.reduce((s, [b], m) => s + W[m] * ((!!h.f[b]) !== it.f[b] ? 1 : 0), 0))),
        per: PERF.map(p => its.map(it => W[B] * (p !== it.perfil ? 1 : 0))),
        dis: DIS.map(d => its.map(it => W[B + 1] * (it.diseno === '' ? 0.5 : d === it.diseno ? 0 : 1))),
        dur: X.DURS.map(u => its.map(it => W[B + 2] * Math.min(2, Math.abs(u - it.dur) / 20) ** 2)),
        top: topics.map(t => its.map(it => W[B + 3] * (1 - T.jac(t.tks, it.tk)))),
        y: idx.map(i => model.data[i].v[k]), rec: idx.map(i => model.rec[k][i]),
        H: model.H[k], mu: model.stats[k].mu, err: model.evals[k]?.rmse ?? model.stats[k].sd, n: idx.length, cal: o.calib?.[k] || 0
      };
    }
    const cellN = {};
    model.sets.reach.forEach(i => { const v = model.data[i].v, key = v.perfil + '|' + v.diseno; cellN[key] = (cellN[key] || 0) + 1; });
    const dems = topics.map(t => o.demand(t.tks));
    const all = [];
    topics.forEach((t, ti) => X.HOOKS.forEach((h, hi) => PERF.forEach((p, pi) => DIS.forEach((d, di) => X.DURS.forEach((u, ui) => {
      const r = {};
      for (const k of MD.KEYS) {
        const P = pre[k];
        if (!P.n) { r[k] = null; continue; }
        let sw = 0, swy = 0;
        for (let j = 0; j < P.n; j++) {
          const w = Math.exp(-(P.hook[hi][j] + P.per[pi][j] + P.dis[di][j] + P.dur[ui][j] + P.top[ti][j]) / P.H) * P.rec[j];
          sw += w; swy += w * P.y[j];
        }
        r[k] = { pred: (swy + C.LAMBDA * P.mu) / (sw + C.LAMBDA) + P.cal, err: P.err, sw };
      }
      all.push({ ti, hi, pi, di, ui, t, p, d, u, r, s: MD.score(model, r, o.obj, dems[ti]), cell: cellN[p + '|' + d] || 0, dem: dems[ti] });
    })))));
    all.sort((a, b) => b.s - a.s);

    // Apuestas: perfil+diseño ya probados (≥2 vídeos), variadas en gancho/perfil/diseño, máx. 2 por tema
    const bets = [], seenS = new Set(), useT = {};
    for (const c of all) {
      const key = c.hi + '|' + c.p + '|' + c.d;
      if (c.cell < 2 || c.r.reach.sw < 0.7 || seenS.has(key) || (useT[c.ti] || 0) >= 2) continue;
      seenS.add(key); useT[c.ti] = (useT[c.ti] || 0) + 1; bets.push(c);
      if (bets.length >= 6) break;
    }
    // Experimentos: perfil+diseño casi sin probar, por potencial (puntuación + incertidumbre)
    const exps = [], seenCell = new Set();
    for (const c of all.filter(c => c.cell < 2).map(c => ({ ...c, ucb: c.s + 20 / (1 + c.r.reach.sw) })).sort((a, b) => b.ucb - a.ucb)) {
      const key = c.p + '|' + c.d;
      if (seenCell.has(key)) continue;
      seenCell.add(key); exps.push(c);
      if (exps.length >= 4) break;
    }
    // Mejor puntuación alcanzable con cada valor de cada variable
    const marg = (key, vals, lbl) => vals.map((v, i) => { const best = all.find(c => c[key] === i); return { l: lbl(v, i), s: best?.s ?? 0, best }; }).sort((a, b) => b.s - a.s);
    const out = {
      n: all.length, bets, exps, obj: o.obj,
      marg: {
        'Tema': marg('ti', topics, t => t.l + (t.src === 'hueco' ? ' (hueco)' : '')).slice(0, 8),
        'Gancho': marg('hi', X.HOOKS, h => h.l), 'Perfil': marg('pi', PERF, p => C.PERFILES[p]),
        'Diseño': marg('di', DIS, d => C.DISENOS[d]), 'Duración': marg('ui', X.DURS, u => u + ' s')
      }
    };
    out.spread = Object.fromEntries(Object.entries(out.marg).map(([k, a]) => [k, a[0].s - a.at(-1).s]));
    return out;
  };
})(window.EB = window.EB || {});
