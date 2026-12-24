// The code view: the playing song's source file, with the music running through it.
//
//   · the section being played is marked in info.sections
//   · every pattern (a string with one step per 16th note) gets a marker on the
//     current step
//   · in a song played from a score (src/lib/arranged-song.js) the view knows
//     which chord, groove and melody lines are sounding, so only those light up
//
// Reading the source is in read.js; this file draws it and keeps it in step.
import { shownInAddress, toAddress } from "../address.js";
import { sectionAt } from "../lib/music.js";
import { cellsOf, importsOf, outlineOf, patternOf, scorePosition, scoreStrings, tokenize } from "./read.js";

const OPEN_KEY = "code"; // in localStorage, and ?code=1 in the address
const FOLLOW_KEY = "code-follow";

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/**
 * `ui` holds the panel's elements (see index.html). `sourceOf(song)` and
 * `libSource(name)` return promises of a file's text.
 */
export function createCodeView(ui, { sourceOf, libSource }) {
  let open = shownInAddress(OPEN_KEY) ?? localStorage.getItem(OPEN_KEY) === "1";
  let follow = localStorage.getItem(FOLLOW_KEY) !== "0";
  let song = null;
  let file = null; // null = the song's own file, or the name of a file in src/lib/
  let request = 0; // so a slow download can't overwrite a newer one
  let lines = []; // the line elements, in order
  let patterns = []; // { el, line, cells?, steps?, paths? }: what show() lights up
  let sectionLines = []; // the line each of info.sections is written on
  let exact = false; // a score-driven song: the view knows what's sounding
  let shown = { n: 0, lit: false };
  let nowLine = null;
  let followed = null;

  // ── Drawing a file ──────────────────────────────────────────

  function draw(source, live) {
    const tokens = tokenize(source);
    if (live) locate(tokens);
    lines = [];
    patterns = [];
    sectionLines = [];
    let line = el("div", "line");
    const newLine = () => {
      lines.push(line);
      line = el("div", "line");
    };
    // Text that may run over several lines (comments, templates, blank lines)
    const write = (text, className) => {
      text.split("\n").forEach((part, i) => {
        if (i > 0) newLine();
        if (part) line.append(className ? el("span", className, part) : part);
      });
    };
    for (const token of tokens) {
      const pattern = live && token.type === "string" && !token.value.includes("\n") && (token.paths || !exact || !token.inScore)
        ? patternOf(token.value) : null;
      if (pattern || token.paths) {
        const string = el("span", "string");
        const entry = { el: string, line, paths: token.paths };
        if (pattern) {
          entry.steps = pattern.steps;
          entry.cells = [];
          string.classList.add("pattern");
          string.append(token.quote);
          for (const piece of cellsOf(token.value, pattern.kind)) {
            if (piece.step === undefined) string.append(piece.text);
            else {
              const cell = el("span", piece.text === "." || piece.text === "-" ? "cell rest" : "cell", piece.text);
              entry.cells.push(cell);
              string.append(cell);
            }
          }
          string.append(token.quote);
        } else string.textContent = token.text;
        patterns.push(entry);
        line.append(string);
      } else write(token.text, token.type === "space" || token.type === "punct" ? null : token.type);
      if (token.section !== undefined) sectionLines[token.section] = line;
    }
    newLine();
    ui.source.replaceChildren(...lines);
    ui.source.classList.toggle("exact", live && exact);
    ui.source.scrollTop = 0;
    nowLine = followed = null;
  }

  // Finds the strings that say where the song is: the section names in info,
  // and (for a score-driven song) each string of the score, marked with its
  // path. Both are matched in the order they're written.
  function locate(tokens) {
    const sections = song.info.sections ?? [];
    let next = 0;
    tokens.forEach((token, i) => {
      if (token.type !== "string" || next >= sections.length || token.value !== sections[next].name) return;
      const before = tokens.slice(Math.max(0, i - 4), i).filter((t) => t.type !== "space").slice(-2);
      if (before[0]?.text === "name" && before[1]?.text === ":") token.section = next++;
    });

    exact = false;
    if (!song.score) return;
    const start = tokens.findIndex((t, i) => t.text === "score" && tokens.slice(Math.max(0, i - 2), i).some((b) => b.text === "const"));
    if (start === -1) return;
    // The score's strings come in the order they're written, so each is the next
    // string in the file. One that isn't was written earlier and used by name
    // (const rest = ". . . ."), perhaps in several places: it gets all their paths.
    const strings = tokens.map((token, i) => ({ token, i })).filter(({ token }) => token.type === "string");
    let from = strings.findIndex(({ i }) => i > start);
    const found = new Map(); // token → its paths
    for (const { value, path } of scoreStrings(song.score)) {
      const ahead = strings.slice(from, from + 3).findIndex(({ token }) => token.value === value);
      const token = ahead !== -1
        ? strings[from + ahead].token
        : strings.find(({ token, i }) => token.value === value && (i < start || found.has(token)))?.token;
      if (!token) return; // the score is built some other way: treat it like any song
      if (ahead !== -1) from += ahead + 1;
      found.set(token, [...(found.get(token) ?? []), path]);
    }
    exact = true;
    for (const [token, paths] of found) {
      token.inScore = true;
      const played = paths.filter(([kind]) => ["harmony", "grooves", "melodies", "answers"].includes(kind));
      if (played.length) token.paths = played;
    }
  }

  // ── Keeping in step ─────────────────────────────────────────

  /** Shows 16th note `n` of the song. `lit` is false while it's stopped. */
  function show(n, lit) {
    shown = { n, lit };
    if (!open || file !== null || !lines.length) return;
    const bar = Math.floor(n / 16);
    const step = n % 16;
    const section = sectionAt(song.info, bar);
    const line = sectionLines[section.index] ?? null;
    if (line !== nowLine) {
      nowLine?.classList.remove("now");
      line?.classList.add("now");
      nowLine = line;
    }
    // What Follow keeps in sight: the melody if there is one. (Only in score-driven
    // songs: elsewhere the patterns all run at once, so there is nowhere to go.)
    let target = null;
    for (const pattern of patterns) {
      let position = lit && !pattern.paths ? { step: n } : null;
      let melody = false;
      for (const path of lit ? (pattern.paths ?? []) : []) {
        if ((position = scorePosition(song.score, path, section, step))) {
          melody = path[0] === "melodies";
          break;
        }
      }
      const live = Boolean(position && pattern.paths);
      if (live !== (pattern.live ?? false)) pattern.el.classList.toggle("live", (pattern.live = live));
      const cell = position && pattern.cells ? (pattern.cells[position.step % pattern.steps] ?? null) : null;
      if (cell !== (pattern.on ?? null)) {
        pattern.on?.classList.remove("on");
        cell?.classList.add("on");
        pattern.on = cell;
      }
      if (live && (!target || (melody && !target.melody))) target = { line: pattern.line, melody };
    }
    if (lit && follow && exact) keepInSight(target?.line ?? line);
  }

  // Scrolls the code (never the page) when what's playing moves to another line.
  function keepInSight(line) {
    if (!line || line === followed) return;
    followed = line;
    const top = line.offsetTop - ui.source.clientHeight / 3;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    ui.source.scrollTo({ top, behavior: calm ? "auto" : "smooth" });
  }

  function jumpTo(lineNumber) {
    const line = lines[lineNumber];
    if (line) ui.source.scrollTo({ top: line.offsetTop - 12 });
  }

  // ── Loading ─────────────────────────────────────────────────

  const fileName = (path) => path.replace(/^.*\//, "");

  async function load() {
    if (!open || !song) return;
    const mine = ++request;
    let source;
    try {
      source = await (file === null ? sourceOf(song) : libSource(file));
    } catch (error) {
      console.error("Couldn't load the code:", error);
      source = "// Couldn't load this file.";
    }
    if (mine !== request) return;
    // The files tab row: the song, then what it imports from src/lib/
    const songSource = file === null ? source : await sourceOf(song).catch(() => "");
    if (mine !== request) return;
    const tabs = [null, ...new Set(importsOf(songSource))].map((name) => {
      const tab = el("button", null, name === null ? `songs/${fileName(song.path)}` : `lib/${name}`);
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(name === file));
      tab.addEventListener("click", () => {
        file = name;
        load();
      });
      return tab;
    });
    ui.files.replaceChildren(...tabs);

    draw(source, file === null);
    const first = el("option", null, "Jump to…");
    first.value = "";
    ui.jump.replaceChildren(first, ...outlineOf(source).map(({ name, line, exported }) => {
      const option = el("option", null, exported ? name : `  ${name}`);
      option.value = line;
      return option;
    }));
    ui.follow.parentElement.hidden = !(file === null && exact);
    ui.note.textContent = file !== null
      ? "A shared file this song plays through."
      : exact
        ? "Lit lines are sounding now: the section, its chord, groove and melody. The marker is the current 16th note."
        : patterns.length
          ? "The marker runs through every pattern on the current 16th note, and the section being played is lit."
          : "";
    show(shown.n, shown.lit);
  }

  // ── Controls ────────────────────────────────────────────────

  // Opens or shuts the panel. It's remembered when it's your doing (see address.js)
  function setOpen(value, yours = true) {
    open = value;
    if (yours) localStorage.setItem(OPEN_KEY, open ? "1" : "0");
    toAddress(OPEN_KEY, open ? 1 : 0);
    ui.panel.hidden = !open;
    ui.toggle.setAttribute("aria-expanded", String(open));
    ui.toggle.textContent = open ? "Hide code" : "Show code";
    if (open) load();
  }

  ui.toggle.addEventListener("click", () => setOpen(!open));
  ui.follow.checked = follow;
  ui.follow.addEventListener("change", () => {
    follow = ui.follow.checked;
    localStorage.setItem(FOLLOW_KEY, follow ? "1" : "0");
    followed = null;
    show(shown.n, shown.lit);
  });
  ui.jump.addEventListener("change", () => {
    if (ui.jump.value !== "") jumpTo(Number(ui.jump.value));
    ui.jump.value = "";
  });
  setOpen(open, false);

  return {
    show,
    toggle: () => setOpen(!open),
    /** Shows this song's code (again, after its file was saved). */
    setSong(next) {
      if (next.id !== song?.id) file = null;
      song = next;
      lines = [];
      load();
    },
  };
}
