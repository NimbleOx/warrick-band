// How finely the picture is drawn, kept to what the graphics card can manage.
export const LEVELS = [1, 0.87, 0.75, 0.64, 0.54];
const WINDOW = 50; // frames averaged over
const FINE = 1 / 40; // seconds a frame may take before anything is given up

/**
 * Returns a function to call with each frame's seconds; it answers with the
 * share of full resolution to draw at. A step down that doesn't make frames
 * quicker is taken back for good: something else is holding them, such as a
 * 30 Hz screen.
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
