/**
 * Predictor de temas: puntúa una o varias ideas antes de producirlas, con su mejor perfil y diseño,
 * guarda las predicciones y las valida contra el resultado real.
 */
(function (EB) {
  'use strict';

  const { fmt, fx, esc, clamp, today } = EB.util, C = EB.config, A = EB.analysis, MD = EB.model, T = EB.text, UI = EB.ui, $ = UI.$;

  const rng = (p, k) => !p ? '–'
    : k === 'reach' ? `${fx(p.pred)} <span class="mute">(${fx(p.pred - p.err)}–${fx(p.pred + p.err)})</span>`
    : k === 'pct' ? `${fmt(p.pred, 0)} % <span class="mute">(${fmt(Math.max(0, p.pred - p.err), 0)}–${fmt(p.pred + p.err, 0)})</span>`
    : `${fmt(p.pred, 1)} <span class="mute">(${fmt(Math.max(0, p.pred - p.err), 1)}–${fmt(p.pred + p.err, 1)})</span>`;

  /** Evalúa cada idea: combinación elegida, mapa perfil × diseño, sensibilidad y duración. */
  function run(app, ideas, dur, pSel, dSel, obj) {
    const M = app.model, dc = MD.designCounts(M);
    return ideas.map(title => {
      const perfil = pSel === 'auto' ? T.guess(title) : pSel, dem = app.demand(T.toks(title));
      const combos = [];
      for (const p of C.PERFILES_BASE) for (const d of Object.keys(C.DISENOS)) {
        const r = app.predict(title, dur, p, d);
        combos.push({ p, d, r, s: MD.score(M, r, obj, dem), data: dc[d] || 0 });
      }
      let main;
      if (dSel === 'all') {
        const mine = combos.filter(c => c.p === perfil), withData = mine.filter(c => c.data > 0);
        main = (withData.length ? withData : mine).sort((a, b) => b.s - a.s)[0];
      } else {
        const r = app.predict(title, dur, perfil, dSel);
        main = { p: perfil, d: dSel, r, s: MD.score(M, r, obj, dem), data: dc[dSel] || 0 };
      }
      const sens = T.BIN.map(([k, l]) => {
        const it = { ...main.r.it, f: { ...main.r.it.f, [k]: !main.r.it.f[k] } };
        return { k, l, on: main.r.it.f[k], ds: MD.score(M, MD.runItem(M, it, app.calib), obj, dem) - main.s };
      }).sort((a, b) => Math.abs(b.ds) - Math.abs(a.ds));
      const durs = [15, 25, 35, 45, 55, 75].map(d => ({ d, s: MD.score(M, app.predict(title, d, main.p, main.d), obj, dem) })).sort((a, b) => b.s - a.s);
      return { title, perfil, dem, combos, main, sens, durs, conf: MD.conf(main.r) };
    }).sort((a, b) => b.main.s - a.main.s);
  }

  function renderRun(app) {
    const R = app.lastRun;
    if (!R) return;
    const demTxt = d => !d ? '<span class="mute">sin revisar</span>' : !d.n ? '<span class="mute">tema nuevo</span>' : `${fx(d.lr)} <span class="mute">(${d.n})</span>`;
    const combo = c => `${esc(c.p)} · ${esc(C.DISENOS[c.d])}${c.data ? '' : ' <span class="tag neu">sin datos</span>'}`;
    let h = `<h3>Ranking de ideas</h3><div class="scroll"><table><thead><tr><th>Idea</th><th class="n">Punt.</th><th>Perfil · diseño</th><th class="n">Alcance</th><th class="n">% visto</th><th class="n">Subs/1.000</th><th class="n">Competencia</th><th>Confianza</th></tr></thead><tbody>`;
    h += R.list.map(x => `<tr><td>${esc(x.title)}</td><td class="n">${UI.scoreTag(x.main.s)}</td><td>${combo(x.main)}</td>
      <td class="n">${fx(x.main.r.reach?.pred)}</td><td class="n">${x.main.r.pct ? fmt(x.main.r.pct.pred, 0) + ' %' : '–'}</td><td class="n">${x.main.r.spk ? fmt(x.main.r.spk.pred, 1) : '–'}</td>
      <td class="n">${demTxt(x.dem)}</td><td>${x.conf}</td></tr>`).join('');
    h += `</tbody></table></div><p class="mute">Puntuación 0–100: 50 = un Short típico tuyo. Alcance = vistas esperadas frente a tu mediana. Competencia = cuánto rinden los vídeos de tu competencia sobre ese tema frente a su propia mediana (entre paréntesis, cuántos hay).${app.calib.n >= 3 ? ` Incluye la corrección de sesgo aprendida de ${app.calib.n} predicciones ya publicadas.` : ''}</p>`;
    h += R.list.map((x, i) => {
      const ds = Object.keys(C.DISENOS);
      const heat = `<div class="scroll"><table class="heat"><thead><tr><th></th>${ds.map(d => `<th>${esc(C.DISENOS[d])}</th>`).join('')}</tr></thead><tbody>${C.PERFILES_BASE.map(p => `<tr><td class="lbl"><b>${esc(C.PERFILES[p])}</b></td>${ds.map(d => {
        const c = x.combos.find(c => c.p === p && c.d === d), sel = c.p === x.main.p && c.d === x.main.d;
        return `<td class="${c.data ? '' : 'nod'}" style="${c.data ? `background:${UI.heatBg((c.s - 50) / 30)}` : ''};${sel ? 'outline:2px solid var(--yel);outline-offset:-2px' : ''}">${c.s}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="mute">Recuadro amarillo = combinación elegida. Celdas apagadas = diseños sin vídeos etiquetados (solo extrapolación).</p>`;
      const sens = x.sens.filter(s => Math.abs(s.ds) >= 1).slice(0, 4).map(s => `<div class="mute">${s.on ? 'Si quitaras' : 'Si añadieras'} «${esc(s.l)}»: <b class="${s.ds >= 0 ? 'pos' : 'negc'}">${s.ds >= 0 ? '+' : ''}${s.ds} puntos</b></div>`).join('')
        || '<div class="mute">Ningún cambio de gancho mueve la puntuación más de 1 punto con tus datos actuales.</div>';
      const near = (x.main.r.reach?.near || []).map(n => `<div class="mute">${esc(UI.cleanTitle(n.v.title))} · ${esc(n.v.perfil)} · ${esc(C.DISENOS[n.v.diseno] || 'sin diseño')} · <b style="color:var(--ink)">${fx(n.v.reach)}</b>${n.v.pct != null ? ' · ' + fmt(n.v.pct, 0) + ' % visto' : ''}</div>`).join('');
      const cnear = x.dem?.near?.length ? x.dem.near.map(c => `<div class="mute">${esc(c.h)} · ${UI.ytLink(c.id, c.title)} · <b style="color:var(--ink)">${fmt(c.ratio, 1)}×</b> su mediana · ${c.dur} s</div>`).join('')
        : '<div class="mute">Ningún vídeo parecido en tu competencia revisada.</div>';
      return `<details ${i === 0 ? 'open' : ''}><summary>${esc(x.title)} · ${UI.scoreTag(x.main.s)}</summary>
        <div class="grid4" style="margin-top:10px">
          <div class="prof"><b>Alcance esperado</b><div style="font-size:22px;font-weight:900">${rng(x.main.r.reach, 'reach')}</div><div class="mute">de tu mediana de vistas</div></div>
          <div class="prof"><b>% visto esperado</b><div style="font-size:22px;font-weight:900">${rng(x.main.r.pct, 'pct')}</div></div>
          <div class="prof"><b>Subs/1.000 esperados</b><div style="font-size:22px;font-weight:900">${rng(x.main.r.spk, 'spk')}</div></div>
          <div class="prof"><b>Confianza: ${x.conf}</b><div class="mute">≈${fmt(x.main.r.reach?.sw, 1)} Shorts tuyos realmente parecidos. Perfil ${esc(C.PERFILES[x.main.p])}${R.pSel === 'auto' ? ' (detectado por el título)' : ''}.</div></div>
        </div>
        <h3>Qué perfil y diseño le van a esta idea</h3>${heat}
        <h3>Cómo mejorarla</h3>${sens}
        <div class="mute">Duración con mejor puntuación: <b style="color:var(--ink)">${x.durs[0].d} s</b> (${x.durs[0].s} puntos) · peor: ${x.durs.at(-1).d} s (${x.durs.at(-1).s})</div>
        <h3>Tus Shorts más parecidos</h3>${near}
        <h3>Lo más parecido en tu competencia</h3>${cnear}
      </details>`;
    }).join('');
    $('pOut').innerHTML = h;
  }

  function renderValidation(app) {
    const V = A.validation(app.preds, app.videos);
    if (!V) { $('pVal').innerHTML = UI.empty('Cuando publiques una idea que hayas predicho (con el mismo comienzo de título) y pase una semana, aquí verás el error real del predictor.'); return; }
    const bias = V.biasR > 0.04 ? `tus vídeos rinden <b class="pos">${fmt((10 ** V.biasR - 1) * 100, 0)} % más</b> de lo previsto (el predictor es conservador)`
      : V.biasR < -0.04 ? `el predictor es <b class="negc">optimista: sobreestima tus vistas un ${fmt((1 - 10 ** V.biasR) * 100, 0)} %</b>` : 'no hay sesgo apreciable en las vistas';
    const cal = app.calib.n >= 3 ? ` Ya se corrige automáticamente: ${fx(app.calib.reach)} en alcance${app.calib.pct ? `, ${app.calib.pct >= 0 ? '+' : ''}${fmt(app.calib.pct, 1)} pts en % visto` : ''}.` : ' Con 3 o más validaciones el motor empezará a corregir este sesgo solo.';
    $('pVal').innerHTML = `<div class="grid4">
      <div class="prof"><b>Predicciones validadas</b><div class="big" style="font-size:28px">${V.n}</div></div>
      <div class="prof"><b>Error medio en vistas</b><div class="big" style="font-size:28px">×${fmt(10 ** V.maeR, 2)}</div><div class="mute">×1,00 = perfecto</div></div>
      <div class="prof"><b>Acierta si supera tu mediana</b><div class="big" style="font-size:28px">${fmt(V.dir * 100, 0)} %</div><div class="mute">50 % = tirar una moneda</div></div>
      <div class="prof"><b>Ordena bien las ideas</b><div class="big" style="font-size:28px">${V.rho == null ? '–' : fmt(V.rho, 2)}</div><div class="mute">1 = orden perfecto · 0 = al azar${V.rho == null ? ' · hacen falta ≥4' : ''}</div></div></div>
      <p class="mute">Sesgo: ${bias}.${cal}${V.maeP != null ? ` Error medio en % visto: ${fmt(V.maeP, 1)} pts.` : ''}${V.maeS != null ? ` Error en subs/1.000: ${fmt(V.maeS, 2)}.` : ''}</p>`;
  }

  function renderHist(app) {
    $('pHist').innerHTML = app.preds.map(r => {
      const real = A.matchReal(r, app.videos);
      const realTxt = !real ? '<span class="mute">pendiente</span>' : real.age < C.MIN_AGE ? `<span class="mute">publicado hace ${Math.floor(real.age)} días</span>`
        : `${fx(real.reach)} · ${real.pct != null ? fmt(real.pct, 0) + ' %' : '–'} · ${real.spk != null ? fmt(real.spk, 1) : '–'}`;
      return `<tr><td>${esc(r.date)}</td><td>${esc(r.title)}</td><td>${r.p ? esc(r.p + ' · ' + (C.DISENOS[r.d] || '')) : '–'}</td><td class="n">${r.s ?? '–'}</td><td class="n">${fx(r.reach)}</td><td class="n">${r.pct != null ? fmt(r.pct, 0) + ' %' : '–'}</td><td class="n">${fmt(r.spk, 1)}</td><td>${realTxt}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="mute">Aún no hay predicciones.</td></tr>';
  }

  EB.ui.register({
    id: 'pred', order: 20, title: 'Predictor de temas',
    intro: 'Escribe una o varias ideas, una por línea (variantes de título o temas distintos). Cada idea se compara con tus Shorts publicados (tema, gancho, perfil, diseño y duración) y con lo que funciona en tu competencia, y te dice qué perfil y qué diseño le van mejor.',
    html: () => `
      <label>Ideas o títulos (uno por línea)<textarea id="pT" placeholder="¿Qué le pasaría a tu cuerpo si cayeras en Júpiter?&#10;Nunca llegarás al suelo de Júpiter&#10;El planeta donde llueven diamantes"></textarea></label>
      <div class="grid4" style="margin-top:10px">
        <label>Duración (s)<input id="pD" type="number" value="45" min="5" max="180"></label>
        <label>Perfil<select id="pP"><option value="auto">Automático (por el título)</option>${C.PERFILES_BASE.map(p => `<option value="${p}">${esc(C.PERFILES[p])}</option>`).join('')}</select></label>
        <label>Diseño<select id="pDis"><option value="all">Probar los 7 y elegir el mejor</option>${Object.entries(C.DISENOS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
        <label>Objetivo<select id="pObj"><option value="eq">Equilibrado</option><option value="reach">Alcance (vistas en el feed)</option><option value="pct">Retención (% visto)</option><option value="spk">Suscriptores</option></select></label>
      </div>
      <div class="row" style="margin-top:12px"><button id="pGo">Predecir</button><span class="mute" id="pHint"></span></div>
      <div id="pOut"></div>
      <h3>Predicciones guardadas</h3>
      <div class="scroll"><table><thead><tr><th>Fecha</th><th>Idea</th><th>Perfil · diseño</th><th class="n">Punt.</th><th class="n">Alcance pred.</th><th class="n">% visto pred.</th><th class="n">Subs/1.000 pred.</th><th>Real</th></tr></thead><tbody id="pHist"></tbody></table></div>
      <div class="row" style="margin-top:8px"><button class="sec small" id="pClear">Borrar historial</button></div>
      <h3>Validación: ¿acertó con los vídeos que ya publicaste?</h3>
      <div id="pVal"></div>`,

    init(app) {
      $('pGo').addEventListener('click', () => {
        if (!app.model || app.model.stats.reach.n < 3) { $('pOut').innerHTML = UI.empty('Entra con Google y espera a tener al menos 3 Shorts con más de una semana.'); return; }
        const ideas = [...new Set($('pT').value.split('\n').map(s => s.trim()).filter(Boolean))].slice(0, 12);
        if (!ideas.length) { $('pOut').innerHTML = UI.empty('Escribe al menos una idea.'); return; }
        const dur = clamp(+$('pD').value || 45, 5, 180), pSel = $('pP').value, dSel = $('pDis').value, obj = $('pObj').value;
        app.lastRun = { list: run(app, ideas, dur, pSel, dSel, obj), pSel, obj };
        renderRun(app);
        const day = today();
        app.lastRun.list.forEach(x => {
          const r = x.main.r;
          app.preds = app.preds.filter(p => !(p.date === day && p.title === x.title));
          app.preds.unshift({
            date: day, title: x.title, p: x.main.p, d: x.main.d, s: x.main.s, dur,
            reach: r.reach?.pred, pct: r.pct?.pred, spk: r.spk?.pred,
            raw_reach: r.reach?.raw, raw_pct: r.pct?.raw, raw_spk: r.spk?.raw
          });
        });
        app.preds = app.preds.slice(0, 80); app.save('preds');
        renderHist(app);
      });
      $('pClear').addEventListener('click', () => {
        if (!app.preds.length || !confirm('¿Borrar todas las predicciones guardadas? Se perderá también la validación.')) return;
        app.preds = []; app.save('preds'); app.retrain();
      });
    },

    render(app) {
      $('pHint').textContent = app.model ? `Entrenado con ${app.model.stats.reach.n} Shorts (${app.model.stats.pct.n} con datos de Analytics) en ${fmt(app.trainMs, 0)} ms.` : '';
      renderHist(app); renderValidation(app);
    },

    report(app) {
      const L = [];
      const V = A.validation(app.preds, app.videos);
      if (V) L.push(`VALIDACIÓN REAL (${V.n} predicciones publicadas): error medio en vistas ×${fmt(10 ** V.maeR, 2)}, sesgo ${V.biasR >= 0 ? '+' : ''}${fmt((10 ** V.biasR - 1) * 100, 0)} %, acierta si supera la mediana el ${fmt(V.dir * 100, 0)} %${V.rho != null ? `, correlación de orden ${fmt(V.rho, 2)}` : ''}. Corrección aplicada: ${fx(app.calib.reach)} en alcance.`);
      if (app.preds.length) {
        L.push('ÚLTIMAS PREDICCIONES (idea · perfil+diseño · puntuación · alcance · % visto · real):');
        app.preds.slice(0, 8).forEach(r => {
          const v = A.matchReal(r, app.videos);
          L.push(`- ${r.title} · ${r.p ?? '?'}+D${r.d ?? '?'} · ${r.s ?? '?'} · ${fx(r.reach)} · ${r.pct != null ? Math.round(r.pct) + '%' : '?'} · ${v ? (v.age >= C.MIN_AGE ? `real ${fx(v.reach)}, ${v.pct != null ? Math.round(v.pct) + '%' : '?'}` : 'publicado, < 7 días') : 'sin publicar'}`);
        });
      }
      return L;
    }
  });
})(window.EB = window.EB || {});
