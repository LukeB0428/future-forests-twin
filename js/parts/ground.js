/* Future Forests twin: the ground. Registers "lawn", "bed", "trenchline" and "gravel".
   lawn       one big plane; a shader patch mixes a tiled detail texture (blades / clover / long grass in R, G, B) with a macro map
              (mowing stripes, clover patches, mown mask) laid over the mown rectangle.
   bed        a 3 x 3 m plot: mounded stony soil with a trodden path along z, stones, fallen leaves, weeds and an edging.
   trenchline a backfilled pea-gravel line (or an open slit with the RS-485 cable in it) following a list of points.
   gravel     the gravel track (points + width) or a gravel patch (rect), same pebble texture.
   Units are metres, y is up. Only window.THREE and window.FF are used. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T;

  /* ------------------------------------------------------------------ small maths */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function h2(i, j, s) { let n = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296; }
  /* smooth value noise in [0,1] and a few octaves of it */
  function vn(x, z, s) { const i = Math.floor(x), j = Math.floor(z); let fx = x - i, fz = z - j; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); const a = h2(i, j, s), b = h2(i + 1, j, s), c = h2(i, j + 1, s), d = h2(i + 1, j + 1, s); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
  function fbm(x, z, s, o) { let v = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { v += a * vn(x, z, s + k * 17); t += a; x = x * 2.03 + 7.1; z = z * 2.03 - 3.7; a *= 0.5; } return v / t; }
  function grey(v) { v = Math.round(clamp(v, 0, 1) * 255); return "rgb(" + v + "," + v + "," + v + ")"; }
  function hex(c) { return "#" + ("000000" + (c >>> 0).toString(16)).slice(-6); }

  /* geometry accumulator: loose triangles with a colour (and optional alpha) per vertex; flat shaded */
  function Acc(alpha) { this.p = []; this.c = []; this.uv = []; this.alpha = !!alpha; }
  Acc.prototype.v = function (a, col, k, al) { this.p.push(a[0], a[1], a[2]); k = k === undefined ? 1 : k; this.c.push(col.r * k, col.g * k, col.b * k); if (this.alpha) this.c.push(al === undefined ? 1 : al); };
  Acc.prototype.tri = function (a, b, c, col, k) { this.v(a, col, k); this.v(b, col, k); this.v(c, col, k); };
  Acc.prototype.quad = function (a, b, c, d, col, k) { this.tri(a, b, c, col, k); this.tri(a, c, d, col, k); };
  /* box with its base centre at (x, y, z), turned ry about y then leaned rx about its own long axis (x) */
  Acc.prototype.box = function (x, y, z, sx, sy, sz, ry, rx, col, topK) {
    const m = new T.Matrix4().makeRotationY(ry || 0).multiply(new T.Matrix4().makeRotationX(rx || 0)), P = [];
    for (let i = 0; i < 8; i++) { const v = new T.Vector3((i & 1 ? 0.5 : -0.5) * sx, (i & 2 ? 1 : 0) * sy, (i & 4 ? 0.5 : -0.5) * sz).applyMatrix4(m); P.push([v.x + x, v.y + y, v.z + z]); }
    const f = [[2, 6, 7, 3, topK || 1.12], [0, 1, 5, 4, 0.7], [4, 5, 7, 6, 1], [1, 0, 2, 3, 0.94], [5, 1, 3, 7, 0.9], [0, 4, 6, 2, 0.97]];
    for (const q of f) this.quad(P[q[0]], P[q[1]], P[q[2]], P[q[3]], col, q[4]);
  };
  Acc.prototype.count = function () { return this.p.length / 9; };
  Acc.prototype.geo = function () {
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("color", new T.BufferAttribute(new Float32Array(this.c), this.alpha ? 4 : 3));
    if (this.uv.length) g.setAttribute("uv", new T.BufferAttribute(new Float32Array(this.uv), 2));
    g.computeVertexNormals(); return g;
  };
  const CC = {}; function C(h) { return CC[h] || (CC[h] = FF.col(h)); }
  function mixC(a, b, t) { return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) }; }

  /* ================================================================== LAWN */
  const LAWN_TILE = 1.7, MEADOW_TILE = 3.4, MOWER = 0.53;

  /* Detail tile, three grey patterns packed into R, G, B (each normalised to a mean of 0.5 so far-off mips settle on the mean colour):
     R short mown blades, G clover leaflets (255 = a white flower), B long lodged meadow grass (255 = a seed head). */
  let _detail = null;
  function detailTex() {
    if (_detail) return _detail;
    _detail = FF.canvasTex(512, 512, function (ctx, w, h) {
      const r = FF.rng(4101), ch = [];
      function wrap(x, y, m, fn) { for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) { const X = x + ox, Y = y + oy; if (X < -m || X > w + m || Y < -m || Y > h + m) continue; fn(X, Y); } }
      function grab() { const d = ctx.getImageData(0, 0, w, h).data, a = new Float32Array(w * h); let mean = 0; for (let i = 0; i < w * h; i++) { a[i] = d[i * 4] / 255; mean += a[i]; } mean /= w * h; for (let i = 0; i < w * h; i++) a[i] = clamp(0.5 + (a[i] - mean), 0, 0.94); ch.push(a); return a; }
      function stamp(a, n, rad) { for (let k = 0; k < n; k++) { const cx = r() * w, cy = r() * h, R = rad * (0.75 + r() * 0.5); for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { if (dx * dx + dy * dy > R * R) continue; const X = ((Math.round(cx) + dx) % w + w) % w, Y = ((Math.round(cy) + dy) % h + h) % h; a[Y * w + X] = 1; } } }
      ctx.lineCap = "round";
      /* R: mown turf seen from above, short blades every way, darker thatch between */
      ctx.fillStyle = grey(0.26); ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, R = 14 + r() * 30, v = r() < 0.5 ? 0.16 : 0.36; wrap(x, y, R, function (X, Y) { const g = ctx.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, "rgba(" + Math.round(v * 255) + "," + Math.round(v * 255) + "," + Math.round(v * 255) + ",0.5)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(X - R, Y - R, R * 2, R * 2); }); }
      for (let i = 0; i < 17000; i++) { const x = r() * w, y = r() * h, a = r() * 6.2832, L = 2.0 + r() * 5.0, v = 0.22 + 0.78 * Math.pow(r(), 0.75), lw = 0.9 + r() * 1.3, cx = Math.cos(a) * L, sy = Math.sin(a) * L; ctx.strokeStyle = grey(v); ctx.lineWidth = lw; wrap(x, y, 10, function (X, Y) { ctx.beginPath(); ctx.moveTo(X - cx, Y - sy); ctx.lineTo(X + cx, Y + sy); ctx.stroke(); }); }
      grab();
      /* G: clover, trefoils of round leaflets with a pale crescent */
      ctx.fillStyle = grey(0.2); ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) { const x = r() * w, y = r() * h, a = r() * 6.2832, R = 2.1 + r() * 1.5, v = 0.38 + 0.5 * r(); wrap(x, y, 10, function (X, Y) { for (let k = 0; k < 3; k++) { const b = a + k * 2.0944, lx = X + Math.cos(b) * R * 1.05, ly = Y + Math.sin(b) * R * 1.05; ctx.fillStyle = grey(v * (0.9 + 0.1 * k)); ctx.beginPath(); ctx.arc(lx, ly, R, 0, 6.2832); ctx.fill(); ctx.strokeStyle = grey(v + 0.22); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(X, Y, R * 1.2, b - 0.55, b + 0.55); ctx.stroke(); } }); }
      const gc = grab(); stamp(gc, 22, 2.3);
      /* B: unmown meadow, long blades lodged mostly one way, tussocks and gaps */
      ctx.fillStyle = grey(0.3); ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 150; i++) { const x = r() * w, y = r() * h, R = 18 + r() * 40, v = r() < 0.55 ? 0.1 : 0.55; wrap(x, y, R, function (X, Y) { const g = ctx.createRadialGradient(X, Y, 0, X, Y, R), q = Math.round(v * 255); g.addColorStop(0, "rgba(" + q + "," + q + "," + q + ",0.55)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(X - R, Y - R, R * 2, R * 2); }); }
      for (let i = 0; i < 7000; i++) { const x = r() * w, y = r() * h, a = 1.15 + (r() + r() - 1) * 0.75 + (r() < 0.12 ? r() * 3 : 0), L = 5 + r() * 15, v = 0.2 + 0.8 * Math.pow(r(), 0.7), lw = 0.9 + r() * 1.2, cx = Math.cos(a) * L, sy = Math.sin(a) * L, bend = (r() - 0.5) * L * 0.5; ctx.strokeStyle = grey(v); ctx.lineWidth = lw; wrap(x, y, 26, function (X, Y) { ctx.beginPath(); ctx.moveTo(X - cx, Y - sy); ctx.quadraticCurveTo(X + bend, Y - bend, X + cx, Y + sy); ctx.stroke(); }); }
      const bc = grab(); stamp(bc, 150, 1.5);
      const img = ctx.createImageData(w, h), d = img.data;
      for (let i = 0; i < w * h; i++) { d[i * 4] = ch[0][i] * 255; d[i * 4 + 1] = ch[1][i] * 255; d[i * 4 + 2] = ch[2][i] * 255; d[i * 4 + 3] = 255; }
      ctx.putImageData(img, 0, 0);
    }, { repeat: [1, 1] });
    _detail.encoding = T.LinearEncoding;
    return _detail;
  }

  /* signed distance to a rounded rectangle, positive inside */
  function rrect(x, z, x0, x1, z0, z1, rad) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2 - rad, hz = (z1 - z0) / 2 - rad, dx = Math.abs(x - cx) - hx, dz = Math.abs(z - cz) - hz; const o = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - rad; return -o; }

  /* Macro map over the mown rectangle plus a margin. R: brightness (0.5 neutral) carrying mowing stripes, G: clover (>0.5) or thin dry turf (<0.5), B: mown mask. */
  const _macro = {};
  function macroTex(key, mown, plots, seed, dir, pad) {
    if (_macro[key]) return _macro[key];
    const X0 = mown.x0 - pad, Z0 = mown.z0 - pad, W = mown.x1 - mown.x0 + pad * 2, D = mown.z1 - mown.z0 + pad * 2;
    const tex = FF.canvasTex(512, 512, function (ctx, w, h) {
      const img = ctx.createImageData(w, h), d = img.data;
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const x = X0 + (px + 0.5) / w * W, z = Z0 + (py + 0.5) / h * D, o = (py * w + px) * 4;
        /* mown edge: the mower's outer pass wanders a little */
        const wob = (fbm(x * 0.16 + 3, z * 0.16 - 5, seed + 3, 2) - 0.5) * 1.1 + (vn(x * 0.9, z * 0.9, seed + 9) - 0.5) * 0.18;
        const dm = rrect(x, z, mown.x0, mown.x1, mown.z0, mown.z1, 2.2) + wob;
        let mask = sm(-0.1, 0.1, dm);
        /* nearest plot: mower loops round it, and a lush uncut fringe hugs its edge */
        let dp = 1e9; for (let k = 0; k < plots.length; k++) { const p = plots[k], hs = p[2] / 2; const q = -rrect(x, z, p[0] - hs, p[0] + hs, p[1] - hs, p[1] + hs, 0.05); if (q < dp) dp = q; }
        /* which pass of the mower is this? */
        let s, along;
        const lane = dir === "x" ? z + 0.14 * Math.sin(x * 0.19 + 1.3) + (vn(x * 0.13, 7.7, seed + 21) - 0.5) * 0.5 : x + 0.14 * Math.sin(z * 0.19 + 1.3) + (vn(z * 0.13, 7.7, seed + 21) - 0.5) * 0.5;
        if (dp < MOWER * 2 + 0.16) { s = (dp - 0.16) / MOWER + 400; along = (x + z) * 0.7; }
        else if (dm < MOWER * 3) { s = dm / MOWER + 200; along = (x - z) * 0.7; }
        else { s = lane / MOWER; along = dir === "x" ? x : z; }
        const si = Math.floor(s), f = s - si, e = Math.min(f, 1 - f);
        let tone = ((si & 1) ? 0.024 : -0.024) * (0.35 + 1.1 * vn(along * 0.11, si * 1.7, seed + 25)) + (h2(si, 3, seed) - 0.5) * 0.03;
        tone -= 0.085 * Math.exp(-(e * e) / 0.006) * (0.45 + 0.55 * vn(along * 0.6, si * 3.1, seed + 31));                       /* wheel line between passes */
        tone += 0.075 * Math.exp(-((f - 0.2) * (f - 0.2)) / 0.008) * sm(0.45, 0.7, vn(along * 0.45, si * 5.3, seed + 41));          /* a row of dried clippings */
        /* clover and dry patches */
        const cl = fbm(x * 0.55 + 11, z * 0.55 + 5, seed + 51, 3), cl2 = fbm(x * 2.3 - 3, z * 2.3 + 8, seed + 61, 2);
        let clover = 0.5 + sm(0.36, 0.7, cl * 0.6 + cl2 * 0.4) * 0.5;
        const dry = sm(0.66, 0.78, fbm(x * 0.3 - 20, z * 0.3 + 31, seed + 71, 3)); if (dry > 0) clover = lerp(clover, 0.12, dry);
        tone += (fbm(x * 0.09, z * 0.09, seed + 81, 2) - 0.5) * 0.08;
        if (dp < 0.3 && dp > -0.3) { const fr = (1 - sm(0.1, 0.3, dp)) * sm(-0.3, -0.12, dp); tone -= 0.11 * fr; clover = lerp(clover, 0.95, fr); }
        /* keep the outermost pixels neutral so the clamped edge carries plain meadow outward */
        if (px < 2 || py < 2 || px > w - 3 || py > h - 3) { mask = 0; tone = 0; clover = 0.5; }
        d[o] = clamp(0.5 + tone, 0, 1) * 255; d[o + 1] = clamp(clover, 0, 1) * 255; d[o + 2] = mask * 255; d[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
    tex.encoding = T.LinearEncoding; tex.flipY = false; tex.userData = { rect: [X0, Z0, W, D] };
    return (_macro[key] = tex);
  }

  const LAWN_PARS = [
    "uniform sampler2D ffDetail; uniform sampler2D ffMacro; uniform vec4 ffRect;",
    "uniform vec3 ffG0; uniform vec3 ffG1; uniform vec3 ffC0; uniform vec3 ffC1; uniform vec3 ffDry; uniform vec3 ffM0; uniform vec3 ffM1; uniform vec3 ffMRust; uniform vec3 ffMGreen; uniform vec3 ffFlower;",
    "varying vec2 vFFp;",
    "float ffH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    "float ffN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ffH(i), ffH(i + vec2(1.0, 0.0)), f.x), mix(ffH(i + vec2(0.0, 1.0)), ffH(i + vec2(1.0, 1.0)), f.x), f.y); }"
  ].join("\n");
  const LAWN_FRAG = [
    "{",
    "  vec2 fp = vFFp;",
    "  vec3 mac = texture2D(ffMacro, (fp - ffRect.xy) / ffRect.zw).rgb;",
    "  vec2 fr = mat2(0.7986, -0.6018, 0.6018, 0.7986) * fp;",
    "  vec3 d1 = texture2D(ffDetail, fp / " + LAWN_TILE.toFixed(2) + ").rgb;",
    "  vec3 d2 = texture2D(ffDetail, fr / 6.7 + vec2(0.31, 0.57)).rgb;",
    "  vec3 d3 = texture2D(ffDetail, fr.yx / " + MEADOW_TILE.toFixed(2) + " + vec2(0.13, 0.71)).rgb;",
    "  float nA = ffN(fp * 0.085 + 3.1), nB = ffN(fp * 0.27 + 11.7), nC = ffN(fp * 0.021 + 40.0), nD = ffN(fr * 0.6 + 5.0);",
    /* mown lawn */
    "  vec3 grass = mix(ffG0, ffG1, clamp((d1.r - 0.5) * 1.3 + 0.5 + (d2.r - 0.5) * 0.22, 0.0, 1.0));",
    "  vec3 clover = mix(ffC0, ffC1, clamp((d1.g - 0.5) * 1.3 + 0.5 + (d2.g - 0.5) * 0.2, 0.0, 1.0));",
    "  clover = mix(clover, ffFlower, smoothstep(0.95, 0.985, d1.g));",
    "  float ca = smoothstep(0.56, 0.8, mac.g + (d1.g - 0.5) * 0.5 + (d2.g - 0.5) * 0.25 + (nD - 0.5) * 0.14);",
    "  vec3 lawn = mix(grass, clover, ca * 0.92);",
    "  lawn = mix(lawn, lawn * ffDry, smoothstep(0.46, 0.3, mac.g));",
    "  lawn *= 1.0 + (mac.r - 0.5) * 2.6;",
    "  lawn *= 0.94 + 0.12 * nA;",
    /* unmown meadow */
    "  float mb = clamp(0.5 + (d3.b - 0.5) * 1.25 + (d2.b - 0.5) * 0.3 + (ffN(fp * 0.8 + 9.0) - 0.5) * 0.26 + (ffN(fr * 2.1) - 0.5) * 0.22, 0.0, 1.0);",
    "  vec3 mead = mix(ffM0, ffM1, mb);",
    "  mead = mix(mead, ffMGreen, smoothstep(0.25, 0.85, nA * 0.5 + nB * 0.3 + nD * 0.2) * 0.45);",
    "  mead = mix(mead, ffMRust, smoothstep(0.35, 0.9, nC * 0.4 + nB * 0.35 + nD * 0.25) * 0.3 + smoothstep(0.95, 0.985, d3.b) * 0.8);",
    "  mead *= 0.88 + 0.24 * nC;",
    "  float mk = smoothstep(0.4, 0.6, mac.b + (d1.b - 0.5) * 0.22);",
    "  mead *= 1.0 - 0.22 * smoothstep(0.0, 0.4, mac.b) * (1.0 - mk);",     /* the taller sward shades its own cut edge */
    "  diffuseColor.rgb *= mix(mead, lawn, mk);",
    "}"
  ].join("\n");

  function lawnMaterial(key, macro) {
    const m = FF.stdMat("ground:lawn:" + key, { color: 0xffffff, roughness: 1, metalness: 0 });
    if (m.userData.ffLawn) return m;
    m.userData.ffLawn = true; m.userData.noBake = true;
    const U = {
      ffDetail: { value: detailTex() }, ffMacro: { value: macro }, ffRect: { value: new T.Vector4().fromArray(macro.userData.rect) },
      ffG0: { value: C(0x356a20) }, ffG1: { value: C(0x8abf47) }, ffC0: { value: C(0x316d2e) }, ffC1: { value: C(0x7cb450) }, ffDry: { value: new T.Vector3(1.14, 1.03, 0.72) },
      ffM0: { value: C(0x58622f) }, ffM1: { value: C(0xc4c07a) }, ffMRust: { value: C(0x8d6040) }, ffMGreen: { value: C(0x6f9443) }, ffFlower: { value: C(0xf2f2e6) }
    };
    m.onBeforeCompile = function (sh) {
      for (const k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = "varying vec2 vFFp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvFFp = position.xz;");
      sh.fragmentShader = LAWN_PARS + "\n" + sh.fragmentShader.replace("#include <map_fragment>", LAWN_FRAG);
    };
    m.customProgramCacheKey = function () { return "ff-lawn-1"; };
    return m;
  }

  FF.register("lawn", {
    info: { title: "Lawn and meadow", blurb: "Clover-rich mown grass around the plots, with the mower's stripes still showing, and paler unmown meadow beyond.", dims: [160, 0, 160] },
    build(opts) {
      opts = opts || {};
      const size = opts.size || 160, seed = (opts.seed | 0) || 1, dir = opts.stripeDir === "x" ? "x" : "z";
      const mo = opts.mown || {}, mown = { x0: mo.x0 === undefined ? -13 : mo.x0, x1: mo.x1 === undefined ? 10.5 : mo.x1, z0: mo.z0 === undefined ? -17 : mo.z0, z1: mo.z1 === undefined ? 22 : mo.z1 };
      const plots = (opts.plots || []).map(function (p) { return Array.isArray(p) ? [p[0], p[1], p[2] || 3] : [p.x, p.z, p.size || 3]; });
      const key = [mown.x0, mown.x1, mown.z0, mown.z1, seed, dir, JSON.stringify(plots)].join("|");
      const macro = macroTex(key, mown, plots, seed, dir, 5);
      const g = new T.Group(), geo = new T.PlaneGeometry(size, size, 1, 1); geo.rotateX(-Math.PI / 2);
      const m = new T.Mesh(geo, lawnMaterial(key, macro)); m.receiveShadow = true; m.castShadow = false; m.userData.keep = true; g.add(m);
      g.userData.mown = mown;
      return g;
    }
  });

  /* ================================================================== SOIL AND GRAVEL TEXTURES */
  function wrapper(w, h) { return function (x, y, m, fn) { for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) { const X = x + ox, Y = y + oy; if (X < -m || X > w + m || Y < -m || Y > h + m) continue; fn(X, Y); } }; }
  function rgba(c, a) { return "rgba(" + ((c >> 16) & 255) + "," + ((c >> 8) & 255) + "," + (c & 255) + "," + a + ")"; }
  function pick(r, list) { return list[Math.floor(r() * list.length) % list.length]; }

  /* crumbly stony loam, 1.1 m tile */
  const SOIL_TILE = 1.1;
  let _soil = null;
  function soilTex() {
    if (_soil) return _soil;
    return (_soil = FF.canvasTex(512, 512, function (ctx, w, h) {
      const r = FF.rng(977), wrap = wrapper(w, h);
      ctx.fillStyle = hex(0x6b5947); ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) { const x = r() * w, y = r() * h, R = 20 + r() * 60, c = r() < 0.5 ? 0x4c3e32 : 0x80705c; wrap(x, y, R, function (X, Y) { const g = ctx.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, rgba(c, 0.4)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(X - R, Y - R, R * 2, R * 2); }); }
      for (let i = 0; i < 11000; i++) { const x = r() * w, y = r() * h, R = 0.7 + r() * 2.1, c = pick(r, [0x4a3c30, 0x574737, 0x7a6853, 0x85735e, 0x6f5d4a, 0x5f4f3f]); ctx.fillStyle = rgba(c, 0.75); wrap(x, y, 4, function (X, Y) { ctx.beginPath(); ctx.arc(X, Y, R, 0, 6.2832); ctx.fill(); }); }
      /* clods, lit from the upper left */
      for (let i = 0; i < 520; i++) { const x = r() * w, y = r() * h, R = 3 + r() * 7, q = 0.65 + r() * 0.35, a = r() * 3.14, c = pick(r, [0x6d5a47, 0x75624e, 0x5f4e3e, 0x7c6a56]); wrap(x, y, 16, function (X, Y) { ctx.fillStyle = rgba(0x2e251e, 0.5); ctx.beginPath(); ctx.ellipse(X + 1.6, Y + 2.1, R, R * q, a, 0, 6.2832); ctx.fill(); ctx.fillStyle = hex(c); ctx.beginPath(); ctx.ellipse(X, Y, R, R * q, a, 0, 6.2832); ctx.fill(); ctx.fillStyle = rgba(0x9a8872, 0.45); ctx.beginPath(); ctx.ellipse(X - R * 0.25, Y - R * 0.3, R * 0.5, R * q * 0.45, a, 0, 6.2832); ctx.fill(); }); }
      for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h, R = 0.8 + r() * 1.3; ctx.fillStyle = rgba(0x2f261f, 0.6); wrap(x, y, 3, function (X, Y) { ctx.beginPath(); ctx.arc(X, Y, R, 0, 6.2832); ctx.fill(); }); }
      /* small stones */
      for (let i = 0; i < 300; i++) { const x = r() * w, y = r() * h, R = 1.6 + r() * r() * 5.5, q = 0.6 + r() * 0.4, a = r() * 3.14, c = pick(r, [0xb7b0a2, 0xa69f92, 0xc6bfae, 0x8f8b84, 0xb5a892, 0x9c9588]); wrap(x, y, 10, function (X, Y) { ctx.fillStyle = rgba(0x2a221c, 0.55); ctx.beginPath(); ctx.ellipse(X + 1.1, Y + 1.5, R, R * q, a, 0, 6.2832); ctx.fill(); ctx.fillStyle = hex(c); ctx.beginPath(); ctx.ellipse(X, Y, R, R * q, a, 0, 6.2832); ctx.fill(); ctx.fillStyle = rgba(0xe4dece, 0.5); ctx.beginPath(); ctx.ellipse(X - R * 0.25, Y - R * 0.25, R * 0.45, R * q * 0.4, a, 0, 6.2832); ctx.fill(); }); }
      /* dead stems and rootlets */
      ctx.lineCap = "round";
      for (let i = 0; i < 230; i++) { const x = r() * w, y = r() * h, a = r() * 6.2832, L = 4 + r() * 14, b = (r() - 0.5) * L; ctx.strokeStyle = rgba(pick(r, [0xb9a57e, 0xa8956f, 0xc7b68e, 0x8d7a5c]), 0.75); ctx.lineWidth = 0.7 + r() * 0.8; wrap(x, y, 20, function (X, Y) { ctx.beginPath(); ctx.moveTo(X - Math.cos(a) * L, Y - Math.sin(a) * L); ctx.quadraticCurveTo(X + b, Y - b, X + Math.cos(a) * L, Y + Math.sin(a) * L); ctx.stroke(); }); }
    }, { repeat: [1, 1] }));
  }

  /* pea gravel, 0.64 m tile. Alpha is a cut-out key: gaps 0.3, pebbles 0.52 to 1, so vertex alpha times this, tested at 0.5,
     gives solid gravel (vertex alpha about 2), scattered pebbles (about 1) or nothing (below 0.5). */
  const GRAVEL_TILE = 0.64;
  let _gravel = null;
  function gravelTex() {
    if (_gravel) return _gravel;
    return (_gravel = FF.canvasTex(512, 512, function (ctx, w, h) {
      const wrap = wrapper(w, h), N = 5200, pb = [], r = FF.rng(3313);
      for (let i = 0; i < N; i++) pb.push([r() * w, r() * h, 2.6 + r() * 4.2, 0.6 + r() * 0.4, r() * 3.14, pick(r, [0x8b9399, 0x9aa0a3, 0xa9a8a2, 0xb9ad98, 0xc9c5ba, 0x7a8086, 0x6e7276, 0xaeb2b1, 0xa39a88, 0xdad6cc]), 0.52 + r() * 0.48]);
      /* pass 1: the alpha key in grey */
      ctx.fillStyle = grey(0.3); ctx.fillRect(0, 0, w, h);
      for (const q of pb) { ctx.fillStyle = grey(q[6]); wrap(q[0], q[1], 9, function (X, Y) { ctx.beginPath(); ctx.ellipse(X, Y, q[2], q[2] * q[3], q[4], 0, 6.2832); ctx.fill(); }); }
      const key = ctx.getImageData(0, 0, w, h).data, al = new Uint8ClampedArray(w * h); for (let i = 0; i < w * h; i++) al[i] = key[i * 4];
      /* pass 2: the pebbles */
      ctx.fillStyle = hex(0x625f58); ctx.fillRect(0, 0, w, h);
      for (const q of pb) wrap(q[0], q[1], 9, function (X, Y) { ctx.fillStyle = rgba(0x25241f, 0.42); ctx.beginPath(); ctx.ellipse(X + 0.9, Y + 1.3, q[2], q[2] * q[3], q[4], 0, 6.2832); ctx.fill(); ctx.fillStyle = hex(q[5]); ctx.beginPath(); ctx.ellipse(X, Y, q[2], q[2] * q[3], q[4], 0, 6.2832); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.ellipse(X - q[2] * 0.25, Y - q[2] * 0.28, q[2] * 0.5, q[2] * q[3] * 0.42, q[4], 0, 6.2832); ctx.fill(); });
      const img = ctx.getImageData(0, 0, w, h), d = img.data; for (let i = 0; i < w * h; i++) d[i * 4 + 3] = al[i];
      ctx.clearRect(0, 0, w, h); ctx.putImageData(img, 0, 0);
    }, { repeat: [1, 1] }));
  }
  function gravelMat() {
    const m = FF.stdMat("ground:gravel", { color: 0xffffff, map: gravelTex(), vertexColors: true, alphaTest: 0.5, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (!m.userData.ffPatched) { m.userData.ffPatched = true;
      /* the cut-out is done; write an opaque pixel whatever the key was */
      m.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\n\tdiffuseColor.a = 1.0;"); };
      m.customProgramCacheKey = function () { return "ff-gravel-1"; }; }
    return m;
  }

  /* ================================================================== BED */
  function bedSize(kind) { return kind === "chamber" ? 2.62 : 2.9; }
  /* 1 on the trodden path (runs along z through the middle, about 0.8 m wide), 0 off it */
  function pathMask(x, z, seed) { const c = 0.06 * Math.sin(z * 1.9 + seed * 1.7) + (vn(z * 1.3, 2.2, seed + 7) - 0.5) * 0.1, hw = 0.4 + (vn(z * 0.9, 9.1, seed + 8) - 0.5) * 0.1; return 1 - sm(hw - 0.1, hw + 0.07, Math.abs(x - c)); }
  function bedHeight(kind, seed, x, z) {
    const hs = bedSize(kind) / 2, de = Math.min(hs - Math.abs(x), hs - Math.abs(z)); if (de <= 0) return 0.012;
    const e = sm(0, 0.45, de), r2 = (x * x + z * z) / (hs * hs), H = kind === "chamber" ? 0.045 : 0.09, p = pathMask(x, z, seed);
    let y = 0.012 + H * e * (1 - 0.3 * r2);
    y += ((fbm(x * 1.6 + seed, z * 1.6 - seed, seed + 11, 2) - 0.5) * 0.05 + (vn(x * 7, z * 7, seed + 13) - 0.5) * 0.016) * e * (1 - 0.75 * p);
    return y - 0.02 * p * e;
  }

  /* an angular lump of limestone: a tapered, jittered block without a base */
  function stone(A, x, y, z, rad, r, col) {
    const a = r() * 6.2832, ca = Math.cos(a), sa = Math.sin(a), sx = rad * (0.8 + r() * 0.6), sz = rad * (0.6 + r() * 0.5), sy = rad * (0.45 + r() * 0.45), tp = 0.45 + r() * 0.35, P = [];
    for (let i = 0; i < 8; i++) { const top = i & 4, k = top ? tp : 1, lx = ((i & 1) ? 1 : -1) * sx * k * (0.75 + r() * 0.5), lz = ((i & 2) ? 1 : -1) * sz * k * (0.75 + r() * 0.5), ly = top ? sy * (0.7 + r() * 0.6) : -sy * 0.3; P.push([x + lx * ca - lz * sa, y + ly, z + lx * sa + lz * ca]); }
    const F = [[4, 5, 7, 6, 1.12], [0, 1, 5, 4, 0.95], [1, 3, 7, 5, 0.85], [3, 2, 6, 7, 0.9], [2, 0, 4, 6, 1.0]];
    for (const f of F) A.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], col, f[4] * (0.9 + r() * 0.2));
  }
  function fallenLeaf(A, x, y, z, L, wd, a, col, r) {
    const ca = Math.cos(a), sa = Math.sin(a), t = (r() - 0.5) * L * 0.5;
    function pt(u, v, hh) { return [x + u * ca - v * sa, y + hh, z + u * sa + v * ca]; }
    const B = pt(-L / 2, 0, 0.003), Lf = pt(-L * 0.08, wd / 2, 0.006 + Math.max(t, 0)), Rt = pt(-L * 0.08, -wd / 2, 0.006 + Math.max(-t, 0)), Tp = pt(L / 2, 0, 0.004 + Math.abs(t) * 0.6);
    A.tri(B, Rt, Lf, col, 0.92 + r() * 0.1); A.tri(Lf, Rt, Tp, col, 1.02 + r() * 0.1);
  }
  /* a broad-leaved weed: leaves folded along the midrib, arching out from the crown */
  function rosette(A, x, y, z, R, n, r, colA, colB, lift) {
    const a0 = r() * 6.2832;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * 6.2832 + (r() - 0.5) * 0.5, L = R * (0.6 + r() * 0.5), wd = L * (0.3 + r() * 0.16), up = L * (lift + r() * 0.25), ca = Math.cos(a), sa = Math.sin(a), c = mixC(colA, colB, r());
      const pt = function (u, v, hh) { return [x + u * ca - v * sa, y + hh, z + u * sa + v * ca]; };
      const B = pt(0.008, 0, 0.004), ML = pt(L * 0.55, wd / 2, up), MR = pt(L * 0.55, -wd / 2, up), MC = pt(L * 0.5, 0, up * 0.7), TP = pt(L, 0, up * 0.5);
      A.tri(B, MC, ML, c, 1.0); A.tri(B, MR, MC, c, 0.8); A.tri(ML, MC, TP, c, 1.1); A.tri(MC, MR, TP, c, 0.88);
    }
  }
  function tuft(A, x, y, z, hgt, n, r, colA, colB, lx, lz) {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.2832, bw = 0.005 + r() * 0.007, hh = hgt * (0.45 + r() * 0.7), out = hh * (0.25 + r() * 0.6), ca = Math.cos(a), sa = Math.sin(a), bx = x + (r() - 0.5) * 0.06, bz = z + (r() - 0.5) * 0.06, c = mixC(colA, colB, r());
      A.tri([bx - sa * bw, y, bz + ca * bw], [bx + sa * bw, y, bz - ca * bw], [bx + ca * out + (lx || 0) * hh, y + hh, bz + sa * out + (lz || 0) * hh], c, 0.8 + r() * 0.4);
    }
  }
  function buildBed(opts) {
    opts = opts || {};
    const kind = opts.kind === "chamber" ? "chamber" : "open", edging = opts.edging || (kind === "open" ? "timber" : "none"), seed = (opts.seed | 0) || 1;
    const S = bedSize(kind), hs = S / 2, r = FF.rng(seed * 7919 + (kind === "open" ? 11 : 23));
    const hf = function (x, z) { return bedHeight(kind, seed, x, z); };
    const g = new T.Group();

    /* ---- soil surface: displaced grid, soil texture, tint per vertex (path paler, edges damp) ---- */
    const N = 20, pos = [], col = [], uv = [], idx = [], uo = h2(seed, 1, 5), vo = h2(seed, 2, 5);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      let x = -hs + S * i / N, z = -hs + S * j / N; const rimV = i === 0 || i === N || j === 0 || j === N;
      if (rimV && kind === "chamber" && !(j === N && Math.abs(x) < 0.56)) { const q = 0.015 + 0.095 * h2(i, j, seed + 90); if (i === 0) x += q; if (i === N) x -= q; if (j === 0) z += q; if (j === N) z -= q; }   /* weeds eat into the soil edge */
      const de = Math.min(hs - Math.abs(x), hs - Math.abs(z)), p = pathMask(x, z, seed), e = 1 - sm(0, 0.32, de);
      pos.push(x, rimV ? 0.012 : hf(x, z), z); uv.push(x / SOIL_TILE + uo, z / SOIL_TILE + vo);
      const k = 0.6 + 0.4 * fbm(x * 1.1 + seed * 3, z * 1.1, seed + 21, 3);
      let cr = lerp(k, 1.5, p * 0.88), cg = lerp(k, 1.46, p * 0.88), cb = lerp(k, 1.44, p * 0.88);
      cr *= 1 - 0.24 * e; cg *= 1 - 0.12 * e; cb *= 1 - 0.27 * e;
      col.push(cr, cg, cb);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    if (kind === "chamber") {
      /* trodden soil carries on to the door threshold (door on +z, walls at 1.5) */
      const b0 = pos.length / 3, M = 6;
      for (let i = 0; i <= M; i++) { const u = i / M * 2 - 1, x = u * 0.52, zo = 1.5 + 0.03 - 0.06 * u * u * u * u; for (const z of [hs - 0.02, zo]) { pos.push(x, 0.0125, z); uv.push(x / SOIL_TILE + uo, z / SOIL_TILE + vo); const k = 1.18 - 0.2 * u * u; col.push(k, k * 0.97, k * 0.95); } }
      for (let i = 0; i < M; i++) { const a = b0 + i * 2, b = a + 2, c = a + 1, d = a + 3; idx.push(a, c, b, b, c, d); }
    }
    const sg = new T.BufferGeometry(); sg.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); sg.setAttribute("color", new T.BufferAttribute(new Float32Array(col), 3)); sg.setAttribute("uv", new T.BufferAttribute(new Float32Array(uv), 2)); sg.setIndex(idx); sg.computeVertexNormals();
    const soil = new T.Mesh(sg, FF.stdMat("ground:soil", { color: 0xffffff, map: soilTex(), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    g.add(soil);

    /* ---- loose detail, one merged mesh ---- */
    const A = new Acc(), M = new Acc();
    const gA = C(0x3f7c2c), gB = C(0x86b84a), wA = C(0x356f33), wB = C(0x67a045), cA = C(0x2f6a33), cB = C(0x5c9a46);
    const stoneCols = [C(0xaaa497), C(0x9c9589), C(0xb8b1a0), C(0x8a867f), C(0xa89c86)];
    const leafCols = [C(FF.PAL.leafYellow), C(FF.PAL.leafYellow), C(0xd8c65a), C(FF.PAL.leafOakTan), C(0x8f6f3c), C(0xb9a04a), C(FF.PAL.leafBirchLight)];
    const nStone = kind === "open" ? 30 : 22;
    for (let i = 0; i < nStone; i++) { const x = (r() * 2 - 1) * (hs - 0.12), z = (r() * 2 - 1) * (hs - 0.12), rad = i < 4 ? 0.028 + r() * 0.018 : 0.012 + r() * 0.016; stone(A, x, hf(x, z) - rad * 0.1, z, rad, r, pick(r, stoneCols)); }
    for (let i = 0; i < 34; i++) { let x = (r() * 2 - 1) * (hs - 0.08), z = (r() * 2 - 1) * (hs - 0.08); if (pathMask(x, z, seed) > 0.5 && r() < 0.6) x += (x < 0 ? -1 : 1) * 0.5; x = clamp(x, -hs + 0.05, hs - 0.05); const oak = r() < 0.3, L = oak ? 0.06 + r() * 0.035 : 0.032 + r() * 0.022; fallenLeaf(A, x, hf(x, z), z, L, L * (oak ? 0.5 : 0.75), r() * 6.2832, pick(r, leafCols), r); }

    /* points round the perimeter: t in [0,4), returns position at distance d inside (+) or outside (-) the soil edge, and the outward normal */
    function rim(t, d) { const s = Math.floor(t) % 4, u = (t - Math.floor(t)) * 2 - 1, q = hs - d; return s === 0 ? [u * hs, q, 0, 1] : s === 1 ? [q, -u * hs, 1, 0] : s === 2 ? [-u * hs, -q, 0, -1] : [-q, u * hs, -1, 0]; }
    const door = function (x, z) { return kind === "chamber" && z > hs - 0.5 && Math.abs(x) < 0.5; };

    if (kind === "open") {
      for (let i = 0; i < 9; i++) { const q = rim(r() * 4, 0.0 + r() * r() * 0.5); rosette(A, q[0], hf(q[0], q[1]) + 0.004, q[1], 0.06 + r() * 0.07, 5 + Math.floor(r() * 2), r, cA, cB, 0.06); }
      for (let i = 0; i < 11; i++) { const q = rim(r() * 4, 0.04 + r() * 0.3); rosette(A, q[0], hf(q[0], q[1]), q[1], 0.12 + r() * 0.1, 5 + Math.floor(r() * 3), r, wA, wB, 0.3); }
      for (let i = 0; i < 56; i++) { const out = r() < 0.7, q = rim((i + r()) / 56 * 4, out ? -(0.05 + r() * 0.09) : 0.01 + r() * 0.12); tuft(A, q[0], out ? 0 : hf(q[0], q[1]), q[1], out ? 0.09 + r() * 0.1 : 0.07 + r() * 0.08, 6, r, gA, gB, q[2] * 0.15, q[3] * 0.15); }
    } else {
      /* the weedy strip between the soil and the walls (walls stand at +-1.5) is the lawn itself plus these; bare at the door */
      for (let i = 0; i < 7; i++) { const q = rim(r() * 4, 0.1 + r() * 0.3); if (door(q[0], q[1])) continue; rosette(A, q[0], hf(q[0], q[1]) + 0.004, q[1], 0.06 + r() * 0.07, 5 + Math.floor(r() * 2), r, cA, cB, 0.06); }
      for (let i = 0; i < 9; i++) { const q = rim(r() * 4, -0.1 + r() * 0.24); if (door(q[0], q[1])) continue; rosette(A, q[0], hf(q[0], q[1]) + 0.006, q[1], 0.11 + r() * 0.1, 5 + Math.floor(r() * 3), r, wA, wB, 0.4); }
      for (let i = 0; i < 112; i++) { const q = rim((i + r()) / 112 * 4, -0.17 + r() * 0.25); if (door(q[0], q[1])) continue; tuft(A, q[0], 0.012, q[1], 0.08 + r() * 0.13, 5, r, gA, gB, -q[2] * 0.2, -q[3] * 0.2); }
      /* one tall dock gone to seed against a wall, as at chamber 7 */
      if (r() < 0.6) { const q = rim(1.15 + r() * 2.2, -0.08), x = q[0], z = q[1], hh = 0.4 + r() * 0.3, rust = C(0x7a4a30), rust2 = C(0x9a6540);
        rosette(A, x, 0.02, z, 0.2, 5, r, wA, C(0x5b8a3c), 0.55);
        for (let k = 0; k < 3; k++) { const a = k * 2.094, b = a + 2.094; A.quad([x + Math.cos(a) * 0.006, 0.02, z + Math.sin(a) * 0.006], [x + Math.cos(b) * 0.006, 0.02, z + Math.sin(b) * 0.006], [x + Math.cos(b) * 0.003, hh, z + Math.sin(b) * 0.003], [x + Math.cos(a) * 0.003, hh, z + Math.sin(a) * 0.003], rust, 0.8 + k * 0.15); }
        for (let k = 0; k < 11; k++) { const yy = hh * (0.4 + k * 0.055), a = k * 2.4, rd = 0.017 - k * 0.0009, ln = 0.075 - k * 0.003, sx = x + Math.cos(a) * 0.01, sz = z + Math.sin(a) * 0.01, cc = k % 2 ? rust : rust2, a0 = r() * 6.2832, bot = [sx, yy, sz], top = [sx + Math.cos(a) * 0.012, yy + ln, sz + Math.sin(a) * 0.012], rg = [];
          for (let q = 0; q < 3; q++) rg.push([sx + Math.cos(a0 + q * 2.094) * rd + Math.cos(a) * 0.01, yy + ln * 0.4, sz + Math.sin(a0 + q * 2.094) * rd + Math.sin(a) * 0.01]);
          for (let q = 0; q < 3; q++) { A.tri(bot, rg[q], rg[(q + 1) % 3], cc, 0.75 + 0.15 * q); A.tri(rg[q], top, rg[(q + 1) % 3], cc, 0.95 + 0.15 * q); } } }
    }

    /* ---- edging ---- */
    if (edging === "timber") {
      const tw = C(FF.PAL.timberWeathered), tw2 = C(0xa39c8b), loose = Math.floor(r() * 4);
      for (let s = 0; s < 4; s++) {
        const along = s % 2 === 0, sgn = s < 2 ? 1 : -1, off = hs + 0.022 + r() * 0.012, full = along ? 3.04 + r() * 0.05 : 2.93, tone = mixC(tw, tw2, r());
        const place = function (c0, len, kick, lean, tk) { const ry = (along ? 0 : Math.PI / 2) + kick, x = along ? c0 : sgn * off, z = along ? sgn * off : c0; A.box(x + (along ? 0 : sgn * Math.abs(kick) * len * 0.5), -0.006, z + (along ? sgn * Math.abs(kick) * len * 0.5 : 0), len, 0.1 + r() * 0.012, 0.022, ry, lean, tone, tk); };
        const lean = (along ? sgn : -sgn) * (0.04 + r() * 0.1);
        if (s === loose) { const cut = -0.25 + r() * 0.5; place((-full / 2 + cut) / 2, full / 2 + cut - 0.02, (r() - 0.5) * 0.02, lean, 1.14); place((full / 2 + cut) / 2 + 0.02, full / 2 - cut - 0.03, (r() < 0.5 ? -1 : 1) * (0.035 + r() * 0.03), lean * 2.6, 1.1); }
        else place((r() - 0.5) * 0.04, full, (r() - 0.5) * 0.016, lean, 1.14);
        for (let k = 0; k < 2; k++) { if (r() < 0.25) continue; const c0 = (k ? 1 : -1) * (0.7 + r() * 0.5), po = off + 0.03; A.box(along ? c0 : sgn * po, 0, along ? sgn * po : c0, 0.034, 0.13 + r() * 0.05, 0.034, r() * 0.3, (r() - 0.5) * 0.2, mixC(tw, C(0x6f6658), r()), 1.1); }
      }
    } else if (edging === "strip") {
      const zc = C(FF.PAL.galv), pop = Math.floor(r() * 8);
      for (let s = 0; s < 4; s++) {
        const along = s % 2 === 0, sgn = s < 2 ? 1 : -1, off = hs + 0.012;
        for (let k = 0; k < 2; k++) {
          const len = 1.46 + r() * 0.1, c0 = (k ? 1 : -1) * (0.74 + (r() - 0.5) * 0.04), popped = s * 2 + k === pop, kick = popped ? (r() < 0.5 ? -1 : 1) * 0.07 : (r() - 0.5) * 0.02, lean = (along ? sgn : -sgn) * (popped ? 0.55 : 0.1 + r() * 0.3), o2 = off + (popped ? 0.05 : r() * 0.02) + k * 0.007;
          M.box(along ? c0 : sgn * o2, popped ? 0.004 : -0.008, along ? sgn * o2 : c0, len, 0.1, 0.006, (along ? 0 : Math.PI / 2) + kick, lean, zc);
          if (!popped) { const pc = c0 + (r() - 0.5) * 0.6, po = o2 + 0.012; M.box(along ? pc : sgn * po, 0, along ? sgn * po : pc, 0.02, 0.115, 0.006, along ? 0 : Math.PI / 2, 0, zc); }
        }
      }
    }
    const det = new T.Mesh(A.geo(), FF.stdMat("ground:detail", { vertexColors: true, side: T.DoubleSide, roughness: 0.9 })); g.add(det);
    if (M.count()) g.add(new T.Mesh(M.geo(), FF.stdMat("ground:zinc", { color: 0xb4babb, roughness: 0.62, metalness: 0.3 })));
    FF.shadow(g); soil.castShadow = false;
    g.userData.size = S; g.userData.heightAt = hf;
    return g;
  }
  FF.register("bed", {
    info: { title: "Seedling bed", blurb: "Three metres square of stony loam, slightly mounded, with a trodden path through the middle. Open beds are held by weathered boards or a loose galvanised strip; chamber beds meet a weedy strip at the walls.", dims: [3, 0.12, 3] },
    build: buildBed,
    /* soil height (m above the lawn) at a point of the bed, for standing seedlings and tags on it */
    heightAt: function (opts, x, z) { opts = opts || {}; return bedHeight(opts.kind === "chamber" ? "chamber" : "open", (opts.seed | 0) || 1, x, z); }
  });

  /* ================================================================== TRENCH LINES AND GRAVEL */
  /* polyline [[x,z],...] with its corners eased, resampled every ds: {P: [[x,z]], N: [[nx,nz]], S: [s], len} */
  function easePath(pts, rad, ds) {
    const raw = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) { raw.push([pts[i][0], pts[i][1]]); continue; }
      const A0 = pts[i - 1], B = pts[i], C0 = pts[i + 1], la = Math.hypot(A0[0] - B[0], A0[1] - B[1]), lb = Math.hypot(C0[0] - B[0], C0[1] - B[1]); if (la < 1e-6 || lb < 1e-6) continue;
      const c = Math.min(rad, la * 0.45, lb * 0.45), p1 = [B[0] + (A0[0] - B[0]) / la * c, B[1] + (A0[1] - B[1]) / la * c], p2 = [B[0] + (C0[0] - B[0]) / lb * c, B[1] + (C0[1] - B[1]) / lb * c];
      for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; raw.push([u * u * p1[0] + 2 * u * t * B[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * B[1] + t * t * p2[1]]); }
    }
    const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const len = cum[cum.length - 1], m = Math.max(2, Math.ceil(len / ds)), P = [], S = [], Nn = []; let j = 0;
    for (let k = 0; k <= m; k++) { const s = len * k / m; while (j < raw.length - 2 && cum[j + 1] < s) j++; const t = cum[j + 1] > cum[j] ? (s - cum[j]) / (cum[j + 1] - cum[j]) : 0; P.push([lerp(raw[j][0], raw[j + 1][0], t), lerp(raw[j][1], raw[j + 1][1], t)]); S.push(s); }
    for (let k = 0; k <= m; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(m, k + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; Nn.push([-tz / l, tx / l]); }
    return { P: P, N: Nn, S: S, len: len };
  }
  /* skin a path: row(s, k) returns [[offset, y, r, g, b, alpha], ...] across the line */
  function skin(A, path, row) {
    let prev = null;
    for (let k = 0; k < path.P.length; k++) {
      const p = path.P[k], nn = path.N[k], cur = row(path.S[k], k).map(function (e) { return [p[0] + nn[0] * e[0], e[1], p[1] + nn[1] * e[0], e[2], e[3], e[4], e[5]]; });
      if (prev) for (let j = 0; j < cur.length - 1; j++) { const q = [prev[j], cur[j + 1], cur[j], prev[j], prev[j + 1], cur[j + 1]]; for (const v of q) { A.p.push(v[0], v[1], v[2]); A.c.push(v[3], v[4], v[5], v[6]); A.uv.push(v[0] / GRAVEL_TILE, v[2] / GRAVEL_TILE); } }
      prev = cur;
    }
  }
  function ptsSeed(pts) { let s = 7; for (const p of pts) s = (Math.imul(s, 31) + Math.round(p[0] * 100) * 7 + Math.round(p[1] * 100) * 13) | 0; return (s & 0xffff) + 1; }
  function finishFlat(A) { const g = new T.Group(), m = new T.Mesh(A.geo(), gravelMat()); m.receiveShadow = true; m.castShadow = false; g.add(m); return g; }

  FF.register("trenchline", {
    info: { title: "Backfilled trench", blurb: "The CO2 pipe and data cable run in narrow trenches backfilled with pea gravel, now half grown over; one length is still an open slit with the RS-485 cable in it.", dims: [10, 0.02, 0.14] },
    build(opts) {
      opts = opts || {};
      const pts = opts.points && opts.points.length > 1 ? opts.points : [[-3, 0], [3, 0]], slit = opts.kind === "slit", width = opts.width || (slit ? 0.09 : 0.14), seed = (opts.seed | 0) || ptsSeed(pts);
      const A = new Acc(true), path = easePath(pts, 0.5, slit ? 0.07 : 0.085);
      if (!slit) {
        skin(A, path, function (s) {
          const cw = (vn(s * 1.3, 1.1, seed) - 0.5) * 0.05, hw = width / 2 * (0.5 + 1.1 * vn(s * 0.8, 3.3, seed + 1)) + 0.01;
          const a0 = clamp((fbm(s * 0.55, 5.5, seed + 2, 2) - 0.36) * 10, 0, 2.3), k = 0.88 + 0.24 * vn(s * 2.1, 8.8, seed + 3), kr = 0.8 * k, kg = 0.84 * k, kb = 0.9 * k;
          return [[cw - hw - 0.04, 0.006, kr * 0.85, kg * 0.92, kb * 0.8, a0 * 0.32], [cw - hw * 0.55, 0.011, kr, kg, kb, a0 * 0.95], [cw + (vn(s * 3, 2, seed + 4) - 0.5) * hw * 0.5, 0.014, kr, kg, kb, a0 * 1.05], [cw + hw * 0.55, 0.011, kr, kg, kb, a0 * 0.95], [cw + hw + 0.04, 0.006, kr * 0.85, kg * 0.92, kb * 0.8, a0 * 0.32]];
        });
      } else {
        /* open slit: crumbled spoil lips (more on one side), dark walls, the black cable lying in the bottom */
        const so = [0.95, 0.7, 0.5], sd = [0.4, 0.28, 0.19], bk = [0.1, 0.07, 0.05], cb = [0.03, 0.03, 0.035];
        skin(A, path, function (s) {
          const w2 = width / 2 * (0.8 + 0.4 * vn(s * 1.7, 4.1, seed)), cw = (vn(s * 1.1, 1.1, seed + 1) - 0.5) * 0.03, l1 = 0.35 + 1.3 * vn(s * 1.4, 6.6, seed + 2), l2 = 0.2 + 0.9 * vn(s * 1.9, 7.7, seed + 3), cc = cw + (vn(s * 0.7, 9.9, seed + 4) - 0.5) * w2 * 0.9, k = 0.85 + 0.3 * vn(s * 4, 3, seed + 5);
          return [
            [cw - w2 - 0.085 * l1, 0.005, so[0] * k, so[1] * k, so[2] * k, 0.3], [cw - w2 - 0.04 * l1, 0.012 + 0.014 * l1, so[0] * k, so[1] * k, so[2] * k, 1.0 + l1 * 0.5], [cw - w2, 0.008, sd[0], sd[1], sd[2], 2.3], [cw - w2 + 0.012, 0.004, bk[0], bk[1], bk[2], 2.3],
            [cc - 0.008, 0.005, cb[0], cb[1], cb[2], 2.3], [cc, 0.011, 0.2, 0.21, 0.24, 2.3], [cc + 0.008, 0.005, cb[0], cb[1], cb[2], 2.3],
            [cw + w2 - 0.012, 0.004, bk[0], bk[1], bk[2], 2.3], [cw + w2, 0.008, sd[0], sd[1], sd[2], 2.3], [cw + w2 + 0.035 * l2, 0.01 + 0.008 * l2, so[0] * k, so[1] * k, so[2] * k, 0.9 + l2 * 0.5], [cw + w2 + 0.07 * l2, 0.005, so[0] * k, so[1] * k, so[2] * k, 0.3]
          ];
        });
      }
      return finishFlat(A);
    }
  });

  FF.register("gravel", {
    info: { title: "Gravel", blurb: "Crushed limestone on the track in from the gate, and the small pads of it at the foot of the posts.", dims: [3, 0.02, 10] },
    build(opts) {
      opts = opts || {};
      const A = new Acc(true);
      if (opts.rect) {
        /* rect: [x0, z0, x1, z1] (or {x0,z0,x1,z1}); ragged rounded pad */
        const R = Array.isArray(opts.rect) ? opts.rect : [opts.rect.x0, opts.rect.z0, opts.rect.x1, opts.rect.z1], x0 = Math.min(R[0], R[2]), x1 = Math.max(R[0], R[2]), z0 = Math.min(R[1], R[3]), z1 = Math.max(R[1], R[3]);
        const seed = (opts.seed | 0) || ptsSeed([[x0, z0], [x1, z1]]), mn = Math.min(x1 - x0, z1 - z0), ew = clamp(mn * 0.22, 0.04, 0.3), mg = ew * 0.6, step = clamp(mn / 8, 0.05, 0.4);
        const nx = Math.max(2, Math.ceil((x1 - x0 + mg * 2) / step)), nz = Math.max(2, Math.ceil((z1 - z0 + mg * 2) / step)), V = [];
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 - mg + (x1 - x0 + mg * 2) * i / nx, z = z0 - mg + (z1 - z0 + mg * 2) * j / nz, d = rrect(x, z, x0, x1, z0, z1, Math.min(mn * 0.3, 0.5)) + (fbm(x * 2.2 / Math.max(ew * 4, 0.3), z * 2.2 / Math.max(ew * 4, 0.3), seed, 2) - 0.5) * ew * 2.4, a = clamp(0.5 + d / ew, 0, 1), k = 0.92 + 0.16 * fbm(x * 1.3, z * 1.3, seed + 5, 2);
          V.push([x, 0.007 + 0.006 * a, z, 1.12 * k * lerp(0.86, 1, a), 1.1 * k * lerp(0.93, 1, a), 1.04 * k * lerp(0.82, 1, a), a * 2.3]); }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = V[j * (nx + 1) + i], b = V[j * (nx + 1) + i + 1], c = V[(j + 1) * (nx + 1) + i], d = V[(j + 1) * (nx + 1) + i + 1]; for (const v of [a, c, b, b, c, d]) { A.p.push(v[0], v[1], v[2]); A.c.push(v[3], v[4], v[5], v[6]); A.uv.push(v[0] / GRAVEL_TILE, v[2] / GRAVEL_TILE); } }
      } else {
        const pts = opts.points && opts.points.length > 1 ? opts.points : [[0, -5], [0, 5]], width = opts.width || 3, seed = (opts.seed | 0) || ptsSeed(pts), hw = width / 2;
        const cols = clamp(Math.round(width / 0.3) + 3, 7, 15), path = easePath(pts, Math.max(1, width * 1.2), clamp(width * 0.14, 0.12, 0.45)), rut = width >= 2 ? Math.min(0.75, hw * 0.5) : -1;
        skin(A, path, function (s) {
          const row = [], wl = (fbm(s * 0.35, 1.5, seed, 2) - 0.5) * 0.5 * Math.min(1, width / 2), wr = (fbm(s * 0.35, 8.5, seed + 1, 2) - 0.5) * 0.5 * Math.min(1, width / 2);
          for (let i = 0; i < cols; i++) {
            const t = i / (cols - 1) * 2 - 1, edge = i === 0 || i === cols - 1, near = i === 1 || i === cols - 2;
            let o = t * hw; if (edge) o += (t < 0 ? -1 : 1) * (0.1 + Math.abs(t < 0 ? wl : wr)); else if (near) o = (t < 0 ? -1 : 1) * (hw - 0.06) + (t < 0 ? wl : wr) * 0.5;
            let k = 0.9 + 0.2 * fbm(s * 0.5 + i * 3.7, o * 0.8, seed + 2, 2), a = edge ? 0.34 : near ? 1.25 : 2.3, gr = 0;
            if (rut > 0) { const dr = Math.abs(Math.abs(o) - rut); k *= 1 + 0.1 * Math.exp(-dr * dr / 0.05); gr = Math.exp(-o * o / 0.06) * sm(0.45, 0.7, fbm(s * 0.6, 3.3, seed + 3, 2)); a -= gr * 1.45; }
            const eg = edge ? 0.84 : near ? 0.93 : 1;
            row.push([o, 0.008 + 0.014 * (1 - t * t), 1.2 * k * eg, 1.17 * k * (edge ? 0.94 : 1), 1.09 * k * eg * eg, a]);
          }
          return row;
        });
      }
      return finishFlat(A);
    }
  });
})();
