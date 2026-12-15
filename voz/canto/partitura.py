"""
Parte 1 · Partitura
- Formato de partitura legible (texto) <-> lista de notas
- Silabeo del español con detección de sílaba tónica
- Generador de melodías originales que coloca las tónicas en tiempos fuertes

Formato de partitura (.txt):
    titulo  La-la-la de prueba
    tempo   84            # negras por minuto
    compas  4/4
    tonalidad Re menor
    # nota   duración(tiempos)  sílaba   dinámica   [tónica]
    D3       1                  la       mf
    F3       0.5                la       mf         *
    -        1                                       # silencio
    A3       1                  _                    # "_" = continúa la sílaba anterior (melisma)
"""
import re
import numpy as np

# ---------------------------------------------------------------------------
# Notas
# ---------------------------------------------------------------------------
NOMBRES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
SOLFEO = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"]
BEMOL = {"Db": "C#", "Eb": "D#", "Gb": "F#", "Ab": "G#", "Bb": "A#"}


def nota_a_midi(n):
    m = re.fullmatch(r"([A-G][#b]?)(-?\d)", n)
    if not m:
        raise ValueError(f"nota no válida: {n}")
    nombre, octava = m.group(1), int(m.group(2))
    nombre = BEMOL.get(nombre, nombre)
    return NOMBRES.index(nombre) + 12 * (octava + 1)


def midi_a_nota(m):
    return f"{NOMBRES[m % 12]}{m // 12 - 1}"


def midi_a_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def hz_a_midi(f):
    return 69 + 12 * np.log2(f / 440.0)


# ---------------------------------------------------------------------------
# Partitura
# ---------------------------------------------------------------------------
class Nota:
    def __init__(self, midi, dur, silaba="", dinamica="mf", tonica=False):
        self.midi, self.dur, self.silaba, self.dinamica, self.tonica = midi, dur, silaba, dinamica, tonica

    @property
    def silencio(self):
        return self.midi is None

    def __repr__(self):
        return f"{'-' if self.silencio else midi_a_nota(self.midi)}:{self.dur}:{self.silaba}"


class Partitura:
    def __init__(self, notas, tempo=84, compas=(4, 4), titulo="", tonalidad=""):
        self.notas, self.tempo, self.compas, self.titulo, self.tonalidad = notas, tempo, compas, titulo, tonalidad

    @property
    def seg_por_tiempo(self):
        return 60.0 / self.tempo

    def tiempos(self):
        """(inicio_s, dur_s, nota) por nota."""
        t, out = 0.0, []
        for n in self.notas:
            d = n.dur * self.seg_por_tiempo
            out.append((t, d, n)); t += d
        return out

    def guardar(self, ruta):
        L = [f"titulo    {self.titulo}", f"tempo     {self.tempo}",
             f"compas    {self.compas[0]}/{self.compas[1]}", f"tonalidad {self.tonalidad}",
             "# nota  dur   sílaba      din  tónica"]
        pos = 0.0
        for n in self.notas:
            if abs(pos % self.compas[0]) < 1e-9:
                L.append(f"# --- compás {int(pos // self.compas[0]) + 1}")
            nombre = "-" if n.silencio else midi_a_nota(n.midi)
            L.append(f"{nombre:<6}  {n.dur:<4g}  {n.silaba:<10}  {'' if n.silencio else n.dinamica:<3}  {'*' if n.tonica else ''}".rstrip())
            pos += n.dur
        open(ruta, "w").write("\n".join(L) + "\n")

    @staticmethod
    def cargar(ruta):
        meta, notas = {}, []
        for linea in open(ruta):
            linea = re.split(r"(?:^|\s)#", linea)[0].strip()   # "#" de comentario, no de sostenido
            if not linea:
                continue
            p = linea.split()
            if p[0] in ("titulo", "tempo", "compas", "tonalidad"):
                meta[p[0]] = " ".join(p[1:]); continue
            midi = None if p[0] == "-" else nota_a_midi(p[0])
            dur = float(p[1])
            resto = p[2:]
            tonica = "*" in resto
            resto = [x for x in resto if x != "*"]
            sil = resto[0] if resto else ""
            din = resto[1] if len(resto) > 1 else "mf"
            notas.append(Nota(midi, dur, sil, din, tonica))
        num, den = (int(x) for x in meta.get("compas", "4/4").split("/"))
        return Partitura(notas, float(meta.get("tempo", 84)), (num, den),
                         meta.get("titulo", ""), meta.get("tonalidad", ""))


# ---------------------------------------------------------------------------
# Silabeo del español
# ---------------------------------------------------------------------------
FUERTES = set("aeoáéíóú")
DEBILES = set("iuü")
VOCALES = FUERTES | DEBILES
ACENTUADAS = set("áéíóú")
GRUPOS = {"pl", "pr", "bl", "br", "fl", "fr", "cl", "cr", "gl", "gr", "dr", "tr", "tl", "kr", "kl"}
DIGRAFOS = {"ch", "ll", "rr"}


def _unidades(p):
    """Divide en unidades fonológicas: dígrafos, 'qu'/'gu' ante e/i, 'y' vocálica."""
    u, i = [], 0
    while i < len(p):
        d = p[i:i + 2]
        if d in DIGRAFOS:
            u.append(d); i += 2; continue
        if d in ("qu", "gu") and i + 2 < len(p) and p[i + 2] in "eiéí":
            u.append(d); i += 2; continue
        u.append(p[i]); i += 1
    # 'y' es vocal (débil) al final de palabra o entre consonantes
    for k, x in enumerate(u):
        if x == "y":
            fin = k == len(u) - 1
            entre_c = (k > 0 and u[k - 1] not in VOCALES) and (k + 1 < len(u) and u[k + 1] not in VOCALES)
            if fin or entre_c:
                u[k] = "y·"
    return u


def _es_vocal(x):
    return x in VOCALES or x == "y·"


def _hiato(a, b):
    a = "i" if a == "y·" else a
    b = "i" if b == "y·" else b
    if a in FUERTES and b in FUERTES and a not in "íú" and b not in "íú":
        return True                       # fuerte + fuerte
    if a in "íú" or b in "íú":
        return True                       # débil acentuada rompe el diptongo
    return False


def silabear_palabra(palabra):
    p = palabra.lower()
    u = _unidades(p)
    # núcleos: secuencias de vocales, partidas por hiatos
    nucleos = []  # (inicio, fin) en índices de unidades
    i = 0
    while i < len(u):
        if _es_vocal(u[i]):
            j = i
            while j + 1 < len(u) and _es_vocal(u[j + 1]) and not _hiato(u[j], u[j + 1]):
                j += 1
            nucleos.append((i, j)); i = j + 1
        else:
            i += 1
    if not nucleos:
        return [palabra]
    cortes = []
    for (a0, a1), (b0, b1) in zip(nucleos, nucleos[1:]):
        cons = u[a1 + 1:b0]
        n = len(cons)
        if n == 0:
            corte = b0
        elif n == 1:
            corte = b0 - 1
        elif n == 2:
            corte = b0 - 2 if "".join(cons) in GRUPOS else b0 - 1
        elif n == 3:
            corte = b0 - 2 if "".join(cons[1:]) in GRUPOS else b0 - 1
        else:
            corte = b0 - 2
        # la 'h' intervocálica no rompe la regla, se queda con la vocal siguiente
        cortes.append(corte)
    sil, prev = [], 0
    for c in cortes:
        sil.append(u[prev:c]); prev = c
    sil.append(u[prev:])
    return ["".join(x.replace("·", "") for x in s) for s in sil]


def tonica(silabas):
    """Índice de la sílaba tónica (reglas del español)."""
    for k, s in enumerate(silabas):
        if any(ch in ACENTUADAS for ch in s):
            return k
    if len(silabas) == 1:
        return 0
    ultima = silabas[-1].lower()
    return len(silabas) - 2 if ultima[-1] in "aeiouns" else len(silabas) - 1


# palabras átonas: no llevan acento musical
ATONAS = {"el", "la", "los", "las", "un", "una", "y", "e", "o", "u", "de", "del", "a", "al", "en",
          "con", "por", "para", "que", "se", "me", "te", "le", "lo", "les", "nos", "mi", "tu", "su",
          "sin", "si", "ni", "pero"}


def silabear_texto(texto):
    """Lista de (sílaba, es_tónica, fin_de_palabra, puntuación_tras)."""
    out = []
    for m in re.finditer(r"([\wáéíóúüñÁÉÍÓÚÜÑ]+)([^\wáéíóúüñÁÉÍÓÚÜÑ]*)", texto):
        palabra, punt = m.group(1), m.group(2).strip()
        sil = silabear_palabra(palabra)
        t = None if palabra.lower() in ATONAS else tonica(sil)
        for k, s in enumerate(sil):
            out.append((s, k == t, k == len(sil) - 1, punt if k == len(sil) - 1 else ""))
    return out


# ---------------------------------------------------------------------------
# Generador de melodías originales
# ---------------------------------------------------------------------------
ESCALAS = {"menor": [0, 2, 3, 5, 7, 8, 10], "mayor": [0, 2, 4, 5, 7, 9, 11]}


def _escala_midi(tonica_midi, modo, lo, hi):
    grados = ESCALAS[modo]
    notas = [tonica_midi + 12 * o + g for o in range(-3, 4) for g in grados]
    return sorted(n for n in notas if lo <= n <= hi)


def _ritmo_para_silabas(sil, compas=4, rng=None):
    """Duraciones que hacen caer las tónicas en tiempos (mejor si son fuertes)."""
    durs, pos = [], 0.0
    for i, (s, ton, fin_pal, punt) in enumerate(sil):
        ultima = i == len(sil) - 1
        siguiente_ton = (not ultima) and sil[i + 1][1]
        opciones = [0.5, 1.0, 1.0, 1.5, 2.0] if (punt or ton) else [0.5, 0.5, 1.0, 1.0]
        rng.shuffle(opciones)
        if ultima:
            d = compas - (pos % compas)            # cierra el compás
            d = d if d >= 1.5 else d + compas
        else:
            d = opciones[0]
            if siguiente_ton:                          # la tónica siguiente cae en tiempo
                for o in sorted(set(opciones), key=lambda o: ((pos + o) % 2 != 0, (pos + o) % 1 != 0, rng.random())):
                    d = o; break
            if punt and punt in ",.;:!?":            # respiración tras puntuación
                d = max(d, 1.0)
        durs.append(d); pos += d
    return durs


def generar_melodia(silabas, centro_hz=140, modo="menor", seed=0, tempo=84):
    """Melodía original en el registro de la voz (centro_hz = tono medio hablado)."""
    rng = np.random.default_rng(seed)
    centro = int(round(hz_a_midi(centro_hz)))
    ton = centro - ((centro - 2) % 12) if modo == "menor" else centro - (centro % 12)  # Re / Do cercano
    escala = _escala_midi(ton, modo, centro - 5, centro + 9)   # tesitura cómoda
    idx_ton = [k for k, n in enumerate(escala) if (n - ton) % 12 == 0]
    k = min(idx_ton, key=lambda k: abs(escala[k] - centro))
    durs = _ritmo_para_silabas(silabas, rng=rng)
    notas, n_sil = [], len(silabas)
    for i, ((s, es_ton, fin_pal, punt), d) in enumerate(zip(silabas, durs)):
        progreso = i / max(1, n_sil - 1)
        if i > 0:
            # arco: sube hacia el centro de la frase y baja al final
            tendencia = 1 if progreso < 0.6 else -1
            r = rng.random()
            paso = 1 if r < 0.62 else (2 if r < 0.9 else 3)
            if rng.random() < 0.25:
                tendencia *= -1
            if es_ton and rng.random() < 0.5:
                paso += 1                          # las tónicas, algo más arriba
            nk = k + tendencia * paso
            if nk < 0 or nk > len(escala) - 1:          # rebota en los límites del registro
                nk = k - tendencia * paso
            nk = int(np.clip(nk, 0, len(escala) - 1))
            if nk == k and rng.random() < 0.7:          # pocas notas repetidas
                nk = int(np.clip(k + (1 if k < len(escala) // 2 else -1), 0, len(escala) - 1))
            k = nk
        if i == n_sil - 1:                         # cadencia en la tónica
            k = min(idx_ton, key=lambda j: abs(j - k))
        din = "f" if es_ton else "mf"
        notas.append(Nota(escala[k], d, s, din, es_ton))
        if punt and punt in ".;:!?" and i < n_sil - 1:
            notas.append(Nota(None, 1.0))           # silencio para respirar
    tonalidad = f"{SOLFEO[ton % 12]} {modo}"
    return Partitura(notas, tempo, (4, 4), tonalidad=tonalidad)
