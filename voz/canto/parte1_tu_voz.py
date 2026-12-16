"""
Parte 1 con TU voz: canta la partitura "la-la-la" con sonidos recortados de
una grabación tuya (aquí: "Paloma, palomino, va, viene y se vino").

- Busca automáticamente en la grabación la "a" más estable y la "l"
  (por sus formantes: la "a" tiene F1 alto, la "l" F1 bajo y algo de F2 medio).
- Construye "la": tu "l" -> transición suave -> tu "a" sostenida.
- Cambia solo el tono (WORLD), así que el timbre es el tuyo.
- Mide la afinación igual que la versión sintética.

La grabación y el audio resultante NO se guardan en el repositorio.

Uso: python3 -I parte1_tu_voz.py <grabacion.wav> <salida.wav>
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
rng = np.random.default_rng(5)

x, sr = sf.read(REC)
x = (x.mean(1) if x.ndim > 1 else x).astype(np.float64)
if sr != 22050:
    x = librosa.resample(x, orig_sr=sr, target_sr=22050); sr = 22050

f0, t = pw.harvest(x, sr, frame_period=FP, f0_floor=60, f0_ceil=400)
sp = pw.cheaptrick(x, f0, t, sr)
ap = pw.d4c(x, f0, t, sr)
N = len(f0)
hop = int(sr * FP / 1000)


# --- formantes por frame (LPC) ----------------------------------------------
def formantes(i):
    c = i * hop; seg = x[c: c + int(sr * 0.025)]
    if len(seg) < 300:
        return 0, 0
    seg = seg * np.hamming(len(seg)); seg = np.append(seg[0], seg[1:] - 0.95 * seg[:-1])
    a = librosa.lpc(seg, order=2 + sr // 1000)
    r = [z for z in np.roots(a) if np.imag(z) > 0]
    cand = sorted((np.angle(z) * sr / (2 * np.pi), -0.5 * sr / np.pi * np.log(abs(z))) for z in r)
    fr = [f for f, b in cand if f > 200 and b < 400]
    return (fr + [0, 0])[:2]


F = np.array([formantes(i) if f0[i] > 0 else (0, 0) for i in range(N)])
E = 10 * np.log10(np.array([(x[i * hop: i * hop + hop] ** 2).mean() + 1e-12 for i in range(N)]))


def tramos(mask, min_len):
    out, i = [], 0
    while i < N:
        if mask[i]:
            j = i
            while j + 1 < N and mask[j + 1]:
                j += 1
            if j - i + 1 >= min_len:
                out.append((i, j))
            i = j + 1
        else:
            i += 1
    return out


son = f0 > 0
es_a = son & (F[:, 0] > 540) & (F[:, 1] > 1000) & (F[:, 1] < 1400) & (E > E[son].max() - 9)
cands_a = tramos(es_a, 12)
# la mejor "a": larga, fuerte y con F1 estable
a0, a1 = max(cands_a, key=lambda r: (r[1] - r[0]) * 1.0 - np.std(F[r[0]:r[1] + 1, 0]) / 20 + E[r[0]:r[1] + 1].mean() / 3)
es_l = son & (F[:, 0] > 250) & (F[:, 0] < 430) & (F[:, 1] > 1100) & (F[:, 1] < 1400)
cands_l = tramos(es_l, 6)
l0, l1 = max(cands_l, key=lambda r: r[1] - r[0])
print(f"tu 'a': {a0 * FP:.0f}-{a1 * FP:.0f} ms   tu 'l': {l0 * FP:.0f}-{l1 * FP:.0f} ms")

# zona sostenible de la "a" (sin los bordes que ya se mueven hacia otro sonido)
m = (a1 - a0) // 6
A = np.arange(a0 + m, a1 - m + 1)
L = np.arange(l0, l1 + 1)
logA, logL = np.log(sp[A] + 1e-12), np.log(sp[L] + 1e-12)
# igualar nivel de la "l" con el de la "a" (la "l" es ~ 6 dB más suave)
nivel_l = np.mean(logA) - np.mean(logL) - np.log(10 ** 0.6)
logL = logL + nivel_l


def sostener(n):
    """n frames de tu 'a' recorriéndola adelante y atrás (sin saltos)."""
    idx, k, paso = [], rng.integers(0, len(A)), 1
    for _ in range(n):
        idx.append(k)
        if not 0 <= k + paso < len(A):
            paso = -paso
        k += paso
    return np.array(idx)


partitura = Partitura.cargar(f"{AQUI}/partituras/lalala.txt")
DIN = {"p": 0.55, "mp": 0.7, "mf": 0.85, "f": 1.0}
F0s, SPs, APs, marcas = [], [], [], []
for ini_s, dur_s, n in partitura.tiempos():
    total = int(round(dur_s * fps))
    if n.silencio:
        F0s.append(np.zeros(total)); SPs.append(np.full((total, sp.shape[1]), np.log(1e-9)))
        APs.append(np.ones((total, sp.shape[1]))); continue
    g = np.log(DIN.get(n.dinamica, 0.85) ** 2)
    nL, nT = len(L), 8                              # "l" + 40 ms de transición
    nCola = min(14, total // 6)
    nA = max(4, total - nL - nT - nCola)
    ia = sostener(nA + nT + nCola)
    sA = logA[ia]
    trans = np.linspace(0, 1, nT)[:, None]
    sT = (1 - trans) * logL[-1] + trans * sA[:nT]
    cola = sA[nT + nA:] + np.log(np.linspace(1, 0.02, nCola) ** 2)[:, None]
    S = np.concatenate([logL, sT, sA[nT:nT + nA], cola]) + g
    APn = np.concatenate([ap[L], ap[A][ia]])
    F0s.append(np.full(len(S), midi_a_hz(n.midi))); SPs.append(S); APs.append(APn)
    base = sum(len(z) for z in F0s[:-1])
    marcas.append((base + nL + nT, base + nL + nT + nA, n.midi))

F0 = np.concatenate(F0s); SP = np.exp(np.concatenate(SPs)); AP = np.clip(np.concatenate(APs), 0.001, 1)
voz = pw.synthesize(np.ascontiguousarray(F0), np.ascontiguousarray(SP), np.ascontiguousarray(AP), sr, FP)
voz = voz / (np.abs(voz).max() * 1.1)

# guía de piano, igual que en la versión sintética
guia = np.zeros(len(voz))
for ini_s, dur_s, n in partitura.tiempos():
    if n.silencio:
        continue
    i0 = int(ini_s * sr); Ln = min(int(dur_s * sr), len(guia) - i0)
    tt = np.arange(Ln) / sr; f = midi_a_hz(n.midi)
    guia[i0:i0 + Ln] += sum(np.sin(2 * np.pi * f * h * tt) / h ** 1.5 for h in (1, 2, 3, 4)) * np.exp(-tt * 2.5) * 0.25
guia = guia / np.abs(guia).max()

pausa = np.zeros(int(sr * 0.8))
tu_frase = x / np.abs(x).max() * 0.9
salida = np.concatenate([tu_frase, pausa, voz, pausa, voz * 0.85 + guia * 0.25])
sf.write(OUT, salida.astype(np.float32), sr)

f0m, _ = pw.harvest(voz, sr, frame_period=FP)
desv = []
for b0, b1, midi in marcas:
    seg = f0m[b0 + (b1 - b0) // 4: b1 - (b1 - b0) // 4]; seg = seg[seg > 0]
    if len(seg):
        desv.append(100 * (hz_a_midi(np.median(seg)) - midi))
desv = np.abs(desv)
print(f"afinación con tu voz: desvío medio {desv.mean():.1f} cents, máximo {desv.max():.1f} cents, "
      f"{len(desv)}/{len(marcas)} notas medidas")
print(f"rango cantado: {midi_a_nota(min(m for *_, m in marcas))}–{midi_a_nota(max(m for *_, m in marcas))}")
