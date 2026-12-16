"""
Tu voz IA: modelo de conversión de voz entrenado con una grabación tuya.

Idea: la voz sintética (TTS) puede decir cualquier cosa, pero no suena a ti.
Con una grabación tuya + la misma frase dicha por el TTS (datos "paralelos"),
se aprende una transformación de timbre TTS -> tú:

  1. WORLD: f0, envolvente espectral, aperiodicidad de ambas voces.
  2. Envolvente codificada en 40 coeficientes (cepstro en escala mel).
  3. Alineación DTW iterativa: qué fotograma tuyo corresponde a cada uno del TTS.
  4. GMM conjunto (Stylianou / Toda): p(x, y) con x = TTS, y = tú.
     Conversión MMSE: y = sum_m p(m|x) [mu_y + S_yx S_xx^-1 (x - mu_x)]
     + compensación de varianza global (evita el sonido "apagado").
  5. Tono: transformación log-gaussiana (tu media y tu variabilidad).

Evaluación: se entrena con el 70 % inicial de la alineación y se mide la
distancia espectral sobre el 30 % final (no visto), antes y después.

El modelo entrenado es un dato derivado de tu voz: se guarda fuera del
repositorio (ruta que tú indiques).

Uso:
  entrenar:  python3 -I tu_voz.py entrenar <grabacion.wav> "<texto>" <dir_modelo_tts> <modelo.npz>
  carpeta:   python3 -I tu_voz.py entrenar_carpeta <carpeta_grabaciones> texto_lectura.md <dir_modelo_tts> <modelo.npz>
  decir:     python3 -I tu_voz.py decir <modelo.npz> <dir_modelo_tts> "<texto>" <salida.wav>
"""
import sys
import numpy as np
import soundfile as sf
import pyworld as pw
import librosa
from sklearn.mixture import GaussianMixture

FP = 5.0
SR = 22050
D = 40            # coeficientes de la envolvente
DIMS = slice(1, 25)  # dimensiones que se convierten (la 0 es energía: se conserva)
NAME = "es_MX-claude-high"
SUAVE = True      # suavizado temporal de la conversión (desactivar: VOZ_SIN_SUAVE=1)
import os as _os
if _os.environ.get("VOZ_SIN_SUAVE"):
    SUAVE = False


# ---------------------------------------------------------------------------
def tts(dir_modelo, texto, speed=1.0):
    import sherpa_onnx
    d = dir_modelo.rstrip("/") + "/"
    cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        vits=sherpa_onnx.OfflineTtsVitsModelConfig(
            model=d + NAME + ".onnx", tokens=d + "tokens.txt", data_dir=d + "espeak-ng-data"),
        num_threads=4))
    t = sherpa_onnx.OfflineTts(cfg)
    return np.array(t.generate(texto, sid=0, speed=speed).samples, np.float64)


def analizar(x):
    f0, t = pw.harvest(x, SR, frame_period=FP, f0_floor=60, f0_ceil=500)
    sp = pw.cheaptrick(x, f0, t, SR)
    ap = pw.d4c(x, f0, t, SR)
    mc = pw.code_spectral_envelope(sp, SR, D)
    return f0, sp, ap, mc


def recortar(x, top_db=35):
    _, (a, b) = librosa.effects.trim(x, top_db=top_db)
    return x[max(0, a - int(0.03 * SR)): b + int(0.05 * SR)]


def cargar_wav(ruta):
    x, sr = sf.read(ruta)
    x = (x.mean(1) if x.ndim > 1 else x).astype(np.float64)
    if sr != SR:
        x = librosa.resample(x, orig_sr=sr, target_sr=SR)
    return x


def alinear(A, B, max_frames=2500):
    """DTW; con audios largos alinea a menor resolución para no agotar la memoria."""
    f = int(np.ceil(max(len(A), len(B)) / max_frames))
    if f <= 1:
        _, wp = librosa.sequence.dtw(X=A.T, Y=B.T, metric="euclidean")
        return wp[::-1]
    _, wp = librosa.sequence.dtw(X=A[::f].T, Y=B[::f].T, metric="euclidean")
    wp = wp[::-1] * f
    out = []
    for (i0, j0), (i1, j1) in zip(wp, list(wp[1:]) + [(len(A) - 1, len(B) - 1)]):
        n = max(i1 - i0, j1 - j0, 1)
        for k in range(n):
            out.append((min(i0 + k * (i1 - i0) // n, len(A) - 1), min(j0 + k * (j1 - j0) // n, len(B) - 1)))
    return np.array(out)


def distancia(a, b):
    """Distancia espectral media (dB aprox., estilo MCD) entre pares de fotogramas."""
    return float(np.mean(10 / np.log(10) * np.sqrt(2 * ((a - b) ** 2).sum(1))))


# ---------------------------------------------------------------------------
class Modelo:
    def __init__(self, gmm=None, gv_y=None, mu_y=None, f0x=None, f0y=None):
        self.gmm, self.gv_y, self.mu_y, self.f0x, self.f0y = gmm, gv_y, mu_y, f0x, f0y

    # --- conversión de timbre ------------------------------------------
    def convertir_mc(self, X, suave=None):
        """suave: suavizado temporal (None = usar SUAVE global). Evita el 'burbujeo':
        la elección de gaussiana p(m|x) se suaviza en 15 ms (3 fotogramas), así el modelo
        no salta de una a otra entre fotogramas vecinos. Calibrado con tu voz real: sin
        suavizar, la voz IA tenía un 12 % más de cambios bruscos que tú (burbujeo); así
        queda en el 80 %. Suavizar más (p. ej. Savitzky-Golay) la dejaba pastosa (37 %)."""
        suave = SUAVE if suave is None else suave
        g = self.gmm
        k = X.shape[1]
        mx, my = g.means_[:, :k], g.means_[:, k:]
        Sxx, Syx = g.covariances_[:, :k, :k], g.covariances_[:, k:, :k]
        # p(m|x) usando solo la parte x de cada gaussiana
        logp = np.stack([
            np.log(g.weights_[m]) - 0.5 * (
                np.einsum("ij,jk,ik->i", X - mx[m], np.linalg.inv(Sxx[m]), X - mx[m])
                + np.linalg.slogdet(Sxx[m])[1])
            for m in range(len(g.weights_))], 1)
        logp -= logp.max(1, keepdims=True)
        p = np.exp(logp); p /= p.sum(1, keepdims=True)
        if suave and len(p) > 5:
            ker = np.ones(3) / 3
            p = np.stack([np.convolve(p[:, m], ker, "same") for m in range(p.shape[1])], 1)
            p /= p.sum(1, keepdims=True)
        Y = np.zeros_like(X)
        for m in range(len(g.weights_)):
            Y += p[:, [m]] * (my[m] + (X - mx[m]) @ np.linalg.solve(Sxx[m], Syx[m].T))
        # compensación de varianza global
        mu = Y.mean(0)
        Y = mu + (Y - mu) * np.sqrt(self.gv_y / (Y.var(0) + 1e-9))
        return Y

    def convertir_f0(self, f0):
        out = f0.copy(); v = f0 > 0
        lx = np.log(f0[v])
        out[v] = np.exp((lx - self.f0x[0]) / self.f0x[1] * self.f0y[1] + self.f0y[0])
        return out

    def convertir_sp(self, sp, f0=None):
        """Envolvente espectral (WORLD) -> envolvente con tu timbre."""
        mc = pw.code_spectral_envelope(sp, SR, D)
        mc2 = mc.copy()
        mc2[:, DIMS] = self.convertir_mc(mc[:, DIMS])
        fft = pw.get_cheaptrick_fft_size(SR)
        return pw.decode_spectral_envelope(np.ascontiguousarray(mc2), SR, fft)

    def guardar(self, ruta):
        g = self.gmm
        np.savez(ruta, w=g.weights_, mu=g.means_, cov=g.covariances_,
                 gv_y=self.gv_y, f0x=self.f0x, f0y=self.f0y)

    @staticmethod
    def cargar(ruta):
        z = np.load(ruta)
        g = GaussianMixture(n_components=len(z["w"]), covariance_type="full")
        g.weights_, g.means_, g.covariances_ = z["w"], z["mu"], z["cov"]
        return Modelo(g, z["gv_y"], None, z["f0x"], z["f0y"])


def entrenar(grabacion, texto, dir_tts, salida, comps=4, iters=3):
    yo = recortar(cargar_wav(grabacion))
    sint = recortar(tts(dir_tts, texto))
    f0x, _, _, mcx = analizar(sint)
    f0y, _, _, mcy = analizar(yo)
    vx, vy = f0x > 0, f0y > 0
    X_all, Y_all = mcx[:, DIMS], mcy[:, DIMS]

    def pares(Xc):
        wp = alinear(Xc, Y_all)
        keep = [(i, j) for i, j in wp if vx[i] and vy[j]]
        i, j = np.array(keep).T
        return i, j

    i, j = pares(X_all)
    n = len(i); corte = int(n * 0.7)
    print(f"fotogramas alineados (ambas voces sonoras): {n} · entrenamiento {corte} · prueba {n - corte}")
    modelo = None
    for it in range(iters):
        Xtr, Ytr = X_all[i[:corte]], Y_all[j[:corte]]
        g = GaussianMixture(n_components=comps, covariance_type="full", reg_covar=1e-2,
                            random_state=0, max_iter=300).fit(np.hstack([Xtr, Ytr]))
        modelo = Modelo(g, Ytr.var(0), Ytr.mean(0))
        # re-alinear usando la voz ya convertida (mejora la correspondencia)
        Xc = modelo.convertir_mc(X_all)
        i, j = pares(Xc)
        n = len(i); corte = int(n * 0.7)

    Xte, Yte = X_all[i[corte:]], Y_all[j[corte:]]
    antes = distancia(Xte, Yte)
    despues = distancia(modelo.convertir_mc(Xte), Yte)
    print(f"distancia espectral en la parte NO vista: TTS->tú {antes:.2f} dB  ·  voz IA->tú {despues:.2f} dB "
          f"({100 * (antes - despues) / antes:.0f}% más cerca)")

    lx, ly = np.log(f0x[vx]), np.log(f0y[vy])
    modelo.f0x = np.array([lx.mean(), lx.std()])
    modelo.f0y = np.array([ly.mean(), ly.std()])
    print(f"tono: TTS {np.exp(modelo.f0x[0]):.0f} Hz -> tú {np.exp(modelo.f0y[0]):.0f} Hz")
    modelo.guardar(salida)
    return modelo


def textos_lectura(ruta_md):
    """{'01': texto, ...} de los párrafos de lectura de texto_lectura.md (Parte A)."""
    import re
    out, actual = {}, None
    for linea in open(ruta_md, encoding="utf-8"):
        if linea.startswith("## Parte B"):
            break
        m = re.match(r"\*\*(\d{2})\*\*", linea.strip())
        if m:
            actual = m.group(1); out[actual] = ""; continue
        if actual and linea.strip() and not linea.startswith(("#", "---")):
            out[actual] += " " + re.sub(r"\[.*?\]", "", linea).strip()
        elif actual and linea.startswith(("#", "---")):
            actual = None
    return {k: " ".join(v.replace("«", "").replace("»", "").split()) for k, v in out.items()
            if v.strip()}


def entrenar_carpeta(carpeta, ruta_md, dir_tts, salida, extra=None, iters=3):
    """
    Entrena con varios archivos: carpeta/01.(wav|m4a|mp3...), 02..., emparejados
    con los párrafos de texto_lectura.md. extra: lista de (wav, texto) adicionales.
    El último párrafo disponible se reserva como prueba (no se entrena con él).
    """
    import glob, os
    textos = textos_lectura(ruta_md)
    pares = []
    for k, txt in sorted(textos.items()):
        f = sorted(glob.glob(os.path.join(carpeta, k + ".*")))
        if f:
            pares.append((f[0], txt))
    pares += list(extra or [])
    print(f"archivos emparejados: {len(pares)}")
    datos = []
    grupos = [(p[2] if len(p) > 2 else p[0]) for p in pares]   # extra: (wav, texto, audio_origen)
    pares = [(p[0], p[1]) for p in pares]
    for ruta, txt in pares:
        yo = recortar(cargar_wav(ruta)); sint = recortar(tts(dir_tts, txt))
        f0x, _, _, mcx = analizar(sint); f0y, _, _, mcy = analizar(yo)
        datos.append([f0x, mcx[:, DIMS], f0y, mcy[:, DIMS]])
        print(f"  {os.path.basename(ruta)}: {len(yo) / SR:.1f}s")
    # normalización de canal: a cada audio extra (otro micrófono / WhatsApp) se le quita
    # su "color" medio y se le pone el de las grabaciones de lectura
    n_c = len(pares) - len(list(extra or []))
    if extra and n_c > 0:
        media_lectura = np.vstack([d[3][d[2] > 0] for d in datos[:n_c]]).mean(0)
        # por audio de origen (lo que comparte micrófono), no por tramo corto
        for g in set(grupos[n_c:]):
            idx = [i for i in range(n_c, len(datos)) if grupos[i] == g]
            sonoros = np.vstack([datos[i][3][datos[i][2] > 0] for i in idx])
            if len(sonoros) > 50:
                desplaz = media_lectura - sonoros.mean(0)
                for i in idx:
                    datos[i][3] = datos[i][3] + desplaz
    # prueba: siempre el último párrafo de la carpeta (comparable entre entrenamientos);
    # los extra solo se usan para entrenar
    n_carpeta = len(pares) - len(list(extra or []))
    prueba = [datos[n_carpeta - 1]]
    entreno = [d for i, d in enumerate(datos) if i != n_carpeta - 1] or datos

    def pares_de(conj, modelo=None):
        X, Y = [], []
        for f0x, X_all, f0y, Y_all in conj:
            Xc = X_all if modelo is None else modelo.convertir_mc(X_all)
            wp = alinear(Xc, Y_all)
            keep = np.array([(i, j) for i, j in wp if f0x[i] > 0 and f0y[j] > 0])
            X.append(X_all[keep[:, 0]]); Y.append(Y_all[keep[:, 1]])
        return np.vstack(X), np.vstack(Y)

    modelo = None
    for it in range(iters):
        X, Y = pares_de(entreno, modelo)
        comps = int(np.clip(len(X) // 500, 4, 32))   # más datos -> más detalle
        g = GaussianMixture(n_components=comps, covariance_type="full", reg_covar=1e-2,
                            random_state=0, max_iter=300).fit(np.hstack([X, Y]))
        modelo = Modelo(g, Y.var(0), Y.mean(0))
    print(f"fotogramas de entrenamiento: {len(X)} · componentes: {comps}")
    Xte, Yte = pares_de(prueba, modelo)
    Xte0, Yte0 = pares_de(prueba)
    d0, d1 = distancia(Xte0, Yte0), distancia(modelo.convertir_mc(Xte), Yte)
    print(f"distancia en el párrafo NO visto: TTS->tú {d0:.2f} dB · voz IA->tú {d1:.2f} dB")
    modelo.metricas = dict(archivos=len(pares), fotogramas=int(len(X)), componentes=comps,
                           distancia_tts=round(d0, 2), distancia_ia=round(d1, 2),
                           mejora_pct=round(100 * (d0 - d1) / d0, 1))
    lx = np.log(np.concatenate([d[0][d[0] > 0] for d in datos]))
    ly = np.log(np.concatenate([d[2][d[2] > 0] for d in datos]))
    modelo.f0x = np.array([lx.mean(), lx.std()]); modelo.f0y = np.array([ly.mean(), ly.std()])
    modelo.guardar(salida)
    return modelo


def decir(modelo, dir_tts, texto, speed=1.0):
    x = tts(dir_tts, texto, speed)
    f0, sp, ap, _ = analizar(x)
    sp2 = modelo.convertir_sp(sp)
    # conservar la energía original de cada fotograma
    e1, e2 = sp.sum(1, keepdims=True), sp2.sum(1, keepdims=True) + 1e-12
    sp2 = sp2 * (e1 / e2)
    f02 = modelo.convertir_f0(f0)
    y = pw.synthesize(f02, np.ascontiguousarray(sp2), ap, SR, FP)
    return x, y


if __name__ == "__main__":
    modo = sys.argv[1]
    if modo == "entrenar":
        entrenar(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5])
    elif modo == "entrenar_carpeta":
        # python3 -I tu_voz.py entrenar_carpeta <carpeta> <texto_lectura.md> <dir_tts> <modelo.npz>
        entrenar_carpeta(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5])
    elif modo == "decir":
        m = Modelo.cargar(sys.argv[2])
        _, y = decir(m, sys.argv[3], sys.argv[4])
        sf.write(sys.argv[5], (y / np.abs(y).max() * 0.9).astype(np.float32), SR)
