/* Future Forests twin: birch seedlings (Betula pendula / pubescens), instanced plant part.
   Registers "birch" with variants(opts): seven whole-plant geometries, base at the origin, y up, each at most 800 triangles.
   Returns [{geometry, material, height, kind, name, triangles, leaves}] in the order of SPECS below; the material is shared by all seven.
     four "tall" chamber forms   0.95, 1.2, 1.5, 1.8 m : one whippy red-brown leader, fine ascending side branches on the lower two thirds,
                                                      a bare-looking upper whip carrying single alternate leaves, see-through crown
     three "bushy" open-bed forms 0.5, 0.75, 1.0 m    : shorter, wider, branched from low down, usually with a second ascending stem
   Every variant carries its orange strap tag: a loop round the stem base and a flat tail about 0.15 m long lying on the soil.
   opts.autumn 0..1 (default 0.25) moves leaves from green towards yellow; the shape does not change with it. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, P = FF.PAL;
  const V = function (x, y, z) { return new T.Vector3(x, y, z); };
  const UP = V(0, 1, 0), TAU = Math.PI * 2, DEG = Math.PI / 180;
  const BUDGET = 800;
  const lerp = function (a, b, k) { return a + (b - a) * k; };
  const clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  const mix = function (h1, h2, k) { return FF.col(h1).lerp(FF.col(h2), k); };

  /* ---- colour buckets: every triangle goes into one of these, then FF.mergeGeos paints each bucket ---- */
  function palette() {
    return {
      barkLow: mix(P.barkBirchYoung, P.barkOak, 0.25),           // red-brown lower stem
      barkMid: mix(P.barkBirchYoung, P.leafOakTan, 0.3),         // warmer, thinner bark higher up
      barkTip: mix(P.leafOakTan, P.leafBirch, 0.45),             // olive-green current-year whip
      twig: mix(P.barkBirchYoung, P.barkOak, 0.5),               // dark fine side branches
      petiole: mix(P.barkBirchYoung, P.leafBirchLight, 0.45),
      g0: mix(P.leafBirch, P.hedge, 0.6),                        // shaded, older leaves
      g1: mix(P.leafBirch, P.hedge, 0.18),
      g2: mix(P.leafBirch, P.leafBirchLight, 0.5),
      g3: FF.col(P.leafBirchLight),                              // young leaves at the tips
      y0: mix(P.leafBirchLight, P.leafYellow, 0.55),
      y1: FF.col(P.leafYellow),
      y2: mix(P.leafYellow, P.leafOakTan, 0.55),
      tag: FF.col(P.orange),
      tagDark: mix(P.orange, P.red, 0.35)
    };
  }

  function Builder() { this.b = {}; this.tris = 0; }
  Builder.prototype.tri = function (key, a, b, c, na, nb, nc) {
    const k = this.b[key] || (this.b[key] = { p: [], n: [] });
    if (!na) { na = nb = nc = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize(); }
    k.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); k.n.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z); this.tris++;
  };
  Builder.prototype.quad = function (key, a, b, c, d) { this.tri(key, a, b, c); this.tri(key, a, c, d); };
  Builder.prototype.geometry = function (pal) {
    const list = [];
    for (const key in this.b) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.b[key].p), 3));
      g.setAttribute("normal", new T.BufferAttribute(new Float32Array(this.b[key].n), 3));
      list.push({ geo: g, color: pal[key] });
    }
    const geo = FF.mergeGeos(list); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
  };

  /* ring of points round centre c, perpendicular to unit axis a; u x v = a so the winding below faces outward */
  function ring(c, a, r, sides, phase) {
    let u = V(1, 0, 0.3).addScaledVector(a, -(a.x + 0.3 * a.z)); if (u.lengthSq() < 1e-5) u = V(0, 0, 1).addScaledVector(a, -a.z);
    u.normalize(); const v = new T.Vector3().crossVectors(a, u), p = [], n = [];
    for (let i = 0; i < sides; i++) { const th = (phase || 0) + (i / sides) * TAU, d = u.clone().multiplyScalar(Math.cos(th)).addScaledVector(v, Math.sin(th)); n.push(d); p.push(c.clone().addScaledVector(d, r)); }
    return { p: p, n: n };
  }
  /* tapered tube through pts with radii; the last point is a closed tip */
  function tube(B, key, pts, radii, sides, keyOf) {
    let prev = null;
    for (let i = 0; i < pts.length; i++) {
      const a = new T.Vector3().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
      const k = keyOf ? keyOf(i) : key;
      if (i === pts.length - 1) { for (let j = 0; j < sides; j++) { const j2 = (j + 1) % sides; B.tri(k, prev.p[j], prev.p[j2], pts[i], prev.n[j], prev.n[j2], prev.n[j].clone().add(prev.n[j2]).addScaledVector(a, 0.6).normalize()); } break; }
      const rg = ring(pts[i], a, radii[i], sides, 0);
      if (prev) for (let j = 0; j < sides; j++) { const j2 = (j + 1) % sides; B.tri(k, prev.p[j], prev.p[j2], rg.p[j2], prev.n[j], prev.n[j2], rg.n[j2]); B.tri(k, prev.p[j], rg.p[j2], rg.p[j], prev.n[j], rg.n[j2], rg.n[j]); }
      prev = rg;
    }
  }
  function tubeTris(nPts, sides) { return (nPts - 2) * sides * 2 + sides; }

  /* ---- one birch leaf: a rhombic-ovate blade, broadest a third of the way up, folded a little along the midrib, tip curled down. 2 triangles (+1 for the petiole) ---- */
  function emitLeaf(B, lf, withPetiole) {
    const o = lf.out, a = lf.axis;
    const pd = o.clone().multiplyScalar(0.85).addScaledVector(a, 0.4).addScaledVector(UP, 0.2).normalize();
    const Q = lf.P.clone().addScaledVector(pd, withPetiole ? lf.pet : 0.004);
    const d = o.clone().multiplyScalar(0.8).addScaledVector(a, 0.3).addScaledVector(UP, -lf.droop).normalize();
    let n = UP.clone().addScaledVector(d, -UP.dot(d));
    if (n.lengthSq() < 0.04) n = o.clone().addScaledVector(d, -o.dot(d));
    n.normalize().applyAxisAngle(d, lf.roll);
    const S = new T.Vector3().crossVectors(d, n), L = lf.len, w = L * lf.wide;
    const M = Q.clone().addScaledVector(d, L * 0.27).addScaledVector(n, lf.fold * w);
    const Lp = M.clone().addScaledVector(S, -w), Rp = M.clone().addScaledVector(S, w), Tp = Q.clone().addScaledVector(d, L).addScaledVector(n, -lf.curl * L);
    B.tri(lf.key, Q, Rp, Tp); B.tri(lf.key, Q, Tp, Lp);
    if (withPetiole) B.tri("petiole", lf.P, Q.clone().addScaledVector(S, 0.0028), Q.clone().addScaledVector(S, -0.0028), n, n, n);
  }

  /* ---- the orange strap tag: a loose loop round the stem base, then a tail that twists flat and lies on the soil ---- */
  function addTag(B, stemR, az, R) {
    const dir = V(Math.cos(az), 0, Math.sin(az)), side = V(-Math.sin(az), 0, Math.cos(az));
    const lr = stemR + 0.013, w = 0.025, sides = 7;
    const c = dir.clone().multiplyScalar(lr - stemR - 0.002);              // the stem leans against the back of the loop
    const tiltAz = az + (R() - 0.5) * 1.5, tilt = 0.006 + R() * 0.006, y0 = 0.02 + R() * 0.008;
    const bot = [], top = [], nor = [];
    for (let i = 0; i < sides; i++) { const th = az + (i / sides) * TAU, d = V(Math.cos(th), 0, Math.sin(th)), dy = tilt * Math.cos(th - tiltAz), rr = lr * (1 + 0.12 * Math.cos(2 * (th - az)));
      bot.push(V(c.x + d.x * rr, y0 + dy, c.z + d.z * rr)); top.push(V(c.x + d.x * rr * 1.04, y0 + w + dy, c.z + d.z * rr * 1.04)); nor.push(d); }
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; B.tri("tag", bot[i], top[j], bot[j], nor[i], nor[j], nor[j]); B.tri("tag", bot[i], top[i], top[j], nor[i], nor[i], nor[j]); }
    /* tail: leaves the loop where it is furthest from the stem, twists from on-edge to flat within 5 cm, then lies on the soil with its end lifting slightly */
    const start = c.clone().addScaledVector(dir, lr * 1.1), bend = (R() - 0.5) * 0.5, len = 0.15 + R() * 0.03;
    const st = [[0, y0 + w * 0.5, 1], [0.03, 0.022, 0.55], [0.06, 0.009, 0], [len * 0.62, 0.007, 0], [len, 0.011 + R() * 0.01, 0]];
    let prev = null;
    for (let i = 0; i < st.length; i++) {
      const s = st[i][0], k = st[i][2], cen = start.clone().addScaledVector(dir, s).addScaledVector(side, bend * s * s / len); cen.y = st[i][1];
      const wv = UP.clone().multiplyScalar(k).addScaledVector(side, 1 - k).normalize().multiplyScalar(w * 0.5);
      const cur = [cen.clone().sub(wv), cen.clone().add(wv)];
      if (prev) B.quad(i === 1 ? "tagDark" : "tag", prev[0], prev[1], cur[1], cur[0]);
      prev = cur;
    }
  }
  const TAG_TRIS = 7 * 2 + 4 * 2;

  /* ---- the seven forms ---- */
  const SPECS = [
    /* tall chamber forms: narrow, a clear whip above the branches */
    { kind: "tall", height: 0.95, seed: 311, nBr: 13, zone: [0.10, 0.66], lenK: 0.34, ang: [46, 26], lean: 3.5, sway: 0.012, whip: 0.05, leaf: 0.058, space: 0.031, co: 0, maxTwigs: 3 },
    { kind: "tall", height: 1.2, seed: 727, nBr: 14, zone: [0.08, 0.62], lenK: 0.33, ang: [44, 25], lean: 5.5, sway: 0.02, whip: -0.04, leaf: 0.06, space: 0.034, co: 0, maxTwigs: 3 },
    { kind: "tall", height: 1.5, seed: 1291, nBr: 13, zone: [0.07, 0.60], lenK: 0.30, ang: [43, 24], lean: 2.5, sway: 0.016, whip: 0.07, leaf: 0.062, space: 0.046, co: 0.5, maxTwigs: 2 },
    { kind: "tall", height: 1.8, seed: 4253, nBr: 15, zone: [0.06, 0.58], lenK: 0.31, ang: [42, 22], lean: 4, sway: 0.014, whip: 0.05, leaf: 0.064, space: 0.05, co: 0, maxTwigs: 2 },
    /* bushy open-bed forms: wider, branched from the base, second ascending stem */
    { kind: "bushy", height: 0.5, seed: 97, nBr: 14, zone: [0.10, 0.80], lenK: 0.62, ang: [66, 34], lean: 6, sway: 0.03, whip: 0.05, leaf: 0.05, space: 0.026, co: 0.8, maxTwigs: 3 },
    { kind: "bushy", height: 0.75, seed: 1543, nBr: 14, zone: [0.08, 0.78], lenK: 0.56, ang: [64, 32], lean: 4, sway: 0.03, whip: -0.06, leaf: 0.053, space: 0.036, co: 0.74, maxTwigs: 3 },
    { kind: "bushy", height: 1.0, seed: 2817, nBr: 15, zone: [0.07, 0.76], lenK: 0.5, ang: [62, 30], lean: 5, sway: 0.025, whip: 0.06, leaf: 0.056, space: 0.04, co: 0.72, maxTwigs: 3 }
  ];

  /* Lay the plant out at the spec's leaf spacing, and open the spacing up step by step until the leaves fit the triangle budget without thinning. */
  function buildPlant(sp, autumn, pal) {
    let r = null;
    for (const m of [1, 1.12, 1.25, 1.4, 1.6, 1.85, 2.2]) { r = layout(sp, autumn, m); if (r.wanted * 2 <= r.room) break; }
    const geo = r.B.geometry(pal), k = sp.height / geo.boundingBox.max.y;      /* make the stated height exact */
    if (Math.abs(k - 1) > 1e-4) { geo.scale(k, k, k); geo.computeBoundingBox(); geo.computeBoundingSphere(); }
    return { geometry: geo, leaves: r.leaves, triangles: r.B.tris };
  }
  function layout(sp, autumn, spaceMult) {
    const R = FF.rng(sp.seed), C = FF.rng(sp.seed * 7 + 13), Lr = FF.rng(sp.seed * 3 + 5), rr = function (a, b) { return a + (b - a) * R(); }, lr = function (a, b) { return a + (b - a) * Lr(); };
    const space = sp.space * spaceMult;
    const B = new Builder(), h = sp.height, bushy = sp.kind === "bushy", top = h * 0.985;
    const leaves = [];

    /* leaf colour: mostly green, the young tip leaves lighter, yellowing starts low down and inside the crown */
    function leafKey(young, heightFrac) {
      const w = clamp01(1 - 0.6 * heightFrac - 0.4 * young), u = C(), v = C();
      const pY = Math.pow(autumn, 1.5) * (0.2 + 0.9 * w);
      if (u < pY) return v < 0.1 + 0.3 * autumn ? "y2" : v < 0.6 ? "y1" : "y0";
      if (young > 0.55) return v < 0.4 ? "g3" : "g2";
      const shift = autumn * 0.3;
      return v < 0.42 - shift ? "g0" : v < 0.86 - shift ? "g1" : v < 0.96 ? "g2" : "g3";
    }
    function leaf(Pt, axis, out, len, o) {
      leaves.push({ P: Pt, axis: axis, out: out, len: len, pri: o.pri, pet: o.pet || 0.012, droop: o.droop === undefined ? lr(0.15, 1.0) : o.droop, roll: lr(-1.1, 1.1), wide: lr(0.41, 0.48), fold: lr(0.08, 0.26), curl: lr(0.05, 0.22), key: leafKey(o.young || 0, Pt.y / h) });
    }

    /* leader: a slight lean, a slow sway and a whippy top */
    const leanAz = rr(0, TAU), swayAz = rr(0, TAU), whipAz = rr(0, TAU), ph = rr(0, TAU), lean = Math.tan(sp.lean * DEG);
    function leaderAt(t) {
      const s = sp.sway * Math.sin(t * 5.2 + ph) * t, wv = sp.whip * Math.pow(Math.max(0, t - 0.6) / 0.4, 2);
      return V(top * (lean * t * Math.cos(leanAz) + s * Math.cos(swayAz) + wv * Math.cos(whipAz)), top * t, top * (lean * t * Math.sin(leanAz) + s * Math.sin(swayAz) + wv * Math.sin(whipAz)));
    }
    function leaderTan(t) { return leaderAt(Math.min(1, t + 0.02)).sub(leaderAt(Math.max(0, t - 0.02))).normalize(); }
    const r0 = 0.0042 + 0.0024 * h, rTip = 0.0016;
    function stemR(t) { return rTip + (r0 - rTip) * Math.pow(1 - t, 0.85) + (t < 0.04 ? r0 * 0.3 * (1 - t / 0.04) : 0); }
    const nSeg = bushy ? 6 : (h > 1.3 ? 9 : 8), sSides = bushy ? 4 : 5, sp_ = [], sr = [];
    for (let i = 0; i <= nSeg; i++) { const t = i === 0 ? 0 : Math.pow(i / nSeg, 0.92); sp_.push(leaderAt(t)); sr.push(stemR(t)); }
    tube(B, null, sp_, sr, sSides, function (i) { const t = i / nSeg; return t < 0.42 ? "barkLow" : t < 0.74 ? "barkMid" : "barkTip"; });

    /* a side branch: ascending, turning up a little toward its tip, leaves alternating left and right, short leafy twigs on the longer ones */
    function branch(P0, dir, len, rb, o) {
      const side = new T.Vector3().crossVectors(dir, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
      const nrm = new T.Vector3().crossVectors(side, dir).normalize(), lift = o.lift, wob = rr(-0.05, 0.05);
      const at = function (s) { return P0.clone().addScaledVector(dir, len * s).addScaledVector(UP, lift * len * s * s).addScaledVector(side, wob * len * Math.sin(Math.PI * s)); };
      const tan = function (s) { return at(Math.min(1, s + 0.05)).sub(at(Math.max(0, s - 0.05))).normalize(); };
      const nP = len > 0.26 ? 4 : len > 0.11 ? 3 : 2, pts = [], rad = [];
      for (let i = 0; i < nP; i++) { const s = i / (nP - 1); pts.push(at(s)); rad.push(lerp(rb, 0.0013, Math.pow(s, 0.8))); }
      tube(B, o.key || "twig", pts, rad, 3);
      /* leaves */
      const ds = space / len; let sgn = Lr() < 0.5 ? 1 : -1;
      for (let s = Math.min(0.5, (o.bare || 0.05) / len) + ds * lr(0, 0.5); s < 0.93; s += ds * lr(0.8, 1.25)) {
        const e = lr(-0.5, 0.7), ta = tan(s), out = side.clone().multiplyScalar(sgn * Math.cos(e)).addScaledVector(nrm, Math.sin(e));
        leaf(at(s), ta, out, sp.leaf * lr(0.82, 1.15) * (1 - 0.3 * s), { pri: o.pri, young: s > 0.8 ? 0.6 : 0 }); sgn = -sgn;
      }
      const tt = tan(1);
      leaf(at(1), tt, tt, sp.leaf * lr(0.6, 0.8), { pri: o.pri, young: 1, droop: lr(-0.1, 0.25), pet: 0.006 });
      /* twigs */
      if (o.twigs !== false && len > 0.2) {
        const nT = Math.min(o.maxTwigs || 3, Math.floor(len / 0.13)); let tsg = R() < 0.5 ? 1 : -1;
        for (let k = 0; k < nT; k++) {
          const s = lerp(0.22, 0.72, (k + rr(0.2, 0.8)) / nT), ta = tan(s), tl = Math.max(0.07, len * rr(0.26, 0.4) * (1 - 0.45 * s));
          const td = ta.clone().multiplyScalar(0.7).addScaledVector(side, tsg * 0.62).addScaledVector(UP, 0.3).normalize();
          if (o.long) branch(at(s), td, tl * 1.3, rb * 0.55, { lift: 0.12, pri: 2, twigs: false, bare: 0.03 });
          else {
            const b0 = at(s), apex = b0.clone().addScaledVector(td, tl).addScaledVector(UP, tl * 0.08), rg = ring(b0, td, Math.max(0.0015, rb * 0.55 * (1 - s * 0.5)), 3, 0);
            for (let j = 0; j < 3; j++) B.tri("twig", rg.p[j], rg.p[(j + 1) % 3], apex, rg.n[j], rg.n[(j + 1) % 3], rg.n[j]);
            const ts = new T.Vector3().crossVectors(td, UP).normalize(), nL = Math.max(2, Math.round(tl / space)); let lsg = tsg;
            for (let q = 0; q < nL; q++) { const f = (q + 0.6) / (nL + 0.4); leaf(b0.clone().lerp(apex, f), td, ts.clone().multiplyScalar(lsg).addScaledVector(UP, lr(-0.2, 0.4)).normalize(), sp.leaf * lr(0.75, 1.05) * (1 - 0.25 * f), { pri: 2 }); lsg = -lsg; }
            leaf(apex, td, td, sp.leaf * lr(0.55, 0.75), { pri: 2, young: 1, droop: lr(-0.1, 0.2), pet: 0.005 });
          }
          tsg = -tsg;
        }
      }
    }

    /* side branches up the lower part of the leader, spiralling round it */
    const lo = sp.zone[0], hi = sp.zone[1]; let az = rr(0, TAU);
    const coIdx = sp.co ? (bushy ? 1 : 2) : -1;
    for (let i = 0; i < sp.nBr; i++) {
      const x = (i + rr(0.15, 0.85)) / sp.nBr, t = lerp(lo, hi, x), P0 = leaderAt(t);
      az += 2.39996 + rr(-0.45, 0.45);
      if (i === coIdx) {            /* the second ascending stem */
        const a = (bushy ? rr(24, 30) : rr(20, 25)) * DEG, dir = V(Math.sin(a) * Math.cos(az), Math.cos(a), Math.sin(a) * Math.sin(az));
        branch(P0, dir, sp.co * h * (1 - t) * 1.02, stemR(t) * 0.72, { lift: 0.16, pri: 1, key: "barkMid", long: true, maxTwigs: bushy ? 4 : 5, bare: 0.08 });
        continue;
      }
      const f = x < 0.22 ? lerp(0.62, 1, x / 0.22) : 1 - 0.84 * Math.pow((x - 0.22) / 0.78, bushy ? 1.15 : 0.9);
      const len = Math.max(0.05, sp.lenK * h * f * rr(0.72, 1.14));
      const a = (lerp(sp.ang[0], sp.ang[1], x) + rr(-7, 7)) * DEG, dir = V(Math.sin(a) * Math.cos(az), Math.cos(a), Math.sin(a) * Math.sin(az));
      branch(P0, dir, len, Math.min(stemR(t) * 0.62, 0.0024 + 0.0045 * len), { lift: bushy ? rr(0.1, 0.24) : rr(0.12, 0.26), pri: 1, maxTwigs: sp.maxTwigs, bare: bushy ? 0.03 : 0.06 });
    }

    /* single alternate leaves up the whip above the branches: big and drooping lower down, small and light at the very top */
    const step = (bushy ? 0.04 : 0.052) * Math.min(1.3, spaceMult) / h; let la = rr(0, TAU);
    for (let t = hi - 0.04 + step * lr(0.2, 0.8); t < 0.975; t += step * lr(0.85, 1.2)) {
      la += 2.39996 + lr(-0.5, 0.5);
      const young = clamp01((t - 0.86) / 0.12), big = (bushy ? 1.08 : 1.18) * (1 - 0.5 * young);
      leaf(leaderAt(t).addScaledVector(V(Math.cos(la), 0, Math.sin(la)), stemR(t) * 0.8), leaderTan(t), V(Math.cos(la), 0, Math.sin(la)), sp.leaf * big * lr(0.85, 1.12), { pri: 0, young: young, pet: lerp(0.02, 0.008, young), droop: lerp(lr(0.5, 1.2), lr(-0.5, 0.1), young) });
    }
    for (let k = 0; k < 2; k++) { la += Math.PI + lr(-0.4, 0.4); leaf(leaderAt(1), leaderTan(1), V(Math.cos(la), 0, Math.sin(la)), sp.leaf * lr(0.36, 0.48), { pri: 0, young: 1, pet: 0.003, droop: lr(-1.6, -1.0) }); }

    addTag(B, stemR(0.03), rr(0, TAU), R);

    /* spend what is left of the triangle budget: blades first (thinning the twig leaves if there are too many), then petioles from the leader outward */
    const room = BUDGET - B.tris, wanted = leaves.length; let n = wanted;
    if (n * 2 > room) { const keep = Math.floor(room / 2), order = leaves.map(function (l, i) { return i; }).sort(function (a, b) { return leaves[a].pri - leaves[b].pri || a - b; }).slice(0, keep).sort(function (a, b) { return a - b; }); const kept = order.map(function (i) { return leaves[i]; }); leaves.length = 0; Array.prototype.push.apply(leaves, kept); n = keep; }
    let pets = room - n * 2;
    const byPri = leaves.slice().sort(function (a, b) { return a.pri - b.pri; }), withPet = new Set();
    for (let i = 0; i < byPri.length && pets > 0; i++, pets--) withPet.add(byPri[i]);
    for (const lf of leaves) emitLeaf(B, lf, withPet.has(lf));
    return { B: B, leaves: n, wanted: wanted, room: room };
  }

  const cache = {};
  FF.register("birch", {
    info: {
      title: "Birch seedlings",
      blurb: "Silver and downy birch. In the chambers they are the tall ones: a single whippy red-brown leader up to 1.8 m with fine ascending side branches and small triangular leaves you can see through. In the open beds they stay shorter and bushier. Each stem has an orange strap tag looped round its base.",
      dims: [0.75, 1.8, 0.75]
    },
    /* opts.autumn: 0 (all green) .. 1 (mostly yellow), default 0.25. Returns 7 variants: [{geometry, material, height, kind, name}] */
    variants(opts) {
      opts = opts || {};
      const autumn = Math.round(clamp01(opts.autumn === undefined ? 0.25 : +opts.autumn) * 100) / 100;
      if (cache[autumn]) return cache[autumn];
      const material = FF.stdMat("birch-plant", { vertexColors: true, side: T.DoubleSide, roughness: 0.8 }), pal = palette();
      return (cache[autumn] = SPECS.map(function (sp) {
        const r = buildPlant(sp, autumn, pal);
        return { geometry: r.geometry, material: material, height: sp.height, kind: sp.kind, name: "birch-" + sp.kind + "-" + sp.height, triangles: r.triangles, leaves: r.leaves };
      }));
    }
  });
})();
