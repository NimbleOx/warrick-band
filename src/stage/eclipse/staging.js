// Block the concert for a low, front-of-house camera. Each section has a
// footprint in metres, a side preference and a preferred depth (0–1).
const SPOTS = {
  drums:       [2.36,  0,    1],
  orchestra:   [2.62, -0.6,  1],
  percussion:  [1.55,  0.62, 1],
  shaker:      [1.08, -0.55, 0.88],
  strings:     [1.13,  0.56, 0.55],
  cello:       [1.16,  0.61, 0.5],
  upright:     [1.34,  0.94, 0.36],
  harp:        [1.56, -0.94, 0.56],
  mallets:     [1.74, -0.35, 0.3],
  marimba:     [2.25, -0.45, 0.36],
  vibraphone:  [1.74, -0.36, 0.26],
  kalimba:     [1.03,  0.16, 0],
  keys:        [1.46, -0.68, 0.42],
  "bass-synth": [1.26,  0.69, 0.4],
  piano:       [2.76, -1,    0.56],
  harpsichord: [2.52, -1,    0.56],
  organ:       [1.9,  -0.85, 0.58],
  guitar:      [1.38, -0.34, 0],
  bass:        [1.44,  0.51, 0.16],
  "second-bass": [1.44, -0.51, 0.16],
  wind:        [1.02,  0.28, 0.12],
  trombone:    [1.06, -0.24, 0.13],
  horn:        [1.03, -0.12, 0.32],
  violin:      [1.18,  0,    0],
  voice:       [1.03,  0,    0],
};

const piano = (part) => part.model === "piano" || part.model === "harpsichord";
const width = (line) => line.reduce((sum, p) => sum + p.wide, 0);
const sq = (n) => n * n;

// Assign sections as units. Keep the kit upstage, the principal downstage
// and avoid both a solid wall at the front and a long thin line at the rear.
function rowsFor(groups, tiers, total) {
  let plans = [{ lines: Array.from({ length: tiers }, () => []), cost: 0 }];
  for (const [index, group] of groups.entries()) {
    const next = [];
    const { part, depth } = group[0];
    for (const plan of plans) {
      for (let row = 0; row < tiers; row++) {
        if (row < tiers - 1 && part.role === "drums") continue;
        const lines = plan.lines.slice();
        lines[row] = lines[row].concat(group);
        if (lines.filter((line) => !line.length).length > groups.length - index - 1) continue;
        const distance = row / (tiers - 1) - depth;
        const excess = Math.max(0, width(lines[row]) - total / tiers - (row ? 1.4 : 0.65));
        const cost = plan.cost + sq(distance) * (depth === 0 || part.role === "orchestra" ? 7 : 3) + 4 * sq(excess);
        next.push({ lines, cost });
      }
    }
    plans = next.sort((a, b) => a.cost - b.cost).slice(0, 80);
  }
  return plans.filter(({ lines }) => lines.every((line) => line.length)).slice(0, 8);
}

// Approximate the projected silhouette at the plane of the front row.
// In particular, the drummer sits behind the kit, a pianist is at one end
// of the instrument, and an upright's scroll reaches above its player.
function projection(seat, x, tier, scale) {
  const { part } = seat;
  const seated = piano(part) || ["harp", "strings", "cello", "drums"].includes(part.role) ||
    ["rhodes", "wurlitzer", "organ", "harmonium"].includes(part.model);
  const head = x + (piano(part) ? -0.74 : part.role === "harp" ? -0.22 : 0);
  return {
    x, head: head * scale, centre: x * scale,
    y: (seated ? 1.27 : 1.64) + tier * 0.66,
    role: part.role, tall: piano(part) ? 1.15 : part.role === "harp" ? 0.6 : 0,
    span: part.role === "drums" ? 0.78 : part.role === "orchestra" ? 0.82 : 0.39,
  };
}

function overlap(front, rear) {
  const dx = Math.abs(front.head - rear.head);
  // Strongly avoid covering a face, then favour room around active hands
  // and a clear view of the kick drum through a break in the line.
  const clear = Math.max(0, rear.y - front.y - 0.25);
  let cost = 14 * sq(Math.max(0, 0.55 - dx - clear * 0.36));
  cost += 2.6 * sq(Math.max(0, rear.span + 0.29 - dx - clear * 0.28));
  if (rear.role === "keys" && !rear.tall) cost += 5 * sq(Math.max(0, 1.04 - dx - clear * 0.36));
  if (front.tall) cost += 13 * sq(Math.max(0, front.tall + 0.32 - Math.abs(front.centre - rear.head) - clear * 0.56));
  if (front.role === "upright") cost += 7 * sq(Math.max(0, 0.67 - Math.abs(front.head + 0.26 - rear.head)));
  if (rear.role === "drums") cost += 2 * sq(Math.max(0, 0.72 - Math.abs(front.centre - rear.centre)));
  return cost;
}

// Try a horizontal offset and one break in the line. Give a small
// preference to a centred group, with more latitude for a soloist.
function fitRow(line, row, placed, frame) {
  const size = width(line);
  const scale = frame / (frame + row * 1.9);
  let best = Infinity;
  for (let cut = 0; cut < line.length; cut++) {
    if (cut && row === placed.length - 1 && line.length > 2) continue;
    if (cut && line[cut].part === line[cut - 1].part) continue;
    for (const gap of cut ? [0.48, 0.94, 1.36] : [0]) {
      for (let step = -6; step <= 6; step++) {
        const shift = step * 0.17;
        const extent = (size + gap + 2 * Math.abs(shift)) * scale;
        let score = (line.length > 2 ? 2.4 : 0.75) * sq(shift) + 1.8 * sq(Math.max(0, extent - frame * 0.7)) + 0.13 * sq(gap);
        const trail = [];
        let x = shift - (size + gap) / 2;
        for (let i = 0; i < line.length; i++) {
          const seat = line[i];
          if (i === cut) x += gap;
          const p = projection(seat, x + seat.wide / 2, row, scale);
          if (p.role === "drums") score += 0.86 * sq(p.centre);
          if (line.length > 2) score += 0.2 * sq(p.centre / line.length);
          if (p.role === "voice" || p.role === "violin") score += 0.82 * sq(p.head);
          for (let k = 0; k < placed.length; k++) {
            if (k === row) continue;
            for (const other of placed[k]) score += k > row ? overlap(p, other) : overlap(other, p);
          }
          trail.push(p);
          x += seat.wide;
        }
        if (score < best) {
          best = score;
          placed[row] = trail;
        }
      }
    }
  }
  return best;
}

function arrange({ lines, cost }, frame) {
  const placed = lines.map(() => []);
  // Fit the backline first, then refine it once the foreground is in place.
  for (let pass = 0; pass < 2; pass++) {
    for (let row = lines.length - 1; row >= 0; row--) {
      const score = fitRow(lines[row], row, placed, frame);
      if (pass === 1) cost += score * 0.56;
    }
  }
  return { lines, placed, score: cost };
}

export function seatEclipse(parts) {
  const groups = parts.map((part) => {
    const [wide, side, depth] = SPOTS[part.id] ?? SPOTS[part.model] ?? SPOTS[part.role] ?? SPOTS.wind;
    return Array.from({ length: part.players }, (_, index) => ({ part, index, wide, side, depth }));
  });
  const seats = groups.flat();
  if (!seats.length) return { seats, rows: [0], wide: 3.2, risers: [] };
  const total = width(seats);
  const tiers = groups.length < 2 ? 1 : (seats.length >= 7 || total > 9.7) && groups.length >= 3 ? 3 : 2;
  const frame = Math.max(6.7, (total / tiers + 1.44) / 0.7);
  const plans = tiers === 1 ? [{ lines: [seats], cost: 0 }] : rowsFor(groups.sort((a, b) => a[0].side - b[0].side), tiers, total);
  const { lines, placed } = plans.map((plan) => arrange(plan, frame)).sort((a, b) => a.score - b.score)[0];
  const rows = lines.map((_, row) => row);
  const risers = [];
  for (const row of rows) {
    const line = lines[row];
    const z = (tiers === 1 ? 0 : 1.35) - 1.98 * row;
    const y = row * (tiers === 3 ? 0.46 : 0.38);
    for (const [i, seat] of line.entries()) {
      seat.row = row;
      seat.x = placed[row][i].x;
      // A duo needs room for a bass neck across the gap, even with no
      // other players on either side to spread out the formation.
      if (seats.length === 2 && tiers === 2) seat.x = row ? 0.63 : -0.78;
      seat.y = y;
      seat.z = z - (row === 0 ? Math.min(0.42, sq(seat.x) * 0.065) : 0);
      seat.yaw = Math.atan2(-seat.x, piano(seat.part) ? 17 : 7);
    }
    if (row) {
      const left = line[0].x - line[0].wide / 2;
      const right = line.at(-1).x + line.at(-1).wide / 2;
      risers.push([(left + right) / 2, z + 0.12, right - left, 1.96, y, 0]);
    }
  }
  const wide = Math.max(3.2, ...seats.map((s) => 2 * Math.abs(s.x) + s.wide));
  return { seats, rows, wide, risers };
}
