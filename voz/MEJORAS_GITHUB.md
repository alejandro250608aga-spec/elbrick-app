# Proyectos de GitHub que pueden mejorar tu voz IA

Consultado en GitHub el 15‑12‑2026 (estrellas y última actualización según la API de GitHub).
Los marcados con ⚠️ tienen algún dato que conviene comprobar antes de usarlos.

**Importante:** casi todos descargan sus modelos de Hugging Face, que **está bloqueado en
este entorno**. Para usarlos hay dos caminos: permitir `huggingface.co` en la red del entorno,
o ejecutarlos en tu ordenador (mejor con tarjeta gráfica NVIDIA) o en Google Colab.

## 1. Clonar tu voz al hablar

| Proyecto | ⭐ | Última act. | Licencia | Qué aporta | Encaje con tu proyecto |
|---|---|---|---|---|---|
| [bilibili/GPT-SoVITS](https://github.com/bilibili/GPT-SoVITS) | 64.6k | 11‑2026 | MIT | TTS que clona una voz con ~1 min de audio | ⚠️ Idiomas oficiales: chino, inglés, japonés, coreano, cantonés. Comprobar el español |
| [coqui-ai/TTS](https://github.com/coqui-ai/TTS) | 46.3k | 08‑2024 | MPL‑2.0 | Incluye XTTS v2: clona con ~6 s y habla español | Bueno, pero sin mantenimiento desde 2024 |
| [myshell-ai/OpenVoice](https://github.com/myshell-ai/OpenVoice) | 38.4k | 04‑2025 | MIT | Clonación instantánea del timbre; V2 habla español | Rápido de probar; menos parecido que entrenar |
| [fishaudio/fish-speech](https://github.com/fishaudio/fish-speech) | 34.2k | 12‑2026 | propia ⚠️ | TTS multilingüe de alta calidad con clonación | ⚠️ Revisar la licencia si quieres uso comercial |
| [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox) | 28.8k | 11‑2026 | MIT | TTS con clonación y control de emoción | ⚠️ Comprobar soporte de español en la versión actual |
| [QwenAudio/CosyVoice](https://github.com/QwenAudio/CosyVoice) | 24.8k | 12‑2026 | Apache‑2.0 | Generación de voz multilingüe con clonación | ⚠️ Comprobar español |
| [SWivid/F5-TTS](https://github.com/SWivid/F5-TTS) | 15.8k | 12‑2026 | MIT | Clonación de voz muy natural | Base en inglés y chino; para español hace falta un modelo ajustado por la comunidad |
| [yl4579/StyleTTS2](https://github.com/yl4579/StyleTTS2) | 6.4k | 08‑2024 | MIT | TTS muy expresivo | Sobre todo inglés |

## 2. Convertir tu voz, al hablar y al cantar (lo más útil para tu objetivo)

| Proyecto | ⭐ | Última act. | Licencia | Qué aporta | Encaje con tu proyecto |
|---|---|---|---|---|---|
| [RVC-Project/Retrieval-based-Voice-Conversion-WebUI](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI) | 39.7k | 08‑2026 | MIT | Entrena un modelo de tu voz con ≤10 min de audio; convierte voz hablada y cantada | ⭐ **Recomendado.** Es la versión potente de lo que hace ahora `tu_voz.py` |
| [IAHispano/Applio](https://github.com/IAHispano/Applio) | 4.2k | 12‑2026 | MIT | Interfaz sencilla basada en RVC, de un equipo hispano | ⭐ **Recomendado** si quieres hacerlo tú en tu ordenador |
| [yxlllc/DDSP-SVC](https://github.com/yxlllc/DDSP-SVC) | 2.7k | 11‑2026 | MIT | Conversión de voz cantada en tiempo real, ligera | Buena para el canto |
| [svc-develop-team/so-vits-svc](https://github.com/svc-develop-team/so-vits-svc) | 28.0k | 11‑2023 | AGPL‑3.0 | Conversión de voz cantada | Archivado: sin mantenimiento |
| [Plachtaa/seed-vc](https://github.com/Plachtaa/seed-vc) | 3.9k | 04‑2025 | GPL‑3.0 | Conversión sin entrenar (zero-shot), también para canto | Archivado, pero funciona |

## 3. Síntesis de canto (que cante una partitura)

| Proyecto | ⭐ | Última act. | Licencia | Qué aporta | Encaje con tu proyecto |
|---|---|---|---|---|---|
| [MoonInTheRiver/DiffSinger](https://github.com/MoonInTheRiver/DiffSinger) | 4.9k | 07‑2026 | ⚠️ | Canto a partir de partitura (difusión) | Base de muchos bancos de voz |
| [openutau/OpenUtau](https://github.com/openutau/OpenUtau) | 4.7k | 12‑2026 | MIT | Editor de canto gratuito (Win/Mac/Linux) que usa bancos DiffSinger | Para escribir melodías y crear tu propio banco de voz |
| [Soul-AILab/SoulX-Singer](https://github.com/Soul-AILab/SoulX-Singer) | 1.1k | 05‑2026 | Apache‑2.0 | Canto con la voz de otra persona a partir de una muestra (zero-shot) | Reciente; probar calidad en español |
| [nnsvs/nnsvs](https://github.com/nnsvs/nnsvs) | 0.8k | 10‑2023 | ⚠️ | Librería de investigación de síntesis de canto | Más académica |

## 4. Lo que ya usamos aquí (funcionan sin Hugging Face)

| Proyecto | ⭐ | Licencia | Uso actual |
|---|---|---|---|
| [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | 16.6k | Apache‑2.0 | Motor de voz (TTS) de este proyecto; sus modelos se descargan desde GitHub |
| [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | 6.6k | GPL‑3.0 | Es la voz base (Piper). **Permite entrenar una voz Piper propia** con tus grabaciones y usarla aquí sin conexión |
| [JeremyCCHsu/Python-Wrapper-for-World-Vocoder](https://github.com/JeremyCCHsu/Python-Wrapper-for-World-Vocoder) | 0.8k | MIT | `pyworld`: análisis y resíntesis de la voz (tono, timbre, aire) |

## Recomendación

1. **Graba `texto_lectura.md`.** Sirve para todo lo que viene después.
2. **Aquí:** reentreno `tu_voz.py` con tus grabaciones. Es la mejora inmediata y no necesita nada nuevo.
3. **Salto grande:** entrenar **RVC/Applio** con esos mismos 5–10 minutos. Convierte tanto el habla como el canto a tu voz, y se puede encadenar al cuerpo y a las partituras de este proyecto. Necesita Hugging Face permitido aquí o ejecutarse en tu ordenador.
4. **A medio plazo:** una **voz Piper propia** (piper1-gpl). Una vez entrenada, funciona aquí sin conexión y como voz base ya sería la tuya.
