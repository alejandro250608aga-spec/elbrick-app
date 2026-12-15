"""
Transcribe una grabación larga con marcas de tiempo (VAD + Whisper, sin conexión,
modelos de sherpa-onnx descargados de GitHub) y la reparte en párrafos del
texto de lectura buscando cada párrafo por su texto.

Uso: python3 -I transcribir.py <grabacion> <texto_lectura.md> <carpeta_salida>
Variables: VOZ_ASR (carpeta sherpa-onnx-whisper-base), VOZ_VAD (silero_vad.onnx)
Salida: transcripcion.json, segmentos.json y 01.wav, 02.wav...
"""
import sys, os, json, re, unicodedata
from difflib import SequenceMatcher
import numpy as np
import soundfile as sf
import sherpa_onnx

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
import tu_voz  # noqa: E402

REC, MD, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ASR = os.environ["VOZ_ASR"].rstrip("/") + "/"
VAD = os.environ["VOZ_VAD"]
os.makedirs(OUT, exist_ok=True)
SR16 = 16000

cache = os.path.join(OUT, "transcripcion.json")
if os.path.exists(cache):
    import librosa  # noqa: E402
    x22 = tu_voz.cargar_wav(REC)
    frases = json.load(open(cache))
else:
    # --- audio a 16 kHz para el reconocimiento -----------------------------------
    import librosa  # noqa: E402
    x22 = tu_voz.cargar_wav(REC)
    x16 = librosa.resample(x22, orig_sr=tu_voz.SR, target_sr=SR16).astype(np.float32)

    rec = sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=ASR + "base-encoder.int8.onnx", decoder=ASR + "base-decoder.int8.onnx",
        tokens=ASR + "base-tokens.txt", language="es", task="transcribe", num_threads=4)

    cfg = sherpa_onnx.VadModelConfig()
    cfg.silero_vad.model = VAD
    cfg.silero_vad.min_silence_duration = 0.35
    cfg.silero_vad.min_speech_duration = 0.25
    cfg.silero_vad.max_speech_duration = 20
    cfg.sample_rate = SR16
    vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=600)

    trozos = []
    W = cfg.silero_vad.window_size
    for i in range(0, len(x16), W):
        vad.accept_waveform(x16[i:i + W])
        while not vad.empty():
            trozos.append((vad.front.start, np.array(vad.front.samples, np.float32))); vad.pop()
    vad.flush()
    while not vad.empty():
        trozos.append((vad.front.start, np.array(vad.front.samples, np.float32))); vad.pop()

    frases = []
    for start, s in trozos:
        st = rec.create_stream(); st.accept_waveform(SR16, s); rec.decode_stream(st)
        frases.append(dict(ini=round(start / SR16, 2), fin=round((start + len(s)) / SR16, 2),
                           texto=st.result.text.strip()))
        print(f"{frases[-1]['ini']:7.1f}-{frases[-1]['fin']:7.1f}  {frases[-1]['texto']}")
    json.dump(frases, open(os.path.join(OUT, "transcripcion.json"), "w"), indent=1, ensure_ascii=False)



# --- alineación palabra a palabra ------------------------------------------
def norm(t):
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9ñ ]", " ", t).split()


# palabras oídas con su instante (interpolado dentro de cada frase)
oidas, tiempos = [], []
for f in frases:
    w = norm(f["texto"])
    for k, palabra in enumerate(w):
        oidas.append(palabra)
        tiempos.append(f["ini"] + (f["fin"] - f["ini"]) * (k + 0.5) / max(1, len(w)))

textos = tu_voz.textos_lectura(MD)
claves = sorted(textos)
esperadas, dueño = [], []
for k in claves:
    for palabra in norm(textos[k]):
        esperadas.append(palabra); dueño.append(k)

sm = SequenceMatcher(None, esperadas, oidas, autojunk=False)
mapa = {}                       # índice palabra esperada -> índice palabra oída
for a, b, n in sm.get_matching_blocks():
    for d in range(n):
        mapa[a + d] = b + d
print(f"palabras del texto reconocidas: {len(mapa)}/{len(esperadas)} ({100 * len(mapa) / len(esperadas):.0f}%)")

# silencios para ajustar los cortes
import librosa  # noqa: E402
HOP = int(tu_voz.SR * 0.02)
e = librosa.feature.rms(y=x22.astype(np.float32), hop_length=HOP, frame_length=1024)[0]
db = 20 * np.log10(e + 1e-9)
silencio = db < np.percentile(db, 25) + 6


def a_pausa(t, rango=1.2):
    f = int(t * tu_voz.SR / HOP); w = int(rango * tu_voz.SR / HOP)
    a, b = max(0, f - w), min(len(silencio), f + w)
    mejor, ml, i = f, 0, a
    while i < b:
        if silencio[i]:
            j = i
            while j < b and silencio[j]:
                j += 1
            if j - i > ml:
                ml, mejor = j - i, (i + j) // 2
            i = j
        else:
            i += 1
    return mejor * HOP / tu_voz.SR


segmentos = []
for k in claves:
    idx = [i for i, d in enumerate(dueño) if d == k]
    vistos = [mapa[i] for i in idx if i in mapa]
    cobertura = len(vistos) / len(idx)
    if cobertura < 0.3:
        print(f"{k}: NO ENCONTRADO (solo {100 * cobertura:.0f}% de sus palabras)"); continue
    # inicio/fin: primeras/últimas palabras reconocidas, extrapolando las que faltan (~0.35 s/palabra)
    pri, ult = min(i for i in idx if i in mapa), max(i for i in idx if i in mapa)
    t_ini = tiempos[mapa[pri]] - 0.35 * (pri - idx[0]) - 0.3
    t_fin = tiempos[mapa[ult]] + 0.35 * (idx[-1] - ult) + 0.3
    ini, fin = a_pausa(max(0, t_ini)), a_pausa(t_fin)
    seg = x22[int(ini * tu_voz.SR): int(fin * tu_voz.SR)]
    sf.write(os.path.join(OUT, f"{k}.wav"), seg.astype(np.float32), tu_voz.SR)
    oido = " ".join(oidas[mapa[pri]: mapa[ult] + 1])
    segmentos.append(dict(parrafo=k, ini=round(ini, 1), fin=round(fin, 1),
                          palabras_reconocidas=round(cobertura, 2)))
    print(f"{k}: {ini:6.1f}-{fin:6.1f}s  palabras reconocidas {100 * cobertura:3.0f}%  «{oido[:40]} … {oido[-30:]}»")
json.dump(segmentos, open(os.path.join(OUT, "segmentos.json"), "w"), indent=1, ensure_ascii=False)
