"""
The logo kit (brand-kit/, premium redesign of 12 Dec 2026, Part 2) in the sizes the website uses. The logos are only
resized, never redrawn:

  assets/site/brand/logo-light.png   header logo on navy, 2x of 40 px tall
  assets/site/brand/logo-dark.png    footer logo on white, 2x of 32 px tall
  public/favicon.ico                 16, 32 and 48 px, from the app icon
  public/icons/icon-192.png, icon-512.png, apple-touch-icon.png (180), maskable-512.png (the icon inside the 80% safe
  zone, on navy-950)

Run: python3 scripts/site/brand.py   (Pillow)
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KIT = os.path.join(ROOT, 'brand-kit')
NAVY = json.load(open(os.path.join(ROOT, 'src', 'theme', 'midnight.json')))['navy-950']


def source(name):
    path = os.path.join(KIT, name)
    if not os.path.exists(path):
        sys.exit(f'{path} is missing: unzip the logo kit into brand-kit/ first.')
    return Image.open(path).convert('RGBA')


def trimmed(im):
    """Without the clear margin around the artwork, if it has one."""
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    return im.crop(box) if box else im


def to_height(im, height):
    return im.resize((round(im.width * height / im.height), height), Image.LANCZOS)


def save(im, *parts):
    path = os.path.join(ROOT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, optimize=True)
    print(f'{os.path.relpath(path, ROOT)}: {im.width}x{im.height}, {os.path.getsize(path)} bytes')


save(to_height(trimmed(source('saloqo-logo-horizontal-light.png')), 80), 'assets', 'site', 'brand', 'logo-light.png')
save(to_height(trimmed(source('saloqo-logo-horizontal-dark.png')), 64), 'assets', 'site', 'brand', 'logo-dark.png')

icon = source('saloqo-app-icon-512-square.png')
if icon.size != (512, 512):
    icon = icon.resize((512, 512), Image.LANCZOS)
# Home-screen icons are square and opaque (iOS refuses transparency): any clear corner goes on navy.
flat = Image.new('RGBA', icon.size, NAVY)
flat.alpha_composite(icon)
flat = flat.convert('RGB')
for size, name in [(192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png')]:
    save(flat.resize((size, size), Image.LANCZOS), 'public', 'icons', name)
maskable = Image.new('RGB', (512, 512), NAVY)
inner = flat.resize((410, 410), Image.LANCZOS)
maskable.paste(inner, ((512 - 410) // 2, (512 - 410) // 2))
save(maskable, 'public', 'icons', 'maskable-512.png')

ico = os.path.join(ROOT, 'public', 'favicon.ico')
icon.save(ico, sizes=[(16, 16), (32, 32), (48, 48)])
print(f'public/favicon.ico: 16, 32, 48 px, {os.path.getsize(ico)} bytes')
# The app's own favicon (app.json web.favicon), which Expo also writes as /favicon.ico.
save(icon.resize((48, 48), Image.LANCZOS), 'assets', 'images', 'favicon.png')
