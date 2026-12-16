# Plan: enseñar a cantar a la voz con cuerpo

Regla de cada parte: **se mejora una sola cosa, se genera un audio de prueba y se compara con el anterior.**
Todas las melodías y letras de prueba son originales (nada de canciones existentes).

## Fase 1: sin tu voz (solo trabajo técnico)

### Parte 1. Partitura
**Mejora:** que la voz pueda leer música.
- Formato de partitura propio: nota, duración, sílaba, dinámica, tempo y compás.
- Generador de melodías originales sencillas, con escalas y frases de 4 compases.
- Silabeo automático del español, para repartir la letra entre las notas.
- **Prueba:** un "la-la-la" que suena en las notas correctas.

### Parte 2. Alargar vocales (de hablar a cantar)
**Mejora:** que las vocales duren lo que pide cada nota.
- Detectar en la voz hablada dónde está cada vocal y dónde cada consonante.
- Estirar solo las vocales y dejar las consonantes cortas y nítidas, como hace un cantante.
- Colocar las consonantes antes del pulso, para que la vocal caiga en el tiempo.
- **Prueba:** una frase hablada convertida en frase rítmica, sin melodía todavía.

### Parte 3. Afinación humana
**Mejora:** que cante en tono sin sonar a máquina.
- Curva de tono que siga las notas, sin escalones.
- Imperfecciones de cantante real:
  - **ataque desde abajo:** la nota empieza un poco más grave y sube a su sitio;
  - **pasarse un poco:** al saltar a una nota se queda ligeramente por encima antes de asentarse;
  - **portamento:** desliza el tono de una nota a la siguiente.
- Desafinación leve que crece con el cansancio.
- **Prueba:** medir en cents (centésimas de semitono) cuánto se aleja de cada nota y comparar con rangos reales de cantantes.

### Parte 4. Vibrato
**Mejora:** que las notas largas vibren como una voz viva.
- El vibrato aparece con retraso, a unos 0,3 s de empezar la nota, y crece poco a poco.
- Velocidad de 5 a 6,5 Hz y amplitud variable: más con emoción, irregular con cansancio.
- **Prueba:** una nota larga sostenida, comparada con y sin vibrato.

### Parte 5. Respiración cantada
**Mejora:** que respire donde lo haría un cantante.
- Los pulmones planifican el aire por frase musical, no por frase hablada.
- Respiraciones rápidas y por la boca entre frases, y profundas antes de las frases largas.
- Si la frase es demasiado larga, la nota final se apaga y entra aire en la voz.
- **Prueba:** una frase larga a propósito, para escuchar cómo se queda sin aire.

### Parte 6. Timbre de canto
**Mejora:** que suene a voz cantada y no a voz hablada estirada.
- **Laringe baja** al cantar: la voz suena más redonda y llena.
- **Formante del cantante:** refuerzo de frecuencias alrededor de los 3 kHz, que hace que la voz destaque y proyecte.
- **Modificación de vocales en notas altas:** la "i" se abre hacia "e" y la "u" hacia "o".
- La boca se abre más en las notas agudas y fuertes.
- **Prueba:** la misma frase con timbre hablado y con timbre cantado.

### Parte 7. Registros y cuerpo cantando
**Mejora:** que el cuerpo se note también al cantar.
- **Voz de pecho** en los graves, **voz mixta** en la zona media y **falsete** en los agudos.
- **Quiebre de registro:** salto audible al pasar de pecho a falsete, más probable con cansancio.
- Las notas altas cansan y secan más la garganta.
- **Prueba:** una escala ascendente que se rompe en el paso de registro cuando la voz está cansada.

### Parte 8. Expresión y dinámica
**Mejora:** que cada frase tenga forma y que la emoción cambie la manera de cantar.
- Crescendos y decrescendos por frase, y acentos en las palabras importantes.
- Emoción aplicada al canto: la tristeza oscurece la voz, la emoción mueve el vibrato y la intensidad aprieta el cuello.
- Notas que se rompen o se susurran en los momentos emotivos.
- **Prueba:** la misma melodía cantada con tres emociones distintas.

### Parte 9. Estilos
**Mejora:** que sepa moverse entre hablar y cantar.
- **Rap / rítmico hablado:** ritmo exacto con tono de voz hablada.
- **Melódico con autotune estético:** corrección de tono rápida, usada como efecto.
- **Balada:** lenta, aireada y con mucho vibrato.
- **Prueba:** un fragmento original en cada estilo.

### Parte 10. Acompañamiento y mezcla
**Mejora:** que tenga algo sobre lo que cantar.
- Base sencilla generada aquí: acordes, bajo y percusión suave.
- Mezcla: reverberación, compresión suave y ecualización de la voz sobre la base.
- **Prueba:** una canción corta original completa, de unos 30 s.

### Parte 11. Medición
**Mejora:** saber objetivamente si mejora.
- Medidas automáticas: precisión de afinación, velocidad y amplitud del vibrato, respiraciones por minuto y espectrograma.
- **Escucha A/B:** tú escuchas dos versiones sin saber cuál es cuál y eliges la que suena más humana.

**Límite técnico de la Fase 1:** todo se construye sobre la voz hablada actual. El salto de calidad grande vendría de modelos de canto neuronales (DiffSinger, RVC, F5-TTS), que se descargan de Hugging Face. Esa web está bloqueada en esta red y habría que permitirla.

## Fase 2: con tu voz como apoyo (no hace falta saber cantar)

Qué grabar (con el móvil basta, en una habitación silenciosa):
1. **Lectura en voz alta, 5–10 min:** un texto cualquiera, con tu forma normal de hablar. Es la base para que hable como tú.
2. **Conversación espontánea, 2–3 min:** contar algo que te pasó. Así aprende tus muletillas, pausas y ritmo.
3. **Vocales sostenidas:** "aaa", "eee", "iii", "ooo", "uuu", 3 s cada una, en tono cómodo.
4. **Sirenas:** deslizar la voz de grave a agudo con "uuu". Da igual que salga mal; sirve para medir tu rango.
5. **Tararear sin letra** cualquier cosa que se te ocurra, aunque desafines.
6. **Sonidos del cuerpo:** respirar hondo, suspirar, reír, carraspear y tragar.

Qué haría con ello:
- **Rango y registros reales:** dónde se te quiebra la voz. Con eso se calibra la Parte 7.
- **Tu manera de hablar:** tu ritmo, tus pausas, tu entonación y tus muletillas. Con eso se ajusta el modelo del cuerpo y la prosodia.
- **Sonidos del cuerpo reales** en lugar de los sintéticos.
- **Tu timbre:** convertir la voz sintética para que suene como tú. Necesita modelos de conversión de voz que también se descargan de Hugging Face.

Tu voz solo se usaría para este proyecto, con tu consentimiento, y en ningún caso para imitar a otra persona.
