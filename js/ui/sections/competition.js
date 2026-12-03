/**
 * Competencia: qué hacen ellos que tú no (temas, formato, duración y ritmo).
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc } = EB.util, C = EB.config, A = EB.analysis, T = EB.text, UI = EB.ui, $ = UI.$;

  function renderComps(app) {
    $('compList').innerHTML = app.comps.map((c, i) => `${esc(c)} <a href="#" data-i="${i}" style="color:var(--red)" aria-label="Quitar ${esc(c)}">×</a>`).join(' · ') || 'Sin canales';
  }
  function addComp(app) {
    let h = $('newComp').value.trim().replace(/^https?:\/\/(www\.|m\.)?youtube\.com\//i, '').replace(/\/.*$/, '');
    if (!h) return;
    if (!h.startsWith('@')) h = '@' + h;
    if (!app.comps.some(c => c.toLowerCase() === h.toLowerCase())) { app.comps.push(h); app.save('comps'); }
    $('newComp').value = ''; renderComps(app);
  }

  EB.ui.register({
    id: 'competition', order: 60, title: 'Competencia: qué hacen ellos que tú no',
    html: () => `
      <div class="row"><input id="newComp" placeholder="@handle o URL del canal" aria-label="Canal de la competencia"><button class="sec" id="addComp">Añadir</button></div>
      <p class="mute" id="compList"></p>
      <div class="row"><button id="scan">Revisar competencia</button><span class="mute" id="compDate"></span></div>
      <div id="gaps"></div>
      <details><summary>Vídeos de la competencia por encima de 3× su mediana</summary><div id="alertas">${UI.empty('Aún no has revisado la competencia.')}</div></details>`,

    init(app) {
      renderComps(app);
      $('addComp').addEventListener('click', () => addComp(app));
      $('newComp').addEventListener('keydown', e => { if (e.key === 'Enter') addComp(app); });
      $('compList').addEventListener('click', e => {
        const i = e.target.dataset.i;
        if (i == null) return;
        e.preventDefault(); app.comps.splice(+i, 1); app.save('comps'); renderComps(app);
      });
      $('scan').addEventListener('click', async () => {
        $('scan').disabled = true; $('compDate').textContent = 'Revisando…';
        try {
          const r = await EB.youtube.loadCompetitors(app.comps);
          app.compErrors = r.errors;
          if (r.videos.length) { app.compData = { date: r.date, videos: r.videos, chans: r.chans }; A.prepComp(app.compData); app.save('compData'); }
          app.explore(); app.render();
        } finally { $('scan').disabled = false; }
      });
    },

    render(app) {
      const cd = app.compData;
      $('compDate').textContent = cd?.date ? `Última revisión: ${cd.date} · ${cd.videos.length} vídeos` : '';
      const errs = app.compErrors.map(a => `<div class="alert">${esc(a.h)}: ${esc(a.err)}</div>`).join('');
      const hot = cd ? cd.videos.filter(v => v.ratio >= 3).sort((a, b) => b.ratio - a.ratio) : [];
      $('alertas').innerHTML = errs + (hot.map(v => `<div class="alert"><b>${esc(v.h)}</b> · ${fmt(v.ratio, 1)}× su mediana · ${UI.ytLink(v.id, v.title)}<div class="mute">${fmt(v.views)} vistas · ${v.dur} s · ${esc(v.date)}</div></div>`).join('') || (cd ? UI.empty('Ningún vídeo supera 3× su mediana.') : UI.empty('Aún no has revisado la competencia.')));
      const g = app.gaps();
      if (!g) { $('gaps').innerHTML = UI.empty('Pulsa «Revisar competencia» para ver qué temas y formatos les funcionan a ellos y tú no usas. El predictor y el explorador también usarán estos datos.'); return; }
      const gaps = g.gaps.length ? `<div class="scroll"><table><thead><tr><th>Tema</th><th class="n">Rinde en ellos</th><th class="n">Vídeos</th><th>Mejor ejemplo</th></tr></thead><tbody>${g.gaps.map(s => `<tr><td><b>${esc(s.ts.map(T.label).join(' + '))}</b></td><td class="n">${fx(s.m)}</td><td class="n">${s.n} · ${s.ch.size} canal${s.ch.size > 1 ? 'es' : ''}</td><td>${UI.ytLink(s.ex.id, s.ex.title)} <span class="mute">${esc(s.ex.h)} · ${fmt(s.ex.ratio, 1)}×</span></td></tr>`).join('')}</tbody></table></div>`
        : UI.empty('No hay temas repetidos en la competencia que rindan por encima de su mediana y que tú no hayas tocado.');
      const fr = g.fmtRows.map(r => {
        const d = (r.them ?? 0) - (r.me ?? 0);
        const read = r.me == null || r.them == null ? '' : d >= 20 ? '<span class="tag no">ellos lo usan mucho más</span>' : d <= -20 ? '<span class="tag ok">tú lo usas más</span>' : '<span class="tag neu">parecido</span>';
        return `<tr><td>${esc(r.l)}</td><td class="n">${fmt(r.them, 0)} %</td><td class="n">${fmt(r.themAll, 0)} %</td><td class="n">${app.loaded() ? fmt(r.me, 0) + ' %' : '–'}</td><td>${app.loaded() ? read : ''}</td></tr>`;
      }).join('');
      const ch = (cd.chans || []).map(c => `<tr><td>${esc(c.h)}</td><td class="n">${fmt(c.subs)}</td><td class="n">${fmt(c.med)}</td><td class="n">${fmt(c.perWeek, 1)}</td><td class="n">${c.dur != null ? fmt(c.dur) + ' s' : '–'}</td></tr>`).join('');
      const myWeek = app.videos.filter(v => v.age <= 28).length / 4;
      $('gaps').innerHTML = `${app.loaded() ? '' : UI.empty('Entra con Google para comparar con tus vídeos.')}
        <h3>Temas que les funcionan y tú aún no has tocado</h3>${gaps}
        ${g.strong.length ? `<h3>Tus temas fuertes (por encima de tu mediana)</h3><p class="mute">${g.strong.map(s => `<b style="color:var(--ink)">${esc(T.label(s.t))}</b> ${fx(s.m)} (${s.n})`).join(' · ')}</p>` : ''}
        <h3>Formato: sus éxitos frente a tus Shorts</h3>
        <div class="scroll"><table><thead><tr><th>Rasgo del título</th><th class="n">En sus éxitos (${g.hitsLbl}, ${g.hits.length})</th><th class="n">En todos sus vídeos</th><th class="n">En tus Shorts</th><th></th></tr></thead><tbody>${fr}
          <tr><td>Duración mediana</td><td class="n">${g.durThem != null ? fmt(g.durThem) + ' s' : '–'}</td><td></td><td class="n">${g.durMe != null ? fmt(g.durMe) + ' s' : '–'}</td><td></td></tr></tbody></table></div>
        ${ch ? `<h3>Ritmo de publicación</h3><div class="scroll"><table><thead><tr><th>Canal</th><th class="n">Suscriptores</th><th class="n">Mediana de vistas</th><th class="n">Vídeos/semana (último mes)</th><th class="n">Duración mediana</th></tr></thead><tbody>${ch}${app.loaded() ? `<tr><td><b>Tú</b></td><td class="n">${fmt(app.subsNow)}</td><td class="n">${fmt(10 ** app.baseLog)}</td><td class="n">${fmt(myWeek, 1)}</td><td class="n">${g.durMe != null ? fmt(g.durMe) + ' s' : '–'}</td></tr>` : ''}</tbody></table></div>` : ''}`;
    },

    report(app) {
      const g = app.gaps(), cd = app.compData;
      if (!g) return [];
      const L = [`COMPETENCIA (revisada el ${cd.date}): ${(cd.chans || []).map(c => `${c.h} mediana ${c.med} vistas, ${fmt(c.perWeek, 1)}/semana`).join(' · ')}`];
      const hot = cd.videos.filter(v => v.ratio >= 3).sort((a, b) => b.ratio - a.ratio).slice(0, 8);
      if (hot.length) { L.push('Sus vídeos ≥3× su mediana:'); hot.forEach(v => L.push(`- ${v.h}: ${v.title} · ${v.views} vistas · ${v.dur}s · ${v.ratio.toFixed(1)}×`)); }
      if (g.gaps.length) L.push('HUECOS (temas que les funcionan y yo no he tocado): ' + g.gaps.slice(0, 10).map(s => `${s.ts.map(T.label).join('+')} ${fx(s.m)} (${s.n})`).join(' · '));
      if (g.strong.length) L.push('MIS TEMAS FUERTES: ' + g.strong.map(s => `${T.label(s.t)} ${fx(s.m)} (${s.n})`).join(' · '));
      L.push('FORMATO (sus éxitos vs mis Shorts): ' + g.fmtRows.map(r => `${r.k} ${fmt(r.them, 0)}% vs ${fmt(r.me, 0)}%`).join(' · ') + ` · duración mediana ${fmt(g.durThem)}s vs ${fmt(g.durMe)}s`);
      return L;
    }
  });
})(window.EB = window.EB || {});
