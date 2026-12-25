import * as THREE from "three";
import { createAir } from "./air.js";
import { createSky } from "./sky.js";
import { createLand } from "./land.js";
import { createLens } from "./lens.js";
import { BAR, createRoute } from "./route.js";
import { createScore } from "./score.js";
import { castTrain, parts, trainLength } from "./cast.js";
import { direct } from "./shots.js";
import { METRES_PER_STEP } from "./gear.js";
import { createTrain } from "./train.js";
import { createSmoke } from "./smoke.js";
import { createWorks } from "./works.js";

const { clamp, damp, lerp } = THREE.MathUtils;

// How thick the air is in each kind of country: ground mist, and haze.
const WEATHER = {
  station: [0.03, 0.0026], forest: [0.014, 0.0022], cutting: [0.012, 0.0022], tunnel: [0, 0.011],
  viaduct: [0.016, 0.0016], moor: [0.016, 0.0018], plain: [0.024, 0.0018],
};
// A colour of sky for each pad or voice.
const CURTAINS = [[0.1, 0.9, 0.62], [0.55, 0.3, 1], [1, 0.32, 0.5], [0.2, 0.55, 1]];
const NIGHT = { moon: [0.42, 0.62, 1], sky: [0.03, 0.048, 0.09], haze: [0.022, 0.038, 0.07] };
const DAWN = { sky: [0.14, 0.125, 0.15], haze: [0.12, 0.105, 0.13] };

function level(spectrum, hz, low, high) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(low / hz); i < Math.min(high / hz, spectrum.length); i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 66, 0, 1);
}

export function createScene(canvas, feeds) {
  canvas.classList.add("night-mail");
  canvas.style.touchAction = "pan-y";
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(42, 4 / 3, 0.25, 5200);
  const scene = new THREE.Scene();
  const air = createAir();
  const sky = createSky(air);
  const land = createLand(air);
  const lens = createLens(renderer);
  const train = createTrain(air);
  const smoke = createSmoke(air);
  const works = createWorks(air);
  const moon = new THREE.DirectionalLight(0xffffff, 1);
  const dusk = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  scene.add(sky.dome, land.group, works.group, train.group, smoke.group, moon, moon.target, dusk);

  let song, route, score, shot, consist;
  let time = 0, going = 0, low = 0, airy = 0, mids = 0, murk = 0, mist = 0.02, fog = 0.0022, kick = 0;
  let lastCut = -1, lastStep = 0;
  let frames = 0, seconds = 0, scale = 1;
  let disposed = false;
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), gaze = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();

  // Drag to look around from wherever the camera is. Double-click to let go.
  const turn = new THREE.Vector2();
  let grip = null;
  canvas.addEventListener("pointerdown", (e) => {
    grip = { x: e.clientX, y: e.clientY, from: turn.clone() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!grip) return;
    turn.x = clamp(grip.from.x - ((e.clientX - grip.x) / canvas.clientWidth) * 1.6, -1.1, 1.1);
    turn.y = clamp(grip.from.y + ((e.clientY - grip.y) / canvas.clientHeight) * 0.9, -0.45, 0.45);
  });
  canvas.addEventListener("lostpointercapture", () => { grip = null; });
  canvas.addEventListener("dblclick", () => turn.set(0, 0));
  // The reflection map is drawn on the graphics card, so a lost context takes it.
  let reborn = false;
  canvas.addEventListener("webglcontextrestored", () => {
    reborn = true;
    sky.forget();
  });

  function board(next, tracks) {
    const bars = next.info.length ?? 64;
    const voices = parts(tracks);
    score = createScore(voices, bars, 15 / next.info.bpm, !next.info.length);
    consist = castTrain(voices);
    train.board(consist);
    shot = direct(route, next.info.bpm, trainLength(consist.cars.length));
    lastCut = -1;
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    route = createRoute(next.info, next.info.length ?? 64);
    air.setRoute(route);
    works.setRoute(route);
    board(next, []);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, route.bars, current);
      if (current() && tracks) board(next, tracks);
    } catch (error) {
      console.warn("Night Mail couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !route || disposed) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const period = route.bars * 16;
    const step = route.loop ? at.step - Math.floor(at.step / period) * period : clamp(at.step, 0, period);
    time += dt;
    going = damp(going, at.playing ? 1 : 0, 1.6, dt);
    // On slower graphics cards, step the moving picture down after a
    // sustained dip below 28 frames a second. A still keeps its full size.
    if (at.playing && scale > 0.5) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28) scale *= 0.8;
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(1900000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * pixel), h = Math.round(f.h * pixel);

    const heard = at.playing ? f : {};
    low = damp(low, level(heard.spectrum, f.hzPerBin, 28, 150), 12, dt);
    mids = damp(mids, level(heard.spectrum, f.hzPerBin, 300, 2400), 5, dt);
    airy = damp(airy, level(heard.spectrum, f.hzPerBin, 3500, 14000), 9, dt);
    let thump = 0;
    for (const e of consist.engine) if (e.slot === "exhaust") thump = Math.max(thump, score.parts[e.track]?.attack(step) ?? 0);
    kick = going * thump;

    // The shot, and where it puts the camera.
    const front = step * METRES_PER_STEP;
    const view = (import.meta.env.DEV && window.__view) || shot(step, calm);
    const eyeAt = route.place(view.eye.s, view.eye.side, view.eye.up);
    const inside = route.inTunnel(eyeAt.f) && Math.abs(view.eye.side) < 5;
    eye.set(eyeAt.x, inside ? eyeAt.y : Math.max(eyeAt.y, route.height(eyeAt.x, eyeAt.z) + 1.1), eyeAt.z);
    const lookAt = route.place(view.look.s, view.look.side, view.look.up);
    aim.set(lookAt.x, lookAt.y, lookAt.z);
    if (!calm && view.shake) {
      // The ground shakes as the engine passes, hardest on a kick.
      const rattle = view.shake * going * (0.006 + 0.03 * kick + 0.012 * low);
      eye.x += rattle * Math.sin(time * 61) * Math.sin(time * 13.7);
      eye.y += rattle * Math.sin(time * 47 + 1) * Math.sin(time * 17.3 + 2);
    }
    gaze.subVectors(aim, eye);
    if (turn.x || turn.y) {
      side.crossVectors(gaze, up).normalize();
      gaze.applyAxisAngle(up, turn.x).applyAxisAngle(side, -turn.y);
    }
    camera.position.copy(eye);
    camera.lookAt(aim.addVectors(eye, gaze));
    camera.fov = view.fov * Math.max(1, (4 / 3) / (f.w / f.h)) ** 0.8;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // The air. It changes at once across a cut or a seek, and gently otherwise.
    const u = air.uniforms;
    const bar = step / 16;
    const kind = inside ? "tunnel" : route.kindAt(clamp(route.arc(eyeAt.f) / BAR, 0, route.bars - 1e-6));
    const [wantMist, wantFog] = WEATHER[kind === "tunnel" && !inside ? "cutting" : kind];
    const jump = view.cut !== lastCut || Math.abs(step - lastStep) > 6;
    lastCut = view.cut;
    lastStep = step;
    const rate = jump ? 1e3 : 2.4;
    mist = damp(mist, wantMist, rate, dt);
    fog = damp(fog, wantFog, rate, dt);
    murk = damp(murk, inside ? 1 : 0, rate, dt);
    u.clock.value = time;
    u.mist.value.set(-1, 3, mist);
    u.fogDensity.value = fog;
    // Towards the end of a song that ends, the night does too.
    const last = route.zones.at(-1);
    const eve = last.kind === "plain" && !route.loop ? last.start - 6 : null;
    const dawn = eve === null ? 0 : clamp((bar - eve) / (route.bars - eve), 0, 1) ** 1.6;
    u.dawn.value = dawn;
    // What is heard lights the country: the mids lift the sky, the highs the moon and stars.
    const lift = calm ? 1 : 1 + 0.5 * mids;
    u.moonLight.value.setRGB(...NIGHT.moon).multiplyScalar((1 - 0.55 * dawn) * (calm ? 1 : 0.92 + 0.3 * airy));
    u.skyLight.value.setRGB(...NIGHT.sky.map((c, i) => lerp(c, DAWN.sky[i], dawn) * lift));
    u.haze.value.setRGB(...NIGHT.haze.map((c, i) => lerp(c, DAWN.haze[i], dawn) * (0.9 + 0.2 * lift)));
    sky.material.uniforms.twinkle.value = calm ? 0 : airy * 0.9;
    for (const c of u.pads.value) c.setScalar(0);
    for (const e of consist.engine) {
      if (e.slot !== "sky") continue;
      const held = score.parts[e.track]?.level(step) ?? 0;
      const [r, g, b] = CURTAINS[e.variant % CURTAINS.length];
      const c = u.pads.value[e.variant % 3];
      const bright = going * held * 0.13 * (1 - 0.5 * dawn);
      c.setRGB(c.r + r * bright, c.g + g * bright, c.b + b * bright);
    }
    lens.uniforms.warmth.value = dawn;

    const state = { step, sps: at.sps, playing: at.playing, calm, dt, time, going, front, route, score, camera,
      low, mids, airy, speed: METRES_PER_STEP / at.sps, pixels: h, murk, kick };
    train.update(state);
    smoke.update(state, consist, train.loco.group);
    works.update(state, train.loco.group);
    land.update(camera);

    // The moon and the sky also fall on the train's own iron and paint.
    const open = route.inTunnel(route.along(front - 12)) ? 0.02 : 1;
    moon.position.copy(camera.position).addScaledVector(u.moonDir.value, 100);
    moon.target.position.copy(camera.position);
    moon.color.copy(u.moonLight.value);
    moon.intensity = 3.6 * open;
    dusk.color.copy(u.skyLight.value);
    dusk.intensity = 3 * open;
    scene.environmentIntensity = (1.7 + 0.6 * dawn) * open;

    sky.reflect(renderer, scene);
    lens.resize(w, h);
    lens.render(scene, camera);
  }

  function dispose() {
    disposed = true;
    // After a restored context, three.js still holds the dead context's
    // handles for anything made before the loss, and deleting those only
    // logs warnings. Giving up the context below frees everything anyway.
    if (!reborn) {
      const resources = new Set();
      scene.traverse((node) => {
        if (node.isInstancedMesh) resources.add(node);
        if (node.geometry) resources.add(node.geometry);
        for (const material of [node.material].flat()) if (material) resources.add(material);
      });
      for (const resource of resources) resource.dispose();
      sky.dispose();
      smoke.dispose();
      works.dispose();
      train.dispose();
      air.dispose();
      lens.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (import.meta.env.DEV) {
    // Draw a moment of the song on demand: the preview pane may be hidden.
    window.__nightMail = {
      shot(step, w = 960, h = 720, { calm = false, frames = 3, playing = true, view = null, spectrum = null } = {}) {
        window.__where = { step, sps: 15 / song.info.bpm, playing };
        // { eye: { at, side, up }, look: { at, side, up }, fov } relative to the front buffers.
        const from = (p) => ({ s: step * METRES_PER_STEP + p.at, side: p.side ?? 0, up: p.up ?? 2 });
        window.__view = view ? { eye: from(view.eye), look: from(view.look), fov: view.fov ?? 42, shake: 0, cut: -2 } : null;
        for (let i = 0; i < frames; i++) frame({ w, h, dpr: 1, dt: 1 / 30, calm, spectrum, hzPerBin: 20 });
        return canvas.toDataURL("image/jpeg", 0.92);
      },
      get route() { return route; },
      get song() { return song; },
      setSong, frame,
      get consist() { return consist; },
      get ready() { return !!score && consist?.cars.some((car) => car.parts.length); },
      get shotNow() { return shot(window.__where?.step ?? 0, false); },
      camera, scene, renderer,
    };
  }
  return { setSong, frame, dispose };
}
