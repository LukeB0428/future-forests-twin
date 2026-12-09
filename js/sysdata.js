/* Future Forests twin: every word and fact of the "Chamber system" mode, kept in one place so it can be checked against the as-built record.
   flag: "built" = as built (photographed or read from the firmware), "likely" = consistent with the record but not fully seen, "confirm" = to confirm with the owner, "repo" = from the repository.
   Treatment facts: enriched 7, 9, 11, 13; control chambers 6, 10, 12, 15; open plots 1, 3, 8, 14; Pi box at chamber 12; bus Pi (12) -> 11 -> 13 -> 9 -> 7 -> 6. */
(function () {
  "use strict";
  const S = (window.FFSYSDATA = {});
  const D = window.FFDATA;
  const pad2 = function (n) { return String(n).padStart(2, "0"); };

  S.PLOTS = [7, 9, 11, 13];
  S.FLAG = { built: "As built", likely: "Likely", confirm: "To confirm", repo: "From the repository" };

  /* Subsystems. Colours come from the CSS variables --sys-<id>; dash is the legend swatch pattern, style the 3D line style. */
  S.SUBS = [
    { id: "gas", label: "Gas", long: "Gas (CO₂)", style: "solid", styleName: "solid, heavy", desc: "CO₂ from the two vessels, through two regulators, the manifold and the solenoid valve, to the duct." },
    { id: "air", label: "Air", long: "Air", style: "chevron", styleName: "arrowed", desc: "Outside air from the fan through the drilled pipe, up through the chamber and out of the roof opening." },
    { id: "sensing", label: "Sensing", long: "Sensing (I²C)", style: "bead", styleName: "beaded", desc: "The hive’s CO₂ and climate readings, carried to the Mega over the hive cable." },
    { id: "control", label: "Control", long: "Control (valve drive)", style: "stripe", styleName: "striped", desc: "The Mega’s decision: the on/off signal that drives the solenoid valve." },
    { id: "data", label: "Data", long: "Data (RS-485 and onward)", style: "dash", styleName: "long dashes", desc: "Poll and reply on the RS-485 bus, then the Pi’s upload to the cloud database, dashboard and alerts." },
    { id: "power", label: "Power", long: "Power", style: "dashdot", styleName: "dash-dot", desc: "Mains to the post; 12 V to the control unit, valve and hive; mains to the blower and the Pi." }
  ];

  /* Bus neighbours of a plot, from the far end (6) to the Pi (12). */
  S.busSides = function (n) { const o = D.BUS_ORDER, i = o.indexOf(n); return { far: o.slice(0, i).reverse(), pi: o.slice(i + 1, o.length - 1) }; };
  const listPlots = function (a) { return a.length === 0 ? "" : a.length === 1 ? String(a[0]) : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; };
  S.listPlots = listPlots;

  /* Components: what you can click. text(n) and facts(n) take the plot number where the wording depends on it. */
  S.COMPS = [
    { id: "vessels", sub: "gas", name: "Liquid CO₂ vessels (two)", short: "CO₂ vessels", flag: "built", apart: ["tankstore"],
      what: "Two BOC vacuum-insulated vessels of refrigerated liquid CO₂ stand side by side in the store. Gas is drawn from the one in use; a band of frost on it showed which that was when it was photographed.",
      facts: ["200 litres each; maximum working pressure 23.5 bar (label)", "Vessel gauges about 10 to 11.5 bar, as read on 11 Sep 2026", "Contents gauges read 95 and 90, taken as per cent full"],
      confirm: "Vessel dimensions are scaled from a photograph." },
    { id: "panel", sub: "gas", name: "Changeover panel", short: "Changeover panel", flag: "built", apart: ["tankstore"],
      what: "A GASARC wall panel joins the two vessels to one outlet. Each inlet has its own isolation valve, a regulator in the middle sets the pressure passed on, and a relief valve vents through the store wall by a copper pipe.",
      facts: ["GASARC TECH MASTER; inlet up to 60 bar, outlet 0 to 10 bar (rating label)", "Inlet gauge about 12 bar and outlet gauge about 2 bar, as read on 11 Sep 2026"],
      confirm: "Whether the panel changes over automatically or by hand, and the relief valve’s set pressure: to confirm." },
    { id: "linereg", sub: "gas", name: "Line regulator", short: "Line regulator", flag: "built", apart: ["tankstore"],
      what: "A second regulator, marked “medimec CO₂”, on the store wall after a lever ball valve and about a metre of copper tube. It sets the pressure sent out to the field.",
      facts: ["Gauge on 1.0 bar, as read on 11 Sep 2026"],
      confirm: "Whether 1.0 bar is the normal setting: to confirm." },
    { id: "supply", sub: "gas", name: "Supply hose to the field", short: "Supply hose", flag: "likely",
      what: "From the line regulator a clear braided hose leaves through the store wall and runs to the field inside a white pipe: along the ground, tied to the lower rail of the timber fence beside the track, then underground to the manifold.",
      facts: ["Hose about 12 mm, white pipe about 16 mm (from photographs)", "Gas at about 1 bar, as read on 11 Sep 2026"],
      confirm: "That the white pipe is only a sleeve with one continuous hose inside it, and the length of the run: to confirm." },
    { id: "manifold", sub: "gas", name: "Manifold (six stations)", short: "Manifold", flag: "built", apart: ["manifold"],
      what: "Two timber posts carry a copper header, fed at its centre through one lever valve. Each of the six stations has a red-handled ball valve, then a flowmeter with a needle valve, then a push-fit outlet. The needle valve sets how fast CO₂ can flow to a chamber while its solenoid valve is open.",
      facts: ["Stations 1, 2, 5 and 6 in use; 3 and 4 shut and unconnected", "Flowmeters are scaled 2 to 14 L/min for argon, so the number shown is not CO₂ L/min", "Stands between plots 7 and 8"],
      confirm: "Which station feeds which chamber (drawn here from an outer station), the needle-valve settings and the argon-to-CO₂ correction: to confirm." },
    { id: "tube", sub: "gas", name: "Nylon tube in conduit", short: "Nylon tube in conduit", flag: "built",
      what: "One natural nylon tube per enriched chamber leaves its manifold station, enters white corrugated conduit and goes underground. At the chamber the conduit comes up at the foot of the equipment post and the bare tube enters the control unit through a gland in its left side.",
      facts: ["1/4 inch outside diameter, 0.170 inch bore, polyamide 12 (read from the tube print)", "Conduit about 20 to 25 mm"],
      confirm: "Tube length to each chamber, and whether gas, power and the bus share a trench: to confirm." },
    { id: "unit", sub: "control", name: "Control unit", short: "Control unit", flag: "built", apart: ["controller", "plot"],
      what: "A clear-lidded box on the equipment post, outside the door wall. An Arduino Mega 2560 reads the hive, works out the valve duty every 5 s, shows the readings on a 20 × 4 display, logs to an SD card and answers the Raspberry Pi over RS-485. The solenoid valve sits in the gas tube across the bottom of the box.",
      facts: function (n) { return ["Arduino Mega 2560 with an Adafruit data-logging shield (SD card, PCF8523 clock)", "Hand-built driver board: an optocoupler and transistor stage switches the valve from pin 44", "MAX485 module and three WAGO 221 lever connectors for the bus", "Poll address " + pad2(n) + "; setpoint 700 ppm"]; },
      confirm: "Enclosure make and size, and the transistor arrangement of the valve driver: to confirm. No flyback diode is visible across the coil (owner: none fitted in 2026). Which side of the door the post stands on varies by chamber." },
    { id: "valve", sub: "control", name: "Solenoid valve", short: "Solenoid valve", flag: "confirm", apart: ["controller", "plot"],
      what: "The one moving part of the control loop: a 12 V, normally closed valve in the 1/4 inch tube run inside the control unit, gas in at the left and out at the right. The controller opens it for the last part of every 500 ms period; the longer the open part, the more CO₂ reaches the chamber.",
      facts: ["Clippard EV-2-12 series, 12 V DC, normally closed", "Driven from Mega pin 44 through the driver board; HIGH = open", "Held shut outside 06:00–20:00 (unit clock) and above the 1800 ppm ceiling"],
      confirm: "Part number: the owner gives EV-2-12-L; the label was photographed as “..EVR-2-12”. To confirm." },
    { id: "inject", sub: "gas", name: "Injection point", short: "Injection point", flag: "built", apart: ["blower", "plot"],
      what: "The dosing tube leaves the right side of the control unit, runs round the corner post and down the outside of the side wall. Its open end is tucked into the joint between the black flexible duct and the grey reducer, under the strap, and held with tape: outside the chamber wall and downstream of the fan.",
      facts: ["No fitting, nozzle or valve at the injection point", "The tube does not go into the tote and does not run on into the chamber"],
      confirm: "How far the tube end reaches into the duct: to confirm." },
    { id: "blower", sub: "air", name: "Blower (in-line fan in a tote)", short: "Blower tote", flag: "built", apart: ["blower", "plot"],
      what: "A black lidded tote on the ground against the side wall, round the corner from the door, shelters an in-line duct fan. Outside air enters through five holes drilled in the tote floor. The fan runs continuously and pushes the air through a short flexible duct and a reducer into the pipe inside.",
      facts: ["VEVOR in-line duct fan, about 200 mm, with a push-button speed controller", "Reducer down to the pipe of about 110 mm, through the side wall just above the base rail", "The lid is drawn lifted off so the fan can be seen"],
      confirm: "Full fan model, speed setting and airflow, the size of the floor holes, and where the fan plugs in: to confirm." },
    { id: "pipe", sub: "air", name: "Distribution pipe (open “C”)", short: "Drilled pipe, open “C”", flag: "built", apart: ["duct", "plot"],
      what: "A smooth dark pipe of about 110 mm lies on the soil round the inside of the walls. From the wall entry it runs along the door wall and straight across the doorway, then round the other three sides, and stops with a plain cut end just short of where it started: an open “C”, not a closed ring. A single row of holes faces inwards, so the air leaves sideways towards the plants a few centimetres above the soil.",
      facts: ["Holes about 18 to 20 mm at 110 to 140 mm centres (from photo, to confirm)", "About 11 m of pipe in four runs with three elbows"],
      confirm: "Hole size, spacing and number, and whether the end is left open on purpose in every chamber (seen in one): to confirm." },
    { id: "chamber", sub: "air", name: "Open-top chamber", short: "Open-top chamber", flag: "built", apart: ["chamber", "plot"],
      what: "A galvanised frame, 3 m × 3 m in plan, sheeted in clear twin-wall polycarbonate under a shallow arched roof. The roof is sheeted except for a framed opening along the middle of the crest, where the air leaves. Bare soil inside; one outward-opening door in the middle of the door wall.",
      facts: ["About 1.9 to 2.0 m to the eave and about 2.3 to 2.4 m to the crest", "The model is drawn with a 2.0 m eave and a 2.45 m crest"],
      confirm: "Exact frame dimensions and the size of the roof opening: to confirm." },
    { id: "hive", sub: "sensing", name: "Hive (control sensor)", short: "Hive", flag: "built", apart: ["hive", "plot"],
      what: function (n) { return "A white louvred radiation shield hanging on a cord among the seedlings at about 0.5 m, in subplot S" + D.HIVE[n] + ". It holds the SenseAir K-30 CO₂ sensor that the control loop works to, and a BME680 for temperature, humidity and pressure. Control performance is therefore stated at the control sensor (hive, about 0.5 m)."; },
      facts: ["K-30 read over I²C (address 0x34) every 5 s; BME680 every 10 s", "Two heat-sinked regulators in the hive drop the 12 V supply; no fan", "The BME680 gives an enclosure temperature, warmer than the air; the two regulators in the hive are the likely source of the heat"],
      confirm: "Regulator types (likely 7805 and 7806) and the hive height as hung: to confirm." },
    { id: "hivecable", sub: "sensing", name: "Hive cable", short: "Hive cable", flag: "built",
      what: "One grey screened cable joins the hive to the control unit. It leaves the hive by a gland, runs along the frame and through the door wall near the post, and enters the box by a bottom gland.",
      facts: ["Belden 9502, two screened pairs: 12 V, 0 V, SDA and SCL", "5 m long (owner’s figure)", "The foil screen is not connected at the controller"],
      confirm: "The route along the frame as drawn and the height of the wall entry (it varies): to confirm." },
    { id: "powerbox", sub: "power", name: "Power box and isolator", short: "Power box, isolator", flag: "confirm",
      what: "Below the control unit on the same post: a dark grey weatherproof box on the left and a rotary isolator with a red handle on the right, fed by mains cables from underground. A thin two-core lead carries 12 V up the post to the control unit, which passes it on to the valve and to the hive.",
      facts: ["Control unit, valve and hive run on 12 V DC", "No battery or back-up supply; only the clock has a coin cell"],
      confirm: "What is inside the power box, the make and rating of the 12 V supply, what the isolator switches, where the blower plugs in and where the site mains comes from: to confirm." },
    { id: "sd", sub: "data", name: "SD card and clock", short: "SD card", flag: "built", apart: ["controller", "plot"],
      what: "On the data-logging shield stacked on the Mega. The unit writes one line to the card every hour, stamped by its own battery-backed clock, whether or not the bus and the network are working. The cards are collected by hand.",
      facts: ["Adafruit data-logging shield, PCF8523 clock, CR1220 coin cell", "One line an hour: time, CO₂, duty, 5-minute means, hive climate, mean since midnight", "The clock holds local time and is set by hand"] },
    { id: "bus", sub: "data", name: "RS-485 bus (buried Cat6)", short: "RS-485 bus", flag: "built",
      what: "One buried cable links the five reporting units in a daisy chain to the Raspberry Pi: Pi (chamber 12) → 11 → 13 → 9 → 7 → 6. Each box is a node: the cable comes in, goes on, and a short tail runs to the unit’s RS-485 module through three lever connectors.",
      facts: ["Gel-filled outdoor Cat6: blue = A, blue/white = B, orange = signal ground", "9600 baud, 8N1; the Pi is the only master", "About 63 m of cable buried"],
      confirm: "120 ohm termination at each end and 680 ohm bias at the Pi are from the build notes, and the plot 6 end has not been photographed: to confirm." },
    { id: "pi", sub: "data", name: "Raspberry Pi box (at chamber 12)", short: "Raspberry Pi box", flag: "likely", apart: ["pi"],
      what: "A grey box on the equipment post at chamber 12, a control chamber. A Raspberry Pi 5 polls the five units every 5 s through a USB to RS-485 cable, stores every answer on its own card, and uploads them over Wi-Fi.",
      facts: function (n) { return ["Poll “?" + pad2(n) + "” for this chamber; 0.8 s timeout, one retry", "Local SQLite spool first, then upload in batches of up to 500 rows", "Wi-Fi only, to the site’s Wi-Fi booster; mains from the socket on chamber 12’s post"]; },
      confirm: "Seen in one video only: the box make and the resistors in its junction are to confirm." },
    { id: "cloud", sub: "data", name: "Cloud database, dashboard and alerts", short: "Cloud, dashboard, alerts", flag: "repo",
      what: "Off site. Rows arrive in a cloud database, which keeps the 5-second rows for 14 days and 30-minute rollups for good. The dashboard reads from it. A separate job, run off site so that it still works when the Pi does not, checks the newest data and sends an e-mail when a unit goes silent or CO₂ is well off target.",
      facts: ["Supabase Postgres; rollups refreshed every 10 minutes", "Streamlit dashboard, refreshed every 60 s", "Alert job scheduled every 30 minutes (GitHub Actions); weekly and monthly PDF reports"] },
    { id: "loggers", sub: null, name: "Seedlings and plot loggers", short: "Soil and light loggers", flag: "built", apart: ["soilloggers", "plot"],
      what: "Oak and birch seedlings in four subplots on bare soil. A TOMST soil logger and a HOBO light logger stand together in the bed. They record the chamber climate for the analysis and are read by hand; they are not part of the control loop.",
      facts: ["672 seedlings over 12 plots", "TOMST: soil moisture and temperature, air temperature at 15 cm; HOBO: light reaching the ground"],
      confirm: "Which subplot the loggers stand in, and the number of seedlings per subplot: to confirm." }
  ];

  /* Follow the loop. subs: what is shown at that stop; view: camera key in system.js; comp: component highlighted. */
  S.STEPS = [
    { id: "measure", title: "The hive measures", comp: "hive", subs: ["sensing", "air"], view: "hive",
      text: function (n) { return "A white louvred shield, the hive, hangs among the seedlings at about 0.5 m in subplot S" + D.HIVE[n] + ". Inside it a SenseAir K-30 measures CO₂ and a BME680 measures temperature, humidity and pressure. This one point is the control sensor: the chamber is controlled on what the hive reads."; },
      detail: "K-30: infrared, read over I²C (address 0x34) every 5 s · BME680 every 10 s; its temperature is an enclosure temperature (two regulators in the hive, the likely source of the warmth)" },
    { id: "cable", title: "The reading travels to the control unit", comp: "hivecable", subs: ["sensing"], view: "cable",
      text: "One grey screened cable, 5 m long, joins the hive to the control unit on the post outside. It carries the 12 V supply in to the hive and the two signal wires back out.",
      detail: "Belden 9502, two pairs: 12 V, 0 V, SDA, SCL · I²C on Mega pins 20 and 21, shared with the clock and the display · route along the frame as drawn: to confirm" },
    { id: "decide", title: "The controller decides", comp: "unit", subs: ["sensing", "control"], view: "unit",
      text: "Every 5 s an Arduino Mega takes the new reading, projects where CO₂ is heading about 15 s ahead from its recent trend, and nudges the valve’s open time up or down to bring that projected value to 700 ppm. The valve may only open between 06:00 and 20:00 by the unit’s clock, and it is held shut if the one-minute mean passes 1800 ppm.",
      detail: "predictive incremental control · duty 0–500 ms of each 500 ms period (software PWM, pin 44) · step = 5 × fractional projected error, 20 × when the 1-min mean is above 720 ppm" },
    { id: "valve", title: "The valve meters CO₂", comp: "valve", subs: ["gas", "control"], view: "valve",
      text: "CO₂ arrives from the manifold in a 1/4 inch nylon tube inside white conduit. In the control unit a normally closed solenoid valve opens for part of every half second and lets a measured puff through. How fast gas can flow while it is open is set by a needle valve on the manifold.",
      detail: "Clippard EV-2-12 series, 12 V DC, normally closed (owner: EV-2-12-L; label photographed as “..EVR-2-12”, to confirm) · line at 1.0 bar as read on 11 Sep 2026 · flowmeters scaled for argon" },
    { id: "inject", title: "Injection into the air stream", comp: "inject", subs: ["gas", "air"], view: "inject",
      text: "The dosing tube runs round the corner post and down to the blower. Its open end is tucked into the joint between the flexible duct and the reducer, outside the chamber wall and downstream of the fan. The fan runs all the time, so each puff is swept in and mixed with outside air.",
      detail: "no fitting: tube end taped under the strap · VEVOR in-line duct fan, about 200 mm, in a black tote; air in through five holes in the tote floor · fan speed and airflow: to confirm" },
    { id: "pipe", title: "Spread by the drilled pipe", comp: "pipe", subs: ["air"], view: "pipe",
      text: "Inside, the air and CO₂ travel through a pipe of about 110 mm laid on the soil round the walls. It is an open “C”: it crosses the doorway, runs round the other three sides and stops just short of where it started. A row of holes facing inwards lets the mixture out a few centimetres above the soil.",
      detail: "holes about 18–20 mm at 110–140 mm centres: from photo, to confirm · cut end left open in the chamber photographed; the same in every chamber: to confirm" },
    { id: "mix", title: "Up through the seedlings and out", comp: "chamber", subs: ["air", "sensing"], view: "mix",
      text: "The enriched air mixes upward through the seedlings, past the hive, and leaves through the framed opening in the middle of the arched roof. A survey with a handheld reference meter found CO₂ highest at the ground and lower above, so control performance is quoted at the hive sensor (about 0.5 m, one point). Then the loop repeats: the hive reads the new level.",
      detail: "eaves about 1.9–2.0 m, crest about 2.3–2.4 m · size of the roof opening: to confirm" },
    { id: "poll", title: "The Pi asks for a reading", comp: "bus", subs: ["data"], view: "bus", branch: true,
      text: function (n) { return "A Raspberry Pi 5 in a box on the post at chamber 12 is the only master on a buried cable that links the five reporting units. Every 5 s it asks each unit in turn. Chamber " + n + " hears “?" + pad2(n) + "” and answers with one line of text: time, CO₂, its averages, valve duty, state and the hive’s climate readings."; },
      detail: "RS-485, 9600 baud 8N1, Mega Serial1 (pins 18 and 19, direction on pin 41) · gel-filled Cat6: blue = A, blue/white = B, orange = signal ground · daisy chain Pi (ch 12) → 11 → 13 → 9 → 7 → 6" },
    { id: "cloud", title: "Spool, cloud, dashboard and alerts", comp: "cloud", subs: ["data"], view: "cloud", branch: true,
      text: "The Pi first writes every answer to a small database on its own card, so nothing is lost if the network drops. A second program uploads the rows over Wi-Fi to the cloud database, which keeps 30-minute rollups. The dashboard reads from there, and an off-site job checks the data and e-mails an alert when a unit goes quiet or CO₂ is well off target.",
      detail: "poller → SQLite spool (flushed every 12 rows or 60 s) → publisher (500-row batches) → Supabase → rollup every 10 min → Streamlit dashboard · alert job scheduled every 30 min (GitHub Actions)" },
    { id: "sd", title: "The SD card logs regardless", comp: "sd", subs: ["data", "power"], view: "unit", branch: true,
      text: "Whatever happens to the bus or the network, each unit also writes a line to its own SD card once an hour, stamped by its own clock. The cards are collected by hand and fill gaps in the live record.",
      detail: "Adafruit data-logging shield, PCF8523 clock with a coin cell · hourly on the controllers and the plot 6 logger; every 10 min on the plot 3 logger" }
  ];

  /* Variants: what differs from an enriched chamber. Only what the fact files support. */
  S.VARIANTS = [
    { id: "enriched", label: "Enriched", title: "Enriched chambers 7, 9, 11, 13",
      text: "The full system shown: control unit with a solenoid valve, hive, blower, drilled pipe, a gas tube from the manifold and a place on the bus." },
    { id: "control6", label: "Control 6", title: "Control chamber 6", banner: "Showing control chamber 6: no CO₂",
      text: "The same kind of unit, hive, blower and drilled pipe, but no valve, no gas tube and no setpoint: the chamber gets outside air only. Its unit logs to an SD card every hour and answers the Pi as address 06 with a shorter line (CO₂ and climate, no duty). It is the far end of the bus.",
      confirm: "This unit has not been photographed: its box layout and bus termination are to confirm." },
    { id: "control", label: "Control 10, 12, 15", title: "Control chambers 10, 12 and 15", banner: "Showing control chambers 10, 12, 15: blower only",
      text: "Blower, drilled pipe and the post with its power box and isolator only. No control unit, no hive, no conduit and no CO₂ tube, so nothing is measured or reported from inside these chambers by this system. The Raspberry Pi box is on the post at chamber 12.",
      confirm: "No close photograph of a control chamber’s interior or fan exists: identical pipework and fan are likely, to confirm." },
    { id: "open", label: "Open plots", title: "Open plots 1, 3, 8 and 14", banner: "Showing an open plot: no chamber",
      text: "A 3 m × 3 m bed of bare soil with the same seedlings and plot loggers, but no chamber, no blower and no pipe. Plot 3 alone has a logger: a unit on a post with its hive on a short stake, writing to its SD card every 10 minutes. It has no valve and is not on the bus.",
      confirm: "The plot 3 logger and its stake are not drawn in this view; see it in the Site view." }
  ];

  /* The consolidated "to confirm" list shown at the foot of the panel. */
  S.CONFIRM_EXTRA = [
    "Distances between the islands of ground are not to scale. The fact files give no measured length for the supply hose, the gas tubes or the bus segments; about 63 m of bus cable is buried in all.",
    "Which side of the door the equipment post stands on is drawn from the site model (left at 7, 11 and 13, right at 9) and varies by chamber: to confirm."
  ];
})();
