/*
 * Hasan & Sanobar — scene engine.
 * Builds every scene from js/scenes.js (source-pixel boxes → % of the wrapper), runs the
 * curtain gate, text reveals (GSAP ScrollTrigger), cinemagraph loops, particles and water.
 */
(function () {
  'use strict';
  var CFG = window.INVITE;
  var doc = document, root = doc.documentElement;
  root.classList.add('js');
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var WEBP = root.classList.contains('webp');
  var hasGSAP = !!window.gsap;
  if (hasGSAP && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  var scenesEl = doc.getElementById('scenes');
  var SC = [];                 // runtime scene objects
  var byId = {};

  /* ------------------------------------------------------------------ helpers */
  function el(tag, cls, parent) { var e = doc.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  var AV = CFG.version ? 'v=' + CFG.version : '';
  function absUrl(u) { if (AV && /^assets\//.test(u)) u += (u.indexOf('?') < 0 ? '?' : '&') + AV; return new URL(u, doc.baseURI).href; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /** Position a layer at box [x0,y0,x1,y1] (scene px) inside a parent box (scene px). */
  function place(e, b, s, pb) {
    pb = pb || [0, 0, s.w, s.h];
    var pw = pb[2] - pb[0], ph = pb[3] - pb[1];
    e.style.left = ((b[0] - pb[0]) / pw * 100) + '%';
    e.style.top = ((b[1] - pb[1]) / ph * 100) + '%';
    e.style.width = ((b[2] - b[0]) / pw * 100) + '%';
    e.style.height = ((b[3] - b[1]) / ph * 100) + '%';
  }
  /** Map the scene image onto a layer so it lines up exactly with the base. */
  function mapBg(e, b, s) {
    var bw = b[2] - b[0], bh = b[3] - b[1];
    e.style.backgroundImage = 'var(--img)';
    e.style.backgroundSize = (s.w / bw * 100) + '% ' + (s.h / bh * 100) + '%';
    var px = bw >= s.w ? 0 : b[0] / (s.w - bw) * 100, py = bh >= s.h ? 0 : b[1] / (s.h - bh) * 100;
    e.style.backgroundPosition = px + '% ' + py + '%';
  }
  function grow(b, e, s) { return [Math.max(0, b[0] - e[3]), Math.max(0, b[1] - e[0]), Math.min(s.w, b[2] + e[1]), Math.min(s.h, b[3] + e[2])]; }
  function setMask(e, v) { e.style.webkitMaskImage = v; e.style.maskImage = v; }

  /** Feathered rectangle mask: visible core = layer minus `inset` (per side t,r,b,l), soft over `f`. */
  function rectMask(lb, core, f) {
    var w = lb[2] - lb[0], h = lb[3] - lb[1];
    var l = core[0] - lb[0], r = lb[2] - core[2], t = core[1] - lb[1], bt = lb[3] - core[3];
    function p(v, d) { return (v / d * 100).toFixed(3) + '%'; }
    var mx = 'linear-gradient(90deg, transparent ' + p(Math.max(0, l - f[3]), w) + ', #000 ' + p(l, w) + ', #000 ' + p(w - r, w) + ', transparent ' + p(Math.min(w, w - r + f[1]), w) + ')';
    var my = 'linear-gradient(180deg, transparent ' + p(Math.max(0, t - f[0]), h) + ', #000 ' + p(t, h) + ', #000 ' + p(h - bt, h) + ', transparent ' + p(Math.min(h, h - bt + f[2]), h) + ')';
    return [mx, my];
  }
  // revealing wipes for the ink copies: at --p 0% nothing shows, at 114% all of it.
  var SHOW = {
    ltr: 'linear-gradient(90deg, #000 calc(var(--p) - 14%), transparent var(--p))',
    rtl: 'linear-gradient(270deg, #000 calc(var(--p) - 14%), transparent var(--p))',
    down: 'linear-gradient(180deg, #000 calc(var(--p) - 14%), transparent var(--p))'
  };
  /** Map a scene's text-free patch (crop box cb, scene px) onto a layer at box b. */
  function mapClean(e, b, cb, v) {
    var bw = b[2] - b[0], bh = b[3] - b[1], cw = cb[2] - cb[0], ch = cb[3] - cb[1];
    e.style.backgroundImage = 'var(' + (v || '--clean') + ')';
    e.style.backgroundSize = (cw / bw * 100) + '% ' + (ch / bh * 100) + '%';
    var px = cw <= bw ? 0 : (b[0] - cb[0]) / (cw - bw) * 100, py = ch <= bh ? 0 : (b[1] - cb[1]) / (ch - bh) * 100;
    e.style.backgroundPosition = px + '% ' + py + '%';
  }
  /** Eased top fade (smoothstep-like) over the first pc % of a layer. */
  function fadeTop(pc, from) {
    from = from || 0;
    var st = [[0, 0], [.1, .025], [.22, .1], [.35, .26], [.5, .5], [.65, .74], [.78, .9], [.9, .975], [1, 1]];
    return 'linear-gradient(180deg, rgba(0,0,0,0) 0%, ' + st.map(function (q) { return 'rgba(0,0,0,' + q[1] + ') ' + ((from + q[0] * (1 - from)) * pc).toFixed(3) + '%'; }).join(', ') + ')';
  }

  /** Feathered polygon mask as a data URL (canvas, half resolution). */
  function polyMask(poly, lb, f) {
    var sc = 0.5, w = Math.ceil((lb[2] - lb[0]) * sc), h = Math.ceil((lb[3] - lb[1]) * sc);
    var c = doc.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    var off = w + 50; // draw far away, keep only the blurred shadow
    x.shadowColor = '#000'; x.shadowBlur = f * sc * 1.2; x.shadowOffsetX = off;
    x.fillStyle = '#000'; x.beginPath();
    poly.forEach(function (pt, i) {
      var X = (pt[0] - lb[0]) * sc - off, Y = (pt[1] - lb[1]) * sc;
      if (i) x.lineTo(X, Y); else x.moveTo(X, Y);
    });
    x.closePath(); x.fill();
    return 'url(' + c.toDataURL('image/png') + ')';
  }
  function polyBox(poly, pad, s) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    poly.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(s.w, x1 + pad), Math.min(s.h, y1 + pad)];
  }

  /* 1-D value noise for irregular flicker */
  var NZ = []; for (var ni = 0; ni < 512; ni++) NZ.push(Math.random());
  function noise(t) { var i = Math.floor(t), f = t - i, a = NZ[i & 511], b = NZ[(i + 1) & 511]; f = f * f * (3 - 2 * f); return a + (b - a) * f; }

  /* ------------------------------------------------------------------ build */
  var MONO_SVG = '<svg viewBox="0 0 300 40" class="mono-svg" aria-hidden="true"><text x="150" y="29" text-anchor="middle" textLength="286" lengthAdjust="spacingAndGlyphs">@BESPOKEDESIGNS._</text></svg>';
  var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2a7 7 0 0 0-7 7c0 5.1 6.1 12 6.4 12.3a.8.8 0 0 0 1.2 0C12.9 21.2 19 14.3 19 9.2a7 7 0 0 0-7-7zm0 9.7a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4z"/></svg>';
  function buildScene(s, idx) {
    var R = { cfg: s, w: s.w, h: s.h, id: s.id, visible: false, loaded: false, glows: [], swings: [], glints: [], items: [], fountains: [] };
    SC.push(R); byId[s.id] = R;
    var sec = el('section', 'scene', scenesEl);
    sec.id = 'scene-' + s.id; sec.style.aspectRatio = s.w + ' / ' + s.h;
    sec.setAttribute('aria-label', s.title);
    var h2 = el('h2', 'vh', sec); h2.textContent = s.title;
    var p = el('p', 'vh', sec); p.textContent = s.alt;
    var inner = el('div', 'sc-inner', sec);
    inner.setAttribute('aria-hidden', 'true');
    R.sec = sec; R.inner = inner;
    var tc = idx > 0 && CFG.through ? CFG.through[s.id] : null;
    var ov = !tc && idx > 0 && CFG.overlap ? CFG.overlap[s.id] : 0;
    if (ov) {
      // page join: slide up under the previous page and dissolve in over its last `ov` px
      sec.style.marginTop = (-ov / s.w * 100) + '%';
      setMask(inner, fadeTop(ov / s.h * 100));
    }
    el('div', 'sc-layer sc-base', inner);
    if (tc) {
      // join through a colour (page 3 -> Nikah): the previous page's floor dims fully into the
      // Nikah wall's deep green, then this page starts right below it, its top still in shadow,
      // so the chandelier hangs from a dark ceiling instead of over the previous page.
      var rgb = [1, 3, 5].map(function (i) { return parseInt(tc.substr(i, 2), 16); }).join(',');
      var c = function (a) { return 'rgba(' + rgb + ',' + a + ')'; };
      sec.style.background = tc; sec.style.marginTop = '-1px';
      var P = SC[idx - 1], dimH = 260;
      var dim = el('div', 'join-dim', P.sec);
      dim.style.height = (dimH / P.h * 100) + '%';
      dim.style.background = 'linear-gradient(180deg, ' + c(0) + ' 0%, ' + c(.06) + ' 18%, ' + c(.22) + ' 36%, ' + c(.48) + ' 54%, ' + c(.76) + ' 72%, ' + c(.94) + ' 88%, ' + c(1) + ' 100%)';
      P.dim = dim;
      var top = el('div', 'sc-layer', inner);
      top.style.left = '0'; top.style.right = '0'; top.style.top = '0'; top.style.height = (150 / s.h * 100) + '%'; top.style.zIndex = 8; // above the swaying vines, below the chandelier
      top.style.background = 'linear-gradient(180deg, ' + c(1) + ' 0%, ' + c(.92) + ' 12%, ' + c(.72) + ' 26%, ' + c(.46) + ' 42%, ' + c(.22) + ' 60%, ' + c(.07) + ' 80%, ' + c(0) + ' 100%)';
    }

    // soft sway copies (+ nested kids)
    (s.sway || []).forEach(function (sw) { buildSway(R, sw, inner, null); });

    // light sweeps
    (s.sweeps || []).forEach(function (sp) { buildSweep(R, sp, inner); });

    // hanging cut-outs
    (s.swing || []).forEach(function (o) { buildSwing(R, o, inner); });

    // flickering lights
    (s.glows || []).forEach(function (g) {
      var e = el('div', 'glow ' + (g.k || ''), inner);
      e.style.left = ((g.x - g.r) / s.w * 100) + '%'; e.style.top = ((g.y - g.r) / s.h * 100) + '%';
      e.style.width = (2 * g.r / s.w * 100) + '%'; e.style.aspectRatio = '1'; e.style.zIndex = 14;
      e.style.opacity = g.i * .9;
      R.glows.push({ e: e, i: g.i, k: g.k || 'lantern', seed: Math.random() * 100 });
    });

    // text: text-free covers, faded / wiped away on reveal
    buildText(R, inner);

    // studio monogram
    var m = s.monogram || { x: s.w / 2, y: s.h - 40 };
    var mono = el('div', 'mono' + (m.tone === 'light' ? ' light' : ''), inner);
    mono.innerHTML = MONO_SVG;
    mono.style.left = (m.x / s.w * 100) + '%'; mono.style.top = (m.y / s.h * 100) + '%';
    if (m.w) mono.style.width = 'min(' + (m.w * 100) + '%, 130px)';

    // countdown (closing page): live numbers in the page's own type, between the card and the fountain
    if (s.countdown) buildCountdown(R, s.countdown, sec);

    // location pill + hotspots (outside the aria-hidden inner)
    if (s.button) {
      var b = s.button, a = el('a', 'loc ' + b.style, sec);
      a.href = CFG.maps[b.href]; a.target = '_blank'; a.rel = 'noopener';
      a.innerHTML = PIN + '<span>Tap for Location</span>';
      a.style.left = ((b.x - b.w / 2) / s.w * 100) + '%'; a.style.top = ((b.y - b.h / 2) / s.h * 100) + '%';
      a.style.width = (b.w / s.w * 100) + '%'; a.style.height = (b.h / s.h * 100) + '%';
      a.setAttribute('aria-label', 'Tap for location — ' + (b.href === 'nikah' ? 'Nikah venue, JVPD (Juhu)' : 'Walima venue, Lokhandwala Garden, Andheri West') + ' (opens Google Maps)');
      R.button = a;
    }
    (s.hotspots || []).forEach(function (hs) {
      var a = el('a', 'hotspot', sec);
      a.href = CFG.maps[hs.href]; a.target = '_blank'; a.rel = 'noopener';
      a.setAttribute('aria-label', hs.label);
      var bb = hs.b;
      a.style.left = (bb[0] / s.w * 100) + '%'; a.style.width = ((bb[2] - bb[0]) / s.w * 100) + '%';
      a.style.top = ((bb[1] + bb[3]) / 2 / s.h * 100) + '%'; a.style.height = ((bb[3] - bb[1]) / s.h * 100) + '%';
    });

    // particles canvas
    if (s.particles && !REDUCED) R.particles = new Particles(R, inner);
    return R;
  }

  function buildCountdown(R, c, sec) {
    var s = R.cfg, box = el('div', 'countdown', sec);
    place(box, c.b, s);
    box.setAttribute('role', 'timer');
    var to = Date.parse(c.to), units = [['Days', 864e5], ['Hours', 36e5], ['Minutes', 6e4], ['Seconds', 1e3]];
    var nums = units.map(function (u, i) {
      if (i) el('span', 'cd-sep', box);
      var w = el('div', 'cd-u', box), n = el('b', 'cd-n', w);
      el('i', 'cd-l', w).textContent = u[0];
      return n;
    });
    var lastLabel = '';
    function tick() {
      var left = Math.max(0, to - Date.now()), v = [];
      units.forEach(function (u, i) {
        var q = Math.floor(left / u[1]); left -= q * u[1]; v.push(q);
        var t = i ? (q < 10 ? '0' : '') + q : String(q);
        if (nums[i].textContent !== t) nums[i].textContent = t;
      });
      var label = v[0] + ' days, ' + v[1] + ' hours and ' + v[2] + ' minutes until the Nikah';
      if (label !== lastLabel) { box.setAttribute('aria-label', label); lastLabel = label; }
    }
    tick(); setInterval(tick, 1000);
    R.countdown = box;
  }

  function buildSway(R, sw, parent, parentBox) {
    var s = R.cfg;
    var lb = polyBox(sw.poly, (sw.f || 16) + 6, s);
    var e = el('div', 'sc-layer sway anim' + (sw.mode === 'skew' ? ' skew' : sw.mode === 'drift' ? ' drift' : ''), parent);
    place(e, lb, s, parentBox);
    mapBg(e, lb, s);
    setMask(e, polyMask(sw.poly, lb, sw.f || 16));
    e.style.webkitMaskSize = e.style.maskSize = '100% 100%';
    e.style.webkitMaskRepeat = e.style.maskRepeat = 'no-repeat';
    var o = sw.o || [(lb[0] + lb[2]) / 2, lb[1]];
    e.style.transformOrigin = ((o[0] - lb[0]) / (lb[2] - lb[0]) * 100) + '% ' + ((o[1] - lb[1]) / (lb[3] - lb[1]) * 100) + '%';
    e.style.setProperty('--r', (sw.r || 0.5) + 'deg');
    e.style.setProperty('--d', (sw.d || 6) + 's');
    e.style.setProperty('--dl', (sw.dl || 0) + 's');
    if (sw.mode === 'drift') { e.style.setProperty('--tx', (sw.tx || 3) / s.w * 100 + 'cqw'); e.style.setProperty('--ty', (sw.ty || 2) / s.w * 100 + 'cqw'); }
    e.style.zIndex = parentBox ? 1 : 5;
    (sw.kids || []).forEach(function (k) { buildSway(R, k, e, lb); });
  }

  function buildSweep(R, sp, inner) {
    var s = R.cfg, e, lb;
    if (sp.kind === 'circle') {
      lb = [sp.cx - sp.r, sp.cy - sp.r, sp.cx + sp.r, sp.cy + sp.r];
      e = el('div', 'sc-layer sweep', inner); place(e, lb, s); e.style.borderRadius = '50%';
    } else if (sp.kind === 'card') {
      lb = sp.b; e = el('div', 'sc-layer sweep', inner); place(e, lb, s);
      e.style.borderRadius = (sp.radius / (lb[2] - lb[0]) * 100) + '% / ' + (sp.radius / (lb[3] - lb[1]) * 100) + '%';
    } else {
      lb = polyBox(sp.poly, sp.f || 30, s);
      e = el('div', 'sc-layer sweep wall', inner); place(e, lb, s);
      setMask(e, polyMask(sp.poly, lb, sp.f || 30));
      e.style.webkitMaskSize = e.style.maskSize = '100% 100%';
    }
    e.style.mixBlendMode = sp.blend || 'screen';
    e.style.opacity = sp.alpha || 0.5; e.style.zIndex = sp.kind === 'card' ? 26 : 13;
    var band = el('i', '', e);
    R.sweeps = R.sweeps || [];
    R.sweeps.push({ cfg: sp, e: e, band: band });
  }

  function buildSwing(R, o, inner) {
    var s = R.cfg, b = o.box;
    var host = inner;
    if (o.free) {   // outside the masked layer: unaffected by the page-join fade
      if (!R.free) { R.free = el('div', 'sc-free', R.sec); }
      host = R.free;
    }
    var e = el('div', 'sc-layer swing', host);
    place(e, b, s);
    var src = 'assets/derived/' + o.src + (WEBP ? '.webp' : '.png');
    e.dataset.src = absUrl(src);
    e.style.transformOrigin = ((o.pivot[0] - b[0]) / (b[2] - b[0]) * 100) + '% ' + ((o.pivot[1] - b[1]) / (b[3] - b[1]) * 100) + '%';
    e.style.zIndex = 10;
    var halo = null;
    if (o.halo) {
      halo = el('div', 'glow halo', inner);
      var hr = o.halo.r;
      halo.style.left = ((o.halo.x - hr) / s.w * 100) + '%'; halo.style.top = ((o.halo.y - hr) / s.h * 100) + '%';
      halo.style.width = (2 * hr / s.w * 100) + '%'; halo.style.aspectRatio = '1'; halo.style.zIndex = 9;
      halo.style.opacity = o.halo.i;
    }
    var bw = b[2] - b[0], bh = b[3] - b[1];
    (o.glows || []).forEach(function (g) {
      var ge = el('div', 'glow candle', e);
      ge.style.left = ((g[0] - g[2] - b[0]) / bw * 100) + '%'; ge.style.top = ((g[1] - g[2] - b[1]) / bh * 100) + '%';
      ge.style.width = (2 * g[2] / bw * 100) + '%'; ge.style.aspectRatio = '1';
      R.glows.push({ e: ge, i: 0.85, k: 'candle', seed: Math.random() * 100 });
    });
    (o.glints || []).forEach(function (g) {
      var ge = el('div', 'glint', e);
      ge.style.left = ((g[0] - b[0]) / bw * 100) + '%'; ge.style.top = ((g[1] - b[1]) / bh * 100) + '%';
      ge.style.width = (26 / bw * 100) + '%'; ge.style.margin = '0'; ge.style.transform = 'translate(-50%,-50%)';
      R.glints.push({ e: ge, t: -rnd(0, 6), dur: rnd(.5, .9) });
    });
    R.swings.push({ cfg: o, e: e, halo: halo, haloI: o.halo ? o.halo.i : 0, period: o.period, amp: REDUCED ? 0 : o.amp, phase: o.phase || 0,
      dist: o.halo ? (o.halo.y - o.pivot[1]) : 0, hr: o.halo ? o.halo.r : 1 });
  }

  /* text ---------------------------------------------------------------- */
  function inside(a, b) { return a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]; }
  function extents(items, it, s, full) {
    // free space per side (t, r, b, l) to the nearest neighbouring text box.
    // full=false: half the gap (inks); full=true: the whole gap (veil feathers may meet a neighbour's edge)
    var capV = full ? 34 : 16, capH = full ? 70 : 16, k = full ? 1 : 0.5;
    var e = [capV, capH, capV, capH], b = it.b;
    items.forEach(function (o) {
      if (o === it || inside(o.b, b) || inside(b, o.b)) return;
      var ob = o.b;
      var xo = ob[0] < b[2] && ob[2] > b[0], yo = ob[1] < b[3] && ob[3] > b[1];
      if (xo) {
        if (ob[1] >= b[3] - 2) e[2] = Math.min(e[2], (ob[1] - b[3]) * k - 0.5);
        if (ob[3] <= b[1] + 2) e[0] = Math.min(e[0], (b[1] - ob[3]) * k - 0.5);
      }
      if (yo && !xo) {
        if (ob[0] >= b[2]) e[1] = Math.min(e[1], (ob[0] - b[2]) * k - 0.5);
        if (ob[2] <= b[0]) e[3] = Math.min(e[3], (b[0] - ob[2]) * k - 0.5);
      }
    });
    return e.map(function (v) { return Math.max(v, 1.5); });
  }

  function buildText(R, inner) {
    var s = R.cfg, items = s.text || [], cb = (window.INVITE_CLEAN || {})[s.id];
    items.forEach(function (it) {
      var rec = { cfg: it, covers: [], inks: [], glyph: null, shimmer: null };
      R.items.push(rec);
      if (cb) {
        // cover = the same spot of the text-free patch; soft edge only into free space
        var ext = extents(items, it, s);
        var pad = ext.map(function (v) { return Math.min(4, Math.max(1, v * 0.5)); });
        var core = grow(it.b, pad, s);
        var fe = ext.map(function (v, k) { return Math.max(1, v - pad[k]); });
        var parts = [], cx;
        if (it.t === 'border') {
          // card frame: top opens from the centre, sides run down, bottom closes in from the corners
          var b = it.b, T = 12; cx = (b[0] + b[2]) / 2;
          parts.push(
            { b: [b[0] - 3, b[1] - 3, cx + 1, b[1] + T], f: [3, 0, 3, 3], w: 'rtl', g: 0 },
            { b: [cx - 1, b[1] - 3, b[2] + 3, b[1] + T], f: [3, 3, 3, 0], w: 'ltr', g: 0 },
            { b: [b[0] - 3, b[1] + T - 2, b[0] + T, b[3] - T + 2], f: [0, 3, 0, 3], w: 'down', g: 1 },
            { b: [b[2] - T, b[1] + T - 2, b[2] + 3, b[3] - T + 2], f: [0, 3, 0, 3], w: 'down', g: 1 },
            { b: [b[0] - 3, b[3] - T, cx + 1, b[3] + 3], f: [3, 0, 3, 3], w: 'ltr', g: 2 },
            { b: [cx - 1, b[3] - T, b[2] + 3, b[3] + 3], f: [3, 3, 3, 0], w: 'rtl', g: 2 });
        } else if (it.t === 'orn' && (it.dir || 'out') === 'out') {
          // ornament draws outwards from its centre
          cx = (core[0] + core[2]) / 2;
          parts.push({ b: [core[0], core[1], cx + 1, core[3]], ib: [core[0], core[1], cx, core[3]], f: [fe[0], 0, fe[2], fe[3]], w: 'rtl' },
                     { b: [cx - 1, core[1], core[2], core[3]], ib: [cx, core[1], core[2], core[3]], f: [fe[0], fe[1], fe[2], 0], w: 'ltr' });
        } else {
          parts.push({ b: core, f: fe, w: it.t === 'script' ? 'ltr' : it.t === 'arabic' ? 'rtl' : it.t === 'orn' ? it.dir : null });
        }
        parts.forEach(function (pt) {
          var lb = grow(pt.b, pt.f, s);
          lb = [Math.max(lb[0], cb[0]), Math.max(lb[1], cb[1]), Math.min(lb[2], cb[2]), Math.min(lb[3], cb[3])];
          // cover: the text-free patch, hides the baked wording until its turn
          var c = el('div', 'sc-layer cover', inner);
          place(c, lb, s); mapClean(c, lb, cb);
          setMask(c, rectMask(lb, pt.b, pt.f).join(', '));
          c.style.zIndex = 22;
          rec.covers.push({ e: c, w: pt.w, g: pt.g || 0 });
          // ink: the wording itself (cut out on transparent) that slides / wipes in over the cover
          var ib = pt.ib || pt.b;
          var k = el('div', 'sc-layer ink', inner);
          place(k, ib, s); mapClean(k, ib, cb, '--ink');
          if (pt.w) { k.style.setProperty('--p', '0%'); setMask(k, SHOW[pt.w]); }
          else k.style.opacity = 0;
          k.style.zIndex = 23;
          rec.inks.push({ e: k, w: pt.w, g: pt.g || 0 });
        });
      }
      // glyph glow + shimmer for Arabic
      if (it.glyph && !REDUCED) {
        var gsrc = absUrl('assets/derived/' + it.glyph.src + (WEBP ? '.webp' : '.png'));
        var gg = el('div', 'sc-layer glyph-glow', inner); place(gg, it.glyph.b, s); gg.style.zIndex = 24;
        var gi = el('i', '', gg); setMask(gi, 'url("' + gsrc + '")');
        rec.glyph = gg;
        if (it.shimmer) {
          var sh = el('div', 'sc-layer shimmer', inner); place(sh, it.glyph.b, s); sh.style.zIndex = 25;
          var si = el('i', '', sh); setMask(si, 'url("' + gsrc + '")');
          rec.shimmer = sh; rec.shimmerBand = si;
        }
      }
    });
  }

  /* ------------------------------------------------------------------ text reveal */
  // Each line sits under a cover cut from its text-free patch. Its ink (the original wording,
  // cut out on transparent) slides up / wipes in over the cover; then the cover goes, the ink
  // fades into the identical base image underneath, and only the untouched image remains.
  function dropCovers(rec) { rec.covers.forEach(function (c) { c.e.remove(); }); rec.covers = []; }
  function dropInks(rec, fade) {
    var es = rec.inks.map(function (k) { return k.e; }); rec.inks = [];
    if (!es.length) return;
    if (!fade || !hasGSAP) { es.forEach(function (e) { e.remove(); }); return; }
    gsap.to(es, { opacity: 0, duration: .35, ease: 'sine.inOut', onComplete: function () { es.forEach(function (e) { e.remove(); }); } });
  }
  function settle(rec) { dropCovers(rec); dropInks(rec, true); }

  function revealScene(R, instant) {
    if (R.revealed) return; R.revealed = true;
    if (!hasGSAP) { R.items.forEach(function (r) { dropCovers(r); dropInks(r); }); showButton(R); return; }
    if (REDUCED || instant) {
      var all = [];
      R.items.forEach(function (r) { dropInks(r); r.covers.forEach(function (c) { all.push(c.e); }); });
      gsap.to(all, { opacity: 0, duration: instant ? 0 : 1.1, ease: 'power1.inOut', onComplete: function () { R.items.forEach(dropCovers); } });
      showButton(R, instant);
      return;
    }
    var tl = gsap.timeline({ onComplete: function () { R.items.forEach(settle); afterText(R); } });
    R.tl = tl;
    var t = 0, rise = function () { return R.sec.clientWidth * .035; };
    function wipe(es, start, dur, ease) { if (es.length) tl.fromTo(es, { '--p': '0%' }, { '--p': '114%', duration: dur, ease: ease || 'power1.inOut' }, start); }
    R.items.forEach(function (rec, i) {
      var it = rec.cfg, start = t, dur;
      var es = rec.inks.map(function (k) { return k.e; });
      if (it.t === 'script') {
        dur = clamp(1.25 + (it.b[2] - it.b[0]) / 900, 1.4, 1.8);
        wipe(es, start, dur);
        tl.fromTo(es, { y: function () { return rise() * .5; } }, { y: 0, duration: dur, ease: 'power2.out' }, start);
        t += dur * 0.62;
      } else if (it.t === 'arabic') {
        dur = 1.6;
        wipe(es, start, dur);
        if (rec.glyph) tl.fromTo(rec.glyph, { opacity: 0 }, { opacity: .55, duration: .6, yoyo: true, repeat: 1, ease: 'sine.inOut' }, start + dur * .8);
        t += dur * 0.7;
      } else if (it.t === 'orn') {
        dur = 1.0;
        wipe(es, start, dur, 'power2.out');
        t += it.with === 'next' ? 0 : dur * 0.55;
      } else if (it.t === 'border') {
        var grp = function (g) { return rec.inks.filter(function (c) { return c.g === g; }).map(function (c) { return c.e; }); };
        wipe(grp(0), start, .6, 'power1.in');
        wipe(grp(1), start + .5, .55, 'none');
        wipe(grp(2), start + .95, .6, 'power1.out');
        dur = 1.55; t += dur;
      } else { // serif: each line slides up softly while it fades in
        dur = 1.0;
        tl.fromTo(es, { opacity: 0, y: rise }, { opacity: 1, y: 0, duration: dur, ease: 'power3.out' }, start);
        var next = R.items[i + 1];
        t += (next && next.cfg.t === 'serif') ? 0.2 : dur * 0.5;
      }
      tl.call(function () { settle(rec); }, null, start + dur + 0.05);
    });
  }

  function afterText(R) {
    showButton(R);
    R.items.forEach(function (rec) {
      if (rec.shimmer) {
        gsap.set(rec.shimmer, { opacity: 1 });
        gsap.fromTo(rec.shimmerBand, { backgroundPosition: '130% 0' }, { backgroundPosition: '-30% 0', duration: 2.4, ease: 'sine.inOut', repeat: -1, repeatDelay: 4.5 });
      }
    });
    (R.sweeps || []).forEach(function (sp) { if (sp.cfg.after) startSweep(sp); });
  }

  function showButton(R, instant) {
    if (R.countdown) R.countdown.classList.add('shown');
    if (!R.button) return;
    var b = R.button; b.classList.add('shown');
    if (!hasGSAP) { b.style.opacity = 1; return; }
    gsap.fromTo(b, { opacity: 0, y: function () { return R.sec.clientWidth * .02; } },
      { opacity: 1, y: 0, duration: instant ? 0 : .9, ease: 'power2.out', clearProps: 'transform' });
  }

  function startSweep(sp) {
    if (REDUCED || sp.started) return; sp.started = true;
    var c = sp.cfg;
    gsap.fromTo(sp.band, { xPercent: -60 }, { xPercent: 60, duration: c.dur, ease: 'sine.inOut', repeat: -1, repeatDelay: Math.max(0, c.every - c.dur), delay: c.after ? .3 : 1.5 });
  }

  /* ------------------------------------------------------------------ particles */
  function makePetal(col) {
    var c = doc.createElement('canvas'); c.width = 36; c.height = 22;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(14, 9, 1, 18, 11, 18);
    g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
    x.fillStyle = g; x.beginPath();
    x.moveTo(2, 11); x.bezierCurveTo(8, 1, 26, 0, 34, 10); x.bezierCurveTo(26, 21, 9, 21, 2, 11); x.fill();
    return c;
  }
  var PETALS = null;
  function Particles(R, host) {
    this.R = R; this.cfg = R.cfg.particles;
    var c = el('canvas', 'sc-canvas', host); c.style.inset = '0'; c.style.width = '100%'; c.style.height = '100%'; c.style.zIndex = 28;
    this.c = c; this.x = c.getContext('2d'); this.list = [];
    if (!PETALS) PETALS = [makePetal(['#f7d3d8', '#e59aab']), makePetal(['#fff9f1', '#efdccb']), makePetal(['#f9dfe2', '#eeb2bf'])];
    var n = this.cfg.petals || this.cfg.dust || 0;
    for (var i = 0; i < n; i++) this.list.push(this.spawn(true));
  }
  Particles.prototype.spawn = function (init) {
    var s = this.R.cfg, dust = !!this.cfg.dust;
    if (dust) return { x: rnd(0, s.w), y: init ? rnd(0, s.h) : s.h + 10, vy: -rnd(8, 22), vx: rnd(-4, 4), r: rnd(.8, 2.2), tw: rnd(0, 6), a: rnd(.35, .85) };
    return { x: rnd(-40, s.w), y: init ? rnd(-s.h * .2, s.h) : rnd(-80, -20), vy: rnd(26, 46), vx: rnd(4, 18), rot: rnd(0, 6.28), vr: rnd(-1.2, 1.2),
             flip: rnd(0, 6.28), vf: rnd(1.5, 3.2), sz: rnd(13, 21), img: PETALS[Math.floor(Math.random() * PETALS.length)], sway: rnd(0, 6.28), land: null };
  };
  Particles.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.round(this.c.clientWidth * dpr), h = Math.round(this.c.clientHeight * dpr);
    if (w && (this.c.width !== w || this.c.height !== h)) { this.c.width = w; this.c.height = h; }
    this.k = w / this.R.cfg.w;
  };
  Particles.prototype.colAlpha = function (x) {
    var col = this.cfg.column; if (!col) return 1;
    var d = Math.min(x - col[0], col[1] - x); // >0 inside the text column
    return d > 40 ? (this.cfg.dust ? .4 : .25) : d < -20 ? 1 : (this.cfg.dust ? .4 : .25) + (1 - (this.cfg.dust ? .4 : .25)) * (40 - d) / 60;
  };
  Particles.prototype.tick = function (dt, t) {
    if (!this.k) this.resize();
    var x = this.x, k = this.k, s = this.R.cfg, pool = this.cfg.pool;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.c.width, this.c.height);
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      if (this.cfg.dust) {
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(t * .7 + p.tw) * 6) * dt;
        if (p.y < -10) this.list[i] = p = this.spawn(false);
        var tw = .55 + .45 * Math.sin(t * 2.1 + p.tw * 3);
        x.globalCompositeOperation = 'lighter';
        x.globalAlpha = p.a * tw * this.colAlpha(p.x);
        var gr = x.createRadialGradient(p.x * k, p.y * k, 0, p.x * k, p.y * k, p.r * 3 * k);
        gr.addColorStop(0, 'rgba(255,226,160,1)'); gr.addColorStop(.35, 'rgba(255,200,110,.45)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
        x.fillStyle = gr; x.beginPath(); x.arc(p.x * k, p.y * k, p.r * 3 * k, 0, 6.283); x.fill();
        continue;
      }
      var alpha = 1;
      if (p.land !== null) { // resting on the pool: drift & fade
        p.land += dt; p.x += 3 * dt; p.y += Math.sin(t * 1.4 + p.sway) * .05;
        alpha = Math.max(0, 1 - p.land / 3);
        if (p.land > 3) { this.list[i] = this.spawn(false); continue; }
      } else {
        p.sway += dt * 1.3;
        p.x += (p.vx + Math.sin(p.sway) * 18) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.flip += p.vf * dt;
        if (pool && Math.abs(p.y - pool.cy) < 6 && ((p.x - pool.cx) * (p.x - pool.cx)) / (pool.rx * pool.rx) < 1 && Math.random() < .5) p.land = 0;
        if (p.y > s.h + 30 || p.x > s.w + 50) { this.list[i] = this.spawn(false); continue; }
      }
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = .88 * alpha * this.colAlpha(p.x);
      x.setTransform(k, 0, 0, k, p.x * k, p.y * k);
      x.rotate(p.rot); x.scale(1, p.land !== null ? .45 : Math.max(.18, Math.abs(Math.cos(p.flip))));
      x.drawImage(p.img, -p.sz / 2, -p.sz * .3, p.sz, p.sz * .61);
      x.setTransform(1, 0, 0, 1, 0, 0);
    }
    x.globalAlpha = 1;
  };

  /* ------------------------------------------------------------------ loading */
  function sceneSrc(s) { return absUrl(WEBP ? s.webp : s.png); }
  function loadClean(R) {
    if (!(window.INVITE_CLEAN || {})[R.id]) return Promise.resolve();
    return new Promise(function (res) {
      var ci = new Image(); ci.decoding = 'async';
      ci.onload = function () {
        var go = function () { R.sec.style.setProperty('--clean', 'url("' + ci.src + '")'); res(); };
        if (ci.decode) ci.decode().then(go, go); else go();
      };
      ci.onerror = function () { res(); };
      ci.src = absUrl('assets/derived/s' + R.id + '-clean.' + (WEBP ? 'webp' : 'png'));
    }).then(function () {
      return new Promise(function (res) {
        var ki = new Image(); ki.decoding = 'async';
        ki.onload = function () {
          var go = function () { R.sec.style.setProperty('--ink', 'url("' + ki.src + '")'); res(); };
          if (ki.decode) ki.decode().then(go, go); else go();
        };
        ki.onerror = function () { res(); };
        ki.src = absUrl('assets/derived/s' + R.id + '-ink.' + (WEBP ? 'webp' : 'png'));
      });
    });
  }
  function loadScene(R) {
    if (R.loading) return R.loading;
    R.loading = Promise.all([loadClean(R), loadBase(R)]).then(function () { return R; });
    return R.loading;
  }
  function loadBase(R) {
    return new Promise(function (res) {
      var img = new Image(); img.decoding = 'async';
      img.onload = function () {
        var go = function () {
          R.img = img;
          R.sec.style.setProperty('--img', 'url("' + img.src + '")');
          R.swings.forEach(function (sw) { sw.e.style.backgroundImage = 'url("' + sw.e.dataset.src + '")'; });
          R.loaded = true;
          if (R.cfg.fountain && !REDUCED) {
            var fc = CFG.fountains[R.cfg.fountain];
            if (fc) R.fountains.push(new window.Fountain(fc, R.cfg, img, R.inner, R.w, R.h));
          }
          res(R);
        };
        if (img.decode) img.decode().then(go, go); else go();
      };
      img.onerror = function () { res(R); };
      img.src = sceneSrc(R.cfg);
      // cut-outs in parallel
      R.swings.forEach(function (sw) { var i = new Image(); i.src = sw.e.dataset.src; });
    });
  }

  /* ------------------------------------------------------------------ loop */
  var last = 0, running = false, tNow = 0;
  function frame(ts) {
    running = false;
    if (doc.hidden) return;
    var dt = last ? Math.min(.05, (ts - last) / 1000) : .016; last = ts; tNow += dt;
    var any = false;
    for (var i = 0; i < SC.length; i++) {
      var R = SC[i];
      if (!R.visible || !R.loaded) continue;
      any = true;
      if (REDUCED) continue;
      // flicker
      for (var g = 0; g < R.glows.length; g++) {
        var G = R.glows[g], n;
        if (G.k === 'candle') n = .78 + .16 * noise(tNow * 7 + G.seed) + .06 * noise(tNow * 19 + G.seed * 3) - (noise(tNow * 2.3 + G.seed) > .86 ? .18 : 0);
        else if (G.k === 'soft') n = .85 + .15 * noise(tNow * 1.4 + G.seed);
        else n = .8 + .14 * noise(tNow * 3.2 + G.seed) + .06 * noise(tNow * 11 + G.seed);
        G.e.style.opacity = (G.i * n).toFixed(3);
      }
      // pendulums: smooth sine + tiny damped secondary wobble
      for (var w = 0; w < R.swings.length; w++) {
        var S = R.swings[w], ph = tNow / S.period * Math.PI * 2 + S.phase;
        var a = S.amp * (Math.sin(ph) + .07 * Math.sin(ph * 2.7 + 1.3) * (0.6 + 0.4 * Math.sin(ph * .21)));
        S.e.style.transform = 'rotate(' + a.toFixed(4) + 'deg)';
        if (S.halo) {
          var dx = Math.sin(a * Math.PI / 180) * S.dist; // glow follows the light source
          S.halo.style.transform = 'translateX(' + (-dx / (2 * S.hr) * 100).toFixed(3) + '%)';
          S.halo.style.opacity = (S.haloI * (.88 + .12 * noise(tNow * 2 + w))).toFixed(3);
        }
      }
      // crystal glints
      for (var q = 0; q < R.glints.length; q++) {
        var Q = R.glints[q]; Q.t += dt;
        var o = 0;
        if (Q.t > 0) { var u = Q.t / Q.dur; o = u < 1 ? Math.sin(u * Math.PI) : 0; if (u >= 1) Q.t = -rnd(1.5, 6); }
        Q.e.style.opacity = o.toFixed(3);
      }
      if (R.particles) R.particles.tick(dt, tNow);
      for (var f = 0; f < R.fountains.length; f++) R.fountains[f].tick(dt);
    }
    if (any) request();
  }
  function request() { if (!running) { running = true; requestAnimationFrame(frame); } }
  doc.addEventListener('visibilitychange', function () { last = 0; if (!doc.hidden) request(); });
  window.addEventListener('resize', function () {
    SC.forEach(function (R) { if (R.particles) R.particles.k = 0; R.fountains.forEach(function (f) { f.resize(); }); });
  });

  /* ------------------------------------------------------------------ backdrop */
  var bdA = doc.querySelector('.bd-a'), bdB = doc.querySelector('.bd-b'), bdCur = null, bdFlip = false, bdHold = null;
  function setBackdrop(R) {
    if (bdHold && R !== bdHold) return;     // the gate keeps image 1 behind it until it opens
    if (!bdA || bdCur === R) return; bdCur = R;
    var next = bdFlip ? bdA : bdB, prev = bdFlip ? bdB : bdA; bdFlip = !bdFlip;
    next.style.backgroundImage = 'url("' + absUrl(R.cfg.bg) + '")';
    next.classList.add('on'); prev.classList.remove('on');
  }

  /* ------------------------------------------------------------------ init */
  CFG.scenes.filter(function (s) { return !s.gate; }).forEach(buildScene);
  var first = SC[0];
  first.sec.classList.add('entered');
  setBackdrop(first);

  // visibility: pause every loop + canvas offscreen
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var R = e.target.__R; R.visible = e.isIntersecting;
      R.sec.classList.toggle('on', e.isIntersecting);
      if (e.isIntersecting) { if (R.particles) R.particles.k = 0; request(); }
    });
  }, { rootMargin: '40px 0px' });
  // lazy load: start fetching 1.5 screens ahead
  var ioLoad = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { loadScene(e.target.__R); ioLoad.unobserve(e.target); } });
  }, { rootMargin: '150% 0px' });
  SC.forEach(function (R) { R.sec.__R = R; io.observe(R.sec); if (R !== first) ioLoad.observe(R.sec); });

  // scroll-driven: entry ease-in, text reveal, backdrop
  function setupScroll() {
    if (!hasGSAP || !window.ScrollTrigger) {
      SC.forEach(function (R) { R.sec.classList.add('entered'); revealScene(R, true); });
      return;
    }
    SC.forEach(function (R, i) {
      if (i > 0) {
        ScrollTrigger.create({ trigger: R.sec, start: 'top 92%', once: true, onEnter: function () {
          loadScene(R).then(function () {
            R.sec.classList.add('entered');
            gsap.fromTo([R.inner, R.dim, R.free].filter(Boolean), { opacity: 0 }, { opacity: 1, duration: REDUCED ? .8 : 1.1, ease: 'sine.out' });
          });
        } });
        ScrollTrigger.create({ trigger: R.sec, start: '35% bottom', once: true, onEnter: function () {
          loadScene(R).then(function () { setTimeout(function () { revealScene(R); }, 250); });
        } });
      }
      ScrollTrigger.create({ trigger: R.sec, start: 'top 55%', end: 'bottom 55%', onToggle: function (st) { if (st.isActive) setBackdrop(R); } });
      (R.sweeps || []).forEach(function (sp) { if (!sp.cfg.after) startSweep(sp); });
    });
  }

  /* ------------------------------------------------------------------ gate: tied-back curtains */
  // The gate IS image 1, cut into layers by tools/gate_cut.py (bare wall, wording, two curtains,
  // two rope ties), so at rest it is image 1 pixel for pixel. On tap the ropes untie and drop,
  // the wording and the wall fade, then the curtains glide off both sides onto the next page.
  var gate = doc.getElementById('gate'), btn = doc.getElementById('open-btn'), loader = doc.getElementById('loader');
  var sound = doc.getElementById('sound');
  window.scrollTo(0, 0);

  var GS = CFG.scenes.filter(function (s) { return s.gate; })[0];
  var GB = window.INVITE_GATE || {};
  var gArt = gate.querySelector('.gate-art');
  function gsrc(n, png) { return absUrl('assets/derived/' + n + '.' + (WEBP ? 'webp' : png || 'png')); }
  function gLayer(cls, parent, b, pb, src) {
    var e = el('div', cls, parent); place(e, b, GS, pb);
    if (src) e.dataset.src = src;
    return e;
  }
  bdHold = { cfg: GS }; setBackdrop(bdHold);
  var gWall = gLayer('g-wall', gArt, [0, 0, GS.w, GS.h], null, gsrc('gate-wall', 'jpg'));
  var gFace = el('div', 'g-face', gArt);
  var gInk = gLayer('g-ink', gFace, (window.INVITE_CLEAN || {})[GS.id], null, gsrc('s' + GS.id + '-ink'));
  if (GS.monogram) {
    var gm = el('div', 'mono', gFace); gm.innerHTML = MONO_SVG;
    gm.style.left = (GS.monogram.x / GS.w * 100) + '%'; gm.style.top = (GS.monogram.y / GS.h * 100) + '%';
  }
  var gLayers = [gWall, gInk];
  ['L', 'R'].forEach(function (k) {
    var half = el('div', 'g-half ' + k.toLowerCase(), gArt);
    var cb = GB['curt' + k], rb = GB['rope' + k];
    if (!cb) return;
    var curt = gLayer('g-curt', half, cb, null, gsrc('gate-curt' + k));
    // at rest the curtain shows image 1's own pixels with its tie; the cut-out tie takes over on tap
    var tied = GB['tied' + k] ? gLayer('g-tied', curt, GB['tied' + k], cb, gsrc('gate-tied' + k)) : null;
    var rope = gLayer('g-rope', curt, rb, cb, gsrc('gate-rope' + k));
    // the rope swings / unties about its knot
    var knot = k === 'L' ? [92, 866] : [848, 866];
    rope.style.transformOrigin = ((knot[0] - rb[0]) / (rb[2] - rb[0]) * 100) + '% ' + ((knot[1] - rb[1]) / (rb[3] - rb[1]) * 100) + '%';
    gLayers.push(curt, rope); if (tied) gLayers.push(tied);
  });
  function gLoad(e) {
    return new Promise(function (res) {
      var i = new Image(); i.decoding = 'async';
      i.onload = function () {
        var go = function () { e.style.backgroundImage = 'url("' + i.src + '")'; res(); };
        if (i.decode) i.decode().then(go, go); else go();
      };
      i.onerror = function () { res(); };
      i.src = e.dataset.src;
    });
  }

  var gateReady = Promise.all(gLayers.map(gLoad).concat([loadScene(first)]));
  Promise.race([gateReady, new Promise(function (r) { setTimeout(r, 7000); })]).then(function () {
    gate.classList.add('ready');
    loader.classList.add('done');
    setTimeout(function () { loader.remove(); }, 900);
    // prefetch music after first paint
    setTimeout(function () { window.InviteAudio.prefetch(); }, 300);
  });
  setupScroll();

  // block scroll gestures on the gate
  gate.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  gate.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });

  var opened = false;
  function gateDone() {
    gate.remove();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }
  function openGate() {
    if (opened) return; opened = true;
    window.InviteAudio.start();
    btn.disabled = true;
    gate.classList.add(REDUCED ? 'fade' : 'open');
    bdHold = null; setBackdrop(first);
    // the page underneath is live as soon as the wall starts to clear
    root.classList.remove('locked');
    request();
    setTimeout(function () { revealScene(first); showSound(); }, REDUCED ? 500 : 1500);
    setTimeout(gateDone, REDUCED ? 950 : 5600);
  }
  btn.addEventListener('click', openGate);

  /* ------------------------------------------------------------------ sound toggle */
  function showSound() {
    var st = window.InviteAudio.state();
    if (!st.available) return;
    sound.hidden = false;
    requestAnimationFrame(function () { sound.classList.add('shown'); });
  }
  window.InviteAudio.onChange(function (st) {
    if (!st.available) { sound.hidden = true; return; }
    sound.classList.toggle('playing', st.playing);
    sound.setAttribute('aria-pressed', st.muted ? 'true' : 'false');
    sound.setAttribute('aria-label', st.muted ? 'Unmute music' : 'Mute music');
    if (opened && st.started) showSound();
  });
  sound.addEventListener('click', function () { window.InviteAudio.toggle(); });

  /* ------------------------------------------------------------------ test hooks */
  window.__invite = {
    scenes: SC,
    open: openGate,
    revealAll: function () { SC.forEach(function (R) { loadScene(R).then(function () { R.sec.classList.add('entered'); gsap.set(R.inner, { opacity: 1, scale: 1 }); revealScene(R); }); }); },
    finishAll: function () { SC.forEach(function (R) { if (R.tl) R.tl.progress(1); }); },
    freeze: function () { root.classList.add('frozen'); SC.forEach(function (R) { R.swings.forEach(function (s) { s.amp = 0; s.e.style.transform = 'none'; }); }); }
  };
})();
