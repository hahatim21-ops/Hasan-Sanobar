"""
Offline asset preparation for the Hasan & Sanobar invitation site.

Run from the project root:   python tools/prepare.py
Needs: Pillow, numpy, opencv-python (ffmpeg on PATH for the AAC copy of the music).

What it does
  1. Normalises source filenames in assets/ (1.PNG -> 1.png, dua.png.PNG -> dua.png ...)
     and copies the single audio file to assets/music.mp3 (+ assets/music.m4a via ffmpeg).
  2. Hanging objects (chandelier, lanterns): soft cut-out + inpainted clean plate.
     The cut-out colour is "unmixed" against the plate so that at angle 0
     plate*(1-a) + cut*a reproduces the original image exactly.
  3. WebP (q85) of every scene (plate where one exists) + PNG fallbacks for plates.
  4. Gate textures (curtain fabric tile, transparent "سح" mark), favicon, OG image,
     pre-blurred backdrop thumbnails, glyph masks for the Arabic lines, fountain water masks.
"""
import os, re, glob, json, shutil, subprocess
import numpy as np
import cv2
from PIL import Image, ImageFilter, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "assets")
D = os.path.join(A, "derived")
os.makedirs(D, exist_ok=True)
SCENES = ["1", "2", "3", "4", "5", "dua", "closing"]


# --------------------------------------------------------------------------- 1. names
def normalise_names():
    files = os.listdir(A)
    for want in SCENES + ["monogram"]:
        target = want + ".png"
        if target in files:
            continue
        for f in files:
            stem = re.sub(r"(\.png)+$", "", f, flags=re.I)
            if stem.lower() == want and os.path.isfile(os.path.join(A, f)):
                tmp = os.path.join(A, "_tmp_" + target)
                os.rename(os.path.join(A, f), tmp)
                os.rename(tmp, os.path.join(A, target))
                print("renamed", f, "->", target)
                break
    audio = [f for f in os.listdir(A) if re.search(r"\.(mpeg|mp3|mpga|m4a|aac|wav|ogg)$", f, re.I)
             and f not in ("music.mp3", "music.m4a")]
    if audio and not os.path.exists(os.path.join(A, "music.mp3")):
        shutil.copyfile(os.path.join(A, audio[0]), os.path.join(A, "music.mp3"))
        print("copied", audio[0], "-> music.mp3")
    if os.path.exists(os.path.join(A, "music.mp3")) and not os.path.exists(os.path.join(A, "music.m4a")):
        try:
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(A, "music.mp3"),
                            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
                            os.path.join(A, "music.m4a")], check=True)
            print("made music.m4a")
        except Exception as e:  # ffmpeg missing is fine: the mp3 is enough
            print("ffmpeg skipped:", e)


def load(name):
    return cv2.imread(os.path.join(A, name + ".png"), cv2.IMREAD_COLOR)


def save_rgba(path_noext, bgr, alpha, webp_q=90):
    rgba = np.dstack([bgr[:, :, ::-1], alpha]).astype(np.uint8)
    im = Image.fromarray(rgba, "RGBA")
    im.save(path_noext + ".png", optimize=True)
    im.save(path_noext + ".webp", quality=webp_q, method=6)


# --------------------------------------------------------------------------- 2. hanging objects
OBJECTS = {
    # scene: list of objects. roi = polygon limiting the object; pivot = top mount point.
    "4": [dict(id="chand", kind="key-dark", pivot=(468, 0),
               roi=[(336, 0), (606, 0), (652, 36), (654, 160), (606, 214), (500, 242), (432, 242),
                    (328, 204), (303, 150), (306, 52)])],
    "5": [dict(id="lanA", kind="grabcut", pivot=(763, 168), chain=[(763, 168), (763, 236)],
               body=(718, 220, 810, 434)),
          dict(id="lanB", kind="grabcut", pivot=(855, 300), chain=[(855, 300), (855, 366)],
               body=(802, 350, 910, 620))],
    "dua": [dict(id="lan", kind="grabcut", pivot=(833, 178), chain=[(833, 178), (833, 294)],
                 body=(780, 280, 890, 508))],
    "closing": [dict(id="lan", kind="grabcut", pivot=(836, 140), chain=[(836, 140), (836, 287)],
                     body=(786, 276, 892, 503))],
}


def poly_mask(shape, pts):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255)
    return m


def fill_holes(binm):
    h, w = binm.shape
    ff = binm.copy()
    mask = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, mask, (0, 0), 255)
    return binm | cv2.bitwise_not(ff)


def chain_alpha(img, p0, p1, half=7):
    """Thin dark-gold chain on a light wall: key on darkness vs local background."""
    strip = np.zeros(img.shape[:2], np.uint8)
    cv2.line(strip, p0, p1, 255, half * 2)
    f = img.astype(np.float32)
    bg = cv2.medianBlur(img, 31).astype(np.float32)
    d = np.clip((bg - f).max(axis=2), 0, None)        # how much darker than surroundings
    sat = (f.max(axis=2) - f.min(axis=2))
    a = np.clip((d - 12) / 30, 0, 1) * np.clip((sat - 25) / 30 + 0.4, 0, 1)
    a = cv2.GaussianBlur(a, (3, 3), 0)
    return (a * (strip > 0)).astype(np.float32)


def object_alpha(img, ob):
    h, w = img.shape[:2]
    if ob["kind"] == "key-dark":
        roi = poly_mask(img.shape, ob["roi"]) > 0
        f = img.astype(np.float32)
        lum = 0.299 * f[:, :, 2] + 0.587 * f[:, :, 1] + 0.114 * f[:, :, 0]
        warm = f[:, :, 2] - f[:, :, 0]                  # R - B : gold / candle light
        wall = np.median(lum[roi & (lum < 50)])
        score = (lum - wall) * 0.8 + np.clip(warm - 25, 0, None) * 0.6
        a = np.clip((score - 22) / 55, 0, 1)
        a = cv2.GaussianBlur(a, (3, 3), 0)
        # fade the ROI border so nothing is cut with a hard edge
        soft = cv2.GaussianBlur(roi.astype(np.float32), (0, 0), 3)
        return (a * soft).astype(np.float32)
    # grabcut lantern
    x0, y0, x1, y1 = ob["body"]
    mask = np.zeros((h, w), np.uint8)
    bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(img, mask, (x0, y0, x1 - x0, y1 - y0), bgd, fgd, 6, cv2.GC_INIT_WITH_RECT)
    fg = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
    if n > 1:
        big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
        fg = np.where(lab == big, 255, 0).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    fg = fill_holes(fg)
    fg = cv2.erode(fg, np.ones((2, 2), np.uint8))
    a = cv2.GaussianBlur(fg.astype(np.float32) / 255, (0, 0), 1.0)
    a = np.maximum(a, chain_alpha(img, ob["chain"][0], ob["chain"][1]))
    return a


def make_plate_and_cut(img, alpha, dil=4):
    m = (alpha > 0.03).astype(np.uint8) * 255
    m = cv2.dilate(m, np.ones((dil * 2 + 1, dil * 2 + 1), np.uint8))
    plate = cv2.inpaint(img, m, 9, cv2.INPAINT_TELEA)
    # Smooth the inpainted fill a little so TELEA streaks do not show.
    blur = cv2.GaussianBlur(plate, (0, 0), 3)
    mf = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 2)[:, :, None]
    inner = cv2.erode(m, np.ones((5, 5), np.uint8)).astype(np.float32)[:, :, None] / 255
    plate = (plate * (1 - inner * 0.6) + blur * inner * 0.6).astype(np.float32)
    plate = img * (1 - mf) + plate * mf
    plate = np.where(m[:, :, None] > 0, plate, img).astype(np.uint8)
    # unmix colour so composite at rest == original (use the 8-bit alpha that will ship)
    alpha = np.round(np.clip(alpha, 0, 1) * 255) / 255
    a = alpha[:, :, None]
    with np.errstate(divide="ignore", invalid="ignore"):
        cut = (img.astype(np.float32) - (1 - a) * plate.astype(np.float32)) / np.maximum(a, 1e-3)
    bad = ((cut < -0.5) | (cut > 255.5)).any(axis=2) & (m > 0)
    # where unmixing would clip, make the pixel opaque original instead -> still exact
    alpha = np.where(bad, 1.0, alpha)
    cut = np.where(bad[:, :, None], img, cut)
    cut = np.clip(np.where(alpha[:, :, None] > 0, cut, img), 0, 255).astype(np.uint8)
    return plate, cut, m, alpha


def process_objects():
    meta = {}
    for scene, obs in OBJECTS.items():
        img = load(scene)
        h, w = img.shape[:2]
        plate = img.copy()
        meta[scene] = []
        for ob in obs:
            alpha = object_alpha(plate, ob)
            p2, cut, m, alpha = make_plate_and_cut(plate, alpha)
            ys, xs = np.where(alpha > 0.01)
            x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
            x0, y0 = max(0, x0 - 2), max(0, y0 - 2)
            x1, y1 = min(w, x1 + 2), min(h, y1 + 2)
            a8 = (np.clip(alpha, 0, 1) * 255 + 0.5).astype(np.uint8)
            save_rgba(os.path.join(D, f"s{scene}-{ob['id']}"), cut[y0:y1, x0:x1], a8[y0:y1, x0:x1])
            # verification: composite at angle 0 vs original
            af = (a8[y0:y1, x0:x1].astype(np.float32) / 255)[:, :, None]
            comp = cut[y0:y1, x0:x1] * af + p2[y0:y1, x0:x1] * (1 - af)
            err = np.abs(comp - img[y0:y1, x0:x1].astype(np.float32))
            print(f"  {scene}/{ob['id']}: box {x0},{y0},{x1},{y1}  rest-error mean {err.mean():.2f} max {err.max():.0f}")
            meta[scene].append(dict(id=ob["id"], box=[int(x0), int(y0), int(x1), int(y1)],
                                    pivot=list(ob["pivot"])))
            plate = p2
        cv2.imwrite(os.path.join(D, f"s{scene}-plate.png"), plate, [cv2.IMWRITE_PNG_COMPRESSION, 9])
        Image.fromarray(plate[:, :, ::-1]).save(os.path.join(D, f"s{scene}-plate.webp"), quality=85, method=6)
    return meta


# --------------------------------------------------------------------------- 3. webp
def scene_webp():
    for s in SCENES:
        if s in OBJECTS:
            continue
        Image.open(os.path.join(A, s + ".png")).convert("RGB").save(
            os.path.join(D, f"s{s}.webp"), quality=85, method=6)


# --------------------------------------------------------------------------- 4. textures etc.
def ink_alpha(img, box, pad=8, lo=10, hi=60):
    x0, y0, x1, y1 = box
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad
    bg = cv2.medianBlur(img, 51)
    crop = img[y0:y1, x0:x1].astype(np.float32)
    bgc = bg[y0:y1, x0:x1].astype(np.float32)
    d = np.abs(crop - bgc).max(axis=2)
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    return crop, bgc, a, (x0, y0, x1, y1)


def gate_assets():
    one = load("1")
    # fabric tile from the right curtain (fabric only): the column-mean fold profile +
    # vertical-only sheen streaks + fine velvet grain, mirrored so it tiles seamlessly.
    crop = one[15:600, 735:935].astype(np.float32)
    prof = crop.mean(axis=0, keepdims=True)
    det = crop - cv2.GaussianBlur(crop, (0, 0), 5)
    streak = cv2.GaussianBlur(det, (1, 0), sigmaX=0.6, sigmaY=60)
    grain = crop - cv2.GaussianBlur(crop, (0, 0), 1.2)
    hh = crop.shape[0]
    shade = np.linspace(-6, 4, hh)[:, None, None]
    fab = np.repeat(prof, hh, axis=0) + streak * 1.6 + grain * 0.5 + shade
    tile = np.clip(np.hstack([fab, fab[:, ::-1]]), 0, 255).astype(np.uint8)
    Image.fromarray(tile[:, :, ::-1]).save(os.path.join(D, "fabric.webp"), quality=86, method=6)
    Image.fromarray(tile[:, :, ::-1]).save(os.path.join(D, "fabric.jpg"), quality=86)
    # transparent سح mark (unmixed from the cream wall)
    crop, bgc, a, _ = ink_alpha(one, (389, 663, 574, 830), pad=10)
    a = cv2.GaussianBlur(a, (3, 3), 0)
    with np.errstate(divide="ignore", invalid="ignore"):
        col = (crop - (1 - a[:, :, None]) * bgc) / np.maximum(a[:, :, None], 1e-3)
    col = np.clip(np.where(a[:, :, None] > 0.02, col, crop), 0, 255).astype(np.uint8)
    a8 = (a * 255).astype(np.uint8)
    save_rgba(os.path.join(D, "mark"), col, a8)
    mark = Image.open(os.path.join(D, "mark.png"))
    # favicons: mark on a cream disc with a thin gold ring
    for size, name in ((64, "favicon.png"), (180, "apple-touch-icon.png"), (192, "icon-192.png")):
        S = size * 4
        im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im)
        dr.ellipse((4, 4, S - 4, S - 4), fill=(248, 238, 220, 255), outline=(190, 150, 80, 255), width=max(4, S // 40))
        mw = int(S * 0.56)
        mh = int(mark.height * mw / mark.width)
        m = mark.resize((mw, mh), Image.LANCZOS)
        im.alpha_composite(m, ((S - mw) // 2, (S - mh) // 2))
        im.resize((size, size), Image.LANCZOS).save(os.path.join(ROOT, name) if name == "favicon.png" else os.path.join(D, name))
    # OG image 1200x630 from image 2
    two = Image.open(os.path.join(A, "2.png")).convert("RGB")
    bgim = two.resize((1200, int(1200 * two.height / two.width)), Image.LANCZOS)
    bgim = bgim.crop((0, (bgim.height - 630) // 2, 1200, (bgim.height - 630) // 2 + 630)).filter(ImageFilter.GaussianBlur(28))
    bgim = Image.blend(bgim, Image.new("RGB", bgim.size, (60, 52, 36)), 0.25)
    fg = two.resize((int(630 * two.width / two.height), 630), Image.LANCZOS)
    bgim.paste(fg, ((1200 - fg.width) // 2, 0))
    bgim.save(os.path.join(D, "og.jpg"), quality=84, optimize=True, progressive=True)
    # pre-blurred backdrop thumbs
    for s in SCENES:
        src = os.path.join(D, f"s{s}-plate.png") if s in OBJECTS else os.path.join(A, s + ".png")
        im = Image.open(src).convert("RGB")
        im = im.resize((120, int(120 * im.height / im.width)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(5))
        im.save(os.path.join(D, f"bg-{s}.jpg"), quality=70)


GLYPHS = {  # Arabic items that get a glyph-shaped glow after their wipe
    "1": {"mono": (389, 663, 574, 830)},
    "2": {"seal": (440, 555, 606, 705)},
    "3": {"bism": (235, 283, 706, 352)},
    "dua": {"fa": (434, 192, 507, 340), "ar1": (193, 584, 748, 671), "ar2": (249, 687, 692, 794)},
}


def glyph_masks():
    for s, items in GLYPHS.items():
        img = load(s)
        for k, box in items.items():
            _, _, a, b = ink_alpha(img, box, pad=8, lo=14, hi=70)
            a8 = (cv2.GaussianBlur(a, (3, 3), 0) * 255).astype(np.uint8)
            white = np.full(a8.shape + (3,), 255, np.uint8)
            save_rgba(os.path.join(D, f"glyph-{s}-{k}"), white, a8)
            print("  glyph", s, k, "box", b)


# Fountain water: zone = where the displacement / streaks may act; strands = bright water pixels.
FOUNTAINS = {
    "3": dict(rect=(0, 1120, 470, 1600),
              streams=[[(0, 1196), (112, 1196), (118, 1262), (0, 1262)],
                       [(96, 1250), (222, 1246), (230, 1500), (100, 1500)]],
              pool=[(0, 1462), (250, 1462), (390, 1478), (430, 1505), (380, 1536), (200, 1545), (0, 1540)]),
    "dua": dict(rect=(130, 1110, 810, 1560),
                streams=[[(392, 1178), (540, 1178), (546, 1282), (386, 1282)],
                         [(310, 1272), (372, 1272), (372, 1480), (306, 1480)],
                         [(560, 1272), (622, 1272), (626, 1480), (566, 1480)],
                         [(370, 1282), (566, 1282), (566, 1330), (370, 1330)]],
                pool=[(150, 1462), (440, 1450), (790, 1462), (800, 1495), (640, 1520), (300, 1522), (140, 1496)]),
    "closing": dict(rect=(130, 1130, 810, 1580),
                    streams=[[(392, 1192), (540, 1192), (546, 1300), (386, 1300)],
                             [(312, 1290), (374, 1290), (374, 1496), (308, 1496)],
                             [(562, 1290), (622, 1290), (626, 1496), (566, 1496)],
                             [(372, 1300), (566, 1300), (566, 1346), (372, 1346)]],
                    pool=[(150, 1476), (440, 1464), (790, 1476), (800, 1510), (640, 1536), (300, 1538), (140, 1510)]),
}


def water_masks():
    for s, f in FOUNTAINS.items():
        img = load(s)
        x0, y0, x1, y1 = f["rect"]
        sh = img.shape
        zone_s = np.zeros(sh[:2], np.float32)
        for p in f["streams"]:
            zone_s = np.maximum(zone_s, poly_mask(sh, p).astype(np.float32) / 255)
        zone_p = poly_mask(sh, f["pool"]).astype(np.float32) / 255
        zone_s = cv2.GaussianBlur(zone_s, (0, 0), 5)
        zone_p = cv2.GaussianBlur(zone_p, (0, 0), 5)
        fimg = img.astype(np.float32)
        bg = cv2.GaussianBlur(fimg, (0, 0), 9)
        lum = fimg.mean(axis=2)
        bright = np.clip((lum - bg.mean(axis=2) - 4) / 22, 0, 1)
        sat = (fimg.max(axis=2) - fimg.min(axis=2))
        whiteish = np.clip((70 - sat) / 40, 0, 1)
        strands = cv2.GaussianBlur(bright * whiteish, (3, 3), 0) * np.clip(zone_s * 1.4, 0, 1)
        for name, arr in (("zone", np.maximum(zone_s, zone_p)), ("streams", zone_s), ("pool", zone_p), ("strands", strands)):
            a8 = (np.clip(arr[y0:y1, x0:x1], 0, 1) * 255).astype(np.uint8)
            rgba = np.dstack([np.full_like(a8, 255)] * 3 + [a8])   # white with alpha = mask (canvas destination-in)
            Image.fromarray(rgba, "RGBA").save(os.path.join(D, f"water-{s}-{name}.png"), optimize=True)
        print("  water", s, f["rect"])


def edge_colours():
    out = {}
    for s in SCENES:
        im = load(s)[:, :, ::-1].astype(np.float32)
        top = im[:6].reshape(-1, 3).mean(0); bot = im[-6:].reshape(-1, 3).mean(0)
        out[s] = dict(top="#%02x%02x%02x" % tuple(int(v) for v in top),
                      bottom="#%02x%02x%02x" % tuple(int(v) for v in bot),
                      size=[int(im.shape[1]), int(im.shape[0])])
    return out


if __name__ == "__main__":
    normalise_names()
    print("objects:")
    meta = process_objects()
    scene_webp()
    gate_assets()
    print("glyphs:")
    glyph_masks()
    print("water:")
    water_masks()
    info = dict(objects=meta, edges=edge_colours())
    with open(os.path.join(D, "meta.json"), "w") as fh:
        json.dump(info, fh, indent=1)
    print(json.dumps(info, indent=1))
