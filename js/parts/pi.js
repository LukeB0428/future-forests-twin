/* Raspberry Pi bus master: the grey hinged enclosure on the tray post at chamber 12.
   Origin: centre of the enclosure's BACK face (the mounting point). The lid faces +z, hinge on the left (-x), latches on the right (+x).
   Sized against the 85 x 56 mm Pi board in video v6 (36-38 s): the box is a 200 x 300 x 130 mm ABS enclosure. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, mm = 0.001, PI = Math.PI;

  /* ---- principal dimensions (metres) ---- */
  const W = 0.2, H = 0.3, BD = 0.09, LD = 0.04;       // width, height, base depth, lid depth
  const HX = -W / 2 - 0.005;                           // hinge axis x (axis is vertical, at z = BD)
  const OPEN = 135 * PI / 180;                         // lid angle at lidOpen = 1
  const ZP = 0.0145;                                   // front face of the back-plate
  const PIX = 0.02, PIY = 0.057, ZB = ZP + 0.006 + 0.0014; // Pi board centre and top-of-PCB height
  const GLX = [0.015, 0.045], GLZ = 0.03;              // gland axes: mains, bus
  const FLOOR_IN = -(H - 0.022) / 2, FLOOR_OUT = -(H - 0.008) / 2;
  const WY = [-0.016, -0.036, -0.056], WX0 = 0.038;    // WAGO centres (y) and wire-entry face (x)
  const USBX = PIX + 0.0011, USBZ = ZB + 0.00375;      // middle USB stack, lower port

  /* ---- materials ---- */
  let MATS = null, ATLAS = null;
  function M() {
    if (MATS) return MATS;
    const s = function (k, o) { return FF.stdMat("pi:" + k, o); };
    return (MATS = {
      abs: s("abs", { color: 0xbfc5c3, roughness: 0.62 }), gasket: s("gasket", { color: 0x34383a, roughness: 0.95 }),
      plate: s("plate", { color: 0xdbd9cd, roughness: 0.7 }), plateBack: s("plateBack", { color: 0x4f5556, roughness: 0.95 }), plateField: s("plateField", { color: 0xa9adab, roughness: 0.8 }),
      gland: s("gland", { color: 0xdddfdb, roughness: 0.55 }), slot: s("slot", { color: 0x3a4144, roughness: 0.9 }),
      steel: FF.mat("steel"), galv: FF.mat("galv"), alu: FF.mat("alu"), brass: FF.mat("brass"),
      white: FF.mat("whitePlastic"), black: FF.mat("blackPlastic"), rubber: FF.mat("rubber"), orange: FF.mat("orange"), yellow: FF.mat("yellow"),
      pcb: FF.mat("pcbGreen"), dark: s("dark", { color: 0x2b2e30, roughness: 0.6 }), chip: s("chip", { color: 0x1c1f21, roughness: 0.45 }),
      beige: s("beige", { color: 0xd9d0b8, roughness: 0.6 }), tan: s("tan", { color: 0xb49a6c, roughness: 0.6 }), ind: s("ind", { color: 0x55595b, roughness: 0.7 }),
      usb3: s("usb3", { color: 0x2a62c4, roughness: 0.5 }), pad: s("pad", { color: 0x9db4c8, roughness: 0.9 }), pin: s("pinWhite", { color: 0xe9e9e2, roughness: 0.5 }),
      wBlue: s("wBlue", { color: 0x2f6fd0, roughness: 0.6 }), wBrown: s("wBrown", { color: 0x7a4a2c, roughness: 0.6 }), wWhite: s("wWhite", { color: 0xe9e9e4, roughness: 0.6 }),
      ledDim: s("ledDim", { color: 0x2f6a3c, roughness: 0.4 }), amber: s("amber", { color: 0xc79a2e, roughness: 0.4 }), ledG: FF.mat("ledGreen"),
      ledOn: s("led485on", { color: 0x4cff6a, emissive: 0x4cff6a, emissiveIntensity: 2.2 }), ledOff: s("led485off", { color: 0x1f5a2c, emissive: 0x1f5a2c, emissiveIntensity: 0.15 }),
      clearMould: s("clearMould", { color: 0xdbe6ea, roughness: 0.12, transparent: true, opacity: 0.58, depthWrite: false }),
      clearWago: s("clearWago", { color: 0xf4f6f3, roughness: 0.15, transparent: true, opacity: 0.64, depthWrite: false })
    });
  }
  /* one 512 px atlas for every printed label */
  function atlas() {
    if (ATLAS) return ATLAS;
    const tex = FF.canvasTex(512, 512, function (c) {
      c.fillStyle = "#f0f0ea"; c.fillRect(0, 0, 512, 512); c.textBaseline = "top";
      /* A: barcode sticker 0,0 - 256,96 */
      c.fillStyle = "#fbfbf7"; c.fillRect(0, 0, 256, 96); c.fillStyle = "#15171a";
      const r = FF.rng(485); let x = 16; while (x < 236) { const w = 1 + Math.floor(r() * 4); c.fillRect(x, 10, w, 50); x += w + 1 + Math.floor(r() * 4); }
      c.font = "bold 17px monospace"; c.fillText("5 012345 678900", 44, 68);
      /* B: power supply rating label 0,96 - 256,256 */
      c.fillStyle = "#f0f0ea"; c.fillRect(0, 96, 256, 160); c.fillStyle = "#8b9194";
      c.font = "bold 17px sans-serif"; c.fillText("27W USB-C Power Supply", 12, 106);
      c.font = "12px sans-serif"; c.fillText("INPUT: 100-240V~ 50/60Hz 0.75A", 12, 132); c.fillText("OUTPUT: 5.1V 5.0A / 9.0V 3.0A", 12, 149); c.fillText("12.0V 2.25A / 15.0V 1.8A", 12, 166);
      c.strokeStyle = "#8b9194"; c.lineWidth = 2; c.strokeRect(14, 196, 30, 30); c.strokeRect(21, 203, 16, 16);
      c.font = "bold 30px sans-serif"; c.fillText("CE", 58, 194); c.beginPath(); c.moveTo(124, 226); c.lineTo(124, 208); c.lineTo(140, 196); c.lineTo(156, 208); c.lineTo(156, 226); c.closePath(); c.stroke();
      c.font = "11px sans-serif"; c.fillText("For indoor use only", 170, 204); c.fillText("Model KSA-27W", 170, 219);
      /* C: board silkscreen 256,0 - 512,64 */
      c.fillStyle = "#2c7a4c"; c.fillRect(256, 0, 256, 64); c.fillStyle = "#f4f6f2";
      c.font = "bold 28px sans-serif"; c.fillText("Raspberry Pi 5", 266, 6); c.font = "13px sans-serif"; c.fillText("© Raspberry Pi 2023", 268, 42);
      /* D: SoC lid 256,64 - 384,192 */
      c.fillStyle = "#b6bcbf"; c.fillRect(256, 64, 128, 128); c.fillStyle = "#757d81";
      c.font = "bold 19px sans-serif"; c.fillText("BROADCOM", 264, 92); c.font = "15px sans-serif"; c.fillText("BCM2712", 284, 122); c.font = "11px monospace"; c.fillText("2712ZPKFSB00C1T", 268, 148);
      /* E: RP1 384,64 - 512,192 */
      c.fillStyle = "#1c1f21"; c.fillRect(384, 64, 128, 128); c.fillStyle = "#9aa1a4";
      c.font = "bold 34px sans-serif"; c.fillText("RP1", 414, 96); c.font = "12px monospace"; c.fillText("RP1-C0  2343", 404, 146); c.beginPath(); c.arc(398, 78, 4, 0, 2 * PI); c.fill();
    });
    return (ATLAS = FF.stdMat("pi:atlas", { map: tex, roughness: 0.7 }));
  }
  function label(px0, py0, px1, py1, w, h, parent) {
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (px0 + (px1 - px0) * uv.getX(i)) / 512, 1 - (py1 - (py1 - py0) * uv.getY(i)) / 512);
    const m = new T.Mesh(g, atlas()); if (parent) parent.add(m); return m;
  }

  /* ---- geometry helpers ---- */
  function rr(w, h, r, Cls) {              // rounded rectangle outline centred on the origin
    const s = new (Cls || T.Shape)(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, PI / 2, PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, PI, 1.5 * PI, false);
    return s;
  }
  function ext(shape, z0, z1, mat, parent, seg, x, y) { return FF.mesh(new T.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: seg || 3 }), mat, x || 0, y || 0, z0, parent); }
  function slab(w, h, r, z0, z1, mat, parent, seg, x, y) { return ext(rr(w, h, r), z0, z1, mat, parent, seg, x, y); }
  function ring(wo, ho, ro, wi, hi, ri, z0, z1, mat, parent, seg, x, y) { const s = rr(wo, ho, ro); s.holes.push(rr(wi, hi, ri, T.Path)); return ext(s, z0, z1, mat, parent, seg, x, y); }
  function zcyl(r, z0, z1, mat, x, y, parent, seg, rTop) { const m = FF.cyl(r, z1 - z0, mat, x, y, (z0 + z1) / 2, parent, seg || 12, rTop); m.rotation.x = PI / 2; return m; } // cylinder along z
  function baked(temp) { const o = FF.bake(temp); o.position.copy(temp.position); o.quaternion.copy(temp.quaternion); o.scale.copy(temp.scale); return o; }
  function wire(pts, r, mat, parent, seg, radial, tension) { return FF.tube(pts, r, mat, parent, { seg: seg || pts.length * 5, radial: radial || 6, tension: tension === undefined ? 0.5 : tension }); }

  /* ---- enclosure base ---- */
  function buildBase(lo) {
    const g = new T.Group(), m = M(), s = lo ? 1 : 3;
    slab(W - 0.008, H - 0.008, 0.012, 0, 0.003, m.abs, g, s);
    ring(W - 0.008, H - 0.008, 0.012, W - 0.022, H - 0.022, 0.006, 0.003, BD - 0.012, m.abs, g, s);
    if (lo) ring(W, H, 0.016, W - 0.022, H - 0.022, 0.006, BD - 0.012, BD, m.abs, g, 2);
    else {
      ring(W, H, 0.016, W - 0.022, H - 0.022, 0.006, BD - 0.012, BD - 0.004, m.abs, g, 4);        // flange
      ring(W, H, 0.016, W - 0.006, H - 0.006, 0.013, BD - 0.004, BD, m.abs, g, 4);                // outer lip
      ring(W - 0.014, H - 0.014, 0.009, W - 0.022, H - 0.022, 0.006, BD - 0.004, BD, m.abs, g, 3); // inner lip; the gasket groove lies between
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        zcyl(0.007, 0.003, 0.016, m.abs, sx * 0.08, sy * 0.13, g, 12);                            // wall-fixing posts in the corners
        zcyl(0.0028, 0.016, 0.0162, m.slot, sx * 0.08, sy * 0.13, g, 8);
        zcyl(0.005, 0.003, 0.012, m.abs, sx * 0.066, sy * 0.105, g, 10);                          // back-plate bosses
      }
    }
    for (const y of [0.095, -0.095]) {                                                            // hinge: base knuckles and pin
      for (const dy of [-0.016, 0.016]) { FF.cyl(0.0045, 0.01, m.abs, HX, y + dy, BD, g, lo ? 6 : 10); FF.box(0.007, 0.01, 0.008, m.abs, HX + 0.0035, y + dy, BD - 0.004, g); }
      if (!lo) FF.cyl(0.0018, 0.046, m.steel, HX, y, BD, g, 8);
    }
    return g;
  }

  /* ---- lid, built in lid-local coordinates: origin on the hinge axis at the parting plane ---- */
  function buildLid(lo) {
    const g = new T.Group(), m = M(), ox = -HX, s = lo ? 2 : 4;
    ring(W, H, 0.016, W - 0.012, H - 0.012, 0.012, 0, 0.012, m.abs, g, s, ox);                    // skirt
    ring(W, H, 0.016, W - 0.03, H - 0.03, 0.006, 0.012, 0.015, m.abs, g, s, ox);                  // shoulder
    ring(W - 0.01, H - 0.01, 0.014, W - 0.018, H - 0.018, 0.01, 0.015, 0.036, m.abs, g, s, ox);   // dome wall
    slab(W - 0.01, H - 0.01, 0.014, 0.036, 0.0385, m.abs, g, s, ox);                              // top
    slab(W - 0.03, H - 0.03, 0.008, 0.0385, LD, m.abs, g, lo ? 1 : 3, ox);                        // raised panel
    if (!lo) ring(W - 0.007, H - 0.007, 0.0125, W - 0.013, H - 0.013, 0.0095, -0.0025, 0.001, m.gasket, g, 3, ox); // foam gasket
    for (const y of [0.095, -0.095]) { FF.cyl(0.0045, 0.02, m.abs, 0, y, 0, g, lo ? 6 : 10); FF.box(0.009, 0.02, 0.006, m.abs, 0.0045, y, 0.004, g); }       // hinge knuckles
    for (const y of [0.085, -0.085]) { FF.box(0.004, 0.028, 0.003, m.abs, ox + W / 2 + 0.002, y, 0.006, g); if (!lo) FF.box(0.0015, 0.028, 0.006, m.abs, ox + W / 2 + 0.00325, y, 0.0045, g); } // latch catches
    return g;
  }

  /* ---- stainless draw latches on the right side of the base ---- */
  function buildLatches(open, lo) {
    const g = new T.Group(), m = M();
    for (const y of [0.085, -0.085]) {
      const pz = BD - 0.016;
      FF.box(0.008, 0.028, 0.016, m.abs, W / 2, y, BD - 0.02, g);                                 // moulded pivot lug behind the flange
      const lev = new T.Group(); lev.position.set(W / 2 + 0.0052, y, pz); g.add(lev);
      FF.box(0.0012, 0.024, 0.038, m.steel, 0, 0, -0.015, lev);                                   // lever plate, lying back along the side when closed
      const tab = FF.box(0.0012, 0.016, 0.007, m.steel, 0.0015, 0, -0.037, lev); tab.rotation.y = -0.45; // flared finger tab
      if (!lo) { for (const sy of [-1, 1]) FF.box(0.0045, 0.0012, 0.011, m.steel, -0.0022, sy * 0.0126, -0.002, lev); FF.cyl(0.0013, 0.029, m.steel, -0.0035, 0, 0, lev, 6); }
      const bail = new T.Group(); bail.position.set(0.0008, 0, -0.007); lev.add(bail);
      const L = 0.0305, dx = -0.0025;
      if (lo) { for (const sy of [-1, 1]) { const b = FF.box(0.0018, 0.0018, L, m.steel, dx / 2, sy * 0.015, L / 2, bail); b.rotation.y = Math.atan2(dx, L); } FF.box(0.0018, 0.032, 0.0018, m.steel, dx, 0, L, bail); }
      else FF.tube([[0, -0.015, 0], [dx, -0.015, L], [dx, 0.015, L], [0, 0.015, 0]], 0.001, m.steel, bail, { curve: false, seg: 18, radial: 5 });
      if (open) { lev.rotation.y = -165 * PI / 180; bail.rotation.y = -105 * PI / 180; }           // released: lever flipped forward, wire bail sticking out to the right
    }
    return g;
  }

  /* ---- galvanised slotted angle the box hangs from ---- */
  function buildMount(lo) {
    const g = new T.Group(), m = M(), w = W + 0.012, y0 = H / 2 + 0.0005;
    FF.box(w, 0.002, 0.04, m.galv, 0, y0 + 0.001, 0.02, g);
    FF.box(w, 0.04, 0.002, m.galv, 0, y0 + 0.02, 0.001, g);
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.032; FF.box(0.007, 0.02, 0.0026, m.slot, x, y0 + 0.022, 0.001, g); if (!lo) FF.box(0.014, 0.0026, 0.006, m.slot, x, y0 + 0.001, 0.024, g); }
    for (const x of [-0.08, 0.08]) { const b = FF.sphere(0.0055, m.steel, x, y0 + 0.022, 0.002, g, lo ? 6 : 10); b.scale.z = 0.55; if (!lo) { FF.box(0.006, 0.0008, 0.0006, m.slot, x, y0 + 0.022, 0.005, g); FF.box(0.0008, 0.006, 0.0006, m.slot, x, y0 + 0.022, 0.005, g); } }
    return g;
  }

  /* ---- two M20 nylon cable glands through the floor ---- */
  function buildGlands(lo) {
    const g = new T.Group(), m = M();
    for (const x of GLX) {
      FF.cyl(0.0135, 0.005, m.gland, x, FLOOR_IN + 0.0025, GLZ, g, 6);                            // locknut inside
      if (!lo) { FF.cyl(0.0098, 0.009, m.gland, x, FLOOR_IN + 0.0045, GLZ, g, 12); FF.cyl(0.0062, 0.0092, m.slot, x, FLOOR_IN + 0.0045, GLZ, g, 10); }
      FF.cyl(0.0135, 0.006, m.gland, x, FLOOR_OUT - 0.003, GLZ, g, 6);                            // body hexagon under the floor
      if (!lo) FF.cyl(0.0105, 0.008, m.gland, x, FLOOR_OUT - 0.01, GLZ, g, 12);
      const nut = FF.cyl(0.0135, 0.014, m.gland, x, FLOOR_OUT - (lo ? 0.013 : 0.021), GLZ, g, 6); nut.rotation.y = PI / 6;   // dome nut
      FF.cyl(0.0075, 0.006, m.gland, x, FLOOR_OUT - (lo ? 0.023 : 0.031), GLZ, g, lo ? 6 : 12, 0.0115);
    }
    return g;
  }
  const GL_END = FLOOR_OUT - 0.03;   // where a cable leaves the bottom of a gland

  /* cable tail hanging below the box: from inside the gland down to `tail` metres below the box bottom, easing back toward the tray */
  function tailPts(x, tail, drift) {
    const yTop = FLOOR_IN + 0.004, yEnd = Math.min(-H / 2 - tail, GL_END - 0.01), pts = [[x, yTop, GLZ], [x, GL_END + 0.004, GLZ]], n = 5, k = Math.min(1, tail / 0.3);
    for (let i = 1; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t); pts.push([x + drift * k * e, GL_END - 0.004 + (yEnd - GL_END + 0.004) * t, GLZ - 0.02 * k * e]); }
    return pts;
  }

  /* ---- perforated back-plate ---- */
  function buildPlate() {
    const g = new T.Group(), m = M(), pw = 0.143, ph = 0.221, c = 0.006, fw = 0.127, fh = 0.205, z0 = 0.012;
    const s = new T.Shape(), x = pw / 2, y = ph / 2;
    s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.lineTo(x, -y + c); s.lineTo(x, y - c); s.lineTo(x - c, y); s.lineTo(-x + c, y); s.lineTo(-x, y - c); s.lineTo(-x, -y + c); s.closePath();
    const h = new T.Path(); h.moveTo(-fw / 2, -fh / 2); h.lineTo(fw / 2, -fh / 2); h.lineTo(fw / 2, fh / 2); h.lineTo(-fw / 2, fh / 2); h.closePath(); s.holes.push(h);
    ext(s, z0, ZP, m.plate, g, 1);
    const nx = 25, ny = 41, bw = 0.0017, t = ZP - z0;
    for (let i = 1; i < nx; i++) FF.box(bw, fh, t, m.plate, -fw / 2 + i * fw / nx, 0, z0 + t / 2, g);
    for (let j = 1; j < ny; j++) FF.box(fw, bw, t, m.plate, 0, -fh / 2 + j * fh / ny, z0 + t / 2, g);
    FF.box(fw + 0.002, fh + 0.002, 0.0004, m.plateBack, 0, 0, z0 - 0.0002, g);                    // shadowed wall seen through the holes
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { zcyl(0.0032, ZP, ZP + 0.0016, m.steel, sx * 0.066, sy * 0.105, g, 10); FF.box(0.0038, 0.0007, 0.0004, m.slot, sx * 0.066, sy * 0.105, ZP + 0.0017, g); FF.box(0.0007, 0.0038, 0.0004, m.slot, sx * 0.066, sy * 0.105, ZP + 0.0017, g); }
    return g;
  }

  /* ---- Raspberry Pi 5. Board frame in mm: bx 0..85 from the SD-card end to the USB end, by 0..56 from the HDMI edge to the GPIO edge, z above the PCB top.
        On site the board is mounted with the USB and Ethernet ports pointing down, GPIO on the right. ---- */
  function boardGroup() { const g = new T.Group(); g.position.set(PIX, PIY, ZB); g.rotation.z = -PI / 2; return g; }
  function B(parent, mat, x0, x1, y0, y1, z0, z1) { return FF.box((x1 - x0) * mm, (y1 - y0) * mm, (z1 - z0) * mm, mat, ((x0 + x1) / 2 - 42.5) * mm, ((y0 + y1) / 2 - 28) * mm, (z0 + z1) / 2 * mm, parent); }
  function BC(parent, mat, r, x, y, z0, z1, seg, rTop) { return zcyl(r * mm, z0 * mm, z1 * mm, mat, (x - 42.5) * mm, (y - 28) * mm, parent, seg, rTop === undefined ? undefined : rTop * mm); }
  function buildPi() {
    const g = boardGroup(), m = M();
    slab(85 * mm, 56 * mm, 3 * mm, -1.4 * mm, 0, m.pcb, g, 3);
    const used = [];
    const part = function (mat, x0, x1, y0, y1, z0, z1) { used.push([x0 - 0.6, x1 + 0.6, y0 - 0.6, y1 + 0.6]); return B(g, mat, x0, x1, y0, y1, z0, z1); };
    for (const hp of [[3.5, 3.5], [61.5, 3.5], [3.5, 52.5], [61.5, 52.5]]) {                      // mounting holes: pad, screw, brass stand-off
      BC(g, m.brass, 3.1, hp[0], hp[1], 0, 0.06, 14); BC(g, m.steel, 2.3, hp[0], hp[1], 0.06, 1.5, 12, 1.7); B(g, m.slot, hp[0] - 1.4, hp[0] + 1.4, hp[1] - 0.25, hp[1] + 0.25, 1.5, 1.56); B(g, m.slot, hp[0] - 0.25, hp[0] + 0.25, hp[1] - 1.4, hp[1] + 1.4, 1.5, 1.56);
      BC(g, m.brass, 2.6, hp[0], hp[1], -7.4, -1.4, 6); used.push([hp[0] - 3.6, hp[0] + 3.6, hp[1] - 3.6, hp[1] + 3.6]);
    }
    /* 40-pin GPIO header */
    part(m.chip, 7.1, 57.9, 50, 55, 0, 2.5);
    for (let i = 0; i < 20; i++) for (const y of [51.23, 53.77]) B(g, m.brass, 8.05 + i * 2.54, 8.69 + i * 2.54, y - 0.32, y + 0.32, 2.5, 8.6);
    /* HDMI edge: USB-C power, two micro-HDMI, RTC battery and UART plugs */
    part(m.steel, 6.7, 15.7, -1, 6.4, 0, 3.2); B(g, m.slot, 7.5, 14.9, -1.06, -0.9, 0.7, 2.5);
    for (const c of [25.8, 39.2]) { part(m.steel, c - 3.25, c + 3.25, -1, 6.5, 0, 3); B(g, m.slot, c - 2.6, c + 2.6, -1.06, -0.9, 0.6, 2.4); }
    part(m.beige, 17.6, 21.2, 1.2, 4.6, 0, 2.6); part(m.beige, 30.6, 35, 1.2, 4.4, 0, 2.6);
    /* camera / display FPC connectors */
    for (const c of [45.4, 50.6]) { part(m.beige, c - 1.5, c + 1.5, 1.5, 16.5, 0, 2.4); B(g, m.dark, c + 0.5, c + 1.6, 1.8, 16.2, 2.4, 2.75); }
    /* SD-card end: power button, status LED, PCIe FFC connector, wireless can, SD card under the board */
    part(m.steel, -0.4, 3, 12.4, 16, 0, 1.7); B(g, m.white, -0.9, 0.6, 13.3, 15.1, 0.4, 1.3);
    used.push([0.4, 3.2, 7.9, 10.1]); const led = B(g, m.ledG, 1, 2.6, 8.5, 9.5, 0, 0.6); led.userData.keep = true;
    part(m.beige, 2.6, 6.2, 19.5, 37, 0, 2); B(g, m.dark, 2.4, 3.6, 19.8, 36.7, 2, 2.3);
    part(m.steel, 7, 19, 39, 50, 0, 1.9);
    B(g, m.steel, 1.5, 14, 22, 33.5, -2.9, -1.4); B(g, m.chip, -2.2, 9, 23.2, 32.3, -2.5, -1.75);
    /* power management: PMIC and its inductors */
    part(m.chip, 9, 13.6, 9, 13.6, 0, 0.9);
    for (const p of [[15.6, 8], [15.6, 13.2], [8.6, 15.6]]) part(m.ind, p[0], p[0] + 4.2, p[1], p[1] + 4.2, 0, 2);
    /* RAM, BCM2712 application processor, RP1 I/O controller */
    part(m.chip, 9.5, 20.5, 22.5, 36, 0, 1);
    part(m.dark, 23, 40, 21.5, 38.5, 0, 0.8); B(g, m.steel, 24, 39, 22.5, 37.5, 0.8, 1.9);
    const soc = label(256, 64, 384, 192, 11 * mm, 11 * mm, g); soc.position.set((31.5 - 42.5) * mm, (30 - 28) * mm, 1.93 * mm);
    part(m.chip, 48, 60, 24, 36, 0, 1.1);
    const rp1 = label(384, 64, 512, 192, 11.6 * mm, 11.6 * mm, g); rp1.position.set((54 - 42.5) * mm, (30 - 28) * mm, 1.13 * mm);
    const silk = label(256, 0, 512, 64, 10.4 * mm, 2.6 * mm, g); silk.position.set((38 - 42.5) * mm, (12.6 - 28) * mm, 0.03 * mm); used.push([32.3, 43.7, 10.8, 14.4]);
    /* PoE header and fan socket */
    part(m.chip, 62.2, 66.6, 12, 16.4, 0, 2.5); for (const px of [63.3, 65.5]) for (const py of [13.1, 15.3]) B(g, m.brass, px - 0.3, px + 0.3, py - 0.3, py + 0.3, 2.5, 8);
    part(m.beige, 66.9, 69.9, 41, 47.4, 0, 3.2);
    /* Gigabit Ethernet */
    used.push([66, 89, 1, 55]);
    B(g, m.steel, 67, 76, 2.2, 18.2, 0, 13.5); B(g, m.chip, 76, 76.4, 2.6, 17.8, 0.4, 13.1);
    B(g, m.steel, 76, 88, 2.2, 18.2, 0, 2.3); B(g, m.steel, 76, 88, 2.2, 18.2, 11.3, 13.5); B(g, m.steel, 76, 88, 2.2, 4.3, 2.3, 11.3); B(g, m.steel, 76, 88, 16.1, 18.2, 2.3, 11.3);
    B(g, m.brass, 77, 86.5, 6.6, 13.8, 10.4, 11); B(g, m.ledDim, 88, 88.12, 2.7, 5.2, 11.5, 13.1); B(g, m.amber, 88, 88.12, 15.2, 17.7, 11.5, 13.1);
    /* USB: two USB 3.0 next to the Ethernet jack, two USB 2.0 at the GPIO edge */
    for (const u of [[29.1, m.usb3], [47, m.chip]]) {
      const c = u[0];
      B(g, m.steel, 70.5, 76.5, c - 6.55, c + 6.55, 0, 15.6); B(g, m.chip, 76.5, 76.9, c - 6.2, c + 6.2, 0.4, 15.2);
      B(g, m.steel, 76.5, 88, c - 6.55, c + 6.55, 0, 1.1); B(g, m.steel, 76.5, 88, c - 6.55, c + 6.55, 6.4, 9.2); B(g, m.steel, 76.5, 88, c - 6.55, c + 6.55, 14.5, 15.6);
      B(g, m.steel, 76.5, 88, c - 6.55, c - 6.15, 1.1, 14.5); B(g, m.steel, 76.5, 88, c + 6.15, c + 6.55, 1.1, 14.5);
      B(g, u[1], 76.9, 87, c - 5.6, c + 5.6, 4.2, 6.1); B(g, u[1], 76.9, 87, c - 5.6, c + 5.6, 12.3, 14.2);
    }
    /* scattered passives, kept clear of everything above */
    const r = FF.rng(2712); let n = 0;
    for (let i = 0; i < 400 && n < 46; i++) {
      const big = r() < 0.35, w = big ? 1.6 : 1, d = big ? 0.8 : 0.5, rot = r() < 0.5, sx = rot ? d : w, sy = rot ? w : d, x = 2 + r() * 64, y = 2 + r() * 46;
      let ok = true; for (const u of used) if (x < u[1] && x + sx > u[0] && y < u[3] && y + sy > u[2]) { ok = false; break; }
      if (!ok) continue; const k = r(); B(g, k < 0.55 ? m.tan : (k < 0.85 ? m.chip : m.ind), x, x + sx, y, y + sy, 0, big ? 0.7 : 0.45); used.push([x - 0.5, x + sx + 0.5, y - 0.5, y + sy + 0.5]); n++;
    }
    return g;
  }

  /* ---- Raspberry Pi Active Cooler (same board frame) ---- */
  function buildCooler() {
    const g = boardGroup(), m = M();
    B(g, m.alu, 9, 32, 7, 50, 2.4, 4); B(g, m.alu, 32, 66, 17, 50, 2.4, 4); B(g, m.alu, 2.6, 9, 7, 14, 2.4, 4);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) B(g, m.alu, 10.2 + i * 3.9, 11.6 + i * 3.9, 7.6 + j * 5.35, 12 + j * 5.35, 4, 9.5);       // fin stack
    const s = rr(31 * mm, 30.5 * mm, 3.5 * mm), hole = new T.Path(); hole.absarc(0, 0, 10.8 * mm, 0, 2 * PI, true); s.holes.push(hole);
    ext(s, 4 * mm, 9.5 * mm, m.alu, g, 9, (48.5 - 42.5) * mm, (33.5 - 28) * mm);                                                                    // blower shroud
    BC(g, m.chip, 4.6, 48.5, 33.5, 4, 9.1, 14); BC(g, m.ind, 3.2, 48.5, 33.5, 9.1, 9.2, 12);
    for (let i = 0; i < 13; i++) { const a = i / 13 * 2 * PI, b = FF.box(5.6 * mm, 0.5 * mm, 4.2 * mm, m.dark, (48.5 - 42.5 + Math.cos(a) * 7.5) * mm, (33.5 - 28 + Math.sin(a) * 7.5) * mm, 6.4 * mm, g); b.rotation.z = a + 0.5; }
    for (const p of [[5.4, 10.5, 4], [64.3, 48.3, 4]]) { BC(g, m.steel, 2, p[0], p[1], p[2], p[2] + 2.4, 10); BC(g, m.pin, 2.5, p[0], p[1], p[2] + 2.4, p[2] + 3.5, 10); BC(g, m.pin, 1.2, p[0], p[1], -2.6, p[2], 8); } // sprung push pins
    B(g, m.pad, 25, 38, 23.5, 36.5, 1.9, 2.4); B(g, m.pad, 49.5, 58.5, 25.5, 34.5, 1.1, 2.4); B(g, m.pad, 9.5, 13.2, 9.4, 13.2, 0.9, 2.4);     // thermal pads
    B(g, m.white, 67.1, 69.7, 41.6, 46.8, 3.2, 4.4);                                                                                              // fan plug
    const P = function (x, y, z) { return [(x - 42.5) * mm, (y - 28) * mm, z * mm]; };
    wire([P(65.5, 21.5, 6.5), P(68.3, 23, 8.6), P(69.2, 30, 9.6), P(69.2, 38, 8.4), P(68.5, 43, 5.6), P(68.4, 44, 4.2)], 0.0007, m.rubber, g, 22, 5);
    return g;
  }

  /* ---- FTDI-type USB to RS-485 adapter: PCB moulded into a clear USB plug, short cable, three cores to the WAGOs ---- */
  function buildAdapter() {
    const g = new T.Group(), m = M(), x = USBX, z = USBZ, yT = 0.0095, yB = -0.0305;
    FF.box(0.012, 0.014, 0.0045, m.steel, x, yT + 0.007, z, g);                                    // USB-A plug
    const body = slab(0.016, yT - yB, 0.003, z - 0.0043, z + 0.0043, m.clearMould, g, 3, x, (yT + yB) / 2); body.renderOrder = 2;
    FF.box(0.0118, 0.035, 0.001, m.pcb, x, (yT + yB) / 2 + 0.0015, z - 0.0008, g);
    FF.box(0.0052, 0.0064, 0.0012, m.chip, x, -0.0125, z + 0.0003, g); FF.box(0.003, 0.004, 0.0011, m.chip, x + 0.001, -0.0235, z + 0.0003, g);
    for (const p of [[-0.0035, 0.002], [0.0035, 0.0005], [-0.003, -0.0045], [0.0038, -0.0195]]) FF.box(0.0016, 0.0008, 0.0007, m.tan, x + p[0], p[1], z + 0.0001, g);
    const led = FF.box(0.002, 0.0012, 0.0009, m.ledOn, x + 0.0028, -0.0035, z + 0.0002, g); led.userData.led485 = true; led.userData.keep = true;
    FF.cyl(0.0028, 0.0065, m.rubber, x, yB - 0.00325, z, g, 10, 0.0042); FF.cyl(0.0026, 0.004, m.rubber, x, yB - 0.0085, z, g, 10);
    const y0 = yB - 0.0095, e = WX0 + 0.0015, ze = 0.02;
    wire([[x - 0.0009, y0, z], [x + 0.0003, y0 - 0.005, z - 0.0004], [x + 0.0045, y0 - 0.004, z - 0.0016], [0.029, -0.034, 0.0225], [0.0315, -0.018, 0.0212], [0.034, WY[0] + 0.0048, 0.0203], [0.0365, WY[0] + 0.0056, ze], [e, WY[0] + 0.0056, ze]], 0.0006, m.orange, g, 40, 5);
    wire([[x, y0, z], [x + 0.0007, y0 - 0.006, z - 0.0006], [x + 0.005, y0 - 0.006, z - 0.0021], [0.03, -0.036, 0.022], [0.034, WY[1] + 0.0048, 0.0205], [0.0365, WY[1] + 0.0056, ze], [e, WY[1] + 0.0056, ze]], 0.0006, m.yellow, g, 36, 5);
    wire([[x + 0.0009, y0, z], [x + 0.0014, y0 - 0.007, z - 0.0006], [x + 0.006, y0 - 0.011, z - 0.0026], [0.033, WY[2] + 0.0054, 0.0205], [0.0365, WY[2] + 0.0056, ze], [e, WY[2] + 0.0056, ze]], 0.0006, m.rubber, g, 30, 5);
    return g;
  }

  /* ---- three WAGO 221-413 lever connectors on an orange mounting carrier ---- */
  function buildWago() {
    const g = new T.Group(), m = M(), z0 = ZP + 0.002;
    FF.box(0.0325, 0.062, 0.002, m.orange, 0.05375, -0.036, ZP + 0.001, g);                        // carrier base
    FF.box(0.0035, 0.062, 0.0075, m.orange, 0.06825, -0.036, ZP + 0.00375, g);                     // back rail
    for (const y of [-0.0058, -0.026, -0.046, -0.0662]) FF.box(0.0185, 0.0012, 0.0045, m.orange, WX0 + 0.00925, y, z0 + 0.00225, g);      // dividers
    zcyl(0.003, ZP + 0.002, ZP + 0.0034, m.steel, 0.0625, -0.026, g, 10); zcyl(0.003, ZP + 0.002, ZP + 0.0034, m.steel, 0.0625, -0.046, g, 10);
    const geos = [];
    for (const y of WY) {
      for (const sy of [-1, 1]) { FF.box(0.0085, 0.0022, 0.0062, m.orange, 0.0612, y + sy * 0.0055, z0 + 0.0031, g); FF.box(0.0022, 0.005, 0.0062, m.orange, 0.0578, y + sy * 0.0055, z0 + 0.0031, g); } // snap arms
      const hg = new T.BoxGeometry(0.0185, 0.0186, 0.0083); hg.translate(WX0 + 0.00925, y, z0 + 0.00415); geos.push(hg);
      FF.box(0.003, 0.0165, 0.0022, m.steel, WX0 + 0.0085, y, z0 + 0.0026, g);                     // busbar seen through the housing
      for (const dy of [-0.0056, 0, 0.0056]) {
        FF.box(0.0122, 0.0048, 0.0028, m.orange, WX0 + 0.0121, y + dy, z0 + 0.0072, g);            // lever
        FF.box(0.0022, 0.0048, 0.0052, m.orange, WX0 + 0.0174, y + dy, z0 + 0.0048, g);            // lever heel
        FF.box(0.0004, 0.0032, 0.0032, m.slot, WX0 - 0.0001, y + dy, z0 + 0.0035, g);              // wire entry
      }
    }
    const hm = new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries(geos, false), m.clearWago); hm.renderOrder = 2; g.add(hm);
    return g;
  }

  /* ---- power: trailing socket on the mains lead, white USB-C supply plugged into it ---- */
  const SOC = { x0: -0.074, x1: -0.014, y0: -0.089, y1: -0.042, z0: 0.02, z1: 0.068 }, BRK = { x0: -0.076, x1: -0.024, y0: -0.138, y1: -0.09, z0: 0.022, z1: 0.064 };
  function upright(shape, y0, y1, mat, parent, x, z, seg) { const e = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: seg || 4 }), mat); e.rotation.x = -PI / 2; e.position.set(x, y0, z); parent.add(e); return e; }
  function buildPsu() {
    const g = new T.Group(), m = M(), cx = (BRK.x0 + BRK.x1) / 2, cz = (BRK.z0 + BRK.z1) / 2;
    upright(rr(BRK.x1 - BRK.x0, BRK.z1 - BRK.z0, 0.007), BRK.y0, BRK.y1, m.white, g, cx, cz, 4);
    FF.box(0.0064, 0.016, 0.004, m.brass, cx, BRK.y1 + 0.008, cz + 0.011, g); for (const sx of [-1, 1]) FF.box(0.0064, 0.016, 0.004, m.brass, cx + sx * 0.011, BRK.y1 + 0.008, cz - 0.011, g).rotation.y = PI / 2;
    const lab = label(0, 96, 256, 256, 0.04, 0.025, g); lab.position.set(cx, BRK.y0 + 0.016, BRK.z1 + 0.0002);
    FF.box(0.003, 0.006, 0.006, m.white, BRK.x0 - 0.0015, -0.126, cz, g);                          // lead strain relief
    /* USB-C lead: out of the brick, three turns round it, up the left wall and into the Pi's power socket */
    const pts = [[BRK.x0 - 0.002, -0.126, cz], [BRK.x0 - 0.0045, -0.1205, cz + 0.001]], a = 0.03, b = 0.025, turns = 3.125, N = 44;
    const f = function (c) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 0.7); };
    for (let i = 0; i <= N; i++) { const t = i / N, th = PI + t * turns * 2 * PI; pts.push([cx + a * f(Math.cos(th)), -0.114 + 0.016 * t, cz + b * f(Math.sin(th))]); }
    const px = PIX - 0.028, py = PIY + 0.0313, pz = ZB + 0.0016;                                   // USB-C power socket on the board
    pts.push([-0.08, -0.088, 0.024], [-0.084, -0.07, 0.026], [-0.0845, -0.03, 0.028], [-0.084, 0.03, 0.028], [-0.079, 0.066, 0.027], [-0.066, 0.084, 0.0255], [-0.05, py + 0.0003, 0.0242], [px - 0.03, py, pz]);
    wire(pts, 0.0018, m.white, g, 230, 6, 0.5);
    FF.box(0.022, 0.011, 0.0064, m.white, px - 0.0115, py, pz, g); FF.box(0.0065, 0.0083, 0.0025, m.steel, px + 0.0028, py, pz, g);
    const sr = FF.cyl(0.0019, 0.007, m.white, px - 0.026, py, pz, g, 8, 0.0032); sr.rotation.z = -PI / 2;
    return g;
  }
  function buildMains(tail) {
    const g = new T.Group(), m = M(), cx = (SOC.x0 + SOC.x1) / 2, cz = (SOC.z0 + SOC.z1) / 2;
    upright(rr(SOC.x1 - SOC.x0, SOC.z1 - SOC.z0, 0.012), SOC.y0, SOC.y1, m.white, g, cx, cz, 5);
    FF.box(0.016, 0.022, 0.022, m.white, SOC.x1 + 0.008, -0.073, 0.044, g);                        // cord grip
    for (const dy of [-0.006, 0.006]) FF.box(0.012, 0.0012, 0.0226, m.gland, SOC.x1 + 0.008, -0.073 + dy, 0.044, g);
    const lab = label(0, 0, 256, 96, 0.036, 0.0135, g); lab.rotation.x = -PI / 2; lab.position.set(cx + 0.002, SOC.y1 + 0.0002, cz + 0.008);
    const x = GLX[0];
    wire([[x, FLOOR_IN + 0.003, GLZ], [x - 0.0005, -0.12, 0.036], [0.01, -0.104, 0.052], [0, -0.094, 0.068], [-0.018, -0.09, 0.0725], [-0.045, -0.09, 0.0725], [-0.068, -0.089, 0.067], [-0.08, -0.078, 0.056], [-0.0815, -0.06, 0.048], [-0.08, -0.042, 0.042],
      [-0.07, -0.033, 0.036], [-0.045, -0.031, 0.031], [-0.015, -0.032, 0.032], [0.006, -0.037, 0.038], [0.0145, -0.05, 0.043], [0.013, -0.064, 0.044], [0.007, -0.072, 0.044], [-0.003, -0.073, 0.044]], 0.0035, m.rubber, g, 96, 8, 0.5);
    wire(tailPts(x, tail, -0.012), 0.0035, m.rubber, g, 14, 8, 0.4);
    return g;
  }
  /* ---- RS-485 bus: outdoor Cat6 up through the right-hand gland, three cores into the WAGOs ---- */
  function buildBus(tail) {
    const g = new T.Group(), m = M(), x = GLX[1], yj = -0.124, e = WX0 + 0.0015, ze = 0.02;
    wire(tailPts(x, tail, 0.006).concat([[x, yj, GLZ]]), 0.0032, m.rubber, g, 16, 8, 0.4);
    const cols = [m.wBlue, m.wWhite, m.wBrown];
    for (let j = 0; j < 3; j++) { const dx = (j - 1) * 0.0012, xr = 0.0318 - j * 0.0014, yt = WY[j] - 0.0056;
      wire([[x + dx, yj - 0.004, GLZ], [x + dx, yj + 0.004, GLZ - 0.0005], [x - 0.001 + dx, -0.112, 0.027], [0.038 + dx, -0.095, 0.0215], [xr + 0.0008, -0.08, 0.0188], [xr, yt - 0.009, 0.0186], [xr + 0.0016, yt - 0.0018, 0.0194], [0.036, yt, ze], [e, yt, ze]], 0.0006, cols[j], g, 44, 5);
    }
    wire([[x - 0.0012, yj + 0.001, GLZ], [x - 0.003, yj + 0.006, GLZ + 0.002], [x - 0.0045, yj + 0.004, GLZ + 0.0045]], 0.00055, m.orange, g, 8, 4);   // spare pair, cut back
    return g;
  }

  /* ---- cheap interior for the site version when the lid is open ---- */
  function buildSiteInterior(g) {
    const m = M();
    FF.box(0.143, 0.221, 0.0025, m.plate, 0, 0, ZP - 0.00125, g); FF.box(0.127, 0.205, 0.0006, m.plateField, 0, 0, ZP + 0.0002, g);
    const b = boardGroup(); g.add(b);
    B(b, m.pcb, 0, 85, 0, 56, -1.4, 0); B(b, m.alu, 9, 32, 7, 50, 2.4, 9.5); B(b, m.alu, 32, 66, 17, 50, 2.4, 9.5); BC(b, m.chip, 10.5, 48.5, 33.5, 9.5, 9.7, 8);
    B(b, m.steel, 67, 88, 2.2, 18.2, 0, 13.5); B(b, m.steel, 70.5, 88, 22.5, 35.7, 0, 15.6); B(b, m.steel, 70.5, 88, 40.4, 53.6, 0, 15.6); B(b, m.chip, 7.1, 57.9, 50, 55, 0, 8);
    FF.box(0.0325, 0.062, 0.002, m.orange, 0.05375, -0.036, ZP + 0.001, g); for (const y of WY) FF.box(0.0185, 0.0175, 0.009, m.orange, WX0 + 0.00925, y, ZP + 0.0065, g);
    FF.box(0.014, 0.04, 0.007, m.ledDim, USBX, -0.01, USBZ, g);
    FF.box(SOC.x1 - SOC.x0, SOC.y1 - SOC.y0, SOC.z1 - SOC.z0, m.white, (SOC.x0 + SOC.x1) / 2, (SOC.y0 + SOC.y1) / 2, (SOC.z0 + SOC.z1) / 2, g);
    FF.box(BRK.x1 - BRK.x0, BRK.y1 - BRK.y0, BRK.z1 - BRK.z0, m.white, (BRK.x0 + BRK.x1) / 2, (BRK.y0 + BRK.y1) / 2, (BRK.z0 + BRK.z1) / 2, g);
    FF.tube([[-0.078, -0.1, 0.03], [-0.0845, -0.03, 0.028], [-0.084, 0.03, 0.028], [-0.072, 0.08, 0.026], [-0.01, PIY + 0.0313, ZB + 0.0016]], 0.0018, m.white, g, { seg: 10, radial: 4 });
    FF.tube([[GLX[0], FLOOR_IN, GLZ], [0.012, -0.06, 0.04], [-0.03, -0.031, 0.034], [-0.08, -0.05, 0.045], [-0.06, -0.089, 0.07], [0, -0.09, 0.07]], 0.0035, m.rubber, g, { seg: 12, radial: 4 });
    FF.tube([[GLX[1], FLOOR_IN, GLZ], [0.034, -0.08, 0.02], [0.033, -0.02, 0.02]], 0.0012, m.wBlue, g, { seg: 4, radial: 3 });
  }

  FF.register("pi", {
    info: { title: "Raspberry Pi bus master", blurb: "Raspberry Pi 5 in a grey hinged enclosure on the tray post at chamber 12. It polls the five field controllers over the buried RS-485 cable and logs their readings.", dims: [W, H, BD + LD] },
    build(opts) {
      opts = opts || {};
      const full = opts.lod === "full", open = Math.max(0, Math.min(1, +opts.lidOpen || 0));
      const mount = opts.mount !== false;
      const mainsTail = opts.mainsTail === undefined ? (full ? 0.07 : 0.2) : +opts.mainsTail, busTail = opts.busTail === undefined ? (full ? 0.07 : 0.5) : +opts.busTail;
      const g = new T.Group(), lid = new T.Group(); lid.name = "lid"; lid.position.set(HX, 0, BD); lid.rotation.y = -open * OPEN;

      if (!full) {
        const st = new T.Group(), m = M();
        st.add(buildBase(true), buildLatches(open > 0.02, true), buildGlands(true)); if (mount) st.add(buildMount(true));
        FF.tube(tailPts(GLX[0], mainsTail, -0.012), 0.0035, m.rubber, st, { seg: 8, radial: 5 }); FF.tube(tailPts(GLX[1], busTail, 0.006), 0.0032, m.rubber, st, { seg: 8, radial: 5 });
        if (open > 0) buildSiteInterior(st);
        g.add(FF.bake(st)); lid.add(FF.bake(buildLid(true))); g.add(lid);
        return FF.shadow(g);
      }

      const add = function (temp, c) { const node = baked(temp); g.add(node); c.node = node; FF.component(g, c); return node; };
      if (mount) add(buildMount(false), { id: "mount", name: "Mounting angle", desc: "Galvanised slotted angle bolted to the cable-tray post. The enclosure hangs from it against the tray.", explode: [0, 0.03, -0.06], step: 1 });
      add(buildBase(false), { id: "base", name: "Enclosure base", desc: "Light grey ABS weatherproof enclosure, 200 x 300 x 130 mm, with a gasket groove round the rim. Keeps the Pi dry on the post all year.", explode: [0, 0, 0], step: 2 });
      add(buildLatches(open > 0.02, false), { id: "latches", name: "Stainless draw latches", desc: "Two over-centre wire latches on the right edge pull the lid down onto its gasket. No tools needed to open the box.", explode: [0.07, 0, 0], step: 3 });
      add(buildGlands(false), { id: "glands", name: "M20 cable glands", desc: "Two nylon compression glands in the floor seal the mains lead and the bus cable where they enter.", explode: [0, -0.06, 0], step: 4 });
      add(buildPlate(), { id: "backplate", name: "Perforated back-plate", desc: "Grid mounting plate screwed to four bosses in the base. Everything inside is fixed to it, so nothing is drilled through the enclosure.", explode: [0, 0, 0.13], step: 5 });
      add(buildPi(), { id: "pi5", name: "Raspberry Pi 5", desc: "The bus master. Every few seconds it asks each of the five field controllers for its CO2, temperature and valve state over RS-485, stores the answers on its own card and uploads them to the cloud database.", explode: [0, 0, 0.19], step: 6 });
      add(buildWago(), { id: "wago", name: "WAGO 221 lever connectors", desc: "Three 3-way lever connectors on an orange carrier join the adapter's A, B and ground cores to the field cable. Lifting a lever isolates the bus for fault-finding.", explode: [0, 0, 0.19], step: 7 });
      add(buildBus(busTail), { id: "bus", name: "RS-485 bus cable", desc: "Outdoor Cat6 that runs in the buried trench to the five controllers. One twisted pair carries the data lines A and B, another core the signal ground.", explode: [0, 0, 0.19], step: 8 });
      add(buildCooler(), { id: "cooler", name: "Active Cooler", desc: "Clip-on aluminium heatsink with a small blower, held by two sprung push pins. Keeps the Pi from throttling inside a sealed box in the sun.", explode: [0, 0, 0.25], step: 9 });
      const ad = add(buildAdapter(), { id: "rs485", name: "USB RS-485 adapter", desc: "FTDI-type USB to RS-485 converter plugged into the Pi. Its green LED flickers each time the Pi polls a controller.", explode: [0, 0, 0.25], step: 10 });
      add(buildMains(mainsTail), { id: "mains", name: "Mains lead and trailing socket", desc: "230 V flex from the socket on the post, through the left gland, to a single trailing socket inside the box. The spare length is looped round the socket.", explode: [0, 0, 0.25], step: 11 });
      add(buildPsu(), { id: "psu", name: "USB-C power supply", desc: "27 W plug-top supply in the trailing socket. Its white lead is coiled round the brick and runs up the left wall to the Pi's USB-C power input.", explode: [0, 0, 0.25], step: 12 });
      lid.add(FF.bake(buildLid(false))); g.add(lid);
      FF.component(g, { id: "lid", name: "Enclosure lid", desc: "Opaque hinged lid with a foam gasket. Hinged on the left, latched on the right.", node: lid, explode: [0, 0, 0.33], step: 13 });

      /* the adapter LED: one double blink (request, reply) per field controller, five controllers, then a rest until the next 5 s poll */
      let led = null; ad.traverse(function (o) { if (o.userData && o.userData.led485) led = o; });
      const m = M();
      g.userData.animate = function (t) {
        if (!led) return; const p = ((t % 5) + 5) % 5, q = p % 0.4;
        led.material = (p < 2 && (q < 0.05 || (q > 0.11 && q < 0.19))) ? m.ledOn : m.ledOff;
      };
      return FF.shadow(g);
    }
  });
})();
