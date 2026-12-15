#!/usr/bin/env bash
# Gera os ativos da marca no frontend a partir dos SVGs desta pasta.
# Requer ImageMagick 7 com librsvg. Uso: docs/brand-kit/export.sh
set -euo pipefail

kit="$(cd "$(dirname "$0")" && pwd)"
public="$kit/../../frontend/public"
assets="$kit/../../frontend/src/assets"

# png <svg> <tamanho> <destino> [opções extras do magick]
png() {
  local svg="$1" size="$2" out="$3"
  shift 3
  magick -background none -density 600 "$kit/$svg" -resize "${size}x${size}" "$@" -depth 8 -strip "$out"
}

png colabtask-icon.svg      192 "$public/icon-192.png"
png colabtask-icon.svg      512 "$public/icon-512.png"
png colabtask-icon-full.svg 512 "$public/icon-512-maskable.png" -alpha off
png colabtask-icon-full.svg 180 "$public/apple-touch-icon.png" -alpha off
png colabtask-favicon.svg    32 "$public/favicon-32.png"
# O Android usa só a transparência do badge: símbolo branco, com margem, em fundo transparente
png colabtask-mark-mono.svg  84 "$public/badge-96.png" -fill white -colorize 100 -gravity center -extent 96x96

cp "$kit/colabtask-favicon.svg"     "$public/favicon.svg"
cp "$kit/colabtask-mark.svg"        "$assets/colabtask-mark.svg"
cp "$kit/empty-all-caught-up.svg"   "$assets/empty-all-caught-up.svg"
