"""
Narrador de series: convierte episodios escritos en texto en audios terminados
con tu voz, emociones, voces de personajes y subtítulos.

Uso:
  python narrar.py <carpeta_refs> <carpeta_salida> episodio1.md [episodio2.md ...]

Por cada episodio sale: <nombre>.mp3 (volumen normalizado a -16 LUFS, el de
YouTube y TikTok), <nombre>.srt (subtítulos) y <nombre>_informe.json.
Cada frase hecha se guarda en <carpeta_salida>/.frases: si se corta, al volver a
lanzarlo sigue donde iba, y si cambias una frase solo se rehace esa.

Formato del episodio (ver voz/neuronal/ejemplo_episodio.md):

  # Título                       (se narra al principio; '#' sin título = no se narra)
  @personaje Tomás: -3           (voz del personaje: semitonos sobre tu voz; - grave, + aguda)
  @tomas: 1 3                    (tomas por frase: narración, frases con emoción)

  Párrafo narrado normal.                        -> emoción "narrador"
  [tension] Párrafo con emoción. [grito] ¡Y cambia a mitad!
  Tomás [miedo]: ¿Hay alguien ahí?               -> diálogo con voz de Tomás
  Tomás: Soy yo.                                 -> diálogo, emoción "calma"
  ---                                            -> cambio de escena (pausa larga)

Emociones: ver OBJ en director.py (narrador, calma, tension, frialdad, enfado,
indignacion, grito, alegria, euforia, humor, nervios, miedo, tristeza, llanto,
susurro, ternura, cansancio).
"""
import sys, os, re, json, hashlib, subprocess
import numpy as np, soundfile as sf, librosa

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from director import OBJ, SR  # noqa: E402

MAX_CHARS = 180          # trozos cortos: el modelo es más estable
PAUSA_PARRAFO = 0.55
PAUSA_ESCENA = 1.6


def leer_episodio(ruta):
    """Devuelve (titulo, personajes, tomas, lista de bloques)."""
    personajes, tomas, titulo = {}, (1, 3), None
    bloques = []                       # ("frase", emo, texto, voz, personaje) | ("pausa", s)
    for linea in open(ruta, encoding="utf-8"):
        l = linea.strip()
        if not l:
            continue
        if l.startswith("#"):
            titulo = l.lstrip("#").strip() or None
            continue
        m = re.match(r"@personaje\s+(.+?)\s*:\s*([+-]?\d+)", l)
        if m:
            personajes[m.group(1).strip()] = int(m.group(2)); continue
        m = re.match(r"@tomas\s*:\s*(\d+)\s+(\d+)", l)
        if m:
            tomas = (int(m.group(1)), int(m.group(2))); continue
        if l.startswith("@"):
            continue
        if re.fullmatch(r"-{3,}|\*{3,}", l):
            bloques.append(("pausa", PAUSA_ESCENA)); continue
        voz, quien, emo = 0, None, "narrador"
        m = re.match(r"^([A-ZÁÉÍÓÚÑ][\wáéíóúñ ]{0,25}?)\s*(\[\w+\])?\s*:\s*(.+)$", l)
        if m and m.group(1).strip() in personajes:
            quien = m.group(1).strip(); voz = personajes[quien]; emo = "calma"
            if m.group(2):
                emo = m.group(2)[1:-1]
            l = m.group(3)
            l = l.lstrip("—–- ").strip()
        # etiquetas dentro del párrafo
        for trozo in re.split(r"(\[\w+\])", l):
            if re.fullmatch(r"\[\w+\]", trozo):
                emo = trozo[1:-1]; continue
            for t in trocear(trozo):
                if emo not in OBJ:
                    raise SystemExit(f"Emoción desconocida '{emo}' en: {linea.strip()}")
                bloques.append(("frase", emo, t, voz, quien))
        bloques.append(("pausa", PAUSA_PARRAFO))
    return titulo, personajes, tomas, bloques


def trocear(texto):
    frases = [f.strip() for f in re.split(r"(?<=[.!?…])\s+", texto.strip()) if f.strip()]
    out, cur = [], ""
    for f in frases:
        if cur and len(cur) + 1 + len(f) > MAX_CHARS:
            out.append(cur); cur = f
        else:
            cur = (cur + " " + f).strip()
    if cur:
        out.append(cur)
    # frases sueltas muy largas: cortar por comas
    res = []
    for f in out:
        while len(f) > MAX_CHARS * 1.4 and "," in f[40:MAX_CHARS]:
            k = f.rfind(",", 40, MAX_CHARS) + 1
            res.append(f[:k].strip()); f = f[k:].strip()
        res.append(f)
    return [r for r in res if re.search(r"\w", r)]


def srt_tiempo(t):
    h, r = divmod(int(t * 1000), 3600000); m, r = divmod(r, 60000); s, ms = divmod(r, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def narrar(director, ruta, salida_dir):
    nombre = os.path.splitext(os.path.basename(ruta))[0]
    titulo, personajes, (t_narr, t_emo), bloques = leer_episodio(ruta)
    if titulo:
        bloques = [("frase", "narrador", titulo if titulo[-1] in ".!?…" else titulo + ".", 0, None), ("pausa", 1.0)] + bloques
    cache = os.path.join(salida_dir, ".frases"); os.makedirs(cache, exist_ok=True)
    frases = [b for b in bloques if b[0] == "frase"]
    print(f"== {nombre}: {len(frases)} frases, {sum(len(b[2]) for b in frases)} caracteres", flush=True)
    partes, subs, informe, t = [], [], [], 0.0
    hechas = 0
    for b in bloques:
        if b[0] == "pausa":
            partes.append(np.zeros(int(SR * b[1]))); t += b[1]; continue
        _, emo, texto, voz, quien = b
        clave = hashlib.sha1(json.dumps([emo, texto, voz, OBJ[emo]], ensure_ascii=False).encode()).hexdigest()[:16]
        wav, meta = os.path.join(cache, clave + ".wav"), os.path.join(cache, clave + ".json")
        hechas += 1
        if os.path.exists(wav):
            y, _ = sf.read(wav); info = json.load(open(meta))
        else:
            print(f"[{hechas}/{len(frases)}] [{emo}{' ' + quien if quien else ''}] {texto}", flush=True)
            tomas = t_narr if emo in ("narrador", "calma") and not voz else t_emo
            p, toma, y, info = director.frase(emo, texto, tomas, voz)
            y, _ = librosa.effects.trim(y, top_db=40)
            info = dict(info, toma=toma, puntos=round(float(p), 2))
            sf.write(wav, y.astype(np.float32), SR); json.dump(info, open(meta, "w"))
        g, antes, despues = OBJ[emo][4:7]
        partes.append(np.zeros(int(SR * antes))); t += antes
        subs.append((t, t + len(y) / SR, (quien + ": " if quien else "") + texto))
        partes.append(y * 10 ** (g / 20)); t += len(y) / SR
        partes.append(np.zeros(int(SR * despues))); t += despues
        informe.append(dict(emocion=emo, personaje=quien, texto=texto, **info))
    z = np.concatenate(partes)
    z = np.tanh(1.6 * z / (np.abs(z).max() + 1e-9)) / np.tanh(1.6) * 0.92
    base = os.path.join(salida_dir, nombre)
    sf.write(base + ".wav", z.astype(np.float32), SR)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", base + ".wav",
                    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-b:a", "160k", base + ".mp3"], check=True)
    os.remove(base + ".wav")
    with open(base + ".srt", "w", encoding="utf-8") as f:
        for i, (a, b2, txt) in enumerate(subs, 1):
            f.write(f"{i}\n{srt_tiempo(a)} --> {srt_tiempo(b2)}\n{txt}\n\n")
    json.dump(informe, open(base + "_informe.json", "w"), ensure_ascii=False, indent=1)
    print(f"== {nombre}: {len(z) / SR / 60:.1f} min -> {base}.mp3", flush=True)


if __name__ == "__main__":
    from director import Director, APRENDIDO
    refs, salida = sys.argv[1], sys.argv[2]
    os.makedirs(salida, exist_ok=True)
    for ruta in sys.argv[3:]:          # comprobar el formato de todos antes de empezar
        leer_episodio(ruta)
    d = Director(refs)
    for ruta in sys.argv[3:]:
        narrar(d, ruta, salida)
        json.dump(d.aprendido, open(APRENDIDO, "w"), indent=1)
