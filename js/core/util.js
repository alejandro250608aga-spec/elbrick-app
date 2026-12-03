/**
 * Utilidades puras (sin DOM): formato, estadística básica, fechas y almacenamiento.
 */
(function (EB) {
  'use strict';

  const U = EB.util = {};

  U.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.fmt = (n, d = 0) => (n == null || isNaN(n)) ? '–' : Number(n).toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: d });
  /** log10(ratio) → "1,4×" */
  U.fx = l => (l == null || isNaN(l)) ? '–' : U.fmt(10 ** l, 10 ** l < 10 ? 1 : 0) + '×';
  U.pct = (x, d = 0) => (x == null || isNaN(x)) ? '–' : U.fmt(x, d) + ' %';
  U.signed = (x, d = 0, suf = '') => (x == null || isNaN(x)) ? '–' : (x >= 0 ? '+' : '') + U.fmt(x, d) + suf;

  U.sum = a => a.reduce((s, x) => s + x, 0);
  U.mean = a => a.length ? U.sum(a) / a.length : null;
  U.median = a => {
    if (!a.length) return null;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  /** Varianza muestral (n−1). */
  U.variance = a => {
    if (a.length < 2) return null;
    const m = U.mean(a);
    return U.sum(a.map(x => (x - m) ** 2)) / (a.length - 1);
  };
  U.clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  U.isoDur = s => {
    const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || '');
    return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  };
  U.ageDays = (d, now = Date.now()) => (now - Date.parse(d)) / 864e5;
  U.today = () => new Date().toISOString().slice(0, 10);
  U.daysAgo = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  U.deacc = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

  /** localStorage tolerante a fallos (modo privado, cuota llena, entorno sin navegador). */
  U.store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } }
  };
})(window.EB = window.EB || {});
