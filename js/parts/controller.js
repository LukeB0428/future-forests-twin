/* Future Forests twin: the CO2 controller ("controller") and the cable-tray post it hangs on ("traypost").
   controller: origin at the centre of the enclosure's BACK face, lid facing +z.  traypost: origin on the ground at the tray centre line, mounting face +z.
   All internal layout numbers are millimetres on the back-plate (x right, y up, z out of the back face), taken from DSC04356-04365 and the phone close-ups. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, mm = 0.001, PI = Math.PI;

  /* ------------------------------------------------------------------ helpers */
  const MET = { metalness: 0.85, roughness: 0.3 };
  function C(hex, o) { return FF.stdMat("ctl:" + hex.toString(16) + (o ? ":" + JSON.stringify(o) : ""), Object.assign({ color: hex }, o || {})); }
  function mat(m) { return typeof m === "number" ? C(m) : m; }
  const K = {
    box: 0xbdbfbb, lever: 0x9a9ea0, plate: 0xdfdfd9, slot: 0xc3c5c0, gasket: 0x2c3134, nylon: 0xecece6, teal: 0x0d7c84, lcdPcb: 0x186339, bezel: 0x131417, bezel2: 0x2b2d31,
    strip: 0xd8cd98, hole: 0x857c55, term: 0x3dac59, hdr: 0x17181a, pin: 0x3a3d41, chip: 0x1b1c1f, wago: 0xf0781c, wagoBody: 0xd9dddc, capY: 0xf3c71a, card: 0x1a1b1e,
    foam: 0x222426, gland: 0xaeb2b2, bore: 0x3a3d3f, conduit: 0xf2f2ed, belden: 0x9da1a2, sachet: 0xf2f2ee, black: 0x151617, smd: 0xd9d6c8, res: 0xd6b587,
    red: 0xc4372b, yel: 0xe6c628, grn: 0x2f9a57, blu: 0x3b78d8, pur: 0x7b4bb8, wht: 0xeeeeea, org: 0xf07a1e, brn: 0x7a5236, gry: 0x9a9ea0, pnk: 0xd9719a, lblue: 0x8fb7e8, turq: 0x58cdbf, tan: 0xd8a868
  };
  const SIL = function () { return C(0xcfd3d5, MET); }, NI = function () { return C(0xc6cacc, MET); }, GOLD = function () { return C(0xc8a13a, MET); }, ZINC = function () { return C(0xb9c0c4, MET); };

  function B(p, w, h, d, m, x, y, z) { return FF.box(w * mm, h * mm, d * mm, mat(m), x * mm, y * mm, z * mm, p); }
  /* cylinder: axis "x" | "y" | "z"; all in mm */
  function CY(p, r, h, m, x, y, z, axis, seg, rTop) {
    const c = FF.cyl(r * mm, h * mm, mat(m), x * mm, y * mm, z * mm, p, seg || 12, rTop === undefined ? undefined : rTop * mm);
    if (axis === "x") c.rotation.z = -PI / 2; else if (axis === "z") c.rotation.x = PI / 2;
    return c;
  }
  function toM(pts) { return pts.map(function (q) { return [q[0] * mm, q[1] * mm, q[2] * mm]; }); }
  /* wire through points given in mm */
  function WR(p, pts, m, r, o) { o = o || {}; return FF.tube(toM(pts), r * mm, mat(m), p, { radial: o.radial || 5, seg: o.seg || Math.max(6, (pts.length - 1) * (o.per || 5)), tension: o.tension === undefined ? 0.5 : o.tension, curve: o.curve }); }
  function curveOf(ptsM) { return new T.CatmullRomCurve3(ptsM.map(function (q) { return new T.Vector3(q[0], q[1], q[2]); }), false, "catmullrom", 0.5); }
  /* strands twisted round a path (mm) */
  function twisted(p, pts, colors, r, o) {
    o = o || {}; const curve = curveOf(toM(pts)), L = curve.getLength(), pitch = (o.pitch || 13) * mm, n = Math.max(6, Math.round(L / pitch * (o.perTurn || 6))), off = (o.off || 1.15) * mm;
    const ref = new T.Vector3(0, 0, 1), nn = new T.Vector3(), bb = new T.Vector3();
    colors.forEach(function (hex, k) {
      const v = [];
      for (let i = 0; i <= n; i++) { const u = i / n, pt = curve.getPointAt(u), tg = curve.getTangentAt(u); nn.crossVectors(tg, ref); if (nn.lengthSq() < 1e-6) nn.set(1, 0, 0); nn.normalize(); bb.crossVectors(tg, nn).normalize();
        const a = 2 * PI * (u * L / pitch) + k * 2 * PI / colors.length; v.push(pt.addScaledVector(nn, Math.cos(a) * off).addScaledVector(bb, Math.sin(a) * off)); }
      FF.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(v, false, "catmullrom", 0.5), n, r * mm, o.radial || 4, false), mat(hex), 0, 0, 0, p);
    });
  }
  /* corrugated conduit along points (mm) */
  function corrugated(p, pts, r, m, o) {
    o = o || {}; const curve = curveOf(toM(pts)), L = curve.getLength(), radial = o.radial || 8, n = Math.max(4, Math.round(L / ((o.pitch || 5) * mm)) * 2), g = new T.TubeGeometry(curve, n, r * mm, radial, false);
    const pos = g.attributes.position, nor = g.attributes.normal, ring = radial + 1, d = (o.depth || 1.1) * mm;
    for (let i = 0; i <= n; i++) { const s = (i % 2 ? -1 : 1) * d; for (let j = 0; j < ring; j++) { const k = i * ring + j; pos.setXYZ(k, pos.getX(k) + nor.getX(k) * s, pos.getY(k) + nor.getY(k) * s, pos.getZ(k) + nor.getZ(k) * s); } }
    g.computeVertexNormals(); return FF.mesh(g, mat(m), 0, 0, 0, p);
  }
  /* rounded rectangle shape (metres), centred */
  function rr(w, h, r) { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, PI / 2, PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, PI, 1.5 * PI, false); return s; }
  function ring(wo, ho, ro, wi, hi, ri) { const s = rr(wo, ho, ro); s.holes.push(rr(wi, hi, ri)); return s; }
  function slab(p, shape, depth, m, z, seg) { return FF.mesh(new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: seg || 4 }), mat(m), 0, 0, z, p); }
  /* many flat rectangles facing +z as one mesh: list of [cx, cy, w, h] in mm */
  function quads(p, list, z, m) {
    const n = list.length, pos = new Float32Array(n * 18), nor = new Float32Array(n * 18), uv = new Float32Array(n * 12), zz = z * mm;
    for (let i = 0; i < n; i++) { const q = list[i], x0 = (q[0] - q[2] / 2) * mm, x1 = (q[0] + q[2] / 2) * mm, y0 = (q[1] - q[3] / 2) * mm, y1 = (q[1] + q[3] / 2) * mm;
      pos.set([x0, y0, zz, x1, y0, zz, x1, y1, zz, x0, y0, zz, x1, y1, zz, x0, y1, zz], i * 18); for (let k = 0; k < 6; k++) nor[i * 18 + k * 3 + 2] = 1; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    return FF.mesh(g, mat(m), 0, 0, 0, p);
  }
  /* textured quad: size in mm, uv = [u0, v0, u1, v1] */
  function tquad(p, w, h, uv, m, x, y, z, rotZ) {
    const g = new T.PlaneGeometry(w * mm, h * mm), a = g.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
    const q = FF.mesh(g, m, x * mm, y * mm, z * mm, p); if (rotZ) q.rotation.z = rotZ; return q;
  }
  /* point every uv of a mesh at the middle of a glow patch, so an LED body can share the glow texture */
  function glowAll(mesh, patch, m) { const a = mesh.geometry.attributes.uv, u = (patch[0] + patch[2]) / 2, v = (patch[1] + patch[3]) / 2; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); mesh.material = m; return mesh; }
  /* bake a component: solid meshes merge into 1-2 vertex-coloured meshes; see-through, textured and glowing meshes merge per material. Keeps the group's transform. */
  function finish(g) {
    g.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(g.matrixWorld).invert(), by = new Map(), rm = [];
    g.traverse(function (m) {
      if (!m.isMesh || !m.material.userData.noBake) return;
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      const clean = new T.BufferGeometry(); ["position", "normal", "uv"].forEach(function (k) { clean.setAttribute(k, geo.attributes[k]); });
      if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(clean); rm.push(m);
    });
    rm.forEach(function (m) { m.parent.remove(m); });
    const out = FF.bake(g);
    by.forEach(function (list, m) { out.add(new T.Mesh(list.length > 1 ? T.BufferGeometryUtils.mergeBufferGeometries(list, false) : list[0], m)); });
    out.position.copy(g.position); out.quaternion.copy(g.quaternion); out.name = g.name; return out;
  }

  /* ------------------------------------------------------------------ textures */
  /* 5x7 character-LCD font (HD44780 style), ASCII 32..126, five column bytes per glyph, bit 0 = top row */
  const FONT = ("0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 14083E0814 08083E0808 0050300000 0808080808 0060600000 2010080402 " +
    "3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906 " +
    "324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E " +
    "7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 " +
    "0001020400 2054545478 7F48444438 3844444420 384444487F 3854545418 087E090102 0C5252523E 7F08040478 00447D4000 2040443D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 " +
    "7C14141408 081414187C 7C08040408 4854545420 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 0C5050503C 4464544C44 0008364100 00007F0000 0041360800 08082A1C08").split(" ");
  const GW = 512, GH = 256;
  const G_LCD = [0, 1 - 176 / GH, 1, 1], G_RED = [8 / GW, 1 - 248 / GH, 56 / GW, 1 - 200 / GH], G_VALVE = [136 / GW, 1 - 248 / GH, 184 / GW, 1 - 200 / GH], G_ON = [264 / GW, 1 - 248 / GH, 312 / GW, 1 - 200 / GH];
  /* glow canvas: the LCD in the top 512x176, three LED patches below (red power, green valve, green steady) */
  function drawGlow(ctx, lines, lcd, valveOn) {
    const blue = lcd !== "green";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, GW, GH);
    ctx.fillStyle = blue ? "#2a3ee6" : "#a8d936"; ctx.fillRect(0, 0, GW, 176);
    const cell = blue ? "#2232c6" : "#9ccd2e", on = blue ? "#dfe6ff" : "#1f3015";
    for (let r = 0; r < 4; r++) for (let c = 0; c < 20; c++) {
      const x0 = 17 + c * 24, y0 = 11 + r * 40; ctx.fillStyle = cell; ctx.fillRect(x0 - 1, y0 - 1, 21, 33);
      const code = ((lines[r] || "").charCodeAt(c) || 32) - 32, gl = FONT[code >= 0 && code < FONT.length ? code : 0]; ctx.fillStyle = on;
      for (let col = 0; col < 5; col++) { const bits = parseInt(gl.substr(col * 2, 2), 16); for (let row = 0; row < 8; row++) if (bits & (1 << row)) ctx.fillRect(x0 + col * 4, y0 + row * 4, 3.3, 3.3); }
    }
    ctx.fillStyle = "#ff3a2c"; ctx.fillRect(0, 192, 64, 64);
    ctx.fillStyle = valveOn ? "#52ff70" : "#0f3a1a"; ctx.fillRect(128, 192, 64, 64);
    ctx.fillStyle = "#52ff70"; ctx.fillRect(256, 192, 64, 64);
  }
  /* decal atlas (shared by every controller): silkscreen, labels, markings. Rects are [x, y, w, h] in canvas pixels. */
  const AW = 512, AH = 512;
  const AT = { arduino: [4, 4, 200, 220], sandisk: [212, 4, 200, 60], wago: [212, 72, 132, 40], ce: [356, 72, 56, 40], ev: [212, 120, 170, 56], datalog: [212, 184, 240, 26], legend: [4, 232, 504, 18],
    adafruit: [4, 258, 100, 26], adalogger: [112, 258, 190, 26], rs485: [310, 258, 120, 22], pins: [4, 292, 420, 18], bud: [4, 318, 264, 104] };
  function uvA(k) { const r = AT[k]; return [r[0] / AW, 1 - (r[1] + r[3]) / AH, (r[0] + r[2]) / AW, 1 - r[1] / AH]; }
  function drawAtlas(ctx) {
    ctx.clearRect(0, 0, AW, AH);
    const F = "Arial, Helvetica, 'DejaVu Sans', sans-serif";
    const veil = function (k) { const r = AT[k]; ctx.fillStyle = "rgba(255,255,255,0.004)"; ctx.fillRect(r[0] - 2, r[1] - 2, r[2] + 4, r[3] + 4); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#fff"; return r; };
    const text = function (s, x, y, font, maxW) { ctx.font = font + " " + F; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(s, x, y, maxW); };
    let r = veil("arduino");
    ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(r[0] + 63, r[1] + 52, 33, 0, 2 * PI); ctx.stroke(); ctx.beginPath(); ctx.arc(r[0] + 137, r[1] + 52, 33, 0, 2 * PI); ctx.stroke();
    ctx.fillRect(r[0] + 50, r[1] + 48, 26, 8); ctx.fillRect(r[0] + 124, r[1] + 48, 26, 8); ctx.fillRect(r[0] + 133, r[1] + 39, 8, 26);
    text("ARDUINO", r[0] + 100, r[1] + 120, "bold 36px", 190);
    ctx.fillRect(r[0] + 8, r[1] + 148, 184, 62); ctx.fillStyle = "#0d7c84"; text("2560 R3", r[0] + 100, r[1] + 181, "bold 40px", 170);
    r = AT.sandisk; ctx.fillStyle = "#c8262c"; ctx.fillRect(r[0], r[1], r[2], r[3]); ctx.fillStyle = "#fff"; text("SanDisk", r[0] + r[2] / 2, r[1] + r[3] / 2 + 2, "italic bold 40px", 180);
    r = AT.wago; ctx.fillStyle = "#111"; text("WAGO 221", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 26px", 126);
    r = AT.ce; ctx.fillStyle = "#111"; text("CE", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 34px", 52);
    r = AT.ev; ctx.fillStyle = "#26282b"; text("EV-2-12", r[0] + r[2] / 2, r[1] + 16, "bold 26px", 164); text("IN        OUT", r[0] + r[2] / 2, r[1] + 43, "bold 18px", 164);
    r = veil("datalog"); text("Datalogging Shield", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 22px", 234);
    r = veil("legend"); text("GND VDD VO RS RW  E  D0 D1 D2 D3 D4 D5 D6 D7 BLA BLK", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 14px", 500);
    r = veil("adafruit"); text("adafruit", r[0] + r[2] / 2, r[1] + r[3] / 2, "italic bold 22px", 96);
    r = veil("adalogger"); text("AdaLogger Shield", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 20px", 184);
    r = veil("rs485"); text("DI DE RE RO", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 16px", 116);
    r = veil("pins"); text("31 33 35 37 39 41 43 45 47 49 51 53 GND", r[0] + r[2] / 2, r[1] + r[3] / 2, "bold 14px", 414);
    r = AT.bud; ctx.fillStyle = "#f6f6f2"; ctx.fillRect(r[0], r[1], r[2], r[3]); ctx.fillStyle = "#151515"; ctx.strokeStyle = "#151515"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(r[0] + 44, r[1] + 52, 30, 0, 2 * PI); ctx.stroke(); text("UL", r[0] + 44, r[1] + 53, "bold 26px", 50);
    text("BUD INDUSTRIES", r[0] + 168, r[1] + 22, "bold 19px", 172); text("INDUSTRIAL CONTROL", r[0] + 168, r[1] + 46, "bold 13px", 172); text("PANEL ENCLOSURE", r[0] + 168, r[1] + 64, "bold 13px", 172); text("US LISTED  E194432", r[0] + 168, r[1] + 86, "13px", 172);
  }
  let DECAL = null;
  function decalMat() { return DECAL || (DECAL = FF.stdMat("controller:decals", { map: FF.canvasTex(AW, AH, drawAtlas), alphaTest: 0.4, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }

  /* ------------------------------------------------------------------ controller: dimensions */
  const BW = 0.28, BH = 0.38, BD = 0.16, DB = 0.112, WALL = 0.004;          /* enclosure outside, base depth */
  const HX = -(BW / 2 + 0.009), HZ = DB;                                    /* lid hinge axis */
  const ZP = 15;                                                            /* back-plate front face, mm */
  const SX = 4, SY = 17;                                                    /* stripboard top-left corner on the plate, mm */
  const VX = 8, VY = -138, VZ = 25;                                         /* valve centre / tube axis */
  const GA = [77.5, 42], GB = [82, 72], GC = [110, 58], GZ = 62;            /* floor glands (x, z) and wall-gland z */
  let serial = 0;

  /* ---------- enclosure base */
  function partBase(F, X) {
    const g = new T.Group(), m = C(K.box), ym = [122, -122];
    if (F) {
      slab(g, rr(BW, BH, 0.016), WALL, m, 0);
      slab(g, ring(BW, BH, 0.016, BW - 2 * WALL, BH - 2 * WALL, 0.012), DB - WALL, m, WALL);
      slab(g, ring(BW + 0.009, BH + 0.009, 0.02, BW - 0.002, BH - 0.002, 0.015), 0.006, m, DB - 0.013);
      [1, -1].forEach(function (s) {                                         /* mounting feet, screwed to the tray */
        B(g, 262, 30, 5, K.box, 0, s * 196, 2.5);
        [-100, 100].forEach(function (x) { CY(g, 5.2, 2.4, ZINC(), x, s * 203, 6.2, "z", 12); B(g, 6.5, 1.1, 0.5, K.bore, x, s * 203, 7.5); B(g, 1.1, 6.5, 0.5, K.bore, x, s * 203, 7.5); });
      });
      [[103, 146], [-103, 146], [103, -146], [-103, -146]].forEach(function (q) { CY(g, 7, 8, K.box, q[0], q[1], 8, "z", 10); });
      [[124, 171], [-124, 171], [124, -171], [-124, -171]].forEach(function (q) { CY(g, 6.5, 14, K.box, q[0], q[1], 11, "z", 10); });
      ym.forEach(function (y) {
        B(g, 10, 36, 12, K.box, -144.5, y, 104); CY(g, 5.6, 26, K.nylon, HX / mm, y, DB / mm, "y", 12);                /* hinge lug + barrel */
        B(g, 5, 44, 12, K.box, 142, y, 100); B(g, 9, 30, 18, K.lever, 148, y, 106);                                     /* latch body + lever */
        CY(g, 3, 30, K.lever, 150.5, y, 114, "y", 8);
        WR(g, [[143.5, y + 17, 96], [152, y + 17, 104], [152.5, y + 17, 117], [147, y + 17, 121], [147, y - 17, 121], [152.5, y - 17, 117], [152, y - 17, 104], [143.5, y - 17, 96]], SIL(), 1.1, { curve: false, radial: 5, seg: 14 });
      });
      B(g, 9, 46, 4, K.box, 144, -45, 108);                                  /* padlock tab */
      tquad(g, 62, 24, uvA("bud"), X.dec, -(BW / 2 - WALL) / mm + 0.15, -20, 62, 0).rotation.set(0, PI / 2, PI / 2);
    } else {
      B(g, 280, 380, 4, K.box, 0, 0, 2);
      B(g, 280, 4, 108, K.box, 0, 188, 58); B(g, 280, 4, 108, K.box, 0, -188, 58); B(g, 4, 372, 108, K.box, -138, 0, 58); B(g, 4, 372, 108, K.box, 138, 0, 58);
      B(g, 290, 5, 6, K.box, 0, 191.5, 102); B(g, 290, 5, 6, K.box, 0, -191.5, 102); B(g, 5, 378, 6, K.box, -142.5, 0, 102); B(g, 5, 378, 6, K.box, 142.5, 0, 102);
      B(g, 262, 30, 5, K.box, 0, 196, 2.5); B(g, 262, 30, 5, K.box, 0, -196, 2.5);
      B(g, 270, 3, 4, K.gasket, 0, 187, 113.5); B(g, 270, 3, 4, K.gasket, 0, -187, 113.5); B(g, 3, 371, 4, K.gasket, -137, 0, 113.5); B(g, 3, 371, 4, K.gasket, 137, 0, 113.5);
      ym.forEach(function (y) { B(g, 12, 44, 14, K.nylon, -147, y, 110); B(g, 8, 32, 20, K.lever, 147, y, 108); B(g, 3, 38, 26, SIL(), 152, y, 110); });
    }
    return g;
  }
  /* ---------- clear lid; built in enclosure coordinates, the caller re-homes it on the hinge */
  function partLid(F) {
    const g = new T.Group(), clear = FF.mat("clearLid");
    if (F) {
      slab(g, ring(BW + 0.009, BH + 0.009, 0.02, BW - 0.014, BH - 0.014, 0.011), 0.006, clear, DB + 0.0006);
      slab(g, ring(BW - 0.002, BH - 0.002, 0.018, BW - 0.009, BH - 0.009, 0.0145), BD - DB - 0.009, clear, DB + 0.006);
      slab(g, rr(BW - 0.002, BH - 0.002, 0.018), 0.003, clear, BD - 0.003);
      slab(g, ring(BW - 0.001, BH - 0.001, 0.0165, BW - 0.012, BH - 0.012, 0.0115), 0.003, K.gasket, DB + 0.001);
      [122, -122].forEach(function (y) { [19, -19].forEach(function (d) { B(g, 17, 10, 14, clear, -147.5, y + d, 113); }); B(g, 6, 34, 7, clear, 146, y, 117); });
      B(g, 11, 46, 4, clear, 147.5, -45, 114.5);
    } else B(g, 277, 377, 47, clear, 0, 0, 136);
    return g;
  }
  /* ---------- slotted back-plate on four screws */
  function partPlate(F) {
    const g = new T.Group(), w = 0.236, h = 0.322, c = 0.009, s = new T.Shape();
    s.moveTo(-w / 2 + c, -h / 2); s.lineTo(w / 2 - c, -h / 2); s.lineTo(w / 2, -h / 2 + c); s.lineTo(w / 2, h / 2 - c); s.lineTo(w / 2 - c, h / 2); s.lineTo(-w / 2 + c, h / 2); s.lineTo(-w / 2, h / 2 - c); s.lineTo(-w / 2, -h / 2 + c);
    slab(g, s, 0.003, K.plate, 0.012);
    if (F) {
      const list = []; let row = 0;
      for (let y = -148; y <= 148.5; y += 4, row++) for (let x = -105 + (row % 2 ? 7 : 0); x <= 105; x += 14) { if (Math.abs(x) > 94 && Math.abs(y) > 136) continue; list.push([x, y, 12.2, 1.5]); }
      quads(g, list, ZP + 0.06, K.slot);
      [[103, 146], [-103, 146], [103, -146], [-103, -146]].forEach(function (q) { CY(g, 4.6, 2.2, ZINC(), q[0], q[1], ZP + 1.1, "z", 12); B(g, 5.6, 1, 0.4, K.bore, q[0], q[1], ZP + 2.3); B(g, 1, 5.6, 0.4, K.bore, q[0], q[1], ZP + 2.3); });
    }
    return g;
  }
  /* ---------- 20 x 4 character LCD (centre -4, 64) */
  function partLcd(F, X) {
    const g = new T.Group(), cx = -4, cy = 64;
    B(g, 98, 60, 1.6, K.lcdPcb, cx, cy, 27.8); B(g, 97, 40, 9.4, K.bezel, cx, cy, 33.3);
    tquad(g, 76, 26, G_LCD, X.glow, cx, cy, 38.08);
    if (F) {
      B(g, 80, 30, 0.1, K.bezel2, cx, cy, 38.0);                             /* window surround */
      [16.6, -16.6].forEach(function (d) { B(g, 91, 0.9, 0.25, K.bezel2, cx, cy + d, 38.0); });
      for (let i = 0; i < 16; i++) { CY(g, 0.85, 1.1, SIL(), -44.6 + i * 2.54, 91.4, 29.1, "z", 6); }
      B(g, 42, 19, 1.6, K.chip, -25, 82, 24.6); B(g, 2.6, 10.3, 6, K.hdr, -55, 75, 25);                                  /* I2C backpack and its header */
      B(g, 12, 10.3, 2.6, K.hdr, -62.5, 75, 25);                                                                          /* Dupont housings */
      [[-50, 91.5], [42, 91.5], [-50, 36.5], [42, 36.5]].forEach(function (q, i) { CY(g, 3, 12, K.nylon, q[0], q[1], 21, "z", 6); if (i) CY(g, 2.9, 2.4, K.nylon, q[0], q[1], 29.8, "z", 6); else CY(g, 2.2, 0.3, GOLD(), q[0], q[1], 28.75, "z", 10); });
      tquad(g, 41.5, 1.5, uvA("legend"), X.dec, -24.4, 88.4, 28.67);
    }
    return g;
  }
  /* ---------- RS-485 module HW-097, stuck to the LCD's right side with foam tape (centre 54.5, 69) */
  function partRs485(F, X) {
    const g = new T.Group(), cx = 54.5;
    B(g, 14, 44, 1.6, FF.mat("pcbBlue"), cx, 69, 29.4); B(g, 10.2, 8, 10, K.term, cx, 54.5, 35.2);
    if (F) {
      B(g, 3, 40, 7, K.foam, 46, 69, 29.5);
      [-2.5, 2.5].forEach(function (d) { CY(g, 1.6, 0.5, SIL(), cx + d, 55, 40.3, "z", 8); B(g, 2.4, 0.5, 0.3, K.bore, cx + d, 55, 40.6); B(g, 3, 3, 0.4, K.bore, cx + d, 50.45, 34).rotation.x = PI / 2; });
      B(g, 10.3, 2.6, 2.6, K.hdr, cx, 88.6, 31.5); B(g, 10.3, 13, 2.7, K.hdr, cx, 96, 32.5);                              /* DI DE RE RO header + Dupont housings */
      B(g, 5, 4, 1.5, K.chip, cx + 1, 72, 30.95); B(g, 6.4, 3, 0.4, SIL(), cx + 1, 72, 30.4);                             /* MAX485 */
      for (let i = 0; i < 4; i++) { B(g, 1.3, 2.2, 0.7, K.smd, cx - 4 + i * 2.7, 82, 30.55); if (i < 3) B(g, 1.3, 2.2, 0.7, K.smd, cx - 2.7 + i * 2.7, 63.5, 30.55); CY(g, 0.8, 0.2, GOLD(), cx - 3.8 + i * 2.54, 48.6, 30.3, "z", 6); }
      B(g, 2.6, 1.5, 0.9, K.tan, cx - 3.8, 74.5, 30.65);
      tquad(g, 1.8, 1.1, G_RED, X.glow, cx - 4, 60.6, 30.85); B(g, 2.2, 1.5, 0.6, K.smd, cx - 4, 60.6, 30.5);             /* power LED */
      tquad(g, 9.4, 1.5, uvA("rs485"), X.dec, cx, 85.5, 30.27);
    }
    return g;
  }
  /* ---------- WAGO 221 lever connectors on their orange carrier (centre 85, 24) */
  const WAGO_X = [63, 85, 107];
  function partWago(F, X) {
    const g = new T.Group(), cx = 85;
    B(g, 68, 34, 2.5, K.wago, cx, 24, 16.25); B(g, 68, 8, 10, K.wago, cx, 11, 20);
    WAGO_X.forEach(function (x) {
      B(g, 18.6, 19, 8.3, K.wagoBody, x, 27, 21.65);
      if (F) [-5.6, 0, 5.6].forEach(function (d) { B(g, 5.2, 10, 2.3, K.wago, x + d, 31.3, 26.7); B(g, 5.2, 1.6, 3.2, K.wago, x + d, 36.2, 25.5); B(g, 3.6, 4.6, 0.3, 0x55585b, x + d, 21.6, 25.85); B(g, 3.2, 0.5, 2.6, K.bore, x + d, 36.55, 21.6); });
      else B(g, 17, 10, 2.3, K.wago, x, 31.3, 26.7);
      if (F) tquad(g, 9.4, 2.9, uvA("wago"), X.dec, x, 31.3, 27.88, PI / 2);
    });
    if (F) {
      [74, 96].forEach(function (x) { B(g, 2.6, 22, 9, K.wago, x, 27, 21); });
      [51.6, 118.4].forEach(function (x) { B(g, 1.6, 30, 9, K.wago, x, 24, 21); });
      [61, 109].forEach(function (x) { B(g, 12, 5, 8, K.wago, x, 5.5, 19); B(g, 5, 2.4, 0.4, K.bore, x, 5.2, 23.05); });
      B(g, 19, 5, 3.5, K.wago, cx, 5.5, 16.75); [-6, 0, 6].forEach(function (d) { CY(g, 1.6, 0.3, K.bore, cx + d, 5.3, 18.55, "z", 8); });
      CY(g, 1.3, 0.4, SIL(), cx, 12.5, 25.1, "z", 8);
    }
    return g;
  }
  /* ---------- Arduino Mega 2560 R3 on its clear acrylic carrier: USB end down, double-row header up */
  const MX = -29, MYT = 17.75, MYB = -83.75, MZ = 24.6, HDRZ = 33.1;        /* board centre x, top y, bottom y, PCB top z, header top z */
  function partMega(F, X) {
    const g = new T.Group();
    B(g, 53.3, 101.5, 1.6, K.teal, MX, -33, 23.8);
    B(g, 46, 5.1, 8.5, K.hdr, MX, 12.3, 28.85); B(g, 2.6, 20.3, 8.5, K.hdr, -53.6, -5.15, 28.85); B(g, 2.6, 20.3, 8.5, K.hdr, -4.4, -3.15, 28.85);
    if (F) {
      B(g, 58, 108, 3, FF.mat("clearLid"), MX, -33, 16.5);
      [[-52.5, 14], [-6.5, 6], [-52.5, -70], [-6.5, -81]].forEach(function (q, i) { CY(g, 2.9, 5, K.nylon, q[0], q[1], 20.5, "z", 6); if (i < 1) CY(g, 2.7, 1.8, K.nylon, q[0], q[1], 25.5, "z", 6); });
      B(g, 2.6, 20.3, 8.5, K.hdr, -53.6, -27.15, 28.85); B(g, 2.6, 25.4, 8.5, K.hdr, -53.6, -52.2, 28.85); B(g, 2.6, 20.3, 8.5, K.hdr, -4.4, -25.15, 28.85); B(g, 2.6, 20.3, 8.5, K.hdr, -4.4, -47.7, 28.85);
      const pins = [];
      for (let i = 0; i < 18; i++) { pins.push([MX - 21.6 + i * 2.54, 13.6, 1, 1]); pins.push([MX - 21.6 + i * 2.54, 11, 1, 1]); }
      [[-53.6, 3.7, 8], [-53.6, -18.3, 8], [-53.6, -40.8, 10], [-4.4, 5.7, 8], [-4.4, -16.3, 8], [-4.4, -38.8, 8]].forEach(function (h) { for (let i = 0; i < h[2]; i++) pins.push([h[0], h[1] - i * 2.54, 1, 1]); });
      quads(g, pins, HDRZ + 0.05, K.pin);
      B(g, 14, 14, 1.4, K.chip, MX, -38, MZ + 0.7); B(g, 16.4, 12, 0.5, SIL(), MX, -38, MZ + 0.25); B(g, 12, 16.4, 0.5, SIL(), MX, -38, MZ + 0.25);  /* ATmega2560 */
      CY(g, 0.5, 0.1, K.pin, MX - 5, -33, MZ + 1.42, "z", 8);
      const u2 = B(g, 5, 5, 1.1, K.chip, -40, -63, MZ + 0.55); u2.rotation.z = PI / 4;                                    /* ATmega16U2 */
      B(g, 4.6, 10.5, 3.4, SIL(), -18, -57, MZ + 1.7);                                                                    /* crystal */
      B(g, 12, 16.5, 11, SIL(), -41.5, -80, MZ + 5.5); B(g, 8.5, 0.6, 7.5, K.bore, -41.5, -88.3, MZ + 5.5);               /* USB-B */
      B(g, 9, 13.5, 11, K.hdr, -10, -78.5, MZ + 5.5);                                                                     /* DC jack */
      B(g, 6.5, 3.6, 1.6, K.chip, -22, -68.5, MZ + 0.8); B(g, 3, 1.6, 1.6, SIL(), -22, -65.8, MZ + 0.8);                  /* regulator */
      [-24, -31].forEach(function (x) { CY(g, 3.1, 5.6, SIL(), x, -78, MZ + 2.8, "z", 12); B(g, 6.6, 6.6, 0.8, K.hdr, x, -78, MZ + 0.4); });
      B(g, 5.1, 7.7, 2.5, K.hdr, -30.9, -18.5, MZ + 1.25); for (let i = 0; i < 6; i++) CY(g, 0.33, 6, GOLD(), -32.2 + (i % 2) * 2.54, -15.96 - Math.floor(i / 2) * 2.54, MZ + 5.4, "z", 5);      /* ICSP */
      B(g, 6, 6, 3.4, SIL(), -41.5, -12, MZ + 1.7); CY(g, 1.7, 1, K.hdr, -41.5, -12, MZ + 3.9, "z", 10);                 /* reset */
      B(g, 1.9, 1.1, 0.6, K.smd, -40, -6.6, MZ + 0.3); tquad(g, 1.5, 0.9, G_ON, X.glow, -40, -6.6, MZ + 0.66);           /* ON led */
      [[-46, -2], [-46, -4.5], [-46, -7]].forEach(function (q) { B(g, 1.6, 0.9, 0.5, K.smd, q[0], q[1], MZ + 0.25); });
      B(g, 3.2, 1.6, 1, K.chip, -37, -1, MZ + 0.5);
      tquad(g, 19, 21, uvA("arduino"), X.dec, -24.5, -5.5, MZ + 0.06, PI / 2);
      tquad(g, 33, 1.5, uvA("pins"), X.dec, MX + 3, 16.3, MZ + 0.06);
    }
    return g;
  }
  /* ---------- Adafruit data-logging shield, stacked over the Mega's USB end */
  const SHT = -15.15, SHZ = 37.2;                                           /* shield top edge y, PCB top z */
  function partShield(F, X) {
    const g = new T.Group();
    B(g, 53.3, 68.6, 1.6, FF.mat("pcbBlue"), MX, (SHT + MYB) / 2, SHZ - 0.8);
    B(g, 26.6, 24.5, 2.6, SIL(), -32.1, -69.2, SHZ + 1.3);                                                               /* SD socket */
    B(g, 24, 16, 2.1, K.card, -32.1, -84, SHZ + 1.25); B(g, 22, 6.6, 0.3, K.wht, -32.1, -87.4, SHZ + 2.4);              /* SD card */
    if (F) tquad(g, 21.5, 6.2, uvA("sandisk"), X.dec, -32.1, -87.5, SHZ + 2.58); else B(g, 20, 4.4, 0.3, 0xc8262c, -32.1, -87.6, SHZ + 2.5);
    CY(g, 6.7, 4, SIL(), -9.6, -71.8, SHZ + 2, "z", F ? 18 : 8);                                                         /* CR1220 holder */
    if (F) {
      CY(g, 6, 0.5, K.hdr, -9.6, -71.8, SHZ + 4.1, "z", 18); B(g, 4.5, 11, 0.5, SIL(), -9.6, -71.8, SHZ + 4.5); B(g, 5, 3.4, 2, SIL(), -9.6, -63.6, SHZ + 1);
      const pads = [], sld = [];
      for (let i = 0; i < 11; i++) for (let j = 0; j < 10; j++) pads.push([-43.3 + i * 2.54, -21.2 - j * 2.54, 1.7, 1.7]);
      for (let i = 0; i < 4; i++) pads.push([-37 + i * 2.54, -47.6, 1.5, 1.5]);
      [[-18.3, 8], [-40.8, 10]].forEach(function (h) { for (let i = 0; i < h[1]; i++) { pads.push([-49.9, h[0] - i * 2.54, 1.7, 1.7]); sld.push([-53.6, h[0] - i * 2.54]); } });
      [[-20.65, 6], [-38.8, 8]].forEach(function (h) { for (let i = 0; i < h[1]; i++) { pads.push([-8.2, h[0] - i * 2.54, 1.7, 1.7]); sld.push([-4.4, h[0] - i * 2.54]); } });
      for (let i = 0; i < 6; i++) sld.push([-32.2 + (i % 2) * 2.54, -15.96 - 1.3 - Math.floor(i / 2) * 2.54]);
      quads(g, pads, SHZ + 0.04, GOLD()); quads(g, pads.map(function (q) { return [q[0], q[1], 0.75, 0.75]; }), SHZ + 0.07, K.bore);
      sld.forEach(function (q) { CY(g, 0.85, 1.2, SIL(), q[0], q[1], SHZ + 0.5, "z", 6, 0.35); });
      [[-53.6, -27.15, 20.3], [-53.6, -52.2, 25.4], [-4.4, -27, 15.2], [-4.4, -47.7, 20.3]].forEach(function (h) { B(g, 2.6, h[2], 2.5, K.hdr, h[0], h[1], HDRZ + 1.25); });   /* stacking-header spacers */
      B(g, 10, 4, 1.5, K.chip, -38.5, -50, SHZ + 0.75); B(g, 10.6, 6, 0.4, SIL(), -38.5, -50, SHZ + 0.2);                 /* level shifter */
      B(g, 4, 5, 1.5, K.chip, -8.2, -56, SHZ + 0.75); B(g, 6, 4, 0.4, SIL(), -8.2, -56, SHZ + 0.2);                       /* PCF8523 clock */
      B(g, 3.2, 8, 2, K.chip, -16, -61.5, SHZ + 1);                                                                       /* crystal */
      B(g, 6, 6, 3.4, SIL(), -51.2, -74.8, SHZ + 1.7); CY(g, 1.7, 1, K.hdr, -51.2, -74.8, SHZ + 3.9, "z", 10);           /* reset */
      [-24, -28.5, -33, -37.5, -44].forEach(function (y) { B(g, 2.2, 1.3, 0.8, K.smd, -12.6, y, SHZ + 0.4); });
      [[-53, -80.6], [-50, -80.6]].forEach(function (q) { B(g, 1.2, 2, 0.6, K.smd, q[0], q[1], SHZ + 0.3); });
      tquad(g, 27, 2.6, uvA("datalog"), X.dec, -26, -17.4, SHZ + 0.06, PI);
      tquad(g, 17, 2.2, uvA("adalogger"), X.dec, -15.6, -34, SHZ + 0.06, PI / 2);
      tquad(g, 9, 2.2, uvA("adafruit"), X.dec, -4, -60.5, SHZ + 0.06, PI / 2);
    }
    return g;
  }
  /* ---------- stripboard: supply, sensor terminals, valve driver.  u, v are mm from the board's top-left corner */
  function sx(u) { return SX + u; } function sy(v) { return SY - v; }
  function partStrip(F, X, isCtrl) {
    const g = new T.Group(), top = MZ;
    B(g, 46, 94, 1.6, K.strip, sx(23), sy(47), top - 0.8);
    const term = function (u, v, n, vert, side) {                            /* screw terminal block; side: where the wires go in */
      const len = n * 2.54 + 1.2, w = vert ? 7.5 : len, h = vert ? len : 6;
      B(g, w, h, 9, K.term, sx(u), sy(v), top + 4.5);
      if (!F) return;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.54, x = sx(u) + (vert ? 0 : o), y = sy(v) - (vert ? o : 0); CY(g, 0.95, 0.4, SIL(), x + (vert ? -0.6 : 0), y + (vert ? 0 : 0.5), top + 9.1, "z", 6);
        if (side === "r") B(g, 0.4, 1.5, 1.8, K.bore, sx(u) + 3.78, y, top + 3); if (side === "d") B(g, 1.5, 0.4, 1.8, K.bore, x, sy(v) - 3.03, top + 3); }
    };
    const ferr = function (u, v, hex) { CY(g, 1.45, 5.6, hex, sx(u) + 7.9, sy(v), top + 3, "x", 8); CY(g, 0.6, 2.6, SIL(), sx(u) + 4.6, sy(v), top + 3, "x", 6); };
    term(36.3, 12.2, 2, true, "r"); term(4.3, 31.5, 3, false, "d"); term(37, 50, 2, true, "r"); term(37.3, 59.8, 4, true, "r"); term(37.3, 77.5, 4, true, "r"); term(5.7, 81.6, 3, false, "d");
    [[5.3, 20.4], [29.3, 12.2]].forEach(function (q) { CY(g, 4, 11, 0x1a1a1e, sx(q[0]), sy(q[1]), top + 5.5, "z", F ? 14 : 8); if (F) { CY(g, 3.5, 0.3, SIL(), sx(q[0]), sy(q[1]), top + 11.1, "z", 14); B(g, 1.6, 8, 0.2, 0x8f9498, sx(q[0]) - 2.6, sy(q[1]), top + 11.3); } });
    B(g, 7, 12.5, 7, SIL(), sx(5.7), sy(11.2), top + 3.5); CY(g, 2.6, 4, SIL(), sx(5.7), sy(11.2), top + 9, "z", 8);     /* toggle switch */
    const lev = CY(g, 1.15, 8, SIL(), sx(5.7), sy(9.6), top + 14, "z", 8, 0.9); lev.rotation.x = PI / 2 - 0.35;
    tquad(g, F ? 0.1 : 3.4, F ? 0.1 : 3.4, G_RED, X.glow, sx(10), sy(71), top + 5.2);
    if (F) {
      const holes = []; for (let i = 0; i < 17; i++) for (let j = 0; j < 36; j++) holes.push([sx(2.68 + i * 2.54), sy(2.55 + j * 2.54), 0.95, 0.95]);
      quads(g, holes, top + 0.03, K.hole);
      const lines = []; [8.9, 26.7, 44.5, 62.3, 80.1].forEach(function (v) { lines.push([sx(23), sy(v), 39, 0.3]); }); [7.8, 20.5, 33.2].forEach(function (u) { lines.push([sx(u), sy(47), 0.3, 80]); });
      quads(g, lines, top + 0.02, 0xf1eed8);
      [[3, 3.4], [40.5, 2.7], [4.7, 90]].forEach(function (q) { CY(g, 3, 8, K.nylon, sx(q[0]), sy(q[1]), 19, "z", 6); CY(g, 2.8, 2.2, K.nylon, sx(q[0]), sy(q[1]), top + 1.1, "z", 6); });
      CY(g, 1.7, 0.2, K.bore, sx(42), sy(89.5), top + 0.1, "z", 10);
      ferr(36.3, 10.3, K.org); ferr(36.3, 14.1, K.org);                                                                   /* 12 V in */
      if (isCtrl) { ferr(37.3, 56, K.turq); ferr(37.3, 58.55, K.turq); }                                                  /* valve out */
      B(g, 14, 5.2, 2.6, K.hdr, sx(37.3) + 10.8, sy(62.35), top + 3);                                                     /* Dupont pair */
      [73.7, 76.25, 78.8, 81.3].forEach(function (v) { ferr(37.3, v, K.lblue); });                                        /* sensor */
      B(g, 2.6, 10.3, 8.5, K.hdr, sx(4.7), sy(41.2), top + 4.25); B(g, 5.2, 5.2, 8.5, K.hdr, sx(28), sy(80.3), top + 4.25);
      B(g, 7.6, 10.2, 4.2, K.hdr, sx(14.7), sy(45.2), top + 2.1); B(g, 3, 6, 4.2, K.hdr, sx(18.2), sy(53), top + 2.1);    /* DIP socket */
      const lead = function (u1, v1, u2, v2, hex, r, lift) { WR(g, [[sx(u1), sy(v1), top + 0.2], [sx((u1 + u2) / 2), sy((v1 + v2) / 2), top + (lift || 1.4)], [sx(u2), sy(v2), top + 0.2]], hex, r || 0.65, { radial: 5, seg: 6 }); };
      const res = function (u1, v1, u2, v2) { const m = CY(g, 1.15, 6.2, K.res, sx((u1 + u2) / 2), sy((v1 + v2) / 2), top + 1.4, "y", 8); m.rotation.z = Math.atan2(-(v2 - v1), u2 - u1) - PI / 2;
        [-1.7, -0.5, 0.7, 2].forEach(function (d, i) { const b = CY(g, 1.2, 0.55, [K.brn, K.black, K.red, 0xc9a23a][i], 0, 0, 0, "y", 8), L = Math.hypot(u2 - u1, v2 - v1), t = 0.5 + d / L; b.position.set(sx(u1 + (u2 - u1) * t) * mm, sy(v1 + (v2 - v1) * t) * mm, (top + 1.4) * mm); b.rotation.z = m.rotation.z; });
        lead(u1, v1, u2, v2, 0xcfd3d5, 0.3, 1.4); };
      res(19, 48, 27.5, 48); res(9, 55.5, 9, 63.5); res(24.5, 63, 33, 63); res(6.5, 64.5, 11, 70);
      lead(20, 44, 28, 44, K.yel); lead(8, 39, 22, 37.5, K.org); lead(13, 58.5, 30, 58.5, K.gry); lead(19, 60.6, 25, 60.6, K.yel, 0.6, 1);
      lead(7.7, 73.3, 28.7, 73.3, K.wht, 0.75); lead(9.3, 75.9, 25.3, 75.9, K.blu, 0.75); lead(15.5, 12.4, 25, 11.4, K.grn, 0.8); lead(9.5, 17.2, 25.5, 14.6, K.grn, 0.8);
      [[31.7, 48.5], [12, 61]].forEach(function (q) { CY(g, 2.3, 4.6, K.chip, sx(q[0]), sy(q[1]), top + 3.6, "z", 10); });  /* TO-92 driver transistors */
      B(g, 6.5, 4.6, 3.2, K.chip, sx(18.7), sy(64), top + 1.6);                                                           /* opto-isolator */
      const led = function (u, v, patch) { glowAll(CY(g, 1.5, 3.4, K.red, sx(u), sy(v), top + 2.9, "z", 10), patch, X.glow); glowAll(FF.sphere(1.5 * mm, C(K.red), sx(u) * mm, sy(v) * mm, (top + 4.6) * mm, g, 10), patch, X.glow); CY(g, 1.9, 0.8, K.smd, sx(u), sy(v), top + 0.9, "z", 10); };
      led(10, 71, G_RED); if (isCtrl) led(26.3, 60, G_VALVE);
    }
    return g;
  }
  /* ---------- solenoid valve, coil up, in line in the tube, held by two cable ties */
  function partValve(F, X) {
    const g = new T.Group(), s = F ? 20 : 10;
    B(g, 19, 13, 19, NI(), VX, VY, VZ); CY(g, 8, 14, NI(), VX, VY + 13.5, VZ, "y", s); CY(g, 10.6, 16, K.capY, VX, VY + 28, VZ, "y", s);
    [1, -1].forEach(function (d) { CY(g, 6.2, 9, NI(), VX + d * 14, VY, VZ, "x", 6); CY(g, 6.9, 2.2, K.capY, VX + d * 20.2, VY, VZ, "x", F ? 12 : 6); });
    if (F) {
      CY(g, 10.7, 7, 0xaeb3b6, VX, VY + 10, VZ, "y", 24).material = C(0xaeb3b6, MET);
      CY(g, 6.2, 1.6, K.capY, VX, VY + 36.8, VZ, "y", 14); CY(g, 10.6, 1.2, K.capY, VX, VY + 36.4, VZ, "y", s, 9.2);
      B(g, 4.6, 9, 7, K.capY, VX + 11.6, VY + 27, VZ);
      [1, -1].forEach(function (d) {
        const t = FF.mesh(new T.TorusGeometry(7 * mm, 1 * mm, 5, 14), C(K.black), (VX + d * 13.5) * mm, VY * mm, VZ * mm, g); t.rotation.y = PI / 2; t.scale.set(1, 1.05, 1);
        B(g, 4.6, 4.2, 5.4, K.black, VX + d * 13.5, VY - 6.2, VZ + 6.5);
      });
      tquad(g, 6, 4.4, uvA("ce"), X.dec, VX - 2.5, VY + 27, VZ + 10.5);
      tquad(g, 14.5, 4.8, uvA("ev"), X.dec, VX, VY - 1.2, VZ + 9.56);
      /* coil leads to the stripboard's valve terminal */
      WR(g, [[VX + 14, VY + 28.5, VZ + 1], [32, -98, 32], [47, -86, 35], [59, -70, 37.5], [62.5, -52, 34], [59.5, -41.5, 29.5], [sx(37.3) + 10.8, sy(56), MZ + 3]], K.blu, 0.75, { per: 5 });
      WR(g, [[VX + 14, VY + 26, VZ + 1], [33, -100.5, 31], [49, -88, 34], [61.5, -71, 36.5], [65, -52, 33], [61, -43.5, 29], [sx(37.3) + 10.8, sy(58.55), MZ + 3]], K.blu, 0.75, { per: 5 });
    }
    return g;
  }
  /* CO2 tube paths (mm) */
  const TUBE_IN = [[VX - 22, VY, VZ], [-55, VY, 29], [-100, VY, 47], [-122, VY, 58.5], [-129, VY, GZ]], TUBE_OUT = [[VX + 22, VY, VZ], [55, VY, 29], [95, VY, 47], [122, VY, 58.5], [129, VY, GZ]];
  const CONDUIT = [[-147, VY, GZ], [-166, VY - 2, GZ + 1], [-181, VY - 20, GZ + 2], [-185, -200, GZ + 2], [-183, -280, GZ], [-179, -360, GZ - 4], [-177, -420, GZ - 6]];
  const DOSE = [[146, VY, GZ], [172, VY - 1, GZ], [194, VY - 12, 48], [202, -185, 5], [197, -255, -55], [190, -330, -100]];
  /* cable drops below the floor (mm) */
  const DROP_PWR = [[74, -188, 42], [72, -250, 42], [66, -310, 40], [30, -345, 35], [-20, -390, 32], [-30, -430, 30], [-30, -462, 30]];
  const DROP_SEN = [[81, -188, 42], [81, -250, 45], [100, -285, 60], [140, -315, 66], [180, -360, 62], [205, -430, 30], [210, -500, 0]];
  const DROP_BIN = [[GC[0], -188, GC[1]], [110, -215, 55], [105, -250, 20], [70, -310, 10], [34, -360, 10], [30, -385, 10]];
  const DROP_BOUT = [[GB[0], -188, GB[1]], [75, -215, 72], [45, -250, 60], [30, -300, 20], [22, -350, 10], [20, -385, 10]];
  function gland(g, F, x, y, z, axis, r, o) {                                /* axis "y": through the floor at y = -190; "x": through a side wall, o = +1 right / -1 left */
    const m = K.gland;
    if (axis === "y") {
      if (!F) { CY(g, r, 26, m, x, -189, z, "y", 6); return; }
      CY(g, r + 0.5, 5, m, x, -183.5, z, "y", 6); CY(g, r - 1.2, 5, m, x, -178.5, z, "y", 6); CY(g, r - 4.5, 0.4, K.bore, x, -175.9, z, "y", 10);
      CY(g, r - 3, 4, m, x, -192, z, "y", 10); CY(g, r + 0.5, 5, m, x, -196.5, z, "y", 6); CY(g, r - 1.5, 8, m, x, -203, z, "y", 10, r - 4);
    } else {
      const w = o * (BW / 2) / mm;
      if (!F) { CY(g, r, 24, m, w + o * 2, y, z, "x", 6); return; }
      CY(g, r + 0.5, 5, m, w - o * 6.5, y, z, "x", 6); CY(g, r - 1, 3, m, w - o * 10.5, y, z, "x", 10);
      CY(g, r + 0.5, 5, m, w + o * 2.5, y, z, "x", 6); CY(g, r - 1.2, 7, m, w + o * 8.5, y, z, "x", 10);
    }
  }

  /* ------------------------------------------------------------------ controller: build */
  const PAGE_CTRL = ["CO2 ppm = 696.00", "24h avg= 592.13", "duty = 295.11 295.35", "2026/11/9 10:50:20"], PAGE_ENV = ["temp = 24.39", "press = 1014.70", "humidity = 48.38", "gas = 453.78"], PAGE_LOG = ["CO2 ppm = 434.00", "10m=433 1h=432", "24h avg= 432.53", "2026/13/10 17:44:3"];
  function buildController(opts) {
    opts = opts || {};
    const F = opts.lod === "full", isCtrl = opts.kind !== "logger", lcd = opts.lcd === "green" || (opts.lcd === undefined && !isCtrl) ? "green" : "blue";
    const lidOpen = Math.max(0, Math.min(1, +opts.lidOpen || 0));
    const pages = [(opts.readout && opts.readout.length ? opts.readout : (isCtrl ? PAGE_CTRL : PAGE_LOG)).map(String), (opts.readout2 && opts.readout2.length ? opts.readout2 : PAGE_ENV).map(String)];
    const tex = FF.canvasTex(GW, GH, function (ctx) { drawGlow(ctx, pages[0], lcd, false); }), gctx = tex.image.getContext("2d");
    const X = { glow: FF.stdMat("controller:glow:" + (++serial), { color: 0x06070a, roughness: 0.35, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1 }), dec: F ? decalMat() : null };
    const g = new T.Group(), parts = [];
    const add = function (id, name, desc, node, explode, step) { parts.push({ id: id, name: name, desc: desc, node: node, explode: explode, step: step }); return node; };
    const tubeMat = F ? FF.mat("clearTube") : C(K.wht), wr = F ? 1 : 1.5, rad = F ? 5 : 4;
    let n;

    add("base", "Enclosure base", "BUD Industries polycarbonate control-panel enclosure, about 280 x 380 x 160 mm, screwed to the cable tray through its top and bottom feet. Hinge barrels on the left, two wire latches on the right.", partBase(F, X), [0, 0, 0], 1);

    n = new T.Group(); gland(n, F, GA[0], 0, GA[1], "y", 11); gland(n, F, GB[0], 0, GB[1], "y", 11); gland(n, F, GC[0], 0, GC[1], "y", 11);
    add("glands", "Floor cable glands (3)", "Seal the cables through the floor. The sensor cable and the 12 V lead share the rear gland; the RS-485 bus comes in through the right one and leaves through the front one.", n, [0, -0.07, 0], 2);
    if (isCtrl) {
      n = new T.Group(); gland(n, F, 0, VY, GZ, "x", 9, -1); if (F) CY(n, 12.5, 7, K.gland, -150.5, VY, GZ, "x", 14);
      add("glandIn", "CO2 inlet gland", "M12 gland low in the left wall. The CO2 supply tube enters here from the white conduit.", n, [-0.055, 0, 0], 3);
      n = new T.Group(); gland(n, F, 0, VY, GZ, "x", 9, 1);
      add("glandOut", "CO2 outlet gland (M12 x 1.5)", "M12 gland in the right wall where the dosed CO2 leaves the box.", n, [0.055, 0, 0], 4);
    }
    add("backplate", "Back-plate", "Slotted internal mounting panel held by four screws. Every board is fixed to it, so the whole control assembly lifts out of the box in one piece.", partPlate(F), [0, 0, 0.15], 5);
    add("mega", "Arduino Mega 2560 R3", isCtrl ? "Runs the control loop: reads the CO2 sensor, works out the valve duty, drives the LCD and answers the Raspberry Pi over RS-485. Mounted on a clear acrylic carrier, USB end down."
      : "Reads the ambient CO2 sensor, drives the LCD and answers the Raspberry Pi over RS-485. Mounted on a clear acrylic carrier, USB end down.", partMega(F, X), [0, 0, 0.25], 6);
    add("shield", "Adafruit data-logging shield", "Stacked on the Mega. Its SD card stores every reading, and the PCF8523 clock, kept alive by a CR1220 coin cell, stamps the time.", partShield(F, X), [0, 0, 0.31], 7);
    add("stripboard", isCtrl ? "Stripboard: power and valve driver" : "Stripboard: power and sensor terminals", isCtrl ? "Hand-built board. Takes the 12 V supply through the toggle switch and smoothing capacitors, feeds the Mega, lands the sensor cable on screw terminals and switches the solenoid valve through a driver transistor. Red LED: power. Green LED: valve open."
      : "Hand-built board. Takes the 12 V supply through the toggle switch and smoothing capacitors, feeds the Mega and lands the sensor cable on screw terminals. Red LED: power.", partStrip(F, X, isCtrl), [0, 0, 0.25], 8);
    add("lcd", "20 x 4 character LCD", isCtrl ? "Shows live CO2 in ppm, the 24 h average, the valve duty and the clock, then swaps to temperature, pressure, humidity and gas from the hive sensor." : "Shows live ambient CO2 in ppm, the 10 minute, 1 hour and 24 h averages and the clock.", partLcd(F, X), [0, 0, 0.25], 9);
    add("rs485", "RS-485 module (HW-097, MAX485)", "Converts the Mega's serial port to the two-wire RS-485 bus that links every controller to the Raspberry Pi. Stuck to the side of the LCD with foam tape.", partRs485(F, X), [0, 0, 0.25], 10);
    add("wago", "WAGO 221 lever connectors on carrier", "Three 3-way lever connectors join the bus cores: cable in, cable out and the tail to the RS-485 module, so the bus daisy-chains through the box.", partWago(F, X), [0, 0, 0.25], 11);

    if (isCtrl) {
      add("valve", "Solenoid valve (Clippard EV-2-12 series, part number to confirm)", "12 V DC, normally closed two-way valve with the yellow coil cap. The owner gives the part as EV-2-12-L; the label was photographed as ..EVR-2-12, so the part number is to confirm. Each pulse from the stripboard lets a measured puff of CO2 through to the blower duct.", partValve(F, X), [0, 0, 0.25], 12);
      n = new T.Group(); WR(n, TUBE_IN, tubeMat, 3, { radial: F ? 8 : 5, per: F ? 5 : 2 });
      add("tubeIn", "CO2 inlet tube", "1/4 inch nylon tube from the left-wall gland to the valve's IN port, pushed into a quick-fit coupling.", n, [-0.03, 0, 0.25], 13);
      n = new T.Group(); WR(n, TUBE_OUT, tubeMat, 3, { radial: F ? 8 : 5, per: F ? 5 : 2 });
      add("tubeOut", "CO2 outlet tube", "From the valve's OUT port to the right-wall gland.", n, [0.03, 0, 0.25], 14);
      n = new T.Group(); if (F) corrugated(n, CONDUIT, 10, K.conduit, { radial: 9, pitch: 5 }); else WR(n, CONDUIT, K.conduit, 10, { radial: 6, per: 2 });
      add("conduit", "CO2 supply conduit", "White corrugated conduit that carries and protects the 1/4 inch nylon CO2 tube from the flowmeter manifold to the box.", n, [-0.13, 0, 0], 15);
      n = new T.Group(); WR(n, DOSE, tubeMat, 3, { radial: F ? 8 : 5, per: F ? 5 : 2 });
      add("doseTube", "CO2 dosing tube", "Carries the pulsed CO2 from the box down to the blower duct, where the fan mixes it into the chamber air.", n, [0.13, 0, 0], 16);
    }

    n = new T.Group(); WR(n, DROP_SEN, K.belden, 2.6, { radial: F ? 7 : 5, per: F ? 5 : 2 });
    add("sensorCable", "Sensor cable (Belden, screened)", "Grey screened multicore that runs into the chamber to the hive, where the K-30 CO2 sensor and the BME680 climate sensor hang.", n, [0, -0.15, 0], 17);
    n = new T.Group(); WR(n, [[81, -186, 42], [81, -160, 34], [81, -140, 27], [76, -118, 26], [68, -100, 28], [64, -84, 32], [63, -74, 34]], K.belden, 3, { radial: F ? 7 : 5, per: F ? 5 : 2 });
    if (F) {
      CY(n, 3.6, 7, SIL(), 62.7, -71, 34.3, "y", 8).rotation.z = 0.12;                                                   /* folded-back foil screen */
      [K.black, K.pnk, K.wht, K.gry].forEach(function (hex, i) { const y = sy([73.7, 76.25, 78.8, 81.3][i]); WR(n, [[62.5, -68, 34.5], [63 + i * 0.6, -62 - i, 33], [59, y - 0.6, 29], [sx(37.3) + 10.8, y, MZ + 3]], hex, 0.7, { per: 4 }); });
      B(n, 6, 5, 3.5, K.black, 75.5, -112, ZP + 1.75); B(n, 2.6, 10.5, 1, K.black, 72.3, -109, 30.2).rotation.z = -0.5;      /* tie mount */
    }
    add("sensorTail", "Sensor cable tail", "The stripped end of the Belden cable inside the box: foil screen folded back, ferruled cores in the stripboard's four-way terminal.", n, [0, 0, 0.37], 18);
    n = new T.Group(); WR(n, DROP_PWR, K.black, 2.1, { radial: F ? 6 : 4, per: F ? 5 : 2 });
    add("powerLead", "12 V power lead", "Twin black lead from the plug-in 12 V supply in the socket box on the post below.", n, [0, -0.15, 0], 19);
    n = new T.Group();
    [0, 1].forEach(function (i) { const d = i * 2.4; WR(n, [[sx(36.3) + 10.8, sy(10.3 + i * 3.8), MZ + 3], [61 - d, 5 - i * 4, 29], [71 - d, -8, 29], [74 - d, -45, 28], [73 - d, -75, 33], [68 - d, -95, 36.5], [66 - d, -115, 33], [70 - d, -140, 27], [73.5 - d * 0.6, -165, 34], [74.5 - d * 0.6, -186, 42]], K.black, 1.25 * wr, { radial: rad, per: F ? 5 : 2 }); });
    add("powerTail", "12 V lead tails", "The two cores of the power lead, in orange ferrules, in the stripboard's supply terminal.", n, [0, 0, 0.37], 20);
    n = new T.Group(); WR(n, DROP_BIN, K.black, 3.3, { radial: F ? 7 : 5, per: F ? 5 : 2 }); WR(n, DROP_BOUT, K.black, 3.3, { radial: F ? 7 : 5, per: F ? 5 : 2 });
    add("busCable", "RS-485 bus cables", "Buried twisted-pair cable, in and out: one leg from the previous controller or the Raspberry Pi, one on to the next controller.", n, [0, -0.15, 0], 21);

    /* bus loom: module pair, six cores from the WAGOs, two twisted triples down the right edge on tie mounts */
    n = new T.Group();
    const TRI_IN = [[122.5, 30, 26], [122, 8, 26], [115.5, -6, 23], [114, -40, 22], [114, -80, 22], [114, -113, 22]], TRI_OUT = [[120.5, 30, 25], [119.5, 8, 24], [111, -6, 22], [109.5, -40, 21.5], [109.5, -80, 21.5], [109, -105, 22], [104, -122, 25], [97, -140, 31], [89, -160, 50], [83, -176, 68], [82, -186, 72]];
    if (F) {
      twisted(n, [[54.5, 50, 34], [57, 46.5, 31], [64, 45, 29], [72, 46.5, 29]], [K.blu, K.wht], 0.65, { pitch: 9, off: 0.7 });
      WR(n, [[72, 46.5, 29], [76, 50, 29], [79.5, 45, 26], [79.5, 36.6, 21.6]], K.blu, 0.65, { per: 4 }); WR(n, [[72, 46.5, 29], [84, 52.5, 30], [96, 51, 29], [101.5, 45, 26], [101.5, 36.6, 21.6]], K.wht, 0.65, { per: 4 });
      [[63, K.org, 22, 1], [68.5, K.org, 19, 0], [85, K.blu, 15, 1], [90.5, K.blu, 12, 0], [107, K.wht, 7, 1], [112.5, K.wht, 4, 0]].forEach(function (q) { const px = q[0], h = q[2];
        WR(n, [[px, 36.6, 21.6], [px, 45 + h * 0.6, 27], [(px + 124) / 2 + 4, 50 + h, 29], [123.5, 44 + h * 0.2, 27], [q[3] ? 122.5 : 120.5, 30, q[3] ? 26 : 25]], q[1], 0.65, { per: 5 }); });
      twisted(n, TRI_IN, [K.org, K.blu, K.wht], 0.65); twisted(n, TRI_OUT, [K.org, K.wht, K.blu], 0.65);
      [-20, -40, -80, -108].forEach(function (y) { B(n, 6.5, 5, 3.4, K.black, 104.5, y, ZP + 1.7); B(n, 13, 2.6, 1, K.black, 110.5, y, 25.2); B(n, 1, 2.6, 8, K.black, 117, y, 21); });
    } else {
      WR(n, [[85, 36, 22], [92, 56, 28], [118, 52, 28], [122, 30, 26], [112, -6, 23], [112, -113, 23]], K.org, 1.7, { radial: 4, per: 2 }); WR(n, [[107, 36, 22], [110, 46, 27], [120, 40, 27], [119, 8, 24], [109, -40, 23], [109, -105, 23], [97, -140, 31], [83, -176, 66], [82, -186, 72]], K.blu, 1.5, { radial: 4, per: 2 });
    }
    WR(n, [[114, -112, 22], [113.5, -128, 26], [111.5, -150, 40], [110, -172, 55], [110, -186, 58]], K.black, 3.4, { radial: F ? 7 : 5, per: F ? 4 : 2 });
    add("loom", "Bus loom on tie mounts", "Orange, blue and white twisted cores from the WAGO connectors, tied down the right-hand edge of the back-plate to the floor glands. The short pair goes to the RS-485 module's A and B terminal.", n, [0, 0, 0.37], 22);

    /* jumper wires */
    n = new T.Group();
    const J = function (pts, hex) { WR(n, pts, hex, 0.8 * wr, { radial: rad, per: F ? 4 : 2 }); };
    const plug = function (x, y) { if (F) B(n, 2.5, 2.5, 14, K.hdr, x, y, HDRZ + 7); };
    J([[-68, 78.8, 25], [-73, 72, 25], [-72, 45, 26], [-66, 26, 34], [-56, 17, 50], [-50.6, 13.6, 53], [-50.6, 13.6, 47]], K.black); plug(-50.6, 13.6);
    J([[-68, 76.3, 25], [-71, 70, 25], [-69.5, 40, 22], [-64, 10, 20], [-62, -40, 20], [-62, -80, 20], [-58, -93, 19], [-30, -96, 19], [5, -94, 19], [22, -88, 22], [sx(26.2), -76, 28], [sx(26.2), sy(83), 30]], K.yel);
    J([[-68, 73.7, 25], [-70, 68, 25], [-67.5, 40, 22], [-62.5, 10, 20.5], [-60.2, -40, 20.5], [-60.2, -80, 20.5], [-56.5, -91, 19.5], [-30, -94, 19.5], [4, -92, 19.5], [23, -85, 22], [sx(29.8), -74, 28], [sx(29.8), sy(83), 30]], K.grn);
    J([[-68, 71.2, 26], [-76, 76, 27], [-74, 92, 30], [-55, 100, 33], [-10, 103, 34], [30, 100, 34], [42, 98, 30], [40, 91, 22]], K.red);
    if (F) {
      J([[50.7, 102, 32.5], [50, 108, 33], [42, 107, 31], [36, 98, 25], [34, 88, 21], [20, 50, 20], [-20, 34, 20], [-44, 30, 22], [-58, 24, 30], [-62, 12, 45], [-57, 3.7, 53], [-53.6, 3.7, 47]], K.pur); plug(-53.6, 3.7);
      J([[53.2, 102, 32.5], [52, 110, 33.5], [41, 109.5, 31], [34, 99, 25], [32, 88, 21], [18, 48, 20], [-20, 32, 20], [-45, 27, 22], [-61, 20, 30], [-66, 8, 45], [-60, 1.2, 53], [-53.6, 1.2, 47]], K.blu); plug(-53.6, 1.2);
      J([[55.8, 102, 32.5], [55, 112, 34], [40, 112, 31], [32, 100, 25], [30, 88, 21], [16, 46, 20], [-20, 30, 20], [-46, 24, 22], [-64, 16, 30], [-70, 2, 44], [-62, -1.4, 53], [-53.6, -1.4, 47]], K.wht); plug(-53.6, -1.4);
      J([[58.4, 102, 32.5], [58, 113.5, 34.5], [39, 114.5, 31], [30, 101, 25], [28, 88, 21], [14, 44, 20], [-5, 32, 24], [-18, 22, 40], [-22, 15, 53], [-22.9, 13.6, 47]], K.grn); plug(-22.9, 13.6);
      J([[-53.6, -6.5, 47], [-55, -6.5, 54], [-63, -9, 50], [-70, -20, 36], [-69, -38, 24], [-64.5, -60, 20.5], [-64, -80, 20], [-60, -95.5, 19], [-30, -98, 19], [6, -96, 19], [25, -89, 22], [sx(28), -78, 27], [sx(28), sy(83), 30]], K.wht); plug(-53.6, -6.5);
      J([[-53.6, -9, 47], [-56, -9.5, 54], [-65, -13, 50], [-72, -24, 36], [-71, -40, 24], [-66.5, -60, 20.5], [-66, -80, 20], [-61.5, -97.5, 19], [-30, -100, 19], [7, -98, 19], [27, -90, 22], [sx(31.6), -79, 27], [sx(31.6), sy(83), 30]], K.tan); plug(-53.6, -9);
      J([[sx(4.7), sy(42.4), MZ + 8.6], [5.5, -27, 36], [3.5, -40, 33], [3.5, -60, 31], [2.5, -76, 30], [-3, -90, 22], [-14, -92.5, 18.6], [-22, -88.5, 16.4]], K.yel);
      J([[sx(37.3) + 17.8, sy(61.1), MZ + 3], [61, -42, 28.5], [55, -36, 30], [49.3, -25, 28], [49.3, -5, 29], [48.6, 5, 32], [47.5, 12, 30.5], [44, 20, 26], [38, 25, 24], [20, 27, 26], [0, 26, 40], [-12, 18, 53], [-15.3, 13.6, 47]], K.pur); plug(-15.3, 13.6);
      J([[sx(37.3) + 17.8, sy(63.6), MZ + 3], [63, -45, 28.5], [57, -38, 30.5], [51, -25, 29], [51, -5, 30], [50.2, 5, 33], [49, 12.5, 31], [45.5, 21.5, 26.5], [38, 27, 24.5], [20, 29, 27], [1, 28, 40], [-9.5, 19, 53], [-12.7, 13.6, 47]], K.brn); plug(-12.7, 13.6);
      J([[sx(31), sy(1.2), MZ + 0.5], [sx(31.5), 22, 26], [34, 30, 22.5], [33, 40, 21]], K.yel);
    }
    J([[57.5, 36.6, 21.6], [57.5, 44, 26], [52, 47, 31], [48.5, 42, 33], [47, 30, 33], [42, 14, 38], [34, 5, 40], [25, -5, 40], [20, -14, 38], [16, -20, 36], [10.5, sy(38.6), 35], [sx(4.7), sy(38.6), MZ + 8.6]], K.org);
    add("jumpers", "Jumper wires", "Dupont leads between the Mega, the LCD's I2C backpack, the RS-485 module and the stripboard, plus the orange link from the bus connectors.", n, [0, 0, 0.37], 23);

    /* barrel plug lead: loops under the valve */
    n = new T.Group();
    CY(n, 4.3, 14, K.hdr, -10, -93, MZ + 5.5, "y", F ? 12 : 6); if (F) { CY(n, 3.3, 10, K.hdr, -10.3, -104.5, MZ + 5.5, "y", 10, 2.4); [-101, -103.5, -106, -108.5].forEach(function (y) { CY(n, 3.5, 1, K.hdr, -10.3, y, MZ + 5.5, "y", 10); }); }
    WR(n, [[sx(4.4), sy(84.6), MZ + 3], [10, -78, 30], [20.5, -96, 33.5], [23.5, -120, 34], [23, -150, 34], [14, -166, 33], [2, -166, 33], [-7, -150, 33], [-9.5, -125, 31], [-10.3, -110, 30.1]], K.black, 1.1 * wr, { radial: rad, per: F ? 5 : 2 });
    if (F) WR(n, [[sx(7), sy(84.6), MZ + 3], [13, -78, 30], [23, -96, 33.5], [26, -120, 34], [25.5, -151, 34], [15, -168.5, 33], [1, -168.5, 33], [-9.5, -151, 33], [-12, -125, 31], [-11.3, -110, 30.1]], K.pnk, 1.1, { per: 5 });
    add("dcLead", "Barrel plug lead", "Feeds the switched 12 V from the stripboard to the Mega's DC jack. The spare length hangs in a loop under the valve.", n, [0, 0, 0.37], 24);

    n = new T.Group();
    if (F) { const s = FF.sphere(1, C(K.sachet), -60 * mm, -178.5 * mm, 52 * mm, n, 14); s.scale.set(0.05, 0.0075, 0.021); B(n, 112, 0.8, 46, K.sachet, -60, -179.5, 52); B(n, 112, 1, 2, 0xe2e2dd, -60, -179.3, 31); B(n, 112, 1, 2, 0xe2e2dd, -60, -179.3, 73); }
    else B(n, 106, 11, 42, K.sachet, -60, -180, 52);
    add("desiccant", "Desiccant sachet", "Loose on the floor of the box. Keeps the air inside dry so the boards do not corrode.", n, [0, 0, 0.2], 25);

    /* lid on its hinge */
    const lid = new T.Group(); lid.name = "lid"; lid.position.set(HX, 0, HZ); lid.rotation.y = -lidOpen * 1.92;
    const lidIn = partLid(F); lidIn.position.set(-HX, 0, -HZ);

    if (F) {
      parts.forEach(function (c) { c.node = finish(c.node); g.add(c.node); });
      lid.add(finish(lidIn)); g.add(lid);
      parts.push({ id: "lid", name: "Clear hinged lid", desc: "Clear polycarbonate cover with a gasket, so the LCD can be read without opening the box. Hinged on the left and held shut by the two latches.", node: lid, explode: [0, 0, 0.52], step: 26 });
      parts.forEach(function (c) { FF.component(g, c); });
    } else {
      const all = new T.Group(); parts.forEach(function (c) { all.add(c.node); });
      g.add(finish(all)); lid.add(finish(lidIn)); g.add(lid);
    }
    /* live behaviour */
    const st = { page: 0, valve: false, t: 0 };
    const redraw = function () { drawGlow(gctx, pages[st.page], lcd, st.valve); tex.needsUpdate = true; };
    g.userData.lid = lid;
    g.userData.setLid = function (f) { lid.rotation.y = -Math.max(0, Math.min(1, f)) * 1.92; };
    g.userData.setReadout = function (a, b) { if (a) pages[0] = a.map(String); if (b) pages[1] = b.map(String); redraw(); };
    g.userData.animate = function (t) { const page = isCtrl ? Math.floor(t / 5) % 2 : 0, valve = isCtrl && (t % 5) < 0.3; if (page !== st.page || valve !== st.valve) { st.page = page; st.valve = valve; redraw(); } };
    const P = function (q) { return new T.Vector3(q[0] * mm, q[1] * mm, q[2] * mm); };
    g.userData.ports = { co2In: isCtrl ? P(CONDUIT[CONDUIT.length - 1]) : null, co2Out: isCtrl ? P(DOSE[DOSE.length - 1]) : null, sensor: P(DROP_SEN[DROP_SEN.length - 1]), power: P(DROP_PWR[DROP_PWR.length - 1]), bus: P(DROP_BIN[DROP_BIN.length - 1]) };
    g.userData.kind = isCtrl ? "ctrl" : "logger";
    return FF.shadow(g);
  }
  FF.register("controller", {
    info: { title: "CO2 controller", blurb: "Arduino Mega, data-logging shield, LCD, RS-485 module and a solenoid valve in a clear-lidded BUD enclosure. Opens up and comes apart component by component.", dims: [BW, BH, BD] },
    build: buildController
  });

  /* ------------------------------------------------------------------ traypost */
  const TW = 0.30, TH = 1.20, TF = 0.05, TT = 0.002, MOUNT_Y = 0.98;
  function buildTraypost(opts) {
    opts = opts || {};
    const F = opts.lod === "full", brackets = opts.brackets !== false, label = opts.label === undefined ? "RCBO4" : String(opts.label), label2 = opts.label2 === undefined ? "" : String(opts.label2);
    const g = new T.Group(), galv = FF.mat("galv"), parts = [];
    const add = function (id, name, desc, node, explode, step) { parts.push({ id: id, name: name, desc: desc, node: node, explode: explode, step: step }); return node; };
    let n;

    /* tray: perforated web (front face on z = 0), flanges forward, return lips */
    n = new T.Group();
    const web = new T.Shape(); web.moveTo(-TW / 2, 0); web.lineTo(TW / 2, 0); web.lineTo(TW / 2, TH); web.lineTo(-TW / 2, TH);
    const slot = function (x, y, w, h) { const p = new T.Path(); if (F) { const r = w / 2; p.moveTo(x - r, y - h / 2 + r); p.absarc(x, y - h / 2 + r, r, PI, 2 * PI, false); p.lineTo(x + r, y + h / 2 - r); p.absarc(x, y + h / 2 - r, r, 0, PI, false); } else { p.moveTo(x - w / 2, y - h / 2); p.lineTo(x + w / 2, y - h / 2); p.lineTo(x + w / 2, y + h / 2); p.lineTo(x - w / 2, y + h / 2); } web.holes.push(p); };
    const pitchY = F ? 0.05 : 0.062, nx = F ? 8 : 6, pitchX = F ? 0.0335 : 0.044, sw = F ? 0.007 : 0.0085, sh = F ? 0.026 : 0.03;
    let row = 0; for (let y = 0.055; y < TH - 0.04; y += pitchY, row++) { const k = row % 2 ? nx - 1 : nx; for (let i = 0; i < k; i++) slot((i - (k - 1) / 2) * pitchX, y, sw, sh); }
    if (F) { FF.mesh(new T.ExtrudeGeometry(web, { depth: TT, bevelEnabled: false, curveSegments: 3 }), galv, 0, 0, -TT, n);
      [1, -1].forEach(function (s) { const fl = new T.Shape(); fl.moveTo(0, 0); fl.lineTo(TF, 0); fl.lineTo(TF, TH); fl.lineTo(0, TH);
        for (let y = 0.08; y < TH - 0.04; y += 0.1) { const p = new T.Path(), r = 0.003, x = TF / 2, h = 0.022; p.moveTo(x - r, y - h / 2 + r); p.absarc(x, y - h / 2 + r, r, PI, 2 * PI, false); p.lineTo(x + r, y + h / 2 - r); p.absarc(x, y + h / 2 - r, r, 0, PI, false); fl.holes.push(p); }
        const m = FF.mesh(new T.ExtrudeGeometry(fl, { depth: TT, bevelEnabled: false, curveSegments: 3 }), galv, s * TW / 2 - (s > 0 ? 0 : TT), 0, 0, n); m.rotation.y = -PI / 2; m.position.x = s > 0 ? TW / 2 : -TW / 2 + TT; });
    } else { const sg = new T.ShapeGeometry(web); FF.mesh(sg, galv, 0, 0, 0, n); const bk = FF.mesh(sg, galv, 0, 0, -TT, n); bk.rotation.y = PI;
      [1, -1].forEach(function (s) { FF.box(TT, TH, TF, galv, s * (TW / 2 - TT / 2), TH / 2, TF / 2, n); }); }
    [1, -1].forEach(function (s) { FF.box(0.012, TH, TT, galv, s * (TW / 2 - 0.006), TH / 2, TF - TT / 2, n); });
    add("tray", "Cable-tray post", "A length of perforated galvanised return-flange cable tray stood on end, flanges forward. Everything at the chamber is bolted through its slots.", n, [0, 0, 0], 1);

    if (brackets) { n = new T.Group();
      [0.35, 1.05].forEach(function (y) { if (F) { FF.box(0.041, 0.0025, 0.3, galv, 0, y + 0.02, -0.15 - TT, n); FF.box(0.0025, 0.041, 0.3, galv, -0.02, y, -0.15 - TT, n); FF.box(0.0025, 0.041, 0.3, galv, 0.02, y, -0.15 - TT, n); } else FF.box(0.041, 0.041, 0.3, galv, 0, y, -0.15 - TT, n);
        FF.box(0.09, 0.09, 0.004, galv, 0, y, -0.302 - TT, n); if (F) { [[-0.03, 0.03], [0.03, -0.03]].forEach(function (q) { CY(n, 5, 4, ZINC(), q[0] * 1000, (y + q[1]) * 1000, -300 - 2, "z", 6); }); CY(n, 6, 3, ZINC(), 0, y * 1000, 1.5, "z", 6); } });
      add("brackets", "Stand-off brackets", "Two short struts hold the post 0.3 m off the chamber wall, clamped to the chamber frame.", n, [0, 0, -0.14], 2); }

    /* weatherproof socket box (left) */
    n = new T.Group(); const dg = FF.mat("darkGrey"), dg2 = C(0x5b6164);
    if (F) { slab(n, rr(0.15, 0.13, 0.008), 0.04, dg, 0).position.set(-0.07, 0.452, 0); slab(n, rr(0.146, 0.136, 0.016), 0.03, dg2, 0).position.set(-0.07, 0.447, 0.04); slab(n, rr(0.136, 0.124, 0.02), 0.022, dg2, 0).position.set(-0.07, 0.447, 0.07);
      B(n, 112, 26, 34, dg, -70, 371, 50); B(n, 34, 12, 8, dg2, -58, 362, 71); B(n, 150, 6, 10, dg, -70, 519, 36); [-140, 0].forEach(function (x) { CY(n, 5, 14, dg, x, 519, 36, "x", 10); });
    } else { B(n, 150, 130, 40, dg, -70, 452, 20); B(n, 144, 134, 50, dg2, -70, 447, 65); B(n, 112, 26, 34, dg, -70, 371, 50); }
    add("socket", "Weatherproof socket box", "Dark grey outdoor socket enclosure with a hinged cover. The controller's plug-in 12 V supply and the blower are plugged in here.", n, [0, 0, 0.12], 3);

    /* rotary isolator (right) */
    n = new T.Group(); const lg = C(0xc6c9c7), ix = 92.5, iy = 458;
    if (F) { slab(n, rr(0.085, 0.122, 0.006), 0.05, lg, 0).position.set(ix * mm, iy * mm, 0); slab(n, rr(0.081, 0.118, 0.006), 0.006, C(0xd0d3d1), 0).position.set(ix * mm, iy * mm, 0.05); slab(n, rr(0.062, 0.062, 0.004), 0.004, FF.mat("yellow"), 0).position.set(ix * mm, (iy - 8) * mm, 0.056);
      CY(n, 21, 9, FF.mat("red"), ix, iy - 8, 64.5, "z", 24); CY(n, 21, 5, FF.mat("red"), ix, iy - 8, 71.5, "z", 24, 17);
      const h = slab(n, rr(0.064, 0.017, 0.006), 0.016, FF.mat("red"), 0); h.position.set((ix + 9) * mm, (iy - 10.5) * mm, 0.062); h.rotation.z = -0.28;
      [42, -52].forEach(function (d) { CY(n, 3.2, 1.2, 0x9da1a2, ix, iy + d, 56.5, "z", 10); B(n, 4.4, 0.8, 0.4, K.bore, ix, iy + d, 57.2); });
      CY(n, 10, 14, lg, ix, iy - 68, 25, "y", 6); CY(n, 10, 12, lg, ix - 22, iy - 67, 25, "y", 6);
    } else { B(n, 85, 122, 56, lg, ix, iy, 28); B(n, 62, 62, 4, FF.mat("yellow"), ix, iy - 8, 58); CY(n, 21, 13, FF.mat("red"), ix, iy - 8, 66.5, "z", 10); const h = B(n, 62, 16, 14, FF.mat("red"), ix + 9, iy - 10.5, 70); h.rotation.z = -0.28; }
    const lt = FF.stdMat("traypost:label:" + label + "|" + label2, { map: FF.canvasTex(256, 64, function (ctx) { ctx.fillStyle = "#f7f7f3"; ctx.fillRect(0, 0, 256, 64); ctx.fillStyle = "#151515"; ctx.font = "bold 30px Arial, Helvetica, 'DejaVu Sans', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(label, 64, 33, 120); ctx.fillText(label2, 192, 33, 120); }), roughness: 0.6 });
    if (label) tquad(n, 30, 12, [0.02, 0.06, 0.48, 0.94], lt, ix, iy + 33, F ? 56.25 : 56.3);
    add("isolator", "Rotary isolator", "Switch-disconnector for this chamber's supply: red handle on a yellow plate, labelled with its RCBO circuit number.", n, [0, 0, 0.12], 4);
    if (label2) tquad(parts[parts.length - 2].node, 30, 12, [0.52, 0.06, 0.98, 0.94], lt, -70, 492, F ? 92.3 : 90.3);

    /* cables and conduit to the ground */
    n = new T.Group(); const blk = C(K.black), rad = F ? 7 : 5, per = F ? 4 : 2;
    const cond = [[27, 0, 11], [27, 300, 11], [27, 520, 11], [27, 597, 11]]; if (F) corrugated(n, cond, 8.5, K.black, { radial: 8, pitch: 4.5, depth: 0.9 }); else WR(n, cond, blk, 8.5, { radial: 6, per: 1 });
    WR(n, [[-95, 362, 40], [-96, 330, 30], [-98, 290, 8], [-99, 150, 6], [-98, 0, 6]], blk, 4.5, { radial: rad, per: per }); WR(n, [[-52, 362, 40], [-52, 335, 32], [-56, 290, 8], [-60, 150, 6], [-62, 0, 6]], blk, 4, { radial: rad, per: per });
    WR(n, [[92.5, 385, 25], [93, 350, 14], [95, 300, 7], [96, 150, 6.5], [97, 0, 6.5]], blk, 5.5, { radial: rad, per: per }); WR(n, [[70.5, 386, 25], [66, 372, 22], [30, 360, 26], [-20, 362, 30], [-36, 366, 40]], blk, 3.5, { radial: rad, per: per });
    if (F) [[-99, 150, 9], [-60, 150, 8], [96, 150, 10.5], [27, 250, 14], [27, 520, 14], [-98.5, 285, 9]].forEach(function (q) { B(n, q[2] * 2 + 3, 3, q[2] * 1.4 + 3, K.black, q[0], q[1], q[2] * 0.7 + 0.5); B(n, 5, 4.4, 3.2, K.black, q[0] + q[2] + 1, q[1], q[2] * 1.4 + 2); });
    add("cables", "Supply cables and bus conduit", "Mains cables drop from the isolator and the socket box to the trench. The black corrugated conduit brings the buried RS-485 bus cable up the post.", n, [0, 0, 0.06], 5);

    if (F) { parts.forEach(function (c) { c.node = finish(c.node); g.add(c.node); FF.component(g, c); }); }
    else { const all = new T.Group(); parts.forEach(function (c) { all.add(c.node); }); g.add(finish(all)); }
    const mount = new T.Object3D(); mount.name = "mount"; mount.position.set(0, MOUNT_Y, 0); g.add(mount); g.userData.mount = mount;
    g.userData.conduitTop = new T.Vector3(0.027, 0.597, 0.011);
    return FF.shadow(g);
  }
  FF.register("traypost", {
    info: { title: "Controller post", blurb: "Perforated galvanised cable tray stood on end beside the chamber, with the socket box and the red-handled isolator.", dims: [TW, TH, 0.35] },
    build: buildTraypost
  });
})();
