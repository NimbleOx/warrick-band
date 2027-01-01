import * as THREE from "three";
import { createAir } from "./air.js";
import { castTracks } from "./cast.js";
import { createCity } from "./city.js";
import { createDunes } from "./dunes.js";
import { createGait, footfalls } from "./gait.js";
import { clamp, damp, hash, noiseTexture, smoothstep, v3 } from "./gl.js";
import { occlusion } from "./kit.js";
import { createLamps } from "./lamps.js";
import { createLens } from "./lens.js";
import { exposureAt, sunDirection, sunlight, SUNSHINE } from "./light.js";
import { createMatter, createShadow } from "./matter.js";
import { createScore } from "./score.js";
import { SHOTS } from "./shots.js";
import { createSky } from "./sky.js";
import { plan } from "./story.js";
import { createDust } from "./dust.js";
import { createPace } from "./pace.js";
import { createPeople } from "./people.js";
import { createRelics } from "./relics.js";
import { SPOTS } from "./spots.js";
import { createWalker } from "./walker.js";
import "./caravan.css";

const STRIDE = 10; // metres to one of the gait's own units

// Who walks with it, either side: x, z and a seed.
const TRAIN = Array.from({ length: 16 }, (_, i) => [150 - 19.5 * i + 7 * hash(i), (i % 3 ? -1 : 1) * (112 + 46 * hash(i * 5 + 2)), hash(i * 9 + 4)]);
// The others, answering out of the dark: where they stand, and how many
// seconds into the last act each is seen.
const OTHERS = [[4300, -830, 0, 2.6], [6900, 560, 1.7, 1.9], [5600, -2900, 3.1, 1.6], [9800, -1500, 4.2, 1.5], [11500, 1700, 5, 1.3], [8800, -4600, 5.7, 1.3], [14500, -300, 6.4, 1.2], [13000, 4200, 7.2, 1.1]];

// The loudest bin between two frequencies, as 0 to 1.
function heard({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(40, 4 / 3, 0.3, 40000);
  // Everything solid, which casts shadows; the whole frame; and what is
  // drawn over it once the air is in.
  const solid = new THREE.Scene(), scene = new THREE.Scene(), over = new THREE.Scene();
  const noise = noiseTexture(), air = createAir(noise);
  const sky = createSky(renderer, air, noise);
  const dunes = createDunes(renderer, air);
  const lens = createLens(renderer, air, sky.volume);
  const matter = createMatter(air);
  const shadow = createShadow(renderer, air, matter.uniforms.uCloth);
  scene.add(sky.dome, dunes.mesh, solid);
  dunes.bake();
  const walker = createWalker(solid, matter, air);
  const city = createCity(walker);
  const town = new THREE.Mesh(walker.body.geometry(occlusion(walker.body)), matter);
  town.frustumCulled = false;
  walker.root.add(town);
  const people = createPeople(solid, matter, city, walker), relics = createRelics(solid, matter);
  const dust = createDust({ scene, over, air, depth: lens.depth, DEPTH: lens.DEPTH, walker, city });
  const caption = document.createElement("p");
  caption.className = "caravan-line";
  caption.setAttribute("aria-hidden", "true");
  canvas.after(caption);
  const lamps = createLamps({ bright: scene, over, air, depth: lens.depth, DEPTH: lens.DEPTH, matter, city, walker });

  let song, score, gait, story, cast = [], parts = [];
  const pace = createPace();
  let warmth = 0;
  let time = 0, bass = 0, mids = 0, highs = 0, lost = false, disposed = false;
  const field = v3(), eye = v3(), look = v3(), sunAbove = new THREE.Color(), moon = v3(), flash = new THREE.Vector4();
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; dunes.bake(); sky.reset(); dust.reset(); });

  function stage(next, tracks) {
    const bars = next.info.length ?? 64, sps = 15 / next.info.bpm, loop = !next.info.length;
    cast = castTracks(tracks);
    const wide = cast.map((part, i) => part.wide ? i : -1).filter((i) => i >= 0);
    score = createScore(tracks, bars, sps, loop, wide);
    const kicks = tracks.flatMap((track, i) => cast[i].family === "kick" ? track.notes : []);
    gait = createGait(footfalls(kicks, bars, sps, score.busy), bars, sps, loop);
    story = plan(next.info, bars, tracks.length ? score.busy : null);
    parts = [];
    walker.assign(cast);
    lamps.assign(cast, tracks, score);
  }
  async function setSong(next) {
    if (song === next) return;
    song = next;
    stage(next, []);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, next.info.length ?? 64, current);
      if (current() && tracks) stage(next, tracks);
    } catch (error) {
      console.warn("Caravan couldn't read the tracks:", error);
    }
  }

  let lampGain = 1;
  const under = (x, z) => dunes.heightAt(x + field.x, z + field.z);
  function lamp(i, at, reach, r, g, b) {
    air.uLampAt.value[i].set(at.x, at.y, at.z, reach);
    air.uLampLight.value[i].setRGB(r, g, b).multiplyScalar(lampGain);
  }

  function frame(f) {
    if (!f.w || !f.h || !song || lost) return;
    const dev = import.meta.env.DEV ? window : {};
    const at = dev.__where || feeds.where();
    const { calm, dt } = f, sps = at.sps || 15 / song.info.bpm, step = Math.max(0, at.step);
    const dpr = Math.min(f.dpr, 2, Math.sqrt(1900000 / (f.w * f.h))) * pace(dt, at.playing);
    const w = Math.round(f.w * dpr), h = Math.round(f.h * dpr);
    if (!calm) time += dt * (at.playing ? 1 : 0.35);
    const j = { ...story(step, calm), ...dev.__env };
    score.sample(step, parts);
    // With reduced motion the city stands where it is: a kick still flashes
    // its lamps and stirs the sand, but no leg swings and no land goes by.
    const stood = calm ? gait.pose(0).map((l) => l.x) : null;
    const legs = gait.pose(step).map((l, i) => ({ ...l, x: (calm ? stood[i] : l.x) * STRIDE, lift: calm ? 0 : l.lift, beforeAt: calm ? NaN : l.beforeAt * STRIDE, trail: l.trail.map((t) => calm ? NaN : t * STRIDE) }));
    // How far it has come since the cut, on whichever lap of a loop this is.
    const walked = calm ? 0 : (gait.travel(step) - gait.travel(step - (j.bar - j.cut) * 16)) * STRIDE;
    const low = at.playing ? heard(f, 24, 140) : 0;
    bass = damp(bass, low, low > bass ? 16 : 5, dt);
    mids = damp(mids, at.playing ? heard(f, 180, 2400) : 0, 6, dt);
    highs = damp(highs, at.playing ? heard(f, 2400, 12000) : 0, 8, dt);

    // Every shot is staged on its own piece of the desert.
    const shot = SHOTS[j.shot] ?? SHOTS.still;
    const ground = shot.ground ?? [0, 0];
    field.set(ground[0] + walked, 0, ground[1]);

    // ── Light and weather ──
    air.uSun.value.fromArray(sunDirection(j.sun));
    const [r, g, b] = sunlight(j.sun);
    air.uLight.value.setRGB(r, g, b).multiplyScalar(SUNSHINE);
    const dusty = j.dusty ?? 0.00006 + 0.00022 * j.still + 0.0004 * j.storm * (0.4 + 0.6 * j.engulfed) + 0.00005 * highs;
    air.uHaze.value.set(j.haze ?? 0.00007 + 0.0001 * j.still, dusty, j.fall ?? 0.034 - 0.02 * j.storm, time);
    air.uStorm.value.set(j.wall, 1000, 0.022 * j.storm, 0);
    air.uGloom.value.set(0.03, 0.0145, 0.0058, j.engulfed);
    air.uGround.value.set(field.x, field.z, 0, Math.tan(j.sun * Math.PI / 180));
    const wind = (1 - 0.8 * j.still) * 0.6 + 0.9 * j.engulfed + 0.2 * highs;
    matter.uniforms.uCloth.value.x = wind;

    // A lens opened up for the dark would burn every lamp out to white. Ours
    // are turned down as it opens, though not all the way.
    const opening = exposureAt(j.sun) * (1 + 0.35 * j.engulfed), gain = Math.min(1.3, (0.6 / opening) ** 0.74);
    lampGain = gain;
    lamps.begin(gain);
    matter.uniforms.uCloth.value.y = gain;

    // ── The stage ──
    const strode = calm ? 0 : gait.travel(step) * STRIDE, root = walker.root;
    const tracks = [];
    let hers = null;
    const followed = new THREE.Vector3();
    people.begin();
    relics.begin();
    const on = {
      act: j.act, take: j.take ?? 0, u: j.u, seconds: j.seconds, under, time,
      ground: (x) => x - walked,
      hull: (p) => v3(p.x, p.y, p.z).applyMatrix4(root.matrixWorld),
      her: (pose) => { hers = people.place({ time, ...pose }).clone(); },
      beast: (x, y, z, yaw, gone, seed, pitch) => { const p = people.lead(x, y, z, yaw, gone, seed, pitch, under); lamps.glow(p, 1.1, 1.1, 0.55, 0.17); },
      // The beast just placed, on a rope to her or to the one placed before it.
      led: (k) => { people.tether(people.nose, k ? followed : people.hitch); followed.copy(people.croup); },
      basket: (p) => people.hang(p, on.hull(SPOTS.hoist(1)).y + 13),
      train: (halted = false) => TRAIN.forEach(([x, z, seed], i) => {
        const y = under(x, z), slope = Math.atan2(under(x + 2, z) - under(x - 2, z), 4);
        const p = people.lead(x, y, z, 0.08 * Math.sin(seed * 40), halted ? 0 : strode + seed * 9, seed, slope, under);
        if (i % 2 === 0) lamps.glow(p, 3.4, 1.6, 0.8, 0.24);
        if (i % 3 === 0) people.drover(x + 5, under(x + 5, z + 2), z + 2, 0);
      }),
      wreck: (x, z, yaw, pitch, roll) => relics.lay(on.ground(x), under(on.ground(x), z) - 5, z, yaw, pitch, roll),
      others: () => {
        relics.stand(OTHERS.slice(0, 3).map(([x, z], i) => [x, under(x, z), z, [2.7, -2.4, 1.9][i]]));
        for (const [x, z, after, size] of OTHERS) {
          const t = j.answers - after;
          if (t <= 0) continue;
          // Each catches, gutters and steadies.
          const power = smoothstep(t, 0, 0.5) * (0.75 + 0.25 * Math.sin(time * 1.3 + x)) * (1 + 1.5 * Math.exp(-t / 0.7));
          lamps.glow(v3(x, under(x, z) + 206, z), 150 * size, 1.5 * power, 1.02 * power, 0.55 * power, 0.7);
        }
      },
      track: (...print) => tracks.push(print),
    };

    const state = {
      tracks, look, gain,
      step, sps, time, dt, calm, playing: at.playing, journey: j, legs, parts, cast, under, walked,
      bass: calm ? 0 : bass, mids, highs, gait, score, camera, busy: score.busyAt(step),
    };
    const fire = walker.update(state);
    const beacon = lamps.update(state);
    lamp(1, lamps.beamAt, 900, 25000 * beacon, 15500 * beacon, 7200 * beacon);
    lamp(2, v3(-8, walker.root.position.y + 28, 0), 170, 1500 * fire * fire + 60, (1500 * fire * fire + 60) * 0.32, (1500 * fire * fire + 60) * 0.06);

    // Light from whole streets of lamps, on the walls about them.
    const level = (families) => { let most = 0; cast.forEach((part, i) => { if (families.includes(part.family)) most = Math.max(most, parts[i]?.level ?? 0); }); return most; };
    warmth = damp(warmth, Math.min(2, j.lights), 4, dt);
    const fill = (i, x, y, z, reach, tone, families) => {
      const k = (calm ? 260 : 170 + 900 * level(families)) * warmth;
      lamp(i, on.hull({ x, y, z }), reach, k * tone[0], k * tone[1], k * tone[2]);
    };
    fill(3, -72, 86, -44, 75, [1, 0.56, 0.24], ["windows", "strings"]);
    fill(4, -72, 86, 44, 75, [1, 0.56, 0.24], ["windows", "banners"]);
    fill(5, 46, 82, -42, 75, [1, 0.6, 0.3], ["lanterns", "windows"]);
    fill(6, 46, 82, 42, 75, [1, 0.6, 0.3], ["lanterns", "banners"]);
    fill(7, -9, 74, -48, 60, [0.7, 0.75, 0.9], ["glass", "piston"]);

    // ── The lens ──
    const view = Object.assign(shot(on), dev.__view);
    if (hers) {
      // Her flame: the one light that is never out.
      const flicker = 1 + 0.12 * Math.sin(time * 13) * Math.sin(time * 7.7) + 0.05 * Math.sin(time * 31);
      lamp(0, hers, 20, 6.4 * flicker, 3.2 * flicker, 1 * flicker);
      lamps.glow(hers, 0.85, 3.2 * flicker, 1.6 * flicker, 0.5 * flicker, 0.35);
    } else lamp(0, v3(0, -1e4, 0), 1, 0, 0, 0);
    if (view.beacon != null) air.uLampLight.value[1].multiplyScalar(view.beacon);
    // The lamps overhead, wherever in the streets the lens is.
    if (view.street) lamp(7, v3(...view.street), 30, 34 * warmth, 19 * warmth, 8 * warmth);
    people.finish();
    eye.fromArray(view.eye);
    look.fromArray(view.look);
    if (view.over != null) eye.y = under(eye.x, eye.z) + view.over;
    eye.y = Math.max(eye.y, under(eye.x, eye.z) + 0.5);
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.rotateZ(view.roll ?? 0);
    camera.aspect = w / h;
    camera.near = view.near ?? 0.4;
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * Math.max(1, (4 / 3) / camera.aspect)));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    air.uPixel.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    lens.resize(w, h);

    solid.updateMatrixWorld();
    shadow.update(solid, view.close ?? look, view.reach ?? 40);
    const high = sunlight(j.sun, 1);
    sky.update({ sunAbove: sunAbove.setRGB(...high), moon: moon.fromArray(sunDirection(14)), night: j.stars, weather: j.weather ?? [0.3, 0.5, 0.75], drift: j.bar * 0.02 });
    dunes.update(camera, { x: field.x, y: field.z }, wind, state.bass);
    dust.update(state);
    lamps.finish(view.beam ?? 1);

    // Dry lightning in the wall, struck by the snares and cymbals.
    flash.w = 0;
    if (j.storm > 0.4 && !calm) cast.forEach((part, i) => {
      if (part.family !== "piston" && part.family !== "flare") return;
      score.recent(i, step, 0.6, (age, velocity, ordinal) => {
        const power = velocity * Math.exp(-age / 0.11) * (hash(ordinal * 3.1 + i) > 0.72 ? 1 : 0.06);
        if (power > flash.w) flash.set(j.wall - 170 - 260 * hash(ordinal), 240 + 520 * hash(ordinal * 7), (hash(ordinal * 5 + 1) - 0.5) * 1500, power);
      });
    });
    flash.w *= 1.5 * j.storm;
    if (caption.textContent !== j.line) caption.textContent = j.line;
    caption.style.opacity = j.shown.toFixed(3);
    lens.render(scene, over, camera, {
      exposure: opening * (view.ev ?? 1), focus: view.focus ?? 200, bite: view.bite ?? 0, blur: view.blur ?? 0,
      shafts: 0.16, glare: 0.09, flare: view.flare ?? 0.5, cool: j.stars, time, bed: under(eye.x, eye.z), flash, black: at.playing ? j.black : 0,
    });
  }

  function dispose() {
    disposed = true;
    caption.remove();
    lamps.dispose();
    dust.dispose();
    const resources = new Set();
    for (const root of [scene, over]) root.traverse((node) => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      if (node.material) resources.add(node.material);
    });
    for (const resource of resources) resource.dispose();
    shadow.dispose();
    dunes.dispose();
    sky.dispose();
    lens.dispose();
    noise.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (import.meta.env.DEV && window.__caravan?.canvas === canvas) delete window.__caravan;
  }

  if (import.meta.env.DEV) {
    // Frames on demand, for when the pane is hidden and nothing animates.
    window.__caravan = {
      canvas, scene, camera, renderer, dunes, air, setSong, city,
      get hers() { return air.uLampAt.value[0]; },
      get state() { return { cast, story: story?.((window.__where ?? feeds.where()).step), plan: story, falls: gait?.falls.length, info: renderer.info.render, triangles: walker.body.triangles }; },
      shot(w = 1200, h = 900, n = 2) {
        for (let i = 0; i < n; i++) frame({ w, h, dpr: 1, dt: 1 / 60, calm: !!window.__calm, spectrum: null, hzPerBin: 1 });
        return canvas.toDataURL("image/jpeg", 0.92);
      },
      // Milliseconds a frame, finished on the GPU.
      bench(w = 900, h = 675, n = 40) {
        const gl = renderer.getContext(), pixel = new Uint8Array(4), from = window.__where.step, start = performance.now();
        for (let i = 0; i < n; i++) {
          window.__where.step = from + i * 0.2;
          frame({ w, h, dpr: 2, dt: 1 / 60, calm: false, spectrum: null, hzPerBin: 1 });
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        }
        window.__where.step = from;
        return +((performance.now() - start) / n).toFixed(1);
      },
      async sheet(name, items, cols = 2, w = 800, h = 600) {
        const page = document.createElement("canvas"), g = page.getContext("2d");
        page.width = cols * w; page.height = Math.ceil(items.length / cols) * h;
        items.forEach((set, i) => {
          Object.assign(window, { __view: undefined, __env: undefined }, set);
          this.shot(w, h, 2);
          g.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h);
        });
        const blob = await new Promise((done) => page.toBlob(done, "image/jpeg", 0.9));
        await fetch("http://localhost:5478/" + name + ".jpg", { method: "POST", body: blob });
        return name;
      },
    };
  }
  return { setSong, frame, dispose };
}
