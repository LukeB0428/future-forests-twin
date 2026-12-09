/* Future Forests twin: shared core. Every part file builds on this. Units are metres, y is up, a part's origin is on the ground at its base centre, and its front faces +z. */
(function () {
  "use strict";
  const T = window.THREE;
  const FF = (window.FF = { T: T, parts: {}, version: 3 });

  /* Palette, sRGB hex. Use these names through FF.mat() so the whole site reads as one model. */
  FF.PAL = {
    galv: 0x9ea7aa, galvDark: 0x7f898c, steel: 0xc4cacd, alu: 0xb4bbbe, brass: 0xb59243, copper: 0xb46a3c,
    timber: 0xa98a60, timberWeathered: 0x8f8573, pine: 0xc8935a, ply: 0xd9cfb5,
    soil: 0x5d4d3e, soilLight: 0x74624f, gravel: 0xb1afa6, concrete: 0xa6a69e, render: 0xa9a9a1,
    grass: 0x86ad62, grassDark: 0x6f9a54, meadow: 0xb9b77a,
    blackPlastic: 0x202426, rubber: 0x161819, whitePlastic: 0xf0f0ea, greyPlastic: 0xcdd1d1, darkGrey: 0x4b5154, midGrey: 0x8b9193,
    red: 0xc4372b, yellow: 0xe3b420, orange: 0xe2761b, blue: 0x2c63b0, green: 0x2f8a4f,
    pcbBlue: 0x1c4c96, pcbGreen: 0x2c7a4c, pcbRed: 0xb5332a, lcdBlue: 0x2a45e0, lcdGreen: 0xa6d93c, ledRed: 0xff3b2e, ledGreen: 0x4cff6a,
    barkOak: 0x6a5a48, barkBirch: 0xd8d2c4, barkBirchYoung: 0x8a5a44, leafOak: 0x4f7f3c, leafOakLight: 0x7c9a44, leafOakTan: 0xa98f4a,
    leafBirch: 0x5f9a48, leafBirchLight: 0x8cb656, leafYellow: 0xc9b23e, hedge: 0x3c5a3a,
    poly: 0xd3e6e8, polyRoof: 0xf3f5f2, roofBlue: 0x5e7186, roofDark: 0x4a5560, solar: 0x23264f
  };
  /* Colour helper: this renderer outputs sRGB, so every hex colour must go through FF.col() (it converts to linear). Use it for vertex colours too. */
  FF.col = function (hex) { return new T.Color(hex).convertSRGBToLinear(); };

  /* Materials. FF.mat("galv") returns a cached preset. FF.stdMat("my-key", {color: 0x.., roughness, metalness, ...}) makes and caches your own; give colours as sRGB hex numbers. */
  const cache = {};
  FF.stdMat = function (key, o) {
    if (cache[key]) return cache[key];
    o = Object.assign({ roughness: 0.75, metalness: 0 }, o || {});
    for (const k of ["color", "emissive"]) if (typeof o[k] === "number") o[k] = FF.col(o[k]);
    const m = new T.MeshStandardMaterial(o);
    if (o.transparent || o.map || o.emissiveIntensity || o.alphaMap) m.userData.noBake = true;
    return (cache[key] = m);
  };
  const P = FF.PAL;
  const PRESET = {
    galv: { color: P.galv, roughness: 0.42, metalness: 0.75 }, galvDark: { color: P.galvDark, roughness: 0.5, metalness: 0.7 },
    steel: { color: P.steel, roughness: 0.25, metalness: 0.9 }, alu: { color: P.alu, roughness: 0.35, metalness: 0.8 },
    brass: { color: P.brass, roughness: 0.35, metalness: 0.85 }, copper: { color: P.copper, roughness: 0.4, metalness: 0.85 },
    timber: { color: P.timber, roughness: 0.85 }, timberWeathered: { color: P.timberWeathered, roughness: 0.9 }, pine: { color: P.pine, roughness: 0.8 }, ply: { color: P.ply, roughness: 0.85 },
    soil: { color: P.soil, roughness: 1 }, soilLight: { color: P.soilLight, roughness: 1 }, gravel: { color: P.gravel, roughness: 1 }, concrete: { color: P.concrete, roughness: 0.95 }, render: { color: P.render, roughness: 0.95 },
    grass: { color: P.grass, roughness: 1 }, grassDark: { color: P.grassDark, roughness: 1 }, meadow: { color: P.meadow, roughness: 1 },
    blackPlastic: { color: P.blackPlastic, roughness: 0.55 }, rubber: { color: P.rubber, roughness: 0.9 }, whitePlastic: { color: P.whitePlastic, roughness: 0.6 }, greyPlastic: { color: P.greyPlastic, roughness: 0.6 },
    darkGrey: { color: P.darkGrey, roughness: 0.6 }, midGrey: { color: P.midGrey, roughness: 0.6 },
    red: { color: P.red, roughness: 0.5 }, yellow: { color: P.yellow, roughness: 0.5 }, orange: { color: P.orange, roughness: 0.6 }, blue: { color: P.blue, roughness: 0.5 }, green: { color: P.green, roughness: 0.6 },
    pcbBlue: { color: P.pcbBlue, roughness: 0.5 }, pcbGreen: { color: P.pcbGreen, roughness: 0.5 }, pcbRed: { color: P.pcbRed, roughness: 0.5 },
    lcdBlue: { color: P.lcdBlue, emissive: P.lcdBlue, emissiveIntensity: 0.9, roughness: 0.3 }, lcdGreen: { color: P.lcdGreen, emissive: P.lcdGreen, emissiveIntensity: 0.8, roughness: 0.3 },
    ledRed: { color: P.ledRed, emissive: P.ledRed, emissiveIntensity: 1.6 }, ledGreen: { color: P.ledGreen, emissive: P.ledGreen, emissiveIntensity: 1.6 },
    barkOak: { color: P.barkOak, roughness: 0.95 }, barkBirch: { color: P.barkBirch, roughness: 0.9 }, hedge: { color: P.hedge, roughness: 1 },
    roofBlue: { color: P.roofBlue, roughness: 0.6, metalness: 0.3 }, roofDark: { color: P.roofDark, roughness: 0.6, metalness: 0.3 }, solar: { color: P.solar, roughness: 0.2, metalness: 0.5 },
    /* see-through: never baked, never cast shadows */
    poly: { color: P.poly, roughness: 0.25, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false },
    polyRoof: { color: P.polyRoof, roughness: 0.5, transparent: true, opacity: 0.62, side: T.DoubleSide, depthWrite: false },
    clearLid: { color: 0xeaf2f4, roughness: 0.1, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false },
    clearTube: { color: 0xf2f6f6, roughness: 0.15, transparent: true, opacity: 0.45, depthWrite: false }
  };
  FF.mat = function (name) { if (!PRESET[name]) throw new Error("FF.mat: no preset called " + name); return FF.stdMat("preset:" + name, PRESET[name]); };

  /* Seeded random numbers: const r = FF.rng(7); r() is in [0,1). Never use Math.random in a part: builds must repeat exactly. */
  FF.rng = function (seed) { seed = (seed | 0) || 1; return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* Mesh helpers. Each adds the mesh to parent (if given) and returns it. */
  FF.mesh = function (geo, mat, x, y, z, parent) { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(m); return m; };
  FF.box = function (w, h, d, mat, x, y, z, parent) { return FF.mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, parent); };
  FF.cyl = function (r, h, mat, x, y, z, parent, seg, rTop) { return FF.mesh(new T.CylinderGeometry(rTop === undefined ? r : rTop, r, h, seg || 16), mat, x, y, z, parent); };
  FF.sphere = function (r, mat, x, y, z, parent, seg) { return FF.mesh(new T.SphereGeometry(r, seg || 14, Math.max(8, (seg || 14) - 4)), mat, x, y, z, parent); };
  /* Tube through points [[x,y,z],...]: FF.tube(pts, radius, mat, parent, {curve: true|false, radial: 8}). curve:false keeps hard corners. */
  FF.tube = function (pts, r, mat, parent, o) {
    o = o || {}; const v = pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); });
    const path = o.curve === false ? (function () { const cp = new T.CurvePath(); for (let i = 0; i < v.length - 1; i++) cp.add(new T.LineCurve3(v[i], v[i + 1])); return cp; })() : new T.CatmullRomCurve3(v, false, "catmullrom", o.tension === undefined ? 0.3 : o.tension);
    const m = new T.Mesh(new T.TubeGeometry(path, o.seg || Math.max(8, v.length * 6), r, o.radial || 8, false), mat); if (parent) parent.add(m); return m;
  };
  /* Shadows: FF.shadow(obj) marks every solid mesh under obj as casting and receiving. See-through materials are skipped. */
  FF.shadow = function (obj, cast, receive) { obj.traverse(function (m) { if (!m.isMesh) return; const tr = m.material && m.material.transparent; m.castShadow = cast !== false && !tr; m.receiveShadow = receive !== false; }); return obj; };

  /* Bake: merge every solid mesh under `root` into one or two meshes with vertex colours, so a detailed part costs 1-2 draw calls.
     Meshes whose material is see-through, textured or emissive (material.userData.noBake) and meshes with userData.keep = true are left as they are.
     Returns a new Group. Use it on static detail; do not bake across separate inspector components. */
  FF.bake = function (root) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), buckets = { matte: [], metal: [] }, out = new T.Group(), keep = [];
    root.traverse(function (m) {
      if (!m.isMesh) return;
      const mat = m.material;
      if (m.userData.keep || !mat || mat.userData.noBake || mat.vertexColors) { keep.push(m); return; }
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      const n = g.attributes.position.count, c = new Float32Array(n * 3), col = mat.color || new T.Color(1, 1, 1);
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      const clean = new T.BufferGeometry(); clean.setAttribute("position", g.attributes.position); if (!g.attributes.normal) g.computeVertexNormals(); clean.setAttribute("normal", g.attributes.normal); clean.setAttribute("color", new T.BufferAttribute(c, 3));
      buckets[(mat.metalness || 0) > 0.5 ? "metal" : "matte"].push(clean);
    });
    for (const k of ["matte", "metal"]) { if (!buckets[k].length) continue;
      const geo = T.BufferGeometryUtils.mergeBufferGeometries(buckets[k], false);
      const mesh = new T.Mesh(geo, FF.stdMat("baked:" + k, k === "metal" ? { vertexColors: true, roughness: 0.4, metalness: 0.75 } : { vertexColors: true, roughness: 0.75, metalness: 0 }));
      mesh.castShadow = true; mesh.receiveShadow = true; out.add(mesh); }
    for (const m of keep) { const c = new T.Mesh(m.geometry, m.material); c.userData = Object.assign({}, m.userData); c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.renderOrder = m.renderOrder; new T.Matrix4().multiplyMatrices(inv, m.matrixWorld).decompose(c.position, c.quaternion, c.scale); out.add(c); }
    out.userData = Object.assign({}, root.userData);
    return out;
  };
  /* Merge plain geometries into one BufferGeometry with a colour per source: FF.mergeGeos([{geo, color: 0x.., matrix?}, ...]). Used for instanced plants. */
  FF.mergeGeos = function (list) {
    const gs = list.map(function (it) {
      let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone(); if (it.matrix) g.applyMatrix4(it.matrix); if (!g.attributes.normal) g.computeVertexNormals();
      const n = g.attributes.position.count, c = new Float32Array(n * 3), col = it.color instanceof T.Color ? it.color : FF.col(it.color === undefined ? 0xffffff : it.color);
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      const clean = new T.BufferGeometry(); clean.setAttribute("position", g.attributes.position); clean.setAttribute("normal", g.attributes.normal); clean.setAttribute("color", new T.BufferAttribute(c, 3)); return clean;
    });
    return T.BufferGeometryUtils.mergeBufferGeometries(gs, false);
  };

  /* Procedural texture: FF.canvasTex(256, 256, (ctx, w, h) => {...draw...}) returns a CanvasTexture set up for this renderer. */
  FF.canvasTex = function (w, h, draw, o) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; if (o && o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); } return t; };

  /* Inspector components. A part that can be taken apart tags each component:
       FF.component(group, {id: "mega", name: "Arduino Mega 2560", desc: "One or two plain sentences on what it does here.", node: megaGroup, explode: [0, 0, 0.12], step: 3});
     node is an Object3D that is a descendant of group; explode is how far (metres) it moves in the exploded view; step orders the build-up. */
  FF.component = function (group, c) { (group.userData.components = group.userData.components || []).push(c); c.node.userData.componentId = c.id; return c; };

  /* A part registers itself:  FF.register("name", { info: {title, blurb, dims}, build(opts) { return group; } })
     Plants register  variants() instead of build(): it returns [{geometry, material, height}], see the brief. */
  FF.register = function (name, def) { def.name = name; FF.parts[name] = def; return def; };

  /* The lighting every view uses: soft sky light, a low warm sun with shadows, and a generated environment so metal reads as metal. */
  FF.lightRig = function (scene, renderer, o) {
    o = o || {};
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure || 0.92;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const hemi = new T.HemisphereLight(0xdfeaf2, 0x8c9a78, 0.32); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff1dc, 1.55); const sp = o.sunPos || [-28, 34, 22]; sun.position.set(sp[0], sp[1], sp[2]); sun.castShadow = true;
    const ext = o.extent || 30; sun.shadow.mapSize.set(o.mapSize || 2048, o.mapSize || 2048); const sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 140; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun); scene.add(sun.target);
    /* environment: a small gradient sky rendered to a PMREM map */
    const envScene = new T.Scene(), g = new T.SphereGeometry(50, 24, 12), n = g.attributes.position.count, c = new Float32Array(n * 3);
    const top = FF.col(o.dark ? 0x1a2128 : 0x7f97ad), mid = FF.col(o.dark ? 0x2a3238 : 0xb9b8ac), bot = FF.col(o.dark ? 0x141a17 : 0x59664a);
    for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) / 50, k = y > 0 ? y : -y, a = y > 0 ? top : bot; c[i * 3] = mid.r + (a.r - mid.r) * k; c[i * 3 + 1] = mid.g + (a.g - mid.g) * k; c[i * 3 + 2] = mid.b + (a.b - mid.b) * k; }
    g.setAttribute("color", new T.BufferAttribute(c, 3)); envScene.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, 0.04).texture; pm.dispose();
    return { hemi: hemi, sun: sun };
  };
})();
