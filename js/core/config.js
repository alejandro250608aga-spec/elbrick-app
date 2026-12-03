/**
 * Configuración global de El Brick Analytics.
 * Todo lo que cambiarías al adaptar la app a otro canal vive aquí.
 */
(function (EB) {
  'use strict';

  EB.config = {
    // Credenciales públicas de Google (restríngelas por dominio en Google Cloud Console).
    CLIENT_ID: '844853833159-77rlvd26deekt7e4i87emshto1t2nmrq.apps.googleusercontent.com',
    API_KEY: 'AIzaSyAZy4flM06vUybeOt3n8rzS5mBLuFr_u-k',
    SCOPES: 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',

    SHORT_MAX: 180,   // segundos: lo que cuenta como Short
    MIN_AGE: 7,       // días: antes de esto las vistas de un Short aún no se han asentado
    LAMBDA: 0.6,      // cuánto "pesa" la media del canal cuando no hay vídeos parecidos

    // Perfiles de público: variable de control que se asigna a cada vídeo.
    PERFILES: { P0: 'P0 Núcleo espacio', P1: 'P1 Documental científico', P2: 'P2 Gamer curioso', MX: 'Mixto' },
    PERFILES_BASE: ['P0', 'P1', 'P2'],

    // Diseños visuales (estilos de vídeo).
    DISENOS: { '0': '0 · Actual', '1': '1 · Cinemático', '2': '2 · Documental', '3': '3 · HUD gamer', '4': '4 · Kinético', '5': '5 · Blueprint', '6': '6 · Flat ilustrado' },

    DEFAULT_COMPS: ['@ALMARGENLAB1', '@UniversoSideral'],

    // Palabras clave para adivinar el perfil cuando un vídeo aún no lo tiene asignado.
    KW: {
      P2: ['júpiter', 'jupiter', 'ranking', 'top', 'misterio', 'qué harías', 'que harias', 'terror', 'récord', 'record', 'cuánto cuesta', 'dinero', 'juego', 'minecraft'],
      P1: ['cerebro', 'einstein', 'relatividad', 'gps', 'adn', 'arn', 'maxwell', 'cuántic', 'cuantic', 'luz', 'gravedad', 'tiempo', 'memoria', 'neur', 'átomo', 'física', 'fisica', 'química'],
      P0: ['nasa', 'nave', 'sonda', 'luna', 'marte', 'saturno', 'venus', 'sol', 'voyager', 'cassini', 'estrella', 'galaxia', 'planeta', 'espacio', 'universo', 'órbita', 'cohete', 'iss', 'superluna', 'eclipse']
    },

    // Claves de localStorage. No las cambies: perderías las etiquetas guardadas.
    KEYS: ['overrides', 'disenos', 'comps', 'compData', 'preds', 'wHist', 'meta']
  };
})(window.EB = window.EB || {});
