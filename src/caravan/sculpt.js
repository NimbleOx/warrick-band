import { farCamel, fineCamel } from "./camel.js";
import { lamplighter, lantern, staff } from "./lamplighter.js";
import { folk, KINDS } from "./townsfolk.js";

// Every figure that has to be carved, slowest first. Each job gives a list of
// [which, geometry]. It runs in a worker where there is one (sculptor.js).
export const COARSE = [2.3, 4.5];
export const JOBS = {
  lamplighter: () => [[0, lamplighter()], [1, lantern()], [2, staff()]],
  camel: () => [[0, fineCamel()]],
  ...Object.fromEntries([3, 2, 4, 5, 0, 6, 1].map((k) => [`folk${k}`, () => [[0, folk(k, 1)]]])),
  camels: farCamel,
  crowd: () => Array.from({ length: KINDS * COARSE.length }, (_, i) => [i, folk(i % KINDS, COARSE[Math.floor(i / KINDS)])]),
};

/** A job's geometries as plain arrays, which can be handed between threads. */
export const carve = (name) => JOBS[name]().map(([which, g]) => [which, Object.entries(g.attributes).map(([attribute, { array, itemSize }]) => [attribute, array, itemSize]), g.index?.array ?? null]);
