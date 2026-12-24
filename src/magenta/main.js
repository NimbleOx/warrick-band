// The Magenta page: a whole song in a style, from one number. Magenta writes the
// themes; the style's rules shape them and arrange the song around them.
import * as Tone from "tone";
import { createVisuals } from "../visualizers.js";
import { keepAudioAwake, wakeAudio } from "../wake-audio.js";
import { createPlayer } from "./engine.js";
import { STEPS, isLoaded, load } from "./models.js";
import { newSeed } from "./random.js";
import { createRig } from "./rig.js";
import { loadStyleSamples, samplesLoaded, samplesSize } from "./samples.js";
import { NOTE_NAMES, SCALES, chordsFor, fitToChord, rootOf } from "./rules.js";
import { chordAt, mixAt, passAt, planSong, sectionAt, writeMaterial } from "./song.js";
import { STYLES, styleById } from "./styles/index.js";
import "../style.css";
import "./magenta.css";

const CARDS = [
  { id: "drums", name: "Drums" },
  { id: "bass", name: "Bass" },
  { id: "hook", name: "Hook" },
  { id: "chords", name: "Chords" },
];

// What each of Magenta's patterns is, for the line under a part's name
const PATTERN_NAMES = {
  A: "Theme A",
  A2: "Theme A, varied",
  B: "Theme B",
  B2: "Theme B, varied",
  AB1: "Morphing from A to B: 1 of 3",
  AB2: "Morphing from A to B: 2 of 3",
  AB3: "Morphing from A to B: 3 of 3",
};
const FILL_NAMES = {
  toms: "a tom fill", bigToms: "a big tom fill", snare: "a snare fill", claps: "a clap fill", space: "a gap",
};
const CHORD_SOUNDS = { pad: "Pads", lush: "Pads", stab: "Stabs" };
// Which progression the chords are on, and why a chord was changed
const HARMONY_NAMES = { main: "the main progression", lift: "the lift", bridge: "the bridge's progression" };
const CHANGE_NAMES = {
  relative: "the relative chord, in place of the usual one, on this pass",
  turnaround: "a turnaround on the dominant, into the next section",
};
const DEGREES = [0, 1, 2, 3, 4, 5, 6];
// Bass modes that play the chords' roots rather than Magenta's line
const ROOTED = ["roots", "pulse", "eighths", "walk"];

const COLORS = {
  magenta: "95, 201, 185",
  rule: "242, 166, 90",
  cell: "#1f2129",
  beat: "#282b35",
  label: "#8b8d96",
  playhead: "rgba(232, 230, 225, 0.09)",
};

const $ = (id) => document.getElementById(id);
const ui = {
  styles: $("styles"),
  kicker: $("kicker"),
  title: $("title"),
  description: $("description"),
  details: $("details"),
  sections: $("sections"),
  play: $("play"),
  newSong: $("new-song"),
  time: $("time"),
  position: $("position"),
  rules: $("rules"),
  status: $("status"),
  parts: $("parts"),
  tempo: $("tempo"),
  tempoValue: $("tempo-value"),
  wildness: $("wildness"),
  wildnessValue: $("wildness-value"),
  keyRoot: $("key-root"),
  keyScale: $("key-scale"),
  volume: $("volume"),
  visualizer: $("visualizer"),
  visualizerPicker: $("visualizer-picker"),
  cards: {},
};

// What the controls are set to
const settings = { rules: true, key: { root: 9, scale: "minor" }, bpm: 128, muted: new Set() };
let song = null; // planSong()'s plan, plus `wildness`, and `material` once Magenta has written it
let cueBar = 0; // where Play starts
let shownStep = -1; // the 16th note playing, -1 when stopped
let shownMix = null; // what every part is doing at that 16th
let markedSection = null; // the section the visualizer last marked
let scaleChords = []; // the chord on every degree of the scale, in the current key
let shownPass = ""; // the chords the Chords card shows, as their degrees
let audio = null; // { fft, wave }, made on the first click
let audioReady = null;
let modelsReady = null;
let rig = null; // the instruments, for one style
let rigUsed = false; // whether they've played since they were made
let player = null;
let writing = Promise.resolve(); // Magenta writes one song at a time

const transport = () => Tone.getTransport();
const isPlaying = () => player?.isRunning() ?? false;
const setStatus = (text) => (ui.status.textContent = text);
const noteName = (pitch) => `${NOTE_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
const keyName = ({ root, scale }) => `${NOTE_NAMES[root]} ${SCALES[scale].name.toLowerCase()}`;
const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const secondsFor = (steps) => (steps * 15) / settings.bpm;
// The tempos a style's slider allows: its own range, and some room either side
const tempoRange = (style) => [style.tempo[0] - 12, style.tempo[1] + 12];

// ── The address: style, song number, and the key, tempo and wildness if changed ──

// Keys in the address are plain letters: "Fs-phrygian" is F♯ phrygian
const KEY_IDS = NOTE_NAMES.map((name) => name.replace("♯", "s").replace("♭", "b"));

function readAddress() {
  const q = new URLSearchParams(location.search);
  const style = styleById(q.get("style"));
  // Song numbers are whole numbers JavaScript holds exactly (not 1e400, which is Infinity)
  const seed = Math.min(Math.floor(Number(q.get("song"))), Number.MAX_SAFE_INTEGER);
  const [root, scale] = (q.get("key") ?? "").split("-");
  const bpm = Number(q.get("bpm"));
  const [slowest, fastest] = tempoRange(style);
  const wildness = Number(q.get("wild"));
  return {
    style,
    seed: seed > 0 ? seed : newSeed(),
    // (Object.hasOwn: "constructor" isn't a scale)
    key: KEY_IDS.includes(root) && Object.hasOwn(SCALES, scale) ? { root: KEY_IDS.indexOf(root), scale } : null,
    bpm: bpm >= slowest && bpm <= fastest ? Math.round(bpm) : null,
    wildness: wildness >= 0.5 && wildness <= 1.5 ? Math.round(wildness * 10) / 10 : null,
  };
}

function writeAddress() {
  const q = new URLSearchParams({ style: song.style.id, song: song.seed });
  const { key, bpm } = settings;
  if (key.root !== song.key.root || key.scale !== song.key.scale) q.set("key", `${KEY_IDS[key.root]}-${key.scale}`);
  if (bpm !== song.bpm) q.set("bpm", bpm);
  if (song.wildness !== 1) q.set("wild", song.wildness.toFixed(1));
  // The visualizer keeps its own place in the address (see address.js)
  const view = new URLSearchParams(location.search).get("view");
  if (view) q.set("view", view);
  history.replaceState(null, "", `?${q}`);
}

// ── Audio and Magenta ───────────────────────────────────────

function ensureAudio() {
  // Started every time, not just the first: a phone may have stopped the sound since (see wake-audio.js)
  const awake = wakeAudio();
  awake.catch(() => {});
  audioReady ??= (async () => {
    await awake;
    // Magenta thinks on the main thread, which can hold up the scheduler for a
    // moment; scheduling further ahead keeps the beat steady through it.
    Tone.getContext().lookAhead = 0.3;
    // A limiter, as on the songs page, and the analysers the visualizer listens to
    const limiter = new Tone.Compressor({ threshold: -2, ratio: 20, knee: 0, attack: 0.002, release: 0.15 });
    Tone.getDestination().chain(limiter);
    Tone.getDestination().volume.value = volumeDb();
    const fft = new Tone.FFT({ size: 4096, smoothing: 0.8 });
    const wave = new Tone.Waveform(4096);
    Tone.getDestination().fan(fft, wave);
    audio = { fft, wave };
    transport().bpm.value = settings.bpm;
    keepAudioAwake(isPlaying);
  })();
  return audioReady;
}

// Download both models, once
function ensureModels() {
  modelsReady ??= (async () => {
    // A running count of seconds, so a slow download doesn't look stuck
    const started = performance.now();
    const loading = "Downloading Magenta's two models from Google (about 36 MB, only the first time)…";
    setStatus(loading);
    const timer = setInterval(() => {
      setStatus(`${loading} ${Math.round((performance.now() - started) / 1000)} s`);
    }, 1000);
    try {
      await Promise.all([load("drums"), load("melody")]);
    } finally {
      clearInterval(timer);
    }
  })();
  modelsReady.catch((error) => {
    console.error(error);
    modelsReady = null;
    setStatus("Magenta couldn't load. Check your connection and press Play to try again.");
  });
  return modelsReady;
}

// Magenta writes the song's themes: about three seconds. A song that's been
// replaced by a newer one while it waited its turn is skipped.
function ensureMaterial(target = song) {
  if (target.written) return target.written;
  target.written = writing = writing.catch(() => {}).then(async () => {
    if (target !== song) return;
    setStatus("Magenta is writing the drums…");
    const material = await writeMaterial(target.seed, target.style, target.wildness, (done) => {
      if (target !== song) return;
      if (done === "drums" && target.style.groove) {
        setStatus(
          isLoaded("groove")
            ? "GrooVAE is playing the drums like a drummer…"
            : "Downloading GrooVAE, Magenta's drummer model (about 16 MB, only the first time)…",
        );
        return;
      }
      const next = { drums: "bass line", groove: "bass line", bass: "hook" }[done];
      if (next) setStatus(`Magenta is writing the ${next}…`);
    });
    target.material = material;
    if (target === song) {
      player?.load(song);
      setStatus("");
    }
  });
  target.written.catch((error) => {
    console.error(error);
    target.written = null;
    if (target === song) setStatus("Magenta couldn't write this song. Press Play to try again.");
  });
  target.written.finally(renderParts).catch(() => {});
  renderParts();
  return target.written;
}

// Fresh instruments for the song's style, so nothing rings on from before (the
// old ones fade out in a few milliseconds). Styles with recorded instruments
// wait for their samples.
async function freshRig() {
  const { style } = song;
  const downloading = !samplesLoaded(style);
  if (downloading) {
    const kb = samplesSize(style);
    const size = kb < 1000 ? `${kb} KB` : `${(kb / 1000).toFixed(1)} MB`;
    setStatus(`Downloading the ${style.name.toLowerCase()} instruments (about ${size}, only the first time)…`);
  }
  let samples;
  try {
    samples = await loadStyleSamples(style);
  } catch (error) {
    // In place of "Downloading…", which would stay up otherwise
    setStatus(`The ${style.name.toLowerCase()} instruments didn't download. Check your connection and press Play to try again.`);
    throw error;
  }
  if (downloading) setStatus("");
  rig?.retire();
  rig = createRig(style, samples, settings.muted);
  rig.style = style;
  if (player) {
    player.useRig(rig);
  } else {
    player = createPlayer(rig, { onStep: showStep, onEnd: finish });
    player.setRules(settings.rules);
    player.setKey(settings.key);
    player.load(song);
  }
  rigUsed = false;
}

// ── Songs ───────────────────────────────────────────────────

/** Show a song (and have Magenta start on it, if it's loaded). */
function loadSong({ style, seed, key, bpm, wildness }) {
  const plan = planSong(seed, style);
  song = { ...plan, wildness: wildness ?? Number(ui.wildness.value) };
  settings.key = key ?? plan.key;
  settings.bpm = bpm ?? plan.bpm;
  cueBar = 0;
  showControls();
  renderStyles();
  renderSong();
  writeAddress();
  if (player) {
    player.setKey(settings.key);
    player.load(song);
  }
  if (audio) transport().bpm.value = settings.bpm;
  if (modelsReady) ensureMaterial().catch(() => {});
  if (modelsReady) loadStyleSamples(style).catch(() => {}); // ready by the time it's needed
  if (modelsReady && style.groove) load("groove").catch(() => {}); // the same
}

// Another song: a new number, or the same number in another style
async function switchSong(next) {
  const wasPlaying = isPlaying();
  if (wasPlaying) halt();
  loadSong(next);
  if (wasPlaying) await play();
}

const newSong = () => switchSong({ style: song.style, seed: newSeed() });
const pickStyle = (style) => style !== song.style && switchSong({ style, seed: song.seed });

function renderStyles() {
  for (const button of ui.styles.children) {
    button.setAttribute("aria-pressed", String(button.dataset.id === song.style.id));
  }
}

function renderSong() {
  const { style } = song;
  document.title = `${song.title} · Magenta · warrick.band`;
  ui.kicker.textContent = `Magenta · ${style.name} · Song No. ${song.seed}`;
  ui.title.textContent = song.title;
  ui.description.textContent = style.blurb;
  renderDetails();

  // The sections, each at its exact share of the song (as on the songs page)
  ui.sections.replaceChildren();
  const percent = (bar) => (bar / song.length) * 100;
  song.sections.forEach((section, i) => {
    const end = song.sections[i + 1]?.start ?? song.length;
    const button = document.createElement("button");
    button.type = "button";
    button.style.left = `${percent(section.start)}%`;
    button.style.width = i === song.sections.length - 1
      ? `${percent(end - section.start)}%`
      : `calc(${percent(end - section.start)}% - 3px)`;
    button.textContent = section.name;
    button.title = `${section.name}: bar ${section.start + 1}`;
    button.addEventListener("click", () => seek(section.start));
    ui.sections.append(button);
  });
  const playhead = document.createElement("div");
  playhead.className = "playhead";
  ui.sections.append(playhead);
  showPosition(cueBar * 16);
  renderChords();
}

function renderDetails() {
  const chords = chordsFor(song.progression, settings.key, song.style).map((c) => c.name).join(" – ");
  ui.details.textContent = [
    keyName(settings.key),
    `${settings.bpm} bpm`,
    clock(secondsFor(song.length * 16)),
    chords,
    song.wildness !== 1 && `wildness ${song.wildness.toFixed(1)}`,
  ].filter(Boolean).join(" · ");
}

// ── Transport ───────────────────────────────────────────────

async function play() {
  if (isPlaying() || ui.play.disabled) return;
  ui.play.disabled = true;
  ui.play.textContent = "Loading…";
  try {
    await ensureAudio();
    await ensureModels();
    // If a newer song comes along while Magenta writes, play that one
    while (!song.material || rig?.style !== song.style || rigUsed) {
      if (!song.material) await ensureMaterial();
      else await freshRig();
    }
  } catch (error) {
    console.error(error);
    if (!ui.status.textContent) setStatus("Something didn't load. Check your connection and press Play to try again.");
    showPlaying(false);
    return;
  } finally {
    ui.play.disabled = false;
  }
  rigUsed = true;
  markedSection = null;
  player.start(cueBar);
  showPlaying(true);
}

// Stop without moving the cue
function halt() {
  player.stop();
  showPlaying(false);
}

// The bar playing (before the first step after a start or a jump, the one it started from)
const playingBar = () => (shownStep >= 0 ? Math.floor(shownStep / 16) : cueBar);

function stop() {
  if (!isPlaying()) return;
  // Play again starts where it stopped, from the top of that bar
  cueBar = playingBar();
  halt();
}

// The song reached its end
function finish() {
  halt();
  cueBar = 0;
  showPosition(0);
}

async function seek(bar) {
  cueBar = Math.max(0, Math.min(bar, song.length - 1));
  if (isPlaying()) {
    halt();
    await play();
  } else {
    showPosition(cueBar * 16);
  }
}

function jumpSection(direction) {
  const at = isPlaying() ? playingBar() : cueBar;
  const { index, bar } = sectionAt(song, at);
  // Back goes to the start of this section, or the one before if we're right at its start
  const target = direction < 0 && bar >= 2 ? index : index + direction;
  if (song.sections[target]) seek(song.sections[target].start);
}

function showPlaying(playing) {
  ui.play.textContent = playing ? "Stop" : "Play";
  document.body.classList.toggle("playing", playing);
  if (!playing) {
    shownStep = -1;
    shownMix = null;
    showPosition(cueBar * 16);
  }
}

// Every 16th note while playing
function showStep(n, mix) {
  if (!isPlaying()) return; // a late one, from before a stop or a jump
  shownStep = n;
  shownMix = mix;
  showPosition(n);
  if (markedSection !== mix.section.index) {
    visuals.mark(markedSection === null ? `${song.title} · ${mix.section.name}` : mix.section.name);
    markedSection = mix.section.index;
  }
}

function showPosition(n) {
  const bar = Math.floor(n / 16);
  const section = sectionAt(song, bar);
  ui.position.textContent = `${section.name} · bar ${bar + 1} of ${song.length}`;
  ui.time.textContent = `${clock(secondsFor(n))} / ${clock(secondsFor(song.length * 16))}`;
  [...ui.sections.querySelectorAll("button")].forEach((el, i) => el.classList.toggle("active", i === section.index));
  ui.sections.querySelector(".playhead").style.left = `${Math.min(100, (n / (song.length * 16)) * 100)}%`;
  renderParts();
}

// ── Part cards ──────────────────────────────────────────────

function makeCard({ id, name }) {
  const section = document.createElement("section");
  section.className = `part part-${id}`;
  section.setAttribute("aria-label", name);
  const head = document.createElement("header");
  const title = document.createElement("h2");
  title.textContent = name;
  const origin = document.createElement("p");
  origin.className = "origin";
  const buttons = document.createElement("div");
  buttons.className = "part-buttons";
  const mute = document.createElement("button");
  mute.type = "button";
  mute.textContent = "Mute";
  mute.title = `Mute the ${name.toLowerCase()}`;
  mute.setAttribute("aria-pressed", "false");
  mute.addEventListener("click", () => {
    const muted = !settings.muted.has(id);
    muted ? settings.muted.add(id) : settings.muted.delete(id);
    mute.setAttribute("aria-pressed", String(muted));
    rig?.mute(id, muted);
  });
  buttons.append(mute);
  head.append(title, origin, buttons);
  section.append(head);
  const card = { section, origin };
  if (id === "chords") {
    card.chords = document.createElement("ol");
    card.chords.className = "chords";
    section.append(card.chords);
  } else {
    card.canvas = document.createElement("canvas");
    card.canvas.setAttribute("aria-hidden", "true");
    card.ctx = card.canvas.getContext("2d");
    section.append(card.canvas);
  }
  ui.parts.append(section);
  ui.cards[id] = card;
}

// What's playing now, or at the cue when stopped
const currentMix = () => shownMix ?? mixAt(song, cueBar, 0);
const currentBar = () => (shownStep >= 0 ? Math.floor(shownStep / 16) : cueBar);

// The line under each part's name: which of Magenta's patterns it's playing
function describe(id, mix) {
  const { style } = song;
  if (id === "chords") {
    if (mix.chords.level > 0.01) {
      const every = style.chords.bars === 1 ? "a chord every bar" : "a chord every two bars";
      const on = HARMONY_NAMES[chordAt(song, currentBar(), settings.key).harmony];
      return `${style.sound.chords.label ?? CHORD_SOUNDS[style.sound.chords.type]}, ${every} · ${on}`;
    }
    return [...ROOTED, "follow"].includes(mix.bass.mode) && mix.bass.level > 0.01 ? "The bass follows them" : "Resting";
  }
  if (!song.material) return song.written ? "Magenta is writing it…" : "Press Play and Magenta writes it";
  const part = mix[id];
  if (id === "bass" && part.mode === "roots") return "Holding the chords' roots";
  if (id === "bass" && part.mode === "pulse") return "Eighth notes on the chords' roots, in octaves";
  if (id === "bass" && part.mode === "eighths") return "Eighth notes on the chords' roots";
  if (id === "bass" && part.mode === "walk" && part.level > 0.01) return "Walking through the chords (the rules write it)";
  const sounding = id === "drums" ? Object.values(part.layers).some((v) => v > 0) : part.level > 0.01;
  if (!part.pattern || !sounding) return id === "drums" && part.roll ? "A roll" : "Resting";
  const extras = [
    id === "bass" && part.mode === "follow" && "following the chords",
    id === "drums" && song.material.drums[part.pattern]?.groove && "with a drummer's feel (GrooVAE)",
    id === "drums" && part.fill && `${FILL_NAMES[part.fill]} to end the phrase`,
    id === "drums" && part.roll && "a roll",
    id === "hook" && part.octave && "doubled an octave up",
  ];
  return [PATTERN_NAMES[part.pattern], ...extras].filter(Boolean).join(" · ");
}

function renderParts() {
  if (!song) return;
  const mix = currentMix();
  for (const { id } of CARDS) {
    const text = describe(id, mix);
    if (ui.cards[id].origin.textContent !== text) ui.cards[id].origin.textContent = text;
  }
  const following = [...ROOTED, "follow"].includes(mix.bass.mode) && mix.bass.level > 0.01;
  // The four chords of this pass through the progression, the one playing lit
  const bar = currentBar();
  const pass = passAt(song, bar, settings.key);
  const degrees = pass.map((c) => c.degree).join();
  if (degrees !== shownPass && scaleChords.length) {
    shownPass = degrees;
    ui.cards.chords.chords.replaceChildren(
      ...pass.map(({ degree, change }) => {
        const chord = scaleChords[degree];
        const li = document.createElement("li");
        li.textContent = chord.name;
        li.title = [chord.notes.map(noteName).join(" "), change && CHANGE_NAMES[change]].filter(Boolean).join(": ");
        li.classList.toggle("changed", Boolean(change));
        return li;
      }),
    );
  }
  const lit = mix.chords.level > 0.01 || following ? chordAt(song, bar, settings.key).index : -1;
  [...ui.cards.chords.chords.children].forEach((el, i) => el.classList.toggle("on", i === lit));
}

// The chord on every degree, for the song's style in the current key
function renderChords() {
  scaleChords = chordsFor(DEGREES, settings.key, song.style);
  shownPass = "";
  renderParts();
}

// ── Drawing the patterns ────────────────────────────────────

const LABEL_WIDTH = 66;

function sizeCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}

// Columns for the 32 steps, with a little extra gap between the two bars
function columns(w) {
  const width = (w - LABEL_WIDTH - 4) / STEPS;
  return { width, x: (step) => LABEL_WIDTH + step * width + (step >= 16 ? 4 : 0) };
}

const fill = (source, velocity = 1) => `rgba(${COLORS[source]}, ${0.4 + 0.6 * velocity})`;

function drawPlayhead(ctx, w, h) {
  if (shownStep < 0) return;
  const { width, x } = columns(w);
  ctx.fillStyle = COLORS.playhead;
  ctx.fillRect(x(shownStep % STEPS), 0, width, h);
}

function label(ctx, text, y) {
  ctx.fillStyle = COLORS.label;
  ctx.font = "11px ui-sans-serif, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  // Kept clear of the edges, so the top and bottom rows' names aren't cut off
  ctx.fillText(text, 0, Math.min(ctx.canvas.clientHeight - 6, Math.max(6, y)));
}

// Drums that are resting in this part of the song are drawn as outlines
function drawDrums(ctx, w, h, shaped, layers) {
  const rows = song.style.rows;
  const rowHeight = h / rows.length;
  const { width, x } = columns(w);
  rows.forEach(([voice, name], row) => {
    const y = row * rowHeight;
    for (let step = 0; step < STEPS; step++) {
      ctx.fillStyle = step % 4 === 0 ? COLORS.beat : COLORS.cell;
      ctx.fillRect(x(step) + 1, y + 1, width - 2, rowHeight - 2);
    }
    const on = (layers[voice] ?? 0) > 0;
    ctx.globalAlpha = on ? 1 : 0.45;
    label(ctx, name, y + rowHeight / 2);
    ctx.globalAlpha = 1;
    for (const hit of shaped?.hits ?? []) {
      if (hit.voice !== voice) continue;
      // Where it lands: GrooVAE's feel plays some hits a little early or late
      const left = x(hit.step) + (hit.late ?? 0) * width;
      if (on) {
        ctx.fillStyle = fill(hit.source, hit.velocity * layers[voice]);
        ctx.fillRect(left + 2, y + 2, width - 4, rowHeight - 4);
      } else {
        ctx.strokeStyle = `rgba(${COLORS[hit.source]}, 0.35)`;
        ctx.strokeRect(left + 2.5, y + 2.5, width - 5, rowHeight - 5);
      }
    }
    for (const miss of shaped?.dropped ?? []) {
      if (miss.voice !== voice) continue;
      ctx.strokeStyle = `rgba(${COLORS.magenta}, 0.55)`;
      ctx.strokeRect(x(miss.step) + 2.5, y + 2.5, width - 5, rowHeight - 5);
    }
  });
  drawPlayhead(ctx, w, h);
}

function drawLine(ctx, w, h, shaped, part, level) {
  const { width, x } = columns(w);
  const notes = shaped?.notes ?? [];
  const dropped = shaped?.dropped ?? [];
  const root = shaped?.root ?? rootOf(song.style, part, settings.key);
  const pitches = [...notes, ...dropped].map((n) => n.pitch);
  const lo = Math.min(root - 2, ...pitches);
  const hi = Math.max(root + 12, ...pitches);
  const rowHeight = h / (hi - lo + 1);
  const top = (pitch) => (hi - pitch) * rowHeight;
  ctx.fillStyle = COLORS.cell;
  ctx.fillRect(LABEL_WIDTH, 0, w - LABEL_WIDTH, h);
  for (let step = 0; step < STEPS; step += 4) {
    ctx.fillStyle = COLORS.beat;
    ctx.fillRect(x(step), 0, width, h);
  }
  // Stripes on the root's rows, so the key is easy to see
  for (let pitch = lo; pitch <= hi; pitch++) {
    if ((pitch - root) % 12 !== 0) continue;
    ctx.fillStyle = "rgba(232, 230, 225, 0.06)";
    ctx.fillRect(LABEL_WIDTH, top(pitch), w - LABEL_WIDTH, rowHeight);
    label(ctx, noteName(pitch), top(pitch) + rowHeight / 2);
  }
  // A part that's quiet or resting is drawn faintly
  ctx.globalAlpha = 0.3 + 0.7 * Math.min(1, level);
  const noteHeight = Math.max(3, rowHeight - 1);
  for (const n of dropped) {
    ctx.strokeStyle = `rgba(${COLORS.magenta}, 0.55)`;
    ctx.strokeRect(x(n.step) + 1.5, top(n.pitch) + 0.5, n.length * width - 3, noteHeight - 1);
  }
  for (const n of notes) {
    ctx.fillStyle = fill(n.source, n.velocity);
    ctx.fillRect(x(n.step) + 1, top(n.pitch), x(n.step + n.length - 1) + width - x(n.step) - 2, noteHeight);
  }
  ctx.globalAlpha = 1;
  drawPlayhead(ctx, w, h);
}

function draw() {
  requestAnimationFrame(draw);
  if (!song) return;
  const mix = currentMix();
  for (const { id } of CARDS) {
    const { canvas, ctx } = ui.cards[id];
    if (!canvas) continue;
    const { w, h } = sizeCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const part = mix[id];
    // The patterns are shaped by the player, once there is one
    const shaped = player?.song === song ? player.shaped(id, part.pattern) : null;
    if (id === "drums") drawDrums(ctx, w, h, shaped, part.layers);
    else {
      const asWritten = part.pattern && (part.mode === "line" || part.mode === "follow" || id === "hook");
      // (A bass that follows the chords is drawn as written, before it's moved)
      const notes = id === "hook" || part.mode === "line" ? fitted(shaped) : shaped;
      drawLine(ctx, w, h, asWritten ? notes : null, id, asWritten ? part.level : 0);
    }
  }
}

// A line as it plays in this 2-bar loop: a note that would rub against its
// bar's chord moved onto it, drawn as the rules' work
function fitted(shaped) {
  if (!shaped || !settings.rules || !player) return shaped;
  const first = Math.floor(currentBar() / 2) * 2;
  const notes = shaped.notes.map((n) => {
    const chord = player.chords[chordAt(song, first + Math.floor(n.step / 16), settings.key).degree];
    const pitch = fitToChord(n, chord);
    return pitch === n.pitch ? n : { ...n, pitch, source: "rule" };
  });
  return { ...shaped, notes };
}

// ── Visualizer ──────────────────────────────────────────────

const visuals = createVisuals(ui.visualizer, { analysers: () => audio, isPlaying });

function showVisualizer() {
  for (const button of ui.visualizerPicker.children) {
    button.setAttribute("aria-pressed", String(button.dataset.id === visuals.mode));
  }
}

function pickVisualizer(id) {
  visuals.set(id);
  showVisualizer();
  markedSection = null; // so the waterfall labels where we are now
}

for (const { id, name } of visuals.list) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.id = id;
  button.textContent = name;
  button.title = `${name} (V changes the picture)`;
  button.addEventListener("click", () => pickVisualizer(id));
  ui.visualizerPicker.append(button);
}
showVisualizer();

// ── Controls ────────────────────────────────────────────────

const volumeDb = () => Tone.gainToDb((Number(ui.volume.value) / 100) ** 2);

// Put the controls where the settings are
function showControls() {
  [ui.tempo.min, ui.tempo.max] = tempoRange(song.style);
  ui.tempo.value = settings.bpm;
  ui.tempoValue.textContent = settings.bpm;
  ui.keyRoot.value = settings.key.root;
  ui.keyScale.value = settings.key.scale;
}

function toggleRules() {
  settings.rules = !settings.rules;
  ui.rules.setAttribute("aria-pressed", String(settings.rules));
  player?.setRules(settings.rules);
}

for (const style of STYLES) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.id = style.id;
  button.textContent = style.name;
  button.title = `${style.name}, ${style.tempo[0]}-${style.tempo[1]} bpm (S changes the style)`;
  button.addEventListener("click", () => pickStyle(style));
  ui.styles.append(button);
}

ui.play.addEventListener("click", () => (isPlaying() ? stop() : play()));
ui.newSong.addEventListener("click", newSong);
ui.rules.addEventListener("click", toggleRules);

ui.tempo.addEventListener("input", () => {
  settings.bpm = Number(ui.tempo.value);
  ui.tempoValue.textContent = settings.bpm;
  if (audio) transport().bpm.rampTo(settings.bpm, 0.1);
  renderDetails();
  if (!isPlaying()) showPosition(cueBar * 16);
});
ui.tempo.addEventListener("change", writeAddress);

ui.wildness.addEventListener("input", () => {
  ui.wildnessValue.textContent = Number(ui.wildness.value).toFixed(1);
});

ui.volume.addEventListener("input", () => {
  if (audio) Tone.getDestination().volume.rampTo(volumeDb(), 0.05);
});

NOTE_NAMES.forEach((name, root) => ui.keyRoot.add(new Option(name, root)));
for (const [id, { name }] of Object.entries(SCALES)) ui.keyScale.add(new Option(name, id));
for (const select of [ui.keyRoot, ui.keyScale]) {
  select.addEventListener("change", () => {
    settings.key = { root: Number(ui.keyRoot.value), scale: ui.keyScale.value };
    player?.setKey(settings.key);
    renderDetails();
    renderChords();
    writeAddress();
  });
}

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; // leave the browser's shortcuts alone
  if (e.target instanceof Element && e.target.matches("input[type=text], input[type=search], textarea, select")) return;
  if (e.code === "Space") {
    e.preventDefault(); // and don't "click" a focused button
    isPlaying() ? stop() : play();
  } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    if (e.target instanceof Element && e.target.matches("input[type=range]")) return; // sliders use the arrows
    e.preventDefault();
    jumpSection(e.key === "ArrowRight" ? 1 : -1);
  } else if (e.key === "n" || e.key === "N") newSong();
  else if (e.key === "s" || e.key === "S") {
    const i = STYLES.indexOf(song.style);
    pickStyle(STYLES[(i + (e.shiftKey ? -1 : 1) + STYLES.length) % STYLES.length]);
  } else if (e.key === "r" || e.key === "R") toggleRules();
  else if (e.key === "v" || e.key === "V") {
    const i = visuals.list.findIndex((v) => v.id === visuals.mode);
    pickVisualizer(visuals.list[(i + (e.shiftKey ? -1 : 1) + visuals.list.length) % visuals.list.length].id);
  }
});

// ── Start ───────────────────────────────────────────────────

CARDS.forEach(makeCard);
const start = readAddress();
// A link without a wildness is at 1, whatever the slider was left at (a
// browser can put it back where it was before a reload)
start.wildness ??= 1;
ui.wildness.value = start.wildness;
ui.wildnessValue.textContent = start.wildness.toFixed(1);
loadSong(start);
requestAnimationFrame(draw);
