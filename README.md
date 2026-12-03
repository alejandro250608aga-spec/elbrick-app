# El Brick Analytics

Herramienta de inteligencia predictiva para el canal de YouTube **El Brick**: ayuda a decidir qué Short producir **antes** de grabarlo. Es una web estática sin dependencias ni paso de compilación.

## Qué hace

- **Resumen ejecutivo**: meta de suscriptores, ritmo de los últimos 28 días y fecha estimada para llegar a la meta. Incluye hallazgos con su nivel de evidencia (fuerte, moderada o indicio) y las acciones recomendadas para esta semana.
- **Predictor de temas**: escribe varias ideas y las ordena con una puntuación de 0 a 100 (50 = un Short típico tuyo). Para cada idea estima:
  - el alcance;
  - el % visto;
  - los subs/1.000.

  Te dice también **qué perfil y qué diseño (0–6) le van mejor**, cómo mejorar el gancho y qué duración conviene.
- **Explorador**: evalúa miles de combinaciones de tema, gancho, perfil, diseño y duración para maximizar visualizaciones o suscriptores. Las separa en:
  - **apuestas**: combinaciones que ya has probado;
  - **experimentos**: combinaciones casi sin probar que podrían superarlas.
- **Perfil × diseño**: mapa de calor con el rendimiento real de cada combinación.
- **Competencia**: temas que les funcionan y no has tocado, diferencias de formato y ritmo de publicación.
- **Motor predictivo**: cuánto acierta frente a predecir la media, qué pesa en cada métrica y cómo evolucionan los pesos.
- **Validación real**: compara cada predicción con el resultado del vídeo publicado. Corrige solo su sesgo a partir de 3 validaciones.
- **Informe para Claude**: todo lo anterior en un texto para pegar en el chat.

### Cómo aprende

- El **perfil (P0, P1, P2) es la variable de control**: los efectos de gancho, diseño y duración se miden comparando vídeos del mismo perfil.
- El modelo compara cada idea con tus Shorts parecidos. Para cada métrica aprende por separado:
  - cuánto pesa cada dimensión;
  - cuánta memoria tiene, es decir, cuánto peso dar a los vídeos recientes.

  Lo hace probando a predecir cada vídeo dejándolo fuera.

Diseños: 0 Actual · 1 Cinemático · 2 Documental · 3 HUD gamer · 4 Kinético · 5 Blueprint · 6 Flat ilustrado.

## Uso

1. Abre la página: GitHub Pages, o el archivo `index.html` directamente.
2. Pulsa **Entrar con Google** y autoriza el acceso de solo lectura a YouTube y YouTube Analytics.
3. En «Tus vídeos», revisa el perfil de cada Short y asigna su diseño. Hay un botón para marcar todos los antiguos como «0 · Actual».
4. Pulsa «Revisar competencia» para que el predictor también use lo que funciona en tu nicho.
5. Antes de producir, pasa tus ideas por el predictor. Al publicarlas, la validación medirá el acierto.

Las etiquetas y predicciones se guardan solo en tu navegador. Usa «Exportar copia de seguridad» de vez en cuando.

## Desarrollo

El código está dividido en módulos (`js/core`, `js/engine`, `js/ui/sections`) con un sistema de registro de secciones. Para añadir funcionalidad sin tocar el resto, sigue [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

```bash
node --test tests/*.test.js   # tests del motor (sin dependencias)
node tests/e2e.js             # prueba en navegador con APIs simuladas (requiere Playwright)
```

## Configuración

`js/core/config.js` contiene `CLIENT_ID` (OAuth) y `API_KEY` (YouTube Data API, para la competencia). Si haces un fork, crea los tuyos en [Google Cloud Console](https://console.cloud.google.com/apis/credentials) y:

- añade tu dominio a los **orígenes de JavaScript autorizados** del cliente OAuth;
- **restringe la API key** por referente HTTP (tu dominio) y por API (solo *YouTube Data API v3*).
