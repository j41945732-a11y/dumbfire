/* ============================================================================
   DUMBFIRE — game: open-world courses, flight, grapple, style scoring,
   skin editor, HUD, ghost replay.  Written from scratch (v2).
   ========================================================================== */
(function () {
  'use strict';
  var DF = window.DF;
  var V3 = THREE.Vector3;

  /* ------------------------------------------------------------- storage -- */
  var PREFIX = 'dumbfire_v2_';
  function sget(k, def) {
    try { var v = localStorage.getItem(PREFIX + k); return v == null ? def : JSON.parse(v); }
    catch (e) { return def; }
  }
  function sset(k, v) {
    try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) { }
  }

  /* --------------------------------------------------------------- DOM ---- */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('c');
  var el = {
    hud: $('hud'), controls: $('controls'), timer: $('timer'), style: $('styleScore'),
    timeLeft: $('timeLeft'), speed: $('speed'), boostFill: $('boostFill'), boostBar: $('boostBar'),
    popups: $('popups'), menu: $('menu'), skin: $('skin'), results: $('results'),
    courseList: $('courseList'), toast: $('toast'), resTitle: $('resTitle'), resTime: $('resTime'),
    resStyle: $('resStyle'), resBest: $('resBest'), resNote: $('resNote'),
    tgtInfo: $('tgtInfo'), tgtArrow: $('tgtArrow')
  };

  /* ------------------------------------------------------------ renderer -- */
  var renderer, scene, camera, post;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    $('no3d').classList.add('on');
    return;
  }
  try { if (THREE.ColorManagement) THREE.ColorManagement.enabled = false; } catch (e) { }
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x0b1116, 1);
  renderer.autoClear = true;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(74, 0.46, 1.0, 2200);
  scene.add(new THREE.AmbientLight(0xffffff, 1.0));
  var sun = new THREE.DirectionalLight(0xfff3dd, 0.24);
  sun.position.set(120, 260, 90);
  scene.add(sun);
  var fill = new THREE.DirectionalLight(0x9fd0ff, 0.12);
  fill.position.set(-160, 80, -140);
  scene.add(fill);

  var skyMesh = null;
  var viewW = 390, viewH = 844;

  function resize() {
    var W = Math.max(240, window.innerWidth || 390);
    var H = Math.max(320, window.innerHeight || 844);
    viewW = W; viewH = H;
    var rw = Math.round(Math.max(210, Math.min(430, W * 0.60)));
    var rh = Math.round(rw * H / W);
    renderer.setSize(rw, rh, false);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    if (!post) post = new DF.Post(renderer, rw, rh);
    else post.setSize(rw, rh);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  /* ---------------------------------------------------------------- audio -- */
  var sfx = new DF.Sfx();
  var soundOn = sget('sound', true);
  sfx.enabled = soundOn;

  /* --------------------------------------------------------------- course -- */
  var rIdx = 0;
  function ringAt(w, p, dir, r, finish) {
    return DF.addRing(w, new V3(p[0], p[1], p[2]), new V3(dir[0], dir[1], dir[2]).normalize(), r, finish);
  }

  /* Bullseye target on a pylon: fly into it and the run is cleared. */
  function makeTarget(w, x, y, z, faceDir, scale) {
    scale = scale || 1;
    var g = new THREE.Group();
    var texs = DF.ringTextures();
    var disc = new THREE.Mesh(
      new THREE.CircleGeometry(7.4 * scale, 24),
      new THREE.MeshBasicMaterial({ map: texs.finish, transparent: true, side: THREE.DoubleSide, depthWrite: false })
    );
    g.add(disc);
    var back = new THREE.Mesh(
      new THREE.CircleGeometry(7.4 * scale, 24),
      new THREE.MeshBasicMaterial({ color: 0xd3231c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
    );
    back.position.z = -0.2; back.rotation.y = Math.PI;
    g.add(back);
    /* frame */
    var frame = new THREE.Mesh(new THREE.TorusGeometry(7.6 * scale, 0.42, 4, 18),
      new THREE.MeshBasicMaterial({ color: 0xe8261c }));
    g.add(frame);
    /* blinking dot above */
    var dot = new THREE.Mesh(new THREE.SphereGeometry(1.5 * scale, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    dot.position.y = 11 * scale;
    g.add(dot);
    g.position.set(x, y, z);
    if (faceDir) g.lookAt(x + faceDir[0], y, z + faceDir[2]);
    w.group.add(g);

    /* beacon of light so the target is findable from anywhere */
    var beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 1.4, 260, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })
    );
    beacon.position.set(x, y + 130, z);
    w.group.add(beacon);

    var t = { pos: new V3(x, y, z), radius: 8.2 * scale, mesh: g, dot: dot, hit: false };
    w.targets.push(t);
    return t;
  }

  /* ---------------------------------------------------- open map builders -- */

  /* Big construction yard: cranes, warehouses, containers, towers. */
  function buildCraneYard(w) {
    var ground = DF.flatGround(w, 1700, DF.TEX.concrete(), 0x8b8d88, 0);
    ground.position.y = 0;
    var r = DF.mulberry32(1201);
    /* warehouses */
    var sheds = [
      [-150, -170, 90, 14, 46], [140, -120, 70, 12, 40], [-40, 180, 110, 16, 50],
      [190, 170, 60, 11, 44], [-230, 60, 54, 12, 38], [40, 330, 120, 15, 52],
      [-90, -40, 64, 13, 38], [150, 20, 76, 12, 34], [-210, 230, 70, 14, 40],
      [250, -30, 58, 16, 42], [-20, 120, 66, 10, 30]
    ];
    sheds.forEach(function (s) {
      w.box({ w: s[2], h: s[3], d: s[4], x: s[0], y: s[3] / 2, z: s[1], tex: DF.TEX.concrete(), rx: s[2] / 16, ry: s[3] / 16, tint: 0xc9c9c2 });
      w.box({ w: s[2] + 2, h: 1.2, d: s[4] + 2, x: s[0], y: s[3] + 0.6, z: s[1], color: 0x6f7576, collide: false });
    });
    /* containers, stacked two high */
    for (var i = 0; i < 52; i++) {
      var cx = -240 + r() * 480, cz = -300 + r() * 560;
      if (Math.abs(cx) < 40 && Math.abs(cz) < 40) continue;
      var tint = [0xb2452f, 0x2f5f8a, 0x9d7a24, 0x3f7048, 0x8f3a52][(r() * 5) | 0];
      var rotY = r() > 0.5 ? 0 : Math.PI / 2;
      w.box({ w: 12, h: 3.1, d: 3.2, x: cx, y: 1.55, z: cz, tex: DF.TEX.container('#b2452f'), tint: tint, rx: 1.4, ry: 1, rotY: rotY });
      if (r() > 0.55) w.box({ w: 12, h: 3.1, d: 3.2, x: cx, y: 4.65, z: cz, tex: DF.TEX.container('#b2452f'), tint: [0x3f7048, 0x2f5f8a][(r() * 2) | 0], rx: 1.4, ry: 1, rotY: rotY, collide: false });
    }
    /* tower cranes */
    w.crane(120, -210, 58, 62, -0.6);
    w.crane(-170, -40, 72, 70, 2.5);
    w.crane(60, 120, 66, 58, 0.35);
    w.crane(230, 60, 50, 54, 3.4);
    /* concrete towers */
    var towers = [[-70, -280, 26, 44], [230, -260, 22, 34], [-260, -190, 24, 52], [10, -60, 18, 30], [-120, 250, 26, 58], [250, 250, 22, 40],
      [60, -220, 20, 38], [-240, -300, 22, 46], [170, 300, 24, 36], [-300, 170, 20, 30]];
    towers.forEach(function (t) {
      w.box({ w: t[2], h: t[3], d: t[2], x: t[0], y: t[3] / 2, z: t[1], tex: DF.TEX.concrete(), rx: t[2] / 12, ry: t[3] / 12, tint: 0xb9bab5 });
      w.box({ w: t[2] + 3, h: 1.4, d: t[2] + 3, x: t[0], y: t[3] + 0.7, z: t[1], tex: DF.TEX.roof(), rx: 3, ry: 3, collide: false });
    });
    /* optional rings scattered over the yard */
    ringAt(w, [0, 64, -90], [0.5, -0.1, 1], 7);
    ringAt(w, [-140, 30, 20], [1, 0.2, 0.4], 7);
    ringAt(w, [150, 78, 90], [-0.6, 0.1, 0.8], 7);
    ringAt(w, [30, 22, 150], [0.2, 0.1, 1], 7);
    ringAt(w, [-60, 96, 250], [0, 0.2, 1], 7);
    makeTarget(w, 40, 74, 330, [0, 0, -1], 1.15);
    w.start.pos.set(0, 58, -300);
    addSkyline(w, 1201, 26, 720, 0x9aa5a2, 0x8b9694);
    w.start.dir.set(0, 0, 1);
  }

  /* Downtown: many tall towers, wide open streets and gaps. */
  function buildGlassCanyon(w) {
    var ground = DF.flatGround(w, 1800, DF.TEX.roof(), 0x8d9294, 0);
    ground.position.y = 0;
    var r = DF.mulberry32(3302);
    var cols = 6, rows = 8;
    var xs = [-260, -160, -60, 60, 160, 260];
    for (var i = 0; i < cols; i++) {
      for (var j = 0; j < rows; j++) {
        if (r() < 0.20) continue;
        var x = xs[i] + (r() - 0.5) * 22;
        var z = -360 + j * 105 + (r() - 0.5) * 26;
        var hgt = 46 + r() * 108;
        var wid = 34 + r() * 30;
        var style = r();
        if (style > 0.62) {
          w.box({ w: wid, h: hgt, d: wid, x: x, y: hgt / 2, z: z, tex: DF.TEX.office(i * 7 + j), rx: wid / 9, ry: hgt / 9 });
        } else if (style > 0.28) {
          w.box({ w: wid, h: hgt, d: wid, x: x, y: hgt / 2, z: z, tex: DF.TEX.glass(j * 5 + i), rx: wid / 10, ry: hgt / 10, tint: 0xe8f1f4 });
        } else {
          w.box({ w: wid, h: hgt, d: wid, x: x, y: hgt / 2, z: z, tex: DF.TEX.concrete(), rx: wid / 14, ry: hgt / 14, tint: 0xd6d8d3 });
        }
        w.box({ w: wid + 3, h: 1.6, d: wid + 3, x: x, y: hgt + 0.8, z: z, tex: DF.TEX.roof(), rx: 4, ry: 4, collide: false });
        if (r() > 0.72) {
          w.box({ w: 5, h: 4, d: 5, x: x + wid * 0.2, y: hgt + 3.2, z: z, color: 0x6d7275, collide: false });
        }
      }
    }
    /* a couple of sky bridges across the avenue */
    w.box({ w: 70, h: 3.4, d: 9, x: 0, y: 84, z: 40, tex: DF.TEX.concrete(), rx: 5, ry: 1, collide: true });
    w.box({ w: 60, h: 3.4, d: 9, x: 0, y: 116, z: 250, tex: DF.TEX.concrete(), rx: 5, ry: 1, collide: true });
    /* plaza marker */
    ringAt(w, [0, 52, -60], [0, 0.1, 1], 8);
    ringAt(w, [-120, 96, 20], [0.6, 0, 1], 8);
    ringAt(w, [150, 130, 120], [-0.5, 0.1, 1], 8);
    ringAt(w, [0, 30, 200], [0, 0, 1], 8);
    ringAt(w, [120, 70, 320], [-0.5, 0.2, 1], 8);
    makeTarget(w, 0, 96, 430, [0, 0, -1], 1.2);
    w.start.pos.set(0, 86, -360);
    addSkyline(w, 3302, 28, 700, 0xa8b0b2, 0x8f9a9c);
    w.start.dir.set(0, 0, 1);
  }

  /* Wide mountain valley with several brick arch viaducts. */
  function buildArchValley(w) {
    DF.valleyGround(w, { len: 1700, width: 620, height: 132, verge: 34, seed: 771 });
    var deckY = 44;
    /* three viaducts across the gorge at different ranges */
    var spans = [-140, 120, 380];
    spans.forEach(function (z, k) {
      var y = deckY + (k === 1 ? 10 : 0);
      w.box({ w: 330, h: 3.4, d: 26, x: 0, y: y, z: z, tex: DF.TEX.brick(), rx: 26, ry: 1 });
      /* piers */
      for (var px = -140; px <= 140; px += 56) {
        w.box({ w: 14, h: y + 16, d: 20, x: px, y: (y + 16) / 2 - 16, z: z, tex: DF.TEX.brick(), rx: 6, ry: 6 });
      }
      /* arch ribs (chunky, low-poly) */
      for (var a = 0; a < 5; a++) {
        var ax = -112 + a * 56;
        for (var s = 0; s < 14; s++) {
          var t = s / 13;
          var ang = Math.PI * t;
          var bx = ax + Math.cos(ang) * -28;
          var by = y - 3 - Math.sin(ang) * 26;
          w.box({ w: 10, h: 8, d: 22, x: bx, y: by, z: z, tex: DF.TEX.brick(), rx: 1, ry: 1, rot: [0, 0, ang], collide: false });
        }
      }
      /* parapet */
      w.box({ w: 330, h: 1.8, d: 1.2, x: 0, y: y + 2.5, z: z + 12, tex: DF.TEX.brick(), rx: 26, ry: 1, collide: false });
      w.box({ w: 330, h: 1.8, d: 1.2, x: 0, y: y + 2.5, z: z - 12, tex: DF.TEX.brick(), rx: 26, ry: 1, collide: false });
      w.anchor(0, y, z); w.anchor(-150, y, z); w.anchor(150, y, z);
    });
    /* rock spurs and pines to weave around */
    var r = DF.mulberry32(99);
    for (var i = 0; i < 16; i++) {
      var sx = (r() > 0.5 ? 1 : -1) * (70 + r() * 110);
      var sz = -420 + r() * 820;
      var sh = 18 + r() * 44;
      w.box({ w: 16 + r() * 20, h: sh, d: 16 + r() * 20, x: sx, y: sh / 2 - 6, z: sz, tex: DF.TEX.valley(), rx: 2, ry: 2, rotY: r() * 3, tint: 0xa8b0a0 });
    }
    ringAt(w, [0, 34, -190], [0, 0.1, 1], 8);
    ringAt(w, [0, 26, -60], [0, 0, 1], 8);
    ringAt(w, [40, 34, 120], [0.1, 0.2, 1], 8);
    ringAt(w, [-60, 22, 250], [0.2, 0, 1], 8);
    ringAt(w, [0, 58, 300], [0, 0.3, 1], 8);
    makeTarget(w, 0, 30, 500, [0, 0, -1], 1.2);
    w.start.pos.set(0, 56, -400);
    addSkyline(w, 771, 16, 760, 0x3a4a3c, 0x2c3a30);
    w.start.dir.set(0, 0, 1);
    w.groundY = function (x, z) {
      var ax = Math.abs(x);
      var t = Math.min(1, Math.max(0, (ax - 34) / (620 * 0.34)));
      var rise = Math.pow(t, 1.55) * 132;
      rise += (Math.sin(x * 0.012) * Math.cos(z * 0.009) + Math.sin(x * 0.031 + 1.7) * 0.45 * Math.cos(z * 0.02 - 0.6)) * (6 + t * 34);
      var bed = -4 - 3 * Math.cos(z * 0.004) - (1 - t) * 2;
      if (ax < 34) return bed - (1 - ax / 34) * 3.2;
      return bed + rise;
    };
  }

  /* Two mega pylons and a web of sky bridges. */
  function buildSkyBridge(w) {
    var ground = DF.flatGround(w, 2000, DF.TEX.concrete(), 0x848b8f, -10);
    ground.position.y = -10;
    var towers = [[-120, -40, 46, 230], [120, -40, 46, 210], [0, 240, 54, 170], [-180, 300, 40, 140], [190, 280, 40, 156]];
    towers.forEach(function (t, k) {
      w.box({ w: t[2], h: t[3], d: t[2], x: t[0], y: t[3] / 2 - 10, z: t[1], tex: DF.TEX.concrete(), rx: t[2] / 13, ry: t[3] / 13, tint: k > 1 ? 0xbfc2bd : 0xcdd0c9 });
      w.box({ w: t[2] + 4, h: 2, d: t[2] + 4, x: t[0], y: t[3] - 9, z: t[1], tex: DF.TEX.roof(), rx: 4, ry: 4, collide: false });
    });
    /* decks between the pylons */
    w.box({ w: 200, h: 3, d: 11, x: 0, y: 120, z: -40, tex: DF.TEX.roof(), rx: 12, ry: 1 });
    w.box({ w: 200, h: 3, d: 11, x: 0, y: 172, z: -40, tex: DF.TEX.roof(), rx: 12, ry: 1 });
    w.box({ w: 120, h: 3, d: 10, x: 0, y: 74, z: -40, tex: DF.TEX.roof(), rx: 8, ry: 1 });
    w.box({ w: 240, h: 3, d: 10, x: 0, y: 150, z: 100, tex: DF.TEX.roof(), rx: 14, ry: 1, rotY: 0.24 });
    /* hanging containers as obstacles */
    var r = DF.mulberry32(515);
    for (var i = 0; i < 18; i++) {
      var cx = -170 + r() * 340, cz = -160 + r() * 400;
      w.box({ w: 12, h: 4, d: 6, x: cx, y: 40 + r() * 130, z: cz, tex: DF.TEX.container('#3f7048'), tint: [0x3f7048, 0xb2452f, 0x2f5f8a][(r() * 3) | 0], rx: 1.4, ry: 1, rotY: r() * 3 });
    }
    ringAt(w, [0, 132, -130], [0, 0, 1], 8);
    ringAt(w, [-60, 190, 20], [0.4, 0.2, 1], 8);
    ringAt(w, [90, 96, 120], [-0.4, 0, 1], 8);
    ringAt(w, [0, 210, 260], [0, 0.2, 1], 8);
    makeTarget(w, 0, 150, 430, [0, 0, -1], 1.2);
    w.start.pos.set(0, 138, -360);
    addSkyline(w, 515, 22, 740, 0x8f9ba0, 0x7e8a90);
    w.start.dir.set(0, 0, 1);
  }

  /* Rooftop run: dense low city, fly between the blocks. */
  function buildRooftopRun(w) {
    var ground = DF.flatGround(w, 1800, DF.TEX.roof(), 0x828783, 0);
    var r = DF.mulberry32(8080);
    for (var i = 0; i < 7; i++) {
      for (var j = 0; j < 9; j++) {
        if (r() < 0.14) continue;
        var x = -270 + i * 90 + (r() - 0.5) * 16;
        var z = -400 + j * 95 + (r() - 0.5) * 16;
        var hgt = 26 + r() * 46;
        var wid = 44 + r() * 24;
        var kind = r();
        var tex = kind > 0.66 ? DF.TEX.office(i + j * 3) : (kind > 0.3 ? DF.TEX.concrete() : DF.TEX.glass(j + i));
        w.box({ w: wid, h: hgt, d: wid, x: x, y: hgt / 2, z: z, tex: tex, rx: wid / (kind > 0.66 ? 9 : 12), ry: hgt / (kind > 0.66 ? 9 : 12) });
        w.box({ w: wid + 4, h: 1.4, d: wid + 4, x: x, y: hgt + 0.7, z: z, tex: DF.TEX.roof(), rx: 4, ry: 4, collide: false });
        if (r() > 0.5) {
          w.box({ w: 8, h: 3.5, d: 8, x: x + 8, y: hgt + 3.2, z: z - 6, color: 0x74797a, collide: false });
          w.anchor(x + 8, hgt + 5, z - 6);
        }
      }
    }
    /* water towers to grapple */
    for (var k = 0; k < 4; k++) {
      var tx = -200 + k * 140, tz = 120 + (k % 2) * 160;
      w.box({ w: 9, h: 26, d: 9, x: tx, y: 13, z: tz, tex: DF.TEX.concrete(), rx: 2, ry: 4 });
      w.box({ w: 14, h: 8, d: 14, x: tx, y: 30, z: tz, tex: DF.TEX.truss(), rx: 2, ry: 2, tint: 0x9d8c4a });
    }
    ringAt(w, [0, 60, -230], [0, 0, 1], 7);
    ringAt(w, [-120, 44, -120], [0.6, 0, 1], 7);
    ringAt(w, [90, 72, 40], [-0.5, 0.2, 1], 7);
    ringAt(w, [0, 34, 170], [0, 0, 1], 7);
    ringAt(w, [40, 66, 290], [0, 0.2, 1], 7);
    makeTarget(w, 0, 82, 400, [0, 0, -1], 1.1);
    w.start.pos.set(0, 58, -380);
    addSkyline(w, 8080, 26, 700, 0x979b93, 0x868b84);
    w.start.dir.set(0, 0, 1);
  }

  /* Freestyle playground: everything at once, no target. */
  function buildFreestyle(w) {
    DF.flatGround(w, 1900, DF.TEX.roof(), 0x8c908d, 0);
    var r = DF.mulberry32(4242);
    for (var i = 0; i < 5; i++) {
      for (var j = 0; j < 5; j++) {
        if (r() < 0.18) continue;
        var x = -220 + i * 110 + (r() - 0.5) * 20;
        var z = -260 + j * 140 + (r() - 0.5) * 20;
        var hgt = 30 + r() * 80;
        var wid = 40 + r() * 26;
        w.box({ w: wid, h: hgt, d: wid, x: x, y: hgt / 2, z: z, tex: r() > 0.5 ? DF.TEX.office(i + j) : DF.TEX.glass(i * 3 + j), rx: wid / 9, ry: hgt / 9 });
      }
    }
    w.crane(160, 160, 66, 60, -1.1);
    w.crane(-180, 120, 54, 52, 2.2);
    w.crane(0, -220, 70, 64, 0.7);
    var sheds = [[-160, -120, 80, 14, 40], [150, -60, 70, 12, 40], [40, 220, 100, 15, 46]];
    sheds.forEach(function (s) {
      w.box({ w: s[2], h: s[3], d: s[4], x: s[0], y: s[3] / 2, z: s[1], tex: DF.TEX.concrete(), rx: s[2] / 16, ry: 1, tint: 0xc6c6bf });
    });
    ringAt(w, [0, 68, -140], [0, 0, 1], 8);
    ringAt(w, [-120, 40, 40], [0.8, 0, 0.6], 8);
    ringAt(w, [140, 100, 120], [-0.6, 0.2, 0.8], 8);
    ringAt(w, [40, 150, 240], [-0.2, 0.2, 1], 8);
    ringAt(w, [-160, 80, 300], [0.8, 0.1, 0.4], 8);
    makeTarget(w, 160, 96, 200, [-1, 0, 0], 1.0);
    makeTarget(w, -190, 70, -30, [1, 0, 0], 1.0);
    makeTarget(w, 0, 120, 330, [0, 0, -1], 1.0);
    w.start.pos.set(0, 70, -420);
    w.start.dir.set(0, 0, 1);
  }

  var COURSES = [
    { id: 'crane', num: '01', name: 'CRANE YARD', sky: [0x8fc4e2, 0xdce7e6, 0x8d9187], fog: 0xdbe4e4, build: buildCraneYard },
    { id: 'glass', num: '02', name: 'GLASS CANYON', sky: [0x6fa8c9, 0xd3e2e6, 0x8d9490], fog: 0xd2e0e2, build: buildGlassCanyon },
    { id: 'valley', num: '03', name: 'ARCH VALLEY', sky: [0x33423a, 0x6d7f74, 0x2a3427], fog: 0x5e7268, build: buildArchValley },
    { id: 'sky', num: '04', name: 'SKY BRIDGE', sky: [0x2f6f9e, 0xb9d6e2, 0x7f8b90], fog: 0xb8d2da, build: buildSkyBridge },
    { id: 'roof', num: '05', name: 'ROOFTOP RUN', sky: [0x527a9c, 0xd6c9a8, 0x7d7f76], fog: 0xcfc9b4, build: buildRooftopRun },
    { id: 'free', num: '', name: 'FREESTYLE', sky: [0x8fc4e2, 0xdce7e6, 0x8d9187], fog: 0xdbe4e4, build: buildFreestyle, freestyle: true }
  ];
  function courseById(id) {
    for (var i = 0; i < COURSES.length; i++) if (COURSES[i].id === id) return COURSES[i];
    return COURSES[0];
  }

  /* ---------------------------------------------------------- world cache -- */
  var cache = [];
  function disposeGroup(g) {
    g.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) {
          if (m.map && m.map.dispose) m.map.dispose();
          if (m.dispose) m.dispose();
        });
      }
    });
  }
  function getWorld(course) {
    for (var i = 0; i < cache.length; i++) if (cache[i].id === course.id) {
      var hit = cache.splice(i, 1)[0];
      cache.push(hit);
      return hit.world;
    }
    var w = new DF.World(scene);
    w.targets = [];
    w.group.visible = false;
    course.build(w);
    w.id = course.id;
    cache.push({ id: course.id, world: w });
    if (cache.length > 3) {
      var old = cache.shift();
      scene.remove(old.world.group);
      disposeGroup(old.world.group);
    }
    return w;
  }

  /* ----------------------------------------------------------- game state -- */
  var G = {
    mode: 'menu',              /* menu | play | skin | results */
    course: COURSES[0],
    world: null,
    pos: new V3(), vel: new V3(), nose: new V3(0, 0, 1),
    speed: 60, thrust: 0,
    boostFuel: 1, boosting: false,
    slowT: 0, chuteT: 0, chuteOpen: false,
    grappling: false, anchor: null, rope: 0, grappleLine: null,
    t: 0, style: 0, time: 0,
    crashT: 0, cleared: false, clearT: 0,
    input: { x: 0, y: 0 },
    drag: { active: false, x: 0, y: 0, id: null },
    ringsHit: 0, targetsHit: 0,
    ghost: null, ghostData: null,
    rec: [], recT: 0,
    startTime: 0,
    worldLoaded: false,
    lastCloseCall: 0
  };

  /* missile meshes */
  var skin = sget('skin', { body: '#c9cdd2', fins: '#3a3f46', flameA: '#ff8b12', flameB: '#ffe14d', sticker: 'radioactive' });
  var missile = null, ghostMesh = null;
  var trail = null;

  function stickerCanvas(name) {
    var c = document.createElement('canvas');
    c.width = c.height = 16;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 16, 16);
    function pxCircle(cx, cy, r, fill) {
      g.fillStyle = fill;
      for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) g.fillRect(x, y, 1, 1);
      }
    }
    if (name === 'smiley' || name === 'frown') {
      pxCircle(8, 8, 7, '#d9c81a');
      pxCircle(8, 8, 6, '#f2e22a');
      g.fillStyle = '#241d00';
      g.fillRect(4, 5, 2, 3); g.fillRect(10, 5, 2, 3);
      if (name === 'smiley') {
        g.fillRect(5, 10, 1, 1); g.fillRect(6, 11, 4, 1); g.fillRect(10, 10, 1, 1);
      } else {
        g.fillRect(5, 11, 1, 1); g.fillRect(6, 10, 4, 1); g.fillRect(10, 11, 1, 1);
      }
    } else if (name === 'radioactive') {
      pxCircle(8, 8, 7.4, '#151515');
      pxCircle(8, 8, 6.6, '#e8d81e');
      g.fillStyle = '#1a1a1a';
      g.fillRect(7, 7, 2, 2);
      for (var i = 0; i < 3; i++) {
        var a = -Math.PI / 2 + i * Math.PI * 2 / 3;
        g.save(); g.translate(8, 8); g.rotate(a);
        g.fillRect(-2, 1, 4, 1); g.fillRect(-3, 2, 2, 1); g.fillRect(1, 2, 2, 1);
        g.fillRect(-4, 3, 2, 1); g.fillRect(2, 3, 2, 1);
        g.fillRect(-5, 4, 2, 1); g.fillRect(3, 4, 2, 1);
        g.restore();
      }
      pxCircle(8, 8, 1.4, '#1a1a1a');
    } else if (name === 'googly') {
      pxCircle(8, 8, 7.2, '#0f0f0f');
      pxCircle(8, 8, 6.6, '#f2f2f2');
      pxCircle(6, 7, 3.1, '#141414');
      pxCircle(5.4, 6.2, 1.1, '#f8f8f8');
    } else {
      return null;
    }
    var t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  }

  function rebuildMissile() {
    if (missile) { scene.remove(missile); disposeGroup(missile); missile = null; }
    var st = skin.sticker ? stickerCanvas(skin.sticker) : null;
    missile = DF.makeMissile({
      body: new THREE.Color(skin.body).getHex(),
      fins: new THREE.Color(skin.fins).getHex(),
      stickerTex: st
    });
    missile.visible = false;
    scene.add(missile);
  }

  function makeGhost() {
    var mat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, depthWrite: false });
    var g = new THREE.Group();
    var b = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 4.2, 8), mat);
    b.rotation.x = Math.PI / 2; g.add(b);
    var n = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 5), mat);
    n.scale.set(1, 1, 1.4); n.position.z = 2.3; g.add(n);
    for (var i = 0; i < 4; i++) {
      var f = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.5), mat);
      var a = i * Math.PI / 2 + Math.PI / 4;
      f.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, -1.4);
      f.rotation.z = a; g.add(f);
    }
    g.visible = false;
    scene.add(g);
    return g;
  }

  /* --------------------------------------------------------- world apply -- */
  function addSkyline(w, seed, count, rad, colorLow, colorHigh) {
    var r = DF.mulberry32(seed);
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2 + r() * 0.1;
      var d = rad + r() * 260;
      var x = Math.cos(a) * d, z = Math.sin(a) * d;
      var hgt = 40 + r() * 150;
      var wid = 40 + r() * 70;
      w.box({
        w: wid, h: hgt, d: wid, x: x, y: hgt / 2 - 6, z: z,
        color: r() > 0.5 ? colorLow : colorHigh, collide: false, rotY: r() * 0.8
      });
    }
  }

  function applyWorld(world, course) {
    if (G.world && G.world !== world) G.world.group.visible = false;
    world.group.visible = true;
    G.world = world;
    if (skyMesh) { scene.remove(skyMesh); skyMesh.material.dispose(); }
    skyMesh = DF.makeSky(course.sky[0], course.sky[1], course.sky[2]);
    scene.add(skyMesh);
    scene.fog = new THREE.Fog(course.fog, 320, 1700);
    renderer.setClearColor(course.fog, 1);
    G.worldLoaded = true;
  }

  /* -------------------------------------------------------------- grapple -- */
  var grappleGeo = new THREE.BufferGeometry();
  grappleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  var grappleMat = new THREE.LineBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.92 });
  var grappleLine = new THREE.Line(grappleGeo, grappleMat);
  grappleLine.frustumCulled = false;
  grappleLine.visible = false;
  scene.add(grappleLine);

  function findAnchor() {
    if (!G.world) return null;
    var best = null, bestScore = -1e9;
    var forward = G.nose;
    for (var i = 0; i < G.world.anchors.length; i++) {
      var a = G.world.anchors[i];
      var dx = a.x - G.pos.x, dy = a.y - G.pos.y, dz = a.z - G.pos.z;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 6 || d > 150) continue;
      var dot = (dx * forward.x + dy * forward.y + dz * forward.z) / d;
      if (dot < 0.25) continue;
      var score = dot * 260 - d;
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }

  function startGrapple() {
    if (G.grappling) return;
    var a = findAnchor();
    if (!a) {
      showToast('앞쪽에 걸 곳이 없습니다 — 건물 모서리로 더 가까이');
      return;
    }
    G.grappling = true;
    G.anchor = a.clone();
    G.rope = Math.max(8, G.pos.distanceTo(a) * 0.92);
    grappleLine.visible = true;
    sfx.grapple(true);
  }
  function endGrapple() {
    if (!G.grappling) return;
    G.grappling = false;
    G.anchor = null;
    grappleLine.visible = false;
    sfx.grapple(false);
  }

  /* ---------------------------------------------------------- run control -- */
  function currentBest() { return sget('best_' + G.course.id, null); }

  function startRun(course) {
    G.course = course;
    var w = getWorld(course);
    applyWorld(w, course);
    G.pos.copy(w.start.pos);
    G.nose.copy(w.start.dir).normalize();
    G.vel.copy(G.nose).multiplyScalar(58);
    G.speed = 58;
    G.style = 0;
    G.time = 0;
    G.ringsHit = 0;
    G.targetsHit = 0;
    G.cleared = false;
    G.clearT = 0;
    G.crashT = 0;
    G.boostFuel = 1;
    G.slowT = 0; G.chuteT = 0; G.chuteOpen = false;
    G.grappling = false; grappleLine.visible = false;
    G.rec = []; G.recT = 0;
    G.lastCloseCall = 0;
    G.mode = 'play';
    w.rings.forEach(function (r) { r.passed = false; r.mesh.visible = true; });
    w.targets.forEach(function (t) { t.hit = false; t.mesh.visible = true; });
    if (trail) trail.clear();
    /* ghost replay of the saved best line for this course */
    var gd = sget('ghost_' + course.id, null);
    if (gd && gd.path && gd.path.length > 4) {
      G.ghostData = gd.path;
      if (!ghostMesh) ghostMesh = makeGhost();
      ghostMesh.visible = true;
    } else {
      G.ghostData = null;
      if (ghostMesh) ghostMesh.visible = false;
    }
    G.ghostT = 0;
    if (missile) missile.visible = true;
    el.menu.classList.remove('on');
    el.skin.classList.remove('on');
    el.results.classList.remove('on');
    el.hud.classList.add('on');
    el.controls.classList.add('on');
    el.hud.style.opacity = '';
    el.controls.style.opacity = '';
    el.timeLeft.innerHTML = 'TIME: &infin;';
    updateHUD();
    showToast(course.freestyle ? '자유 비행 — 원하는 곳으로 날아보세요' : '빨간 과녁을 맞히면 클리어 · 링은 보너스');
  }

  function backToMenu() {
    G.mode = 'menu';
    endGrapple();
    el.hud.classList.remove('on');
    el.controls.classList.remove('on');
    el.results.classList.remove('on');
    el.skin.classList.remove('on');
    el.menu.classList.add('on');
    if (missile) missile.visible = false;
    if (ghostMesh) ghostMesh.visible = false;
    if (trail) trail.clear();
    buildCourseList();
    /* menu backdrop: fly an orbit over the freestyle yard */
    var w = getWorld(courseById('free'));
    applyWorld(w, courseById('free'));
  }

  function openSkin() {
    G.mode = 'skin';
    el.toast.classList.remove('on');
    el.hud.classList.remove('on');
    endGrapple();
    el.menu.classList.remove('on');
    el.hud.classList.remove('on');
    el.controls.classList.remove('on');
    el.results.classList.remove('on');
    el.skin.classList.add('on');
    if (G.world) G.world.group.visible = false;
    if (skyMesh) skyMesh.visible = false;
    scene.fog = null;
    renderer.setClearColor(0x000000, 1);
    if (trail) trail.clear();
    if (ghostMesh) ghostMesh.visible = false;
    if (missile) missile.visible = false;
    if (previewMissile) { scene.remove(previewMissile); disposeGroup(previewMissile); }
    previewMissile = null;
    buildPreview();
    updateSkinUI();
  }

  function closeSkin(apply) {
    if (apply) {
      sset('skin', skin);
      rebuildMissile();
      if (missile) missile.visible = false;
    } else {
      skin = sget('skin', skin);
      rebuildMissile();
    }
    if (previewMissile) { scene.remove(previewMissile); disposeGroup(previewMissile); previewMissile = null; }
    if (skyMesh) skyMesh.visible = true;
    backToMenu();
  }

  /* ------------------------------------------------------------ skin view -- */
  var previewMissile = null, previewT = 0;
  function buildPreview() {
    if (previewMissile) { scene.remove(previewMissile); disposeGroup(previewMissile); }
    var st = skin.sticker ? stickerCanvas(skin.sticker) : null;
    previewMissile = DF.makeMissile({
      body: new THREE.Color(skin.body).getHex(),
      fins: new THREE.Color(skin.fins).getHex(),
      stickerTex: st
    });
    previewMissile.position.set(0, 0, 0);
    previewMissile.scale.setScalar(1.35);
    scene.add(previewMissile);
    previewT = 0;
  }

  /* --------------------------------------------------------------- camera -- */
  var camPos = new V3(0, 0, -10), camLook = new V3();
  window.__dfCam = camera;
  var camUp = new V3(0, 1, 0);

  function updatePlayCamera(dt) {
    if (G.camOverride) {
      var a = G.camOverride.deg * Math.PI / 180;
      var d0 = G.camOverride.dist;
      camera.position.set(
        G.pos.x + Math.sin(a) * d0,
        G.pos.y + G.camOverride.height,
        G.pos.z + Math.cos(a) * d0
      );
      camera.up.set(0, 1, 0);
      camera.lookAt(G.pos.x, G.pos.y, G.pos.z);
      return;
    }
    var back = 19.5, up = 5.3;
    var desired = new V3().copy(G.pos).addScaledVector(G.nose, -back);
    desired.y += up;
    var k = 1 - Math.exp(-9 * dt);
    camPos.lerp(desired, k);
    camera.position.copy(camPos);
    var look = new V3().copy(G.pos).addScaledVector(G.nose, 24);
    look.y += 2.4;
    camLook.copy(look);
    /* bank slightly with lateral travel */
    var right = new V3().crossVectors(G.nose, new V3(0, 1, 0)).normalize();
    var lateral = G.vel.dot(right) / Math.max(30, G.speed);
    var bank = DF.clamp(-lateral * 0.22, -0.16, 0.16);
    camUp.set(0, 1, 0).applyAxisAngle(G.nose, bank);
    camera.up.copy(camUp);
    camera.lookAt(camLook);
  }

  /* -------------------------------------------------------------- physics -- */
  var tmpV = new V3(), tmpV2 = new V3(), tmpV3 = new V3();
  var scratchR = new V3(), scratchU = new V3();

  function steer(dx, dy, dt) {
    if (!dx && !dy) return;
    /* camera-relative axes */
    scratchR.set(1, 0, 0).applyQuaternion(camera.quaternion);
    scratchU.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    var yaw = -dx * Math.PI * 0.52;   /* radians per second at full deflection */
    var pitch = -dy * Math.PI * 0.40;
    if (yaw) G.nose.applyAxisAngle(scratchU, yaw * dt);
    if (pitch) G.nose.applyAxisAngle(scratchR, pitch * dt);
    G.nose.normalize();
  }

  function physics(dt) {
    /* slow-motion and chute */
    var scale = G.slowT > 0 ? 0.35 : 1;
    var d = dt * scale;
    var st = G.input;
    steer(st.x, st.y, d);

    /* thrust / speed */
    var targetSpeed = 64;
    var boost = G.boosting && G.boostFuel > 0.02 && !G.cleared;
    if (boost) targetSpeed = 168;
    if (G.chuteT > 0) targetSpeed = 18;
    G.thrust = boost ? 1 : 0;
    G.speed = DF.damp(G.speed, targetSpeed, boost ? 3.4 : (G.chuteT > 0 ? 5.5 : 1.5), d);
    G.speed = DF.clamp(G.speed, 8, 190);

    /* boost fuel */
    if (boost) G.boostFuel = Math.max(0, G.boostFuel - 0.46 * dt);
    else G.boostFuel = Math.min(1, G.boostFuel + 0.17 * dt);
    if (G.boostFuel <= 0.02) G.boosting = false;

    /* inertia: velocity chases the nose, so corners drift wide */
    tmpV.copy(G.nose).multiplyScalar(G.speed);
    var grip = G.grappling ? 3.0 : (G.chuteT > 0 ? 2.0 : 2.9);
    G.vel.lerp(tmpV, 1 - Math.exp(-grip * d));

    /* grapple constraint + slingshot */
    if (G.grappling && G.anchor) {
      tmpV2.copy(G.anchor).sub(G.pos);
      var dist = tmpV2.length();
      tmpV2.normalize();
      if (dist > G.rope) {
        G.pos.copy(G.anchor).addScaledVector(tmpV2, -G.rope);
        var radial = G.vel.dot(tmpV2);
        if (radial > 0) G.vel.addScaledVector(tmpV2, -radial);
      }
      /* pull toward the post so the arc tightens */
      G.vel.addScaledVector(tmpV2, 26 * d);
      /* keep energy up while swinging */
      G.speed = Math.max(G.speed, 72);
      G.vel.setLength(Math.max(G.vel.length(), 58));
      /* nose follows the swing */
      if (G.vel.lengthSq() > 4) {
        tmpV3.copy(G.vel).normalize();
        G.nose.lerp(tmpV3, Math.min(1, 2.4 * d)).normalize();
      }
      /* rope geometry */
      var arr = grappleGeo.attributes.position.array;
      arr[0] = G.pos.x - G.nose.x * 2.4; arr[1] = G.pos.y - G.nose.y * 2.4; arr[2] = G.pos.z - G.nose.z * 2.4;
      arr[3] = G.anchor.x; arr[4] = G.anchor.y; arr[5] = G.anchor.z;
      grappleGeo.attributes.position.needsUpdate = true;
    }

    /* integrate */
    G.pos.addScaledVector(G.vel, d);

    /* soft wide boundary: push back, never kill */
    var distO = Math.sqrt(G.pos.x * G.pos.x + G.pos.z * G.pos.z);
    var BOUND = 640;
    if (distO > BOUND) {
      var inward = tmpV3.set(-G.pos.x, 0, -G.pos.z).normalize();
      G.vel.addScaledVector(inward, (distO - BOUND) * 0.055 * d * 60);
      if (distO > BOUND + 120) {
        G.pos.x *= (BOUND + 120) / distO;
        G.pos.z *= (BOUND + 120) / distO;
        G.vel.multiplyScalar(0.9);
        showToast('바운더리 — 안쪽으로 돌아오세요');
      }
    }
    if (G.pos.y > 460) { G.pos.y = 460; if (G.vel.y > 0) G.vel.y = 0; }
    var gy = G.world && G.world.groundY ? G.world.groundY(G.pos.x, G.pos.z) : 0;
    if (G.pos.y < gy + 1.6) {
      if (G.crashT <= 0) crash();
      G.pos.y = gy + 1.6;
    }

    G.time += dt;
    /* timers */
    if (G.slowT > 0) G.slowT = Math.max(0, G.slowT - dt);
    if (G.chuteT > 0) {
      G.chuteT = Math.max(0, G.chuteT - dt);
    }
    if (G.crashT > 0) {
      G.crashT -= dt;
      if (G.crashT <= 0) respawn();
      return;
    }
    if (G.cleared) {
      G.clearT += dt;
      G.vel.multiplyScalar(1 - Math.min(1, dt * 1.6));
      G.pos.addScaledVector(G.vel, dt * 0.4);
      return;
    }
    collide();
    checkRings();
    checkTargets();
    checkCloseCalls(dt);
  }

  /* ---------------------------------------------------------- collisions -- */
  var lastClose = {};
  function collide() {
    if (!G.world) return;
    var r = 1.15;
    var cs = G.world.colliders;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (G.pos.x > c.min.x - r && G.pos.x < c.max.x + r &&
        G.pos.y > c.min.y - r && G.pos.y < c.max.y + r &&
        G.pos.z > c.min.z - r && G.pos.z < c.max.z + r) {
        crash();
        return;
      }
    }
  }

  function crash() {
    if (G.crashT > 0) return;
    G.crashT = 1.15;
    G.speed = 0;
    sfx.explode();
    explosionAt(G.pos);
    flashScreen();
    popup('DUMB!', '#ff5a3a');
    if (trail) trail.clear();
  }

  function respawn() {
    var p = G.world.start.pos.clone();
    var dir = G.world.start.dir.clone();
    /* respawn from the last optional ring if one was passed, keeps exploration moving */
    G.pos.copy(p);
    G.nose.copy(dir);
    G.vel.copy(dir).multiplyScalar(52);
    G.speed = 52;
    G.boostFuel = Math.max(G.boostFuel, 0.6);
  }

  function explosionAt(p) {
    if (!trail) return;
    for (var i = 0; i < 40; i++) {
      var dir = new V3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize();
      trail.emit(new V3(p.x, p.y, p.z), dir, 1, 1, 2.2);
    }
  }

  /* --------------------------------------------------------------- rings -- */
  function checkRings() {
    var rings = G.world.rings;
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i];
      if (r.passed) continue;
      var dx = G.pos.x - r.pos.x, dy = G.pos.y - r.pos.y, dz = G.pos.z - r.pos.z;
      var d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r.radius * r.radius) {
        r.passed = true;
        G.ringsHit++;
        var bonus = 50 + Math.round(G.speed);
        G.style += bonus;
        popup('CHECKPOINT +' + bonus, '#ffd23a');
        sfx.checkpoint(false);
      }
    }
  }

  function checkTargets() {
    if (!G.world || !G.world.targets) return;
    var ts = G.world.targets;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (t.hit) continue;
      var d = G.pos.distanceTo(t.pos);
      if (d < t.radius + 1.2) {
        t.hit = true;
        t.mesh.visible = false;
        G.targetsHit++;
        explosionAt(t.pos);
        sfx.explode();
        flashScreen();
        if (G.course.freestyle) {
          var gain = 500;
          G.style += gain;
          popup('TARGET DOWN +' + gain, '#ffd23a');
          setTimeout(function () {
            if (G.mode === 'play' && G.course.freestyle) {
              ts.forEach(function (x) { x.hit = false; x.mesh.visible = true; });
            }
          }, 2600);
        } else {
          clearRun();
        }
        return;
      }
    }
  }

  function clearRun() {
    G.cleared = true;
    G.clearT = 0;
    var timeBonus = Math.max(0, Math.round(400 - G.time * 3));
    G.style += 250 + timeBonus;
    popup('TARGET DOWN!', '#ffd23a');
    sfx.checkpoint(true);
    var best = currentBest();
    var rec = { time: G.time, style: G.style };
    var isNew = !best || G.time < best.time;
    if (isNew) {
      sset('best_' + G.course.id, rec);
      sset('ghost_' + G.course.id, { path: G.rec, time: G.time });
    }
    setTimeout(function () {
      if (G.mode !== 'play') return;
      showResults(rec, isNew);
    }, 1250);
  }

  function showResults(rec, isNew) {
    G.mode = 'results';
    el.toast.classList.remove('on');
    el.hud.classList.remove('on');
    el.results.classList.add('on');
    el.resTitle.textContent = 'TARGET DOWN';
    el.resTitle.className = 'res-title';
    el.resTime.textContent = fmtTime(rec.time);
    el.resStyle.textContent = String(rec.style);
    var best = currentBest();
    el.resBest.textContent = best ? fmtTime(best.time) : '-';
    el.resNote.textContent = isNew
      ? '새 기록입니다. 이 비행선이 고스트로 저장되어 다음 판에 함께 날아갑니다.'
      : '최고 기록보다 느립니다. 더 짧은 루트를 찾아보세요.';

  }

  /* ---------------------------------------------------------- close calls -- */
  function checkCloseCalls(dt) {
    if (G.crashT > 0 || G.cleared) return;
    if (G.speed < 38) return;
    if (G.time - G.lastCloseCall < 0.35) return;
    var cs = G.world.colliders;
    var bestDist = 1e9, bestBox = -1;
    var px = G.pos.x, py = G.pos.y, pz = G.pos.z;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      var cx = DF.clamp(px, c.min.x, c.max.x);
      var cy = DF.clamp(py, c.min.y, c.max.y);
      var cz = DF.clamp(pz, c.min.z, c.max.z);
      var dx = px - cx, dy = py - cy, dz = pz - cz;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < bestDist) { bestDist = d; bestBox = i; }
    }
    var lim = 3.4 + G.speed * 0.03;
    if (bestDist < lim && bestDist > 1.2 && bestBox >= 0) {
      var near = 1 - (bestDist - 1.2) / (lim - 1.2);
      var mult = 1.2 + near * 2.1;
      var pts = Math.round(90 * mult);
      G.style += pts;
      G.lastCloseCall = G.time;
      popup('CLOSE CALL! x' + mult.toFixed(1) + '  +' + pts, '#ffd23a');
      sfx.closeCall(mult);
    }
  }

  /* ------------------------------------------------------------- popups ---- */
  function popup(text, color) {
    var d = document.createElement('div');
    d.className = 'pop';
    d.textContent = text;
    if (color) d.style.color = color;
    el.popups.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1550);
  }
  var flashEl = null;
  function flashScreen() {
    if (!flashEl) {
      flashEl = document.createElement('div');
      flashEl.style.cssText = 'position:fixed;inset:0;background:#ff6a2a;opacity:0;pointer-events:none;z-index:4;transition:opacity .28s linear';
      document.body.appendChild(flashEl);
    }
    flashEl.style.transition = 'none';
    flashEl.style.opacity = '0.55';
    requestAnimationFrame(function () {
      flashEl.style.transition = 'opacity .42s linear';
      flashEl.style.opacity = '0';
    });
  }
  var toastTimer = 0;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, 2600);
  }

  /* ---------------------------------------------------------------- HUD ---- */
  function fmtTime(t) {
    if (t < 0) t = 0;
    var cs = Math.floor(t * 100);
    var s = Math.floor(cs / 100);
    var m = Math.floor(s / 60);
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return m + ':' + pad(s % 60) + ',' + pad(cs % 100);
  }
  function updateHUD() {
    el.timer.textContent = fmtTime(G.time);
    el.style.textContent = 'STYLE ' + G.style;
    el.speed.textContent = 'SPEED: ' + Math.round(G.speed);
    el.boostFill.style.width = Math.round(G.boostFuel * 100) + '%';
    el.boostBar.classList.toggle('low', G.boostFuel < 0.25);
    if (el.tgtInfo && G.world && G.world.targets) {
      var best = 1e9, nearest = null;
      for (var i = 0; i < G.world.targets.length; i++) {
        var t = G.world.targets[i];
        if (t.hit) continue;
        var dd = G.pos.distanceTo(t.pos);
        if (dd < best) { best = dd; nearest = t; }
      }
      el.tgtInfo.textContent = best < 1e8 ? 'TARGET ' + Math.round(best) : '';
      if (nearest && el.tgtArrow) {
        var cam = nearest.pos.clone().applyMatrix4(camera.matrixWorldInverse);
        var behind = cam.z > 0;
        var v = nearest.pos.clone().project(camera);
        var onScreen = !behind && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.92;
        if (onScreen) {
          el.tgtArrow.style.display = 'none';
        } else {
          var ang = Math.atan2(behind ? -cam.y : cam.y, behind ? -cam.x : cam.x);
          var rad = Math.min(viewW, viewH) * 0.36;
          var ax = Math.cos(ang) * rad, ay = -Math.sin(ang) * rad;
          el.tgtArrow.style.display = 'block';
          el.tgtArrow.style.transform = 'translate(' + ax.toFixed(1) + 'px,' + ay.toFixed(1) + 'px) rotate(' + (-ang + Math.PI / 2) + 'rad)';
          el.tgtArrow.style.opacity = '0.85';
        }
      }
    }
  }

  /* -------------------------------------------------------------- input ---- */
  var stickEl = $('stick'), knobEl = $('stickKnob');
  var stickId = null, stickCx = 0, stickCy = 0;

  function stickFromEvent(e) {
    var dx = e.clientX - stickCx, dy = e.clientY - stickCy;
    var max = 46;
    var len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    G.input.x = dx / max;
    G.input.y = dy / max;
    knobEl.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
  }
  function stickStart(e) {
    if (G.mode !== 'play') return;
    stickId = e.pointerId;
    var r = stickEl.getBoundingClientRect();
    stickCx = r.left + r.width / 2;
    stickCy = r.top + r.height / 2;
    try { stickEl.setPointerCapture(e.pointerId); } catch (x) { }
    stickFromEvent(e);
    e.preventDefault();
  }
  stickEl.addEventListener('pointerdown', function (e) {
    initAudio();
    stickStart(e);
  });
  stickEl.addEventListener('pointermove', function (e) {
    if (e.pointerId !== stickId) return;
    stickFromEvent(e);
    e.preventDefault();
  });
  function stickEnd(e) {
    if (e && stickId !== null && e.pointerId !== stickId) return;
    stickId = null;
    G.input.x = 0; G.input.y = 0;
    knobEl.style.transform = 'translate(0,0)';
  }
  stickEl.addEventListener('pointerup', stickEnd);
  stickEl.addEventListener('pointercancel', stickEnd);
  stickEl.addEventListener('pointerleave', function (e) { if (G.mode === 'play' && stickId === null) stickEnd(); });

  /* drag anywhere (capture phase) steers with the left thumb */
  var dragId = null, lastX = 0, lastY = 0;
  function inUI(target) {
    return target && target.closest && target.closest('#btns,#hud .hud-tl,#stick');
  }
  document.addEventListener('pointerdown', function (e) {
    if (G.mode !== 'play') return;
    initAudio();
    if (e.target === canvas || e.target === document.body) {
      dragId = e.pointerId;
      lastX = e.clientX; lastY = e.clientY;
    }
  }, true);
  document.addEventListener('pointermove', function (e) {
    if (G.mode !== 'play' || dragId === null || e.pointerId !== dragId) return;
    var dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    var k = 0.006;
    steer(dx * k / Math.max(0.7, 169 / 220), dy * k, 1.0);
  }, true);
  document.addEventListener('pointerup', function (e) {
    if (dragId !== null && e.pointerId === dragId) dragId = null;
  }, true);
  document.addEventListener('pointercancel', function (e) {
    if (dragId !== null && e.pointerId === dragId) dragId = null;
  }, true);

  /* action buttons hold-to-use */
  function bindHold(id, onDown, onUp) {
    var b = $(id);
    if (!b) return;
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      initAudio();
      b.classList.add('down');
      try { b.setPointerCapture(e.pointerId); } catch (x) { }
      onDown();
    });
    var up = function (e) {
      b.classList.remove('down');
      if (onUp) onUp();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', function () { b.classList.remove('down'); if (onUp) onUp(); });
  }

  bindHold('btnBoost', function () {
    if (G.mode !== 'play') return;
    G.boosting = true;
    sfx.boost();
  }, function () { G.boosting = false; });

  bindHold('btnGrapple', function () {
    if (G.mode !== 'play') return;
    startGrapple();
  }, function () { endGrapple(); });

  bindHold('btnSlow', function () {
    if (G.mode !== 'play') return;
    G.slowT = 1.8;
    showToast('SLOW MOTION');
  }, null);

  bindHold('btnChute', function () {
    if (G.mode !== 'play') return;
    G.chuteT = 1.6;
    G.chuteOpen = true;
    sfx.chute();
  }, function () { G.chuteOpen = false; });

  bindHold('btnHonk', function () { sfx.honk(); }, null);

  /* keyboard for desktop testing */
  var keys = {};
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (G.mode !== 'play') return;
    if (e.code === 'Space') { G.boosting = true; }
    if (e.code === 'KeyG') startGrapple();
    if (e.code === 'KeyS') G.slowT = 1.8;
    if (e.code === 'KeyC') G.chuteT = 1.6;
    if (e.code === 'KeyH') sfx.honk();
    if (e.code === 'KeyR') startRun(G.course);
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
    if (e.code === 'Space') G.boosting = false;
    if (e.code === 'KeyG') endGrapple();
  });
  function keySteer(dt) {
    var x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    var y = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
    if (x || y) steer(x * 0.9, y * 0.9, dt);
  }

  /* ---------------------------------------------------------- skin editor -- */
  var slots = ['flameA', 'flameB', 'fins', 'body'];
  var editSlot = 'flameA';
  var undoSkin = null;
  var hsv = { h: 28, s: 1, v: 1 };

  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHex(r, g, b) {
    var f = function (n) { n = Math.round(DF.clamp(n, 0, 255)); return (n < 16 ? '0' : '') + n.toString(16); };
    return '#' + f(r) + f(g) + f(b);
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    var h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h: h, s: mx ? d / mx : 0, v: mx };
  }
  function hsvToHex(h, s, v) {
    var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }

  function syncHSV() {
    var c = hexToRgb(skin[editSlot]);
    var o = rgbToHsv(c[0], c[1], c[2]);
    hsv.h = o.h; hsv.s = o.s; hsv.v = o.v;
  }

  function paintPicker() {
    var sv = $('sv');
    var base = hsvToHex(hsv.h, 1, 1);
    sv.style.background = 'linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, ' + base + ')';
    $('svCursor').style.left = (hsv.s * 100) + '%';
    $('svCursor').style.top = ((1 - hsv.v) * 100) + '%';
    $('hueCursor').style.top = (hsv.h / 360 * 100) + '%';
    var lab = { flameA: 'FLAME A', flameB: 'FLAME B', fins: 'FINS', body: 'BODY' }[editSlot];
    $('editingLabel').textContent = lab;
    /* tab swatches */
    var tabs = document.querySelectorAll('#tabs .tab');
    for (var i = 0; i < tabs.length; i++) {
      var slot = tabs[i].getAttribute('data-slot');
      tabs[i].classList.toggle('on', slot === editSlot);
      var ind = tabs[i].querySelector('i');
      if (ind) ind.style.background = skin[slot];
    }
  }

  function applyColor(hex) {
    skin[editSlot] = hex;
    paintPicker();
    if (previewMissile) {
      scene.remove(previewMissile);
      disposeGroup(previewMissile);
      buildPreview();
    }
  }

  function bindPicker() {
    var sv = $('sv'), hue = $('hue');
    function svPick(e) {
      var r = sv.getBoundingClientRect();
      var s = DF.clamp((e.clientX - r.left) / r.width, 0, 1);
      var v = 1 - DF.clamp((e.clientY - r.top) / r.height, 0, 1);
      hsv.s = s; hsv.v = v;
      applyColor(hsvToHex(hsv.h, s, v));
    }
    var svDown = false;
    sv.addEventListener('pointerdown', function (e) {
      svDown = true; try { sv.setPointerCapture(e.pointerId); } catch (x) { }
      svPick(e); e.preventDefault();
    });
    sv.addEventListener('pointermove', function (e) { if (svDown) { svPick(e); e.preventDefault(); } });
    sv.addEventListener('pointerup', function () { svDown = false; });
    sv.addEventListener('pointercancel', function () { svDown = false; });

    var hueDown = false;
    function huePick(e) {
      var r = hue.getBoundingClientRect();
      var t = DF.clamp((e.clientY - r.top) / r.height, 0, 1);
      hsv.h = t * 360;
      applyColor(hsvToHex(hsv.h, Math.max(0.15, hsv.s), hsv.v));
    }
    hue.addEventListener('pointerdown', function (e) {
      hueDown = true; try { hue.setPointerCapture(e.pointerId); } catch (x) { }
      huePick(e); e.preventDefault();
    });
    hue.addEventListener('pointermove', function (e) { if (hueDown) { huePick(e); e.preventDefault(); } });
    hue.addEventListener('pointerup', function () { hueDown = false; });
    hue.addEventListener('pointercancel', function () { hueDown = false; });
  }

  function buildSkinUI() {
    var sw = $('swatches');
    var preset = ['#ff3a1a', '#ff8b12', '#ffe14d', '#7ee23a', '#2ad4c8', '#3a7bff', '#b45aff', '#ffffff', '#c9cdd2', '#8d939a', '#3a3f46', '#111111'];
    sw.innerHTML = '';
    preset.forEach(function (c) {
      var d = document.createElement('div');
      d.className = 'sw';
      d.style.background = c;
      d.addEventListener('click', function () { applyColor(c); });
      sw.appendChild(d);
    });
    var list = $('stickerList');
    list.innerHTML = '';
    [['none', 'NONE'], ['smiley', 'Smiley'], ['radioactive', 'Radioactive'], ['frown', 'Frown'], ['googly', 'GooglyEye']].forEach(function (it) {
      var d = document.createElement('div');
      d.className = 'st' + (skin.sticker === (it[0] === 'none' ? null : it[0]) ? ' on' : '');
      d.setAttribute('data-st', it[0]);
      var cv = document.createElement('canvas');
      cv.width = 16; cv.height = 16;
      var g = cv.getContext('2d');
      g.clearRect(0, 0, 16, 16);
      if (it[0] !== 'none') {
        var src = stickerCanvas(it[0]);
        g.drawImage(src.image, 0, 0);
      } else {
        g.strokeStyle = '#7d8388'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(4, 4); g.lineTo(12, 12); g.moveTo(12, 4); g.lineTo(4, 12); g.stroke();
      }
      d.appendChild(cv);
      var sp = document.createElement('span');
      sp.textContent = it[1];
      d.appendChild(sp);
      d.addEventListener('click', function () {
        skin.sticker = it[0] === 'none' ? null : it[0];
        var all = list.querySelectorAll('.st');
        for (var i = 0; i < all.length; i++) all[i].classList.toggle('on', all[i] === d);
        buildPreview();
      });
      list.appendChild(d);
    });
    var tabs = document.querySelectorAll('#tabs .tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function (e) {
        editSlot = e.currentTarget.getAttribute('data-slot');
        syncHSV();
        paintPicker();
      });
    }
  }

  function updateSkinUI() {
    syncHSV();
    paintPicker();
  }

  /* --------------------------------------------------------------- menus --- */
  function buildCourseList() {
    el.courseList.innerHTML = '';
    COURSES.forEach(function (c) {
      if (c.freestyle) return;
      var b = document.createElement('button');
      b.className = 'course';
      var best = sget('best_' + c.id, null);
      b.innerHTML = '<span class="num">' + c.num + '</span><span class="nm">' + c.name + '</span>' +
        '<span class="bt">' + (best ? fmtTime(best.time) : '--') + '</span>';
      b.addEventListener('click', function () {
        initAudio();
        sfx.ui();
        startRun(c);
      });
      el.courseList.appendChild(b);
    });
  }

  function initAudio() {
    if (sfx.init()) sfx.setEnabled(soundOn);
  }

  /* --------------------------------------------------------------- loop ---- */
  var last = performance.now();
  var hudAcc = 0;
  var fpsAcc = 0, fpsN = 0, fpsVal = 0;
  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { fpsVal = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    try {
      if (G.mode === 'play') {
        keySteer(dt);
        physics(dt);
        updatePlayCamera(dt);
        if (missile) {
          missile.visible = G.crashT <= 0.1;
          missile.position.copy(G.pos);
          missile.quaternion.setFromUnitVectors(new V3(0, 0, 1), G.nose);
        }
        if (trail && trail.enabled !== false) {
          var nozzle = new V3(0, 0, -3.1).applyQuaternion(missile.quaternion).add(G.pos);
          trail.emit(nozzle, G.nose, G.boosting ? 88 : 52, dt, G.boosting ? 1.3 : 1);
        }
        if (trail) trail.update(dt);
        /* ghost */
        if (ghostMesh && G.ghostData && G.ghostData.length > 2) {
          G.ghostT += dt;
          var idx = G.ghostT / 0.08;
          var i0 = Math.floor(idx), f = idx - i0;
          if (i0 >= G.ghostData.length - 1) ghostMesh.visible = false;
          else {
            var a = G.ghostData[i0], b = G.ghostData[i0 + 1];
            ghostMesh.position.set(
              DF.lerp(a[0], b[0], f), DF.lerp(a[1], b[1], f), DF.lerp(a[2], b[2], f));
            var d0 = new V3(a[3], a[4], a[5]), d1 = new V3(b[3], b[4], b[5]);
            d0.lerp(d1, f).normalize();
            ghostMesh.quaternion.setFromUnitVectors(new V3(0, 0, 1), d0);
            ghostMesh.visible = true;
          }
        }
        /* record for the ghost */
        if (!G.cleared && G.crashT <= 0) {
          G.recT += dt;
          if (G.recT >= 0.08 && G.rec.length < 2600) {
            G.recT = 0;
            G.rec.push([
              +G.pos.x.toFixed(2), +G.pos.y.toFixed(2), +G.pos.z.toFixed(2),
              +G.nose.x.toFixed(3), +G.nose.y.toFixed(3), +G.nose.z.toFixed(3)
            ]);
          }
        }
        hudAcc += dt;
        if (hudAcc > 0.08) {
          hudAcc = 0;
          updateHUD();
          sfx.engine(G.speed, G.boosting, G.slowT > 0);
        }
      } else if (G.mode === 'skin') {
        previewT += dt;
        camera.up.set(0, 1, 0);
        camera.position.set(0, -4.2, 14.6);
        camera.lookAt(0, -4.2, 0);
        if (previewMissile) {
          previewMissile.rotation.y = previewT * 0.55;
          previewMissile.rotation.z = Math.sin(previewT * 0.7) * 0.04;
        }
      } else if (G.mode === 'menu' || G.mode === 'results') {
        /* slow orbit over the yard as a backdrop */
        menuT += dt * 0.085;
        var rad = 300;
        camera.position.set(Math.sin(menuT) * rad, 120 + Math.sin(menuT * 0.7) * 24, Math.cos(menuT) * rad);
        camera.up.set(0, 1, 0);
        camera.lookAt(0, 40, 0);
        if (trail) trail.update(dt);
      }
      if (G.mode === 'play') post.render(scene, camera);
      else post.render(scene, camera);
    } catch (err) {
      window.__dfReportError('frame', (err && err.message) || String(err));
      G.mode = 'menu';
    }
    requestAnimationFrame(frame);
  }
  var menuT = 0.6;

  /* ---------------------------------------------------------------- boot --- */
  function boot() {
    resize();
    rebuildMissile();
    buildSkinUI();
    bindPicker();
    buildCourseList();
    trail = new DF.VoxelTrail(scene, 180);
    G.mode = 'menu';
    var freeWorld = getWorld(courseById('free'));
    applyWorld(freeWorld, courseById('free'));
    camera.position.set(180, 140, 240);
    camera.lookAt(0, 40, 0);
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
    /* sound button */
    $('soundBtn').textContent = 'SOUND: ' + (soundOn ? 'ON' : 'OFF');
    $('soundBtn').addEventListener('click', function () {
      soundOn = !soundOn;
      sset('sound', soundOn);
      sfx.init();
      sfx.setEnabled(soundOn);
      $('soundBtn').textContent = 'SOUND: ' + (soundOn ? 'ON' : 'OFF');
      if (soundOn) sfx.honk();
    });
    /* menu buttons */
    $('btnPlay').addEventListener('click', function () { initAudio(); sfx.ui(); startRun(courseById(sget('lastCourse', 'crane'))); });
    $('btnFreeStyle').addEventListener('click', function () { initAudio(); sfx.ui(); startRun(courseById('free')); });
    $('btnSkinMenu').addEventListener('click', function () { initAudio(); sfx.ui(); openSkin(); });
    $('btnSkin').addEventListener('click', function () { sfx.ui(); openSkin(); });
    $('btnMenu').addEventListener('click', function () { sfx.ui(); backToMenu(); });
    $('btnReset').addEventListener('click', function () { sfx.ui(); startRun(G.course); });
    $('btnRetry').addEventListener('click', function () { sfx.ui(); startRun(G.course); });
    $('btnResMenu').addEventListener('click', function () { sfx.ui(); backToMenu(); });
    $('btnApply').addEventListener('click', function () {
      undoSkin = JSON.parse(JSON.stringify(skin));
      sset('skin', skin);
      rebuildMissile();
      closeSkin(true);
      showToast('스킨 저장');
    });
    $('btnUndo').addEventListener('click', function () {
      if (!undoSkin) { showToast('되돌릴 변경이 없습니다'); return; }
      skin = JSON.parse(JSON.stringify(undoSkin));
      undoSkin = null;
      buildSkinUI();
      buildPreview();
      updateSkinUI();
    });
    $('btnDefault').addEventListener('click', function () {
      undoSkin = JSON.parse(JSON.stringify(skin));
      skin = { body: '#c9cdd2', fins: '#3a3f46', flameA: '#ff8b12', flameB: '#ffe14d', sticker: 'radioactive' };
      buildSkinUI();
      buildPreview();
      updateSkinUI();
    });
    $('btnSkinBack').addEventListener('click', function () {
      skin = sget('skin', { body: '#c9cdd2', fins: '#3a3f46', flameA: '#ff8b12', flameB: '#ffe14d', sticker: 'radioactive' });
      closeSkin(false);
      backToMenu();
    });

    requestAnimationFrame(frame);
  }

  /* remember the last course played for the PLAY button */
  var _startRun = startRun;
  startRun = function (c) {
    sset('lastCourse', c.id);
    _startRun(c);
  };

  /* ------------------------------------------------------------- debug API -- */
  window.DUMBFIRE = {
    state: function () {
      var t = null, d = null;
      if (G.world && G.world.targets) {
        var best = 1e9;
        G.world.targets.forEach(function (x) { if (!x.hit) best = Math.min(best, G.pos.distanceTo(x.pos)); });
        if (best < 1e8) d = best;
      }
      return {
        mode: G.mode, course: G.course && G.course.id, speed: G.speed, style: G.style,
        time: G.time, pos: [G.pos.x, G.pos.y, G.pos.z], nose: [G.nose.x, G.nose.y, G.nose.z],
        ringsHit: G.ringsHit, targetsHit: G.targetsHit, cleared: G.cleared,
        crashT: G.crashT, grappling: G.grappling, boostFuel: G.boostFuel, slowT: G.slowT, chuteT: G.chuteT, ghost: !!(ghostMesh && ghostMesh.visible),
        targetDist: d, input: [G.input.x, G.input.y], styleText: el.style.textContent,
        timerText: el.timer.textContent, speedText: el.speed.textContent
      };
    },
    startCourse: function (id) { initAudio(); startRun(courseById(id)); },
    menu: function () { backToMenu(); },
    skin: function () { openSkin(); },
    steer: function (x, y) { G.input.x = x; G.input.y = y; },
    drag: function (dx, dy) { steer(dx * 0.006, dy * 0.006, 1); },
    button: function (name, down) {
      if (name === 'boost') G.boosting = !!down;
      if (name === 'grapple') { if (down) startGrapple(); else endGrapple(); }
      if (name === 'slow' && down) G.slowT = 1.8;
      if (name === 'chute' && down) G.chuteT = 1.6;
      if (name === 'honk') sfx.honk();
    },
    teleport: function (x, y, z, vx, vy, vz) {
      G.pos.set(x, y, z);
      if (vx !== undefined) { G.vel.set(vx, vy, vz); G.speed = G.vel.length(); }
    },
    aimAt: function (x, y, z) {
      var d = new V3(x, y, z).sub(G.pos).normalize();
      G.nose.copy(d);
    },
    targetPos: function () {
      if (!G.world || !G.world.targets || !G.world.targets.length) return null;
      var t = G.world.targets[0];
      return [t.pos.x, t.pos.y, t.pos.z];
    },
    ringPos: function (i) {
      if (!G.world || !G.world.rings[i]) return null;
      var r = G.world.rings[i];
      return [r.pos.x, r.pos.y, r.pos.z, r.passed];
    },
    ringCount: function () { return (G.world && G.world.rings) ? G.world.rings.length : 0; },
    anchors: function () { return G.world ? G.world.anchors.length : 0; },
    colliders: function () { return G.world ? G.world.colliders.length : 0; },
    skinState: function () { return JSON.parse(JSON.stringify(skin)); },
    setSkinColor: function (slot, hex) { skin[slot] = hex; applyColor(hex); },
    setSticker: function (name) { skin.sticker = name; buildPreview(); },
    storageKeys: function () {
      var out = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(PREFIX) === 0) out.push(k);
        }
      } catch (e) { }
      return out;
    },
    errors: function () { return window.__dfErrors || []; },
    hideKids: function (list) {
      missile.children.forEach(function (c, i) { c.visible = list.indexOf(i) >= 0; });
      return missile.children.length;
    },
    childInfo: function () {
      return missile.children.map(function (c, i) {
        return [i, c.type, c.geometry ? c.geometry.type : null, c.material ? (c.material.color ? c.material.color.getHexString() : 'tex') : null, c.visible];
      });
    },
    paintParts: function () {
      var cols = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xffffff];
      missile.children.forEach(function (c, i) {
        if (c.material && c.material.color) c.material = c.material.clone(), c.material.color.setHex(cols[i % cols.length]);
      });
      return missile.children.length;
    },
    hideMissile: function (v) { if (missile) missile.visible = !v; },
    setTrail: function (v) { if (trail) { trail.clear(); trail.enabled = v; } },
    camOrbit: function (deg, dist, height) {
      G.camOverride = { deg: deg, dist: dist, height: height };
    },
    ringTexUrl: function () {
      try {
        var t = DF.ringTextures();
        var img = t.finish.image;
        return { w: img.width, h: img.height, url: img.toDataURL('image/png') };
      } catch (e) { return { err: String(e) }; }
    },
    probe: function () {
      return {
        fps: fpsVal,
        cam: [camera.position.x, camera.position.y, camera.position.z],
        fov: camera.fov, aspect: camera.aspect,
        children: scene.children.length,
        preview: previewMissile ? {
          visible: previewMissile.visible,
          pos: [previewMissile.position.x, previewMissile.position.y, previewMissile.position.z],
          kids: previewMissile.children.length,
          inScene: scene.children.indexOf(previewMissile) >= 0
        } : null,
        skyVisible: skyMesh ? skyMesh.visible : null,
        ghost: !!(ghostMesh && ghostMesh.visible),
        worldVisible: G.world ? G.world.group.visible : null
      };
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
