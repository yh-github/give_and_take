"""Widen both Ninja Garden staircases in public/sprites/ninja_garden_bg.png.

Reads the ORIGINAL art from git (HEAD~ copy passed via --src) so the script is re-runnable:
  git show <rev>:public/sprites/ninja_garden_bg.png > /tmp/bg_orig.png
  python3 scripts/widen_garden_stairs.py /tmp/bg_orig.png public/sprites/ninja_garden_bg.png
Each staircase keeps its own rails and tread texture; the tread interior is tiled (mirrored) across the
new width between thin retaining-wall strips at both edges.
"""
import sys
from PIL import Image, ImageOps

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
out = im.copy()

NEW_L, NEW_R = 130, 766  # new stair outer edges (px); wall strips remain at x<130 and x>766

# name: (rail_left_x0, rail_left_x1, rail_right_x0, rail_right_x1, y0, y1)
BANDS = {
    'upper': (350, 380, 516, 548, 560 + 42, 560 + 458),
    'lower': (333, 362, 535, 565, 1880 + 46, 1880 + 496),
}

for name, (l0, l1, r0, r1, y0, y1) in BANDS.items():
    h = y1 - y0
    rail_w = max(l1 - l0, r1 - r0)
    left_rail = im.crop((l0, y0, l0 + rail_w, y1))
    right_rail = im.crop((r1 - rail_w, y0, r1, y1))
    interior = im.crop((l1 + 10, y0, r0 - 10, y1))  # inset to drop rail-shadow columns
    iw = interior.width
    interior_mirror = ImageOps.mirror(interior)

    x0 = NEW_L + rail_w
    x1 = NEW_R - rail_w
    x = x0
    k = 0
    while x < x1:
        tile = interior if k % 2 == 0 else interior_mirror
        w = min(iw, x1 - x)
        out.paste(tile.crop((0, 0, w, h)), (x, y0))
        x += w
        k += 1
    out.paste(left_rail, (NEW_L, y0))
    out.paste(right_rail, (NEW_R - rail_w, y0))

out.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(dst, optimize=True)
print('saved', dst)
