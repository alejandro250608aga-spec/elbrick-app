# Guía: contar una serie de historias con tu voz

## 1. Escribe el episodio

Un archivo de texto por episodio (`episodios/01.md`, `episodios/02.md`...).
Mira `voz/neuronal/ejemplo_episodio.md`.

```
# El guardián del faro. Episodio uno.
@personaje Tomás: -2        <- voz más grave que la tuya (semitonos)
@personaje Nora: +4         <- voz más aguda
@tomas: 1 3                 <- tomas por frase: narración / emociones

Párrafo narrado normal.
[tension] Párrafo con tensión. [grito] ¡Y aquí cambia!
Tomás [miedo]: ¿Hay alguien ahí?
Nora: Soy yo.               <- diálogo sin etiqueta = calma
---                         <- cambio de escena
```

Emociones disponibles:
narrador, calma, tension, frialdad, enfado, indignacion, grito, alegria,
euforia, humor, nervios, miedo, tristeza, llanto, susurro, ternura, cansancio.

## 2. Consejos de escritura para que suene vivo

Sale de medir narraciones profesionales:

- **Frases cortas en los momentos fuertes.** "Ciento doce. Ciento trece. Y arriba, la puerta estaba abierta."
- **`[tension]` antes del golpe.** Baja el tono y deja un silencio antes de la frase.
- **El grito no se lee más rápido, se lee más alto y más lento.** Escríbelo corto: "¡Sal de ahí!".
- **La frialdad funciona mejor que el grito** para las amenazas: "Has apagado el faro."
- **Cambia de emoción a menudo.** Una emoción que dura más de 3–4 frases se vuelve monótona.
- **Los personajes**: entre -3 y +4 suenan naturales. Más allá se nota el truco.
- Escribe los números en letra ("cuarenta años") y evita siglas.

## 3. Genera

```
python voz/neuronal/narrar.py <carpeta_refs> <carpeta_salida> episodios/*.md
```

Sale para cada episodio:
- `.mp3`, ya con el volumen de YouTube y TikTok;
- `.srt`, los subtítulos para el vídeo;
- `_informe.json`, con cada frase, la toma elegida y sus medidas.

Si se corta, vuelve a lanzarlo y sigue donde iba. Si cambias una frase del
episodio, solo se rehace esa.

## 4. Velocidad

| Dónde | 1 min de episodio |
|---|---|
| CPU de esta sesión | ~10–25 min, según cuántas emociones lleve |
| GPU (Colab gratis, T4) | ~1–2 min |

Para una serie larga, lo sensato es una GPU.

## 5. Mejorar las emociones

- Graba `voz/texto_emociones.md` (grito, llanto, miedo, risa...) y añade los audios a la carpeta de referencias.
- Escucha los episodios y di qué frases no te crees. Se ajustan los objetivos de `OBJ` en `director.py`.
- El director aprende qué toma gana en cada emoción (`director_aprendido.json`).
