/**
 * Tus vídeos: etiquetado de perfil (variable de control) y diseño, y copia de seguridad.
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc } = EB.util, C = EB.config, T = EB.text, UI = EB.ui, $ = UI.$;

  function exportBackup(app) {
    const data = { app: 'elbrick-analytics', v: 3, date: new Date().toISOString(), overrides: app.overrides, disenos: app.disenos, preds: app.preds, comps: app.comps, wHist: app.wHist, meta: app.meta };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = `elbrick-copia-${data.date.slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $('bkMsg').textContent = 'Copia descargada.';
  }

  async function importBackup(app, file) {
    try {
      const d = JSON.parse(await file.text());
      if (d.app !== 'elbrick-analytics') throw new Error('no es una copia de El Brick Analytics');
      if (!confirm(`¿Importar ${Object.keys(d.disenos || {}).length} diseños, ${Object.keys(d.overrides || {}).length} perfiles y ${(d.preds || []).length} predicciones? Se combinan con lo que ya tienes (gana la copia si hay conflicto).`)) return;
      app.overrides = { ...app.overrides, ...(d.overrides || {}) };
      app.disenos = { ...app.disenos, ...(d.disenos || {}) };
      const key = r => r.date + '|' + r.title, have = new Set(app.preds.map(key));
      app.preds = [...app.preds, ...(d.preds || []).filter(r => !have.has(key(r)))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 80);
      (d.comps || []).forEach(c => { if (!app.comps.some(x => x.toLowerCase() === c.toLowerCase())) app.comps.push(c); });
      if (!app.wHist.length && d.wHist) app.wHist = d.wHist;
      ['overrides', 'disenos', 'preds', 'comps', 'wHist'].forEach(app.save);
      $('bkMsg').textContent = 'Copia importada.';
      app.loaded() ? app.retrain() : app.render();
    } catch (err) { $('bkMsg').textContent = 'No se pudo importar: ' + err.message; }
  }

  EB.ui.register({
    id: 'videos', order: 90, title: 'Tus vídeos',
    intro: 'El <b>perfil</b> (P0, P1, P2) es la variable de control: revisa que cada vídeo tenga el suyo. Asigna también su <b>diseño</b> (0–6): es lo que el motor usa para aprender qué estilo le va a cada público. Alcance = vistas frente a la mediana de tus Shorts (1,0× = un vídeo típico).',
    html: () => `
      <div class="row" style="margin-bottom:8px"><button class="sec small" id="bkExp">Exportar copia de seguridad</button>
        <label class="small" style="cursor:pointer;border:1px solid var(--line);border-radius:999px;padding:6px 12px;color:var(--ink)">Importar copia<input type="file" id="bkImp" accept="application/json" hidden></label>
        <span class="mute" id="bkMsg">Tus etiquetas solo viven en este navegador: guarda una copia de vez en cuando.</span></div>
      <div class="scroll"><table class="vt"><thead><tr><th>Vídeo</th><th>Perfil</th><th>Diseño</th><th class="n">Vistas</th><th class="n">Alcance</th><th class="n">Subs</th><th class="n">Subs/1.000</th><th class="n">% visto</th><th class="n">Likes</th><th class="n">Compart.</th><th class="n">Duración</th><th>Reglas</th></tr></thead><tbody id="videosT"></tbody></table></div>`,

    init(app) {
      $('bkExp').addEventListener('click', () => exportBackup(app));
      $('bkImp').addEventListener('change', e => { const f = e.target.files[0]; if (f) importBackup(app, f); e.target.value = ''; });
      $('videosT').addEventListener('change', e => {
        const id = e.target.dataset.id, kind = e.target.dataset.kind;
        if (!id) return;
        if (kind === 'diseno') { if (e.target.value) app.disenos[id] = e.target.value; else delete app.disenos[id]; app.save('disenos'); }
        else { app.overrides[id] = e.target.value; app.save('overrides'); }
        app.retrainSoon();
      });
    },

    render(app) {
      if (!app.loaded()) return;
      const dOpts = cur => `<option value=""${cur === '' ? ' selected' : ''}>—</option>` + Object.entries(C.DISENOS).map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
      const tg = (ok, l) => `<span class="tag ${ok ? 'ok' : 'no'}">${l}</span>`;
      $('videosT').innerHTML = app.videos.map(v => {
        const opts = Object.entries(C.PERFILES).map(([k, l]) => `<option value="${k}"${k === v.perfil ? ' selected' : ''}>${esc(l.split(' ')[0])}</option>`).join('');
        return `<tr><td>${UI.ytLink(v.id, v.title)}<div class="mute">${esc(v.date)}${app.overrides[v.id] ? '' : ' · perfil sin confirmar'}</div></td>
          <td><select data-id="${esc(v.id)}" data-kind="perfil" aria-label="Perfil">${opts}</select></td>
          <td><select data-id="${esc(v.id)}" data-kind="diseno" aria-label="Diseño">${dOpts(v.diseno)}</select></td>
          <td class="n">${fmt(v.aViews ?? v.views)}</td><td class="n">${v.dur > C.SHORT_MAX ? '<span class="mute">vídeo largo</span>' : v.age < C.MIN_AGE ? '<span class="mute">reciente</span>' : fx(v.reach)}</td>
          <td class="n">${fmt(v.subs)}</td><td class="n">${fmt(v.spk, 1)}</td><td class="n">${v.pct != null ? fmt(v.pct, 0) + ' %' : '–'}</td><td class="n">${fmt(v.aLikes ?? v.likes)}</td><td class="n">${fmt(v.shares)}</td><td class="n">${v.dur} s</td>
          <td>${tg(v.f.segunda, 'tú')}${tg(v.f.serie, 'serie')}${tg(v.f.duracion, '30–58 s')}${tg(v.f.hashtags, 'hashtags')}</td></tr>`;
      }).join('');
    },

    report(app) {
      if (!app.loaded()) return [];
      const L = ['ÚLTIMOS 12 VÍDEOS (título · perfil · diseño · vistas · alcance · subs · % visto · duración · compartidos · rasgos):'];
      app.videos.slice(0, 12).forEach(v => L.push(`- ${v.title} · ${v.perfil} · ${v.diseno === '' ? '?' : 'D' + v.diseno} · ${v.aViews ?? v.views} · ${v.age >= C.MIN_AGE ? fx(v.reach) : 'reciente'} · ${v.subs ?? '?'} · ${v.pct != null ? Math.round(v.pct) + '%' : '?'} · ${v.dur}s · ${v.shares ?? '?'} · ${T.BIN.filter(([k]) => v.ft[k]).map(([k]) => k).join(',') || '-'}`));
      const top = [...app.videos].filter(v => (v.aViews ?? v.views) > 100 && v.spk != null).sort((a, b) => b.spk - a.spk).slice(0, 3);
      if (top.length) { L.push('MEJORES CONVERSORES:'); top.forEach(v => L.push(`- ${v.title} (${v.perfil} · ${v.subs} subs · ${fmt(v.spk, 1)}/1.000)`)); }
      return L;
    }
  });
})(window.EB = window.EB || {});
