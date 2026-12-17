/* ============================================================================
   DUMBFIRE — core: retro renderer, procedural pixel textures, world kit,
   low-poly missile, voxel exhaust, audio.  Written from scratch (v2).
   ========================================================================== */
(function () {
  'use strict';
  var DF = window.DF = {};

  /* ---------------------------------------------------------------- math -- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(a, b, k, dt) { return lerp(a, b, 1 - Math.exp(-k * dt)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  DF.clamp = clamp; DF.lerp = lerp; DF.damp = damp; DF.rnd = rnd; DF.mulberry32 = mulberry32;

  /* ------------------------------------------------------------ textures -- */
  var TEX = DF.TEX = {};

  function canvasTex(size, draw) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var g = c.getContext('2d');
    draw(g, size);
    var t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.anisotropy = 1;
    return t;
  }
  function noise(g, s, amt, seed) {
    var r = mulberry32(seed || 7);
    for (var i = 0; i < amt; i++) {
      var x = (r() * s) | 0, y = (r() * s) | 0;
      var a = r();
      g.fillStyle = a > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.075)';
      g.fillRect(x, y, 1 + ((r() * 2) | 0), 1 + ((r() * 2) | 0));
    }
  }

  /* Beige office block with a cyan-blue window grid (steam shot ss6). */
  TEX.office = function (seed) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = '#e7dfc9'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#d9d0b7';
      g.fillRect(0, 0, s, 1); g.fillRect(0, 32, s, 1);
      g.fillRect(0, 0, 1, s); g.fillRect(32, 0, 1, s);
      var r = mulberry32(seed || 11);
      for (var wy = 0; wy < 2; wy++) {
        for (var wx = 0; wx < 2; wx++) {
          var x = wx * 32 + 6, y = wy * 32 + 6, w = 20, h = 19;
          g.fillStyle = '#cfc6ad';                       /* reveal */
          g.fillRect(x - 2, y - 2, w + 4, h + 4);
          var lit = r();
          g.fillStyle = lit > 0.78 ? '#9fd8e8' : (lit > 0.5 ? '#4d94b4' : '#39728f');
          g.fillRect(x, y, w, h);
          g.fillStyle = 'rgba(255,255,255,0.28)';        /* glass glint */
          g.fillRect(x, y, w, 4);
          g.fillStyle = 'rgba(0,0,0,0.22)';
          g.fillRect(x, y + h - 3, w, 3);
          g.fillStyle = '#b9b09a';                       /* mullion */
          g.fillRect(x + ((w / 2) | 0), y, 1, h);
          g.fillRect(x, y + ((h / 2) | 0), w, 1);
          g.fillStyle = '#f4ecd8';                       /* frame highlight */
          g.fillRect(x - 1, y - 1, w + 2, 1);
        }
      }
      noise(g, s, 220, seed || 11);
    });
  };

  /* Grey poured concrete with seams and water stains (ss2 towers). */
  TEX.concrete = function (seed) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = '#83858a'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#717376';
      for (var y = 0; y < s; y += 16) g.fillRect(0, y, s, 1);
      for (var x = 0; x < s; x += 16) g.fillRect(x, 0, 1, s);
      g.fillStyle = 'rgba(48,50,52,0.55)';
      g.fillRect(0, 15, s, 1); g.fillRect(15, 0, 1, s);
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.fillRect(0, 16, s, 1); g.fillRect(16, 0, 1, s);
      var r = mulberry32(seed || 23);
      for (var i = 0; i < 26; i++) {
        var bx = (r() * s) | 0, by = (r() * s) | 0, bh = 2 + (r() * 10 | 0);
        g.fillStyle = 'rgba(70,72,70,' + (0.04 + r() * 0.07).toFixed(2) + ')';
        g.fillRect(bx, by, 1 + (r() * 3 | 0), bh);
      }
      noise(g, s, 320, seed || 23);
    });
  };

  /* Old tan brick with mortar courses for the arch viaduct (ss5). */
  TEX.brick = function (seed) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = '#c2ab8e'; g.fillRect(0, 0, s, s);
      var r = mulberry32(seed || 5);
      for (var row = 0; row < 8; row++) {
        var y = row * 8;
        var off = (row % 2) * 8;
        for (var i = -1; i < 5; i++) {
          var x = off + i * 16;
          var v = 0.55 + r() * 0.35;
          var cr = (150 * v) | 0, cg = (104 * v) | 0, cb = (78 * v) | 0;
          g.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          g.fillRect(x + 1, y + 1, 14, 6);
          g.fillStyle = 'rgba(255,255,255,0.09)';
          g.fillRect(x + 1, y + 1, 14, 1);
          g.fillStyle = 'rgba(0,0,0,0.18)';
          g.fillRect(x + 1, y + 6, 14, 1);
        }
      }
      noise(g, s, 340, seed || 5);
    });
  };

  /* Dark green mountain with the faint survey grid of the valley (ss5). */
  TEX.valley = function (seed) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = '#2b3d27'; g.fillRect(0, 0, s, s);
      var r = mulberry32(seed || 31);
      for (var i = 0; i < 90; i++) {
        var x = (r() * s) | 0, y = (r() * s) | 0;
        g.fillStyle = r() > 0.5 ? 'rgba(86,116,64,0.30)' : 'rgba(14,24,14,0.34)';
        g.fillRect(x, y, 2 + (r() * 6 | 0), 1 + (r() * 4 | 0));
      }
      g.strokeStyle = 'rgba(120,160,96,0.16)';
      g.lineWidth = 1;
      for (var k = 0; k <= s; k += 8) {
        g.beginPath(); g.moveTo(k + 0.5, 0); g.lineTo(k + 0.5, s); g.stroke();
        g.beginPath(); g.moveTo(0, k + 0.5); g.lineTo(s, k + 0.5); g.stroke();
      }
      noise(g, s, 240, seed || 31);
    });
  };

  TEX.roof = function (seed) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = '#9b9d9c'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#8a8c8b';
      for (var y = 0; y < s; y += 16) g.fillRect(0, y, s, 1);
      for (var x = 0; x < s; x += 16) g.fillRect(x, 0, 1, s);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (var y2 = 1; y2 < s; y2 += 16) g.fillRect(0, y2, s, 1);
      noise(g, s, 300, seed || 41);
    });
  };

  TEX.glass = function (seed) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = '#6fa8c2'; g.fillRect(0, 0, s, s);
      var r = mulberry32(seed || 61);
      for (var wy = 0; wy < 4; wy++) {
        for (var wx = 0; wx < 4; wx++) {
          var x = wx * 16 + 2, y = wy * 16 + 2;
          var lit = r();
          g.fillStyle = lit > 0.7 ? '#a9dcee' : (lit > 0.4 ? '#5d93ad' : '#3f7893');
          g.fillRect(x, y, 12, 12);
          g.fillStyle = 'rgba(255,255,255,0.25)';
          g.fillRect(x, y, 12, 3);
          g.fillStyle = 'rgba(0,0,0,0.18)';
          g.fillRect(x, y + 10, 12, 2);
        }
      }
      g.fillStyle = '#dcdcd2';
      for (var k = 0; k < s; k += 16) { g.fillRect(k, 0, 1, s); g.fillRect(0, k, s, 1); }
      noise(g, s, 160, seed || 61);
    });
  };

  TEX.container = function (base) {
    return canvasTex(64, function (g, s) {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      for (var x = 0; x < s; x += 8) g.fillRect(x, 0, 3, s);
      g.fillStyle = 'rgba(255,255,255,0.10)';
      for (var x2 = 3; x2 < s; x2 += 8) g.fillRect(x2, 0, 1, s);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(0, 0, s, 2); g.fillRect(0, s - 3, s, 3);
      var r = mulberry32(base.length * 13 + 3);
      for (var i = 0; i < 18; i++) {
        g.fillStyle = 'rgba(90,60,40,' + (0.05 + r() * 0.12).toFixed(2) + ')';
        g.fillRect((r() * s) | 0, (r() * s) | 0, 2 + (r() * 5 | 0), 2 + (r() * 4 | 0));
      }
      noise(g, s, 160, 9);
    });
  };

  TEX.truss = function () {
    return canvasTex(32, function (g, s) {
      g.fillStyle = '#dfba20'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#b8971a';
      g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(2, 2, s - 4, 1);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      for (var i = 0; i < 9; i++) g.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 2, 1);
    });
  };

  TEX.metal = function (base) {
    return canvasTex(32, function (g, s) {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      g.fillStyle = 'rgba(255,255,255,0.10)';
      for (var y = 0; y < s; y += 4) g.fillRect(0, y, s, 1);
      noise(g, s, 90, 17);
    });
  };

  function texRepeat(t, rx, ry) {
    var c = t.clone();
    c.needsUpdate = true;
    c.repeat.set(rx, ry);
    return c;
  }
  DF.texRepeat = texRepeat;

  /* ----------------------------------------------------------------- sky -- */
  DF.makeSky = function (top, horizon, ground, sunDir) {
    var geo = new THREE.SphereGeometry(1700, 20, 12);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        cTop: { value: new THREE.Color(top) },
        cHor: { value: new THREE.Color(horizon) },
        cGnd: { value: new THREE.Color(ground) },
        sunDir: { value: (sunDir || new THREE.Vector3(0.4, 0.12, -1)).normalize() }
      },
      vertexShader: [
        'varying vec3 vP;',
        'void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vP; uniform vec3 cTop, cHor, cGnd, sunDir;',
        'void main(){',
        '  vec3 d = normalize(vP);',
        '  vec3 c = mix(cHor, cTop, smoothstep(0.0, 0.62, d.y));',
        '  c = mix(cGnd, c, smoothstep(-0.22, 0.0, d.y));',
        '  float hz = pow(max(0.0, 1.0 - abs(d.y) * 3.2), 3.0);',
        '  c = mix(c, vec3(1.0, 0.985, 0.94), hz * 0.22);',
        '  float s = pow(max(0.0, dot(d, normalize(sunDir))), 6.0);',
        '  c += vec3(1.0, 0.94, 0.78) * s * 0.20;',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });
    var m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = -10;
    return m;
  };

  /* --------------------------------------------------------------- world -- */
  function World(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.colliders = [];        /* {min:Vector3, max:Vector3} */
    this.anchors = [];          /* Vector3 grapple points */
    this.rings = [];
    this.start = { pos: new THREE.Vector3(0, 40, 0), dir: new THREE.Vector3(0, 0, 1) };
    this.spawnRing = null;
  }
  DF.World = World;

  World.prototype.box = function (opts) {
    var w = opts.w, h = opts.h, d = opts.d;
    var geo = new THREE.BoxGeometry(w, h, d);
    var mat;
    if (opts.tex) {
      mat = new THREE.MeshLambertMaterial({
        map: texRepeat(opts.tex, opts.rx || 1, opts.ry || 1),
        color: opts.tint === undefined ? 0xffffff : opts.tint,
        flatShading: true
      });
    } else {
      mat = new THREE.MeshLambertMaterial({ color: opts.color === undefined ? 0x999999 : opts.color, flatShading: true });
    }
    var m = new THREE.Mesh(geo, mat);
    m.position.set(opts.x, opts.y, opts.z);
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    this.group.add(m);

    if (opts.collide !== false) {
      var rotY = opts.rotY || 0;
      var hw = (Math.abs(Math.cos(rotY)) * w + Math.abs(Math.sin(rotY)) * d) / 2;
      var hd = (Math.abs(Math.sin(rotY)) * w + Math.abs(Math.cos(rotY)) * d) / 2;
      var c = {
        min: new THREE.Vector3(opts.x - hw, opts.y - h / 2, opts.z - hd),
        max: new THREE.Vector3(opts.x + hw, opts.y + h / 2, opts.z + hd)
      };
      this.colliders.push(c);
      /* grapple corners: top rim and shoulder */
      var ay = opts.y + h / 2;
      var by = opts.y + h * 0.12;
      this.anchors.push(
        new THREE.Vector3(c.min.x, ay, c.min.z), new THREE.Vector3(c.max.x, ay, c.min.z),
        new THREE.Vector3(c.min.x, ay, c.max.z), new THREE.Vector3(c.max.x, ay, c.max.z),
        new THREE.Vector3(c.min.x, by, c.min.z), new THREE.Vector3(c.max.x, by, c.max.z)
      );
    }
    return m;
  };

  World.prototype.anchor = function (x, y, z) {
    this.anchors.push(new THREE.Vector3(x, y, z));
  };

  /* Lattice truss between two points (thin steel boxes, no colliders). */
  World.prototype.beam = function (a, b, thick, tex, color) {
    var dir = new THREE.Vector3().subVectors(b, a);
    var len = dir.length();
    var geo = new THREE.BoxGeometry(thick, thick, len);
    var mat = tex
      ? new THREE.MeshLambertMaterial({ map: texRepeat(tex, 1, Math.max(1, len / 6)), color: color || 0xffffff, flatShading: true })
      : new THREE.MeshLambertMaterial({ color: color || 0xddbb22, flatShading: true });
    var m = new THREE.Mesh(geo, mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.lookAt(b);
    this.group.add(m);
    return m;
  };

  /* Yellow tower crane: 4-post lattice mast, jib, counter-jib, hook. */
  World.prototype.crane = function (x, z, height, jib, rotY, baseY) {
    baseY = baseY || 0;
    var tex = TEX.truss();
    var half = 3.0, seg = 7.5;
    var i, h;
    var bottom = baseY, top = baseY + height;
    /* mast posts */
    for (i = 0; i < 4; i++) {
      var sx = (i & 1) ? half : -half, sz = (i & 2) ? half : -half;
      this.beam(new THREE.Vector3(x + sx, bottom, z + sz), new THREE.Vector3(x + sx, top, z + sz), 0.7, tex);
    }
    /* cross bracing */
    for (h = bottom; h < top - 1; h += seg) {
      var y0 = h, y1 = Math.min(h + seg, top);
      this.beam(new THREE.Vector3(x - half, y0, z - half), new THREE.Vector3(x + half, y1, z - half), 0.34, tex);
      this.beam(new THREE.Vector3(x + half, y0, z - half), new THREE.Vector3(x - half, y1, z - half), 0.34, tex);
      this.beam(new THREE.Vector3(x - half, y0, z + half), new THREE.Vector3(x + half, y1, z + half), 0.34, tex);
      this.beam(new THREE.Vector3(x + half, y0, z + half), new THREE.Vector3(x - half, y1, z + half), 0.34, tex);
      this.beam(new THREE.Vector3(x - half, y1, z - half), new THREE.Vector3(x - half, y0, z + half), 0.3, tex);
      this.beam(new THREE.Vector3(x + half, y1, z - half), new THREE.Vector3(x + half, y0, z + half), 0.3, tex);
      this.beam(new THREE.Vector3(x - half, y1, z - half), new THREE.Vector3(x + half, y1, z + half), 0.3, tex);
      this.beam(new THREE.Vector3(x + half, y1, z - half), new THREE.Vector3(x - half, y1, z + half), 0.3, tex);
    }
    /* jib (triangular lattice arm) */
    var jx = Math.cos(rotY), jz = Math.sin(rotY);
    var jibEnd = new THREE.Vector3(x + jx * jib, top, z + jz * jib);
    var jibIn = new THREE.Vector3(x - jx * 8, top, z - jz * 8);
    var apex = new THREE.Vector3(x, top + 4.2, z);
    this.beam(new THREE.Vector3(x, top, z), jibEnd, 0.6, tex);
    this.beam(new THREE.Vector3(x, top, z), jibIn, 0.6, tex);
    this.beam(apex, new THREE.Vector3(x + jx * jib * 0.55, top, z + jz * jib * 0.55), 0.4, tex);
    this.beam(apex, jibIn, 0.4, tex);
    this.beam(new THREE.Vector3(x, top, z), apex, 0.55, tex);
    for (i = 1; i <= 5; i++) {
      var t = i / 5;
      var px = x + jx * jib * t, pz = z + jz * jib * t;
      this.beam(new THREE.Vector3(px, top, pz), new THREE.Vector3(px - Math.cos(rotY + 1.2) * 1.4, top - 1.4, pz - Math.sin(rotY + 1.2) * 1.4), 0.24, tex);
    }
    /* hook cable + block */
    var hookX = x + jx * jib * 0.78, hookZ = z + jz * jib * 0.78;
    var cable = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(hookX, top, hookZ), new THREE.Vector3(hookX, top - 22, hookZ)]),
      new THREE.LineBasicMaterial({ color: 0x2a2b28 })
    );
    this.group.add(cable);
    this.box({ w: 1.6, h: 1.6, d: 1.6, x: hookX, y: top - 23, z: hookZ, color: 0x8d8f88, collide: false });
    /* cabinet at mast foot */
    this.box({ w: 3, h: 3.4, d: 2.4, x: x + half, y: bottom + 1.7, z: z, color: 0x3c4a52, collide: false });

    /* colliders: mast + jib slab, so you can fly between them but crash on steel */
    this.colliders.push({ min: new THREE.Vector3(x - half - 0.4, bottom, z - half - 0.4), max: new THREE.Vector3(x + half + 0.4, top, z + half + 0.4) });
    var jw = 1.2;
    this.colliders.push({
      min: new THREE.Vector3(Math.min(x, jibEnd.x) - jw, top - 0.9, Math.min(z, jibEnd.z) - jw),
      max: new THREE.Vector3(Math.max(x, jibEnd.x) + jw, top + 0.9, Math.max(z, jibEnd.z) + jw)
    });
    this.anchors.push(new THREE.Vector3(x + jx * jib, top + 0.5, z + jz * jib));
    this.anchors.push(apex.clone());
    this.anchors.push(new THREE.Vector3(x + half, top, z + half));
    this.anchors.push(new THREE.Vector3(x - half, top, z - half));
  };

  /* Flat span with piers, for the arch viaduct deck. */
  World.prototype.bridgeDeck = function (x, y, z, len, width, rotY) {
    var tex = TEX.brick();
    var w = Math.abs(Math.cos(rotY)) * len + Math.abs(Math.sin(rotY)) * width;
    var d = Math.abs(Math.sin(rotY)) * len + Math.abs(Math.cos(rotY)) * width;
    this.box({ w: w, h: 3.2, d: d, x: x, y: y, z: z, tex: tex, rx: w / 6, ry: 1, collide: true });
    /* parapet */
    this.box({ w: w, h: 1.6, d: 0.8, x: x, y: y + 2.2, z: z + d / 2 - 0.4, tex: tex, rx: w / 6, ry: 1, collide: false });
    this.box({ w: w, h: 1.6, d: 0.8, x: x, y: y + 2.2, z: z - d / 2 + 0.4, tex: tex, rx: w / 6, ry: 1, collide: false });
  };

  /* ------------------------------------------------------------- ground -- */
  DF.flatGround = function (world, size, tex, rgb, y) {
    var geo = new THREE.PlaneGeometry(size, size, 1, 1);
    var mat = new THREE.MeshLambertMaterial({ map: texRepeat(tex, size / 30, size / 30), color: rgb === undefined ? 0xffffff : rgb });
    var m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y === undefined ? 0 : y;
    world.group.add(m);
    return m;
  };

  /* Ridge-and-river valley floor (ss5).  Two walls of rock with a gorge. */
  DF.valleyGround = function (world, opts) {
    var len = opts.len || 1400, width = opts.width || 460;
    var segX = 56, segZ = 84;
    var geo = new THREE.PlaneGeometry(width, len, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var r = mulberry32(opts.seed || 77);
    var noiseA = [];
    for (var i = 0; i < 512; i++) noiseA.push(r());
    function n2(x, z) {
      var s = Math.sin(x * 0.012) * Math.cos(z * 0.009) + Math.sin(x * 0.031 + 1.7) * 0.45 * Math.cos(z * 0.02 - 0.6);
      return s;
    }
    var verge = opts.verge === undefined ? 26 : opts.verge;
    for (var v = 0; v < pos.count; v++) {
      var x = pos.getX(v), z = pos.getZ(v);
      var ax = Math.abs(x);
      var t = clamp((ax - verge) / (width * 0.34), 0, 1);
      var rise = Math.pow(t, 1.55) * (opts.height || 120);
      rise += n2(x, z) * (6 + t * 34);
      var bed = -4 - 3 * Math.cos(z * 0.004) - (1 - t) * 2;
      var y = bed + rise;
      if (ax < verge) y = bed - (1 - ax / verge) * 3.2;
      pos.setY(v, y);
    }
    geo.computeVertexNormals();
    var tex = texRepeat(TEX.valley(), width / 26, len / 26);
    var mat = new THREE.MeshLambertMaterial({ map: tex, color: opts.tint === undefined ? 0xffffff : opts.tint, flatShading: true });
    var m = new THREE.Mesh(geo, mat);
    world.group.add(m);

    /* river ribbon down the middle */
    var rgeo = new THREE.PlaneGeometry(verge * 1.5, len, 1, 1);
    rgeo.rotateX(-Math.PI / 2);
    var rmat = new THREE.MeshLambertMaterial({ color: 0x35566b, flatShading: true });
    var river = new THREE.Mesh(rgeo, rmat);
    river.position.y = -6.4;
    world.group.add(river);
    return m;
  };

  /* ------------------------------------------------------ checkpoint ring -- */
  DF.ringTextures = (function () {
    var cache = null;
    return function () {
      if (cache) return cache;
      function target(bands) {
        var c = document.createElement('canvas'); c.width = c.height = 128;
        var g = c.getContext('2d');
        g.clearRect(0, 0, 128, 128);
        g.translate(64, 64);
        for (var i = 0; i < bands.length; i++) {
          var b = bands[i];
          g.beginPath(); g.arc(0, 0, b[1], 0, Math.PI * 2);
          g.fillStyle = b[0]; g.fill();
        }
        var t = new THREE.CanvasTexture(c);
        t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
        t.generateMipmaps = false;
        return t;
      }
      cache = {
        hot: target([['#ff9a20', 64], ['#ffffff', 48], ['#ff7a10', 34], ['#3a1a06', 22], ['#0a0a0a', 14]]),
        finish: target([['#ffe14d', 64], ['#ffffff', 46], ['#ffc21f', 32], ['#2a2208', 20], ['#0a0a0a', 12]])
      };
      return cache;
    };
  })();

  DF.addRing = function (world, pos, dir, radius, finish) {
    var texs = DF.ringTextures();
    var geo = new THREE.CircleGeometry(radius, 24);
    var mat = new THREE.MeshBasicMaterial({
      map: finish ? texs.finish : texs.hot,
      transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: true
    });
    var disc = new THREE.Mesh(geo, mat);
    disc.position.copy(pos);
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    disc.quaternion.copy(q);
    world.group.add(disc);
    var ring = { pos: pos.clone(), dir: dir.clone().normalize(), radius: radius, mesh: disc, passed: false, finish: !!finish };
    world.rings.push(ring);
    return ring;
  };

  /* ------------------------------------------------------------ missile -- */
  DF.makeMissile = function (opt) {
    opt = opt || {};
    var bodyCol = opt.body || 0xc9cdd2;
    var finCol = opt.fins || 0x3a3f46;
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshLambertMaterial({ color: bodyCol });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2f343a, flatShading: true });
    var finMat = new THREE.MeshLambertMaterial({ color: finCol, flatShading: true });
    var bandMat = new THREE.MeshLambertMaterial({ color: 0x8f959b });

    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 4.4, 10, 1, false), bodyMat);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.2;
    g.add(body);

    /* rounded bullet nose, slightly narrower than the body */
    var prof = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.90, 0)];
    for (var pi = 1; pi <= 7; pi++) {
      var pt = pi / 7;
      prof.push(new THREE.Vector2(0.90 * Math.cos(pt * Math.PI * 0.5), pt * 1.55));
    }
    var nose = new THREE.Mesh(new THREE.LatheGeometry(prof, 12), darkMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 2.38;
    g.add(nose);

    /* red tip dot */
    var dot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 4), new THREE.MeshBasicMaterial({ color: 0xd3231c }));
    dot.position.z = 4.0;
    g.add(dot);

    var tail = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.62, 0.9, 10, 1, false), bandMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -2.25;
    g.add(tail);

    var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.42, 0.55, 10, 1, true), darkMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = -2.72;
    g.add(nozzle);
    var glow = new THREE.Mesh(new THREE.CircleGeometry(0.40, 10),
      new THREE.MeshBasicMaterial({ color: 0xff8a10 }));
    glow.position.z = -3.0;
    glow.rotation.y = Math.PI;
    g.add(glow);
    g.userData.glow = glow;

    var rear = new THREE.Mesh(new THREE.CircleGeometry(0.90, 10), darkMat);
    rear.position.z = -2.02;
    rear.rotation.y = Math.PI;
    g.add(rear);

    /* grey band details */
    for (var i = 0; i < 2; i++) {
      var b = new THREE.Mesh(new THREE.CylinderGeometry(0.925, 0.925, 0.20, 10, 1, true), bandMat);
      b.rotation.x = Math.PI / 2;
      b.position.z = -0.6 - i * 1.0;
      g.add(b);
    }

    /* four cross fins near the tail */
    for (var f = 0; f < 4; f++) {
      var fin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 1.35), finMat);
      var a = f * Math.PI / 2 + Math.PI / 4;
      fin.position.set(Math.cos(a) * 1.0, Math.sin(a) * 1.0, -1.45);
      fin.rotation.z = a;
      g.add(fin);
    }

    /* sticker decal on both sides */
    if (opt.stickerTex) {
      var dmat = new THREE.MeshBasicMaterial({ map: opt.stickerTex, transparent: true, depthWrite: false });
      [1, -1].forEach(function (s) {
        var plane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), dmat);
        plane.position.set(0.9 * s, 0.18, 1.1);
        plane.rotation.y = s * Math.PI / 2;
        g.add(plane);
      });
    }

    g.userData.nozzle = new THREE.Vector3(0, 0, -2.9);
    return g;
  };

  /* --------------------------------------------------------- voxel trail -- */
  DF.VoxelTrail = function (scene, max) {
    this.max = max || 190;
    this.scene = scene;
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.mats = {
      yellow: new THREE.MeshBasicMaterial({ color: 0xffdc3c }),
      orange: new THREE.MeshBasicMaterial({ color: 0xff8c12 }),
      red: new THREE.MeshBasicMaterial({ color: 0xff5a06 }),
      white: new THREE.MeshBasicMaterial({ color: 0xe9e9e4 }),
      gray: new THREE.MeshBasicMaterial({ color: 0xbdbdb8 })
    };
    this.parts = [];
    for (var i = 0; i < this.max; i++) {
      var m = new THREE.Mesh(this.geo, this.mats.orange);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.parts.push({ mesh: m, life: 0, age: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3(), size: 1, smoke: false });
    }
    this.cursor = 0;
    this.acc = 0;
  };
  DF.VoxelTrail.prototype.clear = function () {
    for (var i = 0; i < this.parts.length; i++) { this.parts[i].life = 0; this.parts[i].mesh.visible = false; }
  };
  DF.VoxelTrail.prototype.emit = function (pos, dir, rate, dt, strength) {
    strength = strength || 1;
    this.acc += rate * dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      var p = this.parts[this.cursor];
      this.cursor = (this.cursor + 1) % this.parts.length;
      p.age = 0;
      p.life = 0.42 + Math.random() * 0.42;
      p.smoke = Math.random() < 0.13;
      p.size = 0.16 + Math.random() * 0.20;
      p.mesh.position.copy(pos);
      p.mesh.position.x += (Math.random() - 0.5) * 0.7;
      p.mesh.position.y += (Math.random() - 0.5) * 0.7;
      p.mesh.position.z += (Math.random() - 0.5) * 0.7;
      p.vel.copy(dir).multiplyScalar(-(7 + Math.random() * 9) * strength);
      p.vel.x += (Math.random() - 0.5) * 3.4;
      p.vel.y += (Math.random() - 0.35) * 2.2;
      p.vel.z += (Math.random() - 0.5) * 3.4;
      p.spin.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
      p.mesh.visible = true;
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    }
  };
  DF.VoxelTrail.prototype.update = function (dt) {
    for (var i = 0; i < this.parts.length; i++) {
      var p = this.parts[i];
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= p.life) { p.mesh.visible = false; continue; }
      var t = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - Math.min(1, dt * 2.4));
      p.vel.y += dt * 3.2 * t;
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      var s = p.size * (0.55 + t * 0.95);
      if (p.smoke) {
        s *= 1.1;
        p.mesh.material = t > 0.55 ? this.mats.gray : this.mats.white;
      } else if (t < 0.22) {
        p.mesh.material = this.mats.yellow;
      } else if (t < 0.5) {
        p.mesh.material = this.mats.orange;
      } else {
        p.mesh.material = this.mats.red;
      }
      if (t > 0.75 && !p.smoke) { p.mesh.material = this.mats.orange; s *= 0.7; }
      p.mesh.scale.setScalar(s);
      /* never let a cube smear across the lens: drop the ones right in front */
      if (window.__dfCam) {
        var cd = p.mesh.position.distanceToSquared(window.__dfCam.position);
        if (cd < 150) { p.mesh.visible = false; continue; }
      }
    }
  };
  DF.VoxelTrail.prototype.setVisible = function (v) {
    for (var i = 0; i < this.parts.length; i++) if (!v) this.parts[i].mesh.visible = false;
  };

  /* ------------------------------------------------------ post process ---- */
  DF.Post = function (renderer, w, h) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false
    });
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.rt.texture },
        uAberr: { value: 1.0 },
        uVig: { value: 1.0 }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform float uAberr; uniform float uVig; varying vec2 vUv;',
        'void main(){',
        '  vec2 d = vUv - 0.5;',
        '  float r2 = dot(d, d);',
        '  vec2 off = d * (0.0022 + 0.030 * r2) * uAberr;',
        '  vec3 c;',
        '  c.r = texture2D(tDiffuse, vUv + off).r;',
        '  c.g = texture2D(tDiffuse, vUv).g;',
        '  c.b = texture2D(tDiffuse, vUv - off).b;',
        '  c *= 1.0 - 0.05 * step(0.5, fract(gl_FragCoord.y * 0.5));',
        '  float v = length(d) * 1.12;',
        '  c *= 1.0 - (0.42 * uVig) * pow(min(1.0, v), 3.0);',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  };
  DF.Post.prototype.setSize = function (w, h) { this.rt.setSize(w, h); };
  DF.Post.prototype.render = function (scene, camera) {
    var r = this.renderer;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  };

  /* --------------------------------------------------------------- audio -- */
  DF.Sfx = function () {
    this.ctx = null;
    this.enabled = true;
    this.engineNode = null;
    this.started = false;
  };
  DF.Sfx.prototype.init = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { this.ctx = new AC(); } catch (e) { return false; }
    var ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.5 : 0.0;
    this.master.connect(ctx.destination);

    /* engine: filtered noise + saw rumble */
    var buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.6;
    var noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    var nf = ctx.createBiquadFilter();
    nf.type = 'lowpass'; nf.frequency.value = 640;
    var ng = ctx.createGain(); ng.gain.value = 0.35;
    noise.connect(nf); nf.connect(ng); ng.connect(this.master);
    noise.start();

    var osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 58;
    var of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 320;
    var og = ctx.createGain(); og.gain.value = 0.10;
    osc.connect(of); of.connect(og); og.connect(this.master);
    osc.start();

    this.engineNode = { noise: nf, noiseGain: ng, osc: osc, oscGain: og, oscFilter: of };
    return true;
  };
  DF.Sfx.prototype.setEnabled = function (v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.5 : 0.0;
  };
  DF.Sfx.prototype.engine = function (speed, thrust, slow) {
    if (!this.engineNode) return;
    var s = clamp(speed / 150, 0, 1);
    var t = this.ctx.currentTime;
    this.engineNode.osc.frequency.setTargetAtTime(48 + s * 62, t, 0.08);
    this.engineNode.oscFilter.frequency.setTargetAtTime(240 + s * 420, t, 0.1);
    this.engineNode.noise.frequency.setTargetAtTime(420 + s * 900, t, 0.1);
    this.engineNode.noiseGain.gain.setTargetAtTime((0.10 + s * 0.26) * (thrust ? 1.3 : 1), t, 0.12);
    this.engineNode.oscGain.gain.setTargetAtTime(0.05 + s * 0.09, t, 0.12);
  };
  DF.Sfx.prototype.tone = function (freq, dur, type, gain, slideTo) {
    if (!this.ctx) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain === undefined ? 0.22 : gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  };
  DF.Sfx.prototype.noiseBurst = function (dur, freq, gain, type) {
    if (!this.ctx) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq;
    var g = ctx.createGain(); g.gain.value = gain === undefined ? 0.5 : gain;
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  };
  DF.Sfx.prototype.honk = function () {
    if (!this.ctx) return;
    var ctx = this.ctx, t = ctx.currentTime;
    [233, 311].forEach(function (f) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.setValueAtTime(0.16, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.32);
    });
  };
  DF.Sfx.prototype.boost = function () { this.noiseBurst(0.42, 1500, 0.55, 'bandpass'); };
  DF.Sfx.prototype.grapple = function (on) {
    if (!this.ctx) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(on ? 900 : 520, t);
    o.frequency.exponentialRampToValueAtTime(on ? 260 : 1200, t + 0.18);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.22);
  };
  DF.Sfx.prototype.closeCall = function (mult) {
    this.tone(720 + Math.min(6, mult) * 90, 0.16, 'square', 0.16, 1180);
    this.tone(1440, 0.1, 'sine', 0.09);
  };
  DF.Sfx.prototype.checkpoint = function (finish) {
    if (finish) {
      this.tone(660, 0.16, 'square', 0.16);
      setTimeout(function () { }, 0);
    }
    this.tone(finish ? 880 : 620, 0.12, 'square', 0.14, finish ? 1320 : 880);
  };
  DF.Sfx.prototype.explode = function () {
    this.noiseBurst(0.9, 900, 0.85, 'lowpass');
    this.tone(120, 0.5, 'sawtooth', 0.2, 40);
  };
  DF.Sfx.prototype.chute = function () { this.noiseBurst(0.5, 2200, 0.3, 'bandpass'); };
  DF.Sfx.prototype.ui = function () { this.tone(420, 0.06, 'square', 0.07); };

})();
