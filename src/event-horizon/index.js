import * as THREE from "three";
import { createFleet } from "./fleet.js";
import { castParts } from "./parts.js";
import { createScore } from "./score.js";
import { createSpace, createDust } from "./space.js";
import { createShip, createShadow } from "./ship.js";
import { fly } from "./flight.js";
import { createLens } from "./lens.js";

const rest = { bass: .63, pulse: 0, intensity: .72, sustain: .64, lift: 0, thrust: .12 };

function level(spectrum, hz, low, high) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(low / hz); i < Math.min(high / hz, spectrum.length); i++) {
    db = Math.max(db, spectrum[i]);
  }
  return THREE.MathUtils.clamp((db + 76) / 65, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(38, 4 / 3, 0.2, 360);
  const world = new THREE.Scene();
  const sky = createSpace();
  const u = sky.material.uniforms;
  const ship = createShip();
  ship.add(createDust(u));
  const shadow = createShadow(ship);
  world.add(sky, ship);
  const fleet = createFleet(canvas, world, ship);
  const lens = createLens(renderer);
  let song, sample, lastStep, wasCalm, wasPlaying;
  let frames = 0, seconds = 0, scale = 1;
  // A restored context also needs a fresh frame while the transport is stopped.
  canvas.addEventListener("webglcontextrestored", () => { lastStep = null; });

  async function setSong(next) {
    if (song === next) return;
    song = next;
    sample = lastStep = null;
    fleet.assign([]);
    const bars = song.info.length ?? 64;
    try {
      const tracks = await feeds.tracks(song, bars, () => song === next);
      if (tracks && song === next) {
        const sps = 15 / song.info.bpm, loop = !song.info.length;
        sample = createScore(tracks, bars, sps, loop);
        fleet.assign(castParts(tracks, bars, sps, loop), bars, sps, loop);
        lastStep = null;
      }
    } catch (error) {
      console.warn("Event Horizon couldn't read the tracks", error);
    }
  }

  function frame({ w, h, dpr, dt, calm, spectrum, hzPerBin }) {
    if (!w || !h || !song) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    // Keep the full still image. On slower GPUs step down the moving picture
    // after a sustained dip below 28 fps, never in response to a single stall.
    if (at.playing && scale > .6) {
      seconds += dt;
      if (++frames === 42) {
        if (seconds > frames / 28) scale *= .76;
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(2, Math.max(1.35, dpr), Math.sqrt(1800000 / (w * h))) * (at.playing ? scale : 1);
    const width = Math.round(w * pixel), height = Math.round(h * pixel);
    if (u.size.value.x !== width || u.size.value.y !== height) {
      renderer.setSize(width, height, false);
      lens.resize(width, height);
      u.size.value.set(width, height);
    } else if (at.step === lastStep && calm === wasCalm && at.playing === wasPlaying) return;
    wasCalm = calm;
    wasPlaying = at.playing;
    lastStep = at.step;
    const step = Math.max(0, Math.min(at.step, (song.info.length ?? Infinity) * 16));
    const parked = !at.playing && step === 0;
    const score = parked ? rest : sample?.(step) ?? rest;
    const time = score.seconds ?? (step * 15 / song.info.bpm);
    if (!at.playing) spectrum = null;
    const bass = Math.max(score.bass, .82 * level(spectrum, hzPerBin, 28, 145));
    const air = level(spectrum, hzPerBin, 950, 12000);
    u.heat.value = score.intensity * .73 + score.sustain * .27 + (calm ? 0 : .26 * bass + .27 * air);
    u.chord.value = score.sustain;
    ship.material.uniforms.heat.value = u.heat.value;
    // Until the recording arrives the flagship can fly on the live mix alone.
    ship.material.uniforms.calm.value = calm;
    ship.material.uniforms.drive.value = calm ? .27 : .12 + bass * .9 + score.pulse * .16;
    const pose = fly(camera, ship, u, w, h, calm ? 0 : step, calm ? 0 : time, calm ? rest : score);
    fleet.update(camera, pose, w, h, step, time, at.playing, calm);
    shadow.render(renderer);
    lens.render(world, camera);
  }

  function dispose() {
    song = null;
    fleet.dispose();
    u.paths.value.dispose();
    u.turbulence.value.dispose();
    world.traverse(node => {
      node.geometry?.dispose();
      node.material?.dispose();
    });
    shadow.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { frame, setSong, dispose };
}
