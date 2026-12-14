"""Draw the Veillée campfire icon as pixel art: python scripts/icons.py -> icons/icon{16,32,48,128}.png"""
import pathlib
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
C = {"r": (214, 64, 52), "o": (255, 146, 56), "y": (255, 210, 106), "w": (255, 246, 216),
     "L": (138, 90, 58), "d": (74, 46, 34), "c": (214, 168, 120), "*": (244, 233, 216), "e": (255, 180, 84)}

BIG = {  # 24x24 grid, used for 48 (x2) and 128 (x4 + padding)
    "flame": ["....r......", "....rr.....", "...ror..r..", "...roor.rr.", "..rooorror.", "..roooooor.",
              ".rooyyoooor", ".rooyyyooor", ".royywyyoor", ".royywwyor.", "..ryywwyr..", "..royyyor..", "...rrrrr..."],
    "logs": [".cLLd.....dLLc.", "...dLLd.dLLd...", ".....dLLLd.....", "...dLLd.dLLd...", ".cLLd.....dLLc."],
    "fx": 6, "fy": 3, "lx": 4, "ly": 15, "size": 24, "notch": 2,
    "stars": [(4, 4), (19, 3), (20, 8), (3, 10)], "embers": [(8, 2), (15, 1)],
}
SMALL = {  # 16x16 grid, used for 16 (x1) and 32 (x2)
    "flame": ["...r...", "..rr...", "..ror.r", ".roorr.", ".rooyor", "royywor", "royywyr", ".ryywr.", "..rrr.."],
    "logs": ["cLd...dLc", "..dLLLd..", "cLd...dLc"],
    "fx": 4, "fy": 2, "lx": 3, "ly": 11, "size": 16, "notch": 1,
    "stars": [(2, 3), (13, 2)], "embers": [],
}

def tile(spec):
    n = spec["size"]
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    px = im.load()
    k = spec["notch"]
    for y in range(n):
        for x in range(n):
            cx = min(x, n - 1 - x); cy = min(y, n - 1 - y)
            if cx + cy < k:                       # cut corners in steps
                continue
            t = y / (n - 1)
            col = (int(30 + 26 * t), int(20 + 12 * t), int(54 + 18 * t), 255)
            if cx == 0 or cy == 0 or cx + cy == k:  # border
                col = (92, 64, 126, 255)
            px[x, y] = col
    for (x, y) in spec["stars"]:
        px[x, y] = C["*"] + (255,)
    for (x, y) in spec["embers"]:
        px[x + spec["fx"], y + spec["fy"]] = C["e"] + (255,)
    # warm glow on the ground
    gy = spec["ly"] + len(spec["logs"])
    for y in range(gy - 1, min(n - 1, gy + 2)):
        for x in range(2, n - 2):
            d = abs(x - n / 2) / (n / 2)
            if d < 0.7 and px[x, y][3]:
                r, g, b, a = px[x, y]
                f = (0.7 - d) * 0.6
                px[x, y] = (int(r + (200 - r) * f), int(g + (90 - g) * f), int(b + (40 - b) * f), 255)
    for key, ox, oy in (("logs", spec["lx"], spec["ly"]), ("flame", spec["fx"], spec["fy"])):
        for j, row in enumerate(spec[key]):
            for i, ch in enumerate(row):
                if ch in C:
                    px[ox + i, oy + j] = C[ch] + (255,)
    return im

big, small = tile(BIG), tile(SMALL)
small.save(root / "icons/icon16.png")
small.resize((32, 32), Image.NEAREST).save(root / "icons/icon32.png")
big.resize((48, 48), Image.NEAREST).save(root / "icons/icon48.png")
i128 = Image.new("RGBA", (128, 128), (0, 0, 0, 0))     # store spec: 96x96 art + 16px transparent padding
i128.paste(big.resize((96, 96), Image.NEAREST), (16, 16))
i128.save(root / "icons/icon128.png")
prev = Image.new("RGBA", (400, 140), (240, 240, 240, 255))
x = 8
for s in (16, 32, 48, 128):
    ic = Image.open(root / f"icons/icon{s}.png")
    prev.alpha_composite(ic, (x, 6)); x += s + 16
prev.save(root.parent / "icon_preview.png") if False else prev.save(pathlib.Path(__import__("tempfile").gettempdir()) / "veillee_icon_preview.png")
print("ok")
