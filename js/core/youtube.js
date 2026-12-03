/**
 * Acceso a YouTube Data API v3 y YouTube Analytics API v2.
 * No toca el DOM: devuelve datos crudos que procesa js/engine/analysis.js.
 */
(function (EB) {
  'use strict';

  const { isoDur, ageDays, median, today, daysAgo } = EB.util;
  const C = EB.config;
  const Y = EB.youtube = {};
  const DATA = 'https://www.googleapis.com/youtube/v3';
  const ANALYTICS = 'https://youtubeanalytics.googleapis.com/v2/reports';

  let token = null;
  Y.setToken = t => { token = t; };
  Y.hasToken = () => !!token;

  /** Error con código para que la interfaz pueda reaccionar (p. ej. sesión caducada). */
  class ApiError extends Error { constructor(msg, code) { super(msg); this.code = code; } }
  Y.ApiError = ApiError;

  Y.api = async (url, auth = true) => {
    const r = await fetch(url, auth && token ? { headers: { Authorization: 'Bearer ' + token } } : {});
    let j;
    try { j = await r.json(); } catch (e) { throw new ApiError(`Respuesta no válida (HTTP ${r.status})`, r.status); }
    if (r.status === 401 && auth) { token = null; throw new ApiError('La sesión ha caducado: vuelve a entrar con Google', 401); }
    if (j.error) throw new ApiError(j.error.message, j.error.code || r.status);
    return j;
  };

  /** Metadatos de hasta 50 vídeos por llamada. */
  async function videoMeta(ids, auth) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const q = `${DATA}/videos?part=snippet,contentDetails,statistics&id=${ids.slice(i, i + 50).join(',')}${auth ? '' : '&key=' + C.API_KEY}`;
      const vv = await Y.api(q, auth);
      (vv.items || []).forEach(v => out.push({
        id: v.id, title: v.snippet.title, desc: v.snippet.description || '', date: v.snippet.publishedAt.slice(0, 10),
        dur: isoDur(v.contentDetails.duration), views: +v.statistics.viewCount || 0, likes: +v.statistics.likeCount || 0,
        comments: +v.statistics.commentCount || 0
      }));
    }
    return out;
  }

  /**
   * Carga el canal del usuario: vídeos + Analytics por vídeo + serie diaria del canal (90 días).
   * @returns {Promise<{subsNow:number, items:object[], daily:object[]|null}>}
   */
  Y.loadChannel = async (onStatus = () => {}) => {
    onStatus('Cargando canal…');
    const ch = await Y.api(`${DATA}/channels?part=snippet,statistics,contentDetails&mine=true`);
    const c = ch.items?.[0];
    if (!c) throw new ApiError('Esta cuenta de Google no tiene canal de YouTube', 404);
    const uploads = c.contentDetails.relatedPlaylists.uploads;
    const ids = [];
    let page = '';
    do {
      const pl = await Y.api(`${DATA}/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}${page ? '&pageToken=' + page : ''}`);
      ids.push(...(pl.items || []).map(i => i.contentDetails.videoId));
      page = pl.nextPageToken;
    } while (page && ids.length < 200);
    const items = await videoMeta(ids, true);
    const byId = Object.fromEntries(items.map(v => [v.id, v]));

    onStatus('Cargando Analytics…');
    const url = m => `${ANALYTICS}?ids=channel==MINE&startDate=2020-01-01&endDate=${today()}&metrics=${m}&dimensions=video&sort=-views&maxResults=200`;
    let an, ext = true;
    try { an = await Y.api(url('views,likes,subscribersGained,averageViewPercentage,shares,averageViewDuration')); }
    catch (e) { if (e.code === 401) throw e; ext = false; an = await Y.api(url('views,likes,subscribersGained,averageViewPercentage')); }
    (an.rows || []).forEach(r => {
      const m = byId[r[0]];
      if (!m) return;
      Object.assign(m, { aViews: r[1], aLikes: r[2], subs: r[3], pct: r[4] });
      if (ext) Object.assign(m, { shares: r[5], avd: r[6] });
    });

    // Serie diaria del canal: alimenta el ritmo de crecimiento del resumen ejecutivo.
    let daily = null;
    try {
      const d = await Y.api(`${ANALYTICS}?ids=channel==MINE&startDate=${daysAgo(90)}&endDate=${today()}&metrics=views,subscribersGained,subscribersLost&dimensions=day&sort=day`);
      daily = (d.rows || []).map(r => ({ day: r[0], views: r[1], gained: r[2], lost: r[3] }));
    } catch (e) { if (e.code === 401) throw e; }

    return { subsNow: +c.statistics.subscriberCount || 0, items, daily };
  };

  /**
   * Revisa los últimos 50 vídeos de cada canal de la competencia.
   * ratio = vistas / mediana de sus Shorts con ≥3 días.
   */
  Y.loadCompetitors = async handles => {
    const all = [], chans = [], errors = [];
    for (const h of handles) {
      try {
        const ch = await Y.api(`${DATA}/channels?part=contentDetails,statistics,snippet&forHandle=${encodeURIComponent(h)}&key=${C.API_KEY}`, false);
        if (!ch.items?.length) { errors.push({ h, err: 'No encontrado' }); continue; }
        const up = ch.items[0].contentDetails.relatedPlaylists.uploads;
        const pl = await Y.api(`${DATA}/playlistItems?part=contentDetails&maxResults=50&playlistId=${up}&key=${C.API_KEY}`, false);
        const ids = (pl.items || []).map(i => i.contentDetails.videoId);
        if (!ids.length) { errors.push({ h, err: 'El canal no tiene vídeos públicos' }); continue; }
        const list = (await videoMeta(ids, false)).map(v => ({ h, id: v.id, title: v.title, date: v.date, views: v.views, dur: v.dur }));
        const base = list.filter(v => v.dur <= C.SHORT_MAX && ageDays(v.date) >= 3);
        const med = median((base.length ? base : list).map(v => v.views)) || 0;
        list.forEach(v => { v.ratio = med ? v.views / med : 1; all.push(v); });
        chans.push({
          h, subs: +ch.items[0].statistics.subscriberCount || 0, med, n: list.length,
          perWeek: list.filter(v => ageDays(v.date) <= 28).length / 4,
          dur: median(list.filter(v => v.dur <= C.SHORT_MAX).map(v => v.dur))
        });
      } catch (e) { errors.push({ h, err: e.message }); }
    }
    return { date: today(), videos: all, chans, errors };
  };
})(window.EB = window.EB || {});
