"""
The website's fonts (premium redesign "Midnight & Mint", 12 Dec 2026, Part 1), cut down to the letters each language
needs and saved as WOFF2 in assets/site/fonts/, with each family's licence (SIL Open Font License) beside them:

- Fraunces 400 and 500 (headings, Latin), its optical size kept, SOFT and WONK off;
- Inter 400/500/600/700 (body and UI, Latin);
- IBM Plex Sans Arabic 400/500/600/700 (Arabic page: body and headings), from node_modules as before;
- Noto Sans Arabic 400/500/600/700 (Urdu page, body) and Noto Nastaliq Urdu 500 (Urdu page, headings);
- Noto Sans Devanagari 400/500/600/700 (Hindi page, body) and Tiro Devanagari Hindi 400 (Hindi page, headings).

The Google Fonts files come from github.com/google/fonts (ofl/<family>/). Run again only when the fonts change:

    python3 scripts/site/fonts.py <folder with the Google Fonts .ttf and OFL.txt files>
"""
import glob
import io
import os
import shutil
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'site', 'fonts')

LATIN = 'U+0000-017F,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+2215,U+FEFF,U+FFFD'
DEVANAGARI = 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF'
ARABIC = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200F,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC'

# (output name, source file pattern in the Google Fonts folder, axes to pin per weight, weights, letters)
GOOGLE = [
    ('fraunces-latin', 'Fraunces[[]*.ttf', lambda w: {'wght': w, 'SOFT': 0, 'WONK': 0}, [400, 500], LATIN),
    ('inter-latin', 'Inter[[]*.ttf', lambda w: {'wght': w, 'opsz': 14}, [400, 500, 600, 700], LATIN),
    ('noto-arabic', 'NotoSansArabic[[]*.ttf', lambda w: {'wght': w, 'wdth': 100}, [400, 500, 600, 700], ARABIC),
    ('nastaliq-urdu', 'NotoNastaliqUrdu[[]*.ttf', lambda w: {'wght': w}, [500], ARABIC),
    ('noto-deva', 'NotoSansDevanagari[[]*.ttf', lambda w: {'wght': w, 'wdth': 100}, [400, 500, 600, 700], DEVANAGARI),
    ('tiro-deva', 'TiroDevanagariHindi-Regular.ttf', None, [400], DEVANAGARI),
]
PLEX = ('plex-arabic', '@expo-google-fonts/ibm-plex-sans-arabic/{w}{n}/IBMPlexSansArabic_{w}{n}.ttf', ARABIC + ',' + LATIN)
PLEX_WEIGHTS = {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'}


def unicodes(ranges):
    out = []
    for part in ranges.split(','):
        a, _, b = part[2:].partition('-')
        out.extend(range(int(a, 16), int(b or a, 16) + 1))
    return out


def save(font, ranges, target):
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']
    options.name_IDs = ['*']
    sub = subset.Subsetter(options)
    sub.populate(unicodes=unicodes(ranges))
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(target)
    print(f'{os.path.relpath(target, ROOT)}: {os.path.getsize(target)} bytes')


def main(source):
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.woff2')):
        os.remove(old)
    for name, pattern, axes, weights, ranges in GOOGLE:
        [path] = glob.glob(os.path.join(source, f'*{pattern}'))
        for w in weights:
            font = TTFont(path)
            if axes and 'fvar' in font:
                # Through a saved copy: a font still varying (Fraunces keeps its optical size) subsets cleanly only so.
                staged = io.BytesIO()
                instancer.instantiateVariableFont(font, axes(w)).save(staged)
                staged.seek(0)
                font = TTFont(staged)
            save(font, ranges, os.path.join(OUT, f'{name}-{w}.woff2'))
    family, pattern, ranges = PLEX
    for w, n in PLEX_WEIGHTS.items():
        save(TTFont(os.path.join(ROOT, 'node_modules', pattern.format(w=w, n=n))), ranges, os.path.join(OUT, f'{family}-{w}.woff2'))
    # Each family's licence beside its fonts (the OFL asks for it to travel with them).
    for licence in glob.glob(os.path.join(source, '*OFL.txt')):
        shutil.copy(licence, os.path.join(OUT, f'OFL-{os.path.basename(licence).split("--")[0]}.txt'))
    plex = os.path.join(ROOT, 'node_modules', '@expo-google-fonts', 'ibm-plex-sans-arabic', 'OFL.txt')
    if os.path.exists(plex):
        shutil.copy(plex, os.path.join(OUT, 'OFL-ibmplexsansarabic.txt'))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
