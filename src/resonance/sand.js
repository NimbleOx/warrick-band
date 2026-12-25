import * as THREE from "three";
import { BANDS, figure, modes, profiles, symmetry } from "./plate.js";

// The plate fills this much of the simulation square, leaving a rim of
// cells that never hold sand.
export const EXTENT = 1.03;
const PARTS = 4; // modes drawn per band
export const MEAN = 0.46; // how deep the sand lies when it is spread evenly

const vertexShader = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// How hard the plate shakes at each point, one channel per band: the square
// of the sum of that band's modes, scaled so each band shakes at about 1
// however loud it is. Sand cannot tell which way the plate is moving.
const energyShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D table;
  uniform vec4 parts[${BANDS.length * PARTS}]; // x row, y nodal diameters, z weight
  uniform vec3 gain;
  void main() {
    vec2 p = (st - .5) * ${(2 * EXTENT).toFixed(3)};
    float r = min(1., length(p));
    // Measured from the hall's axis, so every figure is mirrored across it.
    float a = atan(p.x, p.y);
    float u = r * (1023. / 1024.) + .5 / 1024.;
    vec3 energy = vec3(0.);
    for (int b = 0; b < ${BANDS.length}; b++) {
      float w = 0.;
      for (int k = 0; k < ${PARTS}; k++) {
        vec4 q = parts[b * ${PARTS} + k];
        w += q.z * texture2D(table, vec2(u, q.x)).r * cos(q.y * a);
      }
      energy[b] = w * w * gain[b];
    }
    gl_FragColor = vec4(energy, 1.);
  }`;

// Grains hop at random where the plate moves and stay where it is still, so
// they drift down the gradient of the shaking and pile on the nodal lines.
// Each band has a say (`share`) as large as it is loud: the bass draws the
// heavy ridges and the upper bands lay finer ones between them. Each face between two
// cells works out one flux from both sides' values, so what leaves a cell
// arrives next door and no sand is made or lost.
const sandShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D sand, energy;
  uniform vec2 texel;
  uniform vec3 share;
  uniform float pull, spread, shake, tremor, seed, repose;
  uniform vec3 ring; // radius, width, strength
  float inside(vec2 uv) { return step(length((uv - .5) * ${(2 * EXTENT).toFixed(3)}), 1.); }
  float well(vec3 e) { return .5 * dot(share, log(e + .02)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17)) + seed) * 43758.5453); }
  void main() {
    float hc = texture2D(sand, st).r;
    vec3 ec = texture2D(energy, st).rgb;
    float mc = inside(st);
    float wc = well(ec);
    float away = length((st - .5) * ${(2 * EXTENT).toFixed(3)});
    float burst = ring.z * exp(-pow((away - ring.x) / ring.y, 2.));
    float flow = 0.;
    for (int i = 0; i < 8; i++) {
      vec2 d = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : i == 3 ? vec2(0., -1.)
        : i == 4 ? vec2(1., 1.) : i == 5 ? vec2(-1., -1.) : i == 6 ? vec2(1., -1.) : vec2(-1., 1.);
      vec2 uv = st + d * texel;
      float hn = texture2D(sand, uv).r;
      float slope = hc - hn;
      float moved;
      if (i < 4) {
        vec3 en = texture2D(energy, uv).rgb;
        float drift = clamp(pull * (wc - well(en)), -.1, .1);
        moved = drift > 0. ? drift * hc : drift * hn;
        float lively = .5 * dot(share, ec + en);
        // The same number from both sides of the face.
        float jitter = tremor * hash(floor(min(st, uv) / texel) + abs(d.yx) * 7.);
        float loose = min(.08, spread * (.05 + lively / (lively + .6)) + shake + burst + jitter);
        moved += loose * slope;
        // A face steeper than sand will stand slides, and the diagonals
        // below make it slide the same way in every direction.
        moved += sign(slope) * min(.16 * max(abs(slope) - repose, 0.), .04 * max(hc, hn));
      } else {
        moved = sign(slope) * min(.08 * max(abs(slope) - repose * 1.414, 0.), .03 * max(hc, hn));
      }
      flow += moved * inside(uv);
    }
    float h = hc - flow * mc;
    // A breath of loose sand everywhere: bare stone slowly dusts over and no
    // ridge grows without limit.
    h += .00012 * (${MEAN.toFixed(2)} - h);
    gl_FragColor = vec4(max(h, 0.) * mc, 0., 0., 1.);
  }`;

const copyShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D sand;
  uniform float level;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float h = level < 0. ? texture2D(sand, st).r : level * (.9 + .2 * hash(gl_FragCoord.xy));
    gl_FragColor = vec4(h * step(length((st - .5) * ${(2 * EXTENT).toFixed(3)}), 1.), 0., 0., 1.);
  }`;

export function createSand(renderer) {
  const list = modes();
  const WIDTH = 1024;
  const table = new THREE.DataTexture(
    Uint16Array.from(profiles(list, WIDTH), THREE.DataUtils.toHalfFloat),
    WIDTH, list.length, THREE.RedFormat, THREE.HalfFloatType);
  table.magFilter = table.minFilter = THREE.LinearFilter;
  table.needsUpdate = true;

  // Whole floats keep thin flows from rounding away, where the card can
  // both draw to them and blend between their texels.
  const precise = renderer.extensions.has("EXT_color_buffer_float") && renderer.extensions.has("OES_texture_float_linear");
  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.Camera();
  const pass = (fragmentShader, uniforms) => {
    const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false }));
    mesh.frustumCulled = false;
    return mesh;
  };
  const target = (size, format = THREE.RedFormat) => {
    const t = new THREE.WebGLRenderTarget(size, size, {
      type: precise ? THREE.FloatType : THREE.HalfFloatType, format, depthBuffer: false,
      magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter,
    });
    return t;
  };
  const parts = Array.from({ length: BANDS.length * PARTS }, () => new THREE.Vector4());
  const shaking = pass(energyShader, { table: { value: table }, parts: { value: parts }, gain: { value: new THREE.Vector3(1, 1, 1) } });
  const moving = pass(sandShader, {
    sand: { value: null }, energy: { value: null }, texel: { value: new THREE.Vector2() },
    share: { value: new THREE.Vector3(1, 0, 0) },
    pull: { value: 0 }, spread: { value: 0 }, shake: { value: 0 }, tremor: { value: 0 },
    seed: { value: 0 }, repose: { value: 2.4 }, ring: { value: new THREE.Vector3() },
  });
  const copying = pass(copyShader, { sand: { value: null }, level: { value: 1 } });

  let size = 0, energy, a, b, fresh = true;
  // What each mode is doing in each band, eased so one figure melts into
  // the next instead of switching.
  const moving_ = Array.from(BANDS, () => new Float32Array(list.length));
  const wanted = Array.from(BANDS, () => new Float32Array(list.length));
  const ranked = Array.from(list, (_, j) => j);
  let loud = 0, last = null;
  // The symmetry the figure is held to, and how long the sound has wanted
  // another: a kick or a passing note doesn't get to redraw the whole floor.
  let axes = 0, asking = 0;

  function resize(next) {
    if (next === size) return;
    const old = a;
    energy?.dispose();
    b?.dispose();
    energy = target(next, THREE.RGBAFormat);
    a = target(next);
    b = target(next);
    size = next;
    moving.material.uniforms.texel.value.setScalar(1 / next);
    if (old && !fresh) {
      copying.material.uniforms.sand.value = old.texture;
      copying.material.uniforms.level.value = -1;
      renderer.setRenderTarget(a);
      renderer.render(copying, camera);
    } else fresh = true;
    old?.dispose();
  }

  function seed() {
    copying.material.uniforms.level.value = MEAN;
    renderer.setRenderTarget(a);
    renderer.render(copying, camera);
    fresh = false;
  }

  /**
   * Listen to a frame of sound and move the sand. `spectrum` is in decibels;
   * `lock` and `order` hold the rosette of the climax; `sharp` pulls the
   * ridges tighter in a build; `blur` lets the figure go.
   */
  function step({ spectrum, hzPerBin, dt, calm, lock = 0, order = 6, sharp = 0, blur = 0, jolt = 0, tremor = 0, ring = null, steps = 6 }) {
    if (fresh) seed();
    const wants = spectrum ? symmetry(list, spectrum, hzPerBin) : 0;
    asking = wants && wants !== axes ? asking + dt : 0;
    if (!axes || asking > 0.22) {
      axes = wants;
      asking = 0;
    }
    const grand = lock > 0.5;
    const heard = spectrum ? figure(list, spectrum, hzPerBin,
      { count: 3, order: grand ? order : axes, lock: grand ? 1 : 0.9 }) : null;
    last = heard;
    let level = 0, total = 0;
    const strength = [0, 0, 0];
    for (let band = 0; band < BANDS.length; band++) {
      const want = wanted[band].fill(0);
      if (heard) {
        const { drive, parts: chosen } = heard[band];
        level = Math.max(level, drive / BANDS[band].drive);
        for (const { mode, weight } of chosen) want[mode] = weight * drive;
      }
      // A figure takes a moment to gather and longer to let go. Locked, the
      // plate keeps ringing between notes.
      const now = moving_[band];
      const rise = 1 - Math.exp(-dt * (calm ? 2 : 9));
      const fall = 1 - Math.exp(-dt * (calm ? 1 : 3.2 - 2.6 * lock));
      for (let j = 0; j < now.length; j++) {
        const gap = want[j] - now[j];
        now[j] += gap * (Math.abs(want[j]) > Math.abs(now[j]) ? rise : fall);
      }
      ranked.sort((p, q) => Math.abs(now[q]) - Math.abs(now[p]));
      for (let k = 0; k < PARTS; k++) {
        const j = ranked[k];
        parts[band * PARTS + k].set((j + 0.5) / list.length, list[j].n, now[j], 0);
        if (!k) strength[band] = Math.abs(now[j]);
      }
    }
    loud += (level - loud) * (1 - Math.exp(-dt * 6));

    const u = moving.material.uniforms;
    for (const x of strength) total += x;
    shaking.material.uniforms.gain.value.fromArray(strength.map((x) => 1 / Math.max(1e-4, x * x)));
    // Locked, every sounding band draws its own rosette at full weight: a
    // large figure, a middle one and a fine one laid over each other.
    const sounding = strength.filter((x) => x > 0.02).length || 1;
    u.share.value.fromArray(strength.map((x) => {
      const own = total > 1e-4 ? x / total : 0;
      return own + ((x > 0.02 ? 1 / sounding : 0) - own) * lock;
    }));
    renderer.setRenderTarget(energy);
    renderer.render(shaking, camera);
    u.energy.value = energy.texture;
    u.pull.value = (calm ? 0.5 : 1) * (14 + 10 * sharp + 10 * lock) * Math.min(1, loud * 1.6) * (1 - 0.85 * blur);
    u.spread.value = 0.005 + 0.012 * Math.min(1, loud * 1.5) * (1 - 0.5 * sharp) + 0.06 * blur;
    // One depth unit per cell is about 30 degrees on the floor, where dry
    // sand slides.
    u.repose.value = 1 + 0.3 * sharp + 0.3 * lock;
    // The kit loosens the ridges without flattening them: most of what a
    // strike does is drawn in the air above (see air.js).
    u.shake.value = calm ? 0 : 0.022 * jolt;
    u.tremor.value = calm ? 0 : 0.008 * tremor;
    if (ring && !calm) u.ring.value.set(ring.radius, ring.width, 0.05 * ring.strength);
    else u.ring.value.set(0, 1, 0);
    const count = calm ? 2 : Math.max(2, Math.min(14, Math.round(dt * 60 * steps)));
    for (let i = 0; i < count; i++) {
      u.sand.value = a.texture;
      u.seed.value = Math.random() * 100;
      renderer.setRenderTarget(b);
      renderer.render(moving, camera);
      [a, b] = [b, a];
    }
    renderer.setRenderTarget(null);
  }

  return {
    list,
    resize,
    step,
    reset() { fresh = true; },
    get texture() { return a.texture; },
    get shaking() { return energy.texture; },
    get size() { return size; },
    get loud() { return loud; },
    /** What the last frame heard, per band: { hz, drive, parts }. */
    get heard() { return last; },
    dispose() {
      table.dispose();
      plane.dispose();
      energy?.dispose();
      a?.dispose();
      b?.dispose();
      for (const mesh of [shaking, moving, copying]) mesh.material.dispose();
    },
  };
}
