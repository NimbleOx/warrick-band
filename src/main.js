// The player: song list, transport, sections and display.
// The music lives in src/songs/; this file only plays it.
import * as Tone from "tone";
import { setAddress } from "./address.js";
import { createCodeView } from "./code/view.js";
import { createPlaylist } from "./playlist/view.js";
import { createTracksView } from "./tracks/view.js";
import * as initialLibrary from "./library.js";
import { sectionAt } from "./lib/music.js";
import { TAG_GROUPS, byTagOrder } from "./tags.js";
import { tracksOf } from "./tracks/record.js";
import { createVisuals } from "./visualizers.js";
import { keepAudioAwake, wakeAudio } from "./wake-audio.js";
import "./style.css";

const $ = (id) => document.getElementById(id);
const ui = {
  tags: $("tags"),
  list: $("song-list"),
  search: $("search"),
  count: $("song-count"),
  noMatch: $("no-match"),
  clearFilters: $("clear-filters"),
  player: $("player"),
  kicker: $("kicker"),
  prev: $("prev-song"),
  next: $("next-song"),
  stop: $("stop"),
  add: $("playlist-add"),
  upNext: $("up-next"),
  songTags: $("song-tags"),
  title: $("title"),
  description: $("description"),
  visualizer: $("visualizer"),
  visualizerPicker: $("visualizer-picker"),
  stage: $("stage"),
  visualWait: $("visual-wait"),
  sections: $("sections"),
  play: $("play"),
  time: $("time"),
  position: $("position"),
  tempo: $("tempo"),
  tempoValue: $("tempo-value"),
  volume: $("volume"),
  tracks: {
    panel: $("tracks"),
    toggle: $("tracks-toggle"),
    names: $("tracks-names"),
    chart: $("tracks-chart"),
    canvas: $("tracks-canvas"),
    playhead: $("tracks-playhead"),
    note: $("tracks-note"),
  },
  code: {
    panel: $("code"),
    toggle: $("code-toggle"),
    files: $("code-files"),
    jump: $("code-jump"),
    follow: $("code-follow"),
    source: $("code-source"),
    note: $("code-note"),
  },
  playlist: {
    heading: $("playlist-heading"),
    summary: $("playlist-summary"),
    actions: $("playlist-actions"),
    play: $("playlist-play"),
    shuffle: $("playlist-shuffle"),
    repeat: $("playlist-repeat"),
    clear: $("playlist-clear"),
    list: $("playlist-list"),
    empty: $("playlist-empty"),
  },
  steps: [...Array(16)].map((_, i) => {
    const el = document.createElement("span");
    if (i % 4 === 0) el.classList.add("beat");
    $("steps").append(el);
    return el;
  }),
};

let library = initialLibrary; // replaced when a song file is saved
let songs = library.songs;
let current = songs.find((s) => s.id === location.hash.slice(1)) ?? songs[0];
let bpm = current?.info.bpm; // the tempo: the song's own, until the slider moves it
let disposeSong = null;
let builtSong = null; // the song disposeSong belongs to
let loadingSong = null; // a song whose samples are loading
let playing = false; // a song is on: playing, about to start, or paused partway through
let paused = false; // held where it is: see pause()
// Every Play, Stop, seek and change of song adds one. An action that had to wait
// (for samples, or for a rebuild) gives up if another one came along meanwhile.
let turns = 0;
// The song list shows only songs with all of these tags that match the search.
// Both live in the URL (?tags=chill,jazzy&q=piano), so a filtered list can be bookmarked.
// (So do the visualizer and whether the tracks and the code are showing: see address.js.)
const params = new URLSearchParams(location.search);
let activeTags = new Set((params.get("tags") ?? params.get("tag") ?? "").split(",").filter(Boolean));
let query = params.get("q") ?? "";
let cueBar = 0; // where Play starts from, and where Stop returns to
let needsRebuild = false; // the song played to its end, so its automation sits at the end
let fadeEnd = null; // the bar a loop in the playlist fades out by, once the fade has begun
let nextTimer = null; // between two songs of the playlist: starts the next one
let shownStep = 0; // last 16th note shown on screen
let markedSong = null; // the song and section the visualizer last marked
let markedSection = null;
let audio = null; // created on the first click: browsers block sound until then
let audioReady = null; // setting it up, which two quick clicks share

const codeView = createCodeView(ui.code, {
  sourceOf: (song) => library.sourceOf(song),
  libSource: (name) => library.libSource(name),
});

const tracksView = createTracksView(ui.tracks, { seek: (bar) => seek(bar) });

const playlist = createPlaylist(ui.playlist, {
  songs: () => songs,
  current: () => current,
  isPlaying: () => isPlaying(),
  play: (song) => pickSong(song),
  meta: (song) => [song.info.style, song.info.length ? lengthOf(song) : `loop, ${clock(playlistSeconds(song))}`].filter(Boolean).join(" · "),
  seconds: (song) => playlistSeconds(song),
  changed: () => showPlaylist(),
});

const transport = () => Tone.getTransport();
// Not the transport's own state: that only turns to "started" when the start
// it was given arrives, 50 ms later (see startAt), and a second press in
// between would start it twice.
// Whether the song is going (which it isn't while it's paused)
const isPlaying = () => playing && !paused;

// ── Formatting ──────────────────────────────────────────────

const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const secondsFor = (sixteenths, bpm) => (sixteenths * 15) / bpm;

// ── Rendering ───────────────────────────────────────────────

const tagsOf = (song) => song.info.tags ?? [];
// The number in front of the file name (14-velvet-hour.js → 14), if it has one
const numberOf = (song) => song.path.match(/\/(\d+)-[^/]*$/)?.[1] ?? "";
const lengthOf = (song) => {
  const { bpm, length } = song.info;
  return length ? clock(secondsFor(length * 16, bpm)) : "loop";
};

// A loop has no end, so in the playlist it plays for about LOOP_SECONDS (in whole
// 4-bar phrases) and fades out over its last LOOP_FADE bars, and the next song starts.
const LOOP_SECONDS = 180;
const LOOP_FADE = 4;
const loopBars = (song) => Math.max(8, Math.round((LOOP_SECONDS * song.info.bpm) / 240 / 4) * 4);
const playlistSeconds = (song) => secondsFor((song.info.length ?? loopBars(song)) * 16, song.info.bpm);
const loopNote = () =>
  playlist.has(current)
    ? `Loops: in the playlist it plays for ${clock(playlistSeconds(current))}, then fades out`
    : "Loops until you stop it";

// ── Filtering ───────────────────────────────────────────────

// Lower case without accents, so "bandoneon" finds "bandoneón"
const fold = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const searchTextOf = (song) => {
  const { title, style = "", description = "" } = song.info;
  return fold([numberOf(song), title, style, description, ...tagsOf(song)].join(" "));
};

// Does a song have all these tags, and every word of the search somewhere in it?
function matches(song, tags, words) {
  const own = tagsOf(song);
  for (const tag of tags) if (!own.includes(tag)) return false;
  if (words.length === 0) return true;
  const text = searchTextOf(song);
  return words.every((word) => text.includes(word));
}

const searchWords = () => fold(query).split(/\s+/).filter(Boolean);
const shownSongs = () => songs.filter((song) => matches(song, activeTags, searchWords()));
const isFiltered = () => activeTags.size > 0 || searchWords().length > 0;

function saveFilters() {
  const url = new URL(location.href);
  url.searchParams.delete("tag"); // the old single-tag form
  if (activeTags.size) url.searchParams.set("tags", [...activeTags].sort(byTagOrder).join(","));
  else url.searchParams.delete("tags");
  if (query.trim()) url.searchParams.set("q", query.trim());
  else url.searchParams.delete("q");
  setAddress(url);
}

function setFilters({ tags = activeTags, search = query } = {}) {
  activeTags = new Set(tags);
  query = search;
  if (ui.search.value !== query) ui.search.value = query;
  saveFilters();
  renderLibrary();
  renderSongTags();
}

function toggleTag(tag) {
  const tags = new Set(activeTags);
  if (tags.has(tag)) tags.delete(tag);
  else tags.add(tag);
  setFilters({ tags });
}

// ── Song list ───────────────────────────────────────────────

// A tag button. In the filters it shows how many songs you'd see if you pressed it,
// and is greyed out when that's none.
function tagButton(tag, { count, onClick } = {}) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tag";
  button.setAttribute("aria-pressed", String(activeTags.has(tag)));
  button.append(tag);
  if (count !== undefined) {
    const number = document.createElement("span");
    number.className = "tag-count";
    number.textContent = count;
    button.append(number);
    button.disabled = count === 0 && !activeTags.has(tag);
  }
  button.addEventListener("click", onClick ?? (() => toggleTag(tag)));
  return button;
}

function renderTagFilters() {
  const used = new Set(songs.flatMap(tagsOf));
  // A tag no song has (any more): drop it, from the address too
  const unknown = [...activeTags].filter((tag) => !used.has(tag));
  if (unknown.length) {
    for (const tag of unknown) activeTags.delete(tag);
    saveFilters();
  }
  const listed = new Set(TAG_GROUPS.flatMap((group) => group.tags));
  const other = [...used].filter((tag) => !listed.has(tag)).sort();
  const groups = [...TAG_GROUPS, { name: "other", tags: other }]
    .map(({ name, tags }) => ({ name, tags: tags.filter((tag) => used.has(tag)) }))
    .filter((group) => group.tags.length > 0);

  // How many songs each tag would show, together with the tags already pressed and the search
  const words = searchWords();
  const countWith = (tag) =>
    songs.filter((song) => matches(song, new Set([...activeTags, tag]), words)).length;

  ui.tags.hidden = used.size === 0;
  ui.tags.replaceChildren(
    ...groups.map(({ name, tags }) => {
      const row = document.createElement("div");
      row.className = "tag-group";
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", name);
      const label = document.createElement("span");
      label.className = "tag-group-name";
      label.textContent = name;
      row.append(label, ...tags.map((tag) => tagButton(tag, { count: countWith(tag) })));
      return row;
    }),
  );
}

function songCard(song) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "song" + (song.id === current?.id ? " active" : "");
  if (song.id === current?.id) button.setAttribute("aria-current", "true");
  const number = document.createElement("span");
  number.className = "song-number";
  number.textContent = numberOf(song);
  const title = document.createElement("span");
  title.className = "song-title";
  title.textContent = song.info.title;
  const eq = document.createElement("span");
  eq.className = "eq";
  eq.setAttribute("aria-hidden", "true");
  eq.append(...[0, 1, 2].map(() => document.createElement("i")));
  const meta = document.createElement("span");
  meta.className = "song-meta";
  meta.textContent = [song.info.style, lengthOf(song)].filter(Boolean).join(" · ");
  button.title = `${song.info.title}: ${[song.info.style, `${song.info.bpm} bpm`, lengthOf(song), ...tagsOf(song)].filter(Boolean).join(" · ")}`;
  button.append(number, title, eq, meta);
  button.addEventListener("click", () => pickSong(song));
  // + adds it to the playlist (a tick once it's in), and takes it out again
  const add = document.createElement("button");
  add.type = "button";
  add.className = "song-add add";
  add.dataset.id = song.id;
  add.setAttribute("aria-label", `${song.info.title} in the playlist`);
  add.innerHTML = ui.add.innerHTML; // the same + and tick as the player's button
  markAdded(add, playlist.has(song));
  add.addEventListener("click", () => playlist.toggle(song));
  const li = document.createElement("li");
  li.className = "song-item";
  li.append(button, add);
  return li;
}

function markAdded(button, added, shortcut = "") {
  button.setAttribute("aria-pressed", String(added));
  button.title = (added ? "Take it out of the playlist" : "Add to the playlist") + shortcut;
}

function renderLibrary() {
  renderTagFilters();
  const shown = shownSongs();
  ui.list.replaceChildren(...shown.map(songCard));
  ui.noMatch.hidden = shown.length > 0;
  showPlaylist(); // the count line, which offers to add these songs to the playlist
}

// How many songs are listed, and links to clear the filters and to add the
// songs listed to the playlist
function renderCount() {
  const shown = shownSongs();
  const link = (text, onClick) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "link";
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
  };
  ui.count.replaceChildren(isFiltered() ? `${shown.length} of ${songs.length}` : `${songs.length}`);
  if (isFiltered()) ui.count.append(" · ", link("clear", () => setFilters({ tags: [], search: "" })));
  const missing = shown.filter((song) => !playlist.has(song));
  if (missing.length && shown.length > 1) {
    const text = missing.length === shown.length ? `add ${isFiltered() ? "these" : "all"} to the playlist` : `add the other ${missing.length} to the playlist`;
    ui.count.append(" · ", link(text, () => {
      playlist.add(missing);
      ui.playlist.heading.focus({ preventScroll: true }); // the link has gone
    }));
  }
}

// Everything that shows what's in the playlist: the panel, the + buttons, the
// count line's offer, and in the player what comes next
function showPlaylist() {
  playlist.render();
  for (const button of ui.list.querySelectorAll(".song-add")) {
    markAdded(button, playlist.has(songs.find((song) => song.id === button.dataset.id)));
  }
  renderCount();
  if (!current) return;
  const listed = playlist.has(current);
  markAdded(ui.add, listed, " (A)");
  const next = playlist.step(current, 1);
  ui.upNext.hidden = !listed;
  ui.upNext.textContent = !listed ? "" : next ? `Next: ${next.info.title}` : "Last in the playlist";
  const where = listed ? " in the playlist" : "";
  ui.prev.setAttribute("aria-label", `Previous song${where}`);
  ui.prev.title = `Previous song${where} (Shift ←)`;
  ui.next.setAttribute("aria-label", `Next song${where}`);
  ui.next.title = `Next song${where} (Shift →)`;
  if (!current.info.length) ui.sections.textContent = loopNote();
}

// Clicking a song in the list plays it. If the player has scrolled out of sight,
// bring it back so you can see what's playing.
function pickSong(song) {
  selectSong(song.id, { autoplay: true });
  if (ui.player.querySelector(".transport").getBoundingClientRect().bottom < 0) {
    ui.player.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// Previous or next song in the playlist, if the song playing is in it; if not, in
// the list as it's filtered (all songs if nothing matches). Keeps playing if it was
// playing.
function stepSong(direction) {
  if (playlist.has(current)) {
    const target = playlist.step(current, direction, { wrap: true });
    if (target && target.id !== current.id) selectSong(target.id, { autoplay: isPlaying() });
    return;
  }
  const list = shownSongs().length ? shownSongs() : songs;
  const i = list.findIndex((song) => song.id === current.id);
  const target = i === -1
    ? list[direction > 0 ? 0 : list.length - 1]
    : list[(i + direction + list.length) % list.length];
  if (target && target.id !== current.id) selectSong(target.id, { autoplay: isPlaying() });
}

function renderSong() {
  const { info } = current;
  document.title = `${info.title} · warrick.band`;
  ui.kicker.textContent = [numberOf(current) && `No. ${numberOf(current)}`, info.style].filter(Boolean).join(" · ");
  ui.title.textContent = info.title;
  ui.description.textContent = info.description ?? "";
  renderSongTags();
  showTempo(bpm);

  ui.sections.replaceChildren();
  ui.sections.classList.toggle("loop", !info.length);
  if (info.length) {
    const sections = info.sections ?? [{ name: "", start: 0 }];
    // Each box sits at its exact share of the song, so the playhead crosses into
    // a section at the moment it starts. The gap comes off the end of each box.
    const percent = (bar) => (bar / info.length) * 100;
    sections.forEach((section, i) => {
      const end = sections[i + 1]?.start ?? info.length;
      const button = document.createElement("button");
      button.type = "button";
      button.style.left = `${percent(section.start)}%`;
      button.style.width = i === sections.length - 1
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
  } else {
    ui.sections.textContent = loopNote();
  }
  codeView.setSong(current);
  tracksView.setSong(current);
  visuals.setSong(current);
  showPosition(cueBar * 16, { lit: false });
}

// The current song's tags, under its description. Clicking one shows the songs
// with that tag (and only that tag) in the list below.
function renderSongTags() {
  ui.songTags.replaceChildren(
    ...[...tagsOf(current)].sort(byTagOrder).map((tag) =>
      tagButton(tag, {
        onClick: () => {
          const only = activeTags.size === 1 && activeTags.has(tag);
          setFilters({ tags: only ? [] : [tag], search: "" });
          if (!only) ui.list.closest(".library").scrollIntoView({ behavior: "smooth", block: "start" });
        },
      }),
    ),
  );
}

function showTempo(bpm) {
  ui.tempo.value = bpm;
  ui.tempoValue.textContent = Math.round(bpm);
}

function showPosition(n, { lit = true } = {}) {
  shownStep = n;
  const { info } = current;
  const bar = Math.floor(n / 16);
  ui.steps.forEach((el, i) => el.classList.toggle("on", lit && i === n % 16));

  const section = info.sections ? `${sectionAt(info, bar).name} · ` : "";
  ui.position.textContent = `${section}bar ${bar + 1}${info.length ? ` of ${info.length}` : ""}`;
  if (lit) markSection(bar);
  codeView.show(n, lit);
  tracksView.show(n, lit);
  ui.time.textContent = info.length
    ? `${clock(secondsFor(n, bpm))} / ${clock(secondsFor(info.length * 16, bpm))}`
    : clock(secondsFor(n, bpm));

  if (info.length) {
    const active = info.sections ? sectionAt(info, bar).index : 0;
    [...ui.sections.querySelectorAll("button")].forEach((el, i) =>
      el.classList.toggle("active", i === active),
    );
    ui.sections.querySelector(".playhead").style.left = `${Math.min(100, (n / (info.length * 16)) * 100)}%`;
  }
}

// ── Audio ───────────────────────────────────────────────────

// Sets the sound up, once. Two quick clicks share the same setup, so the step
// callback and the master chain are never added twice. The sound itself is
// started every time, not just the first: a phone may have stopped it since
// (see wake-audio.js).
function ensureAudio() {
  const awake = wakeAudio();
  awake.catch(() => {});
  audioReady ??= awake.then(setUpAudio, (error) => {
    audioReady = null; // so the next click tries again
    throw error;
  });
  return audioReady;
}

function setUpAudio() {
  // Master chain: a fader (for quick fades when stopping or jumping) and a
  // limiter so loud songs don't clip. (Tone.Limiter lets go after only 10 ms,
  // which lets bass peaks straight through, so this is a compressor set up as
  // a proper limiter instead.)
  const fader = new Tone.Gain(1);
  const limiter = new Tone.Compressor({ threshold: -2, ratio: 20, knee: 0, attack: 0.002, release: 0.15 });
  // Last, a gain of its own for Pause: the fader may be partway through a
  // playlist loop's long fade-out, which a pause has to leave as it is.
  const hold = new Tone.Gain(1);
  Tone.getDestination().chain(fader, limiter, hold);
  Tone.getDestination().volume.value = volumeDb();
  // What the visualizers listen to: the spectrum, and the waveform itself.
  // They listen before `hold`, so a paused picture keeps its levels.
  const fft = new Tone.FFT({ size: 4096, smoothing: 0.8 });
  const wave = new Tone.Waveform(4096);
  limiter.fan(fft, wave);

  transport().scheduleRepeat(onStep, "16n");
  audio = { fader, hold, fft, wave };
  keepAudioAwake(isPlaying);
  setTransport(); // at the slider's tempo, if it was moved before the first Play
}

// The current song's own tempo and swing. The slider can change the tempo after.
function applySettings() {
  bpm = current.info.bpm;
  showTempo(bpm);
  if (audio) setTransport();
}

function setTransport() {
  transport().bpm.value = bpm;
  transport().swing = current.info.swing ?? 0;
  transport().swingSubdivision = "16n";
}

// A song with recorded instruments exports load(). The first time, that downloads
// its samples (the Play button says so if it takes a moment); after that it's instant.
async function loadSamples(song) {
  loadingSong = song;
  const slow = setTimeout(() => {
    if (song === current) ui.play.textContent = "Loading…";
  }, 100);
  try {
    await song.load();
    return true;
  } catch (error) {
    console.error(`Couldn't load the samples for ${song.info.title}:`, error);
    return false;
  } finally {
    clearTimeout(slow);
    if (loadingSong === song) loadingSong = null;
    if (song === current) showPlaying(); // put the label back
  }
}

async function buildSong() {
  const song = current;
  const loaded = !song.load || (await loadSamples(song));
  if (song !== current) return; // another song was picked while this one loaded: leave its copy alone
  // Nothing counts as built until the new copy is, so if it can't be, Play tries again
  const dispose = disposeSong;
  disposeSong = builtSong = null;
  try {
    dispose?.();
    if (!loaded) return;
    disposeSong = song.createSong();
    builtSong = song;
    needsRebuild = false;
  } catch (error) {
    console.error(`Couldn't build ${song.info.title}:`, error);
  }
}

// Fade out, throw away everything that is still ringing, and build a fresh copy.
// The fade starts on the audio clock as it is now (Tone.immediate(): Tone.now()
// runs 0.1 s ahead), and the old song is only thrown away once the fade has
// finished, so it's never cut off while it can still be heard. If another
// rebuild starts before this one is done, that one brings the sound back up.
const FADE = 0.03;
let rebuilding = null; // the latest rebuild, until it's done
function rebuild() {
  const gain = audio.fader.gain;
  gain.rampTo(0, FADE, Tone.immediate());
  const done = new Promise((resolve) =>
    setTimeout(
      () =>
        buildSong().finally(() => {
          if (rebuilding === done) {
            rebuilding = null;
            gain.cancelScheduledValues(Tone.now());
            gain.setValueAtTime(1, Tone.now()); // back up before the new song's first note
          }
          resolve();
        }),
      FADE * 1000 + 30,
    ),
  );
  rebuilding = done;
  return done;
}

// Runs on every 16th note while playing. It runs on the audio clock, a moment
// before the note is heard, and keeps running in a background tab.
function onStep(time) {
  // Stopped, or the end came, earlier in this turn of the clock
  if (!playing || nextTimer !== null) return;
  const n = Math.floor(transport().getTicksAtTime(time) / (transport().PPQ / 4) + 0.01);
  const end = endAt(n, time);
  if (end && n >= end * 16) finish(time);
  else draw(() => showPosition(n), time);
}

// The bar the song ends at, if it ends: its length. A loop in the playlist fades
// out once it's played for long enough (see loopBars), and ends when the fade
// does. If it was put in the playlist later than that, the fade starts at once.
function endAt(n, time) {
  if (current.info.length) return current.info.length;
  if (fadeEnd === null && playlist.has(current) && n >= (loopBars(current) - LOOP_FADE) * 16) {
    fadeEnd = Math.floor(n / 16) + LOOP_FADE;
    // From here on the next rebuild (a Stop, seek or the next song) puts the level back
    audio.fader.gain.exponentialRampTo(0.001, secondsFor(fadeEnd * 16 - n, bpm), time);
  }
  return fadeEnd;
}

// Shows something on screen at `time`, when it's heard, unless something has
// been pressed by then. A background tab doesn't draw, and what it was given to
// draw would only be thrown away when it's shown again, so it's given nothing:
// it catches up when it's shown (see "visibilitychange" below).
function draw(show, time) {
  if (document.hidden) return;
  const turn = turns;
  Tone.getDraw().schedule(() => turn === turns && show(), time);
}

// ── Transport ───────────────────────────────────────────────

// Start playing from the beginning of a bar. Tone sometimes skips an event that
// falls exactly on the start position (floating-point rounding: at 174 bpm it
// happens at bar 28, for example), which would lose a section's downbeat. Starting
// one tick early (about 3 ms) means the bar's first 16th always plays.
function startAt(bar) {
  markedSection = null; // mark the section we start in, even if it's the same one
  cancelNext();
  fadeEnd = null;
  const ticks = bar * transport().PPQ * 4;
  transport().start("+0.05", ticks > 0 ? `${ticks - 1}i` : 0);
  playing = true;
  showPlaying();
}

// The Play button's label, whether there's anything to stop, and the little
// equalizer on the playing song's card
function showPlaying() {
  ui.play.textContent = isPlaying() ? "Pause" : "Play";
  ui.stop.disabled = !playing;
  document.body.classList.toggle("playing", isPlaying());
}

// Holds the song where it is. After a fade too short to hear (so the cut doesn't
// click) the audio clock itself is stopped: every note, echo and filter sweep
// waits where it was, and so do the transport and whatever is drawn from it.
// Play carries on from there; anything else (Stop, a seek, another song) ends it.
let suspending = null; // the timer that stops the clock, until it has
function pause() {
  if (!isPlaying()) return;
  if (nextTimer !== null) return stop(); // between two songs: only the last notes are left
  paused = true;
  showPlaying();
  audio.hold.gain.rampTo(0, FADE, Tone.immediate());
  suspending = setTimeout(() => Tone.getContext().rawContext.suspend(), FADE * 1000 + 30);
}

// Sets the clock going again after a pause. While it's stopped, "now" stands
// still, so what's scheduled here happens as it starts.
function wake() {
  paused = false;
  clearTimeout(suspending);
  wakeAudio().catch(() => {});
}

function resume() {
  wake();
  audio.hold.gain.rampTo(1, FADE, Tone.immediate());
  showPlaying();
}

// For whatever stops the song while it's paused. The sound stays held down until
// the rebuild that follows has faded the old copy out, so none of it is heard.
function endPause() {
  if (!paused) return;
  wake();
  const gain = audio.hold.gain;
  const now = Tone.immediate();
  gain.cancelScheduledValues(now + FADE);
  gain.setValueAtTime(1, now + FADE);
}

async function play() {
  if (paused) return resume();
  if (loadingSong?.id === current.id) return; // its samples are loading (the button says so)
  const turn = ++turns;
  await ensureAudio();
  await rebuilding; // a Stop or a change of song that is still rebuilding goes first
  if (turn !== turns || playing) return; // something else was pressed meanwhile
  // After a song has played to its end, its fades and filters sit where the end left
  // them (some songs fade to near silence), so start again from a fresh copy.
  // The same if its samples didn't load last time, or it isn't built yet.
  if (needsRebuild || builtSong?.id !== current.id) await (builtSong ? rebuild() : buildSong());
  if (turn !== turns) return;
  if (builtSong?.id !== current.id) return; // it couldn't be built (the console says why)
  startAt(cueBar);
}

async function stop() {
  if (!playing) return;
  turns++;
  cancelNext();
  endPause();
  transport().stop();
  playing = false;
  showPlaying();
  showPosition(cueBar * 16, { lit: false });
  await rebuild();
}

// The song reached its end: stop, on the audio clock (so a song in a background
// tab ends too), and let the last notes ring out. It stops at now(), where the
// clock has worked up to, rather than at `time`: inside that stretch Tone
// would count the rest of it from tick 0 again, replaying the song's first
// tick. Nothing is played past the end, so the extra moment is silent.
//
// In the playlist, the next song follows once the last notes have rung out
// (GAP seconds after the end): it's picked as if by hand. Until then the player
// still counts as playing, so Stop, a seek or picking a song calls it off.
const GAP = 2;
function finish(time) {
  transport().stop();
  needsRebuild = true; // but not now: let the last notes ring out
  cueBar = 0;
  const ended = () => {
    playing = false;
    showPlaying();
    showPosition(0, { lit: false });
  };
  if (!playlist.step(current, 1)) {
    playing = false;
    draw(ended, time);
    return;
  }
  const turn = turns;
  const wait = Math.max(0, time - Tone.immediate()) + GAP;
  nextTimer = setTimeout(() => {
    nextTimer = null;
    if (turn !== turns) return; // something was pressed meanwhile
    const next = playlist.step(current, 1); // the playlist may have changed meanwhile
    if (next) selectSong(next.id, { autoplay: true });
    else ended();
  }, wait * 1000);
}

function cancelNext() {
  clearTimeout(nextTimer);
  nextTimer = null;
}

async function seek(bar) {
  const { length } = current.info;
  cueBar = Math.max(0, Math.min(bar, (length ?? Infinity) - 1));
  if (paused) return stop(); // Play starts from the new place
  if (playing) {
    const turn = ++turns;
    transport().stop();
    await rebuild();
    if (turn !== turns) return; // Stop, another seek or another song came first
    if (builtSong?.id === current.id) return startAt(cueBar);
    playing = false; // it couldn't be rebuilt (the console says why)
    showPlaying();
  }
  showPosition(cueBar * 16, { lit: false });
}

function jumpSection(direction) {
  const { info } = current;
  if (!info.sections) return;
  const { index } = sectionAt(info, Math.floor(shownStep / 16));
  const target = info.sections[index + direction];
  if (target) seek(target.start);
}

async function selectSong(id, { autoplay = false } = {}) {
  const turn = ++turns;
  cancelNext();
  endPause();
  if (playing) transport().stop();
  playing = false;
  current = songs.find((s) => s.id === id) ?? songs[0];
  cueBar = 0;
  history.replaceState(null, "", `#${current.id}`);
  applySettings(); // first: the time readout is worked out at this song's tempo
  renderLibrary();
  renderSong();
  showPlaying();
  if (audio) {
    await rebuild();
    if (turn !== turns) return; // another song, Play or Stop came first
  }
  if (autoplay) await play();
}

// ── Visualizer ──────────────────────────────────────────────

// Where the song is as it's heard, in 16th notes and fractions of one: the
// band on stage plays to this. The transport's own position runs ahead of the
// ear (it's where notes are being scheduled), and the sound takes a moment more
// to leave the speakers.
const stepNow = { step: 0, sps: 0.125, playing: false };
function heardStep() {
  stepNow.sps = 15 / bpm;
  // Between two songs of the playlist the last notes are ringing out: nobody's playing
  const on = playing && nextTimer === null && audio !== null;
  stepNow.playing = on && !paused; // paused, they hold still where the song stopped
  if (!on) {
    stepNow.step = cueBar * 16;
    return stepNow;
  }
  const late = Math.min(0.2, Tone.getContext().rawContext.outputLatency || 0);
  const ticks = transport().getTicksAtTime(Tone.immediate() - late);
  // For a moment after Play the transport hasn't started: wait at the bar it starts from
  stepNow.step = Math.max(cueBar * 16, ticks / (transport().PPQ / 4));
  return stepNow;
}

const visuals = createVisuals(ui.visualizer, {
  analysers: () => audio,
  isPlaying,
  band: {
    canvas: ui.stage,
    wait: ui.visualWait,
    tracks: tracksOf,
    where: heardStep,
  },
});

function showVisualizer() {
  for (const button of ui.visualizerPicker.children) {
    button.setAttribute("aria-pressed", String(button.dataset.id === visuals.mode));
  }
}

function pickVisualizer(id) {
  visuals.set(id);
  showVisualizer();
  markedSong = markedSection = null; // so the waterfall labels where we are now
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

// The waterfall labels each section as it starts, and the song when it changes.
function markSection(bar) {
  const { info } = current;
  const section = info.sections ? sectionAt(info, bar) : null;
  const index = section?.index ?? 0;
  if (markedSong === current.id && markedSection === index) return;
  const label =
    markedSong === current.id
      ? (section?.name ?? info.title)
      : [info.title, section?.name].filter(Boolean).join(" · ");
  markedSong = current.id;
  markedSection = index;
  visuals.mark(label);
}

// ── Controls ────────────────────────────────────────────────

const volumeDb = () => Tone.gainToDb((Number(ui.volume.value) / 100) ** 2);

ui.play.addEventListener("click", () => (isPlaying() ? pause() : play()));
ui.stop.addEventListener("click", () => stop());

// Before the first Play there's no transport yet: the tempo waits in `bpm`
ui.tempo.addEventListener("input", () => {
  bpm = Number(ui.tempo.value);
  ui.tempoValue.textContent = bpm;
  if (audio) transport().bpm.rampTo(bpm, 0.1);
  if (!playing) showPosition(cueBar * 16, { lit: false });
});

ui.volume.addEventListener("input", () => {
  if (audio) Tone.getDestination().volume.rampTo(volumeDb(), 0.05);
});

ui.prev.addEventListener("click", () => stepSong(-1));
ui.next.addEventListener("click", () => stepSong(1));
ui.add.addEventListener("click", () => current && playlist.toggle(current));

ui.search.value = query;
ui.search.addEventListener("input", () => setFilters({ search: ui.search.value }));
ui.search.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (ui.search.value) setFilters({ search: "" });
    else ui.search.blur();
  } else if (e.key === "Enter") {
    // Enter plays the first match
    const [first] = shownSongs();
    if (first) {
      ui.search.blur();
      pickSong(first);
    }
  }
});
ui.clearFilters.addEventListener("click", () => setFilters({ tags: [], search: "" }));

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; // leave the browser's shortcuts alone
  if (e.target.matches("input[type=search], input[type=text], textarea, select")) return; // typing
  const onSlider = e.target.matches("input[type=range]");
  if (e.code === "Space") {
    // On a tick box (the code view's Follow) or the tips' summary, Space is theirs
    if (e.target.matches("input[type=checkbox], summary")) return;
    // preventDefault also stops a focused button from being "clicked" by the space bar
    e.preventDefault();
    isPlaying() ? pause() : play();
  } else if (e.key === "s" || e.key === "S") {
    stop();
  } else if (e.key === "/") {
    e.preventDefault();
    ui.search.focus();
    ui.search.select();
  } else if (e.key === "v" || e.key === "V") {
    const i = visuals.list.findIndex((v) => v.id === visuals.mode);
    pickVisualizer(visuals.list[(i + (e.shiftKey ? -1 : 1) + visuals.list.length) % visuals.list.length].id);
  } else if (e.key === "t" || e.key === "T") {
    tracksView.toggle();
  } else if (e.key === "c" || e.key === "C") {
    codeView.toggle();
  } else if ((e.key === "a" || e.key === "A") && current) {
    playlist.toggle(current);
  } else if (e.code === "ArrowRight" && !onSlider) {
    e.shiftKey ? stepSong(1) : jumpSection(1);
  } else if (e.code === "ArrowLeft" && !onSlider) {
    e.shiftKey ? stepSong(-1) : jumpSection(-1);
  }
});

// A song's address typed in, or a link to one, picks it (and keeps playing if
// a song was playing). An address that's no song's is put back to this one's.
window.addEventListener("hashchange", () => {
  if (!current) return;
  const song = songs.find((s) => s.id === location.hash.slice(1));
  if (!song) history.replaceState(null, "", `#${current.id}`);
  else if (song.id !== current.id) selectSong(song.id, { autoplay: isPlaying() });
});

// A background tab draws nothing (see draw()), so bring the screen up to date
// when it's shown again: the song may have ended meanwhile.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !current) return;
  if (loadingSong?.id !== current.id) showPlaying(); // leave "Loading…" alone
  if (!playing) showPosition(cueBar * 16, { lit: false });
});

// ── Start ───────────────────────────────────────────────────

if (current) {
  // An address that's no song's shows the first song: say so in the address too
  if (location.hash && location.hash !== `#${current.id}`) history.replaceState(null, "", `#${current.id}`);
  renderLibrary();
  renderSong();
} else {
  ui.title.textContent = "No songs yet";
  ui.description.textContent = "Add a file to src/songs/ to get started.";
}

// Save a song file and the new version takes over without stopping playback.
if (import.meta.hot) {
  import.meta.hot.accept("./library.js", (mod) => {
    if (!mod) return;
    const previous = current;
    library = mod;
    songs = mod.songs;
    const updated = songs.find((s) => s.id === previous?.id);
    if (!updated) {
      if (songs.length) selectSong(songs[0].id);
      return;
    }
    current = updated;
    renderLibrary();
    if (updated.module === previous.module) return; // a different song changed
    if (updated.info.bpm !== previous.info.bpm || updated.info.swing !== previous.info.swing) applySettings();
    renderSong();
    if (!audio) return;
    rebuild();
  });
}
