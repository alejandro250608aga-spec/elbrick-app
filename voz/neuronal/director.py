"""
Director de emociones para la voz neuronal (Chatterbox + tu voz).

Problema que resuelve: leyendo, tus emociones son suaves (tu párrafo "enfadado"
está solo +0.7 semitonos sobre tu voz neutra), y el modelo copia la muestra. Así
un "grito" salía casi igual que "calma".

Qué hace, frase a frase:
  1. Objetivo de prosodia por emoción (tono relativo a tu voz neutra, rango de
     entonación, velocidad, volumen y pausas). Medido en narraciones animadas
     profesionales: los gritos van 8–12 semitonos por encima del narrador con un
     rango de 14–22; la tensión baja ~2 semitonos y estrecha el rango (8–9); las
     frases clave llevan silencios de 1–3 s antes.
  2. Muestra intensificada: tu propia muestra con el tono y el rango llevados
     hacia el objetivo con WORLD (el timbre, la envolvente espectral, no cambia).
  3. Varias tomas (muestra normal / intensificada × intensidad del modelo). Mide
     cada toma (tono, rango, velocidad y parecido con tu voz) y se queda con la
     más cercana al objetivo.
  4. Monta la escena con las pausas y los volúmenes de cada emoción.
  5. Apunta qué variante ganó (director_aprendido.json) para probarla primero
     la próxima vez.

Uso:
  python director.py <carpeta_refs> <salida.wav> guion.json [tomas]
  guion.json: [["grito", "¡Sal de ahí!"], ["tension", "Y entonces..."], ...]
"""
import sys, os, json, re
import numpy as np, soundfile as sf, librosa, pyworld as pw

AQUI = os.path.dirname(os.path.abspath(__file__))

# emoción -> (referencia, Δsemitonos, rango_st, letras/s, ganancia dB, pausa_antes, pausa_despues, exageración, cfg)
OBJ = {
    "narrador":    ("humor",     0.0, 15, 15.0,  0, 0.0, 0.30, 0.70, 0.30),
    "calma":       ("calma",    -0.5, 12, 13.0,  0, 0.0, 0.40, 0.45, 0.50),
    "tension":     ("calma",    -2.0,  8, 13.0, -2, 0.9, 0.50, 0.55, 0.45),
    "frialdad":    ("enfado",   -1.5,  9, 13.0,  0, 0.6, 0.40, 0.60, 0.45),
    "enfado":      ("enfado",    4.0, 15, 13.5,  1, 0.2, 0.35, 0.95, 0.30),
    "indignacion": ("enfado",    7.0, 20, 14.0,  2, 0.2, 0.40, 1.10, 0.30),
    "grito":       ("enfado",    8.0, 18, 12.0,  3, 0.25, 0.50, 1.30, 0.25),
    "alegria":     ("alegria",   3.0, 17, 15.5,  1, 0.0, 0.30, 0.85, 0.30),
    "euforia":     ("alegria",   7.0, 21, 14.0,  2, 0.1, 0.40, 1.15, 0.25),
    "humor":       ("humor",     1.0, 16, 15.5,  0, 0.0, 0.30, 0.70, 0.35),
    "nervios":     ("nervios",   3.0, 16, 16.5,  0, 0.0, 0.15, 0.85, 0.25),
    "miedo":       ("nervios",   4.0, 11, 15.0, -1, 0.3, 0.40, 1.00, 0.35),
    "tristeza":    ("tristeza", -1.5, 10, 11.5, -2, 0.3, 0.60, 0.75, 0.55),
    "llanto":      ("tristeza",  2.5, 13, 10.5, -2, 0.4, 0.80, 1.10, 0.55),
    "susurro":     ("susurro",  None, None, 12.0, -5, 0.2, 0.40, 0.50, 0.50),
    "ternura":     ("ternura",   1.0, 14, 12.5, -1, 0.0, 0.40, 0.55, 0.50),
    "cansancio":   ("cansancio", -2.0, 9, 11.0, -1, 0.0, 0.50, 0.50, 0.60),
}
APRENDIDO = os.path.join(AQUI, "director_aprendido.json")
SR = 24000


def medir(y, sr):
    """Tono mediano, rango (p5–p95) en semitonos y duración sin silencios."""
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000).astype(np.float64)
    f0, _ = pw.harvest(y16, 16000, f0_floor=60, f0_ceil=700, frame_period=10)
    v = f0[f0 > 0]
    yt, _ = librosa.effects.trim(y, top_db=35)
    dur = len(yt) / sr
    if len(v) < 10:
        return 0.0, 0.0, dur
    return float(np.median(v)), float(12 * np.log2(np.percentile(v, 95) / np.percentile(v, 5))), dur


def intensificar(ruta, salida, dst, factor_rango):
    """Tu muestra con el tono desplazado dst semitonos y el rango multiplicado; mismo timbre."""
    y, sr = librosa.load(ruta, sr=SR)
    x = y.astype(np.float64)
    f0, t = pw.harvest(x, sr, frame_period=5)
    sp = pw.cheaptrick(x, f0, t, sr)
    ap = pw.d4c(x, f0, t, sr)
    v = f0 > 0
    lf = np.log2(np.where(v, f0, 1))
    med = np.median(lf[v])
    lf2 = med + (lf - med) * factor_rango + dst / 12
    f02 = np.where(v, 2 ** lf2, 0)
    z = pw.synthesize(f02, sp, ap, sr, frame_period=5)
    sf.write(salida, (z / (np.abs(z).max() + 1e-9) * 0.9).astype(np.float32), sr)


class Director:
    def __init__(self, refs):
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        import torch
        torch.set_num_threads(4)
        self.torch = torch
        disp = os.environ.get("VOZ_DISPOSITIVO") or ("cuda" if torch.cuda.is_available() else "cpu")
        self.m = ChatterboxMultilingualTTS.from_pretrained(device=disp)
        self.refs = refs
        self.inten = os.path.join(refs, "_intensificadas")
        os.makedirs(self.inten, exist_ok=True)
        y, sr = librosa.load(os.path.join(refs, "calma.wav"), sr=SR)
        self.f0_base = medir(y, sr)[0]          # tu voz neutra
        self.spk = self._spk()
        self.voz = self.emb(y, sr)
        self.aprendido = json.load(open(APRENDIDO)) if os.path.exists(APRENDIDO) else {}

    def _spk(self):
        try:
            import sherpa_onnx
            m = os.environ.get("VOZ_SPK") or os.path.join(self.refs, "spk.onnx")
            return sherpa_onnx.SpeakerEmbeddingExtractor(
                sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=m, num_threads=2))
        except Exception:
            return None

    def emb(self, y, sr):
        if self.spk is None:
            return None
        s = self.spk.create_stream()
        s.accept_waveform(16000, librosa.resample(y, orig_sr=sr, target_sr=16000).astype(np.float32))
        s.input_finished()
        e = np.array(self.spk.compute(s))
        return e / np.linalg.norm(e)

    def ref_intensa(self, emo, voz=0):
        """Tu muestra llevada al objetivo de la emoción; voz = semitonos extra del personaje."""
        ref, dst, rango = OBJ[emo][:3]
        dest = os.path.join(self.inten, f"{emo}{voz:+d}.wav" if voz else f"{emo}.wav")
        if dst is None and not voz:
            return None
        if not os.path.exists(dest):
            y, sr = librosa.load(os.path.join(self.refs, ref + ".wav"), sr=SR)
            f0, rg, _ = medir(y, sr)
            if dst is None:
                mover, fac = float(voz), 1.0
            else:
                mover = float(np.clip(dst + voz - 12 * np.log2(f0 / self.f0_base), -8, 10))
                fac = float(np.clip(rango / max(rg, 1), 0.6, 1.6))
            if not voz and abs(mover) < 1.0 and abs(fac - 1) < 0.15:
                return None
            intensificar(os.path.join(self.refs, ref + ".wav"), dest, mover, fac)
        return dest

    def puntuar(self, emo, texto, y, voz=0):
        _, dst, rango, lps = OBJ[emo][:4]
        dst = None if dst is None else dst + voz
        f0, rg, dur = medir(y, SR)
        letras = len(re.sub(r"[^\wáéíóúüñ]", "", texto.lower()))
        v = letras / max(dur, 0.1)
        p = ((v - lps) / 2.5) ** 2
        if v < 0.5 * lps or v > 1.8 * lps:
            p += 10                           # toma rota (se come o alarga palabras)
        if dst is not None and f0 > 0:
            p += ((12 * np.log2(f0 / self.f0_base) - dst) / 2) ** 2 + ((rg - rango) / 4) ** 2
        sim = None
        if self.voz is not None:
            sim = float(self.emb(y, SR) @ self.voz)
            p += 20 * max(0.0, 0.45 - sim)    # que siga sonando a ti
        return p, dict(st=round(12 * np.log2(f0 / self.f0_base), 1) if f0 else None,
                       rango=round(rg, 1), letras_s=round(v, 1), parecido=sim and round(sim, 2))

    def frase(self, emo, texto, tomas=4, voz=0):
        ref, *_ , ex, cfg = OBJ[emo]
        normal = os.path.join(self.refs, ref + ".wav")
        intensa = self.ref_intensa(emo, voz)
        cand = [] if voz else [("normal", normal, ex), ("normal+", normal, min(ex + 0.3, 1.5))]
        if intensa:
            cand += [("intensa", intensa, ex), ("intensa+", intensa, min(ex + 0.3, 1.5))]
        prefer = self.aprendido.get(emo, {})
        cand.sort(key=lambda c: -prefer.get(c[0], 0))
        mejor = None
        lista = cand[:tomas]
        i = 0
        while i < len(lista):
            nombre, r, e = lista[i]
            w = self.m.generate(texto, language_id="es", audio_prompt_path=r, exaggeration=e, cfg_weight=cfg)
            y = w.squeeze(0).cpu().numpy()
            p, info = self.puntuar(emo, texto, y, voz)
            print(f"  [{emo}] toma {nombre:8s} puntos {p:6.2f} {info}", flush=True)
            if mejor is None or p < mejor[0]:
                mejor = (p, nombre, y, info)
            i += 1
            if i == len(lista) and mejor[0] > 10 and len(lista) < tomas + 2:
                lista.append(lista[0])        # toma rota: una más
        if voz:
            return mejor                      # lo aprendido es para tu voz de narrador
        self.aprendido.setdefault(emo, {}).setdefault(mejor[1], 0)
        self.aprendido[emo][mejor[1]] += 1
        return mejor

    def escena(self, guion, salida, tomas=4):
        partes, informe = [], []
        for emo, texto in guion:
            print(f"[{emo}] {texto}", flush=True)
            p, nombre, y, info = self.frase(emo, texto, tomas)
            g, antes, despues = OBJ[emo][4:7]
            y, _ = librosa.effects.trim(y, top_db=40)
            y = y * 10 ** (g / 20)
            partes += [np.zeros(int(SR * antes)), y, np.zeros(int(SR * despues))]
            informe.append(dict(emocion=emo, texto=texto, toma=nombre, puntos=round(p, 2), **info))
        z = np.concatenate(partes)
        z = np.tanh(1.6 * z / (np.abs(z).max() + 1e-9)) / np.tanh(1.6) * 0.92   # compresión suave
        sf.write(salida, z.astype(np.float32), SR)
        json.dump(informe, open(os.path.splitext(salida)[0] + "_informe.json", "w"), ensure_ascii=False, indent=1)
        json.dump(self.aprendido, open(APRENDIDO, "w"), indent=1)


if __name__ == "__main__":
    d = Director(sys.argv[1])
    d.escena(json.load(open(sys.argv[3], encoding="utf-8")), sys.argv[2],
             int(sys.argv[4]) if len(sys.argv) > 4 else 4)
