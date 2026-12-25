import assert from "node:assert/strict";
import test from "node:test";
import { boat, bollard, person, POSES, post, stall, tree } from "./models.js";
import { mould } from "./mould.js";
import { lantern } from "./papers.js";
import { buildTown } from "./town.js";

function sound(model, name) {
  const { position, normal, st, paint, index } = model.raw();
  assert.ok(index.length > 0, `${name} is empty`);
  assert.ok(position.every(Number.isFinite), `${name} has a point that is not a number`);
  assert.ok(st.every(Number.isFinite), `${name} has a surface coordinate that is not a number`);
  let most = 0;
  for (const i of index) if (i > most) most = i;
  assert.ok(most < position.length / 3, `${name} points past its last vertex`);
  for (let i = 0; i < normal.length; i += 4) {
    const length = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) / 127;
    if (Math.abs(length - 1) > 0.02) assert.fail(`${name} has a normal of length ${length}`);
  }
  for (let i = 0; i < paint.length; i += 4) if (paint[i] > 12) assert.fail(`${name} has no such material: ${paint[i]}`);
}

test("every prop is sound at each level of detail, and each level is much lighter than the last", () => {
  const props = [
    ...POSES.map((pose) => [`person ${pose}`, (d) => person(pose, d)]),
    ...["willow", "maple", "blossom"].map((kind) => [`tree ${kind}`, (d) => tree(kind, d)]),
    ...["cabin", "open", "skiff", "barge"].map((kind) => [`boat ${kind}`, (d) => boat(kind, d)]),
    ["post", post], ["bollard", bollard], ["stall", stall],
  ];
  for (const [name, make] of props) {
    const levels = [0, 1, 2].map(make);
    levels.forEach((m, d) => sound(m, `${name}, level ${d}`));
    const [close, middle, far] = levels.map((m) => m.triangles);
    assert.ok(middle < close * 0.75 && far <= middle, `${name}: ${close} / ${middle} / ${far}`);
    assert.ok(close < 6000, `${name} is too heavy at ${close}`);
  }
});

test("each of the ten lanterns has a full model and a light one of the same size", () => {
  const height = (m) => {
    const { position } = m.raw();
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < position.length; i += 3) (low = Math.min(low, position[i])), (high = Math.max(high, position[i]));
    return high - low;
  };
  for (let shape = 0; shape < 10; shape++) {
    const full = lantern(shape), light = lantern(shape, 1);
    assert.ok([...full.raw().position, ...light.raw().position].every(Number.isFinite));
    assert.ok(light.triangles < full.triangles && light.triangles < 900, `${shape}: ${full.triangles} / ${light.triangles}`);
    assert.ok(Math.abs(height(full) - height(light)) < 0.25, `lantern ${shape} changes size`);
  }
});

test("the town is sound, and stays within its budget", () => {
  const { blocks, spots } = buildTown();
  const total = { always: 0, plain: 0, fine: 0 };
  blocks.forEach((block, i) => {
    for (const level of Object.keys(total)) {
      if (!block[level]?.triangles) continue;
      sound(block[level], `block ${i}, ${level}`);
      total[level] += block[level].triangles;
    }
  });
  assert.ok(total.always + total.plain < 220000, `${total.always + total.plain} triangles for the far town`);
  assert.ok(total.fine > 5 * total.plain && total.fine < 1500000, `${total.fine} triangles close up`);
  for (const [name, list] of Object.entries(spots)) {
    assert.ok(list.length > 0, `no ${name}`);
    for (const s of list) assert.ok([s.x, s.y, s.z].every(Number.isFinite), `${name} has no place`);
  }
});

test("a block has six faces that look outward", () => {
  const { position, normal } = mould().ink(2).block(0, 0, 0, 2, 2, 2, 0).raw();
  for (let i = 0; i < position.length / 3; i++) {
    const dot = position[i * 3] * normal[i * 4] + (position[i * 3 + 1] - 1) * normal[i * 4 + 1] + position[i * 3 + 2] * normal[i * 4 + 2];
    assert.ok(dot > 0, "a face looks inward");
  }
});
