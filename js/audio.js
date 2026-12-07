/*
 * Background music: decoded once with the Web Audio API and looped with an equal-power
 * crossfade (XF seconds) between the end of one pass and the start of the next, so the
 * ~60 s track loops with no gap. Falls back to a looping <audio> element.
 * Starts only from the "Tap to open" gesture; fades in to VOL over 3 s.
 */
window.InviteAudio = (function () {
  'use strict';
  var VOL = 0.5, XF = 2.5, FADE_IN = 3, MUTE_FADE = 0.6;
  var FILES = ['assets/music.mp3', 'assets/music.m4a'];
  var ctx = null, master = null, buffer = null, el = null;
  var mode = 'none';            // 'webaudio' | 'element' | 'none'
  var ready = null;             // promise resolving when we know what we can play
  var started = false, muted = false, wantStart = false, firstPass = true;
  var nextTime = 0, timer = null, fadeTimer = null;
  var listeners = [];

  function emit() { for (var i = 0; i < listeners.length; i++) listeners[i](state()); }
  function state() { return { available: mode !== 'none', playing: started && !muted, muted: muted, started: started }; }

  function curve(kind) {
    var n = 128, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * Math.PI / 2; c[i] = kind === 'in' ? Math.sin(x) : Math.cos(x); }
    return c;
  }
  var CIN = curve('in'), COUT = curve('out');

  function decode(ab) {
    return new Promise(function (res, rej) {
      try { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); }
    });
  }

  function exists(url) {
    return fetch(url, { method: 'GET', cache: 'force-cache' }).then(function (r) { return r.ok ? r.arrayBuffer() : null; })
      .catch(function () { return null; });
  }

  function setupElement() {
    el = document.getElementById('music-el');
    if (!el) { mode = 'none'; return Promise.resolve(); }
    mode = 'element';
    el.volume = 0; el.loop = true; el.preload = 'auto';
    return Promise.resolve();
  }

  /** Prefetch + decode after first paint. Creating a (suspended) AudioContext needs no gesture. */
  function prefetch() {
    if (ready) return ready;
    ready = (function () {
      var AC = window.AudioContext || window.webkitAudioContext;
      var chain = Promise.resolve(null), bytesFound = false;
      if (AC && !ctx) { // create now (suspended) so the tap can unlock it synchronously
        try { ctx = new AC({ latencyHint: 'playback' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; } }
        if (ctx) { master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); }
      }
      FILES.forEach(function (u) {
        chain = chain.then(function (got) {
          if (got) return got;
          return exists(u).then(function (ab) {
            if (!ab) return null;
            bytesFound = true;
            if (!AC) return null;
            if (!ctx) {
              try { ctx = new AC({ latencyHint: 'playback' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return null; } }
              master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
            }
            return decode(ab).catch(function () { return null; });
          });
        });
      });
      return chain.then(function (buf) {
        if (buf) { buffer = buf; mode = 'webaudio'; }
        else if (bytesFound) return setupElement();
        else mode = 'none';
      });
    })().then(function () {
      if (mode === 'none') { emit(); return; }
      if (wantStart) beginPlayback();
      emit();
    });
    return ready;
  }

  function schedulePass(t) {
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var g = ctx.createGain(); g.gain.value = firstPass ? 1 : 0;
    src.connect(g); g.connect(master);
    var D = buffer.duration;
    try {
      if (!firstPass) g.gain.setValueCurveAtTime(CIN, t, XF);
      g.gain.setValueCurveAtTime(COUT, t + D - XF, XF);
    } catch (e) { /* very old engines: hard loop is still fine */ }
    src.start(t); src.stop(t + D + 0.05);
    firstPass = false;
    nextTime = t + D - XF;
  }

  function pump() {
    if (!ctx || !buffer) return;
    while (nextTime - ctx.currentTime < 6) schedulePass(Math.max(nextTime, ctx.currentTime + 0.05));
  }

  function rampMaster(to, secs) {
    if (mode === 'webaudio') {
      var now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(to, now + secs);
    } else if (mode === 'element') {
      clearInterval(fadeTimer);
      var from = el.volume, t0 = performance.now();
      fadeTimer = setInterval(function () {
        var k = Math.min(1, (performance.now() - t0) / (secs * 1000));
        el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
        if (k >= 1) { clearInterval(fadeTimer); if (to === 0 && muted) el.pause(); }
      }, 50);
    }
  }

  function beginPlayback() {
    if (started) return;
    if (mode === 'webaudio') {
      if (ctx.state !== 'running') ctx.resume();
      started = true;
      nextTime = ctx.currentTime + 0.08;
      pump();
      timer = setInterval(pump, 1000);
      rampMaster(muted ? 0 : VOL, FADE_IN);
    } else if (mode === 'element') {
      started = true;
      var p = el.play(); if (p && p.catch) p.catch(function () { started = false; emit(); });
      rampMaster(muted ? 0 : VOL, FADE_IN);
    }
    emit();
  }

  /** Must be called synchronously inside the tap handler (iOS unlock). */
  function start() {
    wantStart = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (ctx) {
      try {
        ctx.resume();
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) {}
    }
    if (mode === 'element' && el) { // unlock inside the gesture
      var p = el.play(); if (p && p.catch) p.catch(function () {});
    }
    if (mode === 'none' && !ready) prefetch();
    if (mode !== 'none') beginPlayback();
  }

  function setMuted(m) {
    muted = m;
    if (!started) { emit(); return; }
    if (mode === 'element' && !m && el.paused) { var p = el.play(); if (p && p.catch) p.catch(function () {}); }
    if (mode === 'webaudio' && !m && ctx.state !== 'running') ctx.resume();
    rampMaster(m ? 0 : VOL, MUTE_FADE);
    emit();
  }

  document.addEventListener('visibilitychange', function () {
    if (!started) return;
    if (document.hidden) {
      if (mode === 'webaudio') ctx.suspend(); else if (mode === 'element') el.pause();
    } else if (!muted) {
      if (mode === 'webaudio') ctx.resume();
      else if (mode === 'element') { var p = el.play(); if (p && p.catch) p.catch(function () {}); }
    }
  });

  return {
    prefetch: prefetch,
    start: start,
    toggle: function () { setMuted(!muted); return muted; },
    setMuted: setMuted,
    state: state,
    onChange: function (fn) { listeners.push(fn); },
    _debug: function () { return { mode: mode, ctxState: ctx && ctx.state, time: ctx && ctx.currentTime, nextTime: nextTime, duration: buffer && buffer.duration, gain: master && master.gain.value }; }
  };
})();
