/**
 * Motor predictivo por dentro: cuánto acierta, qué pesa en cada métrica, efectos controlados por perfil
 * y cómo evolucionan los pesos.
 */
(function (EB) {
  'use strict';

  const { fmt, esc } = EB.util, C = EB.config, A = EB.analysis, MD = EB.model, T = EB.text, UI = EB.ui, $ = UI.$;

  /** Efecto de cada dimensión en la métrica k, comparando dentro de cada perfil. */
  function effects(app, k) {
    const vs = app.shorts(), out = {};
    const show = e => `<b class="${e.d >= 0 ? 'pos' : 'negc'}">${A.fmtEffect(k, e.d)}</b> <span class="mute">(${e.n1} con · ${e.n0} sin)</span> ${UI.strengthTag(e.strength)}`;
    T.BIN.forEach(([b]) => { const e = A.controlled(vs, v => v.ft[b], k); if (e) out[b] = show(e); });
    const best = (vals, has, lbl) => {
      const r = vals.map(x => ({ x, e: A.controlled(vs, v => has(v, x), k) })).filter(y => y.e).sort((a, b) => b.e.d - a.e.d);
      return r.length >= 2 ? `Mejor: <b class="pos">${esc(lbl(r[0].x))}</b> (${A.fmtEffect(k, r[0].e.d)}) ${UI.strengthTag(r[0].e.strength)} · Peor: <b class="negc">${esc(lbl(r.at(-1).x))}</b> (${A.fmtEffect(k, r.at(-1).e.d)})` : null;
    };
    out.diseno = best(Object.keys(C.DISENOS), (v, d) => v.diseno === d, d => C.DISENOS[d]);
    out.dur = best(['≤20 s', '21–35 s', '36–50 s', '51–60 s', '>60 s'], (v, b) => A.durBucket(v) === b, b => b);
    const bp = A.byPerfil(vs).filter(x => x.p !== 'MX');
    const kv = x => k === 'spk' ? x.spk : k === 'pct' ? x.pct : x.reach;
    const sorted = bp.filter(x => kv(x) != null).sort((a, b) => kv(b) - kv(a));
    if (sorted.length >= 2) out.perfil = `Variable de control. Mejor: <b class="pos">${esc(C.PERFILES[sorted[0].p])}</b> · Peor: <b class="negc">${esc(C.PERFILES[sorted.at(-1).p])}</b>`;
    return out;
  }

  EB.ui.register({
    id: 'model', order: 70, title: 'Motor predictivo: qué ha aprendido y cuánto acierta',
    html: () => `<div class="row" style="margin-bottom:8px"><label for="mdMetric">Ver efectos en</label><select id="mdMetric"><option value="spk">Subs/1.000</option><option value="reach">Alcance</option><option value="pct">% visto</option></select></div>
      <div id="mdOut">${UI.empty('Entra con Google para entrenarlo con tus vídeos.')}</div>`,

    init(app) { $('mdMetric').addEventListener('change', () => this.render(app)); },

    render(app) {
      const M = app.model;
      if (!M) return;
      const ks = MD.KEYS, k = $('mdMetric').value, eff = effects(app, k);
      const ev = ks.map(kk => {
        const e = M.evals[kk], t = MD.TG[kk];
        if (!e) return `<tr><td>${t.l}</td><td colspan="3" class="mute">Faltan vídeos (mínimo 4)</td></tr>`;
        const imp = MD.improvement(M, kk) * 100;
        const show = kk === 'reach' ? x => '×' + fmt(10 ** x, 2) : kk === 'pct' ? x => fmt(x, 1) + ' pts' : x => fmt(x, 2);
        return `<tr><td>${t.l}</td><td class="n">${show(e.mae)}</td><td class="n">${show(e.maeBase)}</td><td class="n"><b class="${imp >= 0 ? 'pos' : 'negc'}">${imp >= 0 ? '+' : ''}${fmt(imp, 0)} %</b></td></tr>`;
      }).join('');
      const maxW = Math.max(0.01, ...ks.flatMap(kk => M.W[kk]));
      const wCell = (kk, m) => `<td><div class="bar"><i style="width:${M.W[kk][m] / maxW * 100}%"></i></div><span class="mute">${M.W[kk][m] === 0 ? 'no influye' : fmt(M.W[kk][m], 2)}</span></td>`;
      const hist = app.wHist.length > 1 ? `<h3>Cómo han evolucionado los pesos</h3><div class="scroll"><table><thead><tr><th>Fecha</th><th class="n">Shorts</th><th class="n">Con diseño</th><th class="n">Mejora alcance</th><th class="n">Mejora subs</th><th>Lo que más pesaba en el alcance</th></tr></thead><tbody>${app.wHist.slice(0, 12).map(h => `<tr><td>${esc(h.date)}</td><td class="n">${h.n}</td><td class="n">${h.nd ?? '–'}</td><td class="n">${h.imp.reach == null ? '–' : fmt(h.imp.reach * 100, 0) + ' %'}</td><td class="n">${h.imp.spk == null ? '–' : fmt(h.imp.spk * 100, 0) + ' %'}</td><td class="mute">${MD.DIMS.map((d, m) => ({ l: d.l, w: h.W.reach?.[m] ?? 0 })).filter(x => x.w > 0).sort((a, b) => b.w - a.w).slice(0, 3).map(x => esc(x.l)).join(' · ')}</td></tr>`).join('')}</tbody></table></div><p class="mute">Una foto por día. Si la mejora sube a medida que publicas y etiquetas, el motor está aprendiendo.</p>` : '';
      $('mdOut').innerHTML = `<h3>¿Cuánto acierta? (oculta cada vídeo y lo predice con el resto)</h3>
        <div class="scroll"><table><thead><tr><th>Métrica</th><th class="n">Error medio del predictor</th><th class="n">Error si dijera siempre tu media</th><th class="n">Mejora</th></tr></thead><tbody>${ev}</tbody></table></div>
        <p class="mute">Mejora negativa o cercana a 0 = en esa métrica el predictor aún no sabe más que tu media. ${ks.every(kk => M.learned[kk]) ? '' : 'Con menos de 8 vídeos en una métrica usa pesos por defecto.'}</p>
        <h3>Qué pesa en cada métrica y qué efecto tiene</h3>
        <div class="scroll"><table><thead><tr><th>Dimensión</th>${ks.map(kk => `<th style="width:13%">Peso en ${MD.TG[kk].l.toLowerCase()}</th>`).join('')}<th>Efecto real en ${esc(MD.TG[k].l.toLowerCase())}, dentro del mismo perfil</th></tr></thead><tbody>
        ${MD.DIMS.map((d, m) => `<tr><td>${esc(d.l)}</td>${ks.map(kk => wCell(kk, m)).join('')}<td>${eff[d.k] || '<span class="mute">pocos vídeos para compararlo</span>'}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="mute">Peso = cuánto usa el motor esa dimensión para decidir qué vídeos se parecen (aprendido de tus datos). Efecto = diferencia media entre los vídeos que la tienen y los que no, comparando solo vídeos del mismo perfil.</p>
        <p class="mute">Memoria: ${ks.map(kk => `${MD.TG[kk].l} ${M.HL[kk] === Infinity ? 'usa todos tus vídeos por igual' : `da la mitad de peso a un vídeo de hace ${M.HL[kk]} días`}`).join(' · ')}.</p>
        ${hist}`;
    },

    report(app) {
      const M = app.model;
      if (!M) return [];
      const L = ['FIABILIDAD DEL PREDICTOR (error medio dejando cada vídeo fuera vs. predecir siempre la media):'];
      MD.KEYS.forEach(k => { const e = M.evals[k]; if (e) L.push(`- ${MD.TG[k].l}: ${k === 'reach' ? '×' + fmt(10 ** e.mae, 2) : fmt(e.mae, 2)} vs ${k === 'reach' ? '×' + fmt(10 ** e.maeBase, 2) : fmt(e.maeBase, 2)} (${e.n} vídeos)`); });
      MD.KEYS.forEach(k => L.push(`Lo que más pesa en ${MD.TG[k].l}: ` + MD.DIMS.map((d, m) => ({ l: d.l, w: M.W[k][m] })).filter(x => x.w > 0).sort((a, b) => b.w - a.w).slice(0, 4).map(x => `${x.l} ${fmt(x.w, 2)}`).join(' · ')));
      return L;
    }
  });
})(window.EB = window.EB || {});
