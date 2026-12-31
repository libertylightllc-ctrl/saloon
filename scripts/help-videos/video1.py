"""
Help video 1, "Log In And Put Saloqo On Your Home Screen" (owner, 31 Dec 2026), one for iPhone and one for Android:
1080 x 1920, no voice, one short sentence for each step and an outline round what to tap. The website and the app are real
screens of a made-up salon (video1.shot.ts); the phone's own menus are plain drawings, their other lines left as grey
bars. The style for the other help videos: the step's number at the top ("iPhone \u00b7 Step 2 of 7"), and a sentence or a menu is
gone completely before the next one comes.
Usage: python3 video1.py <folder with the pictures> <out.mp4> iphone|android          (only Pillow and ffmpeg)
       python3 video1.py <folder with the pictures> <out.png> iphone|android sheet     (one picture of every step, to check)
"""
import json, math, os, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, OUT, PHONE = sys.argv[1], sys.argv[2], sys.argv[3]
REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, H, FPS, S = 1080, 1920, 30, 3
SW, SH = 390, 704                                   # the phone's screen in points
PX, PY, PW = 120, 356, 840                          # where it stands in the video
K = PW / SW; PH = round(SH * K)
NAVY, NAVY8, MINT, WHITE, SOFT = '#0B1220', '#1D2536', '#9FE3D5', '#FFFFFF', '#C3CBD9'
INK, GREY, BAR, LINE, BLUE = '#111827', '#6B7280', '#D9DDE5', '#E7EAF0', '#1A73E8'
FACE = {'r': 'Inter_400Regular', 'm': 'Inter_500Medium', 's': 'Inter_600SemiBold', 'b': 'Inter_700Bold'}

@lru_cache(None)
def font(face, size): return ImageFont.truetype(f'{REPO}/assets/fonts/{FACE[face]}.ttf', size)
@lru_cache(None)
def pic(name): return Image.open(f'{SRC}/{name}.png').convert('RGB')
@lru_cache(None)
def boxes(): return json.load(open(f'{SRC}/boxes.json'))
@lru_cache(None)
def icon(size): return Image.open(f'{REPO}/public/icons/icon-512.png').convert('RGBA').resize((size, size), Image.LANCZOS)

class Pen:
    """Draws in points on a picture S times as large."""
    def __init__(self, im): self.im, self.d = im, ImageDraw.Draw(im)
    def box(self, x, y, w, h, fill, r=0, outline=None, lw=1):
        self.d.rounded_rectangle([x*S, y*S, (x+w)*S, (y+h)*S], r*S, fill=fill, outline=outline, width=round(lw*S))
    def text(self, x, y, s, size, fill=INK, face='r', anchor='lm'):
        self.d.text((x*S, y*S), s, font=font(face, round(size*S)), fill=fill, anchor=anchor)
    def line(self, pts, fill=INK, lw=1.8): self.d.line([(x*S, y*S) for x, y in pts], fill=fill, width=round(lw*S), joint='curve')
    def dot(self, x, y, r, fill): self.d.ellipse([(x-r)*S, (y-r)*S, (x+r)*S, (y+r)*S], fill=fill)
    def dots(self, x, y, upright=False, fill=INK, r=2, gap=6.5):
        for i in (-1, 0, 1): self.dot(x + (0 if upright else i*gap), y + (i*gap if upright else 0), r, fill)
    def saloqo(self, x, y, size, r):
        n = round(size*S); m = Image.new('L', (n, n), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, n-1, n-1], r*S, fill=255)
        base = Image.new('RGBA', (n, n), NAVY); base.alpha_composite(icon(n)); self.im.paste(base.convert('RGB'), (round(x*S), round(y*S)), m)
    def share(self, x, y, fill=INK):
        self.line([(x-4, y-2), (x-7, y-2), (x-7, y+9), (x+7, y+9), (x+7, y-2), (x+4, y-2)], fill)
        self.line([(x, y+4), (x, y-9)], fill); self.line([(x-4, y-5), (x, y-9), (x+4, y-5)], fill)

def status(p, fill):
    p.text(30, 24, '9:41', 15, fill, 's'); x = 334
    p.box(x, 18, 24, 12, None, 3.5, fill, 1.2); p.box(x+2.2, 20.2, 17, 7.6, fill, 1.8); p.box(x+25, 22, 1.8, 4, fill, .9)
    for i in range(4): p.box(x-26+i*5, 28-3-i*2.3, 3.2, 4.5+i*2.3, fill, 1)

def screen(name, top=44):
    im = Image.new('RGB', (SW*S, SH*S), WHITE); page = pic(name)
    c = page.getpixel((6, 4)); im.paste(c, [0, 0, SW*S, top*S]); im.paste(page, (0, top*S)); p = Pen(im)
    status(p, WHITE if sum(c) < 380 else INK); return im, p

def dim(im, a=.34): return Image.blend(im, Image.new('RGB', im.size, '#0A0F1A'), a)
def sheet_on(im, y, x=0, w=SW, h=None, r=26):
    """A light sheet over the dimmed page."""
    im = dim(im); p = Pen(im); p.box(x, y, w, (h or SH - y + 40), '#F7F8FA', r); return im, p
def bar(p, x, y, w): p.box(x, y-5, w, 10, BAR, 5)

# The phone's own parts ---------------------------------------------------------------------------------------------
def safari():
    im, p = screen('iphone-site'); y = 644
    p.box(0, y, SW, 60, '#F2F4F7')
    p.box(14, y+8, 44, 44, WHITE, 22); p.line([(39, y+23), (32, y+30), (39, y+37)], GREY, 2.2)
    p.box(66, y+8, 258, 44, WHITE, 22); p.text(195, y+30, 'www.saloqo.com', 15.5, INK, 'm', 'mm')
    p.box(332, y+8, 44, 44, WHITE, 22); p.dots(354, y+30); return im
def safari_old():
    """The Safari of older iPhones: the address, and under it the row with the Share button."""
    im, p = screen('iphone-site'); p.box(0, 598, SW, 106, '#F2F4F7'); p.box(16, 606, 358, 42, WHITE, 12); p.text(195, 628, 'www.saloqo.com', 15.5, INK, 'm', 'mm')
    p.line([(42, 667), (34, 675), (42, 683)], BLUE, 2.2); p.line([(112, 667), (120, 675), (112, 683)], BAR, 2.2)
    p.share(195, 675, BLUE); p.box(265, 666, 11, 18, None, 2, BLUE, 1.8); p.box(276, 666, 11, 18, None, 2, BLUE, 1.8)
    p.box(341, 665, 15, 15, None, 3, BLUE, 1.8); p.box(346, 670, 15, 15, '#F2F4F7', 3, BLUE, 1.8); return im
def safari_menu():
    im = dim(safari(), .2); p = Pen(im); p.box(138, 396, 238, 236, WHITE, 28)
    p.share(166, 428); p.text(190, 429, 'Share', 17, INK, 'm')
    for i, w in enumerate((128, 104, 140, 92)): p.dot(166, 475+i*40, 7, BAR); bar(p, 190, 475+i*40, w)
    return im
def safari_share():
    im, p = sheet_on(safari(), 120); p.saloqo(20, 142, 48, 11); p.text(80, 157, 'Saloqo', 16, INK, 's'); p.text(80, 177, 'www.saloqo.com', 13.5, GREY)
    p.line([(0, 208), (SW, 208)], LINE, 1)
    for i in range(5): p.dot(50+i*76, 252, 27, '#E3E7ED'); bar(p, 28+i*76, 296, 44)
    p.box(16, 326, 358, 108, WHITE, 18)
    for i, w in enumerate((130, 168)): bar(p, 36, 353+i*54, w); p.box(330, 342+i*54, 22, 22, BAR, 6)
    p.box(16, 450, 358, 216, WHITE, 18)
    for i in range(1, 4): p.line([(36, 450+i*54), (374, 450+i*54)], LINE, 1)
    bar(p, 36, 477, 150); p.box(330, 466, 22, 22, BAR, 6)
    p.text(36, 531, 'Add to Home Screen', 17, INK, 'm'); p.box(330, 520, 22, 22, None, 6, INK, 1.8); p.line([(336, 531), (346, 531)]); p.line([(341, 526), (341, 536)])
    for i, w in enumerate((118, 176)): bar(p, 36, 585+i*54, w); p.box(330, 574+i*54, 22, 22, BAR, 6)
    return im
def safari_add(switch=True):
    im, p = sheet_on(safari(), 120); p.dot(40, 156, 20, WHITE); p.line([(34, 150), (46, 162)], INK, 2); p.line([(46, 150), (34, 162)], INK, 2)
    p.text(195, 156, 'Add to Home Screen', 17, INK, 's', 'mm'); p.box(312, 136, 62, 40, '#0A7AFF', 20); p.text(343, 156, 'Add', 16.5, WHITE, 's', 'mm')
    p.box(16, 200, 358, 92, WHITE, 20); p.saloqo(32, 216, 60, 14); p.text(108, 235, 'Saloqo', 17, INK, 'm'); p.text(108, 261, 'www.saloqo.com', 14, GREY)
    if not switch: return im
    p.box(16, 312, 358, 58, WHITE, 20); p.text(36, 341, 'Open as Web App', 17, INK, 'm'); p.box(304, 326, 52, 30, '#34C759', 15); p.dot(341, 341, 13, WHITE); return im
def safari_add_old(): return safari_add(False)
def chrome():
    im = Image.new('RGB', (SW*S, SH*S), WHITE); im.paste(pic('android-site'), (0, 100*S)); p = Pen(im); status(p, INK)
    p.box(16, 50, 310, 42, '#EEF1F6', 21); p.text(38, 71, 'www.saloqo.com', 15.5, INK, 'm'); p.dots(358, 71, True); return im
def chrome_menu():
    im = dim(chrome(), .2); p = Pen(im); p.box(126, 50, 252, 372, WHITE, 16)
    for i in range(8):
        y = 80+i*44
        if i == 5: p.box(143, y-10, 20, 20, None, 5, INK, 1.8); p.line([(148, y), (158, y)]); p.line([(153, y-5), (153, y+5)]); p.text(180, y+.5, 'Add to Home screen', 16, INK, 'm')
        else: p.dot(153, y, 8, BAR); bar(p, 180, y, (112, 140, 92, 124, 104, 0, 134, 98)[i])
    return im
def chrome_install():
    im = dim(chrome(), .45); p = Pen(im); p.box(28, 270, 334, 214, WHITE, 28); p.text(52, 306, 'Install app', 21, INK, 's')
    p.saloqo(52, 336, 52, 12); p.text(120, 351, 'Saloqo', 17, INK, 'm'); p.text(120, 375, 'www.saloqo.com', 14, GREY)
    p.text(212, 446, 'Cancel', 15.5, BLUE, 's', 'mm'); p.box(258, 426, 86, 40, BLUE, 20); p.text(301, 446, 'Install', 15.5, WHITE, 's', 'mm'); return im
def home_screen():
    g = Image.new('RGB', (1, 3)); [g.putpixel((0, i), c) for i, c in enumerate([(24, 44, 74), (52, 98, 116), (146, 196, 186)])]
    im = g.resize((SW*S, SH*S), Image.BICUBIC); over = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = Pen(over)
    for i in range(16):
        x, y = 28+(i % 4)*90, 78+(i//4)*104
        if i != 13: d.box(x, y, 62, 62, (255, 255, 255, 62), 15); d.box(x+11, y+71, 40, 8, (255, 255, 255, 80), 4)
    d.box(14, 596, 362, 92, (255, 255, 255, 50), 32)
    for i in range(4): d.box(30+i*88, 611, 62, 62, (255, 255, 255, 70), 15)
    im = Image.alpha_composite(im.convert('RGBA'), over).convert('RGB'); p = Pen(im); status(p, WHITE)
    x, y = 118, 390; p.saloqo(x, y, 62, 15); p.text(x+31, y+76, 'Saloqo', 12.5, WHITE, 'm', 'mm'); return im
def app(name): return screen(name)[0]

def at(name, field=False):
    b = boxes()[name]
    if field: return (40, 40+b['y'], 310, b['height']+8, 14)   # the whole field, not only the words in it
    return (b['x'], 44+b['y'], b['width'], b['height'], 14)

# The steps: number, seconds, sentence, screen(s), what to tap (x, y, width, height, corner), the page under a menu -------
IPHONE = [
    dict(n=1, t=4, say='Open www.saloqo.com in Safari.', im=[safari], under=safari),
    dict(n=2, t=4, say='Tap ••• next to the address bar.', im=[safari], tap=(332, 652, 44, 44, 22), under=safari),
    dict(n=2, t=3.6, say='No •••? Tap the Share button at the bottom.', im=[safari_old], tap=(173, 655, 44, 40, 12), under=safari_old),
    dict(n=3, t=3.4, say='Tap Share.', im=[safari_menu], tap=(148, 409, 218, 40, 16), under=safari),
    dict(n=4, t=4.5, say='Scroll down and tap Add to Home Screen.', im=[safari_share], tap=(22, 509, 346, 44, 14), under=safari),
    dict(n=5, t=4.6, say='Keep Open as Web App on, then tap Add.', im=[safari_add], tap=(312, 136, 62, 40, 20), under=safari),
    dict(n=5, t=3.6, say='No Open as Web App switch? Just tap Add.', im=[safari_add_old], tap=(312, 136, 62, 40, 20), under=safari),
]
ANDROID = [
    dict(n=1, t=4, say='Open www.saloqo.com in Chrome.', im=[chrome], under=chrome),
    dict(n=2, t=4, say='At the top right, tap ⋮', im=[chrome], tap=(338, 51, 40, 40, 20), under=chrome),
    dict(n=3, t=4.8, say='Tap Add to Home screen or Install app.', im=[chrome_menu], tap=(132, 279, 240, 42, 12), under=chrome),
    dict(n=4, t=3.8, say='Tap Install.', im=[chrome_install], tap=(258, 426, 86, 40, 20), under=chrome),
]
def steps():
    em = [f'email-{n}' for n in (3, 6, 10, 13, 17)]; pw = [f'password-{n}' for n in (3, 6, 10)]
    name, first = ('iPhone', IPHONE) if PHONE == 'iphone' else ('Android', ANDROID)
    a = first[-1]['n'] + 1; b = a + 1
    all_ = [
        *first,
        dict(n=a, t=4.4, say='Saloqo is on your phone. Tap its icon.', im=[home_screen], tap=(118, 390, 62, 62, 15)),
        dict(n=b, t=4.6, say='Signed up with Google? Tap Continue With Google.', im=['sign-in-google'], tap=at('sign-in-google')),
        dict(n=b, t=4.8, say='Or type your email.', im=['sign-in-empty', *em], tap=at('sign-in-empty', True), once=1.6),
        dict(n=b, t=4, say='Type your password.', im=['sign-in-email', *pw], tap=at('sign-in-email', True), once=1.5),
        dict(n=b, t=3.4, say='Tap Sign In. You do this only once.', im=['sign-in-ready'], tap=at('sign-in-ready')),
    ]
    return [
        dict(t=3.6, card=('Log In And Put Saloqo On Your Home Screen', 'No app store needed.'), tag=name),
        *[dict(s, tag=f'{name} \u00b7 Step {s["n"]} of {b}') for s in all_],
        dict(t=4, tag=f'{name} \u00b7 Done', say='Your salon opens with one tap.', im=['home']),
        dict(t=4.6, card=('Any Questions?', 'Message us on WhatsApp.', '+971  58  207  3897')),
    ]

def wrap(text, f, width):
    lines, cur = [], ''
    for w in text.split():
        t = f'{cur} {w}'.strip()
        if f.getlength(t) <= width or not cur: cur = t
        else: lines.append(cur); cur = w
    return lines + [cur]
def balanced(text, f, width):
    n = len(wrap(text, f, width)); w = width
    while w > 200 and len(wrap(text, f, w-10)) == n: w -= 10
    return wrap(text, f, w)
def centered(d, y, text, f, fill, gap, width=940):
    for line in ([text] if text.startswith('+') else balanced(text, f, width)):
        # The upright three dots are drawn, so they look the same with every font.
        if line.endswith('⋮'):
            t = line[:-1]; w = f.getlength(t) + 14; x = (W-w)/2; d.text((x, y), t, font=f, fill=fill, anchor='lm')
            for i in (-1, 0, 1): d.ellipse([x+w-10, y+i*17-5, x+w, y+i*17+5], fill=fill)
        else: d.text((W/2, y), line, font=f, fill=fill, anchor='mm')
        y += gap
    return y

def label(d, text, y):
    f = font('s', 38); w = f.getlength(text) + 60
    d.rounded_rectangle([(W-w)/2, y-34, (W+w)/2, y+34], 34, fill=NAVY8); d.text((W/2, y), text, font=f, fill=MINT, anchor='mm')

def base(st, k, text=True, page=None, tag=True):
    """The whole picture of a step without its ring; k = which of its screens. Between two steps: no sentence, `page` in
    place of the screen, and the label only when both have the same."""
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im)
    if 'card' in st:
        logo = Image.open(f'{REPO}/assets/images/logo-light.png').convert('RGBA'); h = round(456*logo.height/logo.width)
        logo = logo.resize((456, h), Image.LANCZOS); im.paste(logo, ((W-456)//2, 640-h//2), logo)
        if st.get('tag'): label(d, st['tag'], 440)
        y = centered(d, 860, st['card'][0], font('b', 76), WHITE, 96, 900)
        y = centered(d, y+20, st['card'][1], font('m', 46), MINT, 62, 900)
        if st['card'][2:]: centered(d, y+44, st['card'][2], font('b', 72), WHITE, 90, 1000)
        return im
    if tag: label(d, st['tag'], 90)
    f = font('b', 58); n = len(balanced(st['say'], f, 960)); assert n <= 2, st['say']
    if text: centered(d, 238 - (n-1)*36, st['say'], f, WHITE, 72, 960)
    s = page or st['im'][k]; scr = (s() if callable(s) else app(s)).resize((PW, PH), Image.LANCZOS)
    m = Image.new('L', (PW*2, PH*2), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, PW*2-1, PH*2-1], 132, fill=255); m = m.resize((PW, PH), Image.LANCZOS)
    d.rounded_rectangle([PX-13, PY-13, PX+PW+12, PY+PH+12], 78, fill='#2B3447'); im.paste(scr, (PX, PY), m); return im

def ring(im, tap, t):
    """An outline that breathes round the button, and a fingertip at its corner that presses every second and a half,
    so the words on the button stay readable."""
    bx, by, bw, bh, br = tap; ph = (t % 1.5)/1.5; press = math.exp(-((ph-.45)/.09)**2)
    x, y, w, h, r = PX+bx*K, PY+by*K, bw*K, bh*K, br*K; pad = 90; a = 2
    x0, y0 = int(x)-pad, int(y)-pad; tw, th = int(w)+2*pad, int(h)+2*pad
    tile = Image.new('RGBA', (tw*a, th*a), (255, 77, 77, 0)); d = ImageDraw.Draw(tile)
    def outline(grow, alpha, width):
        d.rounded_rectangle([(x-x0-grow)*a, (y-y0-grow)*a, (x-x0+w+grow)*a, (y-y0+h+grow)*a], (r+grow)*a, outline=(255, 77, 77, alpha), width=width*a)
    if ph > .45: q = (ph-.45)/.55; outline(12+q*44, int(170*(1-q)), 5)
    outline(12-4*press, 255, 9)
    cx, cy, q = (x-x0+w+2)*a, (y-y0+h+6)*a, (34-7*press)*a
    d.ellipse([cx-q, cy-q, cx+q, cy+q], fill=(255, 77, 77, 255), outline=(255, 255, 255, 255), width=6*a)
    small = tile.resize((tw, th), Image.BILINEAR); out = im.copy(); out.paste(small, (x0, y0), small); return out

def progress(im, part):
    ImageDraw.Draw(im).rectangle([0, 0, int(W*part), 9], fill=MINT); return im

def frame_of(st, bases, t):
    n = len(st.get('im', [0])); k = 0
    if n > 1 and t > st['once']: k = min(n-1, 1+int((t-st['once'])/.32))
    im = bases[k]
    if st.get('tap') and t > .6 and not (st.get('once') and t > st['once']): im = ring(im, st['tap'], t-.6)
    return im

def render(i):
    """One step to its own file. First the old sentence, label and menu go away completely, then the new ones come."""
    sts = steps(); st = sts[i]; total = sum(s['t'] for s in sts); before = sum(s['t'] for s in sts[:i])
    bases = [base(st, k) for k in range(len(st.get('im', [0])))]
    last = None
    if i:
        p = sts[i-1]; last = frame_of(p, [base(p, k) for k in range(len(p.get('im', [0])))], p['t']); same = p.get('tag') == st.get('tag')
        empty = lambda x, k: Image.new('RGB', (W, H), NAVY) if 'card' in x else base(x, k, False, x.get('under'), same and 'card' not in p and 'card' not in st)
        gone, comes = empty(p, len(p.get('im', [0]))-1), empty(st, 0)
    path = f'{TMP}/{i:02d}.mp4'
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-threads', '2',
        '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', path], stdin=subprocess.PIPE)
    for f in range(round(st['t']*FPS)):
        t = f/FPS; im = frame_of(st, bases, t)
        if last and t < .24: im = Image.blend(last, gone, t/.2) if t < .2 else gone.copy()
        elif last and t < .5: im = Image.blend(comes, im, (t-.24)/.26)
        else: im = im.copy()
        ff.stdin.write(progress(im, (before+t)/total).tobytes())
    ff.stdin.close(); assert ff.wait() == 0; return path

def init(tmp): global TMP; TMP = tmp
if __name__ == '__main__':
    sts = steps()
    if sys.argv[4:] == ['sheet']:
        w, h = 324, 576; cols = 5; s = Image.new('RGB', (cols*(w+12), math.ceil(len(sts)/cols)*(h+12)), '#888')
        for i, st in enumerate(sts):
            im = base(st, len(st.get('im', [0]))-1); im = ring(im, st['tap'], .7) if st.get('tap') else im
            s.paste(im.resize((w, h), Image.LANCZOS), ((i % cols)*(w+12), (i//cols)*(h+12)))
        s.save(OUT); sys.exit()
    with tempfile.TemporaryDirectory() as tmp:
        with ProcessPoolExecutor(3, initializer=init, initargs=(tmp,)) as ex: parts = list(ex.map(render, range(len(sts))))
        open(f'{tmp}/list.txt', 'w').write(''.join(f"file '{p}'\n" for p in parts))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{tmp}/list.txt', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest',
            '-c:v', 'copy', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', OUT], check=True)
    print(OUT, round(os.path.getsize(OUT)/1e6, 1), 'MB', sum(s['t'] for s in sts), 'seconds')
