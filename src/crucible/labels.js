import * as THREE from "three";
import { FAMILIES } from "./cast.js";
import "./crucible.css";

// Hover over a machine to see which instrument works it. Click or tap to pin
// the name and follow the part through the song.
export function createLabels(canvas, machines) {
  const label = document.createElement("span");
  label.hidden = true;
  label.className = "crucible-label";
  canvas.after(label);
  const projected = new THREE.Vector3();
  let hovered = null, pinned = null, shown = null, press = null, margin = 0;

  function locate(e) {
    const box = canvas.getBoundingClientRect();
    let nearest = null, distance = Infinity;
    for (const m of machines()) {
      if (m.left == null) continue;
      const d = Math.hypot(e.clientX - box.left - m.left, e.clientY - box.top - m.top);
      if (d < distance && d < Math.max(16, m.size * 1.2)) {
        distance = d;
        nearest = m;
      }
    }
    return nearest;
  }
  const down = (e) => { press = { x: e.clientX, y: e.clientY }; };
  const move = (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press = null;
    hovered = e.buttons || e.pointerType === "touch" ? null : locate(e);
    canvas.style.cursor = hovered ? "pointer" : "";
  };
  const leave = () => { hovered = null; };
  const click = (e) => {
    if (!press) return; // a camera drag
    press = null;
    const hit = locate(e);
    pinned = pinned === hit ? null : hit;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("click", click);

  return {
    locate,
    get focus() {
      return hovered ?? pinned;
    },
    clear() {
      hovered = pinned = shown = null;
      label.hidden = true;
      canvas.style.cursor = "";
    },
    update(camera) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      camera.updateMatrixWorld();
      for (const m of machines()) {
        projected.copy(m.anchor).applyMatrix4(camera.matrixWorldInverse);
        const depth = -projected.z;
        m.size = depth > 0.5 ? m.radius * h * camera.projectionMatrix.elements[5] * 0.5 / depth : 0;
        projected.applyMatrix4(camera.projectionMatrix);
        const seen = depth > 0.5 && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1;
        m.left = seen ? (0.5 + 0.5 * projected.x) * w : null;
        m.top = (0.5 - 0.5 * projected.y) * h;
      }
      const focus = hovered ?? pinned;
      const visible = focus && focus.left != null ? focus : null;
      if (shown !== visible) {
        shown = visible;
        label.hidden = !visible;
        if (visible) {
          label.textContent = visible.name + " · " + FAMILIES[visible.family].toLowerCase();
          label.style.setProperty("--tint", `rgb(${visible.hue.map((c) => Math.round(255 * c)).join(" ")})`);
          margin = 6 + label.offsetWidth / 2;
        }
      }
      if (visible) {
        const x = Math.max(margin, Math.min(w - margin, visible.left));
        const y = Math.max(30, visible.top - Math.min(60, visible.size) - 10);
        label.style.transform = `translate(calc(${x}px - 50%), calc(${y}px - 100%))`;
        label.style.setProperty("--level", (0.35 + 0.65 * visible.level).toFixed(2));
      }
    },
    dispose() {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("click", click);
      canvas.style.cursor = "";
      label.remove();
    },
  };
}
