import * as THREE from "three";
import { castMachine } from "./cast.js";
import { createEnvironment, createHall, createLanterns, HALL } from "./hall.js";
import { clamp, createHalos, createMetals, damp, grainTexture } from "./kit.js";
import { createLens } from "./lens.js";
import { createMachine } from "./machine.js";
import { createEnergy } from "./score.js";
import { direct } from "./timing.js";

function heard({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const camera = new THREE.PerspectiveCamera(41, 4 / 3, 0.3, 140);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05080d, 0.0115);
  let environment = createEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.6;
  const film = createLens(renderer);

  const clock = { value: 0 }, motion = { value: 1 };
  const grain = grainTexture();
  const metals = createMetals(grain, clock, motion);
  const halos = createHalos(900);
  const hall = createHall(scene, grain, clock);
  scene.add(halos.mesh);
  // Lamplight from the front, where the daylight never reaches.
  const lamps = [[-17, 9, 15], [17, 9, 15], [0, 17, 24]].map(([x, y, z], i) => {
    const light = new THREE.PointLight(i < 2 ? 0xffb066 : 0xffc890, 0, 0, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  });
  scene.add(new THREE.HemisphereLight(0x6f8fb4, 0x3a2c1e, 0.14));
  const lanterns = createLanterns(scene, metals, halos, lamps);
  // The machine takes what halos are left, and hands them back between songs.
  const machine = createMachine(scene, metals, halos, clock, grain);

  let song, layout, director, energy;
  let time = 0, low = 0, mid = 0, high = 0, intensity = 0;
  let frames = 0, seconds = 0, scale = 1;
  let disposed = false;
  const view = new THREE.Vector2();
  const target = new THREE.Vector3();
  let drag;
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY, from: view.clone() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    view.x = clamp(drag.from.x - (e.clientX - drag.x) / canvas.clientWidth, -1, 1);
    view.y = clamp(drag.from.y + (e.clientY - drag.y) / canvas.clientHeight, -1, 1);
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  canvas.addEventListener("dblclick", () => view.set(0, 0));
  // A restored context has lost what the brass reflects.
  canvas.addEventListener("webglcontextrestored", () => {
    environment.dispose();
    environment = createEnvironment(renderer);
    scene.environment = environment.texture;
  });

  function stage(tracks, next) {
    const bars = next.info.length ?? 64;
    const timing = { sps: 15 / next.info.bpm, bars, loop: !next.info.length, direct: director };
    layout = castMachine(tracks);
    energy = createEnergy(tracks, bars, timing.sps, timing.loop);
    machine.build(layout, timing);
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    director = direct(next.info, bars);
    stage([], next);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (current() && tracks) stage(tracks, next);
    } catch (error) {
      console.warn("Orrery couldn't read the tracks:", error);
    }
  }

  // The camera circles the front of the machine: the windows stay behind it.
  function aim(shot, aspect) {
    const reach = layout.radius + 2.9;
    const fit = Math.max(1, (4 / 3) / aspect);
    const azimuth = shot.azimuth + 0.6 * view.x, elevation = clamp(shot.elevation + 0.45 * view.y, 0.03, 1.25);
    target.set(shot.side * reach, shot.look * layout.height, 0);
    const distance = shot.distance * reach * fit;
    camera.position.set(
      target.x + distance * Math.sin(azimuth) * Math.cos(elevation),
      target.y + distance * Math.sin(elevation),
      target.z + distance * Math.cos(azimuth) * Math.cos(elevation));
    // Stay inside the columns and off the floor.
    const out = Math.hypot(camera.position.x, camera.position.z), most = HALL - 5.6;
    if (out > most) {
      camera.position.x *= most / out;
      camera.position.z *= most / out;
    }
    camera.position.y = Math.max(0.7, camera.position.y);
    camera.fov = shot.fov * (out > most ? 1 + 0.5 * (out / most - 1) : 1);
    camera.aspect = aspect;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }

  function draw(f, at, w, h) {
    const { calm, dt } = f;
    const now = director(at.step, calm);
    const sound = energy(at.step);
    if (!calm) time += dt * (at.playing ? 1 : 0.35);
    clock.value = time;
    motion.value = calm ? 0 : 1;
    // The live spectrum is the ambient light: lamps on the low end, the
    // shafts on the middle, the dust and the glass on the top.
    const playing = at.playing ? 1 : 0;
    low = damp(low, playing * Math.max(heard(f, 28, 150), 0.5 * sound.pulse), calm ? 2 : 11, dt);
    mid = damp(mid, playing * heard(f, 300, 2600), calm ? 2 : 5, dt);
    high = damp(high, playing * heard(f, 4200, 14000), calm ? 2 : 7, dt);
    intensity = damp(intensity, playing * sound.intensity, 2, dt);

    const moved = machine.update({ step: at.step, dt, calm, playing: at.playing, direct: now, turnAt: director.turn, pulse: sound.pulse, time });
    const open = moved?.open ?? 0;
    const { ambience, sun } = hall;
    ambience.shafts.value = 0.5 + 0.3 * intensity + 0.45 * mid - 0.25 * now.wane;
    ambience.glow.value = 0.3 * intensity + 0.7 * high;
    ambience.sparkle.value = high;
    ambience.core.value = open;
    ambience.height.value = h;
    hall.dustHeart.set(0, layout.centre, 0);
    sun.intensity = 1.9 + 0.6 * intensity + 1.1 * mid;
    const flicker = 0.92 + 0.05 * Math.sin(time * 7.3) + 0.03 * Math.sin(time * 12.1);
    lamps[0].intensity = lamps[1].intensity = (46 + 30 * intensity + 70 * low) * flicker * (1 - 0.3 * now.wane);
    lamps[2].intensity = 50 + 40 * intensity;
    lanterns((0.75 + 0.5 * intensity + 0.9 * low) * flicker * (1 - 0.3 * now.wane), time);
    film.warmth.value = open;
    // Let the eye close a little against the open core.
    renderer.toneMappingExposure = 1.08 - 0.2 * open;
    aim((import.meta.env.DEV && window.__view) || now.shot, w / h);
    film.render(scene, camera, w, h);
  }

  function frame(f) {
    if (!f.w || !f.h || !song || disposed) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    // Keep the full picture while it holds 28 frames a second. After a
    // sustained dip, never a single stall, step the moving picture down.
    if (at.playing && scale > 0.5) {
      seconds += f.dt;
      if (++frames === 45) {
        if (seconds > frames / 28) scale *= 0.8;
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(1700000 / (f.w * f.h))) * (at.playing ? scale : 1);
    draw(f, at, Math.round(f.w * pixel), Math.round(f.h * pixel));
  }

  if (import.meta.env.DEV) {
    // Draw frames on demand, for a look at any bar without the transport
    // (or a visible tab): __orrery.shot(960, 720) returns a JPEG data URL.
    window.__orrery = {
      shot(w = 960, h = 720, settle = 8, calm = false) {
        const at = window.__where || feeds.where();
        for (let i = 0; i < settle; i++) draw({ dt: 0.06, calm, spectrum: null, hzPerBin: 1 }, at, w, h);
        draw({ dt: 0.016, calm, spectrum: null, hzPerBin: 1 }, at, w, h);
        return canvas.toDataURL("image/jpeg", 0.9);
      },
      get layout() { return layout; },
      get info() { return renderer.info; },
      // Seconds for one finished frame at this size, averaged over n.
      time(n = 20, w = 960, h = 720) {
        const at = window.__where || feeds.where();
        const gl = renderer.getContext();
        const start = performance.now();
        for (let i = 0; i < n; i++) draw({ dt: 0.016, calm: false, spectrum: null, hzPerBin: 1 }, at, w, h);
        gl.finish();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        return (performance.now() - start) / n;
      },
      renderer,
      get song() { return song; },
      // Any song, or a copy of one without a length to see it as a loop.
      play: setSong,
    };
  }

  function dispose() {
    disposed = true;
    machine.dispose();
    hall.dispose();
    metals.dispose();
    const resources = new Set([grain]);
    scene.traverse((node) => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      if (node.material) resources.add(node.material);
      if (node.shadow?.map) resources.add(node.shadow.map);
    });
    for (const resource of resources) resource.dispose();
    environment.dispose();
    film.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { setSong, frame, dispose };
}
