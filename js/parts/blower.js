/* Future Forests twin: the blower box ("blower": tote, VEVOR inline fan, flexible duct, reducer, CO2 joint, wall collar)
   and the drilled soil pipe that runs round the inside of a chamber ("duct").
   blower: origin on the ground at the tote's centre, long axis z, outlet end +z, chamber wall plane at x = +0.45.
   duct:   origin at the chamber centre on the ground, door face z = +1.5, inlet through the -x wall at z = +1.38. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, PI = Math.PI;
  const V3 = function (x, y, z) { return new T.Vector3(x, y, z); };
  const mat = function (key, color, o) { return FF.stdMat("blower:" + key, Object.assign({ color: color }, o || {})); };
  const clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  const smooth = function (v) { return v * v * (3 - 2 * v); };

  /* colours that are not in the shared palette (all matte, baked) */
  const C = { tote: 0x24272a, toteIn: 0x292c2f, lid: 0x2f3235, lidPanel: 0x25282b, hex: 0x3b3f43, film: 0x151718, filmRib: 0x24272a, fan: 0x26292c, fanIn: 0x161718,
    reducer: 0x575d61, pipe: 0x2d3033, elbow: 0x1c1e20, hole: 0x040505, cut: 0x5c6165, membrane: 0x1b1d1e, cable: 0x121314, ctrl: 0x1a1c1e, button: 0x3a3e42, bolt: 0xb9bdbf, tape: 0xe9e9e2 };

  /* fixed interface points, blower frame (metres) */
  const FAN = { y: 0.125, z0: -0.068, len: 0.30 };          /* fan axis height, z of the intake mouth, length */
  const WALLPT = [0.45, 0.105, 0.45];                       /* centre of the duct where it passes through the chamber wall */
  const CO2END = [0.437, 0.62, 0.553];                      /* free end of the CO2 tube, on the corner post */

  /* ---------- geometry helpers ---------- */
  function geoFrom(pos, nor, idx) {
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    if (nor) g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); if (idx) g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g;
  }
  /* triangle soup with an "outward" hint, so winding never has to be reasoned about */
  function Soup() { this.p = []; this.n = []; }
  Soup.prototype.tri = function (a, b, c, ref, na, nb, nc) {
    const fn = b.clone().sub(a).cross(c.clone().sub(a));
    if (fn.lengthSq() < 1e-16) return;
    if (ref && fn.dot(ref) < 0) { let t = b; b = c; c = t; t = nb; nb = nc; nc = t; fn.negate(); }
    fn.normalize(); const vs = [a, b, c], ns = [na, nb, nc];
    for (let i = 0; i < 3; i++) { const v = vs[i], q = ns[i] || fn; this.p.push(v.x, v.y, v.z); this.n.push(q.x, q.y, q.z); }
  };
  Soup.prototype.quad = function (a, b, c, d, ref, na, nb, nc, nd) { this.tri(a, b, c, ref, na, nb, nc); this.tri(a, c, d, ref, na, nc, nd); };
  Soup.prototype.mesh = function (m, parent) { if (!this.p.length) return null; return FF.mesh(geoFrom(this.p, this.n), m, 0, 0, 0, parent); };

  /* rounded rectangle ring in the x-z plane: half sizes hx, hz, corner radius r, n segments per corner. Index n -> n+1 is the flat +z side. */
  function rrRing(hx, hz, r, y, n) {
    const out = [], cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let c = 0; c < 4; c++) for (let j = 0; j <= n; j++) { const th = (c + j / n) * PI / 2; out.push(V3(cs[c][0] * (hx - r) + r * Math.cos(th), y, cs[c][1] * (hz - r) + r * Math.sin(th))); }
    return out;
  }
  /* band between two rings; rings are given in the order met when walking along the profile with the outside on the left */
  function band(a, b, m, parent, skip) {
    const n = a.length, pos = [], idx = [];
    for (const v of a) pos.push(v.x, v.y, v.z); for (const v of b) pos.push(v.x, v.y, v.z);
    for (let i = 0; i < n; i++) { if (skip !== undefined && i === skip) continue; const i2 = (i + 1) % n; idx.push(i, n + i, i2, i2, n + i, n + i2); }
    return FF.mesh(geoFrom(pos, null, idx), m, 0, 0, 0, parent);
  }
  function cap(ring, up, m, parent) {
    const s = new Soup(), c = V3(0, 0, 0); for (const v of ring) c.add(v); c.multiplyScalar(1 / ring.length); const ref = V3(0, up ? 1 : -1, 0);
    for (let i = 0; i < ring.length; i++) s.tri(c, ring[i], ring[(i + 1) % ring.length], ref);
    return s.mesh(m, parent);
  }
  /* surface of revolution about z: profile [[radius, s], ...]; faces look outward where s increases along the profile. axis "x" or "y" turns s onto that axis. */
  function lathe(profile, seg, m, parent, axis) {
    const pos = [], nor = [], idx = []; let base = 0;
    for (let j = 0; j < profile.length - 1; j++) {
      const r0 = profile[j][0], s0 = profile[j][1], r1 = profile[j + 1][0], s1 = profile[j + 1][1], dr = r1 - r0, ds = s1 - s0, L = Math.hypot(dr, ds) || 1, nr = ds / L, na = -dr / L;
      for (let i = 0; i <= seg; i++) { const ph = i / seg * PI * 2, c = Math.cos(ph), s = Math.sin(ph); pos.push(r0 * c, r0 * s, s0, r1 * c, r1 * s, s1); nor.push(nr * c, nr * s, na, nr * c, nr * s, na); }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; if (r0 > 1e-6) idx.push(a, a + 2, a + 1); if (r1 > 1e-6) idx.push(a + 2, a + 3, a + 1); }
      base += (seg + 1) * 2;
    }
    const g = geoFrom(pos, nor, idx); if (axis === "x") g.rotateY(PI / 2); else if (axis === "y") g.rotateX(-PI / 2);
    return FF.mesh(g, m, 0, 0, 0, parent);
  }
  /* upright prism on a convex polygon [[x,z],...]: sides and (optionally) a top */
  function prism(pts, y0, y1, soup, noTop) {
    const n = pts.length; let cx = 0, cz = 0; for (const p of pts) { cx += p[0]; cz += p[1]; } cx /= n; cz /= n; const up = V3(0, 1, 0);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n];
      soup.quad(V3(p[0], y0, p[1]), V3(q[0], y0, q[1]), V3(q[0], y1, q[1]), V3(p[0], y1, p[1]), V3((p[0] + q[0]) / 2 - cx, 0, (p[1] + q[1]) / 2 - cz));
      if (!noTop && i > 0 && i < n - 1) soup.tri(V3(pts[0][0], y1, pts[0][1]), V3(p[0], y1, p[1]), V3(q[0], y1, q[1]), up); }
  }
  /* elongated hexagon, pointed along z: half length a, shoulder b, half width c */
  function hexPts(cx, cz, a, b, c) { return [[cx, cz + a], [cx + c, cz + b], [cx + c, cz - b], [cx, cz - a], [cx - c, cz - b], [cx - c, cz + b]]; }
  function flipGeo(g) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); return g; }
  /* point on a cylinder about z: angle in degrees from +x toward +y */
  function pol(deg, r, s) { const a = deg * PI / 180; return [r * Math.cos(a), r * Math.sin(a), s]; }
  /* a group whose +y axis points radially at `deg` (about z) */
  function radial(deg, parent) { const g = new T.Group(); g.rotation.z = (deg - 90) * PI / 180; if (parent) parent.add(g); return g; }
  function uvRect(geo, x0, y0, x1, y1) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i)) / 256, 1 - (y1 - (y1 - y0) * uv.getY(i)) / 256); return geo; }

  /* ---------- the one texture: fan label, controller display, warning tag ---------- */
  let atlasMat = null;
  function atlas() {
    if (atlasMat) return atlasMat;
    const tex = FF.canvasTex(256, 256, function (ctx) {
      ctx.fillStyle = "#101214"; ctx.fillRect(0, 0, 256, 256);
      /* VEVOR rating label, 0..256 x 0..112 */
      ctx.fillStyle = "#d9dad5"; ctx.fillRect(0, 0, 256, 112); ctx.fillStyle = "#16181a"; ctx.font = "bold 44px Arial, Helvetica, sans-serif"; ctx.textBaseline = "top"; ctx.fillText("VEVOR", 8, 6);
      ctx.font = "bold 13px Arial, Helvetica, sans-serif"; ctx.fillText("INLINE DUCT FAN", 10, 56); ctx.font = "11px Arial, Helvetica, sans-serif"; ctx.fillText("200 mm  ·  220-240 V ~ 50 Hz", 10, 74);
      ctx.fillStyle = "#5a5e61"; for (let i = 0; i < 4; i++) ctx.fillRect(176, 12 + i * 9, 70 - (i % 2) * 18, 3); ctx.fillRect(10, 94, 150, 2); ctx.fillRect(10, 100, 110, 2);
      ctx.strokeStyle = "#16181a"; ctx.lineWidth = 2; ctx.strokeRect(196, 66, 44, 34); ctx.font = "bold 12px Arial, Helvetica, sans-serif"; ctx.fillStyle = "#16181a"; ctx.fillText("CE", 209, 76);
      /* controller display, 0..128 x 128..208 */
      ctx.fillStyle = "#0b1413"; ctx.fillRect(0, 128, 128, 80); ctx.fillStyle = "#12201f"; ctx.fillRect(4, 132, 120, 72);
      ctx.fillStyle = "#8fded6"; ctx.font = "bold 46px 'Courier New', monospace"; ctx.fillText("06", 34, 146); ctx.font = "bold 10px Arial, Helvetica, sans-serif"; ctx.fillText("SPEED", 8, 136); ctx.fillText("AUTO", 94, 136);
      ctx.fillStyle = "#4d8a85"; for (let i = 0; i < 10; i++) ctx.fillRect(8 + i * 11, 194, 8, i < 6 ? 6 : 2);
      /* yellow warning tag, 144..208 x 128..240 */
      ctx.fillStyle = "#efc41c"; ctx.fillRect(144, 128, 64, 112); ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 2; ctx.strokeRect(148, 132, 56, 104);
      ctx.fillStyle = "#1a1a1a"; ctx.font = "bold 11px Arial, Helvetica, sans-serif"; ctx.fillText("WARNING", 150, 138); for (let i = 0; i < 9; i++) ctx.fillRect(152, 156 + i * 8, 48 - (i % 3) * 8, 2.5);
    });
    return (atlasMat = FF.stdMat("blower:atlas", { map: tex, roughness: 0.55 }));
  }

  /* =====================================================================================================
     BLOWER
     ===================================================================================================== */
  const TOTE = { k: 0, kIn: 0 };
  function toteRings(n) {
    return { b0: rrRing(0.142, 0.232, 0.030, 0.004, n), b1: rrRing(0.150, 0.240, 0.035, 0.018, n), b2: rrRing(0.184, 0.278, 0.040, 0.262, n), b3: rrRing(0.193, 0.293, 0.045, 0.262, n),
      b4: rrRing(0.193, 0.293, 0.045, 0.290, n), b5: rrRing(0.180, 0.274, 0.036, 0.290, n), b6: rrRing(0.146, 0.236, 0.031, 0.014, n) };
  }
  /* z of the +z end wall's outer and inner faces at height y */
  function endZout(y) { return 0.240 + (y - 0.018) * (0.278 - 0.240) / (0.262 - 0.018); }
  function endZin(y) { return 0.236 + (y - 0.014) * (0.274 - 0.236) / (0.290 - 0.014); }
  function sideXin(y) { return 0.146 + (y - 0.014) * (0.180 - 0.146) / (0.290 - 0.014); }

  function buildTote(full) {
    const g = new T.Group(), n = full ? 5 : 3, R = toteRings(n), mo = mat("tote", C.tote), mi = mat("toteIn", C.toteIn);
    band(R.b0, R.b1, mo, g); band(R.b1, R.b2, mo, g, full ? n : undefined); band(R.b2, R.b3, mo, g); band(R.b3, R.b4, mo, g); band(R.b4, R.b5, mo, g); band(R.b5, R.b6, mi, g, full ? n : undefined);
    if (!full) { cap(R.b6, true, mi, g); return g; }
    /* +z end wall with the round outlet hole (outer and inner skins and the cut edge) */
    const rh = 0.1035, yc = FAN.y;
    const panel = function (lo0, lo1, hi0, hi1, zf, inner) {
      const sh = new T.Shape(); sh.moveTo(lo0.x, lo0.y); sh.lineTo(hi0.x, hi0.y); sh.lineTo(hi1.x, hi1.y); sh.lineTo(lo1.x, lo1.y); sh.closePath();
      const h = new T.Path(); h.absarc(0, yc, rh, 0, PI * 2, true); sh.holes.push(h);
      const geo = new T.ShapeGeometry(sh, 28), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, zf(p.getY(i)));
      if (inner) flipGeo(geo); else geo.computeVertexNormals(); FF.mesh(geo, inner ? mi : mo, 0, 0, 0, g);
    };
    panel(R.b1[n], R.b1[n + 1], R.b2[n], R.b2[n + 1], endZout, false); panel(R.b6[n], R.b6[n + 1], R.b5[n], R.b5[n + 1], endZin, true);
    const edge = new Soup();
    for (let i = 0; i < 28; i++) { const a0 = i / 28 * PI * 2, a1 = (i + 1) / 28 * PI * 2, p = function (a, zf) { const y = yc + rh * Math.sin(a); return V3(rh * Math.cos(a), y, zf(y)); };
      edge.quad(p(a0, endZout), p(a1, endZout), p(a1, endZin), p(a0, endZin), V3(-Math.cos((a0 + a1) / 2), -Math.sin((a0 + a1) / 2), 0)); }
    edge.mesh(mo, g);
    /* floor with the five 40 mm intake holes */
    const hx = [-0.104, -0.052, 0, 0.052, 0.104], hz = -0.185, hr = 0.020;
    const fl = new T.Shape(); R.b6.forEach(function (v, i) { if (i) fl.lineTo(v.x, -v.z); else fl.moveTo(v.x, -v.z); }); fl.closePath();
    for (const x of hx) { const h = new T.Path(); h.absarc(x, -hz, hr, 0, PI * 2, true); fl.holes.push(h); }
    const fg = new T.ShapeGeometry(fl, 14); fg.rotateX(-PI / 2); FF.mesh(fg, mi, 0, 0.014, 0, g);
    /* raised honeycomb on the floor; the first row carries the drilled holes */
    const hexS = new Soup(), a = 0.0275, b = 0.014, c = 0.0235, yt = 0.0178, mh = mat("toteHex", 0x313437);
    for (let r = 0; r < 9; r++) { const z = hz + r * 0.046, cnt = r % 2 ? 4 : 5;
      for (let i = 0; i < cnt; i++) { const x = (i - (cnt - 1) / 2) * 0.052, pts = hexPts(x, z, a, b, c);
        if (r === 0) { prism(pts, 0.014, yt, hexS, true); const sh = new T.Shape(); pts.forEach(function (p, k) { if (k) sh.lineTo(p[0], -p[1]); else sh.moveTo(p[0], -p[1]); }); sh.closePath();
          const h = new T.Path(); h.absarc(x, -z, hr, 0, PI * 2, true); sh.holes.push(h); const tg = new T.ShapeGeometry(sh, 14); tg.rotateX(-PI / 2); FF.mesh(tg, mh, 0, yt, 0, g);
          const w = lathe([[hr, yt], [hr, 0.004]], 14, mat("toteCut", 0x2f3336), g, "y"); w.position.set(x, 0, z); }
        else prism(pts, 0.014, yt, hexS); } }
    hexS.mesh(mh, g);
    FF.box(0.27, 0.0006, 0.05, mat("pipeHole", C.hole), 0, 0.0036, hz, g);          /* shaded ground seen through the intake holes */
    /* moulded grab recesses seen from inside as blocks at the top of each end wall, and the lugs the clips hinge on */
    for (const s of [1, -1]) { FF.box(0.17, 0.04, 0.03, mi, 0, 0.253, s * (endZin(0.253) - 0.012), g); for (const x of [-0.083, 0.083]) FF.box(0.012, 0.018, 0.03, mo, x, 0.25, s * 0.288, g); }
    /* supplier's sticker on the far end */
    const st = new T.Group(); st.position.set(-0.035, 0.105, -endZout(0.105) - 0.0008); st.rotation.x = -Math.atan((0.278 - 0.240) / (0.262 - 0.018)); g.add(st);
    FF.box(0.06, 0.085, 0.001, FF.mat("whitePlastic"), 0, 0, 0, st); FF.box(0.06, 0.02, 0.0012, FF.mat("blue"), 0, 0.03, 0, st);
    return g;
  }

  function buildLid(full) {
    const g = new T.Group(), n = full ? 5 : 3, ml = mat("lid", C.lid), mp = mat("lidPanel", C.lidPanel), mh = mat("lidHex", C.hex);
    const r0 = rrRing(0.200, 0.300, 0.045, 0.272, n), r1 = rrRing(0.200, 0.300, 0.045, 0.304, n), r2 = rrRing(0.191, 0.291, 0.038, 0.318, n), r3 = rrRing(0.153, 0.253, 0.030, 0.318, n), r4 = rrRing(0.146, 0.246, 0.026, 0.309, n);
    const u1 = rrRing(0.196, 0.296, 0.042, 0.293, n), u0 = rrRing(0.196, 0.296, 0.042, 0.272, n);
    band(r0, r1, ml, g); band(r1, r2, ml, g); band(r2, r3, ml, g); band(r3, r4, ml, g); cap(r4, true, mp, g); band(u1, u0, ml, g); band(u0, r0, ml, g); cap(u1, false, ml, g);
    /* honeycomb as on the real lid: columns of long hexagons (pointed along the box) stacked flat to flat, every other column shifted half a step,
       cut-off half cells along the long edges, a blank label plate in the middle and a column of short ribs at the outlet end */
    const s = new Soup(), y0 = 0.309, y1 = 0.3138, A = 0.0375, B = 0.0275, Cw = 0.018, px = 0.042;
    for (let j = 0; j < 6; j++) { const z = -0.195 + j * 0.072, odd = j % 2, cnt = odd ? 6 : 7;
      for (let i = 0; i < cnt; i++) { const x = (i - (cnt - 1) / 2) * px; if ((j === 2 || j === 3) && Math.abs(x) < 0.03) continue; prism(hexPts(x, z, A, B, Cw), y0, y1, s); }
      if (odd) for (const e of [1, -1]) prism([[e * 0.129, z - B - 0.005], [e * 0.129, z + B + 0.005], [e * 0.1445, z + B + 0.009], [e * 0.1445, z - B - 0.009]], y0, y1, s); }
    prism([[-0.02, 0.052], [0.02, 0.052], [0.02, -0.082], [-0.02, -0.082]], y0, y1 + 0.0006, s);
    for (let i = 0; i < 5; i++) { const x = (i - 2) * px; prism([[x - 0.004, 0.238], [x + 0.004, 0.238], [x + 0.004, 0.214], [x - 0.004, 0.214]], y0, y1, s); }
    s.mesh(mh, g);
    if (full) for (const e of [1, -1]) { FF.box(0.16, 0.003, 0.012, ml, 0, 0.3195, e * 0.272, g);      /* the ledge each clip snaps over */
      const ear = new T.Group(); ear.position.set(-e * 0.186, 0.279, -e * 0.286); ear.rotation.y = PI / 4 + (e < 0 ? PI : 0); g.add(ear); FF.box(0.034, 0.012, 0.034, ml, 0, 0, 0, ear); FF.box(0.018, 0.0125, 0.007, mat("slot", C.hole), 0, 0, -0.008, ear); }   /* corner ears with a slot for a tie */
    return g;
  }

  function buildClip(full) {
    const g = new T.Group(), my = FF.mat("yellow");
    FF.box(0.15, 0.066, 0.007, my, 0, 0.036, 0.011, g); FF.box(0.15, 0.006, 0.036, my, 0, 0.0725, -0.005, g);
    if (full) { FF.box(0.15, 0.013, 0.012, my, 0, 0.0085, 0.016, g); FF.box(0.11, 0.006, 0.01, my, 0, 0.045, 0.017, g);
      for (const x of [-0.072, 0.072]) FF.box(0.006, 0.066, 0.014, my, x, 0.036, 0.013, g); FF.box(0.15, 0.012, 0.005, my, 0, 0.066, -0.0215, g);
      const pin = FF.cyl(0.004, 0.176, mat("clipPin", C.bolt), 0, 0, 0.002, g, 8); pin.rotation.z = PI / 2; }
    return g;
  }

  function buildFan(full) {
    /* returns {fixed: group to bake, impeller: group to bake (or null)}; both built in the blower frame */
    const fixed = new T.Group(), f = new T.Group(); f.position.set(0, FAN.y, FAN.z0); fixed.add(f);
    const mf = mat("fan", C.fan), mi = mat("fanIn", C.fanIn), mo = FF.mat("orange"), seg = full ? 32 : 14;
    lathe([[0.094, 0], [0.102, 0], [0.102, 0.008], [0.099, 0.012], [0.099, 0.058], [0.1065, 0.060], [0.1065, 0.071], [0.103, 0.073], [0.103, 0.227], [0.1065, 0.229], [0.1065, 0.240], [0.099, 0.242], [0.099, 0.300], [0.094, 0.300]], seg, mf, f);
    lathe([[0.094, 0.300], [0.094, 0]], seg, mi, f);
    if (!full) { lathe([[0, 0.05], [0.094, 0.05]], seg, mo, f); lathe([[0.094, 0.25], [0, 0.25]], seg, mo, f); return { fixed: fixed, impeller: null }; }
    /* motor pod and guide vanes behind the impeller (seen from the outlet end) */
    lathe([[0.050, 0.152], [0.050, 0.262], [0.040, 0.280], [0.018, 0.290], [0, 0.292]], 18, mo, f);
    for (let i = 0; i < 6; i++) { const v = radial(i * 60 + 12, f); const b = FF.box(0.004, 0.046, 0.075, mo, 0, 0.071, 0.212, v); b.rotation.y = 0.22; }
    /* mounting foot with its wing bolt, the orange terminal box on the side */
    const ft = radial(214, f); FF.box(0.028, 0.012, 0.03, mf, 0, 0.108, 0.066, ft); const bolt = FF.cyl(0.0045, 0.02, mat("bolt", C.bolt), 0, 0.122, 0.066, ft, 8); FF.box(0.018, 0.004, 0.005, mat("bolt", C.bolt), 0, 0.132, 0.066, ft); bolt.rotation.y = 0.3;
    const tb = radial(197, f); FF.box(0.042, 0.034, 0.112, mo, 0, 0.118, 0.158, tb); FF.box(0.046, 0.006, 0.116, mo, 0, 0.137, 0.158, tb);
    /* mains lead: out of the terminal box, over the rim and down the outside of the tote */
    FF.tube([pol(197, 0.14, 0.215).map(function (v, i) { return v + [0, FAN.y, FAN.z0][i]; }), [-0.150, 0.15, 0.172], [-0.166, 0.24, 0.186], [-0.176, 0.289, 0.192], [-0.187, 0.2945, 0.194], [-0.199, 0.289, 0.196], [-0.201, 0.262, 0.197], [-0.196, 0.2, 0.2], [-0.186, 0.08, 0.212], [-0.19, 0.012, 0.228], [-0.215, 0.007, 0.27], [-0.225, 0.007, 0.34]],
      0.0033, mat("cable", C.cable), fixed, { radial: 6, seg: 64, tension: 0.5 });
    /* rating label wrapped on the barrel */
    (function () { const r = 0.1036, a0 = 143 * PI / 180, a1 = 171 * PI / 180, s0 = 0.082, s1 = 0.172, nn = 6, pos = [], nor = [], uv = [], idx = [];
      for (let i = 0; i <= nn; i++) { const a = a0 + (a1 - a0) * i / nn, c = Math.cos(a), s = Math.sin(a); pos.push(r * c, r * s, s0, r * c, r * s, s1); nor.push(c, s, 0, c, s, 0); const v = 1 - (112 * i / nn) / 256; uv.push(0, v, 1, v); }
      for (let i = 0; i < nn; i++) { const A = 2 * i, B = A + 1, D = A + 2, Cc = A + 3; idx.push(A, D, B, B, D, Cc); }
      const gg = geoFrom(pos, nor, idx); gg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); FF.mesh(gg, atlas(), 0, 0, 0, f); })();
    /* yellow warning tag on the lead */
    const tg = radial(150, f), tag = FF.mesh(uvRect(new T.PlaneGeometry(0.032, 0.056), 144, 128, 208, 240), atlas(), 0.004, 0.1105, 0.052, tg); tag.rotation.set(-PI / 2 + 0.06, 0, 0.25);
    const tagBack = FF.box(0.032, 0.0006, 0.056, FF.mat("yellow"), 0.004, 0.1098, 0.052, tg); tagBack.rotation.set(0.06, -0.25, 0);
    /* impeller: orange mixed-flow hub and seven swept blades */
    const imp = new T.Group(), ig = new T.Group(); ig.position.copy(f.position); imp.add(ig);
    const hub = [[0, 0.036], [0.020, 0.040], [0.042, 0.054], [0.062, 0.080], [0.076, 0.115], [0.082, 0.146], [0, 0.146]];
    lathe(hub, 20, mo, ig);
    const hubR = function (s) { for (let i = 0; i < hub.length - 2; i++) if (s <= hub[i + 1][1]) { const t = (s - hub[i][1]) / (hub[i + 1][1] - hub[i][1]); return hub[i][0] + (hub[i + 1][0] - hub[i][0]) * t; } return 0.082; };
    const bl = new Soup();
    for (let k = 0; k < 7; k++) { const row = []; for (let j = 0; j <= 4; j++) { const u = j / 4, s = 0.05 + 0.092 * u, ph = k * PI * 2 / 7 + 1.05 * u, rin = hubR(s) - 0.003, rt = 0.0915;
        row.push([V3(rin * Math.cos(ph), rin * Math.sin(ph), s), V3(rt * Math.cos(ph + 0.22), rt * Math.sin(ph + 0.22), s + 0.004)]); }
      for (let j = 0; j < 4; j++) { const a = row[j][0], b = row[j][1], c = row[j + 1][1], d = row[j + 1][0], nn = b.clone().sub(a).cross(d.clone().sub(a)); bl.quad(a, b, c, d, nn); bl.quad(a, b, c, d, nn.clone().negate()); } }
    bl.mesh(mat("blade", 0xd96a16), ig);
    return { fixed: fixed, impeller: imp };
  }

  function buildSpeed() {
    const g = new T.Group(), f = new T.Group(); f.position.set(0, FAN.y, FAN.z0); g.add(f);
    const mc = mat("ctrl", C.ctrl), mcab = mat("cable", C.cable), sc = 0.186, p = radial(125, f);
    FF.box(0.05, 0.012, 0.06, mc, 0, 0.1035, sc, p); FF.box(0.126, 0.004, 0.086, mc, 0, 0.1105, sc, p); FF.box(0.108, 0.027, 0.068, mc, 0, 0.126, sc, p); FF.box(0.100, 0.002, 0.060, mat("ctrlFace", 0x24272a), 0, 0.1403, sc, p);
    const dg = uvRect(new T.PlaneGeometry(0.060, 0.030), 0, 128, 128, 208); dg.rotateX(-PI / 2); dg.rotateY(PI); FF.mesh(dg, atlas(), -0.014, 0.1416, sc + 0.011, p);
    for (let i = 0; i < 4; i++) FF.box(0.016, 0.0022, 0.008, mat("button", C.button), -0.036 + i * 0.024, 0.1418, sc - 0.021, p);
    FF.box(0.012, 0.002, 0.012, mat("button", C.button), 0.038, 0.1418, sc + 0.012, p); FF.cyl(0.0022, 0.002, FF.mat("red"), 0.038, 0.1418, sc - 0.004, p, 8);
    for (const s of [[0.006, C.button], [0.03, FF.PAL.blue]]) { const c = FF.cyl(0.0065, 0.004, mat("sock" + s[1], s[1]), s[0], 0.126, sc - 0.036, p, 12); c.rotation.x = PI / 2; const d = FF.cyl(0.004, 0.0045, mat("sockIn", 0x0c0d0e), s[0], 0.126, sc - 0.0362, p, 10); d.rotation.x = PI / 2; }
    const plug = FF.cyl(0.0052, 0.024, mcab, -0.03, 0.126, sc - 0.046, p, 10); plug.rotation.x = PI / 2; const boot = FF.cyl(0.0042, 0.016, mcab, -0.03, 0.126, sc - 0.065, p, 8, 0.003); boot.rotation.x = -PI / 2;
    for (const x of [-0.055, 0.055]) FF.cyl(0.003, 0.003, mat("bolt", C.bolt), x, 0.114, sc, p, 8);
    /* low-voltage lead: plug, a loose run, the coil of spare cable, then into the terminal box */
    FF.tube([pol(139, 0.127, 0.113), pol(141, 0.127, 0.094), pol(148, 0.123, 0.078), pol(160, 0.119, 0.084), pol(169, 0.118, 0.105), pol(172, 0.120, 0.118)], 0.0028, mcab, f, { radial: 6, seg: 28 });
    const cg = radial(173, f), rr = FF.rng(41);
    for (let i = 0; i < 5; i++) { const t = FF.mesh(new T.TorusGeometry(0.024 + rr() * 0.004, 0.0028, 5, 16), mcab, (rr() - 0.5) * 0.006, 0.1105 + i * 0.0048, 0.135 + (rr() - 0.5) * 0.006, cg); t.rotation.set(PI / 2 + (rr() - 0.5) * 0.25, 0, (rr() - 0.5) * 0.25); }
    FF.box(0.006, 0.03, 0.004, mat("button", C.button), 0, 0.12, 0.161, cg);
    FF.tube([pol(176, 0.122, 0.150), pol(184, 0.126, 0.170), pol(192, 0.136, 0.178), pol(196, 0.139, 0.17)], 0.0028, mcab, f, { radial: 6, seg: 14 });
    return g;
  }

  /* centre line of the flexible duct: out of the tote end, then a tight quarter turn toward the chamber wall */
  function flexCurve() { return new T.CubicBezierCurve3(V3(0, FAN.y, 0.266), V3(0, FAN.y, 0.378), V3(0.074, WALLPT[1], WALLPT[2]), V3(0.165, WALLPT[1], WALLPT[2])); }
  function buildFlex(full) {
    const g = new T.Group(), cv = flexCurve(), len = cv.getLength(), ribs = full ? 15 : 8, st = ribs * 2 + 1, rad = full ? 22 : 12, rr = FF.rng(7), pos = [], idx = [], idxIn = [], up = V3(0, 1, 0);
    for (let i = 0; i < st; i++) { const u = i / (st - 1), c = cv.getPointAt(u), t = cv.getTangentAt(u), n1 = up.clone().addScaledVector(t, -up.dot(t)).normalize(), n2 = t.clone().cross(n1);
      const onSleeve = u * len < 0.05, end = (1 - u) * len < 0.022, base = end ? 0.1005 : onSleeve ? 0.1012 : (i % 2 ? 0.1058 : 0.0948) + (rr() - 0.5) * 0.003;
      for (let j = 0; j < rad; j++) { const a = j / rad * PI * 2, r = base + (end || onSleeve || !full ? 0 : (rr() - 0.5) * 0.004), p = c.clone().addScaledVector(n2, r * Math.cos(a)).addScaledVector(n1, r * Math.sin(a)); pos.push(p.x, Math.max(0.006, p.y), p.z); } }
    for (let i = 0; i < st - 1; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad, c = a + rad, d = b + rad; idx.push(a, c, b, b, c, d); idxIn.push(a, b, c, b, d, c); }
    const film = FF.mesh(geoFrom(pos, null, idx), full ? mat("filmGloss", C.film, { roughness: 0.34 }) : mat("film", C.film), 0, 0, 0, g); if (full) { film.userData.keep = true; FF.mesh(geoFrom(pos, null, idxIn), mat("filmIn", 0x0c0d0e), 0, 0, 0, g); }
    /* white strap that clamps the film onto the reducer, with its buckle */
    const sx = 0.146, mw = FF.mat("whitePlastic");
    const s = lathe([[0.100, 0], [0.1052, 0], [0.1052, 0.017], [0.100, 0.017]], full ? 28 : 12, mw, g, "x"); s.position.set(sx, WALLPT[1], WALLPT[2]);
    if (full) { const b = new T.Group(); b.position.set(sx + 0.0085, WALLPT[1], WALLPT[2]); b.rotation.x = -0.5; g.add(b); FF.box(0.02, 0.008, 0.014, mw, 0, 0.108, 0, b); FF.box(0.012, 0.003, 0.05, mw, 0, 0.106, -0.03, b);
      const k = lathe([[0.097, 0], [0.1018, 0], [0.1018, 0.05], [0.097, 0.05]], 28, mat("filmRib", C.filmRib), g); k.position.set(0, FAN.y, 0.252); }           /* black tape where the film is wound onto the tote collar */
    return g;
  }
  function buildReducer(full) {
    const g = new T.Group(), seg = full ? 28 : 12, o = new T.Group(); o.position.set(0, WALLPT[1], WALLPT[2]); g.add(o);
    lathe([[0.091, 0.140], [0.0975, 0.140], [0.0975, 0.188], [0.0995, 0.190], [0.0995, 0.196], [0.060, 0.304], [0.060, 0.312], [0.0535, 0.314], [0.0535, 0.456], [0.0500, 0.456]], seg, mat("reducer", C.reducer), o, "x");
    if (full) lathe([[0.0500, 0.456], [0.0500, 0.310], [0.091, 0.196], [0.091, 0.140]], seg, mat("reducerIn", 0x3c4144), o, "x"); else lathe([[0.0500, 0.456], [0, 0.456]], seg, mat("pipeHole", C.hole), o, "x");
    return g;
  }
  function buildWallCollar(full) {
    const g = new T.Group(), c = lathe([[0.0545, 0], [0.079, 0], [0.079, 0.004], [0.066, 0.006], [0.066, 0.02], [0.0545, 0.02], [0.0545, 0]], full ? 28 : 12, FF.mat("whitePlastic"), g, "x"); c.position.set(WALLPT[0] - 0.022, WALLPT[1], WALLPT[2]); return g;
  }
  function buildOutletCollar(full) {
    const g = new T.Group(), mw = FF.mat("whitePlastic"), seg = full ? 32 : 14, o = new T.Group(); o.position.set(0, FAN.y, 0); g.add(o);
    lathe([[0.094, 0.234], [0.0992, 0.234], [0.0992, 0.322], [0.094, 0.322]], seg, mw, o); if (full) lathe([[0.094, 0.322], [0.094, 0.234]], seg, mw, o);
    /* the flange sits on the inside of the end wall (that is where the white shows on site); outside, the film duct covers the sleeve */
    const fl = new T.Group(); fl.position.set(0, FAN.y, endZin(FAN.y) - 0.0046); fl.rotation.x = Math.atan((0.274 - 0.236) / (0.290 - 0.014)); g.add(fl);
    lathe([[0.099, 0], [0.118, 0], [0.118, 0.004], [0.099, 0.004]], seg, mw, fl);
    if (full) for (let i = 0; i < 6; i++) { const a = (i * 60 + 30) * PI / 180, s = FF.cyl(0.004, 0.003, mat("bolt", C.bolt), 0.109 * Math.cos(a), 0.109 * Math.sin(a), -0.0012, fl, 8); s.rotation.x = PI / 2; }
    return g;
  }
  function buildCO2(full) {
    const g = new T.Group(), mw = FF.mat("whitePlastic"), be = 55 * PI / 180, sx = 0.1545, cy = WALLPT[1], cz = WALLPT[2], rp = function (r) { return [cy + r * Math.sin(be), cz + r * Math.cos(be)]; };
    const tp = new T.Group(), q = rp(0.1058); tp.position.set(sx, q[0], q[1]); tp.rotation.x = PI / 2 - be; g.add(tp);
    FF.box(0.04, 0.0016, 0.036, mat("tape", C.tape), 0, 0, 0, tp).rotation.y = 0.2; if (full) FF.box(0.03, 0.0018, 0.03, mat("tape", C.tape), 0.004, 0.0012, -0.003, tp).rotation.y = -0.35;
    const f = rp(0.112);
    if (full) { const b = FF.cyl(0.0058, 0.026, mw, sx + 0.004, f[0], f[1], g, 10); b.rotation.z = PI / 2; const nut = FF.cyl(0.0078, 0.008, mw, sx + 0.013, f[0], f[1], g, 6); nut.rotation.z = PI / 2; }
    FF.tube([[sx + 0.012, f[0], f[1]], [0.215, f[0] + 0.004, f[1] + 0.006], [0.29, 0.225, 0.534], [0.365, 0.31, 0.546], [0.418, 0.44, 0.552], [0.435, 0.54, 0.553], CO2END], 0.004, mat("co2tube", 0xf4f4ee), g, { radial: full ? 7 : 4, seg: full ? 40 : 12, tension: 0.5 });
    if (full) FF.box(0.012, 0.004, 0.012, mat("button", C.button), 0.4375, 0.585, 0.553, g);      /* cable tie on the corner post */
    return g;
  }
  function buildMembrane(full) {
    const g = new T.Group(), x0 = -0.27, x1 = 0.45, z0 = -0.37, z1 = 0.57, nx = full ? 6 : 1, nz = full ? 8 : 1, rr = FF.rng(19), pos = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const edge = i === 0 || j === 0 || j === nz, wall = i === nx; let x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, y = 0.003;
      if (full && edge && !wall) { x += (rr() - 0.5) * 0.03; z += (rr() - 0.5) * 0.03; y += rr() * 0.007; } pos.push(x, y, z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    FF.mesh(geoFrom(pos, null, idx), mat("membrane", C.membrane), 0, 0, 0, g);
    if (full) { const mb = mat("membraneLine", 0x2a5aa0); for (let k = 0; k < 4; k++) FF.box(0.005, 0.0008, 0.84, mb, -0.19 + k * 0.17, 0.0042, 0.1, g); for (let k = 0; k < 5; k++) FF.box(0.62, 0.0008, 0.002, mat("membraneWeave", 0x25282a), 0.12, 0.004, -0.27 + k * 0.19, g); }
    return g;
  }

  FF.register("blower", {
    info: { title: "Blower box", blurb: "A storage tote sheltering a VEVOR inline duct fan. It draws outside air through holes in the tote floor and pushes it, with the CO2 pulse added at the taped joint, through the chamber wall into the drilled pipe.", dims: [0.72, 0.33, 0.94],
      ports: { wall: WALLPT, co2: CO2END, mains: [-0.225, 0.007, 0.34] } },
    build: function (opts) {
      opts = opts || {};
      const full = opts.lod === "full", co2 = opts.co2 !== false, lidOff = clamp(+opts.lidOff || 0), g = new T.Group();
      g.userData.ports = { wall: WALLPT.slice(), co2: CO2END.slice(), mains: [-0.225, 0.007, 0.34] };

      if (!full) {
        /* site version: everything in one baked mesh; the lid stays a child so the site can still lift it */
        const body = new T.Group();
        body.add(buildMembrane(false), buildTote(false), buildOutletCollar(false), buildFlex(false), buildReducer(false), buildWallCollar(false)); if (co2) body.add(buildCO2(false));
        const st = FF.box(0.06, 0.085, 0.002, FF.mat("whitePlastic"), -0.035, 0.105, -endZout(0.105) - 0.001, body); st.rotation.x = -0.155;
        const lidTmp = new T.Group(); lidTmp.add(buildLid(false));
        for (const e of [1, -1]) { const c = buildClip(false); c.position.set(0, 0.250, e * 0.297); c.rotation.y = e > 0 ? 0 : PI; if (lidOff > 0) { const inner = new T.Group(); inner.rotation.x = smooth(clamp(lidOff / 0.12)) * 1.75; inner.add.apply(inner, c.children.slice()); c.add(inner); } body.add(c); }
        if (lidOff > 0) { const fan = buildFan(false); body.add(fan.fixed); const p = radial(125, null); p.position.set(0, FAN.y, FAN.z0); FF.box(0.108, 0.03, 0.068, mat("ctrl", C.ctrl), 0, 0.122, 0.186, p); body.add(p);
          const a = smooth(clamp((lidOff - 0.1) / 0.3)), b = clamp((lidOff - 0.4) / 0.6); lidTmp.position.set(-0.52 * smooth(clamp(b / 0.7)), 0.15 * a - 0.418 * smooth(clamp((b - 0.45) / 0.55)), 0); }
        body.add(lidTmp);
        g.add(FF.bake(body));
        return FF.shadow(g);
      }

      /* ---- full version: one node per real component ---- */
      const add = function (tmp) { const b = FF.bake(tmp); g.add(b); return b; };
      const membrane = add(buildMembrane(true)), tote = add(buildTote(true)), collar = add(buildOutletCollar(true));
      const fanParts = buildFan(true), fan = new T.Group(); fan.add(FF.bake(fanParts.fixed)); const impBaked = FF.bake(fanParts.impeller), impeller = new T.Group();
      /* the impeller turns about the fan axis: pivot at the axis, baked geometry shifted back */
      impeller.position.set(0, FAN.y, 0); impBaked.position.set(0, -FAN.y, 0); impeller.add(impBaked); impeller.name = "impeller"; fan.add(impeller); g.add(fan);
      const speed = add(buildSpeed()), flex = add(buildFlex(true)), reducer = add(buildReducer(true)), wallCollar = add(buildWallCollar(true)), co2Node = co2 ? add(buildCO2(true)) : null;
      const lid = new T.Group(); lid.name = "lid"; lid.add(FF.bake(buildLid(true))); g.add(lid);
      const clips = [1, -1].map(function (e) { const node = new T.Group(), hinge = new T.Group(), baked = FF.bake(buildClip(true)); hinge.position.set(0, 0.250, e * 0.297); hinge.rotation.y = e > 0 ? 0 : PI; hinge.add(baked); node.add(hinge); node.userData.flap = baked; node.name = e > 0 ? "clipOutlet" : "clipIntake"; g.add(node); return node; });

      /* lid travel: clips flip open, lid lifts, slides clear and is laid on the grass beside the box */
      const setLid = function (t) { t = clamp(t); const a = smooth(clamp((t - 0.1) / 0.3)), b = clamp((t - 0.4) / 0.6), open = smooth(clamp(t / 0.12)) * 1.75;
        lid.position.set(-0.52 * smooth(clamp(b / 0.7)), 0.15 * a - 0.418 * smooth(clamp((b - 0.45) / 0.55)), 0); for (const c of clips) c.userData.flap.rotation.x = open; };
      setLid(lidOff); g.userData.setLid = setLid;
      g.userData.animate = function (t) { impeller.rotation.z = t * 9; };

      const U = 0.05;
      FF.component(g, { id: "membrane", name: "Ground membrane", desc: "Black woven weed membrane pegged under the box. It keeps grass out of the fan's intake holes.", node: membrane, explode: [0, 0, 0], step: 1 });
      FF.component(g, { id: "tote", name: "Storage tote", desc: "Heavy-duty 60 x 40 cm tote used as a weather housing. Five holes drilled in the floor (about 20 to 25 mm, to confirm) let outside air in; the end wall is cut for the fan outlet.", node: tote, explode: [0, U, 0], step: 2 });
      FF.component(g, { id: "outletCollar", name: "Outlet collar", desc: "White duct flange through the tote's end wall. The fan spigot pushes into it from inside and the flexible duct slips over it outside.", node: collar, explode: [0, U, 0.07], step: 3 });
      FF.component(g, { id: "fan", name: "VEVOR inline duct fan", desc: "200 mm mixed-flow fan with an orange impeller. Runs continuously, blowing outside air into the chamber's drilled pipe so the CO2 pulse is mixed and spread.", node: fan, explode: [0, U + 0.40, 0], step: 4 });
      FF.component(g, { id: "speedController", name: "Fan speed controller", desc: "Push-button controller with a small display, fixed to the fan barrel. Sets the fan speed; the spare lead is coiled beside it.", node: speed, explode: [-0.13, U + 0.59, 0], step: 5 });
      FF.component(g, { id: "flexDuct", name: "Flexible duct and strap", desc: "About 0.2 m of black film duct on a wire spiral. It turns the air through 90 degrees toward the chamber and is clamped to the reducer by a white strap.", node: flex, explode: [0, U, 0.22], step: 6 });
      FF.component(g, { id: "reducer", name: "Reducer, 200 to 110 mm", desc: "Grey conical reducer that steps the fan duct down to the 110 mm soil pipe used inside the chamber.", node: reducer, explode: [0.14, U, 0.22], step: 7 });
      FF.component(g, { id: "wallCollar", name: "Wall collar", desc: "White collar where the pipe passes through the polycarbonate wall just above the base rail, beside the corner post.", node: wallCollar, explode: [0.30, U, 0.22], step: 8 });
      if (co2Node) FF.component(g, { id: "co2Inlet", name: "CO2 dosing tube (open end)", desc: "1/4 inch nylon tube from the controller's solenoid valve. Its open end is tucked into the joint of the flexible duct and the reducer and taped under the strap; there is no fitting. Each valve pulse is swept into the chamber by the fan's airflow.", node: co2Node, explode: [0.14, U + 0.2, 0.22], step: 9 });
      FF.component(g, { id: "lid", name: "Tote lid", desc: "Honeycomb-pattern lid that keeps rain off the fan. Lift it to reach the speed controller.", node: lid, explode: [0, U + 0.78, 0], step: 10 });
      FF.component(g, { id: "clipOutlet", name: "Clip handle, outlet end", desc: "Yellow clip handle that latches the lid down at the duct end.", node: clips[0], explode: [0, U + 0.1, 0.14], step: 11 });
      FF.component(g, { id: "clipIntake", name: "Clip handle, intake end", desc: "Yellow clip handle that latches the lid down at the far end.", node: clips[1], explode: [0, U + 0.1, -0.14], step: 12 });
      return FF.shadow(g);
    }
  });

  /* =====================================================================================================
     DUCT: the drilled 110 mm soil pipe inside the chamber
     ===================================================================================================== */
  const PR = 0.055, PY = 0.057, RING = 1.38, BEND = 0.12, HOLE_R = 0.011;
  /* one straight run along local +x from 0 to L, holes on the local -z side a little below mid height */
  function holedRun(L, holes, full, parent, mats) {
    const g = new T.Group(); parent.add(g);
    const K = full ? 19 : 13, del = Math.asin(0.0145 / PR), psi0 = 200 * PI / 180, w = PR * Math.sin(del), d0 = PR * Math.cos(del), ang = [psi0 - del, psi0 + del];
    for (let k = 1; k <= K; k++) ang.push(psi0 + del + k * (PI * 2 - 2 * del) / K);
    const P = function (x, a) { return V3(x, PR * Math.sin(a), PR * Math.cos(a)); }, N = function (a) { return V3(0, Math.sin(a), Math.cos(a)); };
    const sp = new Soup(), sc = new Soup(), sh = new Soup();
    for (let k = 2; k < K; k++) { const a = ang[k], b = ang[k + 1]; sp.quad(P(0, a), P(L, a), P(L, b), P(0, b), N((a + b) / 2), N(a), N(a), N(b), N(b)); }
    const X = [0]; for (const h of holes) X.push(h - w, h + w); X.push(L);
    /* the two facets beside the hole strip: fans, so every vertex on the shared edge is matched */
    for (const pr of [[ang[1], ang[2]], [ang[K + 1], ang[K]]]) { const near = pr[0], far = pr[1], F0 = P(0, far), F1 = P(L, far), ref = N((near + far) / 2);
      for (let i = 0; i < X.length - 1; i++) sp.tri(F0, P(X[i], near), P(X[i + 1], near), ref, N(far), N(near), N(near)); sp.tri(F0, P(L, near), F1, ref, N(far), N(near), N(far)); }
    const a0 = ang[0], a1 = ang[1], n0 = N(psi0), e2 = V3(0, Math.cos(psi0), -Math.sin(psi0)), nh = full ? 12 : 8, m = nh / 4, dep = 0.0035;
    for (let i = 0; i < X.length - 1; i += 2) sp.quad(P(X[i], a0), P(X[i + 1], a0), P(X[i + 1], a1), P(X[i], a1), n0, N(a0), N(a0), N(a1), N(a1));
    for (const xh of holes) {
      const ctr = V3(xh, d0 * Math.sin(psi0), d0 * Math.cos(psi0)), Q = [P(xh + w, a1), P(xh - w, a1), P(xh - w, a0), P(xh + w, a0)], QN = [N(a1), N(a1), N(a0), N(a0)], hv = [];
      for (let i = 0; i < nh; i++) { const t = (i + 0.5) / nh * PI * 2; hv.push(ctr.clone().add(V3(HOLE_R * Math.cos(t), 0, 0)).addScaledVector(e2, HOLE_R * Math.sin(t))); }
      for (let q = 0; q < 4; q++) { const q2 = (q + 1) % 4;
        for (let j = 0; j < m - 1; j++) sp.tri(Q[q], hv[q * m + j], hv[q * m + j + 1], n0, QN[q], n0, n0);
        sp.tri(Q[q], hv[q * m + m - 1], Q[q2], n0, QN[q], n0, QN[q2]); sp.tri(Q[q2], hv[q * m + m - 1], hv[(q2 * m) % nh], n0, QN[q2], n0, n0); }
      const back = full ? ctr.clone().addScaledVector(n0, -dep) : ctr;
      for (let i = 0; i < nh; i++) { const p = hv[i], q = hv[(i + 1) % nh];
        if (full) { const p2 = p.clone().addScaledVector(n0, -dep), q2 = q.clone().addScaledVector(n0, -dep); sc.quad(p, q, q2, p2, ctr.clone().sub(p.clone().add(q).multiplyScalar(0.5))); sh.tri(back, p2, q2, n0); }
        else sh.tri(back, p, q, n0); }
    }
    sp.mesh(mats.pipe, g); sc.mesh(mats.cut, g); sh.mesh(mats.hole, g);
    return g;
  }
  /* plain cut end at local s = 0 looking toward -s (lathe axis as given) */
  function cutEnd(parent, mats, axis, seg) {
    const g = new T.Group(); parent.add(g);
    lathe([[0, 0.05], [0.0518, 0.05]], seg, mats.hole, g, axis); lathe([[0.0518, 0.05], [0.0518, 0]], seg, mats.bore, g, axis); lathe([[0.0518, 0], [PR, 0]], seg, mats.cut, g, axis); return g;
  }
  function elbow(parent, mats, full) {
    const g = new T.Group(); parent.add(g); const seg = full ? 16 : 12, tg = new T.TorusGeometry(BEND, 0.058, seg, full ? 10 : 5, PI / 2); tg.rotateX(PI / 2); FF.mesh(tg, mats.elbow, 0, 0, 0, g);
    const prof = [[PR + 0.0005, 0], [0.0675, 0], [0.0675, 0.010], [0.0645, 0.012], [0.0645, 0.050], [0.058, 0.062]];
    const a = lathe(prof, seg, mats.elbow, g); a.position.set(BEND, 0, -0.062); const b = lathe(prof, seg, mats.elbow, g, "x"); b.position.set(-0.062, 0, BEND);
    return g;
  }
  FF.register("duct", {
    info: { title: "Drilled distribution pipe", blurb: "110 mm black soil pipe laid on the soil round the inside of the chamber as an open C: the far end stops short of the inlet. A single row of holes faces the bed and lets the fan's air, carrying the CO2, out at ground level. Hole size and spacing are from photographs (about 18 to 20 mm at 110 to 140 mm centres, to confirm; drawn here at 22 mm and 150 mm).", dims: [2.9, 0.13, 2.9],
      ports: { inlet: [-1.5, WALLPT[1], RING] } },
    build: function (opts) {
      opts = opts || {}; const full = opts.lod === "full", tmp = new T.Group();
      const mats = { pipe: mat("pipe", C.pipe), elbow: mat("elbow", C.elbow), cut: mat("pipeCut", C.cut), hole: mat("pipeHole", C.hole), bore: mat("pipeBore", 0x131415) };
      const every = function (first, count) { const a = []; for (let i = 0; i < count; i++) a.push(first + i * 0.15); return a; };
      const inner = RING - BEND - 0.02;                                   /* straight pipes push 40 mm into each elbow socket */
      /* run 1: in through the -x wall above the base rail, sloping down to the soil, along the door face (the run you step over) */
      const dy = WALLPT[1] - PY, dx = inner + 1.5, L1 = Math.hypot(dx, dy);
      const r1 = holedRun(L1, every(0.30, 16), full, tmp, mats); r1.position.set(-1.5, WALLPT[1], RING); r1.rotation.z = -Math.atan2(dy, dx);
      const e1 = cutEnd(r1, mats, "x", full ? 20 : 12); e1.position.set(0, 0, 0);
      /* runs 2 and 3: down the +x wall and across the back */
      const L2 = inner * 2, r2 = holedRun(L2, every(0.115, 16), full, tmp, mats); r2.position.set(RING, PY, inner); r2.rotation.y = PI / 2;
      const r3 = holedRun(L2, every(0.115, 16), full, tmp, mats); r3.position.set(inner, PY, -RING); r3.rotation.y = PI;
      /* run 4: back up the -x wall, stopping as a plain cut end 0.12 m short of the inlet pipe (the ring is an open C) */
      const zEnd = RING - PR - 0.12, L4 = zEnd + inner, r4 = holedRun(L4, every(0.115, 16), full, tmp, mats); r4.position.set(-RING, PY, -inner); r4.rotation.y = -PI / 2;
      const e4 = cutEnd(r4, mats, "x", full ? 20 : 12); e4.position.set(L4, 0, 0); e4.rotation.y = PI;
      /* three moulded swept bends with socket collars */
      const c = RING - BEND;
      [[c, c, 0], [c, -c, PI / 2], [-c, -c, PI]].forEach(function (k) { const e = elbow(tmp, mats, full); e.position.set(k[0], PY, k[1]); e.rotation.y = k[2]; });
      /* white collar on the inside of the wall */
      const col = lathe([[PR + 0.0005, 0], [0.074, 0], [0.074, 0.018], [PR + 0.0005, 0.018]], full ? 20 : 12, FF.mat("whitePlastic"), tmp, "x"); col.position.set(-1.494, WALLPT[1] - 0.0003, RING);
      const g = new T.Group(); g.add(FF.bake(tmp)); g.userData.ports = { inlet: [-1.5, WALLPT[1], RING] };
      return FF.shadow(g);
    }
  });
})();
