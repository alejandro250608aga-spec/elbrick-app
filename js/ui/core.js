/**
 * Registro de secciones y utilidades de interfaz.
 *
 * Cada sección es un archivo en js/ui/sections/ que llama a EB.ui.register({...}).
 * Para añadir una sección nueva basta con crear su archivo y añadir su <script> en index.html
 * (ver docs/ARQUITECTURA.md).
 */
(function (EB) {
  'use strict';

  const { esc, clamp } = EB.util;
  const UI = EB.ui = { sections: [] };

  UI.$ = id => document.getElementById(id);

  /**
   * @typedef {object} Section
   * @property {string} id        identificador único (también el id del <section>)
   * @property {number} order     posición en la página (menor = más arriba)
   * @property {string} title     título visible
   * @property {string} [intro]   párrafo explicativo bajo el título
   * @property {(app)=>string} html   esqueleto HTML (se monta una vez)
   * @property {(app)=>void} [init]   enlaza eventos (se llama una vez tras montar)
   * @property {(app)=>void} [render] repinta con los datos actuales (se llama en cada cambio)
   * @property {(app)=>string[]} [report] líneas que la sección aporta al informe para Claude
   */
  UI.register = def => {
    if (!def.id || typeof def.html !== 'function') throw new Error('Sección inválida: necesita id y html()');
    if (UI.sections.some(s => s.id === def.id)) throw new Error(`Sección duplicada: ${def.id}`);
    UI.sections.push({ order: 500, ...def });
  };

  UI.heatBg = z => { z = clamp(z, -1, 1); return z >= 0 ? `rgba(76,199,133,${0.12 + 0.5 * z})` : `rgba(255,75,92,${0.12 + 0.5 * -z})`; };
  UI.scoreCls = s => s >= 60 ? 'ok' : s <= 40 ? 'no' : 'neu';
  UI.scoreTag = s => `<span class="score tag ${UI.scoreCls(s)}">${s}</span>`;
  UI.strengthTag = s => `<span class="tag ${s === 'fuerte' ? 'ok' : s === 'moderada' ? 'neu' : 'weak'}" title="Nivel de evidencia">${esc(s)}</span>`;
  UI.cleanTitle = t => String(t || '').replace(/#\S+/g, '').trim();
  UI.ytLink = (id, text) => `<a target="_blank" rel="noopener" href="https://youtube.com/shorts/${esc(id)}">${esc(text)}</a>`;
  UI.empty = text => `<p class="empty">${text}</p>`;
  /** Convierte HTML sencillo en texto plano (para copiar al portapapeles). */
  UI.plain = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
  UI.copy = async (text, msgEl) => {
    try { await navigator.clipboard.writeText(text); if (msgEl) msgEl.textContent = 'Copiado'; return true; }
    catch (e) { if (msgEl) msgEl.textContent = 'No se pudo copiar automáticamente'; return false; }
  };
})(window.EB = window.EB || {});
