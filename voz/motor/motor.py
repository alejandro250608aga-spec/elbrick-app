"""
Motor de aprendizaje colaborativo de la voz.

La voz aprende de dos fuentes:
  1. TUS GRABACIONES  -> modelo de timbre (tu_voz.py): suena a ti.
  2. TUS OPINIONES    -> "ADN" de la voz (tono, ritmo, aire, brillo...):
     suena como TÚ quieres que suene.

Ciclo de cada ronda:
  ronda  -> genera dos variantes, A y B, alrededor de la mejor voz actual
  votar  -> eliges A, B o "igual" (+ comentario opcional en tus palabras)
          -> el centro se mueve hacia la ganadora; los comentarios
             ("suena metálico", "muy rápido", "no se parece a mí") empujan
             parámetros concretos; el tamaño de los pasos se adapta solo
             (si dudas, busca más fino; si lo tienes claro, explora más).
Todo queda en estado.json (historial completo; sin datos de audio).
Las grabaciones, el modelo y los audios van a la carpeta de datos
(VOZ_DATOS), fuera del repositorio.

Comandos:
  python3 -I motor.py estado
  python3 -I motor.py entrenar <carpeta_grabaciones>
  python3 -I motor.py ronda ["texto"]
  python3 -I motor.py votar A|B|igual ["comentario"]
  python3 -I motor.py decir "texto" [salida.wav]
  python3 -I motor.py estilo narrador "texto" [salida.wav]
  python3 -I motor.py deshacer
Variables: VOZ_DATOS (carpeta de datos), VOZ_TTS (modelo TTS base)
"""
import sys, os, json, time, re
import numpy as np
import soundfile as sf
import pyworld as pw

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, RAIZ)
import tu_voz  # noqa: E402
from tu_voz import Modelo, SR, FP, D, DIMS  # noqa: E402

DATOS = os.environ.get("VOZ_DATOS", os.path.expanduser("~/voz_datos"))
TTS_DIR = os.environ.get("VOZ_TTS", os.path.join(DATOS, "models", "vits-piper-es_MX-claude-high"))
ESTADO = os.path.join(AQUI, "estado.json")
MODELO = os.path.join(DATOS, "modelo_tu_voz.npz")
VOCODER = os.environ.get("VOZ_VOCODER", os.path.join(DATOS, "models", "vocoder", "vocos-22khz-univ.onnx"))
_vocoder = None


def vocoder():
    """Vocoder neuronal (Vocos) si está disponible y no se ha desactivado (VOZ_SIN_VOCODER=1)."""
    global _vocoder
    if os.environ.get("VOZ_SIN_VOCODER") or not os.path.exists(VOCODER):
        return None
    if _vocoder is None:
        from vocoder import Vocoder
        _vocoder = Vocoder(VOCODER)
    return _vocoder
os.makedirs(DATOS, exist_ok=True)

# ---------------------------------------------------------------------------
# ADN de la voz: (valor inicial, mínimo, máximo, paso inicial, qué hace)
# ---------------------------------------------------------------------------
ADN = {
    "tono_st":       (0.0, -6.0, 6.0, 1.0, "tono general (semitonos)"),
    "rango":         (1.0, 0.6, 1.6, 0.12, "cuánto sube y baja al entonar"),
    "velocidad":     (1.0, 0.75, 1.25, 0.05, "velocidad al hablar"),
    "aire":          (0.05, 0.0, 0.5, 0.05, "aire en la voz (soplo)"),
    "brillo_db":     (0.0, -6.0, 6.0, 1.2, "brillo / agudos del timbre"),
    "tracto":        (1.0, 0.93, 1.07, 0.015, "tamaño del tubo vocal (formantes)"),
    "fuerza_timbre": (1.0, 0.0, 1.3, 0.12, "cuánto del timbre aprendido se aplica"),
}

# comentario en tus palabras -> empujones a parámetros
COMENTARIOS = [
    (r"met[aá]lic", {"brillo_db": -1.5, "aire": +0.04}),
    (r"rob[oó]t|m[aá]quina|artificial", {"rango": +0.1, "aire": +0.03}),
    (r"mon[oó]ton|plan[oa]|sin emoci", {"rango": +0.15}),
    (r"exagerad|cantarín|teatral", {"rango": -0.1}),
    (r"muy r[aá]pid|demasiado r[aá]pid|corre", {"velocidad": -0.06}),
    (r"muy lent|demasiado lent", {"velocidad": +0.06}),
    (r"agud|chill[oó]n|aflautad", {"tono_st": -1.0}),
    (r"grave|profund|hueca", {"tono_st": +1.0}),
    (r"apagad|sord|tapad|enlatad", {"brillo_db": +1.5}),
    (r"estridente|chirr|pincha|s silba", {"brillo_db": -1.5}),
    (r"susurr|mucho aire|ronc|[aá]sper", {"aire": -0.05}),
    (r"dura|seca|tensa", {"aire": +0.04}),
    (r"nasal", {"tracto": -0.01, "brillo_db": -0.5}),
    (r"ni[nñ]o|infantil|pequeñ", {"tracto": -0.015, "tono_st": -0.5}),
    (r"no se parece|no soy yo|no suena a m[ií]|poco parecid", {"fuerza_timbre": +0.15}),
    (r"distorsion|raro|extra[nñ]o|feo", {"fuerza_timbre": -0.1}),
]


def nuevo_estado():
    return dict(
        creado=time.strftime("%Y-%m-%d %H:%M"),
        centro={k: v[0] for k, v in ADN.items()},
        pasos={k: v[3] for k, v in ADN.items()},
        ronda_pendiente=None, rondas=0, entrenamientos=[], historial=[],
    )


def cargar():
    return json.load(open(ESTADO)) if os.path.exists(ESTADO) else nuevo_estado()


def guardar(e):
    json.dump(e, open(ESTADO, "w"), indent=2, ensure_ascii=False)


def acotar(p):
    return {k: float(np.clip(p[k], ADN[k][1], ADN[k][2])) for k in ADN}


# ---------------------------------------------------------------------------
# Render: texto -> voz con el modelo de timbre + ADN
# ---------------------------------------------------------------------------
def render(texto, p, modelo=None):
    x = tu_voz.tts(TTS_DIR, texto, speed=p["velocidad"])
    f0, t = pw.harvest(x, SR, frame_period=FP, f0_floor=60, f0_ceil=500)
    sp = pw.cheaptrick(x, f0, t, SR)
    ap = pw.d4c(x, f0, t, SR)
    fft = pw.get_cheaptrick_fft_size(SR)
    freqs = np.linspace(0, SR / 2, sp.shape[1])
    energia = sp.sum(1, keepdims=True)

    # 1. timbre aprendido (mezcla controlada por fuerza_timbre)
    if modelo is not None and p["fuerza_timbre"] > 0:
        mc = pw.code_spectral_envelope(sp, SR, D)
        conv = modelo.convertir_mc(mc[:, DIMS])
        mc[:, DIMS] = mc[:, DIMS] + p["fuerza_timbre"] * (conv - mc[:, DIMS])
        sp = pw.decode_spectral_envelope(np.ascontiguousarray(mc), SR, fft)
    # 2. tubo vocal (desplaza formantes)
    lsp = np.log(sp + 1e-12)
    for i in range(len(lsp)):
        lsp[i] = np.interp(freqs / p["tracto"], freqs, lsp[i])
    # 3. brillo
    lsp += np.log(10 ** (p["brillo_db"] * (freqs / 4000) / 10))[None, :]
    sp = np.exp(lsp)
    sp *= energia / (sp.sum(1, keepdims=True) + 1e-12)
    # 4. aire
    ap = ap + (1 - ap) * p["aire"]
    # 5. tono: tu tono aprendido + ajuste + rango
    v = f0 > 0
    f = f0.copy()
    if modelo is not None:
        f = modelo.convertir_f0(f0)
    f[v] = entonacion(f, v, p["rango"], p["tono_st"])
    y = pw.synthesize(f, np.ascontiguousarray(sp), np.ascontiguousarray(np.clip(ap, 0.001, 1)), SR, FP)
    v = vocoder()
    if v is not None:   # la red neuronal reconstruye la voz: fuera el zumbido de WORLD
        y = v.revocodificar(y)
    return (y / (np.abs(y).max() + 1e-9) * 0.9).astype(np.float32)


# ---------------------------------------------------------------------------
# Estilos: desplazamientos sobre el ADN + acabado de sonido.
# Cambian CÓMO habla tu voz, nunca de quién es el timbre.
# ---------------------------------------------------------------------------
ESTILOS = {
    # narrador de historias cortas de redes: agudo, muy expresivo, rápido, cercano
    "narrador": dict(adn={"tono_st": +3.5, "rango": +0.6, "velocidad": +0.25, "brillo_db": +2.5, "aire": -0.03},
                     pausa_max=0.18, compresion=True, presencia_db=4.0),
}


def acabado(y, pausa_max=None, compresion=False, presencia_db=0.0):
    from scipy.signal import butter, lfilter
    y = y.astype(np.float64)
    if pausa_max:   # acortar silencios: ritmo apretado
        hop = int(SR * 0.01)
        e = np.array([np.sqrt((y[i:i + hop] ** 2).mean()) for i in range(0, len(y), hop)])
        sil = 20 * np.log10(e + 1e-9) < 20 * np.log10(e.max()) - 38
        keep, run = [], 0
        for i, s_ in enumerate(sil):
            run = run + 1 if s_ else 0
            if not s_ or run * 0.01 <= pausa_max:
                keep.append(i)
        y = np.concatenate([y[i * hop:(i + 1) * hop] for i in keep])
    if presencia_db:  # presencia 2-5 kHz: voz "delante"
        b, a = butter(2, [2000 / (SR / 2), 5000 / (SR / 2)], btype="band")
        y = y + (10 ** (presencia_db / 20) - 1) * lfilter(b, a, y)
    if compresion:  # compresor suave + limitador
        env = np.sqrt(np.convolve(y ** 2, np.ones(441) / 441, "same")) + 1e-6
        objetivo = np.percentile(env, 90)
        g = np.clip((objetivo / env) ** 0.5, 0.5, 3.0)
        g = np.convolve(g, np.ones(220) / 220, "same")
        y = np.tanh(1.3 * y * g) / np.tanh(1.3)
    return (y / (np.abs(y).max() + 1e-9) * 0.9).astype(np.float32)


def cmd_estilo(nombre, texto, salida=None):
    e = cargar(); est = ESTILOS[nombre]
    p = acotar({k: e["centro"][k] + est["adn"].get(k, 0) for k in ADN})
    y = render(texto, p, cargar_modelo())
    y = acabado(y, est.get("pausa_max"), est.get("compresion"), est.get("presencia_db", 0))
    salida = salida or os.path.join(DATOS, f"estilo_{nombre}.wav")
    sf.write(salida, y, SR)
    print(salida)


def entonacion(f, v, rango, tono_st):
    """
    Entonación por capas:
      - melodía de la frase (curva lenta, < ~3 Hz): se escala con 'rango' (expresividad)
      - micromovimientos (temblor natural, transiciones rápidas): se conservan tal cual
    Escalar la curva entera (método antiguo) exageraba también los micromovimientos,
    y eso sonaba a voz de dibujos animados.
    """
    lf = np.log(f[v])
    if os.environ.get("VOZ_ENTONACION_PLANA") or v.sum() < 10:   # método antiguo
        mu = lf.mean()
        return np.exp(mu + (lf - mu) * rango + tono_st * np.log(2) / 12)
    idx = np.where(v)[0]
    curva = np.interp(np.arange(len(f)), idx, lf)              # rellena los huecos sordos
    k = int(0.15 / (FP / 1000))                                # 150 ms
    lenta = np.convolve(np.pad(curva, k, mode="edge"), np.ones(k) / k, "same")[k:-k]
    micro = curva - lenta
    mu = lenta[v].mean()
    nueva = mu + (lenta - mu) * rango + micro + tono_st * np.log(2) / 12
    return np.exp(nueva[v])


def cargar_modelo():
    return Modelo.cargar(MODELO) if os.path.exists(MODELO) else None


FRASES = [
    "Hoy hace un día tranquilo, y me apetece dar un paseo antes de cenar.",
    "¿Sabes si la tienda de la esquina abre los domingos por la tarde?",
    "Me he acordado de ti esta mañana, al pasar por delante de la panadería.",
    "Si mañana no llueve, podemos ir al parque y llevar algo de comer.",
    "Lo siento, de verdad. No quería que las cosas salieran así.",
    "¡Qué buena noticia! Llevaba semanas esperando que me dijeras eso.",
]


# ---------------------------------------------------------------------------
# Comandos
# ---------------------------------------------------------------------------
def cmd_estado():
    e = cargar()
    print(f"Rondas votadas: {e['rondas']} · entrenamientos: {len(e['entrenamientos'])}")
    print(f"Modelo de timbre: {'sí' if os.path.exists(MODELO) else 'no (falta entrenar)'}  [{MODELO}]")
    if e["entrenamientos"]:
        u = e["entrenamientos"][-1]
        print(f"Último entrenamiento: {u['fecha']} · {u.get('archivos')} archivos · "
              f"{u.get('mejora_pct')} % más cerca de tu voz que la voz base")
    print("ADN actual:")
    for k, (ini, lo, hi, paso, desc) in ADN.items():
        print(f"  {k:<14} {e['centro'][k]:+7.3f}   (paso {e['pasos'][k]:.3f})  {desc}")
    if e["ronda_pendiente"]:
        print("Hay una ronda pendiente de voto:", e["ronda_pendiente"]["archivos"])


def cmd_entrenar(carpeta):
    e = cargar()
    m = tu_voz.entrenar_carpeta(carpeta, os.path.join(RAIZ, "texto_lectura.md"), TTS_DIR, MODELO)
    reg = dict(fecha=time.strftime("%Y-%m-%d %H:%M"), **getattr(m, "metricas", {}))
    e["entrenamientos"].append(reg)
    e["historial"].append(dict(tipo="entrenamiento", **reg))
    guardar(e)
    print("Entrenamiento registrado:", reg)


def cmd_ronda(texto=None):
    e = cargar()
    rng = np.random.default_rng(int(time.time()))
    texto = texto or FRASES[e["rondas"] % len(FRASES)]
    c = e["centro"]
    delta = {k: float(rng.normal(0, 1) * e["pasos"][k]) for k in ADN}
    A = acotar({k: c[k] + delta[k] for k in ADN})
    B = acotar({k: c[k] - delta[k] for k in ADN})      # variantes opuestas: comparación más informativa
    modelo = cargar_modelo()
    n = e["rondas"] + 1
    rutas = {}
    for nombre, p in (("A", A), ("B", B)):
        rutas[nombre] = os.path.join(DATOS, f"ronda{n:03d}_{nombre}.wav")
        sf.write(rutas[nombre], render(texto, p, modelo), SR)
    e["ronda_pendiente"] = dict(n=n, texto=texto, A=A, B=B, archivos=rutas)
    guardar(e)
    print(json.dumps(dict(ronda=n, texto=texto, archivos=rutas), ensure_ascii=False, indent=2))


def cmd_votar(voto, comentario=""):
    e = cargar()
    r = e["ronda_pendiente"]
    if not r:
        sys.exit("No hay ronda pendiente: ejecuta primero 'ronda'.")
    voto = voto.strip().upper()
    c_ant = dict(e["centro"])
    if voto in ("A", "B"):
        g = r[voto]
        # mover el centro hacia la ganadora (70 % del camino) y explorar algo más
        e["centro"] = acotar({k: c_ant[k] + 0.7 * (g[k] - c_ant[k]) for k in ADN})
        e["pasos"] = {k: min(e["pasos"][k] * 1.1, (ADN[k][2] - ADN[k][1]) / 4) for k in ADN}
    elif voto == "IGUAL":
        e["pasos"] = {k: max(e["pasos"][k] * 0.75, ADN[k][3] / 8) for k in ADN}  # buscar más fino
    else:
        sys.exit("Voto no válido: usa A, B o igual.")
    aplicados = {}
    for patron, empuje in COMENTARIOS:
        if comentario and re.search(patron, comentario.lower()):
            for k, d in empuje.items():
                aplicados[k] = aplicados.get(k, 0) + d
    if aplicados:
        e["centro"] = acotar({k: e["centro"][k] + aplicados.get(k, 0) for k in ADN})
    e["rondas"] += 1
    e["historial"].append(dict(tipo="voto", ronda=r["n"], fecha=time.strftime("%Y-%m-%d %H:%M"),
                               texto=r["texto"], voto=voto, comentario=comentario,
                               empujes_comentario=aplicados, centro_antes=c_ant,
                               centro_despues=e["centro"]))
    e["ronda_pendiente"] = None
    guardar(e)
    print(f"Voto {voto} registrado (ronda {r['n']}).")
    if aplicados:
        print("Comentario entendido como:", aplicados)
    cambios = {k: round(e['centro'][k] - c_ant[k], 3) for k in ADN if abs(e['centro'][k] - c_ant[k]) > 1e-6}
    print("Cambios en la voz:", cambios or "ninguno (pasos más finos para la próxima ronda)")


def cmd_deshacer():
    e = cargar()
    for i in range(len(e["historial"]) - 1, -1, -1):
        h = e["historial"][i]
        if h["tipo"] == "voto":
            e["centro"] = h["centro_antes"]; e["rondas"] -= 1
            e["historial"].pop(i); guardar(e)
            print(f"Deshecho el voto de la ronda {h['ronda']}."); return
    print("No hay votos que deshacer.")


def cmd_decir(texto, salida=None):
    e = cargar()
    salida = salida or os.path.join(DATOS, "decir.wav")
    sf.write(salida, render(texto, e["centro"], cargar_modelo()), SR)
    print(salida)


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] == "estado":
        cmd_estado()
    elif a[0] == "entrenar":
        cmd_entrenar(a[1])
    elif a[0] == "ronda":
        cmd_ronda(a[1] if len(a) > 1 else None)
    elif a[0] == "votar":
        cmd_votar(a[1], a[2] if len(a) > 2 else "")
    elif a[0] == "decir":
        cmd_decir(a[1], a[2] if len(a) > 2 else None)
    elif a[0] == "estilo":
        cmd_estilo(a[1], a[2], a[3] if len(a) > 3 else None)
    elif a[0] == "deshacer":
        cmd_deshacer()
    else:
        print(__doc__)
