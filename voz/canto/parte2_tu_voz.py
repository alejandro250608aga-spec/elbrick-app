"""
Parte 2 con TU voz: de hablar a cantar.

Canta la partitura partituras/paloma.txt con sílabas recortadas de tu grabación
("Paloma, palomino, va, viene y se vino"):
- Las CONSONANTES mantienen su duración natural (no se estiran).
- Las VOCALES se alargan hasta llenar la nota: entrada natural (con la huella
  de la consonante) -> zona estable sostenida -> salida natural.
- Las consonantes se ADELANTAN: ocupan el final de la nota anterior, de modo
  que la vocal empieza exactamente en el pulso (como hace un cantante).
- Diptongos (vie): la "i" se desliza rápido y se sostiene la "e".
- Se igualan los niveles entre sílabas.

La grabación y el audio resultante no se guardan en el repositorio.

Uso: python3 -I parte2_tu_voz.py <grabacion.wav> <salida.wav>
"""
import sys, os
import numpy as np
import soundfile as sf
import pyworld as pw
import librosa

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from partitura import Partitura, midi_a_hz, hz_a_midi, midi_a_nota

REC, OUT = sys.argv[1], sys.argv[2]
FP = 5.0
fps = 1000 / FP
rng = np.random.default_rng(2)

# ---------------------------------------------------------------------------
# Mapa de sílabas de la grabación (ms). Obtenido con el análisis de formantes:
# "a": F1 alto ~600; "o": F1 ~500, F2 ~1100; "i": F1 ~300, F2 ~2000;
# "e": F1 ~450, F2 ~1800; "l": F1 ~390; nasales/fricativas: caídas de energía.
#   consonante: (ini, fin, tipo)  tipo: "sonora" | "sorda" | "oclusiva"
#   vocal: (ini, fin)   sostener: (ini, fin)  -> zona estable que se alarga
# ---------------------------------------------------------------------------
SILABAS = {
    "pa1": dict(cons=(None, None, "oclusiva"), vocal=(700, 785), sost=(715, 775)),
    "lo1": dict(cons=(795, 845, "sonora"), vocal=(850, 975), sost=(870, 960)),
    "ma":  dict(cons=(985, 1040, "sonora"), vocal=(1045, 1165), sost=(1060, 1150)),
    "pa2": dict(cons=(None, None, "oclusiva"), vocal=(1280, 1385), sost=(1290, 1375)),
    "lo2": dict(cons=(1390, 1415, "sonora"), vocal=(1420, 1555), sost=(1430, 1530)),
    "mi":  dict(cons=(1560, 1600, "sonora"), vocal=(1605, 1775), sost=(1640, 1730)),
    "no":  dict(cons=(1780, 1805, "sonora"), vocal=(1810, 1965), sost=(1830, 1940)),
    "va":  dict(cons=(1970, 2055, "sonora"), vocal=(2060, 2205), sost=(2080, 2195)),
    "vie": dict(cons=(2205, 2240, "sonora"), vocal=(2240, 2455), sost=(2380, 2445)),
    "ne":  dict(cons=(2470, 2525, "sonora"), vocal=(2530, 2650), sost=(2545, 2640)),
    "y":   dict(cons=(None, None, None), vocal=(2670, 2750), sost=(2685, 2735)),
    "se":  dict(cons=(2780, 2885, "sorda"), vocal=(2890, 3030), sost=(2900, 3020)),
    # "vino" apenas se oye en la grabación: se reutilizan tu "vi" de "viene"
    # y tu "no" de "palomino"
    "vi":  dict(cons=(2205, 2240, "sonora"), vocal=(2240, 2350), sost=(2260, 2340)),
    "no2": dict(cons=(1780, 1805, "sonora"), vocal=(1810, 1965), sost=(1830, 1940)),
}
# orden de las sílabas de la partitura -> clave del mapa
ORDEN = ["pa1", "lo1", "ma", "pa2", "lo2", "mi", "no", "va", "vie", "ne", "y", "se", "vi", "no2"]

# ---------------------------------------------------------------------------
x, sr = sf.read(REC)
x = (x.mean(1) if x.ndim > 1 else x).astype(np.float64)
if sr != 22050:
    x = librosa.resample(x, orig_sr=sr, target_sr=22050); sr = 22050
f0, t = pw.harvest(x, sr, frame_period=FP, f0_floor=60, f0_ceil=400)
sp = pw.cheaptrick(x, f0, t, sr)
ap = pw.d4c(x, f0, t, sr)
logsp = np.log(sp + 1e-12)
NB = sp.shape[1]
fr = lambda ms: int(round(ms / FP))

# referencia de nivel y de "limpieza" de voz: tu "a" de "va" (la más estable)
ref = np.arange(fr(2080), fr(2195))
nivel_ref = logsp[ref].mean()
ap_tope = np.clip(ap[ref].mean(0) * 1.6, 0.05, 1.0)


def sostener(idx, n):
    """n frames de la zona estable, recorriéndola adelante y atrás."""
    out, k, paso = [], int(rng.integers(0, len(idx))), 1
    for _ in range(n):
        out.append(idx[k])
        if not 0 <= k + paso < len(idx):
            paso = -paso
        k += paso
    return np.array(out, int)


def piezas(clave):
    s = SILABAS[clave]
    c0, c1, tipo = s["cons"]
    v0, v1 = fr(s["vocal"][0]), fr(s["vocal"][1])
    s0, s1 = fr(s["sost"][0]), fr(s["sost"][1])
    vocal_idx = np.arange(v0, v1 + 1)
    g = nivel_ref - logsp[np.arange(s0, s1 + 1)].mean()       # igualar nivel
    cons = None
    if tipo in ("sonora", "sorda"):
        ci = np.arange(fr(c0), fr(c1))
        cons = dict(idx=ci, tipo=tipo)
    elif tipo == "oclusiva":
        cons = dict(idx=None, tipo="oclusiva")
    return dict(cons=cons, entrada=np.arange(v0, s0), sost=np.arange(s0, s1 + 1),
                salida=np.arange(s1 + 1, v1 + 1), g=g)


partitura = Partitura.cargar(f"{AQUI}/partituras/paloma.txt")
notas = [(i, d, n) for (i, d, n) in partitura.tiempos()]
cantadas = [z for z in notas if not z[2].silencio]
assert len(cantadas) == len(ORDEN), (len(cantadas), len(ORDEN))

ENTRADA = int(0.6 * fps)            # silencio inicial para que quepa la 1ª consonante
total = ENTRADA + int(round(sum(d for _, d, _ in notas) * fps)) + int(0.8 * fps)
F0 = np.zeros(total)
SP = np.full((total, NB), np.log(1e-9))
AP = np.ones((total, NB))
DIN = {"p": 0.55, "mp": 0.7, "mf": 0.85, "f": 1.0}
marcas = []

k = 0
for ini_s, dur_s, n in notas:
    if n.silencio:
        continue
    pz = piezas(ORDEN[k]); k += 1
    hz = midi_a_hz(n.midi)
    gdin = np.log(DIN.get(n.dinamica, 0.85) ** 2)
    on = ENTRADA + int(round(ini_s * fps))          # pulso: aquí empieza la VOCAL
    fin = ENTRADA + int(round((ini_s + dur_s) * fps))

    # --- consonante, adelantada (termina justo en el pulso) ---------------
    c = pz["cons"]
    if c and c["tipo"] == "oclusiva":
        # "p": cierre de labios (silencio) + pequeña explosión
        SP[on - 10:on] = np.log(1e-9); F0[on - 10:on] = 0; AP[on - 10:on] = 1
        SP[on - 2:on] = logsp[pz["entrada"][0] if len(pz["entrada"]) else pz["sost"][0]] + pz["g"] - 3.0
        AP[on - 2:on] = 1.0
    elif c:
        ci = c["idx"]; a = on - len(ci)
        SP[a:on] = logsp[ci] + pz["g"] + gdin
        AP[a:on] = ap[ci]
        F0[a:on] = hz if c["tipo"] == "sonora" else 0.0

    # --- vocal: entrada natural + sostenido + salida natural --------------
    n_ent, n_sal = len(pz["entrada"]), min(len(pz["salida"]), 8)
    # se deja sitio para la consonante de la nota siguiente
    sig = k < len(ORDEN) and SILABAS[ORDEN[k]]["cons"][0] is not None
    reserva = 0
    if k < len(ORDEN):
        sc = SILABAS[ORDEN[k]]["cons"]
        reserva = (fr(sc[1]) - fr(sc[0])) if sc[0] is not None else (10 if sc[2] == "oclusiva" else 0)
    n_sost = max(4, (fin - on) - reserva - n_ent - n_sal)
    idx = np.concatenate([pz["entrada"], sostener(pz["sost"], n_sost), pz["salida"][-n_sal:] if n_sal else []]).astype(int)
    S = logsp[idx] + pz["g"] + gdin
    if k == len(ORDEN):  # última nota: se apaga al final
        S[-n_sal - 20:] += np.log(np.linspace(1, 0.03, n_sal + 20) ** 2)[:, None]
    b = on + len(idx)
    SP[on:b] = S
    AP[on:b] = np.minimum(ap[idx], ap_tope)
    F0[on:b] = hz
    marcas.append((on + n_ent, on + n_ent + n_sost, n.midi, n.silaba, on))

voz = pw.synthesize(np.ascontiguousarray(F0), np.ascontiguousarray(np.exp(SP)),
                    np.ascontiguousarray(np.clip(AP, 0.001, 1)), sr, FP)
voz = voz / (np.abs(voz).max() * 1.1)

# guía de piano en los pulsos
guia = np.zeros(len(voz))
for ini_s, dur_s, n in notas:
    if n.silencio:
        continue
    i0 = int((ini_s + ENTRADA / fps) * sr); Ln = min(int(dur_s * sr), len(guia) - i0)
    tt = np.arange(Ln) / sr; f = midi_a_hz(n.midi)
    guia[i0:i0 + Ln] += sum(np.sin(2 * np.pi * f * h * tt) / h ** 1.5 for h in (1, 2, 3, 4)) * np.exp(-tt * 2.5) * 0.25
guia = guia / np.abs(guia).max()

pausa = np.zeros(int(sr * 0.8))
salida = np.concatenate([x / np.abs(x).max() * 0.9, pausa, voz, pausa, voz * 0.85 + guia * 0.25])
sf.write(OUT, salida.astype(np.float32), sr)

# --- medidas ------------------------------------------------------------------
f0m, _ = pw.harvest(voz, sr, frame_period=FP)
print("sílaba  nota   vocal en el pulso  afinación")
desv = []
for a0, a1, midi, sil, on in marcas:
    seg = f0m[a0 + (a1 - a0) // 4: a1 - (a1 - a0) // 4]; seg = seg[seg > 0]
    c = 100 * (hz_a_midi(np.median(seg)) - midi) if len(seg) else float("nan")
    desv.append(abs(c))
    print(f"{sil:<6}  {midi_a_nota(midi):<5}  {'sí':<17}  {c:+.1f} cents")
print(f"desvío medio {np.nanmean(desv):.1f} cents · duración cantada {len(voz) / sr:.1f}s")
