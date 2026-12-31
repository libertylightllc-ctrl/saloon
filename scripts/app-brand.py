"""
The app's logo pictures from the owner's logo kit (brand-kit/, 12 Dec 2026; premium redesign, Parts 2 and 4):

- assets/images/saloqo-mark.png: the star alone, for the navy sidebar;
- assets/images/logo-light.png: the horizontal logo with white "Saloqo", for the sign-in and sign-up screens on navy;
- assets/images/brand-mark.png: the star on its navy square (BrandMark rounds the corners), for light backgrounds;
- the phone app's icon, Android's layered icon and the splash, on navy #0B1220 (app.json).

    python3 scripts/app-brand.py
"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT = os.path.join(ROOT, 'brand-kit')
OUT = os.path.join(ROOT, 'assets', 'images')
NAVY = (11, 18, 32)


def kit(name):
    return Image.open(os.path.join(KIT, name)).convert('RGBA')


def star(side):
    """The star, cropped to its own outline, fitted into a square of `side` pixels."""
    mark = kit('saloqo-mark.png')
    mark = mark.crop(mark.getbbox())
    mark.thumbnail((side, side), Image.LANCZOS)
    tile = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    tile.alpha_composite(mark, ((side - mark.width) // 2, (side - mark.height) // 2))
    return tile


def on(size, share, ground):
    """The star at `share` of a `size` square, on `ground` (a colour, or None for see-through)."""
    canvas = Image.new('RGBA', (size, size), ground + (255,) if ground else (0, 0, 0, 0))
    inner = star(round(size * share))
    canvas.alpha_composite(inner, ((size - inner.width) // 2, (size - inner.height) // 2))
    return canvas


def save(image, name, mode='RGBA'):
    image.convert(mode).save(os.path.join(OUT, name), optimize=True)
    print(name, image.size)


def main():
    # The kit's square icon shows the star at about 74 % of the side; the phone icon and the brand mark follow it.
    save(star(192), 'saloqo-mark.png')
    logo = kit('saloqo-logo-horizontal-light.png')
    logo.thumbnail((10_000, 120), Image.LANCZOS)
    save(logo, 'logo-light.png')
    save(kit('saloqo-app-icon-512-square.png').resize((192, 192), Image.LANCZOS), 'brand-mark.png', 'RGB')
    save(on(1024, 0.74, NAVY), 'icon.png', 'RGB')
    save(on(512, 0.84, None), 'splash-icon.png')
    # Android shows the middle 66 % of the layered icon; the star sits inside it.
    save(on(512, 0.44, None), 'android-icon-foreground.png')
    save(Image.new('RGB', (512, 512), NAVY), 'android-icon-background.png', 'RGB')
    mono = on(432, 0.44, None)
    white = Image.new('RGBA', mono.size, (255, 255, 255, 255))
    white.putalpha(mono.getchannel('A').point(lambda a: 255 if a > 96 else 0))
    save(white, 'android-icon-monochrome.png')


if __name__ == '__main__':
    main()
