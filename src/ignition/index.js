import * as THREE from "three";
import { clamp, damp, smoothstep, v3 } from "./build.js";
import { createCamera } from "./camera.js";
import { castTracks } from "./cast.js";
import { createEffects } from "./effects.js";
import { createFlight } from "./flight.js";
import { createFilm } from "./film.js";
import { CHANNEL, createLights, decalTexture } from "./hull.js";
import { noiseTexture, volumeTexture } from "./noise.js";
import { createPad, GROUND, LAMPS } from "./pad.js";
import { createPlume } from "./plume.js";
import { createScore } from "./score.js";
import { createShadow } from "./shadow.js";
import { aim } from "./shots.js";
import { createSky, DECK, PLANET, sunlightAt } from "./sky.js";
import { createTrails } from "./trails.js";
import { ANCHORS, createVehicle } from "./vehicle.js";
import { createVolumes } from "./volumes.js";

const FAMILIES = ["sub", "mid", "kick", "snare", "hat", "skin", "wash", "band", "trail", "sky"];
const SUN = 22; // the sun's strength in the sky shader
const HOT = [1, 0.44, 0.13], VACUUM = [0.5, 0.66, 1];

// THREE.Color has no scaled add.
function addScaled(color, other, amount) {
  color.r += other.r * amount;
  color.g += other.g * amount;
  color.b += other.b * amount;
  return color;
}

function heard({ spectrum, hzPerBin }, low, high) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(low / hzPerBin); i <= high / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 62, 0, 1);
}

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(40, 4 / 3, 1, 160000);
  renderer.setClearColor(0x000000, 0);
  renderer.info.autoReset = false;
  const world = new THREE.Scene(), glows = new THREE.Scene();
  const noise = noiseTexture(), puffs = volumeTexture();
  const lights = createLights(noise);
  const decals = decalTexture();
  lights.uniforms.decals.value = decals;
  const film = createFilm(renderer);
  const shadow = createShadow(renderer, lights);
  const sky = createSky(noise, lights, film.mirror);
  const vehicle = createVehicle(lights);
  const pad = createPad(lights, film.over);
  const plume = createPlume(puffs, film.over);
  const volumes = createVolumes(noise, puffs, lights);
  volumes.shared.depthMap.value = film.frame.depthTexture;
  const effects = createEffects(noise, lights, film.over);
  const trails = createTrails(film.over);
  world.add(sky, pad.root, vehicle.root);
  glows.add(pad.air, plume.group, effects.group, effects.riding, trails.group);
  const skyU = sky.material.uniforms, hullU = lights.uniforms;

  let song, flight, shotAt, score, cast = [], families = {};
  let disposed = false, clock = 0, frames = 0, seconds = 0, scale = 1;
  let width = 0, height = 0, lastKey = "";
  const live = { bass: 0, mid: 0, air: 0 };
  // A restored context needs a fresh frame even while the transport is stopped.
  const restored = () => { lastKey = ""; width = 0; };
  canvas.addEventListener("webglcontextrestored", restored);

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    flight = createFlight(next.info, bars);
    shotAt = createCamera(flight);
    volumes.setFlight(flight);
    score = null;
    cast = [];
    families = Object.fromEntries(FAMILIES.map((family) => [family, []]));
    trails.assign([]);
    lastKey = "";
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (!current() || !tracks) return;
      const parts = castTracks(tracks);
      score = createScore(parts.map((part) => part.source), bars, 15 / next.info.bpm, !next.info.length);
      parts.forEach((part, i) => {
        part.part = score.parts[i];
        part.now = { level: 0, attack: 0, pitch: 0.5 };
        families[part.family].push(part);
      });
      cast = parts;
      trails.assign(families.trail.filter((part) => !part.shared));
      lastKey = "";
    } catch (error) {
      console.warn("Ignition couldn't read the tracks:", error);
    }
  }

  // The loudest member playing in each place of a family.
  const slots = (family, size, read) => {
    const out = [];
    for (const part of families[family] ?? []) {
      const level = read(part.now);
      if (!out[part.slot] || level > out[part.slot].level) out[part.slot] = { color: part.color, level, pitch: part.now.pitch, part };
    }
    out.length = Math.max(out.length, size);
    return out;
  };
  const loudest = (family, read = (now) => now.level) => (families[family] ?? []).reduce((most, part) => Math.max(most, read(part.now)), 0);

  const recent = new Float32Array(8), kicks = [9, 0, 9, 0], bursts = new Float32Array(12);
  const sunDir = v3(), flarePoint = v3(), padPoint = v3(), wind = v3(), axis = v3(), tint = new THREE.Color();
  const hot = new THREE.Color(), cool = new THREE.Color(), sunTint = new THREE.Color();
  const focus = v3(), onScreen = v3();
  const view = new THREE.Matrix4();

  function frame(f) {
    if (!f.w || !f.h || !song) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const bars = flight.bars;
    const sps = at.sps ?? 15 / song.info.bpm;
    const step = flight.loop ? at.step : clamp(at.step, 0, bars * 16);

    // On slower GPUs step the moving picture down after a sustained dip
    // below 28 fps, never for a single stall. A still frame stays sharp.
    // (A throttled tab reports the picker's 0.1 s cap: that says nothing about the GPU.)
    if (at.playing && scale > 0.55 && dt < 0.099) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28) scale *= 0.78;
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(1700000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * pixel), h = Math.round(f.h * pixel);
    const key = `${step}|${calm}|${at.playing}|${w}|${h}`;
    if (w !== width || h !== height) {
      renderer.setSize(w, h, false);
      film.resize(w, h);
      width = w;
      height = h;
    } else if (key === lastKey && !at.playing) return;
    lastKey = key;
    if (!calm) clock += dt * (at.playing ? 1 : 0.3);

    const state = flight.at(step / 16);
    const { stage, since, thrust } = state;
    const anchors = ANCHORS[stage];
    const padNear = Math.exp(-state.alt * 1000 / 220); // 1 on the pad, gone a few hundred metres up
    const frost = (1 - 0.92 * smoothstep(since.ignite, 0, 50)) * (stage < 2 ? 1 : 0.25);

    // ── What is sounding ──
    for (const part of cast) {
      part.now.level = part.part.level(step);
      part.now.attack = part.part.attack(step);
      part.now.pitch = part.part.pitch(step);
    }
    const playing = at.playing ? 1 : 0;
    const ease = (value, target, rate) => damp(value, target * playing, calm ? 2 : rate, dt);
    live.bass = ease(live.bass, heard(f, 26, 150), 12);
    live.mid = ease(live.mid, heard(f, 150, 2400), 8);
    live.air = ease(live.air, heard(f, 3500, 14000), 10);
    const intensity = score?.intensity(step) ?? 0;
    const subs = slots("sub", 0, (now) => now.level);
    const sub = families.sub?.length ? loudest("sub") : Math.max(live.bass, intensity * 0.5);
    const mids = slots("mid", 0, (now) => now.level);
    const diamonds = mids.length ? Math.max(...mids.filter((_, i) => i % 2 === 0 || mids.length === 1).map((m) => m?.level ?? 0)) : 0.25 + 0.4 * live.mid;
    const churn = mids.length ? Math.max(...mids.filter((_, i) => i % 2 === 1 || mids.length === 1).map((m) => m?.level ?? 0)) : 0.3 * live.mid;
    kicks[0] = kicks[2] = 9;
    kicks[1] = kicks[3] = 0;
    for (const part of families.kick ?? []) {
      part.part.recent(step, recent.subarray(0, 4));
      for (let k = 0; k < 2; k++) {
        const age = recent[k * 2], weight = recent[k * 2 + 1];
        if (age < kicks[0]) kicks.splice(0, 4, age, weight, kicks[0], kicks[1]);
        else if (age < kicks[2] && age !== kicks[0]) kicks.splice(2, 2, age, weight);
      }
    }
    const kick = loudest("kick", (now) => now.attack);
    const hats = loudest("hat", (now) => now.attack);
    const snare = loudest("snare", (now) => now.attack);

    // ── The vehicle, the pad and the camera ──
    vehicle.update(state);
    vehicle.root.updateMatrixWorld(true);
    padPoint.set(-state.down * 1000, -state.alt * 1000, 0);
    const lampPower = (7 + 2 * live.mid + 1.2 * kick * (calm ? 0 : 1)) * padNear;
    pad.update(state, lampPower);
    const shot = shotAt(step / 16, calm);
    const fit = Math.max(1, (4 / 3) / (w / h));
    const framing = aim(camera, shot, state, {
      pad: padPoint, focus: anchors.focus, size: anchors.size, root: vehicle.root,
      deckDown: flight.downrange(flight.cloud),
    });
    if (import.meta.env.DEV && window.__look) {
      // Stand anywhere: { at: [x, y, z] from the pad, to: [x, y, z], fov }.
      const { at: from, to, fov } = window.__look;
      camera.position.copy(padPoint).add(v3(...from));
      camera.up.set(0, 1, 0);
      camera.lookAt(v3(...to).add(padPoint));
      camera.fov = fov ?? 40;
    }
    camera.aspect = w / h;
    camera.fov = Math.min(100, 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * fit) * 180 / Math.PI);

    // ── Engines ──
    const burning = stage < 2 ? Math.max(thrust.core, thrust.boosters) : stage === 2 ? thrust.upper : 0;
    const thin = smoothstep(state.alt, 7, 95);
    const engines = anchors.engines.map((engine, i) => {
      const fire = stage === 0 ? (i ? thrust.boosters : thrust.core) : stage === 1 ? thrust.core : stage === 2 ? thrust.upper : 0;
      const voice = subs.length ? subs[i % subs.length]?.level ?? 0 : sub;
      // In orbit the payload's thruster still breathes with the bass.
      return { ...engine, drive: stage === 3 ? 0.5 * voice : fire * (0.42 + 0.72 * voice + (calm ? 0 : 0.25 * kick)) };
    });
    const power = stage === 3 ? 0.4 : burning * (stage === 2 ? 0.55 : 1 - 0.55 * thin);
    const reach = stage === 3 ? 2.5 : stage === 2 ? 14 : (40 - 8 * thin) * (0.6 + 0.6 * sub);
    hot.setRGB(...(stage < 2 ? HOT : VACUUM));
    cool.setRGB(...VACUUM);
    const exit = anchors.engines[0].y;
    const floor = exit - GROUND + state.alt * 1000;
    // The igniters spark under the engines in the last beats of the count.
    const spark = smoothstep(step / 16, flight.ignite - 0.75, flight.ignite - 0.1) * (since.ignite < 0 ? 1 : 0)
      * (calm ? 0.7 : 0.55 + 0.45 * Math.sin(step * 5.1) * Math.sin(step * 11.3 + 1));
    const glare = stage === 3 ? 0 : 0.045 * spark + burning * (0.45 + 0.9 * sub + (calm ? 0 : 0.5 * kick)) * (stage === 2 ? 0.07 : 1 - 0.6 * thin);
    flarePoint.set(0, exit - Math.min(reach * 0.9, floor * 0.7), 0).applyQuaternion(vehicle.root.quaternion);
    hullU.flare.value.copy(flarePoint);
    hullU.flareTint.value.setRGB(hot.r * 3 * glare, hot.g * 3 * glare, hot.b * 3 * glare);

    // ── Sun and sky light on the hull ──
    const camAlt = Math.max(0.0005, state.alt + (camera.position.y - GROUND) / 1000);
    const dip = Math.acos(PLANET / (PLANET + state.alt));
    const elevation = -dip + state.sun * Math.PI / 180;
    sunDir.set(Math.cos(elevation) * Math.cos(0.75), Math.sin(elevation), Math.cos(elevation) * Math.sin(0.75));
    const beam = sunlightAt(state.alt + 0.03, sunDir.y);
    sunTint.setRGB(beam[0] * SUN, beam[1] * SUN, beam[2] * SUN);
    const daylight = smoothstep(sunTint.g, 0, 6);
    const twilight = smoothstep(state.sun, -12, -1);
    const air = Math.exp(-state.alt / 9);
    // The glow under the horizon is a light in its own right: it rims
    // everything that faces it, more so with height, until the sun takes over.
    const arch = smoothstep(state.sun, -9.5, -1.2) * (1 - 0.75 * daylight);
    const dawnK = (0.07 + 0.5 * arch) * (0.55 + 0.45 * (1 - air)) * (1 + 0.25 * live.air);
    hullU.sun.value.copy(sunDir);
    hullU.sunTint.value.copy(sunTint);
    hullU.dawn.value.set(sunDir.x, 0.07, sunDir.z).normalize();
    hullU.dawnTint.value.setRGB(dawnK, dawnK * (0.4 + 0.14 * arch), dawnK * (0.2 + 0.16 * arch));
    hullU.moonTint.value.setRGB(0.07, 0.1, 0.165).multiplyScalar((1 + 0.9 * (1 - air)) * (1 - 0.6 * daylight));
    hullU.skyTint.value.setRGB(0.006 + 0.01 * twilight, 0.01 + 0.022 * twilight, 0.022 + 0.055 * twilight)
      .multiplyScalar((0.35 + 0.65 * air) * (1 + 0.5 * live.air));
    addScaled(hullU.earthTint.value.setRGB(0.005 + 0.02 * padNear, 0.007 + 0.017 * padNear, 0.012 + 0.012 * padNear),
      tint.setRGB(0.02, 0.05, 0.11), daylight * (1 - air) * 5);
    hullU.haze.value.set(0.012 + 0.05 * twilight * arch, 0.014 + 0.03 * twilight, 0.028 + 0.035 * twilight, 0.00032 * air);
    hullU.scorched.value = smoothstep(since.ignite, 0, 6);
    hullU.frost.value = frost;
    hullU.time.value = clock;

    // ── Lights on the hull and the tower ──
    const data = lights.data.fill(0);
    const put = (channel, color, level, cursor = 0) => {
      data[channel * 4] = color[0] * level;
      data[channel * 4 + 1] = color[1] * level;
      data[channel * 4 + 2] = color[2] * level;
      data[channel * 4 + 3] = cursor;
    };
    slots("band", 0, (now) => 0.1 + now.level * 0.9 + now.attack * 1.3).forEach((band, slot) => {
      if (band) put(CHANNEL.band + slot, band.color, band.level * 2.6, band.pitch);
    });
    const heat = [thrust.core, thrust.core, thrust.boosters, thrust.boosters, thrust.boosters];
    const nozzle = stage < 2 ? HOT : VACUUM;
    for (let i = 0; i < 5; i++) {
      const fire = stage < 2 ? heat[i] : stage === 2 ? thrust.upper : 0;
      const voice = subs.length ? subs[i % subs.length]?.level ?? 0 : sub;
      // Before ignition and on a coast, the bass still warms the throats.
      put(CHANNEL.heat + i, nozzle, fire * (7 + 12 * voice) + 0.9 * voice + 1.6 * kick * (0.3 + fire) + 5 * spark, 0);
    }
    const ticks = slots("hat", 0, (now) => now.attack);
    for (let level = 0; level < 16; level++) {
      const tick = ticks.length ? ticks[level % ticks.length] : null;
      put(CHANNEL.gantry + level, tick ? tick.color : [1, 0.8, 0.55], 0.9 + 9 * (tick?.level ?? 0.2 * live.air), 0);
    }
    const drums = slots("skin", 0, (now) => Math.max(now.attack, now.level * 0.5));
    for (let i = 0; i < 8; i++) {
      const hit = drums.length ? drums[i % drums.length] : null;
      const blink = 0.5 + 0.5 * Math.sin(clock * 2.1 + i * 0.9);
      put(CHANNEL.beacon + i, [1, 0.1, 0.03], 1.2 * blink * blink + 12 * (hit?.level ?? 0), 0);
    }
    put(CHANNEL.flood, [1, 0.86, 0.66], 3.2 * lampPower, 0);
    put(CHANNEL.window, [1, 0.7, 0.4], 2.5, 0);
    lights.channels.needsUpdate = true;

    // ── Exhaust ──
    plume.update({
      root: vehicle.root, engines, exit, floor, spread: thin, length: reach, turbulence: 0.3 + 0.7 * churn,
      diamonds, pitch: mids[0]?.pitch ?? 0.5, power, time: clock, camera, pad: padPoint, dawnTint: hullU.dawnTint.value, hot, cool,
      // A sea-level flame fades as the air thins; the vacuum engines keep theirs.
      faint: stage < 2 ? 1 : 0.4,
      dim: stage < 2 ? 1 - 0.78 * thin : 0.2 + 0.45 * daylight,
      kicks: calm ? [9, 0, 9, 0] : kicks,
    });

    // ── Rhythm section ──
    const strobes = slots("hat", 0, (now) => now.attack * 1.6);
    const beacons = slots("skin", 0, (now) => Math.max(now.attack * 1.5, now.level * 0.6));
    for (const beacon of beacons) if (beacon) beacon.color = [1, 0.42, 0.08];
    const puffs = slots("snare", 8, (now) => now.attack);
    const rings = (families.wash ?? []).filter((part) => !part.shared).map((part) => {
      part.part.recent(step, recent.subarray(0, 2));
      const age = recent[0];
      // Vapour needs air: the rings thin out with it.
      return { color: part.color, age: Math.min(age, 3), level: Math.max(part.now.level * 0.8, recent[1] * Math.exp(-age * 1.6)) * (1 - 0.9 * thin) };
    });
    bursts.fill(0);
    for (let k = 0; k < 6; k++) bursts[k * 2] = 99;
    let filled = 0;
    for (const part of families.snare ?? []) {
      part.part.recent(step, recent.subarray(0, 6));
      for (let k = 0; k < 3 && filled < 6; k++) {
        if (recent[k * 2 + 1] < 0.55 || recent[k * 2] > 6) continue;
        bursts[filled * 2] = recent[k * 2];
        bursts[filled * 2 + 1] = recent[k * 2 + 1] * frost * (stage < 2 ? 1 : 0);
        filled++;
      }
    }
    const rush = smoothstep(state.rise, 3, 90);
    tint.copy(hullU.skyTint.value).multiplyScalar(2);
    addScaled(tint, hullU.lampTint.value, lampPower * 0.05);
    addScaled(tint, hullU.flareTint.value, 0.25);
    addScaled(tint, sunTint, 0.2);
    effects.update({
      root: vehicle.root, anchors, height: h, strobes, beacons, jets: puffs, collars: rings, bursts,
      trickle: frost * padNear * (0.55 + 0.6 * hats), wind: rush,
      vapour: Math.min(0.9, frost * (0.4 * padNear + 0.6 * snare + 0.3 * hats + 0.12)) * (1 - smoothstep(state.alt, 14, 50)),
      time: clock, tint, pad: padNear,
    });

    // ── Trails ──
    axis.set(Math.sin(state.pitch), Math.cos(state.pitch), 0);
    const drift = anchors.size * 0.42 * (stage === 3 ? 1 : smoothstep(state.rise, 0.5, 30));
    wind.set(1.6, 0.4, 5.5).multiplyScalar(1 - smoothstep(state.rise, 0.5, 30)).addScaledVector(axis, -drift);
    trails.update({
      root: vehicle.root, step, sps, wind, base: anchors.wake.y, radius: anchors.wake.radius,
      reach: anchors.size * 0.17, thickness: anchors.size * 0.0065, camera, calm,
      pixel: 2 * Math.tan(camera.fov * Math.PI / 360) / h,
    });

    // ── Shake ──
    if (!calm) {
      const near = 1 / (1 + framing.range / 700);
      const rumble = framing.grip * burning * (0.25 + 0.75 * sub + 0.6 * kick) * near * (stage === 2 ? 0.3 : 1);
      const t = step * sps;
      camera.rotateX(rumble * 0.006 * (Math.sin(t * 43.1) + Math.sin(t * 71.7 + 1.3)));
      camera.rotateY(rumble * 0.006 * (Math.sin(t * 37.9 + 2.1) + Math.sin(t * 63.3)));
      camera.rotateZ(rumble * 0.004 * Math.sin(t * 29.3 + 0.7));
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    // ── Sky ──
    view.extractRotation(camera.matrixWorld);
    skyU.view.value.setFromMatrix4(view);
    const half = Math.tan(camera.fov * Math.PI / 360);
    skyU.lens.value.set(half * camera.aspect, half);
    skyU.eye.value.set(state.down + camera.position.x / 1000, camAlt, camera.position.z / 1000);
    skyU.sun.value.copy(sunDir);
    skyU.time.value = clock;
    skyU.spin.value = state.down / PLANET;
    skyU.padAt.value.set(padPoint.x, padPoint.y + GROUND, padPoint.z);
    const voices = slots("sky", 4, (now) => now.level * 0.8 + now.attack * 0.5);
    for (let i = 0; i < 4; i++) {
      const voice = voices[i];
      if (voice) skyU.glow.value[i].setRGB(voice.color[0], voice.color[1], voice.color[2]).multiplyScalar(voice.level);
      else skyU.glow.value[i].setRGB(0.3, 0.4, 0.6).multiplyScalar(voices.some(Boolean) ? 0 : 0.25 * live.mid);
    }
    skyU.mood.value.set(live.bass, live.mid, live.air);
    skyU.scorch.value = smoothstep(since.ignite, 0, 8);
    skyU.dusk.value = (0.16 + 0.6 * arch) * (1 - 0.88 * daylight);
    skyU.flat2.value = smoothstep(camAlt, 15, 26);
    skyU.lights.value = smoothstep(camAlt, 125, 210) * (1 - 0.7 * daylight);

    // ── Exposure ──
    // The eye opens for the climb, closes for the engines and for daylight.
    const inShot = burning * (stage === 2 ? 0.15 : 1) * (1 - 0.7 * thin) / (1 + framing.range / 900);
    const F = film.uniforms;
    F.exposure.value = (2.5 + 1.1 * (1 - air) * (1 - arch) - 0.7 * padNear * (1 - burning)) / (1 + 1.15 * inShot * smoothstep(since.ignite, 0, 1.2))
      * (1 - 0.8 * smoothstep(state.sun, -2.4, 1.6) * (1 - air * 0.5));
    F.fade.value = state.fade;
    F.clock.value = calm ? 0 : clock;
    F.warmth.value = Math.min(1, burning * (1 - thin));
    onScreen.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const inFrame = onScreen.z < 1 ? smoothstep(1.25 - Math.max(Math.abs(onScreen.x), Math.abs(onScreen.y)), 0, 0.3) : 0;
    F.source.value.set(onScreen.x * 0.5 + 0.5, onScreen.y * 0.5 + 0.5, inFrame * smoothstep(state.sun, -0.3, 0.6));

    // ── Draw ──
    renderer.info.reset();
    const keyLight = daylight > 0.15 ? 2 : state.alt < 0.12 ? 0 : 1;
    if (keyLight === 0) focus.set(padPoint.x - 4, padPoint.y + 30, padPoint.z);
    else focus.set(0, anchors.focus, 0).applyQuaternion(vehicle.root.quaternion);
    sky.visible = false;
    shadow.render(world, keyLight, focus, keyLight === 0 ? 0 : anchors.size * 0.62 + (stage === 1 && since.boosters < 6 ? 30 : 0));
    const nearGround = camera.position.y - padPoint.y - GROUND;
    if (pad.root.visible && nearGround < 260) {
      pad.air.visible = false;
      film.reflect(world, glows, camera, padPoint.y + GROUND);
      pad.air.visible = true;
    }
    sky.visible = true;
    volumes.update({ state, view: skyU.view.value, camera, lens: skyU.lens.value, padPoint, glow: skyU.glow.value, padNear, lampPower });
    film.render(world, glows, volumes.scene, camera, { distance: framing.sharp, strength: framing.blur });
  }

  if (import.meta.env.DEV) {
    // Draw one frame at a given size and hand it back, for looking at the
    // scene when the page isn't being painted.
    window.__ignition = {
      shot(w = 960, h = 720, extra = {}) {
        lastKey = "";
        frame({ w, h, dpr: 1, dt: 1 / 60, calm: false, spectrum: null, hzPerBin: 1, ...extra });
        return extra.raw ? null : canvas.toDataURL("image/jpeg", 0.92);
      },
      get plan() { return flight; },
      get cast() { return cast.map(({ label, family, style, slot, shared }) => ({ label, family, style, slot, shared })); },
      shotAt: (bar) => shotAt?.(bar),
      renderer, camera, world, glows, volumes, film, lights, setSong,
      get song() { return song; },
    };
  }

  function dispose() {
    disposed = true;
    song = null;
    canvas.removeEventListener("webglcontextrestored", restored);
    for (const part of [sky.material, sky.geometry, vehicle, pad, plume, volumes, effects, trails, film, shadow, noise, puffs, decals, lights.channels]) part.dispose();
    if (import.meta.env.DEV && window.__ignition?.renderer === renderer) delete window.__ignition;
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { setSong, frame, dispose };
}
