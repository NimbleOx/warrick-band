// The playlist: songs picked from the library, in the order you want them.
// The player plays them one after another (see finish() in main.js); this file
// keeps the list, in the browser so it's still there next time, and draws it.
const LIST_KEY = "playlist";
const REPEAT_KEY = "playlist-repeat";

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const svg = (path) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  node.setAttribute("viewBox", "0 0 24 24");
  node.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("d", path);
  node.append(shape);
  return node;
};
const GRIP = "M8 5h3v3H8zm5 0h3v3h-3zM8 10.5h3v3H8zm5 0h3v3h-3zM8 16h3v3H8zm5 0h3v3h-3z";
const CROSS = "M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z";

function saved() {
  try {
    const ids = JSON.parse(localStorage.getItem(LIST_KEY) ?? "[]");
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => typeof id === "string"))] : [];
  } catch {
    return [];
  }
}

/**
 * `ui` holds the panel's elements (see index.html).
 *   songs()     every song, as the library has them now
 *   current()   the song in the player
 *   isPlaying() whether it's playing
 *   play(song)  plays a song (an entry was clicked, or Play all)
 *   meta(song)  the line under an entry's title: its style and length
 *   seconds(song)  how long it plays for in the playlist
 *   changed()   the list or Repeat changed: the player redraws what depends on it,
 *               this panel included (by calling render())
 */
export function createPlaylist(ui, { songs, current, isPlaying, play, meta, seconds, changed }) {
  let ids = saved(); // can hold songs that are gone (a file was renamed): entries() skips them
  let repeat = localStorage.getItem(REPEAT_KEY) === "1";
  let cleared = null; // what Clear took away, for Undo, until the list changes again
  let shownSong = null; // the song the list last scrolled to

  const entries = () => ids.flatMap((id) => songs().find((song) => song.id === id) ?? []);
  const has = (song) => Boolean(song) && entries().some((s) => s.id === song.id);

  function set(list, { undo = null } = {}) {
    ids = list.map((song) => song.id);
    cleared = undo;
    localStorage.setItem(LIST_KEY, JSON.stringify(ids));
    changed();
  }

  // Each song is in the playlist once at most, so it can be added and taken out again
  // by the same button.
  function toggle(song) {
    const list = entries();
    set(has(song) ? list.filter((s) => s.id !== song.id) : [...list, song]);
  }

  function add(more) {
    const list = entries();
    set([...list, ...more.filter((song) => !list.some((s) => s.id === song.id))]);
  }

  /**
   * The song before (-1) or after (1) `song` in the playlist, or null if it isn't
   * in it. Past either end it goes round to the other if `wrap` is set (by default,
   * if Repeat is on), and that can be the same song, if it's the only one.
   */
  function step(song, direction, { wrap = repeat } = {}) {
    const list = entries();
    const i = list.findIndex((s) => s.id === song?.id);
    if (i === -1) return null;
    const j = i + direction;
    if (j >= 0 && j < list.length) return list[j];
    return wrap ? list[(j + list.length) % list.length] : null;
  }

  function move(song, to) {
    const list = entries().filter((s) => s.id !== song.id);
    list.splice(Math.max(0, Math.min(to, list.length)), 0, song);
    set(list);
  }

  // After the list is drawn again the button that had the focus is a new one:
  // give the focus to its counterpart, so the keyboard carries on from there.
  function focus(id, part) {
    const entry = id && ui.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
    (entry?.querySelector(`.entry-${part}`) ?? ui.heading).focus({ preventScroll: true });
    entry?.scrollIntoView({ block: "nearest" });
  }

  // ── Moving entries ──────────────────────────────────────────

  // Drag an entry by its grip. The entry being dragged stays where it is in the
  // page (it holds the pointer); the others move round it.
  function drag(event, li, song) {
    if (event.button !== 0) return;
    event.preventDefault();
    const grip = event.currentTarget;
    grip.setPointerCapture(event.pointerId);
    li.classList.add("dragging");

    const onMove = (e) => {
      const box = ui.list.getBoundingClientRect();
      if (e.clientY < box.top + 24) ui.list.scrollTop -= 12;
      else if (e.clientY > box.bottom - 24) ui.list.scrollTop += 12;
      // It goes in front of the first other entry whose middle is below the pointer
      const others = [...ui.list.children].filter((other) => other !== li);
      const before = others.find((other) => {
        const r = other.getBoundingClientRect();
        return e.clientY < r.top + r.height / 2;
      }) ?? null;
      if (li.nextElementSibling === before) return;
      const between = [];
      if (before === null || li.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING) {
        for (let x = li.nextElementSibling; x && x !== before; x = x.nextElementSibling) between.push(x);
        li.before(...between);
      } else {
        for (let x = before; x && x !== li; x = x.nextElementSibling) between.push(x);
        li.after(...between);
      }
    };
    const onEnd = () => {
      grip.removeEventListener("pointermove", onMove);
      grip.removeEventListener("pointerup", onEnd);
      grip.removeEventListener("pointercancel", onEnd);
      li.classList.remove("dragging");
      const order = [...ui.list.children].map((x) => x.dataset.id);
      const to = order.indexOf(song.id);
      if (to !== entries().findIndex((s) => s.id === song.id)) move(song, to);
    };
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onEnd);
    grip.addEventListener("pointercancel", onEnd);
  }

  // Or with the keyboard: on the grip, ↑ and ↓ move the entry, Home and End to the ends.
  function nudge(event, song, index) {
    const last = entries().length - 1;
    const to = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (to < 0 || to > last || to === index) return;
    move(song, to);
    focus(song.id, "grip");
  }

  // ── Drawing ─────────────────────────────────────────────────

  function entry(song, index, playing) {
    const li = el("li", "entry" + (song.id === playing?.id ? " active" : ""));
    li.dataset.id = song.id;
    if (song.id === playing?.id) li.setAttribute("aria-current", "true");

    const grip = el("button", "entry-grip");
    grip.type = "button";
    grip.setAttribute("aria-label", `Move ${song.info.title}`);
    grip.title = "Drag to move it, or use ↑ and ↓";
    grip.append(svg(GRIP));
    grip.addEventListener("pointerdown", (event) => drag(event, li, song));
    grip.addEventListener("keydown", (event) => nudge(event, song, index));

    const button = el("button", "entry-play");
    button.type = "button";
    button.title = `Play ${song.info.title}`;
    const eq = el("span", "eq");
    eq.setAttribute("aria-hidden", "true");
    eq.append(...[0, 1, 2].map(() => el("i")));
    button.append(el("span", "entry-number", `${index + 1}`), el("span", "entry-title", song.info.title), eq, el("span", "entry-meta", meta(song)));
    button.addEventListener("click", () => play(song));

    const remove = el("button", "entry-remove");
    remove.type = "button";
    remove.setAttribute("aria-label", `Take ${song.info.title} out of the playlist`);
    remove.title = "Take it out of the playlist";
    remove.append(svg(CROSS));
    remove.addEventListener("click", () => {
      const list = entries();
      const neighbour = list[index + 1] ?? list[index - 1];
      toggle(song);
      focus(neighbour?.id, "remove");
    });

    li.append(grip, button, remove);
    return li;
  }

  function render() {
    const list = entries();
    const total = Math.floor(list.reduce((sum, song) => sum + seconds(song), 0)); // as the player's clock counts
    const minutes = Math.round(total / 60);
    const time = total < 3600
      ? `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
      : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
    ui.summary.textContent = list.length ? `${list.length} ${list.length === 1 ? "song" : "songs"} · ${time}` : "";
    ui.actions.hidden = list.length === 0;
    ui.shuffle.disabled = list.length < 2;
    ui.repeat.setAttribute("aria-pressed", String(repeat));
    ui.list.hidden = list.length === 0;
    const playing = current();
    ui.list.replaceChildren(...list.map((song, i) => entry(song, i, playing)));
    // When another song comes up, scroll the list (not the page) to show it
    const active = ui.list.querySelector(".entry.active");
    if (active && playing.id !== shownSong) {
      const box = ui.list.getBoundingClientRect();
      const row = active.getBoundingClientRect();
      if (row.top < box.top) ui.list.scrollTop -= box.top - row.top + 4;
      else if (row.bottom > box.bottom) ui.list.scrollTop += row.bottom - box.bottom + 4;
    }
    shownSong = playing?.id;

    if (list.length) ui.empty.replaceChildren();
    else if (cleared) {
      const undo = el("button", "link", "Undo");
      undo.type = "button";
      undo.addEventListener("click", () => {
        set(cleared);
        ui.play.focus({ preventScroll: true });
      });
      ui.empty.replaceChildren("Cleared the playlist. ", undo);
    } else {
      ui.empty.replaceChildren("Press + on a song to add it. The playlist plays its songs one after another.");
    }
  }

  // ── Controls ────────────────────────────────────────────────

  ui.play.addEventListener("click", () => {
    const [first] = entries();
    if (first) play(first);
  });

  // Puts the songs in a random order, once. A song that's playing goes first, so
  // the rest follow it.
  ui.shuffle.addEventListener("click", () => {
    const list = entries();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    const playing = isPlaying() ? current() : null;
    const i = list.findIndex((s) => s.id === playing?.id);
    if (i > 0) list.unshift(...list.splice(i, 1));
    set(list);
  });

  ui.repeat.addEventListener("click", () => {
    repeat = !repeat;
    localStorage.setItem(REPEAT_KEY, repeat ? "1" : "0");
    changed();
  });

  ui.clear.addEventListener("click", () => {
    set([], { undo: entries() });
    ui.empty.querySelector("button")?.focus({ preventScroll: true });
  });

  return {
    render,
    has,
    toggle,
    add,
    step,
    /** Every song in the playlist, in order. */
    entries,
  };
}
