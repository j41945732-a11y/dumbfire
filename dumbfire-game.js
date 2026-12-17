/* =========================================================================
   DUMBFIRE — game
   Screens, 3D chase flight, input, HUD, skills, ghost, records, audio.
   ========================================================================= */
(function () {
  'use strict';
  var THREE = window.THREE, DF = window.DF;
  function report(kind, msg) {
    try { if (window.__dfReportError) window.__dfReportError(kind, msg); } catch (e) { }
    try { if (window.console && console.warn) console.warn('[DUMBFIRE]', kind, msg); } catch (e) { }
  }
  if (!THREE) { report('engine', 'three.min.js를 불러오지 못했습니다.'); return; }
  if (!DF) { report('engine', 'dumbfire-core.js를 불러오지 못했습니다.'); return; }

  /* ---------------- dom ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('c');
  var elMenu = $('menu'), elPlay = $('play'), elResult = $('result'), elCrash = $('crash'), elPause = $('pause');
  var elStageList = $('stageList'), elStylePts = $('stylePts');
  var elTimer = $('timer'), elSpeed = $('speed'), elCp = $('cpCount'), elProg = $('progFill');
  var elFloat = $('floatLayer'), elCountdown = $('countdown'), elTnav = $('tnav'), elJoyKnob = $('joyKnob');
  var skillEls = {
    boost: document.querySelector('.skill.boost'),
    slow: document.querySelector('.skill.slow'),
    chute: document.querySelector('.skill.chute')
  };

  /* ---------------- storage ---------------- */
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return (v === null || v === undefined) ? def : v; } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

  var K = {
    best: function (id) { return 'dumbfire_best_' + id; },
    stars: function (id) { return 'dumbfire_stars_' + id; },
    ghost: function (id) { return 'dumbfire_ghost_' + id; },
    style: 'dumbfire_style_pts',
    skin: 'dumbfire_skin',
    mute: 'dumbfire_mute'
  };

  function getBest(id) { var v = parseFloat(lsGet(K.best(id), '')); return isFinite(v) && v > 0 ? v : 0; }
  function getStars(id) { var v = parseInt(lsGet(K.stars(id), '0'), 10); return isFinite(v) ? Math.max(0, Math.min(3, v)) : 0; }
  function getStyleTotal() { var v = parseInt(lsGet(K.style, '0'), 10); return isFinite(v) && v > 0 ? v : 0; }
  function setStyleTotal(v) { lsSet(K.style, String(Math.max(0, Math.round(v)))); }
  function getSkinKey() { return lsGet(K.skin, 'classic'); }

  function fmtTime(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    var cs = Math.floor((t * 100) % 100);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + (cs < 10 ? '0' : '') + cs;
  }
  function fmtInt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* ---------------- audio ---------------- */
  var Sound = {
    ctx: null, master: null, muted: lsGet(K.mute, '0') === '1',
    engine: null, engineGain: null, engineFilter: null,
    noiseBuf: null, ready: false,
    init: function () {
      if (this.ready) return true;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        /* noise buffer */
        var len = Math.floor(this.ctx.sampleRate * 1.2);
        var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.ready = true;
        return true;
      } catch (e) { this.ready = false; this.ctx = null; return false; }
    },
    resume: function () {
      try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { }
    },
    setMuted: function (m) {
      this.muted = m;
      lsSet(K.mute, m ? '1' : '0');
      try { if (this.master) this.master.gain.value = m ? 0 : 0.9; } catch (e) { }
    },
    tone: function (freq, dur, type, gain, sweepTo) {
      if (!this.ready || this.muted) return;
      try {
        var t = this.ctx.currentTime;
        var o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        if (sweepTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain || 0.2, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.master);
        o.start(t); o.stop(t + dur + 0.03);
      } catch (e) { }
    },
    noise: function (dur, gain, freq, q, sweepTo) {
      if (!this.ready || this.muted || !this.noiseBuf) return;
      try {
        var t = this.ctx.currentTime;
        var src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        var f = this.ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.setValueAtTime(freq || 800, t); f.Q.value = q || 1;
        if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(60, sweepTo), t + dur);
        var g = this.ctx.createGain();
        g.gain.setValueAtTime(gain || 0.16, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(this.master);
        src.start(t); src.stop(t + dur + 0.02);
      } catch (e) { }
    },
    startEngine: function () {
      if (!this.init() || this.muted) return;
      try {
        if (this.engine) return;
        var t = this.ctx.currentTime;
        var o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
        var f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        o.type = 'sawtooth'; o2.type = 'square';
        o.frequency.value = 58; o2.frequency.value = 87;
        f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2;
        g.gain.setValueAtTime(0.0, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.6);
        o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
        o.start(t); o2.start(t);
        this.engine = [o, o2]; this.engineGain = g; this.engineFilter = f;
      } catch (e) { }
    },
    engineTo: function (spd, boost) {
      if (!this.ready || !this.engine) return;
      try {
        var t = this.ctx.currentTime;
        var base = 46 + spd * 0.62;
        this.engine[0].frequency.setTargetAtTime(base, t, 0.12);
        this.engine[1].frequency.setTargetAtTime(base * 1.51, t, 0.12);
        this.engineFilter.frequency.setTargetAtTime(320 + spd * 5 + (boost ? 700 : 0), t, 0.15);
        this.engineGain.gain.setTargetAtTime(boost ? 0.12 : 0.075, t, 0.15);
      } catch (e) { }
    },
    stopEngine: function () {
      if (!this.engine) return;
      try {
        var t = this.ctx.currentTime;
        this.engineGain.gain.setTargetAtTime(0, t, 0.1);
        var e = this.engine;
        setTimeout(function () { try { e[0].stop(); e[1].stop(); } catch (x) { } }, 400);
        this.engine = null;
      } catch (e) { this.engine = null; }
    },
    boost: function () { this.noise(0.5, 0.2, 500, 1.2, 2600); this.tone(220, 0.35, 'sawtooth', 0.1, 620); },
    slow: function () { this.tone(700, 0.55, 'sine', 0.14, 160); this.noise(0.5, 0.1, 1600, 2, 220); },
    chute: function () { this.noise(0.45, 0.18, 1400, 0.9, 240); this.tone(160, 0.3, 'triangle', 0.1, 70); },
    cp: function () { this.tone(880, 0.16, 'sine', 0.16); setTimeout(function () { Sound.tone(1320, 0.22, 'sine', 0.13); }, 90); },
    near: function () { this.noise(0.18, 0.13, 2400, 2.4, 900); },
    crash: function () { this.noise(0.75, 0.32, 380, 0.7, 60); this.tone(90, 0.6, 'sawtooth', 0.16, 34); },
    clear: function () {
      var self = this;
      this.tone(523, 0.3, 'triangle', 0.13);
      setTimeout(function () { self.tone(659, 0.3, 'triangle', 0.13); }, 110);
      setTimeout(function () { self.tone(784, 0.5, 'triangle', 0.14); }, 220);
      setTimeout(function () { self.tone(1046, 0.7, 'sine', 0.12); }, 330);
      this.noise(0.9, 0.16, 700, 0.8, 120);
    },
    ui: function () { this.tone(620, 0.07, 'square', 0.05); }
  };

  /* ---------------- renderer (WebGL — optional, never fatal) ----------------
     The menu is pure DOM, so the 3D context is created only after the menu is on
     screen and creation is never allowed to throw: on iOS WKWebView the context can
     be refused (or the webview can still report a 0x0 viewport) and that must not
     take the whole page down with it. */
  var renderer = null, rendererError = '';

  function viewSize() {
    var dw = (document.documentElement && document.documentElement.clientWidth) || 0;
    var dh = (document.documentElement && document.documentElement.clientHeight) || 0;
    var vv = window.visualViewport || null;
    var w = window.innerWidth || dw || (vv && vv.width) || 390;
    var h = window.innerHeight || dh || (vv && vv.height) || 844;
    return { w: Math.max(1, Math.round(w || 0)), h: Math.max(1, Math.round(h || 0)) };
  }

  var _vs = viewSize();
  var W = _vs.w, H = _vs.h;
  var playCam = new THREE.PerspectiveCamera(66, W / H, 0.4, 1300);
  var menuCam = new THREE.PerspectiveCamera(50, W / H, 0.1, 500);
  var playScene = new THREE.Scene();
  var menuScene = new THREE.Scene();

  /* soft fill light that follows the chase camera, so the visible walls never go black */
  var playFill = new THREE.DirectionalLight(0xdce9ff, 0.55);
  var playFillTarget = new THREE.Object3D();
  playScene.add(playFill);
  playScene.add(playFillTarget);
  playFill.target = playFillTarget;

  function mountCanvas(node) {
    try {
      node.id = 'c';
      if (canvas && canvas.parentNode) canvas.parentNode.replaceChild(node, canvas);
      else document.body.insertBefore(node, document.body.firstChild);
      canvas = node;
    } catch (e) { }
  }

  function createRenderer() {
    /* step the options down: antialias/high-performance first, then plain, then a
       canvas three.js makes itself (a canvas whose context was refused can stay
       unusable, so the last try is a fresh one) */
    var tries = [
      { canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' },
      { canvas: canvas, antialias: false, alpha: false, powerPreference: 'default' },
      { canvas: canvas, antialias: false, alpha: false },
      { antialias: false, alpha: false }
    ];
    for (var i = 0; i < tries.length; i++) {
      try {
        var r = new THREE.WebGLRenderer(tries[i]);
        if (r && r.domElement) {
          if (r.domElement !== canvas) mountCanvas(r.domElement);
          return r;
        }
      } catch (e) {
        rendererError = (e && e.message) ? e.message : String(e);
      }
    }
    return null;
  }

  function applySize() {
    var s = viewSize();
    W = s.w; H = s.h;
    var aspect = (W > 0 && H > 0) ? (W / H) : 0.5;
    playCam.aspect = aspect; playCam.updateProjectionMatrix();
    menuCam.aspect = aspect; menuCam.updateProjectionMatrix();
    if (!renderer) return;
    try { renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); } catch (e) { }
    /* never hand a 0x0 surface to the GPU: WebKit can lose the context over it */
    try { if (W > 0 && H > 0) renderer.setSize(W, H, false); } catch (e) { }
  }

  function resize() { applySize(); }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 220); });
  if (window.visualViewport) {
    try { window.visualViewport.addEventListener('resize', resize); } catch (e) { }
  }

  function showNo3D(msg) {
    var el = $('no3d');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
  }
  function clearNo3D() {
    var el = $('no3d');
    if (el) { el.classList.remove('on'); el.textContent = ''; }
  }
  function no3DNotice() {
    showNo3D('이 기기에서는 3D 화면(WebGL)을 켤 수 없어요.' + (rendererError ? ' (' + rendererError + ')' : ''));
  }

  var initTries = 0;
  function init3D() {
    if (renderer) return true;
    if (initTries >= 5) { no3DNotice(); return false; }
    initTries++;
    renderer = createRenderer();
    if (!renderer) { no3DNotice(); return false; }
    try { renderer.setClearColor(0x060a10, 1); } catch (e) { }
    applySize();
    try { buildHangar(); } catch (e) { report('3d', (e && e.message) || String(e)); }
    clearNo3D();
    return true;
  }

  /* ---------------- hangar (menu 3D) ---------------- */
  var hangar = { missile: null, skinKey: null };

  function buildHangar() {
    menuScene.fog = new THREE.FogExp2(0x0b131c, 0.0125);
    var hemi = new THREE.HemisphereLight(0x93b6d4, 0x0d141b, 1.05);
    menuScene.add(hemi);
    var key = new THREE.DirectionalLight(0xffe6c8, 1.15);
    key.position.set(-14, 22, 12);
    menuScene.add(key);
    var rimL = new THREE.PointLight(0xff8a3a, 3.2, 60, 2); rimL.position.set(-10, 14, -9); menuScene.add(rimL);
    var rimR = new THREE.PointLight(0x59c8ff, 2.4, 60, 2); rimR.position.set(12, 11, 7); menuScene.add(rimR);
    var topL = new THREE.PointLight(0xffd9a0, 1.8, 60, 2); topL.position.set(0, 19, 3); menuScene.add(topL);

    var matDark = new THREE.MeshStandardMaterial({ color: 0x2b3947, roughness: 0.86, metalness: 0.3 });
    var matMid = new THREE.MeshStandardMaterial({ color: 0x54697b, roughness: 0.62, metalness: 0.5 });
    var matPanel = new THREE.MeshStandardMaterial({ color: 0x22303c, roughness: 0.9, metalness: 0.25 });
    var matFloor = new THREE.MeshStandardMaterial({ color: 0x3b4a58, roughness: 0.78, metalness: 0.35 });
    var matGlow = new THREE.MeshBasicMaterial({ color: 0xffb45a });
    var matGlowC = new THREE.MeshBasicMaterial({ color: 0x49c8f5 });

    function box(w, h, d, x, y, z, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      menuScene.add(m);
      return m;
    }

    /* floor + grid */
    box(140, 1, 140, 0, -0.5, -10, matFloor);
    for (var i = -8; i <= 8; i++) {
      box(140, 0.05, 0.18, 0, 0.02, i * 7 - 10, matMid);
      box(0.18, 0.05, 140, i * 7, 0.02, -10, matMid);
    }
    box(9, 0.06, 46, 0, 0.05, -6, matPanel);
    /* hazard stripes near the pad */
    for (var hs = 0; hs < 10; hs++) {
      box(9, 0.07, 1.1, 0, 0.06, -26 + hs * 4.6, hs % 2 ? matGlow : matPanel);
    }

    /* back wall */
    box(140, 34, 1.6, 0, 15, -32, matPanel);
    for (var px = -5; px <= 5; px++) {
      for (var py = 0; py < 4; py++) {
        box(11.4, 6.4, 0.6, px * 12.4, 3.4 + py * 7.4, -31.2, matMid);
      }
    }

    /* gantry towers behind the stand */
    [-1, 1].forEach(function (s) {
      box(0.85, 17, 0.85, s * 7.4, 8.5, -11, matMid);
      box(0.85, 17, 0.85, s * 7.4, 8.5, -3.5, matMid);
      box(0.85, 0.85, 8.4, s * 7.4, 16.9, -7.2, matMid);
      box(0.85, 0.85, 8.4, s * 7.4, 9.6, -7.2, matMid);
      box(0.85, 0.85, 8.4, s * 7.4, 3.2, -7.2, matDark);
      for (var l = 0; l < 10; l++) box(1.7, 0.14, 0.14, s * 7.4, 1 + l * 1.7, -3.9, matDark);
    });

    /* launch rail on the stand */
    box(1.2, 0.6, 22, -2.5, 11.4, 0, matMid);
    box(1.2, 0.6, 22, 2.5, 11.4, 0, matMid);
    box(7.2, 0.5, 1.3, 0, 11.2, -9.8, matMid);
    box(7.2, 0.5, 1.3, 0, 11.2, 9.8, matMid);
    /* cradle + legs */
    box(4.6, 1.3, 6.6, 0, 12.0, 0.2, matDark);
    box(5.4, 0.34, 7.6, 0, 12.72, 0.2, matMid);
    [-1, 1].forEach(function (s) {
      [-7.2, 7.2].forEach(function (zz) {
        box(0.6, 11.2, 0.6, s * 3.9, 5.6, zz, matMid);
      });
      box(0.55, 0.55, 15, s * 3.9, 8.7, 0, matDark);
      box(0.55, 0.55, 15, s * 3.9, 4.1, 0, matDark);
    });

    /* warning lights on the towers */
    for (var wl = 0; wl < 4; wl++) {
      var gl = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), wl % 2 ? matGlowC : matGlow);
      gl.position.set(wl < 2 ? -7.4 : 7.4, 15.4, wl % 2 ? -3.5 : -11);
      menuScene.add(gl);
    }
    /* overhead strip lights */
    for (var ol = 0; ol < 4; ol++) {
      var strip = new THREE.Mesh(new THREE.BoxGeometry(11, 0.22, 1.0), ol % 2 ? matGlowC : matGlow);
      strip.position.set(0, 20 - ol * 1.6, -24 + ol * 9);
      menuScene.add(strip);
    }

    /* missile on the stand */
    hangar.skinKey = getSkinKey();
    hangar.missile = DF.buildMissile(DF.skinByKey(hangar.skinKey));
    hangar.missile.group.scale.setScalar(1.22);
    hangar.missile.group.position.set(0.4, 14.0, 0.2);
    hangar.missile.group.rotation.y = -Math.PI / 2;
    hangar.missile.group.rotation.z = 0.03;
    hangar.missile.flame.visible = false;
    hangar.missile.inner.visible = false;
    hangar.missile.glow.intensity = 0.6;
    menuScene.add(hangar.missile.group);

    /* spot light onto the missile */
    var spot = new THREE.SpotLight(0xfff0d8, 3.4, 60, 0.42, 0.55, 1.4);
    spot.position.set(-3, 24, 12);
    spot.target.position.set(0, 13, 0);
    menuScene.add(spot);
    menuScene.add(spot.target);

    menuCam.position.set(7.8, 7.4, 34);
    menuCam.lookAt(0, 8.6, -3);
  }

  function setMenuSkin(key) {
    if (!hangar.missile || hangar.skinKey === key) return;
    var g = hangar.missile.group;
    var pos = g.position.clone(), rot = { x: g.rotation.x, y: g.rotation.y, z: g.rotation.z }, sc = g.scale.x;
    menuScene.remove(g);
    hangar.missile = DF.buildMissile(DF.skinByKey(key));
    hangar.skinKey = key;
    var n = hangar.missile.group;
    n.position.copy(pos); n.rotation.set(rot.x, rot.y, rot.z); n.scale.setScalar(sc);
    menuScene.add(n);
  }

  /* ---------------- play state ---------------- */
  var G = {
    stageIdx: 0, stage: null, course: null,
    missile: null, trail: null, boom: null, ghost: null, ghostData: null, ghostMissile: null,
    s: 0, offX: 0, offY: 0, vx: 0, vy: 0, speed: 0,
    elapsed: 0, cp: 0, style: 0, obIdx: 0,
    timeScale: 1, fov: 66, cdCount: 0,
    rec: [], lastRec: 0, reachedTarget: false,
    lastNear: -999, turnTimer: 0, turnCooldown: 0,
    skills: {
      boost: { cd: 5.5, left: 0, cdLeft: 0, dur: 1.15, name: 'BOOST' },
      slow: { cd: 10.0, left: 0, cdLeft: 0, dur: 2.6, name: 'SLOW' },
      chute: { cd: 6.5, left: 0, cdLeft: 0, dur: 1.4, name: 'CHUTE' }
    }
  };
  var state = 'menu';

  var input = { x: 0, y: 0, dragId: null, startX: 0, startY: 0, curX: 0, curY: 0, active: false };
  var keys = {};

  /* scratch */
  var _pos = new THREE.Vector3(), _fwd = new THREE.Vector3(), _rt = new THREE.Vector3(), _up = new THREE.Vector3();
  var _mp = new THREE.Vector3(), _camPos = new THREE.Vector3(), _look = new THREE.Vector3();
  var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  var _m4 = new THREE.Matrix4();

  function orientTo(obj, fwd, roll) {
    var z = _v1.copy(fwd).negate().normalize();
    var y = _v2.set(0, 1, 0);
    var x = _v3.crossVectors(y, z).normalize();
    y.crossVectors(z, x).normalize();
    _m4.makeBasis(x, y, z);
    obj.quaternion.setFromRotationMatrix(_m4);
    if (roll) obj.rotateZ(roll);
  }

  /* ---------------- screens ---------------- */
  function showScreen(name) {
    elMenu.classList.toggle('on', name === 'menu');
    elPlay.classList.toggle('on', name === 'play');
    if (name === 'menu') { elResult.classList.remove('on'); elCrash.classList.remove('on'); }
  }
  function hidePanels() { elResult.classList.remove('on'); elCrash.classList.remove('on'); elPlay.classList.remove('hidehud'); }
  function showPanel(el) { el.classList.add('on'); elPlay.classList.add('hidehud'); }

  /* ---------------- menu render ---------------- */
  var ICONS = {
    canyon: '<svg viewBox="0 0 32 32"><defs><linearGradient id="g1" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#c9762f"/><stop offset="1" stop-color="#f0c063"/></linearGradient></defs><circle cx="16" cy="13" r="7" fill="#ffdca0" opacity=".33"/><path d="M2 27l8-13 6 9 4-6 10 10z" fill="url(#g1)"/><path d="M9 27l5-8 5 8z" fill="#7c3f16" opacity=".55"/></svg>',
    neon: '<svg viewBox="0 0 32 32"><path d="M6 27V13a10 10 0 0120 0v14" fill="none" stroke="url(#gn1)" stroke-width="3" stroke-linecap="round"/><path d="M11 27V14a5 5 0 0110 0v13" fill="none" stroke="#ff53d4" stroke-width="2.2" stroke-linecap="round" opacity=".85"/><defs><linearGradient id="gn1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#63f0ff"/><stop offset="1" stop-color="#a15cff"/></linearGradient></defs></svg>',
    arctic: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#79b6de"/></linearGradient></defs><path d="M16 3l9 14-9 12-9-12z" fill="url(#gi)"/><path d="M16 3l9 14h-18z" fill="#ffffff" opacity=".7"/><path d="M7 17h18l-9 12z" fill="#4f8db8" opacity=".5"/></svg>',
    cloud: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9dc4dd"/></linearGradient></defs><path d="M8 19a5 5 0 010-10 6.5 6.5 0 0112.4-1.6A5.2 5.2 0 0124 19z" fill="url(#gc)"/><path d="M16 21v7M12 28h8" stroke="#8fb6d4" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>',
    volcano: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gv" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3b221c"/><stop offset="1" stop-color="#8a4030"/></linearGradient></defs><path d="M3 28l9-16h14l3 16z" fill="url(#gv)"/><path d="M12 12l4-6 4 6z" fill="#d9491b"/><circle cx="16" cy="6" r="2.4" fill="#ff9a3c" opacity=".9"/><circle cx="12" cy="3.4" r="1.6" fill="#ffce7a" opacity=".7"/><circle cx="20.5" cy="3" r="1.3" fill="#ffce7a" opacity=".6"/></svg>'
  };

  function starSvg(on) {
    return '<svg viewBox="0 0 24 24"><path class="' + (on ? 'star-on' : 'star-off') + '" d="M12 2.6l2.7 6.2 6.7.6-5.1 4.5 1.5 6.6-5.8-3.5-5.8 3.5 1.5-6.6L2.6 9.4l6.7-.6z"/></svg>';
  }

  function renderMenu() {
    elStylePts.textContent = fmtInt(getStyleTotal());
    var html = '';
    DF.STAGES.forEach(function (st, i) {
      var best = getBest(st.id), stars = getStars(st.id);
      var s3 = starSvg(stars >= 1) + starSvg(stars >= 2) + starSvg(stars >= 3);
      html += '<div class="row' + (i === G.stageIdx ? ' sel' : '') + '" data-i="' + i + '">' +
        '<div class="tile">' + ICONS[st.theme] + '</div>' +
        '<div class="txt"><div class="nm"><i>' + st.id + '</i>' + st.name + '</div>' +
        '<div class="best">Best <b>' + (best ? fmtTime(best) : '--:--.--') + '</b></div></div>' +
        '<div class="stars">' + s3 + '</div></div>';
    });
    elStageList.innerHTML = html;
    Array.prototype.forEach.call(elStageList.querySelectorAll('.row'), function (row) {
      row.addEventListener('click', function () {
        G.stageIdx = parseInt(row.getAttribute('data-i'), 10);
        Sound.ui();
        Array.prototype.forEach.call(elStageList.querySelectorAll('.row'), function (r) { r.classList.remove('sel'); });
        row.classList.add('sel');
      });
    });
  }

  /* ---------------- skin modal ---------------- */
  function renderSkins() {
    var cur = getSkinKey();
    var html = '';
    DF.SKINS.forEach(function (sk) {
      var c1 = '#' + new THREE.Color(sk.body).getHexString();
      var c2 = '#' + new THREE.Color(sk.accent).getHexString();
      html += '<button class="sk' + (sk.key === cur ? ' sel' : '') + '" data-k="' + sk.key + '">' +
        '<span class="sw" style="background:linear-gradient(135deg,' + c1 + ' 0 55%,' + c2 + ' 55% 100%)"></span>' +
        '<span><span class="nm">' + sk.name + '</span><span class="dc">' + sk.desc + '</span></span></button>';
    });
    $('skinList').innerHTML = html;
    Array.prototype.forEach.call($('skinList').querySelectorAll('.sk'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-k');
        lsSet(K.skin, k);
        setMenuSkin(k);
        Sound.ui();
        renderSkins();
      });
    });
  }

  /* ---------------- run lifecycle ---------------- */
  function clearCourse() {
    if (G.course) {
      playScene.remove(G.course.group);
      G.course.dispose();
      G.course = null;
    }
    if (G.missile) { playScene.remove(G.missile.group); G.missile = null; }
    if (G.trail) { playScene.remove(G.trail.object); G.trail = null; }
    if (G.boom) { playScene.remove(G.boom.object); playScene.remove(G.boom.flash); playScene.remove(G.boom.light); G.boom = null; }
    if (G.ghost) { playScene.remove(G.ghost); G.ghost = null; }
  }

  function buildGhost(gd) {
    if (!gd) return null;
    var ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.26, depthWrite: false });
    var gg = new THREE.Group();
    var gb = new THREE.Mesh(new THREE.ConeGeometry(1.0, 5.2, 12), ghostMat);
    gb.rotation.x = -Math.PI / 2;
    gb.position.z = -0.4;
    gg.add(gb);
    var gb2 = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.4, 12), ghostMat);
    gb2.rotation.x = Math.PI / 2;
    gb2.position.z = 2.8;
    gg.add(gb2);
    gg.visible = false;
    return gg;
  }

  function startStage(idx) {
    if (!renderer && !init3D()) {
      no3DNotice();
      return;
    }
    idx = ((idx % DF.STAGES.length) + DF.STAGES.length) % DF.STAGES.length;
    G.stageIdx = idx;
    var st = DF.STAGES[idx];
    var sameStage = !!(G.course && G.stage && G.stage.id === st.id);
    G.stage = st;
    hidePanels();
    elPlay.classList.remove('hidehud');

    var th = DF.THEMES[st.theme];
    playScene.fog = new THREE.FogExp2(th.fog, th.fogD);
    playScene.background = new THREE.Color(th.skyBot);

    /* the missile, trail and explosion are rebuilt; the course is reused on a retry so
       the restart is instant instead of rebuilding every mesh */
    if (G.missile) { playScene.remove(G.missile.group); G.missile = null; }
    if (G.trail) { playScene.remove(G.trail.object); G.trail = null; }
    if (G.boom) { playScene.remove(G.boom.object); playScene.remove(G.boom.flash); playScene.remove(G.boom.light); G.boom = null; }
    if (G.ghost) { playScene.remove(G.ghost); G.ghost = null; }

    if (sameStage) {
      G.course.obstacles.forEach(function (o) { if (o.type === 'cp' && o.mesh) o.mesh.visible = true; });
      G.course.target.group.scale.setScalar(1);
      G.course.target.group.visible = true;
    } else {
      clearCourse();
      G.course = DF.buildCourse(st);
      playScene.add(G.course.group);
    }

    /* missile */
    G.missile = DF.buildMissile(DF.skinByKey(getSkinKey()));
    playScene.add(G.missile.group);

    /* trail & explosion */
    G.trail = DF.Trail(190);
    playScene.add(G.trail.object);
    G.boom = DF.Explosion(230);
    playScene.add(G.boom.object);
    playScene.add(G.boom.flash);
    playScene.add(G.boom.light);

    /* ghost */
    var gd = null;
    try {
      var raw = lsGet(K.ghost(st.id), '');
      if (raw) gd = JSON.parse(raw);
      if (gd && !Array.isArray(gd)) gd = null;
      if (gd && gd.length < 8) gd = null;
    } catch (e) { gd = null; }
    G.ghostData = gd;
    G.ghost = buildGhost(gd);
    if (G.ghost) playScene.add(G.ghost);

    /* reset run values */
    G.s = 0; G.offX = 0; G.offY = 0; G.vx = 0; G.vy = 0;
    G.speed = st.base * 0.32;
    G.elapsed = 0; G.cp = 0; G.style = 0; G.obIdx = 0;
    G.timeScale = 1; G.fov = 66; G.rec = []; G.lastRec = 0;
    G.lastNear = -999; G.turnTimer = 0; G.turnCooldown = 0;
    G.reachedTarget = false;
    Object.keys(G.skills).forEach(function (k) { G.skills[k].left = 0; G.skills[k].cdLeft = 0; });

    /* camera */
    DF.frameInto(0, st.P, _pos, _fwd, _rt, _up);
    _mp.copy(_pos);
    playCam.position.copy(_mp).addScaledVector(_fwd, -12).add(_v1.set(0, 3.6, 0));
    playCam.lookAt(_mp.x + _fwd.x * 60, _mp.y + 2, _mp.z + _fwd.z * 60);
    playCam.fov = 66; playCam.updateProjectionMatrix();

    /* hud */
    elTimer.textContent = '00:00.00';
    elSpeed.textContent = '0';
    elCp.textContent = '0/3';
    elProg.style.width = '0%';
    elFloat.innerHTML = '';
    elTnav.classList.remove('on');
    elCountdown.classList.add('on');
    elCountdown.firstElementChild.textContent = '3';
    G.cdCount = 3;

    showScreen('play');
    state = 'countdown';
    Sound.init();
    Sound.resume();
  }

  /* ---------------- input ---------------- */
  function setJoyVisual(dx, dy) {
    var max = 46;
    var len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    elJoyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }

  function onPointerDown(e) {
    if (state !== 'run') return;
    if (input.active) return;
    if (e.target.closest && e.target.closest('button')) return;
    if (e.clientX > W * 0.52) return;
    input.dragId = e.pointerId;
    input.startX = e.clientX; input.startY = e.clientY;
    input.curX = e.clientX; input.curY = e.clientY;
    input.active = true;
    try { elPlay.setPointerCapture(e.pointerId); } catch (err) { }
  }
  function onPointerMove(e) {
    if (!input.active || e.pointerId !== input.dragId) return;
    input.curX = e.clientX; input.curY = e.clientY;
    var dx = input.curX - input.startX, dy = input.curY - input.startY;
    var dead = 7;
    var nx = 0, ny = 0;
    if (Math.abs(dx) > dead) nx = Math.sign(dx) * Math.min(1, (Math.abs(dx) - dead) / 44);
    if (Math.abs(dy) > dead) ny = Math.sign(dy) * Math.min(1, (Math.abs(dy) - dead) / 44);
    input.x = nx; input.y = -ny;
    setJoyVisual(dx, dy);
  }
  function onPointerUp(e) {
    if (e.pointerId !== input.dragId) return;
    input.active = false; input.dragId = null;
    input.x = 0; input.y = 0;
    setJoyVisual(0, 0);
  }
  /* #play is pointer-events:none so the HUD never blocks the 3D canvas, which also means a
     real drag lands on the canvas and never reaches #play. Listening on the document in the
     capture phase keeps the "drag anywhere on the left half" control working. */
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('pointermove', onPointerMove, true);
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', onPointerUp, true);

  window.addEventListener('keydown', function (e) {
    var k = e.key;
    keys[k.toLowerCase()] = true;
    if (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') e.preventDefault();
    if (state === 'run' || state === 'countdown') {
      if (k === ' ' || k === '1') useSkill('boost');
      if (k === '2') useSkill('slow');
      if (k === '3') useSkill('chute');
    }
    if (k === 'Escape' && state === 'run') pauseGame();
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  function kbInput() {
    var x = 0, y = 0;
    if (keys['arrowleft'] || keys['a']) x -= 1;
    if (keys['arrowright'] || keys['d']) x += 1;
    if (keys['arrowdown'] || keys['s']) y -= 1;
    if (keys['arrowup'] || keys['w']) y += 1;
    return { x: x, y: y };
  }

  /* double tap zoom guard */
  var lastTouchEnd = 0;
  document.addEventListener('touchend', function (e) {
    var now = Date.now();
    if (now - lastTouchEnd < 300) { e.preventDefault(); }
    lastTouchEnd = now;
  }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });

  /* ---------------- skills ---------------- */
  function useSkill(k) {
    if (state !== 'run') return;
    var s = G.skills[k];
    if (!s || s.cdLeft > 0) return;
    s.cdLeft = s.cd + s.dur;
    s.left = s.dur;
    if (k === 'boost') Sound.boost();
    if (k === 'slow') Sound.slow();
    if (k === 'chute') Sound.chute();
    skillEls[k].classList.add('on');
  }
  Object.keys(skillEls).forEach(function (k) {
    skillEls[k].addEventListener('pointerdown', function (e) {
      e.preventDefault();
      Sound.init(); Sound.resume();
      useSkill(k);
    });
  });

  /* ---------------- style + collisions ---------------- */
  function addStyle(n, text, cls) {
    G.style += n;
    if (text) floatText(text, cls);
  }
  function floatText(text, cls) {
    var d = document.createElement('div');
    d.className = 'fl ' + (cls || 'gold');
    d.textContent = text;
    d.style.top = (44 + Math.random() * 40) + 'px';
    elFloat.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1200);
  }

  function crash(cause) {
    if (state !== 'run') return;
    state = 'crash';
    G.crashCause = cause;
    Sound.crash();
    Sound.stopEngine();
    var rnd = Math.random;
    DF.frameInto(G.s, G.stage.P, _pos, _fwd, _rt, _up);
    var p = _pos.clone().addScaledVector(_rt, G.offX).addScaledVector(_up, G.offY);
    G.boomPos = p.clone();
    G.boom.burst(p, rnd, 1.1);
    G.trail.reset();
    if (G.missile) G.missile.group.visible = false;
    elCrash.querySelector('#crashCause').textContent = cause;
    elCrash.querySelector('#crashStageTag').textContent = 'STAGE ' + G.stage.id + ' · ' + G.stage.name;
    elCrash.querySelector('#crashTime').textContent = fmtTime(G.elapsed);
    elCrash.querySelector('#crashStyle').innerHTML = fmtInt(G.style) + ' <small>PTS</small>';
    setTimeout(function () {
      if (state === 'crash') showPanel(elCrash);
    }, 780);
  }

  function clearStage() {
    if (state !== 'run') return;
    state = 'clear';
    Sound.clear();
    Sound.stopEngine();
    G.boomPos = G.course.target.group.position.clone();
    G.boom.burst(G.boomPos.clone(), Math.random, 1.6);
    if (G.missile) G.missile.group.visible = false;

    var st = G.stage, t = G.elapsed;
    var prevBest = getBest(st.id);
    var isBest = (!prevBest) || t < prevBest - 0.005;
    var stars = starsFor(st, t);

    if (isBest) {
      lsSet(K.best(st.id), t.toFixed(2));
      var compact = G.rec.map(function (r) { return [Math.round(r[0] * 100) / 100, Math.round(r[1] * 10) / 10, Math.round(r[2] * 100) / 100, Math.round(r[3] * 100) / 100]; });
      try { lsSet(K.ghost(st.id), JSON.stringify(compact)); } catch (e) { }
    }
    var prevStars = getStars(st.id);
    if (stars > prevStars) lsSet(K.stars(st.id), String(stars));
    setStyleTotal(getStyleTotal() + G.style);

    var rank = t <= st.stars[0] ? 'S' : t <= st.stars[1] ? 'A' : t <= st.stars[2] ? 'B' : 'C';
    $('resStageTag').textContent = 'STAGE ' + st.id + ' CLEAR';
    $('resTime').textContent = fmtTime(t);
    $('resBest').classList.toggle('on', isBest);
    $('resStyle').innerHTML = '+' + fmtInt(G.style) + ' <small>PTS</small>';
    $('resCp').textContent = G.cp + '/3';
    var rk = $('resRank');
    rk.className = 'rank' + (rank === 'S' ? ' s' : rank === 'C' ? ' c' : '');
    rk.querySelector('b').textContent = rank;
    $('btnNext').textContent = (G.stageIdx < DF.STAGES.length - 1) ? 'NEXT STAGE ›' : 'STAGE SELECT';
    setTimeout(function () { if (state === 'clear') showPanel(elResult); }, 620);
  }

  function starsFor(st, t) {
    if (t <= st.stars[0]) return 3;
    if (t <= st.stars[1]) return 2;
    if (t <= st.stars[2]) return 1;
    return 1; /* a clear always earns at least one star */
  }

  /* ---------------- per-frame update ---------------- */
  function updatePlay(dtReal, realDt) {
    var st = G.stage;
    if (!st || !G.course) return;
    if (realDt === undefined) realDt = dtReal;

    /* countdown (real time, so a slow device does not stretch it) */
    if (state === 'countdown') {
      G.cdCount -= realDt;
      var n = Math.ceil(G.cdCount);
      var label = n >= 3 ? '3' : n === 2 ? '2' : n === 1 ? '1' : 'GO!';
      if (elCountdown.firstElementChild.textContent !== label) {
        elCountdown.firstElementChild.textContent = label;
        elCountdown.firstElementChild.style.animation = 'none';
        void elCountdown.firstElementChild.offsetWidth;
        elCountdown.firstElementChild.style.animation = '';
        if (n > 0) Sound.tone(520, 0.12, 'square', 0.09);
      }
      if (G.cdCount <= 0) {
        state = 'run';
        elCountdown.classList.remove('on');
        Sound.startEngine();
      }
    }

    /* skill timers */
    Object.keys(G.skills).forEach(function (k) {
      var s = G.skills[k];
      if (s.left > 0) {
        s.left -= dtReal;
        if (s.left <= 0) { s.left = 0; skillEls[k].classList.remove('on'); }
      }
      if (s.cdLeft > 0) {
        s.cdLeft = Math.max(0, s.cdLeft - dtReal);
        if (s.cdLeft === 0) skillEls[k].classList.remove('cooling');
      }
      var p = s.cdLeft > 0 ? (s.cdLeft / (s.cd + s.dur)) : 0;
      skillEls[k].style.setProperty('--p', (p * 360).toFixed(1) + 'deg');
      skillEls[k].classList.toggle('cooling', s.cdLeft > 0 && s.left <= 0);
    });

    var running = state === 'run';
    var slowOn = G.skills.slow.left > 0 && running;
    G.timeScale += ((slowOn ? 0.42 : 1) - G.timeScale) * Math.min(1, dtReal * 9);
    var dt = dtReal * G.timeScale;

    /* speed */
    var boostOn = G.skills.boost.left > 0 && running;
    var chuteOn = G.skills.chute.left > 0 && running;
    var targetSpeed = st.base * (boostOn ? 1.62 : chuteOn ? 0.46 : 1.0);
    if (!running) targetSpeed = state === 'countdown' ? st.base * 0.32 : 0;
    var accel = boostOn ? 130 : chuteOn ? -230 : 55;
    if (G.speed < targetSpeed) G.speed = Math.min(targetSpeed, G.speed + Math.max(accel, 40) * dt);
    else G.speed = Math.max(targetSpeed, G.speed + Math.min(accel, -110) * dt);

    /* steering */
    var kb = kbInput();
    var ix = input.active ? input.x : kb.x;
    var iy = input.active ? input.y : kb.y;
    var steerX = 34, steerY = 30;
    var targVx = ix * steerX, targVy = iy * steerY;
    var resp = 1 - Math.exp(-dtReal * 11);
    G.vx += (targVx - G.vx) * resp;
    G.vy += (targVy - G.vy) * resp;

    if (running) {
      G.elapsed += dtReal;
      var prevS = G.s;
      G.s += G.speed * dt;
      G.offX += G.vx * dt;
      G.offY += G.vy * dt;

      /* walls */
      if (Math.abs(G.offX) > st.halfW - 0.9) { crash('CANYON WALL'); }
      else if (Math.abs(G.offY) > st.halfH - 0.9) { crash('CANYON WALL'); }

      /* obstacles crossed */
      if (state === 'run') {
        var obs = G.course.obstacles;
        while (G.obIdx < obs.length && obs[G.obIdx].s < prevS) G.obIdx++;
        for (var i = G.obIdx; i < obs.length; i++) {
          var ob = obs[i];
          if (ob.s > G.s) break;
          G.obIdx = i + 1;
          var dx = G.offX - ob.ox, dy = G.offY - ob.oy;
          if (ob.type === 'ring') {
            var d = Math.hypot(dx, dy);
            if (d > ob.R - 1.2) { crash('RING IMPACT'); break; }
            if (d > ob.R - 6.5) {
              addStyle(120, 'NEAR MISS!', 'gold');
              Sound.near();
            }
          } else if (ob.type === 'cp') {
            var d2 = Math.hypot(dx, dy);
            if (d2 < ob.R - 2.5) {
              G.cp++;
              addStyle(150, 'CHECKPOINT ' + G.cp + '/3', 'cyan');
              Sound.cp();
              if (ob.mesh) ob.mesh.visible = false;
              if (G.cp === 3) addStyle(400, 'ALL CHECKPOINTS +400', 'cyan');
            }
          } else {
            if (Math.abs(dx) < ob.w / 2 + 0.9 && Math.abs(dy) < ob.h / 2 + 0.9) { crash('PILLAR HIT'); break; }
            var edgeX = Math.abs(dx) - ob.w / 2, edgeY = Math.abs(dy) - ob.h / 2;
            var edge = Math.max(edgeX, edgeY);
            if (edge > 0 && edge < 3.4 && G.elapsed - G.lastNear > 0.7) {
              G.lastNear = G.elapsed;
              addStyle(90, 'CLOSE CALL!', 'gold');
              Sound.near();
            }
          }
        }
      }

      /* hard turn style */
      G.turnCooldown -= dtReal;
      if (Math.abs(G.vx) > 26 && G.turnCooldown <= 0) {
        G.turnTimer += dtReal;
        if (G.turnTimer > 0.55) {
          G.turnTimer = 0; G.turnCooldown = 3.5;
          addStyle(70, 'SHARP TURN +70', 'pink');
        }
      } else { G.turnTimer = Math.max(0, G.turnTimer - dtReal * 2); }

      /* target */
      if (G.s >= st.len) {
        if (Math.abs(G.offX) <= 14 && Math.abs(G.offY) <= 14) {
          G.s = st.len;
          clearStage();
        } else {
          crash('TARGET MISSED');
        }
      }

      /* ghost recording */
      if (state === 'run' && G.elapsed - G.lastRec > 0.08 && G.rec.length < 2200) {
        G.lastRec = G.elapsed;
        G.rec.push([G.elapsed, G.s, G.offX, G.offY]);
      }
    }

    /* world position */
    DF.frameInto(G.s, st.P, _pos, _fwd, _rt, _up);
    _mp.copy(_pos).addScaledVector(_rt, G.offX).addScaledVector(_up, G.offY);

    if (G.missile && G.missile.group.visible) {
      G.missile.group.position.copy(_mp);
      var heading = _v1.copy(_fwd).addScaledVector(_rt, G.vx * 0.012).addScaledVector(_up, G.vy * 0.010).normalize();
      orientTo(G.missile.group, heading, -G.vx * 0.004);
      /* flame flicker */
      var fscale = 0.72 + Math.sin(G.elapsed * 40) * 0.07 + (boostOn ? 0.36 : 0) + (chuteOn ? -0.22 : 0);
      G.missile.flame.scale.set(1, 1, Math.max(0.35, fscale));
      G.missile.inner.scale.set(1, 1, Math.max(0.3, fscale * 0.8));
      G.missile.glow.intensity = 1.2 + (boostOn ? 2.2 : 0) + Math.sin(G.elapsed * 30) * 0.2;
    }

    /* trail */
    if (G.trail) {
      var emitCount = running ? (boostOn ? 5 : 3) : (state === 'countdown' ? 1 : 0);
      for (var e2 = 0; e2 < emitCount; e2++) {
        var nozzle = _v2.copy(_mp).addScaledVector(_fwd, -4.6);
        G.trail.emit(nozzle, _fwd, Math.random, boostOn ? 1.25 : 1);
      }
      G.trail.update(dtReal);
    }
    if (G.boom) G.boom.update(dtReal);

    /* ghost playback */
    if (G.ghost && G.ghostData) {
      var arr = G.ghostData;
      var tt = G.elapsed;
      if (tt <= arr[arr.length - 1][0] + 0.2) {
        var lo = 0, hi = arr.length - 1;
        while (lo < hi - 1) {
          var mid = (lo + hi) >> 1;
          if (arr[mid][0] <= tt) lo = mid; else hi = mid;
        }
        var a = arr[lo], b = arr[Math.min(lo + 1, arr.length - 1)];
        var span = Math.max(0.001, b[0] - a[0]);
        var f2 = Math.min(1, Math.max(0, (tt - a[0]) / span));
        var gs = a[1] + (b[1] - a[1]) * f2;
        var gx = a[2] + (b[2] - a[2]) * f2;
        var gy = a[3] + (b[3] - a[3]) * f2;
        DF.frameInto(gs, st.P, _pos, _fwd, _rt, _up);
        G.ghost.position.copy(_pos).addScaledVector(_rt, gx).addScaledVector(_up, gy);
        orientTo(G.ghost, _fwd, 0);
        G.ghost.visible = true;
      } else {
        G.ghost.visible = false;
      }
    }

    /* camera */
    var camDist = 14.2 + (boostOn ? 2.0 : 0);
    var camHeight = 4.5;
    if (state === 'crash' || state === 'clear') {
      /* kill cam: pull back and look at the explosion */
      var bp = G.boomPos || _mp;
      _camPos.copy(bp).addScaledVector(_fwd, -26).addScaledVector(_v3.set(0, 1, 0), 9);
      playCam.position.lerp(_camPos, 1 - Math.exp(-dtReal * 2.2));
      _look.copy(bp);
      playCam.lookAt(_look);
    } else {
      _camPos.copy(_mp).addScaledVector(_fwd, -camDist).addScaledVector(_v3.set(0, 1, 0), camHeight);
      var k = 1 - Math.exp(-dtReal * 9);
      playCam.position.lerp(_camPos, k);
      _look.copy(_mp).addScaledVector(_fwd, 62).addScaledVector(_v3.set(0, 1, 0), 1.2);
      playCam.lookAt(_look);
    }

    var fovTarget = boostOn ? 80 : chuteOn ? 60 : (slowOn ? 60 : 66);
    G.fov += (fovTarget - G.fov) * Math.min(1, dtReal * 5);
    if (Math.abs(playCam.fov - G.fov) > 0.01) { playCam.fov = G.fov; playCam.updateProjectionMatrix(); }
    playFill.position.copy(playCam.position).add(_v3.set(0, 26, 0));
    playFillTarget.position.copy(_mp);

    /* sky follows camera */
    if (G.course.sky) G.course.sky.position.copy(playCam.position);

    /* hud */
    elTimer.textContent = fmtTime(G.elapsed);
    elSpeed.textContent = String(Math.round(G.speed * 3.6));
    elCp.textContent = G.cp + '/3';
    elProg.style.width = Math.min(100, (G.s / st.len) * 100) + '%';
    if (running) Sound.engineTo(G.speed, boostOn);

    /* target direction indicator */
    updateTargetNav();

    /* target pulse */
    var tg = G.course.target.group;
    var pulse = 1 + Math.sin(G.elapsed * 4) * 0.035;
    tg.scale.setScalar(pulse);
    G.course.target.ring1.rotation.z += dtReal * 0.6;

    /* obstacle ring spin for neon */
    if (st.theme === 'neon') {
      for (var q = 0; q < G.course.obstacles.length; q++) {
        var o2 = G.course.obstacles[q];
        if (o2.mesh && o2.type === 'ring') o2.mesh.rotation.z += dtReal * 0.5;
      }
    }
  }

  function updateTargetNav() {
    if (!G.course || (state !== 'run' && state !== 'countdown')) { elTnav.classList.remove('on'); return; }
    var dist = G.stage.len - G.s;
    if (dist > 520) { elTnav.classList.remove('on'); return; }
    G.course.target.group.getWorldPosition(_v1);
    var ndc = _v1.clone().project(playCam);
    var behind = ndc.z > 1;
    var cx = ndc.x, cy = ndc.y;
    if (behind) { cx = -cx; cy = -cy; }
    if (!behind && Math.abs(cx) < 0.88 && Math.abs(cy) < 0.80) { elTnav.classList.remove('on'); return; }
    elTnav.classList.add('on');
    var len = Math.hypot(cx, cy) || 1;
    var px = cx / len * 0.82, py = cy / len * 0.80;
    var sx = (px * 0.5 + 0.5) * W, sy = (-py * 0.5 + 0.5) * H;
    elTnav.style.left = Math.max(18, Math.min(W - 52, sx - 17)) + 'px';
    elTnav.style.top = Math.max(80, Math.min(H - 160, sy - 17)) + 'px';
    var deg = Math.atan2(px, py) * 180 / Math.PI;
    elTnav.querySelector('i').style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
  }

  /* ---------------- hangar animation ---------------- */
  var hangarT = 0;
  function updateHangar(dt) {
    hangarT += dt;
    if (hangar.missile) {
      var g = hangar.missile.group;
      g.position.y = 14.0 + Math.sin(hangarT * 0.9) * 0.06;
      g.rotation.y = -Math.PI / 2 + Math.sin(hangarT * 0.28) * 0.09;
      g.rotation.z = 0.03 + Math.sin(hangarT * 0.6) * 0.02;
      var fl = 0.9 + Math.sin(hangarT * 26) * 0.1;
      if (hangar.missile.flame.visible) hangar.missile.flame.scale.set(1, 1, fl);
      if (hangar.missile.inner.visible) hangar.missile.inner.scale.set(1, 1, fl * 0.8);
    }
    menuCam.position.x = 7.8 + Math.sin(hangarT * 0.14) * 1.3;
    menuCam.position.y = 7.4 + Math.sin(hangarT * 0.19) * 0.22;
    menuCam.lookAt(0, 8.6, -3);
  }

  /* ---------------- main loop ---------------- */
  var lastT = 0, looping = true, frameNo = 0;
  function tick(now) {
    if (!looping) return;
    requestAnimationFrame(tick);
    if (!lastT) lastT = now;
    var real = Math.max(0, (now - lastT) / 1000);
    var dt = Math.min(0.1, real);
    lastT = now;
    try {
      frameNo++;
      /* a mini-app webview can lay out after load without firing resize */
      if ((frameNo % 20) === 0) {
        var s = viewSize();
        if (s.w !== W || s.h !== H) applySize();
      }
      if (state === 'menu') {
        updateHangar(Math.min(0.05, dt));
        if (renderer) renderer.render(menuScene, menuCam);
      } else if (state === 'paused') {
        if (renderer) renderer.render(playScene, playCam);
      } else {
        updatePlay(dt, Math.min(0.5, real));
        if (renderer) renderer.render(playScene, playCam);
      }
    } catch (e) {
      /* one bad frame must not spam a silent black screen */
      looping = false;
      report('loop', (e && e.message) || String(e));
    }
  }

  /* ---------------- pause ---------------- */
  function pauseGame() {
    if (state !== 'run') return;
    state = 'paused';
    elPause.classList.add('on');
    Sound.stopEngine();
  }
  function resumeGame() {
    if (state !== 'paused') return;
    state = 'run';
    elPause.classList.remove('on');
    lastT = 0;
    Sound.startEngine();
  }
  $('btnResume').addEventListener('click', function (e) { e.stopPropagation(); resumeGame(); });
  elPause.addEventListener('click', resumeGame);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && (state === 'run')) pauseGame();
  });

  /* ---------------- ui wiring ---------------- */
  $('btnPlay').addEventListener('click', function () {
    Sound.init(); Sound.resume(); Sound.ui();
    startStage(G.stageIdx);
  });
  $('btnSkin').addEventListener('click', function () {
    Sound.init(); Sound.ui();
    renderSkins();
    $('skinModal').classList.add('on');
  });
  $('btnSkinClose').addEventListener('click', function () {
    Sound.ui();
    $('skinModal').classList.remove('on');
    renderMenu();
  });
  $('btnHelp').addEventListener('click', function () {
    Sound.init(); Sound.ui();
    $('helpModal').classList.add('on');
  });
  $('btnHelpClose').addEventListener('click', function () {
    Sound.ui();
    $('helpModal').classList.remove('on');
  });
  $('btnSound').addEventListener('click', function () {
    Sound.init(); Sound.resume();
    Sound.setMuted(!Sound.muted);
    updateSoundIcon();
    if (!Sound.muted) Sound.ui();
  });
  function updateSoundIcon() {
    $('icoSound').innerHTML = Sound.muted
      ? '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/>'
      : '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 8.5a5 5 0 010 7"/><path d="M19.5 6a8.5 8.5 0 010 12"/>';
  }
  updateSoundIcon();

  $('btnExit').addEventListener('click', function () {
    if (state === 'run' || state === 'countdown' || state === 'paused') {
      Sound.stopEngine();
      btnToMenu();
    }
  });
  function btnToMenu() {
    hidePanels();
    state = 'menu';
    elPause.classList.remove('on');
    clearCourse();
    showScreen('menu');
    renderMenu();
    Sound.stopEngine();
  }
  $('btnRetry').addEventListener('click', function () { Sound.ui(); startStage(G.stageIdx); });
  $('btnNext').addEventListener('click', function () {
    Sound.ui();
    if (G.stageIdx < DF.STAGES.length - 1) startStage(G.stageIdx + 1);
    else btnToMenu();
  });
  $('btnToSelect').addEventListener('click', function () { Sound.ui(); btnToMenu(); });
  $('btnCrashRetry').addEventListener('click', function () { Sound.ui(); startStage(G.stageIdx); });
  $('btnCrashSelect').addEventListener('click', function () { Sound.ui(); btnToMenu(); });

  /* ---------------- boot ---------------- */
  /* 1) menu first: pure DOM, must be on screen even if WebGL never starts */
  try {
    resize();
    renderMenu();
    renderSkins();
    showScreen('menu');
  } catch (e) {
    report('ui', (e && e.message) || String(e));
  }
  /* 2) then the 3D layer; a failure leaves the menu above untouched */
  try { init3D(); } catch (e) { report('3d', (e && e.message) || String(e)); }
  /* a webview that was still hidden or laying out when the page loaded can refuse the
     context; try again as it becomes visible / as the player touches it */
  var retries = [400, 1200, 3000];
  retries.forEach(function (ms) {
    setTimeout(function () {
      if (!renderer) { try { init3D(); } catch (e) { } }
    }, ms);
  });
  document.addEventListener('pointerdown', function () {
    if (!renderer) { try { init3D(); } catch (e) { } }
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (!renderer && !document.hidden) { try { init3D(); } catch (e) { } }
  });
  try { Sound.init(); } catch (e) { }
  requestAnimationFrame(tick);

  /* read-only debug state for automated testing / support */
  window.DUMBFIRE = {
    get state() { return state; },
    get stageIdx() { return G.stageIdx; },
    snapshot: function () {
      var ahead = [];
      if (G.course) {
        for (var i = G.obIdx; i < Math.min(G.course.obstacles.length, G.obIdx + 4); i++) {
          var o = G.course.obstacles[i];
          ahead.push({ type: o.type, s: o.s, ox: o.ox, oy: o.oy, r: o.R || 0, w: o.w || 0, h: o.h || 0 });
        }
      }
      return {
        state: state, stageIdx: G.stageIdx,
        stage: G.stage ? G.stage.id : null,
        crashCause: G.crashCause || null,
        s: G.s, len: G.stage ? G.stage.len : 0,
        offX: G.offX, offY: G.offY, vx: G.vx, vy: G.vy,
        speed: G.speed, elapsed: G.elapsed, style: G.style, cp: G.cp,
        timeScale: G.timeScale,
        halfW: G.stage ? G.stage.halfW : 0, halfH: G.stage ? G.stage.halfH : 0,
        ahead: ahead,
        ghost: !!G.ghost,
        skills: {
          boost: { left: G.skills.boost.left, cdLeft: G.skills.boost.cdLeft },
          slow: { left: G.skills.slow.left, cdLeft: G.skills.slow.cdLeft },
          chute: { left: G.skills.chute.left, cdLeft: G.skills.chute.cdLeft }
        }
      };
    }
  };
})();
