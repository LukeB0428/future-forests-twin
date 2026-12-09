/* Future Forests twin: the "Chamber system" mode. One enriched chamber as a working system: gas, air, sensing, control, data and power,
   with the far-away parts of the chain on separate blocks of ground at compressed distance. Own scene, camera and controls on the page's renderer;
   app.js hands over the frame loop, picking and resize while this mode is showing. All wording and facts live in sysdata.js. */
(function () {
  "use strict";
  window.FFSystem = { create: create };

  function create(ctx) {
    const T = ctx.T, FF = ctx.FF, D = ctx.D, SD = window.FFSYSDATA, $ = ctx.$, el = ctx.el, css = ctx.css;
    const renderer = ctx.renderer, canvas = ctx.canvas, stage = ctx.stage, part = ctx.part;
    let reduced = !!ctx.reduceMotion;
    const labelsEl = $("#sysLabels"), pad2 = (n) => String(n).padStart(2, "0"), V = (x, y, z) => new T.Vector3(x, y, z);
    const SUB = {}; SD.SUBS.forEach((s) => { SUB[s.id] = s; });
    const COMP = {}; SD.COMPS.forEach((c) => { COMP[c.id] = c; });
    const val = (v, n) => (typeof v === "function" ? v(n) : v);
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

    const state = { plot: 7, built: false, building: false, active: false, layers: { gas: true, air: true, sensing: true, control: true, data: true, power: true }, saved: null,
      skins: true, notes: true, plants: true, step: -1, sel: null, variant: "enriched", view: "chamber", night: false, solo: null };

    /* ── scene, camera, lights ── */
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, 0.04, 400), controls = new T.OrbitControls(camera, canvas);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 0.2; controls.maxDistance = 70; controls.enabled = false;
    let rig = null, root = null, fly = null, selBox = null;
    const own = [];                                   // geometries made here, disposed when the scene is rebuilt
    const mats = {}, matsFaint = {};                   // one glowing material per subsystem (and a fainter one for "to confirm" runs)
    const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const inkMat = FF.stdMat("sys-ink", { color: 0x1b292c, roughness: 0.7 });
    SD.SUBS.forEach((s) => {
      mats[s.id] = new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0, emissiveIntensity: 0.55 });
      matsFaint[s.id] = new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0, emissiveIntensity: 0.4, transparent: true, opacity: 0.42, depthWrite: false });
    });
    const stripe2 = new T.MeshStandardMaterial({ roughness: 0.55, emissiveIntensity: 0.5 });   // second colour of the striped control line
    const ghostCache = {};
    let S = null;                                      // everything built for the current plot

    function setColours() {
      const lin = (name) => new T.Color(css(name) || "#888888").convertSRGBToLinear();
      SD.SUBS.forEach((s) => { const c = lin("--sys-" + s.id); for (const m of [mats[s.id], matsFaint[s.id]]) { m.color.copy(c); m.emissive.copy(c); } });
      const c2 = lin("--sys-control-2"); stripe2.color.copy(c2); stripe2.emissive.copy(c2);
      inkMat.color.copy(lin("--ink"));
      if (selBox) selBox.material.color.copy(new T.Color(css("--ink")));
    }
    function applyTheme() { const d = ctx.isDark(); if (rig) { rig.hemi.intensity = d ? 0.18 : 0.34; rig.sun.intensity = d ? 0.8 : 1.5; } setColours(); }

    /* ── polyline tools: every route is resampled to even spacing so dashes, beads and moving markers share one parametrisation ── */
    function fillet(pts, rr) {
      if (pts.length < 3) return pts.slice(); const out = [pts[0].clone()];
      for (let i = 1; i < pts.length - 1; i++) { const A = pts[i - 1], B = pts[i], C = pts[i + 1], ab = A.clone().sub(B), cb = C.clone().sub(B), la = ab.length(), lc = cb.length(), d = Math.min(rr, la * 0.45, lc * 0.45);
        if (d < 1e-5) { out.push(B.clone()); continue; } const P1 = B.clone().addScaledVector(ab, d / la), P2 = B.clone().addScaledVector(cb, d / lc);
        for (let k = 0; k <= 5; k++) { const u = k / 5, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; out.push(V(a * P1.x + b * B.x + c * P2.x, a * P1.y + b * B.y + c * P2.y, a * P1.z + b * B.z + c * P2.z)); } }
      out.push(pts[pts.length - 1].clone()); return out;
    }
    function resample(pts, ds) {
      let L = 0; const cum = [0]; for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); cum.push(L); }
      const n = Math.max(2, Math.ceil(L / ds) + 1), out = []; let j = 0;
      for (let i = 0; i < n; i++) { const d = L * i / (n - 1); while (j < pts.length - 2 && cum[j + 1] < d) j++; const seg = cum[j + 1] - cum[j], u = seg > 1e-9 ? (d - cum[j]) / seg : 0; out.push(pts[j].clone().lerp(pts[j + 1], Math.max(0, Math.min(1, u)))); }
      return { pts: out, len: L, ds: L / (n - 1) };
    }
    function polyCurve(p) {                               // a THREE.Curve over evenly spaced points
      const c = new T.Curve(), n = p.length - 1;
      const at = (u, target) => { const f = Math.max(0, Math.min(1, u)) * n, i = Math.min(n - 1, Math.floor(f)); return (target || new T.Vector3()).copy(p[i]).lerp(p[i + 1], f - i); };
      c.getPoint = at; c.getPointAt = at;
      c.getTangentAt = c.getTangent = (u, target) => { const f = Math.max(0, Math.min(1, u)) * n, i = Math.min(n - 1, Math.floor(f)); const v = (target || new T.Vector3()).copy(p[i + 1]).sub(p[i]); if (v.lengthSq() < 1e-12 && i > 0) v.copy(p[i]).sub(p[i - 1]); return v.normalize(); };
      c.getLength = () => { let L = 0; for (let i = 0; i < n; i++) L += p[i].distanceTo(p[i + 1]); return L; };
      return c;
    }
    const tubeOf = (p, r, radial) => new T.TubeGeometry(polyCurve(p), Math.max(1, p.length - 1), r, radial || 6, false);
    function coneAt(pos, dir, r, h) { const g = new T.ConeGeometry(r, h, 10); const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()); g.applyMatrix4(new T.Matrix4().compose(pos, q, V(1, 1, 1))); return g; }
    function sphereAt(pos, r) { const g = new T.SphereGeometry(r, 8, 6); g.translate(pos.x, pos.y, pos.z); return g; }
    const merge = (list) => { const g = list.length === 1 ? list[0] : T.BufferGeometryUtils.mergeBufferGeometries(list, false); if (list.length > 1) list.forEach((q) => q.dispose()); own.push(g); return g; };

    /* A route: a run of one subsystem drawn in that subsystem's colour and line style, with optional flow markers.
       o: { r radius, k scale of the pattern (1 outdoors, about 0.1 inside the box), style, smooth, faint, comp, pick, flow: {every, speed, gated}, arrows } */
    function route(sub, raw, o) {
      o = o || {}; const k = o.k || 1, r = o.r || 0.014 * k, style = o.style || SUB[sub].style;
      const base = o.smooth ? new T.CatmullRomCurve3(raw, false, "centripetal").getPoints(raw.length * 14) : fillet(raw, (o.fillet === undefined ? 0.09 : o.fillet) * k);
      const rs = resample(base, (o.ds || 0.035) * k), p = rs.pts, n = p.length, mat = (o.faint ? matsFaint : mats)[sub];
      const span = (a, b) => { const i0 = Math.max(0, Math.round(a / rs.ds)), i1 = Math.min(n - 1, Math.round(b / rs.ds)); return i1 > i0 ? p.slice(i0, i1 + 1) : null; };
      const draw = (r) => { const geos = [], geos2 = [];
        const dashes = (pat, into2) => { let d = 0, i = 0; while (d < rs.len - 1e-6) { const len = pat[i % pat.length] * k, seg = span(d, Math.min(rs.len, d + len)); if (seg) { if (i % 2 === 0) geos.push(tubeOf(seg, r)); else if (into2) geos2.push(tubeOf(seg, r)); } d += len; i++; } };
        if (style === "solid") geos.push(tubeOf(p, r, 8));
        else if (style === "dash") dashes([0.22, 0.1]);
        else if (style === "dashdot") dashes([0.2, 0.07, 0.035, 0.07]);
        else if (style === "stripe") dashes([0.09, 0.09], true);
        else if (style === "bead") { geos.push(tubeOf(p, r * 0.5)); const step = Math.max(1, Math.round(0.12 * k / rs.ds)); for (let i = 0; i < n; i += step) geos.push(sphereAt(p[i], r * 1.25)); }
        else if (style === "dots") { const step = Math.max(1, Math.round(0.13 * k / rs.ds)); for (let i = 0; i < n; i += step) geos.push(sphereAt(p[i], r)); }
        else if (style === "chevron") { geos.push(tubeOf(p, r * 0.6)); const step = Math.max(2, Math.round(0.42 * k / rs.ds)); for (let i = Math.floor(step / 2); i < n - 1; i += step) geos.push(coneAt(p[i], p[i + 1].clone().sub(p[i]), r * 2.3, r * 5)); }
        const out = [], m = new T.Mesh(merge(geos), mat); m.userData.comp = o.comp || null; g.add(m); out.push(m);
        if (geos2.length) { const m2 = new T.Mesh(merge(geos2), stripe2); g.add(m2); out.push(m2); } return out; };
      const g = S.G[sub], R = { sub: sub, p: p, len: rs.len, ds: rs.ds, comp: o.comp || null, tag: o.tag || null, meshes: [], far: null, arrow: null, off: false };
      R.meshes = draw(r); if (o.far) R.far = draw(r * o.far);                                    // a heavier copy for the whole-chain view, where the near one would thin to a hair
      /* static arrow heads: always present, shown only when motion is reduced (the chevron style carries its own) */
      if (style !== "chevron" && o.arrows !== false && rs.len > 0.25 * k) { const ag = [], cnt = Math.max(1, Math.round(rs.len / (1.6 * k))); for (let a = 0; a < cnt; a++) { const i = Math.min(n - 2, Math.max(1, Math.round((a + 0.5) / cnt * (n - 1)))); ag.push(coneAt(p[i], p[i + 1].clone().sub(p[i - 1]), Math.max(r * 2.6, 0.018 * k), Math.max(r * 6, 0.05 * k))); }
        const am = new T.Mesh(merge(ag), mat); g.add(am); R.arrow = am; }
      if (o.pick && o.comp) { const pm = new T.Mesh(tubeOf(resample(p, 0.15 * k).pts, Math.max(r * 4, 0.07 * k), 5), hitMat); own.push(pm.geometry); pm.userData.comp = o.comp; pm.userData.prio = 3; pm.userData.sub = sub; root.add(pm); S.picks.push(pm); }
      if (o.flow) { const f = o.flow, cnt = Math.max(1, Math.round(rs.len / (f.every * k))), mr = (f.size || r * 1.9); for (let i = 0; i < cnt; i++) { const mk = new T.Mesh(f.cube ? S.geoCube : S.geoBall, mat); mk.scale.setScalar(mr); g.add(mk); S.markers.push({ m: mk, R: R, off: i / cnt, speed: f.speed * k, gated: !!f.gated }); } }
      S.routes.push(R); return R;
    }
    const at = (R, f) => { const x = Math.max(0, Math.min(1, f)) * (R.p.length - 1), i = Math.min(R.p.length - 2, Math.floor(x)); return R.p[i].clone().lerp(R.p[i + 1], x - i); };

    /* ── labels over the model (HTML, so they stay crisp and follow the theme) ── */
    const labels = [];
    function label(text, pos, o) {
      o = o || {}; const isBtn = !!o.comp, e = el(isBtn ? "button" : "div", { class: "slab" + (o.cls ? " " + o.cls : "") }, text);
      if (o.sub) e.setAttribute("data-sub", o.sub);
      if (isBtn) { e.setAttribute("aria-label", "Show " + COMP[o.comp].name); e.addEventListener("click", () => selectComp(o.comp, true)); }
      labelsEl.appendChild(e); const L = { el: e, v: pos.clone(), comp: o.comp || null, sub: o.sub || null, maxDist: o.maxDist || 1e9, minDist: o.minDist || 0, prio: o.prio === undefined ? 5 : o.prio, group: o.group || null, w: 0, h: 0 }; labels.push(L); return L;
    }
    const quad = (q) => [[-0.85, -0.7], [0.85, -0.7], [-0.85, 0.7], [0.85, 0.7]][q - 1];
    const W = (obj, a) => obj.localToWorld(V(a[0], a[1], a[2]));
    function ghost(m) { if (!ghostCache[m.uuid]) { const c = m.clone(); c.opacity = m.opacity * 0.42; c.userData.noBake = true; ghostCache[m.uuid] = c; } return ghostCache[m.uuid]; }

    function clearScene() {
      if (root) scene.remove(root); root = null;
      own.forEach((g) => g.dispose()); own.length = 0;
      labels.forEach((l) => l.el.remove()); labels.length = 0; pkt.forEach((q) => { if (q.lab) q.lab.remove(); }); pkt.length = 0;
      if (selBox) { scene.remove(selBox); selBox = null; }
    }

    /* ── build everything for plot n ── */
    function buildScene(n) {
      clearScene();
      const s = D.SIDE[n] || -1, Y = 0.035;                    // s: -1 post left of the door, +1 right; Y: buried lines are drawn just above the ground
      root = new T.Group(); scene.add(root);
      S = { n: n, s: s, G: {}, routes: [], markers: [], arrowMeshes: [], picks: [], boxes: {}, anchors: {}, anim: [], skins: [], groups: {}, geoBall: new T.SphereGeometry(1, 10, 8), geoCube: new T.BoxGeometry(1.7, 1.7, 1.7), views: {} };
      own.push(S.geoBall, S.geoCube);
      SD.SUBS.forEach((q) => { const g = new T.Group(); root.add(g); S.G[q.id] = g; });
      if (!rig) { rig = FF.lightRig(scene, renderer, { extent: 17, sunPos: [-16, 24, 17], mapSize: 2048, dark: ctx.isDark() }); rig.sun.target.position.set(-1, 0, 0); rig.sun.shadow.normalBias = 0.012; }

      /* ground: four blocks. The gaps between them are where distance has been left out. */
      const isle = (cx, cz, w, d, kind) => { const g = part("isle", { w: w, d: d, kind: kind }); g.position.set(cx, 0, cz); root.add(g); return g; };
      const ISLE = { main: [-1.65, 0.3, 9.9, 7.8], store: [-6.8, -6.9, 5.9, 4.4], pi: [5.6, 2.3, 3.0, 3.4], cloud: [5.8, -1.8, 3.2, 2.2] };    // [centre x, centre z, width, depth]
      isle(ISLE.main[0], ISLE.main[1], ISLE.main[2], ISLE.main[3], "grass"); S.isles = { gasFar: isle(ISLE.store[0], ISLE.store[1], ISLE.store[2], ISLE.store[3], "gravel"), pi: isle(ISLE.pi[0], ISLE.pi[1], ISLE.pi[2], ISLE.pi[3], "grass"), cloud: isle(ISLE.cloud[0], ISLE.cloud[1], ISLE.cloud[2], ISLE.cloud[3], "sheet") };

      /* the chamber and what stands at it, true to scale, in the chamber's own frame (door wall at z = +1.5) */
      const cl = new T.Group(); root.add(cl); S.groups.cluster = cl;
      const bedOpts = { kind: "chamber", seed: n }, bed = part("bed", bedOpts); cl.add(bed); S.groups.bed = bed;
      const hAt = (FF.parts.bed && FF.parts.bed.heightAt) ? (x, z) => FF.parts.bed.heightAt(bedOpts, x, z) : () => 0.05;
      const plants = new T.Group(); cl.add(plants); S.groups.plants = plants;
      (function () { const oak = ctx.variants("oak", 0x4f7f3c, 0.45), birch = ctx.variants("birch", 0x5f9a48, 1.2), tallB = birch.filter((v) => v.kind === "tall" || (!v.kind && v.height >= 0.9)), r = FF.rng(n * 131);
        const lists = new Map(), d = new T.Object3D();
        for (let q = 1; q <= 4; q++) { const c = quad(q); let k = 0; for (let row = 0; row < 5; row++) for (let j = 0; j < 3; j++) { if (++k > 14) break;
          const lx = c[0] + (j - 1) * 0.3 + (r() - 0.5) * 0.08, lz = c[1] + (row - 2) * 0.25 + (r() - 0.5) * 0.08, isB = r() < (lx > 0 ? 0.82 : 0.18), a = r(), b = r(), cc = r();
          let pool = isB ? tallB : oak; if (!pool.length) pool = isB ? birch : oak; const v = pool[Math.floor(a * pool.length) % pool.length];
          d.position.set(lx, hAt(lx, lz), lz); d.rotation.set(0, b * Math.PI * 2, 0); const sc = Math.min(0.88 + cc * 0.26, isB && v.height > 1.6 ? 1.04 : 9); d.scale.set(sc, sc, sc); d.updateMatrix();
          if (!lists.has(v)) lists.set(v, []); lists.get(v).push(d.matrix.clone()); } }
        lists.forEach((ms, v) => { const im = new T.InstancedMesh(v.geometry, v.material, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; plants.add(im); });
      })();
      const struct = new T.Group(); cl.add(struct); S.groups.struct = struct;          // chamber, pipe and blower: absent at an open plot
      const ch = part("chamber", { lod: "full", doorOpen: 0.85 }); struct.add(ch);
      ch.traverse((m) => { if (m.isMesh && m.userData.skin) { m.material = ghost(m.material); m.castShadow = false; S.skins.push(m); } });
      const du = part("duct", { lod: "full" }); if (s === 1) du.scale.x = -1; struct.add(du);
      const bl = part("blower", { lod: "full", co2: true, lidOff: 1 }); bl.position.set(s * 1.95, 0, 0.93); if (s === 1) bl.scale.x = -1; struct.add(bl); if (bl.userData.animate) S.anim.push(bl.userData.animate);
      const postG = new T.Group(); cl.add(postG); S.groups.post = postG;
      const tp = part("traypost", { lod: "full", brackets: true }); tp.position.set(s * 1.05, 0, 1.8); postG.add(tp);
      const mount = tp.userData.mount || tp, unitG = new T.Group(); mount.add(unitG); if (!tp.userData.mount) unitG.position.set(0, 0.98, 0.03); S.groups.unit = unitG; S.mount = mount;
      const enc = part("controller", { lod: "full", kind: "ctrl", lcd: D.LCD[n] || "blue", readout: ctx.lcdLines(n) || undefined, lidOpen: 0 }); unitG.add(enc); if (enc.userData.animate) S.anim.push(enc.userData.animate);
      const hiveG = new T.Group(); cl.add(hiveG); S.groups.hive = hiveG;
      const hq = quad(D.HIVE[n] || 2), hv = part("hive", { lod: "full", mode: "hang", cord: 1.72 }); hv.position.set(hq[0] * 0.62, 0.42, hq[1] * 0.72); hiveG.add(hv);
      const sl = part("soilloggers", { lod: "full" }); sl.position.set(0.55, 0, 0.95); cl.add(sl);

      /* the far parts of the chain, each on its own block */
      const gasG = new T.Group(); root.add(gasG); S.groups.gasFar = gasG;
      const man = part("manifold", { lod: "full" }); man.position.set(-4.9, 0, -1.6); gasG.add(man); if (man.userData.animate) S.anim.push(man.userData.animate);
      const sg = new T.Group(); sg.position.set(-8.0, 0, -6.8); sg.rotation.y = Math.PI / 2; gasG.add(sg);
      const st = part("tankstore", { lod: "full" }); sg.add(st); sg.add(part("storecut", {}));
      const stNode = {}; (st.userData.components || []).forEach((c) => { stNode[c.id] = c.node; if (["shell", "frontwall", "roof", "doors", "fence"].indexOf(c.id) >= 0) c.node.visible = false; });
      const piG = new T.Group(); root.add(piG); S.groups.pi = piG;
      const ptp = part("traypost", { lod: "site", brackets: true }); ptp.position.set(5.6, 0, 2.7); piG.add(ptp);
      const pi = part("pi", { lod: "full", lidOpen: 1 }); if (ptp.userData.mount) ptp.userData.mount.add(pi); else { pi.position.set(0, 0.98, 0.03); ptp.add(pi); } if (pi.userData.animate) S.anim.push(pi.userData.animate);
      FF.box(1.95, 0.012, 0.05, inkMat, 6.125, 0.006, 2.4, piG); FF.box(0.05, 0.012, 1.8, inkMat, 5.15, 0.006, 1.5, piG);      // chamber 12's door-wall corner, as a line on the ground
      const cb = part("cloudboard", {}); cb.position.set(5.8, 0, -1.8); root.add(cb); S.groups.cloud = cb;
      FF.shadow(cl); FF.shadow(gasG); FF.shadow(piG); plants.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      root.updateMatrixWorld(true);

      const stW = (a) => W(st, a), manW = (a) => W(man, a), encW = (a) => W(enc, a), blW = (a) => W(bl, a), tpW = (a) => W(tp, a), piW = (a) => W(pi, a), duW = (a) => W(du, a), ptpW = (a) => W(ptp, a);
      const breakAt = (sub, a, b, text, lift) => { const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a), L = Math.hypot(d.x, d.z); const g = part("breakmark", { length: L }); g.position.copy(mid); g.rotation.y = -Math.atan2(d.z, d.x); S.G[sub].add(g); label(text, V(mid.x, mid.y + (lift || 0.42), mid.z), { cls: "brk", prio: 3 }).layer = sub; return g; };

      /* ── GAS ── */
      const fl = { every: 0.75, speed: 0.6, gated: true }, IN = { k: 0.1, r: 0.0058, flow: { every: 0.9, speed: 0.6, gated: true, size: 0.0068 } };
      route("gas", [[0.815, 1.445, -0.3], [1.08, 1.37, -0.27], [1.25, 1.13, -0.16], [1.26, 1.33, -0.09]].map(stW), { smooth: true, r: 0.011, far: 2.2, comp: "vessels", flow: fl });
      route("gas", [[1.165, 1.445, 0.25], [1.24, 1.3, 0.31], [1.26, 1.13, 0.27], [1.26, 1.33, 0.227]].map(stW), { smooth: true, r: 0.011, far: 2.2, comp: "vessels", arrows: false });
      route("gas", [[1.26, 1.33, -0.09], [1.26, 1.6, 0.06], [1.26, 1.33, 0.227]].map(stW), { r: 0.011, far: 2.2, fillet: 0.03, comp: "panel", arrows: false });
      route("gas", [[1.26, 1.6, 0.06], [1.26, 1.97, 0.06], [1.26, 1.87, -0.22], [1.26, 1.84, -0.6], [1.26, 1.6, -0.67]].map(stW), { r: 0.011, far: 2.2, fillet: 0.05, comp: "linereg", flow: fl });
      const o1 = stW([1.8, 0.07, 3.75]), gx = o1.x + 0.18, gapA = V(gx, Y, ISLE.store[1] + ISLE.store[3] / 2 - 0.05), gapB = V(gx, Y, ISLE.main[1] - ISLE.main[3] / 2 + 0.05);
      route("gas", [stW([1.26, 1.6, -0.67]), stW([1.26, 1.29, -0.655]), stW([1.645, 1.283, -0.653]), stW([1.645, 0.07, -0.653]), stW([1.8, 0.07, -0.33]), o1, V(gx, Y, o1.z + 0.3), gapA], { r: 0.013, far: 2, fillet: 0.12, comp: "supply", pick: true, flow: fl });
      const fbl = man.userData.feedBase || [-0.032, 0, 0.12], fb = manW(fbl);
      route("gas", [gapB, V(gx - 0.1, Y, -2.75), V(fb.x + 0.02, Y, fb.z - 0.62), V(fb.x, Y, fb.z)], { r: 0.013, far: 2, fillet: 0.3, comp: "supply", pick: true, flow: fl });
      breakAt("gas", gapA, gapB, "not to scale · route length to confirm");
      const out = ((man.userData.outlets || []).find((q) => q.unit === 6) || { pos: [0.375, 0.934, 0.35] }).pos, he = ((man.userData.hoseEnds || []).find((q) => q.unit === 6) || { pos: [0.644, 0.014, 0.379] }).pos;
      route("gas", [[fbl[0], Y, fbl[2]], [fbl[0], 1.01, fbl[2]], [out[0], 1.01, fbl[2]], [out[0], 1.035, out[2] - 0.08], [out[0], out[1], out[2]]].map(manW), { r: 0.011, far: 2.2, fillet: 0.03, comp: "manifold", flow: fl });
      route("gas", [out, [out[0] + 0.05, 0.62, 0.3], [(out[0] + he[0]) / 2 + 0.02, 0.24, 0.2], [he[0] - 0.13, 0.07, he[2] - 0.16], he].map(manW), { smooth: true, r: 0.011, far: 2.2, comp: "tube", flow: fl });
      const cin = encW(enc.userData.ports.co2In), foot = V(cin.x - 0.02, Y, cin.z + 0.06), A1 = V(-3.95, Y, -0.55), A2 = V(-3.62, Y, 0.62), A3 = V(-3.3, Y, 1.5);
      route("gas", [manW(he), A1, A2], { r: 0.013, far: 2, fillet: 0.3, comp: "tube", pick: true, flow: fl });
      route("gas", (s === -1 ? [A3, V(-2.9, Y, 2.2), V(cin.x - 0.45, Y, 2.2), foot] : [A3, V(-2.7, Y, 2.8), V(cin.x - 0.5, Y, 2.8), V(cin.x - 0.14, Y, 2.3), foot]), { r: 0.013, far: 2, fillet: 0.2, comp: "tube", pick: true, flow: fl });
      route("gas", [foot, V(foot.x, 0.3, foot.z - 0.03), cin], { k: 0.3, r: 0.0085, far: 2.6, fillet: 0.1, comp: "tube", flow: { every: 0.9, speed: 0.6, gated: true, size: 0.0095 } });
      breakAt("gas", A2, A3, "not to scale · tube length to confirm");
      const props = new T.Group(); cl.add(props); S.groups.gasProps = props;            // the conduit up the post and the dosing tube between the two parts' stubs
      FF.tube([[foot.x, 0, foot.z], [foot.x, 0.3, foot.z - 0.03], [cin.x, cin.y, cin.z]], 0.0125, FF.mat("whitePlastic"), props, { radial: 7, seg: 16 });
      route("gas", [[-0.177, -0.42, 0.056], [-0.177, -0.2, 0.06], [-0.141, -0.138, 0.062], [-0.072, -0.138, 0.05], [0.026, -0.138, 0.046]].map(encW), IN);
      route("gas", [[0.026, -0.138, 0.046], [0.08, -0.138, 0.05], [0.14, -0.138, 0.062], [0.178, -0.17, 0.04], [0.19, -0.33, -0.1]].map(encW), IN);
      const cout = encW(enc.userData.ports.co2Out);
      const dose = [cout, V(cout.x + s * 0.05, 0.95, 1.585), V(s * 1.57, 1.0, 1.575), V(s * 1.59, 1.0, 1.5), V(s * 1.565, 0.72, 1.487)].concat([[0.437, 0.62, 0.553], [0.435, 0.54, 0.553], [0.418, 0.44, 0.552], [0.365, 0.31, 0.546], [0.29, 0.225, 0.534], [0.215, 0.192, 0.513], [0.167, 0.187, 0.507]].map(blW));
      FF.tube(dose.slice(0, 6).map((v) => [v.x, v.y, v.z]), 0.0034, FF.stdMat("sys-nylon", { color: 0xf4f4ee, roughness: 0.5 }), props, { curve: false, radial: 5, seg: 40 });
      route("gas", dose, { k: 0.3, r: 0.0075, far: 2.8, fillet: 0.12, comp: "inject", flow: { every: 0.9, speed: 0.6, gated: true, size: 0.0088 } });
      const inj = blW([0.167, 0.187, 0.507]);

      /* ── AIR ── */
      route("air", [[0, 0.03, -0.2], [0, 0.125, -0.1], [0, 0.125, 0.266], [0.02, 0.118, 0.36], [0.09, 0.106, 0.44], [0.165, 0.105, 0.45], [0.45, 0.105, 0.45]].map(blW), { k: 0.42, r: 0.016, far: 1.6, fillet: 0.1, comp: "blower", flow: { every: 0.5, speed: 0.9, size: 0.028 } });
      const yA = 0.185, ring = [[-1.5, 0.105, 1.38], [-1.36, yA, 1.38], [1.28, yA, 1.38], [1.38, yA, 1.28], [1.38, yA, -1.28], [1.28, yA, -1.38], [-1.28, yA, -1.38], [-1.38, yA, -1.28], [-1.38, yA, 1.2]].map(duW);
      route("air", ring, { r: 0.016, far: 1.7, fillet: 0.1, comp: "pipe", flow: { every: 0.55, speed: 0.9, size: 0.03 } });
      (function () { const jets = [], runs = [[[-1.2, 1.38], [1.2, 1.38], [0, -1]], [[1.38, 1.2], [1.38, -1.2], [-1, 0]], [[1.2, -1.38], [-1.2, -1.38], [0, 1]], [[-1.38, -1.2], [-1.38, 1.05], [1, 0]]];
        for (const r of runs) for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5, x = r[0][0] + (r[1][0] - r[0][0]) * u, z = r[0][1] + (r[1][1] - r[0][1]) * u, a = duW([x + r[2][0] * 0.085, 0.06, z + r[2][1] * 0.085]), b = duW([x + r[2][0] * 0.34, 0.085, z + r[2][1] * 0.34]);
          jets.push(tubeOf([a, a.clone().lerp(b, 0.5), b], 0.007, 5), coneAt(b, b.clone().sub(a), 0.024, 0.07)); }
        S.G.air.add(new T.Mesh(merge(jets), mats.air)); })();
      for (const q of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) route("air", [V(q[0] * 0.92, 0.2, q[1] * 0.9), V(q[0] * 0.78, 0.62, q[1] * 0.72), V(q[0] * 0.52, 1.3, q[1] * 0.52), V(q[0] * 0.24, 1.98, q[1] * 0.4), V(q[0] * 0.11, 2.5, q[1] * 0.34), V(q[0] * 0.14, 3.02, q[1] * 0.4)], { smooth: true, r: 0.012, far: 1.6, faint: true, flow: { every: 0.7, speed: 0.34, size: 0.024 } });

      /* ── SENSING ── */
      const H = V(hv.position.x, 0.42, hv.position.z), sp = encW(enc.userData.ports.sensor);
      const cab = [V(H.x, 0.56, H.z), V(H.x, 2.3, H.z), V(H.x, 2.27, 1.36), V(sp.x, 2.0, 1.42), V(sp.x, 0.32, 1.42), V(sp.x, 0.32, 1.57), V(sp.x, 0.4, sp.z - 0.06), sp];
      FF.tube(cab.slice(1).map((v) => [v.x, v.y, v.z]), 0.0035, FF.mat("midGrey"), hiveG, { curve: false, radial: 5, seg: 60 });
      const Rcab = route("sensing", cab, { r: 0.008, far: 2.2, fillet: 0.12, comp: "hivecable", pick: true, flow: { every: 1.6, speed: 1.1, size: 0.024 } });
      const SM = { k: 0.1, r: 0.0036 };
      route("sensing", [[0.21, -0.5, 0], [0.15, -0.33, 0.03], [0.094, -0.21, 0.06], [0.07, -0.13, 0.09], [0.052, -0.07, 0.09], [0.0, -0.052, 0.09], [-0.029, -0.02, 0.09]].map(encW), Object.assign({ flow: { every: 1.6, speed: 1.1, size: 0.0055 } }, SM));

      /* ── CONTROL: Mega pin 44 to the driver board to the valve coil, inside the box ── */
      const Rctl = route("control", [[-0.029, 0.012, 0.096], [0.02, 0.0, 0.096], [0.04, -0.04, 0.096], [0.03, -0.088, 0.096]].map(encW), { k: 0.1, r: 0.0042, arrows: true });
      S.ctlMark = new T.Mesh(S.geoBall, mats.control); S.ctlMark.scale.setScalar(0.0075); S.G.control.add(S.ctlMark); S.ctlRoute = Rctl;

      /* ── DATA ── */
      const lane = s === -1 ? 2.75 : 2.45, bp = encW(enc.userData.ports.bus), bfoot = V(bp.x, Y, bp.z + 0.01);
      const Rd1 = route("data", [[-0.045, 0.005, 0.098], [-0.05, 0.112, 0.098], [0.053, 0.112, 0.098], [0.053, 0.075, 0.098], [0.085, 0.03, 0.098], [0.118, -0.05, 0.09], [0.112, -0.19, 0.06], [0.07, -0.3, 0.03], [0.03, -0.385, 0.012]].map(encW), SM);
      const dgA = V(ISLE.main[0] + ISLE.main[2] / 2 - 0.05, Y, lane), dgB = V(ISLE.pi[0] - ISLE.pi[2] / 2 + 0.05, Y, 3.5), pfoot = ptpW([0.027, Y, 0.02]), pcon = ptpW([0.027, 0.597, 0.011]);
      const Rd2 = route("data", [bp, bfoot, V(bp.x + 0.05, Y, lane), dgA], { r: 0.011, far: 2, fillet: 0.2, comp: "bus", pick: true });
      const Rd3 = route("data", [dgB, V(pfoot.x - 0.35, Y, 3.5), V(pfoot.x, Y, pfoot.z + 0.3), pfoot, pcon, piW([0.039, -0.2, 0.03])], { r: 0.011, far: 2, fillet: 0.12, comp: "bus", pick: true });
      const Rd4 = route("data", [[0.039, -0.2, 0.03], [0.039, -0.1, 0.05], [0.054, -0.036, 0.05], [0.03, -0.014, 0.05], [0.02, 0.05, 0.055]].map(piW), SM);
      const sides = SD.busSides(n);
      breakAt("data", dgA, dgB, "not to scale · about 63 m of bus cable buried in all" + (sides.pi.length ? ", by way of chamber" + (sides.pi.length > 1 ? "s " : " ") + SD.listPlots(sides.pi) : ""));
      const fe = V(bp.x - 1.75, Y, 3.2);
      route("data", [bfoot, V(bp.x - 0.04, Y, 3.2), fe], { r: 0.011, far: 2, fillet: 0.2, comp: "bus", pick: true, arrows: true });
      S.G.data.add(new T.Mesh((function () { const g = coneAt(fe.clone().add(V(-0.1, 0, 0)), V(-1, 0, 0), 0.045, 0.14); own.push(g); return g; })(), mats.data));
      label("on to chamber" + (sides.far.length > 1 ? "s " : " ") + SD.listPlots(sides.far) + (sides.far[sides.far.length - 1] === 6 ? ", the far end of the bus" : ""), V(fe.x - 0.2, 0.3, fe.z), { cls: "brk", prio: 4, maxDist: 16 });
      const piTop = piW([0.02, 0.19, 0.06]), anc = cb.userData.anchors || { database: [-1.05, 0.95, 0], dashboard: [0, 1.2, 0], alerts: [1.05, 1.0, 0] }, cbW = (a) => W(cb, a);
      const wA = V(5.75, 2.0, ISLE.pi[1] - ISLE.pi[3] / 2 - 0.05), wB = V(5.75, 2.0, ISLE.cloud[1] + ISLE.cloud[3] / 2 + 0.05);
      const Rd5 = route("data", [piTop, V(piTop.x + 0.08, 1.75, 1.7), wA, wB, cbW([anc.database[0] + 0.25, anc.database[1] + 0.45, 0.35]), cbW(anc.database)], { smooth: true, r: 0.016, far: 1.6, style: "dots", comp: "cloud" });
      const Rd6 = route("data", [cbW(anc.database), cbW([-0.5, 1.5, 0]), cbW(anc.dashboard), cbW([0.55, 1.5, 0]), cbW(anc.alerts)], { smooth: true, r: 0.013, far: 1.6, style: "dots", comp: "cloud" });
      label("off site · Wi-Fi to the site booster, then the internet", V(5.75, 2.32, (wA.z + wB.z) / 2), { cls: "brk", prio: 3 });
      S.chain = { bus: [Rd1, Rd2, Rd3, Rd4], up: [Rd5, Rd6] };

      /* ── POWER ── */
      const sock = tpW([-0.07, 0.44, 0.1]), iso = tpW([0.093, 0.45, 0.085]), pw = encW(enc.userData.ports.power), mfoot = tpW([-0.02, Y, 0.07]), mEnd = V(mfoot.x - 0.05, Y, 3.72);
      route("power", [mEnd, V(mfoot.x - 0.05, Y, mfoot.z + 0.2), mfoot, tpW([-0.07, 0.3, 0.07]), sock], { r: 0.009, far: 2, fillet: 0.08, comp: "powerbox", pick: true });
      route("power", [tpW([-0.02, 0.2, 0.07]), tpW([0.093, 0.32, 0.075]), iso], { k: 0.4, r: 0.007, fillet: 0.1, comp: "powerbox", arrows: false });
      label("site mains, underground · source to confirm", V(mEnd.x, 0.28, mEnd.z + 0.05), { cls: "brk", prio: 4, maxDist: 14 });
      route("power", [sock, tpW([-0.05, 0.535, 0.085]), pw], { k: 0.25, r: 0.0055, comp: "powerbox", arrows: false, tag: "unit" });
      route("power", [[-0.03, -0.462, 0.03], [0.04, -0.3, 0.04], [0.085, -0.2, 0.06], [0.072, -0.1, 0.086], [0.056, 0.008, 0.086], [0.035, -0.03, 0.086], [0.01, -0.075, 0.086], [-0.008, -0.108, 0.086], [-0.029, -0.094, 0.086]].map(encW), Object.assign({ tag: "unit" }, SM));
      const bm = blW(bl.userData.ports.mains);
      route("power", [tpW([-0.14, 0.42, 0.05]), tpW([-0.2, 0.05, -0.02]), V(s * 1.64, Y, 1.66), V(bm.x, Y, bm.z + 0.12), bm], { k: 0.6, r: 0.008, far: 2, fillet: 0.15, faint: true, comp: "powerbox" });
      label("blower lead · where it plugs in: to confirm", V(s * 1.72, 0.22, 1.7), { cls: "brk", prio: 6, maxDist: 5.5 });
      const psock = ptpW([-0.07, 0.44, 0.1]), pmf = ptpW([-0.02, Y, 0.07]);
      route("power", [V(pmf.x - 0.05, Y, pmf.z + 1.05), pmf, ptpW([-0.07, 0.3, 0.07]), psock, ptpW([-0.06, 0.6, 0.09]), piW([-0.033, -0.2, 0.05]), piW([-0.04, -0.05, 0.06])], { k: 0.5, r: 0.007, far: 2, fillet: 0.08, comp: "pi", tag: "pi" });

      /* ── click targets, labels, camera views ── */
      const boxOf = function () { const b = new T.Box3(); for (let i = 0; i < arguments.length; i++) if (arguments[i]) b.union(new T.Box3().setFromObject(arguments[i])); return b; };
      const wbox = (obj, a, b) => new T.Box3().setFromPoints([W(obj, a), W(obj, b)]);
      const hit = (id, b, prio, padv) => { const bb = b.clone().expandByScalar(padv === undefined ? 0.03 : padv), sz = bb.getSize(V()), c = bb.getCenter(V()), m = new T.Mesh(new T.BoxGeometry(sz.x, sz.y, sz.z), hitMat); own.push(m.geometry); m.position.copy(c); m.userData.comp = id; m.userData.prio = prio; root.add(m); S.picks.push(m); if (!S.boxes[id]) S.boxes[id] = bb; else S.boxes[id].union(bb); };
      const encNode = {}, tpNode = {}; (enc.userData.components || []).forEach((c) => { encNode[c.id] = c.node; }); (tp.userData.components || []).forEach((c) => { tpNode[c.id] = c.node; });
      hit("vessels", boxOf(stNode.tank1, stNode.tank2, stNode.gauges), 5); hit("panel", wbox(st, [1.29, 1.3, -0.14], [1.41, 2.01, 0.26]), 6, 0.01); hit("linereg", wbox(st, [1.29, 1.36, -0.76], [1.41, 1.78, -0.55]), 6, 0.01);
      hit("manifold", boxOf(man), 4, 0.02);
      hit("unit", boxOf(encNode.base, encNode.lid), 6, 0.01); if (encNode.valve) hit("valve", boxOf(encNode.valve), 8, 0.004); if (encNode.shield) hit("sd", boxOf(encNode.shield), 8, 0.002);
      hit("inject", new T.Box3().setFromCenterAndSize(inj, V(0.2, 0.2, 0.2)), 7, 0);
      hit("blower", wbox(bl, [-0.22, 0, -0.34], [0.22, 0.3, 0.34]), 5);
      for (const q of [[[-1.46, 0, 1.3], [1.46, 0.13, 1.46]], [[1.3, 0, -1.46], [1.46, 0.13, 1.46]], [[-1.46, 0, -1.46], [1.46, 0.13, -1.3]], [[-1.46, 0, -1.46], [-1.3, 0.13, 1.25]]]) hit("pipe", wbox(du, q[0], q[1]), 5, 0.02);
      hit("chamber", new T.Box3(V(-1.56, 0, -1.56), V(1.56, 2.48, 1.56)), 1, 0);
      hit("hive", new T.Box3().setFromCenterAndSize(V(H.x, 0.53, H.z), V(0.24, 0.32, 0.24)), 7, 0);
      hit("powerbox", tpNode.socket ? boxOf(tpNode.socket, tpNode.isolator) : wbox(tp, [-0.15, 0.35, 0], [0.14, 0.53, 0.1]), 7, 0.01);
      hit("pi", boxOf(pi), 5); hit("cloud", boxOf(cb), 4); hit("loggers", boxOf(sl), 6, 0.07);
      const topOf = (id, dy) => { const b = S.boxes[id]; return V((b.min.x + b.max.x) / 2, b.max.y + (dy === undefined ? 0.14 : dy), (b.min.z + b.max.z) / 2); };
      const lab = (id, pos, o) => { S.anchors[id] = pos; label(COMP[id].short, pos, Object.assign({ comp: id, sub: COMP[id].sub }, o || {})); };
      lab("unit", topOf("unit", 0.1), { prio: 1 }); lab("hive", V(H.x, 0.92, H.z), { prio: 1 }); lab("chamber", V(s * 1.05, 2.62, -1.2), { prio: 2 });
      lab("blower", topOf("blower", 0.2), { prio: 1 }); lab("pipe", duW([0.75, 0.34, 1.38]), { prio: 2, maxDist: 15 }); lab("inject", V(inj.x, inj.y + 0.34, inj.z + 0.05), { prio: 3, maxDist: 9 });
      lab("manifold", topOf("manifold", 0.16), { prio: 1 }); lab("vessels", stW([0.5, 1.15, -0.05]).add(V(0, 0, 0.3)), { prio: 1 }); lab("panel", stW([1.5, 2.52, 0.06]), { prio: 2, maxDist: 24 }); lab("linereg", stW([1.3, 1.98, -0.8]), { prio: 3, maxDist: 15 });
      lab("supply", V(gapB.x + 0.75, 0.3, gapB.z + 0.05), { prio: 4, maxDist: 26 }); lab("tube", V(A1.x, 0.28, A1.z), { prio: 4, maxDist: 17 });
      lab("valve", encW([0.128, -0.1, 0.1]), { prio: 2, maxDist: 2.3 }); lab("sd", encW([-0.115, -0.06, 0.1]), { prio: 3, maxDist: 1.6 });
      lab("hivecable", V(sp.x, 1.55, 1.42), { prio: 4, maxDist: 10 }); lab("powerbox", tpW([0, 0.28, 0.12]), { prio: 3, maxDist: 9 });
      lab("bus", V(bp.x + 1.25 + (s === 1 ? -0.4 : 0), 0.26, lane), { prio: 3, maxDist: 22 }); lab("pi", topOf("pi", 0.16), { prio: 1 }); lab("cloud", cbW([0, 1.72, 0]), { prio: 1 }); lab("loggers", V(0.55, 0.45, 0.95), { prio: 6, maxDist: 6 });
      S.anchors.supply = gapA.clone(); S.anchors.tube = A2.clone(); S.anchors.bus = V(bp.x + 1.0, 0.1, lane);
      const title = (text, I) => label(text, V(I[0], 0, I[1] + I[3] / 2 + 0.22), { cls: "isle", prio: 0 });
      title("CO₂ store · cut away", ISLE.store).group = "gasFar"; title("Chamber " + n + " · enriched", ISLE.main).group = "titleMain"; title("At chamber 12", ISLE.pi).group = "pi"; title("Off site", ISLE.cloud).group = "cloud"; S.titleMain = labels[labels.length - 3];
      label("air in through five holes in the tote floor", blW([-0.1, 0.42, -0.3]), { cls: "brk", prio: 6, maxDist: 4.2 }).layer = "air";
      label("open end of the “C”", duW([-1.38, 0.34, 1.12]), { cls: "brk", prio: 5, maxDist: 7.5 }).layer = "air";
      label("air leaves by the roof opening", V(0, 3.2, 0), { cls: "brk", prio: 5, maxDist: 15 }).layer = "air";
      label("holes: size and spacing from photo, to confirm", duW([1.38, 0.3, -0.3]), { cls: "brk", prio: 7, maxDist: 5 }).layer = "air";
      for (const L of labels) { if (L.comp) L.group = { vessels: "gasFar", panel: "gasFar", linereg: "gasFar", supply: "gasFar", manifold: "gasFar", pi: "pi", cloud: "cloud" }[L.comp] || null; }
      labels.forEach((L) => { if (!L.layer && L.el.classList.contains("brk")) { const t = L.el.textContent; L.layer = /tube|route length/.test(t) ? "gas" : /bus|chamber|Wi-Fi/.test(t) ? "data" : /mains|blower lead/.test(t) ? "power" : L.layer; } });

      const U = (x, y, z) => V(x, y, z).normalize();
      S.views = {
        chamber: { t: V(s * 0.75, 0.95, 0.35), d: U(s * 0.72, 0.4, 1), w: 3.9, h: 2.3 }, chain: { t: V(-1.0, 0.6, -2.4), d: U(0, 0.62, 0.78), w: 9.9, h: 6.2 },
        hive: { t: V(H.x, 0.6, H.z), d: U(-Math.sign(H.x || 1) * 0.3, 0.75, 1), w: 1.25, h: 0.8 }, cable: { t: V((H.x + sp.x) / 2, 1.25, 0.55), d: U(s * 0.9, 0.42, 1), w: 2.3, h: 1.6 },
        unit: { t: encW([0, -0.03, 0.06]), d: U(s * -0.18, 0.1, 1), w: 0.3, h: 0.27 }, valve: { t: encW([0.01, -0.11, 0.05]), d: U(s * -0.1, 0.16, 1), w: 0.22, h: 0.15 },
        inject: { t: V(inj.x, 0.36, inj.z), d: U(s * 0.9, 0.55, 0.75), w: 0.85, h: 0.6 }, pipe: { t: V(0, 0.1, 0.15), d: U(s * 0.3, 1.05, 0.8), w: 2.2, h: 2.0 }, mix: { t: V(0, 1.4, 0), d: U(s * 0.75, 0.3, 1), w: 2.6, h: 2.2 },
        bus: { t: V(2.3, 0.5, 2.6), d: U(0.05, 0.62, 1), w: 4.7, h: 2.0 }, cloud: { t: V(5.7, 0.8, 0.6), d: U(0.4, 0.55, 1), w: 2.9, h: 2.5 }, gas: { t: V(-5.2, 0.8, -4.2), d: U(0.5, 0.6, 1), w: 5.2, h: 4.4 },
        power: { t: tpW([0, 0.6, 0.05]), d: U(s * -0.3, 0.2, 1), w: 0.9, h: 0.8 }, store: { t: stW([1.25, 1.35, -0.1]), d: U(-1, 0.5, 0.85), w: 1.5, h: 1.15 }
      };
      /* poll and reply travel the bus as packets; the upload hops to the cloud */
      const cat = (rs) => { const p = []; rs.forEach((R) => { R.p.forEach((v) => p.push(v)); }); const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + p[i].distanceTo(p[i - 1])); return { p: p, cum: cum, len: cum[cum.length - 1] }; };
      S.pathBus = cat(S.chain.bus); S.pathUp = cat(S.chain.up); S.inBox = Rd1.len; S.inPi = Rd4.len;
      S.pk = new T.Mesh(S.geoCube, mats.data); S.pk.visible = false; S.G.data.add(S.pk);
      S.pkLab = el("div", { class: "slab brk", "aria-hidden": "true" }, ""); S.pkLab.style.display = "none"; labelsEl.appendChild(S.pkLab); pkt.push({ lab: S.pkLab });
      S.order = labels.slice().sort((a, b) => a.prio - b.prio); S.encLog = null; state.built = true; setColours(); applyState();
    }

    /* ── what exists in each variant ── */
    const AV = {
      enriched: { subs: { gas: 1, air: 1, sensing: 1, control: 1, data: 1, power: 1 }, comps: null },
      control6: { subs: { air: 1, sensing: 1, data: 1, power: 1 }, comps: ["unit", "sd", "blower", "pipe", "chamber", "hive", "hivecable", "powerbox", "bus", "pi", "cloud", "loggers"] },
      control: { subs: { air: 1, power: 1 }, comps: ["blower", "pipe", "chamber", "powerbox", "loggers"] },
      open: { subs: {}, comps: ["loggers"] }
    };
    const compOK = (id) => { const a = AV[state.variant].comps; return !a || a.indexOf(id) >= 0; };
    function applyState() {
      if (!S) return; const v = state.variant, av = AV[v], g = S.groups, enr = v === "enriched", c6 = v === "control6", open = v === "open";
      g.struct.visible = !open; g.post.visible = !open; g.hive.visible = enr || c6; g.gasProps.visible = enr; g.gasFar.visible = enr; g.pi.visible = enr || c6; g.cloud.visible = enr || c6; for (const k in S.isles) S.isles[k].visible = g[k].visible;     // a block of ground goes with what stands on it
      if (c6 && !S.encLog) { S.encLog = part("controller", { lod: "full", kind: "logger", lcd: "blue", lidOpen: 0 }); FF.shadow(S.encLog); g.unit.add(S.encLog); }
      g.unit.visible = enr || c6; g.unit.children.forEach((c) => { c.visible = c === S.encLog ? c6 : enr; });
      SD.SUBS.forEach((q) => { S.G[q.id].visible = !!(state.layers[q.id] && av.subs[q.id]); });
      S.skins.forEach((m) => { m.visible = state.skins; }); g.plants.visible = state.plants;
      S.routes.forEach((R) => { R.off = !!R.tag && !(g[R.tag] && g[R.tag].visible); }); lod(); S.markers.forEach((k) => { k.m.visible = !reduced && !k.R.off; }); S.ctlMark.visible = false; S.pk.visible = false;
      labelsEl.style.visibility = state.notes ? "" : "hidden";
      if (S.titleMain) S.titleMain.el.textContent = enr ? "Chamber " + S.n + " · enriched" : c6 ? "Chamber 6 · control, with logger" : open ? "Open plot" : "Control chamber";
      const bn = $("#sysBanner"), vd = SD.VARIANTS.find((q) => q.id === v); bn.hidden = !vd.banner; bn.textContent = vd.banner || "";
      document.querySelectorAll("#sysLayerChips button").forEach((b) => { const id = b.dataset.sub, ok = !!av.subs[id]; b.setAttribute("aria-pressed", String(state.layers[id] && ok)); b.disabled = !ok; b.style.opacity = ok ? "" : "0.4"; });
      $("#sysSkins").setAttribute("aria-pressed", String(state.skins)); $("#sysNotes").setAttribute("aria-pressed", String(state.notes)); const pb = $("#sysPlants"); if (pb) pb.setAttribute("aria-pressed", String(state.plants));
      $("#sysVChamber").setAttribute("aria-pressed", String(state.view === "chamber")); $("#sysVChain").setAttribute("aria-pressed", String(state.view === "chain"));
      updateSelBox();
    }
    /* near and far copies of the lines: the heavier one takes over when the camera pulls back */
    function lod() { const far = !!S.farOn; S.routes.forEach((R) => { const ok = !R.off, f = far && !!R.far; R.meshes.forEach((m) => { m.visible = ok && !f; }); if (R.far) R.far.forEach((m) => { m.visible = ok && f; }); if (R.arrow) R.arrow.visible = ok && reduced; }); }
    const labelOK = (L) => { if (L.comp && !compOK(L.comp)) return false; if (L.group && S.groups[L.group] && !S.groups[L.group].visible) return false; if (L.layer && !S.G[L.layer].visible) return false; if (L.comp && L.sub && L.el.getAttribute("aria-current") !== "true" && !S.G[L.sub].visible && ["tube", "supply", "hivecable", "bus", "inject"].indexOf(L.comp) >= 0) return false; return true; };

    /* ── camera ── */
    function viewPose(v) { const th = Math.tan((camera.fov * Math.PI / 180) / 2), asp = camera.aspect || 1.4, H = stage.clientHeight || 700, topPx = ($("#hudSystem").offsetHeight || 40) + 16, botPx = ($("#sysLoop").offsetHeight || 90) + 20, free = Math.max(0.45, 1 - (topPx + botPx) / H);
      const dist = Math.max(v.w / (th * asp), v.h / (th * free)) * 1.04, up = V(0, 1, 0).addScaledVector(v.d, -v.d.y).normalize(), tgt = v.t.clone().addScaledVector(up, -dist * th * (botPx - topPx) / H); return { pos: tgt.clone().addScaledVector(v.d, dist), tgt: tgt }; }
    function goView(name, ms) { const v = typeof name === "string" ? S.views[name] : name; if (!v) return; const p = viewPose(v); if (reduced || ms === 0) { fly = null; camera.position.copy(p.pos); controls.target.copy(p.tgt); controls.update(); return; } fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: p.pos, t1: p.tgt, s: performance.now(), ms: ms || 1200 }; }
    function setView(name, ms) { state.view = name; $("#sysVChamber").setAttribute("aria-pressed", String(name === "chamber")); $("#sysVChain").setAttribute("aria-pressed", String(name === "chain")); goView(name, ms); }
    const COMPVIEW = { unit: "unit", sd: "unit", valve: "valve", inject: "inject", hive: "hive", pipe: "pipe", chamber: "mix", hivecable: "cable", bus: "bus", cloud: "cloud", powerbox: "power", vessels: "store", panel: "store", linereg: "store" };
    function compView(id) { if (COMPVIEW[id]) return S.views[COMPVIEW[id]]; const b = S.boxes[id]; if (b) { const c = b.getCenter(V()), sz = b.getSize(V()); return { t: c, d: V(S.s * 0.45, 0.42, 1).normalize(), w: Math.max(sz.x, sz.z) * 0.8 + 0.35, h: sz.y * 0.75 + 0.25 }; } const a = S.anchors[id]; return a ? { t: a.clone(), d: V(0.1, 0.5, 1).normalize(), w: 2.4, h: 1.5 } : null; }

    /* ── selection ── */
    function updateSelBox() { if (selBox) { scene.remove(selBox); selBox = null; } const b = state.sel && S && S.boxes[state.sel]; if (!b || !compOK(state.sel)) return; selBox = new T.Box3Helper(b.clone().expandByScalar(0.012), new T.Color(css("--ink"))); scene.add(selBox); }
    function selectComp(id, flyTo, keepStep) { if (!S) return; if (!keepStep && state.step >= 0) leaveLoop(false); state.sel = id; labels.forEach((L) => { if (L.comp) L.el.setAttribute("aria-current", String(L.comp === id)); }); updateSelBox(); renderSheet(); renderParts(); if (flyTo && id) { const v = compView(id); if (v) { state.view = null; setViewChips(); goView(v); } } }
    const setViewChips = () => { $("#sysVChamber").setAttribute("aria-pressed", String(state.view === "chamber")); $("#sysVChain").setAttribute("aria-pressed", String(state.view === "chain")); };

    /* ── follow the loop ── */
    function setStep(i, flyTo) {
      if (i < 0) { leaveLoop(true); return; }
      i = Math.max(0, Math.min(SD.STEPS.length - 1, i)); const st = SD.STEPS[i];
      if (state.variant !== "enriched") { state.variant = "enriched"; renderHead(); renderVariants(); renderParts(); }
      if (state.step < 0 && !state.saved) state.saved = Object.assign({}, state.layers);
      state.step = i; state.solo = null; SD.SUBS.forEach((q) => { state.layers[q.id] = st.subs.indexOf(q.id) >= 0; });
      applyState(); selectComp(st.comp, false, true); state.view = null; setViewChips(); if (flyTo !== false) goView(st.view, 1400);
      renderLoop(); renderSheet(); renderLegend(); ctx.setHash(hash());
    }
    function leaveLoop(render) { if (state.step < 0) return; state.step = -1; if (state.saved) { state.layers = state.saved; state.saved = null; } else SD.SUBS.forEach((q) => { state.layers[q.id] = true; }); if (render) { applyState(); renderLoop(); renderSheet(); renderLegend(); ctx.setHash(hash()); } else { applyState(); renderLoop(); renderLegend(); } }
    function toggleLayer(id) { if (!AV[state.variant].subs[id]) return; state.layers[id] = !state.layers[id]; state.solo = null; applyState(); renderLegend(); if (state.step < 0) ctx.setHash(hash()); }
    function soloLayer(id, flyTo) { if (state.step >= 0) leaveLoop(false); SD.SUBS.forEach((q) => { state.layers[q.id] = q.id === id; }); state.solo = id; applyState(); renderLegend(); renderLoop(); renderSheet(); if (flyTo !== false) { state.view = null; setViewChips(); goView({ gas: "gas", air: "mix", sensing: "cable", control: "unit", data: "bus", power: "power" }[id]); } }
    function setVariant(v) { if (state.step >= 0) leaveLoop(false); state.variant = v; if (state.sel && !compOK(state.sel)) state.sel = null; applyState(); renderHead(); renderVariants(); renderSheet(); renderParts(); renderLegend(); renderLoop(); if (v !== "enriched") setView("chamber"); }
    function setPlot(n, cb) { if (SD.PLOTS.indexOf(n) < 0) n = 7; if (state.built && S && S.n === n) { if (cb) cb(); return; } state.plot = n; state.sel = null; state.building = true; state.built = false; const ld = $("#loading"); ld.textContent = "Building chamber " + n + "…"; ld.hidden = false;
      setTimeout(() => { try { buildScene(n); } finally { state.building = false; ld.hidden = true; ld.textContent = "Building the model…"; } resize(); goView(state.view || "chamber", 0); renderAll(); if (cb) cb(); }, 30); }

    /* ── the illustrated control cycle: the firmware's law on a made-up chamber response ── */
    const sim = { c: 690, d: 296, wind: 0, co2: [], duty: [], proj: 700, rnd: FF.rng(11) };
    function simTick() {
      const amb = 430, gain = 0.912, tau = 10, eff = state.night ? 0 : sim.d;                      // invented plant: equilibrium = ambient + gain x duty, time constant about 50 s
      sim.wind = sim.wind * 0.9 + (sim.rnd() - 0.5) * 9; sim.c += (amb + gain * eff - sim.c) / tau + sim.wind * 0.3;
      const reading = Math.round(sim.c + (sim.rnd() - 0.5) * 10); sim.co2.push(reading); if (sim.co2.length > 60) sim.co2.shift();
      const k = sim.co2.length, back = sim.co2[Math.max(0, k - 4)], proj = 2 * reading - back, dev = (700 - proj) / 700, last12 = sim.co2.slice(-12), ave1 = last12.reduce((a, b) => a + b, 0) / last12.length;
      let d1 = sim.d + (ave1 > 720 ? 20 : 5) * dev; if (d1 >= 500) d1 = 500; if (d1 <= 0) d1 = sim.d; sim.d = d1; sim.proj = proj; sim.ave1 = ave1;       // the law itself, as in the firmware
      sim.duty.push(sim.d); if (sim.duty.length > 60) sim.duty.shift();
    }
    for (let i = 0; i < 60; i++) simTick();
    function drawCycle() {
      const box = $("#sysCycSvg"); if (!box) return;
      const Wd = 372, L = 34, R = 54, x = (i) => L + (Wd - L - R) * i / 62, y1 = (c) => 8 + 84 * (1 - (Math.max(380, Math.min(820, c)) - 400) / 400), y2 = (d) => 112 + 34 * (1 - d / 500), AX = 'font-size="9.5" fill="var(--ink-2)" font-family="var(--font-mono)"';
      let s = '<svg viewBox="0 0 ' + Wd + ' 176" role="img" aria-label="Illustration, not live data: CO2 reading, projection and valve duty over the last five minutes of a simulated control cycle">';
      for (const g of [400, 500, 600, 700, 800]) s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y1(g) + '" y2="' + y1(g) + '" stroke="var(--grid)"/><text x="' + (L - 5) + '" y="' + (y1(g) + 3.5) + '" text-anchor="end" ' + AX + '>' + g + '</text>';
      s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y1(700) + '" y2="' + y1(700) + '" stroke="var(--ink-2)" stroke-dasharray="4 3"/><text x="' + (Wd - R + 4) + '" y="' + (y1(700) + 3.5) + '" ' + AX + '>setpoint</text>';
      for (const g of [0, 500]) s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y2(g) + '" y2="' + y2(g) + '" stroke="var(--grid)"/><text x="' + (L - 5) + '" y="' + (y2(g) + 3.5) + '" text-anchor="end" ' + AX + '>' + g + '</text>';
      const n = sim.co2.length, off = 60 - n, lx = x(off + n - 1), ly = y1(sim.co2[n - 1]), px = x(off + n + 2), py = y1(sim.proj);
      s += '<polyline fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round" points="' + sim.co2.map((c, i) => x(off + i).toFixed(1) + "," + y1(c).toFixed(1)).join(" ") + '"/><circle cx="' + lx + '" cy="' + ly + '" r="2.6" fill="var(--ink)"/>';
      s += '<line x1="' + lx + '" y1="' + ly + '" x2="' + px + '" y2="' + py + '" stroke="var(--ink)" stroke-dasharray="2 2"/><circle cx="' + px + '" cy="' + py + '" r="3.2" fill="var(--sheet)" stroke="var(--ink)" stroke-width="1.4"/><text x="' + (px + 6) + '" y="' + (py + 3.5) + '" ' + AX + '>proj.</text>';
      s += '<polyline fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round" points="' + sim.duty.map((d, i) => x(off + i).toFixed(1) + "," + y2(d).toFixed(1)).join(" ") + '"/><text x="' + (Wd - R + 4) + '" y="' + (y2(sim.d) + 3.5) + '" ' + AX + '>duty</text>';
      const bx = L, bw = Wd - L - R, f = sim.d / 500;
      s += '<rect x="' + bx + '" y="158" width="' + bw + '" height="10" fill="none" stroke="var(--ink-2)"/>' + (state.night ? "" : '<rect x="' + (bx + bw * (1 - f)).toFixed(1) + '" y="158" width="' + (bw * f).toFixed(1) + '" height="10" fill="var(--ink)"/>') + '<text x="' + (Wd - R + 4) + '" y="166.5" ' + AX + '>500 ms</text></svg>';
      box.innerHTML = s;
      const nm = $("#sysCycNum"); if (nm) nm.innerHTML = '<span>reading <b>' + sim.co2[n - 1] + '</b> ppm</span><span>projected <b>' + Math.round(sim.proj) + '</b> ppm</span><span>duty <b>' + Math.round(sim.d) + '</b> ms (<b>' + Math.round(sim.d / 5) + '</b> %)</span><span>valve <b>' + (state.night ? "held shut (outside 06:00–20:00)" : sim.ave1 > 1800 ? "held shut (ceiling)" : "open for the last " + Math.round(sim.d) + " ms of each 500") + '</b></span>';
    }
    const PV = 2.4;                                    // the 500 ms valve period, slowed down so it can be seen
    function valve(t) { const fr = Math.max(0.02, Math.min(1, sim.d / 500)), ph = (t % PV) / PV; return ph >= 1 - fr ? (ph - (1 - fr)) / fr : -1; }

    /* ── frame ── */
    function alongPath(P, d) { const c = P.cum; let lo = 0, hi = c.length - 1; d = Math.max(0, Math.min(P.len, d)); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; } const seg = c[hi] - c[lo]; return P.p[lo].clone().lerp(P.p[hi], seg > 1e-9 ? (d - c[lo]) / seg : 0); }
    const pkt = []; let simAcc = 0, flowT = 0, gasT = 0, pkPos = null, pkText = "";
    function packets(t) {
      const on = S.G.data.visible, TC = 7.5, ph = t % TC, L = S.pathBus.len, id = pad2(state.variant === "control6" ? 6 : S.n); let pos = null, small = false; pkText = "";
      if (ph >= 0.3 && ph < 2.5) { const d = L * (1 - (ph - 0.3) / 2.2); pos = alongPath(S.pathBus, d); small = d < S.inBox || d > L - S.inPi; pkText = "poll “?" + id + "”"; }
      else if (ph >= 2.9 && ph < 5.1) { const d = L * (ph - 2.9) / 2.2; pos = alongPath(S.pathBus, d); small = d < S.inBox || d > L - S.inPi; pkText = "reply: one line, “" + (state.variant === "control6" ? "ENV," : "CTRL,") + id + ",…”"; }
      else if (ph >= 5.4 && ph < 7.2) { pos = alongPath(S.pathUp, S.pathUp.len * (ph - 5.4) / 1.8); pkText = "rows uploaded"; }
      S.pk.visible = on && !!pos; pkPos = on && pos ? pos : null; if (pos) { S.pk.position.copy(pos); S.pk.scale.setScalar(small ? 0.007 : 0.04); S.pk.rotation.y = t * 1.5; }
    }
    const shown = [], pv = new T.Vector3();
    function placeOne(L, w, h, force, camPos) {
      let ok = labelOK(L); if (ok) { const d = camPos.distanceTo(L.v); ok = d <= L.maxDist && d >= L.minDist; }
      if (ok) { pv.copy(L.v).project(camera); ok = pv.z < 1 && pv.z > -1 && Math.abs(pv.x) < 1.02 && Math.abs(pv.y) < 1.02; }
      let x = 0, y = 0;
      if (ok) { x = (pv.x * 0.5 + 0.5) * w; y = (-pv.y * 0.5 + 0.5) * h; if (!L.w) { L.el.style.display = ""; L.disp = ""; L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
        const r = [x - L.w / 2 - 3, y - L.h / 2 - 2, x + L.w / 2 + 3, y + L.h / 2 + 2]; if (r[0] < 2 || r[2] > w - 2 || r[1] < 2 || r[3] > h - 2) ok = false; else if (!force && shown.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) ok = false; else shown.push(r); }
      const disp = ok ? "" : "none"; if (L.disp !== disp) { L.el.style.display = disp; L.disp = disp; }
      if (ok) L.el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-50%)";
    }
    function placeLabels() {
      if (!state.notes) return; shown.length = 0; const w = stage.clientWidth, h = stage.clientHeight, cp = camera.position;
      /* the HUD strips are kept clear so a label never sits under a control */
      const top = $("#hudSystem"), bot = $("#hudSysLoop"); if (top && !top.hidden) shown.push([0, 0, w, top.offsetHeight + 14]); if (bot && !bot.hidden) { const bh = $("#sysLoop").offsetHeight + 14, bw = $("#sysLoop").offsetWidth + 14; shown.push([0, h - bh, bw, h]); }
      const sel = labels.find((L) => L.comp && L.comp === state.sel); if (sel) placeOne(sel, w, h, true, cp);
      for (const L of S.order) if (L !== sel) placeOne(L, w, h, false, cp);
      const pl = S.pkLab; if (pkPos && !reduced) { pv.copy(pkPos).project(camera); const vis = pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1; pl.style.display = vis ? "" : "none"; if (vis) { if (pl.textContent !== pkText) pl.textContent = pkText; pl.style.transform = "translate(" + ((pv.x * 0.5 + 0.5) * w).toFixed(1) + "px," + ((-pv.y * 0.5 + 0.5) * h + 22).toFixed(1) + "px) translate(-50%,-50%)"; } } else pl.style.display = "none";
    }
    function frame(t, dt) {
      if (!state.built || !S) return; dt = Math.min(dt || 0, 0.1);
      if (fly) { const k = Math.min((performance.now() - fly.s) / fly.ms, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null; }
      controls.update(); { const far = camera.position.distanceTo(controls.target) > 13; if (far !== S.farOn) { S.farOn = far; lod(); } }
      simAcc += dt; if (simAcc >= 1) { simAcc = 0; simTick(); drawCycle(); }
      if (!reduced) {
        for (const a of S.anim) { try { a(t); } catch (e) { /* a part's animation must never stop the page */ } }
        const u = state.variant === "enriched" && !state.night ? valve(t) : -1, open = u >= 0; flowT += dt; if (open) gasT += dt;
        for (const k of S.markers) { if (k.R.off) continue; const f = (((k.gated ? gasT : flowT) * k.speed / k.R.len) + k.off) % 1; k.m.position.copy(at(k.R, f)); }
        S.ctlMark.visible = open && S.G.control.visible; if (open) S.ctlMark.position.copy(at(S.ctlRoute, u));
        packets(t);
      }
      renderer.render(scene, camera); placeLabels();
    }
    function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; camera.aspect = w / h; camera.updateProjectionMatrix(); labels.forEach((L) => { L.w = 0; }); }

    /* ── picking ── */
    const ray = new T.Raycaster(), mouse = new T.Vector2();
    function pick(e) { if (!S || !state.built) return null; const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
      let best = null; for (const h of ray.intersectObjects(S.picks, false)) { const u = h.object.userData; if (!compOK(u.comp)) continue; if (u.sub && !S.G[u.sub].visible) continue; if (!best || u.prio > best.prio || (u.prio === best.prio && h.distance < best.dist)) best = { id: u.comp, prio: u.prio, dist: h.distance }; } return best ? best.id : null; }
    function click(e) { const id = pick(e); if (id) selectComp(id, false); }
    function hover(e) { const id = pick(e); return id ? COMP[id].name + " · click for its facts" : null; }

    /* ── panel ── */
    function swatch(id) { const c = "var(--sys-" + id + ")", st = SUB[id].style; let g = "";
      if (st === "solid") g = '<line x1="1" y1="5" x2="25" y2="5" stroke="' + c + '" stroke-width="4.5"/>';
      else if (st === "chevron") g = '<line x1="1" y1="5" x2="25" y2="5" stroke="' + c + '" stroke-width="1.6"/><polyline points="6,1.5 10,5 6,8.5" fill="none" stroke="' + c + '" stroke-width="1.8"/><polyline points="16,1.5 20,5 16,8.5" fill="none" stroke="' + c + '" stroke-width="1.8"/>';
      else if (st === "bead") g = '<line x1="1" y1="5" x2="25" y2="5" stroke="' + c + '" stroke-width="1.6"/><circle cx="5" cy="5" r="2.6" fill="' + c + '"/><circle cx="13" cy="5" r="2.6" fill="' + c + '"/><circle cx="21" cy="5" r="2.6" fill="' + c + '"/>';
      else if (st === "stripe") { g = '<rect x="1" y="2.5" width="24" height="5" fill="var(--sys-control-2)" stroke="' + c + '" stroke-width="0.8"/>'; for (let i = 0; i < 4; i++) g += '<rect x="' + (1 + i * 6) + '" y="2.5" width="3" height="5" fill="' + c + '"/>'; }
      else if (st === "dash") g = '<line x1="1" y1="5" x2="25" y2="5" stroke="' + c + '" stroke-width="3.2" stroke-dasharray="7 3"/>';
      else g = '<line x1="1" y1="5" x2="25" y2="5" stroke="' + c + '" stroke-width="3.2" stroke-dasharray="7 2.5 2 2.5"/>';
      return '<svg class="sw" viewBox="0 0 26 10" aria-hidden="true">' + g + '</svg>'; }
    function apartSpec(id) { const c = COMP[id]; if (!c || !c.apart) return null; const kind = c.apart[0], p = state.variant === "control6" ? 6 : state.plot; return ctx.specFor(kind, c.apart[1] ? p : (kind === "pi" ? 12 : undefined)); }
    function compHTML(id) { const c = COMP[id], n = state.plot; let h = '<div class="head"><h2>' + c.name + '</h2><span class="flag ' + c.flag + '">' + SD.FLAG[c.flag] + '</span></div><p>' + val(c.what, n) + '</p>';
      const f = val(c.facts, n) || []; if (f.length) h += '<ul class="list">' + f.map((q) => "<li>" + q + "</li>").join("") + '</ul>';
      if (c.confirm) h += '<p class="confline"><b>To confirm.</b> ' + c.confirm + '</p>';
      return h + '<div class="btns">' + (c.apart ? '<button class="btn" data-apart="' + id + '">Take apart</button>' : '') + '<button class="btn" data-show="' + id + '">Show in the model</button></div>'; }
    function wire(rootEl) {
      rootEl.querySelectorAll("[data-apart]").forEach((b) => b.addEventListener("click", () => { const sp = apartSpec(b.dataset.apart); if (sp) ctx.openInspect(sp); }));
      rootEl.querySelectorAll("[data-show]").forEach((b) => b.addEventListener("click", () => { const v = compView(b.dataset.show); if (v) { state.view = null; setViewChips(); goView(v); } if (matchMedia("(max-width: 880px)").matches) stage.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" }); }));
    }
    function renderHead() { const n = state.plot, h = $("#sysHead");
      h.innerHTML = '<div class="head"><h2>Chamber ' + n + ' system</h2><button class="linkbtn" id="sysToSite">Back to the site</button></div>' +
        '<div class="pills"><span class="pill co2">Enriched chamber</span><span class="pill mono">' + (D.UNIT[n] || "") + '</span><span class="pill mono">bus address ' + pad2(n) + '</span><span class="pill mono">hive in S' + D.HIVE[n] + '</span></div>' + (state.variant !== "enriched" ? '<p class="confline"><b>' + SD.VARIANTS.find((q) => q.id === state.variant).banner + '.</b> The model is showing another plot type for comparison; choose Enriched under “Other plot types” to return.</p>' : '') +
        '<p>One CO₂-enriched chamber as a working system: gas, air, sensing, control, data and power. The gas store, the Raspberry Pi and the off-site services stand on separate blocks of ground. The gaps are distance left out, so nothing between blocks is to scale.</p>' +
        '<div class="btns" role="group" aria-label="Enriched chamber shown">' + SD.PLOTS.map((p) => '<button class="btn" data-plot="' + p + '" aria-pressed="' + (p === n) + '">Chamber ' + p + '</button>').join("") + '</div>' +
        '<p class="small muted">Equipment post drawn ' + (D.SIDE[n] === 1 ? "right" : "left") + ' of the door, as in the site model. Post side varies by chamber: to confirm.</p>';
      $("#sysToSite", h).addEventListener("click", () => ctx.toSite());
      h.querySelectorAll("[data-plot]").forEach((b) => b.addEventListener("click", () => { const keep = state.step; setPlot(+b.dataset.plot, () => { if (keep >= 0) setStep(keep, true); else { setView("chamber", 0); ctx.setHash(hash()); } }); }));
    }
    function renderSheet() { const e = $("#sysSheet"), n = state.plot; let h = "";
      if (state.step >= 0) { const st = SD.STEPS[state.step], i = state.step;
        h = '<div class="head"><h3>' + (st.branch ? "Reporting" : "Control loop") + ' · step ' + (i + 1) + ' of ' + SD.STEPS.length + '</h3><button class="linkbtn" id="sysLoopOff">Leave the loop</button></div><h2>' + st.title + '</h2><p>' + val(st.text, n) + '</p><p class="detline">' + st.detail + '</p>' +
          '<div class="btns"><button class="btn" id="sysStepPrev"' + (i === 0 ? " disabled" : "") + '>← Back</button><button class="btn" id="sysStepNext">' + (i === SD.STEPS.length - 1 ? "Finish" : i === 6 ? "Next: reporting →" : "Next →") + '</button></div>' +
          (st.comp ? '<div class="subsec">' + compHTML(st.comp) + '</div>' : ''); }
      else if (state.sel && compOK(state.sel)) h = compHTML(state.sel) + '<p><button class="linkbtn" id="sysDesel">Clear the selection</button></p>';
      else h = '<h3>Start here</h3><p>Press <b>1</b> under the model to follow one reading round the loop, or click any part or label for its facts. Each fact is marked as built, likely or to confirm.</p><div class="btns"><button class="btn" id="sysStart">Follow the loop</button><button class="btn" id="sysChain">See the whole chain</button></div>';
      e.innerHTML = h; wire(e);
      const on = (id, fn) => { const b = $("#" + id, e); if (b) b.addEventListener("click", fn); };
      on("sysLoopOff", () => setStep(-1)); on("sysStepPrev", () => setStep(state.step - 1)); on("sysStepNext", () => { if (state.step >= SD.STEPS.length - 1) { setStep(-1); setView("chain"); } else setStep(state.step + 1); });
      on("sysDesel", () => selectComp(null, false)); on("sysStart", () => setStep(0)); on("sysChain", () => setView("chain"));
    }
    function renderLegend() { const e = $("#sysLegend"), av = AV[state.variant].subs;
      e.innerHTML = '<div class="head"><h3>Subsystems</h3><button class="linkbtn" id="sysAll">Show all</button></div><ul class="leg">' + SD.SUBS.map((q) => { const ok = !!av[q.id], on = ok && state.layers[q.id];
        return '<li><button data-sub="' + q.id + '" aria-pressed="' + on + '"' + (ok ? "" : " disabled") + ' aria-label="' + q.long.replace("₂", "2").replace("²", "2") + ' layer">' + swatch(q.id) + '<span class="n">' + q.long + '</span><span class="st">' + (ok ? q.styleName : "not at this plot") + '</span><span class="d">' + q.desc + '</span></button></li>'; }).join("") + '</ul><p class="small muted">Each subsystem has its own colour, line style and label. Orange, blue and green are kept for the three treatments and are not used here.</p>';
      e.querySelectorAll("button[data-sub]").forEach((b) => b.addEventListener("click", () => toggleLayer(b.dataset.sub)));
      $("#sysAll", e).addEventListener("click", () => { if (state.step >= 0) leaveLoop(false); SD.SUBS.forEach((q) => { state.layers[q.id] = true; }); state.solo = null; applyState(); renderLegend(); renderLoop(); renderSheet(); ctx.setHash(hash()); });
    }
    function renderCycle() { const e = $("#sysCycle");
      e.innerHTML = '<div class="head"><h3>Control cycle</h3><span class="illus">Illustration, not live data</span></div>' +
        '<p class="small muted">The firmware’s control law (a step every 5 s, 700 ppm setpoint, valve open time out of 500 ms) run on an invented chamber response, to show how the reading, the projection and the valve duty move together. No number here is a measurement.</p>' +
        '<div class="chart"><div class="cap"><span>CO₂ at the hive (ppm), then valve duty (ms)</span><span>last 5 minutes · bar: one 500 ms period</span></div><div id="sysCycSvg"></div></div><div class="cyc-row" id="sysCycNum"></div>' +
        '<div class="btns" role="group" aria-label="Dosing gate"><button class="btn" data-gate="day" aria-pressed="' + !state.night + '">Day, 06:00–20:00</button><button class="btn" data-gate="night" aria-pressed="' + state.night + '">Night</button></div>' +
        '<p class="small muted">At night the duty is still worked out but the valve is held shut, so the gas markers in the model stop. In the model the valve period is slowed so the puffs can be seen.</p>';
      e.querySelectorAll("[data-gate]").forEach((b) => b.addEventListener("click", () => { state.night = b.dataset.gate === "night"; e.querySelectorAll("[data-gate]").forEach((q) => q.setAttribute("aria-pressed", String((q.dataset.gate === "night") === state.night))); drawCycle(); }));
      drawCycle();
    }
    function renderVariants() { const e = $("#sysVariants"), v = SD.VARIANTS.find((q) => q.id === state.variant);
      e.innerHTML = '<div class="head"><h3>Other plot types</h3><span class="small muted">what differs</span></div><div class="btns" role="group" aria-label="Plot type shown">' + SD.VARIANTS.map((q) => '<button class="btn" data-var="' + q.id + '" aria-pressed="' + (q.id === state.variant) + '">' + q.label + '</button>').join("") + '</div>' +
        '<div class="varnote"><b>' + v.title + '</b><span>' + v.text + '</span>' + (v.confirm ? '<span class="confline">' + v.confirm + '</span>' : '') + '</div>';
      e.querySelectorAll("[data-var]").forEach((b) => b.addEventListener("click", () => setVariant(b.dataset.var)));
    }
    function renderParts() { const e = $("#sysParts");
      e.innerHTML = '<div class="head"><h3>Parts of the system</h3><span class="small muted">' + SD.COMPS.length + ' parts · click one for its facts</span></div><ol class="parts">' + SD.COMPS.map((c, i) => '<li data-id="' + c.id + '" tabindex="0" role="button" aria-current="' + (state.sel === c.id) + '" data-off="' + !compOK(c.id) + '"><span class="k">' + pad2(i + 1) + '</span><span class="n">' + c.name + '</span><span class="d">' + (c.sub ? SUB[c.sub].label : "Plot") + ' · ' + SD.FLAG[c.flag].toLowerCase() + '</span></li>').join("") + '</ol>';
      e.querySelectorAll("li").forEach((li) => { const go = () => { if (!compOK(li.dataset.id)) return; selectComp(li.dataset.id, true); $("#panel").scrollTop = 0; if (matchMedia("(max-width: 880px)").matches) stage.scrollIntoView({ block: "start" }); }; li.addEventListener("click", go); li.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } }); });
    }
    function renderConfirm() { const items = SD.COMPS.filter((c) => c.confirm).map((c) => "<li><b>" + c.name + ".</b> " + c.confirm + "</li>").concat(SD.CONFIRM_EXTRA.map((q) => "<li>" + q + "</li>"));
      $("#sysConfirm").innerHTML = '<details class="conf"><summary>To confirm (' + items.length + ')</summary><ul class="list">' + items.join("") + '</ul></details>'; }
    function renderLoop() { const cap = $("#sysLoopCap"), btns = $("#sysLoopBtns");
      if (!btns.children.length) SD.STEPS.forEach((st, i) => { if (i === 7) btns.appendChild(el("span", { class: "gap", "aria-hidden": "true" })); const b = el("button", { "aria-label": "Step " + (i + 1) + ": " + st.title, "aria-current": "false", "data-i": i }, String(i + 1)); b.addEventListener("click", () => setStep(i)); btns.appendChild(b); });
      btns.querySelectorAll("button").forEach((b) => b.setAttribute("aria-current", String(+b.dataset.i === state.step)));
      $("#sysPrev").disabled = state.step <= 0; $("#sysNext").textContent = state.step < 0 ? "Start →" : "Next →"; $("#sysNext").disabled = state.step >= SD.STEPS.length - 1;
      if (state.step >= 0) { const st = SD.STEPS[state.step]; cap.innerHTML = '<b>' + (state.step + 1) + ' · ' + st.title + '</b><span class="txt muted">' + (st.branch ? "Reporting branch" : "Control loop") + ', step ' + (state.step + 1) + ' of ' + SD.STEPS.length + '. The explanation is in the panel.</span>'; }
      else cap.innerHTML = state.solo ? '<b>' + SUB[state.solo].long + ' only</b><span class="txt">' + SUB[state.solo].desc + '</span> <button class="linkbtn" id="sysSoloOff">Show all</button>' : '<span class="txt">Steps 1 to 7 follow one reading round the control loop; 8 to 10 follow it out to the dashboard. Or drag to orbit, scroll to zoom, and click any part or label.</span>';
      const so = $("#sysSoloOff"); if (so) so.addEventListener("click", () => $("#sysAll").click());
    }
    function renderAll() { renderHead(); renderSheet(); renderLegend(); renderCycle(); renderVariants(); renderParts(); renderConfirm(); renderLoop(); }

    /* ── HUD wiring (once) ── */
    (function () { const box = $("#sysLayerChips"); SD.SUBS.forEach((q) => { const b = el("button", { class: "chip", "data-sub": q.id, "aria-pressed": "true", "aria-label": q.long.replace("₂", "2").replace("²", "2") + " layer" }, swatch(q.id) + q.label); b.addEventListener("click", () => toggleLayer(q.id)); box.appendChild(b); });
      const pb = el("button", { class: "chip", id: "sysPlants", "aria-pressed": "true", "aria-label": "Show the seedlings" }, "Seedlings"); $("#sysNotes").parentNode.insertBefore(pb, $("#sysNotes")); pb.addEventListener("click", () => { state.plants = !state.plants; applyState(); });
      $("#sysSkins").addEventListener("click", () => { state.skins = !state.skins; applyState(); }); $("#sysNotes").addEventListener("click", () => { state.notes = !state.notes; applyState(); });
      $("#sysVChamber").addEventListener("click", () => { if (state.step >= 0) setStep(-1); setView("chamber"); }); $("#sysVChain").addEventListener("click", () => { if (state.step >= 0) setStep(-1); setView("chain"); });
      $("#sysPrev").addEventListener("click", () => setStep(Math.max(0, state.step - 1))); $("#sysNext").addEventListener("click", () => setStep(state.step + 1));
      addEventListener("keydown", (e) => { if (!state.active || !state.built || e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return;
        if (e.key === "ArrowRight" && state.step >= 0 && state.step < SD.STEPS.length - 1) { e.preventDefault(); setStep(state.step + 1); } else if (e.key === "ArrowLeft" && state.step > 0) { e.preventDefault(); setStep(state.step - 1); } else if (e.key === "Escape" && state.step >= 0) setStep(-1); });
    })();

    /* ── hash and entry ── */
    function hash() { let h = "#system"; if (state.plot !== 7) h += "-plot-" + state.plot; if (state.step >= 0) h += "-loop-" + (state.step + 1); else if (state.solo) h += "-" + state.solo; return h; }
    function parse(str) { str = str || ""; const o = { plot: null, step: null, solo: null }, m1 = /plot-(\d+)/.exec(str), m2 = /loop-(\d+)/.exec(str); if (m1) o.plot = +m1[1]; if (m2) o.step = +m2[1] - 1; SD.SUBS.forEach((q) => { if (new RegExp("(^|-)" + q.id + "($|-)").test(str)) o.solo = q.id; }); return o; }
    function enter(o) { o = o || {}; state.active = true; const first = !state.built && !state.building, n = o.plot && SD.PLOTS.indexOf(o.plot) >= 0 ? o.plot : state.plot;
      if (first) state.view = "chamber";
      setPlot(n, () => { if (o.step != null && o.step >= 0) setStep(o.step, true); else if (o.solo) soloLayer(o.solo, true); else if (o.fromHash && (state.step >= 0 || state.solo)) { if (state.step >= 0) leaveLoop(false); SD.SUBS.forEach((q) => { state.layers[q.id] = true; }); state.solo = null; applyState(); renderAll(); } ctx.setHash(hash()); }); }
    function setActive(on) { state.active = on; controls.enabled = on; labelsEl.hidden = !on; if (!on) fly = null; }

    window.__ffSys = { state: state, get S() { return S; }, cam: (p, t) => { fly = null; camera.position.set(p[0], p[1], p[2]); controls.target.set(t[0], t[1], t[2]); controls.update(); }, camera: camera, info: () => renderer.info.render, setReduced: (v) => { reduced = !!v; applyState(); } };
    return { enter: enter, setActive: setActive, frame: frame, resize: resize, click: click, hover: hover, applyTheme: applyTheme, parse: parse, hash: hash, apartSpec: () => (state.sel ? apartSpec(state.sel) : null), state: state, defaultPlot: (n) => { if (!state.built && SD.PLOTS.indexOf(n) >= 0) state.plot = n; } };
  }
})();
