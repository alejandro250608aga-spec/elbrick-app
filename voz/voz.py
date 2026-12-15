import sherpa_onnx, numpy as np, soundfile as sf
d="models/vits-piper-es_MX-claude-high/"
cfg=sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=sherpa_onnx.OfflineTtsVitsModelConfig(
 model=d+"es_MX-claude-high.onnx",tokens=d+"tokens.txt",data_dir=d+"espeak-ng-data",noise_scale=0.75,noise_scale_w=0.9,length_scale=1.0),num_threads=4))
tts=sherpa_onnx.OfflineTts(cfg)
rng=np.random.default_rng(7)
# (texto, velocidad, pausa_después_s, volumen)
frases=[("Hola.",0.85,0.6,0.8),
("Perdona la hora, no sabía si estarías despierto.",0.95,0.5,0.9),
("Llevo un rato dándole vueltas a algo...",0.85,0.9,0.75),
("y creo que te debía una explicación.",0.9,0.7,0.85),
("No sé muy bien por dónde empezar.",0.8,1.1,0.7),
("Bueno. Sí lo sé.",1.0,0.4,0.95),
("Lo siento.",0.75,1.2,0.65)]
sr=22050; out=[]
def respiracion(sr,dur):
    n=int(sr*dur); x=rng.normal(0,1,n)
    x=np.convolve(x,np.ones(30)/30,'same')  # suaviza: soplo
    env=np.sin(np.linspace(0,np.pi,n))**2
    return (x*env*0.04).astype(np.float32)
for t,sp,p,v in frases:
    a=tts.generate(t,sid=0,speed=sp); sr=a.sample_rate
    s=np.array(a.samples,dtype=np.float32)*v
    out.append(respiracion(sr,rng.uniform(0.35,0.5)))
    out.append(s)
    out.append(np.zeros(int(sr*p),np.float32))
y=np.concatenate(out); y+=rng.normal(0,0.0015,len(y)).astype(np.float32)  # ruido de sala
y/=np.max(np.abs(y))*1.1
sf.write("voz_demo.wav",y,sr); print(sr,len(y)/sr)
