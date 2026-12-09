/* Future Forests twin: getting around. A "Go to" menu, a help sheet with the controls, and a handle that hides the side panel. */
(function () {
  "use strict";
  const D = window.FFDATA || {}, $ = (s) => document.querySelector(s);
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage is a convenience only */ } } };

  /* ── Go to… ── */
  const go = $("#goTo");
  if (go) {
    const TYPE = { co2: "CO₂ chamber", ctl: "control chamber", open: "open plot", out: "older alder" };
    const grp = (label, items) => { const g = document.createElement("optgroup"); g.label = label; items.forEach((it) => { const o = document.createElement("option"); o.value = it[0]; o.textContent = it[1]; g.appendChild(o); }); go.appendChild(g); };
    grp("Views", [["#site", "Whole site"], ["#walk", "Walk round the site"], ["#system", "Chamber system"]]);
    const plots = []; for (let n = 1; n <= 15; n++) if (D.TYPE && D.TYPE[n]) plots.push(["#plot-" + n, "Plot " + n + " · " + (TYPE[D.TYPE[n]] || D.TYPE[n])]);
    if (plots.length) grp("Plots", plots);
    grp("Take apart", [["#apart-controller-7", "CO₂ controller (CTRL-07)"], ["#apart-controller-6", "Logger (LOG-06)"], ["#apart-controller-3", "Open-plot logger (plot 3)"], ["#apart-pi-12", "Raspberry Pi (plot 12)"], ["#apart-manifold", "CO₂ manifold"], ["#apart-blower-7", "Blower box"], ["#apart-hive-7", "Hive (sensor shield)"], ["#apart-chamber-7", "Chamber"], ["#apart-tankstore", "CO₂ tank store"], ["#apart-shed", "Tool shed"], ["#apart-cabin", "Site cabin"]]);
    go.addEventListener("change", () => { const v = go.value; go.selectedIndex = 0; if (!v) return; if (location.hash === v) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = v; go.blur(); });
  }

  /* ── Help sheet ── */
  const help = $("#help"), helpBtn = $("#helpBtn");
  if (help && helpBtn) {
    let last = null;
    const open = () => { last = document.activeElement; help.hidden = false; helpBtn.setAttribute("aria-expanded", "true"); const b = $("#helpClose"); if (b) b.focus(); };
    const close = () => { if (help.hidden) return; help.hidden = true; helpBtn.setAttribute("aria-expanded", "false"); store.set("ff-twin-help-seen", "1"); if (last && last.focus) last.focus(); };
    helpBtn.addEventListener("click", () => (help.hidden ? open() : close()));
    help.addEventListener("click", (e) => { if (e.target === help || e.target.closest("[data-close]")) close(); });
    help.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => { close(); location.hash = b.dataset.go; }));
    addEventListener("keydown", (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return; if (e.key === "Escape" && !help.hidden) { e.stopPropagation(); close(); } else if (e.key === "?") { e.preventDefault(); help.hidden ? open() : close(); } }, true);
    if (!store.get("ff-twin-help-seen") && (location.hash === "" || location.hash === "#site")) open();
  }

  /* ── Side panel handle, and filling the screen ── */
  const work = document.querySelector(".work"), handle = $("#panelToggle"), stage = $("#stage"), exp = $("#expandBtn");
  const helpOpen = () => { const h = $("#help"); return !!h && !h.hidden; };
  let setWide = () => {};
  if (work && handle) {
    setWide = (wide) => { work.classList.toggle("wide", wide); handle.classList.remove("nudge"); handle.setAttribute("aria-pressed", String(wide)); handle.setAttribute("aria-label", wide ? "Show the side panel" : "Hide the side panel"); handle.title = wide ? "Show the side panel" : "Hide the side panel"; handle.textContent = wide ? "‹" : "›"; };
    handle.addEventListener("click", () => setWide(!work.classList.contains("wide")));
    /* anything that needs the panel brings it back, unless the model is filling the screen: then the handle just draws the eye */
    addEventListener("hashchange", () => { if (!/^#(plot|apart|system)/.test(location.hash)) return; if (document.body.classList.contains("expanded")) { handle.classList.remove("nudge"); void handle.offsetWidth; handle.classList.add("nudge"); } else setWide(false); });
    setWide(false);
  }
  if (exp) {
    const setExp = (on, fromBrowser) => {
      document.body.classList.toggle("expanded", on); setWide(on);
      exp.setAttribute("aria-pressed", String(on)); exp.setAttribute("aria-label", on ? "Leave full screen" : "Expand the model to fill the screen"); exp.title = on ? "Leave full screen (F or Esc)" : "Fill the screen (F)";
      if (fromBrowser) return;
      try { const de = document.documentElement;
        if (on && !document.fullscreenElement && de.requestFullscreen) { const p = de.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
        else if (!on && document.fullscreenElement && document.exitFullscreen) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) { /* the page still fills its own frame */ }
    };
    const isExp = () => document.body.classList.contains("expanded");
    exp.addEventListener("click", () => setExp(!isExp()));
    document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && isExp()) setExp(false, true); });
    addEventListener("keydown", (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || e.ctrlKey || e.metaKey || e.altKey || helpOpen()) return;
      if (e.code === "KeyF") { e.preventDefault(); setExp(!isExp()); }
      else if (e.key === "Escape" && isExp() && $("#hudWalk").hidden) setExp(false); }, true);
  }

  /* ── Layers menu ── */
  const lb = $("#layersBtn"), lp = $("#layersPop");
  if (lb && lp) {
    const setPop = (on) => { lp.hidden = !on; lb.setAttribute("aria-expanded", String(on)); };
    lb.addEventListener("click", (e) => { e.stopPropagation(); setPop(lp.hidden); });
    document.addEventListener("pointerdown", (e) => { if (!lp.hidden && !e.target.closest(".pop-wrap")) setPop(false); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !lp.hidden) { setPop(false); lb.focus(); } });
  }

  /* ── How it works / Follow the loop: closed until asked for ── */
  if (stage) {
    const corner = (openId, closeId, cls, firstSel, onClose) => { const o = $(openId), c = $(closeId); if (!o || !c) return () => {};
      const set = (on) => { stage.classList.toggle(cls, on); o.setAttribute("aria-expanded", String(on)); };
      o.addEventListener("click", () => { set(true); const f = document.querySelector(firstSel); if (f) f.focus(); });
      c.addEventListener("click", () => { set(false); if (onClose) onClose(); o.focus(); });
      return set; };
    corner("#tourOpen", "#tourClose", "tour-open", "#tourBtns button", () => { if (window.FFUI) FFUI.setTour(-1); });
    const setLoop = corner("#sysLoopOpen", "#sysLoopClose", "loop-open", "#sysLoopBtns button");
    /* starting the loop from the side panel opens its box */
    const lbtns = $("#sysLoopBtns");
    if (lbtns && window.MutationObserver) new MutationObserver(() => { if (lbtns.querySelector('button[aria-current="true"]')) setLoop(true); }).observe(lbtns, { subtree: true, attributes: true, attributeFilter: ["aria-current"], childList: true });
  }
})();
