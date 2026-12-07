"""
Text-free background patches for the scroll text reveal.

For every scene, the baked wording inside each text box (from js/scenes.js) is detected
against a local median background, then filled with a multi-scale normalised-convolution
blur plus matching grain.  Only the crop around the text column is saved:

  assets/derived/s{id}-clean.webp / .png
  js/clean.js   ->  window.INVITE_CLEAN = { id: [x0, y0, x1, y1], ... }

The page shows these patches as "covers" over the text and fades / wipes them away, so
the text that appears is always the untouched original image underneath.
Run:  python tools/textless.py   (needs node on PATH to read js/scenes.js)
"""
import json, os, subprocess
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "assets")
D = os.path.join(A, "derived")
FILE = {"1": "1", "2": "2", "3": "3", "4": "4", "5": "5", "dua": "dua", "closing": "derived/closing-moved"}  # closing: wording lifted by tools/move_block.py
DEBUG = os.environ.get("TEXTLESS_DEBUG")


def scenes():
    js = ("global.window={};require(process.argv[1]);"
          "console.log(JSON.stringify(window.INVITE.scenes))")
    out = subprocess.check_output(["node", "-e", js, os.path.join(ROOT, "js", "scenes.js")])
    return json.loads(out)


def odd(v):
    v = int(v)
    return v + 1 if v % 2 == 0 else v


def text_mask(img, box, H, W, faint=False):
    x0, y0, x1, y1 = box
    m = 60
    X0, Y0, X1, Y1 = max(0, x0 - m), max(0, y0 - m), min(W, x1 + m), min(H, y1 + m)
    reg = img[Y0:Y1, X0:X1]
    k = odd(np.clip((y1 - y0) * 0.55, 31, 91))
    bg = cv2.medianBlur(reg, k)
    diff = np.abs(reg.astype(np.int16) - bg.astype(np.int16)).max(axis=2)
    lum = cv2.cvtColor(reg, cv2.COLOR_BGR2GRAY).astype(np.int16)
    lbg = cv2.cvtColor(bg, cv2.COLOR_BGR2GRAY).astype(np.int16)
    raw = (diff > (6 if faint else 16)) | (np.abs(lum - lbg) > (4 if faint else 12))
    inside = np.zeros_like(raw)
    g = 5
    inside[max(0, y0 - g - Y0):y1 + g - Y0, max(0, x0 - g - X0):x1 + g - X0] = True
    raw = (raw & inside).astype(np.uint8)
    # tight glyph alpha for the sliding "ink" copy (1px grown, AA-soft)
    tight = cv2.dilate(raw, np.ones((3, 3), np.uint8))
    tfull = np.zeros((H, W), np.uint8)
    tfull[Y0:Y1, X0:X1] = tight
    raw = cv2.morphologyEx(raw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    raw = cv2.dilate(raw, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    full = np.zeros((H, W), np.uint8)
    full[Y0:Y1, X0:X1] = raw
    # never touch anything beyond the box + 7px
    lim = np.zeros((H, W), np.uint8)
    lim[max(0, y0 - 7):y1 + 7, max(0, x0 - 7):x1 + 7] = 1
    return full & lim, tfull & lim


def fill(img, mask):
    """Normalised convolution at growing scales: each hole pixel takes the finest scale
    that has enough known neighbours."""
    f = img.astype(np.float32)
    known = (1 - mask).astype(np.float32)
    out = f.copy()
    done = known.copy()
    for s in (3, 6, 12, 24, 48, 96):
        num = cv2.GaussianBlur(f * known[..., None], (0, 0), s)
        den = cv2.GaussianBlur(known, (0, 0), s)
        est = num / np.maximum(den, 1e-6)[..., None]
        take = (done < 0.5) & (den > 0.18)
        out[take] = est[take]
        done[take] = 1
    # smooth the filled area once more so it carries no blotches, keep known pixels exact
    sm = cv2.GaussianBlur(out, (0, 0), 2.0)
    m3 = mask.astype(bool)
    out[m3] = sm[m3]
    return out


def grain_like(img, mask):
    f = img.astype(np.float32)
    hi = f - cv2.GaussianBlur(f, (0, 0), 1.4)
    ring = cv2.dilate(mask, np.ones((25, 25), np.uint8)) & (1 - mask)
    if ring.sum() < 50:
        return np.zeros_like(f)
    sd = hi[ring.astype(bool)].std(axis=0)
    rng = np.random.default_rng(7)
    n = rng.standard_normal(f.shape[:2]).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 0.7)
    n /= max(n.std(), 1e-6)
    return n[..., None] * (sd * 0.85)[None, None, :]


def main():
    out = {}
    for s in scenes():
        sid = s["id"]
        img = cv2.imread(os.path.join(A, FILE[sid] + ".png"), cv2.IMREAD_COLOR)
        H, W = img.shape[:2]
        mask = np.zeros((H, W), np.uint8)
        ink = np.zeros((H, W), np.uint8)
        boxes = [t["b"] for t in s.get("text", [])]
        for t in s.get("text", []):
            m1, m2 = text_mask(img, t["b"], H, W, t.get("faint", False))
            mask |= m1; ink |= m2
        filled = fill(img, mask)
        filled += grain_like(img, mask) * mask[..., None]
        soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.2)
        soft = np.maximum(soft, mask * 0.0)
        res = img.astype(np.float32) * (1 - soft[..., None]) + filled * soft[..., None]
        res = np.clip(res + 0.5, 0, 255).astype(np.uint8)
        # crop: union of text boxes + margin
        m = 40
        x0 = max(0, min(b[0] for b in boxes) - m); y0 = max(0, min(b[1] for b in boxes) - m)
        x1 = min(W, max(b[2] for b in boxes) + m); y1 = min(H, max(b[3] for b in boxes) + m)
        crop = res[y0:y1, x0:x1]
        pil = Image.fromarray(crop[:, :, ::-1])
        pil.save(os.path.join(D, f"s{sid}-clean.webp"), quality=90, method=6)
        pil.save(os.path.join(D, f"s{sid}-clean.png"), optimize=True)
        out[sid] = [int(x0), int(y0), int(x1), int(y1)]
        # ink cut-out: the original wording on transparent, same crop as the clean patch
        ia = cv2.GaussianBlur(ink.astype(np.float32), (0, 0), 0.8)
        ia = np.clip(np.maximum(ia, ink * 0.0) * 255 + 0.5, 0, 255).astype(np.uint8)
        rgba = np.dstack([img[:, :, ::-1], ia])[y0:y1, x0:x1]
        ip = Image.fromarray(rgba, "RGBA")
        ip.save(os.path.join(D, f"s{sid}-ink.webp"), quality=92, method=6)
        ip.save(os.path.join(D, f"s{sid}-ink.png"), optimize=True)
        if DEBUG:
            cv2.imwrite(os.path.join(DEBUG, f"clean-{sid}.jpg"), res, [cv2.IMWRITE_JPEG_QUALITY, 88])
        print(sid, out[sid], "masked px:", int(mask.sum()))
    with open(os.path.join(ROOT, "js", "clean.js"), "w", encoding="utf-8") as fh:
        fh.write("/* generated by tools/textless.py: crop box (scene px) of each text-free patch */\n")
        fh.write("window.INVITE_CLEAN = " + json.dumps(out) + ";\n")


if __name__ == "__main__":
    main()
