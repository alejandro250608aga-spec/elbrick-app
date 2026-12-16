"""
Vocoder neuronal (Vocos 22 kHz, modelo de sherpa-onnx descargado de GitHub).

Sustituye la reconstrucción "matemática" de WORLD (zumbido metálico) por una
red entrenada con voces humanas reales: genera de forma natural la fase,
el aire y los armónicos.

    voz (cualquier origen) -> espectrograma mel (80 bandas) -> Vocos -> voz

Uso como módulo:  from vocoder import Vocoder; v = Vocoder(ruta_onnx); y = v.revocodificar(x)
"""
import numpy as np
import librosa
import onnxruntime as ort

SR, N_FFT, HOP, WIN, N_MELS = 22050, 1024, 256, 1024, 80


class Vocoder:
    def __init__(self, ruta_onnx, fmax=8000.0):
        so = ort.SessionOptions(); so.intra_op_num_threads = 4
        self.s = ort.InferenceSession(ruta_onnx, so)
        self.fb = librosa.filters.mel(sr=SR, n_fft=N_FFT, n_mels=N_MELS, fmin=0.0, fmax=fmax)

    def mel(self, x):
        S = np.abs(librosa.stft(x.astype(np.float32), n_fft=N_FFT, hop_length=HOP, win_length=WIN,
                                window="hann", center=True, pad_mode="reflect"))
        return np.log(np.clip(self.fb @ S, 1e-5, None)).astype(np.float32)

    def generar(self, mel):
        mag, cx, sy = self.s.run(None, {"mels": mel[None].astype(np.float32)})
        spec = mag[0] * (cx[0] + 1j * sy[0])
        return librosa.istft(spec, hop_length=HOP, win_length=WIN, n_fft=N_FFT, window="hann", center=True)

    def revocodificar(self, x):
        y = self.generar(self.mel(x))
        n = min(len(x), len(y))
        y = y[:n]
        return (y / (np.abs(y).max() + 1e-9) * 0.9).astype(np.float32)
