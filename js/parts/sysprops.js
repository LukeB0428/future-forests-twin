/* Future Forests twin: props for the "Chamber system" view. These are drawing aids, not site hardware:
   isle       a cut block of ground that one group of equipment stands on (the gaps between blocks are where distance has been left out)
   breakmark  the drawing-set "broken length" sign (two slanted strokes), placed where a line crosses such a gap
   storecut   floor and one wall of the CO2 store, so the vessels and the wall-mounted gas train can be seen (used with the tankstore part, shell hidden)
   cloudboard three plain objects standing for the off-site services: database, dashboard, alert e-mail
   Units are metres, y is up, origin on the ground at the centre, front faces +z. */
(function () {
  "use strict";
  const FF = window.FF, T = FF.T;

  /* shared drawing-ink material: the system view recolours it with the theme through FF.stdMat("sys-ink") */
  const ink = function () { return FF.stdMat("sys-ink", { color: 0x1b292c, roughness: 0.7 }); };
  const sheet = function () { return FF.stdMat("sys-sheet", { color: 0xf8faf6, roughness: 0.9 }); };

  FF.register("isle", {
    info: { title: "Ground block", blurb: "A cut block of ground. Drawing aid for the chamber system view.", dims: [10, 0.16, 8] },
    build: function (opts) {
      opts = opts || {};
      const w = opts.w || 10, d = opts.d || 8, kind = opts.kind || "grass", th = 0.16, g = new T.Group();
      const side = kind === "sheet" ? FF.stdMat("sys-sheet-side", { color: 0xdfe5de, roughness: 0.9 }) : FF.stdMat("sys-isle-soil", { color: 0x6b5a48, roughness: 1 });
      const top = kind === "sheet" ? sheet() : kind === "gravel" ? FF.mat("gravel") : FF.mat("grassDark");
      const body = FF.box(w, th, d, side, 0, -th / 2 - 0.006, 0, g); body.receiveShadow = true;
      const cap = FF.box(w, 0.006, d, top, 0, -0.006, 0, g); cap.receiveShadow = true;
      if (kind === "sheet") {          /* schematic block: an ink rule round the top edge */
        const e = 0.02, y = -0.002, m = ink();
        FF.box(w, 0.004, e, m, 0, y, d / 2 - e / 2, g); FF.box(w, 0.004, e, m, 0, y, -d / 2 + e / 2, g); FF.box(e, 0.004, d, m, w / 2 - e / 2, y, 0, g); FF.box(e, 0.004, d, m, -w / 2 + e / 2, y, 0, g);
      }
      return g;
    }
  });

  FF.register("breakmark", {
    info: { title: "Break in length", blurb: "Drawing convention: the line carries on, but the length between its two ends is not to scale.", dims: [0.9, 0.36, 0.05] },
    build: function (opts) {
      opts = opts || {};
      /* runs along local x from -length/2 to +length/2 at y = 0 (the level of the line it interrupts): ink dots either side of two slanted strokes */
      const L = opts.length || 0.9, m = ink(), tmp = new T.Group();
      for (const s of [-1, 1]) { const b = FF.box(0.03, 0.36, 0.03, m, s * 0.07, 0.02, 0, tmp); b.rotation.z = -0.5; }
      for (let x = 0.24; x <= L / 2 + 1e-6; x += 0.1) for (const s of [-1, 1]) FF.sphere(0.014, m, s * x, 0, 0, tmp, 8);
      const g = FF.bake(tmp);
      /* FF.bake swaps in its shared vertex-colour material; the mark is one flat ink colour that follows the theme, so put the ink material back */
      g.traverse(function (o) { if (o.isMesh) { o.material = m; o.geometry.deleteAttribute("color"); o.castShadow = false; } });
      return g;
    }
  });

  FF.register("storecut", {
    info: { title: "CO2 store, cut away", blurb: "Floor and the wall that carries the gas train. The other walls, the roof and the doors are left out so the vessels can be seen.", dims: [3.2, 2.4, 2.4] },
    build: function () {
      const tmp = new T.Group(), W = 3.2, Dp = 2.4, t = 0.2, H = 2.36;
      FF.box(W - 0.02, 0.04, Dp - 0.02, FF.mat("concrete"), 0, 0.02, 0, tmp);
      FF.box(t, H, Dp, FF.mat("render"), W / 2 - t / 2, H / 2, 0, tmp);
      FF.box(t + 0.012, 0.3, Dp + 0.012, FF.stdMat("bld-render-dark", { color: 0x97978f, roughness: 0.95 }), W / 2 - t / 2, 0.15, 0, tmp);
      /* block courses on the room face, as on the real wall, and a cut line along the top */
      const joint = FF.stdMat("sys-block-joint", { color: 0x8d8d86, roughness: 1 });
      for (let i = 1; i < 10; i++) FF.box(0.004, 0.008, Dp - 0.02, joint, W / 2 - t - 0.002, i * 0.225 + 0.04, 0, tmp);
      FF.box(t + 0.02, 0.025, Dp + 0.02, ink(), W / 2 - t / 2, H + 0.012, 0, tmp);
      return FF.shadow(FF.bake(tmp));
    }
  });

  FF.register("cloudboard", {
    info: { title: "Off-site services", blurb: "Database, dashboard and alert e-mail, drawn as plain objects. They are services on the internet, not equipment on site.", dims: [3, 1.2, 1.2] },
    build: function () {
      const g = new T.Group(), tmp = new T.Group(), pale = FF.stdMat("sys-cloud-pale", { color: 0xe6ebe6, roughness: 0.8 }), m = ink();
      /* database: a drum in three tiers */
      for (let i = 0; i < 3; i++) { FF.cyl(0.3, 0.2, pale, -1.05, 0.12 + i * 0.25, 0, tmp, 28); FF.cyl(0.305, 0.03, m, -1.05, 0.235 + i * 0.25, 0, tmp, 28); }
      FF.cyl(0.305, 0.02, m, -1.05, 0.01, 0, tmp, 28);
      /* dashboard: a screen on a stand */
      FF.box(0.36, 0.03, 0.24, m, 0, 0.015, 0, tmp); FF.box(0.05, 0.42, 0.04, m, 0, 0.23, -0.02, tmp); FF.box(0.98, 0.64, 0.04, m, 0, 0.74, 0, tmp);
      /* alert e-mail: an envelope on an easel */
      FF.box(0.05, 0.5, 0.04, m, 1.05, 0.25, -0.06, tmp); FF.box(0.3, 0.03, 0.2, m, 1.05, 0.015, -0.03, tmp);
      const env = new T.Group(); env.position.set(1.05, 0.62, 0); env.rotation.x = -0.18; tmp.add(env);
      FF.box(0.74, 0.5, 0.03, pale, 0, 0, 0, env);
      for (const s of [-1, 1]) { const f = FF.box(0.46, 0.014, 0.012, m, s * 0.185, 0.115, 0.018, env); f.rotation.z = s * -0.56; }
      FF.box(0.74, 0.014, 0.012, m, 0, 0.25, 0.018, env); FF.box(0.74, 0.014, 0.012, m, 0, -0.25, 0.018, env); FF.box(0.014, 0.5, 0.012, m, -0.37, 0, 0.018, env); FF.box(0.014, 0.5, 0.012, m, 0.37, 0, 0.018, env);
      g.add(FF.bake(tmp));
      /* the screen face: a small line chart, drawn without text so it reads at any size */
      const tex = FF.canvasTex(256, 160, function (c, w, h) {
        c.fillStyle = "#f8faf6"; c.fillRect(0, 0, w, h); c.strokeStyle = "#dfe5de"; c.lineWidth = 2;
        for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(14, i * h / 4); c.lineTo(w - 14, i * h / 4); c.stroke(); }
        c.strokeStyle = "#4d5c5e"; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(14, 52); c.lineTo(w - 14, 52); c.stroke(); c.setLineDash([]);
        c.strokeStyle = "#1b292c"; c.lineWidth = 4; c.lineJoin = "round"; c.beginPath();
        const ys = [118, 116, 120, 112, 60, 54, 50, 56, 52, 49, 55, 51, 58, 110, 116, 118, 114, 119];
        ys.forEach(function (y, i) { const x = 14 + i * (w - 28) / (ys.length - 1); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
      });
      const scr = new T.Mesh(new T.PlaneGeometry(0.9, 0.56), FF.stdMat("sys-cloud-screen", { map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 })); scr.position.set(0, 0.74, 0.0215); g.add(scr);
      g.userData.anchors = { database: [-1.05, 0.95, 0], dashboard: [0, 1.2, 0], alerts: [1.05, 1.0, 0] };
      return FF.shadow(g);
    }
  });
})();
