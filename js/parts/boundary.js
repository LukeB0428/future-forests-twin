/* Future Forests twin: boundaries and the far surroundings.
   Registers: hedge, railfence, solararray, polytunnel, treeline, dockstrip, kiosk.
   Everything is generated straight into vertex-coloured triangle lists (one draw call per material), so no FF.bake is needed.
   Uses only window.THREE and window.FF. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, PI = Math.PI;

  /* ------------------------------------------------------------------ small maths */
  function C(hex) { const c = FF.col(hex); return [c.r, c.g, c.b]; }                       // sRGB hex -> linear [r,g,b]
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function num(v, d) { return typeof v === "number" && isFinite(v) ? v : d; }
  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  /* ------------------------------------------------------------------ triangle-list builder */
  function Builder() { this.P = []; this.N = []; this.K = []; }
  Builder.prototype.count = function () { return this.P.length / 9; };
  /* One triangle. Colours are linear [r,g,b]. With normals given the winding is fixed to agree with them; without, the face is flat. */
  Builder.prototype.tri = function (a, b, c, ca, cb, cc, na, nb, nc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-14) return;
    nx /= l; ny /= l; nz /= l; cb = cb || ca; cc = cc || ca;
    if (na) { nb = nb || na; nc = nc || na;
      if (nx * (na[0] + nb[0] + nc[0]) + ny * (na[1] + nb[1] + nc[1]) + nz * (na[2] + nb[2] + nc[2]) < 0) { let t = b; b = c; c = t; t = cb; cb = cc; cc = t; t = nb; nb = nc; nc = t; }
    } else na = nb = nc = [nx, ny, nz];
    this.P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.N.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    this.K.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  };
  /* Flat triangle whose normal points away from the point ref. */
  Builder.prototype.triO = function (a, b, c, ref, ca, cb, cc) {
    let n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-14) return;
    n = [n[0] / l, n[1] / l, n[2] / l];
    const mx = (a[0] + b[0] + c[0]) / 3 - ref[0], my = (a[1] + b[1] + c[1]) / 3 - ref[1], mz = (a[2] + b[2] + c[2]) / 3 - ref[2];
    if (n[0] * mx + n[1] * my + n[2] * mz < 0) n = [-n[0], -n[1], -n[2]];
    this.tri(a, b, c, ca, cb, cc, n, n, n);
  };
  Builder.prototype.quadO = function (a, b, c, d, ref, ca, cb, cc, cd) { cb = cb || ca; cc = cc || ca; cd = cd || ca; this.triO(a, b, c, ref, ca, cb, cc); this.triO(a, c, d, ref, ca, cc, cd); };
  /* Rotate about y by yaw then translate everything added since triangle index `start`. */
  Builder.prototype.place = function (start, yaw, tx, ty, tz) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = this.P, N = this.N;
    for (let i = start * 9; i < P.length; i += 3) { const x = P[i], z = P[i + 2]; P[i] = x * c + z * s + tx; P[i + 1] += ty; P[i + 2] = -x * s + z * c + tz; const nx = N[i], nz = N[i + 2]; N[i] = nx * c + nz * s; N[i + 2] = -nx * s + nz * c; }
  };
  /* Nothing below ground: lift any stray leaf tips to y0. */
  Builder.prototype.floor = function (y0) { const P = this.P; for (let i = 1; i < P.length; i += 3) if (P[i] < y0) P[i] = y0; return this; };
  Builder.prototype.mesh = function (mat) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(this.K, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return new T.Mesh(g, mat);
  };

  /* Materials: the solid and metal ones use the same keys and settings as FF.bake, so the site shares them. */
  function matMatte() { return FF.stdMat("baked:matte", { vertexColors: true, roughness: 0.75, metalness: 0 }); }
  function matMetal() { return FF.stdMat("baked:metal", { vertexColors: true, roughness: 0.4, metalness: 0.75 }); }
  function matLeaf() { return FF.stdMat("boundary:leaf", { vertexColors: true, roughness: 0.95, metalness: 0, side: T.DoubleSide }); }
  function matRough() { return FF.stdMat("boundary:rough", { vertexColors: true, roughness: 0.88, metalness: 0, side: T.DoubleSide }); }

  /* ------------------------------------------------------------------ primitives */
  /* Square-section member from a to b. w is the size across (horizontal for a sloping member, x for a vertical one), h the other size.
     col is [r,g,b] or function (t, face) with t 0..1 along the member and face 0 underside, 1 +side, 2 top, 3 -side, 4 start cap, 5 end cap.
     o.stops: station fractions (default just the two ends). o.side: explicit side vector. */
  function beam(B, a, b, w, h, col, o) {
    o = o || {};
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const L = Math.hypot(dx, dy, dz); if (L < 1e-9) return; dx /= L; dy /= L; dz /= L;
    let s;
    if (o.side) s = norm(o.side); else if (Math.abs(dy) > 0.999) s = [1, 0, 0]; else s = norm([dz, 0, -dx]);
    const u = cross([dx, dy, dz], s), st = o.stops || [0, 1], fn = typeof col === "function" ? col : function () { return col; };
    const hx = w / 2, hy = h / 2, off = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]], rings = [];
    for (let i = 0; i < st.length; i++) { const t = st[i], cx = a[0] + dx * L * t, cy = a[1] + dy * L * t, cz = a[2] + dz * L * t, ring = [];
      for (let k = 0; k < 4; k++) ring.push([cx + s[0] * off[k][0] + u[0] * off[k][1], cy + s[1] * off[k][0] + u[1] * off[k][1], cz + s[2] * off[k][0] + u[2] * off[k][1]]);
      ring.c = [cx, cy, cz]; rings.push(ring); }
    for (let i = 0; i < st.length - 1; i++) { const r0 = rings[i], r1 = rings[i + 1], ref = lerp3(r0.c, r1.c, 0.5);
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4, c0 = fn(st[i], k), c1 = fn(st[i + 1], k); B.quadO(r0[k], r0[k2], r1[k2], r1[k], ref, c0, c0, c1, c1); } }
    if (!o.noCaps) { const r0 = rings[0], r1 = rings[rings.length - 1], ref = lerp3(r0.c, r1.c, 0.5);
      B.quadO(r0[0], r0[1], r0[2], r0[3], ref, fn(0, 4)); B.quadO(r1[0], r1[1], r1[2], r1[3], ref, fn(1, 5)); }
  }
  /* Round tube through pts. rad: number, array per point, or function (t). col: [r,g,b] or function (t). o: {sides, ref, capStart, capEnd} */
  function tube(B, pts, rad, col, o) {
    o = o || {}; const n = pts.length, sides = o.sides || 6;
    const d0 = [pts[n - 1][0] - pts[0][0], pts[n - 1][1] - pts[0][1], pts[n - 1][2] - pts[0][2]], l0 = Math.hypot(d0[0], d0[1], d0[2]) || 1;
    const ref = o.ref || (Math.abs(d0[1]) > 0.7 * l0 ? [1, 0, 0] : [0, 1, 0]);
    const rf = typeof rad === "function" ? rad : (Array.isArray(rad) ? function (t, i) { return rad[i]; } : function () { return rad; });
    const cf = typeof col === "function" ? col : function () { return col; };
    const rings = [];
    for (let i = 0; i < n; i++) { const p = pts[i], q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(n - 1, i + 1)], tg = norm([q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]]);
      let n1 = cross(tg, ref); if (Math.hypot(n1[0], n1[1], n1[2]) < 1e-4) n1 = cross(tg, [0, 0, 1]); n1 = norm(n1); const n2 = cross(tg, n1), t = n > 1 ? i / (n - 1) : 0, r = rf(t, i), ring = [];
      for (let k = 0; k < sides; k++) { const a = 2 * PI * k / sides, ca = Math.cos(a), sa = Math.sin(a), nn = [n1[0] * ca + n2[0] * sa, n1[1] * ca + n2[1] * sa, n1[2] * ca + n2[2] * sa]; ring.push({ p: [p[0] + nn[0] * r, p[1] + nn[1] * r, p[2] + nn[2] * r], n: nn }); }
      ring.col = cf(t, i); rings.push(ring); }
    for (let i = 0; i < n - 1; i++) { const r0 = rings[i], r1 = rings[i + 1];
      for (let k = 0; k < sides; k++) { const k2 = (k + 1) % sides, a = r0[k], b = r0[k2], c = r1[k2], d = r1[k];
        B.tri(a.p, b.p, c.p, r0.col, r0.col, r1.col, a.n, b.n, c.n); B.tri(a.p, c.p, d.p, r0.col, r1.col, r1.col, a.n, c.n, d.n); } }
    if (o.capStart) { const r0 = rings[0]; for (let k = 1; k < sides - 1; k++) B.triO(r0[0].p, r0[k].p, r0[k + 1].p, pts[Math.min(1, n - 1)], r0.col); }
    if (o.capEnd) { const r1 = rings[n - 1]; for (let k = 1; k < sides - 1; k++) B.triO(r1[0].p, r1[k].p, r1[k + 1].p, pts[Math.max(0, n - 2)], r1.col); }
  }
  /* Sample a quadratic bend a -> (control m) -> b into k+1 points. */
  function bend(a, m, b, k) { const out = []; for (let i = 0; i <= k; i++) { const t = i / k, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], u * u * a[2] + 2 * u * t * m[2] + t * t * b[2]]); } return out; }

  /* Leaf-mass templates: lists of unit-sphere points, three per triangle. */
  function capTpl(nu, nv, maxTheta) {
    const rings = [[[0, 1, 0]]], out = [];
    for (let j = 1; j <= nv; j++) { const th = maxTheta * j / nv, ring = []; for (let i = 0; i < nu; i++) { const ph = 2 * PI * (i + (j % 2) * 0.5) / nu; ring.push([Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]); } rings.push(ring); }
    for (let i = 0; i < nu; i++) out.push(rings[0][0], rings[1][i], rings[1][(i + 1) % nu]);
    for (let j = 1; j < nv; j++) for (let i = 0; i < nu; i++) { const i2 = (i + 1) % nu, a = rings[j][i], b = rings[j][i2], c = rings[j + 1][i], d = rings[j + 1][i2];
      if (j % 2) out.push(a, c, d, a, d, b); else out.push(a, c, b, b, c, d); }
    return out;
  }
  function icoTpl(detail) { let g = new T.IcosahedronGeometry(1, detail); if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push(norm([p.getX(i), p.getY(i), p.getZ(i)])); g.dispose(); return out; }
  let TPL = null;
  function tpl() { return TPL || (TPL = { ico0: icoTpl(0), ico: icoTpl(1), dome7: capTpl(7, 3, 0.62 * PI), dome6: capTpl(6, 3, 0.6 * PI), dome5: capTpl(5, 3, 0.58 * PI), dome5s: capTpl(5, 2, 0.5 * PI) }); }

  /* One leaf spray: a small tilted triangle at P on a surface whose outward normal is n. With `ax` it becomes a longer flame shape pointing along ax
     (conifer sprays). c0 is the colour at its base, c1 at the outer edge. */
  function leafTri(B, P, n, sz, c0, c1, r, ax) {
    let t1, t2, v0, v1, v2;
    if (ax) { const d = ax[0] * n[0] + ax[1] * n[1] + ax[2] * n[2]; t1 = [ax[0] - n[0] * d, ax[1] - n[1] * d, ax[2] - n[2] * d]; if (Math.hypot(t1[0], t1[1], t1[2]) < 0.05) t1 = cross(n, [1, 0, 0]); t1 = norm(t1); t2 = cross(n, t1);
      const l = sz * (0.9 + r() * 0.5), w = sz * (0.22 + r() * 0.12), k = sz * (0.2 + r() * 0.2), sk = (r() - 0.5) * 0.5 * sz;
      v0 = [P[0] + t1[0] * l + t2[0] * sk + n[0] * k, P[1] + t1[1] * l + t2[1] * sk + n[1] * k, P[2] + t1[2] * l + t2[2] * sk + n[2] * k];
      v1 = [P[0] - t1[0] * l * 0.4 + t2[0] * w, P[1] - t1[1] * l * 0.4 + t2[1] * w, P[2] - t1[2] * l * 0.4 + t2[2] * w];
      v2 = [P[0] - t1[0] * l * 0.4 - t2[0] * w, P[1] - t1[1] * l * 0.4 - t2[1] * w, P[2] - t1[2] * l * 0.4 - t2[2] * w];
      const g0 = norm([n[0] * 0.7 + t1[0] * 0.3, n[1] * 0.7 + t1[1] * 0.3 + 0.15, n[2] * 0.7 + t1[2] * 0.3]); B.tri(v0, v1, v2, c1, c0, c0, g0, g0, g0); return; }
    t1 = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); t2 = cross(n, t1);
    const rot = r() * 6.283, tilt = r() * 6.283, tk = 0.22 + r() * 0.3, R = sz * 0.62, lift = sz * 0.07, vs = [];
    for (let k = 0; k < 3; k++) { const a = rot + k * 2.094 + (r() - 0.5) * 0.8, rr = R * (0.72 + r() * 0.56), ca = Math.cos(a), sa = Math.sin(a), up = lift + sz * tk * Math.cos(a - tilt);
      vs.push([P[0] + (t1[0] * ca + t2[0] * sa) * rr + n[0] * up, P[1] + (t1[1] * ca + t2[1] * sa) * rr + n[1] * up, P[2] + (t1[2] * ca + t2[2] * sa) * rr + n[2] * up]); }
    v0 = vs[0]; v1 = vs[1]; v2 = vs[2];
    let g = norm(cross([v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]], [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]])); if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) g = [-g[0], -g[1], -g[2]];
    const nn = norm([n[0] * 0.5 + g[0] * 0.5, n[1] * 0.5 + g[1] * 0.5, n[2] * 0.5 + g[2] * 0.5]);
    B.tri(v0, v1, v2, c0, c1, c1, nn, nn, nn);
  }
  /* One leaf mass: a dark inner body with a loose shell of leaf sprays standing off it, so light, shadow and gaps read as foliage rather than a solid.
     c centre, s radii along world x,y,z. o: {col, top, dir (which way a dome template points; default up), amp, ao, yellow, yellowCol,
     leaf (spray size, m), per (sprays per template face), inner (size of the dark body, 0..1), away ([x,y,z]: faces turned toward this point get no sprays), ax (flame sprays)} */
  function lump(B, tp, c, s, o, r) {
    const amp = o.amp === undefined ? 0.22 : o.amp, p1 = r() * 6.283, p2 = r() * 6.283, p3 = r() * 6.283, yaw = r() * 6.283, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const d = o.dir ? norm(o.dir) : null; let e1 = null, e2 = null;
    if (d) { e1 = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); e2 = cross(d, e1); }
    const col = o.col, top = o.top || col, ao = o.ao === undefined ? 1 : o.ao, yel = o.yellow || 0, ycol = o.yellowCol || col, inner = o.inner === undefined ? 0.8 : o.inner, per = o.per === undefined ? 3 : o.per, leaf = o.leaf || 0.25, away = o.away || null;
    const dark = mul(col, 0.36 * ao), q = [null, null, null], vi = [null, null, null], ns = [null, null, null], ci = [null, null, null];
    for (let i = 0; i < tp.length; i += 3) {
      for (let k = 0; k < 3; k++) { const u = tp[i + k];
        const disp = 1 + amp * (Math.sin(3.1 * u[0] + p1) * Math.sin(2.7 * u[1] + p2) + 0.6 * Math.sin(4.3 * u[2] + p3) * Math.sin(3.7 * u[0] + p2));
        let x = u[0] * disp, y = u[1] * disp, z = u[2] * disp; const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; x = x1; z = z1;
        if (d) { const wx = e1[0] * x + d[0] * y + e2[0] * z, wy = e1[1] * x + d[1] * y + e2[1] * z, wz = e1[2] * x + d[2] * y + e2[2] * z; x = wx; y = wy; z = wz; }
        q[k] = [x, y, z]; vi[k] = [c[0] + x * s[0] * inner, c[1] + y * s[1] * inner, c[2] + z * s[2] * inner]; ns[k] = norm([x / s[0], y / s[1], z / s[2]]);
        ci[k] = mul(dark, 0.75 + 0.5 * Math.max(0, Math.min(1, y * 0.5 + 0.5))); }
      if (inner > 0) B.tri(vi[0], vi[1], vi[2], ci[0], ci[1], ci[2], ns[0], ns[1], ns[2]);
      const fn = norm([ns[0][0] + ns[1][0] + ns[2][0], ns[0][1] + ns[1][1] + ns[2][1], ns[0][2] + ns[1][2] + ns[2][2]]);
      if (away) { const mx = c[0] + (q[0][0] + q[1][0] + q[2][0]) / 3 * s[0] - away[0], my = c[1] + (q[0][1] + q[1][1] + q[2][1]) / 3 * s[1] - away[1], mz = c[2] + (q[0][2] + q[1][2] + q[2][2]) / 3 * s[2] - away[2], ml = Math.hypot(mx, my, mz) || 1;
        if ((fn[0] * mx + fn[1] * my + fn[2] * mz) / ml < -0.3) continue; }
      const cnt = Math.floor(per) + (r() < per - Math.floor(per) ? 1 : 0), l0 = Math.hypot(q[0][0], q[0][1], q[0][2]), l1 = Math.hypot(q[1][0], q[1][1], q[1][2]), l2 = Math.hypot(q[2][0], q[2][1], q[2][2]);
      for (let j = 0; j < cnt; j++) { let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
        let x = q[0][0] * w + q[1][0] * u + q[2][0] * v, y = q[0][1] * w + q[1][1] * u + q[2][1] * v, z = q[0][2] * w + q[1][2] * u + q[2][2] * v; const k = (l0 * w + l1 * u + l2 * v) / (Math.hypot(x, y, z) || 1); x *= k; y *= k; z *= k;
        const P = [c[0] + x * s[0], c[1] + y * s[1], c[2] + z * s[2]], n = norm([x / s[0], y / s[1], z / s[2]]), t = Math.max(0, Math.min(1, y * 0.5 + 0.5));
        let base = mix(col, top, t * t); if (yel > 0 && r() < yel) base = mix(base, ycol, 0.75);
        const sh = (0.6 + 0.48 * t) * ao * (0.84 + 0.32 * r());
        leafTri(B, P, n, leaf * (0.75 + 0.5 * r()), mul(base, sh * 0.78), mul(base, sh), r, o.ax); }
    }
  }

  /* ================================================================== RAIL FENCE */
  /* Builds a run in local space: along +z from 0 to L, posts centred on x = 0, rails (and the pipe) on the +x face. */
  function fenceRun(B, L, o, r) {
    const H = o.height, rails = o.rails, P = 0.1, n = Math.max(1, Math.round(L / (o.span || 2.4))), sp = L / n, fresh = !!o.fresh;
    const woodA = fresh ? C(0xb59b6b) : C(0xaaa493), woodB = fresh ? C(0xc6ad7c) : C(0xcdc8b8), endGrain = fresh ? C(0x8d7650) : C(0x77705e), algae = fresh ? C(0x8f8358) : C(0x6c735a);
    const RT = 0.038, RH = rails === 1 ? 0.12 : 0.15, xr = P / 2 + RT / 2;
    const yTop = H - (rails === 1 ? 0.07 : 0.035) - RH / 2, yBot = rails === 1 ? yTop : Math.max(RH / 2 + 0.1, H * 0.42);
    const sag = {}; (o.sagAt || []).forEach(function (f) { if (typeof f === "number" && n > 0) sag[Math.max(0, Math.min(n - 1, Math.floor(f * n)))] = Math.min(0.3, yBot - RH / 2 - 0.06); });
    /* how far the bottom rail has dropped at z, and how far the pipe has (the pipe eases down over 0.7 m either side of the loose end) */
    function railDrop(z) { const k = Math.min(n - 1, Math.max(0, Math.floor(z / sp - 1e-9))); if (!sag[k]) return 0; return sag[k] * (1 - (z - k * sp) / sp); }
    function pipeDrop(z) { let d = 0; for (const key in sag) { const k = +key, zA = k * sp, zB = zA + sp, f = function (zz) { return sag[k] * (1 - (zz - zA) / sp); };
        if (z > zA - 0.3 && z < zA + 0.4) d = Math.max(d, f(zA + 0.4) * smooth((z - (zA - 0.3)) / 0.7)); else if (z >= zA + 0.4 && z <= zB) d = Math.max(d, f(z)); } return d; }
    /* posts */
    for (let i = 0; i <= n; i++) {
      if (i === 0 && o.skipFirstPost) { r(); r(); r(); r(); continue; }
      const z = i * sp, h = H + (r() - 0.5) * 0.03, lx = (r() - 0.5) * 0.024, lz = (r() - 0.5) * 0.024, sh = 0.9 + r() * 0.18, base = mul(mix(woodA, woodB, 0.25), sh);
      beam(B, [0, -0.02, z], [lx, h, z + lz], P, P, function (t, k) { if (k === 5) return mul(endGrain, 1.05); if (k === 4) return endGrain; return mix(mul(mix(base, algae, 0.75), 0.82), base, smooth(t / 0.3)); }, { stops: [0, 0.14, 0.34, 1] });
    }
    /* rails: boards two bays long with staggered butt joints; a sagging bay gets its own board, loose at its z0 end */
    function pieces(isBottom) { const out = []; let i = 0, stag = isBottom;
      while (i < n) { if (isBottom && sag[i]) { out.push([i, i + 1, sag[i]]); i++; } else if (stag && n > 1) { out.push([i, i + 1, 0]); i++; stag = false; } else if (i + 1 < n && !(isBottom && sag[i + 1])) { out.push([i, i + 2, 0]); i += 2; } else { out.push([i, i + 1, 0]); i++; } }
      return out; }
    function board(y, pc) {
      const z0 = pc[0] * sp + 0.004, z1 = pc[1] * sp - 0.004, drop = pc[2], tone = r(), base = mix(woodA, woodB, tone), ya = y + (r() - 0.5) * 0.012 - drop, yb = y + (r() - 0.5) * 0.012, xa = xr + (drop ? 0.03 : 0), spans = pc[1] - pc[0];
      const stops = [], sh = []; for (let i = 0; i <= spans * 3; i++) { stops.push(i / (spans * 3)); sh.push(0.9 + r() * 0.17); }
      beam(B, [xa, ya, z0], [xr, yb, z1], RT, RH, function (t, k) { if (k > 3) return endGrain; const s = sh[Math.round(t * spans * 3)] * (k === 2 ? 1.07 : k === 0 ? 0.74 : k === 3 ? 0.8 : 1); return mul(k === 0 ? mix(base, algae, 0.35) : base, s); }, { stops: stops });
      /* nail heads at every post the board crosses (none where it has come away: two empty nail marks on the post instead) */
      for (let i = pc[0]; i <= pc[1]; i++) { const zp = i * sp + (i === pc[0] ? 0.03 : i === pc[1] ? -0.03 : 0), loose = drop && i === pc[0];
        for (let s2 = -1; s2 <= 1; s2 += 2) { const yy = y + s2 * RH * 0.27; if (loose) beam(B, [P / 2, yy, zp], [P / 2 + 0.0015, yy, zp], 0.009, 0.009, C(0x3a342c)); else beam(B, [xr + RT / 2 - 0.001, yy - railDropAt(pc, i), zp], [xr + RT / 2 + 0.003, yy - railDropAt(pc, i), zp], 0.009, 0.009, C(0x5b5148)); } }
    }
    function railDropAt(pc, i) { return pc[2] ? pc[2] * (1 - (i - pc[0]) / (pc[1] - pc[0])) : 0; }
    if (rails >= 2) pieces(false).forEach(function (pc) { board(yTop, pc); });
    pieces(true).forEach(function (pc) { board(yBot, pc); });
    /* the CO2 supply pipe, cable-tied along the lower front edge of the bottom rail */
    if (o.pipe) {
      const pr = num(o.pipeRadius, 0.0125), xp = P / 2 + RT + pr + 0.001, yp0 = yBot - RH / 2 + pr + 0.006, pipeCol = C(0xd3d6d3), tieCol = C(0x18191a);
      const pipeY = function (z) { const q = z / sp - 0.25; return yp0 - pipeDrop(z) - 0.005 * Math.pow(Math.sin(2 * PI * q), 2); };
      const pipeX = function (z) { return xp + 0.03 * (pipeDrop(z) > 0 ? Math.min(1, pipeDrop(z) / 0.25) : 0) * 0.6; };
      const zs = []; for (let z = 0; z <= L + 1e-6; z += sp / 8) zs.push(Math.min(L, z));
      for (const key in sag) { const zA = +key * sp; for (let z = zA - 0.4; z <= zA + 0.55; z += 0.05) if (z > 0 && z < L) zs.push(z); }
      zs.sort(function (a, b) { return a - b; });
      const pts = []; let last = -1; const zEnd = o.pipeDown ? L - 0.2 : L;
      for (const z of zs) { if (z - last < 0.02 || z > zEnd) continue; last = z; pts.push([pipeX(z), pipeY(z), z]); }
      if (o.pipeDown) { const ye = pipeY(zEnd), rb = 0.11; for (let i = 1; i <= 5; i++) { const a = i / 5 * PI / 2; pts.push([xp, ye - rb * (1 - Math.cos(a)), zEnd + rb * Math.sin(a)]); } pts.push([xp, 0.3, zEnd + rb]); pts.push([xp, -0.03, zEnd + rb]); }
      tube(B, pts, pr, function (t, i) { return mul(pipeCol, pts[i][1] < 0.12 ? 0.8 : 1); }, { sides: 6, ref: [1, 0, 0], capStart: true, capEnd: true });
      /* taped joint: a white tape wrap over a push-fit coupler */
      const zj = Math.max(0.3, Math.min(L - 0.5, num(o.jointAt, 0.31) * L + 0.11)), jp = function (dz) { return [pipeX(zj + dz), pipeY(zj + dz), zj + dz]; }, tape = C(0xf1f1ec), tapeEdge = C(0xdcdcd4);
      tube(B, [jp(-0.085), jp(-0.045)], pr + 0.0018, tapeEdge, { sides: 8, ref: [1, 0, 0], capStart: true });
      tube(B, [jp(-0.045), jp(0.045)], pr + 0.0042, tape, { sides: 8, ref: [1, 0, 0], capStart: true, capEnd: true });
      tube(B, [jp(0.045), jp(0.085)], pr + 0.0018, tapeEdge, { sides: 8, ref: [1, 0, 0], capEnd: true });
      /* cable ties: a loop over the rail and round the pipe, with the cut tail left sticking out, two per bay */
      for (let i = 0; i < n; i++) for (let q = 0; q < 2; q++) {
        const z = (i + 0.25 + q * 0.5) * sp, yr = yBot - railDrop(z) + (sag[i] ? 0 : 0), yt = yr + RH / 2, yb2 = yr - RH / 2, xb = P / 2 + (sag[i] ? 0.03 * (1 - (z - i * sp) / sp) : 0), xf = xb + RT, yp = pipeY(z), xpp = pipeX(z), tw = 0.005, th = 0.0026;
        if (o.pipeDown && z > zEnd) continue;
        beam(B, [xb - 0.003, yt + th / 2, z], [xf + 0.003, yt + th / 2, z], tw, th, tieCol);                       // over the top
        beam(B, [xb - th / 2, yt, z], [xb - th / 2, yb2, z], th, tw, tieCol);                                         // down the back
        beam(B, [xb - 0.003, yb2 - th / 2, z], [xpp + pr * 0.4, yp - pr - th / 2, z], tw, th, tieCol);              // under
        beam(B, [xf + th / 2, yt, z], [xpp + pr + th / 2, yp + pr * 0.3, z], tw, th, tieCol, { side: [0, 0, 1] });   // down the face to the pipe
        beam(B, [xpp + pr + th / 2, yp + pr * 0.3, z], [xpp + pr * 0.4, yp - pr - th / 2, z], tw, th, tieCol, { side: [0, 0, 1] });
        const hd = [xpp + pr * 0.75, yp - pr * 0.75, z]; beam(B, [hd[0] - 0.004, hd[1], z], [hd[0] + 0.005, hd[1], z], 0.008, 0.007, tieCol);
        const tl = 0.07 + r() * 0.07; beam(B, hd, [hd[0] + tl * 0.82, hd[1] - tl * (0.25 + r() * 0.3), z + tl * (r() - 0.3) * 0.5], 0.0045, 0.0016, tieCol);
      }
    }
    return { n: n, sp: sp, yTop: yTop, yBot: yBot };
  }

  FF.register("railfence", {
    info: { title: "Timber post-and-rail fence", blurb: "Weathered post-and-rail fence along the track from the tank store. The grey-white CO2 supply pipe is cable-tied along its bottom rail; one rail has dropped and the pipe sags with it.", dims: [0.2, 1.2, 40] },
    build(opts) {
      opts = opts || {};
      const L = num(opts.length, 40), rails = opts.rails === 1 ? 1 : 2, H = num(opts.height, rails === 1 ? 0.45 : 1.2), r = FF.rng(num(opts.seed, 3)), B = new Builder();
      fenceRun(B, L, { height: H, rails: rails, pipe: opts.pipe === undefined ? true : !!opts.pipe, sagAt: opts.sagAt === undefined ? [0.6] : opts.sagAt, span: num(opts.span, 2.4), jointAt: opts.jointAt, pipeDown: opts.pipeDown === undefined ? true : !!opts.pipeDown, pipeRadius: opts.pipeRadius, fresh: !!opts.fresh }, r);
      const g = new T.Group(); g.add(B.mesh(matMatte())); return FF.shadow(g);
    }
  });

  /* ================================================================== KIOSK with fence corner and hazard sign */
  FF.register("kiosk", {
    info: { title: "Electrical kiosk and fence corner", blurb: "Grey electrical kiosk at the turn of the track, behind a two-rail fence corner that carries a yellow electrical hazard sign.", dims: [3.2, 2.0, 3.2] },
    build(opts) {
      opts = opts || {};
      const r = FF.rng(num(opts.seed, 5)), B = new Builder(), tp = tpl();
      const grey = C(0xa7aaa6), greyL = C(0xb7bab6), greyD = C(0x7f8482), seam = C(0x4f5352), conc = C(FF.PAL.concrete), dark = C(0x2a2d2e), W = 0.6, D = 0.5, Ht = 2.0;
      /* plinth, body with a slightly proud door, sloped cap */
      beam(B, [0, 0, 0], [0, 0.1, 0], W + 0.12, D + 0.12, function (t, k) { return mul(conc, k === 5 ? 1.05 : 0.92); });
      beam(B, [0, 0.1, 0], [0, Ht - 0.05, 0], W, D, function (t, k) { return mul(grey, k === 0 ? 1 : k === 2 ? 0.86 : 0.93); });
      beam(B, [0, Ht - 0.05, -0.01], [0, Ht, 0.0], W + 0.07, D + 0.08, function (t, k) { return k === 5 ? greyL : greyD; });
      const fz = D / 2;
      beam(B, [0, 0.2, fz + 0.006], [0, Ht - 0.14, fz + 0.006], W - 0.07, 0.012, greyL);                                 // door leaf
      [[-(W - 0.07) / 2 - 0.004, 0], [(W - 0.07) / 2 + 0.004, 0]].forEach(function (e) { beam(B, [e[0], 0.19, fz + 0.002], [e[0], Ht - 0.13, fz + 0.002], 0.008, 0.006, seam); });
      beam(B, [-(W - 0.06) / 2, 0.195, fz + 0.002], [(W - 0.06) / 2, 0.195, fz + 0.002], 0.006, 0.008, seam); beam(B, [-(W - 0.06) / 2, Ht - 0.135, fz + 0.002], [(W - 0.06) / 2, Ht - 0.135, fz + 0.002], 0.006, 0.008, seam);
      for (const hy of [0.42, 1.03, 1.64]) beam(B, [-(W - 0.07) / 2 + 0.004, hy - 0.045, fz + 0.016], [-(W - 0.07) / 2 + 0.004, hy + 0.045, fz + 0.016], 0.016, 0.014, greyD);   // hinges
      beam(B, [0.2, 1.02, fz + 0.016], [0.2, 1.14, fz + 0.016], 0.03, 0.012, dark); beam(B, [0.2, 1.08, fz + 0.022], [0.2, 1.08, fz + 0.04], 0.022, 0.022, C(0x8d9193));       // lock plate and barrel
      for (const vy of [0.34, 1.66]) for (let i = 0; i < 5; i++) beam(B, [-0.15, vy + i * 0.024, fz + 0.014], [0.15, vy + i * 0.024, fz + 0.014], 0.009, 0.007, i % 1 === 0 ? greyD : grey, { side: [0, 0.7, 0.7] });  // louvres
      /* label plate: white with a small hazard flash */
      beam(B, [-0.06, 1.42, fz + 0.0135], [0.1, 1.42, fz + 0.0135], 0.11, 0.002, C(0xf0f0ea), { side: [0, 1, 0] });
      const lz = fz + 0.0155; B.triO([-0.035, 1.385, lz], [0.025, 1.385, lz], [-0.005, 1.44, lz], [0, 1.4, 0], C(FF.PAL.yellow)); B.triO([-0.012, 1.398, lz + 0.0006], [0.002, 1.398, lz + 0.0006], [-0.005, 1.428, lz + 0.0006], [0, 1.4, 0], dark);
      beam(B, [0.04, 1.435, lz], [0.09, 1.435, lz], 0.006, 0.0008, C(0x5a5e60), { side: [0, 1, 0] }); beam(B, [0.04, 1.42, lz], [0.085, 1.42, lz], 0.006, 0.0008, C(0x5a5e60), { side: [0, 1, 0] }); beam(B, [0.04, 1.405, lz], [0.09, 1.405, lz], 0.006, 0.0008, C(0x5a5e60), { side: [0, 1, 0] });
      /* two black ducts rising into the base at the back */
      for (const dx of [-0.12, 0.1]) tube(B, [[dx, -0.02, -D / 2 - 0.05], [dx, 0.16, -D / 2 - 0.05], [dx, 0.24, -D / 2 - 0.02], [dx, 0.27, -D / 2 + 0.03]], 0.028, dark, { sides: 6, ref: [1, 0, 0], capEnd: true });

      /* fence corner in fresh timber: front arm along x (rails facing +z), side arm running back along -z (rails facing -x) */
      const cx = -0.78, cz = 0.78, arm = 2.4, fo = { height: 1.2, rails: 2, pipe: false, sagAt: [], fresh: true };
      let s0 = B.count(); fenceRun(B, arm, fo, r); B.place(s0, -PI / 2, cx + arm, 0, cz);
      s0 = B.count(); fenceRun(B, arm, Object.assign({ skipFirstPost: true }, fo), r); B.place(s0, PI, cx, 0, cz);
      /* hazard sign on a batten fixed to the corner post: yellow triangle, black border, black flash; plain alloy back */
      const sy0 = 1.14, sw = 0.46, sh = sw * 0.866, sz = cz + 0.085, yel = C(FF.PAL.yellow), blk = C(0x141414), ref = [cx, sy0 + sh / 3, cz];
      beam(B, [cx, 0.7, cz + 0.035 + 0.019], [cx, sy0 + sh * 0.72, cz + 0.035 + 0.019], 0.045, 0.038, mul(C(0xb59b6b), 0.95));
      const tri3 = function (k, z, col, rf) { const a = [cx - sw / 2 * k, sy0 + sh / 3 * (1 - k), z], b = [cx + sw / 2 * k, sy0 + sh / 3 * (1 - k), z], c = [cx, sy0 + sh / 3 * (1 - k) + sh * k, z]; B.triO(a, b, c, rf, col); return [a, b, c]; };
      tri3(1, sz, blk, ref); tri3(0.84, sz + 0.0012, yel, ref);
      const back = tri3(1, sz - 0.003, C(0xb9bdbf), [cx, sy0 + sh / 3, cz + 1]), front = [[cx - sw / 2, sy0, sz], [cx + sw / 2, sy0, sz], [cx, sy0 + sh, sz]];
      for (let i = 0; i < 3; i++) B.quadO(front[i], front[(i + 1) % 3], back[(i + 1) % 3], back[i], [cx, sy0 + sh / 3, sz - 0.0015], blk);
      /* lightning flash, as a zig-zag of five triangles */
      const fl = function (u, v) { return [cx + u * sw, sy0 + v * sh, sz + 0.0024]; }, fr = [cx, sy0 + sh / 3, cz];
      B.triO(fl(0.045, 0.66), fl(-0.075, 0.39), fl(0.0, 0.42), fr, blk); B.triO(fl(0.045, 0.66), fl(0.0, 0.42), fl(0.085, 0.66), fr, blk);
      B.triO(fl(-0.075, 0.39), fl(0.0, 0.42), fl(0.03, 0.36), fr, blk); B.triO(fl(0.0, 0.42), fl(0.075, 0.435), fl(0.03, 0.36), fr, blk);
      B.triO(fl(0.075, 0.435), fl(0.03, 0.36), fl(-0.035, 0.14), fr, blk);
      B.triO(fl(-0.035, 0.14), fl(-0.075, 0.25), fl(0.01, 0.225), fr, blk);                                             // arrow head
      for (const b of [[cx, sy0 + sh * 0.62], [cx, sy0 + 0.045]]) beam(B, [b[0], b[1], sz + 0.001], [b[0], b[1], sz + 0.006], 0.012, 0.012, C(0x9a9fa1));
      /* bramble scrambling over the corner, as the video shows */
      if (opts.bramble !== false) {
        const bc = C(0x55733c), bt = C(0x86994a), red = C(0x8a4a2e);
        const spots = [[cx + 0.45, 0.24, cz - 0.22, 0.42, 0.3], [cx + 1.25, 0.2, cz - 0.2, 0.5, 0.26], [cx + 0.1, 0.3, cz - 0.6, 0.4, 0.34], [cx + 0.18, 0.2, cz - 1.5, 0.45, 0.28], [cx + 1.9, 0.16, cz - 0.15, 0.36, 0.2], [cx + 0.75, 0.55, cz - 0.06, 0.34, 0.2], [cx + 0.1, 0.5, cz - 1.0, 0.3, 0.22]];
        spots.forEach(function (s) { lump(B, tp.dome5s, [s[0], s[1] - s[4] * 0.6, s[2]], [s[3], s[4] * 1.6, s[3] * (0.8 + r() * 0.4)], { col: bc, top: bt, amp: 0.3, yellow: 0.07, yellowCol: red, leaf: 0.13, per: 3.2, inner: 0.72 }, r); });
        for (let i = 0; i < 7; i++) { const a = [cx + 0.1 + r() * 1.9, 0.2 + r() * 0.3, cz - 0.15 - r() * 0.2], b = [a[0] + (r() - 0.5) * 0.7, 0.03, cz + 0.25 + r() * 0.35], m = [(a[0] + b[0]) / 2, 0.75 + r() * 0.35, cz + 0.08];
          const pts = bend(a, m, b, 5); tube(B, pts, 0.006, C(0x6a4a3a), { sides: 3 });
          for (let j = 1; j < 5; j++) { const p = pts[j], d = 0.07 + r() * 0.04, ang = r() * 6.28, q = [p[0] + Math.cos(ang) * d, p[1] + 0.03, p[2] + Math.sin(ang) * d], w2 = [-(q[2] - p[2]) * 0.45, 0, (q[0] - p[0]) * 0.45]; B.tri(p, [(p[0] + q[0]) / 2 + w2[0], q[1], (p[2] + q[2]) / 2 + w2[2]], q, mul(bc, 0.9), bt, r() < 0.2 ? red : bt); } }
      }
      const g = new T.Group(); g.add(B.mesh(matRough())); return FF.shadow(g);
    }
  });

  /* ================================================================== SOLAR ARRAY (vertical, bifacial, fence-like) */
  let cellTex = null;
  function cellTexture() {
    if (cellTex) return cellTex;
    cellTex = FF.canvasTex(512, 256, function (ctx, w, h) {
      ctx.fillStyle = "#8f93b4"; ctx.fillRect(0, 0, w, h);                         // the light lines between cells
      const cols = 24, rows = 6, m = 5, mid = 6, cw = (w - 2 * m - mid) / cols, ch = (h - 2 * m) / rows; let s = 7;
      const rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = m + i * cw + (i >= cols / 2 ? mid : 0), y = m + j * ch, k = rnd();
        ctx.fillStyle = "rgb(" + Math.round(38 + k * 8) + "," + Math.round(31 + k * 8) + "," + Math.round(96 + k * 14) + ")"; ctx.fillRect(x + 0.5, y + 0.6, cw - 1.0, ch - 1.2);
        ctx.fillStyle = "rgba(150,150,200,0.16)"; for (let b = 1; b < 5; b++) ctx.fillRect(x + 0.7, y + b * ch / 5, cw - 1.4, 0.6); }                      // busbars
      const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, "rgba(255,255,255,0.05)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,20,0.1)"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
    return cellTex;
  }
  FF.register("solararray", {
    info: { title: "Vertical solar array", blurb: "A fence-like row of bifacial solar panels standing on edge on galvanised posts, two tiers high with a lower section at one end, in the field east of the plots.", dims: [0.2, 2.7, 16] },
    build(opts) {
      opts = opts || {};
      const bays = Math.max(1, Math.round(num(opts.bays, 8))), bw = num(opts.bay, 2.0), ph = num(opts.panelHeight, 1.0), gap = 0.04;
      const low = Math.max(0, Math.min(bays, opts.lowBays === undefined ? Math.round(bays * 0.375) : Math.round(opts.lowBays)));
      const clear = opts.height !== undefined ? Math.max(0.15, num(opts.height, 2.7) - 2 * ph - gap - 0.06) : num(opts.clearance, 0.6);
      const L = bays * bw, z0 = -L / 2, B = new Builder(), galv = C(FF.PAL.galv), galvD = C(FF.PAL.galvDark), alu = C(0xc3c8ca), blk = C(0x1b1d1f);
      const yMid = clear + ph + gap / 2, yTopTall = clear + 2 * ph + gap + 0.03, cp = [], cn = [], cu = [];
      const tall = function (b) { return b >= low; };
      for (let i = 0; i <= bays; i++) { const isTall = (i < bays && tall(i)) || (i > 0 && tall(i - 1)), top = isTall ? yTopTall + 0.06 : yMid + 0.07, z = z0 + i * bw;
        beam(B, [0, -0.02, z], [0, top, z], 0.07, 0.07, function (t, k) { return k === 5 ? mul(galv, 1.1) : mul(galv, 0.9 + 0.1 * (k % 2)); });
        beam(B, [0, 0, z], [0, 0.012, z], 0.2, 0.2, galvD);                                                                 // base plate
        for (const bx of [-0.07, 0.07]) for (const bz of [-0.07, 0.07]) beam(B, [bx, 0.012, z + bz], [bx, 0.03, z + bz], 0.022, 0.022, galv); }
      /* rails: bottom and middle run the whole length, the top rail only over the two-tier section */
      beam(B, [0, clear - 0.03, z0], [0, clear - 0.03, z0 + L], 0.045, 0.045, galvD); beam(B, [0, yMid, z0], [0, yMid, z0 + L], 0.04, 0.03, galvD);
      if (low < bays) beam(B, [0, yTopTall, z0 + low * bw], [0, yTopTall, z0 + L], 0.045, 0.045, galvD);
      /* cable tray under the bottom rail */
      beam(B, [-0.05, clear - 0.085, z0 + 0.04], [-0.05, clear - 0.085, z0 + L - 0.04], 0.05, 0.035, mul(galv, 0.82));
      for (let b = 0; b < bays; b++) for (let tier = 0; tier < (tall(b) ? 2 : 1); tier++) {
        const za = z0 + b * bw + 0.055, zb = z0 + (b + 1) * bw - 0.055, ya = clear + tier * (ph + gap), yb = ya + ph, ft = 0.03, fw = 0.032;
        beam(B, [0, ya + ft / 2, za], [0, ya + ft / 2, zb], fw, ft, alu); beam(B, [0, yb - ft / 2, za], [0, yb - ft / 2, zb], fw, ft, alu);
        beam(B, [0, ya + ft, za + ft / 2], [0, yb - ft, za + ft / 2], fw, ft, alu, { noCaps: true }); beam(B, [0, ya + ft, zb - ft / 2], [0, yb - ft, zb - ft / 2], fw, ft, alu, { noCaps: true });
        /* clamps to the posts */
        for (const cy of [ya + 0.2, yb - 0.2]) { beam(B, [0, cy, za - 0.03], [0, cy, za + 0.02], 0.05, 0.05, galv); beam(B, [0, cy, zb - 0.02], [0, cy, zb + 0.03], 0.05, 0.05, galv); }
        /* junction boxes and leads on the -x face, tucked under the top frame */
        const zm = (za + zb) / 2; for (const jz of [zm - 0.16, zm, zm + 0.16]) beam(B, [-0.024, yb - 0.075, jz - 0.035], [-0.024, yb - 0.075, jz + 0.035], 0.016, 0.045, blk);
        tube(B, bend([-0.03, yb - 0.09, zm - 0.2], [-0.036, yb - 0.2, zm - 0.6], [-0.03, yb - 0.06, zb - 0.02], 4), 0.004, blk, { sides: 4 });
        tube(B, bend([-0.03, yb - 0.09, zm + 0.2], [-0.036, yb - 0.17, (zm + zb) / 2], [-0.03, yb - 0.06, zb - 0.02], 3), 0.004, blk, { sides: 4 });
        /* cell faces, both sides (the modules are bifacial) */
        for (const sx of [1, -1]) { const x = sx * 0.011, a = [x, ya + ft, za + ft], b2 = [x, ya + ft, zb - ft], c = [x, yb - ft, zb - ft], d = [x, yb - ft, za + ft];
          const quad = sx > 0 ? [a, b2, c, a, c, d] : [b2, a, d, b2, d, c], uv = sx > 0 ? [1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1] : [1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1];
          for (const p of quad) { cp.push(p[0], p[1], p[2]); cn.push(sx, 0, 0); } for (const v of uv) cu.push(v); }
      }
      const g = new T.Group(); g.add(B.mesh(matMetal()));
      const cg = new T.BufferGeometry(); cg.setAttribute("position", new T.Float32BufferAttribute(cp, 3)); cg.setAttribute("normal", new T.Float32BufferAttribute(cn, 3)); cg.setAttribute("uv", new T.Float32BufferAttribute(cu, 2));
      g.add(new T.Mesh(cg, FF.stdMat("boundary:solarcells", { map: cellTexture(), roughness: 0.32, metalness: 0.1, envMapIntensity: 0.45 })));
      return FF.shadow(g);
    }
  });

  /* ================================================================== POLYTUNNEL (straight-sided polycarbonate tunnel) */
  FF.register("polytunnel", {
    info: { title: "Polycarbonate growing tunnel", blurb: "Straight-sided polycarbonate tunnel with an arched roof on galvanised hoops, south-east of the plots beside the cabin.", dims: [13, 2.6, 4] },
    build(opts) {
      opts = opts || {};
      const L = num(opts.length, 13), W = num(opts.width, 4), A = num(opts.height, 2.6), E = Math.min(A - 0.2, num(opts.eave, 1.9)), hw = W / 2, rise = A - E, R = (hw * hw + rise * rise) / (2 * rise), cy = A - R, a0 = Math.asin(hw / R);
      const nb = Math.max(1, Math.round(L / num(opts.hoopSpacing, 1.2))), sp = L / nb, NS = 8, B = new Builder(), galv = C(FF.PAL.galv), galvD = C(FF.PAL.galvDark), s = 0.04;
      const arc = function (u, extra) { const an = u * a0; return [(R + (extra || 0)) * Math.sin(an), cy + (R + (extra || 0)) * Math.cos(an)]; };   // [z, y]
      const gc = function (t, k) { return mul(galv, k === 2 ? 1.06 : k === 0 ? 0.84 : 0.95); };
      for (let i = 0; i <= nb; i++) { const x = -L / 2 + i * sp, endH = i === 0 || i === nb, ps = endH ? 0.05 : s;
        for (const sd of [-1, 1]) beam(B, [x, 0, sd * hw], [x, E, sd * hw], ps, ps, gc, { noCaps: true });
        for (let j = 0; j < NS; j++) { const p = arc(-1 + 2 * j / NS), q = arc(-1 + 2 * (j + 1) / NS); beam(B, [x, p[1], p[0]], [x, q[1], q[0]], ps, ps, gc, { side: [1, 0, 0], noCaps: true }); } }
      /* long rails: base, low, mid, eave on each side; three purlins under the roof */
      for (const sd of [-1, 1]) { for (const y of [0.03, 0.42, 0.95]) beam(B, [-L / 2, y, sd * hw], [L / 2, y, sd * hw], 0.03, 0.03, mul(galvD, 1.05)); beam(B, [-L / 2, E, sd * hw], [L / 2, E, sd * hw], 0.05, 0.05, galvD); }
      for (const u of [-0.5, 0, 0.5]) { const p = arc(u, -0.035); beam(B, [-L / 2, p[1], p[0]], [L / 2, p[1], p[0]], 0.03, 0.03, galvD); }
      /* gable ends: tie beam, door posts, rails, a framed door leaf and knee braces */
      const dw = 0.5;
      for (const ex of [-1, 1]) { const x = ex * L / 2, xo = x + ex * 0.012;
        beam(B, [x, E, -hw], [x, E, hw], s, s, galvD);
        for (const z of [-dw, dw]) { const yt = cy + Math.sqrt(R * R - z * z); beam(B, [x, 0, z], [x, yt, z], s, s, gc, { noCaps: true }); }
        for (const sd of [-1, 1]) { for (const y of [0.03, 0.42, 0.95]) beam(B, [x, y, sd * dw], [x, y, sd * hw], 0.03, 0.03, galvD); beam(B, [x, E - 0.5, sd * hw], [x, E, sd * (hw - 0.5)], 0.03, 0.03, galvD, { side: [1, 0, 0] }); }
        beam(B, [x, A - 0.02, 0], [x, E, 0], 0.03, 0.03, galvD);                                                             // king post over the door
        const dh = E - 0.06; for (const z of [-dw + 0.045, dw - 0.045]) beam(B, [xo, 0.05, z], [xo, dh, z], 0.03, 0.035, gc);
        for (const y of [0.065, 0.95, dh - 0.015]) beam(B, [xo, y, -dw + 0.06], [xo, y, dw - 0.06], 0.03, 0.03, galvD);
        beam(B, [xo + ex * 0.03, 1.0, dw - 0.11], [xo + ex * 0.03, 1.0, dw - 0.23], 0.02, 0.02, C(0xe9e9e4));               // lever handle
      }
      const g = new T.Group(); g.add(B.mesh(matMetal()));
      /* skins: twin-wall polycarbonate walls and gables, frostier roof */
      const Wl = new Builder(), Rf = new Builder(), wh = [1, 1, 1], o = 0.024, xe = L / 2 + o;
      for (const sd of [-1, 1]) for (const tw of [0, 0.01]) Wl.quadO([-xe, 0, sd * (hw + o + tw)], [xe, 0, sd * (hw + o + tw)], [xe, E + 0.02, sd * (hw + o + tw)], [-xe, E + 0.02, sd * (hw + o + tw)], [0, 1, 0], wh);
      for (const ex of [-1, 1]) for (const tw of [0, 0.01]) { const x = ex * (xe + tw), ref = [0, 1, 0]; Wl.quadO([x, 0, -hw - o], [x, 0, hw + o], [x, E, hw + o], [x, E, -hw - o], ref, wh);
        for (let j = 0; j < NS; j++) { const p = arc(-1 + 2 * j / NS), q = arc(-1 + 2 * (j + 1) / NS); Wl.triO([x, E, 0], [x, p[1], p[0]], [x, q[1], q[0]], ref, wh); } }
      const ov = 1.035, xr = L / 2 + 0.07;
      for (let j = 0; j < NS; j++) { const p = arc((-1 + 2 * j / NS) * ov, 0.03), q = arc((-1 + 2 * (j + 1) / NS) * ov, 0.03); Rf.quadO([-xr, p[1], p[0]], [xr, p[1], p[0]], [xr, q[1], q[0]], [-xr, q[1], q[0]], [0, 0, 0], wh); }
      const wm = Wl.mesh(FF.mat("poly")), rm = Rf.mesh(FF.mat("polyRoof")); wm.geometry.deleteAttribute("color"); rm.geometry.deleteAttribute("color"); wm.renderOrder = 2; rm.renderOrder = 3; g.add(wm); g.add(rm);
      return FF.shadow(g);
    }
  });

  /* ================================================================== HEDGE */
  const SPECIES = [
    { name: "hawthorn", col: 0x486a39, top: 0x6c8b47, w: 3, yellow: 0.03 },
    { name: "blackthorn", col: 0x3c5a3a, top: 0x56733f, w: 2, yellow: 0.02 },
    { name: "ivy", col: 0x35523a, top: 0x4c6a40, w: 0.9, yellow: 0 },
    { name: "hazel", col: 0x577a3c, top: 0x84a04d, w: 1.5, yellow: 0.07 },
    { name: "elder", col: 0x5f813e, top: 0x93a650, w: 1.1, yellow: 0.14 },
    { name: "bramble", col: 0x4f6f3a, top: 0x7b9148, w: 1.0, yellow: 0.06 }
  ];
  function pickSpecies(r) { let tot = 0; for (const s of SPECIES) tot += s.w; let v = r() * tot; for (const s of SPECIES) { v -= s.w; if (v <= 0) return s; } return SPECIES[0]; }

  /* A run of merged shrubs along z, centred on the origin: a dark woody body under a loose shell of leaf sprays.
     o: {density (sprays per m2), leaf (spray size), step (station spacing), crowns (extra crowns standing proud of the top), shoots} Returns the shrub list. */
  function hedgeBody(B, r, L, H, W, o) {
    const tp = tpl(), yellow = C(0xb9ad45);
    /* the row of shrubs: each has its own species colour, height and girth, and they merge where they meet */
    const shrubs = []; let z = -L / 2;
    while (z < L / 2 - 0.3) { const sp = pickSpecies(r), w = Math.min(L / 2 - z, 0.9 + r() * 1.7), dip = r() < 0.12; let h = H * (dip ? 0.62 + r() * 0.1 : 0.8 + r() * 0.34); if (sp.name === "hazel" || sp.name === "elder") h *= 1.07; if (sp.name === "bramble" || sp.name === "ivy") h *= 0.88;
      shrubs.push({ z0: z, z1: z + w, w: w, h: h, wk: 0.8 + r() * 0.4, sp: sp, col: C(sp.col), top: C(sp.top) }); z += w; }
    const at = function (zz) { let lo = 0, hi = shrubs.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (zz <= shrubs[m].z1) hi = m; else lo = m + 1; } return shrubs[lo]; };
    const ns = Math.max(2, Math.round(L / (o.step || 0.45))), XF = [-0.9, -1, -0.94, -0.56, 0, 0.56, 0.94, 1, 0.9], YF = [0, 0.3, 0.62, 0.9, 1, 0.9, 0.62, 0.3, 0], rings = [];
    for (let i = 0; i <= ns; i++) { const zz = -L / 2 + L * i / ns, s = at(zz), u = Math.max(0, Math.min(1, (zz - s.z0) / s.w)), b = Math.pow(Math.sin(PI * u), 0.6), endK = Math.min(1, 0.55 + Math.min(i, ns - i) * 0.3);
      const h = s.h * (0.8 + 0.2 * b) * (0.8 + 0.2 * endK), hwd = W / 2 * s.wk * (0.78 + 0.22 * b) * endK, ring = [];
      for (let k = 0; k < 9; k++) ring.push([XF[k] * hwd + (r() - 0.5) * 0.16, YF[k] * h + (k === 0 || k === 8 ? 0 : (r() - 0.5) * 0.2), zz + (k === 0 || k === 8 || i === 0 || i === ns ? 0 : (r() - 0.5) * 0.14)]);
      ring.s = s; ring.h = h; rings.push(ring); }
    const dens = o.density, leafSz = o.leaf;
    const face = function (a, b, c, ref, hh) {
      const cr = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]), area = 0.5 * Math.hypot(cr[0], cr[1], cr[2]); if (area < 1e-9) return; let n = norm(cr);
      if (n[0] * (a[0] - ref[0]) + n[1] * (a[1] - ref[1]) + n[2] * (a[2] - ref[2]) < 0) n = [-n[0], -n[1], -n[2]];
      const s0 = at(a[2]), dk = function (p) { return mul(s0.col, 0.3 + 0.22 * Math.min(1, p[1] / hh)); };
      B.tri(a, b, c, dk(a), dk(b), dk(c), n, n, n);
      const want = area * dens, cnt = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
      for (let j = 0; j < cnt; j++) { let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, P = [a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v];
        const s = at(P[2] + (r() - 0.5) * 1.1), t = Math.max(0, Math.min(1, P[1] / hh)); let base = mix(s.col, s.top, t * t); if (s.sp.yellow && r() < s.sp.yellow) base = mix(base, yellow, 0.45);
        const sh = (0.66 + 0.4 * t) * (0.84 + 0.32 * r()); leafTri(B, P, norm([n[0], n[1] + 0.25, n[2]]), leafSz * (0.72 + 0.56 * r()), mul(base, sh * 0.78), mul(base, sh), r); } };
    for (let i = 0; i < ns; i++) { const a = rings[i], b = rings[i + 1], ref = [0, a.h * 0.35, (a[0][2] + b[0][2]) / 2], hh = (a.h + b.h) / 2;
      for (let k = 0; k < 8; k++) { face(a[k], a[k + 1], b[k + 1], ref, hh); face(a[k], b[k + 1], b[k], ref, hh); } }
    for (const e of [rings[0], rings[ns]]) for (let k = 1; k < 7; k++) face(e[0], e[k], e[k + 1], [0, 1, 0], e.h);
    /* some shrubs carry a crown standing proud of the line */
    if (o.crowns) for (const s of shrubs) if (s.w > 1.1 && r() < o.crowns) { const rr = Math.min(0.9, s.w * 0.42) * (0.8 + r() * 0.3), zc = (s.z0 + s.z1) / 2 + (r() - 0.5) * 0.3;
      lump(B, tp.ico0, [(r() - 0.5) * W * 0.3, s.h * 0.98 + rr * 0.1, zc], [Math.min(W * 0.55, rr), rr * (0.7 + r() * 0.3), rr], { col: s.col, top: s.top, yellow: s.sp.yellow, yellowCol: yellow, amp: 0.3, leaf: leafSz * 0.95, per: 2.4, inner: 0.72 }, r); }
    /* long shoots standing up out of the top */
    if (o.shoots !== false) for (let i = 1; i < ns; i++) if (r() < 0.55) { const t = rings[i][4], s = rings[i].s, hh = 0.25 + r() * 0.5, dx = (r() - 0.5) * 0.3, dz = (r() - 0.5) * 0.3, w = 0.05 + r() * 0.05, c = mul(s.top, 0.9 + r() * 0.2), nn = norm([dx, 0.4, dz + 0.6]);
      B.tri([t[0] - w + dx, t[1] - 0.1, t[2] + dz], [t[0] + w + dx, t[1] - 0.1, t[2] + dz], [t[0] + dx * 2.2, t[1] + hh, t[2] + dz * 2.2], mul(c, 0.7), mul(c, 0.7), c, nn, nn, nn); }
    return shrubs;
  }

  FF.register("hedge", {
    info: { title: "Field hedge", blurb: "Tall mixed hedge on the western boundary: hawthorn, blackthorn, hazel and elder grown together with ivy, bramble at the foot and a few ash saplings breaking the top line.", dims: [1.4, 2.6, 60] },
    build(opts) {
      opts = opts || {};
      const L = num(opts.length, 60), H = num(opts.height, 2.6), W = num(opts.width, 1.4), r = FF.rng(num(opts.seed, 11)), B = new Builder(), tp = tpl(), yellow = C(0xb9ad45);
      hedgeBody(B, r, L, H, W, { density: num(opts.density, 27), leaf: num(opts.leaf, 0.3), crowns: 0.4 });
      /* a few ash trees standing well above the line, already turning yellow-green */
      const nTall = opts.tallTrees === undefined ? Math.max(1, Math.round(L / 17)) : Math.max(0, Math.round(opts.tallTrees)), ashC = C(0x71893f), ashT = C(0xa3a94a), bark = C(0x6b6252);
      for (let i = 0; i < nTall; i++) { const zc = -L / 2 + (i + 0.3 + r() * 0.4) * L / nTall, ht = H * (1.9 + r() * 0.6), x0 = (r() - 0.5) * W * 0.3, top = [x0 + (r() - 0.5) * 0.6, ht - 0.6, zc + (r() - 0.5) * 0.6], spread = 1.0 + r() * 0.5;
        tube(B, [[x0, 0, zc], [x0 + 0.05, H * 0.8, zc], lerp3([x0, H, zc], top, 0.6), top], [0.1, 0.085, 0.06, 0.02], bark, { sides: 5 });
        const nl = 9; for (let j = 0; j < nl; j++) { const t = j / (nl - 1), a = j * 2.4 + r(), rad = spread * (0.3 + 0.7 * Math.sin(PI * (0.12 + 0.8 * t))) * (0.75 + r() * 0.35), lr = 0.55 + r() * 0.3;
            const c = [top[0] + Math.cos(a) * rad * 0.8, H * 1.08 + (ht - H * 1.08 - 0.3) * t, top[2] + Math.sin(a) * rad], st = lerp3([x0, H * 0.9, zc], top, 0.2 + 0.65 * t);
            tube(B, [st, lerp3(st, c, 0.6), c], [0.035, 0.022, 0.008], bark, { sides: 3 });
            lump(B, tp.ico0, c, [lr, lr * (0.8 + r() * 0.3), lr * 1.1], { col: ashC, top: ashT, yellow: 0.14, yellowCol: yellow, amp: 0.3, ao: 0.82 + 0.18 * t, leaf: 0.3, per: 2.9, inner: 0.7 }, r); } }
      /* bramble at the foot on both sides: low mounds and arching stems */
      const brC = C(0x4f6f3a), brT = C(0x7e9449), red = C(0x8a4a2e), cane = C(0x5e4636);
      for (const sd of [-1, 1]) { let zz = -L / 2 + r() * 1.2;
        while (zz < L / 2 - 0.4) { const rr = 0.32 + r() * 0.3;
          lump(B, tp.dome5s, [sd * (W * 0.5 + 0.02 + r() * 0.14), -0.04, zz], [rr, 0.28 + r() * 0.3, rr * (1.1 + r() * 0.6)], { col: brC, top: brT, yellow: 0.07, yellowCol: red, amp: 0.3, ao: 0.92, leaf: 0.16, per: 1.7, inner: 0.75 }, r);
          if (r() < 0.55) { const a = [sd * W * 0.36, 0.5 + r() * 0.7, zz + (r() - 0.5) * 0.5], b = [sd * (W * 0.5 + 0.25 + r() * 0.35), 0.04, zz + (r() - 0.5) * 1.2], m = [(a[0] + b[0]) / 2 + sd * 0.1, a[1] + 0.3 + r() * 0.3, (a[2] + b[2]) / 2];
            const pts = bend(a, m, b, 4); tube(B, pts, 0.007, cane, { sides: 3 });
            for (let j = 1; j < 4; j++) { const p = pts[j], d = 0.08 + r() * 0.05, ang = r() * 6.28, q = [p[0] + Math.cos(ang) * d, p[1] + 0.02, p[2] + Math.sin(ang) * d]; B.tri(p, [(p[0] + q[0]) / 2 - (q[2] - p[2]) * 0.5, q[1] + 0.01, (p[2] + q[2]) / 2 + (q[0] - p[0]) * 0.5], q, mul(brC, 0.9), brT, r() < 0.2 ? red : brT); } }
          zz += 0.9 + r() * 1.9; } }
      B.floor(0); const g = new T.Group(); g.add(B.mesh(matLeaf())); return FF.shadow(g);
    }
  });

  /* ================================================================== TREE LINE */
  const TREES = {
    oak:     { h: [8.2, 10], R: [3.3, 4.2], cb: [2.5, 3.2], tr: 0.3, n: 21, lr: [0.27, 0.19], col: 0x3f6836, top: 0x64873f, yellow: 0.03, bark: 0x5f5244 },
    syc:     { h: [7.0, 9.2], R: [2.8, 3.6], cb: [2.4, 3.0], tr: 0.26, n: 18, lr: [0.29, 0.19], col: 0x375a32, top: 0x527a3d, yellow: 0.02, bark: 0x6a6258 },
    ash:     { h: [8.6, 10], R: [2.2, 2.8], cb: [3.0, 3.9], tr: 0.2, n: 14, lr: [0.27, 0.15], col: 0x5f8845, top: 0x88a552, yellow: 0.08, bark: 0x7c7667 },
    beech:   { h: [6.8, 8.4], R: [2.7, 3.3], cb: [2.3, 2.9], tr: 0.25, n: 17, lr: [0.29, 0.18], col: 0x4c3838, top: 0x6c4a44, yellow: 0, bark: 0x77736b },
    cypress: { h: [7.6, 9.8], R: [1.35, 1.8] }
  };
  function rr2(r, a) { return a[0] + (a[1] - a[0]) * r(); }
  function broadleaf(B, r, x, z, sp, tp) {
    const h = rr2(r, sp.h), R = rr2(r, sp.R), Rz = R * (0.8 + r() * 0.15), cb = rr2(r, sp.cb), tr = sp.tr * (0.9 + r() * 0.25), bark = C(sp.bark), barkD = mul(bark, 0.75), col = C(sp.col), top = C(sp.top), yellow = C(0xb9ad45);
    const lean = [(r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.5], fork = [x + lean[0], cb * (0.86 + r() * 0.1), z + lean[2]], bc = function (t) { return mix(barkD, bark, Math.min(1, t * 2.5)); };
    tube(B, [[x, -0.05, z], [x + lean[0] * 0.15, 0.45, z + lean[2] * 0.15], [x + lean[0] * 0.6, fork[1] * 0.6, z + lean[2] * 0.6], fork], [tr * 1.6, tr * 1.08, tr * 0.95, tr * 0.86], bc, { sides: 8 });
    const yc = cb + (h - cb) * 0.3, Ry = h - yc, N = sp.n, phase = r() * 6.28, cx = x + lean[0] * 0.5, cz = z + lean[2] * 0.5;
    tube(B, [fork, [cx, yc + Ry * 0.25, cz], [cx + (r() - 0.5) * 0.4, yc + Ry * 0.72, cz]], [tr * 0.7, tr * 0.42, tr * 0.12], bark, { sides: 5 });
    let mainMid = fork; const skew = [(r() - 0.5) * R * 0.5, (r() - 0.5) * R * 0.4];
    for (let i = 0; i < N; i++) {
      const yy = 1 - (i + 0.5) / N * 1.2, rad = Math.sqrt(Math.max(0, 1 - yy * yy)), ph = i * 2.39996 + phase + (r() - 0.5) * 0.5, lr = R * (sp.lr[0] + sp.lr[1] * r()), dx = rad * Math.cos(ph), dz = rad * Math.sin(ph);
      const c = [cx + dx * (R - lr * 0.75) + (r() - 0.5) * R * 0.22 + skew[0] * Math.max(0, yy), yc + yy * (Ry - lr * 0.5) + (r() - 0.5) * R * 0.16, cz + dz * (Rz - lr * 0.75) + (r() - 0.5) * R * 0.22 + skew[1] * Math.max(0, yy)];
      if (i % 3 === 0) { const mid = lerp3(fork, c, 0.55); mid[1] += 0.1 * Math.hypot(c[0] - fork[0], c[2] - fork[2]); tube(B, [fork, mid, c], [tr * 0.5, tr * 0.28, tr * 0.08], bark, { sides: 5 }); mainMid = mid; }
      else tube(B, [mainMid, c], [tr * 0.2, tr * 0.06], bark, { sides: 3 });
      lump(B, tp.ico0, c, [lr * (1 + r() * 0.3), lr * (0.6 + r() * 0.22), lr * (1 + r() * 0.3)], { col: col, top: top, ao: 0.72 + 0.28 * Math.max(0, yy), amp: 0.25, yellow: sp.yellow, yellowCol: yellow, leaf: lr * 0.47, per: 5, inner: 0.76, away: [cx, yc, cz] }, r);
    }
  }
  function cypress(B, r, x, z, sp, tp) {
    const h = rr2(r, sp.h), R = rr2(r, sp.R), nt = 8, col = C(0x2c4630), top = C(0x4a683f), dark = C(0x15221a), bark = C(0x574536);
    tube(B, [[x, -0.05, z], [x, 1.2, z]], [0.17, 0.12], bark, { sides: 6 });
    tube(B, [[x, 0.7, z], [x, h * 0.5, z], [x, h - 0.4, z]], [R * 0.5, R * 0.36, 0.06], dark, { sides: 7 });
    for (let k = 0; k < nt; k++) { const t = k / (nt - 1), y = 0.95 + t * (h - 2.3), rr = R * (1 - 0.82 * Math.pow(t, 1.2)), m = Math.max(3, Math.round(3 + 4 * (1 - t)));
      for (let j = 0; j < m; j++) { const a = j / m * 6.283 + k * 1.1 + (r() - 0.5) * 0.5, vy = (h / nt) * (0.95 + r() * 0.35);
        lump(B, tp.dome5s, [x + Math.cos(a) * rr * 0.48, y, z + Math.sin(a) * rr * 0.48], [rr * (0.58 + r() * 0.14), vy, rr * (0.58 + r() * 0.14)], { dir: [Math.cos(a) * 0.5, 0.86, Math.sin(a) * 0.5], col: col, top: top, amp: 0.2, ao: 0.78 + 0.22 * t, leaf: 0.42, per: 2.4, inner: 0.8, ax: [Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25] }, r); } }
    lump(B, tp.dome5s, [x + (r() - 0.5) * 0.15, h - 1.25, z], [0.4, 1.25, 0.4], { col: col, top: top, amp: 0.16, leaf: 0.36, per: 1.6, inner: 0.7, ax: [0, 1, 0] }, r);
  }
  FF.register("treeline", {
    info: { title: "Tree line", blurb: "The belt of mature trees north of the plots: oak, sycamore and ash with a copper beech and dark cypress among them, over a scrubby understorey.", dims: [40, 10, 9] },
    build(opts) {
      opts = opts || {};
      const L = num(opts.length, 40), r = FF.rng(num(opts.seed, 5)), B = new Builder(), tp = tpl();
      const n = Math.max(1, Math.round(L / 4.4)), order = ["oak", "cypress", "syc", "ash", "oak", "beech", "syc", "cypress", "oak", "ash", "syc"], off = Math.floor(r() * order.length), xs = [];
      for (let i = 0; i < n; i++) { const kind = order[(i + off) % order.length], x = n === 1 ? 0 : -L / 2 + 2.6 + i * (L - 5.2) / (n - 1) + (r() - 0.5) * 1.3, z = (r() - 0.5) * 2.2 - (kind === "cypress" ? 0.8 : 0); xs.push(x);
        if (kind === "cypress") cypress(B, r, x, z, TREES.cypress, tp); else broadleaf(B, r, x, z, TREES[kind], tp); }
      /* understorey: a rough belt of hawthorn, elder and bramble scrub that the trunks rise out of */
      if (opts.understorey !== false) { const s0 = B.count(); hedgeBody(B, r, Math.max(2, L - 1.2), num(opts.scrubHeight, 1.6), 2.3, { density: 13, leaf: 0.42, step: 0.62, crowns: 0.3, shoots: false }); B.place(s0, PI / 2, 0, 0, 0.5); }
      B.floor(0); const g = new T.Group(); g.add(B.mesh(matLeaf())); return FF.shadow(g);
    }
  });

  /* ================================================================== DOCK STRIP (unmown margin) */
  FF.register("dockstrip", {
    info: { title: "Unmown margin", blurb: "The uncut strip along the eastern edge of the plots: tall rust-brown dock seed heads and thistles standing in rough, pale grass.", dims: [0.8, 1.5, 30] },
    build(opts) {
      opts = opts || {};
      const L = num(opts.length, 30), W = num(opts.width, 0.8), r = FF.rng(num(opts.seed, 9)), B = new Builder(), dens = num(opts.density, 1);
      const straw = C(0xb9b77a), strawL = C(0xd0c98c), grassG = C(0x8fa860), up = [0, 1, 0];
      /* pale rough-grass mat */
      const seg = Math.max(1, Math.round(L / 1.0)); let wl = W / 2, wr = W / 2;
      for (let i = 0; i < seg; i++) { const za = -L / 2 + L * i / seg, zb = -L / 2 + L * (i + 1) / seg, wl2 = W / 2 * (0.85 + r() * 0.3), wr2 = W / 2 * (0.85 + r() * 0.3), c1 = mul(mix(straw, grassG, 0.6 + r() * 0.25), 0.86), c2 = mul(mix(straw, grassG, 0.6 + r() * 0.25), 0.86);
        B.tri([-wl, 0.03, za], [wr, 0.03, za], [wr2, 0.03, zb], c1, c1, c2, up, up, up); B.tri([-wl, 0.03, za], [wr2, 0.03, zb], [-wl2, 0.03, zb], c1, c2, c2, up, up, up); wl = wl2; wr = wr2; }
      /* grass tufts */
      const nTuft = Math.round(L * 12 * dens);
      for (let i = 0; i < nTuft; i++) { const px = (r() - 0.5) * W * 0.95, pz = (r() - 0.5) * L, nb = 4 + Math.floor(r() * 3), hh = 0.2 + r() * 0.3, base = mix(grassG, straw, 0.3 + r() * 0.6);
        for (let j = 0; j < nb; j++) { const a = r() * 6.283, d = 0.03 + r() * 0.05, bx = px + Math.cos(a) * d, bz = pz + Math.sin(a) * d, lean = 0.25 + r() * 0.5, h2 = hh * (0.7 + r() * 0.5), w2 = 0.018 + r() * 0.014, tx = bx + Math.cos(a) * h2 * lean, tz = bz + Math.sin(a) * h2 * lean;
          const nn = norm([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6]); B.tri([bx - Math.sin(a) * w2, 0.02, bz + Math.cos(a) * w2], [bx + Math.sin(a) * w2, 0.02, bz - Math.cos(a) * w2], [tx, h2, tz], mul(base, 0.72), mul(base, 0.72), mix(base, strawL, 0.6), nn, nn, nn); } }
      /* helpers: three-sided stem, and a seed head made of two crossed blades */
      const stem = function (a, b, r0, r1, c0, c1) { tube(B, [a, b], [r0, r1], function (t) { return t ? c1 : c0; }, { sides: 3 }); };
      const head = function (a, b, rad, col) { const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let s1 = cross(d, [0.3, 0.1, 0.9]); s1 = norm(s1); const s2 = cross(d, s1), m = lerp3(a, b, 0.42), cd = mul(col, 0.78);
        for (const s of [s1, s2]) { const p = [m[0] + s[0] * rad, m[1] + s[1] * rad, m[2] + s[2] * rad], q = [m[0] - s[0] * rad, m[1] - s[1] * rad, m[2] - s[2] * rad], nn = norm([d[0] * 0.2 + cross(d, s)[0], 0.5 + cross(d, s)[1], d[2] * 0.2 + cross(d, s)[2]]);
          B.tri(a, p, b, cd, col, col, nn, nn, nn); B.tri(a, b, q, cd, col, col, nn, nn, nn); } };
      /* docks: clumps of stiff stems, the upper two-thirds crowded with rust-brown seed */
      const rust = [C(0x7a3a24), C(0x8f4a2a), C(0x5e2e20), C(0x9a5a30)], stalk = C(0x6f5a38), leafG = C(0x5d8540), leafB = C(0x8a6a3a);
      let zz = -L / 2 + 0.3 + r() * 0.5; const docks = [];
      while (zz < L / 2 - 0.2) { docks.push(zz); zz += (r() < 0.3 ? 1.4 + r() * 1.6 : 0.35 + r() * 0.8) / dens; }
      for (const zc of docks) { const px = (r() - 0.5) * W * 0.6, nst = 2 + Math.floor(r() * 3.4), ph = 0.95 + r() * 0.55;
        for (let s = 0; s < nst; s++) { const a = r() * 6.283, hh = ph * (0.72 + r() * 0.3), ln = 0.04 + r() * 0.12, base = [px + Math.cos(a) * 0.05, 0, zc + Math.sin(a) * 0.05], tip = [base[0] + Math.cos(a) * hh * ln, hh, base[2] + Math.sin(a) * hh * ln], rc = rust[Math.floor(r() * rust.length)];
          stem(base, tip, 0.011, 0.005, stalk, mul(rc, 0.9));
          const nbr = 5 + Math.floor(r() * 3);
          for (let j = 0; j < nbr; j++) { const t = 0.36 + 0.56 * j / (nbr - 1), st = lerp3(base, tip, t), a2 = a + j * 2.4 + r(), len = hh * (0.3 - 0.17 * t) * (0.8 + r() * 0.4), out = 0.3 + r() * 0.2;
            head(st, [st[0] + Math.cos(a2) * len * out, st[1] + len, st[2] + Math.sin(a2) * len * out], 0.02 + r() * 0.014, rust[Math.floor(r() * rust.length)]); }
          head(lerp3(base, tip, 0.86), [tip[0], tip[1] + 0.12, tip[2]], 0.022, rc);
        }
        for (let j = 0; j < 2; j++) { const a = r() * 6.283, len = 0.22 + r() * 0.16, c = r() < 0.35 ? leafB : leafG, p0 = [px, 0.03, zc], p1 = [px + Math.cos(a) * len * 0.5 - Math.sin(a) * 0.05, 0.12, zc + Math.sin(a) * len * 0.5 + Math.cos(a) * 0.05], p2 = [px + Math.cos(a) * len, 0.06, zc + Math.sin(a) * len], p3 = [px + Math.cos(a) * len * 0.5 + Math.sin(a) * 0.05, 0.12, zc + Math.sin(a) * len * 0.5 - Math.cos(a) * 0.05];
          B.tri(p0, p1, p2, mul(c, 0.8), c, c, up, up, up); B.tri(p0, p2, p3, mul(c, 0.8), c, c, up, up, up); }
      }
      /* thistles: grey-green, branching, with pale seed-fluff heads and a few still purple */
      const thG = C(0x7c8f6b), fluff = C(0xddd9c8), purple = C(0x80588e), nTh = Math.round(L / 2.6 * dens);
      for (let i = 0; i < nTh; i++) { const px = (r() - 0.5) * W * 0.7, pz = -L / 2 + (i + r()) * L / nTh, hh = 0.8 + r() * 0.55, tip = [px + (r() - 0.5) * 0.12, hh, pz + (r() - 0.5) * 0.12], base = [px, 0, pz];
        stem(base, tip, 0.012, 0.006, mul(thG, 0.8), thG);
        const hd = function (p) { head([p[0], p[1] - 0.025, p[2]], [p[0], p[1] + 0.05, p[2]], 0.032, r() < 0.3 ? purple : fluff); };
        hd(tip);
        for (let j = 0; j < 4; j++) { const t = 0.4 + 0.13 * j, st = lerp3(base, tip, t), a = j * 1.9 + r() * 2, len = 0.18 + r() * 0.18, e = [st[0] + Math.cos(a) * len * 0.6, st[1] + len, st[2] + Math.sin(a) * len * 0.6];
          stem(st, e, 0.006, 0.004, thG, thG); hd(e);
          const lt = lerp3(base, tip, 0.15 + 0.17 * j), a3 = a + 2, ll = 0.16 + r() * 0.08, le = [lt[0] + Math.cos(a3) * ll, lt[1] + 0.03, lt[2] + Math.sin(a3) * ll]; B.tri([lt[0], lt[1] - 0.025, lt[2]], [lt[0], lt[1] + 0.03, lt[2]], le, mul(thG, 0.8), thG, mul(thG, 1.1)); }
      }
      const g = new T.Group(); g.add(B.mesh(matLeaf())); return FF.shadow(g);
    }
  });
})();
