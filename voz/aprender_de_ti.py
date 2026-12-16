"""
Aprender de una grabación tuya (Fase 2, versión mínima).

1. Perfil de voz: tono medio, rango, brillo  -> perfil_usuario.json
2. Transferencia de prosodia: la voz sintética dice la misma frase
   con TU ritmo y TU entonación (alineación DTW sílaba a sílaba).

La grabación original no se guarda en el repositorio; solo los números del
perfil y los audios generados con la voz sintética.

Uso: python3 -I aprender_de_ti.py <grabacion.wav> "<texto>" <dir_modelo> <carpeta_salida>
"""
import sys, json
import numpy as np
import soundfile as sf
import pyworld as pw
import librosa
import sherpa_onnx

REC, TEXTO, MODEL_DIR, OUTDIR = sys.argv[1], sys.argv[2], sys.argv[3].rstrip("/") + "/", sys.argv[4].rstrip("/")
NAME = "es_MX-claude-high"
FP = 5.0  # ms por frame WORLD


def world(x, sr):
    f0, t = pw.harvest(x, sr, frame_period=FP, f0_floor=60, f0_ceil=500)
    return f0, pw.cheaptrick(x, f0, t, sr), pw.d4c(x, f0, t, sr)


def recortar(x, sr, top_db=35):
    _, (a, b) = librosa.effects.trim(x, top_db=top_db)
    return x[max(0, a - int(0.03 * sr)): b + int(0.05 * sr)]


# --- 1. tu grabación ---------------------------------------------------------
yo, sr_rec = sf.read(REC)
yo = (yo.mean(1) if yo.ndim > 1 else yo).astype(np.float64)

# --- 2. la voz sintética dice lo mismo --------------------------------------
cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    vits=sherpa_onnx.OfflineTtsVitsModelConfig(
        model=MODEL_DIR + NAME + ".onnx", tokens=MODEL_DIR + "tokens.txt",
        data_dir=MODEL_DIR + "espeak-ng-data"), num_threads=4))
tts = sherpa_onnx.OfflineTts(cfg)
sr = tts.sample_rate
if sr_rec != sr:
    yo = librosa.resample(yo, orig_sr=sr_rec, target_sr=sr)
yo = recortar(yo, sr)
sint = recortar(np.array(tts.generate(TEXTO, sid=0, speed=1.0).samples, np.float64), sr)

f0_yo, sp_yo, ap_yo = world(yo, sr)
f0_s, sp_s, ap_s = world(sint, sr)
v_yo, v_s = f0_yo > 0, f0_s > 0

# --- perfil ------------------------------------------------------------------
freqs = np.linspace(0, sr / 2, sp_yo.shape[1])
def brillo(sp, v):
    m = sp[v].mean(0); return float((freqs * m).sum() / m.sum())
st_yo = 12 * np.log2(f0_yo[v_yo] / np.median(f0_yo[v_yo]))
perfil = dict(
    f0_mediana_hz=round(float(np.median(f0_yo[v_yo])), 1),
    rango_semitonos=round(float(np.percentile(st_yo, 95) - np.percentile(st_yo, 5)), 1),
    brillo_hz=round(brillo(sp_yo, v_yo)),
    velocidad_rel=round(len(sint) / len(yo), 2),  # >1: hablas más rápido que la voz base
    f0_sintetica_hz=round(float(np.median(f0_s[v_s])), 1),
    brillo_sintetica_hz=round(brillo(sp_s, v_s)),
)
perfil["ajuste_tono_semitonos"] = round(12 * np.log2(perfil["f0_mediana_hz"] / perfil["f0_sintetica_hz"]), 2)
perfil["ajuste_rango"] = round(perfil["rango_semitonos"] / float(
    np.percentile(12 * np.log2(f0_s[v_s] / np.median(f0_s[v_s])), 95)
    - np.percentile(12 * np.log2(f0_s[v_s] / np.median(f0_s[v_s])), 5)), 2)
json.dump(perfil, open(f"{OUTDIR}/perfil_usuario.json", "w"), indent=2, ensure_ascii=False)
print(json.dumps(perfil, indent=2, ensure_ascii=False))

# --- 3. alineación: qué frame sintético corresponde a cada frame tuyo --------
hop = int(sr * FP / 1000)
def feats(x):
    m = librosa.feature.mfcc(y=x.astype(np.float32), sr=sr, n_mfcc=20, hop_length=hop, n_fft=1024)
    m = m - m.mean(1, keepdims=True)
    return m / (m.std(1, keepdims=True) + 1e-6)
F_yo, F_s = feats(yo), feats(sint)
_, wp = librosa.sequence.dtw(X=F_yo, Y=F_s, metric="cosine")
wp = wp[::-1]
N_yo = len(f0_yo)
mapa = np.zeros(N_yo, int)  # para cada frame tuyo, frame sintético
for i, j in wp:
    if i < N_yo:
        mapa[i] = min(j, len(f0_s) - 1)
mapa = np.maximum.accumulate(mapa)

# timbre sintético, colocado en tu tiempo
sp_n = sp_s[mapa]; ap_n = ap_s[mapa]; v_n = v_s[mapa]

# tu melodía: tus f0, rellenando huecos donde la sintética sí suena
def rellenar(f0):
    f = f0.copy(); idx = np.where(f > 0)[0]
    return np.interp(np.arange(len(f)), idx, f[idx])
f0_tuyo = rellenar(f0_yo)
f0_n = np.where(v_n, f0_tuyo, 0.0)

def sintetizar(f0, sp, ap):
    return pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp),
                         np.ascontiguousarray(ap), sr, FP)

def norm(y):
    return (y / (np.abs(y).max() * 1.1)).astype(np.float32)

pausa = np.zeros(int(sr * 0.6), np.float32)
base = norm(sint)
con_tu_prosodia = norm(sintetizar(f0_n, sp_n, ap_n))

# variante: además, acercar el brillo del timbre al tuyo
tilt = np.log(sp_yo[v_yo].mean(0) + 1e-12) - np.log(sp_s[v_s].mean(0) + 1e-12)
tilt = np.convolve(tilt, np.ones(41) / 41, "same")          # solo la forma global, no tus formantes
tilt = np.clip(tilt - tilt[:50].mean(), -np.log(10) * 1.2, np.log(10) * 1.2)
con_tu_brillo = norm(sintetizar(f0_n, sp_n * np.exp(tilt)[None, :], ap_n))

sf.write(f"{OUTDIR}/paloma_comparacion.wav",
         np.concatenate([base, pausa, con_tu_prosodia, pausa, con_tu_brillo]), sr)
print("duraciones: base %.2fs, tuya %.2fs" % (len(sint) / sr, len(yo) / sr))
