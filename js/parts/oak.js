/* Oak seedlings (Quercus robur / petraea), second or third season, as grown in the Future Forests chambers and beds.
   What makes them read as oak, taken from the site photos (DSC04467, 04496, 04506, 04517, 04524-27):
     1. a thin, nearly straight grey-brown stem that kinks slightly at every growth flush;
     2. leaves crowded into star-shaped whorls at the end of each flush, with bare stem between the tiers;
     3. large obovate leaves, narrow at the base and widest past the middle, with rounded lobes and a wavy, folded blade;
     4. a top rosette held more upright than the older, flatter, darker tiers below it;
     5. leaf colour that varies leaf by leaf: deep green, yellow-green, and a few tan or tan-tipped leaves;
     6. an orange strap tag looped round the stem base with its tail lying on the soil.
   Registers "oak" as an instanced plant: variants(opts) -> six {geometry, material, height}.
   opts.autumn 0..1 (default 0.25) moves more leaves to yellow and tan. opts.tag (default true) set false leaves the tag off. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, P = FF.PAL;
  const V = function (x, y, z) { return new T.Vector3(x, y, z); };
  const DEG = Math.PI / 180;

  /* ---- triangle collector: one bucket per colour, handed to FF.mergeGeos at the end ---- */
  function Builder() { this.buckets = {}; this.order = []; this.count = 0; this.maxY = 0; }
  Builder.prototype.tri = function (col, a, b, c) {
    const key = col.getHexString() + (col.r * 997 | 0);
    let bk = this.buckets[key]; if (!bk) { bk = this.buckets[key] = { color: col, pos: [] }; this.order.push(key); }
    bk.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); this.count++;
    this.maxY = Math.max(this.maxY, a.y, b.y, c.y);
  };
  Builder.prototype.geometry = function () {
    const self = this;
    return FF.mergeGeos(this.order.map(function (k) {
      const bk = self.buckets[k], g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(bk.pos), 3)); g.computeVertexNormals();
      return { geo: g, color: bk.color };
    }));
  };

  /* ---- colours (linear), all derived from the shared palette ---- */
  const C = {
    oak: FF.col(P.leafOak), light: FF.col(P.leafOakLight), tan: FF.col(P.leafOakTan), yellow: FF.col(P.leafYellow),
    bark: FF.col(P.barkOak), bud: FF.col(P.barkBirchYoung), orange: FF.col(P.orange)
  };
  C.deep = C.oak.clone().multiplyScalar(0.85);                 // old shaded leaves low on the stem
  C.twig = C.bark.clone().lerp(C.oak, 0.22);                   // this year's shoots are greener than the old stem
  C.soft = C.light.clone().lerp(C.oak, 0.3);                  // yellow-green, the commonest off-colour on site
  function mix(a, b, k) { return a.clone().lerp(b, Math.max(0, Math.min(1, k))); }

  /* Leaf colour. age 0 = newest flush at the top, 1 = oldest leaves low down. Returns {blade, tip}. */
  function leafColour(r, age, autumn, pale) {
    const u = r(), v = r(), w = r(), x = r();          // always four draws, so the plant keeps its shape whatever the season
    const pTan = 0.015 + 0.04 * age + autumn * autumn * (0.5 + 0.4 * age) + autumn * 0.06 * age;
    const pLight = 0.06 + 0.45 * autumn + (pale ? 0.7 : 0);
    let blade, kind;
    if (u < pTan && !pale) { blade = mix(C.tan, C.yellow, v * (0.25 + 0.5 * autumn)); kind = 2; }
    else if (u < pTan + pLight) { blade = mix(C.soft, C.yellow, v * (0.1 + 0.8 * autumn)); kind = 1; }
    else { blade = mix(mix(C.oak, C.deep, age * (0.35 + 0.5 * v)), C.light, (1 - age) * 0.28 * w); kind = 0; }
    blade.multiplyScalar(0.92 + 0.14 * w);
    /* a share of leaves brown from the tip, as in DSC04506 */
    let tip = blade;
    if (kind !== 2 && x < 0.06 + 0.3 * autumn + 0.08 * age) tip = mix(blade, C.tan, 0.7);
    return { blade: blade, tip: tip };
  }

  /* ---- one lobed leaf --------------------------------------------------------------------
     Local frame: x along the midrib (0 = base, L = tip), z across the blade, y the upper face.
     Each lobe is a triangle standing on the midrib; neighbours overlap, so their crossing edges make the rounded
     sinuses and the outline stays one piece. The blade is folded along the midrib, droops along its length and
     the lobe tips rise and fall alternately (the wavy margin). 8 to 14 triangles per leaf. */
  function leaf(B, r, o) {
    const L = o.L, hw = (o.W || L * 0.52) / 2, n = o.lobes || 3, fold = o.fold === undefined ? 0.2 : o.fold, droop = o.droop === undefined ? 0.22 : o.droop, wave = o.wave === undefined ? 0.022 : o.wave;
    const m = new T.Matrix4().makeRotationY(o.yaw);
    m.multiply(new T.Matrix4().makeRotationZ(o.pitch)).multiply(new T.Matrix4().makeRotationX(o.roll || 0)); m.setPosition(o.pos);
    const pt = function (t, w, dy) { return V(t * L, -droop * L * t * t + fold * Math.abs(w) + (dy || 0), w).applyMatrix4(m); };
    const t0 = n === 2 ? 0.36 : 0.28, t1 = n === 2 ? 0.68 : 0.72, s = (t1 - t0) / (n - 1), nb = o.blunt || 0;
    const chew = o.chew ? 1 + Math.floor(r() * (n * 2)) : 0;              // one lobe eaten away
    let k = 0;
    for (let side = -1; side <= 1; side += 2) for (let i = 0; i < n; i++) {
      k++; const jit = 0.9 + 0.2 * r(), up = ((i + (side > 0 ? 1 : 0)) % 2 ? 1 : -1) * wave * L * (0.5 + r());
      if (k === chew) continue;
      const tc = t0 + i * s, w = side * hw * jit * Math.min(0.12 + 1.6 * tc, 1.48 - 0.83 * tc);      // obovate: widest just past the middle
      const col = (i === n - 1) ? o.tip : o.col;
      /* the widest lobes get a blunt, two-cornered end: nb = 1 the middle lobe of each side, 2 the middle and upper lobes; the lowest stays a narrow wedge (cuneate base) */
      const isBlunt = n === 3 && ((nb >= 2 && i > 0) || (nb === 1 && i === 1));
      if (isBlunt) {
        const a = pt(tc - 0.9 * s, 0), b = pt(Math.min(0.93, tc + 0.9 * s), 0), c1 = pt(tc - 0.2 * s, w * 0.96, up), c2 = pt(tc + 0.3 * s, w, up);
        if (side > 0) { B.tri(col, a, b, c2); B.tri(col, a, c2, c1); } else { B.tri(col, a, c2, b); B.tri(col, a, c1, c2); }
      } else {
        const a = pt(i === 0 ? 0 : tc - 1.35 * s, 0), b = pt(Math.min(0.93, tc + 1.3 * s), 0), c = pt(tc + 0.1 * s, w, up);
        if (side > 0) B.tri(col, a, b, c); else B.tri(col, a, c, b);
      }
    }
    /* terminal lobe: a blunt kite folded on the midrib */
    const mk = pt(t1 - 0.06, 0), ap = pt(1, 0), kw = hw * 0.56, tk = 0.885;
    B.tri(o.tip, mk, ap, pt(tk, kw)); B.tri(o.tip, mk, pt(tk, -kw), ap);
  }

  /* A whorl: n leaves radiating from one point on a shoot. elev0..elev1 is the range of leaf angle above horizontal
     (first leaf lowest), so a top rosette opens like a star and an old tier lies flat or hangs. pw > 1 keeps most of the whorl low. */
  function whorl(B, r, o) {
    const n = o.n, a0 = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0.5, yaw = a0 + i * 2.39996 + (r() - 0.5) * 0.5;   // golden angle keeps neighbours apart
      const L = o.L * (0.78 + 0.34 * r()) * (1 - 0.22 * f * (o.shrink === undefined ? 1 : o.shrink));
      const c = leafColour(r, o.age, o.autumn, o.pale);
      const pos = o.at.clone().addScaledVector(o.axis, -(1 - f) * (o.spread === undefined ? 0.014 : o.spread));
      leaf(B, r, { pos: pos, yaw: yaw, pitch: (o.elev0 + (o.elev1 - o.elev0) * Math.pow(f, o.pw || 1.7) + (r() - 0.5) * 12) * DEG, roll: (r() - 0.5) * 0.8, L: L, W: L * (0.48 + 0.1 * r()),
        lobes: L > 0.06 ? 3 : 2, blunt: o.blunt, droop: (o.droop === undefined ? 0.2 : o.droop) + 0.2 * r(), col: c.blade, tip: c.tip, chew: r() < (o.chew || 0.08) });
    }
  }

  /* A shoot: a tapered prism through pts. Returns nothing; colour runs from c0 at the base to c1 at the tip. */
  function shoot(B, pts, r0, r1, sides, c0, c1) {
    const rings = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const t = V(0, 0, 0); if (i > 0) t.add(pts[i].clone().sub(pts[i - 1]).normalize()); if (i < n - 1) t.add(pts[i + 1].clone().sub(pts[i]).normalize()); t.normalize(); if (i === 0 && pts[0].y === 0) t.set(0, 1, 0);          // a shoot that starts at the soil is cut off flat
      const u = V(1, 0, 0).cross(t); if (u.lengthSq() < 0.01) u.set(0, 0, 1).cross(t); u.normalize(); const w = t.clone().cross(u);
      const rad = r0 + (r1 - r0) * (i / (n - 1)), ring = [];
      for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2 + i * 0.4; ring.push(pts[i].clone().addScaledVector(u, Math.cos(a) * rad).addScaledVector(w, Math.sin(a) * rad)); }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) { const col = mix(c0, c1, (i + 0.5) / (n - 1));
      for (let j = 0; j < sides; j++) { const a = rings[i][j], b = rings[i][(j + 1) % sides], c = rings[i + 1][(j + 1) % sides], d = rings[i + 1][j]; B.tri(col, a, c, b); B.tri(col, a, d, c); } }
  }

  /* Terminal bud cluster: the red-brown knot at the centre of every rosette. */
  function bud(B, at, axis, size) {
    const u = V(1, 0, 0).cross(axis); if (u.lengthSq() < 0.01) u.set(0, 0, 1); u.normalize(); const w = axis.clone().cross(u), p = [];
    for (let j = 0; j < 3; j++) { const a = j / 3 * Math.PI * 2; p.push(at.clone().addScaledVector(u, Math.cos(a) * size * 0.45).addScaledVector(w, Math.sin(a) * size * 0.45)); }
    const tip = at.clone().addScaledVector(axis, size);
    for (let j = 0; j < 3; j++) B.tri(C.bud, p[j], tip, p[(j + 1) % 3]);
  }

  /* Orange strap tag: a loose loop round the stem base and a flat tail about 0.15 m long on the soil. */
  function tag(B, r, az) {
    const d = V(Math.cos(az), 0, Math.sin(az)), s = V(-d.z, 0, d.x), R = 0.02, bandH = 0.016, wd = 0.019, c = d.clone().multiplyScalar(0.008), N = 6, lo = [], hi = [];
    for (let j = 0; j < N; j++) { const a = az + (j + 0.5) / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), lift = 0.002 + 0.006 * (1 - Math.cos(a - az));
      lo.push(V(c.x + x * R, lift, c.z + z * R)); hi.push(V(c.x + x * R * 1.12, lift + bandH, c.z + z * R * 1.12)); }
    for (let j = 0; j < N; j++) { const k = (j + 1) % N, col = C.orange; B.tri(col, lo[j], hi[k], lo[k]); B.tri(col, lo[j], hi[j], hi[k]); }
    /* tail: leaves the loop, drops to the soil, runs out with a slight sideways set and a lifted end */
    const bend = (r() - 0.5) * 0.5, len = 0.14 + 0.03 * r(), d2 = V(Math.cos(az + bend), 0, Math.sin(az + bend)), s2 = V(-d2.z, 0, d2.x);
    const p0 = c.clone().addScaledVector(d, R * 0.95).setY(0.011), p1 = p0.clone().addScaledVector(d, 0.03).setY(0.0045), p2 = p1.clone().addScaledVector(d2, len - 0.03).setY(0.0045 + 0.006 * r());
    const e = function (p, sv, k) { return p.clone().addScaledVector(sv, k * wd / 2); };
    const a0 = e(p0, s, -1), a1 = e(p0, s, 1), b0 = e(p1, s, -1), b1 = e(p1, s, 1), c0 = e(p2, s2, -1), c1 = e(p2, s2, 1);
    B.tri(C.orange, a0, b1, a1); B.tri(C.orange, a0, b0, b1); B.tri(C.orange, b0, c1, b1); B.tri(C.orange, b0, c0, c1);
  }

  /* ---- the six seedlings ---------------------------------------------------------------------
     h: finished height (m). lean: [bearing deg, sideways drift of the tip as a fraction of h]. bare: fraction of the stem with no leaves.
     tiers: growth flushes from the bottom up, f = position on the stem (0..1), n = leaves in the whorl, L = leaf length (m),
            extra = single leaves on the internode below, side = {az deg, len m, elev deg, n, L} a side shoot from this node.
     top: the terminal rosette {n, L, pale, extra}. fork: a second leader {f, az, len} that rises nearly as high as the first. */
  const SPECS = [
    { h: 0.22, seed: 11, blunt: 2, lean: [40, 0.06], tiers: [{ f: 0.50, n: 4, L: 0.095, extra: 1 }], top: { n: 7, L: 0.11 }, tagAz: 200 },
    { h: 0.30, seed: 23, blunt: 2, lean: [150, 0.20], tiers: [{ f: 0.38, n: 3, L: 0.095, extra: 0 }, { f: 0.68, n: 5, L: 0.105, extra: 1 }], top: { n: 6, L: 0.10, pale: true }, tagAz: 20 },
    { h: 0.38, seed: 37, blunt: 2, lean: [300, 0.10], tiers: [{ f: 0.28, n: 3, L: 0.09, extra: 0 }, { f: 0.50, n: 4, L: 0.105, extra: 1 }, { f: 0.77, n: 4, L: 0.10, extra: 1 }], top: { n: 7, L: 0.105 },
      fork: { f: 0.50, az: 110, len: 0.17, n: 7, L: 0.10 }, tagAz: 250 },
    { h: 0.46, seed: 41, blunt: 1, lean: [80, 0.07], tiers: [{ f: 0.28, n: 3, L: 0.095, extra: 0 }, { f: 0.50, n: 5, L: 0.11, extra: 1, side: { az: 200, len: 0.10, elev: 38, n: 5, L: 0.085 } },
      { f: 0.74, n: 5, L: 0.105, extra: 2, side: { az: 30, len: 0.08, elev: 45, n: 5, L: 0.08 } }], top: { n: 8, L: 0.10 }, tagAz: 120 },
    { h: 0.54, seed: 59, blunt: 1, lean: [220, 0.14], tiers: [{ f: 0.26, n: 3, L: 0.10, extra: 0, side: { az: 60, len: 0.19, elev: 42, n: 6, L: 0.095, mid: 3 } }, { f: 0.48, n: 5, L: 0.115, extra: 2 },
      { f: 0.72, n: 5, L: 0.105, extra: 2 }], top: { n: 7, L: 0.085, pale: true, extra: 2 }, tagAz: 330 },
    { h: 0.62, seed: 71, blunt: 1, lean: [10, 0.09], tiers: [{ f: 0.30, n: 3, L: 0.10, extra: 0 }, { f: 0.47, n: 5, L: 0.115, extra: 1 }, { f: 0.64, n: 5, L: 0.11, extra: 2, side: { az: 250, len: 0.09, elev: 40, n: 5, L: 0.085 } },
      { f: 0.82, n: 5, L: 0.10, extra: 2, side: { az: 100, len: 0.07, elev: 50, n: 4, L: 0.075 } }], top: { n: 8, L: 0.095, extra: 1 }, tagAz: 170 }
  ];

  function grow(sp, autumn, stemTop, withTag) {
    const B = new Builder(), r = FF.rng(sp.seed * 7919 + 13), la = sp.lean[0] * DEG, drift = sp.lean[1] * stemTop;
    /* stem path: base, each flush node (with a small kink), tip */
    const fs = [0].concat(sp.tiers.map(function (t) { return t.f; }), [1]), pts = []; let kx = 0, kz = 0;
    for (let i = 0; i < fs.length; i++) { const f = fs[i], lean = Math.pow(f, 1.4) * drift;
      if (i > 0 && i < fs.length - 1) { const ka = r() * Math.PI * 2, km = 0.004 + 0.007 * r(); kx += Math.cos(ka) * km; kz += Math.sin(ka) * km; }
      pts.push(V(Math.cos(la) * lean + kx, f * stemTop, Math.sin(la) * lean + kz)); }
    const rBase = 0.0022 + 0.005 * sp.h;
    shoot(B, pts, rBase, 0.0013, 4, C.bark, C.twig);
    const axisAt = function (i) { return pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(); };
    const nT = sp.tiers.length;
    for (let i = 0; i < nT; i++) {
      const t = sp.tiers[i], at = pts[i + 1], below = pts[i], age = 1 - (i + 0.5) / (nT + 1), ax = axisAt(i + 1);
      whorl(B, r, { blunt: sp.blunt, at: at, axis: ax, n: t.n, L: t.L, age: age, autumn: autumn, elev0: -24 + 14 * (1 - age), elev1: 26 + 12 * (1 - age), pw: 1, spread: 0.022, shrink: 0.4, chew: 0.14, droop: 0.3 });
      for (let e = 0; e < (t.extra || 0); e++) {            // single leaves on the upper part of the internode
        const f = 0.5 + 0.35 * r(), pos = below.clone().lerp(at, f), c = leafColour(r, Math.min(1, age + 0.1), autumn), L = t.L * (0.8 + 0.2 * r());
        leaf(B, r, { pos: pos, yaw: r() * Math.PI * 2, pitch: (4 + 18 * r()) * DEG, roll: (r() - 0.5) * 0.5, L: L, W: L * 0.5, lobes: 3, blunt: sp.blunt, droop: 0.32 + 0.2 * r(), col: c.blade, tip: c.tip, chew: r() < 0.15 });
      }
      if (t.side) {                                           // short side shoot, turning up toward the light, with its own rosette
        const s = t.side, az = s.az * DEG, el = s.elev * DEG, d1 = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), el2 = Math.min(80 * DEG, el + 26 * DEG), d2 = V(Math.cos(az) * Math.cos(el2), Math.sin(el2), Math.sin(az) * Math.cos(el2));
        const p1 = at.clone().addScaledVector(d1, s.len * 0.55), p2 = p1.clone().addScaledVector(d2, s.len * 0.45);
        shoot(B, [at.clone(), p1, p2], rBase * 0.5, 0.0011, 3, C.twig, C.twig);
        if (s.mid) whorl(B, r, { blunt: sp.blunt, at: p1, axis: d1, n: s.mid, L: s.L, age: age * 0.8, autumn: autumn, elev0: 0, elev1: 20, spread: 0.02, shrink: 0.3 });
        whorl(B, r, { blunt: sp.blunt, at: p2, axis: d2, n: s.n, L: s.L, age: age * 0.5, autumn: autumn, elev0: 2, elev1: 50, shrink: 1 });
        bud(B, p2, d2, 0.007);
      }
    }
    if (sp.fork) {                                            // second leader
      const k = sp.fork, i0 = sp.tiers.findIndex(function (t) { return t.f === k.f; }) + 1, at = pts[i0], az = k.az * DEG;
      const q1 = at.clone().add(V(Math.cos(az) * k.len * 0.32, k.len * 0.38, Math.sin(az) * k.len * 0.32)), q2 = q1.clone().add(V(Math.cos(az) * k.len * 0.08, k.len * 0.56, Math.sin(az) * k.len * 0.08));
      shoot(B, [at.clone(), q1, q2], rBase * 0.62, 0.0012, 3, C.twig, C.twig);
      whorl(B, r, { blunt: sp.blunt, at: q1, axis: V(0, 1, 0), n: 2, L: k.L, age: 0.5, autumn: autumn, elev0: 0, elev1: 18, spread: 0.02, shrink: 0.3 });
      whorl(B, r, { blunt: sp.blunt, at: q2, axis: V(0, 1, 0), n: k.n, L: k.L, age: 0.1, autumn: autumn, elev0: 2, elev1: 56, shrink: 1 });
      bud(B, q2, V(0, 1, 0), 0.008);
    }
    /* terminal rosette: lowest leaves near flat, the last ones standing up round the bud */
    const tip = pts[pts.length - 1], tax = axisAt(pts.length - 1);
    for (let e = 0; e < (sp.top.extra || 0); e++) {           // single leaves up the newest shoot
      const pos = pts[pts.length - 2].clone().lerp(tip, 0.35 + 0.4 * (e + r()) / sp.top.extra), c = leafColour(r, 0.1, autumn, sp.top.pale), L = sp.top.L * (0.85 + 0.2 * r());
      leaf(B, r, { pos: pos, yaw: r() * Math.PI * 2, pitch: (8 + 20 * r()) * DEG, roll: (r() - 0.5) * 0.6, L: L, W: L * 0.5, lobes: 3, blunt: sp.blunt, droop: 0.25 + 0.15 * r(), col: c.blade, tip: c.tip });
    }
    whorl(B, r, { blunt: sp.blunt, at: tip, axis: tax, n: sp.top.n, L: sp.top.L, age: 0, autumn: autumn, pale: sp.top.pale, elev0: 2, elev1: 58, shrink: 1, chew: 0.05 });
    bud(B, tip, tax, 0.009);
    if (withTag) tag(B, r, sp.tagAz * DEG);
    return B;
  }

  const cache = {};
  FF.register("oak", {
    info: { title: "Oak seedlings", blurb: "Pedunculate and sessile oak in their second or third season: a thin stem, whorls of lobed leaves at each growth flush, and an orange strap tag at the base.", dims: [0.3, 0.62, 0.3] },
    variants: function (opts) {
      opts = opts || {};
      const autumn = Math.max(0, Math.min(1, opts.autumn === undefined ? 0.25 : +opts.autumn)), withTag = opts.tag !== false, key = autumn.toFixed(3) + (withTag ? "t" : "n");
      if (cache[key]) return cache[key];
      const material = FF.stdMat("oak:plant", { vertexColors: true, side: T.DoubleSide, roughness: 0.82 });
      return (cache[key] = SPECS.map(function (sp) {
        /* the leaves stand above the stem tip, so fit the stem length until the whole plant is exactly sp.h tall */
        let top = sp.h * 0.85, B = null;
        for (let it = 0; it < 5; it++) { B = grow(sp, autumn, top, withTag); if (Math.abs(B.maxY - sp.h) < 0.0005) break; top += sp.h - B.maxY; }
        return { geometry: B.geometry(), material: material, height: sp.h, triangles: B.count };
      }));
    }
  });
})();
