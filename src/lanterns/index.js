// Ten Thousand Lanterns: a river town on festival night. Every recorded note
// lets a paper lantern go, the drums are fireworks, and nothing leaves the
// sky, so by the last bar it holds the whole song. See README.md.
import * as THREE from "three";
import { createMotes, createShadows, createSmoke } from "./air.js";
import { createAura } from "./aura.js";
import { createCity } from "./city.js";
import { direct, storyboard } from "./director.js";
import { createFireworks } from "./fireworks.js";
import { createShared } from "./gl.js";
import { afloat, createLamps } from "./lamps.js";
import { createLanterns } from "./lanterns.js";
import { createLens } from "./lens.js";
import { createPapers } from "./papers.js";
import { createScore } from "./score.js";
import { createSky } from "./sky.js";
import { createWater } from "./water.js";

const { clamp, damp } = THREE.MathUtils;

function loudness({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.info.autoReset = false; // count the whole frame, mirror pass and lens included
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const camera = new THREE.PerspectiveCamera(46, 4 / 3, 0.6, 5000);
  const scene = new THREE.Scene();
  const shared = createShared();
  const lens = createLens(renderer, hdr);
  const water = createWater(shared, hdr);
  const city = createCity(shared);
  const fixed = city.lamps.concat(afloat());
  const lamps = createLamps(shared, fixed);
  const aura = createAura(shared, hdr);
  const papers = createPapers(shared);
  const smoke = createSmoke(shared);
  const lanterns = createLanterns(shared);
  const fireworks = createFireworks(shared);
  const motes = createMotes(shared);
  scene.add(createSky(shared), city.group, water.mesh, papers.group, createShadows(shared, city.people), smoke.mesh, motes, lamps.mesh, ...lanterns.meshes, ...fireworks.meshes);

  let song, score, shoot, waiting;
  let clock = 0, bass = 0, glow = 0;
  let frames = 0, seconds = 0, scale = 1;
  let disposed = false;
  const aim = new THREE.Vector3(), ahead = new THREE.Vector3();
  const look = new THREE.Vector2();
  let grip;

  // Drag to look around; double-click to let go.
  canvas.addEventListener("pointerdown", (e) => {
    grip = { x: e.clientX, y: e.clientY, from: look.clone() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!grip) return;
    look.x = clamp(grip.from.x - (e.clientX - grip.x) / canvas.clientWidth, -1, 1);
    look.y = clamp(grip.from.y + (e.clientY - grip.y) / canvas.clientHeight, -1, 1);
  });
  canvas.addEventListener("lostpointercapture", () => { grip = null; });
  canvas.addEventListener("dblclick", () => look.set(0, 0));
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("webglcontextrestored", () => city.forget());

  // Each part's lanterns wait in a row where it stands, in its own paper, and
  // brighten as it plays.
  function rack() {
    if (waiting) {
      scene.remove(waiting.mesh);
      waiting.mesh.geometry.dispose();
      waiting.mesh.material.dispose();
    }
    const list = [];
    for (const part of score.parts) {
      if (part.drum) continue;
      for (let k = 0; k < 5; k++) {
        list.push({
          x: part.site.x - 1.3 + (k % 2) * 0.7, y: part.site.y - 1.25, z: part.site.z + (k - 2) * 0.62 * part.site.across,
          size: 0.55 * part.paper.size, color: part.paper.color, kind: 4 + part.paper.shape, seed: k / 5, part: part.track,
        });
      }
    }
    waiting = createLamps(shared, list, true);
    waiting.list = list;
    scene.add(waiting.mesh);
  }

  function cast(next, tracks, bars) {
    score = createScore(next, tracks, bars);
    lanterns.fly(score);
    fireworks.load(score);
    smoke.load(score);
    rack();
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    shoot = direct(next.info, bars);
    cast(next, [], bars);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (current() && tracks) cast(next, tracks, bars);
    } catch (error) {
      console.warn("Ten Thousand Lanterns couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !score) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    // On a slow GPU step the moving picture down after a sustained dip below
    // 28 frames a second, never for a single stall, and step back up once
    // there is room. A frame that took a tenth of a second or more says the
    // tab was held back, not that the GPU is slow.
    if (at.playing && dt < 0.095) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28 && scale > 0.55) scale *= 0.8;
        else if (seconds < frames / 55 && scale < 1) scale = Math.min(1, scale * 1.12);
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(1900000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.max(2, Math.round(f.w * pixel)), h = Math.max(2, Math.round(f.h * pixel));
    if (shared.frame.value.x !== w || shared.frame.value.y !== h) {
      renderer.setSize(w, h, false);
      lens.resize(w, h);
      shared.frame.value.set(w, h);
    }

    const step = Math.max(0, score.loop ? at.step : Math.min(at.step, score.period));
    const lap = score.loop ? Math.floor(step / score.period) : 0;
    const now = (step - lap * score.period) * score.sps;
    const heard = score.sample(step);
    clock += dt * (calm ? 0.35 : at.playing ? 1 : 0.5);
    const live = at.playing ? f : {};
    const low = Math.max(heard.bass, 0.9 * loudness(live, 28, 150));
    const loud = Math.max(0.75 * heard.energy + 0.25 * heard.beat, loudness(live, 150, 9000));
    bass = damp(bass, at.playing ? low : 0.12, calm ? 1.5 : low > bass ? 16 : 3.5, dt);
    glow = damp(glow, at.playing ? loud : 0.3, calm ? 1.5 : 5, dt);
    shared.clock.value = clock;
    shared.now.value = now;
    shared.bass.value = calm ? 0.5 * bass : bass;
    shared.glow.value = glow;
    shared.still.value = calm ? 1 : 0;

    const shot = (import.meta.env.DEV && window.__view) || shoot(step, calm);
    shared.outro.value = shot.outro ?? 0;
    // A slow breath on top of the planned move, and wherever the listener has dragged it.
    const drift = calm ? 0 : 1;
    camera.position.set(shot.eye[0] + drift * 0.5 * Math.sin(clock * 0.21), shot.eye[1] + drift * 0.22 * Math.sin(clock * 0.17 + 1),
      shot.eye[2] + drift * 0.4 * Math.sin(clock * 0.13 + 2));
    aim.set(...shot.aim).sub(camera.position);
    const reach = aim.length();
    const yaw = Math.atan2(aim.x, aim.z) - look.x * 1.1 + drift * 0.012 * Math.sin(clock * 0.19);
    const pitch = clamp(Math.asin(aim.y / reach) + look.y * 0.7, -1.2, 1.4);
    aim.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(reach).add(camera.position);
    camera.lookAt(aim);
    camera.aspect = w / h;
    // Keep the planned width of view when the picture is narrower than 4:3.
    const fit = Math.max(1, (4 / 3) / camera.aspect);
    camera.fov = (360 / Math.PI) * Math.atan(Math.tan((shot.fov * Math.PI) / 360) * fit);
    camera.updateProjectionMatrix();

    lanterns.update(now, lap);
    shared.aloft.value = Math.min(1, (lap ? score.lanterns.length : lanterns.released) / 2400);
    fireworks.update(now, score, calm, dt);
    smoke.update(now, calm);
    if (waiting?.list.length) {
      const { array } = waiting.levels;
      waiting.list.forEach((l, i) => {
        l.level = array[i * 2 + 1] = 0.45 + 2.4 * score.attack(l.part, step - lap * score.period) * (calm ? 0.4 : 1);
      });
      waiting.levels.needsUpdate = true;
    }

    renderer.info.reset();
    camera.updateMatrixWorld();
    camera.getWorldDirection(ahead);
    // Below full quality, bring the detailed models in closer as well.
    const near = scale > 0.9 ? 1 : 0.6;
    city.shadows(renderer);
    papers.choose({
      eye: camera.position, ahead, reach: camera.projectionMatrix.elements[5] * h, now, span: score.span,
      released: lanterns.released, lanterns: score.lanterns, lamps: waiting ? [fixed, waiting.list] : [fixed],
    });
    city.props.choose(camera.position, ahead, near);
    aura.draw(renderer, lanterns.geometry, score.span, lanterns.released > 0);
    motes.visible = false;
    city.layers(camera, true);
    city.show(camera, true);
    water.reflect(renderer, scene, camera, w, h);
    motes.visible = true;
    city.layers(camera, false);
    city.show(camera, false, near);
    renderer.setRenderTarget(lens.picture);
    renderer.render(scene, camera);
    lens.develop(camera, { focus: shot.focus, aperture: calm ? 0 : shot.aperture, rich: scale > 0.7, clock, calm });
  }

  function dispose() {
    disposed = true;
    const resources = new Set();
    scene.traverse((node) => {
      if (node.geometry) resources.add(node.geometry);
      if (node.material) resources.add(node.material);
    });
    for (const resource of resources) resource.dispose();
    lanterns.dispose();
    city.dispose();
    aura.dispose();
    fireworks.dispose();
    water.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (import.meta.env.DEV) delete window.__lanterns;
  }

  if (import.meta.env.DEV) {
    // Draw one frame on demand (the preview pane does not always run frames)
    // and report what the scene is holding.
    window.__lanterns = {
      shot(w = 1200, h = 900, calm = false, quality = 0.9) {
        for (let i = 0; i < 2; i++) frame({ w, h, dpr: 1, dt: 1 / 60, calm, spectrum: null, hzPerBin: 1 });
        return canvas.toDataURL("image/jpeg", quality);
      },
      state: () => ({
        lanterns: score?.lanterns.length, released: lanterns.released, total: score?.total, sps: score?.sps, bars: score && score.period / 16, loop: score?.loop,
        board: song && storyboard(song.info, song.info.length ?? 64).map((s) => `${s.start}:${s.shot}`).join(" "),
        parts: score?.parts.map((p) => `${p.name}: ${p.family}${p.site ? ` @ ${p.site.kind} ${p.site.x},${p.site.z}` : ""} (${p.onsets.length})`),
        fireworks: score && Object.fromEntries(Object.entries(score.fireworks).map(([k, v]) => [k, v.length])),
        shot: shoot?.(((import.meta.env.DEV && window.__where) || feeds.where()).step),
        solid: papers.count, model: city.triangles, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, scale,
        memory: { ...renderer.info.memory },
      }),
      renderer, scene,
      // Look at the picture a slow machine gets.
      stepDown: (to) => (scale = to),
      // No song in the book loops at present: hear this one as a 64-bar loop.
      asLoop: () => setSong({ ...song, info: { ...song.info, length: undefined } }),
    };
  }

  return { setSong, frame, dispose };
}
