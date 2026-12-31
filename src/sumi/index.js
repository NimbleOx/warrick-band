import * as THREE from "three";
import { cast } from "./brushes.js";
import { direct, frame as fit, plan } from "./camera.js";
import { createCanvas } from "./canvas.js";
import { createGallery } from "./gallery.js";
import { survey } from "./land.js";
import { assign, design, pack } from "./painting.js";
import { createScore } from "./score.js";
import { drawStudy } from "./study.js";

const { clamp, damp } = THREE.MathUtils;
const quiet = { low: 0, hit: 0, held: 0, energy: 0 };

function level({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

function noiseTexture() {
  let seed = 9173;
  const data = Uint8Array.from({ length: 256 * 256 * 4 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const texture = new THREE.DataTexture(data, 256, 256, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

export function createScene(element, feeds) {
  const renderer = new THREE.WebGLRenderer({ canvas: element, powerPreference: "high-performance" });
  // Pigments are mixed and shown in the page's own colour space throughout.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const noise = noiseTexture();
  const canvas = createCanvas(renderer, noise), gallery = createGallery(renderer, canvas, noise);
  const { shared, lay, show } = gallery;

  let song, land, shot, score, bars = 64;
  let disposed = false;
  let time = 0, wet = 0, low = 0, air = 0;
  let width = 0, height = 0, frames = 0, seconds = 0, scale = 1;
  element.addEventListener("webglcontextrestored", () => canvas.forget());

  async function setSong(next) {
    if (song === next) return;
    song = next;
    bars = next.info.length ?? 64;
    land = survey(next.info);
    shot = direct(next.info, bars);
    score = null;
    canvas.load(null);
    gallery.dress(land);
    const place = land, current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (!current() || !tracks) return;
      const study = await drawStudy(renderer, place, current);
      if (!current() || !study) return;
      const sps = 15 / next.info.bpm, { peak, outro } = plan(next.info, bars), parts = cast(tracks);
      const strokes = assign(design(study, place), parts, { bars, sps, peak, outro, seed: place.seed });
      canvas.load(pack(strokes));
      score = createScore(tracks, bars, sps, !next.info.length);
      if (import.meta.env.DEV) Object.assign(window.__sumi, { parts, strokes, land: place });
    } catch (error) {
      console.warn("Sumi couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !song) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const sps = 15 / song.info.bpm, loop = !song.info.length, total = bars * 16;
    const step = loop ? at.step - Math.floor(at.step / total) * total : clamp(at.step, 0, total);
    const notes = at.playing && score ? score(step) : quiet;

    // Step the moving picture down on a slow GPU after a sustained dip
    // below 28 fps; a still frame keeps every pixel.
    if (at.playing && scale > 0.55) {
      seconds += dt;
      if (++frames === 42) {
        if (seconds > frames / 28) scale *= 0.78;
        frames = seconds = 0;
      }
    }
    const pixel = Math.min(f.dpr, 2, Math.sqrt(2200000 / (f.w * f.h))) * (at.playing ? scale : 1);
    const w = Math.max(2, Math.round(f.w * pixel)), h = Math.max(2, Math.round(f.h * pixel));
    if (w !== width || h !== height) {
      renderer.setSize(w, h, false);
      gallery.resize(w, h);
      width = w;
      height = h;
    }

    // The live mix wets the paint and moves the mist, the water and the
    // trees; the recording stands in for it until the audio starts.
    if (!calm) time += dt * (at.playing ? 1 : 0.4);
    const heard = Math.max(notes.energy * 0.8, level(f, 145, 8000));
    wet = damp(wet, at.playing ? heard : 0, calm ? 1.5 : heard > wet ? 9 : 3, dt);
    low = damp(low, at.playing ? Math.max(notes.low, level(f, 24, 145)) : 0, calm ? 1.5 : 8, dt);
    air = damp(air, at.playing ? Math.max(notes.hit * 0.7, level(f, 3500, 12000)) : 0, calm ? 1.5 : 10, dt);

    canvas.paint(step, sps);
    const view = shot(at.step, calm), lens = fit(view, w / h, land.side);
    shared.uView.value.set(lens.x, lens.y, lens.wide, lens.half);
    shared.uTime.value = time;
    shared.uLight.value = view.flood * (1 - 0.35 * view.wall);
    lay.uIn.value = view.inside;
    lay.uWave.value = calm ? 0 : 0.35 + 0.5 * air + 0.45 * low;
    lay.uSway.value = calm ? 0 : 0.35 + 0.8 * wet;
    lay.uMist.value = 0.5 + (calm ? 0 : 0.3 * wet);
    show.uWash.value = view.wash;
    show.uDampness.value = view.damp;
    show.uStamp.value = view.stamp;
    show.uEdge.value = Math.min(1, view.wall * 3);
    show.uBeat.value = calm ? 0 : low;
    gallery.render();
  }

  if (import.meta.env.DEV) {
    window.__sumi = {
      renderer, canvas, gallery,
      loop: (length = 64) => setSong({ ...song, info: { ...song.info, length: undefined, sections: undefined, bars: length } }),
      draw: (w, h, dpr = 1, dt = 0) => frame({ w, h, dpr, dt, calm: false, spectrum: null, hzPerBin: 1 }),
      // Draw one frame at any size and hand it back, for looking at a
      // position while the preview pane is hidden.
      shot(w = 1200, h = 900, calm = false) {
        frame({ w, h, dpr: 1, dt: 0, calm, spectrum: null, hzPerBin: 1 });
        return element.toDataURL("image/jpeg", 0.92);
      },
    };
  }

  function dispose() {
    disposed = true;
    if (import.meta.env.DEV) delete window.__sumi;
    canvas.dispose();
    gallery.dispose();
    noise.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { setSong, frame, dispose };
}
