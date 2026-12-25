import * as THREE from "three";
import { createShip } from "./ship.js";
import { createIntercepts } from "./intercepts.js";
import "./fleet.css";

// Each type has a distinct silhouette and exhaust spectrum, even when
// several parts belong to the same instrument family.
const escorts = {
  kite:   { scale: .77, color: "#43f1bd" },
  lancer: { scale: .81, color: "#ff6eac" },
  manta:  { scale: .68, color: "#aa78ff" },
  fork:   { scale: .79, color: "#ffb44c" },
  hammer: { scale: .78, color: "#ff603a" },
  dart:   { scale: .81, color: "#88d9ff" },
};
const preferred = {
  bass: "hammer", harmony: "manta", lead: "fork", drums: "hammer",
  keys: "kite", strings: "lancer", brass: "hammer", percussion: "dart",
};
const powered = { attack: .32, level: .61, lift: .22, pitch: .5 };
const forward = new THREE.Vector3(0, 0, 1);

// An instrument name follows its ship on hover or focus. Pin one with a tap
// so its response can be followed even when the camera is moving.
function labelFor(group, part, color) {
  const target = document.createElement("button");
  target.type = "button";
  target.setAttribute("aria-pressed", "false");
  target.style.setProperty("--jet", color);
  const tag = document.createElement("span");
  tag.textContent = part.label;
  target.append(tag);
  group.append(target);
  target.addEventListener("click", () => {
    const selected = group.querySelector('[aria-pressed="true"]');
    selected?.setAttribute("aria-pressed", "false");
    if (selected !== target) target.setAttribute("aria-pressed", "true");
  });
  return target;
}

function mark(vessel, w, h, x, y, span) {
  const { target, inset, ship } = vessel;
  const px = x * w, py = (1 - y) * h;
  const diameter = Math.max(38, span * .78);
  target.style.width = diameter + "px";
  target.style.height = diameter * .68 + "px";
  target.style.transform = `translate(${px}px,${py}px) translate(-50%,-50%)`;
  target.style.setProperty("--shift", (THREE.MathUtils.clamp(px, inset, w - inset) - px) + "px");
  target.style.setProperty("--signal", Math.min(1, ship.material.uniforms.drive.value).toFixed(2));
  target.classList.toggle("below", py < diameter * .34 + (w > 490 ? 63 : 34));
}

// Use the same camera and depth buffer as the flagship. Place each ship along
// the sightline to its moving mark and stagger the distances within each pair.
function steer(ship, chief, camera, pose, slot, time, note, calm) {
  const side = slot % 2 === 0 ? -1 : 1;
  const phase = slot * 2.4 + time * .63;
  const pitch = calm ? 0 : note.pitch - .5;
  const rise = calm ? 0 : note.lift;
  const drift = calm ? 0 : Math.sin(phase);
  const x = pose.wings[slot * 2] + .011 * drift - side * .019 * rise;
  const y = pose.wings[slot * 2 + 1] + .014 * drift + .067 * pitch + .045 * rise;
  const depth = camera.position.z * .58 + (37 + 4.3 * slot - 5 * rise + 1.6 * drift) / pose.fit;
  const height = 2 * depth * Math.tan(camera.fov * Math.PI / 360);
  ship.position.set((x - pose.x) * camera.aspect * height, (y - pose.y) * height, camera.position.z - depth);

  // Fan out gently about the flight direction. Correct for the oblique
  // viewing angle so that the outer pair's engines stay visible in wides.
  const sight = ship.userData.sight.subVectors(camera.position, ship.position).normalize();
  ship.quaternion.setFromUnitVectors(forward, sight).multiply(chief.quaternion);
  ship.rotateY(side * (.097 + .04 * drift));
  ship.rotateX(.07 + .17 * pitch + .15 * rise);
  ship.rotateZ(side * (.17 + .42 * rise) + .23 * pitch + .086 * drift);
  return { x, y, height };
}

export function createFleet(canvas, world, chief) {
  const intercepts = createIntercepts(world);
  const group = document.createElement("div");
  group.className = "horizon-fleet";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Fleet instruments");
  canvas.after(group);
  const unpin = () => group.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  canvas.addEventListener("pointerdown", unpin);
  group.addEventListener("keydown", e => {
    if (e.key === "Escape") unpin();
    if (e.code === "Space") e.stopPropagation();
  });
  let vessels = [];

  function clear() {
    for (const { ship } of vessels) {
      if (ship === chief) continue;
      world.remove(ship);
      ship.traverse(node => {
        node.geometry.dispose();
        node.material.dispose();
      });
    }
    group.replaceChildren();
    vessels = [];
    chief.material.uniforms.firing.value = 0;
  }

  function assign(parts, bars, sps, loop) {
    clear();
    intercepts.assign(parts, bars, sps, loop);
    const available = new Set(Object.keys(escorts));
    vessels = parts.map((part, index) => {
      let ship = chief;
      let color = "#45acff";
      if (index) {
        const type = preferred[part.role];
        const model = available.has(type) ? type : available.values().next().value;
        available.delete(model);
        ship = createShip(model);
        ship.scale.setScalar(escorts[model].scale);
        color = escorts[model].color;
        ship.userData.sight = new THREE.Vector3();
        world.add(ship);
      }
      ship.material.uniforms.exhaustColor.value.set(color);
      return { ship, part, target: labelFor(group, part, color) };
    });
    // Measure the names only on a cast change. Never read layout during flight.
    for (const vessel of vessels) vessel.inset = vessel.target.firstChild.offsetWidth / 2 + 6;
  }

  function update(camera, pose, w, h, step, time, playing, calm) {
    const light = chief.material.uniforms;
    const parked = !playing && step === 0;
    // Keep the flagship's attitude as a common reference while each wingman
    // banks to its own phrase. The flagship takes its cue last.
    for (let i = vessels.length - 1; i >= 0; i--) {
      const { ship, part } = vessels[i];
      const note = parked ? powered : part.sample(step);
      const u = ship.material.uniforms;
      u.firing.value = 0;
      u.sun.value.copy(light.sun.value);
      u.heat.value = light.heat.value;
      u.calm.value = calm;
      u.drive.value = calm ? .29 + note.lift * .48 : .095 + note.attack * .94 + .52 * note.level;
      if (i === 0) {
        if (!calm) {
          ship.rotateX((note.pitch - .5) * .14 + note.lift * .085);
          ship.rotateZ((note.pitch - .5) * .19 - note.lift * .135);
        }
        mark(vessels[i], w, h, pose.x, pose.y, h * 13.6 / camera.position.z);
      } else {
        const { x, y, height } = steer(ship, chief, camera, pose, i - 1, time, note, calm);
        mark(vessels[i], w, h, x, y, h * 9 * ship.scale.x / height);
      }
    }
    intercepts.update(vessels, camera, pose, step, playing && !calm);
  }

  function dispose() {
    clear();
    canvas.removeEventListener("pointerdown", unpin);
    group.remove();
  }
  return { assign, update, dispose };
}
