// A worker: told a job's name, it carves it and sends the arrays back.
import { carve } from "./sculpt.js";

self.onmessage = ({ data: name }) => {
  const made = carve(name);
  self.postMessage([name, made], made.flatMap(([, attributes, index]) => [...attributes.map(([, array]) => array.buffer), ...(index ? [index.buffer] : [])]));
};
