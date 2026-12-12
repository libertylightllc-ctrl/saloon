"""
The website's fonts (premium redesign "Midnight & Mint", 12 Dec 2026, Part 1), cut down to the letters each language
needs and saved as WOFF2 in assets/site/fonts/, with each family's licence (SIL Open Font License) beside them:

- Fraunces 400 and 500 (headings, Latin), its optical size kept, SOFT and WONK off;
- Inter 400/500/600/700 (body and UI, Latin);
- IBM Plex Sans Arabic 400/500/600/700 (Arabic page: body and headings), from node_modules as before;
- the Urdu page: Noto Sans Arabic 400-700 in one file (text) and Noto Nastaliq Urdu 500 (headings);
- the Hindi page: Noto Sans Devanagari 400-700 in one file (text) and Tiro Devanagari Hindi 400 (headings);
- Inter (weights 400-700 in one file) and Fraunces 400/500 "min" for the Latin words on the Hindi and Urdu pages.

The Hindi and Urdu pages' fonts hold only the letters those pages show (owner's review, 13 Dec 2026; see
scripts/site/font-cuts.mjs): the heading faces the letters of the page's headings, the text faces every letter of the
language's words, as the last build wrote them to dist/site/font-text.json; the letters each cut holds go to
assets/site/fonts/cuts.json, which the build checks. The Google Fonts files come from github.com/google/fonts
(ofl/<family>/). Run again after a build when the fonts change or the build asks for it:

    python3 scripts/site/fonts.py <folder with the Google Fonts .ttf and OFL.txt files>
"""
import glob
import io
import json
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

# The Latin letters of the Hindi and Urdu pages: ASCII, Latin-1, punctuation, the euro and rupee signs, arrows.
MIN = 'U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+20B9,U+2122,U+2190-2193,U+2212'
# Fraunces on those pages only sets prices, step numbers and a Latin word in a heading: ASCII and a few signs.
MIN_HEAD = 'U+0020-007E,U+00A0,U+00B7,U+2013-2014,U+2018-201D,U+2026,U+2066-2069,U+20AC,U+20B9,U+2212'
# Joiners and the dotted circle the browser draws a lone vowel sign on, in every Hindi and Urdu cut.
JOINERS = '\u200c\u200d\u200e\u200f\u25cc'
FONT_TEXT = os.path.join(ROOT, 'dist', 'site', 'font-text.json')


def font_text():
    if not os.path.exists(FONT_TEXT):
        sys.exit('Build the website first (npm run build:web:local): this reads dist/site/font-text.json.')
    return json.load(open(FONT_TEXT, encoding='utf-8'))


def google(need):
    """(output name, source file pattern in the Google Fonts folder, axes to pin per weight, weights, letters as a
    unicode range or ('text', letters), all OpenType features or only the browser's own plus tabular figures).
    The Hindi and Urdu pages' text faces and Inter are one file for weights 400-700 ('var': <name>-var.woff2), so those
    pages load 4 fonts, not 8."""
    return [
        ('fraunces-latin', 'Fraunces[[]*.ttf', lambda w: {'wght': w, 'SOFT': 0, 'WONK': 0}, [400, 500], LATIN, True),
        ('inter-latin', 'Inter[[]*.ttf', lambda w: {'wght': w, 'opsz': 14}, [400, 500, 600, 700], LATIN, True),
        ('fraunces-min', 'Fraunces[[]*.ttf', lambda w: {'wght': w, 'SOFT': 0, 'WONK': 0}, [400, 500], MIN_HEAD, False),
        ('inter-min', 'Inter[[]*.ttf', lambda w: {'wght': (400, 700), 'opsz': 14}, ['var'], MIN, False),
        ('noto-arabic-ur', 'NotoSansArabic[[]*.ttf', lambda w: {'wght': (400, 700), 'wdth': 100}, ['var'], ('text', need['ur']['text']), True),
        ('nastaliq-ur', 'NotoNastaliqUrdu[[]*.ttf', lambda w: {'wght': w}, [500], ('text', need['ur']['headings']), True),
        ('noto-deva-hi', 'NotoSansDevanagari[[]*.ttf', lambda w: {'wght': (400, 700), 'wdth': 100}, ['var'], ('text', need['hi']['text']), True),
        ('tiro-deva-hi', 'TiroDevanagariHindi-Regular.ttf', None, [400], ('text', need['hi']['headings']), True),
    ]
PLEX = ('plex-arabic', '@expo-google-fonts/ibm-plex-sans-arabic/{w}{n}/IBMPlexSansArabic_{w}{n}.ttf', ARABIC + ',' + LATIN)
PLEX_WEIGHTS = {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'}


def unicodes(ranges):
    out = []
    for part in ranges.split(','):
        a, _, b = part[2:].partition('-')
        out.extend(range(int(a, 16), int(b or a, 16) + 1))
    return out


def save(font, letters, target, all_features=True):
    """Cuts `font` to `letters` (a unicode range, or ('text', letters)) and saves it; returns the letters it holds."""
    options = subset.Options()
    options.flavor = 'woff2'
    if all_features:
        options.layout_features = ['*']
    else:
        options.layout_features = options.layout_features + ['tnum']
    options.name_IDs = ['*']
    sub = subset.Subsetter(options)
    if isinstance(letters, tuple):
        sub.populate(text=letters[1] + JOINERS)
    else:
        sub.populate(unicodes=unicodes(letters))
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(target)
    print(f'{os.path.relpath(target, ROOT)}: {os.path.getsize(target)} bytes')
    return ''.join(sorted(chr(c) for c in font.getBestCmap() if c > 0x20))


def main(source):
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.woff2')):
        os.remove(old)
    cuts = {}
    for name, pattern, axes, weights, letters, all_features in google(font_text()):
        [path] = glob.glob(os.path.join(source, f'*{pattern}'))
        for w in weights:
            font = TTFont(path)
            if axes and 'fvar' in font:
                # Through a saved copy: a font still varying (Fraunces keeps its optical size) subsets cleanly only so.
                staged = io.BytesIO()
                instancer.instantiateVariableFont(font, axes(w)).save(staged)
                staged.seek(0)
                font = TTFont(staged)
            held = save(font, letters, os.path.join(OUT, f'{name}-{w}.woff2'), all_features)
            if isinstance(letters, tuple):
                cuts[name] = held
    with open(os.path.join(OUT, 'cuts.json'), 'w', encoding='utf-8') as f:
        json.dump(cuts, f, ensure_ascii=False, indent=1)
        f.write('\n')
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
