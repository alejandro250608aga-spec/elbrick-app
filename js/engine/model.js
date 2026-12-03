/**
 * Motor predictivo.
 *
 * Vecinos ponderados (kernel) sobre los Shorts del canal:
 *   distancia² = Σ peso_d · diferencia_d   (gancho, perfil, diseño, duración, tema)
 *   peso_j     = exp(−distancia²/H) · memoria(edad_j)
 *   predicción = (Σ peso_j·y_j + λ·media) / (Σ peso_j + λ)
 *
 * Para cada métrica (alcance, % visto, subs/1.000) se aprenden por separado los pesos de cada
 * dimensión, el ancho H y la vida media de la memoria, minimizando el error "dejando uno fuera"
 * (leave-one-out) en los propios vídeos del canal. Así la importancia de cada variable sale
 * de los datos y no de una opinión.
 */
(function (EB) {
  'use strict';

  const { mean, clamp } = EB.util;
  const { BIN, featsFromTitle, toks, jac } = EB.text;
  const C = EB.config;
  const M = EB.model = {};

  M.DIMS = [
    ...BIN.map(([k, l]) => ({ k, l })),
    { k: 'perfil', l: 'Perfil de público' }, { k: 'diseno', l: 'Diseño visual' },
    { k: 'dur', l: 'Duración' }, { k: 'topic', l: 'Tema (palabras del título)' }
  ];
  /** Métricas que se predicen y qué vídeos sirven para aprenderlas. */
  M.TG = {
    reach: { l: 'Alcance', ok: v => v.dur <= C.SHORT_MAX && v.age >= C.MIN_AGE },
    pct: { l: '% visto', ok: v => v.dur <= C.SHORT_MAX && v.pct != null && (v.aViews ?? v.views) >= 50 },
    spk: { l: 'Subs/1.000', ok: v => v.dur <= C.SHORT_MAX && v.spk != null && (v.aViews ?? v.views) >= 50 }
  };
  M.KEYS = Object.keys(M.TG);
  const HLS = [Infinity, 365, 180, 90, 45];          // vidas medias candidatas (días)
  const H_GRID = [0.5, 1, 2, 4, 8];
  const W_GRID = [0, 0.25, 0.5, 1, 2, 4];
  const DEFAULT_SD = { reach: 0.3, pct: 15, spk: 1 };

  M.itemOf = (title, dur, perfil, diseno) => ({ f: featsFromTitle(title), dur, perfil, diseno: String(diseno ?? ''), tk: toks(title) });

  /** Diferencias por dimensión entre dos vídeos, en el orden de M.DIMS. */
  M.comp = (a, b) => [
    ...BIN.map(([k]) => a.f[k] !== b.f[k] ? 1 : 0),
    a.perfil !== b.perfil ? 1 : 0,
    (a.diseno === '' || b.diseno === '') ? 0.5 : a.diseno === b.diseno ? 0 : 1,
    Math.min(2, Math.abs(a.dur - b.dur) / 20) ** 2,
    1 - jac(a.tk, b.tk)
  ];
  const dot = (W, c) => { let d = 0; for (let m = 0; m < c.length; m++) d += W[m] * c[m]; return d; };

  /**
   * Entrena el modelo con los vídeos ya derivados (ver EB.analysis.derive).
   * @param {object[]} videos
   */
  M.train = videos => {
    const data = videos.filter(v => v.dur <= C.SHORT_MAX).slice(0, 150)
      .map(v => ({ v, it: M.itemOf(v.title, v.dur, v.perfil, v.diseno) }));
    const CM = data.map((a, i) => data.map((b, j) => i === j ? null : M.comp(a.it, b.it)));
    const RECS = HLS.map(hl => data.map(d => hl === Infinity ? 1 : 0.5 ** (Math.max(0, d.v.age) / hl)));
    const sets = {}, stats = {};
    for (const k of M.KEYS) {
      const idx = data.map((d, i) => M.TG[k].ok(d.v) ? i : -1).filter(i => i >= 0);
      const ys = idx.map(i => data[i].v[k]), mu = mean(ys) ?? 0;
      const sd = Math.sqrt(mean(ys.map(y => (y - mu) ** 2)) ?? 0) || DEFAULT_SD[k];
      sets[k] = idx; stats[k] = { mu, sd, n: idx.length };
    }
    const loo = (k, W, H, R) => {
      const idx = sets[k];
      if (idx.length < 4) return null;
      const total = idx.reduce((s, i) => s + data[i].v[k], 0);
      let se = 0, ae = 0, ab = 0;
      for (const i of idx) {
        const y = data[i].v[k], muI = (total - y) / (idx.length - 1);
        let sw = 0, swy = 0;
        for (const j of idx) {
          if (j === i) continue;
          const w = Math.exp(-dot(W, CM[i][j]) / H) * R[j];
          sw += w; swy += w * data[j].v[k];
        }
        const p = (swy + C.LAMBDA * muI) / (sw + C.LAMBDA);
        se += (p - y) ** 2; ae += Math.abs(p - y); ab += Math.abs(muI - y);
      }
      const n = idx.length;
      return { nmse: se / n / stats[k].sd ** 2, mae: ae / n, maeBase: ab / n, rmse: Math.sqrt(se / n), n };
    };

    const W = {}, H = {}, HL = {}, rec = {}, evals = {}, learned = {};
    for (const k of M.KEYS) {
      let w = M.DIMS.map(() => 1), h = 2, t = 0;
      learned[k] = stats[k].n >= 8;
      if (learned[k]) {
        const obj = (w, h, t) => loo(k, w, h, RECS[t]).nmse;
        let best = obj(w, h, t);
        for (let pass = 0; pass < 2; pass++) {
          for (const hh of H_GRID) { const e = obj(w, hh, t); if (e < best - 1e-4) { best = e; h = hh; } }
          for (let tt = 1; tt < HLS.length; tt++) { const e = obj(w, h, tt); if (e < best * 0.99) { best = e; t = tt; } }
          for (let m = 0; m < w.length; m++) for (const val of W_GRID) {
            if (val === w[m]) continue;
            const w2 = [...w]; w2[m] = val;
            const e = obj(w2, h, t);
            if (e < best * 0.99) { best = e; w = w2; }   // solo cambia si mejora al menos un 1 %
          }
        }
      }
      W[k] = w; H[k] = h; HL[k] = HLS[t]; rec[k] = RECS[t]; evals[k] = loo(k, w, h, RECS[t]);
    }
    return { data, sets, stats, W, H, HL, rec, evals, learned, nTrain: Math.max(0, ...Object.values(stats).map(s => s.n)) };
  };

  /** Mejora del modelo frente a predecir siempre la media (0,2 = 20 % menos error). */
  M.improvement = (model, k) => { const e = model.evals[k]; return e && e.maeBase ? 1 - e.mae / e.maeBase : null; };

  /**
   * Predice una métrica para un vídeo hipotético.
   * @param {number} calib corrección de sesgo aprendida de la validación real
   */
  M.predict = (model, it, k, calib = 0) => {
    const idx = model.sets[k], st = model.stats[k];
    if (!idx.length) return null;
    let sw = 0, swy = 0;
    const ws = [];
    for (const i of idx) {
      const d = model.data[i];
      const w = Math.exp(-dot(model.W[k], M.comp(it, d.it)) / model.H[k]) * model.rec[k][i];
      sw += w; swy += w * d.v[k]; ws.push([w, d]);
    }
    const raw = (swy + C.LAMBDA * st.mu) / (sw + C.LAMBDA);
    return {
      pred: raw + calib, raw, err: model.evals[k]?.rmse ?? st.sd, sw,
      near: ws.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([w, d]) => ({ w, v: d.v }))
    };
  };

  M.run = (model, title, dur, perfil, diseno, calib = {}) => {
    const it = M.itemOf(title, dur, perfil, diseno);
    return M.runItem(model, it, calib);
  };
  M.runItem = (model, it, calib = {}) => ({
    it, reach: M.predict(model, it, 'reach', calib.reach || 0),
    pct: M.predict(model, it, 'pct', calib.pct || 0), spk: M.predict(model, it, 'spk', calib.spk || 0)
  });

  const z = (model, k, p) => { if (!p) return 0; const st = model.stats[k]; return st.n ? (p.pred - st.mu) / st.sd : 0; };

  /**
   * Puntuación 0–100 (50 = un Short típico del canal) según el objetivo.
   * @param {'eq'|'reach'|'pct'|'spk'} obj
   * @param {{n:number, lr:number}|null} dem demanda del tema en la competencia
   */
  M.score = (model, r, obj, dem) => {
    const zz = { reach: z(model, 'reach', r.reach), pct: z(model, 'pct', r.pct), spk: z(model, 'spk', r.spk) };
    let s = obj === 'eq' ? 0.5 * zz.reach + 0.25 * zz.pct + 0.25 * zz.spk : zz[obj];
    if (dem && dem.n >= 2 && obj !== 'pct') s += 0.3 * clamp(dem.lr / 0.3, -2, 2);   // señal de mercado
    return Math.round(clamp(50 + 18 * s, 0, 100));
  };

  M.conf = r => { const sw = r.reach?.sw ?? 0; return sw >= 2 ? 'media' : sw >= 0.7 ? 'baja' : 'muy baja'; };

  /** Cuántos vídeos de entrenamiento hay por diseño (para avisar de extrapolaciones). */
  M.designCounts = model => {
    const c = {};
    model.sets.reach.forEach(i => { const d = model.data[i].v.diseno; c[d] = (c[d] || 0) + 1; });
    return c;
  };
})(window.EB = window.EB || {});
