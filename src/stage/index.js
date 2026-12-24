// The band on stage: a picture of people playing the song, as it plays.
//
// The song's notes are known before they sound (src/tracks/record.js runs
// through a silent copy), so this is less a visualizer than a performance:
// castBand() decides who's needed, each player is built with their instrument,
// and every frame each is posed for exactly where the song is.
//
// This file is loaded only when the band is first shown: it brings three.js
// with it.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { ACCENT, BLUE, V, clamp, dice, dispose, ease, group, painted, smooth } from "./parts.js";
import { castBand, seatBand } from "./lineup.js";
import { Line, loudness } from "./score.js";
import { createSet } from "./set.js";
import { createDrummer } from "./players/drums.js";
import { createKeys } from "./players/keys.js";
import { createHarpist, createSinger } from "./players/harp.js";
import { createMalletPlayer } from "./players/mallets.js";
import { createOrchestraPercussionist, createPercussionist } from "./players/percussion.js";
import { createStandIn } from "./players/standin.js";
import { createBassist, createCellist, createGuitarist, createSectionPlayer, createUpright, createViolinist } from "./players/strings.js";
import { createWindPlayer } from "./players/wind.js";

const MAKERS = {
  drums: createDrummer,
  keys: createKeys,
  guitar: createGuitarist,
  bass: createBassist,
  upright: createUpright,
  strings: createSectionPlayer,
  violin: createViolinist,
  cello: createCellist,
  wind: createWindPlayer,
  mallets: createMalletPlayer,
  percussion: createPercussionist,
  orchestra: createOrchestraPercussionist,
  harp: createHarpist,
  voice: createSinger,
};

const LOOP_BARS = 64; // how much of a song with no end is run through

// The loudest level in a stretch of the spectrum, 0 to 1
function heard(spectrum, hzPerBin, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  const last = Math.min(spectrum.length - 1, Math.floor(hi / hzPerBin));
  for (let bin = Math.floor(lo / hzPerBin); bin <= last; bin++) db = Math.max(db, spectrum[bin]);
  return clamp((db + 85) / 75);
}

/**
 * Sets the stage up on `canvas`. `feeds` is how it hears about the song:
 *   tracks(song, bars)  resolves with the song's tracks (see record.js)
 *   where()             { step, sps, playing }: where the song is, in 16th
 *                       notes as they're heard, how long one lasts in
 *                       seconds, and whether it's playing
 */
export function createStage(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 120);
  const set = createSet(scene);
  // Something for the brass and the lacquer to reflect
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  pmrem.dispose();

  // Lit keys, cymbals and the stage's edge bloom a little
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.5, 1.7);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const band = group([], { name: "band" });
  scene.add(band);
  const glowMap = painted(128, (ctx, size) => {
    const fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    fade.addColorStop(0, "rgba(255,255,255,0.9)");
    fade.addColorStop(0.5, "rgba(255,255,255,0.3)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  }, { shared: true });

  let song = null;
  let request = 0;
  let players = []; // { update, level, glow }
  let bars = 0;
  let lights = 0; // 0 dark, 1 up
  let wantLights = 0;
  let pending = null; // a band that's built and waiting for the lights to go down
  let live = 0;
  let size = { w: 0, h: 0, dpr: 0 };
  let energy = 0;
  let lastBeat = -1;
  // Where the camera looks from: set for each band, nudged by dragging
  const view = { wide: 5, deep: 3, back: -2, lift: 0, yaw: 0, pitch: 0, dragYaw: 0, dragPitch: 0, dist: 12, centre: V(0, 1, 0) };

  // ── Building a band ──

  function build(tracks) {
    const made = group([], { name: "band" });
    const list = [];
    const parts = castBand(tracks);
    const seating = seatBand(parts);
    const random = dice(`${song.id}`);
    const sps = 15 / song.info.bpm;
    const risers = [];
    for (const seat of seating.seats) {
      // While developing: window.__model = { wind: "sax" } tries an instrument no song has yet
      const swap = import.meta.env.DEV && window.__model?.[seat.part.role];
      const part = swap ? { ...seat.part, model: swap } : seat.part;
      const ctx = { random: dice(`${song.id}:${part.id}:${seat.index}:${Math.floor(random() * 1e6)}`), sps, info: song.info, seat };
      let player;
      try {
        player = (MAKERS[part.role] ?? createStandIn)(part, seat.index, ctx);
      } catch (error) {
        console.error(`Couldn't put the ${part.label} on stage:`, error);
        player = createStandIn(part, seat.index, ctx);
      }
      // The back row stands on platforms when there's a row in front of it
      const high = seat.row === seating.rows.at(-1) && seating.rows.length > 1 ? (seating.rows.length > 2 ? 0.52 : 0.3) : seat.row === 1 && seating.rows.length > 2 ? 0.22 : 0;
      player.root.position.set(seat.x, high, seat.z);
      player.root.rotation.y = seat.yaw;
      if (high > 0) risers.push([seat.x, seat.z - 0.05 + (player.offset ?? 0), seat.wide * 1.02, Math.max(seat.deep, 1.3), high, seat.yaw]);
      made.add(player.root);
      // A pool of light under each player that brightens as they play
      const hits = part.role === "drums" || part.role === "percussion" || part.role === "orchestra";
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: glowMap, color: hits ? BLUE : ACCENT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(seat.x, high + 0.02, seat.z + 0.15);
      glow.scale.set(seat.wide * 1.5, seat.wide * 1.25, 1);
      glow.renderOrder = 2;
      made.add(glow);
      const events = (part.hits.length ? part.hits : part.notes).map((note) => ({ t: note.start, d: note.length, v: note.velocity }));
      list.push({ ...player, part, seat, glow: glow.material, line: new Line(events), level: 0 });
    }
    return { made, list, seating, risers };
  }

  function show({ made, list, seating, risers }) {
    for (const child of [...band.children]) {
      band.remove(child);
      dispose(child);
    }
    set.clearRisers();
    for (const riser of risers) set.riser(...riser);
    band.add(made);
    players = list;
    // Frame everybody: the widest row, and from the front row to the back
    view.wide = Math.max(3.2, seating.wide + 0.9);
    const front = Math.max(...seating.seats.map((seat) => seat.z), 0);
    const back = Math.min(...seating.seats.map((seat) => seat.z), 0);
    view.centre.set(0, 1.0 + (seating.rows.length - 1) * 0.12, (front + back) / 2);
    view.deep = front - back + 2.5;
    view.dragYaw = view.dragPitch = 0;
  }

  /** The song to play (again, after its file was saved). */
  async function setSong(next) {
    song = next;
    const mine = ++request;
    bars = song.info.length ?? LOOP_BARS;
    wantLights = 0;
    let tracks = null;
    try {
      tracks = await feeds.tracks(song, bars, () => mine === request);
    } catch (error) {
      console.error(`Couldn't work out who plays ${song.info.title}:`, error);
    }
    if (mine !== request) return;
    try {
      pending = build(tracks ?? []);
    } catch (error) {
      console.error(`Couldn't set the stage for ${song.info.title}:`, error);
      pending = { made: group(), list: [], seating: { seats: [], rows: [0], wide: 4 }, risers: [] };
    }
  }

  // ── The camera ──

  function aimCamera(time, calm) {
    const aspect = size.w / size.h;
    camera.aspect = aspect;
    // Far enough back to see the whole width of the band, and its depth
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    const across = (view.wide / 2) / (Math.tan(half) * aspect);
    const tall = (2.9 + view.deep * 0.2) / 2 / Math.tan(half);
    const dist = Math.max(across, tall) + view.deep * 0.3;
    view.dist = ease(view.dist, dist, 0.016, 0.6);
    const drift = calm ? 0 : Math.sin(time * 0.11) * 0.13;
    const yaw = view.dragYaw + drift;
    const pitch = clamp(0.3 + view.dragPitch + (calm ? 0 : Math.sin(time * 0.07) * 0.012), 0.04, 0.9);
    camera.position.set(
      view.centre.x + Math.sin(yaw) * Math.cos(pitch) * view.dist,
      view.centre.y + Math.sin(pitch) * view.dist,
      view.centre.z + Math.cos(yaw) * Math.cos(pitch) * view.dist,
    );
    camera.lookAt(view.centre.x, view.centre.y - 0.05, view.centre.z);
    // While developing: window.__view = { at: [x, y, z], to: [x, y, z] } looks from anywhere
    if (import.meta.env.DEV && window.__view) {
      camera.position.set(...window.__view.at);
      camera.lookAt(...window.__view.to);
    }
    if (import.meta.env.DEV) camera.fov = window.__view?.fov ?? 30; // and from as close as it likes
    camera.updateProjectionMatrix();
  }

  // Drag to look round the band; double-click to go back to the front
  let drag = null;
  canvas.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, y: event.clientY, yaw: view.dragYaw, pitch: view.dragPitch };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    view.dragYaw = clamp(drag.yaw - (event.clientX - drag.x) * 0.006, -1.5, 1.5);
    view.dragPitch = clamp(drag.pitch + (event.clientY - drag.y) * 0.004, -0.15, 0.6);
  });
  const release = () => (drag = null);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("dblclick", () => (view.dragYaw = view.dragPitch = 0));

  // ── Every frame ──

  /** Draws a frame. `f` is what the other visualizers get (see visualizers.js). */
  function frame(f) {
    const dpr = Math.min(f.dpr, 2);
    if (size.w !== f.w || size.h !== f.h || size.dpr !== dpr) {
      size = { w: f.w, h: f.h, dpr };
      renderer.setPixelRatio(dpr);
      renderer.setSize(f.w, f.h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(f.w, f.h);
    }
    if (!f.w || !f.h) return;
    const time = performance.now() / 1000;
    const { dt } = f;

    // Between songs the lights go down, the band changes, and they come up again
    lights = ease(lights, wantLights, dt, wantLights ? 0.5 : 0.18);
    if (pending && lights < 0.04) {
      show(pending);
      pending = null;
      wantLights = 1;
    }

    // While developing: window.__where = { step, sps, playing } poses the band at any moment
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    live = ease(live, at.playing ? 1 : 0, dt, at.playing ? 0.12 : 0.5);
    // A song with no end goes round
    const total = bars * 16;
    const pos = song?.info.length ? Math.min(at.step, total) : at.step % total;
    const beatNow = Math.floor(pos / 4);
    const beat = at.playing && beatNow !== lastBeat ? 1 : 0;
    lastBeat = beatNow;
    const frameFor = { pos, sps: at.sps, dt, time, live, calm: f.calm };
    for (const player of players) {
      try {
        player.update(frameFor);
      } catch (error) {
        if (!player.failed) console.error(`The ${player.part.label} stopped playing:`, error);
        player.failed = true;
      }
      const loud = live * loudness(player.line, pos, at.sps);
      player.level = Math.max(loud, ease(player.level, loud, dt, 0.3));
      player.glow.opacity = lights * (0.035 + player.level * 0.3);
    }

    const bass = heard(f.spectrum, f.hzPerBin, 30, 140);
    const all = (bass + heard(f.spectrum, f.hzPerBin, 140, 2000) + heard(f.spectrum, f.hzPerBin, 2000, 12000)) / 3;
    energy = ease(energy, at.playing || all > 0.2 ? all : 0, dt, 0.3);
    set.update({ dt, time, energy, bass, beat: beat * smooth(bass, 0.3, 0.8), lights, calm: f.calm });
    aimCamera(time, f.calm);
    composer.render(dt);
  }

  // While developing: who's where, for pointing the camera at somebody, and a
  // picture of the stage as it is (drawn here and now, whether or not the page is in view)
  if (import.meta.env.DEV) {
    window.__heard = () => ({ ...feeds.where() });
    window.__shot = (w = 960, h = 720, frames = 30) => {
      for (let i = 0; i < frames; i++) frame({ dt: 0.05, dpr: 1, w, h, calm: true, spectrum: null, hzPerBin: 1 });
      return canvas.toDataURL("image/jpeg", 0.88);
    };
    // How many triangles are on stage (the set, the band and everything they hold)
    window.__tris = () => {
      let count = 0;
      scene.traverse((node) => {
        if (!node.isMesh || !node.geometry) return;
        const each = (node.geometry.index ?? node.geometry.attributes.position).count / 3;
        count += each * (node.isInstancedMesh ? node.count : 1);
      });
      return Math.round(count);
    };
    window.__band = () => players.map((player) => ({ id: player.part.id, i: player.seat.index, n: player.line.events.length, mid: player.line.events[player.line.events.length >> 1]?.t, x: +player.root.position.x.toFixed(2), y: player.root.position.y, z: +player.root.position.z.toFixed(2), yaw: +player.root.rotation.y.toFixed(2), ...Object.fromEntries(["head", "hand-L", "hand-R", "foot-L"].map((name) => [name, player.root.getObjectByName(name)?.getWorldPosition(V()).toArray().map((n) => +n.toFixed(3))])) }));
  }

  return {
    setSong,
    frame,
    /** Who's on stage, for anything that wants to say so: [{ label, players }]. */
    get band() {
      return players.map((player) => player.part.label);
    },
  };
}
