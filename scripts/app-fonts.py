"""
The app's own fonts (premium redesign "Midnight & Mint", Part 4): static TTFs in assets/fonts/, one file per weight,
because React Native picks a custom font by family name, not by weight (src/lib/fonts.ts):

- Inter 300/400/500/600/700 (every screen's Latin text and every number, with tabular figures), optical size 14;
- Noto Sans Devanagari 300/400/500/600/700 (Hindi): the fallback behind Inter at the same weight, so a Hindi word in a
  bold or number line never shows empty boxes (owner's review, 13 Dec 2026). It also holds Latin letters, so the
  phone apps can use it alone for Hindi.

Arabic and Urdu keep IBM Plex Sans Arabic from @expo-google-fonts. Each family's licence (SIL Open Font License) is
saved beside the files. The Google Fonts files come from github.com/google/fonts (ofl/inter, ofl/notosansdevanagari).

    python3 scripts/app-fonts.py <folder with the Google Fonts .ttf and OFL.txt files>
"""
import glob
import io
import os
import shutil
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'fonts')

WEIGHTS = {300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'}

# Latin (English, Spanish, French, Portuguese and most European names), punctuation, currency, arrows, ▲▼ ●.
LATIN = 'U+0000-017F,U+0218-021B,U+02BB-02BC,U+02C6-02DD,U+0300-0304,U+0306-0308,U+030A-030C,U+0327-0328,U+2000-206F,U+2070-2079,U+20A0-20C0,U+2113,U+2116,U+2122,U+2190-2199,U+2212,U+2215,U+221E,U+2264-2265,U+25A0-25CF,U+2713-2714,U+FEFF,U+FFFD'
# Devanagari with its marks and joiners, the rupee sign, and the Latin letters (ASCII, Latin-1) a Hindi screen shows.
DEVANAGARI = 'U+0000-00FF,U+0900-097F,U+200B-200D,U+2010-2027,U+20A8,U+20B9,U+2212,U+25CC'


def ranges(spec):
    out = []
    for part in spec.split(','):
        a, _, b = part.removeprefix('U+').partition('-')
        out.extend(range(int(a, 16), int(b or a, 16) + 1))
    return out


def find(src, pattern):
    hits = glob.glob(os.path.join(src, pattern))
    if not hits:
        sys.exit(f'Not found in {src}: {pattern}')
    return hits[0]


def make(src_file, axes, unicodes, name, extra=()):
    font = instancer.instantiateVariableFont(TTFont(src_file), axes)
    options = subset.Options()
    # The default features (kerning, marks, the Devanagari shaping forms …) and the given extras.
    options.layout_features = [*subset.Options().layout_features, *extra]
    options.hinting = False
    options.name_IDs = ['*']
    options.notdef_outline = True
    options.glyph_names = False
    sub = subset.Subsetter(options)
    sub.populate(unicodes=ranges(unicodes))
    sub.subset(font)
    path = os.path.join(OUT, f'{name}.ttf')
    buf = io.BytesIO()
    font.save(buf)
    with open(path, 'wb') as f:
        f.write(buf.getvalue())
    print(f'{name}.ttf  {len(buf.getvalue()) // 1024} KB')


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = sys.argv[1]
    inter = find(src, 'inter--Inter*opsz*wght*.ttf')
    deva = find(src, 'notosansdevanagari--NotoSansDevanagari*wght*.ttf')
    for weight, label in WEIGHTS.items():
        make(inter, {'wght': weight, 'opsz': 14}, LATIN, f'Inter_{weight}{label}', ['tnum'])
        make(deva, {'wght': weight, 'wdth': 100}, DEVANAGARI, f'NotoSansDevanagari_{weight}{label}')
    shutil.copy(find(src, 'inter--OFL.txt'), os.path.join(OUT, 'Inter-OFL.txt'))
    shutil.copy(find(src, 'notosansdevanagari--OFL.txt'), os.path.join(OUT, 'NotoSansDevanagari-OFL.txt'))


if __name__ == '__main__':
    main()
