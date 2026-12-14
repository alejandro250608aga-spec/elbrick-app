"""Hoja comparativa referencia | render para los fotogramas de un directorio de QC.
uso: python3 tools/compare.py ref.mov qc/v1 out_prefix [por_hoja]"""
import sys, os, glob, subprocess
from PIL import Image, ImageDraw
ref, qdir, outp = sys.argv[1:4]
per = int(sys.argv[4]) if len(sys.argv) > 4 else 6
files = sorted(glob.glob(os.path.join(qdir, 'f*.png')))
W, H = 270, 480
tiles = []
for f in files:
    n = int(os.path.basename(f)[1:5])
    rp = f'/tmp/_ref_{n}.png'
    if not os.path.exists(rp):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', ref, '-vf', f'select=eq(n\\,{n})', '-frames:v', '1', rp])
    a = Image.open(rp).convert('RGB').resize((W, H)); b = Image.open(f).convert('RGB').resize((W, H))
    t = Image.new('RGB', (W * 2 + 6, H + 22), (20, 20, 20)); t.paste(a, (0, 22)); t.paste(b, (W + 6, 22))
    ImageDraw.Draw(t).text((4, 4), f'frame {n}  t={n/30:.2f}s   REF | RENDER', fill=(255, 255, 0))
    tiles.append(t)
for k in range(0, len(tiles), per):
    group = tiles[k:k + per]; cols = 3
    rows = (len(group) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * group[0].width, rows * group[0].height), (0, 0, 0))
    for i, t in enumerate(group): sheet.paste(t, ((i % cols) * t.width, (i // cols) * t.height))
    sheet.save(f'{outp}_{k // per}.png')
print(len(tiles))
