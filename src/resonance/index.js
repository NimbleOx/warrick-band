import * as THREE from "three";
import { PETALS, PLATE, ROOF, clamp, damp, glyphTexture, lerp, noiseTexture, smoothstep } from "./hall.js";
import { createWorld } from "./glsl.js";
import { createSand } from "./sand.js";
import { createFloor } from "./floor.js";
import { createTemple, stoneMaterials } from "./temple.js";
import { createStones } from "./stones.js";
import { createAir } from "./air.js";
import { createLens } from "./lens.js";
import { frameShot, hides } from "./camera.js";
import { createScore, density } from "./score.js";
import { busiest } from "./cast.js";
import { plan } from "./shots.js";

// The sun stands behind the hall and to the right of the entrance, so the
// shafts lean towards a camera coming in. The first slot to open points at it.
const AZIMUTH = 2.5;
// The order the roof slots slide open in, first to last.
const OPENING = [0, 7, 4, 10, 2, 8, 5, 11, 1, 6, 9, 3];
// Render size, steps through the air and sand grid for each quality tier.
const TIERS = [
  { pixels: 1900000, air: 36, grid: 256 },
  { pixels: 1150000, air: 24, grid: 256 },
  { pixels: 700000, air: 14, grid: 192 },
];

export function createScene(canvas, feeds) {
  canvas.classList.add("resonance");
  canvas.style.touchAction = "pan-y";
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(50, 4 / 3, 0.2, 1800);
  const scene = new THREE.Scene();
  const shadows = new THREE.Scene();
  const grain = noiseTexture();
  const glyphs = glyphTexture();
  const world = createWorld(grain);
  const sand = createSand(renderer);
  const floor = createFloor(world, sand, glyphs);
  const materials = stoneMaterials(world, glyphs);
  const temple = createTemple(world, glyphs, materials);
  const stones = createStones(world, materials);
  const air = createAir(world, floor.uniforms);
  const lens = createLens(renderer, world);
  scene.add(...temple.objects, floor.mesh, stones.mesh, air.group);
  shadows.add(...temple.shadows, stones.shadow);
  stones.set([]);

  // One map of what the sun can see, for every surface and the air itself.
  const shadow = new THREE.WebGLRenderTarget(2048, 2048);
  shadow.depthTexture = new THREE.DepthTexture(2048, 2048);
  world.shadowMap.value = shadow.depthTexture;
  const sunView = new THREE.OrthographicCamera(-27, 27, 27, -27, 10, 140);

  let song, score, film, focus = [];
  let disposed = false;
  let time = 0, tier = 0, frames = 0, seconds = 0;
  let jolt = 0, tremor = 0;
  const synthetic = new Float32Array(512);
  const drag = new THREE.Vector2();
  let held = null;
  const press = (e) => {
    held = { x: e.clientX, y: e.clientY, from: drag.clone() };
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!held) return;
    drag.x = clamp(held.from.x - (e.clientX - held.x) / canvas.clientWidth, -1, 1);
    drag.y = clamp(held.from.y + (e.clientY - held.y) / canvas.clientHeight, -1, 1);
  };
  const release = () => { held = null; };
  const recentre = () => drag.set(0, 0);
  // The card can drop the context under a heavy page. three.js rebuilds its
  // own resources on the next frame; the sand has to be laid again.
  const restored = () => sand.reset();
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("dblclick", recentre);
  canvas.addEventListener("webglcontextrestored", restored);

  function cast(tracks, bars) {
    score = createScore(song, tracks, bars);
    film = plan(song.info, bars, tracks.length ? density(tracks, bars) : null);
    stones.set(score.parts);
    air.cast(stones.standing);
    // Each shot across the sand faces whoever has the most to play in it.
    let last = -1;
    focus = film.shots.map((shot) => {
      if (shot.kind !== "across") return -1;
      const pick = busiest(score.parts, shot.start, shot.end, last);
      if (pick >= 0) last = pick;
      return pick;
    });
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    cast([], bars);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (current() && tracks) cast(tracks, bars);
    } catch (error) {
      console.warn("Resonance couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !score) return;
    const pinned = import.meta.env.DEV && window.__where;
    const at = pinned || feeds.where();
    const { dt } = f;
    const calm = f.calm || (import.meta.env.DEV && window.__calm === true);
    time += dt * (calm ? 0.3 : 1);
    const notes = score(at.step, at.sps);
    const cut = film.at(at.step);

    // A slow card steps the picture down, after a sustained dip and never
    // for a single stall.
    if (at.playing && tier < TIERS.length - 1) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 27) tier++;
        frames = seconds = 0;
      }
    }
    const quality = TIERS[(import.meta.env.DEV ? window.__tier : null) ?? tier];
    sand.resize(quality.grid);
    lens.quality(quality.air);

    // The live sound draws the figure. With no audio running (before the
    // first Play, or seeking with Play off) the notes written at this
    // position stand in for it.
    let spectrum = f.spectrum, hzPerBin = f.hzPerBin;
    if (!spectrum || !at.playing || pinned) {
      hzPerBin = 24000 / 2048;
      spectrum = score.spectrum(at.step, at.sps, synthetic, hzPerBin);
    }
    const live = at.playing && !calm ? 1 : 0;
    jolt = Math.max(live * notes.jolt.level, jolt * Math.exp(-dt * 9));
    tremor = damp(tremor, live * notes.tremor.level, 12, dt);
    const snare = notes.ring.hits;
    const ringRadius = 0.05 + 0.95 * (1 - Math.exp(-snare[0] * 2.4));
    const ringForce = live * snare[1] * Math.exp(-snare[0] * 2.2);
    sand.step({
      spectrum, hzPerBin, dt, calm, lock: cut.lock, sharp: cut.stir, blur: cut.blur, jolt, tremor,
      ring: { radius: ringRadius, width: 0.07, strength: ringForce },
    });
    floor.update();

    // The day: the sun climbs towards the climax and the roof lets more of
    // it in, one slot at a time and then all at once.
    const elevation = lerp(0.93, 1.36, cut.day);
    const azimuth = AZIMUTH - 0.22 * cut.day;
    world.sunDir.value.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
    world.sunColor.value.setRGB(lerp(4.2, 3.7, cut.day), lerp(2.7, 3.1, cut.day), lerp(1.4, 2.3, cut.day));
    world.skyColor.value.setRGB(lerp(0.36, 0.3, cut.day), lerp(0.46, 0.5, cut.day), lerp(0.7, 0.86, cut.day));
    world.hazeColor.value.setRGB(lerp(1.15, 1, cut.day), lerp(0.78, 0.86, cut.day), lerp(0.5, 0.7, cut.day));
    world.bounceColor.value.copy(world.sunColor.value).multiply({ r: 0.19, g: 0.145, b: 0.09 });
    let slotsOpen = 0;
    for (let k = 0; k < PETALS; k++) {
      const amount = smoothstep(cut.slots * (PETALS + 0.5) - OPENING.indexOf(k), 0, 1);
      world.slots.value[k] = amount;
      slotsOpen += amount / PETALS;
    }
    world.turn.value = AZIMUTH;
    world.open.value = cut.open;
    world.flood.value = clamp(0.1 + 0.5 * slotsOpen + 0.6 * cut.open, 0, 1);
    world.clock.value = time;
    // Before the roof stirs the hall is all but dark.
    world.dawn.value = 0.14 + 0.86 * smoothstep(cut.slots, 0.085, 0.4);

    stones.update(notes.parts, {
      dt, calm, time, playing: at.playing || at.step > 0, hover: cut.open * (1 - cut.blur), stir: cut.stir, sink: cut.blur,
    });
    const u = air.uniforms;
    notes.parts.forEach((part, i) => {
      if (i < u.struck.value.length) u.struck.value[i].fromArray(live ? part.hits : [99, 0, 99, 0]);
    });
    u.kicks.value.fromArray(live ? notes.jolt.hits : [99, 0, 99, 0]);
    u.snares.value.fromArray(live ? notes.ring.hits : [99, 0, 99, 0]);
    u.ticks.value.fromArray(live ? notes.tremor.hits : [99, 0, 99, 0]);
    floor.uniforms.jolt.value = jolt;
    floor.uniforms.tremor.value = tremor;
    floor.uniforms.wave.value.set(ringRadius * PLATE, 0.5, 0.035 * ringForce);
    floor.uniforms.sparkle.value = notes.energy;
    lens.air.jolt.value = jolt;
    lens.air.puff.value.set(ringRadius * PLATE, 0.8, ringForce);

    const dpr = Math.min(f.dpr, 2, Math.sqrt(quality.pixels / (f.w * f.h)));
    const w = Math.round(f.w * dpr), h = Math.round(f.h * dpr);
    camera.aspect = w / h;
    const overhead = frameShot(camera, cut, { facing: stones.standing[focus[cut.index]]?.angle, calm, drag, jolt, time });
    const view = import.meta.env.DEV && window.__view;
    if (view) {
      camera.position.set(...view.at);
      camera.up.set(0, 1, 0);
      camera.lookAt(...view.to);
      camera.fov = view.fov ?? 50;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    stones.standing.forEach((stone, i) => { world.faint.value[i] = hides(camera.position, stone, stone.lift); });
    // From above the roof is lifted away, though it still casts its shade.
    temple.ceiling.visible = camera.position.y < ROOF;
    u.tall.value = h;
    // One shaft in a dark hall is thick with dust; a dozen in daylight would
    // white the picture out.
    lens.air.thick.value = lerp(0.02, 0.006, smoothstep(world.flood.value, 0.1, 0.6)) * (1 - 0.72 * cut.open) * lerp(1, 0.45 - 0.2 * cut.open, overhead);
    // The eye opens in the dark and narrows when the roof does the opposite.
    lens.film.exposure.value = lerp(1.5, 0.95, world.flood.value) * (0.72 + 0.28 * world.dawn.value) * (1 - 0.5 * cut.open) * lerp(1, 1.12, overhead);
    lens.film.shade.value = lerp(0.62, 0.42, world.flood.value);
    // Glare belongs to a bright thing in a dark room, not to a lit one.
    lens.film.glare.value = lerp(1, 0.3, smoothstep(world.flood.value, 0.25, 0.9));

    sunView.position.copy(world.sunDir.value).multiplyScalar(75).setY(world.sunDir.value.y * 75 + 6);
    sunView.lookAt(0, 6, 0);
    sunView.updateMatrixWorld();
    world.shadowMatrix.value.multiplyMatrices(sunView.projectionMatrix, sunView.matrixWorldInverse);
    renderer.setRenderTarget(shadow);
    renderer.render(shadows, sunView);
    lens.render(scene, camera, w, h);
  }

  function dispose() {
    disposed = true;
    canvas.removeEventListener("pointerdown", press);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("lostpointercapture", release);
    canvas.removeEventListener("dblclick", recentre);
    canvas.removeEventListener("webglcontextrestored", restored);
    const resources = new Set([grain, glyphs, shadow.depthTexture, shadow, materials.color, materials.depth]);
    for (const root of [scene, shadows]) {
      root.traverse((node) => {
        if (node.geometry) resources.add(node.geometry);
        if (node.material) resources.add(node.material);
      });
    }
    for (const resource of resources) resource.dispose();
    sand.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (import.meta.env.DEV) delete window.__resonance;
  }

  if (import.meta.env.DEV) {
    window.__resonance = {
      renderer, scene, camera, world, sand, floor, lens, stones, setSong,
      get song() { return song; },
      get score() { return score; },
      get film() { return film; },
      get tier() { return tier; },
      // Draw frames without the picker's loop (a hidden tab gets no animation
      // frames) and hand back the last one. A `__where` with `run: true`
      // advances as it would under Play.
      shot(frames = 1, { w = 1080, h = 810, fps = 30, calm = false } = {}) {
        for (let i = 0; i < frames; i++) {
          const pin = window.__where;
          if (pin?.run && i) pin.step += 1 / fps / pin.sps;
          frame({ w, h, dpr: 1, dt: 1 / fps, calm, spectrum: null, hzPerBin: 1 });
        }
        return canvas.toDataURL("image/jpeg", 0.92);
      },
    };
  }
  return { setSong, frame, dispose };
}
