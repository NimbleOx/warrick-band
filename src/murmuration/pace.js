// How much the scene draws, kept to what the graphics card can manage. Each
// level gives up a little of everything rather than all of one thing.
export const LEVELS = [
  { birds: 110000, pixels: 1, plants: 1 },
  { birds: 78000, pixels: 0.88, plants: 0.75 },
  { birds: 54000, pixels: 0.76, plants: 0.55 },
  { birds: 34000, pixels: 0.65, plants: 0.42 },
  { birds: 20000, pixels: 0.54, plants: 0.3 },
];
const WINDOW = 50; // frames averaged over
const FINE = 1 / 44; // seconds a frame may take before anything is given up

/**
 * Returns a function to call with each frame's seconds; it answers with the
 * level to draw at. A step down that doesn't make frames quicker is taken
 * back for good: something else is holding them, such as a 30 Hz screen.
 */
export function createPace() {
  let level = 0, frames = 0, seconds = 0, before = 0, settled = false;
  return function pace(dt, playing) {
    // A tab in the background is drawn about once a second: that is not a
    // slow card. Nor is one long stall.
    if (dt > 0.09) frames = seconds = 0;
    else if (playing && !settled) {
      seconds += dt;
      if (++frames === WINDOW) {
        const each = seconds / WINDOW;
        frames = seconds = 0;
        if (before && each > before * 0.94) {
          level--;
          settled = true;
        } else if (each > FINE && level < LEVELS.length - 1) {
          before = each;
          level++;
        } else before = 0;
      }
    }
    return LEVELS[level];
  };
}
