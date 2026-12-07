/*
 * Fountain water, drawn on one small canvas per fountain (inside its scene wrapper).
 * Layers, all clipped to masks produced by tools/prepare.py:
 *  1. displacement  – horizontal slices of the painted streams/pool shifted by a travelling sine
 *  2. highlight streaks moving down the painted strands (screen)
 *  3. falling water – particles emitted along every rim lip, gravity + slight outward arc,
 *     drawn as thin motion-blurred streaks
 *  4. splashes + soft white flashes where they land
 *  5. pool ripples (perspective ellipses), surface shimmer
 *  6. bubbling jet on the top finial
 * Coordinates are source-image px; the canvas maps them with one scale factor.
 */
window.Fountain = (function () {
  'use strict';

  function loadImg(src) {
    return new Promise(function (res) {
      var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src;
    });
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function Fountain(cfg, scene, sceneImg, host, W, H) {
    this.cfg = cfg; this.scene = scene; this.img = sceneImg;
    var r = cfg.rect; this.rx = r[0]; this.ry = r[1]; this.rw = r[2] - r[0]; this.rh = r[3] - r[1];
    var c = document.createElement('canvas');
    c.className = 'sc-canvas water';
    c.style.left = (this.rx / W * 100) + '%'; c.style.top = (this.ry / H * 100) + '%';
    c.style.width = (this.rw / W * 100) + '%'; c.style.height = (this.rh / H * 100) + '%';
    c.style.zIndex = 12;
    host.appendChild(c);
    this.canvas = c; this.ctx = c.getContext('2d');
    this.parts = []; this.splash = []; this.ripples = []; this.flashes = [];
    this.acc = cfg.emit.map(function () { return 0; });
    this.ready = false; this.t = 0;
    var self = this, base = 'assets/derived/water-' + cfg.scene + '-';
    var v = window.INVITE && window.INVITE.version ? '?v=' + window.INVITE.version : '';
    Promise.all([loadImg(base + 'zone.png' + v), loadImg(base + 'strands.png' + v), loadImg(base + 'pool.png' + v)]).then(function (m) {
      self.mZone = m[0]; self.mStrands = m[1]; self.mPool = m[2];
      self.ready = !!(m[0] && m[1]);
      self.resize();
    });
    this.off = document.createElement('canvas'); this.offCtx = this.off.getContext('2d');
    this.off2 = document.createElement('canvas'); this.off2Ctx = this.off2.getContext('2d');
    // a tall streak pattern for the moving highlights
    var p = document.createElement('canvas'); p.width = 8; p.height = 64;
    var pc = p.getContext('2d'), g = pc.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.42, 'rgba(255,255,255,0)');
    g.addColorStop(.5, 'rgba(255,255,255,.95)'); g.addColorStop(.62, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    pc.fillStyle = g; pc.fillRect(0, 0, 8, 64);
    this.streakTile = p;
  }

  Fountain.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    var cssW = this.canvas.clientWidth || 1;
    this.k = cssW * dpr / this.rw;              // image px -> canvas px
    var w = Math.max(1, Math.round(this.rw * this.k)), h = Math.max(1, Math.round(this.rh * this.k));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.off.width = w; this.off.height = h; this.off2.width = w; this.off2.height = h;
      this.pattern = null;
    }
  };

  Fountain.prototype.spawn = function (dt) {
    var em = this.cfg.emit;
    for (var i = 0; i < em.length; i++) {
      var e = em[i];
      this.acc[i] += e[7] * dt;
      while (this.acc[i] >= 1) {
        this.acc[i] -= 1;
        var u = Math.random();
        this.parts.push({
          x: e[0] + (e[2] - e[0]) * u, y: e[1] + (e[3] - e[1]) * u + rnd(-1, 1),
          vx: rnd(e[4], e[5]), vy: rnd(10, 40), land: e[6] + rnd(-5, 5), kind: e[8],
          a: rnd(.35, .75), w: rnd(.7, 1.5), px: null, py: null, life: 0
        });
      }
    }
    var j = this.cfg.jet;
    if (j && Math.random() < dt * 14) {
      this.parts.push({ x: j[0] + rnd(-2, 2), y: j[1], vx: rnd(-28, 28), vy: rnd(-95, -55), land: j[2], kind: 'jet',
        a: rnd(.5, .85), w: rnd(.8, 1.3), px: null, py: null, life: 0 });
    }
  };

  Fountain.prototype.step = function (dt) {
    var G = 1150, P = this.parts, rip = this.cfg.rip;
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      p.px = p.x; p.py = p.y; p.life += dt;
      p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - 0.6 * dt);
      if (p.y >= p.land && p.vy > 0) {
        // splash droplets
        var n = p.kind === 'jet' ? 1 : (Math.random() < .55 ? 2 : 1);
        for (var s = 0; s < n; s++) this.splash.push({ x: p.x, y: p.land, vx: rnd(-40, 40), vy: rnd(-120, -50), t: 0, a: rnd(.35, .7) });
        if (Math.random() < .35) this.flashes.push({ x: p.x, y: p.land, t: 0, r: rnd(4, 9) });
        if (p.kind === 'pool' && Math.random() < .22) this.ripples.push({ x: p.x, y: p.land + rnd(0, 6), t: 0, max: rnd(18, 38) });
        P.splice(i, 1);
      } else if (p.life > 3) P.splice(i, 1);
    }
    for (i = this.splash.length - 1; i >= 0; i--) {
      var d = this.splash[i]; d.t += dt; d.vy += G * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.t > .45) this.splash.splice(i, 1);
    }
    for (i = this.flashes.length - 1; i >= 0; i--) { this.flashes[i].t += dt; if (this.flashes[i].t > .35) this.flashes.splice(i, 1); }
    for (i = this.ripples.length - 1; i >= 0; i--) { this.ripples[i].t += dt; if (this.ripples[i].t > 2.4) this.ripples.splice(i, 1); }
    if (rip && Math.random() < dt * 1.1) { // gentle random surface ripples
      var ang = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * .8;
      this.ripples.push({ x: rip[0] + Math.cos(ang) * rip[2] * rr, y: rip[1] + Math.sin(ang) * rip[3] * rr * .6, t: 0, max: rnd(14, 30) });
    }
    if (P.length > 900) P.splice(0, P.length - 900);
  };

  Fountain.prototype.draw = function () {
    var c = this.ctx, k = this.k, W = this.canvas.width, H = this.canvas.height, t = this.t;
    var ox = this.rx, oy = this.ry;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);

    // 1. displacement of the painted water (streams flow down, pool drifts)
    if (this.img && this.img.complete) {
      var o = this.offCtx; o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over';
      o.clearRect(0, 0, W, H);
      var sh = Math.max(2, Math.round(2 * k)), iy, srcY, dx;
      var sx0 = ox, sw = this.rw;
      for (iy = 0; iy < H; iy += sh) {
        srcY = oy + iy / k;
        dx = Math.sin(srcY * 0.21 - t * 7.5) * 1.3 + Math.sin(srcY * 0.07 - t * 3.1) * 0.8;  // travels downward
        o.drawImage(this.img, sx0, srcY, sw, sh / k, dx * k, iy, W, sh);
      }
      o.globalCompositeOperation = 'destination-in';
      o.drawImage(this.mZone, 0, 0, W, H);
      c.drawImage(this.off, 0, 0);
    }

    // 2. moving highlight streaks on the painted strands
    var o2 = this.off2Ctx; o2.setTransform(1, 0, 0, 1, 0, 0); o2.globalCompositeOperation = 'source-over';
    o2.clearRect(0, 0, W, H);
    if (!this.pattern) this.pattern = o2.createPattern(this.streakTile, 'repeat');
    var ph = (t * 95 * k) % (64 * k * 0.9);
    o2.save(); o2.translate(0, ph); o2.scale(k * 0.9, k * 0.9);
    o2.fillStyle = this.pattern; o2.globalAlpha = .9;
    o2.fillRect(0, -128, W / (k * .9), H / (k * .9) + 256);
    o2.translate(4, 30); o2.globalAlpha = .55;
    o2.fillRect(0, -128, W / (k * .9), H / (k * .9) + 256);
    o2.restore();
    o2.globalAlpha = 1; o2.globalCompositeOperation = 'destination-in';
    o2.drawImage(this.mStrands, 0, 0, W, H);
    c.globalCompositeOperation = 'screen'; c.globalAlpha = .55;
    c.drawImage(this.off2, 0, 0);
    c.globalAlpha = 1;

    // 3. falling water particles (motion-blurred streaks)
    c.setTransform(k, 0, 0, k, -ox * k, -oy * k);
    c.globalCompositeOperation = 'screen';
    c.lineCap = 'round';
    var P = this.parts;
    for (var i = 0; i < P.length; i++) {
      var p = P[i]; if (p.px === null) continue;
      var len = Math.min(26, p.vy * 0.022 + 2);
      var nx = p.vx / (Math.abs(p.vy) + 1);
      c.strokeStyle = 'rgba(232,244,255,' + (p.a * Math.min(1, p.life * 8)).toFixed(3) + ')';
      c.lineWidth = p.w;
      c.beginPath(); c.moveTo(p.x - nx * len, p.y - len); c.lineTo(p.x, p.y); c.stroke();
    }
    // 4. splashes + flashes
    c.fillStyle = 'rgba(240,248,255,.8)';
    for (i = 0; i < this.splash.length; i++) {
      var d = this.splash[i];
      c.globalAlpha = d.a * (1 - d.t / .45);
      c.beginPath(); c.arc(d.x, d.y, 0.9, 0, 6.283); c.fill();
    }
    for (i = 0; i < this.flashes.length; i++) {
      var f = this.flashes[i], fa = 1 - f.t / .35;
      var gr = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      gr.addColorStop(0, 'rgba(255,255,255,' + (0.55 * fa).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = 1; c.fillStyle = gr;
      c.beginPath(); c.ellipse(f.x, f.y, f.r, f.r * .45, 0, 0, 6.283); c.fill();
    }
    // 5. ripples (perspective ellipses, ratio .25)
    c.lineWidth = 0.8; c.globalAlpha = 1;
    for (i = 0; i < this.ripples.length; i++) {
      var r = this.ripples[i], q = r.t / 2.4, rad = 3 + r.max * Math.sqrt(q);
      c.strokeStyle = 'rgba(255,255,255,' + (0.42 * (1 - q)).toFixed(3) + ')';
      c.beginPath(); c.ellipse(r.x, r.y, rad, rad * .25, 0, 0, 6.283); c.stroke();
      if (q < .6) {
        c.strokeStyle = 'rgba(255,255,255,' + (0.25 * (1 - q / .6)).toFixed(3) + ')';
        c.beginPath(); c.ellipse(r.x, r.y, rad * .55, rad * .55 * .25, 0, 0, 6.283); c.stroke();
      }
    }
    // pool shimmer: a few drifting soft highlights
    var rp = this.cfg.rip;
    if (rp) {
      for (i = 0; i < 5; i++) {
        var sxp = rp[0] + Math.sin(t * .23 + i * 1.7) * rp[2] * .7, syp = rp[1] + Math.cos(t * .31 + i * 2.3) * rp[3] * .35;
        var al = 0.10 + 0.08 * Math.sin(t * 1.3 + i);
        var g2 = c.createRadialGradient(sxp, syp, 0, sxp, syp, 26);
        g2.addColorStop(0, 'rgba(255,255,250,' + al.toFixed(3) + ')'); g2.addColorStop(1, 'rgba(255,255,250,0)');
        c.fillStyle = g2; c.beginPath(); c.ellipse(sxp, syp, 26, 7, 0, 0, 6.283); c.fill();
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  };

  Fountain.prototype.tick = function (dt) {
    if (!this.ready) return;
    dt = Math.min(dt, 1 / 20);
    this.t += dt;
    this.spawn(dt); this.step(dt); this.draw();
  };

  return Fountain;
})();
