import * as THREE from "three";
import { SLOTS, castStorm } from "./cast.js";
import { createScore } from "./score.js";
import { chart, route, shot } from "./flight.js";
import { createStorm } from "./storm.js";
import { createLens } from "./lens.js";
import { createAirship } from "./airship.js";
import { createBolts, createKites, createRain } from "./weather.js";
import { dice, strike } from "./bolts.js";
import { SUN, clamp, probe, ss } from "./world.js";

const RAD = Math.PI / 180;
// The shots in flight.js are blocked for a storm; this brings them in on the ship.
const NEAR = 0.55;
const { damp } = THREE.MathUtils;
const HUES = {
  fork: [[0.72, 0.82, 1], [1, 0.72, 0.96], [0.7, 1, 0.94]],
  deep: [[1, 0.5, 0.2], [1, 0.34, 0.52], [0.62, 0.5, 1], [1, 0.8, 0.4]],
  roll: [[1, 0.36, 0.14], [0.95, 0.22, 0.5]],
  churn: [[0.7, 0.1, 0.24], [0.36, 0.2, 0.9]],
  aurora: [[0.16, 1, 0.5], [0.5, 0.38, 1], [1, 0.28, 0.62]],
  curtain: [[0.5, 0.74, 1], [1, 0.74, 0.46], [0.8, 0.58, 1]],
};
// Where the luminous sheets hang ahead of the camera, by place: distances
// in km for the three ribbons, then how far above the ship they start and end.
const SHEETS = {
  approach: [[5, 7, 9], 1.2, 6], climb: [[2.2, 3.2, 4.2], 0.5, 3.2], eye: [[1.1, 1.5, 1.9], 1.4, 6.5],
  above: [[4, 6, 8], 1, 6], drift: [[5, 7, 9], 0.8, 5.5],
};

function soundLevel(spectrum, hzPerBin, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(50, 4 / 3, 0.01, 200);
  const scene = new THREE.Scene();
  const storm = createStorm(renderer);
  const lens = createLens(renderer);
  const veil = {
    clouds: { value: storm.target.textures[0] },
    depths: { value: storm.target.textures[1] },
    resolution: { value: new THREE.Vector2(1, 1) },
  };
  const ship = createAirship(veil);
  const bolts = createBolts(scene, veil);
  const kites = createKites(ship.root, veil);
  const rain = createRain(scene);
  scene.add(storm.sky, ship.root);

  let song, flight, score, parts = [], voices = {}, sps = 0.1;
  let disposed = false, width = 0, height = 0;
  let clock = 0, fury = 0.3, low = 0, air = 0, shade = 1;
  let lastStep = null, wasCalm = null, wasPlaying = null;
  let frames = 0, slow = 0, scale = 1;
  const target = new THREE.Vector3(), ray = new THREE.Vector3(), at3 = new THREE.Vector3();
  const sun = new THREE.Color(), sky = new THREE.Color(), deck = new THREE.Color();
  const flashes = Array.from({ length: 3 }, () => ({ at: new THREE.Vector3(), colour: new THREE.Vector3() }));
  // Where each fork and buried flash was put when its note struck.
  const struck = { fork: [], deep: [] };
  const drifting = { roll: new THREE.Vector3(), churn: new THREE.Vector3() };
  // With reduced motion the wide lights follow the music slowly, so a note
  // never switches a wall of cloud on in one frame.
  const eased = {};
  let easing = 0;
  const ease = (key, value) => (eased[key] = easing ? damp(eased[key] ?? 0, value, 3.5, easing) : value);

  // Drag to look round the ship; double-click to let the camera go back.
  const look = new THREE.Vector2();
  let hold;
  const redraw = () => { lastStep = null; };
  canvas.addEventListener("pointerdown", (e) => {
    hold = { x: e.clientX, y: e.clientY, from: look.clone() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!hold) return;
    look.x = clamp(hold.from.x - (e.clientX - hold.x) / canvas.clientWidth, -1, 1);
    look.y = clamp(hold.from.y + (e.clientY - hold.y) / canvas.clientHeight, -1, 1);
    redraw();
  });
  canvas.addEventListener("lostpointercapture", () => { hold = null; });
  canvas.addEventListener("dblclick", () => {
    look.set(0, 0);
    redraw();
  });
  // A restored context needs a fresh frame even while the song is stopped.
  canvas.addEventListener("webglcontextrestored", redraw);

  function recast(next, tracks) {
    const bars = next.info.length ?? 64;
    parts = castStorm(tracks);
    score = createScore(parts, bars, sps, !next.info.length);
    struck.fork.length = struck.deep.length = 0;
    for (let slot = 0; slot < 3; slot++) {
      bolts.hide(slot);
      kites.hide(slot);
    }
    redraw();
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    sps = 15 / next.info.bpm;
    flight = chart(next.info, bars);
    recast(next, []);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (current() && tracks) recast(next, tracks);
    } catch (error) {
      console.warn("Supercell couldn't read the tracks:", error);
    }
  }

  // Parts that share a slot play the same element together.
  function gather(sound) {
    voices = Object.fromEntries(Object.keys(SLOTS).map((kind) => [kind, []]));
    parts.forEach(({ kind, slot }, i) => {
      const s = sound.parts[i], held = voices[kind][slot];
      if (!held) voices[kind][slot] = { ...s, part: i };
      else {
        held.level = Math.max(held.level, s.level);
        held.attack = Math.max(held.attack, s.attack);
        held.notes = held.notes.concat(s.notes);
        if (s.last && (!held.last || s.last.age < held.last.age)) Object.assign(held, { last: s.last, pitch: s.pitch });
      }
    });
  }

  // The cloud that a point of the picture looks at (x and y from -1 to 1).
  function mark(x, y, bury) {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    return probe(camera.position.toArray(), ray.toArray(), 34, bury);
  }
  function along(x, y, distance) {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    return at3.copy(camera.position).addScaledVector(ray, distance).toArray();
  }

  function frame(f) {
    if (!f.w || !f.h || !flight) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    // Keep the still picture whole. Step the moving one down on a slow GPU
    // after a sustained dip below 28 fps, never for a single stall.
    if (at.playing && scale > 0.55) {
      slow += dt;
      if (++frames === 45) {
        if (slow > frames / 28) scale *= 0.78;
        frames = slow = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(1700000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * pixel), h = Math.round(f.h * pixel);
    if (w !== width || h !== height) {
      renderer.setSize(width = w, height = h, false);
      lens.resize(w, h);
      veil.resolution.value.set(w, h);
    } else if (!at.playing && at.step === lastStep && calm === wasCalm && wasPlaying === false) return;
    // After a seek the slow things (fury, shadow, drifting lights) start where they belong.
    const settle = lastStep == null || Math.abs(at.step - lastStep) > 12 ? 100 : f.dt;
    lastStep = at.step;
    wasCalm = calm;
    wasPlaying = at.playing;

    const length = song.info.length ?? Infinity;
    const step = clamp(at.step, 0, length * 16);
    const seconds = calm ? 0 : step * sps;
    if (!calm) clock += dt;
    const leg = flight(step, calm);
    const sound = score(step);
    gather(sound);
    const heard = at.playing ? f : {};
    low = damp(low, Math.max(sound.bass, soundLevel(heard.spectrum, f.hzPerBin, 24, 145)), calm ? 2 : 10, dt);
    air = damp(air, Math.max(sound.energy * 0.8, soundLevel(heard.spectrum, f.hzPerBin, 1500, 12000)), calm ? 2 : 8, dt);
    fury = damp(fury, leg.fury, 1.5, settle);
    easing = calm ? dt : 0;

    // The ship, riding the air a little.
    const { pos, yaw, pitch } = route(leg, seconds);
    const ride = calm ? 0 : 1;
    ship.root.position.set(pos[0], pos[1] + ride * 0.012 * Math.sin(clock * 0.7), pos[2]);
    ship.root.rotation.set(ride * 0.04 * Math.sin(clock * 0.43), -yaw, pitch + ride * 0.02 * Math.sin(clock * 0.6), "YZX");

    const view = shot(leg.place, leg.bar);
    if (import.meta.env.DEV && window.__view) Object.assign(view, window.__view);
    const az = yaw + Math.PI - (view.az + look.x * 70) * RAD;
    const el = clamp(view.el + look.y * 40, -80, 80) * RAD;
    camera.position.set(
      pos[0] + NEAR * view.dist * Math.cos(el) * Math.cos(az),
      pos[1] + NEAR * view.dist * Math.sin(el),
      pos[2] + NEAR * view.dist * Math.cos(el) * Math.sin(az));
    target.set(pos[0] + NEAR * view.ahead * Math.cos(yaw), pos[1] + NEAR * view.up, pos[2] + NEAR * view.ahead * Math.sin(yaw));
    camera.lookAt(target);
    camera.rotateZ(view.roll * RAD);
    camera.aspect = w / h;
    camera.fov = Math.min(100, view.fov * Math.max(1, (4 / 3) / camera.aspect));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    ship.setSize(h, camera.fov);

    const u = storm.uniforms;
    u.time.value = seconds;
    u.veil.value = leg.veil;
    u.ship.value.copy(ship.root.position);
    u.shipRange.value = camera.position.distanceTo(ship.root.position);
    u.swell.value = calm ? 0.2 * low : low;
    // The whole storm breathes with the mix: brighter air when it is loud.
    u.mood.value = 0.86 + 0.34 * air;
    storm.sky.material.uniforms.time.value = clock;
    storm.sky.material.uniforms.twinkle.value = ride;

    // Lightning forks strike where the camera can see cloud, high first.
    const lights = u.lights.value, glow = u.glow.value;
    for (let slot = 0; slot < 3; slot++) {
      const voice = voices.fork[slot], hit = voice?.last;
      glow[slot].set(0, 0, 0);
      flashes[slot].colour.set(0, 0, 0);
      if (!hit || hit.age > 1.6) {
        bolts.hide(slot);
        continue;
      }
      // With reduced motion each part keeps one place to glow in.
      const seed = calm ? 0 : hit.seed;
      let placed = struck.fork[slot];
      if (placed?.seed !== seed || placed.place !== leg.place) {
        const rng = dice(seed * 3 + slot);
        const x = (slot === 1 ? 0.15 : slot === 2 ? -0.55 : -0.2) + 0.75 * rng();
        let a, y;
        for (y = 0.65 + 0.2 * rng(); y > -0.8 && !a; y -= 0.3) a = mark(x * 0.9, y, 0.12);
        a ??= along(x, 0.3, 9);
        const b = mark(x * 0.9 + 0.5 * (rng() - 0.5), y - 0.1 - 0.35 * rng(), 0.1) ?? [a[0] + 2 * (rng() - 0.5), a[1] - 2.5, a[2] + 2 * (rng() - 0.5)];
        // A fork is a few kilometres long at most.
        const span = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (span > 3.5) for (let k = 0; k < 3; k++) b[k] = a[k] + (b[k] - a[k]) * 3.5 / span;
        ray.fromArray(a).sub(camera.position).normalize();
        placed = struck.fork[slot] = { seed, place: leg.place, a, b, light: at3.fromArray(a).addScaledVector(ray, 0.6).toArray() };
      }
      // A new swell takes over from the last one without a step down.
      const power = Math.max(hit.velocity * strike(hit.age, calm), calm && voice.before ? voice.before.velocity * strike(voice.before.age, true) : 0);
      const [r, g, b] = HUES.fork[slot];
      lights[slot].set(...placed.light, 0.62);
      glow[slot].set(r, g, b).multiplyScalar(5.5 * power);
      if (calm) bolts.hide(slot);
      else bolts.show(slot, hit.seed, placed.a, placed.b, glow[slot], 3.5);
      flashes[slot].at.fromArray(placed.light);
      flashes[slot].colour.copy(glow[slot]).multiplyScalar(0.3);
    }

    // Kicks and toms: a flash buried low in the cloud and a ring through it.
    const rings = u.rings.value, ringGlow = u.ringGlow.value;
    for (let n = 0; n < 2; n++) {
      // The kick has the first flash to itself; the toms share the second.
      let voice = voices.deep[0], slot = 0;
      if (n) {
        voice = null;
        for (let k = 1; k < 4; k++) {
          const other = voices.deep[k];
          if (other?.last && (!voice?.last || other.last.age < voice.last.age)) [voice, slot] = [other, k];
        }
      }
      const hit = voice?.last;
      glow[3 + n].set(0, 0, 0);
      ringGlow[n].set(0, 0, 0);
      if (!hit || hit.age > 2) continue;
      const seed = calm ? 0 : hit.seed;
      let placed = struck.deep[n];
      if (placed?.seed !== seed || placed.slot !== slot || placed.place !== leg.place) {
        const rng = dice(seed * 5 + slot);
        const x = n ? [0, -0.6, 0.1, 0.65][slot] + 0.2 * (rng() - 0.5) : 0.5 * (rng() - 0.5);
        const y = (n ? -0.25 - 0.3 * voice.pitch : -0.62) + 0.14 * (rng() - 0.5);
        const p = mark(x, y, 1) ?? mark(x, -0.85, 1) ?? [pos[0], pos[1] - 3, pos[2]];
        placed = struck.deep[n] = { seed, slot, place: leg.place, p };
      }
      const [r, g, b] = HUES.deep[slot];
      const swell = (h) => h ? h.velocity * 0.22 * Math.min(1, h.age / 0.12) * Math.exp(-h.age / 0.7) : 0;
      const flash = calm ? Math.max(swell(hit), swell(voice.before)) : hit.velocity * Math.exp(-hit.age / 0.17);
      lights[3 + n].set(...placed.p, 1.2);
      glow[3 + n].set(r, g, b).multiplyScalar(3.4 * flash);
      if (!calm) {
        rings[n].set(...placed.p, 0.2 + 2.4 * hit.age);
        ringGlow[n].set(r, g, b).multiplyScalar(1.3 * hit.velocity * Math.exp(-hit.age / 0.42));
      }
    }

    // The sub rolls a slow light along the deck; mid basses work the wall.
    const level = (kind, slot) => voices[kind][slot]?.level ?? 0;
    const rolling = ease("roll", Math.max(level("roll", 0), level("roll", 1)));
    const sweep = calm ? 0 : Math.sin(seconds * 0.23);
    const under = mark(0.6 * sweep, -0.7, 0.9) ?? [pos[0], -0.4, pos[2]];
    if (!drifting.roll.lengthSq() || drifting.roll.distanceTo(at3.fromArray(under)) > 8) drifting.roll.fromArray(under);
    drifting.roll.lerp(at3.fromArray(under), 1 - Math.exp(-settle * 1.5));
    lights[5].set(drifting.roll.x, drifting.roll.y, drifting.roll.z, 1.5);
    glow[5].fromArray(HUES.roll[level("roll", 1) > level("roll", 0) ? 1 : 0]).multiplyScalar(0.7 * (0.5 * rolling + 0.5 * low * (rolling > 0 ? 1 : 0.6)));

    const churning = ease("churn", Math.max(level("churn", 0), level("churn", 1)));
    const wall = mark(-0.55, 0.05, 1.1) ?? mark(0.55, 0.05, 1.1) ?? mark(0, -0.4, 1.1) ?? under;
    if (!drifting.churn.lengthSq() || drifting.churn.distanceTo(at3.fromArray(wall)) > 8) drifting.churn.fromArray(wall);
    drifting.churn.lerp(at3.fromArray(wall), 1 - Math.exp(-settle * 1.5));
    u.churn.value.set(drifting.churn.x, drifting.churn.y, drifting.churn.z, calm ? 0 : churning);
    lights[6].set(drifting.churn.x, drifting.churn.y, drifting.churn.z, 1.1);
    glow[6].fromArray(HUES.churn[level("churn", 1) > level("churn", 0) ? 1 : 0]).multiplyScalar(1.5 * churning);

    // Sheet lightning deep in the tower follows the live treble.
    const flicker = calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 9.1) * Math.sin(clock * 5.3 + 1);
    lights[7].set(3.9 * Math.sin(seconds * 0.11), 6 + 2.5 * Math.sin(seconds * 0.17), 3.9 * Math.cos(seconds * 0.11), 2.2);
    glow[7].set(0.5, 0.55, 1).multiplyScalar(air * fury * (0.25 + 1.1 * flicker * flicker));

    // Voices hang aurora ahead of the camera, pads hang rain.
    camera.getWorldDirection(ray);
    const ahead = Math.atan2(ray.z, ray.x);
    const [reach, foot, head] = SHEETS[leg.place];
    for (let k = 0; k < 6; k++) {
      const kind = k < 3 ? "aurora" : "curtain", slot = k % 3;
      const voice = voices[kind][slot];
      u.sheetGlow.value[k].set(0, 0, 0);
      const shine = ease(kind + slot, voice ? voice.level + (calm ? 0 : 0.7 * voice.attack) : 0);
      if (!voice || shine < 0.004) continue;
      const side = ((slot + (k < 3 ? 0 : 1)) % 3 - 1) * 0.42 + (k < 3 ? 0.1 : -0.1);
      const bearing = ahead + side;
      const turn = bearing + Math.PI / 2 + (slot - 1) * 0.5 + (k < 3 ? 0 : 0.3);
      u.sheetPlace.value[k].set(camera.position.x + reach[slot] * Math.cos(bearing), camera.position.z + reach[slot] * Math.sin(bearing),
        k < 3 ? pos[1] + foot : pos[1] - 2.6, k < 3 ? pos[1] + head : pos[1] + 2.4);
      u.sheetShape.value[k].set(Math.cos(turn), Math.sin(turn), voice.pitch, (k < 3 ? 0.1 : 3.1) + slot * 0.3);
      const [r, g, b] = HUES[kind][slot];
      u.sheetGlow.value[k].set(r, g, b).multiplyScalar(shine * (k < 3 ? 1.5 : 1.1));
    }

    // Light on the ship: what is left of the sun up here, the sky, the deck.
    shade = damp(shade, probe(pos, SUN, 26, 0) ? 0.06 : 1, 2, settle);
    const high = ss(0.5, 10.5, pos[1]);
    sun.setRGB(2.2 + 3 * high, 0.34 + 1.7 * high, 0.2 + 0.42 * high).multiplyScalar((0.1 + 0.9 * high) * shade * 0.2 * (1 - 0.8 * leg.veil));
    sky.setRGB(0.07, 0.075, 0.17).multiplyScalar(0.9 + 0.9 * high + 0.5 * air);
    deck.setRGB(0.03 + 0.02 * glow[5].x, 0.022 + 0.02 * glow[5].y, 0.05 + 0.02 * glow[5].z);
    for (let slot = 0; slot < 3; slot++) {
      const voice = voices.kite[slot];
      if (voice) kites.update(slot, (k) => score.trace(voice.part, step - k * 0.055 / sps), clock, calm);
    }
    ship.update({ time: clock, dt, calm, voices, energy: air, bass: low, flashes, sun, sky, deck });

    // Rain below the anvil, heavier with the fury of the section.
    const wet = { approach: 0.35, climb: 1, eye: 0.06, above: 0, drift: 0.04 }[leg.place];
    const r = rain.uniforms;
    r.time.value = clock;
    r.fall.value.set(-0.16 * Math.cos(yaw) - 0.05, -0.34, -0.16 * Math.sin(yaw));
    r.amount.value = wet * (0.2 + 0.5 * fury) * (1 - 0.5 * leg.veil);
    const gust = (slot) => ease("gust" + slot, voices.gust[slot] ? (calm ? 0.4 * voices.gust[slot].level : Math.max(voices.gust[slot].level * 0.6, voices.gust[slot].attack)) : 0);
    r.gust.value.set(gust(0), gust(1), 0, 0);
    const stones = (slot) => {
      const voice = voices.hail[slot];
      return voice?.last ? [calm ? 0.3 * voice.level : voice.attack, voice.last.seed] : [0, 0];
    };
    r.hail.value[0].set(...stones(0), ...stones(1));
    r.hail.value[1].set(...stones(2), ...stones(3));
    r.light.value.set(0.05 + 0.06 * sun.r, 0.055 + 0.06 * sun.g, 0.1 + 0.06 * sun.b).multiplyScalar(0.5 + air);
    r.flash.value.set(0, 0, 0);
    for (let k = 0; k < 5; k++) r.flash.value.addScaledVector(glow[k], 0.05);

    storm.render(camera, w, h);
    renderer.setRenderTarget(lens.frame);
    renderer.render(scene, camera);
    lens.render();
  }

  function dispose() {
    disposed = true;
    if (import.meta.env.DEV) delete window.__supercell;
    ship.dispose();
    bolts.dispose();
    kites.dispose();
    rain.dispose();
    storm.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (import.meta.env.DEV) {
    // Draw one frame on demand, for looking at the picture while the tab is
    // hidden and the browser has stopped animating it.
    window.__supercell = {
      draw(w = 960, h = 720, extra = {}) {
        lastStep = null;
        frame({ w, h, dpr: 1, dt: 1 / 60, calm: false, spectrum: null, hzPerBin: 1, ...extra });
      },
      shot(w, h, extra) {
        this.draw(w, h, extra);
        return canvas.toDataURL("image/jpeg", 0.9);
      },
      get parts() { return parts; },
      get voices() { return voices; },
      flight: (step) => flight?.(step),
      renderer, storm, scene, camera, lens, ship, setSong,
    };
  }
  return { setSong, frame, dispose };
}
