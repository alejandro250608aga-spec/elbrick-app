/**
 * Prueba de principio a fin en Chromium con las APIs de YouTube simuladas (canal sintético).
 * Requiere Playwright:  node tests/e2e.js  [--shot carpeta]
 * Comprueba que todas las secciones se pintan sin errores de JavaScript, que el predictor,
 * el explorador y la competencia funcionan, y que no hay scroll horizontal en móvil.
 */
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
const { syntheticChannel, ROOT } = require('./helpers');

const shotDir = process.argv.includes('--shot') ? process.argv[process.argv.indexOf('--shot') + 1] : null;
const vids = syntheticChannel(40).map((v, i) => ({ ...v, id: 'v' + String(i).padStart(10, '0') }));
const overrides = Object.fromEntries(vids.map(v => [v.id, v.perfil]));     // perfiles ya asignados, como en el canal real
const disenos = Object.fromEntries(vids.filter((_, i) => i % 5).map(v => [v.id, v.diseno]));
const comp = Array.from({ length: 30 }, (_, i) => ({
  id: 'c' + String(i).padStart(10, '0'), title: i % 3 === 0 ? `¿Y si el Sol se apagara mañana? ${i}` : i % 3 === 1 ? 'El agujero negro más grande del universo' : `Datos raros de Neptuno parte ${i}`,
  views: i % 3 === 0 ? 9000 : i % 3 === 1 ? 6000 : 1000, dur: 35, date: new Date(Date.now() - (5 + i) * 864e5).toISOString().slice(0, 10)
}));
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  await ctx.addInitScript(d => {
    localStorage.setItem('overrides', JSON.stringify(d.overrides));
    localStorage.setItem('disenos', JSON.stringify(d.disenos));
    window.google = { accounts: { oauth2: { initTokenClient: o => ({ requestAccessToken: () => o.callback({ access_token: 'x' }) }) } } };
  }, { overrides, disenos });
  await page.route(/fonts\.|accounts\.google/, r => r.abort());
  await page.route(/googleapis\.com/, r => {
    const u = new URL(r.request().url()), s = u.searchParams;
    if (u.pathname.endsWith('/channels')) return r.fulfill(J({ items: [{ statistics: { subscriberCount: s.get('mine') ? '59' : '5000' }, contentDetails: { relatedPlaylists: { uploads: s.get('mine') ? 'UPME' : 'UPC' } } }] }));
    if (u.pathname.endsWith('/playlistItems')) return r.fulfill(J({ items: (s.get('playlistId') === 'UPME' ? vids : comp).map(v => ({ contentDetails: { videoId: v.id } })) }));
    if (u.pathname.endsWith('/videos')) {
      const ids = s.get('id').split(',');
      return r.fulfill(J({ items: [...vids, ...comp].filter(v => ids.includes(v.id)).map(v => ({ id: v.id, snippet: { title: v.title, description: '', publishedAt: v.date + 'T10:00:00Z' }, contentDetails: { duration: `PT${v.dur}S` }, statistics: { viewCount: String(v.views), likeCount: '10', commentCount: '1' } })) }));
    }
    if (u.pathname.includes('/reports')) {
      if (s.get('dimensions') === 'day') return r.fulfill(J({ rows: Array.from({ length: 90 }, (_, i) => [`d${i}`, i < 62 ? 300 : 420, i % 2, 0]) }));
      return r.fulfill(J({ rows: vids.map(v => [v.id, v.views, 10, v.subs, v.pct, 3, 20]) }));
    }
    return r.fulfill(J({}));
  });

  await page.goto('file://' + path.join(ROOT, 'index.html'));
  const ids = await page.$$eval('main > section', els => els.map(e => e.id));
  console.log('secciones:', ids.join(', '));
  await page.click('#login');
  await page.waitForFunction(() => /Conectado ·/.test(document.getElementById('status').textContent), null, { timeout: 30000 });
  await page.click('#scan');
  await page.waitForFunction(() => /Última revisión/.test(document.getElementById('compDate').textContent));
  await page.fill('#pT', '¿Qué te pasaría si cayeras en Júpiter?\nAsí es la Luna por dentro\n¿Y si el Sol se apagara mañana?');
  await page.click('#pGo');

  const text = sel => page.$eval(sel, e => e.innerText);
  const exec = await text('#executive');
  console.log('\n--- RESUMEN EJECUTIVO ---\n' + exec.slice(0, 2500));
  console.log('\n--- RANKING ---\n' + (await text('#pOut')).split('Recuadro')[0].slice(0, 700));
  console.log('\n--- EXPLORADOR (resumen) ---\n' + (await text('#xOut')).split('\n').filter(l => /evaluadas|Lo que más mueve/.test(l)).join('\n'));
  const report = await page.$eval('#report', e => e.value);
  console.log('\n--- INFORME (primeras líneas) ---\n' + report.split('\n').slice(0, 30).join('\n'));

  const checks = {
    'todas las secciones': ids.length >= 10,
    'KPIs con ritmo': /Llegarás a 100/.test(exec),
    'hallazgos': /dentro del mismo perfil|Perfil/.test(exec),
    'ranking del predictor': /Ranking de ideas/.test(await text('#pOut')),
    'explorador': /combinaciones evaluadas/.test(await text('#xOut')),
    'huecos de la competencia': /Temas que les funcionan/.test(await text('#gaps')),
    'informe completo': /RESUMEN EJECUTIVO/.test(report) && /EXPLORADOR/.test(report) && /COMPETENCIA/.test(report),
    'sin errores de JS': errors.length === 0
  };
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'e2e-escritorio.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(200);
  checks['sin scroll horizontal en móvil'] = !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth));
  console.log('\n--- COMPROBACIONES ---');
  for (const [k, ok] of Object.entries(checks)) console.log(`${ok ? 'OK  ' : 'FALLO'} ${k}`);
  if (errors.length) console.log('errores:', errors);
  await browser.close();
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})();
