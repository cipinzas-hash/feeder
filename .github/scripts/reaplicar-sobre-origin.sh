#!/usr/bin/env bash
# Reintento de push SEGURO para los workflows que commitean datos (#46).
# Reemplaza a `git reset --soft origin/main`: ese comando deja el índice con el árbol VIEJO del checkout, así que el commit siguiente
# revierte todo lo que otros commits cambiaron en main mientras corría el job (así se borraron archivos de otra sonda).
# Acá se guardan SOLO los archivos del último commit de este job, se baja el árbol a la punta nueva y se reaplican esos archivos.
# Uso: reaplicar-sobre-origin.sh [ref]   (por defecto origin/main). Después el workflow vuelve a commitear lo que quedó en el índice.
set -u
ref="${1:-origin/main}"
mis=$(git diff --name-only HEAD~1 HEAD)
tmp=$(mktemp -d)
for f in $mis; do
  if [ -e "$f" ]; then mkdir -p "$tmp/$(dirname "$f")"; cp -a "$f" "$tmp/$f"; fi
done
git reset -q --hard "$ref"
for f in $mis; do
  if [ -e "$tmp/$f" ]; then mkdir -p "$(dirname "$f")"; cp -a "$tmp/$f" "$f"; git add -f -- "$f"; fi
done
rm -rf "$tmp"
