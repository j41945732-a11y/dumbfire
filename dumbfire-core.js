/* =========================================================================
   DUMBFIRE — core
   Course math, world geometry, props, missile model, particles.
   Everything here runs offline with the local three.min.js in this folder.
   ========================================================================= */
(function (global) {
  'use strict';
  var THREE = global.THREE;
  var DF = {};
  global.DF = DF;

  var UP = new THREE.Vector3(0, 1, 0);

  /* ---------------- deterministic random ---------------- */
  DF.mulberry32 = function (a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  function rr(rnd, a, b) { return a + (b - a) * rnd(); }

  /* ---------------- themes ---------------- */
  DF.THEMES = {
    canyon: {
      skyTop: 0x4f8ec4, skyBot: 0xd8e8f3, fog: 0xb4cfe2, fogD: 0.0022,
      hemiSky: 0xcfe6f8, hemiGround: 0x6a5540, hemiI: 0.85,
      dir: 0xfff0d2, dirI: 0.95, dirPos: [-60, 90, -40],
      floor: [0x8a7a62, 0x6f6250], wall: [0xa8946f, 0x8a7659], rim: [0xc0ac86, 0x9e8a68],
      ring: 0xac9c82, ringEmi: 0x000000, block: 0x93836a,
      deco: 0xa9946f, decoGeo: 'rock', decoY: -22,
      dash: 0xded6c4, edge: 0x7d6d57,
      truss: 0x8d5a3a
    },
    neon: {
      skyTop: 0x0d0726, skyBot: 0x4a1a7a, fog: 0x341258, fogD: 0.0026,
      hemiSky: 0x9b7bff, hemiGround: 0x1a0c2e, hemiI: 0.95,
      dir: 0xff7ad8, dirI: 0.85, dirPos: [40, 60, 30],
      floor: [0x2e2358, 0x1d1540], wall: [0x3f2d74, 0x291c52], rim: [0x5b3ca0, 0x3c2672],
      ring: 0x45eaff, ringEmi: 0x22cce8, block: 0x453070,
      deco: 0x00d0ff, decoGeo: 'panel', decoY: -20,
      dash: 0x9cf8ff, edge: 0xff4fe0,
      truss: 0x1b1430
    },
    arctic: {
      skyTop: 0x8fc0e4, skyBot: 0xf2fbff, fog: 0xd8ecfa, fogD: 0.0026,
      hemiSky: 0xdff1ff, hemiGround: 0x94b6cc, hemiI: 0.95,
      dir: 0xffffff, dirI: 0.85, dirPos: [30, 90, 20],
      floor: [0xa9c7dd, 0x8fb2cb], wall: [0xd3e9f7, 0xb2cfe2], rim: [0xeefaff, 0xcfe6f3],
      ring: 0x9fc3dd, ringEmi: 0x000000, block: 0xbfd8e8,
      deco: 0xdcf1ff, decoGeo: 'ice', decoY: -22,
      dash: 0xffffff, edge: 0xbcdcef,
      truss: 0x7f9db1
    },
    cloud: {
      skyTop: 0x5aa8dd, skyBot: 0xe9f6ff, fog: 0xd6e9f7, fogD: 0.0024,
      hemiSky: 0xffffff, hemiGround: 0x9dbccf, hemiI: 1.0,
      dir: 0xfff6e0, dirI: 0.9, dirPos: [-40, 100, -30],
      floor: [0xb8cddd, 0x98b3c6], wall: [0xa9c4d8, 0x8aa8bd], rim: [0xdcecf7, 0xb8d0e0],
      ring: 0xd9e8f2, ringEmi: 0x335566, block: 0x9fb8ca,
      deco: 0xffffff, decoGeo: 'puff', decoY: -26,
      dash: 0xfff3cf, edge: 0xd3e6f3,
      truss: 0x7d97a8
    },
    volcano: {
      skyTop: 0x200806, skyBot: 0x9c3c16, fog: 0x632912, fogD: 0.0032,
      hemiSky: 0xff9a5a, hemiGround: 0x32110a, hemiI: 0.85,
      dir: 0xffc07a, dirI: 0.9, dirPos: [50, 70, -40],
      floor: [0x543630, 0x3a241f], wall: [0x6b3d34, 0x4a2a24], rim: [0x8c5140, 0x653a30],
      ring: 0x9a6150, ringEmi: 0x5a1c08, block: 0x6b3a30,
      deco: 0x6b3a2c, decoGeo: 'rock', decoY: -20,
      dash: 0xffb15c, edge: 0xff5a0a,
      truss: 0x3a201a
    }
  };

  /* ---------------- stages ---------------- */
  DF.STAGES = [
    {
      id: '01', name: 'CANYON RUN', theme: 'canyon', len: 1750, halfW: 30, halfH: 24, base: 82,
      P: { ax1: 16, fx1: 0.0090, px1: 0.7, ax2: 5, fx2: 0.0230, px2: 2.1, ay1: 9, fy1: 0.0060, py1: 1.3, ay2: 4, fy2: 0.0170, py2: 0.4 },
      ring: { gap: [76, 108], R: [12, 15], spread: 0.70 },
      block: { gap: [135, 205], w: [7, 11], h: [9, 15] },
      cp: [0.30, 0.58, 0.85], stars: [20.5, 23.2, 26.6], seed: 1101
    },
    {
      id: '02', name: 'NEON TUNNEL', theme: 'neon', len: 2050, halfW: 25, halfH: 21, base: 84,
      P: { ax1: 17, fx1: 0.0100, px1: 2.2, ax2: 6, fx2: 0.0240, px2: 0.3, ay1: 8, fy1: 0.0070, py1: 0.5, ay2: 4, fy2: 0.0190, py2: 1.9 },
      ring: { gap: [64, 94], R: [11, 14], spread: 0.76 },
      block: { gap: [115, 175], w: [8, 12], h: [10, 16] },
      cp: [0.28, 0.56, 0.84], stars: [24.6, 27.8, 32.0], seed: 2202
    },
    {
      id: '03', name: 'ARCTIC RIFT', theme: 'arctic', len: 2350, halfW: 24, halfH: 22, base: 82,
      P: { ax1: 15, fx1: 0.0100, px1: 1.1, ax2: 5, fx2: 0.0220, px2: 2.7, ay1: 12, fy1: 0.0075, py1: 2.4, ay2: 5, fy2: 0.0190, py2: 0.9 },
      ring: { gap: [66, 96], R: [11, 14], spread: 0.78 },
      block: { gap: [120, 185], w: [8, 12], h: [9, 15] },
      cp: [0.30, 0.60, 0.86], stars: [28.0, 31.6, 36.4], seed: 3303
    },
    {
      id: '04', name: 'CLOUD CITY', theme: 'cloud', len: 2600, halfW: 28, halfH: 24, base: 86,
      P: { ax1: 18, fx1: 0.0085, px1: 0.2, ax2: 6, fx2: 0.0220, px2: 1.7, ay1: 10, fy1: 0.0068, py1: 0.8, ay2: 4, fy2: 0.0180, py2: 2.2 },
      ring: { gap: [60, 90], R: [11, 13], spread: 0.80 },
      block: { gap: [105, 165], w: [9, 13], h: [10, 16] },
      cp: [0.29, 0.57, 0.85], stars: [31.3, 35.4, 40.7], seed: 4404
    },
    {
      id: '05', name: 'VOLCANO VENT', theme: 'volcano', len: 2950, halfW: 21, halfH: 19, base: 88,
      P: { ax1: 15, fx1: 0.0125, px1: 1.6, ax2: 5, fx2: 0.0280, px2: 0.6, ay1: 11, fy1: 0.0080, py1: 2.0, ay2: 5, fy2: 0.0200, py2: 1.1 },
      ring: { gap: [56, 84], R: [10, 13], spread: 0.84 },
      block: { gap: [98, 152], w: [8, 12], h: [9, 14] },
      cp: [0.27, 0.55, 0.83], stars: [33.0, 37.3, 42.9], seed: 5505
    }
  ];

  /* ---------------- path math ---------------- */
  DF.frameInto = function (s, P, pos, fwd, right, up) {
    var wx = P.ax1 * Math.sin(s * P.fx1 + P.px1) + P.ax2 * Math.sin(s * P.fx2 + P.px2);
    var wy = P.ay1 * Math.sin(s * P.fy1 + P.py1) + P.ay2 * Math.sin(s * P.fy2 + P.py2);
    var dx = P.ax1 * P.fx1 * Math.cos(s * P.fx1 + P.px1) + P.ax2 * P.fx2 * Math.cos(s * P.fx2 + P.px2);
    var dy = P.ay1 * P.fy1 * Math.cos(s * P.fy1 + P.py1) + P.ay2 * P.fy2 * Math.cos(s * P.fy2 + P.py2);
    pos.set(wx, wy, -s);
    fwd.set(dx, dy, -1).normalize();
    right.crossVectors(fwd, UP).normalize();
    up.crossVectors(right, fwd).normalize();
  };
  DF.centerAt = function (s, P) {
    return {
      x: P.ax1 * Math.sin(s * P.fx1 + P.px1) + P.ax2 * Math.sin(s * P.fx2 + P.px2),
      y: P.ay1 * Math.sin(s * P.fy1 + P.py1) + P.ay2 * Math.sin(s * P.fy2 + P.py2)
    };
  };

  /* ---------------- obstacle generation ---------------- */
  DF.genObstacles = function (stage) {
    var rnd = DF.mulberry32(stage.seed);
    var list = [];
    var cpS = stage.cp.map(function (f) { return Math.round(stage.len * f); });
    var lastRing = { ox: 0, oy: 0, s: 0 };
    var s = 150;

    /* minimum spacing so the missile can still change lane in time */
    var MIN_GAP = 84;

    function blocked(v, pad) {
      for (var i = 0; i < cpS.length; i++) if (Math.abs(v - cpS[i]) < (pad || 58)) return true;
      if (v > stage.len - 165) return true;
      for (var j = 0; j < list.length; j++) if (Math.abs(v - list[j].s) < MIN_GAP) return true;
      return false;
    }

    while (s < stage.len - 165) {
      var isRing = rnd() < 0.63;
      var gap = isRing
        ? rr(rnd, stage.ring.gap[0], stage.ring.gap[1])
        : rr(rnd, stage.block.gap[0], stage.block.gap[1]);
      s += gap;
      if (s > stage.len - 165) break;
      if (blocked(s)) continue;

      if (isRing) {
        var R = rr(rnd, stage.ring.R[0], stage.ring.R[1]);
        var slackX = Math.max(2, stage.halfW - R - 2);
        var slackY = Math.max(2, stage.halfH - R - 2);
        var ox = (rnd() * 2 - 1) * slackX * stage.ring.spread;
        var oy = (rnd() * 2 - 1) * slackY * stage.ring.spread;
        if (s - lastRing.s < 200) {
          /* keep the lateral demand reachable at base speed */
          var reach = (s - lastRing.s) / stage.base * 30;
          ox = Math.max(lastRing.ox - reach, Math.min(lastRing.ox + reach, ox));
          oy = Math.max(lastRing.oy - reach * 0.85, Math.min(lastRing.oy + reach * 0.85, oy));
          ox = Math.max(-slackX * stage.ring.spread, Math.min(slackX * stage.ring.spread, ox));
          oy = Math.max(-slackY * stage.ring.spread, Math.min(slackY * stage.ring.spread, oy));
        }
        var ob = { type: 'ring', s: s, ox: ox, oy: oy, R: R };
        list.push(ob); lastRing = ob;
      } else {
        var w = rr(rnd, stage.block.w[0], stage.block.w[1]);
        var h = rr(rnd, stage.block.h[0], stage.block.h[1]);
        var side = Math.floor(rnd() * 4);
        var bx = 0, by = 0;
        if (side === 0) { by = -stage.halfH + h / 2; bx = (rnd() * 2 - 1) * (stage.halfW - w / 2 - 3); }
        else if (side === 1) { by = stage.halfH - h / 2; bx = (rnd() * 2 - 1) * (stage.halfW - w / 2 - 3); }
        else if (side === 2) { bx = -stage.halfW + w / 2; by = (rnd() * 2 - 1) * (stage.halfH - h / 2 - 3); }
        else { bx = stage.halfW - w / 2; by = (rnd() * 2 - 1) * (stage.halfH - h / 2 - 3); }
        list.push({ type: 'block', s: s, ox: bx, oy: by, w: w, h: h });
      }
    }

    cpS.forEach(function (cs, i) {
      var rnd2 = DF.mulberry32(stage.seed + 91 * (i + 1));
      list.push({ type: 'cp', s: cs, ox: (rnd2() * 2 - 1) * 6, oy: (rnd2() * 2 - 1) * 5, R: 16, idx: i });
    });

    list.sort(function (a, b) { return a.s - b.s; });
    return list;
  };

  /* ---------------- geometry helpers ---------------- */
  function pushQuad(pos, col, a, b, c, d, ca, cb, cc, cd) {
    // a,b = near edge (left,right); c,d = far edge (left,right)
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    pos.push(b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
    col.push(cb.r, cb.g, cb.b, cd.r, cd.g, cd.b, cc.r, cc.g, cc.b);
  }

  function shade(c, f) { return new THREE.Color(c).multiplyScalar(f); }

  var _pos = new THREE.Vector3(), _fwd = new THREE.Vector3(), _rt = new THREE.Vector3(), _up = new THREE.Vector3();
  var _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

  function ribbonGeometry(stage, P, buildRow, sStart, sEnd, step) {
    var pos = [], col = [];
    var prev = null;
    var rnd = DF.mulberry32(stage.seed + 7);
    for (var s = sStart; s <= sEnd; s += step) {
      DF.frameInto(s, P, _pos, _fwd, _rt, _up);
      var row = buildRow(s, _pos, _rt, _up, rnd);
      if (prev) pushQuad(pos, col, prev.a, prev.b, row.a, row.b, prev.ca, prev.cb, row.ca, row.cb);
      prev = row;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  function makeEdgePoint(out, base, right, up, offX, offY) {
    return out.copy(base).addScaledVector(right, offX).addScaledVector(up, offY);
  }

  /* ---------------- world build ---------------- */
  DF.buildCourse = function (stage) {
    var th = DF.THEMES[stage.theme];
    var P = stage.P;
    var group = new THREE.Group();
    var disposables = [];
    var sEnd = stage.len + 340;

    /* sky dome */
    var skyGeo = new THREE.SphereGeometry(900, 24, 16);
    var skyMat = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(th.skyTop) },
        bottom: { value: new THREE.Color(th.skyBot) }
      },
      vertexShader:
        'varying float vH;void main(){vec4 wp=modelMatrix*vec4(position,1.0);vH=normalize(wp.xyz).y;gl_Position=projectionMatrix*viewMatrix*wp;}',
      fragmentShader:
        'uniform vec3 top;uniform vec3 bottom;varying float vH;void main(){float t=clamp(vH*0.5+0.5,0.0,1.0);t=pow(t,0.75);gl_FragColor=vec4(mix(bottom,top,t),1.0);}',
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    var sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    group.add(sky);
    disposables.push(skyGeo, skyMat);

    /* lights */
    var hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI);
    group.add(hemi);
    var dir = new THREE.DirectionalLight(th.dir, th.dirI);
    dir.position.set(th.dirPos[0], th.dirPos[1], th.dirPos[2]);
    group.add(dir);

    /* fog handled by scene (game sets it) */

    /* floor + walls in one mesh, vertex shaded */
    var matWorld = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    disposables.push(matWorld);

    var floorGeo = ribbonGeometry(stage, P, function (s, c, r, u) {
      var f = 0.82 + 0.26 * Math.abs(Math.sin(s * 0.113)) + 0.10 * Math.sin(s * 0.71);
      var base = new THREE.Color(th.floor[0]).lerp(new THREE.Color(th.floor[1]), Math.abs(Math.sin(s * 0.031)));
      if (stage.theme === 'volcano') base.lerp(new THREE.Color(0xff5410), 0.06 + 0.05 * Math.sin(s * 0.4));
      makeEdgePoint(_a, c, r, u, -stage.halfW, -stage.halfH);
      makeEdgePoint(_b, c, r, u, stage.halfW, -stage.halfH);
      return { a: _a.clone(), b: _b.clone(), ca: shade(base, f * 0.62), cb: shade(base, f * 0.62) };
    }, 0, sEnd, 6);
    var floorMesh = new THREE.Mesh(floorGeo, matWorld);
    group.add(floorMesh);
    disposables.push(floorGeo);

    /* left wall + right wall */
    [-1, 1].forEach(function (sign) {
      var geo = ribbonGeometry(stage, P, function (s, c, r, u) {
        var band = Math.abs(Math.sin(s * 0.21 + sign * 1.7));
        var f = 0.62 + 0.46 * band + 0.06 * Math.sin(s * 1.9);
        var base = new THREE.Color(th.wall[0]).lerp(new THREE.Color(th.wall[1]), Math.abs(Math.sin(s * 0.045 + sign)));
        makeEdgePoint(_a, c, r, u, sign * stage.halfW, -stage.halfH);
        makeEdgePoint(_b, c, r, u, sign * stage.halfW, stage.halfH);
        return {
          a: _a.clone(), b: _b.clone(),
          ca: shade(base, f * 0.55), cb: shade(base, f * 1.16)
        };
      }, 0, sEnd, 6);
      var m = new THREE.Mesh(geo, matWorld);
      group.add(m); disposables.push(geo);

      /* rim / overhang above the wall */
      var rimGeo = ribbonGeometry(stage, P, function (s, c, r, u) {
        var f = 0.80 + 0.28 * Math.abs(Math.sin(s * 0.06 + 1.2));
        var base = new THREE.Color(th.rim[0]).lerp(new THREE.Color(th.rim[1]), Math.abs(Math.cos(s * 0.05)));
        makeEdgePoint(_a, c, r, u, sign * stage.halfW, stage.halfH);
        makeEdgePoint(_b, c, r, u, sign * (stage.halfW - 7), stage.halfH + 9);
        return { a: _a.clone(), b: _b.clone(), ca: shade(base, f), cb: shade(base, f * 0.8) };
      }, 0, sEnd, 10);
      var rm = new THREE.Mesh(rimGeo, matWorld);
      group.add(rm); disposables.push(rimGeo);
    });

    /* centre dashes for speed read */
    var dashGeo = new THREE.BoxGeometry(1.5, 0.12, 6.0);
    var dashMat = new THREE.MeshBasicMaterial({ color: th.dash });
    disposables.push(dashGeo, dashMat);
    var dashCount = Math.floor(sEnd / 14);
    var dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
    var mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    for (var i = 0; i < dashCount; i++) {
      var ds = 10 + i * 14;
      DF.frameInto(ds, P, _pos, _fwd, _rt, _up);
      var p = _pos.clone().addScaledVector(_rt, 0).addScaledVector(_up, -stage.halfH + 0.1);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _fwd);
      mtx.compose(p, q, sc);
      dashes.setMatrixAt(i, mtx);
    }
    dashes.instanceMatrix.needsUpdate = true;
    group.add(dashes);
    disposables.push(dashes);

    /* girder frames spanning the corridor (depth + speed cues) */
    var frameCount = Math.floor(sEnd / 110);
    var frameGeo = new THREE.BoxGeometry(1, 1, 1);
    var frameMat = new THREE.MeshLambertMaterial({ color: th.truss });
    var lampMat = new THREE.MeshBasicMaterial({ color: th.dash });
    disposables.push(frameGeo, frameMat, lampMat);
    var girders = new THREE.InstancedMesh(frameGeo, frameMat, frameCount * 5);
    var lamps = new THREE.InstancedMesh(frameGeo, lampMat, frameCount * 2);
    var gi = 0, li = 0;
    var _back = new THREE.Vector3(), _basis = new THREE.Matrix4(), _q2 = new THREE.Quaternion();
    for (var fi = 0; fi < frameCount; fi++) {
      var fs = 40 + fi * 110;
      DF.frameInto(fs, P, _pos, _fwd, _rt, _up);
      _back.copy(_fwd).negate();
      _basis.makeBasis(_rt, _up, _back);
      _q2.setFromRotationMatrix(_basis);
      /* two posts */
      [-1, 1].forEach(function (sgn) {
        var p1 = _pos.clone().addScaledVector(_rt, sgn * (stage.halfW - 3.2));
        mtx.compose(p1, _q2, new THREE.Vector3(0.95, stage.halfH * 2, 0.95));
        girders.setMatrixAt(gi++, mtx);
        /* diagonal brace */
        var p2 = _pos.clone().addScaledVector(_rt, sgn * (stage.halfW - 3.2));
        p2.y += stage.halfH - 2.6;
        mtx.compose(p2, _q2, new THREE.Vector3(stage.halfW * 0.62, 0.55, 0.55));
        girders.setMatrixAt(gi++, mtx);
      });
      /* top beam */
      var pb = _pos.clone().addScaledVector(_up, stage.halfH - 0.9);
      mtx.compose(pb, _q2, new THREE.Vector3(stage.halfW * 2 + 0.8, 1.1, 1.3));
      girders.setMatrixAt(gi++, mtx);
      /* lamps under the beam */
      [-1, 1].forEach(function (sgn) {
        var pl = _pos.clone().addScaledVector(_rt, sgn * stage.halfW * 0.45).addScaledVector(_up, stage.halfH - 2.2);
        mtx.compose(pl, _q2, new THREE.Vector3(2.6, 0.26, 0.6));
        lamps.setMatrixAt(li++, mtx);
      });
    }
    girders.count = gi; lamps.count = li;
    girders.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    group.add(girders); group.add(lamps);
    disposables.push(girders, lamps);

    /* outside decoration */
    var decoGeo;
    if (th.decoGeo === 'rock') decoGeo = new THREE.DodecahedronGeometry(1, 0);
    else if (th.decoGeo === 'ice') decoGeo = new THREE.ConeGeometry(0.8, 2.2, 5);
    else if (th.decoGeo === 'panel') decoGeo = new THREE.BoxGeometry(0.6, 1.2, 2.4);
    else decoGeo = new THREE.IcosahedronGeometry(1, 1);
    var decoMat = new THREE.MeshLambertMaterial({ color: th.deco, emissive: th.decoGeo === 'panel' ? 0x0a5fa0 : 0x000000 });
    disposables.push(decoGeo, decoMat);
    var decoN = 150;
    var deco = new THREE.InstancedMesh(decoGeo, decoMat, decoN);
    var drnd = DF.mulberry32(stage.seed + 33);
    for (var k = 0; k < decoN; k++) {
      var ds2 = 30 + drnd() * (sEnd - 60);
      DF.frameInto(ds2, P, _pos, _fwd, _rt, _up);
      var side = drnd() < 0.5 ? -1 : 1;
      var off = stage.halfW + 9 + drnd() * 70;
      var dy = (drnd() * 2 - 1) * (stage.halfH + 26);
      var p2 = _pos.clone().addScaledVector(_rt, side * off).addScaledVector(_up, dy);
      var s3 = (0.9 + drnd() * 3.4) * (th.decoGeo === 'puff' ? 2.4 : 1);
      var rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(drnd() * 3, drnd() * 6, drnd() * 3));
      mtx.compose(p2, rot, new THREE.Vector3(s3, s3 * (th.decoGeo === 'puff' ? 0.8 : 1), s3));
      deco.setMatrixAt(k, mtx);
    }
    deco.instanceMatrix.needsUpdate = true;
    group.add(deco);
    disposables.push(deco);

    /* edge glow strips (neon + volcano) */
    if (stage.theme === 'neon' || stage.theme === 'volcano') {
      var glowMat = new THREE.MeshBasicMaterial({ color: th.edge, transparent: true, opacity: 0.85 });
      disposables.push(glowMat);
      [-1, 1].forEach(function (sgn) {
        var g2 = ribbonGeometry(stage, P, function (s, c, r, u) {
          var cc = new THREE.Color(th.edge);
          makeEdgePoint(_a, c, r, u, sgn * (stage.halfW - 0.6), -stage.halfH + 0.5);
          makeEdgePoint(_b, c, r, u, sgn * (stage.halfW - 2.2), -stage.halfH + 1.6);
          return { a: _a.clone(), b: _b.clone(), ca: cc, cb: cc };
        }, 0, sEnd, 12);
        group.add(new THREE.Mesh(g2, glowMat));
        disposables.push(g2);
      });
    }

    /* ------- obstacles ------- */
    var obstacles = DF.genObstacles(stage);
    var target = { s: stage.len, R: 15 };

    var ringGeo = new THREE.TorusGeometry(1, 0.12, 7, 26);
    disposables.push(ringGeo);
    var ringMat = new THREE.MeshStandardMaterial({
      color: th.ring, roughness: 0.72, metalness: 0.12,
      emissive: th.ringEmi, emissiveIntensity: stage.theme === 'neon' ? 1.4 : 0.6
    });
    var cpMat = new THREE.MeshStandardMaterial({ color: 0x2bd7ff, roughness: 0.35, metalness: 0.3, emissive: 0x0f9fc4, emissiveIntensity: 1.5 });
    var blockMat = new THREE.MeshStandardMaterial({ color: th.block, roughness: 0.85, metalness: 0.1 });
    disposables.push(ringMat, cpMat, blockMat);

    var qz = new THREE.Vector3(0, 0, 1);
    obstacles.forEach(function (ob) {
      DF.frameInto(ob.s, P, _pos, _fwd, _rt, _up);
      var p = _pos.clone().addScaledVector(_rt, ob.ox).addScaledVector(_up, ob.oy);
      if (ob.type === 'ring' || ob.type === 'cp') {
        var mesh = new THREE.Mesh(ringGeo, ob.type === 'cp' ? cpMat : ringMat);
        mesh.scale.setScalar(ob.R);
        mesh.quaternion.setFromUnitVectors(qz, _fwd);
        mesh.position.copy(p);
        group.add(mesh);
        ob.mesh = mesh;
      } else {
        var g3 = new THREE.BoxGeometry(ob.w, ob.h, 3.2);
        var m3 = new THREE.Mesh(g3, blockMat);
        m3.position.copy(p);
        m3.quaternion.setFromUnitVectors(qz, _fwd);
        group.add(m3);
        disposables.push(g3);
        ob.mesh = m3;
      }
    });

    /* ------- target ------- */
    var tgtGroup = new THREE.Group();
    DF.frameInto(stage.len, P, _pos, _fwd, _rt, _up);
    tgtGroup.position.copy(_pos);
    tgtGroup.quaternion.setFromUnitVectors(qz, _fwd);

    var tgtMat = new THREE.MeshStandardMaterial({ color: 0xff3a26, emissive: 0xff2200, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 });
    var tgtMatDim = new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    var coreMat = new THREE.MeshBasicMaterial({ color: 0xffd0c0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    disposables.push(tgtMat, tgtMatDim, coreMat);

    var tRing1 = new THREE.Mesh(new THREE.TorusGeometry(target.R, 0.85, 8, 34), tgtMat);
    var tRing2 = new THREE.Mesh(new THREE.TorusGeometry(target.R * 0.62, 0.5, 6, 28), tgtMat);
    var tCore = new THREE.Mesh(new THREE.CircleGeometry(target.R * 0.98, 30), coreMat);
    tCore.position.z = 0.1;
    var cross = new THREE.Group();
    for (var ci = 0; ci < 4; ci++) {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(0.35, target.R * 0.9, 0.35), tgtMatDim);
      bar.position.y = 0;
      bar.rotation.z = ci * Math.PI / 2;
      bar.position.x = Math.cos(ci * Math.PI / 2) * target.R * 0.72;
      bar.position.y = Math.sin(ci * Math.PI / 2) * target.R * 0.72;
      cross.add(bar);
    }
    var center = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), tgtMat);
    tgtGroup.add(tRing1, tRing2, tCore, cross, center);
    var tgtLight = new THREE.PointLight(0xff3b20, 2.2, 90, 2);
    tgtGroup.add(tgtLight);
    group.add(tgtGroup);
    target.group = tgtGroup;
    target.ring1 = tRing1;
    target.core = tCore;

    return {
      group: group, obstacles: obstacles, target: target, sky: sky,
      len: stage.len, halfW: stage.halfW, halfH: stage.halfH, P: P,
      theme: th,
      dispose: function () {
        disposables.forEach(function (d) { try { d.dispose(); } catch (e) { } });
      }
    };
  };

  /* ---------------- missile ---------------- */
  DF.SKINS = [
    { key: 'classic', name: 'CLASSIC', body: 0xf2f6fa, accent: 0xe23b25, decal: 'stripes', metal: 0.25, rough: 0.42, desc: '기본 흰색 + 레드' },
    { key: 'stealth', name: 'STEALTH', body: 0x4a5568, accent: 0x22d3ee, decal: 'chevron', metal: 0.55, rough: 0.35, desc: '무광 회색 + 시안' },
    { key: 'gold', name: 'GOLD RUSH', body: 0xf0c14b, accent: 0x2a2118, decal: 'hazard', metal: 0.75, rough: 0.28, desc: '금색 기체' },
    { key: 'toxic', name: 'TOXIC', body: 0x1b2318, accent: 0x9bff3c, decal: 'stripes', metal: 0.35, rough: 0.5, desc: '블랙 + 라임' },
    { key: 'cobalt', name: 'COBALT', body: 0x1f4fd8, accent: 0xf2f6fa, decal: 'chevron', metal: 0.5, rough: 0.36, desc: '코발트 블루' },
    { key: 'rust', name: 'REDLINE', body: 0xb3261a, accent: 0xffd24a, decal: 'hazard', metal: 0.4, rough: 0.45, desc: '레드 + 골드' }
  ];

  DF.skinByKey = function (key) {
    for (var i = 0; i < DF.SKINS.length; i++) if (DF.SKINS[i].key === key) return DF.SKINS[i];
    return DF.SKINS[0];
  };

  DF.buildMissile = function (skin) {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({
      color: skin.body, roughness: skin.rough, metalness: skin.metal
    });
    var accentMat = new THREE.MeshStandardMaterial({ color: skin.accent, roughness: 0.55, metalness: 0.2 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2229, roughness: 0.8, metalness: 0.35 });

    var bodyGeo = new THREE.CylinderGeometry(0.95, 1.05, 4.6, 18);
    bodyGeo.rotateX(-Math.PI / 2);
    var body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.z = 0.4;

    var noseGeo = new THREE.ConeGeometry(0.95, 2.2, 18);
    noseGeo.rotateX(-Math.PI / 2);
    var nose = new THREE.Mesh(noseGeo, bodyMat);
    nose.position.z = -2.6;

    var tailGeo = new THREE.CylinderGeometry(1.02, 0.84, 0.7, 18);
    tailGeo.rotateX(-Math.PI / 2);
    var tail = new THREE.Mesh(tailGeo, darkMat);
    tail.position.z = 2.9;

    var nozGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.5, 14);
    nozGeo.rotateX(-Math.PI / 2);
    var noz = new THREE.Mesh(nozGeo, darkMat);
    noz.position.z = 3.35;

    g.add(body, nose, tail, noz);

    /* fins */
    var finGeo = new THREE.BoxGeometry(0.1, 1.15, 1.15);
    for (var i = 0; i < 4; i++) {
      var fin = new THREE.Mesh(finGeo, accentMat);
      var ang = i * Math.PI / 2 + Math.PI / 4;
      fin.position.set(Math.cos(ang) * 0.95, Math.sin(ang) * 0.95, 2.35);
      fin.rotation.z = ang;
      fin.rotation.y = 0.16;
      g.add(fin);
      var canard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.55), accentMat);
      canard.position.set(Math.cos(ang) * 0.9, Math.sin(ang) * 0.9, -1.6);
      canard.rotation.z = ang;
      g.add(canard);
    }

    /* decal */
    if (skin.decal === 'stripes') {
      var st = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.2, 1.5), accentMat);
      st.position.z = 0.3;
      g.add(st);
      var st2 = st.clone(); st2.position.z = 1.5; g.add(st2);
    } else if (skin.decal === 'chevron') {
      for (var k = 0; k < 3; k++) {
        var cv = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.26, 0.42), accentMat);
        cv.position.z = -0.6 + k * 0.75;
        g.add(cv);
      }
    } else {
      for (var h = 0; h < 5; h++) {
        var hz = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.2, 0.34), h % 2 ? darkMat : accentMat);
        hz.position.z = -1.1 + h * 0.62;
        g.add(hz);
      }
    }

    /* flame */
    var flameGeo = new THREE.ConeGeometry(0.52, 2.5, 14, 1, true);
    flameGeo.rotateX(Math.PI / 2);
    var flameMat = new THREE.MeshBasicMaterial({
      color: 0xffa63a, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.z = 4.55;
    g.add(flame);

    var innerGeo = new THREE.ConeGeometry(0.26, 1.4, 12, 1, true);
    innerGeo.rotateX(Math.PI / 2);
    var innerMat = new THREE.MeshBasicMaterial({
      color: 0xfff2c4, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.z = 4.15;
    g.add(inner);

    var glow = new THREE.PointLight(0xff8a30, 0.5, 18, 2);
    glow.position.z = 4.0;
    g.add(glow);

    return {
      group: g, flame: flame, inner: inner, glow: glow,
      bodyMat: bodyMat, accentMat: accentMat
    };
  };

  /* ---------------- particles ---------------- */
  DF.makeSprite = function () {
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var ctx = c.getContext('2d');
    var grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  };

  DF.Trail = function (count) {
    count = count || 200;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3);
    var col = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      size: 2.4, map: DF.makeSprite(), vertexColors: true, transparent: true,
      opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    var data = [];
    for (var i = 0; i < count; i++) data.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, hot: 1 });
    var head = 0;
    for (var j = 0; j < count; j++) pos[j * 3 + 1] = -9999;

    return {
      object: points,
      emit: function (origin, fwd, rnd, hot) {
        var d = data[head];
        d.p.copy(origin);
        d.v.set((rnd() - 0.5) * 2.4, (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 2.4).addScaledVector(fwd, -9 - rnd() * 6);
        d.max = 0.65 + rnd() * 0.5;
        d.life = d.max;
        d.hot = hot === undefined ? 1 : hot;
        head = (head + 1) % count;
      },
      update: function (dt) {
        for (var k = 0; k < count; k++) {
          var d = data[k];
          var o = k * 3;
          if (d.life > 0) {
            d.life -= dt;
            d.p.addScaledVector(d.v, dt);
            d.v.multiplyScalar(1 - 1.6 * dt);
            var a = Math.max(0, d.life / d.max);
            pos[o] = d.p.x; pos[o + 1] = d.p.y; pos[o + 2] = d.p.z;
            col[o] = (1.0 * a) * d.hot;
            col[o + 1] = (0.72 * a * a) * d.hot;
            col[o + 2] = (0.42 * a * a * a) * d.hot;
          } else {
            pos[o + 1] = -9999;
            col[o] = col[o + 1] = col[o + 2] = 0;
          }
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      },
      reset: function () {
        for (var k = 0; k < count; k++) { data[k].life = 0; pos[k * 3 + 1] = -9999; }
        geo.attributes.position.needsUpdate = true;
      }
    };
  };

  DF.Explosion = function (count) {
    count = count || 240;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3);
    var col = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      size: 7, map: DF.makeSprite(), vertexColors: true, transparent: true,
      opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;

    var flashGeo = new THREE.SphereGeometry(1, 16, 12);
    var flashMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    var flash = new THREE.Mesh(flashGeo, flashMat);
    flash.visible = false;

    var light = new THREE.PointLight(0xff7a30, 0, 160, 2);

    var data = [];
    for (var i = 0; i < count; i++) data.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 });
    var active = false, t = 0;

    function reset() {
      for (var i = 0; i < count; i++) { pos[i * 3 + 1] = -9999; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; }
      flash.visible = false; flashMat.opacity = 0; light.intensity = 0;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
    reset();

    return {
      object: pts, flash: flash, light: light,
      burst: function (origin, rnd, power) {
        power = power || 1;
        pts.visible = true; flash.visible = true;
        active = true; t = 0;
        flash.position.copy(origin);
        light.position.copy(origin);
        light.intensity = 26 * power;
        flash.scale.setScalar(1);
        flashMat.opacity = 0.95;
        for (var i = 0; i < count; i++) {
          var d = data[i];
          d.p.copy(origin);
          var theta = rnd() * Math.PI * 2, phi = Math.acos(rnd() * 2 - 1), sp = (8 + rnd() * 42) * power;
          d.v.set(
            Math.sin(phi) * Math.cos(theta) * sp,
            Math.sin(phi) * Math.sin(theta) * sp * 0.9 + 4,
            Math.cos(phi) * sp
          );
          d.max = 0.75 + rnd() * 1.5;
          d.life = d.max;
        }
      },
      update: function (dt) {
        if (!active) return;
        t += dt;
        var fade = Math.max(0, 1 - t / 2.4);
        for (var i = 0; i < count; i++) {
          var d = data[i], o = i * 3;
          if (d.life > 0) {
            d.life -= dt;
            d.v.y -= 14 * dt;
            d.v.multiplyScalar(1 - 1.1 * dt);
            d.p.addScaledVector(d.v, dt);
            var a = Math.max(0, d.life / d.max);
            pos[o] = d.p.x; pos[o + 1] = d.p.y; pos[o + 2] = d.p.z;
            col[o] = 1.5 * a;
            col[o + 1] = 0.55 * a * a;
            col[o + 2] = 0.22 * a * a * a;
          } else {
            pos[o + 1] = -9999;
            col[o] = col[o + 1] = col[o + 2] = 0;
          }
        }
        flash.scale.setScalar(1 + t * 34);
        flashMat.opacity = Math.max(0, 0.95 * (1 - t / 0.45));
        light.intensity = Math.max(0, 26 * (1 - t / 0.7));
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        if (fade <= 0) { active = false; reset(); pts.visible = false; }
      },
      stop: function () { active = false; reset(); pts.visible = false; }
    };
  };
})(window);
