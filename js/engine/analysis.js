/**
 * Análisis estadístico del canal.
 *
 * El perfil de público (P0/P1/P2) es la VARIABLE DE CONTROL: los efectos de gancho, diseño y duración
 * se miden comparando vídeos DENTRO del mismo perfil y combinando después los estratos. Así un perfil
 * con muchas vistas (p. ej. P0) no hace parecer bueno a cualquier rasgo que use mucho.
 */
(function (EB) {
  'use strict';

  const { mean, median, sum, variance, fmt, fx, signed, ageDays } = EB.util;
  const C = EB.config;
  const T = EB.text;
  const A = EB.analysis = {};

  // ---------- Preparación de datos ----------
  /**
   * Completa cada vídeo con: age, reach (log10 vistas − log10 mediana), spk (subs/1.000), tk, f.
   * @returns {number} baseLog: log10 de la mediana de vistas de los Shorts con ≥ MIN_AGE días
   */
  A.derive = videos => {
    videos.forEach(v => { v.age = ageDays(v.date); v.tk = T.toks(v.title); v.f = T.flags(v); v.ft = T.featsFromTitle(v.title); });
    const sh = videos.filter(v => v.dur <= C.SHORT_MAX && v.age >= C.MIN_AGE);
    const baseLog = median(sh.map(v => Math.log10(v.views + 1))) ?? 0;
    videos.forEach(v => {
      v.reach = Math.log10(v.views + 1) - baseLog;
      const vw = v.aViews ?? v.views;
      v.spk = (v.subs != null && vw) ? v.subs / vw * 1000 : null;
    });
    return baseLog;
  };

  A.agg2 = list => {
    const views = sum(list.map(v => v.aViews ?? v.views)), subs = sum(list.map(v => v.subs || 0)), likes = sum(list.map(v => v.aLikes ?? v.likes));
    const pcts = list.filter(v => v.pct != null);
    return { n: list.length, views, subs, spk: views ? subs / views * 1000 : null, lpv: views ? likes / views : null, pct: pcts.length ? mean(pcts.map(v => v.pct)) : null };
  };
  /** Agregado solo con vídeos que ya tienen Analytics (subs != null). */
  A.agg = all => { const r = A.agg2(all.filter(v => v.subs != null)); r.pend = all.filter(v => v.subs == null).length; r.n = all.length; return r; };
  A.cellStats = list => {
    const sh = list.filter(v => v.dur <= C.SHORT_MAX), old = sh.filter(v => v.age >= C.MIN_AGE), a = A.agg2(sh.filter(v => v.subs != null));
    return { n: sh.length, nOld: old.length, reach: old.length ? mean(old.map(v => v.reach)) : null, pct: a.pct, spk: a.spk };
  };

  // ---------- Efectos controlados por perfil ----------
  A.strength = t => Math.abs(t) >= 2 ? 'fuerte' : Math.abs(t) >= 1 ? 'moderada' : 'indicio';
  const SD_FLOOR = { reach: 0.03, pct: 2, spk: 0.2 };

  /**
   * Diferencia media (con rasgo − sin rasgo) en la métrica k, comparando dentro de cada perfil.
   * @param {(v:object)=>boolean} has
   * @returns {{d:number, se:number, t:number, n1:number, n0:number, strata:object[], strength:string}|null}
   */
  A.controlled = (videos, has, k, minPer = 2) => {
    const ok = EB.model.TG[k].ok, strata = [];
    for (const p of Object.keys(C.PERFILES)) {
      const vs = videos.filter(v => v.perfil === p && ok(v));
      const y1 = vs.filter(has).map(v => v[k]), y0 = vs.filter(v => !has(v)).map(v => v[k]);
      if (y1.length < minPer || y0.length < minPer) continue;
      strata.push({
        p, d: mean(y1) - mean(y0), w: y1.length * y0.length / (y1.length + y0.length),
        n1: y1.length, n0: y0.length, v: (variance(y1) ?? 0) / y1.length + (variance(y0) ?? 0) / y0.length
      });
    }
    if (!strata.length) return null;
    const sw = sum(strata.map(s => s.w)), d = sum(strata.map(s => s.w * s.d)) / sw;
    const se = Math.max(Math.sqrt(sum(strata.map(s => s.w ** 2 * s.v))) / sw, SD_FLOOR[k]);
    const t = d / se, n1 = sum(strata.map(s => s.n1)), n0 = sum(strata.map(s => s.n0));
    let strength = A.strength(t);
    if (strength === 'fuerte' && Math.min(n1, n0) < 4) strength = 'moderada';   // con tan pocos vídeos nunca es "fuerte"
    return { d, se, t, n1, n0, strata, strength };
  };

  /** Formato legible de un efecto según la métrica. */
  A.fmtEffect = (k, d) => k === 'reach' ? signed((10 ** d - 1) * 100, 0, ' % vistas') : k === 'pct' ? signed(d, 1, ' pts de % visto') : signed(d, 2, ' subs/1.000');

  A.durBucket = v => v.dur <= 20 ? '≤20 s' : v.dur <= 35 ? '21–35 s' : v.dur <= 50 ? '36–50 s' : v.dur <= 60 ? '51–60 s' : '>60 s';

  /** Rendimiento por perfil (la variable de control), con agregados del canal. */
  A.byPerfil = videos => C.PERFILES_BASE.concat('MX').map(p => {
    const vs = videos.filter(v => v.perfil === p && v.dur <= C.SHORT_MAX);
    if (!vs.length) return null;
    const a = A.agg2(vs.filter(v => v.subs != null)), old = vs.filter(v => v.age >= C.MIN_AGE);
    return { p, n: vs.length, ...a, reach: old.length ? mean(old.map(v => v.reach)) : null, spkList: vs.filter(v => v.spk != null && (v.aViews ?? v.views) >= 50).map(v => v.spk) };
  }).filter(Boolean);

  // ---------- Competencia ----------
  A.prepComp = compData => { if (compData?.videos) compData.videos.forEach(c => { c.tk = T.toks(c.title); c.f = T.featsFromTitle(c.title); }); };

  A.demand = (compData, tk) => {
    if (!compData?.videos?.length || !tk.length) return null;
    const m = compData.videos.filter(c => c.dur <= C.SHORT_MAX).map(c => ({ c, s: T.jac(tk, c.tk) })).filter(x => x.s >= 0.15).sort((a, b) => b.s - a.s);
    if (!m.length) return { n: 0 };
    const sw = sum(m.map(x => x.s)), lr = sum(m.map(x => x.s * Math.log10(Math.max(x.c.ratio, 0.05)))) / sw;
    return { n: m.length, lr, near: m.slice(0, 3).map(x => x.c) };
  };

  /** Temas y formatos que funcionan en la competencia y el canal no usa. */
  A.gapData = (compData, videos) => {
    if (!compData?.videos?.length) return null;
    const cv = compData.videos.filter(c => c.dur <= C.SHORT_MAX), mine = videos.filter(v => v.dur <= C.SHORT_MAX);
    const st = {};
    cv.forEach(c => c.tk.forEach(t => {
      const s = (st[t] ??= { t, n: 0, lr: 0, ch: new Set(), ex: null });
      s.n++; s.lr += Math.log10(Math.max(c.ratio, 0.05)); s.ch.add(c.h);
      if (!s.ex || c.ratio > s.ex.ratio) s.ex = c;
    }));
    const myN = {}, myLr = {};
    mine.filter(v => v.age >= C.MIN_AGE).forEach(v => v.tk.forEach(t => { myN[t] = (myN[t] || 0) + 1; myLr[t] = (myLr[t] || 0) + v.reach; }));
    const topics = Object.values(st).filter(s => s.n >= 2).map(s => ({ ...s, m: s.lr / s.n, mine: mine.filter(v => v.tk.includes(s.t)).length }));
    const grouped = {};   // palabras que aparecen siempre en los mismos vídeos = un solo tema
    topics.filter(s => s.m > 0.1 && s.mine === 0).forEach(s => {
      const key = cv.filter(c => c.tk.includes(s.t)).map(c => c.h + c.id).sort().join();
      (grouped[key] ??= { ...s, ts: [] }).ts.push(s.t);
    });
    const gaps = Object.values(grouped).sort((a, b) => b.m * Math.sqrt(b.n) - a.m * Math.sqrt(a.n)).slice(0, 12);
    const strong = Object.keys(myLr).filter(t => myN[t] >= 2).map(t => ({ t, n: myN[t], m: myLr[t] / myN[t] })).filter(s => s.m > 0.1).sort((a, b) => b.m - a.m).slice(0, 8);
    let hits = cv.filter(c => c.ratio >= 2), hitsLbl = '≥2× su mediana';
    if (hits.length < 5) { hits = [...cv].sort((a, b) => b.ratio - a.ratio).slice(0, Math.max(3, Math.ceil(cv.length / 4))); hitsLbl = 'su 25 % mejor'; }
    const rate = (list, k) => list.length ? list.filter(x => (x.f || x.ft || T.featsFromTitle(x.title))[k]).length / list.length * 100 : null;
    const fmtRows = T.BIN.map(([k, l]) => ({ k, l, them: rate(hits, k), themAll: rate(cv, k), me: rate(mine.map(v => ({ f: v.ft })), k) }));
    return { cv, mine, hits, hitsLbl, gaps, strong, fmtRows, durThem: median(hits.map(c => c.dur)), durMe: median(mine.map(v => v.dur)) };
  };

  // ---------- Validación de predicciones guardadas ----------
  A.matchReal = (r, videos) => {
    const key = T.normT(r.title).slice(0, 20);
    return key.length >= 5 ? videos.find(v => T.normT(v.title).startsWith(key) && v.date >= r.date) || null : null;
  };
  /** Compara predicciones guardadas con el resultado real (vídeos con ≥ MIN_AGE días). Usa la predicción sin calibrar. */
  A.validation = (preds, videos) => {
    const raw = (r, k) => r['raw_' + k] ?? r[k];
    const rows = preds.map(r => ({ r, v: A.matchReal(r, videos) }))
      .filter(x => x.v && x.v.age >= C.MIN_AGE && raw(x.r, 'reach') != null && x.v.dur <= C.SHORT_MAX);
    if (!rows.length) return null;
    const dR = rows.map(x => x.v.reach - raw(x.r, 'reach'));
    const pr = rows.filter(x => raw(x.r, 'pct') != null && x.v.pct != null), dP = pr.map(x => x.v.pct - raw(x.r, 'pct'));
    const sr = rows.filter(x => raw(x.r, 'spk') != null && x.v.spk != null), dS = sr.map(x => x.v.spk - raw(x.r, 'spk'));
    const dir = rows.filter(x => Math.sign(x.r.reach) === Math.sign(x.v.reach)).length / rows.length;
    const rank = a => { const o = a.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = []; o.forEach(([, i], j) => r[i] = j); return r; };
    let rho = null;
    if (rows.length >= 4) {
      const a = rank(rows.map(x => x.r.reach)), b = rank(rows.map(x => x.v.reach)), n = rows.length;
      rho = 1 - 6 * sum(a.map((x, i) => (x - b[i]) ** 2)) / (n * (n * n - 1));
    }
    return {
      rows, n: rows.length, maeR: mean(dR.map(Math.abs)), biasR: mean(dR),
      nP: dP.length, maeP: mean(dP.map(Math.abs)), biasP: mean(dP), nS: dS.length, maeS: mean(dS.map(Math.abs)), biasS: mean(dS), dir, rho
    };
  };
  /**
   * Corrección de sesgo aprendida de la validación real, encogida hacia 0 con pocos datos
   * (con 5 validaciones se aplica la mitad del sesgo observado; con 20, el 80 %).
   */
  A.calibration = V => {
    const sh = n => n >= 3 ? n / (n + 5) : 0;
    if (!V) return { reach: 0, pct: 0, spk: 0, n: 0 };
    return { reach: (V.biasR ?? 0) * sh(V.n), pct: (V.biasP ?? 0) * sh(V.nP), spk: (V.biasS ?? 0) * sh(V.nS), n: V.n };
  };

  // ---------- Ritmo de crecimiento ----------
  A.pace = (daily, subsNow, meta) => {
    if (!daily?.length) return null;
    const last = daily.slice(-28), prev = daily.slice(-56, -28);
    const net = sum(last.map(d => d.gained - d.lost)), views = sum(last.map(d => d.views));
    const prevViews = prev.length ? sum(prev.map(d => d.views)) : null, prevNet = prev.length ? sum(prev.map(d => d.gained - d.lost)) : null;
    const perDay = net / last.length;
    const left = meta - subsNow;
    return {
      net, views, prevViews, prevNet, perDay, days: last.length,
      viewsChange: prevViews ? views / prevViews - 1 : null,
      eta: left <= 0 ? 0 : perDay > 0 ? Math.ceil(left / perDay) : null
    };
  };

  // ---------- Resumen ejecutivo ----------
  /**
   * Hallazgos ordenados por evidencia. Cada uno: {area, kind:'up'|'down'|'info', text, strength, weight}.
   */
  A.findings = app => {
    const vs = app.videos.filter(v => v.dur <= C.SHORT_MAX), out = [];
    if (!vs.length) return out;
    const P = C.PERFILES;

    // 1. Perfil (variable de control): qué público convierte y cuál trae vistas
    const bp = A.byPerfil(vs).filter(x => x.p !== 'MX' && x.spk != null);
    if (bp.length >= 2) {
      const bySpk = [...bp].sort((a, b) => b.spk - a.spk), top = bySpk[0], low = bySpk.at(-1);
      const totalViews = sum(bp.map(x => x.views)) || 1, viewsLead = [...bp].sort((a, b) => b.views - a.views)[0];
      const v1 = variance(top.spkList), v0 = variance(low.spkList);
      const t = (v1 != null && v0 != null) ? (mean(top.spkList) - mean(low.spkList)) / Math.max(Math.sqrt(v1 / top.spkList.length + v0 / low.spkList.length), 0.2) : 0;
      if (low.spk > 0 && top.spk / low.spk >= 1.3) out.push({
        area: 'Perfil', kind: 'up', strength: A.strength(t), weight: 3 + Math.abs(t),
        text: `<b>${P[top.p]}</b> es el público que más suscribe: <b>${fmt(top.spk, 1)} subs/1.000</b>, ${fmt(top.spk / low.spk, 1)}× más que ${P[low.p]} (${fmt(low.spk, 1)}). ` +
          (viewsLead.p !== top.p ? `En cambio ${P[viewsLead.p]} aporta el ${fmt(viewsLead.views / totalViews * 100, 0)} % de tus vistas: atrae público pero convierte menos.` : `Además aporta el ${fmt(top.views / totalViews * 100, 0)} % de tus vistas.`)
      });
      const share = top.n / vs.length;
      if (share < 0.34 && top.p !== viewsLead.p) out.push({
        area: 'Perfil', kind: 'info', strength: 'moderada', weight: 2.5,
        text: `Solo el ${fmt(share * 100, 0)} % de tus Shorts son ${P[top.p]}, pese a ser el perfil que mejor convierte.`
      });
    }

    // 2. Ganchos del título, controlando por perfil. Prioriza suscriptores y vistas; un hallazgo por rasgo.
    const PRIO = { spk: 1.3, reach: 1.2, pct: 1 }, hooks = [];
    T.BIN.forEach(([b, l]) => {
      const cand = ['spk', 'reach', 'pct'].map(k => ({ b, l, k, e: A.controlled(vs, v => v.ft[b], k) }))
        .filter(h => h.e && Math.abs(h.e.t) >= 1).sort((x, y) => Math.abs(y.e.t) * PRIO[y.k] - Math.abs(x.e.t) * PRIO[x.k]);
      if (cand.length) hooks.push({ ...cand[0], rank: Math.abs(cand[0].e.t) * PRIO[cand[0].k] });
    });
    hooks.sort((a, b) => b.rank - a.rank).slice(0, 4).forEach(h => out.push({
      area: 'Gancho', kind: h.e.d > 0 ? 'up' : 'down', strength: h.e.strength, weight: 1.5 + Math.abs(h.e.t),
      text: `<b>${h.l}</b>: ${A.fmtEffect(h.k, h.e.d)} comparando dentro del mismo perfil (${h.e.n1} con · ${h.e.n0} sin).`
    }));

    // 3. Diseño visual
    const labeled = vs.filter(v => v.diseno !== '');
    if (labeled.length < 6) out.push({
      area: 'Diseño', kind: 'info', strength: 'sin datos', weight: 2.8,
      text: `Solo ${labeled.length} de ${vs.length} Shorts tienen el <b>diseño</b> etiquetado. Sin eso el motor no puede decirte qué estilo visual le va a cada perfil.`
    });
    else {
      const ds = Object.keys(C.DISENOS).map(d => ({ d, e: A.controlled(labeled, v => v.diseno === d, 'reach') })).filter(x => x.e).sort((a, b) => b.e.t - a.e.t);
      if (ds.length) {
        const best = ds[0], worst = ds.at(-1);
        if (best.e.d > 0) out.push({ area: 'Diseño', kind: 'up', strength: best.e.strength, weight: 1.5 + Math.abs(best.e.t), text: `El diseño <b>${C.DISENOS[best.d]}</b> rinde ${A.fmtEffect('reach', best.e.d)} frente al resto, dentro del mismo perfil (${best.e.n1} vídeos).` });
        if (worst !== best && worst.e.d < 0) out.push({ area: 'Diseño', kind: 'down', strength: worst.e.strength, weight: 1.2 + Math.abs(worst.e.t), text: `El diseño <b>${C.DISENOS[worst.d]}</b> rinde ${A.fmtEffect('reach', worst.e.d)} frente al resto (${worst.e.n1} vídeos).` });
      }
    }

    // 4. Duración
    const buckets = ['≤20 s', '21–35 s', '36–50 s', '51–60 s', '>60 s'];
    const db = buckets.map(b => ({ b, e: A.controlled(vs, v => A.durBucket(v) === b, 'pct') })).filter(x => x.e && Math.abs(x.e.t) >= 1).sort((a, b) => b.e.t - a.e.t);
    if (db.length) out.push({ area: 'Duración', kind: db[0].e.d > 0 ? 'up' : 'down', strength: db[0].e.strength, weight: 1 + Math.abs(db[0].e.t), text: `Los Shorts de <b>${db[0].b}</b> tienen ${A.fmtEffect('pct', db[0].e.d)} frente al resto, dentro del mismo perfil.` });

    // 5. Bucles: % visto por encima de 100 %
    const loops = vs.filter(v => v.pct != null && v.pct > 100);
    if (loops.length) {
      const e = A.controlled(vs, v => v.pct != null && v.pct > 100, 'spk');
      out.push({ area: 'Retención', kind: 'info', strength: e ? e.strength : 'indicio', weight: 1 + (e ? Math.abs(e.t) : 0),
        text: `${loops.length} Shorts superan el 100 % visto (la gente los repite en bucle)${e ? `; convierten ${A.fmtEffect('spk', e.d)} frente al resto de su perfil` : ''}.` });
    }

    // 6. Competencia
    const g = A.gapData(app.compData, app.videos);
    if (g?.gaps.length) out.push({ area: 'Competencia', kind: 'info', strength: g.gaps[0].n >= 4 ? 'moderada' : 'indicio', weight: 1.2,
      text: `Tema que funciona en tu competencia y nunca has tocado: <b>${g.gaps[0].ts.map(T.label).join(' ')}</b> (${fx(g.gaps[0].m)} su mediana en ${g.gaps[0].n} vídeos).` });

    // 7. Ritmo
    const pc = A.pace(app.daily, app.subsNow, app.meta);
    if (pc?.viewsChange != null && Math.abs(pc.viewsChange) >= 0.15) out.push({ area: 'Ritmo', kind: pc.viewsChange > 0 ? 'up' : 'down', strength: 'moderada', weight: 2,
      text: `Tus vistas de los últimos 28 días ${pc.viewsChange > 0 ? 'suben' : 'bajan'} un ${fmt(Math.abs(pc.viewsChange) * 100, 0)} % frente a los 28 anteriores (${fmt(pc.views)} vs ${fmt(pc.prevViews)}).` });

    return out.sort((a, b) => b.weight - a.weight);
  };

  /** Acciones concretas, de más a menos importante. */
  A.recommendations = app => {
    const vs = app.videos.filter(v => v.dur <= C.SHORT_MAX), out = [];
    if (!vs.length) return out;
    const X = app.lastX, H = EB.explorer?.HOOKS || [];
    if (X?.bets?.[0]) { const c = X.bets[0]; out.push(`<b>Próximo vídeo (apuesta segura):</b> «${H[c.hi].ex(c.t.l)}» · ${H[c.hi].l} · ${c.p} · ${C.DISENOS[c.d]} · ${c.u} s. Puntuación prevista ${c.s}.`); }
    if (X?.exps?.[0]) { const c = X.exps[0]; out.push(`<b>Experimento de la semana:</b> prueba ${c.p} con ${C.DISENOS[c.d]} (solo tienes ${c.cell} vídeo${c.cell === 1 ? '' : 's'} así), por ejemplo «${H[c.hi].ex(c.t.l)}».`); }
    const bp = A.byPerfil(vs).filter(x => x.p !== 'MX' && x.spk != null).sort((a, b) => b.spk - a.spk);
    if (bp.length >= 2 && bp[0].n / vs.length < 0.34) out.push(`<b>Publica más ${C.PERFILES[bp[0].p]}:</b> convierte ${fmt(bp[0].spk, 1)} subs/1.000 y solo es el ${fmt(bp[0].n / vs.length * 100, 0)} % de tus Shorts. Para captar suscriptores, súbelo al menos a 1 de cada 3.`);
    const hookRec = T.BIN.map(([b, l]) => ({ l, e: A.controlled(vs, v => v.ft[b], 'spk'), use: vs.filter(v => v.ft[b]).length / vs.length }))
      .filter(x => x.e && x.e.t >= 1 && x.use < 0.5).sort((a, b) => b.e.t - a.e.t)[0];
    if (hookRec) out.push(`<b>Usa «${hookRec.l}» en más títulos:</b> convierte ${A.fmtEffect('spk', hookRec.e.d)} dentro del mismo perfil y hoy solo lo usa el ${fmt(hookRec.use * 100, 0)} % de tus Shorts.`);
    const unl = vs.filter(v => v.diseno === '').length;
    if (unl) out.push(`<b>Etiqueta el diseño de ${unl} Short${unl === 1 ? '' : 's'}</b> en «Tus vídeos». Es la variable que más falta para afinar el predictor.`);
    const imp = app.model ? EB.model.improvement(app.model, 'reach') : null;
    if (imp != null && imp < 0.05) out.push(`<b>Toma las predicciones de alcance con cautela:</b> todavía no aciertan mejor que tu media. Publica y etiqueta más vídeos para que el motor aprenda.`);
    return out.slice(0, 6);
  };
})(window.EB = window.EB || {});
