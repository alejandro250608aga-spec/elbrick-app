/**
 * Informe para Claude: une las líneas que aporta cada sección (su método report) en un texto para copiar.
 */
(function (EB) {
  'use strict';

  const UI = EB.ui, $ = UI.$;
  const ASK = 'Pide: 3 temas para esta semana. Para cada uno: perfil (P0/P1/P2), diseño (0–6) y por qué, formato (serie/bucle/historia), gancho de 2 s, duración y CTA. ' +
    'Aprovecha los huecos de la competencia, las combinaciones perfil × diseño que mejor funcionan y los experimentos del explorador, siguiendo las reglas de app-perfiles-plan.md. ' +
    'Ten en cuenta que los efectos ya están medidos dentro de cada perfil. Señala qué diseño dejar de usar con cada perfil si los datos lo justifican.';

  EB.ui.register({
    id: 'report', order: 100, title: 'Informe para Claude',
    intro: 'Pulsa «Copiar informe» y pégalo en el chat de Claude. Incluye el resumen ejecutivo, tus datos por perfil y diseño, la fiabilidad del predictor, el explorador, los huecos frente a la competencia y la validación de tus predicciones.',
    html: () => `<div class="row"><button id="copy">Copiar informe</button><span id="copied" class="mute"></span></div>
      <textarea id="report" readonly aria-label="Informe"></textarea>`,

    init() {
      $('copy').addEventListener('click', async () => {
        if (!(await UI.copy($('report').value, $('copied')))) { $('report').select(); $('copied').textContent = 'Selecciona y copia a mano'; }
      });
    },

    // Se pinta la última (order 100), cuando el resto ya está al día.
    render(app) { $('report').value = [...app.reportLines(), '', ASK].join('\n'); }
  });
})(window.EB = window.EB || {});
