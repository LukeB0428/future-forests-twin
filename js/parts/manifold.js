/* Future Forests twin: the six-way CO2 flowmeter manifold.
   Origin on the ground midway between the two posts. The front (stubs, knobs, tubes) faces +z.
   build({lod: "site"|"full", inUse: [1,2,5,6]}); outlets are numbered 1 to 6 from the left end as you face the front.
   userData.hoseEnds = [{unit, pos:[x,y,z], dir:[x,0,z], radius}] is where each conduit stops in the grass, for the site lead to carry on from. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, PI = Math.PI;

  /* ---------- layout, metres ---------- */
  const POST_X = 0.5, POST_W = 0.1, POST_H = [1.64, 1.6], LEAN = 0.024;     // left post leans outward a little
  const FACE = POST_W / 2;                                                  // z of the post front faces = back of the rails
  const Y_TOP = 1.01, Y_MID = 0.9, Y_LOW = 0.45;                            // rail centre heights
  const STRUT = 0.041, D_UP = 0.021, D_LOW = 0.041;                         // strut face height, channel depths
  const RAIL_UP = [-0.6, 0.57], RAIL_LOW = [-0.52, 0.52];
  const Z0 = 0.12;                                                          // axis of header, riser and feed pipe
  const UX = [-0.425, -0.2645, -0.1235, 0.0595, 0.22, 0.375];               // stub centres, about 0.16 m apart (measured: 3 to 4 is the widest gap, it holds the feed tee)
  const TEE_X = (UX[2] + UX[3]) / 2;
  const R_CU = 0.0085, R_BEND = 0.03;
  const BODY_Z = 0.23;                                                      // flowmeter body centre, measured along the stub from the header axis
  const TUBE_Y = 0.035, TUBE_H = 0.1085;                                    // rotameter tube: base height above the stub axis, length
  const OUT_Y = -0.076;                                                     // bottom of the push-fit below the stub axis
  const R_COND = 0.0125, R_FEED = 0.012, R_THIN = 0.003;
  const DROP = [0.11, 0.03, 0.07, 0.09, 0.08, 0.13], SHIFT = [0, 0, 0, 0, 0, -0.03];   // how far the thin tube shows before the conduit starts
  const SWAY = [0.05, -0.045, 0.025, -0.03, 0.055, -0.04];                         // sideways slack in each hanging conduit
  const FACING = [-0.75, -0.45, -0.3, -0.5, -0.2, -0.6];                      // which way each printed scale faces (rad from +z)
  const REST = TUBE_Y + 0.007;                                              // ball resting on its seat
  const flowY = function (L) { return TUBE_Y + 0.011 + (L - 2) * 0.00583; };  // height of the L/min mark

  /* ---------- materials ---------- */
  const M = function (k, o) { return FF.stdMat("manifold:" + k, o); };
  const mat = {
    get cu() { return M("cuDark", { color: 0x4f3a30, roughness: 0.6, metalness: 0.6 }); },
    get cuJoint() { return M("cuJoint", { color: 0x664a3a, roughness: 0.55, metalness: 0.6 }); },
    get nickel() { return M("nickel", { color: 0xaba68c, roughness: 0.36, metalness: 0.85 }); },
    get braid() { return M("braid", { color: 0xe3e9e6, roughness: 0.3 }); },
    get rust() { return M("rust", { color: 0x8a4a2e, roughness: 0.8 }); },
    get collet() { return M("collet", { color: 0xe4e6e2, roughness: 0.5 }); },
    get hole() { return M("hole", { color: 0x0c0d0d, roughness: 1 }); },
    get postA() { return M("postA", { color: 0xaa9d82, roughness: 0.92 }); },
    get postB() { return M("postB", { color: 0xa39679, roughness: 0.92 }); },
    get postBase() { return M("postBase", { color: 0x8f8a6c, roughness: 0.95 }); },
    get glass() { return M("glass", { color: 0xe9f3f4, roughness: 0.06, transparent: true, opacity: 0.36, depthWrite: false }); }
  };

  /* ---------- small helpers ---------- */
  /* cylinder along an axis: "y" (default), "z" (rTop end toward +z) or "x" (rTop end toward +x) */
  function cyl(r, len, m, axis, x, y, z, parent, seg, rTop) {
    const c = FF.cyl(r, len, m, x, y, z, parent, seg || 12, rTop);
    if (axis === "z") c.rotation.x = PI / 2; else if (axis === "x") c.rotation.z = -PI / 2;
    return c;
  }
  function bakeAt(grp) { const b = FF.bake(grp); b.position.copy(grp.position); b.rotation.copy(grp.rotation); return b; }
  function lerp(a, b, k) { return a + (b - a) * k; }

  /* ---------- textures (two for the whole part) ---------- */
  let texInk = null, texTimber = null;
  /* ink atlas: left half is the printed rotameter scale, top right is the lever label */
  function inkTex() {
    if (texInk) return texInk;
    texInk = FF.canvasTex(256, 512, function (c, w, h) {
      c.clearRect(0, 0, w, h); c.fillStyle = "#0e0e0e";
      const DEC_LO = 0.004, DEC_H = 0.094;
      const yOf = function (L) { return (1 - (0.011 + (L - 2) * 0.00583 - DEC_LO) / DEC_H) * h; };
      for (let L = 1; L <= 15; L += 0.5) {
        const major = L % 2 === 0 && L >= 2 && L <= 14, whole = L % 1 === 0;
        c.fillRect(40, yOf(L) - (major ? 1.5 : 1), major ? 26 : (whole ? 17 : 10), major ? 3 : 2);
      }
      c.font = "bold 21px Arial, Helvetica, sans-serif"; c.textBaseline = "middle"; c.textAlign = "left";
      for (let L = 2; L <= 14; L += 2) c.fillText(String(L), 72, yOf(L) + 1);
      c.save(); c.translate(21, h * 0.47); c.rotate(-PI / 2); c.font = "bold 15px Arial, Helvetica, sans-serif"; c.textAlign = "center"; c.fillText("ARGON  L/min", 0, 0); c.restore();
      /* lever label, 128 x 256 at the top right */
      c.save(); c.translate(128, 0);
      c.font = "bold 11px Arial, Helvetica, sans-serif"; c.textAlign = "center"; c.fillText("OPEN", 34, 22); c.fillText("CLOSE", 92, 22);
      c.fillRect(52, 20, 22, 2); c.beginPath(); c.moveTo(48, 21); c.lineTo(56, 16); c.lineTo(56, 26); c.fill(); c.beginPath(); c.moveTo(78, 21); c.lineTo(70, 16); c.lineTo(70, 26); c.fill();
      c.beginPath(); c.ellipse(64, 96, 50, 30, 0, 0, PI * 2); c.fill();
      c.fillStyle = "#f4f4f0"; c.font = "bold 40px Arial, Helvetica, sans-serif"; c.fillText("CPX", 64, 99);
      c.fillStyle = "#0e0e0e"; c.font = "bold 26px Arial, Helvetica, sans-serif"; c.fillText("CE", 64, 170);
      c.fillRect(30, 200, 68, 3); c.fillRect(38, 212, 52, 3); c.fillRect(30, 224, 68, 3);
      c.restore();
      /* bottom right: a soft white glint, laid on the tubes so they read as glass */
      const gr = c.createLinearGradient(128, 0, 256, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,0.95)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gr;
      for (let y = 256; y < 512; y += 4) { const k = (y - 256) / 256, f = Math.min(1, k / 0.12, (1 - k) / 0.2); c.globalAlpha = Math.max(0, f); c.fillRect(128, y, 128, 4); }
      c.globalAlpha = 1;
    });
    return texInk;
  }
  /* rough-sawn weathered softwood, tiles along the grain */
  function timberTex() {
    if (texTimber) return texTimber;
    texTimber = FF.canvasTex(128, 512, function (c, w, h) {
      const r = FF.rng(41);
      c.fillStyle = "#b3a890"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {                                          // long grain lines, whole cycles so the tile wraps
        const x = r() * w, amp = 1 + r() * 5, k = 1 + Math.floor(r() * 2), ph = r() * 6.28, dark = r() < 0.6;
        c.strokeStyle = dark ? "rgba(86,72,52," + (0.08 + r() * 0.22).toFixed(3) + ")" : "rgba(232,222,198," + (0.08 + r() * 0.2).toFixed(3) + ")";
        c.lineWidth = 0.6 + r() * 2.4; c.beginPath();
        for (let y = 0; y <= h; y += 16) { const xx = x + Math.sin((y / h) * 6.2832 * k + ph) * amp; if (y === 0) c.moveTo(xx, y); else c.lineTo(xx, y); }
        c.stroke();
      }
      for (let y = 0; y < h; y += 7 + r() * 9) { c.fillStyle = "rgba(70,60,45," + (0.03 + r() * 0.06).toFixed(3) + ")"; c.fillRect(0, y, w, 1 + r() * 2); }   // saw marks across the grain
      for (let i = 0; i < 3; i++) {                                           // knots
        const x = 22 + r() * (w - 44), y = 60 + i * 150 + r() * 60, a = 7 + r() * 6;
        for (let j = 3; j >= 0; j--) { c.fillStyle = ["#4a3826", "#6a543a", "#8a7454", "#a39072"][j]; c.beginPath(); c.ellipse(x, y, a * (0.35 + j * 0.32), a * (0.5 + j * 0.5), 0, 0, PI * 2); c.fill(); }
      }
      for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * (h - 90) + 10; c.strokeStyle = "rgba(52,44,34,0.5)"; c.lineWidth = 0.8 + r(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 3, y + 30 + r() * 60); c.stroke(); }   // drying checks
    }, { repeat: [1, 1] });
    return texTimber;
  }

  /* ---------- posts ---------- */
  function buildPost(side, full) {
    const h = POST_H[side], grp = new T.Group(), pivot = 0.75;
    grp.position.set(side ? POST_X : -POST_X, pivot, 0);
    if (!side) grp.rotation.z = LEAN;                                         // pivots at rail height so the rails still sit on its face
    const y0 = -pivot;
    if (full) {
      const geo = new T.BoxGeometry(POST_W, h, POST_W, 1, 10, 1), p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const yy = p.getY(i) + h / 2, nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        if (Math.abs(ny) > 0.5) uv.setXY(i, 0.2 + uv.getX(i) * 0.5, 0.03 + uv.getY(i) * 0.05);
        else uv.setXY(i, uv.getX(i), uv.getY(i) * (h / 0.8) + (nx > 0.5 ? 0 : nx < -0.5 ? 0.27 : nz > 0.5 ? 0.53 : 0.71) + side * 0.4);
        const k = Math.min(1, yy / 0.3), shade = (nz < -0.5 || nx * (side ? 1 : -1) < -0.5) ? 0.93 : 1;    // damp, slightly green foot
        col[i * 3] = lerp(0.6, 1, k) * shade; col[i * 3 + 1] = lerp(0.68, 1, k) * shade; col[i * 3 + 2] = lerp(0.52, 1, k) * shade;
      }
      geo.setAttribute("color", new T.BufferAttribute(col, 3));
      FF.mesh(geo, M("timberTex", { color: 0xffffff, map: timberTex(), vertexColors: true, roughness: 0.93 }), 0, y0 + h / 2, 0, grp);
      if (!side) FF.box(0.022, 0.016, 0.002, mat.rust, -0.03, y0 + h - 0.03, FACE + 0.001, grp);   // small rusty plate at the top
    } else {
      FF.box(POST_W, 0.14, POST_W, mat.postBase, 0, y0 + 0.07, 0, grp);
      FF.box(POST_W, h - 0.14, POST_W, side ? mat.postA : mat.postB, 0, y0 + 0.14 + (h - 0.14) / 2, 0, grp);
    }
    return grp;
  }

  /* ---------- strut rail: C channel, open side to the front, slotted web against the posts, white end caps ---------- */
  function rail(parent, xa, xb, y, depth, full, fix) {
    const galv = FF.mat("galv"), L = xb - xa, xc = (xa + xb) / 2, t = 0.0025, lip = 0.0075;
    for (const s of [-1, 1]) {
      FF.box(L, t, depth, galv, xc, y + s * (STRUT / 2 - t / 2), FACE + depth / 2, parent);
      FF.box(L, lip, t, galv, xc, y + s * (STRUT / 2 - lip / 2), FACE + depth - t / 2, parent);
    }
    const web = FF.mat("galvDark"), pitch = 0.05, sw = 0.028, sh = 0.013, hs = (STRUT - sh) / 2;
    const n = Math.floor((L - 0.03) / pitch), x0 = xa + (L - (n - 1) * pitch) / 2;
    for (const s of [-1, 1]) FF.box(L, hs, t, web, xc, y + s * (sh / 2 + hs / 2), FACE + t / 2, parent);
    FF.box(x0 - sw / 2 - xa, sh, t, web, (xa + x0 - sw / 2) / 2, y, FACE + t / 2, parent);
    FF.box(xb - (x0 + (n - 1) * pitch + sw / 2), sh, t, web, (xb + x0 + (n - 1) * pitch + sw / 2) / 2, y, FACE + t / 2, parent);
    for (let k = 0; k < n - 1; k++) FF.box(pitch - sw, sh, t, web, x0 + (k + 0.5) * pitch, y, FACE + t / 2, parent);
    for (const xe of [xa - 0.002, xb + 0.002]) FF.box(0.006, STRUT + 0.005, depth + 0.004, FF.mat("whitePlastic"), xe, y, FACE + depth / 2 + 0.001, parent);
    if (full) for (const fx of fix) {                                                   // wood screws with penny washers through the web into the posts
      cyl(0.0115, 0.0016, FF.mat("steel"), "z", fx, y, FACE + t + 0.0008, parent, 14);
      cyl(0.0048, 0.003, FF.mat("galvDark"), "z", fx, y, FACE + t + 0.003, parent, 8, 0.0034);
    }
  }
  function buildUpperRails(full) {
    const g = new T.Group();
    rail(g, RAIL_UP[0], RAIL_UP[1], Y_TOP, D_UP, full, [-POST_X - 0.027, -POST_X + 0.024, POST_X - 0.02, POST_X + 0.03]);
    rail(g, RAIL_UP[0], RAIL_UP[1], Y_MID, D_UP, full, [-POST_X - 0.02, POST_X + 0.022]);
    return g;
  }
  function buildLowerRail(full) { const g = new T.Group(); rail(g, RAIL_LOW[0], RAIL_LOW[1], Y_LOW, D_LOW, full, [-POST_X + 0.022, POST_X - 0.024]); return g; }

  /* ---------- two-screw pipe clamp on a stud, with a penny washer on the strut lips ---------- */
  function clamp(parent, x, y, z, pipeR, vertical, lipZ, lining, full) {
    const g = new T.Group(); g.position.set(x, y, z); if (vertical) g.rotation.z = PI / 2; parent.add(g);
    const steel = FF.mat("steel"), back = pipeR + 0.004, gap = z - lipZ, sg = full ? 14 : 8;
    if (full) cyl(pipeR + 0.0024, 0.017, lining, "x", 0, 0, 0, g, sg);
    cyl(pipeR + 0.004, 0.012, full || lining !== FF.mat("blue") ? steel : lining, "x", 0, 0, 0, g, sg);
    for (const s of [-1, 1]) {
      FF.box(0.012, 0.011, 0.007, steel, 0, s * (pipeR + 0.009), 0, g);
      if (full) { cyl(0.0023, 0.02, steel, "z", 0, s * (pipeR + 0.0095), 0.001, g, 6); cyl(0.0042, 0.003, steel, "z", 0, s * (pipeR + 0.0095), 0.005, g, 8); }
    }
    if (full) cyl(0.0065, 0.008, steel, "z", 0, 0, -(back + 0.003), g, 6);
    cyl(0.0038, gap - back, steel, "z", 0, 0, -(back + gap) / 2, g, 6);
    if (full) cyl(0.0068, 0.006, steel, "z", 0, 0, -(gap - 0.005), g, 6);
    cyl(0.019, 0.002, FF.mat("galv"), "z", 0, 0, -(gap - 0.001), g, full ? 18 : 10);
    return g;
  }

  /* ---------- header ---------- */
  function buildHeader(full) {
    const g = new T.Group(), cu = mat.cu, sg = full ? 12 : 6;
    if (full) {
      for (const s of [-1, 1]) {                                              // swept bends into stubs 1 and 6
        const ux = s < 0 ? UX[0] : UX[5], cx = ux - s * R_BEND, cz = Z0 + R_BEND, pts = [[cx - s * 0.012, Y_TOP, Z0]];
        for (let k = 0; k <= 6; k++) { const a = -PI / 2 + s * (k / 6) * (PI / 2); pts.push([cx + Math.cos(a) * R_BEND, Y_TOP, cz + Math.sin(a) * R_BEND]); }
        pts.push([ux, Y_TOP, cz + 0.008]);
        FF.tube(pts, R_CU, cu, g, { seg: 14, radial: 10, tension: 0.5 });
      }
      const a0 = UX[0] + R_BEND - 0.004, a1 = TEE_X - 0.02, b0 = TEE_X + 0.02, b1 = UX[5] - R_BEND + 0.004;
      cyl(R_CU, a1 - a0, cu, "x", (a0 + a1) / 2, Y_TOP, Z0, g, sg);
      cyl(R_CU, b1 - b0, cu, "x", (b0 + b1) / 2, Y_TOP, Z0, g, sg);
      for (let i = 1; i <= 4; i++) {                                          // soldered tees for stubs 2 to 5
        cyl(R_CU + 0.0017, 0.04, mat.cuJoint, "x", UX[i], Y_TOP, Z0, g, sg);
        cyl(R_CU + 0.0017, 0.014, mat.cuJoint, "z", UX[i], Y_TOP, Z0 + 0.01, g, sg);
      }
    } else cyl(R_CU, UX[5] - UX[0] + 0.012, cu, "x", (UX[0] + UX[5]) / 2, Y_TOP, Z0, g, 6);
    for (const cx of [lerp(UX[0], UX[1], 0.6), lerp(UX[1], UX[2], 0.5), lerp(UX[3], UX[4], 0.5), lerp(UX[4], UX[5], 0.45)]) clamp(g, cx, Y_TOP, Z0, R_CU, false, FACE + D_UP, FF.mat("rubber"), full);
    return g;
  }

  /* ---------- one valve-and-flowmeter unit; local origin on the header axis, stub along +z ---------- */
  let handleGeo = null;
  function butterfly() {
    if (handleGeo) return handleGeo;
    const s = new T.Shape(), p = [[-0.026, -0.0105], [-0.007, -0.0055], [0.007, -0.0055], [0.026, -0.0105], [0.026, 0.0105], [0.007, 0.0055], [-0.007, 0.0055], [-0.026, 0.0105]];
    s.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) s.lineTo(p[i][0], p[i][1]); s.closePath();
    handleGeo = new T.ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: false }); handleGeo.rotateX(-PI / 2);   // thickness now along +y
    return handleGeo;
  }
  function buildUnit(i, inuse, full) {
    const u = new T.Group(); u.position.set(UX[i], Y_TOP, Z0);
    const brass = FF.mat("brass"), chrome = FF.mat("steel"), nickel = mat.nickel, black = FF.mat("blackPlastic"), red = FF.mat("red");
    const sg = full ? 14 : 8, zs = (i === 0 || i === 5) ? R_BEND : 0.012, z0 = full ? zs : 0;
    cyl(R_CU, 0.105 - z0, mat.cu, "z", 0, 0, (0.105 + z0) / 2, u, full ? 12 : 6);                     // copper stub
    if (full) cyl(0.0108, 0.01, brass, "z", 0, 0, 0.103, u, sg);                                                // compression fitting
    cyl(0.0135, 0.014, brass, "z", 0, 0, 0.114, u, 6);
    if (full) cyl(0.0112, 0.004, FF.mat("whitePlastic"), "z", 0, 0, 0.1225, u, 10);                   // PTFE tape
    cyl(0.0138, 0.011, chrome, "z", 0, 0, 0.1295, u, 6);                                              // ball valve
    cyl(0.0158, 0.026, chrome, "z", 0, 0, 0.148, u, sg);
    cyl(0.0138, 0.011, chrome, "z", 0, 0, 0.1665, u, 6);
    cyl(0.0055, 0.016, chrome, "y", 0, 0.023, 0.148, u, full ? 8 : 5);
    const hd = new T.Group(); hd.position.set(0, 0.03, 0.148); hd.rotation.y = inuse ? PI / 2 : 0; u.add(hd);     // open: wings along the pipe; shut: across it
    FF.mesh(butterfly(), red, 0, 0, 0, hd);
    cyl(0.0092, 0.011, red, "y", 0, 0.0055, 0, hd, full ? 12 : 6);
    cyl(0.006, 0.005, chrome, "y", 0, 0.0135, 0, hd, 6);
    cyl(0.012, 0.012, brass, "z", 0, 0, 0.178, u, 6);                                                 // adapter and union nut
    if (full) cyl(0.009, 0.008, brass, "z", 0, 0, 0.188, u, sg);
    cyl(0.0138, 0.014, brass, "z", 0, 0, 0.199, u, 6);
    if (full) cyl(0.0105, 0.008, brass, "z", 0, 0, 0.21, u, sg);
    const bg = new T.CylinderGeometry(0.0184, 0.0184, 0.032, 8); bg.rotateY(PI / 8);                  // chamfered block, flats up, down and sideways
    FF.mesh(bg, brass, 0, 0, BODY_Z, u).rotation.x = PI / 2;
    if (full) cyl(0.0166, 0.004, brass, "y", 0, 0.019, BODY_Z, u, 16);
    cyl(0.0152, TUBE_Y - 0.017 + 0.002, brass, "y", 0, (TUBE_Y + 0.017 + 0.002) / 2, BODY_Z, u, full ? 16 : 10);   // collar that holds the tube
    cyl(0.0075, 0.012, brass, "z", 0, 0, 0.252, u, sg);                                               // needle valve neck and knob
    if (full) cyl(0.0095, 0.005, brass, "z", 0, 0, 0.2495, u, 6);
    cyl(0.013, 0.022, black, "z", 0, 0, 0.269, u, full ? 16 : 8);
    if (full) cyl(0.013, 0.005, black, "z", 0, 0, 0.2825, u, 16, 0.0105);
    if (full) for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2, b = FF.box(0.0018, 0.0014, 0.019, black, Math.cos(a) * 0.0133, Math.sin(a) * 0.0133, 0.2685, u); b.rotation.z = a + PI / 2; }   // knurling
    cyl(0.0125, 0.022, nickel, "y", 0, -0.028, BODY_Z, u, 6);                                         // outlet adapter
    cyl(0.0098, 0.012, nickel, "y", 0, -0.045, BODY_Z, u, 6);
    cyl(0.0095, 0.02, FF.mat("greyPlastic"), "y", 0, -0.061, BODY_Z, u, sg);                          // push-fit and its collet
    if (full) cyl(0.0068, 0.005, mat.collet, "y", 0, -0.0735, BODY_Z, u, sg);
    if (full && !inuse) cyl(0.0036, 0.001, mat.hole, "y", 0, OUT_Y - 0.0003, BODY_Z, u, 8);

    /* rotameter: thick clear tube with a rounded top and a narrow bore, printed scale, steel ball */
    const prof = [[0.011, 0], [0.011, TUBE_H - 0.0095], [0.0102, TUBE_H - 0.0045], [0.0075, TUBE_H - 0.0013], [0.004, TUBE_H - 0.0003], [0.0001, TUBE_H]].map(function (p) { return new T.Vector2(p[0], p[1]); });
    const outer = new T.LatheGeometry(prof, full ? 18 : 10), bore = new T.CylinderGeometry(0.0046, 0.0042, TUBE_H - 0.012, full ? 12 : 6, 1, false);
    bore.translate(0, (TUBE_H - 0.012) / 2 + 0.002, 0);
    const tubeGeo = FF.mergeGeos([{ geo: outer }, { geo: bore }]); tubeGeo.translate(0, TUBE_Y, BODY_Z);
    let decalGeo = new T.CylinderGeometry(0.01118, 0.01118, 0.094, full ? 12 : 6, 1, true, FACING[i] - 1.2, 2.4), duv = decalGeo.attributes.uv;
    for (let k = 0; k < duv.count; k++) duv.setX(k, duv.getX(k) * 0.5);
    const parts = [decalGeo];
    for (const gl of [[-1.32, 0.42], [1.02, 0.2]]) {                                                  // glints down the edges of the tube
      const gg = new T.CylinderGeometry(0.01122, 0.01122, 0.098, full ? 3 : 1, 1, true, gl[0] - gl[1] / 2, gl[1]), guv = gg.attributes.uv;
      for (let k = 0; k < guv.count; k++) guv.setXY(k, 0.5 + guv.getX(k) * 0.5, guv.getY(k) * 0.5);
      parts.unshift(gg);
    }
    decalGeo = T.BufferGeometryUtils.mergeBufferGeometries(parts, false);
    decalGeo.translate(0, TUBE_Y + 0.004 + 0.047, BODY_Z);
    const ballGeo = new T.SphereGeometry(0.0034, full ? 12 : 6, full ? 8 : 4);
    return { grp: u, tubeGeo: tubeGeo, decalGeo: decalGeo, ballGeo: ballGeo, ballPos: [0, inuse ? REST + 0.012 : REST, BODY_Z] };
  }
  function clearMat() { return mat.glass; }
  function inkMat() { return M("ink", { color: 0xffffff, map: inkTex(), transparent: true, depthWrite: false, roughness: 0.5, side: T.DoubleSide }); }

  /* ---------- feed: tee and riser, lever valve, braided hose, white pipe ---------- */
  const Y_RISER_END = 0.842, Y_VALVE = 0.806, Y_PIPE_TOP = 0.665;
  function buildRiser(full) {
    const g = new T.Group(), sg = full ? 12 : 6;
    if (full) { cyl(R_CU + 0.0019, 0.044, mat.cuJoint, "x", TEE_X, Y_TOP, Z0, g, sg); cyl(R_CU + 0.0019, 0.016, mat.cuJoint, "y", TEE_X, Y_TOP - 0.012, Z0, g, sg); }
    cyl(R_CU, Y_TOP - 0.875, mat.cu, "y", TEE_X, (Y_TOP + 0.875) / 2, Z0, g, sg);
    cyl(R_CU, 0.875 - Y_RISER_END, FF.mat("copper"), "y", TEE_X, (0.875 + Y_RISER_END) / 2, Z0, g, sg);
    cyl(0.0135, 0.014, FF.mat("brass"), "y", TEE_X, 0.843, Z0, g, 6);
    clamp(g, TEE_X, Y_MID, Z0, R_CU, true, FACE + D_UP, FF.mat("rubber"), full);
    return g;
  }
  function buildLever(full) {
    const g = new T.Group(), nk = mat.nickel, brass = FF.mat("brass"), x = TEE_X, white = FF.mat("whitePlastic");
    if (full) cyl(0.0112, 0.003, white, "y", x, 0.8345, Z0, g, 10);
    cyl(0.0142, 0.013, nk, "y", x, 0.8265, Z0, g, 6);
    cyl(0.0168, 0.028, nk, "y", x, Y_VALVE, Z0, g, full ? 8 : 6);
    cyl(0.0142, 0.013, nk, "y", x, 0.7855, Z0, g, 6);
    cyl(0.0125, 0.014, brass, "y", x, 0.772, Z0, g, 6);
    cyl(0.0068, 0.022, brass, "y", x, 0.754, Z0, g, 8);
    cyl(0.0055, 0.016, nk, "z", x, Y_VALVE, Z0 + 0.023, g, 8);
    cyl(0.0068, 0.005, FF.mat("steel"), "z", x, Y_VALVE, Z0 + 0.0345, g, 6);
    FF.box(0.014, 0.036, 0.003, FF.mat("steel"), x, Y_VALVE + 0.012, Z0 + 0.0295, g);
    FF.box(0.02, 0.082, 0.007, white, x, Y_VALVE + 0.071, Z0 + 0.0315, g);                            // white lever, up along the pipe = open
    cyl(0.01, 0.007, white, "z", x, Y_VALVE + 0.112, Z0 + 0.0315, g, full ? 14 : 8);
    if (full) {
      const lg = new T.PlaneGeometry(0.017, 0.05), uv = lg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.5 + uv.getX(k) * 0.5, 0.5 + uv.getY(k) * 0.5);
      FF.mesh(lg, inkMat(), x, Y_VALVE + 0.083, Z0 + 0.0353, g);
    }
    return g;
  }
  function buildBraid(full) {
    const g = new T.Group(), x = TEE_X, top = 0.757, bot = Y_PIPE_TOP - 0.04, steel = FF.mat("steel");
    cyl(0.0086, top - bot, mat.braid, "y", x, (top + bot) / 2, Z0, g, full ? 14 : 8);
    if (full) for (let s = 0; s < 4; s++) {                                   // the reinforcing braid
      const pts = [], dir = s < 2 ? 1 : -1, ph = (s % 2) * PI;
      for (let k = 0; k <= 30; k++) { const a = dir * (k / 30) * PI * 2 * 3.2 + ph; pts.push([x + Math.cos(a) * 0.0086, top - 0.014 - (k / 30) * (top - 0.014 - Y_PIPE_TOP), Z0 + Math.sin(a) * 0.0086]); }
      FF.tube(pts, 0.0009, FF.mat("whitePlastic"), g, { seg: 60, radial: 4, tension: 0.5 });
    }
    cyl(0.0098, 0.009, steel, "y", x, 0.748, Z0, g, full ? 14 : 8);                                   // worm-drive clip with a wing
    FF.box(0.012, 0.009, 0.01, steel, x - 0.013, 0.748, Z0, g);
    if (full) FF.box(0.011, 0.012, 0.002, steel, x - 0.024, 0.748, Z0, g);
    return g;
  }
  function buildFeedPipe(full) {
    const g = new T.Group(), white = FF.mat("whitePlastic"), sg = full ? 16 : 8;
    cyl(R_FEED, Y_PIPE_TOP, white, "y", TEE_X, Y_PIPE_TOP / 2, Z0, g, sg);
    if (full) cyl(0.0098, 0.0012, mat.hole, "y", TEE_X, Y_PIPE_TOP + 0.0004, Z0, g, 12);
    clamp(g, TEE_X, Y_LOW, Z0, R_FEED, true, FACE + D_LOW, FF.mat("blue"), full);
    return g;
  }

  /* ---------- outlet tubes and conduits ---------- */
  function hosePath(i) {
    const tx = UX[i] + SHIFT[i], ty = Y_TOP + OUT_Y - DROP[i], z = Z0 + BODY_Z;
    const a = ((i - 2.5) / 2.5) * 0.95, dx = Math.sin(a), dz = Math.cos(a), gx = UX[i] * 0.85 + dx * 0.04, gz = 0.17, yg = R_COND + 0.001;
    const sw = SWAY[i];
    const pts = [[tx, ty, z], [tx + sw * 0.15, ty - 0.14, z - 0.006], [lerp(tx, gx, 0.3) + sw, 0.48, 0.27 + Math.abs(sw) * 0.4], [lerp(tx, gx, 0.72) + sw * 0.8, 0.22, 0.178 + sw * 0.3], [gx - dx * 0.03, 0.075, 0.152],
      [gx + dx * 0.1, 0.02, gz + dz * 0.1], [gx + dx * 0.23, yg, gz + dz * 0.23], [gx + dx * 0.36, yg, gz + dz * 0.36]];
    return { pts: pts, top: [tx, ty, z], end: pts[pts.length - 1], dir: [dx, 0, dz] };
  }
  function corrugated(pts, r, pitch, radial) {
    const curve = new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), false, "centripetal");
    const n = Math.max(8, Math.round(curve.getLength() / (pitch / 2))), fr = curve.computeFrenetFrames(n, false), pos = [], idx = [];
    for (let k = 0; k <= n; k++) {
      const c = curve.getPointAt(k / n), N = fr.normals[k], B = fr.binormals[k], rr = (k % 2) ? r : r * 0.82;
      for (let j = 0; j < radial; j++) { const a = (j / radial) * PI * 2, cs = Math.cos(a) * rr, sn = Math.sin(a) * rr; pos.push(c.x + N.x * cs + B.x * sn, c.y + N.y * cs + B.y * sn, c.z + N.z * cs + B.z * sn); }
    }
    for (let k = 0; k < n; k++) for (let j = 0; j < radial; j++) { const a = k * radial + j, b = k * radial + (j + 1) % radial, c = a + radial, d = b + radial; idx.push(a, b, c, b, d, c); }
    const c0 = curve.getPointAt(0), c1 = curve.getPointAt(1), i0 = pos.length / 3; pos.push(c0.x, c0.y, c0.z, c1.x, c1.y, c1.z);   // end caps
    for (let j = 0; j < radial; j++) { idx.push(i0, (j + 1) % radial, j); idx.push(i0 + 1, n * radial + j, n * radial + (j + 1) % radial); }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  function buildTubes(used, full) {
    const g = new T.Group();
    for (let i = 0; i < 6; i++) if (used(i)) {
      const h = hosePath(i), y0 = Y_TOP + OUT_Y + 0.006, z = Z0 + BODY_Z;
      FF.tube([[UX[i], y0, z], [UX[i], y0 - 0.02, z], [lerp(UX[i], h.top[0], 0.5), lerp(y0 - 0.02, h.top[1], 0.55), z], [h.top[0], h.top[1] + 0.005, z], [h.top[0], h.top[1] - 0.05, z - 0.001]], R_THIN, mat.collet, g, { seg: full ? 14 : 5, radial: full ? 8 : 5, tension: 0.5 });
    }
    return g;
  }
  function buildConduits(used, full) {
    const g = new T.Group(), white = FF.mat("whitePlastic");
    for (let i = 0; i < 6; i++) if (used(i)) {
      const h = hosePath(i);
      if (full) FF.mesh(corrugated(h.pts, R_COND, 0.008, 7), white, 0, 0, 0, g);
      else FF.tube(h.pts, R_COND, white, g, { seg: 26, radial: 5, tension: 0.5 });
    }
    return g;
  }

  /* the flow is pulsed: the ball jumps when the controller opens its valve, then drops back */
  function pulse(t, i) {
    const P = 2.6 + 0.23 * i, u = (((t / P + i * 0.37) % 1) + 1) % 1;
    if (u < 0.3) { const k = u / 0.3; return (1 - Math.exp(-k * 9)) * (1 + 0.14 * Math.sin(k * 40) * Math.exp(-k * 4)); }
    return Math.exp(-(u - 0.3) / 0.05);
  }
  const BOB = flowY(6) - REST;

  /* ---------- the part ---------- */
  FF.register("manifold", {
    info: { title: "CO2 flowmeter manifold", blurb: "Six-way manifold on two timber posts: each outlet has a red-handled ball valve and a brass rotameter that sets the CO2 flow to one chamber.", dims: [1.2, 1.64, 0.75] },
    build: function (opts) {
      opts = opts || {};
      const full = opts.lod === "full";
      const list = (Array.isArray(opts.inUse) ? opts.inUse : [1, 2, 5, 6]).map(Number);
      const used = function (i) { return list.indexOf(i + 1) >= 0; };
      const g = new T.Group(), balls = [], nUsed = [0, 1, 2, 3, 4, 5].filter(used).length;

      if (full) {
        const add = function (id, name, desc, grp, explode, step) { const node = bakeAt(grp); g.add(node); FF.component(g, { id: id, name: name, desc: desc, node: node, explode: explode, step: step }); return node; };
        add("post-left", "Left timber post", "Rough-sawn 100 mm post set in the ground. It leans outward a little.", buildPost(0, true), [-0.22, 0, -0.3], 1);
        add("post-right", "Right timber post", "Rough-sawn 100 mm post set in the ground, 1 m from the left one.", buildPost(1, true), [0.22, 0, -0.3], 2);
        add("rails-upper", "Upper strut rails", "Two galvanised slotted strut channels with white end caps, screwed to the post faces. The top one carries the header; the second steadies the feed riser.", buildUpperRails(true), [0, 0, -0.1], 3);
        add("rail-lower", "Lower strut rail", "Deeper strut channel at 0.45 m, used as a clip rail for the white feed pipe.", buildLowerRail(true), [0, 0, -0.1], 4);
        add("feed-pipe", "Feed pipe", "White pipe that brings CO2 up out of the trench from the tank store. A blue-lined clamp holds it to the lower rail.", buildFeedPipe(true), [0, 0, 0.12], 5);
        add("braided-hose", "Braided hose", "Short reinforced clear hose with a worm-drive clip. It joins the buried supply to the rigid pipework and takes up movement.", buildBraid(true), [0, 0.1, 0.12], 6);
        add("lever-valve", "Lever isolation valve (CPX)", "Quarter-turn ball valve with a white lever. It shuts off CO2 to the whole manifold; lever in line with the pipe means open.", buildLever(true), [0, 0.2, 0.12], 7);
        add("feed-riser", "Feed tee and riser", "Copper riser from the lever valve up to a tee in the middle of the header, between outlets 3 and 4, so both halves are fed evenly.", buildRiser(true), [0, 0.3, 0.12], 8);
        add("header", "Header pipe", "Copper header, dark with weathering, held off the top rail by four two-screw pipe clamps. It shares the CO2 between the six stubs.", buildHeader(true), [0, 0.42, 0.12], 9);
        for (let i = 0; i < 6; i++) {
          const u = buildUnit(i, used(i), true);
          const tube = FF.mesh(u.tubeGeo, clearMat(), 0, 0, 0, u.grp); tube.renderOrder = 1;
          const dec = FF.mesh(u.decalGeo, inkMat(), 0, 0, 0, u.grp); dec.renderOrder = 2;
          const ball = FF.mesh(u.ballGeo, FF.mat("steel"), u.ballPos[0], u.ballPos[1], u.ballPos[2], u.grp); ball.userData.keep = true; ball.userData.ball = true;
          const node = add("unit-" + (i + 1), "Valve and flowmeter " + (i + 1) + (used(i) ? "" : " (spare)"),
            used(i) ? "Red-handled ball valve, then a brass rotameter (argon scale, 2 to 14 L/min) with its needle valve under the black knob. Sets the CO2 flow to one enriched chamber; the ball jumps with each pulse."
              : "Spare outlet: the ball valve is shut (handle across the pipe) and the push-fit below the rotameter is empty.", u.grp, [0, 0.42, 0.4], 10 + i);
          if (used(i)) node.traverse(function (m) { if (m.userData.ball) balls.push({ mesh: m, i: i }); });
        }
        if (nUsed) add("outlet-tubes", "Outlet tubes", "Thin white tubes pushed into the grey push-fit under each flowmeter in use. They carry the metered CO2 away.", buildTubes(used, true), [0, 0.27, 0.4], 16);
        if (nUsed) add("conduits", "Corrugated conduits", "White corrugated conduit that sleeves each outlet tube down to the grass and on to the chamber controllers.", buildConduits(used, true), [0, 0.1, 0.4], 17);
        g.userData.animate = function (t) { for (const b of balls) b.mesh.position.y = REST + BOB * pulse(t, b.i); };
      } else {
        const S = new T.Group(), tubes = [], decals = [], live = [];
        for (const grp of [buildPost(0, false), buildPost(1, false), buildUpperRails(false), buildLowerRail(false), buildFeedPipe(false), buildBraid(false), buildLever(false), buildRiser(false), buildHeader(false), buildTubes(used, false), buildConduits(used, false)]) S.add(grp);
        for (let i = 0; i < 6; i++) {
          const u = buildUnit(i, used(i), false), mx = new T.Matrix4().makeTranslation(UX[i], Y_TOP, Z0);
          S.add(u.grp); u.tubeGeo.applyMatrix4(mx); u.decalGeo.applyMatrix4(mx); tubes.push({ geo: u.tubeGeo }); decals.push(u.decalGeo);
          if (used(i)) live.push({ geo: u.ballGeo, matrix: new T.Matrix4().makeTranslation(UX[i], Y_TOP + REST, Z0 + BODY_Z) });
          else FF.mesh(u.ballGeo, FF.mat("steel"), u.ballPos[0], u.ballPos[1], u.ballPos[2], u.grp);
        }
        g.add(FF.bake(S));
        const tm = FF.mesh(FF.mergeGeos(tubes), clearMat(), 0, 0, 0, g); tm.renderOrder = 1;
        const dm = FF.mesh(T.BufferGeometryUtils.mergeBufferGeometries(decals, false), inkMat(), 0, 0, 0, g); dm.renderOrder = 2;
        if (live.length) {
          const bm = FF.mesh(FF.mergeGeos(live), FF.mat("steel"), 0, 0.012, 0, g);
          g.userData.animate = function (t) { bm.position.y = BOB * pulse(t, 0); };
        }
      }

      g.userData.hoseEnds = []; g.userData.outlets = [];
      for (let i = 0; i < 6; i++) {
        g.userData.outlets.push({ unit: i + 1, inUse: used(i), pos: [UX[i], Y_TOP + OUT_Y, Z0 + BODY_Z] });
        if (used(i)) { const h = hosePath(i); g.userData.hoseEnds.push({ unit: i + 1, pos: h.end.slice(), dir: h.dir.slice(), radius: R_COND }); }
      }
      g.userData.feedBase = [TEE_X, 0, Z0];
      g.userData.lod = full ? "full" : "site";
      return FF.shadow(g);
    }
  });
})();
