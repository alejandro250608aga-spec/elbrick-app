"""
Biblioteca de emociones de tu voz neuronal (Chatterbox multilingüe).

Cada emoción usa como referencia un fragmento de TU voz grabado con esa emoción
(párrafos del texto de lectura) + un nivel de intensidad del modelo:
  - exageracion (0–1.5): cuánto se marca la emoción
  - cfg (0–1): bajo = ritmo más libre y vivo; alto = más pausado y controlado

Las emociones que no grabaste (grito, llanto, miedo...) se aproximan con la
referencia más cercana y más intensidad; quedan mucho mejor si grabas una
muestra de cada una (ver texto_emociones.md).

Uso:
  python emociones.py <carpeta_referencias> <salida.wav> guion.json
  guion.json: [["calma", "texto..."], ["enfado", "texto..."], ...]
  Una referencia por emoción: <carpeta_referencias>/<emocion>.wav (10 s de tu voz).
"""
import sys, json, os
import torch, torchaudio as ta

# emoción -> (referencia, exageración, cfg, pausa tras la frase en s)
EMOCIONES = {
    "calma":     ("calma", 0.45, 0.50, 0.35),
    "narrador":  ("humor", 0.70, 0.30, 0.25),
    "alegria":   ("alegria", 0.80, 0.30, 0.25),
    "euforia":   ("alegria", 1.10, 0.25, 0.20),
    "humor":     ("humor", 0.70, 0.35, 0.30),
    "nervios":   ("nervios", 0.85, 0.25, 0.15),
    "cansancio": ("cansancio", 0.50, 0.60, 0.50),
    "tristeza":  ("tristeza", 0.70, 0.55, 0.60),
    "llanto":    ("tristeza", 1.10, 0.60, 0.70),   # sin muestra propia: aproximado
    "enfado":    ("enfado", 0.90, 0.35, 0.30),
    "grito":     ("enfado", 1.30, 0.25, 0.30),     # sin muestra propia: aproximado
    "susurro":   ("susurro", 0.50, 0.50, 0.40),
    "miedo":     ("nervios", 1.00, 0.40, 0.40),    # sin muestra propia: aproximado
    "ternura":   ("ternura", 0.55, 0.50, 0.40),
}
# párrafo del texto de lectura de donde sale cada referencia
PARRAFO_REF = {"calma": "13", "alegria": "08", "humor": "21", "nervios": "18", "cansancio": "09",
               "tristeza": "11", "enfado": "10", "susurro": "12", "ternura": "22"}


def generar(carpeta_refs, salida, guion):
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    torch.set_num_threads(4)
    m = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
    trozos = []
    for emocion, texto in guion:
        ref, ex, cfg, pausa = EMOCIONES[emocion]
        w = m.generate(texto, language_id="es", audio_prompt_path=os.path.join(carpeta_refs, ref + ".wav"),
                       exaggeration=ex, cfg_weight=cfg)
        trozos += [w, torch.zeros(1, int(m.sr * pausa))]
        print(f"[{emocion}] {texto[:50]}", flush=True)
    ta.save(salida, torch.cat(trozos, 1), m.sr)


if __name__ == "__main__":
    generar(sys.argv[1], sys.argv[2], json.load(open(sys.argv[3], encoding="utf-8")))
