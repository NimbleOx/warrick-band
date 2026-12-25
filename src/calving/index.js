import * as THREE from "three";
import { createCrystals, createDust, createMist } from "./air.js";
import { cast } from "./cast.js";
import { curtain, hang, heaviest, ringsAt } from "./calve.js";
import { createCracks } from "./cracks.js";
import { direct, frameShot } from "./direct.js";
import { createWeather } from "./glsl.js";
import { createIce, lampAt } from "./ice.js";
import { createLens } from "./lens.js";
import { createLighthouse } from "./light.js";
import { contours, energyOf, wearOf } from "./score.js";
import { clamp, crest, faceZ, lerp, tau } from "./shape.js";
import { createAurora, createSky, hour } from "./sky.js";
import { createBrash, createWater } from "./water.js";

const { damp } = THREE.MathUtils;

function soundLevel({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65);
}

// What a kick or a tom lights inside the wall, and the seam a bass lights.
const THUD = [[0.16, 0.7, 1], [0.3, 0.45, 1], [0.55, 0.35, 1], [0.15, 1, 0.75], [0.8, 0.45, 1], [0.3, 0.8, 1]];
const SEAM = [[0.08, 0.95, 0.7], [0.2, 0.5, 1], [0.6, 0.3, 1]];

export function createScene(canvas, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const camera = new THREE.PerspectiveCamera(38, 4 / 3, 0.4, 2600);
  const scene = new THREE.Scene();
  const u = createWeather();
  const sky = createSky(u);
  sky.layers.enable(1);
  const aurora = createAurora(u);
  const ice = createIce(u);
  const water = createWater(u, renderer);
  const brash = createBrash(u);
  const cracks = createCracks(u);
  const dust = createDust(u);
  const mist = createMist(u);
  const crystals = createCrystals(u);
  const lighthouse = createLighthouse(u);
  scene.add(sky, aurora.mesh, ice.group, lighthouse.group, water.sea, brash.mesh, cracks.mesh, dust.points, crystals.points, mist);
  const lens = createLens(renderer);
  // What stands behind the slabs that seal the bay, seen through them.
  const inside = new THREE.WebGLRenderTarget(4, 4, {
    type: lens.frame.texture.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  ice.uniforms.interior.value = inside.texture;

  let song, show;
  let time = 0, swell = 0, ambient = 0, air = 0;
  let disposed = false;
  let frames = 0, seconds = 0, scale = 1;
  const size = new THREE.Vector2();
  const scratch = new THREE.Color();

  // Everything a song needs that doesn't change from frame to frame.
  function stage(next, tracks, calm = false) {
    const bars = next.info.length ?? 64;
    const sps = 15 / next.info.bpm;
    const plan = direct(next.info, bars);
    const roles = cast(tracks);
    for (const list of Object.values(roles)) {
      for (const part of list) part.line = contours(part.notes, bars, sps, plan.loop, part.kind === "hits");
    }
    const events = (list) => list.map((part) => part.line.events);
    const opened = plan.peak * 16;
    const calvings = heaviest(events(roles.basses), events(roles.thuds), {
      bars, sps, peak: plan.peak, outro: plan.outro, sections: next.info.sections,
    });
    // Blows and slabs land where the camera will be looking at the time.
    const focusAt = (step) => plan.at(step, calm).focus;
    const slabs = [...hang(calvings, focusAt, bars), ...curtain(opened, sps)];
    ice.hang(slabs);
    aurora.cast(roles.ribbons);
    cracks.build({ fractures: roles.fractures, glitters: roles.glitters, slabs, opened, focusAt, sps });
    dust.build({ glitters: roles.glitters, slabs, opened, focusAt, sps });
    return {
      song: next, tracks, calm, bars, sps, plan, roles, slabs, opened,
      energy: energyOf(tracks, bars, plan.loop),
      wear: wearOf([...events(roles.fractures), ...events(roles.thuds)], opened),
    };
  }

  async function setSong(next) {
    if (song === next) return;
    song = next;
    show = stage(next, []);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, show.bars, current);
      if (current() && tracks) show = stage(next, tracks);
    } catch (error) {
      console.warn("Calving couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !show) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    // With reduced motion the camera holds one shot, so the blows move to it.
    if (show.calm !== calm) show = stage(show.song, show.tracks, calm);
    const { plan, sps, roles } = show;
    const step = plan.loop ? at.step - Math.floor(at.step / plan.period) * plan.period : clamp(at.step, 0, plan.period);
    const view = plan.at(step, calm);
    time += dt * (calm ? 0.25 : at.playing ? 1 : 0.5);
    const heard = at.playing ? f : {};

    // Step the moving picture down on a slow GPU, after a sustained dip.
    if (at.playing && scale > 0.55) {
      seconds += dt;
      if (++frames === 45) {
        if (seconds > frames / 28) scale *= 0.8;
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(1900000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.round(f.w * pixel), h = Math.round(f.h * pixel);
    if (size.x !== w || size.y !== h) {
      size.set(w, h);
      renderer.setSize(w, h, false);
      lens.resize(w, h);
      water.resize(w, h);
      inside.setSize(Math.round(w / 2), Math.round(h / 2));
      ice.uniforms.screen.value.set(w, h);
    }

    // The hour and the weather.
    hour(u, view.night);
    u.clock.value = time;
    u.night.value = view.night;
    const energy = show.energy(step);
    const weight = Math.max(0, ...roles.basses.map((b) => b.line.level(step)));
    const low = Math.max(weight, soundLevel(heard, 24, 145));
    swell = damp(swell, at.playing ? low : 0, low > swell ? 5 : 1.2, dt);
    ambient = damp(ambient, 0.5 * soundLevel(heard, 24, 145) + 0.5 * soundLevel(heard, 145, 4000), calm ? 2 : 9, dt);
    air = damp(air, soundLevel(heard, 4000, 14000), calm ? 2 : 12, dt);

    // The sky: ribbons first, since their light falls on everything else.
    const fill = lerp(0.25, 1, view.night) * (0.6 + 0.4 * energy);
    u.aurora.value.copy(aurora.update(step, sps, { fill, still: view.still }, calm));
    // A full sky lights the ice without washing it out.
    const sum = u.aurora.value.r + u.aurora.value.g + u.aurora.value.b;
    u.aurora.value.multiplyScalar((1 + 0.5 * ambient) / (1 + 1.6 * sum));
    u.mist.value.copy(u.horizon.value).multiplyScalar(0.8).add(scratch.copy(u.aurora.value).multiplyScalar(0.06));
    u.haze.value = 1;
    lens.exposure.value = lerp(1.05, 1.3, view.night);

    // The ice: thuds, bass seams, glitter, and how clear it has worn.
    const { focus } = view;
    const open = view.open >= 0;
    const clarity = open ? 1 : 0.1 + 0.6 * show.wear(step);
    const own = ice.uniforms;
    for (const value of own.glowLight.value) value.setRGB(0, 0, 0);
    for (const part of roles.thuds) {
      const x = focus.x + part.across * focus.half * 0.75;
      const kick = part.slot === 0;
      const y = kick ? 13 : 20 + 5.5 * part.slot;
      own.glowAt.value[part.slot].set(x, Math.min(y, crest(x) - 6), faceZ(x, y) - 7, kick ? 24 : 13);
      const hit = part.line.attack(step) * (calm ? 0.4 : 1);
      const light = own.glowLight.value[part.slot];
      const [r, g, b] = THUD[part.slot];
      const power = (kick ? 1.5 : 2) * hit * hit;
      light.setRGB(Math.max(light.r, r * power), Math.max(light.g, g * power), Math.max(light.b, b * power));
    }
    water.uniforms.seam.value.setRGB(0, 0, 0);
    for (const value of own.strataLight.value) value.setRGB(0, 0, 0);
    for (const part of roles.basses) {
      const level = part.line.level(step), hit = part.line.attack(step);
      const [r, g, b] = SEAM[part.slot];
      const power = 0.42 * level * level + 0.8 * hit * hit * (calm ? 0.3 : 1);
      const light = own.strataLight.value[part.slot];
      if (power < light.r + light.g + light.b) continue;
      own.strata.value[part.slot].set(4 + 30 * part.line.pitch(step) + 9 * part.slot, 3.2 + 3 * level, 0, 0);
      light.setRGB(r * power, g * power, b * power);
      water.uniforms.seam.value.add(scratch.setRGB(r, g, b).multiplyScalar(0.35 * power));
    }
    own.glitter.value = Math.max(0.25 * air, ...roles.glitters.map((g) => g.line.attack(step))) * (calm ? 0.4 : 1);
    own.ambient.value = 0.22 * ambient + 0.05 * energy;
    own.clarity.value = clarity;
    own.focus.value.set(focus.x, focus.half);
    ice.pose(step, sps);
    const glowing = u.aurora.value.r + u.aurora.value.g + u.aurora.value.b;
    cracks.uniforms.now.value = dust.uniforms.now.value = step;
    cracks.uniforms.calm.value = dust.uniforms.calm.value = calm ? 1 : 0;
    cracks.uniforms.scars.value = 0.02 + 0.03 * glowing + 0.08 * ambient;
    dust.uniforms.height.value = crystals.uniforms.height.value = h;
    crystals.uniforms.calm.value = calm ? 1 : 0;

    // The lamp turns once every four bars, whether or not anyone can see it.
    const turn = (step / 64) * tau * (calm ? 0.5 : 1) + 0.6;
    u.lampPos.value.copy(lampAt);
    u.lampDir.value.set(Math.sin(turn), -0.035, Math.cos(turn)).normalize();
    // It blazes as the ice comes away, then settles.
    const blaze = open ? 1.4 * Math.exp(-view.open * sps / 7) : 0;
    u.lampPower.value = (0.75 + 0.5 * energy + 0.5 * ambient) * (1 + (calm ? 0.3 : 1) * blaze);
    u.lampFree.value = open ? clamp(view.open * sps / 2.5) : 0;
    own.lampInside.value = 0.12 + 0.88 * clarity;
    lighthouse.update(u, u.lampFree.value);

    // The sea.
    const rings = ringsAt(show.slabs, step, sps);
    water.uniforms.rings.value.forEach((ring, i) => {
      const r = rings[i];
      r ? ring.set(r.x, r.z, r.age, Math.min(1.6, 0.5 + r.size)) : ring.set(0, 0, -1, 0);
    });
    water.uniforms.swell.value = swell;
    water.uniforms.still.value = view.still;
    brash.update(time, swell, view.still, rings);
    ice.float(time, swell, view.still, rings);

    const shot = frameShot(view.shot, calm ? 0 : time, calm ? 0 : swell, w / h);
    camera.position.set(...shot.pos);
    camera.up.set(Math.sin(shot.roll), Math.cos(shot.roll), 0);
    camera.lookAt(...shot.look);
    camera.fov = shot.fov;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    camera.layers.set(1);
    renderer.setRenderTarget(inside);
    renderer.render(scene, camera);
    camera.layers.set(0);
    water.reflect(scene, camera);
    renderer.setRenderTarget(lens.frame);
    renderer.render(scene, camera);
    lens.finish();
  }

  function dispose() {
    disposed = true;
    aurora.dispose();
    ice.dispose();
    water.dispose();
    brash.dispose();
    cracks.dispose();
    dust.dispose();
    mist.geometry.dispose();
    crystals.points.geometry.dispose();
    crystals.points.material.dispose();
    mist.material.dispose();
    lighthouse.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
    u.grain.value.dispose();
    inside.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (import.meta.env.DEV) {
    // Draw one frame on demand and hand it back, for looking at the picture
    // when the page isn't being painted.
    window.__calving = {
      shot(w = 960, h = 720, opts = {}) {
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        frame({ w, h, dpr: opts.dpr ?? 1, dt: opts.dt ?? 0, calm: opts.calm ?? false, spectrum: null, hzPerBin: 1 });
        return canvas.toDataURL("image/jpeg", 0.92);
      },
      get show() { return show; },
      camera, renderer, scene, setSong,
    };
  }
  return { setSong, frame, dispose };
}
