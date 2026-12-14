#!/usr/bin/env bash
# Une los segmentos FFV1 renderizados y añade la pista de audio original.
# Uso: tools/mux.sh <video_original.mov> [salida.mp4]
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$1"; OUT="${2:-entrega/reconstruccion_1080x1920_30fps.mp4}"
mkdir -p "$(dirname "$OUT")"
ls build/segments/seg_*.mkv | sort | sed "s/^/file '..\//; s/$/'/" > build/concat.txt
sed -i "s#file '../#file '../#" build/concat.txt
ffmpeg -y -f concat -safe 0 -i build/concat.txt -i "$SRC" \
  -map 0:v:0 -map 1:a:0 -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -r 30 \
  -profile:v high -level 4.2 -movflags +faststart -c:a aac -b:a 192k -shortest "$OUT"
