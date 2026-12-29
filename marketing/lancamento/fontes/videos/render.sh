#!/bin/sh
# Monta e renderiza um vídeo. Uso: ./render.sh <id> [draft|looks|delivery]
# Os ids estão em videos.mjs. Precisa de Node 22 (o npx baixa um temporário) e do FFmpeg.
cd "$(dirname "$0")"
id=$1; q=${2:-looks}
node montar.mjs "$id" || exit 1
mkdir -p saida
( cd proj/$id && npx -y -p node@22 -p hyperframes@0.8.61 hyperframes render --quality $q --fps 30 --video-frame-format png --output ../../saida/$id.mp4 )
