/* =====================================================================
   KSAN garage — your vehicles. Used by garage.html and the Garage app
   in KSAN OS. Edit on GitHub; keep the quotes and commas.

   category: "owned"  = yours now
             "target" = want to buy (always shown locked, never as owned)
             "dream"  = long-term dream collection
   status (owned only): "operational" | "down"
   location: where a non-operational car is sitting (shown when down)
   example: true adds an EXAMPLE label (for ideas not yet confirmed)
   body: "sedan" | "hatch" | "suv"    photo: "images/file.jpg" or ""
   color: paint colour for the drawing, e.g. "#c9ccd1"
   price / saved: CAD. Savings logged on the page stay in that browser.
   ===================================================================== */
window.GARAGE = [
  /* ---------- OPERATIONAL ---------- */
  {
    id: "camry", category: "owned", status: "operational",
    year: "1998", make: "Toyota", model: "Camry LE", trim: "XV20 · 2.2L sedan",
    body: "sedan", photo: "", color: "#c8c3b8",
    note: "Current daily driver, standing in while the Civic is down.",
    specs: { "Engine": "2.2L i4 (5S-FE)", "Output": "133 hp", "Generation": "XV20 (1997–2001)", "Role": "Daily driver" },
    mods: [],
    needs: []
  },

  /* ---------- NON-OPERATIONAL ---------- */
  {
    id: "civic", category: "owned", status: "down",
    location: "Not set",
    year: "2007", make: "Honda", model: "Civic", trim: "8th gen · 1.8L sedan",
    body: "sedan", photo: "", color: "",
    note: "Out of service with a failed alternator. Audio and wiring work is complete.",
    specs: { "Engine": "1.8L R18 i4, SOHC i-VTEC", "Output": "140 hp", "Odometer": "~330,000 km", "Fault": "Alternator" },
    mods: ["FM transmitter hardwired via add-a-circuit fuse tap", "Ignition switch replaced with toggle switches", "Audio & wiring project complete"],
    needs: [{ item: "Replace the alternator", done: false }, { item: "Check battery and charging after the swap", done: false }],
    link: "project-civic-audio.html"
  },
  {
    id: "328i", category: "owned", status: "down",
    location: "Not set",
    year: "2009", make: "BMW", model: "328i", trim: "E9x · 3.0L inline-6",
    body: "sedan", photo: "", color: "#2b3440",
    note: "Off the road until the oil leak and steering are sorted.",
    specs: { "Engine": "3.0L i6 (N52)", "Output": "230 hp", "Generation": "E9x 3 Series" },
    mods: [],
    needs: [{ item: "Valve cover gasket replacement", done: false }, { item: "Steering rack repair", done: false }]
  },

  /* ---------- TARGETS (short term) ---------- */
  {
    id: "c300", category: "target",
    year: "2015–2021", make: "Mercedes-Benz", model: "C300", trim: "W205 · sedan",
    body: "sedan", color: "#d9dadc", interior: "Cream / white interior",
    price: 28000, saved: 0, priority: "Short term", timeline: "Next 1–2 years",
    specs: { "Engine": "2.0L turbo i4 (M274 / M264 from 2019)", "Output": "241 hp (to 2018) · 255 hp (2019+)", "Gearbox": "7G-TRONIC (2015) · 9G-TRONIC (2016+)", "Drive": "RWD or 4MATIC AWD" }
  },
  {
    id: "320i", category: "target",
    year: "2012–2019", make: "BMW", model: "320i", trim: "F30 · 2.0T sedan",
    body: "sedan", color: "#e4e6e9", interior: "Cream / white interior",
    price: 20000, saved: 0, priority: "Short term", timeline: "Next 1–2 years",
    specs: { "Engine": "2.0L turbo i4 (N20 to 2016 · B46/B48 2017+)", "Output": "180 hp", "Gearbox": "8-speed auto or 6-speed manual", "Drive": "RWD or xDrive AWD" }
  },

  /* ---------- DREAM COLLECTION (examples) ---------- */
  {
    id: "m340i", category: "dream", example: true,
    year: "2020–2022", make: "BMW", model: "M340i", trim: "G20 · sedan",
    body: "sedan", color: "#5b5f66",
    price: 45000, saved: 0, priority: "Long term", timeline: "3–5 years",
    specs: { "Engine": "3.0L turbo i6 (B58)", "Output": "382 hp · 369 lb-ft", "Gearbox": "8-speed Steptronic Sport", "Drive": "RWD or xDrive AWD" }
  },
  {
    id: "c63", category: "dream", example: true,
    year: "2015–2021", make: "Mercedes-AMG", model: "C63 S", trim: "W205 · sedan",
    body: "sedan", color: "#3b3d42",
    price: 55000, saved: 0, priority: "Long term", timeline: "5+ years",
    specs: { "Engine": "4.0L twin-turbo V8 (M177)", "Output": "503 hp · 516 lb-ft", "Gearbox": "AMG SPEEDSHIFT MCT 7-speed · 9-speed from 2019", "Drive": "RWD" }
  },
  {
    id: "e63", category: "dream", example: true,
    year: "2018–2023", make: "Mercedes-AMG", model: "E63 S", trim: "W213 · sedan",
    body: "sedan", color: "#1d1f24",
    price: 75000, saved: 0, priority: "Long term", timeline: "5+ years",
    specs: { "Engine": "4.0L twin-turbo V8 (M177)", "Output": "603 hp · 627 lb-ft", "Gearbox": "AMG SPEEDSHIFT MCT 9-speed", "Drive": "4MATIC+ AWD" }
  }
];
