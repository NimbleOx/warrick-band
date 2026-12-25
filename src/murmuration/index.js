import * as THREE from "three";
import { clamp, createAir, createSky, damp } from "./air.js";
import { MOST, createBirds } from "./birds.js";
import { direct } from "./evening.js";
import { arrivals, castFlocks, readParts } from "./flocks.js";
import { createLens } from "./lens.js";
import { createMarsh } from "./marsh.js";
import { createScore } from "./score.js";
import { ROOST, palette, shoot, sunDirection, wheel } from "./wheel.js";

// What the flock does with no recording to read: a quiet evening.
const REST = { kick: 0, snare: 0, hat: 0, bass: 0, intensity: 0.35, lift: 0, clock: 0, turn: 0 };

function soundLevel({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

// The falcon's line, in seconds either side of the strike and in metres
// from the flock's core: ahead, outward and up. It waits on high above,
// stoops through the middle and pulls out low.
const HUNT = [
  [-9, 150, -60, 150], [-6, 60, 90, 165], [-3.6, 150, 60, 150], [-1.9, 124, -50, 50],
  [0, 0, 0, 0], [0.7, -47, 19, -17], [2, -100, 70, -4], [4.5, -210, 190, 50], [8, -420, 300, 120],
];
function hunt(t, out) {
  const i = clamp(HUNT.findIndex((key) => key[0] > t), 1, HUNT.length - 1);
  const a = HUNT[i - 1], b = HUNT[i];
  const p0 = HUNT[Math.max(0, i - 2)], p3 = HUNT[Math.min(HUNT.length - 1, i + 1)];
  const u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  for (let k = 1; k <= 3; k++) {
    // Catmull-Rom through the keys, with tangents scaled for uneven timing.
    const m0 = (b[k] - p0[k]) / (b[0] - p0[0] || 1) * (b[0] - a[0]);
    const m1 = (p3[k] - a[k]) / (p3[0] - a[0] || 1) * (b[0] - a[0]);
    const u2 = u * u, u3 = u2 * u;
    out[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * m1;
  }
  return out;
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const camera = new THREE.PerspectiveCamera(46, 4 / 3, 0.35, 7000);
  const scene = new THREE.Scene();
  const air = createAir();
  const lens = createLens(renderer);
  // The water shows the scene as a camera under the surface would see it.
  const under = new THREE.PerspectiveCamera();
  const mirror = { texture: lens.reflection.texture, matrix: new THREE.Matrix4() };
  const frameSize = { pixel: { value: 800 } };
  const sky = createSky(air);
  scene.add(sky);
  const marsh = createMarsh(scene, air, mirror, frameSize);
  const birds = createBirds(scene, air, renderer);

  let song, score, evening, windows = [], cast = [];
  let disposed = false;
  let time = 0, idle = 0, idleTurn = 0, energy = 0, low = 0, stir = 0.2;
  // Start modestly and step down on a slow GPU: first the birds, then the pixels.
  let flockSize = 96000, scale = 1, frames = 0, seconds = 0;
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
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("lostpointercapture", onUp);
  canvas.addEventListener("dblclick", onReset);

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

  const sun = new THREE.Vector3(), eye = new THREE.Vector3(), target = new THREE.Vector3(), up = new THREE.Vector3();
  const ahead = new THREE.Vector3(), outward = new THREE.Vector3(), above = new THREE.Vector3(), was = new THREE.Vector3();
  const offset = [0, 0, 0];
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function frame(f) {
    if (!f.w || !f.h || !evening) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const sps = at.sps || 15 / song.info.bpm;
    const e = evening(at.step, calm);
    const notes = score ? score.sample(at.step) : REST;
    time += dt;

    // On a slow GPU, thin the flock after a sustained dip below 28 frames a
    // second, then give up pixels. One stall changes nothing.
    // A tab in the background is drawn about once a second: that is not a slow GPU.
    if (dt > 0.09) frames = seconds = 0;
    else if (at.playing && (flockSize > 14000 || scale > 0.62)) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28) {
          if (flockSize > 14000) flockSize = Math.round(flockSize * 0.68);
          else scale *= 0.8;
        }
        frames = seconds = 0;
      }
    }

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
    const flock = wheel(clock, (calm ? 0 : notes.turn) + idleTurn + 0.6 * look.x * 0, gather);
    const speed = flock.radius * (0.085 + 0.1 * gather + 0.05 * notes.intensity) * (calm ? 0.3 : 1);
    const strike = e.dive * 16 * sps;

    const tone = palette(e.sun);
    const u = air.uniforms;
    sun.fromArray(sunDirection(e.sun));
    u.uSun.value.copy(sun);
    u.uLight.value.fromArray(tone.light).multiplyScalar(1 + 0.1 * energy);
    u.uZenith.value.fromArray(tone.zenith);
    u.uHorizon.value.fromArray(tone.horizon);
    u.uHaze.value.fromArray(tone.haze).multiplyScalar(0.94 + 0.12 * energy);
    u.uGlow.value.fromArray(tone.glow).multiplyScalar(0.9 + 0.22 * energy + 0.12 * low);
    u.uAmbient.value.fromArray(tone.ambient);
    u.uDisc.value = tone.disc;
    u.uMist.value.set(0.00055 + 0.0003 * e.dusk, 0.0016 + 0.0014 * e.dusk, 0.15, time);

    const pixels = Math.min(f.dpr, 2, Math.sqrt(1900000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * pixels), h = Math.round(f.h * pixels);
    lens.resize(w, h);

    const shot = shoot(e, flock);
    eye.fromArray(shot.eye);
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(target.fromArray(shot.look));
    camera.rotateY(-0.5 * look.x);
    camera.rotateX(0.3 * look.y);
    if (!calm) camera.rotateZ(0.012 * Math.sin(e.drift * 1.3) + 0.1 * shot.aloft * Math.sin(0.23 * clock));
    camera.aspect = w / h;
    const fit = Math.max(1, (4 / 3) / camera.aspect);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * fit));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const perMetre = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

    birds.fly(renderer, {
      score, step: at.step, flock, evening: e, windows, clock, speed, stir, motion, time, strike,
      spread: (1.25 - 0.6 * gather) * (1 + 0.07 * Math.sin(0.13 * clock)),
      count: flockSize, dark: clamp(0.75 * low, 0, 1), roost: ROOST,
    });
    // The falcon is in the sky for a few bars either side of the strike.
    const hunter = birds.hunter;
    hunter.visible = !calm && strike > -8.8 && strike < 7.8;
    if (hunter.visible) {
      ahead.fromArray(flock.heading);
      outward.set(Math.cos(flock.phase), 0, Math.sin(flock.phase));
      above.crossVectors(outward, ahead).normalize();
      const point = (t, into) => {
        hunt(t, offset);
        return into.fromArray(flock.core).addScaledVector(ahead, offset[0]).addScaledVector(outward, offset[1]).addScaledVector(above, offset[2]);
      };
      point(strike - 0.05, was);
      point(strike, hunter.position);
      hunter.up.set(0, 1, 0);
      // The model flies along +x.
      hunter.lookAt(target.copy(hunter.position).add(was.sub(hunter.position).negate()));
      hunter.rotateY(-Math.PI / 2);
      hunter.scale.setScalar(2.6);
      hunter.updateMatrixWorld();
    }

    // The same evening from under the water, for the mirror.
    under.position.set(eye.x, -eye.y, eye.z);
    camera.getWorldDirection(target).add(eye);
    target.y = -target.y;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    under.up.set(up.x, -up.y, up.z);
    under.lookAt(target);
    under.projectionMatrix.copy(camera.projectionMatrix);
    under.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    under.updateMatrixWorld();
    mirror.matrix.copy(bias).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
    marsh.hide(true);
    u.uMirror.value = 1;
    frameSize.pixel.value = birds.uniforms.uPixel.value = perMetre / 2;
    renderer.setRenderTarget(lens.reflection);
    renderer.render(scene, under);
    marsh.hide(false);
    u.uMirror.value = 0;
    frameSize.pixel.value = birds.uniforms.uPixel.value = perMetre;

    lens.render(scene, camera, sun, {
      shafts: (0.55 + 0.3 * energy) * tone.disc, time, dusk: e.dusk,
      exposure: (0.6 + 0.06 * energy) * (1 + 0.45 * e.dusk),
    });
  }

  // A restored context starts with empty textures and targets; three.js
  // rebuilds them as they are next used, and the flight is recomputed
  // every frame anyway.
  const onRestore = () => { frames = seconds = 0; };
  canvas.addEventListener("webglcontextrestored", onRestore);

  function dispose() {
    disposed = true;
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("lostpointercapture", onUp);
    canvas.removeEventListener("dblclick", onReset);
    canvas.removeEventListener("webglcontextrestored", onRestore);
    if (import.meta.env.DEV && window.__murmuration?.canvas === canvas) delete window.__murmuration;
    const resources = new Set();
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
    lens.dispose();
    air.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (import.meta.env.DEV) {
    // Draw frames on demand (the preview pane may be hidden) and report
    // what the scene thinks is going on.
    window.__murmuration = {
      canvas, renderer, camera, setSong,
      shot(width = 960, height = 720, count = 2, extra = {}) {
        for (let i = 0; i < count; i++) frame({ w: width, h: height, dpr: 1, dt: 1 / 60, calm: false, spectrum: null, hzPerBin: 1, ...extra });
        return canvas.toDataURL("image/jpeg", 0.9);
      },
      state: () => ({
        flockSize, scale, parts: score?.parts ?? 0, plan: evening?.plan, windows,
        flocks: cast.map(({ label, family, lead, share }, k) => ({ label, family, lead, share: +share.toFixed(3), first: score?.firsts[k] })),
        info: renderer.info.render, memory: renderer.info.memory,
      }),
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
