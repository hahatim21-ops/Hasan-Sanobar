"""
Gate layers for the opening (tied-back curtains that untie and glide off-screen).

Everything is cut from image 1 itself, so at rest the gate is image 1 pixel for pixel:

  assets/derived/gate-wall.webp     image 1 with the curtains, ropes and wording removed
                                     (the wording comes back from s1-ink.webp on top)
  assets/derived/gate-tiedL/R.webp  each curtain with its tie exactly as in image 1 (shown at rest)
  assets/derived/gate-curtL/R.webp  each curtain on transparent, the rope + tassels painted out
  assets/derived/gate-ropeL/R.webp  each rope bow + tassels on transparent
  js/gate.js                        window.INVITE_GATE = crop boxes (image-1 px)

Run after tools/textless.py:  python tools/gate_cut.py
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "assets")
D = os.path.join(A, "derived")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textless import grain_like  # noqa: E402

# inner edges of the curtains in image 1, every 8 rows (measured + smoothed)
EDGE_L = [453,453,451,449,447,444,442,440,438,435,433,431,429,426,424,422,419,417,415,413,411,408,405,403,401,400,398,396,392,388,386,386,382,376,371,368,366,365,364,362,359,354,347,342,339,336,332,329,327,327,331,335,334,332,328,326,324,321,318,316,313,309,307,304,301,298,295,291,288,286,284,280,277,274,271,267,263,260,256,254,249,246,243,239,235,232,228,224,220,216,213,209,203,197,195,191,186,183,182,181,180,178,177,176,174,173,172,171,169,168,167,165,164,163,162,160,159,158,156,155,154,153,151,150,149,147,146,146,146,147,148,150,152,155,157,158,160,162,163,164,165,168,170,171,172,173,175,175,177,178,180,181,182,183,184,185,187,188,189,190,191,192,194,195,196,197,198,199,200,202,204,205,206,208,209,210,211,212,214,215,216,217,219,220,221,222,223,224,226,227,228,229,230,231,232,234,236,236,236,238,239,241,242,243,244,245,247,248,249,250]
EDGE_R = [480,481,482,484,486,488,490,491,493,495,497,499,501,503,505,507,509,511,513,515,517,519,521,523,525,527,529,532,534,535,537,539,541,544,546,548,550,552,555,557,559,562,564,566,569,571,573,576,578,580,583,585,588,590,593,596,598,601,605,607,610,613,616,619,622,625,629,632,635,638,641,645,648,651,654,659,663,665,669,673,677,681,685,688,693,697,702,706,711,716,720,724,729,733,737,742,746,749,751,753,755,757,759,761,763,766,768,770,772,774,776,778,780,783,785,787,789,791,793,795,797,800,802,804,806,808,808,802,795,793,792,790,788,786,785,783,781,780,778,777,777,776,773,771,771,770,770,769,768,765,762,762,762,762,762,761,760,759,758,757,756,753,748,747,746,745,744,743,741,739,738,738,738,736,735,734,732,731,730,729,728,727,726,725,724,723,721,720,718,717,717,716,715,714,714,713,712,711,710,709,707,705,704,702,700,698,697,696,696,696]
TIE_BAND = (806, 1250)     # rows replaced by velvet once the ties drop
ROPE_BOX = {"L": (0, 818, 212, 1184), "R": (738, 818, 941, 1184)}
DEBUG = os.environ.get("GATE_DEBUG")


def fill(img, mask, scales=(3, 6, 12, 24, 48, 96, 192, 384, 768)):
    """Normalised convolution at growing scales (as in textless.py, reaching much further:
    the wall has to continue right behind the curtains)."""
    f = img.astype(np.float32)
    known = (1 - mask).astype(np.float32)
    out = f.copy()
    done = known.copy()
    for sc in scales:
        num = cv2.GaussianBlur(f * known[..., None], (0, 0), sc)
        den = cv2.GaussianBlur(known, (0, 0), sc)
        est = num / np.maximum(den, 1e-6)[..., None]
        take = (done < 0.5) & (den > 0.05)
        out[take] = est[take]
        done[take] = 1
    sm = cv2.GaussianBlur(out, (0, 0), 3.0)
    m3 = mask.astype(bool)
    out[m3] = sm[m3]
    return out


def save_rgba(name, rgb, a, box):
    x0, y0, x1, y1 = box
    rgba = np.dstack([rgb[y0:y1, x0:x1, ::-1], a[y0:y1, x0:x1]])
    im = Image.fromarray(rgba, "RGBA")
    im.save(os.path.join(D, name + ".webp"), quality=90, method=6)
    im.save(os.path.join(D, name + ".png"), optimize=True)


def bbox(a, pad, W, H):
    ys, xs = np.where(a > 4)
    return [int(max(0, xs.min() - pad)), int(max(0, ys.min() - pad)),
            int(min(W, xs.max() + 1 + pad)), int(min(H, ys.max() + 1 + pad))]


def biggest(m, seed_x):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    best, area = 0, 0
    for i in range(1, n):
        x, y, w, h, ar = st[i]
        if (x <= seed_x <= x + w) and ar > area:
            best, area = i, ar
    return (lab == best).astype(np.uint8)


def fill_holes(m):
    inv = (m == 0).astype(np.uint8)
    n, lab = cv2.connectedComponents(inv, connectivity=4)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist())
    holes = (lab > 0) & ~np.isin(lab, list(border))
    small = np.bincount(lab.ravel())
    holes &= small[lab] < 350          # pinholes only: the bow loops stay open
    return ((m > 0) | holes).astype(np.uint8)


def main():
    img = cv2.imread(os.path.join(A, "1.png"), cv2.IMREAD_COLOR)
    H, W = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.int16)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    wallbg = cv2.medianBlur(img, 61).astype(np.int16)
    wdiff = np.abs(img.astype(np.int16) - wallbg).max(axis=2)

    # ---- ropes: inside each rope box, the bright cream / tan cord and tassels
    rope = np.zeros((H, W), np.uint8)
    wall = (h <= 19) & (s < 50) & (wdiff < 14)
    cord = (h <= 22) & (v >= 110) & (s >= 22) & ~wall
    for k, (x0, y0, x1, y1) in ROPE_BOX.items():
        r = np.zeros((H, W), np.uint8)
        r[y0:y1, x0:x1] = cord[y0:y1, x0:x1]
        r = cv2.morphologyEx(r, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        r = cv2.morphologyEx(r, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
        n, lab, st, _ = cv2.connectedComponentsWithStats(r, 8)
        keep = np.zeros_like(r)
        for i in range(1, n):
            if st[i, 4] > 600:
                keep[lab == i] = 1
        keep[y0:y1, x0:x1] = fill_holes(keep[y0:y1, x0:x1])
        rope |= keep
    rope = cv2.dilate(rope, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))

    # ---- curtains: everything outside the measured inner edges
    EL, ER = np.array(EDGE_L, float), np.array(EDGE_R, float)
    ys = np.arange(H) / 8.0
    el = np.interp(ys, np.arange(len(EL)), EL)
    er = np.interp(ys, np.arange(len(ER)), ER)
    X = np.arange(W)[None, :]
    curt = {"L": (X < el[:, None]).astype(np.uint8), "R": (X > er[:, None]).astype(np.uint8)}

    # ---- curtains with the ropes painted out (velvet folds continue vertically)
    cbody = curt["L"] | curt["R"]
    # the whole gathered band of each tie (cord, tassels, and the shadows they cast on the velvet)
    hole = np.zeros((H, W), np.uint8)
    for k, (x0, y0, x1, y1) in ROPE_BOX.items():
        hole[TIE_BAND[0]:TIE_BAND[1], x0:x1] = 1
    hole = hole & cbody
    # fallback fill: blur strongly along y so the folds run through the hole
    f = img.astype(np.float32)
    known = ((1 - hole) * cbody).astype(np.float32)
    out = f.copy()
    done = known.copy()
    for sy, sx in ((30, 1.2), (60, 1.6), (110, 2.2), (180, 3), (300, 5)):
        num = cv2.GaussianBlur(f * known[..., None], (0, 0), sigmaX=sx, sigmaY=sy)
        den = cv2.GaussianBlur(known, (0, 0), sigmaX=sx, sigmaY=sy)
        est = num / np.maximum(den, 1e-6)[..., None]
        take = (done < 0.5) & (den > 0.12)
        out[take] = est[take]
        done[take] = 1
    # ...then real velvet on top of that: every hole column is filled with the curtain's own
    # pixels mirrored from just above and just below the tie (the folds run vertically, so the
    # mirror continues them), cross-faded down the hole.  The blur above is only a fallback.
    hb = hole.astype(bool)
    good = (cbody > 0) & ~hb
    for x in range(W):
        col = hb[:, x]
        if not col.any():
            continue
        ys = np.where(col)[0]
        # one span per column (cord, gaps and tassels together), so the copy above is all velvet
        runs = [np.array([ys[0], ys[-1]])]
        hb[ys[0]:ys[-1] + 1, x] = True
        for run in runs:
            a, b = int(run[0]), int(run[-1]) + 1
            n = b - a
            for y in range(a, b):
                t = (y - a + .5) / n
                # mostly the velvet above the tie (below it lie the tassels' shadows); the copy
                # from below only joins over the last quarter so the bottom edge stays seamless
                u = min(1.0, max(0.0, (t - .8) / .2))
                wb = u * u * (3 - 2 * u)
                acc, wsum = np.zeros(3, np.float32), 0.0
                # just under the top edge: a mirror (seamless join); further down: a straight copy
                # of the velvet above (no mirrored chevrons); at the bottom: a mirror from below
                v = min(1.0, (y - a) / 26.0)
                m = 1 - v * v * (3 - 2 * v)
                for src, w in ((a - 1 - (y - a), (1 - wb) * m), (y - n, (1 - wb) * (1 - m)), (b + (b - 1 - y), wb)):
                    if w <= 0 or src < 0 or src >= H:
                        continue
                    # keep the source inside the velvet at that row (the curtain narrows at the tie)
                    # keep the source inside the velvet at that row (the curtain is wider above the tie)
                    if x < W // 2:
                        xs = int(min(x, el[src] - 3))
                    else:
                        xs = int(max(x, er[src] + 3))
                    if xs < 0 or xs >= W or not good[src, xs]:
                        continue
                    acc += f[src, xs] * w
                    wsum += w
                if wsum > 0.2:
                    out[y, x] = acc / wsum
    hole = (hb & (cbody > 0)).astype(np.uint8)
    soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.5)[..., None]
    cimg = np.clip(f * (1 - soft) + out * soft, 0, 255).astype(np.uint8)

    # ---- wall: no curtains, no ropes, no wording (the wording comes from s1-ink on top)
    clean_box = json.loads(open(os.path.join(ROOT, "js", "clean.js"), encoding="utf-8").read()
                           .split("=", 1)[1].rstrip().rstrip(";"))["1"]
    patch = cv2.imread(os.path.join(D, "s1-clean.png"), cv2.IMREAD_COLOR)
    wimg = img.copy()
    x0, y0, x1, y1 = clean_box
    wimg[y0:y1, x0:x1] = patch
    gone = cv2.dilate((cbody | rope).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))
    wf = fill(wimg, gone)
    wf += grain_like(wimg, gone) * gone[..., None]
    ws = cv2.GaussianBlur(gone.astype(np.float32), (0, 0), 2)[..., None]
    wall_img = np.clip(wimg.astype(np.float32) * (1 - ws) + wf * ws + .5, 0, 255).astype(np.uint8)
    Image.fromarray(wall_img[:, :, ::-1]).save(os.path.join(D, "gate-wall.webp"), quality=86, method=6)
    Image.fromarray(wall_img[:, :, ::-1]).save(os.path.join(D, "gate-wall.jpg"), quality=86)

    boxes = {}
    for k in ("L", "R"):
        a = cv2.GaussianBlur(curt[k].astype(np.float32), (0, 0), 0.9)
        a = cv2.erode(a, np.ones((2, 2), np.uint8))
        a8 = np.clip(a * 255 + .5, 0, 255).astype(np.uint8)
        b = bbox(a8, 2, W, H)
        save_rgba("gate-curt" + k, cimg, a8, b)
        boxes["curt" + k] = b
        x0, y0, x1, y1 = ROPE_BOX[k]
        rk = np.zeros((H, W), np.uint8)
        rk[y0:y1, x0:x1] = rope[y0:y1, x0:x1]
        # at rest: image 1's own pixels (curtain + its tie, untouched), feathered out onto the wall
        tied = cv2.dilate(curt[k] | rk, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
        ta = cv2.GaussianBlur(tied.astype(np.float32), (0, 0), 4)
        ta = np.clip((ta - 0.15) / 0.7, 0, 1)
        t8 = np.clip(ta * 255 + .5, 0, 255).astype(np.uint8)
        b = bbox(t8, 1, W, H)
        save_rgba("gate-tied" + k, img, t8, b)
        boxes["tied" + k] = b
        # the falling tie: drawn 1px inside its outline, edge colours taken from the cord itself
        core = cv2.erode(rk, np.ones((3, 3), np.uint8))
        r = cv2.GaussianBlur(cv2.erode(rk, np.ones((2, 2), np.uint8)).astype(np.float32), (0, 0), 0.9)
        r8 = np.clip(r * 255 + .5, 0, 255).astype(np.uint8)
        cf = core.astype(np.float32)
        num = cv2.GaussianBlur(img.astype(np.float32) * cf[..., None], (0, 0), 2)
        den = cv2.GaussianBlur(cf, (0, 0), 2)[..., None]
        rc = np.where(cf[..., None] > 0, img, np.clip(num / np.maximum(den, 1e-4), 0, 255)).astype(np.uint8)
        b = bbox(r8, 2, W, H)
        save_rgba("gate-rope" + k, rc, r8, b)
        boxes["rope" + k] = b

    with open(os.path.join(ROOT, "js", "gate.js"), "w", encoding="utf-8") as fh:
        fh.write("/* generated by tools/gate_cut.py: crop boxes (image-1 px) of the gate layers */\n")
        fh.write("window.INVITE_GATE = " + json.dumps(boxes) + ";\n")
    print(boxes)
    if DEBUG:
        vis = img.copy()
        vis[cbody > 0] = (vis[cbody > 0] * 0.5 + np.array([0, 0, 255]) * 0.5).astype(np.uint8)
        vis[rope > 0] = (vis[rope > 0] * 0.4 + np.array([255, 0, 0]) * 0.6).astype(np.uint8)
        cv2.imwrite(os.path.join(DEBUG, "gate-masks.jpg"), vis)
        cv2.imwrite(os.path.join(DEBUG, "gate-curtimg.jpg"), cimg)
        cv2.imwrite(os.path.join(DEBUG, "gate-wall.jpg"), wall_img)


if __name__ == "__main__":
    main()
