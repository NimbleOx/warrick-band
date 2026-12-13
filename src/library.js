// Every file in src/songs/ is a song. Add one and it shows up in the player.
// Files are listed in name order, numbers counted as numbers, so a number
// prefix (03-...) sets the order and 100 comes after 99.
//
// A song file exports:
//   info        { title, description, bpm, swing?, length?, sections?, tags? }
//               length is in bars; leave it out and the song loops forever.
//   createSong  builds the instruments and patterns, returns a cleanup function.
//   load        optional: loads recorded samples (returns a promise). The player
//               waits for it before calling createSong.
//   score       optional: the score a song hands to createArrangement (see
//               src/lib/arranged-song.js). With it, the code view can light up
//               the lines that are sounding.
const modules = import.meta.glob("./songs/*.js", { eager: true });
// The same files as text, for the code view. Each is fetched when it's first shown.
const sources = import.meta.glob("./songs/*.js", { query: "?raw", import: "default" });
const libSources = import.meta.glob("./lib/*.js", { query: "?raw", import: "default" });

// While developing, a saved file has to be read again: the browser would hand
// back the text it already has, so ask for it under a new address each time
// this file is reloaded (which is whenever a song is saved).
const loadedAt = Date.now();
const read = (loaders, path) =>
  import.meta.hot
    ? import(/* @vite-ignore */ `${new URL(path, import.meta.url).pathname}?raw&t=${loadedAt}`).then((m) => m.default)
    : loaders[path]();

/** The text of a song's file. */
export const sourceOf = (song) => read(sources, song.path);
/** The text of a file in src/lib/, by name ("music.js"). */
export const libSource = (name) => read(libSources, `./lib/${name}`);

export const songs = Object.keys(modules)
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  .flatMap((path) => {
    const module = modules[path];
    if (!module.info || typeof module.createSong !== "function") {
      console.warn(`${path} needs to export info and createSong(); skipping it.`);
      return [];
    }
    const id = path.replace(/^.*\/(\d+-)?/, "").replace(/\.js$/, "");
    return [{ id, path, module, info: module.info, createSong: module.createSong, load: module.load, score: module.score }];
  });
