# El Brick Analytics

Panel web (un único `index.html`, sin dependencias ni build) para analizar el canal de YouTube **El Brick** y decidir qué publicar.

## Qué hace

- **Predictor de temas**: escribe varias ideas o variantes de título (una por línea) y las ordena con una puntuación de 0 a 100 (50 = un Short típico tuyo). Para cada idea estima:
  - el **alcance**: vistas frente a la mediana de tus Shorts;
  - el **% visto**;
  - los **subs/1.000**.

  Además te dice **qué perfil y qué diseño (0–6) le van mejor**, cómo mejorar el título, qué duración conviene y cuánto rinde ese tema en la competencia.
- **Cómo aprende**: compara la idea con tus Shorts parecidos. Para cada métrica ajusta por separado cuánto pesa cada dimensión (gancho del título, perfil, diseño, duración y tema), probando a predecir cada vídeo dejándolo fuera. También muestra cuánto acierta frente a "decir siempre tu media", para que sepas cuándo fiarte.
- **Perfil × diseño**: un mapa de calor con el rendimiento real de cada combinación de público y estilo visual.
- **Competencia: qué hacen ellos que tú no**: temas que les funcionan y tú no has tocado, tus temas fuertes, diferencias de formato en los títulos, duración y ritmo de publicación.
- **Tus vídeos**: asigna a cada vídeo su perfil y su diseño. El predictor se reentrena al momento.
- **Informe para Claude**: resumen listo para pegar, con datos por perfil y por diseño, la fiabilidad del predictor, los huecos frente a la competencia y tus últimas predicciones.

Diseños: 0 Actual · 1 Cinemático · 2 Documental · 3 HUD gamer · 4 Kinético · 5 Blueprint · 6 Flat ilustrado.

## Uso

1. Abre la página (GitHub Pages o el archivo `index.html` en local, servido por `http://`).
2. Pulsa **Entrar con Google** y autoriza el acceso de solo lectura a YouTube y YouTube Analytics.
3. En «Tus vídeos», asigna el diseño de cada Short (o marca todos los antiguos como «0 · Actual» de una vez).
4. Pulsa «Revisar competencia» para que el predictor también use lo que funciona en tu nicho.
5. Los datos de Analytics llegan con 2–3 días de retraso, y el alcance solo se mide en Shorts con al menos 7 días.

Las preferencias (meta, perfiles y diseños asignados, competencia y predicciones) se guardan solo en tu navegador (`localStorage`).

## Configuración

En `index.html` están `CLIENT_ID` (OAuth) y `API_KEY` (YouTube Data API, para revisar la competencia). Si haces un fork, crea los tuyos en [Google Cloud Console](https://console.cloud.google.com/apis/credentials) y:

- añade el dominio donde publicas la página a los **orígenes de JavaScript autorizados** del cliente OAuth;
- **restringe la API key** por referente HTTP (tu dominio) y por API (solo *YouTube Data API v3*), porque cualquiera que vea el código puede leerla.
