/**
 * Resumen ejecutivo: meta, indicadores clave, hallazgos con nivel de evidencia y acciones recomendadas.
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc, signed } = EB.util, C = EB.config, A = EB.analysis, MD = EB.model, UI = EB.ui, $ = UI.$;
  const ICON = { up: '▲', down: '▼', info: 'i' };

  function kpis(app) {
    const pc = A.pace(app.daily, app.subsNow, app.meta), sh = app.shorts(), a = A.agg2(sh.filter(v => v.subs != null));
    const k = [];
    if (pc) {
      k.push({ b: 'Suscriptores netos (28 días)', v: signed(pc.net), s: pc.prevNet != null ? `antes: ${signed(pc.prevNet)}` : '' });
      k.push({ b: 'Vistas (28 días)', v: fmt(pc.views), s: pc.viewsChange != null ? `${signed(pc.viewsChange * 100, 0, ' %')} vs 28 días anteriores` : '' });
      k.push({
        b: `Llegarás a ${fmt(app.meta)}`, v: pc.eta === 0 ? '¡Ya!' : pc.eta == null ? '–' : new Date(Date.now() + pc.eta * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }),
        s: pc.eta == null ? 'al ritmo actual no se alcanza' : pc.eta === 0 ? 'meta conseguida' : `en ~${pc.eta} días a ${fmt(pc.perDay * 7, 1)} subs/semana`
      });
    }
    k.push({ b: 'Mediana de vistas por Short', v: fmt(10 ** app.baseLog), s: `${sh.filter(v => v.age >= C.MIN_AGE).length} Shorts con ≥${C.MIN_AGE} días` });
    k.push({ b: 'Conversión del canal', v: fmt(a.spk, 1), s: 'subs por cada 1.000 vistas' });
    if (app.model) {
      const ir = MD.improvement(app.model, 'reach'), is = MD.improvement(app.model, 'spk');
      k.push({ b: 'Fiabilidad del predictor', v: ir == null ? '–' : signed(ir * 100, 0, ' %'), s: `alcance · subs ${is == null ? '–' : signed(is * 100, 0, ' %')} frente a predecir la media` });
    }
    return k;
  }

  EB.ui.register({
    id: 'executive', order: 10, title: 'Resumen ejecutivo',
    html: () => `
      <div class="row" style="justify-content:space-between;align-items:flex-end">
        <div><div class="mute">Suscriptores</div><div class="big" id="exSubs">–</div></div>
        <div class="mute"><label for="meta">Meta:</label> <input id="meta" type="number" min="1" style="width:100px"></div>
      </div>
      <div class="goal" style="margin-top:10px"><i id="exBar" style="width:0"></i></div>
      <p class="mute" id="exLeft"></p>
      <div class="kpis" id="exKpis"></div>
      <div class="two" style="margin-top:6px">
        <div><h3>Qué dicen tus datos</h3><div id="exFind">${UI.empty('Entra con Google para analizar tu canal.')}</div>
          <p class="mute">Los efectos de gancho, diseño y duración se comparan <b>dentro del mismo perfil</b> (P0, P1, P2), que funciona como variable de control. Evidencia <b>fuerte</b> = la diferencia es al menos el doble de su margen de error; <b>moderada</b> = al menos igual; <b>indicio</b> = podría ser casualidad.</p></div>
        <div><h3>Qué hacer ahora</h3><div class="recos" id="exReco">${UI.empty('Las recomendaciones aparecen al cargar tus datos.')}</div></div>
      </div>
      <div class="row" style="margin-top:12px"><button class="sec small" id="exCopy">Copiar resumen ejecutivo</button><span class="mute" id="exMsg"></span></div>`,

    init(app) {
      $('meta').value = app.meta;
      $('meta').addEventListener('change', () => { app.meta = Math.max(1, +$('meta').value || 100); app.save('meta'); app.render(); });
      $('exCopy').addEventListener('click', () => UI.copy(this.report(app).join('\n'), $('exMsg')));
    },

    render(app) {
      $('exSubs').textContent = fmt(app.subsNow);
      $('exBar').style.width = Math.min(100, app.subsNow / app.meta * 100) + '%';
      $('exLeft').textContent = app.subsNow ? (app.subsNow >= app.meta ? '¡Meta conseguida!' : `Faltan ${fmt(app.meta - app.subsNow)} para ${fmt(app.meta)}.`) : '';
      if (!app.loaded()) return;
      $('exKpis').innerHTML = kpis(app).map(k => `<div class="kpi"><b>${esc(k.b)}</b><div class="v">${esc(k.v)}</div><div class="s">${esc(k.s)}</div></div>`).join('');
      const f = A.findings(app);
      $('exFind').innerHTML = f.length ? f.slice(0, 8).map(x => `<div class="finding"><span class="ic ${x.kind}" aria-hidden="true">${ICON[x.kind]}</span><div><div>${x.text}</div><div class="mute">${esc(x.area)} · ${UI.strengthTag(x.strength)}</div></div></div>`).join('')
        : UI.empty('Aún no hay diferencias claras: con más vídeos aparecerán los patrones.');
      const r = A.recommendations(app);
      $('exReco').innerHTML = r.length ? r.map(x => `<div class="reco">${x}</div>`).join('') : UI.empty('Sin recomendaciones por ahora.');
    },

    report(app) {
      if (!app.loaded()) return [`Suscriptores: ${app.subsNow} / meta ${app.meta}`];
      const L = [`RESUMEN EJECUTIVO · Suscriptores: ${app.subsNow} / meta ${app.meta}`];
      kpis(app).forEach(k => L.push(`- ${k.b}: ${k.v}${k.s ? ' (' + k.s + ')' : ''}`));
      L.push('Hallazgos (controlando por perfil):');
      A.findings(app).slice(0, 8).forEach(x => L.push(`- [${x.area} · ${x.strength}] ${UI.plain(x.text)}`));
      L.push('Acciones recomendadas:');
      A.recommendations(app).forEach((x, i) => L.push(`${i + 1}. ${UI.plain(x)}`));
      return L;
    }
  });
})(window.EB = window.EB || {});
