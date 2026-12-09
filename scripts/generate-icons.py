"""Generates FoodRush's app icons from the Ionicons "fast-food" glyph.

Usage:  python scripts/generate-icons.py
Needs Pillow (pip install pillow) and node_modules installed (for the font).

Writes:
  assets/images/icon.png            1024  iOS / Expo app icon (orange, white glyph)
  assets/images/adaptive-icon.png   1024  Android adaptive icon foreground (transparent)
  assets/images/splash-icon.png     1024  splash screen image (white glyph, transparent)
  assets/images/favicon.png           48  browser tab icon
  public/icons/icon-192.png          192  installable web app icons
  public/icons/icon-512.png          512
  public/icons/maskable-512.png      512  Android "maskable" icon (extra padding)
  public/icons/apple-touch-icon.png  180  iPhone home-screen icon
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, 'node_modules', '@expo', 'vector-icons', 'build', 'vendor',
                    'react-native-vector-icons', 'Fonts', 'Ionicons.ttf')
GLYPH = chr(62191)            # Ionicons "fast-food" (same icon as the sign-in screen)
ORANGE = (255, 107, 53, 255)  # constants/colors.ts primary
WHITE = (255, 255, 255, 255)


def glyph_layer(size, glyph_ratio):
    """Transparent square with the white glyph centred, glyph_ratio of the width."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    font = ImageFont.truetype(FONT, int(size * glyph_ratio))
    d = ImageDraw.Draw(img)
    l, t, r, b = d.textbbox((0, 0), GLYPH, font=font)
    d.text(((size - (r - l)) / 2 - l, (size - (b - t)) / 2 - t), GLYPH, font=font, fill=WHITE)
    return img


def app_icon(size, glyph_ratio=0.56, rounded=False):
    img = Image.new('RGBA', (size, size), ORANGE)
    if rounded:  # browsers show web icons as-is, so give them soft corners
        mask = Image.new('L', (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.22), fill=255)
        img.putalpha(mask)
    img.alpha_composite(glyph_layer(size, glyph_ratio))
    return img


def save(img, *parts):
    path = os.path.join(ROOT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    print('wrote', os.path.relpath(path, ROOT), img.size)


save(app_icon(1024).convert('RGB'), 'assets', 'images', 'icon.png')
save(glyph_layer(1024, 0.40), 'assets', 'images', 'adaptive-icon.png')   # inside Android's safe zone
save(glyph_layer(1024, 0.50), 'assets', 'images', 'splash-icon.png')     # shown on the orange splash
save(app_icon(48, 0.62, rounded=True), 'assets', 'images', 'favicon.png')
save(app_icon(192, rounded=True), 'public', 'icons', 'icon-192.png')
save(app_icon(512, rounded=True), 'public', 'icons', 'icon-512.png')
save(app_icon(512, 0.42).convert('RGB'), 'public', 'icons', 'maskable-512.png')
save(app_icon(180).convert('RGB'), 'public', 'icons', 'apple-touch-icon.png')
