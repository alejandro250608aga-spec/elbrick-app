/**
 * Rendimiento por perfil de público (la variable de control del canal).
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc } = EB.util, C = EB.config, A = EB.analysis, UI = EB.ui, $ = UI.$;

  EB.ui.register({
    id: 'profiles', order: 50, title: 'Rendimiento por perfil',
    html: () => `<div class="grid3" id="perfiles">${UI.empty('Entra con Google para cargar tus vídeos.')}</div>
      <p class="mute">Subs/1.000 = suscriptores ganados por cada 1.000 vistas. Alcance = vistas medias frente a tu mediana. El perfil de cada vídeo se cambia en «Tus vídeos».</p>`,

    render(app) {
      if (!app.loaded()) return;
      const all = A.agg(app.videos.filter(v => v.subs != null));
      const cards = Object.keys(C.PERFILES).map(p => {
        const vs = app.videos.filter(v => v.perfil === p);
        if (!vs.length) return null;
        const withData = vs.filter(v => v.subs != null);
        const best = [...withData].sort((x, y) => (y.subs / (y.aViews || 1)) - (x.subs / (x.aViews || 1)))[0];
        return { p, a: A.agg(vs), c: A.cellStats(vs), n: vs.length, nd: withData.length, best };
      }).filter(Boolean);
      const maxSpk = Math.max(0.1, ...cards.map(c => c.a.spk || 0), all.spk || 0), totViews = cards.reduce((s, c) => s + c.a.views, 0) || 1;
      $('perfiles').innerHTML = cards.map(c => {
        const pend = c.nd === 0, conf = c.nd >= 5 ? 'fiable' : c.nd >= 2 ? 'pocos datos' : 'sin base';
        const diff = (!pend && all.spk) ? ((c.a.spk / all.spk - 1) * 100) : null;
        const w = pend ? 0 : (c.a.spk || 0) / maxSpk * 100, wAvg = (all.spk || 0) / maxSpk * 100;
        return `<div class="prof">
          <div class="row" style="justify-content:space-between"><b>${esc(C.PERFILES[c.p])}</b><span class="tag ${c.nd >= 5 ? 'ok' : 'no'}">${conf}</span></div>
          ${pend ? `<div class="big" style="color:var(--mute)">Pendiente</div><div class="mute">${c.n} vídeos, ninguno con datos de Analytics aún (llegan en 2–3 días)</div>`
          : `<div class="row" style="align-items:baseline;gap:10px"><div class="big">${fmt(c.a.spk, 1)}</div><span class="mute">subs/1.000</span>
              ${diff != null ? `<b style="color:${diff >= 0 ? 'var(--grn)' : 'var(--red)'}">${diff >= 0 ? '+' : ''}${fmt(diff, 0)} % vs media</b>` : ''}</div>
            <div style="position:relative;height:10px;background:var(--bg);border-radius:9px;margin:8px 0">
              <i style="position:absolute;inset:0 auto 0 0;width:${w}%;background:var(--cyan);border-radius:9px"></i>
              <i title="media del canal" style="position:absolute;top:-4px;bottom:-4px;left:${wAvg}%;width:2px;background:var(--yel)"></i></div>
            <div class="mute">${fmt(c.a.subs)} subs · ${fmt(c.a.views)} vistas (${fmt(c.a.views / totViews * 100, 0)} % del total) · alcance ${fx(c.c.reach)} · visto ${fmt(c.a.pct, 0)} %</div>
            <div class="mute">${c.nd} de ${c.n} vídeos con datos${c.n > c.nd ? ` · ${c.n - c.nd} pendientes` : ''}</div>
            ${c.best ? `<div class="mute" style="margin-top:6px">Mejor: <span style="color:var(--ink)">${esc(UI.cleanTitle(c.best.title))}</span> (${c.best.subs} subs)</div>` : ''}`}
        </div>`;
      }).join('') + `<p class="mute" style="grid-column:1/-1">Línea amarilla = media del canal (${fmt(all.spk, 1)} subs/1.000). «Fiable» = 5 o más vídeos con datos.</p>`;
    },

    report(app) {
      if (!app.loaded()) return [];
      const L = [`Mediana de vistas de mis Shorts (≥${C.MIN_AGE} días): ${Math.round(10 ** app.baseLog)}`, 'POR PERFIL (subs/1.000 · vídeos · % visto · alcance medio · % de las vistas):'];
      const tot = app.videos.reduce((s, v) => s + (v.aViews ?? v.views), 0) || 1;
      Object.keys(C.PERFILES).forEach(p => {
        const vs = app.videos.filter(v => v.perfil === p);
        if (!vs.length) return;
        const a = A.agg(vs), c = A.cellStats(vs);
        L.push(`- ${C.PERFILES[p]}: ${fmt(a.spk, 1)} · ${a.n} · ${fmt(a.pct, 0)} % · ${fx(c.reach)} · ${fmt(vs.reduce((s, v) => s + (v.aViews ?? v.views), 0) / tot * 100, 0)} %`);
      });
      return L;
    }
  });
})(window.EB = window.EB || {});
