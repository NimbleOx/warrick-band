#!/usr/bin/env node
// Builds public/samples/ and src/lib/sample-library.json from scripts/samples.config.js.
//
//   npm run samples                     every instrument
//   npm run samples -- drums flute      just these (the others stay as they are)
//   npm run samples -- --list [names]   only say which files it would use
//
// Needs ffmpeg. Downloads are kept in $SAMPLES_CACHE (by default a folder in the
// system's temp directory), so a rebuild is quick.
//
// For each recording it trims the silence in front (so notes land on the beat),
// cuts it to the instrument's length with a fade, checks the pitch it hears
// against the note in the file name (a wrong note or octave shows up in its
// report), evens out
// the loudness, and encodes a mono MP3. Levels are made even so a song's volumes
// mean the same thing for every instrument: each recording's opening is brought
// to TARGET_RMS, and where that would clip, the file is turned down and the
// library records a `gain` (in dB) that the player adds back.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { INSTRUMENTS, SOURCES } from "./samples.config.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = process.env.SAMPLES_CACHE || path.join(os.tmpdir(), "warrick-band-samples");
const OUT = path.join(ROOT, "public/samples");
const LIBRARY = path.join(ROOT, "src/lib/sample-library.json");
const SR = 44100;
const BITRATE = "96k";
const KB_PER_SECOND = 12; // 96 kbit/s
const TARGET_RMS = 10 ** (-18 / 20);
const MAX_PEAK = 10 ** (-1 / 20);

// ── Downloads ────────────────────────────────────────────────

const headers = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};

async function fetchOk(url, options) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, options);
    if (response.ok) return response;
    if (attempt === 3 || response.status === 404) throw new Error(`${response.status} for ${url}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
}

const trees = new Map();
/** Every file in a source, as { path: size }. */
async function filesIn(source) {
  if (!trees.has(source.repo)) {
    const file = path.join(CACHE, `${source.repo.replace("/", "__")}@${source.ref}.json`);
    if (!existsSync(file)) {
      const url = `https://api.github.com/repos/${source.repo}/git/trees/${source.ref}?recursive=1`;
      const tree = await (await fetchOk(url, { headers })).json();
      if (tree.truncated) throw new Error(`GitHub truncated the file list of ${source.repo}`);
      const blobs = Object.fromEntries(tree.tree.filter((t) => t.type === "blob").map((t) => [t.path, t.size]));
      await mkdir(CACHE, { recursive: true });
      await writeFile(file, JSON.stringify(blobs));
    }
    trees.set(source.repo, JSON.parse(await readFile(file, "utf8")));
  }
  return trees.get(source.repo);
}

async function download(source, file) {
  const local = path.join(CACHE, source.repo.replace("/", "__"), file);
  if (!existsSync(local)) {
    const url = `https://raw.githubusercontent.com/${source.repo}/${source.ref}/${file.split("/").map(encodeURIComponent).join("/")}`;
    const bytes = Buffer.from(await (await fetchOk(url)).arrayBuffer());
    await mkdir(path.dirname(local), { recursive: true });
    await writeFile(local, bytes);
  }
  return local;
}

/** The files of a group: those in its folder (not below it) whose names match. */
async function pick(source, { dir, match, skip = [] }) {
  const prefix = `${dir}/`;
  const files = await filesIn(source);
  const found = Object.keys(files)
    .filter((f) => f.startsWith(prefix) && !f.slice(prefix.length).includes("/") && match.test(path.basename(f)))
    .filter((f) => !skip.includes(path.basename(f)))
    .sort();
  if (found.length === 0) throw new Error(`No files in ${source.repo}/${dir} match ${match}`);
  return found.map((file) => ({ file, size: files[file] }));
}

// ── Audio ────────────────────────────────────────────────────

function run(command, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args);
    const out = [];
    const err = [];
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${command} failed: ${Buffer.concat(err)}`)),
    );
    child.stdin.on("error", () => {}); // ffmpeg may exit before reading everything
    child.stdin.end(input);
  });
}

/** The recording as mono samples; `filter` is an ffmpeg audio filter to run it through first (an EQ, say). */
async function decode(file, filter) {
  const eq = filter ? ["-af", filter] : [];
  const bytes = await run("ffmpeg", ["-v", "error", "-i", file, ...eq, "-f", "f32le", "-ac", "1", "-ar", String(SR), "-"]);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

async function encode(samples, file, rate = 1) {
  const retune = rate === 1 ? [] : ["-af", `asetrate=${(SR * rate).toFixed(3)},aresample=${SR}`];
  const input = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(SR), "-ac", "1", "-i", "-", ...retune,
    "-c:a", "libmp3lame", "-b:a", BITRATE, file], input);
}

const peakOf = (x) => x.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
const rmsOf = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

/** Cuts the silence in front (keeping 4 ms), and the end at `seconds` or where it dies away. */
function trim(x, seconds) {
  const peak = peakOf(x);
  const first = x.findIndex((v) => Math.abs(v) > peak * 0.01);
  const start = Math.max(0, first - Math.round(0.004 * SR));
  let last = x.length - 1;
  while (last > first && Math.abs(x[last]) < peak * 0.001) last--;
  const naturalEnd = Math.min(x.length, last + Math.round(0.05 * SR));
  const end = Math.min(naturalEnd, start + Math.round(seconds * SR));
  const y = x.slice(start, end);
  const fadeIn = Math.min(y.length, Math.round(0.001 * SR));
  for (let i = 0; i < fadeIn; i++) y[i] *= i / fadeIn;
  // A long fade where the recording was cut short, a short one where it had ended
  const fadeOut = Math.min(y.length, Math.round((end < naturalEnd ? Math.min(0.4, seconds * 0.15) : 0.02) * SR));
  for (let i = 0; i < fadeOut; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeOut);
  return y;
}

/** The pitch in Hz (YIN), from a stretch a little after the attack, or null. */
function heardPitch(x) {
  const W = 4096;
  const maxLag = Math.floor(SR / 27);
  const minLag = Math.floor(SR / 5000);
  let start = Math.round(0.12 * SR);
  if (start + W + maxLag > x.length) start = Math.max(0, x.length - W - maxLag);
  const r = x.subarray(start, start + W + maxLag);
  if (r.length < W + maxLag) return null;
  const cmnd = new Float64Array(maxLag + 2).fill(1);
  let running = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    for (let j = 0; j < W; j++) {
      const v = r[j] - r[j + tau];
      sum += v * v;
    }
    running += sum;
    cmnd[tau] = running ? (sum * tau) / running : 1;
  }
  let tau = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (cmnd[t] < 0.15) {
      while (t < maxLag && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = minLag;
    for (let t = minLag; t <= maxLag; t++) if (cmnd[t] < cmnd[best]) best = t;
    if (cmnd[best] > 0.4) return null;
    tau = best;
  }
  const [a, b, c] = [cmnd[tau - 1], cmnd[tau], cmnd[tau + 1]];
  const shift = a + c - 2 * b ? (a - c) / (2 * (a + c - 2 * b)) : 0;
  return SR / (tau + shift);
}

// ── Notes and dynamics ───────────────────────────────────────

const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
// Sharps as # or s, flats as b, in either case ("C#4", "Cs4", "db4")
const midiOf = (note) => {
  const m = note.match(/^([A-Ga-g])([#sb]?)(-?\d)$/);
  if (!m) throw new Error(`Not a note: ${note}`);
  return LETTERS[m[1].toUpperCase()] + ({ "#": 1, s: 1, b: -1 }[m[2]] ?? 0) + 12 * (Number(m[3]) + 1);
};
const nameOf = (midi) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
const fileNameOf = (note) => note.replace("#", "s"); // C#4 → Cs4

/** The note a file name gives, moved by the group's octave, and how far off it's known to be. */
function namedNote(file, group) {
  if (typeof group.note === "function") {
    const [note, cents] = group.note(path.basename(file));
    return { midi: midiOf(note), cents };
  }
  const m = path.basename(file).match(group.note);
  if (!m) throw new Error(`No note in the name ${file}`);
  return { midi: midiOf(m[1] + m[2]) + 12 * (group.octave ?? 0), cents: null };
}

const inRange = (midi, group) =>
  (!group.from || midi >= midiOf(group.from)) && (!group.below || midi < midiOf(group.below));

const DYNAMICS = { ppp: 1, pp: 2, p: 3, mp: 4, mf: 5, f: 6, ff: 7, fff: 8 };
/** How hard a recording was played, from its name: v1…v9, vl1…, or pp…fff. */
function dynamicOf(file) {
  const name = path.basename(file, path.extname(file));
  const marked = name.match(/(?:^|_)vl?(\d+)(?=_|$)/i);
  if (marked) return Number(marked[1]);
  for (const token of name.split("_").reverse()) {
    const word = token.replace(/\d+$/, "").toLowerCase();
    if (word in DYNAMICS) return DYNAMICS[word];
  }
  return 5;
}

// ── Building ─────────────────────────────────────────────────

async function pool(items, size, work) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await work(items[i], i);
      }
    }),
  );
  return results;
}

/** The recordings a pitched instrument uses, layer by layer. */
async function choosePitched(spec, source) {
  const layers = [];
  for (const [index, layer] of spec.layers.entries()) {
    const takes = [];
    for (const group of layer.groups) {
      for (const { file, size } of await pick(source, group)) {
        const { midi, cents } = namedNote(file, group);
        if (inRange(midi, group)) takes.push({ file, size, group, midi, known: cents });
      }
    }
    layers.push({ name: layer.name ?? String(index + 1), takes });
  }
  return layers;
}

async function buildPitched(name, spec, source, folder, report) {
  const used = [];
  const layers = [];
  for (const layer of await choosePitched(spec, source)) {
    const processed = await pool(layer.takes, 6, async (take) => {
      const x = trim(await decode(await download(source, take.file), spec.filter), spec.seconds ?? 5);
      const hz = heardPitch(x);
      const heard = hz ? 69 + 12 * Math.log2(hz / 440) : null;
      const { midi } = take;
      let cents = 0;
      let warning = "";
      if (take.known !== null) {
        cents = take.known;
      } else if (heard === null) {
        warning = "no clear pitch";
      } else {
        const off = heard - midi;
        const octaves = Math.round(off / 12);
        // Only a wrong note or octave is reported. The pitch it hears isn't exact
        // enough to retune by: checked against the overtones by hand, readings of 20
        // to 50 cents off were nearly all the detector's mistake.
        if (Math.abs(off) >= 0.6) {
          const octave = octaves !== 0 && Math.abs(off - 12 * octaves) < 0.6;
          warning = `heard ${nameOf(Math.round(heard))}${octave ? `, ${Math.abs(octaves)} octave(s) ${octaves > 0 ? "up" : "down"}` : ""}`;
        }
      }
      return { ...take, x, midi, cents, warning };
    });
    const notes = {};
    for (const take of processed.sort((a, b) => a.midi - b.midi)) {
      const note = nameOf(take.midi);
      if (notes[note]) continue; // two recordings of one note: keep the first
      const out = `${fileNameOf(note)}${spec.layers.length > 1 ? `-${layer.name}` : ""}.mp3`;
      notes[note] = out;
      used.push({ ...take, out });
      if (take.warning) report.push(`  ${name} ${note} (${path.basename(take.file)}): ${take.warning}`);
    }
    layers.push({ name: layer.name, notes });
  }
  const gain = await writeLevelled(used, folder, { window: spec.level ?? 0.4, retune: true });
  return {
    kind: "pitched",
    ...(spec.release !== undefined && { release: spec.release }),
    gain,
    layers: layers.length > 1 ? layers : layers.map(({ notes }) => ({ notes })),
    originals: used.map((u) => u.file),
    retuned: used.some((u) => u.cents),
  };
}

async function chooseKit(spec, source) {
  const hits = {};
  for (const [hit, group] of Object.entries(spec.hits)) hits[hit] = await pick(source, group);
  return hits;
}

async function buildKit(name, spec, source, folder, report) {
  const hits = {};
  const originals = [];
  for (const [hit, files] of Object.entries(await chooseKit(spec, source))) {
    const group = spec.hits[hit];
    const takes = await pool(files, 6, async ({ file }) => ({
      file,
      x: trim(await decode(await download(source, file)), group.seconds ?? 1),
      dynamic: dynamicOf(file),
    }));
    const levels = [...new Set(takes.map((t) => t.dynamic))].sort((a, b) => a - b);
    let n = 0;
    const layers = levels.map((level) =>
      takes
        .filter((t) => t.dynamic === level)
        .map((take) => {
          take.out = `${hit}-${++n}.mp3`;
          return take.out;
        }),
    );
    // Each hit is levelled on its own: a click would otherwise turn the whole kit down
    const gain = await writeLevelled(takes, folder, { window: 0.1, retune: false });
    hits[hit] = { gain, layers };
    originals.push(...takes.map((t) => t.file));
    report.push(`  ${name}.${hit}: ${takes.length} recordings, ${levels.length} dynamics${gain ? `, gain ${gain} dB` : ""}`);
  }
  return { kind: "kit", ...(spec.choke && { choke: spec.choke }), hits, originals };
}

/** Brings each recording's opening to TARGET_RMS, turns the set down if that would clip, and encodes. Returns the dB to add back. */
async function writeLevelled(takes, folder, { window, retune }) {
  for (const take of takes) {
    take.level = TARGET_RMS / Math.max(1e-6, rmsOf(take.x.subarray(0, Math.round(window * SR))));
  }
  const loudest = Math.max(...takes.map((t) => peakOf(t.x) * t.level));
  const scale = Math.min(1, MAX_PEAK / loudest);
  await pool(takes, 6, async (take) => {
    const y = take.x.map((v) => v * take.level * scale);
    const rate = retune && Math.abs(take.cents) > 5 ? 2 ** (-take.cents / 1200) : 1;
    await encode(y, path.join(folder, take.out), rate);
  });
  return Math.round(-20 * Math.log10(scale) * 10) / 10;
}

async function copyAsIs(spec, source, folder) {
  const files = await pick(source, spec.copy);
  const notes = {};
  for (const { file } of files) {
    const base = path.basename(file);
    await writeFile(path.join(folder, base), await readFile(await download(source, file)));
    const m = base.match(/^([A-G]s?\d)\.mp3$/);
    if (m) notes[nameOf(midiOf(m[1]))] = base;
  }
  const sorted = Object.fromEntries(Object.entries(notes).sort(([a], [b]) => midiOf(a) - midiOf(b)));
  return {
    kind: "pitched",
    ...(spec.release !== undefined && { release: spec.release }),
    gain: 0,
    layers: [{ notes: sorted }],
    originals: files.map((f) => f.file),
    unchanged: true,
  };
}

function readme(spec, source, built) {
  return [
    `# ${spec.title}`,
    "",
    `From the ${source.name} by ${source.by}, licensed [${source.license}](${source.licenseUrl})${source.credit ? " (credit required: see the site footer)" : ""}.`,
    `Source: https://github.com/${source.repo} at commit \`${source.ref.slice(0, 12)}\`${source.note ? `, ${source.note}` : ""}.`,
    ...(spec.origin ? [`${spec.origin}.`] : []),
    "",
    built.unchanged
      ? "The files are unchanged."
      : `Built by \`npm run samples\` (scripts/build-samples.mjs): trimmed, levelled${built.retuned ? ", retuned by hand-measured amounts" : ""} and encoded as mono MP3.`,
    "",
    "Original files:",
    "",
    ...built.originals.map((f) => `- ${f}`),
    "",
  ].join("\n");
}

async function list(names) {
  let download = 0;
  let output = 0;
  for (const name of names) {
    const spec = INSTRUMENTS[name];
    const source = SOURCES[spec.source];
    let files;
    let seconds = 0;
    if (spec.copy) {
      files = await pick(source, spec.copy);
      seconds = files.reduce((s, f) => s + f.size / 1000 / KB_PER_SECOND, 0);
    } else if (spec.kind === "kit") {
      const hits = await chooseKit(spec, source);
      files = Object.values(hits).flat();
      for (const [hit, picked] of Object.entries(hits)) seconds += picked.length * (spec.hits[hit].seconds ?? 1);
      console.log(`${name}: ${Object.entries(hits).map(([hit, picked]) => `${hit} ${picked.length}`).join(", ")}`);
    } else {
      const layers = await choosePitched(spec, source);
      files = layers.flatMap((l) => l.takes);
      seconds = files.length * (spec.seconds ?? 5);
      for (const l of layers) console.log(`${name} ${l.name}: ${l.takes.map((t) => nameOf(t.midi)).join(" ")}`);
    }
    const mb = files.reduce((s, f) => s + f.size, 0) / 1e6;
    download += mb;
    output += (seconds * KB_PER_SECOND) / 1000;
    console.log(`  ${files.length} files, ${mb.toFixed(0)} MB to download, at most ${((seconds * KB_PER_SECOND) / 1000).toFixed(1)} MB of MP3`);
  }
  console.log(`\nIn all: ${download.toFixed(0)} MB to download, at most ${output.toFixed(1)} MB of MP3`);
}

async function main() {
  const args = process.argv.slice(2);
  const listing = args.includes("--list");
  const wanted = args.filter((a) => !a.startsWith("--"));
  for (const name of wanted) if (!INSTRUMENTS[name]) throw new Error(`No instrument called ${name} in samples.config.js`);
  const names = Object.keys(INSTRUMENTS).filter((n) => !wanted.length || wanted.includes(n));
  if (listing) return list(names);

  const library = existsSync(LIBRARY) ? JSON.parse(await readFile(LIBRARY, "utf8")).instruments : {};
  const report = [];
  const failed = [];
  for (const name of names) {
    try {
      await build(name, library, report);
    } catch (error) {
      failed.push(name);
      console.error(`${name}: ${error.message}`);
    }
  }
  const instruments = Object.fromEntries(Object.keys(INSTRUMENTS).filter((n) => library[n]).map((n) => [n, library[n]]));
  const sources = Object.fromEntries(
    Object.entries(SOURCES).map(([key, s]) => [key, { name: s.name, by: s.by, license: s.license, licenseUrl: s.licenseUrl, credit: s.credit }]),
  );
  await writeFile(LIBRARY, `${JSON.stringify({ sources, instruments }, null, 1)}\n`);
  if (report.length) console.log(`\nNotes:\n${report.join("\n")}`);
  if (failed.length) throw new Error(`\nThese didn't build (the others did): ${failed.join(", ")}`);
}

async function build(name, library, report) {
  const spec = INSTRUMENTS[name];
  const source = SOURCES[spec.source];
  const folder = path.join(OUT, name);
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const started = Date.now();
  const built = spec.copy
    ? await copyAsIs(spec, source, folder)
    : spec.kind === "kit"
      ? await buildKit(name, spec, source, folder, report)
      : await buildPitched(name, spec, source, folder, report);
  await writeFile(path.join(folder, "README.md"), readme(spec, source, built));
  const { originals, unchanged, retuned, ...entry } = built;
  library[name] = { title: spec.title, source: spec.source, folder: `samples/${name}/`, ...entry };
  const kb = Number((await run("du", ["-sk", folder])).toString().split("\t")[0]);
  console.log(`${name}: ${originals.length} recordings, ${(kb / 1024).toFixed(1)} MB, ${Math.round((Date.now() - started) / 1000)} s`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
