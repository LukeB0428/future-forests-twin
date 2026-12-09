/* Future Forests twin: buildings. Registers "shed", "cabin", "tankstore" and "mainsboard".
   Units are metres, y is up. Origins and facings are given in each part's comment. Only THREE and FF are used. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T, M = FF.mat, SM = FF.stdMat, PI = Math.PI;

  /* ------------------------------------------------------------------ small helpers */
  function grp(parent, x, y, z, ry) { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (ry) g.rotation.y = ry; if (parent) parent.add(g); return g; }
  function cylX(r, len, mat, x, y, z, parent, seg, rTop) { const m = FF.cyl(r, len, mat, x, y, z, parent, seg, rTop); m.rotation.z = -PI / 2; return m; }   // axis along x (top end toward +x)
  function cylZ(r, len, mat, x, y, z, parent, seg, rTop) { const m = FF.cyl(r, len, mat, x, y, z, parent, seg, rTop); m.rotation.x = PI / 2; return m; }    // axis along z (top end toward +z)
  function rbox(w, h, d, mat, x, y, z, parent, rx, ry, rz) { const m = FF.box(w, h, d, mat, x, y, z, parent); m.rotation.set(rx || 0, ry || 0, rz || 0); return m; }
  /* box stretched between two points (used for braces, levers) */
  function beam(a, b, w, d, mat, parent) {
    const va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]), len = va.distanceTo(vb);
    const m = FF.box(w, len, d, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, parent);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vb.sub(va).normalize()); return m;
  }
  /* pipe with hard runs and rounded bends: pts [[x,y,z],...] */
  function bentTube(pts, r, bend, mat, parent, radial, segPer) {
    const v = pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), cp = new T.CurvePath(); let prev = v[0];
    for (let i = 1; i < v.length - 1; i++) {
      const a = v[i - 1], b = v[i], c = v[i + 1], d1 = Math.min(bend, a.distanceTo(b) * 0.45), d2 = Math.min(bend, b.distanceTo(c) * 0.45);
      const p1 = b.clone().add(a.clone().sub(b).normalize().multiplyScalar(d1)), p2 = b.clone().add(c.clone().sub(b).normalize().multiplyScalar(d2));
      cp.add(new T.LineCurve3(prev, p1)); cp.add(new T.QuadraticBezierCurve3(p1, b, p2)); prev = p2;
    }
    cp.add(new T.LineCurve3(prev, v[v.length - 1]));
    const m = new T.Mesh(new T.TubeGeometry(cp, (v.length - 1) * (segPer || 8), r, radial || 8, false), mat); if (parent) parent.add(m); return m;
  }
  /* Bake a group, then merge the meshes bake() leaves separate (textured, glass) by material, so each material costs one draw call. */
  function finish(root) {
    const out = FF.bake(root), by = {};
    out.children.slice().forEach(function (m) { if (!m.isMesh || m.material.vertexColors) return; (by[m.material.uuid] = by[m.material.uuid] || { mat: m.material, list: [] }).list.push(m); });
    Object.keys(by).forEach(function (k) {
      const e = by[k], geos = e.list.map(function (m) {
        m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrix);
        const c = new T.BufferGeometry(); c.setAttribute("position", g.attributes.position); c.setAttribute("normal", g.attributes.normal); c.setAttribute("uv", g.attributes.uv); return c;
      });
      e.list.forEach(function (m) { out.remove(m); });
      out.add(new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries(geos, false), e.mat));
    });
    return out;
  }
  function keep(m) { m.userData.keep = true; return m; }
  /* site: everything baked together. full: each component group baked on its own and registered for the take-apart view. */
  function assemble(root, comps, full, defs) {
    if (!full) return finish(root);
    const out = new T.Group();
    defs.forEach(function (d) { if (!comps[d[0]]) return; const node = finish(comps[d[0]]); out.add(node); FF.component(out, { id: d[0], name: d[1], desc: d[2], node: node, explode: d[3], step: d[4] }); });
    return out;
  }

  /* ------------------------------------------------------------------ shared materials */
  const mats = {
    glass: function () { return SM("bld-glass", { color: 0x2c3a42, roughness: 0.08, metalness: 0.4 }); },
    pine: function () { return [SM("bld-pine-a", { color: 0xcf9c62, roughness: 0.8 }), SM("bld-pine-b", { color: 0xc8935a, roughness: 0.8 }), SM("bld-pine-c", { color: 0xd1a068, roughness: 0.8 }), SM("bld-pine-d", { color: 0xc5905a, roughness: 0.8 })]; },
    pineShadow: function () { return SM("bld-pine-shadow", { color: 0x7d5a36, roughness: 0.9 }); },
    pineTrim: function () { return SM("bld-pine-trim", { color: 0xd9ad76, roughness: 0.8 }); },
    grey: function () { return [SM("bld-grey-a", { color: 0x8f887c, roughness: 0.9 }), SM("bld-grey-b", { color: 0x8a8376, roughness: 0.9 }), SM("bld-grey-c", { color: 0x969083, roughness: 0.9 }), SM("bld-grey-d", { color: 0x8c867b, roughness: 0.9 })]; },
    greyShadow: function () { return SM("bld-grey-shadow", { color: 0x565046, roughness: 0.95 }); },
    greyTrim: function () { return SM("bld-grey-trim", { color: 0xaaa497, roughness: 0.9 }); }
  };

  /* Horizontal board cladding on one wall. Local frame: the wall runs along x (centred), y from 0 to h, the outside faces +z; z = 0 is the outer
     face of the backing sheet and boards stand proud of it. openings: [{a, b, y0, y1}] in local x / y. gable: rise of a triangular top. */
  function cladWall(o) {
    const g = new T.Group(), L = o.len, t = o.t || 0.02, bt = o.backT || 0.02, gap = o.gap === undefined ? 0.008 : o.gap, ops = o.openings || [], r = o.rng;
    const n = Math.round(o.h / o.course), ch = o.h / n, pick = function () { return o.tones[Math.floor(r() * o.tones.length) % o.tones.length]; };
    if (!ops.length) FF.box(L, o.h, bt, o.back, 0, o.h / 2, -bt / 2, g);
    for (let i = 0; i < n; i++) {
      const y0 = i * ch, yc = y0 + ch / 2; let iv = [[-L / 2, L / 2]];
      for (const op of ops) { if (yc <= op.y0 || yc >= op.y1) continue; const nx = []; for (const s of iv) { if (op.b <= s[0] || op.a >= s[1]) nx.push(s); else { if (op.a > s[0]) nx.push([s[0], op.a]); if (op.b < s[1]) nx.push([op.b, s[1]]); } } iv = nx; }
      for (const s of iv) { const w = s[1] - s[0]; if (w < 0.01) continue;
        FF.box(w, ch - gap, t, pick(), (s[0] + s[1]) / 2, y0 + (ch - gap) / 2, t / 2, g);
        if (ops.length) FF.box(w, ch, bt, o.back, (s[0] + s[1]) / 2, yc, -bt / 2, g); }
    }
    if (o.gable) {
      const R = o.gable, tri = new T.Shape(); tri.moveTo(-L / 2, o.h); tri.lineTo(L / 2, o.h); tri.lineTo(0, o.h + R); tri.closePath();
      FF.mesh(new T.ExtrudeGeometry(tri, { depth: bt, bevelEnabled: false }), o.back, 0, 0, -bt, g);
      const m = Math.ceil(R / ch);
      for (let j = 0; j < m; j++) {
        const ya = j * ch, yb = Math.min(R - 0.004, ya + ch - gap), wa = (L / 2) * (1 - ya / R), wb = (L / 2) * (1 - yb / R); if (yb - ya < 0.01) break;
        const s = new T.Shape(); s.moveTo(-wa, o.h + ya); s.lineTo(wa, o.h + ya); s.lineTo(wb, o.h + yb); s.lineTo(-wb, o.h + yb); s.closePath();
        FF.mesh(new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }), pick(), 0, 0, 0, g);
      }
    }
    return g;
  }

  /* Pitched sheet roof with ribs running down the slope. Local frame: ridge along z. half = half span to the outer wall face, eaveY = wall top. */
  function ribRoof(o) {
    const g = new T.Group(), p = Math.atan2(o.rise, o.half), run = o.half + o.overE, S = run / Math.cos(p), th = 0.014, L = o.len, ridgeY = o.eaveY + o.rise;
    for (const s of [1, -1]) {
      const sl = new T.Group(); sl.position.set(s * run / 2, ridgeY - (run / 2) * Math.tan(p), 0); sl.rotation.z = -s * p; g.add(sl);
      FF.box(S, th, L, o.mat, 0, th / 2, 0, sl);
      const n = Math.floor((L - 0.05) / o.ribSp), z0 = -n * o.ribSp / 2;
      for (let i = 0; i <= n; i++) {
        if (o.round) { const m = FF.mesh(new T.CylinderGeometry(o.ribW / 2, o.ribW / 2, S, 6, 1, true), o.mat, 0, th, z0 + i * o.ribSp, sl); m.rotation.z = PI / 2; m.scale.set(o.ribH / (o.ribW / 2), 1, 1); }
        else FF.box(S, o.ribH, o.ribW, o.mat, 0, th + o.ribH / 2, z0 + i * o.ribSp, sl);
      }
      for (const e of [1, -1]) FF.box(S + 0.02, 0.11, 0.022, o.trim, 0, -0.045, e * (L / 2 - 0.011), sl);                 // barge boards
      FF.box(0.022, 0.1, L, o.trim, s * (S / 2 - 0.011), -0.05, 0, sl);                                                       // fascia
      FF.box(0.17, 0.01, L + 0.02, o.cap || o.mat, -s * (S / 2 - 0.08), th + o.ribH + 0.006, 0, sl);                           // ridge capping, one leaf per slope
    }
    return g;
  }

  /* A framed window. Local frame as cladWall: centred on x, y from 0, outside +z. bars: [nx, ny] panes. */
  function windowUnit(parent, x, y, w, h, o) {
    const g = grp(parent, x, y, 0), f = o.frame, fw = o.fw || 0.045, d = o.depth || 0.05, z = o.z || 0.012;
    FF.box(w, fw, d, f, 0, fw / 2, z, g); FF.box(w, fw, d, f, 0, h - fw / 2, z, g);
    FF.box(fw, h - 2 * fw, d, f, -w / 2 + fw / 2, h / 2, z, g); FF.box(fw, h - 2 * fw, d, f, w / 2 - fw / 2, h / 2, z, g);
    keep(FF.box(w - 2 * fw, h - 2 * fw, 0.006, mats.glass(), 0, h / 2, z, g));
    const nx = (o.bars || [1, 1])[0], ny = (o.bars || [1, 1])[1], bw = 0.022;
    for (let i = 1; i < nx; i++) FF.box(bw, h - 2 * fw, d * 0.7, f, -w / 2 + fw + (w - 2 * fw) * i / nx, h / 2, z, g);
    for (let j = 1; j < ny; j++) FF.box(w - 2 * fw, bw, d * 0.7, f, 0, fw + (h - 2 * fw) * j / ny, z, g);
    if (o.sill) FF.box(w + 0.06, 0.025, d + 0.04, f, 0, -0.012, z + 0.02, g);
    return g;
  }

  /* ================================================================== SHED
     Origin at footprint centre on the ground. Ridge runs along z. The door (eaves) side faces +x.
     +z gable carries the white notice and has the cable-drum table beyond it; the pipes lean on the -z gable. */
  FF.register("shed", {
    info: { title: "Tool shed", blurb: "Pine shiplap apex shed by the west hedge: tools, spare pipe and the site notice.", dims: [2.44, 2.35, 3.24] },
    build: function (opts) {
      opts = opts || {};
      const root = new T.Group(), r = FF.rng(41), W = 2.4, L = 3.2, yb = 0.07, He = 1.88, rise = 0.44, t = 0.02, full = opts.lod === "full";
      const doorK = opts.doorOpen === undefined ? 1 : Math.max(0, Math.min(1, +opts.doorOpen));
      const comps = {}, C = function (id) { return comps[id] || (comps[id] = grp(root)); };
      const tones = mats.pine(), back = mats.pineShadow(), trim = mats.pineTrim(), wh = He - yb, course = 0.121;
      FF.box(W + 0.02, yb, L + 0.02, M("timber"), 0, yb / 2, 0, C("floor"));                                                          // floor on bearers
      for (const z of [-1.3, -0.45, 0.45, 1.3]) FF.box(W + 0.06, 0.05, 0.07, M("timberWeathered"), 0, 0.025, z, C("floor"));
      /* front (+x): local x = -world z */
      const dz0 = 0.53, dz1 = -0.33, dH = 1.74;
      const front = cladWall({ len: L, h: wh, course: course, t: t, tones: tones, back: back, rng: r, openings: [
        { a: -dz0, b: -dz1, y0: 0, y1: dH + 0.02 }, { a: -1.27, b: -0.67, y0: 1.03, y1: 1.72 }, { a: 0.93, b: 1.43, y0: 1.09, y1: 1.72 }] });
      front.position.set(W / 2, yb, 0); front.rotation.y = PI / 2; C("front").add(front);
      windowUnit(front, -0.97, 1.03, 0.64, 0.7, { frame: trim, bars: [1, 1], sill: true });
      windowUnit(front, 1.18, 1.09, 0.54, 0.64, { frame: trim, bars: [2, 2], sill: true });
      FF.box(0.06, dH + 0.06, 0.035, trim, -dz0 - 0.03, (dH + 0.06) / 2, t, front); FF.box(0.06, dH + 0.06, 0.035, trim, -dz1 + 0.03, (dH + 0.06) / 2, t, front);
      FF.box(dz0 - dz1 + 0.12, 0.06, 0.035, trim, -(dz0 + dz1) / 2, dH + 0.05, t, front);
      /* back and gables */
      const backW = cladWall({ len: L, h: wh, course: course, t: t, tones: tones, back: back, rng: r }); backW.position.set(-W / 2, yb, 0); backW.rotation.y = -PI / 2; C("back").add(backW);
      for (const s of [1, -1]) { const gw = cladWall({ len: W + 2 * t, h: wh, course: course, t: t, tones: tones, back: back, rng: r, gable: rise }); gw.position.set(0, yb, s * L / 2); gw.rotation.y = s > 0 ? 0 : PI; C(s > 0 ? "gableN" : "gableP").add(gw); }
      for (const sx of [1, -1]) for (const sz of [1, -1]) FF.box(0.07, wh, 0.07, trim, sx * (W / 2 + 0.006), yb + wh / 2, sz * (L / 2 + 0.006), C(sx > 0 ? "front" : "back"));    // corner trims
      /* roof */
      C("roof").add(ribRoof({ len: L + 0.26, half: W / 2 + t, eaveY: He, rise: rise, overE: 0.1, mat: M("roofDark"), trim: trim, ribSp: 0.165, ribW: 0.036, ribH: 0.02 }));
      /* door: ledged and Z-braced, standing open about 105 degrees, hinged on the +z jamb */
      const dw = dz0 - dz1 - 0.01, door = grp(C("door"), W / 2 + t + 0.012, yb + 0.01, dz0 - 0.005, PI / 2 - doorK * 118 * PI / 180);
      for (let i = 0; i < 7; i++) FF.box(dw / 7 - 0.004, dH - 0.02, 0.019, tones[(i * 3 + 1) % 4], dw / 7 * (i + 0.5), (dH - 0.02) / 2, 0, door);
      for (const y of [0.16, 0.87, 1.58]) FF.box(dw - 0.02, 0.1, 0.022, trim, dw / 2, y, -0.02, door);
      beam([0.05, 0.92, -0.02], [dw - 0.05, 1.53, -0.02], 0.09, 0.021, trim, door); beam([0.05, 0.82, -0.02], [dw - 0.05, 0.21, -0.02], 0.09, 0.021, trim, door);
      for (const y of [0.16, 1.58]) { FF.box(0.3, 0.035, 0.004, M("galv"), 0.15, y, 0.012, door); FF.box(0.03, 0.09, 0.006, M("galv"), -0.005, y, 0.012, door); }
      FF.box(0.09, 0.035, 0.008, M("galv"), dw - 0.05, 0.98, 0.014, door); FF.box(0.03, 0.045, 0.012, M("blackPlastic"), dw - 0.03, 0.93, 0.02, door);          // hasp and padlock
      /* a little inside, seen through the door: floor, tool handles, a wire crate and a bucket */
      const IN = C("contents"), SH = C("shelves");
      FF.box(W - 0.04, 0.012, L - 0.04, SM("bld-shed-floor", { color: 0x9c8562, roughness: 0.9 }), 0, yb + 0.006, 0, C("floor"));
      const tool = M("timber");
      beam([0.5, yb, -0.05], [0.2, 1.45, 0.06], 0.028, 0.028, tool, IN); beam([0.62, yb, 0.2], [0.3, 1.38, 0.3], 0.028, 0.028, tool, IN); beam([0.4, yb, 0.38], [0.05, 1.5, 0.4], 0.03, 0.03, tool, IN);
      FF.box(0.16, 0.2, 0.012, M("darkGrey"), 0.52, yb + 0.12, -0.05, IN); FF.box(0.36, 0.3, 0.3, M("galvDark"), 0.85, yb + 0.15, -0.18, IN);
      FF.cyl(0.11, 0.24, M("blackPlastic"), 0.75, yb + 0.12, 0.3, IN, 12, 0.14);
      FF.box(0.5, 0.03, L - 0.3, tool, -W / 2 + 0.3, 1.1, 0, SH); FF.box(0.5, 0.03, L - 0.3, tool, -W / 2 + 0.3, 0.6, 0, SH);                           // shelves on the back wall
      for (const z of [-1.2, 0, 1.2]) for (const y of [0.6, 1.1]) FF.box(0.03, 0.2, 0.03, tool, -W / 2 + 0.07, y - 0.1, z, SH);                        // shelf brackets
      /* white notice on the +z gable */
      FF.box(0.3, 0.42, 0.006, M("whitePlastic"), -0.25, 1.5, L / 2 + t + 0.004, C("gableN"));
      for (let i = 0; i < 5; i++) FF.box(0.22 - (i % 2) * 0.05, 0.012, 0.002, M("darkGrey"), -0.25 - (i % 2) * 0.025, 1.62 - i * 0.055, L / 2 + t + 0.008, C("gableN"));
      /* plank path: six weathered sleepers along the front */
      const sl = mats.grey();
      for (let i = 0; i < 6; i++) { const len = 3.5 + r() * 0.5, m = FF.box(0.21, 0.05, len, sl[i % 4], W / 2 + 0.3 + i * 0.275, 0.02, (r() - 0.5) * 0.35, C("path")); m.rotation.y = (r() - 0.5) * 0.03; }
      /* about ten terracotta-coloured sewer pipes leaning on the -z gable */
      const terr = [SM("bld-terra-a", { color: 0xb86a3e, roughness: 0.7 }), SM("bld-terra-b", { color: 0xa85d36, roughness: 0.7 }), SM("bld-terra-c", { color: 0xc27a4d, roughness: 0.7 })], bore = SM("bld-terra-bore", { color: 0x3a241a, roughness: 1 });
      const pr = 0.08, zw = -L / 2 - t - 0.01;
      const pipe = function (x, layer, len, yaw) {
        const al = (31 + layer * 3) * PI / 180, topY = len * Math.sin(al) + pr + layer * 0.15, pg = grp(C("pipes"), x, 0, zw), tilt = grp(pg, 0, 0, 0); pg.rotation.y = yaw;
        const mid = grp(tilt, 0, topY - (len / 2) * Math.sin(al), -pr - layer * 0.05 - (len / 2) * Math.cos(al)); mid.rotation.x = PI / 2 - al;
        const mt = terr[Math.floor(r() * 3)];
        FF.cyl(pr, len, mt, 0, 0, 0, mid, 12); FF.cyl(pr + 0.012, 0.13, mt, 0, len / 2 - 0.065, 0, mid, 12);
        FF.cyl(pr - 0.008, 0.006, bore, 0, len / 2 + 0.001, 0, mid, 12); FF.cyl(pr - 0.008, 0.006, bore, 0, -len / 2 - 0.001, 0, mid, 12);
      };
      for (let i = 0; i < 6; i++) pipe(-0.85 + i * 0.175, 0, 1.75 + r() * 0.5, (r() - 0.5) * 0.06);
      for (let i = 0; i < 4; i++) pipe(-0.68 + i * 0.18, 1, 1.6 + r() * 0.5, (r() - 0.5) * 0.1);
      /* cable-drum picnic table and a small drum seat beyond the +z gable */
      const dr = mats.grey(), drum = function (x, z, R, h, fl) { const d = grp(C("drums"), x, 0, z); FF.cyl(R, fl, dr[0], 0, fl / 2, 0, d, 24); FF.cyl(R, fl, dr[2], 0, h - fl / 2, 0, d, 24); FF.cyl(R * 0.45, h - 2 * fl, dr[1], 0, h / 2, 0, d, 14);
        for (let i = 0; i < 6; i++) { const a = i * PI / 3; FF.cyl(0.012, 0.006, M("galvDark"), Math.cos(a) * R * 0.4, h + 0.002, Math.sin(a) * R * 0.4, d, 6); } FF.cyl(0.035, 0.006, M("darkGrey"), 0, h + 0.002, 0, d, 10); };
      drum(-0.35, L / 2 + 0.95, 0.56, 0.76, 0.05); drum(0.52, L / 2 + 1.45, 0.31, 0.44, 0.04);
      return FF.shadow(assemble(root, comps, full, [
        ["floor", "Floor and bearers", "Timber floor on four pressure-treated bearers laid straight on the grass.", [0, -0.25, 0], 1],
        ["path", "Sleeper path", "Six weathered sleepers laid in front of the door as a path across the wet grass.", [0.5, -0.1, 0], 1],
        ["contents", "Tools and kit", "Spade and fork handles, a wire crate and a bucket, standing just inside the door.", [0.9, 0.35, 0], 2],
        ["shelves", "Shelves", "Two plank shelves on the back wall for spare fittings and cable ties.", [-0.6, 0.3, 0], 2],
        ["back", "Back wall", "Pine shiplap on a frame, facing the hedge.", [-1.0, 0, 0], 3],
        ["gableP", "Pipe-end gable", "End wall with sewer pipes leaning against it.", [0, 0, -1.0], 3],
        ["gableN", "Notice gable", "End wall carrying the white site notice.", [0, 0, 1.0], 3],
        ["front", "Front wall and windows", "Shiplap front with two windows and the door opening, facing the plots.", [1.1, 0, 0], 4],
        ["door", "Ledged and braced door", "Seven-board door on Z bracing with strap hinges, a hasp and padlock. Usually left standing open.", [1.6, 0, 0.4], 5],
        ["roof", "Apex roof", "Dark ribbed sheet roof on an apex, with barge boards and fascia.", [0, 1.1, 0], 6],
        ["pipes", "Spare sewer pipe", "About ten lengths of terracotta-coloured pipe leaning on the end wall, left over from the site works.", [0, 0, -0.9], 7],
        ["drums", "Cable-drum table and seat", "An empty cable drum turned on end as a table, with a small one as a seat.", [0, 0, 0.9], 7]
      ]));
    }
  });

  /* ================================================================== CABIN
     Origin at footprint centre on the ground. The front (glazed doors, deck) faces -z. Ridge runs along x.
     Seen from the front the glazing is on the left (+x) and the plain cladding on the right (-x); the wheelie bin stands beside the -x end wall.
     opts.w (default 4.0) and opts.d (default 3.4) set the footprint; extra width goes into the plain cladding. */
  FF.register("cabin", {
    info: { title: "Site cabin", blurb: "Weathered timber cabin south of the plots, with glazed double doors under a blue-grey ribbed roof.", dims: [4.04, 3.2, 3.44] },
    build: function (opts) {
      opts = opts || {};
      const root = new T.Group(), r = FF.rng(77), W = Math.max(3.2, opts.w || 4.0), D = Math.max(2.4, opts.d || 3.4), yb = 0.14, wh = 2.1, He = yb + wh, t = 0.022, rise = (D / 2 + t) * 0.5, full = opts.lod === "full";
      const comps = {}, C = function (id) { return comps[id] || (comps[id] = grp(root)); };
      const tones = mats.grey(), back = mats.greyShadow(), trim = mats.greyTrim(), course = 0.14, glass = mats.glass();
      FF.box(W, yb, D, M("timberWeathered"), 0, yb / 2, 0, C("base"));
      for (const x of [-W / 2 + 0.2, 0, W / 2 - 0.2]) FF.box(0.1, 0.1, D + 0.04, back, x, 0.05, 0, C("base"));
      /* front wall: local x = -world x, so local -x is the viewer's left */
      const xl = -W / 2 + 0.02, gw = 2.64, fw = cladWall({ len: W, h: wh, course: course, t: t, tones: tones, back: back, rng: r, openings: [{ a: xl, b: xl + gw, y0: 0, y1: wh + 0.01 }] });
      fw.position.set(0, yb, -D / 2); fw.rotation.y = PI; C("front").add(fw);
      const J = grp(grp(C("doors"), 0, yb, -D / 2, PI), xl, 0, 0), dh = 1.98;                                             // joinery, x measured from the left post
      FF.box(gw, wh - dh, 0.06, trim, gw / 2, dh + (wh - dh) / 2, 0.0, J);                // head
      FF.box(0.08, dh, 0.07, trim, 0.04, dh / 2, 0, J); FF.box(0.08, dh, 0.07, trim, gw - 0.04, dh / 2, 0, J);
      FF.box(0.06, dh, 0.06, trim, 0.53, dh / 2, 0, J); FF.box(0.06, dh, 0.06, trim, gw - 0.53, dh / 2, 0, J);
      FF.box(gw, 0.04, 0.09, trim, gw / 2, 0.02, 0.01, J);                                // threshold
      const sideLight = function (x0) { const w = 0.42; FF.box(w, 0.68, 0.03, tones[2], x0 + w / 2, 0.36, 0, J); FF.box(w, 0.05, 0.045, trim, x0 + w / 2, 0.71, 0, J);
        keep(FF.box(w, dh - 0.78, 0.006, glass, x0 + w / 2, 0.74 + (dh - 0.78) / 2, 0, J)); for (const y of [1.14, 1.55]) FF.box(w, 0.025, 0.035, trim, x0 + w / 2, y, 0, J); FF.box(w, 0.045, 0.045, trim, x0 + w / 2, dh - 0.022, 0, J); };
      sideLight(0.08); sideLight(gw - 0.5);
      const leaf = function (x0, notice) { const w = 0.76, st = 0.085;
        FF.box(st, dh - 0.03, 0.045, trim, x0 + st / 2 + 0.003, dh / 2, 0.012, J); FF.box(st, dh - 0.03, 0.045, trim, x0 + w - st / 2 - 0.003, dh / 2, 0.012, J);
        FF.box(w - 2 * st, 0.12, 0.045, trim, x0 + w / 2, 0.075, 0.012, J); FF.box(w - 2 * st, 0.1, 0.045, trim, x0 + w / 2, 0.76, 0.012, J); FF.box(w - 2 * st, 0.1, 0.045, trim, x0 + w / 2, dh - 0.065, 0.012, J);
        FF.box(w - 2 * st, 0.58, 0.02, tones[0], x0 + w / 2, 0.42, 0.008, J);
        keep(FF.box(w - 2 * st, dh - 0.925, 0.006, glass, x0 + w / 2, 0.81 + (dh - 0.925) / 2, 0.012, J));
        if (notice === 1) { FF.box(0.27, 0.37, 0.004, M("whitePlastic"), x0 + w / 2, 1.42, 0.02, J); for (let i = 0; i < 5; i++) FF.box(0.2 - (i % 2) * 0.04, 0.012, 0.002, M("darkGrey"), x0 + w / 2 - (i % 2) * 0.02, 1.55 - i * 0.05, 0.023, J); FF.box(0.2, 0.06, 0.002, M("midGrey"), x0 + w / 2, 1.29, 0.023, J); }
        if (notice === 2) { FF.box(0.21, 0.15, 0.004, M("whitePlastic"), x0 + w / 2 + 0.02, 1.5, 0.02, J); for (let i = 0; i < 2; i++) FF.box(0.15, 0.012, 0.002, M("darkGrey"), x0 + w / 2 + 0.02, 1.53 - i * 0.05, 0.023, J); } };
      leaf(0.56, 1); leaf(1.32, 2);
      FF.box(0.02, 0.12, 0.03, M("darkGrey"), 1.28, 1.02, 0.045, J); FF.box(0.02, 0.12, 0.03, M("darkGrey"), 1.36, 1.02, 0.045, J);       // pull handles at the meeting stiles
      /* other walls */
      const bw = cladWall({ len: W, h: wh, course: course, t: t, tones: tones, back: back, rng: r }); bw.position.set(0, yb, D / 2); C("back").add(bw);
      for (const s of [1, -1]) { const g = cladWall({ len: D + 2 * t, h: wh, course: course, t: t, tones: tones, back: back, rng: r, gable: rise }); g.position.set(s * W / 2, yb, 0); g.rotation.y = s * PI / 2; C(s > 0 ? "endGlaze" : "endBin").add(g); }
      for (const sx of [1, -1]) for (const sz of [1, -1]) FF.box(0.08, wh, 0.08, trim, sx * (W / 2 + 0.008), yb + wh / 2, sz * (D / 2 + 0.008), C(sz > 0 ? "back" : "front"));
      FF.box(0.07, wh, 0.03, trim, W / 2 - 0.02 - gw - 0.035 + 0.035, yb + wh / 2, -D / 2 - t - 0.005, C("front"));                             // post between glazing and cladding
      FF.box(W - 0.06, 0.012, D - 0.06, SM("bld-cabin-floor", { color: 0x8a7a62, roughness: 0.9 }), 0, yb + 0.006, 0, C("base"));             // floor boards, seen through the glazing
      /* roof: ridge along x */
      const roof = ribRoof({ len: W + 0.36, half: D / 2 + t, eaveY: He, rise: rise, overE: 0.16, mat: SM("bld-cabin-roof", { color: 0x4f6788, roughness: 0.65, metalness: 0.15 }), trim: trim, cap: SM("bld-roof-blue-cap", { color: 0x465c7a, roughness: 0.65, metalness: 0.15 }), ribSp: 0.19, ribW: 0.125, ribH: 0.034, round: true });
      roof.rotation.y = PI / 2; C("roof").add(roof);
      /* small deck and step in front of the doors */
      const dx = W / 2 - 0.02 - gw / 2, dk = mats.grey();
      for (let i = 0; i < 8; i++) FF.box(gw + 0.3, 0.035, 0.132, dk[(i * 3) % 4], dx + (r() - 0.5) * 0.02, yb - 0.02, -D / 2 - t - 0.075 - i * 0.14, C("deck"));
      for (const x of [-1.2, 0, 1.2]) FF.box(0.07, 0.1, 1.1, back, dx + x, 0.05, -D / 2 - t - 0.57, C("deck"));
      FF.box(1.5, 0.06, 0.3, dk[1], dx - 0.1, 0.035, -D / 2 - t - 1.32, C("deck"));
      /* black wheelie bin beside the -x end wall */
      const bin = grp(C("bin"), -W / 2 - 0.5, 0, D / 2 - 1.0, 0.12), bp = M("blackPlastic");
      const body = FF.mesh(new T.CylinderGeometry(0.41, 0.33, 0.93, 4, 1), bp, 0, 0.555, 0, bin); body.rotation.y = PI / 4; body.scale.set(1, 1, 1.22);
      rbox(0.6, 0.045, 0.74, SM("bld-bin-lid", { color: 0x2a2e30, roughness: 0.5 }), 0, 1.05, 0.01, bin, 0.05); FF.box(0.5, 0.03, 0.04, bp, 0, 1.02, 0.39, bin);
      for (const x of [-0.27, 0.27]) cylX(0.1, 0.045, M("rubber"), x, 0.1, 0.3, bin, 14); cylX(0.012, 0.56, M("galvDark"), 0, 0.1, 0.3, bin, 6);
      for (let i = 0; i < 3; i++) rbox(0.012, 0.16, 0.003, M("whitePlastic"), -0.36 + 0.004, 0.62 + (i % 2) * 0.03, -0.14 + i * 0.13, bin, 0, 0, 0.09);   // painted numbers on the side that faces the grid
      return FF.shadow(assemble(root, comps, full, [
        ["base", "Base and floor", "Timber base on three bearers, with the floor boards inside.", [0, -0.3, 0], 1],
        ["deck", "Deck and step", "Small deck of grey boards on joists in front of the doors, with a single step down to the grass.", [0, -0.15, -0.8], 1],
        ["back", "Back wall", "Weathered board cladding on the side away from the plots.", [0, 0, 1.1], 2],
        ["endBin", "End wall (bin side)", "Gable end with the black wheelie bin standing beside it.", [-1.2, 0, 0], 2],
        ["endGlaze", "End wall (glazed side)", "Gable end next to the glazed doors.", [1.2, 0, 0], 2],
        ["front", "Front wall", "Board cladding on the plot side, with the opening for the doors and side lights.", [0, 0, -1.0], 3],
        ["doors", "Glazed double doors", "Two half-glazed leaves between fixed side lights, with pull handles at the meeting stiles and notices inside the glass.", [0, 0, -1.7], 4],
        ["roof", "Ribbed roof", "Blue-grey ribbed sheet roof on a low pitch, ridge running end to end.", [0, 1.3, 0], 5],
        ["bin", "Wheelie bin", "Black wheelie bin with painted numbers on its side.", [-0.8, 0, 0], 6]
      ]));
    }
  });

  /* ================================================================== MAINS BOARD
     Origin on the ground under the middle of the plywood sheet. The cabinet side faces +z. */
  FF.register("mainsboard", {
    info: { title: "Mains distribution board", blurb: "Plywood sheet on two posts carrying the site's distribution cabinet; the supply cables to every plot drop down the tray into the ground.", dims: [1.22, 2.72, 1.3] },
    build: function (opts) {
      const g = new T.Group(), r = FF.rng(5), ply = SM("bld-ply-weathered", { color: 0x988c76, roughness: 0.9 }), plyEdge = SM("bld-ply-edge", { color: 0x7d725d, roughness: 0.9 });
      const cab = SM("bld-cabinet", { color: 0xc9d0c5, roughness: 0.5 }), cabSide = SM("bld-cabinet-side", { color: 0xb3bbb0, roughness: 0.5 }), dark = M("darkGrey"), galv = M("galv");
      for (const x of [-0.25, 0.27]) { FF.box(0.1, 2.25, 0.1, M("timber"), x, 1.125, -0.059, g); FF.box(0.11, 0.012, 0.11, M("timberWeathered"), x, 2.256, -0.059, g); }
      FF.box(1.22, 2.44, 0.018, ply, 0, 1.5, 0, g); FF.box(1.222, 0.012, 0.02, plyEdge, 0, 2.714, 0, g); FF.box(1.222, 0.012, 0.02, plyEdge, 0, 0.286, 0, g);
      for (const x of [-0.25, 0.27]) for (const y of [0.45, 1.0, 1.55, 2.1, 2.6]) cylZ(0.008, 0.004, plyEdge, x, y, 0.01, g, 6);                                      // fixings into the posts
      /* cabinet */
      const cx = 0.07, cy = 1.09, cw = 0.65, ch = 0.86, cd = 0.25, zf = 0.009 + cd;
      FF.box(cw, ch, cd, cabSide, cx, cy + ch / 2, 0.009 + cd / 2, g);
      FF.box(cw - 0.012, ch - 0.09, 0.014, cab, cx, cy + ch / 2, zf + 0.007, g);
      FF.box(cw + 0.012, 0.035, 0.035, cab, cx, cy + ch - 0.018, zf + 0.012, g); FF.box(cw + 0.012, 0.03, 0.026, cab, cx, cy + 0.015, zf + 0.008, g);
      for (const y of [0.17, 0.43, 0.69]) { cylZ(0.014, 0.006, cabSide, cx + cw / 2 - 0.05, cy + y, zf + 0.016, g, 12); cylZ(0.008, 0.008, dark, cx + cw / 2 - 0.05, cy + y, zf + 0.017, g, 8); }
      for (const y of [0.03, ch - 0.03]) { FF.box(0.04, 0.03, 0.004, cabSide, cx - cw / 2 - 0.018, cy + y, 0.012, g); cylZ(0.007, 0.006, galv, cx - cw / 2 - 0.024, cy + y, 0.015, g, 6); }
      FF.box(0.05, 0.016, 0.002, M("whitePlastic"), cx + cw / 2 - 0.06, cy + 0.05, zf + 0.0155, g);                                                                  // maker's badge
      /* strut rails and perforated tray */
      const tx = 0.04, tw = 0.46, ty0 = 0.15, ty1 = cy, tz = 0.04;
      for (const y of [1.02, 0.39]) { FF.box(0.66, 0.041, 0.031, galv, tx, y, 0.0245, g); for (const s of [-1, 1]) cylZ(0.009, 0.008, M("galvDark"), tx + s * 0.3, y, 0.043, g, 6); }
      FF.box(tw, ty1 - ty0, 0.003, galv, tx, (ty0 + ty1) / 2, tz, g);
      for (const s of [-1, 1]) FF.box(0.003, ty1 - ty0, 0.05, galv, tx + s * tw / 2, (ty0 + ty1) / 2, tz + 0.024, g);
      const slot = new T.PlaneGeometry(0.03, 0.009), slotMat = SM("bld-tray-slot", { color: 0x6c7472, roughness: 0.8 });
      for (let c = 0; c < 7; c++) for (let j = 0; j < 15; j++) { const x = tx - 0.195 + c * 0.065, y = ty0 + 0.04 + j * 0.06 + (c % 2) * 0.03; if (y < ty1 - 0.02) FF.mesh(slot, slotMat, x, y, tz + 0.0022, g); }
      /* about eight or nine black supply cables, in three bunches, from the cabinet gland plate down the tray into the ground */
      const cb = M("blackPlastic"), xs = [-0.17, -0.135, -0.1, -0.03, 0.0, 0.03, 0.06, 0.13, 0.165];
      xs.forEach(function (x0, i) { const rr = i % 3 === 1 ? 0.015 : 0.0125, w1 = (r() - 0.5) * 0.05, w2 = (r() - 0.5) * 0.04, z = tz + 0.004 + rr + (i % 2) * 0.012;
        FF.tube([[tx + x0 * 0.8, cy + 0.03, z + 0.03], [tx + x0 * 0.85, cy - 0.08, z + 0.01], [tx + x0 + w1, 0.78, z], [tx + x0 + w2, 0.45, z], [tx + x0, 0.14, z], [tx + x0 * 1.05, 0.0, z + 0.01]], rr, cb, g, { radial: 6, seg: 9 }); });
      for (const y of [0.9, 0.55, 0.25]) FF.box(tw - 0.04, 0.008, 0.002, M("darkGrey"), tx, y, tz + 0.05, g);                                                           // cable ties across each bunch row
      /* galvanised chequer-plate pit cover in the grass in front */
      const cz = 0.78; FF.box(0.62, 0.02, 0.62, M("galvDark"), tx, 0.012, cz, g); FF.box(0.56, 0.006, 0.56, galv, tx, 0.024, cz, g);
      for (let i = -2; i <= 2; i++) { rbox(0.5 - Math.abs(i) * 0.1, 0.004, 0.012, M("galvDark"), tx + i * 0.05, 0.028, cz + i * 0.05, g, 0, PI / 4, 0); rbox(0.5 - Math.abs(i) * 0.1, 0.004, 0.012, M("galvDark"), tx + i * 0.05, 0.028, cz - i * 0.05, g, 0, -PI / 4, 0); }
      for (const s of [-1, 1]) FF.box(0.06, 0.008, 0.02, dark, tx + s * 0.2, 0.027, cz + 0.24, g);                                                                       // lifting key slots
      return FF.shadow(finish(g));
    }
  });

  /* ================================================================== TANK STORE */
  let _atlas = null, _blocks = null;
  function atlasMat() { return _atlas || (_atlas = SM("bld-ts-atlas", { map: FF.canvasTex(512, 512, drawAtlas), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }
  function blockMat() { return _blocks || (_blocks = SM("bld-ts-blocks", { map: FF.canvasTex(512, 512, drawBlocks, { repeat: [1, 1] }), roughness: 0.95 })); }
  const A = { band: [0, 0, 512, 40], label: [0, 44, 224, 332], flam: [232, 44, 424, 180], danger: [232, 184, 392, 312], red: [396, 184, 460, 232], blueA: [0, 336, 96, 432], blueB: [100, 336, 196, 432],
    lcd: [200, 336, 328, 432], dial: [332, 336, 428, 432], knob: [432, 336, 512, 416], co2: [0, 436, 76, 512], arrows: [84, 436, 244, 468], tag: [432, 44, 508, 124] };
  function uvRect(geo, rc) { const uv = geo.attributes.uv, u0 = rc[0] / 512, u1 = rc[2] / 512, v1 = 1 - rc[1] / 512, v0 = 1 - rc[3] / 512; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); return geo; }
  function decal(w, h, rc, x, y, z, parent, ry) { const m = FF.mesh(uvRect(new T.PlaneGeometry(w, h), rc), atlasMat(), x, y, z, parent); if (ry) m.rotation.y = ry; return m; }
  function disc(rad, rc, x, y, z, parent, ry) { const m = FF.mesh(uvRect(new T.CircleGeometry(rad, 20), rc), atlasMat(), x, y, z, parent); if (ry) m.rotation.y = ry; return m; }
  function blockPlane(w, h, x, y, z, ry, parent, u0) { const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 || 0) + uv.getX(i) * w / 0.9, (y - h / 2 + uv.getY(i) * h) / 0.9); const m = FF.mesh(g, blockMat(), x, y, z, parent); m.rotation.y = ry; return m; }

  function drawAtlas(c) {
    const txt = function (s, x, y, font, col, align) { c.font = font; c.fillStyle = col; c.textAlign = align || "left"; c.textBaseline = "middle"; c.fillText(s, x, y); };
    const lines = function (x, y, w, n, dy, col) { c.fillStyle = col || "#8a8a8a"; for (let i = 0; i < n; i++) c.fillRect(x, y + i * dy, w * (i % 3 === 2 ? 0.7 : 1), 2); };
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, 512, 512);
    /* band round the top of the shell */
    c.fillStyle = "#f3f3ee"; c.fillRect(0, 0, 512, 40); c.fillStyle = "#c9c9c4"; c.fillRect(0, 0, 512, 2); c.fillRect(0, 38, 512, 2);
    txt("CARBON DIOXIDE", 12, 21, "bold 27px Arial, Helvetica, sans-serif", "#161616");
    c.fillStyle = "#c8102e"; c.beginPath(); c.moveTo(262, 28); c.lineTo(276, 10); c.lineTo(286, 10); c.lineTo(272, 28); c.fill();
    txt("BOC", 290, 13, "bold 13px Arial, Helvetica, sans-serif", "#c8102e"); txt("Cryospeed", 290, 28, "italic bold 14px Arial, Helvetica, sans-serif", "#1c3f94");
    txt("CARBON DIOX", 372, 21, "bold 20px Arial, Helvetica, sans-serif", "#161616");
    /* main vessel label */
    let x = 0, y = 44; c.fillStyle = "#fbfbf8"; c.fillRect(x, y, 224, 288); c.strokeStyle = "#b9b9b4"; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, 222, 286);
    c.fillStyle = "#c8102e"; c.beginPath(); c.moveTo(10, y + 26); c.lineTo(22, y + 10); c.lineTo(32, y + 10); c.lineTo(20, y + 26); c.fill(); txt("BOC", 36, y + 18, "bold 15px Arial, Helvetica, sans-serif", "#c8102e");
    c.strokeStyle = "#222"; c.lineWidth = 1.5; c.strokeRect(84, y + 8, 132, 34); txt("UN 2187", 88, y + 18, "bold 12px Arial, Helvetica, sans-serif", "#111"); txt("CARBON DIOXIDE,", 142, y + 18, "bold 8px Arial", "#111"); txt("REFRIGERATED LIQUID  EC 204-696-9", 88, y + 32, "bold 7px Arial", "#111");
    c.save(); c.translate(48, y + 98); c.rotate(PI / 4); c.fillStyle = "#1fa64a"; c.fillRect(-30, -30, 60, 60); c.strokeStyle = "#0c5a26"; c.lineWidth = 2; c.strokeRect(-27, -27, 54, 54); c.restore();
    c.fillStyle = "#fff"; c.fillRect(42, y + 82, 12, 24); c.fillRect(45, y + 76, 6, 8); txt("2", 48, y + 126, "bold 11px Arial", "#fff", "center");
    lines(98, y + 56, 116, 9, 9, "#777"); lines(10, y + 150, 204, 2, 8, "#777");
    c.fillStyle = "#1fa64a"; c.fillRect(10, y + 174, 98, 12); c.fillStyle = "#d21f2b"; c.fillRect(116, y + 174, 98, 12); txt("DO", 14, y + 180, "bold 9px Arial", "#fff"); txt("DO NOT", 120, y + 180, "bold 9px Arial", "#fff");
    lines(10, y + 194, 96, 9, 8, "#8a8a8a"); lines(116, y + 194, 96, 7, 8, "#8a8a8a"); lines(10, y + 272, 150, 1, 8, "#999");
    /* flammable gas sign (old, rust at the fixings) */
    x = 232; y = 44; c.fillStyle = "#f2f1ea"; c.fillRect(x, y, 192, 136); c.strokeStyle = "#a7a69f"; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, 190, 134);
    c.fillStyle = "#f2c200"; c.strokeStyle = "#151515"; c.lineWidth = 5; c.beginPath(); c.moveTo(x + 56, y + 14); c.lineTo(x + 96, y + 80); c.lineTo(x + 16, y + 80); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#151515"; c.beginPath(); c.moveTo(x + 56, y + 36); c.quadraticCurveTo(x + 76, y + 60, x + 62, y + 72); c.lineTo(x + 48, y + 72); c.quadraticCurveTo(x + 36, y + 58, x + 50, y + 50); c.quadraticCurveTo(x + 54, y + 46, x + 56, y + 36); c.fill();
    txt("Flammable", x + 14, y + 98, "bold 17px Arial, Helvetica, sans-serif", "#1b1b1b"); txt("gas", x + 40, y + 118, "bold 17px Arial, Helvetica, sans-serif", "#1b1b1b");
    c.fillStyle = "#dedcd3"; c.fillRect(x + 108, y + 10, 76, 116); c.save(); c.translate(x + 146, y + 62); c.rotate(-0.6); c.fillStyle = "#3b3b3b"; c.fillRect(-26, -5, 44, 10); c.fillStyle = "#b9b9b9"; c.fillRect(18, -5, 10, 10); c.restore();
    c.fillStyle = "#8a4b22"; for (const p of [[x + 8, y + 8], [x + 184, y + 8], [x + 10, y + 126], [x + 182, y + 124]]) { c.beginPath(); c.arc(p[0], p[1], 7, 0, 6.3); c.fill(); }
    c.fillStyle = "rgba(138,75,34,0.45)"; c.fillRect(x + 4, y + 118, 60, 14); c.fillRect(x + 150, y + 112, 38, 18);
    /* danger acetylene */
    x = 232; y = 184; c.fillStyle = "#f6f5ef"; c.fillRect(x, y, 160, 128); c.strokeStyle = "#9d9c96"; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, 158, 126);
    txt("DANGER", x + 80, y + 18, "bold 19px Arial, Helvetica, sans-serif", "#c8102e", "center"); c.strokeStyle = "#c8102e"; c.lineWidth = 1.5; c.strokeRect(x + 26, y + 32, 108, 18); txt("ACETYLENE", x + 80, y + 42, "bold 14px Arial, Helvetica, sans-serif", "#c8102e", "center");
    txt("GAS STORAGE AREA", x + 80, y + 66, "bold 12px Arial, Helvetica, sans-serif", "#1b1b1b", "center"); txt("NO SMOKING", x + 80, y + 84, "bold 12px Arial, Helvetica, sans-serif", "#1b1b1b", "center"); txt("NO NAKED LIGHTS", x + 80, y + 102, "bold 12px Arial, Helvetica, sans-serif", "#1b1b1b", "center");
    c.fillStyle = "#1c3f94"; c.fillRect(x + 6, y + 112, 30, 10);
    /* small red sign */
    c.fillStyle = "#c3222c"; c.fillRect(396, 184, 64, 48); lines(402, 192, 50, 5, 8, "#f2d6d6");
    /* paper tag */
    c.fillStyle = "#f4f2ea"; c.fillRect(432, 44, 76, 80); lines(440, 60, 58, 5, 11, "#b5b3aa");
    /* blue mandatory signs */
    x = 0; y = 336; c.fillStyle = "#f1f1ec"; c.fillRect(x, y, 96, 96); c.fillStyle = "#1e5aa8"; c.beginPath(); c.arc(x + 48, y + 40, 32, 0, 6.3); c.fill(); c.fillStyle = "#fff"; c.fillRect(x + 28, y + 32, 40, 12); c.fillStyle = "#1e5aa8"; c.fillRect(x + 46, y + 32, 4, 12); txt("Eye protection", x + 48, y + 84, "bold 10px Arial", "#1e5aa8", "center");
    x = 100; c.fillStyle = "#1e5aa8"; c.fillRect(x, y, 96, 96); c.fillStyle = "#fff"; c.beginPath(); c.arc(x + 48, y + 34, 24, 0, 6.3); c.fill(); c.fillStyle = "#1e5aa8"; c.fillRect(x + 38, y + 30, 20, 16); c.strokeStyle = "#1e5aa8"; c.lineWidth = 4; c.beginPath(); c.arc(x + 48, y + 30, 8, PI, 0); c.stroke();
    txt("Keep", x + 48, y + 70, "bold 14px Arial", "#fff", "center"); txt("locked", x + 48, y + 86, "bold 14px Arial", "#fff", "center");
    /* CryoGauge face */
    x = 200; c.fillStyle = "#eceeea"; c.fillRect(x, y, 128, 96); c.strokeStyle = "#c2c6c2"; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, 124, 92);
    c.fillStyle = "#c8102e"; c.beginPath(); c.moveTo(x + 34, y + 18); c.lineTo(x + 42, y + 8); c.lineTo(x + 50, y + 8); c.lineTo(x + 42, y + 18); c.fill(); txt("BOC", x + 54, y + 13, "bold 11px Arial", "#c8102e");
    c.fillStyle = "#96a391"; c.fillRect(x + 22, y + 24, 84, 36); c.strokeStyle = "#5c655a"; c.lineWidth = 1.5; c.strokeRect(x + 22, y + 24, 84, 36); txt("95", x + 70, y + 43, "bold 28px 'Courier New', monospace", "#23291f", "center"); txt("%", x + 96, y + 36, "bold 9px Arial", "#23291f", "center");
    txt("CryoGauge", x + 64, y + 69, "9px Arial", "#3c3c3c", "center"); c.strokeStyle = "#1b86c9"; c.lineWidth = 2.5; c.beginPath(); c.arc(x + 64, y + 82, 6, 0, 6.3); c.stroke();
    for (const p of [[x + 9, y + 9], [x + 119, y + 9], [x + 9, y + 87], [x + 119, y + 87]]) { c.fillStyle = "#a9aeaa"; c.beginPath(); c.arc(p[0], p[1], 4, 0, 6.3); c.fill(); }
    /* pressure gauge dial */
    x = 332; c.fillStyle = "#9aa1a4"; c.fillRect(x, y, 96, 96); c.fillStyle = "#f7f7f2"; c.beginPath(); c.arc(x + 48, y + 48, 43, 0, 6.3); c.fill(); c.strokeStyle = "#2a2a2a"; c.lineWidth = 2;
    for (let i = 0; i <= 12; i++) { const a = PI * 0.75 + i * PI * 1.5 / 12; c.beginPath(); c.moveTo(x + 48 + Math.cos(a) * 30, y + 48 + Math.sin(a) * 30); c.lineTo(x + 48 + Math.cos(a) * 38, y + 48 + Math.sin(a) * 38); c.stroke(); }
    c.strokeStyle = "#c8102e"; c.lineWidth = 4; c.beginPath(); c.arc(x + 48, y + 48, 34, PI * 1.9, PI * 2.25); c.stroke();
    c.strokeStyle = "#151515"; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 48, y + 48); c.lineTo(x + 30, y + 30); c.stroke(); c.fillStyle = "#151515"; c.beginPath(); c.arc(x + 48, y + 48, 5, 0, 6.3); c.fill(); txt("bar", x + 48, y + 70, "8px Arial", "#333", "center");
    /* Gasarc regulator knob */
    x = 432; c.fillStyle = "#e9e9e4"; c.fillRect(x, y, 80, 80); c.fillStyle = "#f6f6f2"; c.beginPath(); c.arc(x + 40, y + 40, 38, 0, 6.3); c.fill();
    c.save(); c.translate(x + 40, y + 40); c.rotate(-0.5); c.fillStyle = "#1c57a5"; c.fillRect(-34, -9, 68, 13); c.fillStyle = "#e6c21a"; c.fillRect(-34, 6, 68, 5); txt("GASARC", 0, -2, "bold 10px Arial", "#fff", "center"); c.restore();
    /* CO2 regulator knob */
    x = 0; y = 436; c.fillStyle = "#1b1d1e"; c.fillRect(x, y, 76, 76); c.fillStyle = "#49b04a"; c.beginPath(); c.arc(x + 38, y + 38, 36, 0, 6.3); c.fill(); c.fillStyle = "#f4f4ef"; c.beginPath(); c.arc(x + 38, y + 38, 26, 0, 6.3); c.fill(); txt("CO", x + 34, y + 38, "bold 20px Arial", "#1b1d1e", "center"); txt("2", x + 53, y + 45, "bold 11px Arial", "#1b1d1e", "center");
    /* flow-direction tape on the copper */
    x = 84; c.fillStyle = "#ee7d1b"; c.fillRect(x, y, 160, 32); c.fillStyle = "#2f9a4c"; c.fillRect(x + 62, y, 36, 32); c.fillStyle = "#151515";
    for (const ax of [x + 12, x + 108]) { c.fillRect(ax + 12, y + 13, 30, 6); c.beginPath(); c.moveTo(ax, y + 16); c.lineTo(ax + 14, y + 6); c.lineTo(ax + 14, y + 26); c.fill(); }
  }
  function drawBlocks(c) {
    const r = FF.rng(23), bw = 256, bh = 128, mort = 7; c.fillStyle = "#b3b1a6"; c.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) { const x = i * bw + (j % 2 ? bw / 2 : 0), y = j * bh, v = 126 + Math.floor(r() * 26); c.fillStyle = "rgb(" + v + "," + v + "," + (v - 5) + ")"; c.fillRect(x + mort / 2, y + mort / 2, bw - mort, bh - mort);
      if (x + bw > 512) { c.fillRect(x - 512 + mort / 2, y + mort / 2, bw - mort, bh - mort); } }
    for (let k = 0; k < 9000; k++) { const x = r() * 512, y = r() * 512, s = 1 + r() * 2.2, d = r(); c.fillStyle = d < 0.5 ? "rgba(60,60,58," + (0.1 + r() * 0.22) + ")" : "rgba(215,213,205," + (0.08 + r() * 0.18) + ")"; c.fillRect(x, y, s, s); }
    for (let k = 0; k < 7; k++) { const x = r() * 512, y = r() * 512, rad = 40 + r() * 70, g = c.createRadialGradient(x, y, 4, x, y, rad); g.addColorStop(0, "rgba(40,40,40,0.2)"); g.addColorStop(1, "rgba(40,40,40,0)"); c.fillStyle = g;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { c.save(); c.translate(ox, oy); c.fillRect(x - rad, y - rad, rad * 2, rad * 2); c.restore(); } }
    c.fillStyle = "rgba(190,188,178,0.55)"; for (let j = 0; j < 4; j++) { c.fillRect(0, j * bh - mort / 2, 512, mort); for (let i = 0; i < 3; i++) c.fillRect(i * bw + (j % 2 ? bw / 2 : 0) - mort / 2, j * bh, mort, bh); } c.fillRect(0, 512 - mort / 2, 512, mort);
  }

  /* One BOC Cryospeed LC200 vessel: 0.5 m diameter, 1.55 m to the top of the handling ring. Local origin at the base centre; the gas-use outlet points +x. */
  function buildTank(o) {
    const g = new T.Group(), full = o.detail, seg = full ? 40 : 20, steel = M("steel"), brass = M("brass");
    const prof = [[0.215, 0], [0.215, 0.05], [0.244, 0.066], [0.25, 0.09], [0.25, 1.238], [0.246, 1.272], [0.229, 1.312], [0.192, 1.343], [0.13, 1.363], [0.06, 1.372], [0.0005, 1.374]].map(function (p) { return new T.Vector2(p[0], p[1]); });
    FF.mesh(new T.LatheGeometry(prof, seg), steel, 0, 0, 0, g);
    FF.cyl(0.218, 0.012, M("galvDark"), 0, 0.006, 0, g, seg);
    for (const y of [0.092, 1.236]) { const w = FF.mesh(new T.TorusGeometry(0.2505, 0.003, 4, seg), M("alu"), 0, y, 0, g); w.rotation.x = PI / 2; }      // weld seams
    /* handling ring on four flat posts */
    const ring = FF.mesh(new T.TorusGeometry(0.235, 0.0175, full ? 10 : 6, full ? 44 : 20), steel, 0, 1.5345, 0, g); ring.rotation.x = PI / 2;
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2, p = FF.box(0.055, 0.265, 0.006, steel, Math.sin(a) * 0.232, 1.393, Math.cos(a) * 0.232, g); p.rotation.y = a; }
    /* labels */
    const lab = function (r0, h, y, t0, tl, rc) { const m = FF.mesh(uvRect(new T.CylinderGeometry(r0, r0, h, Math.max(6, Math.round(seg * tl / (2 * PI))), 1, true, t0, tl), rc), atlasMat(), 0, y, 0, g); return m; };
    lab(0.2512, 0.075, 1.19, o.labelTheta - PI / 2, PI, A.band); lab(0.2512, 0.075, 1.19, o.labelTheta + PI / 2, PI, A.band);
    lab(0.2514, 0.44, 0.93, o.labelTheta - 0.68, 1.36, A.label);
    /* frost band where the liquid level sits (the vessel in use) */
    if (o.frost) { const fr = SM("bld-frost", { color: 0xf3f6f7, roughness: 0.95 }), q = FF.rng(9);
      FF.mesh(new T.CylinderGeometry(0.2535, 0.2535, 0.2, seg, 1, true), fr, 0, 0.335, 0, g);
      const nb = full ? 18 : 9; for (let i = 0; i < nb; i++) { const a = i / nb * 2 * PI + q() * 0.2, up = i % 2 === 0, m = FF.sphere(0.035 + q() * 0.02, fr, Math.sin(a) * 0.236, up ? 0.43 + q() * 0.02 : 0.24 - q() * 0.02, Math.cos(a) * 0.236, g, 7); m.scale.set(1.3, 0.8, 0.7); m.rotation.y = a; } }
    /* top works */
    FF.cyl(0.04, 0.045, steel, 0, 1.39, 0, g, 12);
    const wheel = function (x, z, mat, hy) { FF.cyl(0.017, 0.07, brass, x, 1.4, z, g, 8); FF.cyl(0.006, 0.03, steel, x, 1.45, z, g, 6); FF.cyl(0.031, 0.014, mat, x, hy || 1.47, z, g, full ? 12 : 8); if (full) FF.cyl(0.012, 0.02, mat, x, (hy || 1.47) + 0.004, z, g, 8); };
    const frostM = SM("bld-frost", { color: 0xf3f6f7, roughness: 0.95 });
    wheel(0.105, 0.0, M("green"));                                                                 // gas use valve
    cylX(0.011, 0.1, brass, 0.155, 1.405, 0, g, 8); cylX(0.016, 0.022, brass, 0.2, 1.405, 0, g, 6); // outlet stub and nut (the hose couples here)
    wheel(-0.1, -0.05, M("green"));                                                                // pressure-build valve
    wheel(0.02, -0.115, SM("bld-wheel-grey", { color: 0x8d9296, roughness: 0.6 }));                // vent valve
    if (o.frost) { FF.sphere(0.045, frostM, -0.03, 1.425, 0.1, g, 8); cylZ(0.03, 0.11, frostM, -0.03, 1.4, 0.16, g, 8, 0.036); FF.cyl(0.042, 0.03, frostM, -0.03, 1.475, 0.1, g, 10); }   // iced-up liquid valve
    else wheel(-0.03, 0.1, M("blue"));                                                             // liquid valve
    cylX(0.01, 0.22, brass, 0, 1.4, -0.02, g, 6);                                                  // manifold under the ring
    FF.cyl(0.006, 0.09, brass, 0.07, 1.43, 0.085, g, 6); cylZ(0.032, 0.026, steel, 0.07, 1.495, 0.085, g, full ? 16 : 10); disc(0.029, A.dial, 0.07, 1.495, 0.0985, g);   // contents pressure gauge
    FF.cyl(0.02, 0.035, M("blackPlastic"), 0.11, 1.365, -0.1, g, 8);                               // vacuum port cap
    if (full) { FF.cyl(0.011, 0.07, brass, -0.06, 1.41, 0.02, g, 6); FF.cyl(0.013, 0.02, brass, -0.06, 1.45, 0.02, g, 6); FF.cyl(0.011, 0.06, brass, 0.05, 1.405, -0.06, g, 6); FF.cyl(0.008, 0.02, M("red"), 0.05, 1.44, -0.06, g, 6);   // relief valve and bursting disc
      cylX(0.015, 0.02, brass, -0.115, 1.4, -0.02, g, 6); cylX(0.015, 0.02, brass, 0.115, 1.4, -0.02, g, 6);
      const pl = decal(0.11, 0.07, A.tag, 0, 0, 0, g); pl.position.set(Math.sin(o.labelTheta) * 0.205, 1.332, Math.cos(o.labelTheta) * 0.205); pl.rotation.set(-0.95, 0, 0); pl.rotation.order = "YXZ"; pl.rotation.y = o.labelTheta; }
    if (o.tag) { const a = o.labelTheta - 0.5; FF.box(0.075, 0.11, 0.002, M("whitePlastic"), Math.sin(a) * 0.258, 1.46, Math.cos(a) * 0.258, g).rotation.y = a; }
    return g;
  }
  /* BOC CryoGauge contents gauge on its stem. Local origin at the vessel base centre. */
  function buildGauge(ry, full) {
    const g = new T.Group(); g.rotation.y = ry;
    FF.cyl(0.013, 0.035, M("blackPlastic"), 0, 1.428, 0, g, 8); FF.cyl(0.004, 0.27, M("steel"), 0, 1.57, 0, g, 6); FF.cyl(0.011, 0.03, M("blackPlastic"), 0, 1.715, 0, g, 8); FF.cyl(0.008, 0.012, M("brass"), 0, 1.733, 0, g, 6);
    FF.box(0.118, 0.09, 0.05, M("whitePlastic"), 0, 1.783, 0, g); FF.box(0.122, 0.094, 0.012, M("greyPlastic"), 0, 1.783, 0.022, g); decal(0.116, 0.088, A.lcd, 0, 1.783, 0.0292, g);
    cylX(0.006, 0.02, M("steel"), 0.068, 1.775, 0, g, 6);
    if (full) for (const sx of [-1, 1]) for (const sy of [-1, 1]) cylZ(0.004, 0.004, M("steel"), sx * 0.05, 1.783 + sy * 0.036, 0.029, g, 6);
    return g;
  }
  /* The gas train on the right-hand end wall. Local frame: origin at the changeover panel centre on the wall face, +z out of the wall, +x toward the doors.
     Returns the groups for the panel, the regulator with its copper run, and the outlet (inside part). */
  function buildGasTrain(full) {
    const panel = new T.Group(), reg = new T.Group(), out = new T.Group(), steel = M("steel"), brass = M("brass"), white = M("whitePlastic"), copper = M("copper"), cs = full ? 14 : 8;
    /* --- auto-changeover panel (Gasarc) */
    FF.box(0.36, 0.27, 0.003, steel, 0, 0, 0.03, panel);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { FF.box(0.05, 0.035, 0.003, steel, sx * 0.15, sy * 0.15, 0.0015, panel); FF.box(0.05, 0.003, 0.03, steel, sx * 0.15, sy * 0.134, 0.015, panel); cylZ(0.008, 0.01, M("galvDark"), sx * 0.15, sy * 0.152, 0.006, panel, 6); }
    cylZ(0.021, 0.002, M("darkGrey"), -0.1, 0.07, 0.0315, panel, 12);
    if (full) for (const sx of [-1, 1]) for (const dy of [0.02, -0.01]) FF.box(0.022, 0.008, 0.001, M("darkGrey"), sx * 0.155, 0.02 + dy, 0.032, panel);
    FF.box(0.05, 0.02, 0.002, M("blackPlastic"), 0.15, 0.105, 0.0325, panel);                                                      // rating plate
    FF.cyl(0.011, 0.26, brass, 0.014, -0.005, 0.052, panel, 8); cylX(0.011, 0.32, brass, 0.02, -0.063, 0.052, panel, 8);          // brass cross
    const knob = function (x, y, rad) { cylZ(rad, 0.05, white, x, y, 0.08, panel, cs); cylZ(rad * 0.6, 0.02, brass, x, y, 0.046, panel, 8); disc(rad * 0.94, A.knob, x, y, 0.1055, panel); };
    knob(0.014, 0.076, 0.03); knob(0.044, -0.063, 0.038); knob(-0.138, -0.063, 0.029); knob(0.177, -0.063, 0.029);
    const dial = function (x, y, rad) { cylZ(rad, 0.024, steel, x, y, 0.062, panel, cs); FF.cyl(0.005, 0.03, brass, x, y - rad - 0.01, 0.055, panel, 6); disc(rad * 0.92, A.dial, x, y, 0.0745, panel); };
    dial(-0.028, 0.0, 0.03); dial(0.07, 0.018, 0.033);
    const loop = FF.mesh(new T.TorusGeometry(0.037, 0.0035, 5, 16, PI * 1.5), M("blue"), 0.07, 0.018, 0.06, panel); loop.rotation.z = -0.4;   // contact-gauge lead
    for (const x of [-0.138, 0.177]) { FF.cyl(0.011, 0.085, brass, x, -0.125, 0.052, panel, 8); FF.cyl(0.015, 0.02, brass, x, -0.118, 0.052, panel, 6); FF.cyl(0.008, 0.04, brass, x, -0.01, 0.052, panel, 6); FF.cyl(0.011, 0.012, brass, x, 0.012, 0.052, panel, 6); }
    FF.cyl(0.009, 0.05, steel, 0.03, -0.165, 0.052, panel, 6);                                                                    // purge outlet
    cylX(0.012, 0.085, brass, 0.058, 0.076, 0.052, panel, 8); FF.box(0.034, 0.034, 0.03, brass, 0.108, 0.076, 0.052, panel);      // tee to the relief valve
    FF.cyl(0.0155, 0.11, brass, 0.108, 0.148, 0.052, panel, 8); FF.cyl(0.012, 0.045, brass, 0.108, 0.225, 0.052, panel, 8); FF.cyl(0.017, 0.016, brass, 0.108, 0.2, 0.052, panel, 6);
    bentTube([[0.108, 0.245, 0.052], [0.108, 0.47, 0.052], [0.085, 0.5, 0.03], [0.08, 0.5, -0.02]], 0.0075, 0.03, copper, panel, 6, 6);     // relief vent, piped out through the wall
    FF.cyl(0.012, 0.03, steel, 0.014, 0.14, 0.052, panel, 8); FF.box(0.04, 0.04, 0.036, steel, 0.014, 0.172, 0.052, panel); FF.cyl(0.012, 0.03, steel, 0.014, 0.205, 0.052, panel, 8);   // isolation ball valve
    FF.cyl(0.006, 0.02, steel, 0.014, 0.172, 0.08, panel, 6).rotation.x = PI / 2; beam([0.014, 0.172, 0.09], [0.03, 0.275, 0.09], 0.02, 0.006, white, panel);
    /* --- copper run to the line regulator, and the regulator */
    bentTube([[0.014, 0.218, 0.052], [0.014, 0.31, 0.052], [-0.02, 0.325, 0.03], [-0.6, 0.325, 0.03], [-0.685, 0.31, 0.03], [-0.722, 0.02, 0.035]], 0.0075, 0.045, copper, reg, full ? 8 : 6, full ? 8 : 5);
    const tape = FF.mesh(uvRect(new T.CylinderGeometry(0.0082, 0.0082, 0.15, 8, 1, true, 0, PI), A.arrows), atlasMat(), -0.31, 0.325, 0.03, reg); tape.rotation.z = -PI / 2;
    const tapeB = FF.mesh(new T.CylinderGeometry(0.008, 0.008, 0.15, 8, 1, true, PI, PI), M("orange"), -0.31, 0.325, 0.03, reg); tapeB.rotation.z = -PI / 2;
    FF.box(0.012, 0.03, 0.03, brass, -0.39, 0.325, 0.016, reg); FF.cyl(0.011, 0.02, brass, -0.39, 0.325, 0.03, reg, 8).rotation.z = PI / 2;                 // munsen clip
    const rx = -0.735, ry = -0.035;
    cylZ(0.042, 0.008, steel, rx, ry, 0.004, reg, cs); cylZ(0.027, 0.05, steel, rx, ry, 0.032, reg, cs);
    cylZ(0.037, 0.012, M("green"), rx, ry, 0.062, reg, cs); cylZ(0.034, 0.04, M("blackPlastic"), rx, ry, 0.086, reg, cs); disc(0.031, A.co2, rx, ry, 0.1065, reg);
    FF.cyl(0.006, 0.03, brass, rx + 0.012, ry + 0.045, 0.04, reg, 6); cylZ(0.03, 0.024, steel, rx + 0.012, ry + 0.088, 0.045, reg, cs); disc(0.0275, A.dial, rx + 0.012, ry + 0.088, 0.0575, reg);
    cylX(0.012, 0.03, SM("bld-teal", { color: 0x1f9a8a, roughness: 0.5 }), rx + 0.04, ry - 0.004, 0.036, reg, 8); cylX(0.014, 0.016, M("blackPlastic"), rx + 0.062, ry - 0.004, 0.036, reg, 8);
    FF.cyl(0.008, 0.035, steel, rx, ry - 0.04, 0.036, reg, 6);
    /* --- outlet: braided clear hose down to a white elbow through the wall */
    FF.tube([[rx, ry - 0.055, 0.036], [rx + 0.004, ry - 0.11, 0.04], [rx + 0.022, ry - 0.16, 0.036], [rx + 0.03, ry - 0.178, 0.03]], 0.0095, SM("bld-clear-hose", { color: 0xdfe6e2, roughness: 0.35 }), out, { radial: 6, seg: 10 });
    cylZ(0.014, 0.05, white, rx + 0.032, ry - 0.182, 0.012, out, 8); FF.cyl(0.011, 0.012, steel, rx, ry - 0.06, 0.036, out, 6);
    return { panel: panel, reg: reg, out: out };
  }
  /* louvred timber door leaf: hinge edge at x = 0, extends +x; out = +1 if local +z is the outside face */
  function buildLeaf(w, h, full, out) {
    const g = new T.Group(), fr = SM("bld-door-brown", { color: 0x6f4d3b, roughness: 0.9 }), sl = SM("bld-door-slat", { color: 0x7d5d4a, roughness: 0.9 }), sl2 = SM("bld-door-slat-b", { color: 0x8a6c58, roughness: 0.9 }), st = 0.068, th = 0.045;
    FF.box(st, h, th, fr, st / 2, h / 2, 0, g); FF.box(st, h, th, fr, w - st / 2, h / 2, 0, g);
    FF.box(w - 2 * st, 0.1, th, fr, w / 2, h - 0.05, 0, g); FF.box(w - 2 * st, 0.12, th, fr, w / 2, 0.06, 0, g); FF.box(w - 2 * st, 0.27, th * 0.8, SM("bld-door-rail", { color: 0x7a5744, roughness: 0.9 }), w / 2, 0.86, 0, g);
    const run = function (y0, y1, n) { const dy = (y1 - y0) / n; for (let i = 0; i < n; i++) { const m = FF.box(w - 2 * st, 0.007, 0.052, i % 3 === 1 ? sl2 : sl, w / 2, y0 + dy * (i + 0.5), 0, g); m.rotation.x = out * 0.6; } };
    run(0.12, 0.725, full ? 13 : 8); run(0.995, h - 0.1, full ? 22 : 13);
    for (const y of [0.25, 1.0, 1.75]) FF.box(0.012, 0.1, th + 0.012, M("galvDark"), -0.004, y, 0, g);                                // hinges
    return g;
  }
  /* green weld-mesh fence run with a gate. Local frame: runs along +x from x = 0, y up. */
  function buildFence(full) {
    const g = new T.Group(), gm = SM("bld-fence-green", { color: 0x1f6a48, roughness: 0.55 }), wire = SM("bld-fence-wire", { color: 0x237450, roughness: 0.55 }), H = 2.4, galv = M("galv");
    const post = function (x) { FF.box(0.06, H, 0.06, gm, x, H / 2, 0, g); FF.box(0.066, 0.012, 0.066, M("blackPlastic"), x, H + 0.006, 0, g); };
    const mesh = function (x0, x1, y0, y1, z) { const st = full ? 0.05 : 0.1, nx = Math.round((x1 - x0) / st), ny = Math.round((y1 - y0) / 0.2);
      for (let i = 1; i < nx; i++) FF.box(0.005, y1 - y0, 0.005, wire, x0 + (x1 - x0) * i / nx, (y0 + y1) / 2, z, g);
      for (let j = 0; j <= ny; j++) FF.box(x1 - x0, 0.006, 0.006, wire, (x0 + x1) / 2, y0 + (y1 - y0) * j / ny, z + 0.005, g); };
    post(0.03); post(1.15); post(2.43);
    /* gate between the first two posts: hinged on the first, locked to the second */
    const ga = 0.085, gb = 1.095, gy0 = 0.07, gy1 = 2.3;
    FF.box(0.04, gy1 - gy0, 0.04, gm, ga + 0.02, (gy0 + gy1) / 2, 0, g); FF.box(0.04, gy1 - gy0, 0.04, gm, gb - 0.02, (gy0 + gy1) / 2, 0, g);
    for (const y of [gy0 + 0.02, 1.2, gy1 - 0.02]) FF.box(gb - ga - 0.08, 0.04, 0.04, gm, (ga + gb) / 2, y, 0, g);
    mesh(ga + 0.04, gb - 0.04, gy0 + 0.04, gy1 - 0.04, -0.022);
    for (const y of [0.4, 1.9]) { FF.cyl(0.012, 0.09, galv, 0.072, y, 0, g, 8); }
    FF.box(0.07, 0.16, 0.055, gm, gb - 0.055, 1.08, -0.035, g); FF.box(0.035, 0.04, 0.02, M("brass"), gb - 0.03, 0.98, -0.07, g); const sh = FF.mesh(new T.TorusGeometry(0.012, 0.003, 4, 8, PI), M("steel"), gb - 0.03, 1.0, -0.07, g);
    /* fixed panel */
    mesh(1.18, 2.4, 0.06, 2.34, 0);
    for (const y of [0.25, 1.2, 2.15]) for (const x of [1.185, 2.395]) FF.box(0.03, 0.04, 0.03, galv, x, y, 0.012, g);
    return g;
  }

  /* Origin at footprint centre on the ground. Building 3.2 (x) by 2.4 (z), 2.9 high. The doors face +z and are at the +x (right-hand) end of the front.
     The green fence and gate run forward (+z) from the front right corner; the outlet pipe leaves the +x end wall, drops and runs along the outside of the fence. */
  FF.register("tankstore", {
    info: { title: "CO2 tank store", blurb: "Rendered block store holding two BOC Cryospeed LC200 liquid CO2 vessels. A changeover panel and a line regulator feed the hose that runs to the plots inside a white pipe.", dims: [3.4, 2.9, 2.6] },
    build: function (opts) {
      opts = opts || {};
      const full = opts.lod === "full", root = new T.Group(), comps = {}, C = function (id) { return comps[id] || (comps[id] = new T.Group()); };
      const W = 3.2, D = 2.4, H = 2.8, t = 0.2, dx0 = 0.2, dx1 = 1.25, dH = 2.0, render = M("render"), zi = D / 2 - t, xi = W / 2 - t;
      const renderDark = SM("bld-render-dark", { color: 0x97978f, roughness: 0.95 }), conc = M("concrete");
      /* ---- shell: floor, back and end walls, inside fittings */
      const sh = C("shell");
      FF.box(W - 0.02, 0.04, D - 0.02, conc, 0, 0.02, 0, sh); FF.box(1.9, 0.03, 1.0, conc, 0.75, 0.015, D / 2 + 0.5, sh);                                            // floor and the apron outside the doors
      FF.box(W, H, t, render, 0, H / 2, -D / 2 + t / 2, sh); FF.box(t, H, D - 2 * t, render, -W / 2 + t / 2, H / 2, 0, sh); FF.box(t, H, D - 2 * t, render, W / 2 - t / 2, H / 2, 0, sh);
      FF.box(W + 0.012, 0.3, 0.012, renderDark, 0, 0.15, -D / 2, sh); for (const s of [-1, 1]) FF.box(0.012, 0.3, D - 2 * t, renderDark, s * W / 2, 0.15, 0, sh);       // damp plinth band
      blockPlane(2 * xi, H, 0, H / 2, -zi + 0.002, 0, sh, 0); blockPlane(2 * zi, H, -xi + 0.002, H / 2, 0, PI / 2, sh, 0.37); blockPlane(2 * zi, H, xi - 0.002, H / 2, 0, -PI / 2, sh, 0.71);
      decal(0.3, 0.24, A.danger, 0.02, 1.46, -zi + 0.006, sh); decal(0.13, 0.095, A.red, 0.27, 1.4, -zi + 0.006, sh);
      for (const x of [0.12, 0.72]) { FF.box(0.2, 0.035, 0.05, M("galv"), x, 0.96, -zi + 0.027, sh); FF.box(0.2, 0.06, 0.004, M("galv"), x, 0.96, -zi + 0.004, sh); }      // old cylinder restraint brackets
      if (full) {
        const old = SM("bld-old-conduit", { color: 0x3a3532, roughness: 0.8 });
        bentTube([[-0.78, H - 0.15, -zi + 0.02], [-0.78, 1.28, -zi + 0.02], [-0.3, 1.28, -zi + 0.02]], 0.011, 0.03, old, sh, 6, 5); bentTube([[-1.38, 2.3, -zi + 0.02], [-0.78, 2.3, -zi + 0.02]], 0.011, 0.02, old, sh, 6, 2);
        cylZ(0.035, 0.03, M("galvDark"), -0.3, 1.28, -zi + 0.018, sh, 10); FF.tube([[-0.27, 1.27, -zi + 0.03], [-0.2, 1.2, -zi + 0.05], [-0.18, 0.95, -zi + 0.04], [-0.2, 0.78, -zi + 0.03]], 0.006, M("midGrey"), sh, { radial: 5, seg: 10 });
        for (const y of [1.6, 2.0]) FF.box(0.03, 0.012, 0.03, old, -0.78, y, -zi + 0.012, sh);
        const lean = grp(sh, -xi + 0.02, 0.04, -0.35); lean.rotation.z = -0.3; FF.box(0.012, 0.75, 0.95, SM("bld-old-board", { color: 0x9c9585, roughness: 0.9 }), 0.006, 0.375, 0, lean);   // board leaning on the left wall
      }
      /* ---- front wall with its signs */
      const fwG = C("frontwall"), zf = D / 2;
      FF.box(dx0 + W / 2, H, t, render, (dx0 - W / 2) / 2, H / 2, zf - t / 2, fwG); FF.box(W / 2 - dx1, H, t, render, (W / 2 + dx1) / 2, H / 2, zf - t / 2, fwG); FF.box(dx1 - dx0, H - dH, t, render, (dx0 + dx1) / 2, (H + dH) / 2, zf - t / 2, fwG);
      FF.box(dx0 + W / 2 + 0.006, 0.3, 0.012, renderDark, (dx0 - W / 2) / 2, 0.15, zf, fwG); FF.box(W / 2 - dx1 + 0.006, 0.3, 0.012, renderDark, (W / 2 + dx1) / 2, 0.15, zf, fwG);
      blockPlane(dx0 + xi, H, (dx0 - xi) / 2, H / 2, zi - 0.002, PI, fwG, 0.2); blockPlane(xi - dx1, H, (xi + dx1) / 2, H / 2, zi - 0.002, PI, fwG, 0.55); blockPlane(dx1 - dx0, H - dH, (dx0 + dx1) / 2, (H + dH) / 2, zi - 0.002, PI, fwG, 0.1);
      const frameM = SM("bld-door-brown", { color: 0x6f4d3b, roughness: 0.9 });
      FF.box(0.05, dH, 0.09, frameM, dx0 + 0.025, dH / 2, zf - 0.045, fwG); FF.box(0.05, dH, 0.09, frameM, dx1 - 0.025, dH / 2, zf - 0.045, fwG); FF.box(dx1 - dx0, 0.05, 0.09, frameM, (dx0 + dx1) / 2, dH - 0.025, zf - 0.045, fwG);
      decal(0.44, 0.31, A.flam, -0.45, 1.46, zf + 0.004, fwG); FF.box(0.46, 0.33, 0.003, M("alu"), -0.45, 1.46, zf + 0.0015, fwG);
      decal(0.2, 0.2, A.blueA, -1.25, 1.66, zf + 0.004, fwG); decal(0.24, 0.24, A.blueB, -1.3, 1.4, zf + 0.004, fwG);
      FF.box(0.095, 0.095, 0.045, SM("bld-switch-green", { color: 0x8fb79b, roughness: 0.6 }), -0.12, 1.17, zf + 0.022, fwG); FF.box(0.05, 0.05, 0.01, M("greyPlastic"), -0.12, 1.17, zf + 0.05, fwG);     // old weatherproof switch
      /* ---- roof */
      const rf = C("roof");
      FF.box(W + 0.2, 0.1, D + 0.2, SM("bld-roof-slab", { color: 0x74766f, roughness: 0.95 }), 0, H + 0.05, 0, rf); FF.box(W + 0.22, 0.02, D + 0.22, M("roofDark"), 0, H + 0.105, 0, rf);
      if (full) { for (let i = 0; i < 6; i++) FF.box(0.05, 0.16, 2 * zi - 0.01, M("timber"), -xi + 0.25 + i * (2 * xi - 0.5) / 5, H - 0.081, 0, rf); FF.box(2 * xi - 0.01, 0.02, 2 * zi - 0.01, M("timberWeathered"), 0, H - 0.011, 0, rf);
        FF.box(1.2, 0.05, 0.1, M("whitePlastic"), 0.4, H - 0.2, -0.55, rf); cylX(0.014, 1.16, M("greyPlastic"), 0.4, H - 0.235, -0.55, rf, 8); }
      /* ---- doors, standing open */
      const dr = C("doors"), lw = (dx1 - dx0 - 0.1) / 2 - 0.004;
      const L1 = buildLeaf(lw, dH - 0.07, full, 1); L1.position.set(dx0 + 0.05, 0.015, zf + 0.025); L1.rotation.y = -100 * PI / 180; dr.add(L1);
      const L2 = buildLeaf(lw, dH - 0.07, full, -1); L2.position.set(dx1 - 0.05, 0.015, zf + 0.025); L2.rotation.y = PI + 96 * PI / 180; dr.add(L2);
      /* white pull handle, bolts and lock plates */
      for (const y of [0.9, 1.14]) FF.box(0.018, 0.018, 0.05, M("whitePlastic"), lw - 0.035, y, 0.045, L1); FF.box(0.022, 0.28, 0.022, M("whitePlastic"), lw - 0.035, 1.02, 0.075, L1);
      FF.box(0.04, 0.16, 0.008, M("whitePlastic"), lw - 0.035, 1.3, -0.026, L1); FF.box(0.04, 0.12, 0.008, M("galv"), lw - 0.035, 0.55, -0.026, L1); FF.box(0.03, 0.03, 0.03, M("brass"), lw - 0.035, 0.52, -0.045, L1);
      FF.box(0.04, 0.14, 0.008, M("whitePlastic"), lw - 0.035, 1.3, 0.026, L2); FF.box(0.04, 0.12, 0.008, M("galv"), lw - 0.035, 0.62, 0.026, L2);
      /* ---- vessels */
      const p1 = [0.6, -0.3], p2 = [0.95, 0.25];
      const t1 = buildTank({ detail: full, frost: true, labelTheta: -0.2 }); t1.position.set(p1[0], 0.04, p1[1]); C("tank1").add(t1);
      const t2 = buildTank({ detail: full, frost: false, labelTheta: -0.75, tag: true }); t2.position.set(p2[0], 0.04, p2[1]); C("tank2").add(t2);
      const g1 = buildGauge(-0.15, full); g1.position.set(p1[0], 0.04, p1[1]); C("gauges").add(g1); const g2 = buildGauge(-0.3, full); g2.position.set(p2[0], 0.04, p2[1]); C("gauges").add(g2);
      /* ---- gas train on the +x wall */
      const gt = buildGasTrain(full), px = xi, py = 1.5, pz = 0.05, place = function (g, id) { g.position.set(px, py, pz); g.rotation.y = -PI / 2; C(id).add(g); };
      place(gt.panel, "panel"); place(gt.reg, "regulator"); place(gt.out, "outlet");
      /* ---- hoses from each vessel to the panel inlets */
      const hs = C("hoses"), hose = SM("bld-hose", { color: 0x1a1c1d, roughness: 0.7 }), yT = 0.04 + 1.405, yI = py - 0.168, xI = px - 0.052;
      const run = function (pts) { FF.tube(pts, 0.0095, hose, hs, { radial: full ? 7 : 5, seg: full ? 30 : 14, tension: 0.5 }); const a = pts[0], b = pts[pts.length - 1]; cylX(0.012, 0.06, M("steel"), a[0] + 0.03, a[1], a[2], hs, 8); FF.cyl(0.012, 0.06, M("steel"), b[0], b[1] - 0.03, b[2], hs, 8); cylX(0.015, 0.02, M("brass"), a[0] - 0.005, a[1], a[2], hs, 6); FF.cyl(0.015, 0.018, M("brass"), b[0], b[1] + 0.008, b[2], hs, 6); };
      run([[p2[0] + 0.215, yT, p2[1]], [p2[0] + 0.29, yT - 0.005, p2[1] + 0.02], [p2[0] + 0.35, yT - 0.12, p2[1] + 0.07], [p2[0] + 0.37, yT - 0.33, p2[1] + 0.08], [xI - 0.01, yT - 0.42, p2[1] + 0.03], [xI, yT - 0.33, pz + 0.185], [xI, yI - 0.1, pz + 0.177], [xI, yI, pz + 0.177]]);
      run([[p1[0] + 0.215, yT, p1[1]], [p1[0] + 0.32, yT - 0.005, p1[1]], [p1[0] + 0.5, yT - 0.11, p1[1] + 0.03], [p1[0] + 0.64, yT - 0.31, p1[1] + 0.1], [xI - 0.03, yT - 0.41, p1[1] + 0.17], [xI, yT - 0.33, pz - 0.13], [xI, yI - 0.1, pz - 0.138], [xI, yI, pz - 0.138]]);
      /* ---- outlet pipe outside: through the wall, down, and away along the fence under cover boards */
      const op = C("outlet"), white = M("whitePlastic"), oy = py - 0.035 - 0.182, oz = pz - 0.735 + 0.032, ox = W / 2 + 0.045, runX = 1.8, endZ = 3.75;
      cylX(0.012, t + 0.06, white, W / 2 - t / 2 + 0.01, oy, oz, op, 8);
      bentTube([[W / 2 + 0.01, oy, oz], [ox, oy, oz], [ox, 0.06, oz], [runX, 0.045, oz + 0.25], [runX, 0.045, endZ]], 0.012, 0.05, white, op, full ? 8 : 6, full ? 8 : 5);
      for (const y of [0.45, 0.95]) { FF.box(0.012, 0.03, 0.05, white, W / 2 + 0.006, y, oz, op); FF.box(0.04, 0.03, 0.012, white, ox - 0.01, y, oz + 0.017, op); }
      FF.cyl(0.016, 0.03, white, ox, oy - 0.02, oz, op, 8); cylZ(0.016, 0.04, white, runX, 0.045, endZ - 0.02, op, 8);
      const bd = mats.grey(), q = FF.rng(3);
      for (let i = 0; i < 3; i++) rbox(0.24 + q() * 0.06, 0.028, 0.8, bd[i % 4], runX + 0.02 + (q() - 0.5) * 0.06, 0.082 + (i % 2) * 0.012, 1.35 + i * 0.78, op, 0, (q() - 0.5) * 0.12, 0);
      /* ---- fence and gate, running forward from the front right corner */
      const fc = buildFence(full); fc.position.set(W / 2 + 0.045, 0, zf - 0.07); fc.rotation.y = -PI / 2; C("fence").add(fc);
      for (const y of [0.7, 2.1]) { FF.box(0.06, 0.05, 0.004, M("galv"), W / 2 + 0.03, y, zf - 0.11, C("fence")); FF.box(0.005, 0.05, 0.07, M("galv"), W / 2 + 0.003, y, zf - 0.14, C("fence")); cylX(0.007, 0.008, M("galvDark"), W / 2 + 0.008, y, zf - 0.155, C("fence"), 6); }
      /* ---- assemble */
      const defs = [
        ["shell", "Block shell and floor", "Single-skin concrete block store, cement rendered outside and left bare inside, with a concrete floor. It keeps the liquid CO2 vessels shaded, ventilated and locked away.", [0, 0, 0], 1],
        ["frontwall", "Front wall and warning signs", "The rendered front wall with the door opening at its right-hand end. It still carries the old flammable-gas and keep-locked signs from when the store held acetylene.", [0, 0, 1.9], 2],
        ["roof", "Flat roof slab", "Thin flat roof on timber joists, overhanging the walls slightly. It keeps sun and rain off the vessels.", [0, 1.7, 0], 3],
        ["doors", "Louvred timber doors", "Pair of brown louvred doors, about 1.05 m by 2.0 m overall. The slats let any leaked CO2 drain out at low level instead of pooling inside.", [0, 0, 2.7], 4],
        ["tank1", "BOC Cryospeed LC200 vessel 1 (in use)", "200 litre vacuum-insulated vessel of refrigerated liquid CO2, 0.5 m across and 1.55 m tall. The frost band shows it is the one being drawn from.", [-0.75, 0, 0], 5],
        ["tank2", "BOC Cryospeed LC200 vessel 2 (reserve)", "The second vessel, connected to the other inlet of the changeover panel.", [-0.75, 0, 0], 6],
        ["gauges", "CryoGauge level gauges", "A battery-powered digital contents gauge on a stem above each vessel. It shows how full the vessel is as a percentage.", [-0.75, 0.5, 0], 7],
        ["panel", "GASARC changeover panel", "Stainless wall panel joining the two vessels: an isolation valve on each inlet, one regulator in the middle and a brass relief valve that vents outside. Whether it changes over automatically or by hand is to confirm.", [-0.32, 0, 0], 8],
        ["hoses", "High-pressure hoses", "Two black braided hoses, one from each vessel's gas-use valve up to the inlets under the changeover panel.", [-0.55, 0.62, 0], 9],
        ["regulator", "Copper run and CO2 line regulator", "15 mm copper from the panel's isolation valve to a single-stage regulator, which drops the gas to line pressure for the long run to the field.", [-0.32, 0.3, 0], 10],
        ["outlet", "Outlet pipe to the plots", "A short clear hose from the regulator to a white pipe through the wall. Outside it drops to the ground and runs under cover boards along the fence toward the flowmeter manifold.", [0.55, 0, 0], 11],
        ["fence", "Weld-mesh fence and gate", "Green weld-mesh security fence, 2.4 m high, bracketed to the corner of the store, with a padlocked gate onto the haul road.", [1.1, 0, 0.35], 12]
      ];
      if (!full) { const all = new T.Group(); defs.forEach(function (d) { if (comps[d[0]]) all.add(comps[d[0]]); }); return FF.shadow(finish(all)); }
      defs.forEach(function (d) { const node = finish(comps[d[0]]); root.add(node); FF.component(root, { id: d[0], name: d[1], desc: d[2], node: node, explode: d[3], step: d[4] }); });
      return FF.shadow(root);
    }
  });
})();
