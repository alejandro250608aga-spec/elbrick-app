/**
 * Análisis de títulos: rasgos del gancho, temas (palabras clave) y perfil por defecto.
 */
(function (EB) {
  'use strict';

  const { deacc } = EB.util;
  const T = EB.text = {};

  // ---------- Perfil por defecto (solo si el vídeo no tiene uno asignado) ----------
  // Palabra completa si es corta (≤4 letras), prefijo si es larga ('cuántic' → 'cuántica')
  const KWRX = Object.fromEntries(Object.entries(EB.config.KW).map(([p, ws]) => [p, new RegExp(
    '(?<![\\p{L}\\d])(' + ws.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (w.length <= 4 ? '(?![\\p{L}\\d])' : '')).join('|') + ')', 'u')]));
  T.guess = title => {
    const t = title.toLowerCase();
    for (const p of ['P2', 'P1', 'P0']) if (KWRX[p].test(t)) return p;
    return 'P0';
  };

  // ---------- Rasgos del gancho ----------
  T.BIN = [
    ['segunda', 'Segunda persona («tú»)'], ['serie', 'Serie / Parte N'], ['cliff', 'Pregunta o cliffhanger'],
    ['peligro', 'Peligro / catástrofe'], ['cielo', 'Algo que ves en el cielo'], ['numero', 'Cifra en el título'],
    ['superl', 'Superlativo / récord']
  ];
  // Pronombres y verbos frecuentes en 2.ª persona
  const SEG_WORDS = /(?<!\p{L})(tú|tu|te|ti|tus|contigo|tienes|eres|estás|has|ves|sientes|puedes|sabes|sabías|imagina|imagínate|mira|vas|cayeras|fueras|vieras|tuvieras|estuvieras|pudieras)(?!\p{L})/u;
  // Futuro y condicional en 2.ª persona: llegarás, verás, pasarías, sobrevivirías…
  const SEG_VERB = /(?<!\p{L})(?!atrás|detrás)\p{L}{2,}(?:rás|rías)(?!\p{L})/u;

  T.featsFromTitle = title => {
    const raw = String(title || '').replace(/#\S+/g, ' '), t = ' ' + raw.toLowerCase() + ' ';
    return {
      segunda: SEG_WORDS.test(t) || SEG_VERB.test(t),
      serie: /parte\s*\d|part\s*\d|\(\d\/\d\)/.test(t),
      cliff: /\?|\.\.\.|…/.test(t),
      peligro: /caer|cayeras|morir|morirá|destru|aplast|explot|asesin|fin del|muerte|choque|impact|agujero negro|quemar|congel|presión|letal|mortal|peligro|tormenta|apocal|extinci|muriendo|colaps/.test(t),
      cielo: /luna|\bsol\b|eclipse|aurora|superluna|estrella polar|meteor|lluvia de estrellas|planeta visible|cielo|cometa/.test(t),
      numero: /\d/.test(raw) || /(^|\s)(mil|millones|billones|cien|doble|triple)(\s|$)/.test(t),
      superl: /más grande|más pequeñ|más rápid|más lent|más calient|más frí|más extrañ|más rar|más peligros|mayor|menor|récord|record|el peor|el mejor|únic|imposible|primer/.test(t)
    };
  };

  /** Reglas de Studio que se comprueban en la tabla de vídeos. */
  T.flags = v => {
    const f = T.featsFromTitle(v.title);
    return {
      segunda: f.segunda,
      serie: f.serie,
      duracion: v.dur >= 30 && v.dur <= 58,
      hashtags: !/#parati|#sigueme|#sígueme/i.test(v.title + ' ' + (v.desc || ''))
    };
  };

  // ---------- Temas ----------
  T.STOP = new Set(deacc(`para como pero porque cuando donde desde hasta sobre entre este esta estos estas esto aqui alli solo todo todos toda
    todas tiene tienen tenia sera seria puede pueden podria hace hacer hizo mas menos muy cual cuales quien quienes cuanto cuantos cuanta nadie
    nada algo alguien otro otra otros otras ellos ellas nosotros vosotros usted ustedes tuyo suyo mismo misma cada tras ante bajo segun durante
    mientras entonces tambien ademas aunque luego ahora antes despues siempre nunca jamas encima debajo cerca lejos parte part shorts short
    video videos viral parati fyp sigueme subscribe suscribete ciencia science datos curiosidades curiosidad manana hoy ayer cosas cosa gente
    veces verdad realmente increible veras verias sabias sabes pasaria pasarias cayeras caerias fueras serias tendrias harias podrias vivirias
    sobrevivirias tocarias flotarias pesarias llegaras llegarias imagina imaginas mira mirar cuenta cuentan contado igual explica explicado
    descubre descubrieron existe existen dentro fuera pasa paso pasar ocurre ocurriria estas eres estar tener ser vamos quiero necesitas debes
    deberias secreto verdadero real primera primer sabe saben sabia sabian puedes podemos hacen tienes what this that with from your have`).split(/\s+/).filter(Boolean));

  /** Temas válidos de 3 letras (el resto de palabras cortas se ignoran). */
  const SHORT_TOPICS = new Set(['sol', 'adn', 'arn', 'gps', 'iss', 'luz', 'mar', 'oro', 'ovni', 'esa']);
  /** raíz → palabra legible (se rellena al tokenizar) */
  T.LABEL = {};

  /** Temas de un título como raíces de 6 letras sin tildes ("júpiter" → "jupite"). */
  T.toks = title => {
    const out = new Set();
    for (const w of String(title || '').toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      const d = deacc(w);
      if ((d.length < 4 && !SHORT_TOPICS.has(d)) || T.STOP.has(d) || /^\d+$/.test(d)) continue;
      const k = d.slice(0, 6);
      out.add(k);
      if (!T.LABEL[k] || w.length < T.LABEL[k].length) T.LABEL[k] = w;
    }
    return [...out];
  };
  T.label = k => T.LABEL[k] || k;

  /** Similitud de Jaccard entre dos listas de temas. */
  T.jac = (a, b) => {
    if (!a.length || !b.length) return 0;
    const B = new Set(b);
    let i = 0;
    for (const x of a) if (B.has(x)) i++;
    return i / (a.length + b.length - i);
  };

  /** Título normalizado para emparejar predicciones con vídeos publicados. */
  T.normT = s => deacc(String(s || '').toLowerCase()).replace(/#\S+/g, '').replace(/[^a-z0-9ñ ]/g, '').replace(/\s+/g, ' ').trim();
})(window.EB = window.EB || {});
