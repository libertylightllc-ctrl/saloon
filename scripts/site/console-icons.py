"""
The Console's own icons (Console login, 30 Dec 2026): the app's star in navy on mint with the word CONSOLE, so the two icons on one
phone are told apart at a glance. Made from public/icons/icon-512.png; the star is only recoloured, never redrawn.

Run: python3 scripts/site/console-icons.py   (Pillow)
"""
import json
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ICONS = os.path.join(ROOT, 'public', 'icons')
COLOURS = json.load(open(os.path.join(ROOT, 'src', 'theme', 'midnight.json')))
NAVY, MINT = COLOURS['navy-950'], COLOURS['mint']
FULL = 1024

light = Image.open(os.path.join(ICONS, 'icon-512.png')).convert('L').resize((FULL, FULL), Image.LANCZOS)
# How far a point is from the navy ground becomes how much navy it gets; the star's lighter and darker arms stay visible.
star = light.point(lambda v: max(0, min(255, round((v - 24) * 1.5))))


def icon(scale):
    """`scale`: how much of the square the drawing takes (a maskable icon keeps to the middle)."""
    im = Image.new('RGB', (FULL, FULL), MINT)
    size = round(FULL * 0.84 * scale)
    mask = star.resize((size, size), Image.LANCZOS)
    im.paste(Image.new('RGB', (size, size), NAVY), ((FULL - size) // 2, round(FULL * (0.41 - 0.42 * scale))), mask)
    font = ImageFont.truetype(os.path.join(ROOT, 'assets', 'fonts', 'Inter_700Bold.ttf'), round(FULL * 0.15 * scale))
    ImageDraw.Draw(im).text((FULL / 2, FULL * (0.5 + 0.34 * scale)), 'CONSOLE', fill=NAVY, font=font, anchor='mm')
    return im


for size, name, scale in [(192, 'console-192', 1), (512, 'console-512', 1), (180, 'console-apple-touch-icon', 1), (512, 'console-maskable-512', 0.8)]:
    path = os.path.join(ICONS, f'{name}.png')
    icon(scale).resize((size, size), Image.LANCZOS).save(path, optimize=True)
    print(f'public/icons/{name}.png: {size}x{size}, {os.path.getsize(path)} bytes')
