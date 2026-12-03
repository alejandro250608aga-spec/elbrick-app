/**
 * Reglas de Studio: compara los vídeos que cumplen cada regla con los que no, dentro del mismo perfil.
 */
(function (EB) {
  'use strict';

  const { fmt, esc } = EB.util, A = EB.analysis, UI = EB.ui, $ = UI.$;
  const REGLAS = [['segunda', 'Segunda persona («tú»)'], ['serie', 'Serie en partes'], ['duracion', 'Duración 30–58 s'], ['hashtags', 'Sin #parati / #sigueme']];

  EB.ui.register({
    id: 'rules', order: 80, title: 'Reglas de Studio: ¿se cumplen?',
    html: () => `<div class="grid3" id="reglas"></div>
      <p class="mute">«Efecto controlado» compara solo vídeos del mismo perfil, para que la mezcla de P0, P1 y P2 no confunda el resultado.</p>`,

    render(app) {
      if (!app.loaded()) return;
      const vs = app.videos;
      $('reglas').innerHTML = REGLAS.map(([k, name]) => {
        const si = A.agg(vs.filter(v => v.f[k])), no = A.agg(vs.filter(v => !v.f[k]));
        const e = A.controlled(app.shorts(), v => v.f[k], 'spk');
        return `<div class="prof"><b>${esc(name)}</b><div class="mute">Con la regla: <b style="color:var(--grn)">${fmt(si.spk, 1)}</b> subs/1.000 (${si.n - si.pend} con datos)<br>Sin ella: <b style="color:var(--red)">${fmt(no.spk, 1)}</b> subs/1.000 (${no.n - no.pend} con datos)</div>
          <div class="mute" style="margin-top:6px">Efecto controlado: ${e ? `<b class="${e.d >= 0 ? 'pos' : 'negc'}">${A.fmtEffect('spk', e.d)}</b> ${UI.strengthTag(e.strength)}` : 'faltan vídeos en algún perfil'}</div></div>`;
      }).join('');
    }
  });
})(window.EB = window.EB || {});
