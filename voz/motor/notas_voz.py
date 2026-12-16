"""
Prepara notas de voz (WhatsApp, conversaciones...) para entrenar tu voz.

Para cada audio:
  1. Lo corta en tramos de habla (VAD).
  2. Compara cada tramo con la huella de TU voz (media de tus párrafos de lectura).
  3. Transcribe cada tramo (Whisper, sin conexión).
  4. Añade los tramos a <carpeta_salida>/segmentos.json (acumulativo):
     usar=True solo si dura >=1,5 s, tiene >=3 palabras y se parece a tu voz.

Uso: python3 -I notas_voz.py <carpeta_salida> <audio1> [audio2 ...]
Variables: VOZ_MODELOS (carpeta con spk.onnx, silero_vad.onnx, sherpa-onnx-whisper-base/),
           VOZ_PARRAFOS (carpeta con tus párrafos de lectura 01.wav...)
"""
import sys, os, json, subprocess
import numpy as np
import soundfile as sf
import librosa
import sherpa_onnx

UMBRAL = 0.30   # parecido mínimo con tu voz (tus notas de WhatsApp dan 0,32–0,56; otra persona suele dar <0,25)
OUT = sys.argv[1]
AUDIOS = sys.argv[2:]
M = os.environ["VOZ_MODELOS"].rstrip("/") + "/"
PARRAFOS = os.environ["VOZ_PARRAFOS"]
os.makedirs(OUT, exist_ok=True)
indice = os.path.join(OUT, "segmentos.json")
todos = json.load(open(indice)) if os.path.exists(indice) else []

ex = sherpa_onnx.SpeakerEmbeddingExtractor(
    sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + "spk.onnx", num_threads=2))


def emb(x16):
    s = ex.create_stream(); s.accept_waveform(16000, x16); s.input_finished()
    e = np.array(ex.compute(s)); return e / np.linalg.norm(e)


def a16(x22):
    return librosa.resample(x22.astype(np.float32), orig_sr=22050, target_sr=16000)


refs = [emb(a16(sf.read(os.path.join(PARRAFOS, f"{k:02d}.wav"))[0])) for k in range(1, 24, 3)]
R = np.mean(refs, 0); R /= np.linalg.norm(R)

W = M + "sherpa-onnx-whisper-base/"
rec = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=W + "base-encoder.int8.onnx", decoder=W + "base-decoder.int8.onnx",
    tokens=W + "base-tokens.txt", language="es", task="transcribe", num_threads=2)
cfg = sherpa_onnx.VadModelConfig()
cfg.silero_vad.model = M + "silero_vad.onnx"
cfg.silero_vad.min_silence_duration = 0.4
cfg.silero_vad.max_speech_duration = 15
cfg.sample_rate = 16000

for ruta in AUDIOS:
    base = os.path.splitext(os.path.basename(ruta))[0][-19:].replace("-", "")
    wav = os.path.join(OUT, base + ".wav")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", ruta, "-ac", "1", "-ar", "22050", wav], check=True)
    x22 = sf.read(wav)[0]; x16 = a16(x22)
    vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=600)
    segs, w = [], cfg.silero_vad.window_size
    for i in range(0, len(x16), w):
        vad.accept_waveform(x16[i:i + w])
        while not vad.empty():
            segs.append((vad.front.start, np.array(vad.front.samples, np.float32))); vad.pop()
    vad.flush()
    while not vad.empty():
        segs.append((vad.front.start, np.array(vad.front.samples, np.float32))); vad.pop()
    print(f"{base}: {len(x22) / 22050:.1f}s, parecido global {emb(x16) @ R:.2f}")
    for n, (st, s) in enumerate(segs):
        dur = len(s) / 16000
        sim = float(emb(s) @ R) if dur >= 0.8 else float("nan")
        r = rec.create_stream(); r.accept_waveform(16000, s); rec.decode_stream(r)
        texto = r.result.text.strip()
        nombre = f"{base}_{n:02d}"
        i0, i1 = int(st / 16000 * 22050), int((st + len(s)) / 16000 * 22050)
        sf.write(os.path.join(OUT, nombre + ".wav"), x22[i0:i1].astype(np.float32), 22050)
        usar = bool(dur >= 1.5 and len(texto.split()) >= 3 and sim == sim and sim >= UMBRAL)
        todos = [t for t in todos if t["seg"] != nombre] + [dict(
            seg=nombre, audio=base, ini=round(st / 16000, 1), dur=round(dur, 1),
            parecido=round(sim, 2), texto=texto, usar=usar)]
        print(f"   {nombre} +{dur:4.1f}s  parecido {sim:.2f}  {'USAR' if usar else 'descartar'}")
json.dump(todos, open(indice, "w"), ensure_ascii=False, indent=1)
u = [t for t in todos if t["usar"]]
print(f"total para entrenar: {len(u)} tramos, {sum(t['dur'] for t in u):.1f}s")
