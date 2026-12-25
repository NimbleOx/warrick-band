// The picture above the transport. Each visualizer draws one frame at a time from
// what the analysers hear at the output:
//
//   spectrum  decibels per frequency bin (from a Tone.FFT), or null before the
//             first Play
//   hzPerBin  how wide each bin is
//   wave      the last few thousand samples (from a Tone.Waveform), or null
//
// With no analysers yet, each one draws its resting state.
//
// Band and Eclipse pose the song's players in 3D, playing the notes as
// they come. They share a canvas and load src/stage/ on first use.
//
// Standalone 3D views supply a lazy scene module. createScene(canvas, feeds)
// returns { setSong, frame, dispose }. Only the selected scene holds a context.
//
// The picture is a strip for the ones that read across it, and four wide by
// three tall for the ones marked `tall` (the size is in style.css).

import { inAddress, toAddress } from "./address.js";

export const VISUALIZERS = [
  { id: "bars", name: "Bars", create: bars },
  { id: "scope", name: "Scope", create: scope },
  { id: "waterfall", name: "Waterfall", create: waterfall },
  { id: "halo", name: "Halo", create: halo, tall: true },
  { id: "band", name: "Band", stage: true, tall: true },
  { id: "eclipse", name: "Eclipse", stage: true, tall: true },
  { id: "event-horizon", name: "Event Horizon", tall: true, scene: () => import("./event-horizon/index.js") },
  { id: "leviathan", name: "Leviathan", tall: true, scene: () => import("./leviathan/index.js") },
  { id: "lanterns", name: "Ten Thousand Lanterns", tall: true, scene: () => import("./lanterns/index.js") },
  { id: "supercell", name: "Supercell", tall: true, scene: () => import("./supercell/index.js") },
  { id: "night-mail", name: "Night Mail", tall: true, scene: () => import("./night-mail/index.js") },
  { id: "calving", name: "Calving", tall: true, scene: () => import("./calving/index.js") },
  { id: "orrery", name: "Orrery", tall: true, scene: () => import("./orrery/index.js") },
  { id: "caravan", name: "Caravan", tall: true, scene: () => import("./caravan/index.js") },
  { id: "resonance", name: "Resonance", tall: true, scene: () => import("./resonance/index.js") },
  { id: "ignition", name: "Ignition", tall: true, scene: () => import("./ignition/index.js") },
  { id: "sumi", name: "Sumi", tall: true, scene: () => import("./sumi/index.js") },
  { id: "murmuration", name: "Murmuration", tall: true, scene: () => import("./murmuration/index.js") },
  { id: "crucible", name: "Crucible", tall: true, scene: () => import("./crucible/index.js") },
];

const ACCENT = "#f2a65a";
const BACKGROUND = [21, 22, 28]; // the canvas's own background, #15161c
const STORAGE_KEY = "visualizer";
// The one that's showing is in the address too (?view=band), so a link opens on
// the same picture: see address.js.
const PARAM = "view";
// What a first visit opens on. A page that can't show it (the Magenta page has
// no band) opens on the first one it can.
const DEFAULT = "eclipse";

// Decibels to 0–1 for drawing: -85 dB and below is nothing, -10 dB is full.
const SILENT = -85;
const levelOf = (db) => Math.min(1, Math.max(0, (db - SILENT) / 75));

// The loudest level in each of `out.length` bands, spaced evenly on a log scale
// (like a piano keyboard) between `lo` and `hi` Hz.
function bandLevels({ spectrum, hzPerBin }, out, lo = 25, hi = 16000) {
  if (!spectrum) return out.fill(0);
  const a = Math.log(lo);
  const b = Math.log(hi);
  for (let i = 0; i < out.length; i++) {
    const f0 = Math.exp(a + ((b - a) * i) / out.length);
    const f1 = Math.exp(a + ((b - a) * (i + 1)) / out.length);
    const first = Math.floor(f0 / hzPerBin);
    const last = Math.max(first, Math.floor(f1 / hzPerBin));
    let db = -Infinity;
    for (let bin = first; bin <= last && bin < spectrum.length; bin++) db = Math.max(db, spectrum[bin]);
    out[i] = levelOf(db);
  }
  return out;
}

// Start drawing into `canvas`. `analysers()` returns { fft, wave } once audio has
// started (null before), and `isPlaying()` says whether the song is running.
// `band` is what the band on stage needs: its own `canvas`, the loading
// screen that covers it (`wait`), and the feeds createStage() takes (see src/stage/index.js).
// A page with no band (the Magenta page has no written-out songs to cast one
// from) leaves it out, and isn't offered that one: `list` is what it can show.
export function createVisuals(canvas, { analysers, isPlaying, band = null }) {
  const ctx = canvas.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const made = new Map();
  const list = VISUALIZERS.filter((v) => band || !(v.stage || v.scene));
  const known = (id) => list.some((v) => v.id === id);
  let mode = [inAddress(PARAM), localStorage.getItem(STORAGE_KEY), DEFAULT].find(known) ?? list[0].id;
  toAddress(PARAM, mode);
  let last = performance.now();
  let song = null;
  let stage = null; // the band's stage, once its code has arrived
  let eclipse = null; // additional set and models, only fetched for Eclipse
  let scene = null;
  let screen = null;
  let seen = true; // is the picture on screen?

  const now = () => VISUALIZERS.find((v) => v.id === mode);
  const onStage = () => now().stage === true;
  const active = () => {
    if (!made.has(mode)) made.set(mode, VISUALIZERS.find((v) => v.id === mode).create());
    return made.get(mode);
  };

  // The loading screen over the picture, with what it's waiting for; say("")
  // lifts it. index.html has it up from the start, so the wait for this code is
  // covered too. "failed" leaves the words up with nothing moving, and "patient"
  // is for a wait that's often short and has something to look at meanwhile
  // (the lights going down between songs): it takes longer to come up.
  let said = null;
  let staged = false; // the stage and its set have arrived, for the view that's showing
  const say = (text, how = "") => {
    if (!band || said === text) return;
    said = text;
    if (text) band.wait.lastElementChild.textContent = text; // the old words stay while it fades
    band.wait.classList.toggle("done", !text);
    band.wait.classList.toggle("failed", how === "failed");
    band.wait.classList.toggle("patient", how === "patient");
  };

  function cast() {
    if (scene && song) scene.setSong(song);
    if (!stage || !song || !onStage() || (mode === "eclipse" && !eclipse)) return;
    stage.setSong(song, mode === "eclipse" ? eclipse : null);
  }

  // Independent 3D scenes own their canvas and release it when the view changes.
  async function arrange() {
    scene?.dispose();
    scene = null;
    screen?.remove();
    screen = null;
    staged = false;
    const view = now();
    canvas.parentElement.classList.toggle("tall", view.tall === true);
    canvas.hidden = onStage() || !!view.scene;
    if (band) band.canvas.hidden = !onStage();
    if (view.scene) {
      const target = document.createElement("canvas");
      target.className = "scene";
      target.setAttribute("aria-hidden", "true");
      canvas.after(target);
      screen = target;
      say(`Loading ${view.name}…`);
      try {
        const { createScene } = await view.scene();
        if (screen !== target) return;
        scene = createScene(target, band);
        say("");
        cast();
      } catch (error) {
        if (screen !== target) return;
        console.error(`Couldn't load ${view.name}:`, error);
        say(`Couldn't load ${view.name}. Try another view.`, "failed");
      }
      return;
    }
    if (!onStage()) return say("");
    const requested = mode;
    if (!stage || (requested === "eclipse" && !eclipse)) {
      say("Setting the stage…");
      try {
        const [core, extra] = await Promise.all([
          stage ? null : import("./stage/index.js"),
          requested === "eclipse" ? import("./stage/eclipse/index.js") : null,
        ]);
        await extra?.ready; // its skyline
        if (requested !== mode) return;
        stage ??= core.createStage(band.canvas, band);
        if (extra) eclipse = extra;
      } catch (error) {
        if (requested !== mode) return;
        console.error("Couldn't set the stage:", error);
        return say("The band couldn't get on stage (the console says why).", "failed");
      }
    }
    staged = true;
    cast();
  }
  // A picture that's scrolled out of sight isn't drawn: the stage is real work for the graphics card
  new IntersectionObserver(([entry]) => (seen = entry.isIntersecting)).observe(canvas.parentElement);

  function frame(now) {
    requestAnimationFrame(frame);
    // Browsers slow frames down (to about one a second) in a tab that's out of
    // sight. Movement uses `dt`, capped so nothing leaps; the waterfall keeps time
    // with `elapsed`, so it scrolls at the same speed however often it's drawn.
    const elapsed = Math.min(2, (now - last) / 1000);
    const dt = Math.min(0.1, elapsed);
    last = now;

    const dpr = window.devicePixelRatio || 1;
    const a = analysers();
    const heard = {
      dpr,
      dt,
      elapsed,
      calm: calm.matches,
      playing: isPlaying(),
      spectrum: a ? a.fft.getValue() : null,
      hzPerBin: a ? a.fft.getFrequencyOfIndex(1) : 1,
      wave: a ? a.wave.getValue() : null,
    };
    if (screen) {
      if (scene && seen) scene.frame({ ...heard, w: screen.clientWidth, h: screen.clientHeight });
      return;
    }
    if (onStage()) {
      if (stage && seen) stage.frame({ ...heard, w: band.canvas.clientWidth, h: band.canvas.clientHeight });
      // Up until the song's band is built (its samples may have to download first)
      if (staged) say(song && stage.waiting ? `Setting the stage for ${song.info.title}…` : "", "patient");
      return;
    }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    active().draw(ctx, { ...heard, w, h });
  }
  arrange();
  requestAnimationFrame(frame);

  return {
    /** The visualizers this page can show, in the order V goes through them. */
    list,
    get mode() {
      return mode;
    },
    set(id) {
      if (id === mode || !known(id)) return;
      mode = id;
      localStorage.setItem(STORAGE_KEY, id);
      toAddress(PARAM, id);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      arrange();
    },
    // A new section has started (only the waterfall shows these).
    mark(label) {
      if (!onStage() && !screen) active().mark?.(label);
    },
    // The song that's playing (or the same one again, after its file was saved):
    // the band changes with it.
    setSong(next) {
      song = next;
      cast();
    },
  };
}

// ── Bars: 64 bands of the spectrum, low on the left ─────────

function bars() {
  const BANDS = 64;
  const targets = new Float32Array(BANDS);
  const levels = new Float32Array(BANDS);
  return {
    draw(ctx, f) {
      const { w, h } = f;
      ctx.clearRect(0, 0, w, h);
      bandLevels(f, targets);
      const gap = 2;
      const barWidth = w / BANDS - gap;
      for (let i = 0; i < BANDS; i++) {
        levels[i] = Math.max(targets[i], levels[i] * 0.9); // rise at once, fall slowly
        const barHeight = Math.max(2, levels[i] * h);
        ctx.fillStyle = `hsl(${28 - i * 0.35} 85% ${52 + levels[i] * 12}% / ${0.35 + levels[i] * 0.65})`;
        ctx.fillRect(i * (barWidth + gap) + gap / 2, h - barHeight, barWidth, barHeight);
      }
    },
  };
}

// ── Scope: the waveform itself, like an oscilloscope ────────

function scope() {
  let gain = 1;
  return {
    draw(ctx, { w, h, wave, calm }) {
      // Fade the last frame rather than wiping it, for a glowing phosphor trail.
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0, 0, 0, ${calm ? 1 : 0.35})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      const mid = h / 2;
      ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
      ctx.fillRect(0, Math.round(mid), w, 1);

      ctx.beginPath();
      if (!wave) {
        ctx.moveTo(0, mid);
        ctx.lineTo(w, mid);
      } else {
        // Start where the wave crosses zero going up, so the trace holds still
        // from frame to frame instead of jittering sideways.
        const span = Math.floor(wave.length / 2);
        let start = 0;
        for (let i = 1; i < wave.length - span; i++) {
          if (wave[i - 1] < 0 && wave[i] >= 0) {
            start = i;
            break;
          }
        }
        let peak = 0;
        for (let i = start; i < start + span; i++) peak = Math.max(peak, Math.abs(wave[i]));
        // A gentle automatic gain, so quiet songs still fill the screen: it drops
        // quickly when the music gets louder and rises slowly when it gets quieter.
        const wanted = Math.min(8, 0.9 / Math.max(peak, 0.02));
        gain += (wanted - gain) * (wanted < gain ? 0.3 : 0.03);

        const step = Math.max(1, Math.floor(span / (w * 2)));
        for (let i = 0; i < span; i += step) {
          const x = (i / (span - 1)) * w;
          const y = Math.min(h - 2, Math.max(2, mid - wave[start + i] * gain * h * 0.45));
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
      }
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = "round";
      ctx.shadowColor = ACCENT;
      ctx.shadowBlur = calm ? 0 : 8;
      ctx.stroke();
      ctx.shadowBlur = 0;
    },
  };
}

// ── Waterfall: the spectrum scrolling by, with sections marked ──

// Quiet → loud: the background, plum, rust, the accent, then cream.
const PALETTE = (() => {
  const stops = [
    [0, BACKGROUND],
    [0.3, [58, 31, 61]],
    [0.55, [150, 62, 58]],
    [0.8, [242, 166, 90]],
    [1, [255, 241, 214]],
  ];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const k = stops.findIndex(([at]) => at >= t);
    const [t1, c1] = stops[Math.max(1, k)];
    const [t0, c0] = stops[Math.max(1, k) - 1];
    const u = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * u;
  }
  return lut;
})();

function waterfall() {
  const SPEED = 70; // CSS pixels per second: about 15 seconds across the player
  const LO = Math.log(30);
  const HI = Math.log(16000);
  let history; // everything drawn so far, at device-pixel size
  let historyCtx;
  let column; // the newest slice, one pixel wide
  let columnCtx;
  let columnImage;
  let rows; // for each pixel row, the spectrum bins it reads
  let rowsFor = 0; // the bin width `rows` was worked out for
  let carry = 0; // fractions of a pixel still to scroll
  let marks = []; // section starts: { x (device pixels), label }

  function setUp(width, height) {
    const old = history;
    history = document.createElement("canvas");
    history.width = width;
    history.height = height;
    historyCtx = history.getContext("2d");
    historyCtx.fillStyle = `rgb(${BACKGROUND})`;
    historyCtx.fillRect(0, 0, width, height);
    if (old) historyCtx.drawImage(old, width - old.width, 0, old.width, height); // keep the recent past
    column = document.createElement("canvas");
    column.width = 1;
    column.height = height;
    columnCtx = column.getContext("2d");
    columnImage = columnCtx.createImageData(1, height);
    rowsFor = 0;
    marks = [];
  }

  // Each row covers a slice of the log-frequency range (high at the top). Where a
  // row is narrower than a bin (the low end), blend the two nearest bins instead.
  function mapRows(hzPerBin) {
    const height = history.height;
    rows = [];
    for (let r = 0; r < height; r++) {
      const f0 = Math.exp(LO + (HI - LO) * (1 - (r + 1) / height));
      const f1 = Math.exp(LO + (HI - LO) * (1 - r / height));
      const first = Math.floor(f0 / hzPerBin);
      const last = Math.floor(f1 / hzPerBin);
      if (last > first) rows.push({ first, last, blend: -1 });
      else {
        const at = (f0 + f1) / 2 / hzPerBin;
        rows.push({ first: Math.floor(at), last: Math.floor(at) + 1, blend: at % 1 });
      }
    }
    rowsFor = hzPerBin;
  }

  return {
    draw(ctx, f) {
      const width = Math.round(f.w * f.dpr);
      const height = Math.round(f.h * f.dpr);
      if (!history || history.width !== width || history.height !== height) setUp(width, height);

      const { spectrum } = f;
      // Keep scrolling while the song plays and while its last notes ring out;
      // when everything is quiet, hold the picture still.
      let loudest = -Infinity;
      if (spectrum) for (let i = 0; i < spectrum.length; i += 4) loudest = Math.max(loudest, spectrum[i]);
      const moving = spectrum && (f.playing || levelOf(loudest) > 0.1);

      if (moving) {
        carry += SPEED * f.dpr * f.elapsed;
        const k = Math.min(width, Math.floor(carry));
        carry -= k;
        if (k > 0) {
          if (rowsFor !== f.hzPerBin) mapRows(f.hzPerBin);
          const px = columnImage.data;
          for (let r = 0; r < height; r++) {
            const { first, last, blend } = rows[r];
            let db;
            // A silent bin is -Infinity dB, which blends into NaN (drawn black):
            // floor both at the quietest level drawn first
            if (blend >= 0) {
              const a = Math.max(spectrum[first], SILENT);
              db = a + (Math.max(spectrum[last], SILENT) - a) * blend;
            } else {
              db = -Infinity;
              for (let b = first; b <= last && b < spectrum.length; b++) db = Math.max(db, spectrum[b]);
            }
            const i = Math.round(levelOf(db) * 255) * 3;
            px[r * 4] = PALETTE[i];
            px[r * 4 + 1] = PALETTE[i + 1];
            px[r * 4 + 2] = PALETTE[i + 2];
            px[r * 4 + 3] = 255;
          }
          columnCtx.putImageData(columnImage, 0, 0);
          historyCtx.drawImage(history, -k, 0); // scroll left
          historyCtx.drawImage(column, width - k, 0, k, height);
          for (const m of marks) m.x -= k;
          marks = marks.filter((m) => m.x > -300 * f.dpr);
        }
      }

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(history, 0, 0);
      ctx.restore();

      // Section starts: a faint line with the section's name at the foot (the top
      // right corner belongs to the visualizer buttons)
      ctx.font = "600 11px ui-sans-serif, system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "middle";
      marks.forEach((m, i) => {
        const x = Math.round(m.x / f.dpr);
        ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
        ctx.fillRect(x, 0, 1, f.h);
        // A label gets the room up to the next mark; if that's too little, none.
        const room = i + 1 < marks.length ? marks[i + 1].x / f.dpr - x - 4 : Infinity;
        const labelWidth = Math.min(ctx.measureText(m.label).width + 10, room);
        if (labelWidth < 28) return;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 1, f.h - 22, labelWidth, 16, 4);
        ctx.fillStyle = "rgba(18, 19, 24, 0.75)";
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = "rgba(232, 230, 225, 0.9)";
        ctx.fillText(m.label, x + 6, f.h - 14);
        ctx.restore();
      });

      // Frequency guides along the left edge
      ctx.font = "10px ui-sans-serif, system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "middle";
      for (const [hz, label] of [
        [100, "100 Hz"],
        [1000, "1 kHz"],
        [10000, "10 kHz"],
      ]) {
        const y = f.h * (1 - (Math.log(hz) - LO) / (HI - LO));
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(0, Math.round(y), 6, 1);
        ctx.fillStyle = "rgba(139, 141, 150, 0.7)";
        ctx.fillText(label, 9, y);
      }
    },
    mark(label) {
      if (history) marks.push({ x: history.width, label });
    },
  };
}

// ── Halo: a ring that swells with the bass and throws off sparks on the beat ──

function halo() {
  const BANDS = 40;
  const targets = new Float32Array(BANDS);
  const levels = new Float32Array(BANDS);
  const sparks = [];
  let bassAverage = 0;
  let swell = 0;
  let spin = 0;

  function spark(cx, cy, radius, speed) {
    const angle = Math.random() * Math.PI * 2;
    sparks.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      vx: Math.cos(angle) * speed * (0.6 + Math.random() * 0.8),
      vy: Math.sin(angle) * speed * (0.6 + Math.random() * 0.8),
      life: 1,
      size: 1 + Math.random() * 1.5,
    });
  }

  return {
    draw(ctx, f) {
      const { w, h, dt, calm } = f;
      ctx.clearRect(0, 0, w, h);
      bandLevels(f, targets, 30, 12000);
      let energy = 0;
      for (let i = 0; i < BANDS; i++) {
        levels[i] = Math.max(targets[i], levels[i] * 0.88);
        energy += levels[i] / BANDS;
      }
      const bass = (levels[0] + levels[1] + levels[2] + levels[3] + levels[4]) / 5;
      // A beat: the bass jumps well above where it has been lately.
      const beat = bass > 0.35 && bass - bassAverage > 0.12;
      bassAverage += (bass - bassAverage) * 0.08;
      swell += (bass - swell) * (bass > swell ? 0.5 : 0.1);
      if (!calm) spin += dt * (0.08 + energy * 0.5);

      const cx = w / 2;
      const cy = h / 2;
      const radius = h * 0.17 * (1 + swell * 0.35);
      const reach = h * 0.5 - radius - 4;

      // A soft glow that brightens with the music
      const glow = ctx.createRadialGradient(cx, cy, radius * 0.5, cx, cy, radius * 4);
      glow.addColorStop(0, `rgba(242, 166, 90, ${0.1 + energy * 0.35})`);
      glow.addColorStop(1, "rgba(242, 166, 90, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Sparks: a steady trickle with the music and a burst on each beat
      if (!calm) {
        if (f.spectrum) {
          let count = energy * 4 * dt * 60;
          while (count > 0 && Math.random() < count) {
            spark(cx, cy, radius, 30 + energy * 160);
            count--;
          }
          if (beat) for (let i = 0; i < 24; i++) spark(cx, cy, radius, 120 + bass * 220);
        }
        for (const s of sparks) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.life -= dt * 0.45;
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          if (s.life <= 0 || s.x < -10 || s.x > w + 10 || s.y < -10 || s.y > h + 10) sparks.splice(i, 1);
        }
        if (sparks.length > 500) sparks.splice(0, sparks.length - 500);
        for (const s of sparks) {
          ctx.fillStyle = `rgba(255, 214, 160, ${s.life * 0.8})`;
          ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        }
      }

      // The ring: spokes mirrored left and right, bass at the bottom, treble at the top
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(1.5, ((Math.PI * radius) / BANDS) * 0.55);
      for (const side of [1, -1]) {
        for (let i = 0; i < BANDS; i++) {
          const angle = Math.PI / 2 - side * ((i + 0.5) / BANDS) * Math.PI + spin;
          const length = 2 + Math.sqrt(levels[i]) * reach; // sqrt lifts the quieter treble
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          ctx.strokeStyle = `hsl(${30 - i * 0.4} 85% ${55 + levels[i] * 15}% / ${0.4 + levels[i] * 0.6})`;
          ctx.beginPath();
          ctx.moveTo(cx + cos * radius, cy + sin * radius);
          ctx.lineTo(cx + cos * (radius + length), cy + sin * (radius + length));
          ctx.stroke();
        }
      }
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(242, 166, 90, ${0.35 + swell * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    },
  };
}
