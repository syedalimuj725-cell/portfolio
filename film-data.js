// 35mm frames. src = full size for the loupe, thumb = contact-sheet size.
// camera/stock/place left blank until the owner supplies them.
window.FILM_FRAMES = [
  ["01", "Elevated train platform, yellow safety strip, tracks curving toward the city"],
  ["02", "Looking up at a red brick building with fire escapes, a tree on the roof and a contrail"],
  ["03", "Pier at dusk, a gull on a square post frame, the bay and hills under a pink sky"],
  ["04", "Silhouetted trees and power lines under a brown and amber band of cloud"],
  ["05", "Green hillside with traffic cones, a chain and a no trespassing sign under long clouds"],
  ["06", "Red-orange sky behind silhouetted trees"],
  ["07", "Night sky full of stars"],
  ["08", "Gold-lit clouds framed by dark trees"],
  ["09", "White oleander blossoms among green leaves"],
  ["10", "Shaded patio with chairs under a maple"],
  ["11", "A person standing in dry golden grass under oaks"],
  ["12", "Park lawn with a winding path and a grill"],
  ["13", "White shed in a dry field with trees behind"],
  ["14", "Green 1960s Ford Thunderbird with whitewalls and wire wheels"],
  ["15", "White blossoms, shallow focus"],
  ["16", "Sunlit leaves and the back of a street sign"],
  ["17", "Red sunset clouds with a light leak on the right"],
  ["18", "Reflection in a car window of a man reading in a maroon car"],
  ["19", "Red hibiscus flower"],
  ["20", "Cumulus cloud on a teal sky with a light streak"],
  ["21", "A performer blurred in red stage light, phones raised in the crowd"],
  ["22", "Storm clouds lit gold with patches of blue sky over dark trees and a power pole"],
  ["23", "A pigeon on sunlit pavement, its shadow stretched beside it"],
  ["24", "One lit window in a dark wall at night"],
  ["25", "The moon alone in a black sky"]
].map(([n, alt]) => ({
  src: `assets/film/${n}.webp`,
  thumb: `assets/film/${n}-sm.webp`,
  code: `${n}A`,
  camera: "",
  stock: "",
  place: "",
  alt
}));
