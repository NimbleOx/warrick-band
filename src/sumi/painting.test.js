import assert from "node:assert/strict";
import test from "node:test";
import { cast } from "./brushes.js";
import { BRUSH, ROWS, SAMPLES, compose, heights, land, pack, profile, settled } from "./painting.js";

const sps = 15 / 120;
const notes = (count, low, high, length = 2, every = 4) => Array.from({ length: count }, (_, i) => ({
  start: i * every, length, velocity: 0.8, midi: low == null ? null : low + ((i * 7) % (high - low + 1)),
}));
const band = () => [
  { name: "kick", kind: "hits", notes: notes(120, null, null, 0) },
  { name: "hat", kind: "hits", notes: notes(900, null, null, 0, 0.5) },
  { name: "sub", kind: "notes", notes: notes(100, 28, 40, 4) },
  { name: "strings", sample: "strings", kind: "notes", notes: notes(200, 55, 79, 2, 2) },
  { name: "pad", kind: "notes", notes: notes(20, 60, 72, 16, 24) },
  { name: "keys", sample: "piano", kind: "notes", notes: notes(160, 48, 84, 2, 3) },
  { name: "lead", kind: "notes", notes: notes(90, 67, 91, 3, 5) },
];
const paint = (tracks = band(), options = {}) => {
  const parts = cast(tracks);
  return { parts, ...compose(parts, { bars: 32, sps, seed: 7, flood: 20 * 16, ...options }) };
};

test("heights rank the pitches, so a narrow part still covers its whole subject", () => {
  const t = heights([{ midi: 60 }, { midi: 62 }, { midi: 60 }, { midi: 61 }, { midi: 62 }, { midi: 60 }]);
  assert.ok(t.every((x) => x >= 0 && x < 1));
  assert.ok(Math.max(t[0], t[2], t[5]) < t[3] && t[3] < Math.min(t[1], t[4]));
  assert.equal(new Set(t).size, 6);
});

test("every note is a stroke born on its own start, in its own part", () => {
  const { parts, strokes } = paint();
  parts.forEach((part, index) => {
    const played = part.notes.filter((n) => n.start < 32 * 16);
    const starts = new Map();
    for (const s of strokes) if (s.part === index) starts.set(s.born, (starts.get(s.born) ?? 0) + 1);
    for (const note of played) assert.ok(starts.get(note.start) >= 1, `${part.name} at ${note.start}`);
  });
  assert.ok(strokes.every((s) => s.born < 32 * 16 && Object.values(s).every((v) => typeof v !== "number" || Number.isFinite(v))));
});

test("pitch sets the height of a stroke and duration its length", () => {
  const { parts, strokes } = paint();
  const index = parts.findIndex((p) => p.family === "keys");
  const lines = strokes.filter((s) => s.part === index && s.water && s.keep > 0);
  const byStart = new Map(parts[index].notes.map((n) => [n.start, n.midi]));
  const high = lines.filter((s) => byStart.get(s.born) >= 72), low = lines.filter((s) => byStart.get(s.born) < 60);
  const mean = (list) => list.reduce((sum, s) => sum + s.y0, 0) / list.length;
  assert.ok(high.length > 5 && low.length > 5);
  assert.ok(mean(high) > mean(low) + 0.5);

  // Held notes and short ones in the same part: the held ones are longer leaves.
  const span = (s) => Math.hypot(s.x2 - s.x0, s.y2 - s.y0);
  const flute = { name: "flute", sample: "flute", kind: "notes",
    notes: notes(40, 60, 72, 3 / sps).concat(notes(40, 60, 72, 0.3 / sps).map((n) => ({ ...n, start: n.start + 1 }))) };
  const leaves = paint([flute]).strokes.filter((s) => s.brush === BRUSH.leaf);
  const average = (list) => list.reduce((sum, s) => sum + span(s), 0) / list.length;
  assert.ok(average(leaves.filter((s) => s.born % 4 === 0)) > average(leaves.filter((s) => s.born % 4 === 1)) * 1.15);
});

test("the painting only accumulates, and a seek lands on the same picture", () => {
  const { strokes } = paint();
  let before = 0;
  for (let bar = 0; bar <= 32; bar += 2) {
    const ink = settled(strokes, bar * 16);
    assert.ok(ink >= before);
    before = ink;
  }
  assert.equal(settled(strokes, 0), 0);
  assert.ok(settled(strokes, 32 * 16) > settled(strokes, 8 * 16) * 2);
  assert.deepEqual(paint().strokes, strokes);
});

test("a busy part wets the page without burying it", () => {
  const { parts, strokes } = paint();
  const hats = strokes.filter((s) => s.part === parts.findIndex((p) => p.family === "hats"));
  assert.equal(hats.length, 900);
  const kept = hats.filter((s) => s.keep > 0).length;
  assert.ok(kept > 100 && kept <= 480, `${kept} ripples stay`);
});

test("structure grows only as far as the notes need it", () => {
  const tracks = [{ name: "strings", sample: "strings", kind: "notes", notes: notes(3, 55, 57) }, { name: "sub", kind: "notes", notes: notes(8, 30, 34) }];
  const few = paint(tracks).strokes.filter((s) => s.brush === BRUSH.dry).length;
  tracks[0].notes = notes(200, 55, 79, 2, 2);
  const many = paint(tracks).strokes.filter((s) => s.brush === BRUSH.dry).length;
  assert.ok(few >= 1 && few < many);
});

test("colour arrives at the flood and not before", () => {
  const { strokes } = paint();
  const dawn = strokes.filter((s) => s.colour);
  assert.ok(dawn.length > 10);
  assert.ok(dawn.every((s) => s.born >= 20 * 16));
  assert.equal(paint(band(), { flood: null }).strokes.filter((s) => s.colour).length, 0);
});

test("ink is packed far to near with the mist between the sheets", () => {
  const { strokes } = paint();
  const sheets = pack(strokes);
  assert.equal(sheets.length, 5);
  assert.equal(sheets.reduce((sum, s) => sum + s.count, 0), strokes.length);
  const mist = strokes.filter((s) => s.brush === BRUSH.mist).length;
  assert.equal(sheets[1].count + sheets[3].count, mist);
  for (const { data, count } of sheets) {
    assert.equal(data.length, count * 20);
    for (let i = 1; i < count; i++) assert.ok(data[i * 20 + 6] >= data[(i - 1) * 20 + 6]);
  }
});

test("the land differs by song and its stencil matches the ridges", () => {
  const a = land(1), b = land(2);
  assert.equal(a.list.length, ROWS);
  assert.notEqual(a.rows.far0.height(3), b.rows.far0.height(3));
  assert.equal(land(1).rows.far0.height(3), a.rows.far0.height(3));
  const table = profile(a);
  assert.equal(table.length, ROWS * SAMPLES);
  assert.ok(Math.abs(table[SAMPLES / 2] - a.rows.far0.height(0.03125)) < 1e-4);
  // The far range stands above the lake; the banks sit below it.
  assert.ok(a.rows.far0.height(3.1) > 3 && a.rows.bankL.height(-8) < -2);
});

test("a song with only drums still builds its land from the kick", () => {
  const { parts, strokes } = paint([{ name: "kick", kind: "hits", notes: notes(200, null, null, 0, 2) }, { name: "snare", kind: "hits", notes: notes(100, null, null, 0, 4) }]);
  const kick = strokes.filter((s) => s.part === parts.findIndex((p) => p.family === "kick") && s.keep > 0);
  assert.deepEqual([...new Set(kick.map((s) => s.mask))].sort(), [0, 1, 2, 3, 4, 5, 6]);
});
