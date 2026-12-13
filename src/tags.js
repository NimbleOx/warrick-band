// The tags songs use, in groups. The song list shows them in this order.
// Give a song one or two moods, then whichever sound and rhythm tags fit:
// three or four tags in all. Then add who made it (the "made by" group).
// A tag that isn't listed here still works and shows up under "other".
export const TAG_GROUPS = [
  {
    name: "mood",
    tags: ["chill", "dreamy", "night", "melancholy", "dark", "playful", "uplifting", "epic"],
  },
  {
    name: "sound",
    tags: ["acoustic", "bass-heavy", "cinematic", "global", "jazzy", "lo-fi", "retro", "rhythm-section"],
  },
  {
    name: "rhythm",
    tags: ["dance", "groovy", "half-time", "hypnotic"],
  },
  {
    name: "made by",
    tags: ["opus-5-5-extra", "astra-6-2-high", "qwen-4-35b", "opus-5-5", "fable-5-2-extra", "astra-6-3-high", "fable-5-2"],
  },
];

const order = TAG_GROUPS.flatMap((group) => group.tags);

// Sort tags into the order above; unknown tags go last, alphabetically.
export function byTagOrder(a, b) {
  const i = order.indexOf(a), j = order.indexOf(b);
  if (i === -1 && j === -1) return a.localeCompare(b);
  if (i === -1) return 1;
  if (j === -1) return -1;
  return i - j;
}
