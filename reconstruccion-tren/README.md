# Reconstrucción audiovisual: "The Clickety Clack Line"

Reconstrucción fiel, plano a plano, del vídeo de referencia del autor (@alexi.yt1). Se hizo con autorización expresa del creador para reutilizar personajes, escenarios y pista de audio original.

- **Salida:** `entrega/reconstruccion_1080x1920_30fps.mp4` (H.264 High, CRF 16, yuv420p, AAC 192 kbps).
- **Formato:** 1080×1920, 9:16, 30 fps, 37,82 s (1135 fotogramas). Es la misma duración que el original para que el audio quede sincronizado.
- **Subtítulos:** van incrustados palabra a palabra, con los tiempos medidos sobre el original. También se entregan en `subtitulos.srt`.

## Herramientas

| Parte | Herramienta |
|---|---|
| Escenarios 3D, cámara, luz, sombras, motion blur | Three.js 0.170 (WebGL2), renderizador determinista por fotograma |
| Personajes 2D integrados en 3D | Canvas 2D dibujado cada fotograma, aplicado como textura en *billboards* con sombra proyectada |
| Roca estratificada | Shader GLSL procedural en espacio de mundo (`src/strata.js`) |
| Captura de fotogramas | Chromium headless + Playwright (`render.js`) |
| Codificación y mezcla de audio | FFmpeg (`tools/mux.sh`) |
| QC (referencia vs. render) | Python + numpy (`tools/compare.py`) |

Blender y Remotion no se usaron. El entorno no tiene Blender, y `bpy` exige Python 3.11. Todo el pipeline 3D se resolvió en Three.js, que cubre las mismas necesidades (geometría, PBR, sombras, cámara animada, desenfoque de movimiento por acumulación de subfotogramas).

## Estructura

```
index.html          página de render (importmap + fuente Montserrat)
src/main.js         motor: resolución, planos, transiciones (whip/fundido/push), motion blur, subtítulos, etalonaje
src/shots.js        los 25 planos y las 24 transiciones, con sus tiempos exactos
src/envs.js         escenarios: cañón estrecho, borde del cañón, garganta con caballetes, estación, puente de la otra compañía, vagón Vandergold
src/world.js        modelos: locomotora 4-4-0, vagones, vía con juntas, torres, grúa, farolas, etc.
src/characters.js   personajes 2D (cabeza circular, extremidades finas, contorno negro), expresiones, sombreros, accesorios
src/textures.js     texturas procedurales (grava, tablones, ladrillo, cielo, periódico, carteles)
src/strata.js       material procedural de roca
src/captions.js     tiempos palabra a palabra
render.js           driver de render (Playwright → PNG o segmentos FFV1)
tools/              servidor estático, comparación QC, montaje final
```

## Reproducir

```bash
npm install
npm run serve &            # http://127.0.0.1:8765 (vista previa: ?t=12.5 o ?play)
npm run render             # escribe build/segments/*.mkv
npm run mux -- ruta/al/original.mov
```

Para renderizar fotogramas sueltos: `node render.js --frames 15,380,920 --out qc/prueba`.

## Control de calidad y diferencias conocidas

Las hojas `entrega/comparativas/ref_vs_render_*.png` ponen 26 fotogramas del original junto a los mismos instantes de la reconstrucción. Diferencias que quedan:

- **Duración.** El encargo pedía 35,77 s, pero el vídeo original y su audio duran 37,82 s. Se mantuvo la duración real para no romper la sincronía.
- **Marca de agua.** No se reproduce el logotipo de TikTok (@alexi.yt1), porque lo añade la plataforma y no forma parte de la obra.
- **Materiales.** Las rocas, la grava y el metal son procedurales. Su aspecto es más plano y gráfico que la iluminación global del original.
- **Encuadres.** Algunos difieren unos pocos grados o en la escala relativa: obreros en la viga, garganta aérea, vagón Vandergold y calendario a los 36,7 s.
- **Fondo del vagón Vandergold.** Desde fuera, la ventana muestra un fondo rojo liso en lugar del interior completo. El interior sí se reproduce en el plano siguiente.
