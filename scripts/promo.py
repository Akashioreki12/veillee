"""Compose store/promo-440x280.png from the night screenshot and the 5x7 pixel font."""
import re, pathlib
from PIL import Image, ImageDraw, ImageFont
root = pathlib.Path(__file__).resolve().parent.parent
font = dict(re.findall(r'^\s*([A-Z]): (\[[^\]]+\])', (root / "js/pixfont.js").read_text(encoding="utf-8"), re.M))
shot = Image.open(root / "store/screenshots/1-night.png").convert("RGB")
scene = shot.crop((205, 546, 925, 800))                       # wolf, fire, knight
scene = scene.resize((440, round(scene.height * 440 / scene.width)), Image.LANCZOS)
tile = Image.new("RGB", (440, 280), (24, 19, 46))
d = ImageDraw.Draw(tile)
for y in range(280 - scene.height):                            # night sky gradient
    k = y / (280 - scene.height)
    d.line([(0, y), (440, y)], fill=(int(18 + 22 * k), int(15 + 14 * k), int(40 + 26 * k)))
for x, y in [(40, 92), (120, 30), (210, 70), (300, 24), (390, 60), (350, 100), (160, 100), (260, 110)]:
    d.rectangle([x, y, x + 1, y + 1], fill=(244, 233, 216))
tile.paste(scene, (0, 280 - scene.height))
def text(s, x, y, px, fg, sh):
    for ch in s:
        rows = eval(font[ch])
        for r, row in enumerate(rows):
            for c, bit in enumerate(row):
                if bit == "1":
                    d.rectangle([x + c * px + px // 2, y + r * px + px // 2, x + (c + 1) * px - 1 + px // 2, y + (r + 1) * px - 1 + px // 2], fill=sh)
                    d.rectangle([x + c * px, y + r * px, x + (c + 1) * px - 1, y + (r + 1) * px - 1], fill=fg)
        x += (len(rows[0]) + 1) * px
    return x
text("VEILLEE", 24, 22, 5, (255, 210, 122), (58, 30, 16))
try: f = ImageFont.truetype("segoeuib.ttf", 16)
except OSError: f = ImageFont.load_default()
d.text((25, 68), "Focus by the campfire", font=f, fill=(244, 233, 216))
tile.save(root / "store/promo-440x280.png")
