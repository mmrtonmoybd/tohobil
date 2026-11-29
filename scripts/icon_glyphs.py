# Usage: python3 -I icon_glyphs.py <font.woff2> <names.txt> <out-glyphs.txt>
# Resolves Material Symbols ligature names to their glyph names.
import sys
from fontTools.ttLib import TTFont
font = TTFont(sys.argv[1])
cmap = font.getBestCmap()
wanted = set(open(sys.argv[2]).read().split())
ligs = {}
for lookup in font['GSUB'].table.LookupList.Lookup:
    for st in lookup.SubTable:
        if st.LookupType == 7:
            st = st.ExtSubTable
        if getattr(st, 'LookupType', None) != 4:
            continue
        for first, seq in st.ligatures.items():
            for lig in seq:
                comps = [first] + list(lig.Component)
                ligs[tuple(comps)] = lig.LigGlyph
def glyphs_for(text):
    return tuple(cmap.get(ord(c)) for c in text)
found, missing = set(), []
for name in wanted:
    g = ligs.get(glyphs_for(name))
    if g:
        found.add(g)
    else:
        missing.append(name)
base = {cmap[ord(c)] for c in 'abcdefghijklmnopqrstuvwxyz0123456789_' if ord(c) in cmap}
open(sys.argv[3], 'w').write(','.join(sorted(found | base)))
print(len(found), 'icons kept;', len(missing), 'tokens are not icons')
