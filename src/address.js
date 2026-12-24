// The address bar as a place to keep what's showing: ?view=band&tracks=1&code=0,
// beside the search and the tags main.js keeps there, so a link opens the page
// the way it was.
//
// What the address says wins over what was remembered from last time (in
// localStorage). And what a link asks for isn't remembered as your own until
// you change it yourself: somebody else's link doesn't rearrange your player.

// The order the parameters are kept in, whichever was written first
const ORDER = ["tags", "q", "view", "tracks", "code"];
const place = (name) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);

/** What ?name= is in the address, or null if it isn't there. */
export const inAddress = (name) => new URLSearchParams(location.search).get(name);

/** Whether ?name= says a thing is showing: true (1), false (0), or null if it doesn't say. */
export function shownInAddress(name) {
  const value = inAddress(name)?.toLowerCase();
  if (["1", "true", "on", "show", "yes"].includes(value)) return true;
  if (["0", "false", "off", "hide", "no"].includes(value)) return false;
  return null;
}

/** Puts `url` (a URL) in the address bar, without adding a step to the history. */
export function setAddress(url) {
  const sorted = [...url.searchParams].sort(([a], [b]) => place(a) - place(b));
  url.search = new URLSearchParams(sorted).toString();
  const href = url.href.replaceAll("%2C", ","); // ?tags=chill,jazzy reads better
  if (href !== location.href) history.replaceState(history.state, "", href);
}

/** Puts ?name=value in the address. */
export function toAddress(name, value) {
  const url = new URL(location.href);
  url.searchParams.set(name, String(value));
  setAddress(url);
}
