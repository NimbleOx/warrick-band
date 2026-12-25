import * as THREE from "three";
import { createAir, EMITTERS } from "./air.js";
import { createBell } from "./bell.js";
import { assign, parts } from "./cast.js";
import { createHall } from "./hall.js";
import { createIron } from "./iron.js";
import { clamp, damp, noiseTexture, tau } from "./kit.js";
import { createLabels } from "./labels.js";
import { createLens } from "./lens.js";
import { createLight } from "./light.js";
import { direct, locate } from "./route.js";
import { createScore } from "./score.js";
import { createWorks } from "./works.js";

const BURSTS = 8; // spark emitters kept for the hoops bursting off the mould

function heard({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  canvas.classList.add("crucible");
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(42, 4 / 3, 0.4, 420);
  const scene = new THREE.Scene();
  const field = noiseTexture();
  const light = createLight(field);
  const lens = createLens(renderer, light);
  const iron = createIron(light);
  const hall = createHall(scene, light, iron);
  const bell = createBell(scene, light, iron);
  const works = createWorks(scene, light, iron);
  const air = createAir(scene, light);
  const labels = createLabels(canvas, () => works.machines);
  const blaze = new THREE.Vector3();

  let song, score, shot, full = 1;
  let sparking = [], hammers = [], valves = [];
  let disposed = false;
  let time = 0, sub = 0, churn = 0, energy = 0, air_ = 0, quake = 0;
  let frames = 0, seconds = 0, scale = 1;

  // Drag to look around from wherever the camera is; double-click to let go.
  const view = new THREE.Vector2();
  let drag = null;
  const down = (e) => {
    drag = { x: e.clientX, y: e.clientY, from: view.clone() };
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag) return;
    view.x = clamp(drag.from.x - (e.clientX - drag.x) / canvas.clientWidth, -1, 1);
    view.y = clamp(drag.from.y + (e.clientY - drag.y) / canvas.clientHeight, -1, 1);
  };
  const release = () => { drag = null; };
  const reset = (e) => {
    if (!labels.locate(e)) view.set(0, 0);
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("dblclick", reset);

  function build(tracks) {
    labels.clear();
    const machines = works.cast(assign(tracks));
    hall.lay(machines.filter((m) => m.foot).map((m) => ({ index: m.owner, x: m.foot.x, z: m.foot.z })));
    sparking = machines.filter((m) => m.sparks).slice(0, EMITTERS - BURSTS);
    hammers = machines.filter((m) => m.dust);
    valves = machines.filter((m) => m.steam);
    const list = sparking.map((m) => ({ ...m.sparks, hue: m.hue,
      ground: m.family === "hammer" ? m.place.y : m.family === "wheel" || m.family === "chain" ? -0.7 : m.family === "rivet" ? 0.7 : 0 }));
    // The break: a ring of emitters where the iron hoops let go.
    for (let i = 0; i < BURSTS; i++) {
      const a = (i + 0.5) * tau / BURSTS, y = [3.1, 6.4, 9.8, 13.1][i % 4];
      const out = new THREE.Vector3(Math.sin(a), 0.25, Math.cos(a));
      list[EMITTERS - BURSTS + i] = { at: out.clone().multiplyScalar(6.2 - 0.18 * y).setY(y), aim: out.normalize(),
        spread: 0.95, speed: 17, life: 2.3, hue: [1, 0.85, 0.6], ground: 0 };
    }
    air.emitters(list);
    air.quiet();
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    shot = direct(next.info, bars);
    score = createScore(next, [], bars);
    full = 1;
    build([]);
    const current = () => !disposed && song === next;
    try {
      const recorded = await feeds.tracks(next, bars, current);
      if (current() && recorded) {
        const tracks = parts(recorded);
        score = createScore(next, tracks, bars);
        // Now the notes are known, sections without a type can be told apart.
        const total = score.work(bars * 16) || 1;
        shot = direct(next.info, bars, (from, to) => (score.work(to * 16) - score.work(from * 16)) / total / ((to - from) / bars));
        full = score.work(shot.peak * 16 - 0.01) || 1;
        build(tracks);
      }
    } catch (error) {
      console.warn("Crucible couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !score) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const playing = at.playing;
    const notes = score(at.step, at.sps);
    if (!calm) time += dt * (playing ? 1 : 0.4);

    // On a slow GPU step the moving picture down after a sustained dip below
    // 28 fps, never for a single stall. A still frame keeps full resolution.
    if (playing && scale > 0.5 && dt < 0.25) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28) scale *= 0.78;
        frames = seconds = 0;
      }
    }
    const dpr = Math.min(f.dpr, 2, Math.sqrt(1700000 / (f.w * f.h))) * (playing ? scale : 1);
    const w = Math.max(2, Math.round(f.w * dpr)), h = Math.max(2, Math.round(f.h * dpr));
    lens.resize(w, h);

    // The recording says what is about to sound; the live spectrum says what
    // is sounding. Either may light the hall.
    const live = playing ? 1 : 0;
    const low = Math.max(notes.sub, 0.8 * heard(f, 24, 120));
    sub = damp(sub, live * low, calm ? 2 : low > sub ? 14 : 3.5, dt);
    churn = damp(churn, live * notes.churn, calm ? 2 : 6, dt);
    energy = damp(energy, live * Math.max(notes.energy, heard(f, 150, 6000)), calm ? 2 : 6, dt);
    air_ = damp(air_, live * heard(f, 2500, 14000), calm ? 2 : 9, dt);
    const thud = playing && !calm ? Math.exp(-notes.thud / 0.16) : 0;

    light.clock.value = time;
    light.river.value.set(0.22 + 0.78 * sub, churn, thud, 0.3 + 0.7 * sub);
    lens.uniforms.shimmer.value = calm ? 0.25 : 0.7 + 0.6 * sub;

    const stage = shot(at.step, calm);
    // The mould fills with the work done so far and is full when it breaks.
    const fill = Math.min(1, stage.reveal > 0 ? 1 : notes.work / full) * (1 - stage.shut);
    bell.update({ ...stage, fill, time, calm });
    const bare = stage.reveal + 0.012 * fill * (1 + 4 * stage.strain);
    blaze.set(2.3 * stage.heat ** 1.35, 1.45 * stage.heat ** 2.9, 1.04 * stage.heat ** 2.9)
      .multiplyScalar(bare * (5 + 26 * stage.heat ** 3) * (1 + 0.25 * energy));
    light.lampAt.value[0].set(bell.lamp.x, bell.lamp.y + 2.5 * stage.reveal, bell.lamp.z, 110);
    light.lampHue.value[0].copy(blaze);
    light.glare.value = stage.flash * (calm ? 0.3 : 1);

    works.update(notes.parts, { dt, calm, playing, focus: labels.focus });

    // Sparks, dust and steam follow from how long ago each blow landed.
    const loud = playing && !calm ? 1 : 0;
    sparking.forEach((m, i) => {
      const note = notes.parts[m.place.index];
      air.spark(i, note.since, note.prior, loud * note.velocity * m.sparks.share / 3, note.count, m.sparks.at);
    });
    hammers.forEach((m, i) => {
      const note = notes.parts[m.place.index];
      air.dust(i, m.dust, note.since, loud * note.velocity);
    });
    valves.forEach((m, i) => {
      const note = notes.parts[m.place.index];
      air.steam(i, m.steam, note.since, note.prior, loud * note.velocity, note.count);
    });
    const broke = (stage.bar - shot.peak) * 16 * at.sps;
    for (let i = 0; i < BURSTS; i++) air.spark(EMITTERS - BURSTS + i, broke >= 0 ? broke : 99, 99, stage.shut < 1 && !calm ? 1 : 0, 0);
    air.update({ energy: Math.min(1, 0.6 * energy + 0.5 * air_ + 0.5 * stage.flash), height: h, aspect: w / h });

    const eye = locate(stage.pose);
    // Each kick is felt through the floor, the break most of all.
    quake = calm ? 0 : Math.max(0.035 * thud, 0.5 * stage.flash ** 2, 0.1 * stage.strain);
    camera.position.set(eye.x + quake * Math.sin(time * 71), eye.y + quake * Math.sin(time * 83 + 1), eye.z + quake * Math.sin(time * 67 + 2));
    if (!calm) camera.position.y += 0.12 * Math.sin(time * 0.37);
    camera.lookAt(stage.pose[3], stage.pose[4], stage.pose[5]);
    camera.rotateY(-0.7 * view.x);
    camera.rotateX(0.45 * view.y);
    if (import.meta.env.DEV && window.__view) {
      // Look from anywhere while working on the scene: { eye, to, fov }.
      camera.position.set(...window.__view.eye);
      camera.lookAt(...window.__view.to);
      stage.pose[6] = window.__view.fov ?? 45;
    }
    camera.aspect = w / h;
    // Hold the composition on a narrow canvas by widening the lens.
    const fit = Math.max(1, (4 / 3) / camera.aspect);
    camera.fov = 360 / Math.PI * Math.atan(Math.tan(stage.pose[6] * Math.PI / 360) * fit);
    camera.updateProjectionMatrix();
    labels.update(camera);
    lens.render(scene, camera);
  }

  function dispose() {
    disposed = true;
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("lostpointercapture", release);
    canvas.removeEventListener("dblclick", reset);
    canvas.classList.remove("crucible");
    labels.dispose();
    const resources = new Set([field, iron]);
    scene.traverse((node) => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      if (node.material) resources.add(node.material);
    });
    for (const resource of resources) resource.dispose();
    works.dispose();
    air.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (import.meta.env.DEV && window.__crucible?.canvas === canvas) delete window.__crucible;
  }

  if (import.meta.env.DEV) {
    // Draw frames on demand: the preview pane does not run animation frames
    // while it is hidden.
    window.__crucible = {
      canvas, scene, camera, light, renderer, works, setSong, frame, dispose,
      get song() { return song; },
      get route() { return shot; },
      shot(w = 960, h = 720, n = 3, quality = 0.9) {
        for (let i = 0; i < n; i++) frame({ w, h, dpr: 1, dt: 1 / 60, calm: window.__calm === true, spectrum: null, hzPerBin: 1 });
        return canvas.toDataURL("image/jpeg", quality);
      },
      // Several bars side by side in one picture, posted to a local collector.
      // A bar may come with its own camera: [bar, { eye, to, fov }].
      async sheet(name, bars, cols = 2, w = 640, h = 480, playing = true) {
        const board = document.createElement("canvas");
        board.width = cols * w;
        board.height = Math.ceil(bars.length / cols) * h;
        const pen = board.getContext("2d");
        bars.forEach((entry, i) => {
          const [bar, look] = Array.isArray(entry) ? entry : [entry, null];
          window.__view = look;
          window.__where = { step: bar * 16, sps: 15 / song.info.bpm, playing };
          this.shot(w, h, 4);
          pen.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h);
        });
        window.__view = null;
        await fetch("http://127.0.0.1:5631/?name=" + name, { method: "POST", body: board.toDataURL("image/jpeg", 0.88) });
        return name;
      },
    };
  }
  return { setSong, frame, dispose };
}
