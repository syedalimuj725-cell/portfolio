// The house: one shared plan for the 3D rooms (mansion-3d.js) and the 2D floor plan (mansion-map.js).
// A tree: outside, then one hallway, then every room branches off it.
(function () {
  var film = {};
  (window.FILM_FRAMES || []).forEach(function (f) { film[f.code.slice(0, 2)] = f; });
  function frames(list) {
    return list.map(function (n) { var f = film[n]; return f && { src: f.src, thumb: f.thumb, alt: f.alt, ratio: f.ratio }; }).filter(Boolean);
  }
  var portraits = [1, 2, 3, 4, 5, 6].map(function (n) {
    var src = "assets/portrait/0" + n + ".webp";
    return { src: src, thumb: src, alt: "Syed Ali Mujtaba" };
  });

  // Every film photo hangs once, in the room it belongs to. Per wall: runs of picture columns, left to right,
  // each inner list one column; a column of one is a big print. A wall with a door has one run on each side of it.
  // rooms-builder.js sizes the columns to fill the run. Optional: x: [from, to] along the wall, y: [bottom, tallest] in metres.
  var hang = {
    // Skies, plus the Griffith Observatory
    observatory: {
      e: [{ cols: [["07", "25", "22"], ["33", "36"], ["43"], ["34", "17"], ["06", "08", "04"]] }],
      s: [{ cols: [["20", "54"], ["44", "56"]], x: [-4.48, -1.75] }, { cols: [["45", "30"], ["52"]], x: [0.85, 4.48] }]
    },
    // Flowers, trees, parks
    garden: {
      w: [{ cols: [["09", "15", "47"], ["27", "28"], ["46"], ["37", "19"], ["49", "48", "16"]] }],
      s: [{ cols: [["26", "42"], ["12", "13"]] }, { cols: [["10"], ["35"]] }]
    },
    // City, people, places: pictures on all four walls
    gallery: {
      n: [{ cols: [["51", "01"], ["55"], ["53", "02"]] }],
      e: [{ cols: [["23"]] }, { cols: [["61"]] }],
      s: [{ cols: [["60", "24"], ["03"], ["21"]] }],
      w: [{ cols: [["05", "41"], ["50"], ["11", "31"]] }]
    },
    // Cars
    garage: {
      n: [{ cols: [["14"], ["18"]], x: [-2.60, -0.20], y: [1.30, 1.0] }],
      w: [{ cols: [["32"], ["39"]] }, { cols: [["38"], ["40"]] }]
    },
    living: { e: [{ cols: [] }, { cols: [["29"]], y: [1.15, 1.2] }] }
  };
  var hung = {}; // room id -> its photos as one list
  Object.keys(hang).forEach(function (id) {
    hung[id] = [];
    Object.keys(hang[id]).forEach(function (wall) {
      hang[id][wall].forEach(function (run) {
        run.cols = run.cols.map(frames);
        run.cols.forEach(function (col) { hung[id] = hung[id].concat(col); });
      });
    });
  });

  // doors: `dir` is the wall (n is away from the front door), `at` is the place along it,
  // -1 to 1, west to east on n/s walls and north to south on e/w walls. Every door has its twin on the other side.
  var rooms = [
    { id: "outside", name: "Outside", content: [], walls: frames(["13"]),
      doors: [{ to: "foyer", dir: "n", at: 0 }] },
    { id: "foyer", name: "Hallway", content: ["top", "about", "background"], walls: portraits,
      doors: [
        { to: "outside", dir: "s", at: 0 },
        { to: "office", dir: "w", at: 0.66 },
        { to: "living", dir: "w", at: 0 },
        { to: "gallery", dir: "w", at: -0.66 },
        { to: "garage", dir: "e", at: 0.5 },
        { to: "observatory", dir: "e", at: -0.5 },
        { to: "garden", dir: "n", at: 0 }
      ] },
    { id: "office", name: "Workspace", content: ["case-gts", "case-scriptsmith", "case-voicescripter", "case-unbiased", "more-builds"], walls: [],
      doors: [{ to: "foyer", dir: "e", at: 0 }] },
    { id: "living", name: "Living room", content: ["case-cortex"], walls: hung.living, hang: hang.living,
      doors: [{ to: "foyer", dir: "e", at: 0 }] },
    { id: "gallery", name: "Gallery", content: ["film"], walls: hung.gallery, hang: hang.gallery,
      doors: [{ to: "foyer", dir: "e", at: 0 }] },
    { id: "garage", name: "Garage", content: ["garage"], walls: [{ src: "assets/garage/bmw-build-poster.webp", thumb: "assets/garage/bmw-build-poster.webp", alt: "Working on the front suspension of the BMW" }].concat(hung.garage), hang: hang.garage,
      doors: [{ to: "foyer", dir: "w", at: 0 }] },
    { id: "observatory", name: "Observatory", content: [], walls: hung.observatory, hang: hang.observatory,
      doors: [{ to: "foyer", dir: "w", at: 0 }] },
    { id: "garden", name: "Garden", content: [], walls: hung.garden, hang: hang.garden,
      doors: [{ to: "foyer", dir: "s", at: 0 }] }
  ];

  function room(id) { return rooms.filter(function (r) { return r.id === id; })[0] || null; }

  window.MANSION = {
    rooms: rooms,
    sky: frames(["04", "06", "07", "08", "17", "20", "22", "25"]),
    current: "outside",
    room: room
  };
})();
