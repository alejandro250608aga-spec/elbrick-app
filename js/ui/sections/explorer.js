/**
 * Explorador: qué combinación de tema, gancho, perfil, diseño y duración maximiza vistas o suscriptores.
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc } = EB.util, C = EB.config, UI = EB.ui, $ = UI.$;
  const H = () => EB.explorer.HOOKS;

  EB.ui.register({
    id: 'explorer', order: 30, title: 'Explorador: qué combinación maximiza tus resultados',
    intro: 'Prueba todas las combinaciones de <b>tema</b> (los tuyos y los huecos de la competencia), <b>gancho</b>, <b>perfil</b>, <b>diseño</b> y <b>duración</b> con el motor entrenado. Separa lo que ya sabes que funciona (apuestas) de lo que todavía no has probado pero podría superarlo (experimentos).',
    html: () => `
      <div class="row" style="margin-bottom:10px">
        <label for="xObj">Maximizar</label><select id="xObj"><option value="reach">Visualizaciones (alcance)</option><option value="spk">Captación de suscriptores</option><option value="eq">Equilibrado</option></select>
        <label class="row" style="gap:6px"><input type="checkbox" id="xGaps" checked> Incluir huecos de la competencia</label>
      </div>
      <div id="xOut">${UI.empty('Entra con Google para explorar.')}</div>`,

    init(app) {
      $('xObj').value = app.xObj; $('xGaps').checked = app.xGaps;
      const go = () => { app.xObj = $('xObj').value; app.xGaps = $('xGaps').checked; app.explore(); app.render(); };
      $('xObj').addEventListener('change', go);
      $('xGaps').addEventListener('change', go);
      $('xOut').addEventListener('click', e => {
        const b = e.target.closest('[data-use]');
        if (!b) return;
        const c = JSON.parse(b.dataset.use);
        $('pT').value = c.t; $('pP').value = c.p; $('pDis').value = c.d; $('pD').value = c.u;
        $('pObj').value = app.xObj === 'eq' ? 'eq' : app.xObj;
        $('pred').scrollIntoView({ behavior: 'smooth' });
        $('pGo').click();
      });
    },

    render(app) {
      const X = app.lastX;
      if (!app.model) return;
      if (!X) { $('xOut').innerHTML = UI.empty('Hacen falta al menos 3 Shorts con más de una semana.'); return; }
      const ex = c => H()[c.hi].ex(c.t.l);
      const pred = c => `${fx(c.r.reach.pred)} vistas${c.r.spk ? ' · ' + fmt(c.r.spk.pred, 1) + ' subs/1.000' : ''}${c.r.pct ? ' · ' + fmt(c.r.pct.pred, 0) + ' % visto' : ''}`;
      const use = c => `<button class="sec small" data-use='${esc(JSON.stringify({ t: ex(c), p: c.p, d: c.d, u: c.u }))}'>Probar en el predictor</button>`;
      const card = (c, extra = '') => `<div class="prof"><div class="row" style="justify-content:space-between"><b>${esc(c.t.l)}${c.t.src === 'hueco' ? ' <span class="tag neu">hueco</span>' : ''}</b>${UI.scoreTag(c.s)}</div>
        <div style="margin:6px 0"><span class="mute">Ejemplo:</span> «${esc(ex(c))}»</div>
        <div class="mute">${esc(H()[c.hi].l)} · ${esc(c.p)} · ${esc(C.DISENOS[c.d])} · ${c.u} s</div>
        <div class="mute">${pred(c)}</div>${extra}<div style="margin-top:8px">${use(c)}</div></div>`;
      const margHtml = Object.entries(X.marg).map(([k, arr]) => {
        const max = Math.max(...arr.map(a => a.s), 1), min = Math.min(...arr.map(a => a.s));
        return `<div class="prof"><b>${k}</b>${arr.map((a, i) => `<div style="margin-top:6px"><div class="row" style="justify-content:space-between;font-size:13px"><span${i === 0 ? ' style="color:var(--yel);font-weight:700"' : ''}>${esc(a.l)}</span><span class="mute">${a.s}</span></div><div class="bar"><i style="width:${max > min ? (a.s - min) / (max - min) * 85 + 15 : 100}%;${i === 0 ? 'background:var(--yel)' : ''}"></i></div></div>`).join('')}</div>`;
      }).join('');
      const sp = Object.entries(X.spread).sort((a, b) => b[1] - a[1]);
      $('xOut').innerHTML = `<p class="mute">${fmt(X.n)} combinaciones evaluadas para maximizar ${esc($('xObj').selectedOptions[0].text.toLowerCase())}.</p>
        <h3>Mejores apuestas (combinaciones de perfil y diseño que ya has probado al menos 2 veces)</h3>
        ${X.bets.length ? `<div class="grid3">${X.bets.map(c => card(c)).join('')}</div>` : UI.empty('Aún no hay ninguna combinación perfil + diseño con 2 o más vídeos. Etiqueta los diseños en «Tus vídeos».')}
        <h3>Experimentos recomendados (combinaciones casi sin probar con más potencial)</h3>
        ${X.exps.length ? `<div class="grid3">${X.exps.map(c => card(c, `<div class="mute" style="margin-top:4px">Tienes ${c.cell} vídeo${c.cell === 1 ? '' : 's'} con ${esc(c.p)} + ${esc(C.DISENOS[c.d])}: resultado incierto, entre ${fx(c.r.reach.pred - c.r.reach.err)} y ${fx(c.r.reach.pred + c.r.reach.err)} vistas. Publícalo para que el motor aprenda.</div>`)).join('')}</div>` : UI.empty('Ya has probado todas las combinaciones de perfil y diseño.')}
        <h3>Qué valor de cada variable da la mejor puntuación</h3>
        <p class="mute">Para cada opción, la mejor puntuación posible eligiendo bien el resto. La amarilla es la ganadora; si las barras casi no se diferencian, esa variable apenas importa en tu canal.</p>
        <div class="grid3">${margHtml}</div>
        <p class="mute">Lo que más mueve la puntuación ahora mismo: <b style="color:var(--ink)">${sp.filter(x => x[1] >= 3).map(x => `${x[0].toLowerCase()} (${x[1]} pts)`).join(', ') || 'nada destaca todavía'}</b>.${sp.some(x => x[1] < 3) ? ` Apenas influye: ${sp.filter(x => x[1] < 3).map(x => x[0].toLowerCase()).join(', ')}.` : ''}</p>`;
    },

    report(app) {
      const X = app.lastX;
      if (!X) return [];
      const L = [`EXPLORADOR (maximizando ${app.xObj === 'reach' ? 'visualizaciones' : app.xObj === 'spk' ? 'suscriptores' : 'equilibrio'}, ${X.n} combinaciones):`];
      X.bets.slice(0, 4).forEach(c => L.push(`- Apuesta: ${c.t.l} · ${H()[c.hi].l} · ${c.p} · ${C.DISENOS[c.d]} · ${c.u}s → ${c.s} pts, ${fx(c.r.reach.pred)} vistas`));
      X.exps.slice(0, 3).forEach(c => L.push(`- Experimento: ${c.t.l} · ${H()[c.hi].l} · ${c.p} · ${C.DISENOS[c.d]} · ${c.u}s → ${c.s} pts (solo ${c.cell} vídeos con esa combinación)`));
      L.push('Mejor valor por variable (y cuánto mueve la puntuación): ' + Object.entries(X.marg).map(([k, a]) => `${k}: ${a[0].l} (${X.spread[k]} pts)`).join(' · '));
      return L;
    }
  });
})(window.EB = window.EB || {});
