# Arquitectura de El Brick Analytics

Aplicación web estática: HTML, CSS y JavaScript sin dependencias ni paso de compilación. Funciona igual en GitHub Pages que abriendo `index.html` en local.

## Capas

```
index.html                 Esqueleto: cabecera, <main id="app"> y los <script> en orden
css/app.css                Estilos (variables de color en :root)
js/core/                   Núcleo, sin DOM
  config.js                Credenciales, perfiles, diseños, umbrales, claves de localStorage
  util.js                  Formato, estadística básica, fechas, almacenamiento
  text.js                  Rasgos del gancho, temas y perfil por defecto a partir del título
  youtube.js               YouTube Data API v3 + YouTube Analytics API v2
js/engine/                 Motor, sin DOM (se prueba en Node)
  model.js                 Modelo predictivo (vecinos ponderados con pesos aprendidos)
  analysis.js              Efectos controlados por perfil, huecos, validación, ritmo, hallazgos
  explorer.js              Búsqueda de la mejor combinación tema × gancho × perfil × diseño × duración
js/ui/core.js              Registro de secciones y utilidades de interfaz
js/ui/sections/*.js        Una sección de la página por archivo
js/app.js                  Estado global (EB.app), inicio de sesión, entrenamiento y pintado
tests/                     Tests unitarios (Node) y prueba de principio a fin (Playwright)
```

Todo cuelga de un único objeto global, `window.EB`, y cada archivo empieza con `(function (EB) { ... })(window.EB = window.EB || {});`. No se usan módulos ES a propósito: así la app también funciona abriendo el archivo directamente, sin servidor.

**Orden de carga** (ver `index.html`): config → util → text → youtube → model → analysis → explorer → ui/core → secciones → app. Cada archivo solo puede usar lo que se ha cargado antes que él.

## Flujo de datos

1. `app.js`: el usuario entra con Google y se llama a `EB.youtube.loadChannel()`.
2. `EB.analysis.derive(videos)` añade a cada vídeo los campos derivados:
   - `age`: días desde la publicación;
   - `reach`: log10 de las vistas menos log10 de la mediana;
   - `spk`: subs por cada 1.000 vistas;
   - `tk`: temas del título;
   - `ft`: rasgos del gancho;
   - `f`: reglas de Studio.
3. `app.retrain()` hace tres cosas:
   - aplica las etiquetas (perfil y diseño);
   - calcula la calibración a partir de las predicciones validadas;
   - entrena con `EB.model.train()`, ejecuta el explorador y llama a `app.render()`.
4. `app.render()` llama a `render(app)` de cada sección. Un error en una sección no rompe las demás.
5. La sección «Informe» concatena lo que devuelve `report(app)` en cada sección.

### El perfil es la variable de control

Cada vídeo tiene un perfil (P0, P1 o P2) asignado en «Tus vídeos» (`app.overrides`). `EB.analysis.controlled()` mide el efecto de cualquier rasgo comparando vídeos **dentro del mismo perfil** y combina los estratos. Usa siempre esta función para los efectos nuevos. Así evitas que un perfil con muchas vistas, pero que convierte poco, confunda las conclusiones.

## Cómo añadir una sección nueva

1. Crea `js/ui/sections/mi-seccion.js`:

```js
(function (EB) {
  'use strict';
  const { fmt, esc } = EB.util, A = EB.analysis, UI = EB.ui, $ = UI.$;

  EB.ui.register({
    id: 'mi-seccion',          // único; también es el id del <section>
    order: 65,                 // posición: 10 resumen, 20 predictor, 30 explorador… 100 informe
    title: 'Mi análisis',
    intro: 'Qué muestra esta sección.',
    html: app => `<div id="miOut">${UI.empty('Entra con Google para verlo.')}</div>`,
    init(app) { /* enlazar eventos una sola vez */ },
    render(app) {
      if (!app.loaded()) return;
      $('miOut').innerHTML = `…`;            // usa esc() con cualquier texto que venga de YouTube
    },
    report(app) { return ['MI ANÁLISIS: …']; }   // opcional: líneas para el informe para Claude
  });
})(window.EB = window.EB || {});
```

2. Añade `<script defer src="js/ui/sections/mi-seccion.js?v=N"></script>` en `index.html`, antes de `js/app.js`.
3. Si guarda datos, añade su clave a `EB.config.KEYS` y persístela con `app.save('clave')`.

### Qué ofrece `EB.app` a las secciones

| Campo o método | Qué es |
| --- | --- |
| `videos`, `shorts()` | Vídeos derivados (todos, o solo los Shorts) |
| `subsNow`, `meta`, `daily` | Suscriptores, meta y serie diaria de 90 días |
| `model`, `calib`, `lastX`, `lastRun` | Modelo, corrección de sesgo, último explorador y última predicción |
| `compData`, `gaps()`, `demand(tks)` | Datos de la competencia y huecos |
| `overrides`, `disenos`, `preds`, `wHist` | Etiquetas y predicciones guardadas |
| `predict(title, dur, perfil, diseno)` | Predicción calibrada |
| `save(key)` | Guarda un campo en localStorage |
| `retrain()`, `retrainSoon()`, `explore()`, `render()` | Recalcular y repintar |

## Cómo añadir lógica al motor

- Las funciones puras van a `js/engine/` y no deben tocar el DOM.
- Añade su test en `tests/unit.test.js`. El canal sintético de `tests/helpers.js` tiene un patrón conocido con el que comprobar que el motor lo detecta.
- **Un rasgo nuevo del gancho** solo requiere añadirlo a `EB.text.BIN` y a `featsFromTitle`. El modelo, el explorador, los hallazgos y las tablas lo recogen solos.
- **Una métrica nueva que predecir** se añade a `EB.model.TG`.

## Pruebas

```bash
node --test tests/*.test.js     # motor y núcleo, sin dependencias
node tests/e2e.js               # navegador con las APIs simuladas (requiere Playwright)
```

Antes de publicar, sube el número `?v=N` de los `<script>` y del CSS en `index.html` para que los navegadores no usen una versión en caché.
