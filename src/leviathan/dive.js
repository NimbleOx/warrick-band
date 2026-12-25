import { clamp, smoothstep } from "./geometry.js";

// The dive is choreographed in bars so a seek (even with Play off) goes
// straight to the corresponding shot. Aim for the last big entrance, with
// time left to pull away. A loop returns to its starting composition.
export function direct(info, bars) {
  const climax = info.sections?.findLast(({ type, start }) =>
    ["drop", "chorus", "peak", "storm", "final"].includes(type) && start >= bars * 0.46 && start <= bars * 0.8);
  const peak = climax ? climax.start / bars : 0.65;
  return (step, calm) => {
    if (calm) return { shadow: 0, rise: 0.76, close: 0 };
    const pos = step / (bars * 16);
    const p = info.length ? clamp(pos, 0, 1) : pos % 1;
    const shadow = smoothstep(p, 0, 0.074) * (1 - smoothstep(p, 0.084, 0.23));
    const rise = smoothstep(p, 0.09, peak * 0.71) * (1 - smoothstep(p, peak + 0.06, 1));
    const close = smoothstep(p, peak * 0.58, peak) * (1 - smoothstep(p, peak + 0.046, 0.975));
    return { shadow, rise, close };
  };
}

// The little sub holds on the light side of the frame as the giant comes
// up out of shadow. Keep it clear of the crown during the closest pass.
export function pose(giant, craft, camera, view, state) {
  const { time, rise, close, shadow, bass, calm } = state;
  const sway = Math.sin(time * 0.22);
  const swell = calm ? 0 : bass;
  giant.rotation.set(0.046 * sway, 0.33 + 0.14 * Math.cos(time * 0.14) + 0.37 * shadow,
    -0.25 + 0.15 * rise - 0.17 * shadow, "ZYX");
  giant.position.set(-2.88 - rise * 2.92 - close * 3.2 + 0.48 * sway + shadow * 3.6,
    -0.86 + rise * 0.66 + close + 0.27 * Math.sin(time * 0.32) + 0.21 * swell - shadow * 6.64,
    -9 + 10 * rise + 4.2 * close - 12 * shadow);
  giant.scale.setScalar(1.31 + 0.19 * close);

  craft.position.set(-5.9 + 0.75 * Math.sin(time * 0.13) + close * 0.64 + shadow * 2.3,
    3.52 + 0.27 * Math.sin(time * 0.42) + close * 0.49 - shadow * 2.1,
    8.6 + close * 1.85 + Math.sin(time * 0.2) * 0.5);
  craft.rotation.z = -0.11 + 0.08 * Math.sin(time * 0.4) + 0.21 * rise - 0.29 * shadow;
  // Orbit a point just beyond the ledge. The craft and far walls slide
  // past at different rates. Counter the dolly with a gentle zoom so the
  // closest colonies remain in frame throughout the approach.
  const t = calm ? 0 : time;
  const pan = 0.17 * Math.sin(0.29 * t) + 0.058 * Math.sin(0.13 * t);
  const yaw = pan + 0.064 * close - 0.14 * shadow + 0.32 * view.x;
  const tilt = 0.089 * Math.sin(0.24 * t) + 0.033 * rise - 0.09 * shadow + 0.19 * view.y;
  const range = 18.1 + 1.6 * Math.cos(t * 0.24) + 1.72 * close - 2.2 * shadow;
  const reach = range * Math.cos(tilt);
  camera.position.set(reach * Math.sin(yaw), range * Math.sin(tilt), 12.3 + reach * Math.cos(yaw));
  camera.lookAt(0, 0.05 - 0.42 * shadow + 0.18 * Math.sin(t * 0.31), 12.3);
  camera.rotateZ(0.021 * Math.sin(t * 0.26) - 0.016 * shadow);
  const halfHeight = 6.95 - 0.19 * close + 0.19 * Math.sin(t * 0.19);
  const fit = Math.max(1, (4 / 3) / camera.aspect);
  camera.fov = 360 / Math.PI * Math.atan(halfHeight * fit / (range - 1.7));
  camera.updateProjectionMatrix();
}
