import * as THREE from "three";
import { createAir } from "./air.js";
import { frameShot } from "./camera.js";
import { castTracks } from "./cast.js";
import { createCity } from "./city.js";
import { createDesert } from "./desert.js";
import { createDust } from "./dust.js";
import { createFilm } from "./film.js";
import { createGait, footfalls } from "./gait.js";
import { plan } from "./journey.js";
import { createScore } from "./score.js";
import { createSky } from "./sky.js";
import { createWalker } from "./walker.js";

const { clamp, damp } = THREE.MathUtils;

// The loudest bin between two frequencies, as 0 to 1.
function heard({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.25, 9000);
  const scene = new THREE.Scene();
  const film = createFilm(renderer);
  const air = createAir();

  // One sun, low, and the sky's own light in the shadows.
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 26, bottom: -16, near: 20, far: 420 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(sun, sun.target, fill);

  const sky = createSky(scene, air);
  const desert = createDesert(scene, air);
  const walker = createWalker(scene, air);
  const city = createCity(scene, air, walker);
  const dust = createDust(scene, air, walker, city);

  let song, score, gait, journey, cast = [];
  let parts = [];
  let time = 0, bass = 0, mids = 0, highs = 0, playing = 0;
  let frames = 0, seconds = 0, scale = 1, lost = false, disposed = false;
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; });

  function stage(next, tracks) {
    const bars = next.info.length ?? 64;
    const sps = 15 / next.info.bpm, loop = !next.info.length;
    cast = castTracks(tracks);
    const wide = cast.map((part, i) => part.wide ? i : -1).filter((i) => i >= 0);
    score = createScore(tracks, bars, sps, loop, wide);
    const kicks = tracks.flatMap((track, i) => cast[i].family === "kick" ? track.notes : []);
    gait = createGait(footfalls(kicks, bars, sps, score.busy), bars, sps, loop);
    journey = plan(next.info, bars, tracks.length ? score.busy : null);
    parts = [];
    walker.assign(cast);
    city.assign(cast, tracks, score);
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

  function frame(f) {
    if (!f.w || !f.h || !song || lost) return;
    const dev = import.meta.env.DEV ? window : {};
    const at = dev.__where || feeds.where();
    const { calm, dt } = f;
    const sps = at.sps || 15 / song.info.bpm;
    const step = Math.max(0, at.step);

    // Step the moving picture down after a sustained dip below 28 fps.
    if (at.playing && scale > 0.55) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28) scale *= 0.8;
        frames = seconds = 0;
      }
    }
    const dpr = Math.min(f.dpr, 2, Math.sqrt(1700000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * dpr), h = Math.round(f.h * dpr);

    if (!calm) time += dt * (at.playing ? 1 : 0.35);
    playing = damp(playing, at.playing ? 1 : 0, 3, dt);
    const j = { ...journey(step, calm), ...dev.__weather };
    score.sample(step, parts);
    const legs = gait.pose(step);
    const travel = gait.travel(step);
    let thud = 0;
    gait.recent(step, 1.2, (age, fall) => { thud = Math.max(thud, fall.weight * fall.legs.length / 4 * Math.exp(-age / 0.22)); });

    // The live mix moves the air: bass in the ground, the rest in the light.
    const low = at.playing ? heard(f, 24, 140) : 0, mid = at.playing ? heard(f, 180, 2400) : 0, top = at.playing ? heard(f, 2400, 12000) : 0;
    bass = damp(bass, low, low > bass ? 16 : 5, dt);
    mids = damp(mids, mid, 6, dt);
    highs = damp(highs, top, 8, dt);

    const sunlight = air.update({ dusk: j.dusk, dust: j.dust, storm: j.storm, wall: j.wall, time, flash: calm ? 0 : 0.5 * mids });
    sun.color.setRGB(...air.uniforms.sunColor.value.toArray());
    sun.position.copy(air.uniforms.sunDir.value).multiplyScalar(220);
    sun.castShadow = sun.color.r > 0.02;
    fill.color.setRGB(...sunlight.sky.toArray());
    fill.groundColor.setRGB(...sunlight.ground.toArray());
    fill.intensity = 1.5;

    const state = {
      step, sps, time, dt, calm, playing, journey: j, travel, legs, thud, parts, cast,
      bass: calm ? 0 : bass, mids, highs, pace: gait.pace(step), gait, score, camera, desert,
      busy: score.busyAt(step), seconds: step * sps,
    };
    walker.update(state);
    city.update(state);

    // The camera never goes under the sand or behind a dune.
    const view = dev.__view ?? frameShot(j, travel - gait.travel(j.cut * 16), time, calm ? 0 : thud, calm);
    eye.fromArray(view.eye);
    look.fromArray(view.look);
    const floor = (x, z) => desert.under(x, z, travel);
    eye.y = Math.max(eye.y, floor(eye.x, eye.z) + 0.9);
    for (let i = 1; i < 20; i++) {
      // Keep the city's decks in sight over any dune in between.
      const t = i / 20;
      const over = floor(eye.x * (1 - t), eye.z * (1 - t)) + 1 - (eye.y + (7 - eye.y) * t);
      if (over > 0) eye.y += over / (1 - t);
    }
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.rotateZ(view.roll ?? 0);
    camera.aspect = w / h;
    // Hold the horizontal field on a narrow screen.
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * Math.max(1, (4 / 3) / camera.aspect)));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const wind = (1 - 0.85 * j.still) * (0.35 + 0.65 * Math.max(j.storm * 0.8, highs));
    desert.update({ camera, travel, time, wind: calm ? 0.3 * wind : wind, tremor: state.bass });
    sky.update({ stars: j.stars, time, live: calm ? 0 : mids, washes: city.washes?.() ?? [] });
    dust.update(state);
    // Stop down when the lens looks into the sun.
    const glare = Math.max(0, look.sub(eye).normalize().dot(air.uniforms.sunDir.value)) ** 4 * Math.min(1, sun.color.g);
    film.render(scene, camera, w, h, air.uniforms.sunDir.value, {
      exposure: (0.92 + 0.06 * (calm ? 0 : mids) + 0.25 * j.stars) * (1 - 0.3 * glare), dust: j.dust,
      shafts: 1 - 0.6 * j.dust, shake: [0, 0],
    });
  }

  function dispose() {
    disposed = true;
    walker.dispose();
    city.dispose();
    dust.dispose();
    desert.dispose();
    const resources = new Set();
    scene.traverse((node) => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      for (const material of [node.material].flat()) {
        if (!material) continue;
        resources.add(material);
        for (const { value } of Object.values(material.uniforms ?? {})) if (value?.isTexture) resources.add(value);
      }
    });
    for (const resource of resources) resource.dispose();
    sun.shadow.map?.dispose();
    air.dispose();
    film.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (import.meta.env.DEV && window.__caravan?.canvas === canvas) delete window.__caravan;
  }

  if (import.meta.env.DEV) {
    // Draw a frame on demand (the preview pane may not be animating) and
    // hand it back as a JPEG: __caravan.shot(1200, 900).
    window.__caravan = {
      canvas, scene, camera, renderer, setSong,
      get state() { return { cast, journey: journey?.((window.__where ?? feeds.where()).step), falls: gait?.falls.length }; },
      shot(w = 1200, h = 900, n = 2) {
        for (let i = 0; i < n; i++) frame({ w, h, dpr: 1, dt: 1 / 60, calm: !!window.__calm, spectrum: null, hzPerBin: 1 });
        return canvas.toDataURL("image/jpeg", 0.9);
      },
      // Milliseconds a frame, finished on the GPU: __caravan.bench(900, 675).
      bench(w = 900, h = 675, n = 40) {
        const gl = renderer.getContext(), pixel = new Uint8Array(4);
        const from = (window.__where ?? feeds.where()).step;
        const start = performance.now();
        for (let i = 0; i < n; i++) {
          window.__where = { step: from + i * 0.2, sps: 15 / song.info.bpm, playing: true };
          frame({ w, h, dpr: 2, dt: 1 / 60, calm: false, spectrum: null, hzPerBin: 1 });
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        }
        return { ms: (performance.now() - start) / n, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      },
    };
  }

  return { setSong, frame, dispose };
}
