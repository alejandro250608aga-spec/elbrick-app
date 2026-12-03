# El Brick Analytics

Panel web (un único `index.html`, sin dependencias ni build) para analizar el canal de YouTube **El Brick** y decidir qué publicar.

## Qué hace

- **Objetivo de suscriptores**: barra de progreso hacia la meta que elijas.
- **Rendimiento por perfil**: suscriptores ganados por cada 1.000 vistas para cada tipo de contenido:
  - **P0**: núcleo espacio
  - **P1**: documental científico
  - **P2**: gamer curioso

  El perfil se adivina a partir del título y puedes cambiarlo a mano en la tabla.
- **Reglas de Studio**: compara los vídeos que cumplen cada regla (segunda persona, serie en partes, 30–58 s, sin #parati/#sigueme) con los que no la cumplen.
- **Tus vídeos**: vistas, suscriptores, % visto, likes y duración de cada vídeo.
- **Competencia**: detecta los vídeos de otros canales que tienen 3× o más vistas que la mediana de su canal.
- **Predictor**: estima el % visto y los subs/1.000 de un vídeo nuevo a partir de tus vídeos más parecidos, y te dice qué cambio lo mejoraría.
- **Informe para Claude**: genera un resumen listo para pegar en el chat y pedir los temas de la semana.

## Uso

1. Abre la página (GitHub Pages o el archivo `index.html` en local, servido por `http://`).
2. Pulsa **Entrar con Google** y autoriza el acceso de solo lectura a YouTube y YouTube Analytics.
3. Los datos de Analytics llegan con 2–3 días de retraso, así que los vídeos recientes aparecerán como «pendientes».

Las preferencias (meta, perfiles cambiados a mano, competencia y predicciones) se guardan solo en tu navegador (`localStorage`).

## Configuración

En `index.html` están `CLIENT_ID` (OAuth) y `API_KEY` (YouTube Data API, para revisar la competencia). Si haces un fork, crea los tuyos en [Google Cloud Console](https://console.cloud.google.com/apis/credentials) y:

- añade el dominio donde publicas la página a los **orígenes de JavaScript autorizados** del cliente OAuth;
- **restringe la API key** por referente HTTP (tu dominio) y por API (solo *YouTube Data API v3*), porque cualquiera que vea el código puede leerla.
