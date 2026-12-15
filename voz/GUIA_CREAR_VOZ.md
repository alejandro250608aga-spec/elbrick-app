# Cómo crear una voz con Claude, desde cero

Esta guía sirve para empezar de nuevo en cualquier sesión. Claude no recuerda
conversaciones anteriores: **este archivo y el repositorio son la memoria del proyecto.**
Al empezar una sesión nueva, di: *"Lee voz/GUIA_CREAR_VOZ.md y seguimos con el paso X"*.

---

## Las 3 piezas de una voz

Toda voz que hagamos tiene tres capas. Puedes trabajar cada una por separado.

| Capa | Qué es | Quién la aporta |
|---|---|---|
| **1. Timbre** | Cómo suena la voz: grave o aguda, rasposa, nasal… su "huella" | **Tú, con grabaciones** (o una voz sintética de base) |
| **2. Expresión** | Ritmo, pausas, entonación, emoción | Tus grabaciones + reglas que programo |
| **3. Cuerpo** | Respirar, cansarse, tragar, quebrarse | Modelo que programo (`cuerpo.py`) |

Cuantos más minutos grabes, más tuya será la capa 1. Las capas 2 y 3 se ajustan
escuchando y dándome tu opinión.

---

## Paso 1 · Decide qué voz quieres

Dime una de estas tres:
- **"Mi voz"**: una copia de tu voz que pueda decir cosas nuevas. Necesita grabaciones tuyas.
- **"Una voz nueva"**: un personaje que no existe. Me describes cómo es (edad, carácter, de dónde es) y la construyo a partir de una voz base.
- **"La voz de alguien que me da permiso"**: igual que la tuya, pero esa persona graba y tiene que estar de acuerdo.

No se hacen voces que imiten a personas reales sin su permiso (famosos incluidos).

## Paso 2 · Graba (solo si es tu voz o la de alguien con permiso)

1. Usa `voz/texto_lectura.md`: 24 párrafos (~7 min) + canto y sonidos del cuerpo (~2 min).
2. Un archivo por párrafo: `01.m4a`, `02.m4a`…
3. Móvil a un palmo, habitación sin eco, 1 segundo de silencio al principio y al final.
4. **Mínimo útil:** los 24 párrafos de lectura. **Ideal:** todo.

## Paso 3 · Pásame los archivos

Súbelos al chat y dime: *"Aquí están las grabaciones, entrena la voz"*.

Lo que hago yo:
1. Empareja cada archivo con su texto.
2. Analiza tu voz: tono, timbre, cómo suena cada vocal y consonante.
3. Entrena el modelo (`tu_voz.py`), que aprende a convertir una voz sintética en la tuya.
4. Lo pone a prueba con un párrafo que no ha oído y te digo cuánto se parece (en números).

Tus grabaciones y el modelo entrenado **no se suben a GitHub**: son datos de tu voz.
Descárgate los audios que quieras conservar, porque el entorno se borra al cerrarse.

## Paso 4 · Escucha y opina

Te paso audios comparando la voz sintética, tu voz IA y tu grabación real. Lo más útil es que me digas:
- **Qué suena falso** ("la s silba", "suena metálico", "habla demasiado rápido").
- **En qué segundo** pasa, si puedes.
- **Qué te gusta**, para no tocarlo.

## Paso 4b · Motor colaborativo (A/B)

`motor/motor.py` aprende de tus opiniones:
1. Pide *"Haz una ronda"*: te paso dos versiones, **A** y **B**, de la misma frase.
2. Responde **"A"**, **"B"** o **"igual"**, y si quieres añade qué te suena mal, en tus palabras.
   Ejemplo: *"A, pero suena metálico"*.
3. La voz se mueve hacia lo que eliges. Si dudas, la siguiente ronda ajusta con más finura.
4. *"Deshaz el último voto"* lo revierte. *"Estado del motor"* enseña el ADN de la voz y el historial.

El historial (`motor/estado.json`) solo guarda números y votos, nunca audio.

## Paso 5 · Repetimos

Cada vuelta mejora una cosa. Cosas que puedes pedir:

| Para… | Pide |
|---|---|
| Que diga algo nuevo | *"Que mi voz diga: …"* |
| Que tenga emoción | *"Dilo cansado / alegre / enfadado / susurrando"* |
| Que tenga cuerpo | *"Usa el cuerpo"* (respira, se cansa, traga) |
| Que cante | *"Que cante esta letra con una melodía nueva"* (letra tuya u original, no de canciones existentes) |
| Que mejore el parecido | *"Te paso más grabaciones"* |
| Que sea más natural | Lo que te suene raro, en tus palabras |

---

## Qué hay ya construido en `voz/`

| Archivo | Para qué sirve |
|---|---|
| `tu_voz.py` | Entrena tu voz IA con tus grabaciones y la hace hablar |
| `motor/motor.py` | Motor colaborativo: rondas A/B, votos y comentarios que ajustan la voz |
| `cuerpo.py` | Pulmones, corazón, fatiga, cuello, boca y lengua sobre la voz |
| `canto/partitura.py` | Partituras, silabeo del español y melodías originales |
| `canto/parte1_*.py`, `canto/parte2_*.py` | Cantar notas y letra (fases 1 y 2 del canto) |
| `PLAN_CANTO.md` | El plan completo para enseñarle a cantar (11 partes) |
| `texto_lectura.md` | Lo que tienes que grabar |
| `MEJORAS_GITHUB.md` | Proyectos externos para dar el salto de calidad (RVC, Applio…) |

## Límites que hay que saber

- **Con pocos segundos de audio, la voz solo "se acerca" a la tuya.** Con 5–10 minutos se parece de verdad.
- Este entorno **no puede descargar de Hugging Face**, donde están los modelos más potentes. Para usarlos: permitirlo en la configuración del entorno, o ejecutarlos en tu ordenador.
- Lo que hacemos aquí es **voz hablada y canto sencillo**. El canto de calidad de estudio necesita los proyectos de `MEJORAS_GITHUB.md`.
