#!/usr/bin/env bash
# Rebuilds src/assets/material-symbols-rounded.woff2 with only the icons the
# app uses. Run after adding a new icon name. Needs Python fontTools
# (pip install fonttools brotli).
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
src=node_modules/material-symbols/material-symbols-rounded.woff2

# Every quoted snake_case or lowercase word in the app is a candidate; words
# that are not icon names are skipped by icon_glyphs.py.
grep -rhoE "'[a-z][a-z0-9]*(_[a-z0-9]+)*'|>[[:space:]]*[a-z][a-z0-9_]+[[:space:]]*<" src --include='*.ts' --include='*.tsx' \
  | sed -E "s/^['>][[:space:]]*//; s/[[:space:]]*['<]$//" | sort -u > "$work/names.txt"
# Names written on their own line inside a JSX icon span.
grep -rhE '^[[:space:]]*[a-z][a-z0-9]*(_[a-z0-9]+)*[[:space:]]*$' src --include='*.tsx' \
  | tr -d '[:blank:]' >> "$work/names.txt"
cat resources/icon-ligatures.txt >> "$work/names.txt"

python3 scripts/icon_glyphs.py "$src" "$work/names.txt" "$work/glyphs.csv"
tr ',' '\n' < "$work/glyphs.csv" > "$work/glyphs.txt"
pyftsubset "$src" --glyphs-file="$work/glyphs.txt" \
  --unicodes='U+0030-0039,U+0041-005A,U+005F,U+0061-007A' \
  --layout-features='rlig,rclt' --no-layout-closure --no-hinting --flavor=woff2 \
  --output-file=src/assets/material-symbols-rounded.woff2
ls -la src/assets/material-symbols-rounded.woff2
