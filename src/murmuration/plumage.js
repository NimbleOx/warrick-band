import * as THREE from "three";
import { dice, mould, tau, v3 } from "./gl.js";

// Birds as models. Both are built the same way, a wingspan long: a lofted
// body, a tail of overlapping feathers, and two wings laid out flat for the
// shader to beat. `limb` is the side (-1, 0 for the body, 1), how far out
// along the wing, and what a vertex belongs to: 0 body, 1 wing, 2 tail,
// 3 beak and feet.

const STARLING = {
  // Along the body: x, half-height, half-width, how high its middle sits.
  rings: [[0.262, 0.012, 0.011, 0.012], [0.235, 0.034, 0.031, 0.016], [0.195, 0.047, 0.043, 0.018], [0.15, 0.046, 0.046, 0.012], [0.09, 0.062, 0.062, 0], [0.01, 0.07, 0.068, -0.006], [-0.08, 0.06, 0.056, -0.004], [-0.16, 0.036, 0.034, 0.004], [-0.21, 0.018, 0.02, 0.008]],
  beak: 0.075, tail: [-0.2, 0.17, 0.3, 7], shoulder: [0.06, 0.024, 0.04],
  // Leading and trailing edge of the wing, by distance out along it.
  lead: (s) => 0.07 + 0.062 * Math.sin(Math.min(1, s / 0.4) * Math.PI / 2) - 0.27 * Math.max(0, s - 0.38) ** 1.2,
  trail: (s) => -0.088 + 0.01 * Math.sin(s * 9) + 0.02 * Math.max(0, s - 0.5),
};
const FALCON = {
  rings: [[0.235, 0.014, 0.013, 0.004], [0.212, 0.036, 0.034, 0.01], [0.172, 0.047, 0.045, 0.01], [0.128, 0.05, 0.052, 0.002], [0.05, 0.068, 0.074, -0.006], [-0.05, 0.064, 0.07, -0.006], [-0.14, 0.044, 0.046, 0], [-0.21, 0.026, 0.026, 0.004]],
  beak: 0.03, tail: [-0.19, 0.2, 0.2, 7], shoulder: [0.055, 0.022, 0.05],
  lead: (s) => 0.075 + 0.085 * Math.sin(Math.min(1, s / 0.4) * Math.PI / 2) - 0.31 * Math.max(0, s - 0.38) ** 1.15,
  trail: (s) => -0.1 + 0.02 * s - 0.05 * Math.max(0, s - 0.4),
};

function build({ rings, beak, tail, shoulder, lead, trail }, fine) {
  const form = mould({ limb: 3, at: 2 });
  const sides = fine ? 10 : 6;
  const point = ([x, h, w, y], k) => {
    const a = k / sides * tau;
    return v3(x, y + Math.cos(a) * h, Math.sin(a) * w);
  };
  const facing = (k) => v3(0.12, Math.cos(k / sides * tau), Math.sin(k / sides * tau)).normalize();
  const nose = v3(rings[0][0] + beak, rings[0][3] - 0.006, 0);
  for (let k = 0; k < sides; k++) {
    for (let i = 1; i < rings.length; i++) {
      form.quad(point(rings[i - 1], k), point(rings[i - 1], k + 1), point(rings[i], k + 1), point(rings[i], k),
        { limb: [0, 0, 0], at: [[rings[i - 1][0], k / sides], [rings[i - 1][0], (k + 1) / sides], [rings[i][0], (k + 1) / sides], [rings[i][0], k / sides]] },
        [facing(k), facing(k + 1), facing(k + 1), facing(k)]);
    }
    form.triangle(nose, point(rings[0], k), point(rings[0], k + 1), { limb: [0, 0, 3] });
    const last = rings.at(-1);
    form.triangle(v3(last[0] - 0.03, last[3], 0), point(last, k + 1), point(last, k), { limb: [0, 0, 0], at: [last[0], 0] });
  }
  // Tail feathers fan out and overlap.
  const [tx, long, fan, count] = tail;
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count - 0.5) * 2 * fan, w = 0.017, y = 0.008 - 0.0012 * Math.abs(i - (count - 1) / 2);
    const far = long * (1 - 0.1 * Math.cos(a / fan * 1.5)), dir = v3(-Math.cos(a), 0, Math.sin(a)), out = v3(Math.sin(a), 0, Math.cos(a));
    const p = (t, s) => v3(tx, y, 0).addScaledVector(dir, far * t).addScaledVector(out, s * w * (0.45 + 0.75 * t));
    form.quad(p(0, -1), p(0, 1), p(0.94, 1), p(0.94, -1), { limb: [0, 0, 2], at: [[0, 0], [0, 1], [1, 1], [1, 0]] }, Array(4).fill(v3(0, 1, 0)));
    form.triangle(p(0.94, -1), p(0.94, 1), p(1.02, 0), { limb: [0, 0, 2], at: [1, 0.5] }, Array(3).fill(v3(0, 1, 0)));
  }
  const [sx, sy, sz] = shoulder, out = fine ? 14 : 8, deep = 3;
  for (const side of [-1, 1]) {
    const p = (i, j) => {
      const s = i / out, c = j / deep, front = lead(s), back = trail(s);
      const thick = 0.012 * Math.sin(Math.min(1, c * 1.6) * Math.PI) * (1 - s);
      return v3(sx - 0.06 + front + (back - front) * c, sy + thick, side * (sz + s * (0.5 - sz)));
    };
    for (let i = 0; i < out; i++) for (let j = 0; j < deep; j++) {
      const at = (a, b) => [a / out, b / deep];
      form.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1),
        { limb: [[side, i / out, 1], [side, (i + 1) / out, 1], [side, (i + 1) / out, 1], [side, i / out, 1]], at: [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] },
        Array(4).fill(v3(0, 1, 0)));
    }
  }
  return form.geometry();
}
export const starlingShape = () => build(STARLING, true);
export const falconShape = () => build(FALCON, true);

/** A starling a few pixels across: a dart and two hinged blades. */
export function speckShape() {
  const form = mould({ limb: 3, at: 2 });
  const up = Array(3).fill(v3(0, 1, 0)), flank = Array(3).fill(v3(0, 0.4, 0.9));
  form.triangle(v3(0.3, 0.01, 0), v3(-0.02, 0.012, 0.062), v3(-0.02, 0.012, -0.062), {}, up);
  form.triangle(v3(-0.02, 0.012, -0.062), v3(-0.02, 0.012, 0.062), v3(-0.36, 0.01, 0), {}, up);
  form.triangle(v3(0.29, 0, 0), v3(0.02, 0.07, 0), v3(0.02, -0.068, 0), {}, flank);
  form.triangle(v3(0.02, 0.07, 0), v3(-0.34, 0.01, 0), v3(0.02, -0.068, 0), {}, flank);
  for (const s of [-1, 1]) {
    const p = (x, out) => v3(x, 0.024, s * out), l = (out) => [s, (out - 0.04) / 0.46, 1];
    form.quad(p(0.09, 0.04), p(0.14, 0.24), p(-0.1, 0.24), p(-0.11, 0.04), { limb: [l(0.04), l(0.24), l(0.24), l(0.04)] }, Array(4).fill(v3(0, 1, 0)));
    form.triangle(p(0.14, 0.24), p(-0.05, 0.5), p(-0.1, 0.24), { limb: [l(0.24), l(0.5), l(0.24)] }, up);
  }
  return form.geometry();
}

// A wing's feathers, drawn once: coverts laid like tiles at the shoulder,
// secondaries, then primaries that part at the tip. Red is tone, green marks
// the pale edge of each feather, and alpha is where there is any.
export function wingTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const rng = dice(41);
  const feather = (x, y, long, wide, angle, tone) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(-wide * 0.5, 0);
      ctx.bezierCurveTo(-wide * 0.62, long * 0.6, -wide * 0.5, long * 0.93, 0, long);
      ctx.bezierCurveTo(wide * 0.56, long * 0.9, wide * 0.6, long * 0.55, wide * 0.5, 0);
      ctx.closePath();
    };
    path();
    ctx.fillStyle = `rgb(${tone}, 0, 0)`;
    ctx.fill();
    ctx.lineWidth = Math.max(1.6, wide * 0.09);
    ctx.strokeStyle = `rgb(${Math.min(255, tone + 60)}, 220, 0)`;
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = `rgb(${tone * 0.45}, 0, 0)`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, long * 0.96);
    ctx.stroke();
    ctx.restore();
  };
  // Primaries from the wrist outwards, then secondaries inwards.
  for (let i = 9; i >= 0; i--) feather(470 + i * 54, 44, 218 - i * 1.5, 62, -0.1 - i * 0.052, 96 + 22 * rng());
  for (let i = 9; i >= 0; i--) feather(26 + i * 50, 60, 198, 64, -0.02, 104 + 26 * rng());
  for (const [y, long, wide, count] of [[34, 96, 46, 22], [16, 66, 38, 28], [-4, 50, 32, 34]]) {
    for (let i = 0; i < count; i++) feather(i / (count - 1) * (1004 - y * 2), y, long, wide, -0.06, 78 + 40 * rng());
  }
  ctx.fillStyle = "rgb(90, 0, 0)";
  ctx.fillRect(0, 0, 1024, 14);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

// How a wing moves. \`stroke\` runs through the beat; \`fold\` draws the hand
// back towards the tail, as a bird does on the upstroke or in a stoop.
export const WINGBEAT = /* glsl */`
  void beatWing(inout vec3 p, inout vec3 n, vec3 limb, float stroke, float late, float fold, vec3 shoulder) {
    if (limb.x == 0.) return;
    float s = limb.y, reach = .5 - shoulder.z, inner = min(s, .4) * reach, outer = max(s - .4, 0.) * reach;
    float a = stroke * .82 + .08, b = a + late * .62 - fold * .1;
    // The arm goes forward a little as the hand turns back about the wrist.
    float open = fold * .5, shut = fold * 1.32, bent = smoothstep(.3, .52, s);
    vec2 wrist = vec2(.05, .4 * reach);
    vec2 arm = vec2(p.x, inner);
    arm = vec2(arm.x + sin(open) * inner, inner * cos(open));
    vec2 hand = vec2(p.x - wrist.x, outer);
    hand = vec2(hand.x * cos(shut) - hand.y * sin(shut), hand.y * cos(shut) + hand.x * sin(shut));
    hand += vec2(wrist.x + sin(open) * wrist.y, wrist.y * cos(open));
    vec2 flat_ = mix(arm + vec2(0., outer), hand, bent);
    float past_ = max(flat_.y - wrist.y * cos(open), 0.), before = flat_.y - past_;
    p.x = flat_.x;
    p.y += before * sin(a) + past_ * sin(b);
    p.z = limb.x * (shoulder.z + before * cos(a) + past_ * cos(b));
    float t = mix(a, b, bent);
    n = normalize(vec3(.08, cos(t), -limb.x * sin(t)));
  }`;
