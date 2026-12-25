// The town plan, in metres. The river runs along x (downstream is +x, toward
// the moon) and the night breeze blows up it, toward -x. The near bank is +z, the far bank and its hill are -z, and
// the water is at y = 0. Nothing here needs a GPU, so the tests can walk it.
export const RIVER = 24; // half the river's width
export const QUAY = 2.4; // the promenades above the water

export const unit = (x) => Math.max(0, Math.min(1, x));
export const smooth = (x) => {
  x = unit(x);
  return x * x * (3 - 2 * x);
};
export const mix = (a, b, t) => a + (b - a) * t;

// A repeatable scatter: the same note always gets the same place.
export function hash(a, b = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Four humpbacked bridges. The second carries a roofed pavilion and is the one
// the festival gathers on.
export const BRIDGES = [
  { x: -118, width: 7, crown: 7.2 },
  { x: 38, width: 9, crown: 8.4, pavilion: true },
  { x: 186, width: 7, crown: 7.4 },
  { x: 352, width: 8, crown: 7.8 },
];
export const MAIN = BRIDGES[1];

// The roadway of a bridge, from one quay over the crown to the other.
export function deck(bridge, z) {
  const t = unit(Math.abs(z) / (RIVER + 7));
  return QUAY + (bridge.crown - QUAY) * (1 - t * t) ** 2;
}

// The far bank climbs to a temple hill downstream. The near bank stays low.
export function ground(x, z) {
  if (Math.abs(z) < RIVER) return 0;
  if (z > 0) return QUAY + 14 * smooth((z - 130) / 240);
  const lobe = 0.4 + 0.6 * Math.exp(-(((x - 170) / 230) ** 2));
  return QUAY + 78 * smooth((-z - 58) / 230) * lobe;
}

// Where a part lets its lanterns go: a spot a few metres across. The wind runs
// along x, so each spot is narrow that way (a melody stays in order as it
// drifts) and wider across it.
const quay = (x, side) => ({ kind: "quay", x, y: QUAY + 1.7, z: side * 28.2, across: 2.2 });
const onBridge = (z) => ({ kind: "bridge", x: MAIN.x, y: deck(MAIN, z) + 1.8, z, across: 3.2 });
const boat = (x, z) => ({ kind: "boat", x, y: 1.9, z, across: 1.3 });
const barge = (x, z) => ({ kind: "barge", x, y: 1.8, z, across: 2.4 });

// In the order the parts claim them, so a small band stands around the main
// bridge and a large one spreads along both banks. Neighbours in this list
// are far apart on the ground.
export const SITES = [
  quay(-14, 1), onBridge(-7), boat(-4, -19.5), barge(-38, 7), quay(6, -1), onBridge(9),
  boat(13, 19.5), quay(-46, 1), barge(-10, -8), quay(-34, -1), onBridge(-18), boat(-54, -19.5),
  onBridge(19.5), boat(-64, 19.5), quay(22, 1), quay(-68, -1), barge(-74, -3), quay(-84, 1),
];

// Every pitched part gets a place of its own (the drums, passed as null, are
// fireworks and need none). The low instruments take the barges on
// the water they shake. After eighteen parts the places repeat further
// upstream.
export function seat(families) {
  const taken = new Set();
  const claim = (wanted) => {
    let i = 0;
    while (taken.has(i) || (wanted && SITES[i % SITES.length].kind !== wanted)) {
      if (++i > 4000) return claim(null);
    }
    taken.add(i);
    const lap = Math.floor(i / SITES.length);
    const site = SITES[i % SITES.length];
    return { ...site, x: site.x - 9 * lap, index: i };
  };
  const seats = [];
  families.forEach((family, i) => {
    if (family === "bass") seats[i] = claim("barge");
  });
  families.forEach((family, i) => {
    if (family) seats[i] ??= claim(null);
  });
  return seats;
}

// The k-th lantern of a part. Successive notes step across the spot by the
// golden ratio, so a fast run fans out instead of stacking up.
export function release(site, track, k) {
  const across = ((k * 0.61803398875 + hash(track, 7)) % 1) * 2 - 1;
  return {
    x: site.x + (hash(track * 131 + 17, k) - 0.5) * 1.5,
    y: site.y + hash(track * 131 + 29, k) * 0.5,
    z: site.z + across * site.across,
  };
}

// Firecracker strings and sparklers hang along the parapets of the bridges.
// Each small percussion part gets one string and its hits run along it. The
// upstream parapets come first: they face the camera for most of the song.
const STRINGS = [[1, -1], [0, -1], [1, 1], [2, -1], [0, 1], [2, 1]];
export function string(n) {
  const [which, side] = STRINGS[n % STRINGS.length];
  const bridge = BRIDGES[which];
  return { bridge, x: bridge.x + side * (bridge.width / 2 - 0.2), from: -RIVER + 2, to: RIVER - 2, phase: hash(n, 3) };
}
export function spark(line, k) {
  // Thirty-one places along the string, so a bar of sixteenths walks half of it.
  const t = (line.phase + k / 31) % 1;
  const z = mix(line.from, line.to, t);
  return { x: line.x, y: deck(line.bridge, z) + 1.6, z };
}

// Shells break over the open water downstream of the main bridge, where the
// whole town can see them. Each drum has its own patch of sky.
const SKIES = {
  shell: [
    { x: 96, z: 0, y: 42, wide: 34, deep: 11, tall: 8, radius: 19 },
    { x: -52, z: -3, y: 33, wide: 22, deep: 10, tall: 6, radius: 12 },
    { x: 150, z: 4, y: 50, wide: 26, deep: 12, tall: 8, radius: 16 },
  ],
  crackle: [
    { x: 74, z: -34, y: 49, wide: 36, deep: 8, tall: 9, radius: 9.5 },
    { x: 58, z: 34, y: 45, wide: 36, deep: 8, tall: 9, radius: 9 },
    { x: -20, z: -30, y: 52, wide: 30, deep: 8, tall: 8, radius: 8 },
  ],
  willow: [
    { x: 70, z: 0, y: 76, wide: 50, deep: 14, tall: 8, radius: 30 },
  ],
};
export function burst(kind, n, k) {
  const zones = SKIES[kind];
  const zone = zones[n % zones.length];
  const key = n * 977 + 13;
  return {
    x: zone.x + (hash(key, k) * 2 - 1) * zone.wide,
    y: zone.y + (hash(key + 1, k) * 2 - 1) * zone.tall,
    z: zone.z + (hash(key + 2, k) * 2 - 1) * zone.deep,
    radius: zone.radius * (0.85 + 0.3 * hash(key + 3, k)),
  };
}
