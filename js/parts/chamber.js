/* Open-top chamber: 3 m x 3 m galvanised box-section frame skinned in twin-wall polycarbonate, shallow barrel-arch roof
   whose crest strip is left open (that opening is what makes it an "open-top" chamber).
   Registers "chamber".  build({ lod: "site" | "full", doorOpen: 0..1 (default 0.12), vents: true })
   Origin: footprint centre on the ground. Door face at z = +1.5 facing +z; left of the door seen from outside is -x.
   Door leaf: Object3D named "door", pivot on the right-hand jamb (x = +0.47), opens outward: door.rotation.y = k * group.userData.doorMaxAngle, k in 0..1.
   Every polycarbonate mesh (walls, gables, roof, door sheet) carries userData.skin = true.
   Measured from DSC04418/04420 (roof and gable), DSC04463 (door open), DSC04510-12 (frame from inside), DSC04379/04382 (elevations). */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T;

  /* ---- real dimensions, metres ---- */
  const W = 3.0, HALF = 1.5, EAVE = 2.0, CREST = 2.45;
  const RH = (HALF * HALF + (CREST - EAVE) * (CREST - EAVE)) / (2 * (CREST - EAVE));   // hoop outer radius, 2.725
  const YC = CREST - RH, PHI_E = Math.asin(HALF / RH);                                   // arc centre height, eave angle from the crest
  const POST = 0.05, BASE_H = 0.04, EAVE_H = 0.08, MID_Y = 1.0, MID_H = 0.06, RAIL_D = 0.04;
  const HOOP_T = 0.04, HOOP_W = 0.05, BRACE = 0.55;
  const SKIN = 0.008;                                 // twin-wall sheet thickness
  const WALL_TOP = 1.985;
  const OPEN_X = 0.6, OPEN_Z = 0.87;                  // half-size of the open crest strip (1.2 m x 1.74 m, the middle ~60 % of the length)
  const OVER_EAVE = 0.10, OVER_GABLE = 0.06;          // roof sheet overhangs
  const JAMB_X = 0.45, DOOR_W = 0.92, DOOR_BOT = 0.03, DOOR_TOP = 1.60, DOOR_T = 0.03, DOOR_MID = 0.82, DOOR_MAX = 1.9;
  const HINGE_X = 0.47, HINGE_Z = HALF + SKIN + 0.002 + DOOR_T;
  const SPAN = 0.2;                                   // metres of sheet per texture tile (8 flutes: 25 mm pitch, widened from the real 10 mm so it reads)
  const SIDE_BAYS = [[-1.5, -0.5], [-0.5, 0.5], [0.5, 1.5]];

  /* ---- materials ---- */
  let fluteTex = null;
  function mats() {
    if (!fluteTex) {
      fluteTex = FF.canvasTex(256, 4, function (c, w, h) {            // alpha map: flute ribs are denser than the cells between them
        c.fillStyle = "rgb(150,150,150)"; c.fillRect(0, 0, w, h);
        c.fillStyle = "rgb(255,255,255)"; for (let i = 0; i < 8; i++) c.fillRect(i * 32 + 13, 0, 6, h);
      });
      fluteTex.wrapS = fluteTex.wrapT = T.RepeatWrapping;
    }
    const base = FF.mat("poly"), eff = Math.min(0.62, base.opacity * 1.85), avg = 0.665;      // two layers per sheet: per-layer alpha so the pair lands near the preset
    const layer = function (e) { return (1 - Math.sqrt(1 - e)) / avg; };
    return {
      galv: FF.mat("galv"), galvD: FF.mat("galvDark"), steel: FF.mat("steel"), white: FF.mat("whitePlastic"), roof: FF.mat("polyRoof"),
      clip: FF.stdMat("chamber-clip", { color: FF.PAL.blackPlastic, roughness: 0.5, metalness: 0.6 }),
      label: FF.stdMat("chamber-label", { color: 0xd9c877, roughness: 0.8 }),
      wall: FF.stdMat("chamber-poly", { color: base.color.clone(), emissive: base.color.clone(), emissiveIntensity: 0.36, roughness: 0.25, transparent: true, opacity: layer(eff), side: T.DoubleSide, depthWrite: false, alphaMap: fluteTex }),
      door: FF.stdMat("chamber-poly-door", { color: 0xe9f0f0, emissive: 0xe9f0f0, emissiveIntensity: 0.36, roughness: 0.45, transparent: true, opacity: layer(0.72), side: T.DoubleSide, depthWrite: false, alphaMap: fluteTex })
    };
  }

  /* ---- geometry helpers ---- */
  const arcY = function (x, r) { return YC + Math.sqrt(r * r - x * x); };
  function fluteUV(geo, horizontal) {                // u runs across the flutes, in tiles of SPAN metres
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (horizontal ? p.getY(i) : p.getX(i) + p.getZ(i)) / SPAN, 0.5);
    return geo;
  }
  function slab(w, h, d, x, y, z, horizontal) { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return fluteUV(g, horizontal); }
  /* ruled strip between two point functions of s in 0..1; faces the side given by (B - A) x (direction of travel) */
  function strip(n, fA, fB) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) { const s = i / n, a = fA(s), b = fB(s); pos.push(a[0], a[1], a[2], b[0], b[1], b[2]); uv.push(s, 0, s, 1); }
    for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const onArc = function (r, a, z) { return [r * Math.sin(a), YC + r * Math.cos(a), z]; };
  /* curved roof sheet on radius r from angle a0 to a1 (measured from the crest, positive toward +x), z0..z1 */
  function arcSheet(r, a0, a1, z0, z1, n) { return strip(n, function (s) { return onArc(r, a0 + (a1 - a0) * s, z0); }, function (s) { return onArc(r, a0 + (a1 - a0) * s, z1); }); }
  /* box-section bar bent to the roof arc: outer radius r, radial depth t, width w centred on zc */
  function arcBar(r, t, a0, a1, zc, w, n) {
    const ri = r - t, z0 = zc - w / 2, z1 = zc + w / 2, A = function (s) { return a0 + (a1 - a0) * s; };
    const P = function (rad, z) { return function (s) { return onArc(rad, A(s), z); }; };
    return T.BufferGeometryUtils.mergeBufferGeometries([strip(n, P(r, z0), P(r, z1)), strip(n, P(ri, z1), P(ri, z0)), strip(n, P(r, z1), P(ri, z1)), strip(n, P(ri, z0), P(r, z0))], false);
  }
  /* twin-wall gable infill between a level bottom edge and the hoop arc, two faces t apart */
  function archSlab(xa, xb, yBot, z0, n) {
    const bot = function (z) { return function (s) { return [xa + (xb - xa) * s, yBot, z]; }; }, top = function (z) { return function (s) { const x = xa + (xb - xa) * s; return [x, arcY(x, RH) - 0.003, z]; }; };
    return [fluteUV(strip(n, bot(z0), top(z0))), fluteUV(strip(n, bot(z0 + SKIN), top(z0 + SKIN))), fluteUV(strip(1, bot(z0), bot(z0 + SKIN)))];
  }
  function strut(p, q, sx, sz, mat, parent) {        // straight box section from p to q
    const a = new T.Vector3(p[0], p[1], p[2]), b = new T.Vector3(q[0], q[1], q[2]), d = b.clone().sub(a), m = FF.mesh(new T.BoxGeometry(sx, d.length(), sz), mat, 0, 0, 0, parent);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
  }
  function skinMesh(geos, mat, parent) {
    const list = geos.map(function (g) { return g.index ? g.toNonIndexed() : g; });
    const m = new T.Mesh(list.length === 1 ? list[0] : T.BufferGeometryUtils.mergeBufferGeometries(list, false), mat); m.userData.skin = true; parent.add(m); return m;
  }

  FF.register("chamber", {
    info: { title: "Open-top chamber", blurb: "3 m x 3 m galvanised frame skinned in twin-wall polycarbonate. The crest of the arched roof is left open so the air inside stays close to outdoor conditions while the CO2 is held around the seedlings.", dims: [3.2, 2.48, 3.16] },
    build: function (opts) {
      opts = opts || {};
      const full = opts.lod === "full", vents = opts.vents !== false;
      const doorOpen = Math.max(0, Math.min(1, opts.doorOpen === undefined ? 0.12 : +opts.doorOpen));
      const M = mats(), g = new T.Group(); g.name = "chamber";
      const nArc = full ? 28 : 14, F = HALF - POST / 2;                       // F: centreline of the frame members
      const bolt = function (parent, x, y, z, nx, nz) {                     // sheet screw: through the skin into the frame, head outside
        if (!full) return; const L = nz && y > 1.7 ? 0.024 : SKIN + 0.005, m = FF.cyl(0.009, L, M.steel, x + nx * L / 2, y, z + nz * L / 2, parent, 6);
        if (nx) m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2;
      };
      const label = function (parent, x, y, z, alongZ) { if (full) FF.box(alongZ ? 0.0012 : 0.07, 0.022, alongZ ? 0.07 : 0.0012, M.label, x, y, z, parent); };   // maker's sticker near the top of each sheet

      /* ---------- frame ---------- */
      const gBase = new T.Group(), gPosts = new T.Group(), gEave = new T.Group(), gHoops = new T.Group(), gVents = new T.Group();
      const gMid = { front: new T.Group(), back: new T.Group(), left: new T.Group(), right: new T.Group() };

      // base rails: lie on the ground, the front one doubles as the door threshold
      for (const s of [-1, 1]) { FF.box(W, BASE_H, POST, M.galvD, 0, BASE_H / 2, s * F, gBase); FF.box(POST, BASE_H, W - 2 * POST, M.galvD, s * F, BASE_H / 2, 0, gBase); }

      // posts: 4 corners, 2 per side wall at 1 m bays, 2 door jambs, 2 on the back gable
      const pH = EAVE - EAVE_H - BASE_H, pY = BASE_H + pH / 2, boltY = [0.2, 0.5, 0.8, 1.25, 1.55, 1.85];
      const posts = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.push([sx * F, sz * F, sx, sz]);
      for (const sx of [-1, 1]) for (const z of [-0.5, 0.5]) posts.push([sx * F, z, sx, 0]);
      for (const x of [-JAMB_X, JAMB_X]) posts.push([x, F, 0, 1]);
      for (const x of [-0.5, 0.5]) posts.push([x, -F, 0, -1]);
      for (const p of posts) {
        FF.box(POST, pH, POST, M.galv, p[0], pY, p[1], gPosts);
        for (const y of boltY) { if (p[2]) bolt(gPosts, p[2] * HALF, y + (p[3] ? 0.03 : 0), p[1], p[2], 0); if (p[3]) bolt(gPosts, p[0], y - (p[2] ? 0.03 : 0), p[3] * HALF, 0, p[3]); }
      }

      // mid rails at 1 m, between the posts, with the black sheet clips; none across the doorway
      const midRail = function (grp, a, b, alongZ, s) {                      // a..b along the wall, s = which side (+1 / -1)
        const len = b - a, c = (a + b) / 2, f = s * (HALF - RAIL_D / 2);
        if (alongZ) FF.box(RAIL_D, MID_H, len, M.galv, f, MID_Y, c, grp); else FF.box(len, MID_H, RAIL_D, M.galv, c, MID_Y, f, grp);
        for (const k of [1 / 3, 2 / 3]) { const u = a + len * k, o = s * (HALF + 0.005);
          if (alongZ) FF.box(0.0105, 0.024, 0.034, M.clip, o, MID_Y - 0.012, u, grp); else FF.box(0.034, 0.024, 0.0105, M.clip, u, MID_Y - 0.012, o, grp); }
        for (const u of [a + 0.07, b - 0.07]) { if (alongZ) bolt(grp, s * HALF, MID_Y + 0.012, u, s, 0); else bolt(grp, u, MID_Y + 0.012, s * HALF, 0, s); }
      };
      const h = POST / 2;
      for (const s of [-1, 1]) for (const bay of [[-F + h, -0.5 - h], [-0.5 + h, 0.5 - h], [0.5 + h, F - h]]) midRail(s < 0 ? gMid.left : gMid.right, bay[0], bay[1], true, s);
      for (const bay of [[-F + h, -0.5 - h], [-0.5 + h, 0.5 - h], [0.5 + h, F - h]]) midRail(gMid.back, bay[0], bay[1], false, -1);
      for (const bay of [[-F + h, -JAMB_X - h], [JAMB_X + h, F - h]]) midRail(gMid.front, bay[0], bay[1], false, 1);

      // eave beams on the post tops and a 45 degree knee brace in each upper corner of each wall
      const eY = EAVE - EAVE_H / 2, bLo = EAVE - EAVE_H - BRACE, bHi = EAVE - EAVE_H + 0.01;
      for (const s of [-1, 1]) {
        FF.box(W, EAVE_H, POST, M.galv, 0, eY, s * F, gEave); FF.box(POST, EAVE_H, W - 2 * POST, M.galv, s * F, eY, 0, gEave);
        for (const e of [-1, 1]) {
          strut([e * (F - h), bLo, s * F], [e * (F - h - BRACE), bHi, s * F], 0.035, 0.025, M.galv, gEave);
          strut([s * F, bLo, e * (F - h)], [s * F, bHi, e * (F - h - BRACE)], 0.025, 0.035, M.galv, gEave);
        }
        for (const u of [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25]) { bolt(gEave, u, eY, s * HALF, 0, s); bolt(gEave, s * HALF, eY, u, s, 0); }
      }

      // roof hoops (two gable hoops, two inner hoops on the post lines) and the ridge bar that rides on them across the open strip
      for (const z of [F, 0.5, -0.5, -F]) FF.mesh(arcBar(RH, HOOP_T, -PHI_E, PHI_E, z, HOOP_W, nArc), M.galv, 0, 0, 0, gHoops);
      FF.box(0.04, 0.03, 2 * OPEN_Z - 0.02, M.galv, 0, CREST + 0.015, 0, gHoops);
      for (const z of [0.5, -0.5]) { FF.box(0.11, 0.05, 0.004, M.galvD, 0, CREST - 0.012, z + HOOP_W / 2 + 0.002, gHoops); FF.box(0.11, 0.05, 0.004, M.galvD, 0, CREST - 0.012, z - HOOP_W / 2 - 0.002, gHoops); }
      for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) { const a = i * PHI_E * 0.3, r = RH - HOOP_T / 2; bolt(gHoops, r * Math.sin(a), YC + r * Math.cos(a), s * HALF, 0, s); }

      // purlins either side of the crest: they carry the top edge of the flank sheets and, with the hoops, frame the three open vent bays
      if (vents) {
        const aP = Math.asin((OPEN_X - 0.02) / RH), r = RH - 0.0175;
        for (const s of [-1, 1]) for (const bay of [[-F + h, -0.5 - h], [-0.5 + h, 0.5 - h], [0.5 + h, F - h]]) {
          const m = FF.box(0.04, 0.035, bay[1] - bay[0], M.galv, s * r * Math.sin(aP), YC + r * Math.cos(aP), (bay[0] + bay[1]) / 2, gVents); m.rotation.z = -s * aP;
        }
      }

      /* ---------- polycarbonate skin ---------- */
      const gWallL = new T.Group(), gWallR = new T.Group(), gGabF = new T.Group(), gGabB = new T.Group(), gRoof = new T.Group();
      const tmpL = new T.Group(), tmpR = new T.Group(), tmpF = new T.Group(), tmpB = new T.Group();   // stickers, baked per panel set
      const wallGeos = { l: [], r: [], f: [], b: [] }, wy = WALL_TOP / 2, xs = HALF + SKIN / 2, gap = 0.003;
      for (const bay of SIDE_BAYS) {
        const len = bay[1] - bay[0] - gap + (bay[0] < 0 && bay[1] > 0 ? 0.08 : 0), c = (bay[0] + bay[1]) / 2;   // the middle sheet laps 40 mm over its neighbours at the posts
        wallGeos.l.push(slab(SKIN, WALL_TOP, len, -xs, wy, c)); wallGeos.r.push(slab(SKIN, WALL_TOP, len, xs, wy, c));
        wallGeos.b.push(slab(len, WALL_TOP, SKIN, c, wy, -xs));
        label(tmpL, -(HALF + SKIN + 0.001), 1.86, c + 0.3, true); label(tmpR, HALF + SKIN + 0.001, 1.86, c - 0.3, true); label(tmpB, c + 0.3, 1.86, -(HALF + SKIN + 0.001), false);
      }
      // door face: a fixed sheet either side of the door and one over it
      for (const s of [-1, 1]) { wallGeos.f.push(slab(HALF - JAMB_X - gap, WALL_TOP, SKIN, s * (HALF + JAMB_X) / 2, wy, xs)); label(tmpF, s * (HALF + JAMB_X) / 2 - 0.3, 1.86, HALF + SKIN + 0.001, false); }
      wallGeos.f.push(slab(2 * JAMB_X - gap, WALL_TOP - DOOR_TOP - 0.004, SKIN, 0, (WALL_TOP + DOOR_TOP + 0.004) / 2, xs)); label(tmpF, 0.12, 1.68, HALF + SKIN + 0.001, false);
      // arch infill: laps over the wall top; the middle piece hangs lower over the door bay
      const zLap = HALF + SKIN + 0.001, nA = full ? 10 : 5;
      for (const piece of [[-HALF, -0.55, 1.92], [-0.55, 0.55, 1.72], [0.55, HALF, 1.92]]) for (const ge of archSlab(piece[0], piece[1], piece[2], piece[2] < 1.9 ? zLap + 0.002 : zLap, piece[2] < 1.9 ? nA * 2 : nA)) wallGeos.f.push(ge);
      for (const ge of archSlab(-HALF, HALF, 1.92, -zLap - SKIN, nA * 3)) wallGeos.b.push(ge);

      // roof: full-width end caps, flank sheets from the eave up to the purlins, crest strip left open
      const RS = RH + 0.004, a1 = Math.asin((HALF + OVER_EAVE) / RS), aO = Math.asin(OPEN_X / RS), zEnd = HALF + OVER_GABLE, roofGeos = [];
      for (const lay of [0, SKIN]) for (const s of [-1, 1]) {                 // twin-wall: an upper and a lower face
        roofGeos.push(arcSheet(RS + 0.006 + lay, -a1, a1, s > 0 ? OPEN_Z : -zEnd, s > 0 ? zEnd : -OPEN_Z, nArc));
        roofGeos.push(arcSheet(RS + lay, s * aO, s * a1, -0.52, 0.52, nArc / 2));
        for (const e of [-1, 1]) roofGeos.push(arcSheet(RS + 0.003 + lay, s * aO, s * a1, e > 0 ? 0.48 : -OPEN_Z - 0.04, e > 0 ? OPEN_Z + 0.04 : -0.48, nArc / 2));
      }

      // roof screws with white caps along the hoops and eaves (they travel with the sheets)
      const tmpRoof = new T.Group();
      if (full) {
        const cap = function (x, z) { const a = Math.asin(x / RS), r = RS + 0.017, m = FF.cyl(0.012, 0.006, M.white, r * Math.sin(a), YC + r * Math.cos(a), z, tmpRoof, 8); m.rotation.z = -a; };
        for (const z of [F, 0.5, -0.5, -F]) for (const x of [-1.42, -1.05, -0.72, 0.72, 1.05, 1.42]) cap(x, z);
        for (const z of [F, -F]) for (const x of [-0.36, 0, 0.36]) cap(x, z);
        for (const s of [-1, 1]) for (const z of [-1.0, 0, 1.0]) cap(s * 1.47, z);
      }

      /* ---------- door leaf (local frame: hinge axis is the y axis, leaf runs toward -x, outside face at z = 0) ---------- */
      const door = new T.Object3D(); door.name = "door"; door.position.set(HINGE_X, 0, HINGE_Z); door.rotation.y = doorOpen * DOOR_MAX;
      const dTmp = new T.Group(), dz = -DOOR_T / 2, dH = DOOR_TOP - DOOR_BOT, st = 0.035, xFree = -(DOOR_W - st / 2), xMid = -DOOR_W / 2, inW = DOOR_W - 2 * st;
      for (const x of [-st / 2, xFree]) { FF.box(st, dH, DOOR_T, M.galv, x, DOOR_BOT + dH / 2, dz, dTmp); if (full) for (const y of [0.25, 0.55, 1.05, 1.3, 1.5]) FF.cyl(0.007, 0.004, M.steel, x, y + (x === xFree ? 0.12 : 0), 0.002, dTmp, 6).rotation.x = Math.PI / 2; }
      for (const y of [DOOR_BOT + st / 2, DOOR_MID, DOOR_TOP - st / 2]) FF.box(inW, st, DOOR_T, M.galv, xMid, y, dz, dTmp);
      if (full) for (const y of [0.24, 1.4]) { FF.cyl(0.009, 0.09, M.steel, 0.002, y, 0.002, dTmp, 8); FF.box(0.05, 0.07, 0.003, M.galvD, -0.026, y, 0.0015, dTmp); }
      // white lever handle on the free edge, a lever on each face
      const hy = 1.04;
      for (const s of [1, -1]) { const zf = s > 0 ? 0 : -DOOR_T;
        FF.box(0.032, 0.15, 0.006, M.white, xFree, hy, zf + s * 0.003, dTmp);
        FF.cyl(0.009, 0.04, M.white, xFree, hy + 0.03, zf + s * 0.02, dTmp, 8).rotation.x = Math.PI / 2;
        FF.box(0.12, 0.02, 0.016, M.white, xFree + 0.05, hy + 0.03, zf + s * 0.044, dTmp); }
      if (full) FF.box(0.07, 0.022, 0.0012, M.label, xMid - 0.1, DOOR_TOP - 0.12, dz + SKIN / 2 + 0.001, dTmp);
      door.add(FF.bake(dTmp));
      // door sheet: flutes run across, and it is more frosted than the walls
      const y0 = DOOR_BOT + st, y1 = DOOR_MID - st / 2, y2 = DOOR_MID + st / 2, y3 = DOOR_TOP - st;
      skinMesh([slab(inW, y1 - y0, SKIN, xMid, (y0 + y1) / 2, dz, true), slab(inW, y3 - y2, SKIN, xMid, (y2 + y3) / 2, dz, true)], M.door, door);

      /* ---------- assemble ---------- */
      if (!full) {
        const frame = new T.Group(); for (const k of [gBase, gPosts, gMid.front, gMid.back, gMid.left, gMid.right, gEave, gHoops, gVents]) frame.add(k);
        g.add(FF.bake(frame));
        skinMesh(wallGeos.l.concat(wallGeos.r, wallGeos.f, wallGeos.b), M.wall, g); skinMesh(roofGeos, M.roof, g);
        g.add(door);
      } else {
        const comp = function (id, name, desc, node, explode, step) { g.add(node); FF.component(g, { id: id, name: name, desc: desc, node: node, explode: explode, step: step }); return node; };
        const lift = 0.3, out = 0.45;
        comp("base", "Base rails", "Galvanised box-section rails laid straight on the ground, 3 m x 3 m. The front rail runs under the door as its threshold.", FF.bake(gBase), [0, 0, 0], 1);
        comp("posts", "Posts", "Twelve 50 mm posts: four corners, two on each side wall at 1 m bays, the two door jambs and two on the back gable.", FF.bake(gPosts), [0, lift, 0], 2);
        comp("mid-left", "Mid rail, left wall", "Rail at 1 m between the posts. It stiffens the wall and the black clips hold the sheets to it.", FF.bake(gMid.left), [-out, lift, 0], 3);
        comp("mid-right", "Mid rail, right wall", "Rail at 1 m between the posts. It stiffens the wall and the black clips hold the sheets to it.", FF.bake(gMid.right), [out, lift, 0], 3);
        comp("mid-back", "Mid rail, back gable", "Rail at 1 m across the back gable.", FF.bake(gMid.back), [0, lift, -out], 3);
        comp("mid-front", "Mid rails, door face", "Two short rails at 1 m, one each side of the doorway.", FF.bake(gMid.front), [0, lift, out], 3);
        comp("eave", "Eave beams and knee braces", "Beams along the post tops at 2 m, with a diagonal brace in each upper corner of every wall to keep the box square.", FF.bake(gEave), [0, 0.75, 0], 4);
        comp("hoops", "Roof hoops and ridge bar", "Four shallow arched hoops carry the roof to a 2.45 m crest. A ridge bar ties the two inner hoops across the open strip.", FF.bake(gHoops), [0, 1.25, 0], 5);
        if (vents) comp("vents", "Vent frame purlins", "Purlins either side of the crest. They carry the top edge of the roof sheets and, with the hoops, frame the three open vent bays that let the chamber breathe.", FF.bake(gVents), [0, 1.65, 0], 6);
        const panel = function (grp, geos, tmp) { skinMesh(geos, M.wall, grp); grp.add(FF.bake(tmp)); return grp; };
        comp("wall-left", "Wall sheets, left", "Three twin-wall polycarbonate sheets with vertical flutes, screwed to the outside of the frame and running down into the grass.", panel(gWallL, wallGeos.l, tmpL), [-0.95, lift, 0], 7);
        comp("wall-right", "Wall sheets, right", "Three twin-wall polycarbonate sheets with vertical flutes, screwed to the outside of the frame and running down into the grass.", panel(gWallR, wallGeos.r, tmpR), [0.95, lift, 0], 7);
        comp("gable-back", "Gable sheets, back", "Three wall sheets and an arched infill sheet that laps over the wall top.", panel(gGabB, wallGeos.b, tmpB), [0, lift, -0.95], 8);
        comp("gable-front", "Gable sheets, door face", "A fixed sheet each side of the door, one over it, and the arched infill above; its middle piece hangs lower over the door bay.", panel(gGabF, wallGeos.f, tmpF), [0, lift, 0.95], 8);
        skinMesh(roofGeos, M.roof, gRoof); gRoof.add(FF.bake(tmpRoof));
        comp("roof", "Roof sheets", "Opaque white sheets: a full-width cap at each end and a sheet down each flank to the eave. The strip along the crest between them is left open.", gRoof, [0, 2.1, 0], 9);
        comp("door", "Door", "Single leaf, 0.9 m x 1.6 m, in its own frame with one mid rail. Hinged on the right jamb, opens outward, white lever handle on the free edge.", door, [0, lift, 1.6], 10);
      }
      g.userData.doorMaxAngle = DOOR_MAX;        // to move the door later: group.getObjectByName("door").rotation.y = k * group.userData.doorMaxAngle, k in 0..1
      return FF.shadow(g);
    }
  });
})();
