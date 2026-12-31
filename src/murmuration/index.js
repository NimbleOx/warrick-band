import * as THREE from "three";
import { createAir } from "./air.js";
import { MOST, createBirds } from "./birds.js";
import { direct } from "./evening.js";
import { arrivals, castFlocks, readParts } from "./flocks.js";
import { clamp, damp, noiseTexture, smoothstep } from "./gl.js";
import { createLens } from "./lens.js";
import { SUNSHINE, exposureAt, sunDirection, sunlight } from "./light.js";
import { RINGS, createMarsh } from "./marsh.js";
import { HEARTH_AT, LANTERN_AT } from "./props.js";
import { createScore } from "./score.js";
import { falconAt, shoot } from "./shots.js";
import { createSky } from "./sky.js";
import { ROOST, wheel } from "./wheel.js";

// What the flock does with no recording to read: a quiet evening.
const REST = { kick: 0, snare: 0, hat: 0, bass: 0, intensity: 0.35, lift: 0, clock: 0, turn: 0 };
const MOON = new THREE.Vector3(Math.sin(-0.17) * Math.cos(0.27), Math.sin(0.27), -Math.cos(-0.17) * Math.cos(0.27));

function soundLevel({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  // The film curve is in lens.js; three.js should pass everything through.
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const camera = new THREE.PerspectiveCamera(46, 4 / 3, 0.2, 14000);
  const scene = new THREE.Scene();
  const noise = noiseTexture();
  const air = createAir(noise);
  const lens = createLens(renderer, air);
  const sky = createSky(renderer, air, noise);
  scene.add(sky.dome);
  const marsh = createMarsh(renderer, scene, air, lens.mirror);
  const birds = createBirds(scene, air, renderer);

  let song, score, evening, windows = [], cast = [];
  let disposed = false;
  let time = 0, idle = 0, idleTurn = 0, energy = 0, low = 0, stir = 0.2, struck = 0, ring = 0;
  // Start with a full sky and step down on a slow GPU: birds, then pixels.
  let flockSize = 110000, scale = 1, frames = 0, seconds = 0;
  const look = new THREE.Vector2();
  let grab;
  canvas.style.cursor = "grab";
  canvas.style.touchAction = "pan-y";
  const onDown = (e) => {
    grab = { x: e.clientX, y: e.clientY, from: look.clone() };
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (!grab) return;
    look.x = clamp(grab.from.x - (e.clientX - grab.x) / canvas.clientWidth, -1, 1);
    look.y = clamp(grab.from.y + (e.clientY - grab.y) / canvas.clientHeight, -1, 1);
  };
  const onUp = () => { grab = null; };
  const onReset = () => look.set(0, 0);
  // A restored context starts with nothing in it: the noise, the clouds and
  // the shadows are drawn again, and the flight is every frame anyway.
  const onRestore = () => {
    sky.reset();
    marsh.shadow.reset();
    frames = seconds = 0;
  };
  const listeners = { pointerdown: onDown, pointermove: onMove, lostpointercapture: onUp, dblclick: onReset, webglcontextrestored: onRestore };
  for (const [name, listener] of Object.entries(listeners)) canvas.addEventListener(name, listener);

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    const sps = 15 / next.info.bpm, loop = !next.info.length;
    evening = direct(next.info, bars);
    score = null;
    windows = [];
    cast = [];
    birds.cast([]);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (!current() || !tracks) return;
      const parts = readParts(tracks);
      score = createScore(parts, bars, sps, loop, evening.gather);
      windows = loop ? [] : arrivals(score.firsts, evening.introEnd);
      cast = castFlocks(parts);
      birds.cast(cast);
    } catch (error) {
      console.warn("Murmuration couldn't read the tracks:", error);
    }
  }

  // On a slow GPU, thin the flock after a sustained dip below 28 frames a
  // second, then give up pixels. One stall changes nothing, and a tab in the
  // background, drawn about once a second, is not a slow GPU.
  function pace(dt, playing) {
    if (dt > 0.09) return void (frames = seconds = 0);
    if (!playing || (flockSize <= 16000 && scale <= 0.62)) return;
    seconds += dt;
    if (++frames < 45) return;
    if (seconds > frames / 28) {
      if (flockSize > 16000) flockSize = Math.round(flockSize * 0.68);
      else scale *= 0.8;
    }
    frames = seconds = 0;
  }

  const sunAbove = new THREE.Color(), target = new THREE.Vector3(), forward = new THREE.Vector3();

  // The sun, the air and the two lamps for this moment of the evening.
  function light(e) {
    air.uSun.value.fromArray(sunDirection(e.sun));
    air.uLight.value.fromArray(sunlight(e.sun)).multiplyScalar(SUNSHINE * (1 + 0.08 * energy));
    sunAbove.fromArray(sunlight(Math.max(e.sun, -0.4), 0.05));
    const night = smoothstep(-e.sun, 0.4, 4.4);
    // Mist lies thick at first, burns off, and comes back with the cold.
    const early = e.calm || e.loop ? 0.4 : 1 - smoothstep(e.p, 0.02, 0.24);
    air.uMist.value.set(0.00015 + 0.00005 * night, 0.0011 + 0.0016 * early + 0.0013 * e.dusk + 0.0005 * energy, 0.17, time);
    // Somebody lights the lantern as the sun goes; a flame is never still.
    const lamp = e.loop || e.calm ? 0 : smoothstep(-e.sun, -0.4, 1.4);
    const flicker = 1 + 0.07 * Math.sin(time * 11) * Math.sin(time * 7.3) + 0.12 * low;
    air.uLampAt.value[0].set(...LANTERN_AT, 46);
    air.uLampLight.value[0].setRGB(1, 0.47, 0.14).multiplyScalar(lamp * (0.55 + 1.1 * night) * flicker);
    air.uLampAt.value[1].set(...HEARTH_AT, 46);
    air.uLampLight.value[1].setRGB(1, 0.42, 0.12).multiplyScalar(lamp * (0.8 + 1.4 * night));
    marsh.hearth.value = lamp * (0.5 + night);
    sky.update({ sunAbove, moon: MOON, night, weather: e.weather, drift: e.calm ? time * 0.004 : e.wind * 0.014 });
    marsh.shadow.update();
    return night;
  }

  // Heavy drums ring the water in front of the camera.
  function ripple(dt, kick, calm) {
    const rings = marsh.rings.value;
    for (const r of rings) r.z += dt;
    if (!calm && camera.position.y < 14 && kick > 0.42 && struck <= 0.42) {
      const r = rings[ring++ % RINGS];
      const out = 14 + 30 * ((ring * 0.618) % 1), aside = 22 * (((ring * 0.382) % 1) - 0.5);
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
      r.set(camera.position.x + forward.x * out - forward.z * aside, camera.position.z + forward.z * out + forward.x * aside, 0, kick);
    }
    struck = kick;
  }

  function hunting(e, flock) {
    const { hunter, stoop } = birds, t = e.strike;
    hunter.visible = !e.calm && t > -8.8 && t < 7.8;
    if (!hunter.visible) return;
    hunter.position.fromArray(falconAt(t, flock));
    // The model flies along +x.
    target.fromArray(falconAt(t + 0.05, flock));
    hunter.up.set(0, 1, 0);
    hunter.lookAt(target);
    hunter.rotateY(-Math.PI / 2);
    hunter.rotateX(0.5 * Math.sin(t * 1.7) * smoothstep(Math.abs(t), 0.2, 2));
    hunter.scale.setScalar(1.75);
    hunter.updateMatrixWorld();
    // It rows up to its height, folds, and throws its wings open to pull out.
    const fall = smoothstep(t, -3.4, -2.5) * (1 - smoothstep(t, 0.15, 0.7));
    const beat = t * 15;
    stoop.value.set((1 - fall) * Math.sin(beat) * 0.8 + 0.1 * fall, (1 - fall) * -Math.cos(beat), 0.1 + 0.86 * fall, 0);
  }

  function frame(f) {
    if (!f.w || !f.h || !evening) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const e = evening(at.step, calm);
    const notes = score ? score.sample(at.step) : REST;
    time += dt * (calm ? 0.4 : 1);
    pace(dt, at.playing);

    // The live mix lights the evening and stirs the birds. With nothing
    // playing the flock idles on its own clock.
    const heard = at.playing ? 1 : 0;
    const bassNow = Math.max(notes.bass, 0.8 * soundLevel(f, 24, 145)) * heard;
    const airNow = Math.max(0.6 * notes.intensity, soundLevel(f, 145, 9000)) * heard;
    low = damp(low, bassNow, bassNow > low ? 14 : 4, dt);
    energy = damp(energy, airNow, 5, dt);
    stir = damp(stir, calm ? 0.05 : 0.12 + 0.55 * energy + 0.5 * notes.lift, 3, dt);
    const motion = calm ? 0.12 : 1;
    idle += dt * (calm ? 0.22 : at.playing ? 0 : 0.5);
    idleTurn += dt * (calm ? 0.028 : at.playing ? 0 : 0.07);
    const clock = (calm ? 0 : notes.clock) + idle;
    const gather = calm ? 0.72 : clamp(0.82 * e.gather + 0.18 * notes.intensity, 0, 1);
    const flock = wheel(clock, (calm ? 0 : notes.turn) + idleTurn, gather);
    const speed = flock.radius * (0.085 + 0.1 * gather + 0.05 * notes.intensity) * (calm ? 0.3 : 1);

    const night = light(e);

    const pixels = Math.min(f.dpr, 2, Math.sqrt(1900000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * pixels), h = Math.round(f.h * pixels);
    lens.resize(w, h);
    const view = import.meta.env.DEV && window.__view;
    const shot = { ...shoot(e, flock), ...view };
    camera.position.fromArray(shot.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(target.fromArray(shot.look));
    camera.rotateY(-0.5 * look.x);
    camera.rotateX(0.3 * look.y);
    // A held camera breathes.
    if (!calm) {
      camera.rotateZ(shot.roll + 0.004 * Math.sin(time * 0.7));
      camera.rotateY(0.0022 * Math.sin(time * 0.53));
      camera.rotateX(0.0018 * Math.sin(time * 0.61 + 1));
    }
    camera.aspect = w / h;
    const fit = Math.max(1, (4 / 3) / camera.aspect);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * fit));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const perMetre = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    ripple(dt, at.playing ? Math.max(notes.kick, 0.7 * notes.bass) : 0, calm);

    birds.fly(renderer, {
      score, step: at.step, flock, evening: e, windows, clock, speed, stir, motion, time, strike: calm ? -99 : e.strike,
      spread: (1.22 - 0.5 * gather) * (1 + 0.05 * Math.sin(0.13 * clock)),
      count: flockSize, dark: clamp(0.75 * low, 0, 1), roost: ROOST, close: shot.near,
    });
    hunting(e, flock);

    marsh.mirrored(true);
    birds.mirrored(true);
    lens.reflect(scene, camera, perMetre);
    marsh.mirrored(false);
    birds.mirrored(false);

    lens.render(scene, camera, {
      time, cool: night, exposure: exposureAt(e.sun) * (1 + 0.06 * energy) * (shot.ev ?? 1),
      shafts: (0.085 + 0.05 * energy) * smoothstep(e.sun, -0.3, 0.5), glare: 0.09 + 0.03 * energy, flare: 0.8 * smoothstep(e.sun, -0.2, 0.4),
      focus: shot.focus, bite: shot.bite, blur: shot.blur,
      // The last bar closes on the lantern.
      black: e.loop || calm ? 0 : smoothstep(e.bar, evening.plan.bars - 0.9, evening.plan.bars) * 0.9,
    });
  }

  function dispose() {
    disposed = true;
    for (const [name, listener] of Object.entries(listeners)) canvas.removeEventListener(name, listener);
    if (import.meta.env.DEV && window.__murmuration?.canvas === canvas) delete window.__murmuration;
    const resources = new Set([noise]);
    scene.traverse((node) => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      if (!node.material) return;
      resources.add(node.material);
      for (const { value } of Object.values(node.material.uniforms ?? {})) {
        if (value?.isTexture) resources.add(value);
      }
    });
    for (const resource of resources) resource.dispose();
    birds.dispose();
    marsh.dispose();
    sky.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (import.meta.env.DEV) {
    // Draw frames on demand (the preview pane may be hidden) and report what
    // the scene thinks is going on. window.__view = { eye, look, fov } moves
    // the camera.
    window.__murmuration = {
      canvas, renderer, camera, setSong,
      shot(width = 960, height = 720, count = 2, extra = {}) {
        for (let i = 0; i < count; i++) frame({ w: width, h: height, dpr: 1, dt: 1 / 60, calm: false, spectrum: null, hzPerBin: 1, ...extra });
        return canvas.toDataURL("image/jpeg", 0.92);
      },
      state: () => ({
        flockSize, scale, parts: score?.parts ?? 0, plan: evening?.plan, windows,
        flocks: cast.map(({ label, family, lead, share }, k) => ({ label, family, lead, share: +share.toFixed(3), first: score?.firsts[k] })),
        info: renderer.info.render, memory: renderer.info.memory,
      }),
      at: (bar) => evening(bar * 16),
      set size(value) { flockSize = Math.min(MOST, value); },
      // Where the first `count` birds are, to check that nothing jumps between frames.
      places(count = 4096) {
        const out = new Float32Array(count * 4);
        renderer.readRenderTargetPixels(birds.state, 0, 0, 512, Math.ceil(count / 512), out, undefined, 0);
        return out;
      },
    };
  }

  return { setSong, frame, dispose };
}
