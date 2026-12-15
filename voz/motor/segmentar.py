"""
Corta una grabación única (todo el texto de lectura seguido) en un archivo
por párrafo: 01.wav, 02.wav, ...

1. El TTS lee los párrafos (sabemos dónde empieza y acaba cada uno).
2. DTW grueso entre tu grabación y la lectura del TTS (MFCC normalizados,
   resolución de 50 ms) -> dónde caen en tu grabación los límites de párrafo.
3. Cada límite se ajusta a la pausa más larga cercana (±2,5 s).
4. Informe: duración de cada párrafo frente a la esperada (detecta saltos).

Uso: python3 -I segmentar.py <grabacion> <texto_lectura.md> <carpeta_salida> [primero] [ultimo]
"""
import sys, os, json
import numpy as np
import soundfile as sf
import librosa

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
import tu_voz  # noqa: E402

REC, MD, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
P0 = int(sys.argv[4]) if len(sys.argv) > 4 else 1
P1 = int(sys.argv[5]) if len(sys.argv) > 5 else 24
TTS_DIR = os.environ.get("VOZ_TTS")
SR = tu_voz.SR
HOP = int(SR * 0.05)
os.makedirs(OUT, exist_ok=True)

textos = tu_voz.textos_lectura(MD)
claves = [f"{k:02d}" for k in range(P0, P1 + 1) if f"{k:02d}" in textos]

x = tu_voz.cargar_wav(REC)
# --- lectura de referencia del TTS, con límites conocidos ---------------------
ref, limites = [], [0]
for k in claves:
    y = tu_voz.recortar(tu_voz.tts(TTS_DIR, textos[k]))
    ref.append(y); ref.append(np.zeros(int(SR * 0.6)))
    limites.append(limites[-1] + len(y) + int(SR * 0.6))
ref = np.concatenate(ref)


def feats(s):
    m = librosa.feature.mfcc(y=s.astype(np.float32), sr=SR, n_mfcc=20, hop_length=HOP, n_fft=2048)
    m = m[1:]                                   # sin energía
    m = (m - m.mean(1, keepdims=True)) / (m.std(1, keepdims=True) + 1e-6)
    e = librosa.feature.rms(y=s.astype(np.float32), hop_length=HOP, frame_length=2048)[0]
    e = 20 * np.log10(e + 1e-6); e = (e - e.mean()) / (e.std() + 1e-6)
    return np.vstack([m, 2.0 * e])           # la energía marca bien las pausas


Fx, Fr = feats(x), feats(ref)
print(f"tu grabación {len(x) / SR:.1f}s · lectura TTS {len(ref) / SR:.1f}s · DTW {Fx.shape[1]}x{Fr.shape[1]}")
_, wp = librosa.sequence.dtw(X=Fr, Y=Fx, metric="euclidean")
wp = wp[::-1]
ref_a_rec = np.zeros(Fr.shape[1], int)
for i, j in wp:
    ref_a_rec[i] = j

# pausas de tu grabación (energía baja sostenida)
e = librosa.feature.rms(y=x.astype(np.float32), hop_length=HOP, frame_length=2048)[0]
db = 20 * np.log10(e + 1e-9)
silencio = db < np.percentile(db, 20) + 8


def ajustar(f):
    """Centro de la pausa más larga en ±2,5 s del punto estimado."""
    w = int(2.5 / 0.05)
    a, b = max(0, f - w), min(len(silencio), f + w)
    mejor, mejor_len, i = f, 0, a
    while i < b:
        if silencio[i]:
            j = i
            while j < b and silencio[j]:
                j += 1
            if j - i > mejor_len:
                mejor_len, mejor = j - i, (i + j) // 2
            i = j
        else:
            i += 1
    return mejor


cortes = [ajustar(ref_a_rec[min(l // HOP, len(ref_a_rec) - 1)]) for l in limites]
cortes[0] = 0
cortes[-1] = len(e)
informe = []
for n, k in enumerate(claves):
    a, b = cortes[n] * HOP, cortes[n + 1] * HOP
    seg = x[a:b]
    sf.write(os.path.join(OUT, f"{k}.wav"), seg.astype(np.float32), SR)
    esperada = len(ref[limites[n]:limites[n + 1]]) / SR
    real = len(seg) / SR
    informe.append(dict(parrafo=k, inicio_s=round(a / SR, 1), fin_s=round(b / SR, 1),
                        duracion_s=round(real, 1), esperada_tts_s=round(esperada, 1),
                        ratio=round(real / esperada, 2)))
    aviso = "  <- revisar" if not 0.7 < real / esperada < 1.8 else ""
    print(f"{k}: {a / SR:6.1f}–{b / SR:6.1f}s  ({real:5.1f}s, TTS {esperada:5.1f}s, x{real / esperada:.2f}){aviso}")
json.dump(informe, open(os.path.join(OUT, "segmentos.json"), "w"), indent=2)
