import { clamp, smoothstep, surfaces, tau, v } from "./geometry.js";

const { sin, cos } = Math;

// A scrolling lettuce coral. Each new turn grows out of the same fluted
// core, with tighter folds near the crown and a thin luminous growing edge.
export function plates() {
  const { sheet, geometry } = surfaces();

  sheet(36, 7, (s, t) => {
    const a = tau * s;
    const r = (0.19 - 0.16 * t) * (1 + 0.12 * sin(9 * a + 3 * t));
    return [v(r * cos(a), -0.2 + 0.84 * t, r * sin(a)), 0.03 + 0.12 * t, t, 0];
  });

  sheet(296, 9, (s, t) => {
    const a = 4.6 * tau * s;
    const spread = smoothstep(s, 0, 0.067) * (1 - smoothstep(s, 0.935, 1));
    const fold = sin(5 * a + 8 * s) + 0.52 * sin(9 * a - 12 * s);
    const rib = cos(21 * a + 1.7 * fold + 3 * t);
    // Sample more densely around the lip to keep the line fine at full glow.
    const u = 1 - (1 - t) ** 1.6;
    const width = (0.51 - 0.34 * s ** 1.6) * spread;
    const r = (0.115 - 0.1 * s) + width * u * (1 + 0.1 * fold + 0.014 * rib);
    const y = -0.15 + 0.765 * s + spread * (
      0.077 * u + 0.053 * sin(u * 3.8) + 0.043 * u ** 5 +
      0.048 * sin(2 * a + 5 * s) * u + (0.033 * fold + 0.009 * rib) * u ** 2
    );
    const lip = u ** 42;
    const light = 0.03 + spread * (
      u * (0.36 + 0.21 * rib + 0.085 * fold) + lip * (1.94 + 0.24 * sin(13 * a))
    );
    return [v(r * cos(a), y, r * sin(a)), light, clamp((y + 0.2) / 0.9, 0, 1), spread * u ** 2];
  });

  return geometry();
}
