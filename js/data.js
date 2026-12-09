/* Future Forests twin: site facts and the telemetry snapshot. Site coords: x east, z south (plan north is -z), origin at the centre of plot 8. */
(function () {
  "use strict";
  const D = (window.FFDATA = {});
  D.PITCH = 6; D.W = 3;
  D.TYPE = { 7: "co2", 9: "co2", 11: "co2", 13: "co2", 6: "ctl", 10: "ctl", 12: "ctl", 15: "ctl", 1: "open", 3: "open", 8: "open", 14: "open", 2: "out", 4: "out", 5: "out" };
  D.TYPE_LABEL = { co2: "CO₂ treatment chamber", ctl: "Control chamber (ambient air)", open: "Open plot", out: "Not in the study" };
  D.TYPE_SHORT = { co2: "CO₂ chamber", ctl: "Control chamber", open: "Open plot", out: "Older trees" };
  D.TYPE_LETTER = { co2: "E", ctl: "C", open: "O" };
  D.UNIT = { 6: "LOG-06", 7: "CTRL-07", 9: "CTRL-09", 11: "CTRL-11", 13: "CTRL-13", 3: "Open-plot logger", 12: "Pi master" };
  D.HIVE = { 7: 2, 9: 4, 11: 3, 13: 1 };            // subplot holding the sensor shield in each treatment chamber
  D.BUS_ORDER = [6, 7, 9, 13, 11, 12];
  D.LOGGER_PLOT = 3;
  D.SIDE = { 6: -1, 7: -1, 9: 1, 10: -1, 11: -1, 12: -1, 13: -1, 15: 1 };   // post and blower: -1 left of the door, +1 right
  D.KIT = { 6: "logger", 7: "ctrl", 9: "ctrl", 11: "ctrl", 13: "ctrl", 12: "pi", 10: "none", 15: "none" };
  D.LCD = { 6: "blue", 7: "blue", 9: "blue", 11: "green", 13: "blue", 3: "green" };
  D.place = function (n) { const col = Math.floor((n - 1) / 5) + 1, row = ((n - 1) % 5) + 1; return { col: col, row: row, x: (col - 2) * D.PITCH, z: (3 - row) * D.PITCH }; };
  D.SETPOINT = 700; D.DOSE_FROM = 6; D.DOSE_TO = 20;

  /* Where things stand. Positions outside the grid come from the photo and video review, not from measurement. */
  D.SITE = {
    manifold: [2.0, 2.9],
    store: [2.5, 57], storeRot: Math.PI * 0.85,
    main: [[1.2, 55.4], [-4, 50.5], [-12.3, 45.6], [-12.6, 43.5], [-12.6, 3.1], [-2.5, 3.1]],
    fence: { x: -12.6, z0: 3.4, z1: 45 },
    hedge: { x: -16.1, z: 15, length: 66 },
    track: { x: -11.1, z0: 22, z1: 46 },
    shed: [-14.0, 19.5], cabin: [0, 26.5], mainsboard: [-11.5, -0.8], kiosk: [-9.4, 46.4],
    solar: { x: 29.5, z0: -3 }, polytunnel: [17, 26.5], treeline: { z: -23, x: 1, length: 40 }, dock: { x: 11.6, z: 0, length: 30 }
  };

  /* Telemetry snapshot: 30-minute rollups read from the database when this page was built. The page cannot fetch live data itself. */
  D.SNAP = {
    at: "2026-11-11T22:00", start: "2026-11-09T22:30", stepMin: 30,
    latest: { 6: { co2: 506, t: 8.7, rh: 77, p: null }, 7: { co2: 518, t: 12.4, rh: 63, p: 1004 }, 9: { co2: 515, t: 11.3, rh: 62, p: 994 }, 11: { co2: 489, t: 11.9, rh: 66, p: 1003 }, 13: { co2: 517, t: 12.1, rh: 62, p: 1003 } },
    season: { 6: { from: "29 Jun", day: 445, night: 465, n: 4569 }, 7: { from: "29 Apr", day: 655, night: 554, duty: 272, n: 5051 }, 9: { from: "5 May", day: 605, night: 519, duty: 376, n: 3712 }, 11: { from: "13 May", day: 643, night: 529, duty: 302, n: 4154 }, 13: { from: "13 May", day: 648, night: 554, duty: 336, n: 5030 } },
    recent: {
      6: [513,510,512,512,514,519,526,546,552,533,528,521,519,522,517,520,525,539,544,531,516,510,505,501,495,491,490,490,492,494,493,493,496,499,500,504,505,506,504,501,500,500,501,502,501,501,502,503,502,502,505,506,505,505,504,504,504,503,500,499,500,502,501,501,501,504,509,509,500,498,494,493,494,493,490,489,487,486,487,488,492,491,493,498,500,508,514,511,507,505,502,502,516,513,512,506],
      7: [521,516,519,519,520,527,531,554,564,549,539,534,530,531,527,737,699,697,695,692,689,685,695,691,692,689,695,691,696,694,695,695,701,687,697,698,692,691,695,692,685,691,696,520,509,509,510,509,510,510,513,514,513,513,512,513,513,510,509,507,508,510,508,737,693,691,693,689,690,689,693,689,695,695,690,688,691,696,689,697,700,695,700,698,703,697,684,691,695,697,697,523,527,529,525,518],
      9: [521,518,522,522,524,533,531,555,568,544,533,531,530,531,528,738,697,691,697,687,684,686,688,682,690,682,681,687,696,695,680,692,698,688,691,699,692,695,690,677,691,669,696,519,509,510,512,512,512,509,513,515,515,514,513,513,512,509,507,505,505,508,506,732,699,692,691,689,692,689,697,684,687,693,680,686,692,694,688,694,707,690,691,687,702,689,671,689,686,694,689,526,526,524,523,515],
      11: [497,493,496,496,498,503,509,531,537,513,510,506,503,504,502,736,694,700,699,667,687,669,675,675,661,673,660,683,668,684,685,691,696,676,694,696,692,694,681,657,695,691,664,491,482,482,482,483,482,481,486,487,486,485,485,484,483,483,478,479,479,480,480,717,684,698,691,679,656,690,683,637,659,673,645,638,618,616,649,649,677,682,699,691,717,695,675,695,657,680,672,499,497,496,494,489],
      13: [521,516,520,520,523,533,535,565,577,554,543,536,533,530,528,738,698,697,705,678,686,675,665,664,687,664,668,690,680,662,686,699,681,676,684,695,668,662,684,652,674,671,684,514,507,507,507,507,508,509,511,512,511,510,511,509,510,507,505,504,505,506,504,714,691,683,683,681,671,677,681,669,658,692,669,666,670,698,654,672,702,665,700,700,705,692,681,695,684,690,686,523,531,532,531,517]
    },
    weekly: {
      6: [["06-29",466],["07-06",467],["07-13",469],["07-20",454],["07-27",449],["08-03",442],["08-10",445],["08-17",428],["08-24",440],["08-31",419],["09-07",418],["09-14",415],["09-21",425],["09-28",419],["10-05",420],["10-12",436],["10-19",445],["10-26",478],["11-02",495],["11-09",509]],
      7: [["04-27",646],["05-11",618],["05-18",616],["05-25",655],["06-01",625],["06-08",635],["06-22",678],["06-29",670],["07-06",690],["07-13",680],["07-20",667],["07-27",679],["08-03",646],["08-10",678],["08-17",679],["08-24",650],["08-31",649],["09-07",670],["09-14",658],["09-21",674],["09-28",669],["10-05",676],["10-12",554],["10-19",561],["10-26",677],["11-02",695],["11-09",696]],
      9: [["05-04",594],["05-11",599],["05-18",579],["05-25",539],["06-01",649],["06-15",617],["06-22",631],["06-29",617],["07-06",656],["07-13",644],["07-20",624],["07-27",606],["08-03",655],["08-10",654],["08-17",605],["08-24",561],["08-31",612],["09-14",601],["09-21",629],["09-28",614],["10-05",615],["10-12",480],["10-19",540],["10-26",652],["11-02",689],["11-09",692]],
      11: [["05-11",661],["05-18",695],["05-25",611],["06-01",589],["06-08",677],["06-15",676],["06-22",681],["06-29",675],["07-06",647],["07-13",631],["07-20",676],["07-27",689],["08-03",671],["08-10",627],["08-17",655],["08-24",658],["08-31",674],["09-07",654],["09-14",650],["09-21",671],["09-28",675],["10-05",637],["10-12",525],["10-19",514],["10-26",682],["11-02",686],["11-09",683]],
      13: [["05-11",855],["05-18",682],["05-25",646],["06-01",629],["06-08",646],["06-15",665],["06-22",678],["06-29",676],["07-06",664],["07-13",622],["07-20",663],["07-27",627],["08-03",673],["08-10",665],["08-17",656],["08-24",657],["08-31",638],["09-07",615],["09-14",649],["09-21",669],["09-28",666],["10-05",662],["10-12",574],["10-19",554],["10-26",677],["11-02",684],["11-09",683]]
    }
  };

  /* What is still open. Shown on the page. */
  D.OPEN_POINTS = [
    "Gaps between plots are drawn at 3 m until they are measured on site. In three photos the north to south gaps look wider, 4.4 to 5.9 m.",
    "Eave height is 2 m and the roof crest about 2.45 m, scaled from the photos.",
    "Chambers 9 and 15 are drawn mirrored, with the post and blower on the right of the door. Chamber 10's side is assumed.",
    "The hive in plot 6 is drawn at the centre.",
    "Distances to the shed, cabin, solar array, mains board and tank store are estimates from the walk-through videos, good to a few metres.",
    "Plan north is the dashboard's. The sun in the photos suggests it is close to true south."
  ];

  /* How it works: a seven-stop walk along the CO2 and the data. pos and tgt are camera position and target in site coords. */
  /* Guided walk: stand at p [x, z], turn to look [x, y, z], read the caption. Stops without a caption are just turning points. */
  D.WALK = [
    { p: [-11.1, 44.5], look: [-11.1, 1.5, 30], title: "The track in", text: "Walking in from the gate. The white CO₂ pipe from the tank store runs along the bottom rail of the fence on your left.", wait: 5 },
    { p: [-11.1, 8] },
    { p: [-10.6, 3.6], look: [-4, 0.3, 3.1], title: "Into the trench", text: "Here the pipe leaves the fence and drops into a trench running east between rows 2 and 3.", wait: 4.5 },
    { p: [-7.6, 3.1], look: [-6, 1.9, 6.4], title: "Plot 2: older alder", text: "Plots 2, 4 and 5 hold older alder trees from an earlier planting. They are in the grid but not in the experiment.", wait: 4.5 },
    { p: [-5.2, 3.1], look: [-4.2, 0.9, -0.9], title: "Open-plot logger", text: "Plot 3 is an open bed. Its logger sits on a tray post at the east edge, with the hive on a short stake. It is not on the bus.", inspect: ["controller", 3], wait: 5 },
    { p: [-0.6, 3.0], look: [2.0, 1.0, 2.9], title: "Manifold", text: "Six flowmeters share out the CO₂. Four nylon tubes in conduit leave for the enriched chambers 7, 9, 11 and 13.", inspect: ["manifold"], wait: 5 },
    { p: [-2.6, 3.3] },
    { p: [-2.7, 4.5], look: [-1.8, 1.05, 4.95], title: "Controller CTRL-07", text: "On the tray post left of the door. An Arduino reads the hive's CO₂ and pulses a solenoid valve to hold 700 ppm from 06:00 to 20:00.", inspect: ["controller", 7], wait: 5.5 },
    { p: [-2.7, 4.6], look: [-0.9, 0.25, 4.05], title: "Blower box", text: "Round the corner on the side wall. Its fan pushes outside air, with the CO₂ pulse added, into the drilled pipe inside.", inspect: ["blower", 7], wait: 4.5 },
    { p: [-2.7, 6.0] },
    { p: [-1.0, 6.0] },
    { p: [0.2, 6.1], look: [0.5, 0.55, 6.55], title: "Inside chamber 7", text: "56 oak and birch seedlings in four subplots. The hive hangs among them at about half a metre; the drilled pipe runs round the foot of the walls.", inspect: ["hive", 7], wait: 6 },
    { p: [-1.0, 6.0] },
    { p: [-2.7, 6.2] },
    { p: [-2.7, 9.0] },
    { p: [3.0, 9.0] },
    { p: [3.0, 5.2], look: [4.2, 1.05, 4.95], title: "Raspberry Pi", text: "At plot 12, a control chamber. The Pi polls the five units over the buried RS-485 cable and forwards their readings to the database.", inspect: ["pi", 12], wait: 5.5 },
    { p: [3.0, 9.0] },
    { p: [3.0, 17.5], look: [1.5, 1.2, 0], title: "End of the walk", text: "That is the loop. Walk on freely, or press Exit to go back to the overview.", wait: 1 }
  ];

  D.TOUR = [
    { id: "store", title: "Tank store", text: "Liquid CO₂ waits in two 200-litre tanks. A changeover panel and a line regulator drop it to about 1 bar, as read on 11 Sep 2026.", pos: [7.5, 4.2, 46.5], tgt: [2.4, 1.1, 56.5], inspect: "tankstore" },
    { id: "pipe", title: "Fence and trench", text: "A white pipe carrying the gas hose runs under the bottom rail of the track fence, then a trench carries it east between rows 2 and 3.", pos: [-8.2, 4.5, 13], tgt: [-12.6, 0.4, 5] },
    { id: "manifold", title: "Manifold", text: "Six flowmeters share the gas out. Four nylon tubes in conduit leave for the enriched chambers 7, 9, 11 and 13.", pos: [-2.6, 2.1, 0.6], tgt: [2.0, 1.0, 2.9], inspect: "manifold" },
    { id: "controller", title: "Controller", text: "An Arduino reads CO₂ inside the chamber and pulses a solenoid valve to hold 700 ppm from 06:00 to 20:00.", pos: [-4.3, 1.5, 4.2], tgt: [-1.8, 0.95, 4.95], inspect: "controller" },
    { id: "blower", title: "Blower and duct", text: "A fan in the black box pushes air, and the CO₂ injected into it, through a drilled pipe laid around the bed.", pos: [-3.5, 1.7, 1.8], tgt: [-0.95, 0.25, 4.05], inspect: "blower" },
    { id: "hive", title: "Hive", text: "The CO₂ and climate sensors hang in a louvred shield among the seedlings, about half a metre up.", pos: [-3.4, 1.5, 6.4], tgt: [0.5, 0.6, 6.5], inspect: "hive", doorOpen: 7 },
    { id: "pi", title: "Raspberry Pi", text: "Every unit answers the Pi at plot 12 over a buried RS-485 cable. It forwards the readings to the database.", pos: [1.4, 1.6, 3.4], tgt: [4.2, 0.95, 4.95], inspect: "pi" }
  ];
})();
