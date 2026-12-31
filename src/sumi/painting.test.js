import assert from "node:assert/strict";
import test from "node:test";
import { cast } from "./brushes.js";
import { FIELD, HORIZON, LAYERS, survey } from "./land.js";
import { PASS, STRIDE, assign, design, pack, timetable, upTo } from "./painting.js";

// A stand-in for the ray-marched study: flat hills under a curve, a lake
// below the horizon, banks in the corners.
const W = 128, H = 96;
function study() {
  const inside = {
    sky: () => true, far: (x, y) => y > HORIZON && y < 1.6 + Math.sin(x), peaks: (x, y) => y > HORIZON && y < 1 + 3 * Math.cos(x * 0.5),
    lake: (x, y) => y < HORIZON, shore: (x, y) => Math.abs(x) > 1.8 && y > -2.4 && y < -1 + 0.1 * Math.abs(x), near: (x, y) => y < -3.4 + 0.12 * Math.abs(x) ** 1.4 && Math.abs(x) > 1.5,
  };
  const layers = {};
  LAYERS.forEach((id, k) => {
    const colour = new Uint8Array(W * H * 4), run = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = ((i + 0.5) / W * 2 - 1) * FIELD.x, y = ((j + 0.5) / H * 2 - 1) * FIELD.y, o = (j * W + i) * 4;
      colour.set([90 + k * 20, 120, 160 - k * 15, inside[id](x, y) ? 255 : 0], o);
      const steep = id === "peaks" || id === "far";
      run.set([steep ? 128 : 255, steep ? 0 : 128, (i * 37 + j * 61) % 256, k * 40], o);
    }
    layers[id] = { colour, run };
  });
  return { w: W, h: H, layers };
}

const land = survey({ title: "Test", tags: ["epic"] });
const sps = 15 / 120, bars = 40, form = { bars, sps, peak: 26, outro: 36, seed: 3 };
const notes = (count, low, high, length = 2, every = 4, from = 0) => Array.from({ length: count }, (_, i) => ({
  start: from + i * every, length, velocity: 0.8, midi: low == null ? null : low + ((i * 7) % (high - low + 1)),
}));
const band = () => [
  { name: "kick", kind: "hits", notes: notes(160, null, null, 0) },
  { name: "hat", kind: "hits", notes: notes(1200, null, null, 0, 0.5) },
  { name: "sub", kind: "notes", notes: notes(150, 28, 40, 4) },
  { name: "strings", sample: "strings", kind: "notes", notes: notes(300, 55, 79, 2, 2) },
  { name: "keys", sample: "piano", kind: "notes", notes: notes(200, 48, 84, 2, 3) },
  { name: "trumpet", sample: "trumpet", kind: "notes", notes: notes(12, 60, 72, 4, 4, 28 * 16) },
];
const plan = design(study(), land);
const paint = (tracks = band()) => {
  const parts = cast(tracks);
  return { parts, strokes: assign(plan.map((s) => ({ ...s })), parts, form) };
};
const own = (strokes) => strokes.filter((s) => !s.touch);

test("the plan covers every sheet and works from drawing to light", () => {
  for (const id of LAYERS) assert.ok(plan.some((s) => s.layer === id), id);
  for (const pass of Object.values(PASS)) assert.ok(plan.filter((s) => s.pass === pass).length > 100, `pass ${pass}`);
  for (const area of ["tree", "leaves", "village", "boat", "birds", "sun", "glints", "drawing", "grove"]) assert.ok(plan.some((s) => s.area === area), area);
  assert.ok(plan.every((s) => s.p.length === 8 && s.p.every(Number.isFinite) && s.w > 0 && s.alpha > 0 && s.colour.length === 3));
});

test("the whole picture is painted by the end, whoever is playing", () => {
  const casts = [band(), [{ name: "kick", kind: "hits", notes: notes(80, null, null, 0, 8) }], [{ name: "piano", sample: "piano", kind: "notes", notes: notes(300, 36, 84, 2, 2) }],
    [{ name: "sub", kind: "notes", notes: notes(4, 30, 34, 32, 40, 200) }]];
  for (const tracks of casts) {
    const { strokes } = paint(tracks);
    assert.equal(own(strokes).length, plan.length);
    assert.ok(strokes.every((s) => s.born >= 0 && s.born + s.dur <= bars * 16));
  }
});

test("every note of every track puts a brush to the paper on its beat", () => {
  const { parts, strokes } = paint();
  parts.forEach((part, index) => {
    const starts = new Set(strokes.filter((s) => s.part === index).map((s) => s.born));
    for (const note of part.notes) if (note.start < bars * 16) assert.ok(starts.has(note.start), `${part.name} at ${note.start}`);
    assert.ok(own(strokes).some((s) => s.part === index), `${part.name} paints something of its own`);
  });
});

test("ink comes first, colour early, and the light waits for the last big entrance", () => {
  const { strokes } = paint();
  const mean = (pass) => { const list = own(strokes).filter((s) => s.pass === pass); return list.reduce((sum, s) => sum + s.born, 0) / list.length / 16; };
  const order = Object.values(PASS).map(mean);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `pass ${i}`);
  assert.ok(own(strokes).filter((s) => s.pass === PASS.wash).some((s) => s.born < 4 * 16));
  assert.ok(own(strokes).filter((s) => s.pass === PASS.light).every((s) => s.born >= form.peak * 16 - 16));
  // Something is always being painted.
  for (let bar = 0; bar < form.outro - 1; bar += 2) {
    assert.ok(own(strokes).some((s) => s.born >= bar * 16 && s.born < (bar + 2) * 16), `bars ${bar} to ${bar + 2}`);
  }
});

test("higher notes work higher on the page", () => {
  const { parts, strokes } = paint();
  const index = parts.findIndex((p) => p.family === "strings"), pitch = new Map(parts[index].notes.map((n) => [n.start, n.midi]));
  const at = (test) => {
    const list = own(strokes).filter((s) => s.part === index && s.area === "leaves" && pitch.has(s.born) && test(pitch.get(s.born)));
    return list.reduce((sum, s) => sum + s.p[1], 0) / list.length;
  };
  assert.ok(at((m) => m >= 71) > at((m) => m <= 62) + 0.3);
});

test("the same song paints the same picture", () => {
  assert.deepEqual(paint().strokes, paint().strokes);
  assert.deepEqual(design(study(), land), plan);
});

test("the timetable keeps its order however short the song", () => {
  for (const [b, peak, outro] of [[176, 104, 160], [32, 20, 30], [12, 7, 11]]) {
    const windows = timetable({ bars: b, peak, outro });
    for (let i = 0; i < windows.length; i++) {
      assert.ok(windows[i][1] > windows[i][0]);
      if (i) assert.ok(windows[i][0] >= windows[i - 1][0]);
    }
    assert.ok(windows.at(-1)[1] <= b);
  }
});

test("packed sheets run in time and can be entered anywhere", () => {
  const { strokes } = paint(), pages = pack(strokes);
  assert.equal(LAYERS.reduce((sum, id) => sum + pages[id].count, 0), strokes.length);
  for (const id of LAYERS) {
    const { data, born, longest, count } = pages[id];
    assert.equal(data.length, count * STRIDE);
    assert.ok(longest > 0);
    for (let i = 1; i < count; i++) assert.ok(born[i] >= born[i - 1]);
    assert.equal(upTo(born, -1), 0);
    assert.equal(upTo(born, 1e9), count);
    const k = upTo(born, 200);
    assert.ok(k === count || born[k] > 200);
    assert.ok(k === 0 || born[k - 1] <= 200);
  }
});
