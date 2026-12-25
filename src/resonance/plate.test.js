import assert from "node:assert/strict";
import test from "node:test";
import { BANDS, FUNDAMENTAL, besselI, besselJ, figure, modes, peaks, pitchOf, profiles, response, shape, symmetry } from "./plate.js";

const list = modes();
const find = (n, s) => list.find((mode) => mode.n === n && mode.s === s);

test("Bessel functions agree with published values", () => {
  assert.ok(Math.abs(besselJ(0, 2.404825557695773)) < 1e-12); // its first zero
  assert.ok(Math.abs(besselJ(1, 1) - 0.4400505857449335) < 1e-12);
  assert.ok(Math.abs(besselJ(3, 10) - 0.0583793793051868) < 1e-12);
  assert.ok(Math.abs(besselI(0, 1) - 1.2660658777520084) < 1e-12);
  assert.ok(Math.abs(besselI(2, 3) - 2.2452124409299512) < 1e-10);
});

test("the free plate rings where Leissa's tables say it does", () => {
  // λ² for Poisson's ratio 0.3, Vibration of Plates (NASA SP-160), table 2.6.
  const table = [[2, 0, 5.358], [0, 1, 9.003], [3, 0, 12.439], [1, 1, 20.475], [4, 0, 21.835], [5, 0, 33.495], [2, 1, 35.26], [0, 2, 38.443]];
  for (const [n, s, expected] of table) {
    assert.ok(Math.abs(find(n, s).lambda ** 2 - expected) < 0.005, `mode (${n}, ${s})`);
  }
  assert.deepEqual(list.slice(0, 8).map(({ n, s }) => [n, s]), table.map(([n, s]) => [n, s]));
  assert.ok(list.length > 60);
  assert.ok(list.every((mode, i) => !i || mode.lambda >= list[i - 1].lambda));
});

test("each mode has the nodal circles it is named for", () => {
  for (const [n, s] of [[2, 0], [0, 1], [0, 2], [1, 2], [3, 1], [0, 4]]) {
    const mode = find(n, s);
    let crossings = 0, last = shape(mode, 0.03);
    for (let r = 0.04; r <= 1; r += 0.002) {
      const now = shape(mode, r);
      if (now * last < 0) crossings++;
      last = now;
    }
    assert.equal(crossings, s, `mode (${n}, ${s})`);
  }
});

test("modes are scaled to move the sand equally", () => {
  for (const mode of [find(2, 0), find(0, 3), find(7, 1)]) {
    let sum = 0, area = 0;
    for (let i = 0; i < 2000; i++) {
      const r = (i + 0.5) / 2000;
      sum += shape(mode, r) ** 2 * r * (mode.n ? 0.5 : 1);
      area += r;
    }
    assert.ok(Math.abs(sum / area - 1) < 0.01);
  }
  const table = profiles(list.slice(0, 3), 64);
  assert.equal(table.length, 3 * 64);
  assert.ok(Math.abs(table[64 + 63] - shape(list[1], 1)) < 1e-6);
  assert.ok(table.every(Number.isFinite));
});

test("a tone shakes the modes either side of it, in opposite phase", () => {
  const between = (pitchOf(list, 0) + pitchOf(list, 1)) / 2;
  const [first, second] = response(list, between);
  assert.deepEqual([first.mode, second.mode].sort(), [0, 1]);
  assert.ok(first.weight * second.weight < 0);
  assert.equal(Math.abs(first.weight), 1);
  // A mode is loudest on its own frequency.
  const [own, next] = response(list, pitchOf(list, 2));
  assert.equal(own.mode, 2);
  assert.ok(Math.abs(own.weight) === 1 && Math.abs(next.weight) < 0.5);
  // On a resonance that mode leads, and the next note draws another figure.
  assert.equal(response(list, pitchOf(list, 4) * 1.02)[0].mode, 4);
  const low = response(list, 41.2).map((p) => p.mode), high = response(list, 55).map((p) => p.mode);
  assert.notDeepEqual(low, high);
  assert.ok(Math.abs(pitchOf(list, 0) - FUNDAMENTAL) < 1e-9);
});

test("bass picks large figures and treble fine ones", () => {
  const coarse = response(list, 50)[0], fine = response(list, 2000)[0];
  assert.ok(list[coarse.mode].lambda < 5);
  assert.ok(list[fine.mode].lambda > 15);
  assert.ok(list[fine.mode].n + 2 * list[fine.mode].s > list[coarse.mode].n + 2 * list[coarse.mode].s);
});

test("locking keeps only the rosette of that order", () => {
  for (const hz of [45, 180, 900, 2500]) {
    for (const { mode } of response(list, hz, { order: 6, lock: 1 })) assert.equal(list[mode].n % 6, 0);
  }
  const half = response(list, 180, { order: 6, lock: 0.5 });
  assert.equal(half.length, 3);
});

function spectrumOf(tones, hzPerBin = 24000 / 2048, size = 2048) {
  const bins = new Float32Array(size).fill(-120);
  for (const [hz, db] of tones) {
    const centre = hz / hzPerBin;
    for (let bin = Math.floor(centre) - 2; bin <= Math.floor(centre) + 3; bin++) {
      bins[bin] = Math.max(bins[bin], db - 5 * (bin - centre) ** 2);
    }
  }
  return bins;
}

test("peaks finds the loudest tone in each band, between bins", () => {
  const hzPerBin = 24000 / 2048;
  const found = peaks(spectrumOf([[65.4, -30], [98, -45], [392, -38], [1568, -50]]), hzPerBin);
  assert.equal(found.length, BANDS.length);
  assert.ok(Math.abs(found[0].hz - 65.4) < 1.5);
  assert.ok(Math.abs(found[1].hz - 392) < 2);
  assert.ok(Math.abs(found[2].hz - 1568) < 3);
  assert.ok(found[0].level > found[1].level && found[1].level > found[2].level);
  assert.ok(found.every(({ level }) => level > 0 && level <= 1));
});

test("the loudest tone sets a symmetry the whole figure is held to", () => {
  const hzPerBin = 24000 / 2048;
  assert.equal(symmetry(list, new Float32Array(2048).fill(-120), hzPerBin), 0);
  const seen = new Set();
  for (const hz of [41.2, 49, 55, 65.4, 73.4, 82.4, 98, 110]) {
    const spectrum = spectrumOf([[hz, -28], [hz * 5, -40], [hz * 16, -50]]);
    const axes = symmetry(list, spectrum, hzPerBin);
    assert.ok(axes >= 2);
    seen.add(axes);
    // A mode outside it is let in only faintly.
    for (const { parts } of figure(list, spectrum, hzPerBin, { order: axes, lock: 0.9 })) {
      assert.equal(list[parts[0].mode].n % axes, 0, `${hz} Hz`);
    }
  }
  assert.ok(seen.size >= 3, "different notes, different stars");
});

test("silence drives nothing and a different chord draws a different figure", () => {
  const hzPerBin = 24000 / 2048;
  const quiet = figure(list, new Float32Array(2048).fill(-120), hzPerBin);
  assert.ok(quiet.every(({ drive }) => drive === 0));
  const one = figure(list, spectrumOf([[65.4, -28], [261.6, -35], [784, -44]]), hzPerBin);
  const other = figure(list, spectrumOf([[87.3, -28], [349.2, -35], [1047, -44]]), hzPerBin);
  assert.ok(one[0].drive > one[1].drive && one[1].drive > one[2].drive);
  assert.notDeepEqual(one.map((b) => b.parts[0].mode), other.map((b) => b.parts[0].mode));
  // The same sound always draws the same figure.
  assert.deepEqual(figure(list, spectrumOf([[65.4, -28]]), hzPerBin), figure(list, spectrumOf([[65.4, -28]]), hzPerBin));
});
