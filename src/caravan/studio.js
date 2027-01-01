import * as THREE from "three";
import { carve, JOBS } from "./sculpt.js";

// Carving everybody takes a few seconds of work, so it is shared out between
// workers while the page says it is loading, and the page stays alive. Done
// once; the figures are kept for the next time the view is opened.
function carved() {
  const names = Object.keys(JOBS), done = {}, hands = Math.min(4, Math.max(1, (navigator.hardwareConcurrency ?? 2) - 1), names.length);
  const queue = [...names];
  const hand = () => new Promise((finish) => {
    let worker = null, job = null;
    const here = () => {
      // No workers to be had: do what is left on this thread, a job at a time.
      worker?.terminate();
      if (job) done[job] = carve(job);
      job = queue.shift();
      if (job) setTimeout(here); else finish();
    };
    const next = () => {
      job = queue.shift();
      if (job) return worker.postMessage(job);
      worker.terminate();
      finish();
    };
    try {
      worker = new Worker(new URL("./sculptor.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data: [name, made] }) => { done[name] = made; job = null; next(); };
      worker.onerror = (event) => { event.preventDefault(); here(); };
      next();
    } catch { here(); }
  });
  return Promise.all(Array.from({ length: hands }, hand)).then(() => done);
}

const plain = await carved();
/** What was carved, by job: lists of [which, geometry]. */
export const FIGURES = Object.fromEntries(Object.entries(plain).map(([name, made]) => [name, made.map(([which, attributes, index]) => {
  const g = new THREE.BufferGeometry();
  for (const [attribute, array, size] of attributes) g.setAttribute(attribute, new THREE.BufferAttribute(array, size));
  if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
  return [which, g];
})]));
