/* Future Forests twin: assembles the parts into the site, and runs the panel, the tour and the take-apart view. */
(function () {
  "use strict";
  const D = window.FFDATA, S = D.SITE, SNAP = D.SNAP, hw = D.W / 2;
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, attrs, html) => { const e = document.createElement(tag); for (const k in (attrs || {})) e.setAttribute(k, attrs[k]); if (html !== undefined) e.innerHTML = html; return e; };
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const isDark = () => { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fmtSnap = (iso) => { const d = new Date(iso + ":00"); return d.toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric" }) + ", " + iso.slice(11); };
  const pad2 = (n) => String(n).padStart(2, "0");
  $("#snapAt").textContent = fmtSnap(SNAP.at);
  $("#openPoints").innerHTML = D.OPEN_POINTS.map((a) => "<li>" + a + "</li>").join("");
  (function () { const h = +new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Dublin" }).format(new Date()); const on = h >= D.DOSE_FROM && h < D.DOSE_TO;
    $("#doseChip").innerHTML = '<i style="background:' + (on ? "var(--co2)" : "var(--ink-3)") + '"></i>Dosing window ' + (on ? "open" : "closed") + " now · 06:00–20:00 at 700 ppm"; })();

  /* ───────────── What can be taken apart ───────────── */
  function lcdLines(n) { const L = SNAP.latest[n]; if (!L) return null; const v = SNAP.recent[n], last48 = v.slice(-48), avg = last48.reduce((a, b) => a + b, 0) / last48.length; const d = new Date(SNAP.at + ":00");
    return ["CO2 ppm = " + L.co2.toFixed(2), "24h avg= " + avg.toFixed(2), "temp = " + L.t.toFixed(2) + "  rh " + L.rh, d.getFullYear() + "/" + d.getDate() + "/" + (d.getMonth() + 1) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":00"]; }
  function specFor(kind, n) {
    if (kind === "controller") { const lg = n === D.LOGGER_PLOT || D.KIT[n] === "logger"; return { part: "controller", plot: n, toggle: "lidOpen", toggleLabel: "Open the lid", title: (n === D.LOGGER_PLOT ? "Open-plot logger" : (lg ? "Environmental logger " : "CO₂ controller ") + (D.UNIT[n] || "")), opts: { kind: lg ? "logger" : "ctrl", lcd: D.LCD[n] || "blue", readout: lcdLines(n) || undefined, lidOpen: 1 } }; }
    if (kind === "pi") return { part: "pi", plot: 12, toggle: "lidOpen", toggleLabel: "Open the lid", title: "Raspberry Pi bus master", opts: { lidOpen: 1 } };
    if (kind === "blower") return { part: "blower", plot: n, toggle: "lidOff", toggleLabel: "Lift the lid", title: "Blower box" + (n ? ", plot " + n : ""), opts: { co2: n ? D.TYPE[n] === "co2" : true, lidOff: 1 } };
    if (kind === "hive") return { part: "hive", plot: n, title: "Hive (sensor shield)" + (n ? ", plot " + n : ""), opts: { mode: "hang", cord: 0.28 } };
    if (kind === "manifold") return { part: "manifold", title: "CO₂ manifold", opts: {} };
    if (kind === "chamber") return { part: "chamber", plot: n, toggle: "doorOpen", toggleLabel: "Open the door", title: "Chamber" + (n ? ", plot " + n : ""), opts: { doorOpen: 0.9 } };
    if (kind === "tankstore") return { part: "tankstore", title: "CO₂ tank store", opts: {} };
    if (kind === "soilloggers") return { part: "soilloggers", plot: n, title: "Soil loggers", opts: {} };
    if (kind === "duct") return { part: "duct", plot: n, title: "Drilled pipe", opts: {} };
    if (kind === "shed") return { part: "shed", toggle: "doorOpen", toggleLabel: "Open the door", title: "Tool shed", opts: { doorOpen: 1 } };
    if (kind === "cabin") return { part: "cabin", title: "Site cabin", opts: {} };
    return null;
  }
  function equipmentFor(n) { const t = D.TYPE[n], out = [];
    if (t === "co2" || n === 6) out.push(["controller", n === 6 ? "Logger" : "Controller"]);
    if (n === 12) out.push(["pi", "Raspberry Pi"]);
    if (n === D.LOGGER_PLOT) out.push(["controller", "Logger"], ["hive", "Hive"]);
    if (t === "co2" || t === "ctl") out.push(["blower", "Blower box"]);
    if (D.HIVE[n] || n === 6) out.push(["hive", "Hive"]);
    if (t === "co2" || t === "ctl") out.push(["chamber", "Chamber"]);
    if (t !== "out") out.push(["soilloggers", "Soil loggers"]);
    return out; }

  /* ───────────── Panel: plot sheets and charts ───────────── */
  let selected = null, view = null;   // view is set once the 3D is up
  const tbody = $("#sched tbody");
  for (let n = 1; n <= 15; n++) { const t = D.TYPE[n], L = SNAP.latest[n];
    const tr = el("tr", { "data-n": n, tabindex: "0" }, '<td class="n">' + n + '</td><td><span class="dot ' + t + '"></span>' + D.TYPE_SHORT[t] + '</td><td>' + (D.UNIT[n] || '<span class="muted">none</span>') + '</td><td class="n">' + (L ? L.co2 : '<span class="muted">·</span>') + '</td>');
    tr.addEventListener("click", () => select(n, true)); tr.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(n, true); } }); tbody.appendChild(tr); }
  function timeAt(i) { const d = new Date(SNAP.start + ":00"); d.setMinutes(d.getMinutes() + i * SNAP.stepMin); return d; }
  const AX = 'font-size="9.5" fill="var(--ink-2)" font-family="var(--font-mono)"';
  function chartRecent(n) { const v = SNAP.recent[n], Wd = 372, Ht = 132, L = 34, R = 6, Tp = 6, B = 18, lo = 400, hi = 800;
    const x = (i) => L + (Wd - L - R) * i / (v.length - 1), y = (c) => Tp + (Ht - Tp - B) * (1 - (c - lo) / (hi - lo));
    let s = '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="CO2 over the last 48 hours for plot ' + n + '">', a = null;
    for (let i = 0; i <= v.length; i++) { const on = i < v.length && timeAt(i).getHours() >= D.DOSE_FROM && timeAt(i).getHours() < D.DOSE_TO; if (on && a === null) a = i; if (!on && a !== null) { s += '<rect x="' + x(a) + '" y="' + Tp + '" width="' + (x(i - 1) - x(a)) + '" height="' + (Ht - Tp - B) + '" fill="var(--co2)" opacity="0.09"/>'; a = null; } }
    for (const g of [400, 500, 600, 700, 800]) s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="var(--grid)"/><text x="' + (L - 5) + '" y="' + (y(g) + 3.5) + '" text-anchor="end" ' + AX + '>' + g + '</text>';
    if (D.TYPE[n] === "co2") s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y(D.SETPOINT) + '" y2="' + y(D.SETPOINT) + '" stroke="var(--co2)" stroke-dasharray="4 3"/>';
    for (let i = 0; i < v.length; i++) { const d = timeAt(i); if (d.getMinutes() === 0 && d.getHours() % 12 === 0) s += '<text x="' + x(i) + '" y="' + (Ht - 5) + '" text-anchor="middle" ' + AX + '>' + d.getDate() + ' Nov ' + pad2(d.getHours()) + ':00</text>'; }
    s += '<polyline fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round" points="' + v.map((c, i) => x(i).toFixed(1) + "," + y(c).toFixed(1)).join(" ") + '"/><circle cx="' + x(v.length - 1) + '" cy="' + y(v[v.length - 1]) + '" r="3" fill="var(--ink)"/></svg>'; return s; }
  function chartWeekly(n) { const v = SNAP.weekly[n], Wd = 372, Ht = 112, L = 34, R = 6, Tp = 6, B = 18, lo = 400, hi = 900, day0 = Date.UTC(2026, 3, 27), wk = (md) => Math.round((Date.UTC(2026, +md.slice(0, 2) - 1, +md.slice(3)) - day0) / 6048e5), last = 28;
    const x = (w) => L + (Wd - L - R) * w / last, y = (c) => Tp + (Ht - Tp - B) * (1 - (c - lo) / (hi - lo));
    let s = '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="Weekly daytime mean CO2 since April for plot ' + n + '">';
    for (const g of [400, 500, 600, 700, 800, 900]) s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="var(--grid)"/><text x="' + (L - 5) + '" y="' + (y(g) + 3.5) + '" text-anchor="end" ' + AX + '>' + g + '</text>';
    if (D.TYPE[n] === "co2") s += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + y(D.SETPOINT) + '" y2="' + y(D.SETPOINT) + '" stroke="var(--co2)" stroke-dasharray="4 3"/>';
    [["May", 1], ["Jul", 9.4], ["Sep", 18.3], ["Nov", 27]].forEach((m) => { s += '<text x="' + x(m[1]) + '" y="' + (Ht - 5) + '" text-anchor="middle" ' + AX + '>' + m[0] + '</text>'; });
    s += '<polyline fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round" points="' + v.map((p) => x(wk(p[0])).toFixed(1) + "," + y(p[1]).toFixed(1)).join(" ") + '"/>';
    v.forEach((p) => { s += '<circle cx="' + x(wk(p[0])).toFixed(1) + '" cy="' + y(p[1]).toFixed(1) + '" r="1.8" fill="var(--ink)"/>'; }); return s + '</svg>'; }

  function detailHTML(n) {
    if (n == null) return '<div class="head"><h2>Whole site</h2></div>' +
      '<p>Fifteen 3 m × 3 m positions in three columns of five. Twelve are in the experiment: four chambers enriched to 700 ppm CO₂, four ambient control chambers and four open beds, each planted with 56 oak and birch seedlings. The other three hold older trees.</p>' +
      '<div class="pills"><span class="pill co2">7 · 9 · 11 · 13 enriched</span><span class="pill ctl">6 · 10 · 12 · 15 control</span><span class="pill open">1 · 3 · 8 · 14 open</span><span class="pill out">2 · 4 · 5 older trees</span></div>' +
      '<p class="small muted">Click a plot for its readings, or click a controller, the manifold, the Pi, a blower box, the tank store, the shed or the cabin to take it apart. Five units report over the RS-485 bus to the Raspberry Pi at plot 12; the open-plot logger beside plot 3 is not in the feed.</p>' +
      '<div class="btns"><button class="btn" data-insp="controller:7">Take a controller apart</button><button class="btn" data-insp="manifold">Manifold</button><button class="btn" data-insp="pi">Raspberry Pi</button><button class="btn" data-insp="tankstore">Tank store</button><button class="btn" data-insp="shed">Shed</button><button class="btn" data-insp="cabin">Cabin</button></div>' +
      '<p class="small muted">Or press Walk above the model to go round the site on foot.</p>';
    const t = D.TYPE[n], p = D.place(n), L = SNAP.latest[n], Sn = SNAP.season[n];
    let h = '<div class="head"><h2>Plot ' + n + '</h2><button class="linkbtn" id="back">Whole site</button></div>';
    h += '<div class="pills"><span class="pill ' + t + '">' + (t === "out" ? "Older trees, not in the study" : D.TYPE_LABEL[t]) + '</span>' + (D.UNIT[n] ? '<span class="pill mono">' + D.UNIT[n] + '</span>' : '') + '<span class="pill mono">row ' + p.row + ' · col ' + p.col + '</span></div>';
    const eq = equipmentFor(n); if (eq.length) h += '<div class="btns">' + eq.map((e) => '<button class="btn" data-insp="' + e[0] + ':' + n + '">' + e[1] + '</button>').join("") + '</div><p class="small muted">Each button opens that item in the take-apart view.</p>';
    if (L) {
      h += '<div class="tiles"><div class="tile"><b>' + L.co2 + '</b><span>CO₂ ppm</span></div><div class="tile"><b>' + L.t.toFixed(1) + '</b><span>°C</span></div><div class="tile"><b>' + L.rh + '</b><span>% RH</span></div><div class="tile"><b>' + (L.p == null ? "·" : L.p) + '</b><span>mbar</span></div></div>';
      h += '<p class="small muted">30-minute mean ending ' + fmtSnap(SNAP.at) + ', read from the telemetry database when this page was built.</p>';
      if (L.p == null) h += '<p class="warnline">The latest pressure value for this unit was 42,949,472 mbar, which is not a real reading, so it is left out here.</p>';
      h += '<div class="chart"><div class="cap"><span>CO₂, last 48 h (ppm)</span><span>' + (t === "co2" ? "dashed: 700 ppm setpoint · " : "") + 'shaded: 06:00–20:00</span></div>' + chartRecent(n) + '</div>';
      h += '<div class="chart"><div class="cap"><span>Weekly mean CO₂, 06:00–20:00 (ppm)</span><span>since ' + Sn.from + '</span></div>' + chartWeekly(n) + '</div>';
      h += '<dl class="kv"><dt>Record so far</dt><dd class="mono">' + Sn.n.toLocaleString("en-IE") + ' half-hours since ' + Sn.from + '</dd><dt>Mean 06:00–20:00</dt><dd class="mono">' + Sn.day + ' ppm</dd><dt>Mean overnight</dt><dd class="mono">' + Sn.night + ' ppm</dd>' + (Sn.duty ? '<dt>Mean valve duty</dt><dd class="mono">' + Sn.duty + ' (controller units, 06:00–20:00)</dd>' : '') + '</dl>';
    } else if (t !== "out") h += '<p class="small muted">No telemetry from this plot. ' + (n === D.LOGGER_PLOT ? "Its logger is not in the database feed." : "It carries no logging unit.") + '</p>';
    let items = [];
    if (t === "co2") { h += '<dl class="kv"><dt>Dosing</dt><dd>700 ppm setpoint, 06:00–20:00</dd><dt>Safety cutoff</dt><dd>1800 ppm in 2026 (950 ppm planned next season)</dd><dt>Bus position</dt><dd>' + (D.BUS_ORDER.indexOf(n) + 1) + ' of 6 from the far end</dd></dl>';
      items = ["Controller on a tray post " + (D.SIDE[n] === 1 ? "right" : "left") + " of the door; its valve pulses CO₂ into the blower duct", "Blower box round the corner on the side wall, feeding the drilled pipe inside", "Hive in subplot " + D.HIVE[n] + " at about 0.5 m, holding the CO₂ and climate sensors"]; }
    if (t === "ctl") { if (n === 6) items = ["Environmental logger on the tray post: the same electronics without a valve", "Hive at about 0.5 m", "Far end of the RS-485 bus"]; else if (n === 12) items = ["Raspberry Pi 5 on the tray post: polls the five units and forwards their readings", "No controller and no hive"]; else items = ["No controller and no hive"]; items.push("Blower box and drilled pipe, ambient air only"); }
    if (t === "open") { items = ["3 m × 3 m bed, no chamber"]; if (n === D.LOGGER_PLOT) items.push("Open-plot logger on a tray post at the north-east corner, with its hive on a stake at the bed edge"); }
    if (t === "out") h += '<p>This position is in the grid but not in the experiment. It holds older trees.</p>';
    if (t !== "out") items.push("56 seedlings in four subplots (1 far left, 2 far right, 3 near left, 4 near right), each with an orange tag", "A TMS-4 soil logger and a HOBO Pendant in the bed");
    if (items.length) h += '<h3>On this plot</h3><ul class="list">' + items.map((i) => "<li>" + i + "</li>").join("") + '</ul>';
    return h;
  }
  function renderDetail() { const d = $("#detail"); d.innerHTML = detailHTML(selected); const b = $("#back", d); if (b) b.addEventListener("click", () => select(null, true));
    d.querySelectorAll("[data-insp]").forEach((btn) => btn.addEventListener("click", () => { const a = btn.dataset.insp.split(":"); openInspect(specFor(a[0], a[1] ? +a[1] : undefined)); })); }
  function setHash(h) { try { history.replaceState(null, "", h); } catch (e) { /* the hash is a convenience */ } }
  function select(n, fly) { selected = n; for (const tr of tbody.children) tr.setAttribute("aria-current", String(+tr.dataset.n === n)); renderDetail(); if (mode === "site") setHash(n == null ? "#site" : "#plot-" + n); if (view) view.onSelect(n, fly); }

  /* ───────────── 3D ───────────── */
  const stage = $("#stage"), canvas = $("#c"), labelsEl = $("#labels"), tip = $("#tip");
  let mode = "site", inspect = null;   // inspect: {spec, root, comps, ...}
  function openInspect(spec) { if (!spec) return; if (!view) return; view.openInspect(spec); }

  function build() {
    const T = window.THREE, FF = window.FF, problems = [];
    const renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    function part(name, opts) { const d = FF.parts[name]; try { if (!d || !d.build) throw new Error("missing"); const g = d.build(opts || {}); if (!g || !g.isObject3D) throw new Error("returned nothing"); return g; } catch (e) { problems.push(name + ": " + e.message); const g = new T.Group(); FF.box(0.25, 0.25, 0.25, FF.mat("midGrey"), 0, 0.125, 0, g); return g; } }
    function variants(name, fallbackColor, h) { const d = FF.parts[name]; try { if (!d || !d.variants) throw new Error("missing"); const v = d.variants({}); if (!v || !v.length) throw new Error("no variants"); return v; } catch (e) { problems.push(name + ": " + e.message); const geo = new T.ConeGeometry(0.12, h, 6); geo.translate(0, h / 2, 0); return [{ geometry: FF.mergeGeos([{ geo: geo, color: fallbackColor }]), material: FF.stdMat("fallback-plant", { vertexColors: true }), height: h }]; } }

    /* ── Site scene ── */
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, 0.1, 900), controls = new T.OrbitControls(camera, canvas);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 1.2; controls.maxDistance = 190;
    const HOME = { pos: new T.Vector3(-13, 22, 33), tgt: new T.Vector3(1.5, 0, 2) }, PLAN = { pos: new T.Vector3(1.5, 60, 2.01), tgt: new T.Vector3(1.5, 0, 2) };
    camera.position.copy(HOME.pos); controls.target.copy(HOME.tgt);
    const rig = FF.lightRig(scene, renderer, { extent: 34, sunPos: [-34, 40, 30], mapSize: 4096, dark: isDark() });
    scene.fog = new T.Fog(0xdfe9ee, 120, 420);
    const env = window.FFENV ? FFENV.install(scene, camera, { sunPos: [-34, 40, 30], reduceMotion: reduceMotion }) : null;
    const G = { fixed: new T.Group(), co2: new T.Group(), bus: new T.Group(), plants: new T.Group(), ctx: new T.Group() };
    for (const k in G) scene.add(G[k]);
    const skinMeshes = [], animators = [], doors = {}, notes = [], tags = {}, plotHits = [], equipHits = [], selBoxes = {};
    const addNote = (text, x, y, z, approx) => { const e = el("div", { class: "note" + (approx ? " approx" : "") }, text); labelsEl.appendChild(e); notes.push({ el: e, v: new T.Vector3(x, y, z) }); };
    const keep = (g) => { g.traverse((m) => { if (m.isMesh && m.userData.skin) skinMeshes.push(m); }); if (g.userData.animate) animators.push(g.userData.animate); return g; };
    const DOOR_ROT = -Math.PI / 2;
    const toWorld = (n, lx, lz) => { const p = D.place(n); return [p.x - lz, p.z + lx]; };
    const quad = (q) => [[-0.85, -0.7], [0.85, -0.7], [-0.85, 0.7], [0.85, 0.7]][q - 1];
    const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    function equipHit(obj, spec, padv) { obj.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(obj); if (bb.isEmpty()) return; const sz = bb.getSize(new T.Vector3()).addScalar(padv === undefined ? 0.08 : padv), c = bb.getCenter(new T.Vector3());
      const m = new T.Mesh(new T.BoxGeometry(sz.x, sz.y, sz.z), hitMat); m.position.copy(c); m.userData.spec = spec; scene.add(m); equipHits.push(m); }

    const lawn = part("lawn", { size: 320, mown: { x0: -13.5, x1: 10.8, z0: -17.5, z1: 22 } }); G.ctx.add(lawn); keep(lawn);

    /* plots */
    const plantSpots = [];   // {x, z, birch, tall, r1, r2, r3}
    for (let n = 1; n <= 15; n++) {
      const t = D.TYPE[n], p = D.place(n), isCh = t === "co2" || t === "ctl", g = new T.Group(); g.position.set(p.x, 0, p.z); if (isCh) g.rotation.y = DOOR_ROT; G.fixed.add(g);
      if (t === "out") {
        g.add(keep(part("stand", { plot: n, seed: n })));
        if (n === 2 || n === 4) { const tp = part("traypost", { lod: "site", brackets: false }); tp.position.set(hw + 0.3, 0, -hw + 0.5); tp.rotation.y = Math.PI / 2; g.add(tp); }
      } else {
        g.add(keep(part("bed", { kind: isCh ? "chamber" : "open", edging: n === 8 ? "timber" : "strip", seed: n })));
        const r = FF.rng(n * 131), bedOpts = { kind: isCh ? "chamber" : "open", seed: n }, hAt = (FF.parts.bed && FF.parts.bed.heightAt) ? (x, z) => FF.parts.bed.heightAt(bedOpts, x, z) : () => 0.05;
        for (let q = 1; q <= 4; q++) { const c = quad(q); let k = 0; for (let row = 0; row < 5; row++) for (let j = 0; j < 3; j++) { if (++k > 14) break;
          const lx = c[0] + (j - 1) * 0.3 + (r() - 0.5) * 0.08, lz = c[1] + (row - 2) * 0.25 + (r() - 0.5) * 0.08, birch = r() < (lx > 0 ? 0.82 : 0.18);
          plantSpots.push({ x: isCh ? p.x - lz : p.x + lx, z: isCh ? p.z + lx : p.z + lz, y: hAt(lx, lz), birch: birch, tall: isCh, a: r(), b: r(), c: r() }); } }
        const sl = keep(part("soilloggers", { lod: "site" })); sl.position.set(0.55, 0, 0.95); g.add(sl);
        if (isCh) {
          const s = D.SIDE[n], ch = keep(part("chamber", { lod: "site", doorOpen: n === 7 ? 0.85 : 0.1 })); g.add(ch); doors[n] = ch.getObjectByName("door") || null;
          const du = part("duct", {}); if (s === 1) du.scale.x = -1; g.add(du);
          const bl = keep(part("blower", { lod: "site", co2: t === "co2" })); bl.position.set(s * (hw + 0.45), 0, 1.38 - 0.45); if (s === 1) bl.scale.x = -1; g.add(bl);
          const tp = part("traypost", { lod: "site", brackets: true }); tp.position.set(s * (hw - 0.45), 0, hw + 0.3); g.add(tp);
          const kit = D.KIT[n]; let enc = null;
          if (kit === "ctrl" || kit === "logger") enc = keep(part("controller", { lod: "site", kind: kit, lcd: D.LCD[n] || "blue", readout: lcdLines(n) || undefined }));
          if (kit === "pi") enc = keep(part("pi", { lod: "site" }));
          if (enc) { if (tp.userData.mount) tp.userData.mount.add(enc); else { enc.position.set(0, 0.98, 0.03); tp.add(enc); } }
          let hv = null; if (D.HIVE[n] || n === 6) { hv = keep(part("hive", { lod: "site", mode: "hang", cord: 1.72 })); const q = D.HIVE[n] ? quad(D.HIVE[n]) : [0, 0]; hv.position.set(q[0] * 0.62, 0.42, q[1] * 0.72); g.add(hv); }
          scene.updateMatrixWorld(true);
          if (enc) equipHit(enc, specFor(kit === "pi" ? "pi" : "controller", n)); equipHit(bl, specFor("blower", n), 0.04); if (hv) equipHit(hv, specFor("hive", n), 0.16);
        } else if (n === D.LOGGER_PLOT) {
          const tp = part("traypost", { lod: "site", brackets: false }); tp.position.set(hw + 0.3, 0, -hw + 0.6); tp.rotation.y = Math.PI / 2; g.add(tp);
          const enc = keep(part("controller", { lod: "site", kind: "logger", lcd: "green" })); if (tp.userData.mount) tp.userData.mount.add(enc); else { enc.position.set(0, 0.98, 0.03); tp.add(enc); }
          const hv = keep(part("hive", { lod: "site", mode: "stake", stakeHeight: 0.3 })); hv.position.set(hw - 0.2, 0, -hw + 0.6); g.add(hv);
          scene.updateMatrixWorld(true); equipHit(enc, specFor("controller", n)); equipHit(hv, specFor("hive", n), 0.12);
        }
      }
      const hgt = t === "open" ? 1.2 : (t === "out" ? 3.0 : 2.5);
      const hit = new T.Mesh(new T.BoxGeometry(D.W + 0.2, hgt, D.W + 0.2), hitMat); hit.position.set(p.x, hgt / 2, p.z); hit.userData.n = n; scene.add(hit); plotHits.push(hit);
      const sb = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(D.W + 1.0, hgt + 0.3, D.W + 1.0)), new T.LineBasicMaterial({ color: 0x1b292c })); sb.position.set(p.x, (hgt + 0.3) / 2, p.z); sb.visible = false; scene.add(sb); selBoxes[n] = sb;
      const tag = el("button", { class: "tag " + t, "aria-label": "Plot " + n + ", " + D.TYPE_LABEL[t] }, n + (D.TYPE_LETTER[t] ? "<small>" + D.TYPE_LETTER[t] + "</small>" : "")); tag.addEventListener("click", () => select(n, true)); labelsEl.appendChild(tag);
      tags[n] = { el: tag, v: new T.Vector3(p.x, hgt + 0.5, p.z) };
    }

    /* seedlings: 672 instances drawn from the oak and birch variants */
    (function () { const oak = variants("oak", 0x4f7f3c, 0.45), birch = variants("birch", 0x5f9a48, 1.2);
      const tallB = birch.filter((v) => v.kind === "tall" || (!v.kind && v.height >= 0.9)), bushB = birch.filter((v) => v.kind === "bushy" || (!v.kind && v.height < 1.05));
      const lists = new Map(), put = (v, m) => { if (!lists.has(v)) lists.set(v, []); lists.get(v).push(m); }, d = new T.Object3D();
      for (const sp of plantSpots) { let pool = sp.birch ? (sp.tall ? tallB : bushB) : oak; if (!pool.length) pool = sp.birch ? birch : oak; const v = pool[Math.floor(sp.a * pool.length) % pool.length];
        d.position.set(sp.x, sp.y || 0, sp.z); d.rotation.set(0, sp.b * Math.PI * 2, 0); const s = Math.min(0.88 + sp.c * 0.26, sp.birch && sp.tall && v.height > 1.6 ? 1.04 : 9); d.scale.set(s, s, s); d.updateMatrix(); put(v, d.matrix.clone()); }
      lists.forEach((ms, v) => { const im = new T.InstancedMesh(v.geometry, v.material, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; G.plants.add(im); });
    })();

    /* CO2: tank store, fence pipe, trench, manifold, hoses */
    const MAN = S.manifold, man = keep(part("manifold", { lod: "site" })); man.position.set(MAN[0], 0, MAN[1]); man.rotation.y = DOOR_ROT; G.fixed.add(man);
    const store = keep(part("tankstore", { lod: "site" })); store.position.set(S.store[0], 0, S.store[1]); store.rotation.y = S.storeRot; G.fixed.add(store);
    const fence = part("railfence", { length: S.fence.z1 - S.fence.z0, pipe: true, sagAt: [0.62] }); fence.position.set(S.fence.x, 0, S.fence.z0); G.fixed.add(fence);
    man.updateMatrixWorld(true);
    const postAt = (n) => toWorld(n, D.SIDE[n] * (hw - 0.45), hw + 0.3), w3 = (q) => { const v3 = man.localToWorld(new T.Vector3(q[0], q[1], q[2])); return [v3.x, v3.z]; };
    const fb = man.userData.feedBase ? w3(man.userData.feedBase) : [MAN[0] - 0.45, MAN[1]], MW = [fb[0] - 0.35, fb[1]];
    const HE = {}; (man.userData.hoseEnds || []).forEach((h) => { HE[h.unit] = w3(h.pos); });
    const BRANCH = { 7: [MW, [-0.4, MW[1] + 0.5], [-2.0, 4.1], postAt(7)], 9: [MW, [-1.2, MW[1] - 0.2], [-2.1, 1.2], [-2.1, -4.2], postAt(9)], 13: [[MAN[0] - 0.2, MAN[1] - 0.6], [MAN[0] + 0.5, 1.9], [3.7, 1.5], [3.9, -0.4], postAt(13)], 11: [[MAN[0] - 0.2, MAN[1] + 0.6], [MAN[0] + 0.6, 4.2], [3.5, 5.2], [3.6, 10.4], postAt(11)] };
    const OUTLET = { 9: 1, 13: 2, 11: 5, 7: 6 };
    for (const n in BRANCH) { const e = HE[OUTLET[n]]; if (e) BRANCH[n][0] = e; }
    for (const n in BRANCH) FF.shadow(FF.tube(BRANCH[n].map((p) => [p[0], 0.03, p[1]]), 0.02, FF.mat("whitePlastic"), G.fixed, { tension: 0.5, radial: 6 }));
    const MAIN = S.main.concat([[MW[0], MW[1]], fb]);
    G.fixed.add(part("trenchline", { points: MAIN.slice(4), width: 0.16, kind: "gravel" }));
    scene.updateMatrixWorld(true); equipHit(man, specFor("manifold")); equipHit(store, specFor("tankstore"));
    addNote("CO₂ manifold", MAN[0], 2.0, MAN[1], false); addNote("CO₂ tank store", S.store[0], 3.6, S.store[1], true);

    /* RS-485 bus: 6 → 7 → 9 → 13 → 11 → 12 */
    const pp = postAt;
    const BUS = [pp(6), [-2.5, pp(6)[1]], [-2.5, pp(7)[1]], pp(7), [-2.5, pp(7)[1]], [-2.5, pp(9)[1]], pp(9), [-2.5, pp(9)[1]], [-2.5, -3.4], [2.9, -3.4], [2.9, pp(13)[1]], pp(13), [2.9, pp(13)[1]], [2.9, pp(11)[1]], pp(11), [2.6, pp(11)[1]], [2.6, pp(12)[1]], pp(12)];
    G.fixed.add(part("trenchline", { points: [[-2.5, pp(6)[1]], [-2.5, -3.4], [2.9, -3.4]], width: 0.13, kind: "gravel" })); G.fixed.add(part("trenchline", { points: [[2.9, -3.4], [2.9, pp(11)[1]]], width: 0.13, kind: "gravel" }));
    const pathLen = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
    addNote("Raspberry Pi", pp(12)[0] - 0.2, 1.75, pp(12)[1], false); addNote("Open-plot logger", D.place(3).x + hw + 0.3, 1.7, D.place(3).z - hw + 0.6, false);

    /* flow overlays: glowing lines just above the ground, with pulses moving along them */
    const ovCo2 = FF.stdMat("ov-co2", { color: 0xe2761b, emissive: 0xe2761b, emissiveIntensity: 1.1, roughness: 0.6 }), ovBus = FF.stdMat("ov-bus", { color: 0x3f8fd8, emissive: 0x3f8fd8, emissiveIntensity: 1.1, roughness: 0.6 });
    const lift = (pts, y) => pts.map((p) => [p[0], y, p[1]]);
    const mainPath = [[S.store[0] - 0.8, S.store[1] - 1.3]].concat(MAIN);
    FF.tube(lift(mainPath, 0.1), 0.028, ovCo2, G.co2, { curve: false, radial: 5, seg: 80 });
    for (const n in BRANCH) FF.tube(lift(BRANCH[n], 0.1), 0.02, ovCo2, G.co2, { tension: 0.5, radial: 5 });
    FF.tube(lift(BUS, 0.14), 0.022, ovBus, G.bus, { curve: false, radial: 5, seg: 120 });
    function along(pts, f) { const total = pathLen(pts); let d = f * total; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l || i === pts.length - 2) { const k = l ? Math.min(d / l, 1) : 0; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } d -= l; } return pts[pts.length - 1]; }
    const pulses = [];
    if (!reduceMotion) { const revBus = BUS.slice().reverse();
      for (let k = 0; k < 3; k++) { const m = FF.sphere(0.07, ovBus, 0, 0, 0, G.bus, 8); pulses.push({ m: m, pts: revBus, off: k / 3, speed: 0.07, y: 0.16 }); }
      for (let k = 0; k < 5; k++) { const m = FF.sphere(0.08, ovCo2, 0, 0, 0, G.co2, 8); pulses.push({ m: m, pts: mainPath, off: k / 5, speed: 0.035, y: 0.12 }); }
      for (const n in BRANCH) { const m = FF.sphere(0.06, ovCo2, 0, 0, 0, G.co2, 8); pulses.push({ m: m, pts: BRANCH[n], off: (+n) / 14, speed: 0.2, y: 0.12 }); } }

    /* surroundings */
    const put = (g, x, z, ry) => { g.position.set(x, 0, z); if (ry) g.rotation.y = ry; G.ctx.add(g); return keep(g); };
    put(part("hedge", { length: S.hedge.length, height: 2.6, width: 1.4, seed: 3 }), S.hedge.x, S.hedge.z);
    put(part("gravel", { rect: { x0: S.track.x - 1.3, x1: S.track.x + 1.3, z0: S.track.z0, z1: S.track.z1 } }), 0, 0); put(part("gravel", { rect: { x0: -13, x1: 3, z0: 46, z1: 55 } }), 0, 0);
    const shedG = put(part("shed", {}), S.shed[0], S.shed[1]), cabinG = put(part("cabin", {}), S.cabin[0], S.cabin[1]);
    scene.updateMatrixWorld(true); equipHit(shedG, specFor("shed"), 0.05); equipHit(cabinG, specFor("cabin"), 0.05);
    put(part("mainsboard", {}), S.mainsboard[0], S.mainsboard[1], Math.PI / 2); put(part("kiosk", {}), S.kiosk[0], S.kiosk[1]);
    put(part("solararray", { bays: 8 }), S.solar.x, S.solar.z0 + 8); put(part("polytunnel", { length: 13 }), S.polytunnel[0], S.polytunnel[1]);
    put(part("treeline", { length: S.treeline.length, seed: 5 }), S.treeline.x, S.treeline.z); put(part("dockstrip", { length: S.dock.length }), S.dock.x, S.dock.z);
    addNote("Mains board", S.mainsboard[0], 2.9, S.mainsboard[1], true); addNote("Shed", S.shed[0], 3.0, S.shed[1], true); addNote("Cabin", S.cabin[0], 3.3, S.cabin[1], true); addNote("Solar array", S.solar.x, 3.1, S.solar.z0 + 8, true); addNote("Track in", S.track.x, 0.7, 38, true); addNote("Plan north ↑", 12.5, 0.6, -16, false);
    FF.shadow(G.fixed); G.ctx.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
    const busLen = pathLen(BUS);

    /* ── First-person walk ── */
    const WALLS = [];   // [ax, az, bx, bz] segments the walker cannot cross
    const seg = (a, b) => WALLS.push([a[0], a[1], b[0], b[1]]);
    function rect(cx, cz, w, d, rot) { const c = Math.cos(rot || 0), s = Math.sin(rot || 0), pt = (x, z) => [cx + x * c + z * s, cz - x * s + z * c], h = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map((q) => pt(q[0], q[1])); for (let i = 0; i < 4; i++) seg(h[i], h[(i + 1) % 4]); }
    for (let n = 1; n <= 15; n++) { const t = D.TYPE[n], p = D.place(n);
      if (t === "out") rect(p.x, p.z, 3.3, 3.3);
      if (t === "co2" || t === "ctl") { const L = (lx, lz) => toWorld(n, lx, lz), s = D.SIDE[n];
        seg(L(-1.5, -1.5), L(1.5, -1.5)); seg(L(1.5, -1.5), L(1.5, 1.5)); seg(L(-1.5, -1.5), L(-1.5, 1.5));
        if (n === 7) { seg(L(-1.5, 1.5), L(-0.45, 1.5)); seg(L(0.47, 1.5), L(1.5, 1.5)); } else seg(L(-1.5, 1.5), L(1.5, 1.5));
        const bc = L(s * 1.95, 0.93); rect(bc[0], bc[1], 0.94, 0.74); const tc = L(s * 1.05, 1.8); rect(tc[0], tc[1], 0.32, 0.32); } }
    rect(MAN[0], MAN[1], 0.5, 1.3); rect(S.shed[0], S.shed[1], 2.5, 3.3); rect(S.cabin[0], S.cabin[1], 4.1, 3.5); rect(S.store[0], S.store[1], 3.3, 2.5, S.storeRot); rect(S.mainsboard[0], S.mainsboard[1], 0.3, 1.25);
    seg([S.fence.x, S.fence.z0], [S.fence.x, S.fence.z1]);
    const walk = { on: false, x: -10, z: 3.1, yaw: -Math.PI / 2, pitch: -0.05, eye: 1.65, keys: {}, guided: null, bob: 0 };
    function collide(x, z) { const R = 0.28;
      for (let it = 0; it < 3; it++) for (const w of WALLS) { const dx = w[2] - w[0], dz = w[3] - w[1], L2 = dx * dx + dz * dz; let k = L2 ? ((x - w[0]) * dx + (z - w[1]) * dz) / L2 : 0; k = Math.max(0, Math.min(1, k));
        const px = w[0] + dx * k, pz = w[1] + dz * k, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez); if (d < R && d > 1e-6) { x = px + ex / d * R; z = pz + ez / d * R; } }
      return [Math.max(-15.2, Math.min(34, x)), Math.max(-21, Math.min(60, z))]; }
    const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    function aimAt(look, k) { const dx = look[0] - walk.x, dz = look[2] - walk.z, hd = Math.hypot(dx, dz) || 1; walk.yaw += wrap(Math.atan2(-dx, -dz) - walk.yaw) * k; walk.pitch += (Math.atan2(look[1] - walk.eye, hd) - walk.pitch) * k; }
    const walkCap = $("#walkCap"), walkIntro = walkCap.innerHTML, wGuide = $("#wGuide");
    function sayStop(st) { walkCap.innerHTML = "<b>" + st.title + "</b>" + st.text + (st.inspect ? ' <button class="linkbtn" id="walkInsp">Take it apart</button>' : "");
      const b = $("#walkInsp"); if (b) b.addEventListener("click", () => { pauseGuide(); openInspectImpl(specFor(st.inspect[0], st.inspect[1])); }); }
    function startGuide() { walk.guided = { i: 0, wait: 0 }; const st = D.WALK[0]; walk.x = st.p[0]; walk.z = st.p[1]; wGuide.textContent = "❚❚ Pause"; wGuide.setAttribute("aria-pressed", "true"); }
    function pauseGuide() { if (!walk.guided) return; walk.guided.paused = true; wGuide.textContent = "▶ Resume"; wGuide.setAttribute("aria-pressed", "false"); }
    function stopGuide() { walk.guided = null; wGuide.textContent = "▶ Guided walk"; wGuide.setAttribute("aria-pressed", "false"); }
    function guideStep(dt) { const g = walk.guided; if (g.paused) return; const st = D.WALK[g.i]; if (!st) { stopGuide(); return; }
      if (g.wait > 0) { aimAt(st.look, Math.min(1, dt * 2.2)); g.wait -= dt; if (g.wait <= 0) g.i++; return; }
      const dx = st.p[0] - walk.x, dz = st.p[1] - walk.z, d = Math.hypot(dx, dz);
      if (d < 0.04) { walk.x = st.p[0]; walk.z = st.p[1]; if (st.title) { sayStop(st); g.wait = (st.wait || 4) + 0.8; } else g.i++; return; }
      const sp = Math.min(d, 1.35 * dt); walk.x += dx / d * sp; walk.z += dz / d * sp; walk.bob += sp;
      walk.yaw += wrap(Math.atan2(-dx, -dz) - walk.yaw) * Math.min(1, dt * 3); walk.pitch += (-0.06 - walk.pitch) * Math.min(1, dt * 3); }
    function walkStep(dt) { dt = Math.min(dt, 0.1);
      if (walk.guided && !walk.guided.paused) guideStep(dt);
      else { const k = walk.keys, f = (k.f ? 1 : 0) - (k.b ? 1 : 0), s = (k.r ? 1 : 0) - (k.l ? 1 : 0); walk.yaw += ((k.tl ? 1 : 0) - (k.tr ? 1 : 0)) * 1.7 * dt;
        if (f || s) { const sp = (k.fast ? 3.6 : 1.5) * dt, sn = Math.sin(walk.yaw), cs = Math.cos(walk.yaw), l = Math.hypot(f, s);
          const q = collide(walk.x + (-sn * f + cs * s) / l * sp, walk.z + (-cs * f - sn * s) / l * sp); walk.bob += Math.hypot(q[0] - walk.x, q[1] - walk.z); walk.x = q[0]; walk.z = q[1]; } }
      walk.pitch = Math.max(-1.2, Math.min(1.2, walk.pitch));
      camera.position.set(walk.x, walk.eye + (reduceMotion ? 0 : Math.sin(walk.bob * 5.2) * 0.018), walk.z); camera.rotation.set(walk.pitch, walk.yaw, 0, "YXZ"); }
    function setWalk(on) { if (on === walk.on) return; walk.on = on; fly = null; setTour(-1); $("#vWalk").setAttribute("aria-pressed", String(on)); $("#vIso").setAttribute("aria-pressed", String(!on)); $("#vPlan").setAttribute("aria-pressed", "false");
      $("#hudWalk").hidden = !on; $("#hudTour").hidden = on; $("#crosshair").hidden = !on; controls.enabled = !on; walk.keys = {};
      if (on) { camera.fov = 62; camera.near = 0.05; walk.x = -10; walk.z = 3.1; walk.yaw = -Math.PI / 2; walk.pitch = -0.05; stopGuide(); walkCap.innerHTML = walkIntro; setHash("#walk"); }
      else { stopGuide(); camera.fov = 36; camera.near = 0.1; const fwd = new T.Vector3(0, 0, -1).applyEuler(camera.rotation); controls.target.copy(camera.position).addScaledVector(fwd, 6); controls.update(); goTo(HOME.pos, HOME.tgt, 1100); setHash(selected == null ? "#site" : "#plot-" + selected); }
      camera.updateProjectionMatrix(); }
    $("#vWalk").addEventListener("click", () => setWalk(!walk.on)); $("#wExit").addEventListener("click", () => setWalk(false));
    wGuide.addEventListener("click", () => { if (!walk.guided) startGuide(); else if (walk.guided.paused) { walk.guided.paused = false; wGuide.textContent = "❚❚ Pause"; wGuide.setAttribute("aria-pressed", "true"); } else pauseGuide(); });
    const KEYMAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", KeyD: "r", ArrowLeft: "tl", ArrowRight: "tr", KeyQ: "tl", KeyE: "tr", ShiftLeft: "fast", ShiftRight: "fast" };
    addEventListener("keydown", (e) => { if (!walk.on || mode !== "site" || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return; const k = KEYMAP[e.code]; if (!k) { if (e.code === "Escape") setWalk(false); return; } e.preventDefault(); walk.keys[k] = true; if (k !== "fast" && walk.guided && !walk.guided.paused) pauseGuide(); });
    addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) walk.keys[k] = false; });
    addEventListener("blur", () => { walk.keys = {}; });
    document.querySelectorAll("#hudWalk .pad button").forEach((b) => { const k = b.dataset.k, on = (v) => (e) => { e.preventDefault(); walk.keys[k] = v; b.dataset.on = String(v); if (v && walk.guided && !walk.guided.paused) pauseGuide(); };
      b.addEventListener("pointerdown", on(true)); b.addEventListener("pointerup", on(false)); b.addEventListener("pointerleave", on(false)); b.addEventListener("pointercancel", on(false)); b.addEventListener("contextmenu", (e) => e.preventDefault()); });
    let look = null;
    canvas.addEventListener("pointerdown", (e) => { if (walk.on && mode === "site") { look = [e.clientX, e.clientY]; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* not needed */ } } });
    canvas.addEventListener("pointermove", (e) => { if (!look || !walk.on) return; const k = e.pointerType === "touch" ? 0.006 : 0.0042; walk.yaw += (e.clientX - look[0]) * k; walk.pitch += (e.clientY - look[1]) * k; look = [e.clientX, e.clientY]; });
    const endLook = () => { look = null; }; canvas.addEventListener("pointerup", endLook); canvas.addEventListener("pointercancel", endLook);

    /* theme */
    function applyTheme() { const d = isDark(); const sky = new T.Color(css("--sky")); renderer.setClearColor(sky, 1); scene.fog.color.copy(sky); if (env) env.theme(d, sky); rig.hemi.intensity = d ? 0.16 : 0.32; rig.sun.intensity = d ? 0.75 : 1.55; if (insp.rig) { insp.rig.hemi.intensity = d ? 0.2 : 0.36; insp.rig.sun.intensity = d ? 0.9 : 1.5; }
      const ink = new T.Color(css("--ink")); for (const k in selBoxes) selBoxes[k].material.color.copy(ink); if (sys) sys.applyTheme(); }

    /* layers */
    const layerOn = { skins: true, co2: true, bus: true, plants: true, notes: true };
    document.querySelectorAll(".layer").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.layer; layerOn[k] = !layerOn[k]; b.setAttribute("aria-pressed", String(layerOn[k])); if (k === "skins") skinMeshes.forEach((m) => { m.visible = layerOn.skins; }); else if (G[k]) G[k].visible = layerOn[k]; }));

    /* camera moves */
    let fly = null;
    function goTo(pos, tgt, ms) { if (reduceMotion) { camera.position.copy(pos); controls.target.copy(tgt); return; } fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: tgt.clone(), s: performance.now(), ms: ms || 900 }; }
    const setView = (plan) => { $("#vIso").setAttribute("aria-pressed", String(!plan)); $("#vPlan").setAttribute("aria-pressed", String(plan)); goTo(plan ? PLAN.pos : HOME.pos, plan ? PLAN.tgt : HOME.tgt); };
    $("#vIso").addEventListener("click", () => { setWalk(false); setTour(-1); setView(false); }); $("#vPlan").addEventListener("click", () => { setWalk(false); setTour(-1); setView(true); });
    function onSelect(n, doFly) { for (const k in selBoxes) selBoxes[k].visible = +k === n; for (const k in tags) tags[k].el.setAttribute("aria-current", String(+k === n)); if (!doFly || mode !== "site" || walk.on) return; setTour(-1); if (n == null) { setView(false); return; } const p = D.place(n); goTo(new T.Vector3(p.x - 9.5, 4.6, p.z + 5.5), new T.Vector3(p.x, 1, p.z)); }

    /* tour */
    let tourAt = -1; const tourBtns = $("#tourBtns"), tourCap = $("#tourCap"), tourIntro = tourCap.innerHTML;
    D.TOUR.forEach((st, i) => { const b = el("button", { "aria-label": "Stop " + (i + 1) + ": " + st.title, "aria-current": "false" }, String(i + 1)); b.addEventListener("click", () => setTour(i, true)); tourBtns.appendChild(b); });
    window.FFUI = { setTour: (i) => setTour(i) };
    function setTour(i, flyTo) { tourAt = i; [...tourBtns.children].forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
      if (i < 0) { tourCap.innerHTML = tourIntro; return; } const st = D.TOUR[i];
      tourCap.innerHTML = "<b>" + (i + 1) + " · " + st.title + "</b>" + st.text + (st.inspect ? ' <button class="linkbtn" id="tourInsp">Take it apart</button>' : "");
      const tb = $("#tourInsp"); if (tb) tb.addEventListener("click", () => openInspect(specFor(st.inspect, st.inspect === "pi" ? 12 : (st.inspect === "manifold" || st.inspect === "tankstore" ? undefined : 7))));
      if (flyTo && walk.on) setWalk(false);
      if (flyTo) { $("#vIso").setAttribute("aria-pressed", "false"); $("#vPlan").setAttribute("aria-pressed", "false"); goTo(new T.Vector3().fromArray(st.pos), new T.Vector3().fromArray(st.tgt), 1300); } }

    /* ── Take-apart scene ── */
    const insp = { scene: new T.Scene(), camera: new T.PerspectiveCamera(30, 1, 0.005, 200), root: new T.Group(), comps: [], explode: 0, step: 0, sel: null, spec: null, box: null, anim: null };
    insp.controls = new T.OrbitControls(insp.camera, canvas); insp.controls.enableDamping = true; insp.controls.dampingFactor = 0.08; insp.controls.enabled = false;
    insp.rig = FF.lightRig(insp.scene, renderer, { extent: 6, sunPos: [-5, 8, 6], mapSize: 2048, dark: isDark() });
    insp.scene.add(insp.root);
    const inspGround = new T.Mesh(new T.CircleGeometry(1, 64), FF.stdMat("insp-ground", { color: 0xcfd6cf, roughness: 1 })); inspGround.rotation.x = -Math.PI / 2; inspGround.receiveShadow = true; insp.scene.add(inspGround);
    function clearInspect() { while (insp.root.children.length) insp.root.remove(insp.root.children[0]); if (insp.box) { insp.scene.remove(insp.box); insp.box = null; } insp.comps = []; insp.sel = null; insp.anim = null; }
    function buildInspect(keepCamera) { const spec = insp.spec; clearInspect();
      const g = part(spec.part, Object.assign({ lod: "full" }, spec.opts)); FF.shadow(g); const holder = new T.Group(); holder.add(g); insp.root.add(holder); holder.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(holder), c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()); holder.position.set(-c.x, -bb.min.y, -c.z); holder.updateMatrixWorld(true);
      const R = Math.max(sz.x, sz.y, sz.z, 0.05); insp.R = R; inspGround.scale.setScalar(R * 2.6); inspGround.position.y = -0.002;
      const sc = insp.rig.sun.shadow.camera, ext = R * 1.8; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = R * 0.2; sc.far = R * 14; sc.updateProjectionMatrix(); insp.rig.sun.position.set(-R * 2.2, R * 3.4, R * 2.4); insp.rig.sun.shadow.bias = -0.0002; insp.rig.sun.shadow.normalBias = R * 0.004;
      insp.comps = (g.userData.components || []).map((cmp) => ({ c: cmp, base: cmp.node.position.clone() })); insp.anim = g.userData.animate || null;
      insp.steps = [...new Set(insp.comps.map((k) => k.c.step || 1))].sort((a, b) => a - b); if (!keepCamera) insp.step = insp.steps.length;
      if (!keepCamera) { const d = new T.Vector3(0.95, 0.55, 1.25).normalize(), dist = (R * 0.66) / Math.tan((30 * Math.PI / 180) / 2); insp.controls.target.set(0, sz.y * 0.48, 0); insp.camera.position.copy(insp.controls.target).addScaledVector(d, dist); insp.camera.near = R / 300; insp.camera.far = R * 80; insp.camera.updateProjectionMatrix(); insp.controls.minDistance = R * 0.15; insp.controls.maxDistance = R * 9; }
      applyExplode(); applyStep(); }
    function applyExplode() { for (const k of insp.comps) { const e = k.c.explode || [0, 0, 0]; k.c.node.position.set(k.base.x + e[0] * insp.explode, k.base.y + e[1] * insp.explode, k.base.z + e[2] * insp.explode); } updateSelBox(); }
    function applyStep() { const lim = insp.steps[insp.step - 1] === undefined ? Infinity : insp.steps[insp.step - 1]; for (const k of insp.comps) k.c.node.visible = (k.c.step || 1) <= lim; updateSelBox(); renderInspectPanel(); }
    function updateSelBox() { if (insp.box) { insp.scene.remove(insp.box); insp.box = null; } const k = insp.comps.find((q) => q.c.id === insp.sel); if (!k || !k.c.node.visible) return; insp.scene.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(k.c.node); if (bb.isEmpty()) return; bb.expandByScalar(insp.R * 0.006); insp.box = new T.Box3Helper(bb, new T.Color(css("--co2"))); insp.scene.add(insp.box); }
    function selectComp(id) { insp.sel = insp.sel === id ? null : id; updateSelBox(); renderInspectPanel(); if (insp.sel) { const li = $('#panelInspect li[data-id="' + insp.sel + '"]'); if (li && li.scrollIntoView) li.scrollIntoView({ block: "nearest" }); } }
    function toggleBtn(spec) { const on = spec.opts[spec.toggle] > 0.5, lab = on ? ({ "Open the lid": "Close the lid", "Lift the lid": "Put the lid back", "Open the door": "Close the door" })[spec.toggleLabel] || spec.toggleLabel : spec.toggleLabel;
      return '<div class="btns"><button class="btn" id="tgl" aria-pressed="' + on + '">' + lab + '</button></div>'; }
    function renderInspectPanel() { const pI = $("#panelInspect"), spec = insp.spec; if (!spec) return; const info = (FF.parts[spec.part] && FF.parts[spec.part].info) || {}, n = insp.comps.length, lim = insp.steps[insp.step - 1];
      let h = '<div class="sec"><div class="head"><h2>' + spec.title + '</h2><button class="linkbtn" id="inspBack">' + (inspFrom === "system" ? "Back to the chamber system" : "Back to the site") + '</button></div>' + (info.blurb ? "<p>" + info.blurb + "</p>" : "");
      if (spec.plot && SNAP.latest[spec.plot] && spec.part === "controller") h += '<p class="small muted">The display shows this unit\'s reading from ' + fmtSnap(SNAP.at) + '.</p>';
      h += '</div>';
      if (n) { h += '<div class="sec"><h3>Take it apart</h3>' +
          '<div class="ctl-row"><label for="exRange">Explode</label><input type="range" id="exRange" min="0" max="100" value="' + Math.round(insp.explode * 100) + '"><span class="mono">' + Math.round(insp.explode * 100) + '%</span></div>' +
          '<div class="ctl-row"><span>Build-up</span><span class="btns"><button class="btn" id="stPrev"' + (insp.step <= 1 ? " disabled" : "") + '>− Remove</button><button class="btn" id="stNext"' + (insp.step >= insp.steps.length ? " disabled" : "") + '>+ Add</button><button class="btn" id="stAll">All</button></span><span class="mono">' + insp.step + ' / ' + insp.steps.length + '</span></div>' +
          (spec.toggle ? toggleBtn(spec) : '') + '</div>';
        h += '<div class="sec"><div class="head"><h3>Components</h3><span class="small muted">' + n + ' parts · click one to find it</span></div><ol class="parts">' +
          insp.comps.slice().sort((a, b) => (a.c.step || 1) - (b.c.step || 1)).map((k, i) => '<li data-id="' + k.c.id + '" tabindex="0" aria-current="' + (insp.sel === k.c.id) + '" data-off="' + ((k.c.step || 1) > lim) + '"><span class="k">' + pad2(i + 1) + '</span><span class="n">' + k.c.name + '</span><span class="d">' + (k.c.desc || "") + '</span></li>').join("") + '</ol></div>'; }
      else h += '<div class="sec"><p class="muted">This item has no separate components to take apart.</p>' + (spec.toggle ? toggleBtn(spec) : '') + '</div>';
      pI.innerHTML = h;
      $("#inspBack", pI).addEventListener("click", closeInspect);
      const ex = $("#exRange", pI); if (ex) ex.addEventListener("input", () => { insp.explode = ex.value / 100; ex.nextElementSibling.textContent = ex.value + "%"; applyExplode(); });
      const sp = $("#stPrev", pI), sn = $("#stNext", pI), sa = $("#stAll", pI); if (sp) sp.addEventListener("click", () => { insp.step = Math.max(1, insp.step - 1); applyStep(); }); if (sn) sn.addEventListener("click", () => { insp.step = Math.min(insp.steps.length, insp.step + 1); applyStep(); }); if (sa) sa.addEventListener("click", () => { insp.step = insp.steps.length; applyStep(); });
      const tg = $("#tgl", pI); if (tg) tg.addEventListener("click", () => { spec.opts[spec.toggle] = spec.opts[spec.toggle] > 0.5 ? 0 : (spec.toggle === "doorOpen" ? 0.9 : 1); const keepSel = insp.sel, st = insp.step; buildInspect(true); insp.step = Math.min(st, insp.steps.length); insp.sel = keepSel; applyStep(); });
      pI.querySelectorAll("ol.parts li").forEach((li) => { li.addEventListener("click", () => selectComp(li.dataset.id)); li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectComp(li.dataset.id); } }); }); }
    /* ── Chamber system mode: its own scene on this renderer, built the first time the tab is opened (js/system.js) ── */
    const siteHash = () => (walk.on ? "#walk" : selected == null ? "#site" : "#plot-" + selected);
    let inspFrom = "site";   // which mode the take-apart view was opened from, and returns to
    const sys = window.FFSystem && window.FFSYSDATA ? window.FFSystem.create({ T: T, FF: FF, D: D, $: $, el: el, css: css, isDark: isDark, reduceMotion: reduceMotion, renderer: renderer, canvas: canvas, stage: stage, part: part, variants: variants, specFor: specFor, lcdLines: lcdLines,
      openInspect: (sp) => openInspectImpl(sp), setHash: setHash, toSite: () => toSite() }) : null;
    function setMode(m) { mode = m; const ins = m === "inspect", sy = m === "system", site = m === "site"; $("#tabSite").setAttribute("aria-selected", String(site)); $("#tabInspect").setAttribute("aria-selected", String(ins)); $("#hudSite").hidden = !site; $("#hudTour").hidden = !site || walk.on; $("#hudWalk").hidden = !site || !walk.on; $("#crosshair").hidden = !site || !walk.on; $("#hudInspect").hidden = !ins; $("#panelSite").hidden = !site; $("#panelInspect").hidden = !ins; labelsEl.style.display = site ? "" : "none"; controls.enabled = site && !walk.on; insp.controls.enabled = ins;
      if (sys) { sys.setActive(sy); $("#tabSystem").setAttribute("aria-selected", String(sy)); $("#hudSystem").hidden = !sy; $("#hudSysLoop").hidden = !sy; $("#panelSystem").hidden = !sy; }
      tip.hidden = true; $("#panel").scrollTop = 0; }
    function openInspectImpl(spec) { if (mode !== "inspect") inspFrom = mode === "system" ? "system" : "site"; insp.spec = { part: spec.part, plot: spec.plot, title: spec.title, toggle: spec.toggle, toggleLabel: spec.toggleLabel, opts: Object.assign({}, spec.opts) }; insp.explode = 0; setMode("inspect"); $("#inspName").textContent = spec.title; $("#backSite").textContent = inspFrom === "system" ? "\u2190 Back to the chamber system" : "\u2190 Back to the site"; buildInspect(false); setHash("#apart-" + spec.part + (spec.plot ? "-" + spec.plot : "")); }
    function closeInspect() { if (inspFrom === "system" && sys) { inspFrom = "site"; setMode("system"); setHash(sys.hash()); return; } setMode("site"); setHash(siteHash()); }
    function toSite() { inspFrom = "site"; setMode("site"); setHash(siteHash()); }
    function enterSystem(o) { if (!sys) return; o = o || {}; if (!o.plot && D.TYPE[selected] === "co2") o.plot = selected; inspFrom = "site"; setMode("system"); sys.enter(o); }
    $("#backSite").addEventListener("click", closeInspect); $("#tabSite").addEventListener("click", toSite);
    $("#tabInspect").addEventListener("click", () => { if (mode !== "inspect") openInspectImpl((mode === "system" && sys && sys.apartSpec()) || insp.spec || specFor("controller", selected && (D.KIT[selected] === "ctrl" || D.KIT[selected] === "logger") ? selected : 7)); });
    if (sys) $("#tabSystem").addEventListener("click", () => { if (mode !== "system") enterSystem(); }); else if ($("#tabSystem")) $("#tabSystem").hidden = true;

    /* picking */
    const ray = new T.Raycaster(), mouse = new T.Vector2(); let down = null;
    function setRay(e) { const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, mode === "site" ? camera : insp.camera); }
    function pickSite(e) { setRay(e); const eh = ray.intersectObjects(equipHits, false); if (eh.length) return { spec: eh[0].object.userData.spec }; const ph = ray.intersectObjects(plotHits, false); return ph.length ? { n: ph[0].object.userData.n } : null; }
    function pickComp(e) { setRay(e); const hits = ray.intersectObject(insp.root, true); for (const h of hits) { let o = h.object; if (!o.visible) continue; while (o && o !== insp.root) { if (o.userData && o.userData.componentId) return o.userData.componentId; o = o.parent; } } return null; }
    canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", (e) => { if (!down) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (moved > 5) return;
      if (mode === "site") { const h = pickSite(e); if (!h) return; if (h.spec) openInspectImpl(h.spec); else select(h.n, true); } else if (mode === "system") { if (sys) sys.click(e); } else { const id = pickComp(e); if (id) selectComp(id); } });
    canvas.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || e.buttons) { tip.hidden = true; return; } let text = null;
      if (mode === "site") { const h = pickSite(e); if (h && h.spec) text = h.spec.title + " · click to take apart"; else if (h) text = "Plot " + h.n + " · " + D.TYPE_SHORT[D.TYPE[h.n]] + (SNAP.latest[h.n] ? " · " + SNAP.latest[h.n].co2 + " ppm" : ""); }
      else if (mode === "system") text = sys ? sys.hover(e) : null;
      else { const id = pickComp(e), k = id && insp.comps.find((q) => q.c.id === id); if (k) text = k.c.name; }
      canvas.style.cursor = text ? "pointer" : "grab"; if (!text) { tip.hidden = true; return; } const r = stage.getBoundingClientRect(); tip.hidden = false; tip.style.left = (e.clientX - r.left) + "px"; tip.style.top = (e.clientY - r.top) + "px"; tip.textContent = text; });
    canvas.addEventListener("pointerleave", () => { tip.hidden = true; });

    /* resize and frame loop */
    function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); insp.camera.aspect = w / h; insp.camera.updateProjectionMatrix(); if (sys) sys.resize(); }
    new ResizeObserver(resize).observe(stage); resize();
    const v = new T.Vector3();
    /* labels: plot tags always show; a note that would land on a tag or an earlier note is hidden for that frame */
    const shown = [];
    function placeLabel(item, show, avoid) { v.copy(item.v).project(camera); let ok = show && v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      const x = (v.x * 0.5 + 0.5) * stage.clientWidth, y = (-v.y * 0.5 + 0.5) * stage.clientHeight;
      if (ok) { if (!item.w) { item.el.style.display = ""; item.w = item.el.offsetWidth; item.h = item.el.offsetHeight; } const r = [x - item.w / 2 - 3, y - item.h / 2 - 2, x + item.w / 2 + 3, y + item.h / 2 + 2];
        if (avoid && shown.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) ok = false; else shown.push(r); }
      item.el.style.display = ok ? "" : "none"; if (ok) item.el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-50%)"; }
    let lastT = 0;
    function frame(now) { const t = now / 1000, dt = lastT ? t - lastT : 0; lastT = t;
      if (mode === "site") {
        if (env) env.tick(t);
        if (walk.on) walkStep(dt);
        else if (fly) { const k = Math.min((now - fly.s) / fly.ms, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null; }
        for (const p of pulses) { const f = (t * p.speed + p.off) % 1, xy = along(p.pts, f); p.m.position.set(xy[0], p.y, xy[1]); }
        if (!reduceMotion) for (const a of animators) { try { a(t); } catch (e) { /* a part's animation must never stop the page */ } }
        if (!walk.on) controls.update(); renderer.render(scene, camera);
        shown.length = 0; for (const k in tags) placeLabel(tags[k], true, false); for (const nt of notes) placeLabel(nt, layerOn.notes, true);
      } else if (mode === "system") { if (sys) sys.frame(t, dt);
      } else { if (insp.anim && !reduceMotion) { try { insp.anim(t); } catch (e) { /* as above */ } } insp.controls.update(); renderer.render(insp.scene, insp.camera); }
      requestAnimationFrame(frame); }
    applyTheme(); new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
    requestAnimationFrame(frame);
    window.__ffProblems = problems;
    window.__ffCam = (p, t) => { fly = null; camera.position.set(p[0], p[1], p[2]); controls.target.set(t[0], t[1], t[2]); controls.update(); };
    window.__ffWalk = walk;
    return { onSelect: onSelect, openInspect: openInspectImpl, closeInspect: closeInspect, setWalk: setWalk, busLen: busLen, problems: problems, sys: sys, enterSystem: enterSystem, toSite: toSite };
  }

  /* ───────────── Start ───────────── */
  try { if (!window.THREE || !window.THREE.OrbitControls || !window.FF) throw new Error("the 3D library did not load"); view = build(); $("#loading").hidden = true;
    $("#openPoints").insertAdjacentHTML("beforeend", "<li>The bus and hose paths between plots are drawn through the aisles. The bus comes to " + Math.round(view.busLen) + " m, against about 63 m of cable buried.</li>");
  } catch (err) { $("#loading").hidden = true; stage.appendChild(el("div", { class: "fail" }, "<p>The 3D view could not start in this browser (" + String(err.message || err) + "). The plot schedule and readings on the right still work.</p>")); if (window.console) console.error(err); }
  function fromHash(fly) { const h = location.hash, sm = /^#system(?:-(.*))?$/.exec(h);
    if (sm && view && view.sys) { const o = view.sys.parse(sm[1] || ""); o.fromHash = true; view.enterSystem(o); return; }
    if (h === "#walk" && view) { if (mode !== "site") view.toSite(); select(null, false); view.setWalk(true); return; }
    const m = /^#plot-(\d+)$/.exec(h), a = /^#apart-([a-z]+)(?:-(\d+))?$/.exec(h);
    if (a && view) { const sp = specFor(a[1], a[2] ? +a[2] : undefined); if (sp) { if (mode === "system") view.toSite(); if (a[2]) { selected = +a[2]; } select(selected, false); view.openInspect(sp); return; } }
    const n = m && D.TYPE[+m[1]] ? +m[1] : null; if (mode !== "site" && view) view.toSite(); select(n, fly); }
  addEventListener("hashchange", () => fromHash(true));
  fromHash(false);
})();
