/* Older plantings on plots 2, 4 and 5: dense blocks of common alder (Alnus glutinosa) saplings from an earlier cohort,
   planted at seedling spacing and now 2 to 3.4 m tall. Each block is many single straight stems with ascending branches and
   racquet-shaped leaves, bare poles and red tags at the base, rough grass, docks and leaf litter underneath.
   FF.parts.stand.build({plot: 2|4|5, seed}). Origin: plot centre on the ground. +x = east (aisle side, where the service post stands),
   +z = south (toward row 1), -z = north. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, P = FF.PAL;

  /* ---------- small vector helpers (plain arrays, no allocation of THREE objects in the hot loops) ---------- */
  const add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lin = (hex) => { const c = FF.col(hex); return [c.r, c.g, c.b]; };
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

  /* ---------- colours (sRGB hex, converted once) ---------- */
  const C = {
    leafDark: lin(0x3c6a35), leafMid: lin(0x52803c), leafFresh: lin(0x6b9844), leafPale: lin(0x8cab60),
    leafYG: lin(0xa4ad42), leafYellow: lin(P.leafYellow), leafBrown: lin(0x8c6a36),
    oakA: lin(P.leafOak), oakB: lin(0x3f6b44), oakTan: lin(P.leafOakTan),
    barkBase: lin(0x565043), barkMid: lin(0x7f7b64), barkTop: lin(0x74724c), twig: lin(0x5b4a3a),
    litter: lin(0x54463a), soil: lin(P.soil), rough: lin(0x5f8a45), roughDry: lin(0x8f9a55), lawn: lin(P.grass),
    grassA: lin(0x5c8c40), grassB: lin(0x86a04c), grassDry: lin(0xb3a866),
    dock: lin(0x80583a), dockStem: lin(0x7c6c4a), dockLeaf: lin(0x4c7a34),
    plume: lin(0xd6cdb4), plumeStem: lin(0x8f8250), tagRed: lin(P.red), tagOrange: lin(P.orange), fallen: lin(0xb89a3c)
  };

  /* ---------- geometry writer ---------- */
  function Buf() { this.p = []; this.n = []; this.c = []; }
  Buf.prototype.v = function (p, n, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); };
  Buf.prototype.tri = function (a, b, c, na, nb, nc, ca, cb, cc) { this.v(a, na, ca); this.v(b, nb, cb); this.v(c, nc, cc); };
  Buf.prototype.count = function () { return this.p.length / 9; };
  Buf.prototype.geo = function () {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute("normal", new T.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("color", new T.BufferAttribute(new Float32Array(this.c), 3));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  };
  /* tapered tube through pts with a radius and a colour per point; the last point closes to a tip when its radius is tiny */
  Buf.prototype.tube = function (pts, rad, cols, sides) {
    const rings = [], N = pts.length;
    for (let i = 0; i < N; i++) {
      const t = norm(i === 0 ? add(pts[1], pts[0], -1) : i === N - 1 ? add(pts[i], pts[i - 1], -1) : add(pts[i + 1], pts[i - 1], -1));
      let u = cross(t, Math.abs(t[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0]); u = norm(u); const w = cross(t, u), ring = [];
      for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), d = [u[0] * ca + w[0] * sa, u[1] * ca + w[1] * sa, u[2] * ca + w[2] * sa]; ring.push({ p: add(pts[i], d, rad[i]), n: d }); }
      rings.push(ring);
    }
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % sides], c0 = cols[i], c1 = cols[i + 1];
      this.tri(a.p, c.p, b.p, a.n, c.n, b.n, c0, c1, c0);
      if (!(i === N - 2 && rad[N - 1] < 0.0021)) this.tri(b.p, c.p, d.p, b.n, c.n, d.n, c0, c1, c1);
    }
  };

  /* One leaf: a five-cornered racquet (narrow at the stalk, widest past the middle, blunt tip), 3 triangles.
     dir = stalk-to-tip, nrm = rough facing; `out` bends the shading normal toward the outside of the crown so the mass shades as a volume. */
  function leaf(B, base, dir, nrm, len, wid, col, out, cup) {
    dir = norm(dir);
    let n = norm(add(nrm, dir, -dot(nrm, dir)));
    if (dot(n, out) < 0) n = mul(n, -1);
    const s = cross(dir, n), sn = norm([n[0] * 0.55 + out[0] * 0.7, n[1] * 0.55 + out[1] * 0.7, n[2] * 0.55 + out[2] * 0.7]);
    const hw = wid * 0.5, k = cup * len;
    const b = base, mid = add(base, dir, len * 0.55), tip = add(base, dir, len);
    const r = add(add(mid, s, hw), n, k), l = add(add(mid, s, -hw), n, k), tr = add(add(tip, s, hw * 0.55), n, -k * 0.4), tl = add(add(tip, s, -hw * 0.55), n, -k * 0.4);
    const cb = mul(col, 0.8), ct = mul(col, 1.1);
    B.tri(b, r, tr, sn, sn, sn, cb, col, ct); B.tri(b, tr, tl, sn, sn, sn, cb, ct, ct); B.tri(b, tl, l, sn, sn, sn, cb, ct, col);
  }

  /* a fine twig as a flat two-triangle ribbon (in the double-sided foliage mesh): too thin to be worth a tube */
  function ribbon(L, p0, p1, w, col, out) {
    const d = norm(add(p1, p0, -1)); let s = cross(d, out); if (Math.hypot(s[0], s[1], s[2]) < 0.05) s = cross(d, [1, 0, 0]); s = norm(s);
    const a = add(p0, s, -w), b = add(p0, s, w), c = add(p1, s, w * 0.4), e = add(p1, s, -w * 0.4), n = norm(cross(s, d)), cd = mul(col, 0.8);
    L.tri(a, b, c, n, n, n, col, col, cd); L.tri(a, c, e, n, n, n, col, cd, cd);
  }

  /* ---------- one alder sapling ---------- */
  function sapling(W, L, r, o, env) {
    const H = o.H, NP = 6, pts = [], rad = [], cols = [];
    const wa = r() * 6.283, wm = 0.02 + 0.035 * r();
    for (let i = 0; i <= NP; i++) {
      const t = i / NP, k = Math.pow(t, 1.35);
      pts.push([o.x + o.lx * H * k + Math.sin(wa + t * 4.4) * wm * t, H * t, o.z + o.lz * H * k + Math.cos(wa * 1.3 + t * 3.7) * wm * t]);
      rad.push(o.r0 * (1 - 0.9 * t) + 0.002);
      cols.push(t < 0.12 ? C.barkBase : t < 0.6 ? mix(C.barkBase, C.barkMid, clamp((t - 0.12) / 0.2, 0, 1)) : mix(C.barkMid, C.barkTop, (t - 0.6) / 0.4));
    }
    rad[NP] = 0.002;
    W.tube(pts, rad, cols, 5);
    const at = (t) => { const f = clamp(t, 0, 0.9999) * NP, i = Math.floor(f), q = f - i; return [lerp(pts[i][0], pts[i + 1][0], q), lerp(pts[i][1], pts[i + 1][1], q), lerp(pts[i][2], pts[i + 1][2], q)]; };
    const rAt = (t) => o.r0 * (1 - 0.9 * t) + 0.002;

    const leafAt = (p, dir, big) => {
      const out = env.out(p), sh = env.shade(p), q = r();
      let c;
      const low = p[1] < 1.1 ? 1.9 : 1;
      if (q < 0.018 * low * env.yellow) c = mix(C.leafYellow, C.leafYG, r() * 0.5);
      else if (q < 0.05 * low * env.yellow) c = mix(C.leafYG, C.leafFresh, r() * 0.6);
      else if (q < 0.06 * env.yellow) c = mix(C.leafBrown, C.leafYG, r() * 0.5);
      else if (q < 0.3) c = mix(C.leafFresh, C.leafPale, r() * 0.55);
      else c = mix(C.leafDark, C.leafMid, r());
      c = mul(c, sh * (0.88 + 0.24 * r()));
      const len = o.leaf * (0.78 + 0.5 * r()) * (big ? 1.15 : 1);
      const nrm = norm([out[0] * 0.6 + (r() - 0.5) * 1.1, 0.55 + out[1] * 0.3 + (r() - 0.5) * 0.6, out[2] * 0.6 + (r() - 0.5) * 1.1]);
      leaf(L, p, dir, nrm, len, len * (0.78 + 0.12 * r()), c, out, 0.07 + 0.08 * r());
    };

    /* leaves along a twig p0 -> p1, alternating left and right, with a small fan at the tip */
    const dress = (p0, p1, from, gap) => {
      const d = add(p1, p0, -1), len = Math.hypot(d[0], d[1], d[2]), dir = norm(d);
      let side = norm(cross(dir, [0, 1, 0])); if (!isFinite(side[0])) side = [1, 0, 0];
      let sgn = r() < 0.5 ? 1 : -1;
      for (let s = from * len + r() * gap; s < len - 0.02; s += gap * (0.8 + 0.4 * r())) {
        const p = add(p0, dir, s);
        leafAt(p, [dir[0] * 0.55 + side[0] * 0.8 * sgn, dir[1] * 0.55 + side[1] * 0.8 * sgn - 0.12 + 0.3 * r(), dir[2] * 0.55 + side[2] * 0.8 * sgn], false);
        sgn = -sgn;
      }
      for (let k = -1; k <= 1; k++) leafAt(p1, [dir[0] + side[0] * 0.55 * k, dir[1] + side[1] * 0.55 * k + (k === 0 ? 0.15 : -0.05), dir[2] + side[2] * 0.55 * k], true);
    };

    /* branches: a spiral up the stem, ascending at 40 to 60 degrees, longest low in the crown */
    let y = o.cb + r() * 0.12, phi = r() * 6.283;
    while (y < H * 0.93) {
      const s = (y - o.cb) / Math.max(0.2, H - o.cb), t = y / H, p0 = at(t);
      let len = o.R * (1 - 0.76 * s) * (0.7 + 0.6 * r()), el = 0.68 + 0.32 * s + (r() - 0.5) * 0.26;
      const dx = Math.cos(phi), dz = Math.sin(phi);
      if (o.out) { const d = dx * o.out[0] + dz * o.out[1]; if (d < -0.15) { len *= o.inScale; el += 0.28; } else if (d > 0.35) len *= 1.12; }
      if (len > 0.14) {
        const dA = [dx * Math.cos(el), Math.sin(el), dz * Math.cos(el)], el2 = Math.min(1.35, el + 0.22), dB = [dx * Math.cos(el2), Math.sin(el2), dz * Math.cos(el2)];
        const p1 = add(p0, dA, len * 0.5), p2 = add(p1, dB, len * 0.5), rb = Math.max(0.0042, rAt(t) * 0.44);
        if (len > 0.5) W.tube([p0, p1, p2], [rb, rb * 0.62, 0.0018], [C.barkMid, C.twig, C.twig], 3); else W.tube([p0, p2], [rb, 0.0018], [C.barkMid, C.twig], 3);
        dress(p1, p2, 0.0, o.gap);
        if (len > 0.26) {
          const nt = len > 0.58 ? 3 : len > 0.36 ? 2 : 1, side = norm(cross(dA, [0, 1, 0]));
          for (let k = 0; k < nt; k++) {
            const f = 0.25 + 0.22 * k + 0.15 * r(), sg = (k + (r() < 0.5 ? 0 : 1)) % 2 ? 1 : -1, q0 = add(p0, dA, len * f), tl = len * (0.34 + 0.2 * r());
            const td = norm([dA[0] * 0.6 + side[0] * 0.75 * sg, dA[1] * 0.6 + 0.3, dA[2] * 0.6 + side[2] * 0.75 * sg]), q1 = add(q0, td, tl);
            ribbon(L, q0, q1, Math.max(0.004, rb * 0.6), mul(C.twig, env.shade(q0)), env.out(q0));
            dress(q0, q1, 0.25, o.gap);
          }
        }
      }
      y += o.step * (0.75 + 0.5 * r()); phi += 2.4 + (r() - 0.5) * 0.7;
    }
    /* the leader: leaves in a spiral up the top of the stem, the whippy tips that stand above the block */
    for (let yy = Math.max(o.cb, H * 0.7); yy < H - 0.02; yy += 0.065) {
      const p = at(yy / H); phi += 2.4;
      leafAt(p, [Math.cos(phi) * 0.8, 0.62, Math.sin(phi) * 0.8], false);
    }
    leafAt(at(1), [Math.cos(phi) * 0.25, 1, Math.sin(phi) * 0.25], false);
    /* basal shoots: short leafy growth from the foot of edge stems, the skirt that hides the poles */
    for (let k = 0; k < (o.basal || 0); k++) {
      const a = Math.atan2(o.out[1], o.out[0]) + (r() - 0.5) * 2.2, bl = 0.4 + 0.55 * r(), d = norm([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6]);
      const p0 = [o.x, 0.04, o.z], p1 = add(p0, d, bl * 0.5), p2 = add(p1, norm([d[0] * 1.3, d[1], d[2] * 1.3]), bl * 0.5);
      W.tube([p0, p1, p2], [0.006, 0.004, 0.0016], [C.barkBase, C.twig, C.twig], 3);
      dress(p0, p1, 0.4, o.gap * 1.1); dress(p1, p2, 0, o.gap * 1.1);
    }
    /* seedling tag: a red strap looped round the stem base */
    if (o.tag) {
      const a = o.tagA, d = [Math.cos(a), 0, Math.sin(a)], sd = [-d[2], 0, d[0]], b0 = [o.x, 0.07 + 0.08 * r(), o.z], tc = r() < 0.75 ? C.tagRed : C.tagOrange;
      const a0 = add(b0, sd, -0.012), a1 = add(b0, sd, 0.012), e = add(add(b0, d, 0.15), [0, -0.05, 0], 1), e0 = add(e, sd, -0.012), e1 = add(e, sd, 0.012), up = [0, 1, 0];
      L.tri(a0, a1, e1, up, up, up, tc, tc, tc); L.tri(a0, e1, e0, up, up, up, tc, tc, tc);
    }
  }

  /* a small pedunculate oak at the edge of plot 2 (the lobed leaves low in DSC04440) */
  function oakling(W, L, r, x, z, H, env) {
    const pts = [[x, 0, z], [x + 0.02, H * 0.5, z - 0.02], [x - 0.03, H, z + 0.02]];
    W.tube(pts, [0.012, 0.008, 0.002], [lin(P.barkOak), lin(P.barkOak), C.twig], 4);
    let phi = r() * 6.283;
    for (let y = 0.25; y < H; y += 0.11) {
      const t = y / H, p0 = [lerp(x, x - 0.03, t), y, lerp(z, z + 0.02, t)], len = (0.38 - 0.2 * t) * (0.7 + 0.6 * r()), d = norm([Math.cos(phi), 0.5, Math.sin(phi)]), p1 = add(p0, d, len);
      W.tube([p0, p1], [0.005, 0.0016], [C.twig, C.twig], 3);
      for (let k = 0; k < 5; k++) {
        const a = phi + (k - 2) * 0.9, ld = [Math.cos(a), 0.15 + 0.3 * r(), Math.sin(a)], out = env.out(p1), q = r();
        const c = mul(q < 0.12 ? C.oakTan : mix(C.oakA, C.oakB, r()), 0.8 + 0.3 * r());
        leaf(L, add(p0, d, len * (0.55 + 0.45 * (k % 2))), ld, [0.2 * (r() - 0.5), 1, 0.2 * (r() - 0.5)], 0.13 + 0.05 * r(), 0.055, c, out, 0.05);
      }
      phi += 2.4;
    }
  }

  /* ---------- the ground under a block: leaf litter in the middle, an unmown skirt of rough grass, docks, plumes ---------- */
  function ground(W, L, r, cfg) {
    const up = [0, 1, 0], NS = 28, half = cfg.bed, ringR = (a, R, sq) => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), sq) + Math.pow(Math.abs(s), sq), -1 / sq); return [c * R * k, s * R * k]; };
    const rings = [{ R: half * 0.5 * cfg.litter, y: 0.03, c: C.litter }, { R: half * 0.86 * cfg.litter, y: 0.028, c: mix(C.litter, C.soil, 0.4) }, { R: half * 1.02, y: 0.022, c: mix(C.rough, C.litter, 0.3) }, { R: half * 1.2, y: 0.014, c: mul(C.rough, 0.85) }];
    const pt = [];
    for (let j = 0; j < rings.length; j++) { const row = []; for (let i = 0; i < NS; i++) { const a = (i / NS) * 6.283, w = 1 + (j > 1 ? (r() - 0.5) * 0.22 : (r() - 0.5) * 0.05), q = ringR(a, rings[j].R * w, 4); row.push({ p: [q[0], rings[j].y, q[1]], c: mul(rings[j].c, 0.9 + 0.2 * r()) }); } pt.push(row); }
    const ctr = [0, 0.03, 0];
    for (let i = 0; i < NS; i++) { const a = pt[0][i], b = pt[0][(i + 1) % NS]; W.tri(ctr, b.p, a.p, up, up, up, C.litter, b.c, a.c); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < NS; i++) {
      const a = pt[j][i], b = pt[j][(i + 1) % NS], c = pt[j + 1][i], d = pt[j + 1][(i + 1) % NS];
      W.tri(a.p, b.p, c.p, up, up, up, a.c, b.c, c.c); W.tri(b.p, d.p, c.p, up, up, up, b.c, d.c, c.c);
    }
    /* rough grass tufts round the skirt: three blades each */
    for (let i = 0; i < cfg.tufts; i++) {
      const a = r() * 6.283, q = ringR(a, half * (0.9 + 0.44 * r()), 4), h = 0.12 + 0.26 * r() * r() + (r() < 0.1 ? 0.22 : 0), base = [q[0], 0.01, q[1]];
      const col = r() < 0.2 ? C.grassDry : mix(C.grassA, C.grassB, r());
      for (let b = 0; b < 4; b++) {
        const ba = r() * 6.283, d = [Math.cos(ba), 0, Math.sin(ba)], s = [-d[2], 0, d[0]], w = 0.009 + 0.011 * r(), tip = add(add(base, d, h * (0.25 + 0.4 * r())), up, h * (0.7 + 0.5 * r()));
        const n = norm([d[0] * -0.3, 0.95, d[2] * -0.3]);
        L.tri(add(base, s, -w), add(base, s, w), tip, n, n, n, mul(col, 0.7), mul(col, 0.7), mul(col, 1.1));
      }
    }
    /* broad low leaves (dock, nettle) round the foot of the stems */
    for (let i = 0; i < cfg.herbs; i++) {
      const a = r() * 6.283, q = ringR(a, half * (0.85 + 0.35 * r()), 4), b = [q[0], 0.03 + 0.12 * r(), q[1]], la = r() * 6.283;
      leaf(L, b, [Math.cos(la), 0.35 + 0.4 * r(), Math.sin(la)], [0, 1, 0], 0.16 + 0.1 * r(), 0.07 + 0.03 * r(), mul(C.dockLeaf, 0.75 + 0.4 * r()), up, 0.05);
    }
    /* docks gone to seed: rust-brown spikes */
    for (let i = 0; i < cfg.docks.length; i++) {
      const d = cfg.docks[i], h = d[2], x = d[0], z = d[1], lean = [(r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1];
      const p0 = [x, 0, z], p1 = [x + lean[0] * h, h * 0.5, z + lean[2] * h], p2 = [x + lean[0] * h * 2, h * 0.75, z + lean[2] * h * 2], p3 = [x + lean[0] * h * 2.4, h, z + lean[2] * h * 2.4];
      W.tube([p0, p1], [0.006, 0.005], [C.dockStem, C.dockStem], 3);
      W.tube([p1, p2, p3], [0.01, 0.022, 0.002], [C.dockStem, C.dock, mul(C.dock, 0.8)], 4);
      for (let k = 0; k < 3; k++) { const a = r() * 6.283, q0 = add(p1, [0, h * 0.1 * k, 0], 1), q1 = add(q0, [Math.cos(a) * 0.1, 0.16, Math.sin(a) * 0.1], 1); W.tube([q0, q1], [0.012, 0.002], [C.dock, mul(C.dock, 0.85)], 3); }
    }
    /* pale fluffy seed plumes (willowherb and tall grass gone over) */
    for (let i = 0; i < cfg.plumes.length; i++) {
      const d = cfg.plumes[i], h = d[2], x = d[0], z = d[1], lx = (r() - 0.5) * 0.12, lz = (r() - 0.5) * 0.12;
      const p0 = [x, 0, z], p1 = [x + lx, h * 0.72, z + lz], p2 = [x + lx * 1.5, h * 0.86, z + lz * 1.5], p3 = [x + lx * 1.9, h, z + lz * 1.9];
      W.tube([p0, p1], [0.005, 0.004], [C.plumeStem, C.plumeStem], 3);
      W.tube([p1, p2, p3], [0.01, 0.035, 0.002], [C.plumeStem, C.plume, mul(C.plume, 1.05)], 4);
    }
    /* a scatter of fallen yellow leaves on the litter */
    for (let i = 0; i < cfg.fallen; i++) {
      const a = r() * 6.283, q = ringR(a, half * (0.15 + 1.0 * Math.sqrt(r())), 4), la = r() * 6.283;
      leaf(L, [q[0], 0.036, q[1]], [Math.cos(la), 0.02, Math.sin(la)], [0, 1, 0], 0.08 + 0.03 * r(), 0.07, mul(mix(C.fallen, C.leafBrown, r()), 0.8 + 0.3 * r()), up, 0.0);
    }
  }

  /* ---------- the three plots ---------- */
  const PLOTS = {
    /* plot 2: square, level-topped thicket about 3 m tall with whippy leaders; poles bare on the north face; plumes on the south edge; an oak at the north-west corner */
    2: { n: 7, pitch: 0.41, jit: 0.1, miss: 0.06, hc: 2.82, he: 2.55, dome: 0.35, whip: 0.22, lean: 0.11, R: 0.78, cbLow: 0.38, leaf: 0.112, gap: 0.037, litter: 1, yellow: 1,
      skip: [[6, 0]], cb: (ax, az) => (az < -0.7 ? 0.78 : 0.36), basal: 0.4, bed: 1.45, tufts: 170, herbs: 46, fallen: 40,
      docks: [[-1.75, 1.2, 0.95], [1.7, 1.55, 0.8], [-1.6, -1.5, 0.85], [0.3, -1.85, 0.7]],
      plumes: [[-0.9, 1.75, 1.45], [-0.55, 1.82, 1.25], [-0.2, 1.7, 1.55], [0.35, 1.8, 1.3], [0.7, 1.72, 1.1], [-1.3, 1.65, 1.2], [1.55, 0.9, 1.0]], oak: [-1.72, -1.55, 1.15] },
    /* plot 4: the tallest, a rounded dome about 3.3 m with foliage to the ground on most sides */
    4: { n: 7, pitch: 0.4, jit: 0.08, miss: 0.08, hc: 3.08, he: 2.0, dome: 1.0, whip: 0.12, lean: 0.15, R: 0.84, cbLow: 0.3, leaf: 0.114, gap: 0.038, litter: 1, yellow: 1,
      skip: [], cb: () => 0.2, basal: 0.85, bed: 1.45, tufts: 180, herbs: 60, fallen: 36,
      docks: [[-1.8, 0.4, 0.9], [1.2, 1.8, 0.75], [-0.9, -1.85, 0.8]], plumes: [[1.75, -1.2, 1.1], [-1.7, 1.5, 1.0]], oak: null },
    /* plot 5: lower and looser, a patchy group 1.6 to 2.6 m with gaps where stems were lost */
    5: { n: 6, pitch: 0.46, jit: 0.12, miss: 0.2, hc: 2.4, he: 1.6, dome: 0.8, whip: 0.15, lean: 0.14, R: 0.72, cbLow: 0.3, leaf: 0.11, gap: 0.033, litter: 0.55, yellow: 1.3,
      skip: [], cb: () => 0.3, basal: 0.5, bed: 1.4, tufts: 230, herbs: 80, fallen: 30,
      docks: [[0.5, 0.3, 0.95], [-0.6, 1.1, 0.8], [1.6, -1.3, 0.85], [-1.7, -0.6, 0.75], [1.2, 1.7, 0.7]], plumes: [[0.1, -0.5, 1.2], [0.9, 0.6, 1.05], [-1.5, 1.4, 1.1], [1.5, 0.2, 0.95]], oak: null }
  };

  const cache = {};
  const BUDGET = 29400;
  function make(plot, seed) {
    /* same seed, same result; the leaf spacing opens up a step at a time if a seed would break the triangle budget */
    let g = null;
    for (let k = 0, thin = 1; k < 8; k++, thin *= 1.07) { g = makeOnce(plot, seed, thin); if (g.tris <= BUDGET) break; }
    return g;
  }
  function makeOnce(plot, seed, thin) {
    const cfg = Object.assign({}, PLOTS[plot]); cfg.gap *= thin;
    const r = FF.rng(seed * 7919 + plot * 104729), W = new Buf(), L = new Buf();
    const n = cfg.n, ext = (n - 1) * cfg.pitch * 0.5, reach = ext + cfg.R * 0.75;
    const env = {
      yellow: cfg.yellow,
      /* outward direction of the whole block at p: used to shade the foliage as one volume */
      out: (p) => norm([p[0], Math.max(0.12, (p[1] - cfg.hc * 0.42)) * 1.1 + 0.25, p[2]]),
      /* darker deep inside and low down, brighter on the outside and on top */
      shade: (p) => { const u = clamp(Math.max(Math.abs(p[0]), Math.abs(p[2])) / reach, 0, 1.1), v = clamp(p[1] / cfg.hc, 0, 1.1); return clamp(0.6 + 0.26 * u * u + 0.3 * v, 0.6, 1.1); }
    };
    ground(W, L, r, cfg);
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const ring = Math.min(ix, n - 1 - ix, iz, n - 1 - iz), a = r(), b = r(), c = r(), d = r(), e = r(), f = r();
      if (cfg.skip.some((s) => s[0] === ix && s[1] === iz)) continue;
      if (a < cfg.miss * (ring === 0 ? 0.7 : 1.3)) continue;
      const x = -ext + ix * cfg.pitch + (b - 0.5) * 2 * cfg.jit + (ring > 0 ? (iz % 2 ? 0.22 : -0.22) * cfg.pitch : 0), z = -ext + iz * cfg.pitch + (c - 0.5) * 2 * cfg.jit;
      const u = clamp(Math.hypot(x, z) / (ext * 1.25), 0, 1), sq = clamp(Math.max(Math.abs(x), Math.abs(z)) / ext, 0, 1), k = lerp(sq, u, cfg.dome);
      let H = lerp(cfg.hc, cfg.he, Math.pow(k, 1.8)) * (0.93 + 0.14 * d);
      if (e < cfg.whip) H += 0.18 + 0.2 * f;
      const od = norm([x, 0, z]), outv = [od[0], od[2]];
      const o = { x: x, z: z, H: H, r0: 0.0105 + H * 0.0052 + 0.004 * f, leaf: cfg.leaf, gap: cfg.gap, tag: ring === 0 && d < 0.6, tagA: Math.atan2(od[2], od[0]) + (e - 0.5) * 1.6 };
      if (ring === 0) { o.lx = od[0] * cfg.lean * (0.6 + 0.8 * e) / 1.0 * 0.5; o.lz = od[2] * cfg.lean * (0.6 + 0.8 * e) * 0.5; o.cb = cfg.cb(x, z) + 0.25 * f; o.R = cfg.R; o.out = outv; o.inScale = 0.4; o.step = 0.19; o.basal = cfg.cb(x, z) > 0.7 ? 0 : (e < cfg.basal ? 2 : 1); }
      else if (ring === 1) { o.lx = od[0] * cfg.lean * 0.2; o.lz = od[2] * cfg.lean * 0.2; o.cb = H * (0.46 + 0.12 * f); o.R = cfg.R * 0.78; o.out = outv; o.inScale = 0.7; o.step = 0.2; }
      else { o.lx = (b - 0.5) * 0.04; o.lz = (c - 0.5) * 0.04; o.cb = H * (0.62 + 0.1 * f); o.R = cfg.R * 0.66; o.out = null; o.inScale = 1; o.step = 0.19; }
      sapling(W, L, r, o, env);
    }
    if (cfg.oak) oakling(W, L, r, cfg.oak[0], cfg.oak[1], cfg.oak[2], env);
    return { wood: W.geo(), leaves: L.geo(), tris: W.count() + L.count() };
  }

  FF.register("stand", {
    info: { title: "Older alder planting", blurb: "A block of common alder saplings from an earlier planting, grown to about 3 m: plots 2, 4 and 5.", dims: [4.2, 3.4, 4.2] },
    build(opts) {
      opts = opts || {};
      const plot = PLOTS[opts.plot] ? opts.plot : 2, seed = (opts.seed | 0) || 1, key = plot + ":" + seed;
      const g = cache[key] || (cache[key] = make(plot, seed)), grp = new T.Group();
      const wood = new T.Mesh(g.wood, FF.stdMat("stand-wood", { vertexColors: true, roughness: 0.92 }));
      const leaves = new T.Mesh(g.leaves, FF.stdMat("stand-leaf", { vertexColors: true, roughness: 0.72, side: T.DoubleSide }));
      wood.name = "stems and ground"; leaves.name = "foliage";
      grp.add(wood); grp.add(leaves); grp.userData.plot = plot; grp.userData.tris = { wood: g.wood.attributes.position.count / 3, leaves: g.leaves.attributes.position.count / 3 };
      return FF.shadow(grp);
    }
  });
})();
