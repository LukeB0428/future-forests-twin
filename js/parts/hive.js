/* Sensor shields ("hives") and the soil logger pair.
   hive        : AcuRite louvred radiation shield holding the K-30 CO2 sensor + BME680 board in a black mesh sock. Hangs on a pink braided cord,
                 or (mode "stake") from a short galvanised stake at the open plot.
   soilloggers : TOMST TMS-4 mushroom logger and a HOBO Pendant MX strapped to a 40 mm PVC pipe.
   Based on DSC04464/66, 04500-02, 04513/14, phone photos 1000002808/09, 1000004663/65, video v2 t047-t058 and DSC04484-91, 04503. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, BGU = T.BufferGeometryUtils, PI = Math.PI;
  const mat = FF.mat, sm = function (k, o) { return FF.stdMat("hive:" + k, o); };

  /* ---------- shared dimensions (metres) ---------- */
  const A = 0.075, R = 0.024;          // louvre rim half-width and corner radius (150 mm rounded square)
  const PITCH = 0.028;                 // one louvre band per 28 mm
  const CAP_A = 0.0675, CAP_R = 0.020, CAP_H = 0.029, CAP_LIFT = 0.002;
  const CORD_R = 0.0047, CABLE_R = 0.003, SHELL = 0xe9e7df;
  function shellMat() { return sm("shell", { color: SHELL, roughness: 0.6 }); }
  const GLAND_Y = 0.016, GLAND_Z = 0.030, GLAND_X = -(A - 0.0055);

  /* ---------- rounded-square sweep ---------- */
  function ring(a, r, cs) {
    r = Math.min(r, a); const out = [];
    for (let q = 0; q < 4; q++) {
      const cx = (q === 0 || q === 3 ? 1 : -1) * (a - r), cz = (q < 2 ? 1 : -1) * (a - r);
      for (let i = 0; i <= cs; i++) { const th = (q + i / cs) * PI / 2, c = Math.cos(th), s = Math.sin(th); out.push([cx + r * c, cz + r * s, c, s]); }
    }
    return out;
  }
  /* profile: [[d, y, smooth?, cornerRadius?], ...] listed anticlockwise in the (outward, up) plane; d is the offset from half-width a0. */
  function sweep(P, a0, r0, cs, closed, rmin, baseHex) {
    const n = P.length, segs = closed ? n : n - 1, pos = [], nor = [], col = [], base = FF.col(baseHex === undefined ? FF.PAL.whitePlastic : baseHex);
    const rings = P.map(function (p) { const a = Math.max(a0 + p[0], 0); return ring(a, p[3] !== undefined ? p[3] : Math.max(r0 + p[0], rmin || 0.0012), cs); });
    const sn = [];
    for (let k = 0; k < segs; k++) { const a = P[k], b = P[(k + 1) % n], dd = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dd, dy) || 1; sn.push([dy / l, -dd / l]); }
    function nrm(i, k) {
      if (!P[i][2]) return sn[k];
      const k0 = closed ? (i - 1 + segs) % segs : i - 1, k1 = closed ? i % segs : i;
      if (k0 < 0 || k1 >= segs) return sn[k];
      const x = sn[k0][0] + sn[k1][0], y = sn[k0][1] + sn[k1][1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
    }
    const N = rings[0].length;
    function vert(i, j, k) { const rg = rings[i][j], m = nrm(i, k); return { p: [rg[0], P[i][1], rg[1]], n: [m[0] * rg[2], m[1], m[0] * rg[3]], s: P[i][4] === undefined ? 1 : P[i][4] }; }
    function tri(a, b, c) {
      const ux = b.p[0] - a.p[0], uy = b.p[1] - a.p[1], uz = b.p[2] - a.p[2], vx = c.p[0] - a.p[0], vy = c.p[1] - a.p[1], vz = c.p[2] - a.p[2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      if (fx * fx + fy * fy + fz * fz < 1e-18) return;
      const d = fx * (a.n[0] + b.n[0] + c.n[0]) + fy * (a.n[1] + b.n[1] + c.n[1]) + fz * (a.n[2] + b.n[2] + c.n[2]);
      const o = d >= 0 ? [a, b, c] : [a, c, b];
      for (const v of o) { pos.push(v.p[0], v.p[1], v.p[2]); nor.push(v.n[0], v.n[1], v.n[2]); col.push(base.r * v.s, base.g * v.s, base.b * v.s); }
    }
    for (let k = 0; k < segs; k++) { const i0 = k, i1 = (k + 1) % n;
      for (let j = 0; j < N; j++) { const j1 = (j + 1) % N, a = vert(i0, j, k), b = vert(i0, j1, k), c = vert(i1, j1, k), d = vert(i1, j, k); tri(a, b, c); tri(a, c, d); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); return g;
  }
  /* swept shells carry their own vertex colours (soft shading where plates overlap); they are folded into the baked mesh by bakePlus */
  function sweepInto(painted, P, a0, r0, cs, closed, y, rmin, baseHex) { const g = sweep(P, a0, r0, cs, closed, rmin, baseHex); g.translate(0, y || 0, 0); painted.push(g); return g; }

  /* profiles */
  const SLOPE = 0.556, U = undefined;
  function slopeInset(y) { return 0.0016 + SLOPE * Math.max(0, y - 0.0105); }
  /* louvre cross-section. The 5th value is a shade factor: the part of each slope that sits under the rim above is darkened, so the gaps read as shadow. */
  function plateProfile(topY, full) {
    const d = slopeInset;
    if (!full) return [[0, 0, 0, U, 0.85], [0, 0.0075, 0], [-0.0016, 0.0105, 0], [-d(0.018), 0.018, 0, U, 0.97], [-d(0.026), 0.026, 0, U, 0.58], [-d(topY), topY, 0, U, 0.36]];
    return [[-0.0030, 0, 1, U, 0.78], [-0.0009, 0.0006, 1, U, 0.92], [0, 0.0028, 1], [0, 0.0075, 1], [-0.0016, 0.0105, 1], [-d(0.018), 0.018, 0, U, 0.97], [-d(0.026), 0.026, 0, U, 0.60], [-d(topY), topY, 0, U, 0.40],
      [-0.037, topY, 0, 0.010, 0.52], [-0.037, topY - 0.002, 0, 0.010, 0.50], [-(d(topY) + 0.0017), topY - 0.002, 0, U, 0.50], [-0.0050, 0.0090, 0, U, 0.70]];
  }
  const PLATE_TOP = 0.0335, PLATE_TOP_LAST = 0.029;
  const CAP_FULL = [[-0.004, 0, 0, undefined, 0.75], [-0.001, 0, 1, undefined, 0.9], [0, 0.0014, 1], [0, 0.0038, 1], [-0.003, 0.0065, 1], [-(CAP_A - 0.011), CAP_H, 0], [-CAP_A, CAP_H + 0.0004, 0],
    [-CAP_A, CAP_H - 0.0018, 0, undefined, 0.55], [-(CAP_A - 0.011), CAP_H - 0.002, 0, undefined, 0.55], [-0.0055, 0.0045, 0, undefined, 0.6]];
  const CAP_SITE = [[0, 0, 0, undefined, 0.85], [0, 0.0038, 0], [-0.003, 0.0065, 0], [-(CAP_A - 0.011), CAP_H, 0], [-CAP_A, CAP_H + 0.0004, 0]];

  /* ---------- small helpers ---------- */
  function cylX(r, h, m, x, y, z, parent, seg, rTop) { const c = FF.cyl(r, h, m, x, y, z, parent, seg, rTop); c.rotation.z = -PI / 2; return c; }   // axis along +x (rTop at +x)
  function cylZ(r, h, m, x, y, z, parent, seg, rTop) { const c = FF.cyl(r, h, m, x, y, z, parent, seg, rTop); c.rotation.x = PI / 2; return c; }    // axis along +z (rTop at +z)
  function curve(pts, type) { return new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), false, type || "centripetal"); }
  function tubeGeo(pts, r, seg, radial, uLen) {
    const c = curve(pts), g = new T.TubeGeometry(c, seg, r, radial, false);
    if (uLen) { const uv = g.attributes.uv, k = c.getLength() / uLen; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k); }
    return g;
  }
  function straightTube(a, b, r, radial, uLen, seg) {
    const va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]), g = new T.TubeGeometry(new T.LineCurve3(va, vb), seg || 1, r, radial, false);
    if (uLen) { const uv = g.attributes.uv, k = va.distanceTo(vb) / uLen; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k); }
    return g;
  }
  /* add a vertex-colour attribute chosen per face from the tube's (u, v): used for the flecked cord in the cheap version */
  function paintTube(geo, lenM, fn) {
    const g = geo.toNonIndexed(), uv = g.attributes.uv, n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 6) { let u = 0, v = 0; for (let k = 0; k < 6; k++) { u += uv.getX(i + k); v += uv.getY(i + k); } const c = fn(u / 6 * lenM, v / 6); for (let k = 0; k < 6; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; } }
    const out = new T.BufferGeometry(); out.setAttribute("position", g.attributes.position); out.setAttribute("normal", g.attributes.normal); out.setAttribute("color", new T.BufferAttribute(col, 3)); return out;
  }
  /* bake a group, then fold extra pre-coloured geometries into its matte mesh so they cost no draw call */
  function bakePlus(root, painted) {
    const out = FF.bake(root); if (!painted || !painted.length) return out;
    let m = null; out.children.forEach(function (c) { if (c.isMesh && c.material.vertexColors && (c.material.metalness || 0) < 0.5) m = c; });
    if (m) m.geometry = BGU.mergeBufferGeometries([m.geometry].concat(painted), false);
    else { const k = new T.Mesh(BGU.mergeBufferGeometries(painted, false), FF.stdMat("baked:matte", { vertexColors: true, roughness: 0.75, metalness: 0 })); out.add(k); }
    return out;
  }
  function unit(a, b) { const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; }
  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  /* ---------- textures ---------- */
  let braidTex = null, logoTex = null, pendantTex = null, tmsTex = null;
  const FLECK = (function () { const s = {}; [[1, 0], [4, 5], [7, 2], [10, 6], [13, 3], [15, 7]].forEach(function (c) { const x = c[0], y = c[1];
      [[0, 0], [0, 1], [1, 0]].forEach(function (d) { s[((x + d[0]) % 16) + "," + ((y + d[1]) % 8)] = 1; }); s[((x + 1) % 16) + "," + ((y + 1) % 8)] = 2; s[((x + 15) % 16) + "," + y] = 2; }); return s; })();
  function getBraid() {
    if (braidTex) return braidTex;
    /* 512 px = 48 mm along the cord, 128 px = once round it. Herringbone picks, pink with black and dark green flecks. */
    braidTex = FF.canvasTex(512, 128, function (ctx, w, h) {
      ctx.fillStyle = "#8f2340"; ctx.fillRect(0, 0, w, h);
      const cw = 32, ch = 16;
      for (let r = 0; r < 8; r++) for (let c = -1; c <= 16; c++) {
        const cc = (c + 16) % 16, f = FLECK[cc + "," + r], k = hash(cc, r), dir = r % 2 ? 1 : -1, x0 = c * cw + (r % 2 ? cw / 2 : 0), y0 = r * ch, sk = cw * 0.55 * dir;
        ctx.beginPath(); ctx.moveTo(x0, y0 + ch); ctx.lineTo(x0 + sk, y0); ctx.lineTo(x0 + sk + cw * 0.86, y0); ctx.lineTo(x0 + cw * 0.86, y0 + ch); ctx.closePath();
        ctx.fillStyle = f === 1 ? "#1b1c1f" : f === 2 ? "#28503a" : (k < 0.33 ? "#c9405f" : k < 0.66 ? "#bf3757" : "#d24a69"); ctx.fill();
        ctx.strokeStyle = "rgba(60,8,24,0.55)"; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x0 + cw * 0.3, y0 + ch * 0.75); ctx.lineTo(x0 + sk + cw * 0.5, y0 + ch * 0.25); ctx.strokeStyle = f ? "rgba(255,255,255,0.10)" : "rgba(255,190,205,0.30)"; ctx.lineWidth = 2; ctx.stroke();
      }
    }, { repeat: [1, 1] });
    return braidTex;
  }
  function getLogo() {
    if (logoTex) return logoTex;
    /* ACU>RITE embossed: only the lit and shaded edges of the letters are drawn, the rest is clear. */
    logoTex = FF.canvasTex(512, 96, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h); ctx.font = "bold 58px Arial, Helvetica, sans-serif"; ctx.textBaseline = "middle";
      const glyphs = ["A", "C", "U", ">", "R", "I", "T", "E"], sx = 1.32; let tw = 0; const ws = glyphs.map(function (g) { const m = g === ">" ? 26 : ctx.measureText(g).width + 5; tw += m; return m; });
      function draw(dx, dy, style) { ctx.save(); ctx.translate(w / 2 + dx, h / 2 + dy + 2); ctx.scale(sx, 1); ctx.fillStyle = style; let x = -tw / 2;
        glyphs.forEach(function (g, i) { if (g === ">") { ctx.beginPath(); ctx.moveTo(x + 3, -19); ctx.lineTo(x + 21, 0); ctx.lineTo(x + 3, 19); ctx.lineTo(x + 3, 11); ctx.lineTo(x + 12, 0); ctx.lineTo(x + 3, -11); ctx.closePath(); ctx.fill(); } else ctx.fillText(g, x, 0); x += ws[i]; }); ctx.restore(); }
      draw(2.2, 2.4, "rgba(116,116,108,0.95)"); draw(-1.8, -2, "rgba(255,255,255,1)");
      ctx.globalCompositeOperation = "destination-out"; draw(0.2, 0.2, "rgba(0,0,0,0.80)"); ctx.globalCompositeOperation = "source-over"; draw(0.2, 0.2, "rgba(214,214,206,0.30)");
    });
    return logoTex;
  }

  /* ---------- shield parts ---------- */
  function buildPlate(parent, y, lod, o, painted, yOff) {
    o = o || {}; const white = shellMat(), g = new T.Group(); g.position.y = y; parent.add(g);
    const topY = o.top ? PLATE_TOP_LAST : PLATE_TOP;
    if (lod !== "full") { sweepInto(painted, plateProfile(topY, false), A, R, 3, false, y + yOff, 0, SHELL); return g; }
    sweepInto(painted, plateProfile(topY, true), A, R, 8, true, y + yOff, 0, SHELL);
    const legM = sm("leg", { color: 0xb9b9b3, roughness: 0.7 });
    if (o.legs !== false) for (let k = 0; k < 4; k++) { const a = k * PI / 2, l0 = PLATE_TOP - PITCH, l1 = topY - 0.002, b = FF.box(0.007, l1 - l0, 0.003, legM, Math.cos(a) * 0.052, (l0 + l1) / 2, Math.sin(a) * 0.052, g); b.rotation.y = -a + PI / 2; }
    if (o.slots) { const dk = sm("slot", { color: 0x4a4d4e, roughness: 0.9 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) FF.box(0.0065, 0.0006, 0.0065, dk, sx * 0.0515, 0.0312, sz * 0.012, g); }
    if (o.tab) { // moulded wall-mount tab with a slot, hanging from the rim of the top louvre (DSC04514)
      const tb = new T.Group(); tb.position.set(0, -0.0035, A - 0.0004); g.add(tb);
      FF.box(0.030, 0.006, 0.0022, white, 0, 0.0015, 0, tb); FF.box(0.011, 0.0085, 0.0022, white, -0.0068, -0.0035, 0, tb); FF.box(0.011, 0.0085, 0.0022, white, 0.0068, -0.0035, 0, tb);
      FF.box(0.0026, 0.0075, 0.0012, sm("slot", { color: 0x4a4d4e, roughness: 0.9 }), 0, -0.0038, -0.0003, tb);
    }
    return g;
  }
  function buildCap(parent, y, lod, painted, yOff) {
    const white = shellMat(), g = new T.Group(); g.position.y = y; parent.add(g);
    const full = lod === "full";
    sweepInto(painted, full ? CAP_FULL : CAP_SITE, CAP_A, CAP_R, full ? 8 : 3, full, y + yOff, 0.0035, SHELL);
    /* moulded hanging ring: a flattened arch across the top, hole axis front to back */
    const arch = FF.mesh(new T.TorusGeometry(0.0195, 0.0027, full ? 8 : 4, full ? 20 : 7, PI + 0.5), white, 0, CAP_H - 0.0012, 0, g); arch.rotation.z = -0.25; arch.scale.set(1, 0.78, 1.8);
    if (full) {
      for (const sx of [-1, 1]) { const f = FF.box(0.0080, 0.003, 0.0115, white, sx * 0.0195, CAP_H - 0.0030, 0, g); f.rotation.z = sx * -0.38; }
      for (let k = 0; k < 4; k++) { const a = k * PI / 2; const b = FF.box(0.007, 0.008, 0.003, sm("leg", { color: 0xb9b9b3, roughness: 0.7 }), Math.cos(a) * 0.050, 0.0045, Math.sin(a) * 0.050, g); b.rotation.y = -a + PI / 2; }
      /* embossed logo on the front facet */
      const z0 = CAP_A - 0.003, y0 = 0.0065, z1 = 0.011, y1 = CAP_H, t = 0.40, len = Math.hypot(z0 - z1, y1 - y0), up = new T.Vector3(0, (y1 - y0) / len, -(z0 - z1) / len), nn = new T.Vector3(0, (z0 - z1) / len, (y1 - y0) / len);
      const logo = new T.Mesh(new T.PlaneGeometry(0.062, 0.062 * 96 / 512), sm("logo", { map: getLogo(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      logo.matrixAutoUpdate = false; logo.matrix.makeBasis(new T.Vector3(1, 0, 0), up, nn); logo.matrix.setPosition(0, y0 + (y1 - y0) * t + nn.y * 0.0004, z0 - (z0 - z1) * t + nn.z * 0.0004); logo.matrix.decompose(logo.position, logo.quaternion, logo.scale); logo.matrixAutoUpdate = true; g.add(logo);
    }
    return g;
  }
  function buildGland(parent, y, lod) {
    const m = sm("gland", { color: 0xe6e6df, roughness: 0.55 }), g = new T.Group(); g.position.set(GLAND_X, y, GLAND_Z); g.rotation.y = PI; g.scale.setScalar(1.1); parent.add(g);   // local +x points out of the left face
    if (lod !== "full") { cylX(0.0085, 0.006, m, 0.002, 0, 0, g, 6); cylX(0.0072, 0.013, m, 0.0115, 0, 0, g, 6, 0.0048); return g; }
    cylX(0.0092, 0.0012, m, -0.0002, 0, 0, g, 16);                 // sealing washer against the wall
    cylX(0.0088, 0.0048, m, 0.0026, 0, 0, g, 6);                    // hex body
    cylX(0.0060, 0.0030, m, 0.0064, 0, 0, g, 12);                   // thread
    cylX(0.0079, 0.0085, m, 0.0120, 0, 0, g, 16, 0.0070);           // dome nut
    for (let k = 0; k < 8; k++) { const a = k * PI / 4, b = FF.box(0.0080, 0.0013, 0.0020, m, 0.0118, Math.cos(a) * 0.0074, Math.sin(a) * 0.0074, g); b.rotation.x = a + PI / 2; }
    cylX(0.0070, 0.0022, m, 0.0172, 0, 0, g, 16, 0.0050);
    cylX(0.0046, 0.0022, sm("glandSeal", { color: 0xc9cac6, roughness: 0.8 }), 0.0190, 0, 0, g, 12, 0.0040);
    cylX(0.0088, 0.0030, m, -0.0075, 0, 0, g, 6);                   // lock nut inside the louvre
    return g;
  }

  /* ---------- cord ---------- */
  function cordColor(u, v) { const c = Math.floor(u / 0.022), r = Math.floor(v * 3) % 3, k = hash(c, r); return k < 0.17 ? FF.col(0x1b1c1f) : k < 0.24 ? FF.col(0x28503a) : FF.col(0xc23a5a); }
  /* knot + loop through the ring for the hanging cord. c = y of the cap top. Returns control points from the standing part downwards. */
  function hangKnotPts(c) {
    const p = [[0, c + 0.110, 0], [0.0003, c + 0.080, 0.0003], [0.0010, c + 0.058, 0.0010], [0.0018, c + 0.043, 0.0030], [0.0010, c + 0.029, 0.0078], [0, c + 0.0150, 0.0100],
      [0, c + 0.0070, 0], [0, c + 0.0150, -0.0100], [-0.0010, c + 0.0245, -0.0096]];
    const turns = 1.35, n = 9; for (let i = 0; i <= n; i++) { const f = i / n, ph = -PI / 2 - f * turns * 2 * PI, rr = 0.0098; p.push([0.0015 + rr * Math.cos(ph), c + 0.0305 + f * 0.0125, 0.003 + rr * Math.sin(ph)]); }
    const e = p[p.length - 1]; p.push([e[0] + 0.008, e[1] + 0.001, e[2] - 0.005]); p.push([e[0] + 0.018, e[1] - 0.004, e[2] - 0.008]); p.push([e[0] + 0.027, e[1] - 0.012, e[2] - 0.009]);
    return p;
  }
  function fray(parent, end, dir, seed) {
    const rnd = FF.rng(seed), cols = [0xc23a5a, 0xe9c6cf, 0xf1efe9, 0xc23a5a, 0x3b5d84, 0xd96a84, 0x1b1c1f, 0xf1efe9, 0xc23a5a];
    FF.mesh(new T.CylinderGeometry(CORD_R * 1.08, CORD_R * 1.02, 0.004, 10), sm("whip", { color: 0x9a2a45, roughness: 0.9 }), end[0], end[1], end[2], parent).quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dir[0], dir[1], dir[2]).normalize());
    for (let i = 0; i < 11; i++) { const l = 0.009 + rnd() * 0.012, sx = (rnd() - 0.5) * 1.1, sy = (rnd() - 0.5) * 1.1 - 0.25, sz = (rnd() - 0.5) * 1.1, o = [(rnd() - 0.5) * 0.005, (rnd() - 0.5) * 0.005, (rnd() - 0.5) * 0.005];
      const a = [end[0] + o[0], end[1] + o[1], end[2] + o[2]], b = [a[0] + (dir[0] + sx * 0.5) * l * 0.5, a[1] + (dir[1] + sy * 0.5) * l * 0.5, a[2] + (dir[2] + sz * 0.5) * l * 0.5], c = [a[0] + (dir[0] + sx) * l, a[1] + (dir[1] + sy) * l, a[2] + (dir[2] + sz) * l];
      FF.mesh(tubeGeo([a, b, c], 0.00055 + rnd() * 0.0003, 4, 3), sm("fray" + (i % cols.length), { color: cols[i % cols.length], roughness: 0.95 }), 0, 0, 0, parent); }
  }
  function tieBand(parent, x, y, z, r, m, tilt) { // small cable tie: flat band + head + trimmed tail
    const g = new T.Group(); g.position.set(x, y, z); if (tilt) g.rotation.set(tilt[0], tilt[1], tilt[2]); parent.add(g);
    const t = FF.mesh(new T.TorusGeometry(r, 0.0007, 4, 18), m, 0, 0, 0, g); t.rotation.x = PI / 2; t.scale.z = 2.6;
    FF.box(0.0052, 0.0044, 0.0040, m, r + 0.0012, 0, 0, g); FF.box(0.0012, 0.0036, 0.011, m, r + 0.0022, 0, 0.0065, g); return g;
  }

  /* ---------- sensor board (lod full): local X right, Y up, Z out of the component side ---------- */
  function quadsGeo(list, s) { const pos = [], nor = []; list.forEach(function (q) { const x = q[0], y = q[1], z = q[2], h = (q[3] || s) / 2, v = (q[4] || q[3] || s) / 2;
      [[-h, -v], [h, -v], [h, v], [-h, -v], [h, v], [-h, v]].forEach(function (c) { pos.push(x + c[0], y + c[1], z); nor.push(0, 0, 1); }); });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); return g; }
  function wire(parent, pts, color, r) { return FF.mesh(tubeGeo(pts, r || 0.00065, Math.max(8, pts.length * 4), 5), sm("wire" + color.toString(16), { color: color, roughness: 0.5 }), 0, 0, 0, parent); }
  function heatSink(parent, x, y, z, rotZ, bodyColor, legsTo) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.z = rotZ || 0; parent.add(g);
    const blk = sm("sink", { color: 0x121314, roughness: 0.45 }), steel = mat("steel");
    FF.box(0.0130, 0.0190, 0.0012, blk, 0, 0, 0.0052, g);                                   // spring plate over the tab
    for (const sy of [-1, 1]) { FF.box(0.0130, 0.0012, 0.0060, blk, 0, sy * 0.0095, 0.0028, g);
      for (let i = 0; i < 4; i++) { const f = FF.box(0.0022, 0.0070, 0.0090, blk, -0.0054 + i * 0.0036, sy * 0.0128, 0.0046, g); f.rotation.x = sy * -0.42; } }
    FF.box(0.0100, 0.0095, 0.0045, sm("to220" + bodyColor.toString(16), { color: bodyColor, roughness: 0.5 }), 0.0005, 0, 0.0024, g);     // TO-220 body
    FF.box(0.0100, 0.0060, 0.0013, steel, 0.0005, 0.0076, 0.0010, g);                       // metal tab
    for (let i = -1; i <= 1; i++) FF.box(0.0008, 0.0075, 0.0005, steel, 0.0005 + i * 0.00254, -0.0082, 0.0014, g);
    return g;
  }
  function buildBoard() {
    const carrier = new T.Group(), k30 = new T.Group(), bme = new T.Group(), reg = new T.Group();
    const gold = sm("gold", { color: 0xcfa646, roughness: 0.35, metalness: 0.9 }), steel = mat("steel"), brass = mat("brass"), blk = mat("blackPlastic");
    const BW = 0.054, BH = 0.094, TOP = 0.0016;
    /* carrier: red solderable breadboard */
    FF.box(BW, BH, TOP, mat("pcbRed"), 0, 0, TOP / 2, carrier);
    const pads = [], cols = [-0.02286, -0.02032, -0.01524, -0.0127, -0.01016, -0.00762, -0.00508, 0.00508, 0.00762, 0.01016, 0.0127, 0.01524, 0.02032, 0.02286];
    for (let r = 0; r < 30; r++) { const y = -0.03683 + r * 0.00254; cols.forEach(function (x, ci) { if ((ci < 2 || ci > 11) && r % 6 === 5) return; pads.push([x, y, TOP + 0.00006]); }); }
    FF.mesh(quadsGeo(pads, 0.0015), gold, 0, 0, 0, carrier);
    const backPads = quadsGeo(pads, 0.0015); backPads.rotateY(PI); FF.mesh(backPads, gold, 0, 0, 0, carrier);
    const silk = sm("silk", { color: 0xf3efe8, roughness: 0.8 }); for (const x of [-0.02159, 0.02159]) FF.mesh(quadsGeo([[x - 0.0026, 0, TOP + 0.00005, 0.0003, 0.078], [x + 0.0026, 0, TOP + 0.00005, 0.0003, 0.078]], 0.001), silk, 0, 0, 0, carrier);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { cylZ(0.0027, 0.0003, gold, sx * 0.0232, sy * 0.0432, TOP, carrier, 14); cylZ(0.0015, 0.0004, sm("hole", { color: 0x2a1512, roughness: 1 }), sx * 0.0232, sy * 0.0432, TOP + 0.0001, carrier, 10); }
    function terminal(x, y) { const g = new T.Group(); g.position.set(x, y, TOP); carrier.add(g); const gr = sm("term", { color: 0x38a857, roughness: 0.55 });
      FF.box(0.0076, 0.0112, 0.0062, gr, 0, 0, 0.0031, g); FF.box(0.0050, 0.0112, 0.0034, gr, -0.0013, 0, 0.0079, g);
      for (let i = -1; i <= 1; i++) { cylZ(0.00135, 0.0006, steel, -0.0013, i * 0.0035, 0.0097, g, 8); FF.box(0.0005, 0.0024, 0.0003, sm("hole", { color: 0x2a1512, roughness: 1 }), -0.0013, i * 0.0035, 0.01, g); FF.box(0.0012, 0.0024, 0.0030, sm("termHole", { color: 0x1d3f28, roughness: 0.9 }), 0.0033, i * 0.0035, 0.0030, g); } return g; }
    terminal(-0.0120, -0.0275); terminal(0.0118, -0.0115);
    function elco(x, y) { cylZ(0.0025, 0.0062, sm("elco", { color: 0x23262d, roughness: 0.5 }), x, y, TOP + 0.0031, carrier, 12); cylZ(0.0023, 0.0004, mat("alu"), x, y, TOP + 0.0064, carrier, 12); }
    elco(-0.0035, -0.0050); elco(0.0040, -0.0135);
    cylZ(0.0006, 0.0001, steel, 0, 0, 0, carrier, 4).visible = false;
    const d = FF.cyl(0.0008, 0.009, sm("diode", { color: 0x9a9fa3, roughness: 0.3, metalness: 0.6 }), 0.0005, -0.0205, TOP + 0.0016, carrier, 8); d.userData.note = "glass diode";
    const z = TOP + 0.0006;
    wire(carrier, [[-0.0076, -0.006, z], [-0.0095, -0.014, z + 0.0028], [-0.0060, -0.0235, z + 0.0020], [0.0050, -0.0260, z]], 0xc4372b);
    wire(carrier, [[-0.0051, -0.006, z], [-0.0045, -0.016, z + 0.0034], [-0.0051, -0.0300, z]], 0xe2761b);
    wire(carrier, [[-0.0025, -0.006, z], [-0.0010, -0.014, z + 0.0040], [-0.0030, -0.0235, z + 0.0034], [-0.0025, -0.0315, z]], 0xe3b420);
    wire(carrier, [[-0.0076, -0.0085, z], [-0.0070, -0.0150, z + 0.0018], [-0.0020, -0.0200, z + 0.0020], [0.0050, -0.0210, z]], 0x2f8a4f);
    wire(carrier, [[0.0000, -0.0310, z], [0.0030, -0.0300, z + 0.0020], [0.0060, -0.0290, z]], 0xe2761b);
    wire(carrier, [[0.0000, -0.0335, z], [0.0030, -0.0328, z + 0.0020], [0.0060, -0.0318, z]], 0xe3b420);

    /* K-30 on two brass stand-offs, 12 mm above the carrier */
    const kz = TOP + 0.012, kt = kz + 0.0016, green = sm("k30pcb", { color: 0x2f8c62, roughness: 0.45 }), kx = -0.0025, ky = 0.0215;
    FF.box(0.051, 0.051, 0.0016, green, kx, ky, kz + 0.0008, k30); FF.box(0.0062, 0.030, 0.0016, green, kx + 0.0286, ky + 0.0015, kz + 0.0008, k30);
    const fingers = []; for (let i = 0; i < 9; i++) fingers.push([kx + 0.0288, ky - 0.0085 + i * 0.0025, kt + 0.00005, 0.0052, 0.0014]); FF.mesh(quadsGeo(fingers, 0.001), gold, 0, 0, 0, k30);
    const kp = []; for (let i = 0; i < 15; i++) { kp.push([kx - 0.0235 + i * 0.00254, ky - 0.0236, kt + 0.00005]); if (i % 2 === 0) kp.push([kx - 0.0235 + i * 0.00254, ky - 0.0211, kt + 0.00005]); }
    for (let i = 0; i < 9; i++) { kp.push([kx - 0.0237, ky - 0.012 + i * 0.00254, kt + 0.00005]); if (i < 6) kp.push([kx - 0.0212, ky - 0.012 + i * 0.00254, kt + 0.00005]); }
    for (let i = 0; i < 6; i++) kp.push([kx - 0.004 + i * 0.00254, ky + 0.0236, kt + 0.00005]);
    FF.mesh(quadsGeo(kp, 0.0013), gold, 0, 0, 0, k30);
    /* optical cell: chromed moulding with a pale membrane label, lamp housing at upper left */
    const cell = new T.Group(); cell.position.set(kx + 0.001, ky + 0.0035, kt); cell.rotation.z = 0.36; k30.add(cell);
    const chrome = sm("chrome", { color: 0xd6dadb, roughness: 0.18, metalness: 0.95 });
    function ell(rx, ry, h, m, zc, seg) { const c = cylZ(1, h, m, 0, 0, zc, cell, seg || 28); c.scale.set(rx, 1, ry); return c; }
    ell(0.0212, 0.0132, 0.0016, chrome, 0.0008); ell(0.0192, 0.0113, 0.0072, chrome, 0.0050); ell(0.0180, 0.0101, 0.0005, sm("membrane", { color: 0xd9d8d2, roughness: 0.85 }), 0.0088);
    for (const b of [[-0.0185, -0.0065], [-0.006, -0.0128], [0.006, -0.0128], [0.0185, 0.004], [0.004, 0.0128]]) cylZ(0.0021, 0.0052, chrome, b[0], b[1], 0.0026, cell, 10);
    const lamp = new T.Group(); lamp.position.set(-0.0185, 0.0075, 0.0046); lamp.rotation.z = 0.25; cell.add(lamp); cylX(0.0043, 0.0105, chrome, 0, 0, 0, lamp, 14); cylX(0.0030, 0.0022, sm("lampEnd", { color: 0x8d9296, roughness: 0.4, metalness: 0.7 }), -0.0062, 0, 0, lamp, 10);
    FF.box(0.0105, 0.0027, 0.0060, blk, kx + 0.0155, ky - 0.0222, kt + 0.0030, k30);                              // 4-way socket
    const pinHoles = []; for (let i = 0; i < 4; i++) pinHoles.push([kx + 0.0117 + i * 0.00254, ky - 0.0222, kt + 0.00605, 0.0011, 0.0011]); FF.mesh(quadsGeo(pinHoles, 0.001), sm("pin", { color: 0x54575a, roughness: 0.6 }), 0, 0, 0, k30);
    FF.mesh(quadsGeo([[kx - 0.0195, ky - 0.0165, kt + 0.00008, 0.0115, 0.0085]], 0.001), sm("label", { color: 0xf4f3ee, roughness: 0.8 }), 0, 0, 0, k30);
    const dm = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (i === 0 || j === 0 || hash(i, j) > 0.45) dm.push([kx - 0.0228 + i * 0.0008, ky - 0.0168 + j * 0.0008, kt + 0.00012, 0.0008, 0.0008]);
    dm.push([kx - 0.0195, ky - 0.0196, kt + 0.00012, 0.0085, 0.0009]); FF.mesh(quadsGeo(dm, 0.001), sm("ink", { color: 0x2b2d30, roughness: 0.8 }), 0, 0, 0, k30);
    for (const s of [[kx - 0.0228, ky + 0.0228], [kx + 0.0228, ky - 0.0228]]) {
      FF.cyl(0.0027, 0.012, brass, 0, 0, 0, null, 6); const so = cylZ(0.0027, 0.012, brass, s[0], s[1], TOP + 0.006, k30, 6); so.userData.standoff = true;
      cylZ(0.0033, 0.0023, steel, s[0], s[1], kt + 0.00115, k30, 6); cylZ(0.0015, 0.0014, brass, s[0], s[1], kt + 0.0030, k30, 10);
      cylZ(0.0030, 0.0020, steel, s[0], s[1], -0.0010, k30, 6);
    }
    const wc = [0xf1efe9, 0x2c63b0, 0xc4372b, 0x2f8a4f];
    for (let i = 0; i < 4; i++) { const x0 = kx + 0.0117 + i * 0.00254, ty = -0.0080 - (3 - i) * 0.0021;
      wire(k30, [[x0, ky - 0.0236, kt + 0.0026], [x0 + 0.0015, ky - 0.0262, kt + 0.0020], [0.0185 + i * 0.0012, ky - 0.0300 - i * 0.001, kt - 0.004], [0.0200 + i * 0.0010, ty - 0.0015, 0.0075], [0.0178, ty - 0.0010 - i * 0.0004, 0.0052], [0.0155, -0.0115 + (i - 1.5) * 0.0024, 0.0046]], wc[i], 0.0007); }

    /* BME680 breakout (Adafruit 3660) on a pin header, tucked under the K-30's lower left corner */
    const bz = TOP + 0.0085, bx = -0.0150, by = -0.0098, bt = bz + 0.0016, bpcb = sm("bmepcb", { color: 0x15171a, roughness: 0.45 });
    FF.box(0.0230, 0.0178, 0.0016, bpcb, bx, by, bz + 0.0008, bme);
    FF.box(0.0180, 0.0025, 0.0085, blk, bx + 0.0010, by + 0.0074, TOP + 0.00425, bme);
    const hp = []; for (let i = 0; i < 7; i++) hp.push([bx - 0.0066 + i * 0.00254, by + 0.0074, bt + 0.00005, 0.0015, 0.0015]); FF.mesh(quadsGeo(hp, 0.001), gold, 0, 0, 0, bme);
    FF.box(0.0030, 0.0030, 0.0010, sm("bmecan", { color: 0xc9cdd0, roughness: 0.25, metalness: 0.9 }), bx - 0.0020, by - 0.0010, bt + 0.0005, bme);
    FF.box(0.0042, 0.0030, 0.0011, sm("chip", { color: 0x3a3d41, roughness: 0.5 }), bx + 0.0005, by - 0.0056, bt + 0.00055, bme);
    FF.box(0.0020, 0.0028, 0.0010, sm("chip", { color: 0x3a3d41, roughness: 0.5 }), bx + 0.0052, by - 0.0006, bt + 0.0005, bme);
    FF.box(0.0012, 0.0020, 0.0008, sm("smd", { color: 0xb08a5a, roughness: 0.6 }), bx - 0.0058, by - 0.0048, bt + 0.0004, bme); FF.box(0.0012, 0.0020, 0.0008, sm("smd", { color: 0xb08a5a, roughness: 0.6 }), bx + 0.0040, by + 0.0030, bt + 0.0004, bme);
    for (const hx of [-0.0092, 0.0092]) { cylZ(0.0019, 0.0002, gold, bx + hx, by - 0.0066, bt, bme, 12); cylZ(0.0011, 0.0003, sm("hole", { color: 0x2a1512, roughness: 1 }), bx + hx, by - 0.0066, bt + 0.0001, bme, 8); }
    const star = []; for (let i = 0; i < 5; i++) { const a = PI / 2 + i * 2 * PI / 5; star.push([bx - 0.0088 + Math.cos(a) * 0.0007, by + 0.0006 + Math.sin(a) * 0.0007, bt + 0.00006, 0.0009, 0.0009]); } star.push([bx - 0.0088, by + 0.0006, bt + 0.00006, 0.0011, 0.0011]);
    for (let i = 0; i < 3; i++) star.push([bx + 0.0085, by - 0.0030 + i * 0.0024, bt + 0.00006, 0.0022, 0.0006]);
    star.push([bx - 0.0040, by + 0.0040, bt + 0.00006, 0.0050, 0.0006]); star.push([bx - 0.0046, by + 0.0028, bt + 0.00006, 0.0038, 0.0005]);
    FF.mesh(quadsGeo(star, 0.001), silk, 0, 0, 0, bme);

    /* two TO-220 regulators with clip-on finned heat sinks */
    heatSink(reg, -0.0255, -0.0290, TOP, PI / 2, 0x8b8f92);
    heatSink(reg, 0.0105, -0.0300, TOP + 0.0006, PI / 2 + 0.5, 0x17181a);
    return { carrier: carrier, k30: k30, bme: bme, reg: reg };
  }

  /* ---------- mesh sock ---------- */
  function sockGeo(film) {
    const zc = 0.004, rs = [[0.1500, 0.004, 0.003, 2.6, 0], [0.1485, 0.022, 0.012, 2.8, 0], [0.1440, 0.0325, 0.0195, 3.2, 0.01], [0.1320, 0.0345, 0.0215, 3.4, 0.012], [0.1100, 0.0345, 0.0220, 3.4, 0.015], [0.0850, 0.0345, 0.0220, 3.4, 0.02],
      [0.0640, 0.0335, 0.0215, 3.2, 0.03], [0.0500, 0.0290, 0.0195, 2.8, 0.06], [0.0400, 0.0215, 0.0160, 2.4, 0.10], [0.0320, 0.0135, 0.0115, 2.1, 0.16], [0.0265, 0.0078, 0.0074, 2, 0.14], [0.0235, 0.0062, 0.0062, 2, 0.05], [0.0205, 0.0064, 0.0064, 2, 0.06],
      [0.0165, 0.0095, 0.0085, 2, 0.20], [0.0105, 0.0150, 0.0118, 2, 0.26], [0.0050, 0.0200, 0.0140, 2, 0.30], [0.0012, 0.0235, 0.0152, 2, 0.32]];
    if (film) { rs.push([-0.012, 0.0250, 0.0120, 2, 0.34]); rs.push([-0.034, 0.0265, 0.0090, 2, 0.36]); rs.push([-0.058, 0.0240, 0.0060, 2, 0.4]); rs.push([-0.078, 0.0200, 0.0030, 2, 0.45]); }
    const N = 36, pos = [], idx = [];
    rs.forEach(function (s, ri) { for (let j = 0; j < N; j++) { const ph = j / N * 2 * PI, c = Math.cos(ph), sn = Math.sin(ph), e = 2 / s[3], w = 1 + s[4] * 0.55 * Math.sin(5 * ph + ri * 0.9) + s[4] * 0.2 * Math.sin(9 * ph + ri * 0.5);
        pos.push(s[1] * Math.sign(c) * Math.pow(Math.abs(c), e) * w + (ri > 16 ? 0.004 * Math.sin(ri * 1.1) : 0), s[0], zc + s[2] * Math.sign(sn) * Math.pow(Math.abs(sn), e) * w + (ri > 16 ? 0.004 * (ri - 16) : 0)); } });
    for (let r = 0; r < rs.length - 1; r++) for (let j = 0; j < N; j++) { const a = r * N + j, b = r * N + (j + 1) % N, c = (r + 1) * N + (j + 1) % N, d = (r + 1) * N + j; idx.push(a, b, c, a, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  /* ---------- hive ---------- */
  function buildHive(opts) {
    opts = opts || {};
    const full = opts.lod === "full", lod = full ? "full" : "site", stake = opts.mode === "stake";
    const n = Math.max(5, Math.min(7, Math.round(opts.louvres === undefined ? 6 : opts.louvres)));
    const cordLen = opts.cord === undefined ? 1.9 : Math.max(0.2, opts.cord), sh = stake ? (opts.stakeHeight === undefined ? 0.3 : opts.stakeHeight) : 0, film = !!opts.film, loop = opts.loop === undefined ? 0.12 : opts.loop;
    const capY = n * PITCH + CAP_LIFT, capTop = capY + CAP_H, glandBand = n >= 7 ? 2 : 0, gy = glandBand * PITCH + GLAND_Y;
    const g = new T.Group(), white = mat("whitePlastic"), cableM = sm("cable", { color: 0xb4b8b9, roughness: 0.55 }), tieM = mat("blackPlastic"), cordPlain = sm("cordPlain", { color: 0xc23a5a, roughness: 0.9 });
    const lift = function () { const h = new T.Group(); h.position.y = sh; return h; };   // every piece is built in the shield's frame, then raised to the stake height
    const E = 0.044;                                                                      // exploded spacing per louvre
    const offBand = function (j) { return j * E; }, capOff = n * E + 0.03, cordOff = capOff + 0.075;

    /* cable route. Leaves the gland on the left face, then either loops below and rises beside the cord, or drops to the ground. */
    const gx = GLAND_X - 0.0205; let cablePts, cableTop = null;
    if (!stake) {
      cablePts = [[gx + 0.002, gy, GLAND_Z], [gx - 0.014, gy - 0.001, GLAND_Z], [gx - 0.030, gy - 0.014, GLAND_Z - 0.001], [-0.130, gy - 0.060, 0.022], [-0.126, -loop + 0.055, 0.002], [-0.108, -loop + 0.008, -0.036], [-0.088, -loop + 0.012, -0.074],
        [-0.072, -loop + 0.07, -0.094], [-0.064, 0.060, -0.098], [-0.056, capY - 0.02, -0.094], [-0.044, capTop + 0.035, -0.074], [-0.027, capTop + 0.100, -0.036], [-0.0135, capTop + 0.160, -0.0105], [-0.0115, capTop + 0.205, -0.0062]];
      cableTop = [-0.0115, capTop + Math.max(cordLen, 0.24), -0.0062];
      if (cordLen < 0.24) cablePts.length = 12;
    } else {
      const y0 = gy;   // relative to the shield; ground is at -sh
      cablePts = [[gx + 0.002, y0, GLAND_Z], [gx - 0.014, y0 - 0.001, GLAND_Z], [gx - 0.034, y0 - 0.016, GLAND_Z + 0.002], [-0.150, y0 - 0.075, 0.040], [-0.185, (y0 - sh) * 0.5 - 0.02, 0.052], [-0.215, -sh + 0.035, 0.055], [-0.262, -sh + 0.008, 0.048], [-0.340, -sh + 0.0045, 0.022], [-0.420, -sh + 0.0045, -0.012], [-0.470, -sh + 0.0045, -0.030]];
    }

    if (!full) {
      /* ----- site version: one or two baked meshes ----- */
      const tmp = new T.Group(), s = lift(); tmp.add(s); const painted = [];
      for (let j = 0; j < n; j++) buildPlate(s, j * PITCH, lod, { top: j === n - 1 }, painted, sh);
      buildCap(s, capY, lod, painted, sh);
      sweepInto(painted, [[-A, 0.0015, 0], [-0.016, 0.0015, 0], [-0.016, capY + 0.002, 0]], A, R, 2, false, sh, 0, 0x4c4f50);
      sweepInto(painted, [[-A, 0.0007, 0, undefined, 0.8], [-0.004, 0.0007, 0, undefined, 0.8]], A, R, 3, false, sh, 0, SHELL);
      buildGland(s, gy, lod);
      FF.mesh(tubeGeo([[GLAND_X - 0.004, gy, GLAND_Z]].concat(cablePts), CABLE_R, stake ? 18 : 30, 5), cableM, 0, 0, 0, s);
      if (cableTop && cordLen >= 0.24) FF.mesh(straightTube(cablePts[cablePts.length - 1], cableTop, CABLE_R, 5), cableM, 0, 0, 0, s);
      if (film) { const f = FF.mesh(new T.PlaneGeometry(0.05, 0.085, 1, 2), sm("sockSite", { color: 0x1b1d1f, roughness: 0.9, side: T.DoubleSide }), 0.004, -0.040, 0.008, s); f.rotation.y = 0.5; }
      const paint = function (geo, len) { const pg = paintTube(geo, len, cordColor); pg.translate(0, sh, 0); painted.push(pg); };
      if (!stake) {
        const top = capTop + cordLen, segs = Math.min(64, Math.max(4, Math.ceil(cordLen / 0.03)));
        paint(straightTube([0, capTop + 0.03, 0], [0, top, 0], CORD_R, 5, 0, segs), cordLen);
        paint(tubeGeo([[0, capTop + 0.034, 0.004], [0, capTop + 0.017, 0.0098], [0, capTop + 0.0076, 0], [0, capTop + 0.017, -0.0098], [0, capTop + 0.034, -0.004]], CORD_R, 6, 5), 0.07);
        const k = FF.mesh(new T.IcosahedronGeometry(0.0145, 0), cordPlain, 0.001, capTop + 0.043, 0.002, s); k.scale.set(1.15, 0.8, 1.05);
      } else siteStakeCord(s, capTop, paint, cordPlain, tieM);
      const baked = bakePlus(tmp, painted); g.add(baked);
      return FF.shadow(g);
    }

    /* ----- full version: one Object3D per real component ----- */
    function add(tmp, meta, painted) { const b = bakePlus(tmp, painted); g.add(b); meta.node = b; FF.component(g, meta); return b; }
    const BY = 0.097, BZ = -0.0085;   // sensor board centre inside the shield
    const parts = buildBoard(), sockOff = -0.215, boardOff = -0.405;
    function boardComp(grp, meta) { const tmp = new T.Group(), s = lift(), h = new T.Group(); h.position.set(0, BY, BZ); tmp.add(s); s.add(h); h.add(grp); return add(tmp, meta); }
    boardComp(parts.carrier, { id: "board", name: "Sensor carrier board", desc: "Red solderable breadboard that carries the sensors, two screw terminals for the screened cable and the jumper wiring between them.", explode: [0, boardOff, 0], step: 1 });
    boardComp(parts.k30, { id: "k30", name: "SenseAir K-30 CO2 sensor", desc: "Infrared CO2 sensor: air diffuses through the pale membrane into the chromed optical cell. The controller reads it every 5 s to decide when to pulse the valve.", explode: [0, boardOff, 0.075], step: 2 });
    boardComp(parts.bme, { id: "bme680", name: "BME680 breakout (Adafruit 3660)", desc: "Measures temperature, relative humidity and pressure inside the shield. Its temperature is an enclosure temperature, warmer than the air; the two regulators beside it are the likely source of the heat.", explode: [-0.035, boardOff, 0.04], step: 3 });
    boardComp(parts.reg, { id: "regulator", name: "Voltage regulators", desc: "Two TO-220 regulators with clip-on heat sinks drop the supply from the controller to the voltages the sensors need.", explode: [0, boardOff - 0.035, 0.045], step: 4 });

    { const tmp = new T.Group(), s = lift(); tmp.add(s);
      const sockM = sm("sock", { color: 0x1d1f21, roughness: 0.95, side: T.DoubleSide });
      const sk = FF.mesh(sockGeo(film), sockM, 0, 0, 0, s); sk.userData.keep = true;
      tieBand(s, 0, 0.0222, 0.004, 0.0068, sm("sockTie", { color: 0x6f7568, roughness: 0.6 }), [0, 2.2, 0]);
      add(tmp, { id: "sock", name: "Mesh sock", desc: "Black insect-mesh bag around the sensor board, closed at the neck with a cable tie. Keeps spiders and debris out while air passes freely." + (film ? " Its loose tail hangs below the shield." : ""), explode: [0, sockOff, 0], step: 5 }); }

    { const tmp = new T.Group(), s = lift(), pt = []; tmp.add(s); buildPlate(s, 0, lod, { legs: false, slots: true }, pt, sh);
      add(tmp, { id: "base", name: "Base louvre", desc: "Lowest plate of the AcuRite shield. Open underneath so the sensor sock can be pushed up into the stack.", explode: [0, 0, 0], step: 6 }, pt); }
    for (let j = 1; j < n; j++) { const tmp = new T.Group(), s = lift(), pt = []; tmp.add(s); buildPlate(s, j * PITCH, lod, { tab: j === n - 1, top: j === n - 1 }, pt, sh);
      add(tmp, { id: "louvre" + j, name: "Louvre plate " + j, desc: "Sloped plate that shades the sensors from sun and rain while the gaps let air through.", explode: [0, offBand(j), 0], step: 6 + j }, pt); }
    { const tmp = new T.Group(), s = lift(), pt = []; tmp.add(s); buildCap(s, capY, lod, pt, sh);
      add(tmp, { id: "cap", name: "Cap with hanging ring", desc: "Pyramid cap embossed ACURITE with a moulded ring for the cord.", explode: [0, capOff, 0], step: 6 + n }, pt); }

    { const tmp = new T.Group(), s = lift(); tmp.add(s); buildGland(s, gy, lod);
      FF.mesh(tubeGeo([[GLAND_X + 0.022, gy, GLAND_Z - 0.004], [GLAND_X + 0.010, gy, GLAND_Z], [GLAND_X - 0.006, gy, GLAND_Z]].concat(cablePts), CABLE_R, stake ? 90 : 150, 8), cableM, 0, 0, 0, s);
      if (cableTop && cordLen >= 0.24) { FF.mesh(straightTube(cablePts[cablePts.length - 1], cableTop, CABLE_R, 8), cableM, 0, 0, 0, s);
        for (let y = capTop + 0.30; y < capTop + cordLen - 0.1; y += 0.42) tieBand(s, -0.0058, y, -0.0031, 0.0088, tieM, [0, 0.9, 0]); }
      add(tmp, { id: "cable", name: "Screened cable and gland", desc: "Grey Belden screened cable carrying power and the sensor signals back to the controller. It enters the shield through a white nylon gland fitted to a lower louvre.", explode: [-0.10, offBand(glandBand), 0], step: 7 + n }); }

    { const tmp = new T.Group(), s = lift(); tmp.add(s); const braid = sm("braid", { map: getBraid(), roughness: 0.92 }), UL = 0.048;
      if (!stake) {
        const kp = hangKnotPts(capTop), geos = [tubeGeo(kp, CORD_R, 190, 8, UL), straightTube([0, capTop + 0.110, 0], [0, capTop + cordLen, 0], CORD_R, 8, UL)];
        FF.mesh(BGU.mergeBufferGeometries(geos, false), braid, 0, 0, 0, s);
        const e = kp[kp.length - 1], q = kp[kp.length - 2]; fray(s, e, unit(e, q), 5);
      } else fullStakeCord(s, capTop, braid, UL, tieM);
      add(tmp, { id: "cord", name: "Hanging cord and knot", desc: stake ? "Pink braided cord with black flecks, tied round the stake and through the cap ring." : "Pink braided cord with black flecks. It runs up to the chamber roof; a bulky knot with a frayed tail holds the shield at sensor height.", explode: [0, cordOff, 0], step: 8 + n }); }

    if (stake) { const tmp = new T.Group(); buildStake(tmp, sh, capTop, true);
      add(tmp, { id: "stake", name: "Steel stake", desc: "Short galvanised stake pushed into the bed. The shield hangs from its flattened top so the sensors sit at seedling height.", explode: [0, 0, -0.10], step: 9 + n }); }
    return FF.shadow(g);
  }

  /* ---------- stake mode ---------- */
  const STAKE_Z = -0.089, STAKE_W = 0.020;
  function stakeTop(sh, capTop) { return sh + capTop + 0.165; }
  function buildStake(parent, sh, capTop, full) {
    const galv = mat("galv"), top = stakeTop(sh, capTop);
    FF.box(STAKE_W, top - 0.03, STAKE_W, galv, 0, (top - 0.03) / 2, STAKE_Z, parent);
    const fl = FF.box(STAKE_W + 0.004, 0.032, 0.006, galv, 0, top - 0.015, STAKE_Z + 0.0015, parent); fl.rotation.x = 0.22;        // flattened, slightly hooked top
    if (full) { const h = cylZ(0.0035, 0.0064, sm("stakeHole", { color: 0x3b4042, roughness: 0.8 }), 0, top - 0.013, STAKE_Z + 0.0018, parent, 10); h.rotation.x = PI / 2 + 0.22;
      FF.box(STAKE_W + 0.0005, 0.004, STAKE_W + 0.0005, mat("galvDark"), 0, top - 0.031, STAKE_Z, parent);
      const tip = FF.mesh(new T.ConeGeometry(STAKE_W * 0.7, 0.06, 4), galv, 0, -0.03, STAKE_Z, parent); tip.rotation.set(PI, PI / 4, 0); }
  }
  function stakeCordPts(capTop, sh) {
    const c = capTop, ys = stakeTop(sh, capTop) - sh - 0.052, kz = STAKE_Z + 0.022;
    return { ys: ys, kz: kz,
      loop: [[0.004, ys - 0.012, kz], [0.0045, ys - 0.045, kz + 0.012], [0.004, c + 0.052, -0.030], [0.003, c + 0.030, -0.017], [0.0015, c + 0.0125, -0.0105], [0, c + 0.0076, 0], [0, c + 0.0160, 0.0096], [-0.001, c + 0.0245, 0.003], [-0.003, c + 0.0300, -0.012], [-0.0045, c + 0.052, -0.027], [-0.005, ys - 0.045, kz + 0.008], [-0.004, ys - 0.012, kz - 0.002]] };
  }
  function ringAround(y, z0, half, r, tiltX) { const pts = [], k = half + r; for (let i = 0; i <= 16; i++) { const a = i / 16 * 2 * PI, c = Math.cos(a), s = Math.sin(a), e = 0.45; pts.push([k * Math.sign(c) * Math.pow(Math.abs(c), e), y + (tiltX || 0) * Math.sin(a) * k, z0 + k * Math.sign(s) * Math.pow(Math.abs(s), e)]); } return pts; }
  function siteStakeCord(s, capTop, paint, cordPlain, tieM) {
    const sp = stakeCordPts(capTop, 0); paint(tubeGeo(sp.loop, CORD_R * 0.95, 16, 5), 0.4); paint(tubeGeo(ringAround(sp.ys, STAKE_Z, STAKE_W / 2, CORD_R, 0.12), CORD_R, 12, 5), 0.12);
    const k = FF.mesh(new T.IcosahedronGeometry(0.014, 0), cordPlain, 0, sp.ys - 0.012, sp.kz + 0.002, s); k.scale.set(1.2, 1, 0.9);
    const k2 = FF.mesh(new T.IcosahedronGeometry(0.012, 0), cordPlain, 0, capTop + 0.046, -0.026, s); k2.scale.set(1.1, 1, 0.9);
    FF.box(STAKE_W + 0.004, 0.005, STAKE_W + 0.004, tieM, 0, sp.ys - 0.014, STAKE_Z, s);
  }
  function fullStakeCord(s, capTop, braid, UL, tieM) {
    const sp = stakeCordPts(capTop, 0), geos = [tubeGeo(sp.loop, CORD_R * 0.95, 150, 8, UL)];
    geos.push(tubeGeo(ringAround(sp.ys, STAKE_Z, STAKE_W / 2, CORD_R, 0.12), CORD_R, 60, 8, UL));
    geos.push(tubeGeo(ringAround(sp.ys + 0.0095, STAKE_Z, STAKE_W / 2, CORD_R, -0.08), CORD_R, 60, 8, UL));
    /* knot at the stake: a short coil round the two strands, tail hanging */
    const k1 = []; for (let i = 0; i <= 12; i++) { const f = i / 12, ph = f * 1.6 * 2 * PI; k1.push([0.0095 * Math.cos(ph), sp.ys - 0.010 - f * 0.016, sp.kz + 0.003 + 0.0095 * Math.sin(ph)]); }
    const e1 = k1[k1.length - 1]; k1.push([e1[0] + 0.012, e1[1] - 0.010, e1[2] + 0.006]); k1.push([e1[0] + 0.016, e1[1] - 0.034, e1[2] + 0.010]); k1.push([e1[0] + 0.012, e1[1] - 0.058, e1[2] + 0.012]);
    geos.push(tubeGeo(k1, CORD_R, 80, 8, UL));
    /* knot above the ring */
    const k2 = []; for (let i = 0; i <= 10; i++) { const f = i / 10, ph = 1 + f * 1.4 * 2 * PI; k2.push([0.0098 * Math.cos(ph), capTop + 0.040 + f * 0.014, -0.0225 + 0.0098 * Math.sin(ph)]); }
    const e2 = k2[k2.length - 1]; k2.push([e2[0] - 0.012, e2[1] + 0.002, e2[2] + 0.008]); k2.push([e2[0] - 0.028, e2[1] - 0.006, e2[2] + 0.014]);
    geos.push(tubeGeo(k2, CORD_R, 70, 8, UL));
    FF.mesh(BGU.mergeBufferGeometries(geos, false), braid, 0, 0, 0, s);
    const ea = k1[k1.length - 1], eb = k1[k1.length - 2]; fray(s, ea, unit(ea, eb), 9);
    tieBand(s, 0, sp.ys - 0.0135, STAKE_Z, STAKE_W * 0.72, tieM, [0, 0.6, 0]);
  }
  function buildHiveAll(opts) {
    const g = buildHive(opts); opts = opts || {};
    if (opts.mode === "stake" && opts.lod !== "full") { /* the stake joins the same bake in the site version */ }
    return g;
  }

  FF.register("hive", {
    info: { title: "Sensor shield (\"hive\")", blurb: "AcuRite louvred radiation shield holding a SenseAir K-30 CO2 sensor and a BME680 in a black mesh sock. Hangs on a pink braided cord in each chamber; at the open plot it hangs from a short steel stake.", dims: [0.15, 0.22, 0.15] },
    build: function (opts) {
      opts = opts || {};
      if (opts.mode === "stake" && opts.lod !== "full") {
        /* site + stake: build shield and stake, bake together (matte + metal = two meshes) */
        const g = buildHive(opts), n = Math.max(5, Math.min(7, Math.round(opts.louvres === undefined ? 6 : opts.louvres))), sh = opts.stakeHeight === undefined ? 0.3 : opts.stakeHeight;
        const tmp = new T.Group(); buildStake(tmp, sh, n * PITCH + CAP_LIFT + CAP_H, false); const b = FF.bake(tmp); while (b.children.length) g.add(b.children[0]);
        return FF.shadow(g);
      }
      return buildHive(opts);
    }
  });

  /* =====================================================================================================================
     soil loggers
     ===================================================================================================================== */
  function getPendantTex() {
    if (pendantTex) return pendantTex;
    pendantTex = FF.canvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#3d5a52"; ctx.fillRect(0, 0, w, h);
      ctx.beginPath(); ctx.arc(128, 128, 122, 0, 2 * PI); ctx.fillStyle = "#14a257"; ctx.fill();
      ctx.fillStyle = "#e9efe9"; ctx.fillRect(52, 84, 42, 42);
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "bold 21px Arial, Helvetica, sans-serif"; ctx.fillText("HOBO", 132, 82);
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(176, 110, 10, 0, 2 * PI); ctx.stroke(); ctx.beginPath(); ctx.arc(176, 110, 3.5, 0, 2 * PI); ctx.fill();
      ctx.font = "bold 47px Arial, Helvetica, sans-serif"; ctx.fillText("Pendant", 130, 156);
      ctx.font = "19px Arial, Helvetica, sans-serif"; ctx.fillText("MX Temp/Light", 130, 190);
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(84, 48); ctx.lineTo(91, 56); ctx.lineTo(102, 42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(160, 40); ctx.lineTo(172, 56); ctx.lineTo(148, 56); ctx.closePath(); ctx.stroke();
    });
    return pendantTex;
  }
  function getTmsTex() {
    if (tmsTex) return tmsTex;
    tmsTex = FF.canvasTex(256, 32, function (ctx, w, h) { ctx.clearRect(0, 0, w, h); ctx.fillStyle = "rgba(38,40,44,0.92)"; ctx.font = "bold 25px 'Courier New', monospace"; ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillText("TMS 96655203", w / 2, h / 2 + 1); });
    return tmsTex;
  }
  const TMS_X = -0.06, PIPE_X = 0.06, PIPE_R = 0.020, PIPE_H = 0.115, TMS_H = 0.155;
  function lathe(pts, seg, m, parent, x, y, z) { return FF.mesh(new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg), m, x || 0, y || 0, z || 0, parent); }
  function buildTms(parent, full, buried) {
    const white = mat("whitePlastic"), g = new T.Group(); g.position.x = TMS_X; parent.add(g); const seg = full ? 28 : 10;
    const rx = 0.0108, rz = 0.0084;
    /* stem: oval tube, cap on fins, castellated collar at the soil, a line of green circuit board showing at the ground */
    const stem = FF.cyl(1, 0.118, white, 0, 0.016 + 0.059, 0, g, full ? 20 : 8); stem.scale.set(rx, 1, rz);
    const gb = FF.cyl(1, 0.0055, mat("green"), 0, 0.00275, 0, g, full ? 16 : 6); gb.scale.set(rx * 0.92, 1, rz * 0.55);
    FF.cyl(0.0185, 0.012, white, 0, 0.011, 0, g, full ? 20 : 8, 0.0172);
    const nt = full ? 10 : 0; for (let i = 0; i < nt; i++) { const a = i / nt * 2 * PI, b = FF.box(0.0062, 0.0055, 0.0030, white, Math.cos(a) * 0.0160, 0.0195, Math.sin(a) * 0.0160, g); b.rotation.y = -a + PI / 2; }
    if (full) FF.cyl(0.0150, 0.0035, white, 0, 0.0185, 0, g, 16, 0.0125);
    const nf = full ? 10 : 5; for (let i = 0; i < nf; i++) { const a = i / nf * 2 * PI + 0.3, b = FF.box(0.0085, 0.026, 0.0022, white, Math.cos(a) * 0.0152, 0.121, Math.sin(a) * 0.0152, g); b.rotation.y = -a; }
    lathe([[0.0125, 0.1325], [0.0345, 0.1325], [0.0362, 0.1338], [0.0362, 0.1362], [0.0125, 0.1362]], seg, white, g);
    lathe([[0.0385, 0.1395], [0.0388, 0.1418], [0.0372, 0.1448], [0.0300, 0.1492], [0.0180, 0.1528], [0.0070, 0.1546], [0.0001, TMS_H]], seg, white, g);
    lathe([[0.0001, 0.1400], [0.0385, 0.1395]], seg, white, g);
    if (full) { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, b = FF.box(0.0070, 0.0105, 0.0020, white, Math.cos(a) * 0.0385, 0.1378, Math.sin(a) * 0.0385, g); b.rotation.y = -a + PI / 2; }
      FF.sphere(0.0013, white, 0, TMS_H - 0.0003, 0, g, 8);
      const lab = new T.Mesh(new T.PlaneGeometry(0.042, 0.042 * 32 / 256), sm("tmsText", { map: getTmsTex(), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); lab.position.set(0, 0.098, rz + 0.0003); lab.rotation.z = PI / 2; g.add(lab);
      if (buried) { const pcb = sm("tmsPcb", { color: 0x2f8a4f, roughness: 0.5 }); FF.box(0.0135, 0.104, 0.0018, pcb, 0, -0.052, 0, g); const tip = FF.box(0.0096, 0.0096, 0.0018, pcb, 0, -0.104, 0, g); tip.rotation.z = PI / 4;
        const tr = sm("gold", { color: 0xcfa646, roughness: 0.35, metalness: 0.9 }); for (const sx of [-1, 1]) FF.box(0.0012, 0.092, 0.0019, tr, sx * 0.0042, -0.054, 0, g);
        FF.box(0.006, 0.004, 0.0030, sm("chip", { color: 0x3a3d41, roughness: 0.5 }), 0, -0.098, 0, g); }
    }
    return g;
  }
  function buildPipe(parent, full, buried) {
    const pvc = sm("pvc", { color: 0xecebe4, roughness: 0.7 }), g = new T.Group(); g.position.x = PIPE_X; parent.add(g); const seg = full ? 28 : 10, y0 = full && buried ? -0.10 : 0;
    lathe([[PIPE_R - 0.0022, y0], [PIPE_R, y0], [PIPE_R, PIPE_H], [PIPE_R - 0.0022, PIPE_H], [PIPE_R - 0.0022, full ? y0 : PIPE_H - 0.03]], seg, pvc, g);
    if (!full) FF.cyl(PIPE_R - 0.002, 0.001, sm("pipeDark", { color: 0x5b5d5a, roughness: 1 }), 0, PIPE_H - 0.03, 0, g, seg);
    return g;
  }
  const PEND_TILT = 0.30;
  function pendFrame(parent) { const g = new T.Group(); g.position.set(PIPE_X, PIPE_H + 0.0035, 0.002); g.rotation.x = PEND_TILT; parent.add(g); return g; }
  function buildBoot(parent, full) {
    const m = sm("boot", { color: 0xe4e3dc, roughness: 0.7 }), f = pendFrame(parent), seg = full ? 24 : 10;
    lathe([[0.0001, 0], [0.0205, 0], [0.0212, 0.0015], [0.0206, 0.0100], [0.0180, 0.0100], [0.0178, 0.0030], [0.0001, 0.0030]], seg, m, f);
    const g = new T.Group(); g.position.set(PIPE_X, 0, 0); parent.add(g);
    for (const sx of [-1, 1]) { const w = FF.box(0.0030, 0.040, 0.0170, m, sx * (PIPE_R + 0.0016), PIPE_H - 0.014, 0.001, g); w.rotation.z = sx * 0.03;
      if (full) { const top = FF.box(0.0030, 0.012, 0.0200, m, sx * (PIPE_R + 0.0008), PIPE_H + 0.0075, 0.002, g); top.rotation.z = sx * 0.12;
        for (const yy of [-0.012, -0.026]) FF.box(0.0034, 0.0050, 0.0032, sm("pipeDark", { color: 0x5b5d5a, roughness: 1 }), sx * (PIPE_R + 0.0017), PIPE_H + yy, 0.0052, g); } }
    if (full) { const tg = FF.box(0.0170, 0.0100, 0.0030, sm("bootStrap", { color: 0xcfd0cb, roughness: 0.5 }), 0, PIPE_H - 0.0040, PIPE_R + 0.0025, g); tg.rotation.x = 0.12;
      for (let i = -1; i <= 1; i++) FF.box(0.0030, 0.0020, 0.0032, sm("pipeDark", { color: 0x5b5d5a, roughness: 1 }), i * 0.0045, PIPE_H - 0.0040, PIPE_R + 0.0027, g); }
    return f;
  }
  function buildPendant(parent, full) {
    const f = pendFrame(parent), seg = full ? 28 : 10, body = sm("pendBody", { color: 0x4f6660, roughness: 0.35 });
    FF.cyl(0.0168, 0.0200, body, 0, 0.0130, 0, f, seg);
    if (full) { FF.cyl(0.0171, 0.0030, sm("pendCap", { color: 0x8fa39d, roughness: 0.3 }), 0, 0.0215, 0, f, seg); FF.cyl(0.0171, 0.0022, sm("pendCap", { color: 0x8fa39d, roughness: 0.3 }), 0, 0.0052, 0, f, seg);
      const top = new T.Mesh(new T.CircleGeometry(0.0160, 32), sm("pendLabel", { map: getPendantTex(), roughness: 0.5 })); top.rotation.x = -PI / 2; top.position.y = 0.02305; f.add(top);
      FF.mesh(quadsGeo([[0.0040, 0.0120, 0.01685, 0.0100, 0.0050]], 0.001), sm("label", { color: 0xf4f3ee, roughness: 0.8 }), 0, 0, 0, f);
    } else FF.cyl(0.0160, 0.0012, mat("green"), 0, 0.0232, 0, f, seg);
    return f;
  }
  function buildTies(parent, full) {
    const m = mat("blackPlastic"), g = new T.Group(); g.position.x = PIPE_X; parent.add(g);
    for (const yy of full ? [-0.012, -0.026] : [-0.019]) {
      if (full) tieBand(g, 0, PIPE_H + yy, 0, PIPE_R + 0.0036, m, [0, yy < -0.02 ? 2.3 : 2.0, 0]);
      else FF.cyl(PIPE_R + 0.0038, 0.0045, m, 0, PIPE_H + yy, 0, g, 10);
    }
    return g;
  }
  FF.register("soilloggers", {
    info: { title: "Soil loggers", blurb: "The pair in every bed: a TOMST TMS-4 soil moisture and temperature logger with its white mushroom shield, and a HOBO Pendant MX temperature and light logger strapped to a short PVC pipe.", dims: [0.2, 0.155, 0.08] },
    build: function (opts) {
      opts = opts || {}; const full = opts.lod === "full", buried = full && opts.buried !== false, g = new T.Group();
      if (!full) { const tmp = new T.Group(); buildTms(tmp, false); buildPipe(tmp, false); buildBoot(tmp, false); buildPendant(tmp, false); buildTies(tmp, false); g.add(FF.bake(tmp)); return FF.shadow(g); }
      function add(fn, meta) { const tmp = new T.Group(); fn(tmp); const b = FF.bake(tmp); g.add(b); meta.node = b; FF.component(g, meta); }
      add(function (t) { buildTms(t, true, buried); }, { id: "tms4", name: "TOMST TMS-4 logger", desc: "Logs soil moisture and temperature at three heights (in the soil, at the surface and in the air under its white shield)." + (buried ? " The green probe below the collar is the part that sits in the soil." : ""), explode: [-0.05, 0, 0], step: 1 });
      add(function (t) { buildPipe(t, true, buried); }, { id: "pipe", name: "PVC pipe stand", desc: "40 mm white PVC pipe pushed into the bed to hold the light logger clear of the soil.", explode: [0, 0, 0], step: 2 });
      add(function (t) { buildTies(t, true); }, { id: "ties", name: "Cable ties", desc: "Black cable ties through the slots of the mounting boot hold it to the pipe.", explode: [0, 0.055, 0], step: 4 });
      add(function (t) { buildBoot(t, true); }, { id: "boot", name: "Pendant mounting boot", desc: "Moulded holder that the Pendant snaps into, strapped to the top of the pipe.", explode: [0, 0.105, 0], step: 3 });
      add(function (t) { buildPendant(t, true); }, { id: "pendant", name: "HOBO Pendant MX Temp/Light", desc: "Bluetooth logger recording temperature and light level at seedling height, facing the sky.", explode: [0, 0.165, 0.012], step: 5 });
      return FF.shadow(g);
    }
  });
})();
