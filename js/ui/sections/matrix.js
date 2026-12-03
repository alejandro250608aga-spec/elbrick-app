/**
 * Mapa de calor perfil × diseño con el rendimiento real de cada combinación.
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc } = EB.util, C = EB.config, A = EB.analysis, UI = EB.ui, $ = UI.$;

  EB.ui.register({
    id: 'matrix', order: 40, title: 'Qué combinación funciona: perfil × diseño',
    html: () => `
      <div class="row" style="margin-bottom:10px"><label for="mxMetric">Métrica</label><select id="mxMetric"><option value="reach">Alcance (× tu mediana de vistas)</option><option value="pct">% visto</option><option value="spk">Subs/1.000</option></select>
        <button class="sec small" id="bulkD">Marcar los vídeos sin diseño como «0 · Actual»</button></div>
      <div class="scroll" id="matrixOut">${UI.empty('Entra con Google y asigna un diseño a cada vídeo en la tabla «Tus vídeos».')}</div>
      <p class="mute">Verde = mejor que tu media; rojo = peor. Las celdas grises tienen menos de 2 vídeos: no saques conclusiones de ellas todavía.</p>`,

    init(app) {
      $('mxMetric').addEventListener('change', () => this.render(app));
      $('bulkD').addEventListener('click', () => {
        const sin = app.videos.filter(v => v.diseno === '');
        if (!sin.length || !confirm(`¿Marcar ${sin.length} vídeos sin diseño como «0 · Actual»?`)) return;
        sin.forEach(v => { app.disenos[v.id] = '0'; });
        app.save('disenos'); app.retrain();
      });
    },

    render(app) {
      if (!app.loaded()) return;
      const vs = app.videos, k = $('mxMetric').value;
      const ps = Object.keys(C.PERFILES).filter(p => vs.some(v => v.perfil === p));
      const ds = [...Object.keys(C.DISENOS).filter(d => vs.some(v => v.diseno === d)), ''];
      const tot = A.cellStats(vs), base = tot[k];
      const show = s => { const x = s[k]; return x == null ? '–' : k === 'reach' ? fx(x) : k === 'pct' ? fmt(x, 0) + ' %' : fmt(x, 1); };
      const z = s => { const x = s[k]; if (x == null || base == null) return 0; return k === 'reach' ? (x - base) / 0.3 : k === 'pct' ? (x - base) / 15 : (x - base) / Math.max(base, 0.5); };
      const cell = s => {
        const few = (k === 'reach' ? s.nOld : s.n) < 2;
        return `<td class="${few ? 'nod' : ''}" style="${few || !s.n ? '' : `background:${UI.heatBg(z(s))}`}">${s.n ? `${show(s)}<div class="mute" style="font-weight:500">${s.n} vídeo${s.n > 1 ? 's' : ''}</div>` : '<span class="mute">·</span>'}</td>`;
      };
      $('matrixOut').innerHTML = `<table class="heat"><thead><tr><th></th>${ds.map(d => `<th>${d === '' ? 'Sin diseño' : esc(C.DISENOS[d])}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        ${ps.map(p => `<tr><td class="lbl"><b>${esc(C.PERFILES[p])}</b></td>${ds.map(d => cell(A.cellStats(vs.filter(v => v.perfil === p && v.diseno === d)))).join('')}${cell(A.cellStats(vs.filter(v => v.perfil === p)))}</tr>`).join('')}
        <tr><td class="lbl"><b>Total</b></td>${ds.map(d => cell(A.cellStats(vs.filter(v => v.diseno === d)))).join('')}${cell(tot)}</tr></tbody></table>`;
    },

    report(app) {
      if (!app.loaded()) return [];
      const L = ['POR DISEÑO (vídeos · alcance medio · % visto · subs/1.000):'];
      [...Object.keys(C.DISENOS), ''].forEach(d => { const c = A.cellStats(app.videos.filter(v => v.diseno === d)); if (c.n) L.push(`- ${d === '' ? 'Sin diseño asignado' : C.DISENOS[d]}: ${c.n} · ${fx(c.reach)} · ${fmt(c.pct, 0)} % · ${fmt(c.spk, 1)}`); });
      const cells = [];
      Object.keys(C.PERFILES).forEach(p => Object.keys(C.DISENOS).forEach(d => { const c = A.cellStats(app.videos.filter(v => v.perfil === p && v.diseno === d)); if (c.nOld >= 2) cells.push({ p, d, c }); }));
      if (cells.length) {
        cells.sort((a, b) => b.c.reach - a.c.reach);
        L.push('PERFIL × DISEÑO con ≥2 vídeos (alcance · % visto · subs/1.000 · n), de mejor a peor:');
        cells.forEach(x => L.push(`- ${x.p} + ${C.DISENOS[x.d]}: ${fx(x.c.reach)} · ${fmt(x.c.pct, 0)} % · ${fmt(x.c.spk, 1)} · ${x.c.n}`));
      }
      return L;
    }
  });
})(window.EB = window.EB || {});
