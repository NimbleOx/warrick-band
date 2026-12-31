// The city's measurements, and the places in it where the story happens. In
// the hull's own frame, in metres: +x is the bow, the sand is near y = 0.
export const LENGTH = 125; // half the hull
export const HOIST = -38; // where the crane stands
export const LEVEL = 12; // from one street up to the next
const lerp = (a, b, t) => a + (b - a) * t, tau = Math.PI * 2;
const v3 = (x, y, z) => ({ x, y, z });

/** The hull's lines at a place along it: half width, keel and deck heights. */
export function lines(x) {
  const s = x / LENGTH, fore = Math.max(0, s), aft = Math.max(0, -s);
  return {
    beam: 35 * (1 - 0.9 * fore ** 2.6 - 0.3 * aft ** 3),
    keel: 36 + 19 * fore ** 2.4 + 10 * aft ** 3,
    deck: 58 + 12 * fore ** 2.5 + 6 * aft ** 3,
  };
}
const deckAt = (x) => lines(x).deck, beamAt = (x) => lines(x).beam;

export const BEACON = v3(-70, 203.2, 0); // the flame, in the hull's frame
export const TOWER = { x: -70, base: 96, top: 197, wide: 7.2, narrow: 4.3, turns: 5.5 };
export const towerRadius = (y) => lerp(TOWER.wide, TOWER.narrow, ((y - TOWER.base) / (TOWER.top - TOWER.base)) ** 0.8);

// Places in the city where the story happens, in the hull's frame.
export const SPOTS = {
  /** Along the high street on the sunny side: u from the stern end to the works. */
  street: (u) => { const x = lerp(-103, -36, u); return v3(x, deckAt(-70) + LEVEL + 0.12, -(beamAt(x) - 13)); },
  /** Round and up the outside of the beacon tower. */
  stair: (u) => {
    const y = lerp(TOWER.base, TOWER.top, u), a = u * TOWER.turns * tau + 0.6, r = towerRadius(y) + 1.05;
    return v3(TOWER.x + r * Math.cos(a), y + 0.1, r * Math.sin(a));
  },
  /** On the gallery at the top, `a` round from the bow. */
  gallery: (a, r = 5.6) => v3(TOWER.x + r * Math.cos(a), TOWER.top + 0.5, r * Math.sin(a)),
  /** The basket on its rope: 0 on the sand, 1 at the rail. */
  hoist: (u) => v3(HOIST, lerp(4, 63, u), -(beamAt(HOIST) + 13)),
};

