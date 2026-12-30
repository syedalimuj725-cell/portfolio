// The house: one shared map for the 3D rooms (mansion-3d.js) and the 2D floor plan (mansion-map.js).
// Grid: x 0-2 west to east, y 0-2 north to south. Doors join rooms next to each other.
(function () {
  var film = {};
  (window.FILM_FRAMES || []).forEach(function (f) { film[f.code.slice(0, 2)] = f; });
  function frames(list) {
    return list.map(function (n) { var f = film[n]; return f && { src: f.src, thumb: f.thumb, alt: f.alt }; }).filter(Boolean);
  }
  var portraits = [1, 2, 3, 4, 5, 6].map(function (n) {
    var src = "assets/portrait/0" + n + ".webp";
    return { src: src, thumb: src, alt: "Syed Ali Mujtaba" };
  });

  var rooms = [
    { id: "workshop", name: "Workshop", x: 0, y: 0, content: ["case-scriptsmith", "case-voicescripter", "more-builds"], walls: [] },
    { id: "observatory", name: "Observatory", x: 1, y: 0, content: [], walls: frames(["04", "06", "07", "08", "17", "20", "22", "25"]) },
    { id: "garden", name: "Garden", x: 2, y: 0, content: [], walls: frames(["05", "09", "10", "11", "12", "13", "15", "16", "19"]) },
    { id: "newsroom", name: "Newsroom", x: 0, y: 1, content: ["case-unbiased"], walls: [] },
    { id: "living", name: "Living room", x: 1, y: 1, content: ["about", "case-cortex", "background"], walls: [] },
    { id: "office", name: "Office", x: 2, y: 1, content: ["case-gts"], walls: [] },
    { id: "gallery", name: "Gallery", x: 0, y: 2, content: ["film"], walls: frames(["01", "02", "03", "21", "23", "24"]) },
    { id: "foyer", name: "Foyer", x: 1, y: 2, content: ["top"], walls: portraits },
    { id: "garage", name: "Garage", x: 2, y: 2, content: ["garage"], walls: [{ src: "assets/garage/bmw-poster.webp", thumb: "assets/garage/bmw-poster.webp", alt: "Fitting the new front bumper and grille on the BMW" }].concat(frames(["14", "18"])) }
  ];

  // Neighbour in a direction, or null. dir: "n" | "s" | "e" | "w".
  function neighbour(id, dir) {
    var r = rooms.filter(function (x) { return x.id === id; })[0];
    if (!r) return null;
    var d = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir];
    return rooms.filter(function (x) { return x.x === r.x + d[0] && x.y === r.y + d[1]; })[0] || null;
  }

  window.MANSION = {
    rooms: rooms,
    sky: frames(["04", "06", "07", "08", "17", "20", "22", "25"]),
    current: "foyer",
    neighbour: neighbour,
    room: function (id) { return rooms.filter(function (x) { return x.id === id; })[0] || null; }
  };
})();
