// The track view: one row per instrument, the whole song left to right, with a
// mark for every note (like the arrangement window of a recording program).
// What the song plays comes from record.js; this file draws it.
import { shownInAddress, toAddress } from "../address.js";
import { knownTracks, tracksOf } from "./record.js";

const OPEN_KEY = "tracks"; // in localStorage, and ?tracks=1 in the address
const ROW = 18; // height of a track in CSS pixels
const HEAD = 18; // the strip of section names above the tracks
const LOOP_BARS = 16; // how much of a song with no end to show
const COLOURS = { notes: [242, 166, 90], hits: [143, 180, 224] }; // the accent; the code view's blue

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// "bassPart" → "bass part", "hat_open" → "hat open"
const readable = (name) =>
  name.replace(/(.)(Synth|Sampler)$/, "$1").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();

/**
 * `ui` holds the panel's elements (see index.html). `seek(bar)` moves the
 * player when the chart is clicked.
 */
export function createTracksView(ui, { seek }) {
  let open = shownInAddress(OPEN_KEY) ?? localStorage.getItem(OPEN_KEY) === "1";
  let song = null;
  let tracks = null; // null while listening
  let bars = 0;
  let request = 0;
  let sounding = []; // per track: one byte per 16th note, 1 while a note sounds
  let labels = [];
  let shown = { n: 0, lit: false };
  const ctx = ui.canvas.getContext("2d");

  // ── Drawing ─────────────────────────────────────────────────

  function draw() {
    const width = ui.chart.clientWidth;
    const height = HEAD + (tracks?.length ?? 0) * ROW;
    const scale = window.devicePixelRatio || 1;
    ui.canvas.width = Math.round(width * scale);
    ui.canvas.height = Math.round(height * scale);
    ui.canvas.style.height = `${height}px`;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!tracks || !width) return;
    const steps = bars * 16;
    const x = (step) => (step / steps) * width;

    // Rows, and the sections across the top
    tracks.forEach((_, i) => {
      ctx.fillStyle = i % 2 ? "#1a1b22" : "#15161c";
      ctx.fillRect(0, HEAD + i * ROW, width, ROW);
    });
    const sections = song.info.length ? (song.info.sections ?? []) : [];
    ctx.font = "10px ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    sections.forEach((section, i) => {
      const left = x(section.start * 16);
      const right = x((sections[i + 1]?.start ?? bars) * 16);
      ctx.fillStyle = "#2f333e";
      ctx.fillRect(Math.round(left), 0, 1, height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, right - left - 4, HEAD);
      ctx.clip();
      ctx.fillStyle = "#8b8d96";
      ctx.fillText(section.name, left + 5, HEAD / 2);
      ctx.restore();
    });

    tracks.forEach((track, i) => {
      const top = HEAD + i * ROW;
      const [r, g, b] = COLOURS[track.kind];
      // A wash under every bar the track plays in: the shape of the arrangement
      ctx.fillStyle = `rgb(${r} ${g} ${b} / 0.13)`;
      const busy = new Uint8Array(bars);
      for (const note of track.notes) {
        const last = Math.min(bars - 1, Math.floor((note.start + Math.max(0, note.length - 0.01)) / 16));
        for (let bar = Math.floor(note.start / 16); bar <= last; bar++) busy[bar] = 1;
      }
      for (let bar = 0; bar < bars; bar++) {
        if (!busy[bar]) continue;
        let end = bar;
        while (end + 1 < bars && busy[end + 1]) end++;
        ctx.fillRect(x(bar * 16), top + 2, x((end + 1) * 16) - x(bar * 16), ROW - 4);
        bar = end;
      }
      // The notes themselves: higher notes sit higher in the row
      const pitches = track.notes.map((note) => note.midi).filter((midi) => midi !== null);
      const low = Math.min(...pitches);
      const span = Math.max(1, Math.max(...pitches) - low);
      for (const note of track.notes) {
        const left = x(note.start);
        const wide = Math.max(1, x(note.start + note.length) - left - 0.5);
        ctx.fillStyle = `rgb(${r} ${g} ${b} / ${0.35 + 0.65 * Math.min(1, note.velocity)})`;
        if (track.kind === "hits" || note.midi === null || pitches.length === 0) {
          ctx.fillRect(left, top + 4, wide, ROW - 8);
        } else {
          const y = top + ROW - 5 - ((note.midi - low) / span) * (ROW - 8);
          ctx.fillRect(left, y, wide, 2);
        }
      }
    });
  }

  function render() {
    labels = (tracks ?? []).map((track) => {
      const label = el("div", "track-name", readable(track.name));
      label.title = `${readable(track.name)}: ${track.notes.length} ${track.kind === "hits" ? "hits" : "notes"}`;
      return label;
    });
    ui.names.replaceChildren(...labels);
    // For each track, which 16th notes have something sounding
    sounding = (tracks ?? []).map((track) => {
      const on = new Uint8Array(bars * 16);
      for (const note of track.notes) {
        const end = Math.min(on.length, Math.max(Math.floor(note.start) + 1, Math.ceil(note.start + note.length)));
        on.fill(1, Math.max(0, Math.floor(note.start)), end);
      }
      return on;
    });
    ui.playhead.hidden = !tracks?.length;
    draw();
    show(shown.n, shown.lit);
  }

  const say = (text) => {
    ui.note.textContent = text;
  };

  // ── Keeping in step ─────────────────────────────────────────

  /** Shows 16th note `n` of the song. `lit` is false while it's stopped. */
  function show(n, lit) {
    shown = { n, lit };
    if (!open || !tracks?.length) return;
    const steps = bars * 16;
    const at = song.info.length ? Math.min(n, steps) : n % steps; // a loop goes round
    ui.playhead.style.left = `${(at / steps) * 100}%`;
    labels.forEach((label, i) => label.classList.toggle("on", lit && sounding[i][at] === 1));
  }

  // ── Loading ─────────────────────────────────────────────────

  async function load() {
    if (!open || !song) return;
    const mine = ++request;
    const wanted = () => mine === request && open;
    bars = song.info.length ?? LOOP_BARS;
    tracks = knownTracks(song, bars);
    render();
    if (tracks) return describe();
    say("Listening through the song…");
    try {
      const found = await tracksOf(song, bars, wanted);
      if (!wanted() || !found) return;
      tracks = found;
      render();
      describe();
    } catch (error) {
      if (!wanted()) return;
      console.error(`Couldn't work out the tracks of ${song.info.title}:`, error);
      say("Couldn't work out this song's tracks (the console says why).");
    }
  }

  function describe() {
    if (!tracks.length) return say("This song doesn't trigger any notes the track view can see.");
    const total = tracks.reduce((sum, track) => sum + track.notes.length, 0);
    say(
      `${tracks.length} tracks, ${total.toLocaleString()} notes` +
      (song.info.length ? "" : `: the first ${LOOP_BARS} bars of the loop`) +
      ". Orange tracks play pitches (higher notes sit higher), blue ones are drum hits. Click to jump there.",
    );
  }

  // ── Controls ────────────────────────────────────────────────

  // Opens or shuts the panel. It's remembered when it's your doing (see address.js)
  function setOpen(value, yours = true) {
    open = value;
    if (yours) localStorage.setItem(OPEN_KEY, open ? "1" : "0");
    toAddress(OPEN_KEY, open ? 1 : 0);
    ui.panel.hidden = !open;
    ui.toggle.setAttribute("aria-expanded", String(open));
    ui.toggle.textContent = open ? "Hide tracks" : "Show tracks";
    if (open) load();
    else request++; // stops a run-through that's under way
  }

  ui.toggle.addEventListener("click", () => setOpen(!open));
  ui.chart.addEventListener("click", (event) => {
    if (!tracks?.length || !song.info.length) return;
    const box = ui.chart.getBoundingClientRect();
    seek(Math.floor(((event.clientX - box.left) / box.width) * bars));
  });
  new ResizeObserver(() => open && draw()).observe(ui.chart);
  setOpen(open, false);

  return {
    show,
    toggle: () => setOpen(!open),
    /** Shows this song's tracks (again, after its file was saved). */
    setSong(next) {
      song = next;
      load();
    },
  };
}
