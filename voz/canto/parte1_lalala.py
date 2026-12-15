"""
Parte 1 · Prueba: "la-la-la" en las notas correctas.

1. Genera una melodía original de 8 compases en el registro del usuario.
2. Guarda la partitura en texto (partituras/lalala.txt) y la vuelve a leer.
3. La voz canta "la" en cada nota: sílaba "la" del TTS, analizada con WORLD,
   con la vocal estirada a la duración de la nota y el tono fijado en la nota.
   (Plano a propósito: la afinación humana es la Parte 3.)
4. Mide la afinación nota a nota en cents y la guarda en un informe.
5. Guarda también la partitura de "Paloma, palomino..." (silabeo + tónicas).

Uso: python3 -I parte1_lalala.py <dir_modelo>
"""
import sys, os, json
import numpy as np
import soundfile as sf
import pyworld as pw
import sherpa_onnx

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from partitura import (Partitura, Nota, generar_melodia, silabear_texto, midi_a_hz,
                       midi_a_nota, hz_a_midi)

MODEL_DIR = sys.argv[1].rstrip("/") + "/"
NAME = "es_MX-claude-high"
FP = 5.0
os.makedirs(f"{AQUI}/partituras", exist_ok=True)
os.makedirs(f"{AQUI}/audio", exist_ok=True)

perfil = json.load(open(f"{AQUI}/../perfil_usuario.json"))
CENTRO = perfil["f0_mediana_hz"]

# --- 1-2. partituras ---------------------------------------------------------
la = [("la", (i % 4) == 0, True, "" if (i + 1) % 8 else ".") for i in range(16)]
p = generar_melodia(la, centro_hz=CENTRO, modo="menor", seed=3, tempo=84)
p.titulo = "La-la-la de prueba (melodía original)"
p.guardar(f"{AQUI}/partituras/lalala.txt")
p = Partitura.cargar(f"{AQUI}/partituras/lalala.txt")      # comprobar ida y vuelta

texto = "Paloma, palomino, va, viene y se vino."
sil = silabear_texto(texto)
pp = generar_melodia(sil, centro_hz=CENTRO, modo="menor", seed=7, tempo=84)
pp.titulo = texto
pp.guardar(f"{AQUI}/partituras/paloma.txt")

# --- 3. cantar ---------------------------------------------------------------
cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    vits=sherpa_onnx.OfflineTtsVitsModelConfig(
        model=MODEL_DIR + NAME + ".onnx", tokens=MODEL_DIR + "tokens.txt",
        data_dir=MODEL_DIR + "espeak-ng-data"), num_threads=4))
tts = sherpa_onnx.OfflineTts(cfg)
sr = tts.sample_rate

x = np.array(tts.generate("la.", sid=0, speed=0.8).samples, np.float64)
f0, t = pw.harvest(x, sr, frame_period=FP)
sp = pw.cheaptrick(x, f0, t, sr)
ap = pw.d4c(x, f0, t, sr)
if os.environ.get("VOZ_MODELO"):          # cantar con tu voz IA
    sys.path.insert(0, os.path.join(AQUI, ".."))
    from tu_voz import Modelo
    sp2 = Modelo.cargar(os.environ["VOZ_MODELO"]).convertir_sp(sp)
    sp = sp2 * (sp.sum(1, keepdims=True) / (sp2.sum(1, keepdims=True) + 1e-12))
energia = np.log(sp.sum(1) + 1e-12)
son = np.where(f0 > 0)[0]
e_son = energia[son]
umbral = e_son.max() - 1.2
pico = son[np.argmax(e_son)]
# consonante "l": frames sonoros antes de que la energía llegue a la vocal
ini = son[0]
vocal_ini = next(i for i in range(ini, pico + 1) if energia[i] >= umbral)
vocal_fin = max(i for i in son if energia[i] >= umbral)
cons_idx = np.arange(max(ini, vocal_ini - 14), vocal_ini)       # ~70 ms de "l"
vocal_idx = np.arange(vocal_ini, vocal_fin + 1)
estable = vocal_idx[len(vocal_idx) // 4: 3 * len(vocal_idx) // 4]  # zona central de la "a"
print(f"plantilla 'la': consonante {len(cons_idx) * FP:.0f} ms, vocal {len(vocal_idx) * FP:.0f} ms")

frames_f0, frames_sp, frames_ap = [], [], []
marcas = []  # (frame_ini, frame_fin, midi) para medir
DIN = {"p": 0.55, "mp": 0.7, "mf": 0.85, "f": 1.0}
fps = 1000 / FP
for ini_s, dur_s, n in p.tiempos():
    total = int(round(dur_s * fps))
    if n.silencio:
        frames_f0.append(np.zeros(total)); frames_sp.append(np.repeat(sp[:1] * 1e-6, total, 0))
        frames_ap.append(np.ones((total, sp.shape[1]))); continue
    nota_hz = midi_a_hz(n.midi)
    # consonante + vocal estirada + cola corta (la nota se suelta un poco antes)
    n_cons = len(cons_idx)
    n_cola = min(12, total // 6)
    n_voc = max(4, total - n_cons - n_cola)
    sel = np.concatenate([cons_idx,
                          estable[np.linspace(0, len(estable) - 1, n_voc).astype(int)]])
    g = DIN.get(n.dinamica, 0.85) ** 2
    s = sp[sel] * g
    # cola: la energía cae
    cola = np.repeat(sp[estable[-1:]] * g, n_cola, 0) * np.linspace(1, 0.02, n_cola)[:, None] ** 2
    f = np.full(len(sel) + n_cola, nota_hz)
    a = np.concatenate([ap[sel], np.repeat(ap[estable[-1:]], n_cola, 0)])
    frames_f0.append(f); frames_sp.append(np.concatenate([s, cola])); frames_ap.append(a)
    base = sum(len(z) for z in frames_f0[:-1])
    marcas.append((base + n_cons, base + n_cons + n_voc, n.midi, n.silaba))

F0 = np.concatenate(frames_f0); SP = np.concatenate(frames_sp); AP = np.concatenate(frames_ap)
voz = pw.synthesize(np.ascontiguousarray(F0), np.ascontiguousarray(SP),
                    np.ascontiguousarray(AP), sr, FP)
voz = voz / (np.abs(voz).max() * 1.1)

# guía de referencia: tono de "piano" muy simple en las mismas notas
guia = np.zeros(len(voz))
for ini_s, dur_s, n in p.tiempos():
    if n.silencio:
        continue
    i0 = int(ini_s * sr); L = min(int(dur_s * sr), len(guia) - i0)
    tt = np.arange(L) / sr; f = midi_a_hz(n.midi)
    tono = sum(np.sin(2 * np.pi * f * h * tt) / h ** 1.5 for h in (1, 2, 3, 4))
    guia[i0:i0 + L] += tono * np.exp(-tt * 2.5) * 0.25

pausa = np.zeros(int(sr * 0.8))
salida = np.concatenate([guia / np.abs(guia).max() * 0.8, pausa, voz, pausa,
                         voz * 0.85 + guia / np.abs(guia).max() * 0.25])
sf.write(os.environ.get("SALIDA", f"{AQUI}/audio/parte1_lalala.wav"), salida.astype(np.float32), sr)

# --- 4. medir afinación -----------------------------------------------------
f0m, tm = pw.harvest(voz, sr, frame_period=FP)
filas = []
for a0, a1, midi, s in marcas:
    seg = f0m[a0 + (a1 - a0) // 4: a1 - (a1 - a0) // 4]
    seg = seg[seg > 0]
    if len(seg) == 0:
        filas.append((midi_a_nota(midi), midi_a_hz(midi), None, None)); continue
    med = float(np.median(seg))
    cents = 100 * (hz_a_midi(med) - midi)
    filas.append((midi_a_nota(midi), midi_a_hz(midi), med, cents))

L = ["# Parte 1 · Informe de afinación", "",
     f"Registro de referencia (tu voz hablada): {CENTRO} Hz", f"Tonalidad: {p.tonalidad}, tempo {p.tempo:g}", "",
     "| # | Nota | Objetivo (Hz) | Cantado (Hz) | Desvío (cents) |", "|---|---|---|---|---|"]
for k, (nm, obj, med, c) in enumerate(filas, 1):
    L.append(f"| {k} | {nm} | {obj:.1f} | {'—' if med is None else f'{med:.1f}'} | {'—' if c is None else f'{c:+.1f}'} |")
cs = np.array([abs(c) for *_, c in filas if c is not None])
L += ["", f"Desvío medio: {cs.mean():.1f} cents · máximo: {cs.max():.1f} cents",
      "(Un cantante entrenado suele estar en 10–25 cents; por debajo de 5 suena a máquina.",
      " La Parte 3 añadirá a propósito imperfección humana.)"]
open(f"{AQUI}/partituras/informe_parte1.md", "w").write("\n".join(L) + "\n")
print("\n".join(L[-3:]))
print("notas usadas:", sorted({nm for nm, *_ in filas}))
