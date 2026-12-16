"""
Voz con cuerpo: un modelo fisiológico simple (pulmones, corazón, fatiga vocal,
cuello/laringe, boca, lengua, garganta, emoción) que gobierna una voz sintética frase a frase.

Cadena: TTS neuronal (sherpa-onnx / Piper) -> análisis WORLD (f0, envolvente,
aperiodicidad) -> el cuerpo modifica tono, aire, temblor, quiebres y desgaste
-> resíntesis + respiraciones/suspiros generados por el estado de los pulmones.

Uso:  python3 -I cuerpo.py <dir_modelo> <salida.wav>
Escribe además <salida>.csv con el estado del cuerpo en cada frase.
"""
import sys, csv
import numpy as np
import pyworld as pw
import soundfile as sf
import sherpa_onnx
from scipy.signal import butter, lfilter

rng = np.random.default_rng(11)
MODEL_DIR = sys.argv[1].rstrip("/") + "/"
OUT = sys.argv[2]
NAME = "es_MX-claude-high"

# Perfil de voz aprendido de una grabación del usuario (aprender_de_ti.py).
# Se amortigua porque viene de muy poco audio (4 s).
import os, json
_pf = os.path.join(os.path.dirname(os.path.abspath(__file__)), "perfil_usuario.json")
PERFIL = json.load(open(_pf)) if os.path.exists(_pf) else {}
TONO_ST = PERFIL.get("ajuste_tono_semitonos", 0.0)
RANGO = 1 + 0.5 * (PERFIL.get("ajuste_rango", 1.0) - 1)
RITMO = 1 - 0.5 * (1 - PERFIL.get("velocidad_rel", 1.0))
BRILLO = PERFIL.get("brillo_hz", 0) - PERFIL.get("brillo_sintetica_hz", 0)

# Tu voz IA (tu_voz.py): si VOZ_MODELO apunta a un modelo entrenado, el timbre se convierte al tuyo
MODELO = None
if os.environ.get("VOZ_MODELO"):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from tu_voz import Modelo
    MODELO = Modelo.cargar(os.environ["VOZ_MODELO"])
    BRILLO = 0.0  # el modelo ya pone tu timbre

# --------------------------------------------------------------------------
# Guion: (texto, arousal 0..1, tristeza 0..1, volumen 0..1)
# arousal = activación (acelera el corazón, sube el tono)
# tristeza = baja el tono, ralentiza, cae al final de frase
# --------------------------------------------------------------------------
GUION = [
    ("Hola.", 0.2, 0.3, 0.5),
    ("Perdona la hora. Ya sé que es tarde.", 0.3, 0.4, 0.6),
    ("Llevo toda la noche dándole vueltas, y no podía dormir sin decírtelo.", 0.5, 0.4, 0.7),
    ("No, espera. Déjame hablar, por favor.", 0.75, 0.3, 0.85),
    ("Te dije que estaba bien, y no lo estaba. Te dije que no me importaba, y me importaba muchísimo.", 0.85, 0.5, 0.95),
    ("Me importaba tanto que me daba miedo.", 0.9, 0.6, 0.9),
    ("Y en vez de decírtelo, me fui. Cerré la puerta, y me fui.", 0.8, 0.7, 0.85),
    ("Qué tonto.", 0.4, 0.8, 0.45),
    ("He pensado en esa puerta todas las noches desde entonces.", 0.55, 0.85, 0.6),
    ("No te llamo para que vuelvas.", 0.5, 0.85, 0.55),
    ("Solo quería que lo supieras. Que fue verdad.", 0.6, 0.9, 0.55),
    ("Todo lo que sentí fue verdad.", 0.65, 0.95, 0.5),
    ("Ya está.", 0.3, 0.9, 0.35),
    ("Ya está. Lo siento.", 0.2, 1.0, 0.3),
]

# --------------------------------------------------------------------------
# Cuerpo
# --------------------------------------------------------------------------
class Cuerpo:
    def __init__(self):
        self.aire = 0.85        # volumen pulmonar útil (0 vacío .. 1 lleno)
        self.fc = 68.0          # frecuencia cardíaca (lpm)
        self.fatiga = 0.0       # fatiga vocal acumulada (0..1)
        self.tension = 0.1      # tensión emocional que persiste entre frases
        self.humedad = 1.0      # garganta y boca: 1 húmeda .. 0 seca
        self.ultimo_carraspeo = -99.0
        self.t = 0.0            # reloj (s)

    # coste de aire por segundo hablando
    def gasto(self, vol):
        return 0.11 + 0.14 * vol + 0.05 * self.tension

    def hablar(self, dur, vol, arousal):
        # la emoción se arrastra: la tensión tiende al arousal de la frase
        self.tension += (arousal - self.tension) * 0.6
        objetivo_fc = 66 + 55 * self.tension + 25 * self.fatiga
        self.fc += (objetivo_fc - self.fc) * 0.5
        aire0 = self.aire
        self.aire = max(0.0, self.aire - self.gasto(vol) * dur)
        # hablar fuerte, tenso y con poco aire agota más la voz
        esfuerzo = dur * (0.005 + 0.012 * vol + 0.01 * self.tension
                          + 0.03 * max(0.0, 0.25 - self.aire))
        self.fatiga = min(1.0, self.fatiga + esfuerzo)
        # hablar seca la garganta (más si es fuerte o se jadea)
        self.humedad = max(0.0, self.humedad - dur * (0.012 + 0.02 * vol + 0.01 * self.tension))
        self.t += dur
        return aire0, self.aire

    # --- cuello, boca y lengua (derivados del estado) ---------------------
    def articuladores(self, arousal, tristeza, vol):
        laringe = np.clip(0.9 * self.tension - 0.8 * tristeza * (1 - arousal) - 0.3 * self.fatiga, -1, 1)
        presion = np.clip((self.tension - 0.45) * 1.6, 0, 1) * (1 - 0.5 * self.fatiga)   # voz apretada
        apertura = np.clip(0.25 + 0.6 * vol + 0.2 * arousal - 0.25 * tristeza - 0.2 * self.fatiga, 0, 1)
        redondeo = np.clip(0.5 * tristeza * (1 - arousal), 0, 1)                          # labios
        torpeza = np.clip(0.9 * self.fatiga ** 1.3 + 0.15 * tristeza + 0.2 * (1 - self.humedad) - 0.1, 0, 1)
        sequedad = 1 - self.humedad
        return dict(laringe=laringe, presion=presion, apertura=apertura,
                    redondeo=redondeo, torpeza=torpeza, sequedad=sequedad)

    def tragar(self):
        self.humedad = min(1.0, self.humedad + 0.55)

    def respirar(self, necesidad):
        """Inspira hasta un objetivo; devuelve (dur, profundidad, jadeo)."""
        objetivo = min(1.0, 0.55 + 0.45 * necesidad)
        deficit = max(0.05, objetivo - self.aire)
        jadeo = np.clip((self.fc - 75) / 50 + (0.25 - self.aire) * 1.5, 0, 1)
        dur = 0.28 + 0.65 * deficit + 0.25 * self.fatiga - 0.15 * jadeo
        self.aire = objetivo
        return max(0.22, dur), deficit, jadeo

    def descansar(self, s):
        self.fc += (66 + 25 * self.fatiga - self.fc) * min(1, s * 0.25)
        self.fatiga = max(0.0, self.fatiga - 0.01 * s)
        self.tension *= 0.85 ** s
        self.humedad = min(1.0, self.humedad + 0.01 * s)
        self.t += s


# --------------------------------------------------------------------------
# Sonidos del cuerpo
# --------------------------------------------------------------------------
def banda(x, lo, hi, sr):
    b, a = butter(2, [lo / (sr / 2), hi / (sr / 2)], btype="band")
    return lfilter(b, a, x)


def inspiracion(sr, dur, profundidad, jadeo, fatiga):
    n = int(sr * dur)
    t = np.linspace(0, 1, n)
    ruido = rng.normal(0, 1, n)
    # turbulencia en la glotis y en la boca, con algo de "silbido" nasal
    x = 0.7 * banda(ruido, 500, 2600, sr) + 0.35 * banda(ruido, 2600, 6500, sr)
    env = np.sin(np.pi * t ** 0.7) ** 1.5
    if jadeo > 0.5:  # inspiración entrecortada
        env *= 0.65 + 0.35 * np.sign(np.sin(2 * np.pi * t * (2 + 2 * jadeo)))
    g = 0.035 + 0.06 * profundidad + 0.07 * jadeo + 0.02 * fatiga
    return (x * env * g).astype(np.float32)


def suspiro(sr, dur, fuerza):
    n = int(sr * dur)
    t = np.linspace(0, 1, n)
    ruido = rng.normal(0, 1, n)
    # exhalación: el centro espectral baja mientras se vacía
    a = banda(ruido, 900, 3200, sr) * (1 - t)
    b = banda(ruido, 300, 1200, sr) * t
    env = np.sin(np.pi * t) * np.exp(-1.5 * t)
    return ((a + b) * env * (0.05 + 0.06 * fuerza)).astype(np.float32)


def chasquido(sr):
    n = int(sr * 0.012)
    x = rng.normal(0, 1, n) * np.exp(-np.linspace(0, 8, n))
    return (banda(x, 1500, 6000, sr) * 0.05).astype(np.float32)


def trago(sr):
    """Tragar saliva: chasquido húmedo de lengua, golpe grave de la laringe, gorgoteo."""
    n = int(sr * 0.55); t = np.arange(n) / sr; y = np.zeros(n)
    k = int(sr * 0.04); y[k:k + int(sr * 0.012)] += chasquido(sr)[:int(sr * 0.012)] * 1.4
    g0 = int(sr * 0.16)  # descenso de la laringe: golpe grave amortiguado
    tt = t[: n - g0]
    y[g0:] += 0.09 * np.sin(2 * np.pi * (140 - 60 * tt) * tt) * np.exp(-tt * 22)
    ruido = banda(rng.normal(0, 1, n), 200, 1200, sr)
    gorgoteo = np.clip(np.sin(2 * np.pi * 18 * t + rng.uniform(0, 6)), 0, 1) ** 4
    win = np.exp(-((t - 0.28) / 0.07) ** 2)
    y += ruido * gorgoteo * win * 0.03
    return y.astype(np.float32)


def carraspeo(sr, fuerza):
    """Aclarar la garganta: dos empujones de aire áspero y modulado."""
    partes = []
    for dur, f in ((0.22, 1.0), (0.3, 0.8)):
        n = int(sr * dur); t = np.arange(n) / sr
        ruido = banda(rng.normal(0, 1, n), 150, 2200, sr)
        aspero = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * rng.uniform(25, 38) * t))  # pliegues vibrando irregular
        env = np.sin(np.pi * t / dur) ** 0.6 * np.exp(-2 * t)
        partes.append((ruido * aspero * env * (0.08 + 0.08 * fuerza) * f).astype(np.float32))
        partes.append(np.zeros(int(sr * rng.uniform(0.06, 0.12)), np.float32))
    return np.concatenate(partes)


# --------------------------------------------------------------------------
# Voz modificada por el cuerpo
# --------------------------------------------------------------------------
def suave(x, k):
    k = max(1, int(k))
    return np.convolve(x, np.ones(k) / k, "same")


def encarnar(x, sr, c, aire0, aire1, tristeza, arousal, vol, art):
    x = x.astype(np.float64)
    f0, t = pw.harvest(x, sr, frame_period=5.0)
    sp = pw.cheaptrick(x, f0, t, sr)
    ap = pw.d4c(x, f0, t, sr)
    if MODELO is not None:
        sp2 = MODELO.convertir_sp(sp)
        sp = sp2 * (sp.sum(1, keepdims=True) / (sp2.sum(1, keepdims=True) + 1e-12))
    N = len(f0)
    u = np.linspace(0, 1, N)
    sonoro = f0 > 0
    fat = c.fatiga

    # aire disponible a lo largo de la frase
    aire = aire0 + (aire1 - aire0) * u
    poco_aire = np.clip((0.3 - aire) / 0.3, 0, 1)

    # --- tono -----------------------------------------------------------
    st = (1.8 * arousal - 1.6 * tristeza - 2.2 * fat)       # registro
    st = st - (0.8 + 1.5 * tristeza + 1.5 * fat) * u        # declinación
    st = st - 2.0 * tristeza * np.clip((u - 0.8) / 0.2, 0, 1)  # caída final
    st = st - 1.5 * poco_aire                                # se hunde sin aire
    # deriva lenta (la voz nunca está quieta)
    st += suave(rng.normal(0, 1, N), 40) * (0.6 + 0.6 * arousal)
    # temblor: emocional (~5-6 Hz) + pulso cardíaco
    tt = np.arange(N) * 0.005
    st += (0.08 + 0.35 * tristeza * arousal + 0.25 * fat) * np.sin(2 * np.pi * 5.6 * tt + rng.uniform(0, 6))
    st += 0.05 * np.sin(2 * np.pi * (c.fc / 60) * tt)
    # jitter ciclo a ciclo
    st += rng.normal(0, 0.06 + 0.35 * fat + 0.15 * poco_aire, N)
    f0n = np.where(sonoro, f0 * 2 ** ((st * RANGO + TONO_ST) / 12), 0.0)

    # quiebres: con emoción alta y garganta cansada la voz salta
    eventos = []
    p_quiebre = 0.02 + 0.55 * (arousal * tristeza) ** 1.5 + 0.5 * fat ** 2 + 0.2 * poco_aire.max()
    idx_s = np.where(sonoro)[0]
    if len(idx_s) > 40 and rng.random() < p_quiebre:
        i = rng.integers(int(len(idx_s) * 0.3), int(len(idx_s) * 0.85))
        i0 = idx_s[i]; L = int(rng.uniform(12, 28))   # 60-140 ms
        salto = rng.choice([+1, -1]) * rng.uniform(3, 7)
        seg = slice(i0, min(N, i0 + L))
        f0n[seg] = np.where(f0n[seg] > 0, f0n[seg] * 2 ** (salto / 12), 0)
        ap[seg] = np.maximum(ap[seg], 0.55)
        eventos.append("quiebre")

    # voz de fritura (vocal fry) al final si hay cansancio o poco aire
    fry = np.clip((u - (0.86 - 0.25 * fat)) / 0.14, 0, 1) * np.clip(fat * 1.2 + 0.7 * poco_aire.max() + 0.3 * tristeza - 0.55, 0, 1)
    if fry.max() > 0.2:
        f0n = np.where(sonoro, f0n * (1 - 0.45 * fry) * (1 + rng.normal(0, 0.12, N) * fry), 0)
        eventos.append("fritura")

    # --- garganta seca: aspereza (jitter extra y subarmónicos irregulares) ---
    seq = art["sequedad"]
    if seq > 0.35:
        rough = (seq - 0.35) * 1.5
        f0n = np.where(f0n > 0, f0n * (1 + rng.normal(0, 0.05 * rough, N)), 0)
        if rough > 0.3:
            eventos.append("aspereza")

    # --- aire en la voz (soplo); la voz apretada lo reduce ---------------
    soplo = np.clip(0.06 + 0.45 * fat + 0.45 * poco_aire + 0.2 * tristeza * (1 - vol)
                    + 0.15 * seq - 0.25 * art["presion"], 0, 0.9)
    ap = ap + (1 - ap) * soplo[:, None]

    # --- timbre: el cansancio apaga los agudos, el volumen los abre --------
    freqs = np.linspace(0, sr / 2, sp.shape[1])
    tilt_db = (-6 * fat - 3 * (1 - vol) + 3 * arousal * vol + BRILLO / 25) * (freqs / 4000)
    sp = sp * (10 ** (tilt_db / 10))[None, :]

    # --- cuello + boca: el tubo vocal cambia de forma ---------------------
    # laringe alta / labios estirados -> tubo corto -> formantes suben
    # boca abierta -> sube F1 ; labios redondeados -> todo baja
    logsp = np.log(sp + 1e-12)
    alpha0 = 1 + 0.07 * art["laringe"] - 0.04 * art["redondeo"]
    beta = 0.18 * (art["apertura"] - 0.5)
    # la mandíbula y la lengua nunca están quietas
    mand = suave(rng.normal(0, 1, N), 25) * 0.012
    for i in range(N):
        w = (alpha0 + mand[i]) * (1 + beta * np.exp(-freqs / 900))
        logsp[i] = np.interp(freqs / w, freqs, logsp[i])

    # --- lengua: sin precisión, los sonidos se funden entre sí -----------
    torp = art["torpeza"]
    if torp > 0.05:
        k = 1 + int(10 * torp)
        borroso = np.apply_along_axis(lambda col: suave(col, k), 0, logsp)
        logsp = (1 - 0.7 * torp) * logsp + 0.7 * torp * borroso
        # vocales hacia el centro (la lengua no llega a los extremos)
        logsp = logsp - 0.35 * torp * (logsp - logsp.mean(axis=0, keepdims=True))
        # fricativas (s, f, j) más blandas
        fric = (freqs > 3500) * np.clip((freqs - 3500) / 2000, 0, 1)
        logsp = logsp + np.log(10 ** (-8 * torp * fric / 10))[None, :]
        if torp > 0.3:
            eventos.append("lengua_torpe")

    # --- cuello apretado: brillo metálico 2-4 kHz -----------------------
    pres = art["presion"]
    if pres > 0.05:
        logsp = logsp + np.log(10 ** (4 * pres * np.exp(-((freqs - 3000) / 900) ** 2) / 10))[None, :]
        if pres > 0.4:
            eventos.append("cuello_tenso")
    sp = np.exp(logsp)
    # shimmer (inestabilidad de amplitud)
    shim = 1 + rng.normal(0, 0.03 + 0.15 * fat, N)
    sp = sp * np.clip(shim, 0.6, 1.6)[:, None] ** 2

    y = pw.synthesize(np.ascontiguousarray(f0n), np.ascontiguousarray(sp),
                      np.ascontiguousarray(np.clip(ap, 0.001, 1.0)), sr, 5.0)
    # dinámica: la frase se apaga cuando falta el aire
    env = np.interp(np.linspace(0, 1, len(y)), u, 1 - 0.45 * poco_aire)
    return (y * env * (0.35 + 0.65 * vol)).astype(np.float32), eventos


# --------------------------------------------------------------------------
def main():
    d = MODEL_DIR
    cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        vits=sherpa_onnx.OfflineTtsVitsModelConfig(
            model=d + NAME + ".onnx", tokens=d + "tokens.txt", data_dir=d + "espeak-ng-data",
            noise_scale=0.8, noise_scale_w=0.95, length_scale=1.0), num_threads=4))
    tts = sherpa_onnx.OfflineTts(cfg)
    sr = tts.sample_rate

    c = Cuerpo()
    fin_prev = True
    pista, log = [], []
    pista.append(np.zeros(int(sr * 0.6), np.float32))

    import re
    trozos = []
    for texto, arousal, tristeza, vol in GUION:
        partes = [x.strip() for x in re.split(r"(?<=[.,])\s+", texto) if x.strip()]
        for k, parte in enumerate(partes):
            trozos.append((parte, arousal, tristeza, vol, k == len(partes) - 1, texto))

    for texto, arousal, tristeza, vol, fin_frase, frase in trozos:
        velocidad = RITMO * (1.0 + 0.25 * arousal - 0.3 * tristeza - 0.25 * c.fatiga)
        bruto = np.array(tts.generate(texto, sid=0, speed=max(0.6, velocidad)).samples, np.float32)
        dur = len(bruto) / sr
        necesita = c.gasto(vol) * dur

        # ¿hay aire para la frase? si no, inspirar antes
        if c.aire < necesita + 0.08 or (fin_prev and rng.random() < 0.4):
            if rng.random() < 0.3:
                pista.append(chasquido(sr)); pista.append(np.zeros(int(sr * 0.05), np.float32))
            dr, prof, jad = c.respirar(min(1.0, necesita + 0.3))
            pista.append(inspiracion(sr, dr, prof, jad, c.fatiga))
            pista.append(np.zeros(int(sr * rng.uniform(0.05, 0.15)), np.float32))
        else:
            dr = 0.0

        aire0, aire1 = c.hablar(dur, vol, arousal)
        art = c.articuladores(arousal, tristeza, vol)
        voz, eventos = encarnar(bruto, sr, c, aire0, aire1, tristeza, arousal, vol, art)
        pista.append(voz)

        fin_prev = fin_frase
        if not fin_frase:  # pausa corta dentro de la frase
            p = rng.uniform(0.1, 0.25) + 0.15 * c.fatiga
            pista.append(np.zeros(int(sr * p), np.float32)); c.descansar(p)
            log.append(dict(frase=texto, aire_ini=round(aire0, 2), aire_fin=round(aire1, 2),
                            fc_lpm=round(c.fc), fatiga=round(c.fatiga, 2),
                            tension=round(c.tension, 2), humedad=round(c.humedad, 2),
                        laringe=round(float(art["laringe"]), 2), apertura=round(float(art["apertura"]), 2),
                        torpeza=round(float(art["torpeza"]), 2), inspiracion_s=round(dr, 2),
                            eventos="+".join(eventos)))
            continue
        # tras la frase: suspiro si la emoción pesa, y silencio que crece con el cansancio
        if tristeza * (0.5 + c.tension) > 0.55 and rng.random() < 0.6:
            pista.append(suspiro(sr, 0.6 + 0.6 * tristeza, tristeza)); eventos.append("suspiro")
        pausa = 0.35 + 0.9 * tristeza * (1 - arousal) + 0.6 * c.fatiga + rng.uniform(0, 0.3)
        pista.append(np.zeros(int(sr * pausa * 0.5), np.float32))
        # la garganta pide cosas en los silencios
        if c.humedad < 0.55 and c.fatiga > 0.3 and c.t - c.ultimo_carraspeo > 20:
            pista.append(carraspeo(sr, c.fatiga)); c.ultimo_carraspeo = c.t
            c.humedad = min(1.0, c.humedad + 0.1); eventos.append("carraspeo")
            pista.append(np.zeros(int(sr * 0.3), np.float32))
        if c.humedad < 0.6 or (tristeza > 0.8 and rng.random() < 0.25):
            pista.append(trago(sr)); c.tragar(); eventos.append("trago")
        pista.append(np.zeros(int(sr * pausa * 0.5), np.float32))
        c.descansar(pausa)

        log.append(dict(frase=texto, aire_ini=round(aire0, 2), aire_fin=round(aire1, 2),
                        fc_lpm=round(c.fc), fatiga=round(c.fatiga, 2),
                        tension=round(c.tension, 2), humedad=round(c.humedad, 2),
                        laringe=round(float(art["laringe"]), 2), apertura=round(float(art["apertura"]), 2),
                        torpeza=round(float(art["torpeza"]), 2), inspiracion_s=round(dr, 2),
                        eventos="+".join(eventos)))

    y = np.concatenate(pista)
    y += rng.normal(0, 0.0012, len(y)).astype(np.float32)  # sala
    y /= np.max(np.abs(y)) * 1.12
    sf.write(OUT, y, sr)
    with open(OUT.rsplit(".", 1)[0] + ".csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(log[0].keys())); w.writeheader(); w.writerows(log)
    for r in log:
        print(f"aire {r['aire_ini']:.2f}->{r['aire_fin']:.2f} fc {r['fc_lpm']:>3} fat {r['fatiga']:.2f} hum {r['humedad']:.2f} lar {r['laringe']:+.2f} boca {r['apertura']:.2f} leng {r['torpeza']:.2f} {r['eventos']:<34} {r['frase'][:28]}")
    print(f"{len(y)/sr:.1f}s")


if __name__ == "__main__":
    main()
