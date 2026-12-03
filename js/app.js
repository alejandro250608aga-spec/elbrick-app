/**
 * Arranque de la aplicación: estado global, inicio de sesión, entrenamiento y pintado de secciones.
 * Se carga el último: todas las secciones ya se han registrado.
 */
(function (EB) {
  'use strict';

  const U = EB.util, C = EB.config, A = EB.analysis, MD = EB.model, UI = EB.ui, $ = UI.$, store = U.store;

  /** Estado compartido por todas las secciones. */
  const app = EB.app = {
    videos: [], subsNow: 0, daily: null, baseLog: 0, model: null, trainMs: 0,
    overrides: store.get('overrides', {}),
    disenos: store.get('disenos', {}),
    comps: store.get('comps', C.DEFAULT_COMPS.slice()),
    compData: store.get('compData', null),
    preds: store.get('preds', []),
    wHist: store.get('wHist', []),
    meta: store.get('meta', 100),
    calib: { reach: 0, pct: 0, spk: 0, n: 0 },
    xObj: 'reach', xGaps: true,       // opciones del explorador
    lastX: null, lastRun: null, compErrors: []
  };
  A.prepComp(app.compData);

  app.save = key => store.set(key, app[key]);
  app.status = t => { $('status').textContent = t; };
  app.loaded = () => app.videos.length > 0;
  app.shorts = () => app.videos.filter(v => v.dur <= C.SHORT_MAX);
  app.predict = (title, dur, p, d) => MD.run(app.model, title, dur, p, d, app.calib);
  app.demand = tks => A.demand(app.compData, tks);
  app.gaps = () => A.gapData(app.compData, app.videos);

  /** Perfil asignado (variable de control) y diseño de cada vídeo. */
  app.applyLabels = () => app.videos.forEach(v => {
    v.perfil = app.overrides[v.id] || EB.text.guess(v.title);
    v.diseno = app.disenos[v.id] ?? '';
  });

  app.explore = () => {
    app.lastX = app.model ? EB.explorer.explore(app.model, {
      obj: app.xObj, calib: app.calib, demand: app.demand,
      topics: EB.explorer.topics(app.videos, app.xGaps ? app.gaps()?.gaps : null)
    }) : null;
  };

  /** Reentrena el modelo (y la calibración) y repinta todo. */
  app.retrain = () => {
    app.applyLabels();
    app.calib = A.calibration(A.validation(app.preds, app.videos));
    const t0 = performance.now();
    app.model = app.loaded() ? MD.train(app.videos) : null;
    app.trainMs = performance.now() - t0;
    if (app.model) {
      const day = U.today(), imp = k => { const x = MD.improvement(app.model, k); return x == null ? null : +x.toFixed(3); };
      app.wHist = [{
        date: day, n: app.model.stats.reach.n, nd: app.videos.filter(v => v.diseno !== '').length,
        W: Object.fromEntries(MD.KEYS.map(k => [k, app.model.W[k]])),
        HL: Object.fromEntries(MD.KEYS.map(k => [k, app.model.HL[k] === Infinity ? 0 : app.model.HL[k]])),
        imp: Object.fromEntries(MD.KEYS.map(k => [k, imp(k)]))
      }, ...app.wHist.filter(h => h.date !== day)].slice(0, 60);
      app.save('wHist');
    }
    app.explore();
    app.render();
  };
  let retrainTimer = null;
  /** Varios cambios seguidos (p. ej. etiquetar diseños) → un solo reentrenamiento. */
  app.retrainSoon = () => { clearTimeout(retrainTimer); retrainTimer = setTimeout(app.retrain, 400); };

  /** Repinta todas las secciones; un fallo en una no rompe las demás. */
  app.render = () => {
    for (const s of UI.sections) {
      if (!s.render) continue;
      try { s.render(app); }
      catch (e) { console.error(`[El Brick] sección ${s.id}`, e); const el = $(s.id + '-err'); if (el) el.textContent = 'Error al pintar esta sección: ' + e.message; }
    }
  };

  /** Informe para Claude: une las líneas que aporta cada sección. */
  app.reportLines = () => {
    const L = [`INFORME EL BRICK · ${new Date().toLocaleDateString('es-ES')}`];
    for (const s of UI.sections) {
      if (!s.report) continue;
      try { const lines = s.report(app); if (lines?.length) L.push('', ...lines); }
      catch (e) { L.push('', `[${s.id}: error ${e.message}]`); }
    }
    return L;
  };

  async function load() {
    $('login').disabled = true;
    try {
      const r = await EB.youtube.loadChannel(app.status);
      app.subsNow = r.subsNow; app.daily = r.daily;
      app.videos = r.items.sort((a, b) => b.date.localeCompare(a.date));
      app.applyLabels();
      app.baseLog = A.derive(app.videos);
      app.status(`Conectado · ${app.videos.length} vídeos · Analytics con 2–3 días de retraso`);
      app.retrain();
    } catch (e) {
      app.status('Error: ' + e.message);
      if (e.code === 401) $('login').textContent = 'Entrar con Google';
    } finally { $('login').disabled = false; }
  }

  function login() {
    if (!window.google?.accounts) { app.status('Cargando Google… prueba otra vez en un segundo'); return; }
    google.accounts.oauth2.initTokenClient({
      client_id: C.CLIENT_ID, scope: C.SCOPES,
      callback: r => {
        if (r.error) { app.status('Error al entrar: ' + r.error); return; }
        EB.youtube.setToken(r.access_token);
        $('login').textContent = 'Recargar';
        load();
      }
    }).requestAccessToken();
  }

  function mount() {
    const main = $('app');
    UI.sections.sort((a, b) => a.order - b.order);
    for (const s of UI.sections) {
      const el = document.createElement('section');
      el.className = 'card'; el.id = s.id;
      el.innerHTML = `<div class="sec-head"><h2>${s.title}</h2></div>${s.intro ? `<p class="mute">${s.intro}</p>` : ''}${s.html(app)}<p class="mute" id="${s.id}-err" role="alert"></p>`;
      main.appendChild(el);
    }
    for (const s of UI.sections) {
      try { s.init?.(app); } catch (e) { console.error(`[El Brick] init ${s.id}`, e); }
    }
    $('login').addEventListener('click', login);
  }

  mount();
  app.render();
})(window.EB = window.EB || {});
