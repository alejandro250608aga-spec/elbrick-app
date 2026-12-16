"""
Voz neuronal (Chatterbox multilingüe, Resemble AI, licencia MIT) con TU voz como referencia.
Genera frase a frase y las une con pausas cortas. Incluye la marca de agua inaudible de
Chatterbox (Perth), que identifica el audio como generado por IA.

Uso: python chatterbox_lote.py <referencia_tu_voz.wav> <salida.wav> <expresividad 0-1> <cfg 0-1> '["frase 1", "frase 2"]'
  expresividad ~0.7 y cfg ~0.3: estilo narrador (más vivo y ágil)
  expresividad ~0.5 y cfg ~0.5: estilo normal
Requisitos: pip install chatterbox-tts "setuptools<81" ; acceso a huggingface.co
"""
import sys, json, torch, torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
torch.set_num_threads(4)
ref, out, exag, cfg = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
frases = json.loads(sys.argv[5])
m = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
trozos = []
for f in frases:
    w = m.generate(f, language_id="es", audio_prompt_path=ref, exaggeration=exag, cfg_weight=cfg)
    trozos += [w, torch.zeros(1, int(m.sr * 0.25))]
ta.save(out, torch.cat(trozos, 1), m.sr)
print("ok", out)
