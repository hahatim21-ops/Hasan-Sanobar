"""
Lift the closing page's wording + "Regards" card a little, to make room for the countdown
above the fountain.  The wording is never retyped: the original pixels of every text line,
ornament and the card are carried up as they are.

Only their difference from the bare wall is moved (orig - wall), and it is added onto the
wall at the new height, so the cream gradient behind them stays exactly the page's own.

  in : assets/closing.png, assets/derived/sclosing-plate.png (lantern removed),
       the closing text boxes in js/scenes.js (ORIGINAL positions, below)
  out: assets/derived/closing-moved.png      full image, read by tools/textless.py
       assets/derived/sclosing-moved.webp/.png the page's base (lantern-free plate)

Run:  python tools/move_block.py   then   python tools/textless.py
"""
import os, sys
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "assets")
D = os.path.join(A, "derived")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textless import text_mask        # noqa: E402
from gate_cut import fill             # noqa: E402

DY = -78   # px (image space); the title then clears the hanging blossoms by ~10px
# original boxes of the closing wording (js/scenes.js holds the moved ones)
TEXT = [(205, 466, 742, 492), (280, 522, 660, 566), (181, 601, 760, 687), (171, 719, 771, 755),
        (144, 763, 790, 799), (342, 807, 599, 842), (280, 873, 660, 917),
        (388, 977, 561, 997), (203, 1017, 735, 1088)]
CARD = (176, 947, 766, 1113)
CARD_R = 25


def rounded(shape, box, r):
    m = np.zeros(shape, np.uint8)
    x0, y0, x1, y1 = box
    cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 1, -1)
    cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 1, -1)
    for cx, cy in ((x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)):
        cv2.circle(m, (cx, cy), r, 1, -1)
    return m


def main():
    full = cv2.imread(os.path.join(A, "closing.png"), cv2.IMREAD_COLOR)
    plate = cv2.imread(os.path.join(D, "sclosing-plate.png"), cv2.IMREAD_COLOR)
    H, W = full.shape[:2]
    # what moves: every glyph (grown a little) + the card with its soft shadow
    m = np.zeros((H, W), np.uint8)
    for b in TEXT:
        _, tight = text_mask(full, b, H, W)
        m |= tight
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    card = rounded((H, W), CARD, CARD_R)
    card = cv2.dilate(card, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    card[CARD[3]:CARD[3] + 24, CARD[0] + 10:CARD[2] - 10] |= 1        # shadow under the card
    # ...but never the urn foliage that brushes the card's sides: leaves and blossoms stay put
    hsv = cv2.cvtColor(full, cv2.COLOR_BGR2HSV)
    leafy = ((hsv[..., 1] > 55) & (hsv[..., 2] < 235)) | ((hsv[..., 0] > 150) & (hsv[..., 1] > 25))
    keep_out = np.zeros((H, W), np.uint8)
    inner = cv2.dilate(rounded((H, W), CARD, CARD_R), np.ones((7, 7), np.uint8))   # card + its gold rim
    for b in TEXT:
        inner[b[1] - 8:b[3] + 8, b[0] - 8:b[2] + 8] = 1
    keep_out[leafy & (inner == 0)] = 1
    keep_out = cv2.dilate(keep_out, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    card &= 1 - keep_out
    m |= card
    m &= 1 - keep_out
    hole = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) & (1 - keep_out)

    # bare wall, same lighting; the foliage is not used as a source (no green / pink smudges)
    wall = np.clip(fill(full, hole | keep_out), 0, 255)
    alpha = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 3)[..., None]
    delta = (full.astype(np.float32) - wall) * alpha                  # wording + card only

    shift = np.float32([[1, 0, 0], [0, 1, DY]])
    moved_delta = cv2.warpAffine(delta, shift, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    hs = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2)[..., None]

    for src, name in ((full, "closing-moved"), (plate, "sclosing-moved")):
        base = src.astype(np.float32)
        bare = base * (1 - hs) + wall * hs     # wording lifted off (the plate differs only at the lantern)
        out = np.clip(bare + moved_delta + .5, 0, 255).astype(np.uint8)
        im = Image.fromarray(out[:, :, ::-1])
        im.save(os.path.join(D, name + ".png"), optimize=True)
        if name == "sclosing-moved":
            im.save(os.path.join(D, name + ".webp"), quality=85, method=6)
    print("moved by", DY, "px")


if __name__ == "__main__":
    main()
