import * as THREE from "three";
import { FIELD, LAYERS } from "./land.js";
import { STRIDE, upTo } from "./painting.js";

// The sheets the picture is painted on, one for each depth. Paint stays
// where it's laid: a frame only draws the length of stroke the brushes have
// covered since the last one, and a seek lays everything again in order.
const SEGMENTS = 10, ACROSS = 200;

const vertexShader = /* glsl */`
  precision highp float;
  precision highp sampler2D;
  uniform sampler2D uStrokes;
  uniform int uFirst;
  uniform float uFrom, uTo;
  out vec2 vQ;
  out float vLen, vAge;
  flat out vec4 vTime, vTint, vHand;
  flat out float vCut0, vCut1;
  vec4 texel(int i, int k) { return texelFetch(uStrokes, ivec2((i % ${ACROSS}) * 5 + k, i / ${ACROSS}), 0); }
  vec2 curve(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
    float f = clamp(t, 0., 1.) * 3.;
    vec2 p0, p1, p2, p3;
    if (f < 1.) { p0 = 2. * a - b; p1 = a; p2 = b; p3 = c; }
    else if (f < 2.) { p0 = a; p1 = b; p2 = c; p3 = d; f -= 1.; }
    else { p0 = b; p1 = c; p2 = d; p3 = 2. * d - c; f -= 2.; }
    return .5 * (2. * p1 + (p2 - p0) * f + (2. * p0 - 5. * p1 + 4. * p2 - p3) * f * f + (3. * p1 - p0 - 3. * p2 + p3) * f * f * f);
  }
  void main() {
    int i = uFirst + gl_InstanceID;
    vec4 ab = texel(i, 0), cd = texel(i, 1), time = texel(i, 2), tint = texel(i, 3), hand = texel(i, 4);
    float done0 = clamp((uFrom - time.x) / time.y, 0., 1.), done1 = clamp((uTo - time.x) / time.y, 0., 1.);
    if (done1 <= done0) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float w = time.z, len = max(1e-4, length(ab.zw - ab.xy) + length(cd.xy - ab.zw) + length(cd.zw - cd.xy));
    float room = time.w > .5 && time.w < 1.5 ? 1.75 : 1.25, cap = room, L = len / w;
    float s = mix(-cap, L + cap, position.x), u = s / L;
    vec2 p = curve(ab.xy, ab.zw, cd.xy, cd.zw, u);
    float k = clamp(u, 0., 1.);
    vec2 t = curve(ab.xy, ab.zw, cd.xy, cd.zw, k + .02) - curve(ab.xy, ab.zw, cd.xy, cd.zw, k - .02);
    if (dot(t, t) < 1e-10) t = cd.zw - ab.xy;
    t = dot(t, t) < 1e-10 ? vec2(1., 0.) : normalize(t);
    if (u < 0.) p += t * s * w;
    if (u > 1.) p += t * (s - L) * w;
    vec2 page = p + vec2(-t.y, t.x) * position.y * w * room;
    gl_Position = vec4(page / vec2(${FIELD.x.toFixed(2)}, ${FIELD.y.toFixed(2)}), 0., 1.);
    vQ = vec2(s, position.y * room);
    vLen = L;
    vTime = time; vTint = tint; vHand = hand;
    vCut0 = done0 <= 0. ? -9. : mix(-cap, L + cap, done0);
    vCut1 = done1 >= 1. ? L + 9. : mix(-cap, L + cap, done1);
    vAge = uTo - time.x;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  in vec2 vQ;
  in float vLen, vAge;
  flat in vec4 vTime, vTint, vHand;
  flat in float vCut0, vCut1;
  uniform sampler2D uNoise;
  uniform float uWet, uSps;
  out vec4 oPaint;
  void main() {
    if (vQ.x > vCut1 || vQ.x <= vCut0) discard;
    float seed = vHand.x, dry = vHand.y, vary = vHand.z, brush = vTime.w;
    float s = vQ.x, v = vQ.y, L = vLen, u = clamp(s / L, 0., 1.);
    float f = clamp(fwidth(v), .02, .9);
    vec4 along = texture(uNoise, vec2(s * .0052 + seed * 7.3, seed * 3.7));
    float hair = texture(uNoise, vec2(s * .006 + seed * 5.1, v * .085 + seed * 11.)).r;
    float fine = texture(uNoise, vec2(s * .017 + seed * 2.3, v * .21 + seed * 4.)).g;
    float tooth = texture(uNoise, gl_FragCoord.xy * .0137).b * .6 + texture(uNoise, gl_FragCoord.xy * .041).a * .4;
    float past = max(max(-s, s - L), 0.);
    float a = 0.;
    vec3 col = vTint.rgb;

    if (brush < .5) {
      // Ink line: pressed down, drawn, lifted to a point.
      float press = smoothstep(-.8, 1.5, s) * mix(1., .28, smoothstep(.45, 1., u)) * (.66 + .62 * texture(uNoise, vec2(s * .0014 + seed * 7.3, seed * 3.7)).g);
      a = smoothstep(press + f, press - f, length(vec2(past * .8, v)));
      a *= mix(1., smoothstep(.36, .58, hair * .6 + tooth * .4), dry * smoothstep(.35, 1., u));
    } else if (brush < 1.5) {
      // A thin wash: uneven, with pigment gathered at its rim.
      float ragged = (texture(uNoise, vec2(s, v) * .028 + seed).r - .5) * .55;
      float d = length(vec2(past, v)) + ragged;
      a = smoothstep(1.08, .72, d) * (.62 + .6 * texture(uNoise, vec2(s, v) * .05 + seed * 2.).g);
      a += .22 * smoothstep(.62, .88, d) * smoothstep(1.06, .92, d);
      a *= .82 + .36 * tooth;
    } else if (brush < 2.5) {
      // Flat bristle brush: hairs run the length of the stroke, part as the
      // paint runs out and leave its end ragged.
      float edge = .84 + .2 * (along.r - .4) + .1 * (texture(uNoise, vec2(s * .016 + seed, .5 + .3 * sign(v))).r - .5);
      float end = L + .75 - 1.5 * hair, start = -.7 * sqrt(max(0., 1. - v * v)) - .3 * fine;
      a = smoothstep(edge + f, edge - f, abs(v)) * smoothstep(start, start + .3, s) * smoothstep(end, end - .4, s);
      float spent = dry * (.3 + .9 * u);
      a *= smoothstep(spent - .16, spent + .12, hair * .55 + fine * .25 + tooth * .3 + .12);
      float ridge = (hair - .5) * .75 + (fine - .5) * .45;
      col *= 1. + vary * ridge * 1.7;
      col += vary * .3 * smoothstep(.45, .8, abs(v)) * (v > 0. ? 1. : -.8);
    } else if (brush < 3.5) {
      // One press of a round brush.
      float d = length(vec2((s - L * .5) / (L * .5 + .8), v / (.86 + .3 * (along.b - .5))));
      d += (texture(uNoise, vec2(s, v) * .09 + seed * 3.).r - .5) * .34;
      a = smoothstep(1. + f, .86 - f, d) * mix(1., smoothstep(.2, .5, hair * .5 + tooth * .5), dry);
      col *= 1. + vary * ((hair - .5) * .9 + .55 * v);
    } else if (brush < 4.5) {
      // Blade: full at the root, a point at the tip.
      float wide = mix(1., .06, pow(u, 1.25)) * (.86 + .26 * along.g);
      a = smoothstep(wide + f, wide - f, abs(v)) * smoothstep(-.5, .1, s) * smoothstep(L + .4, L, s);
      col *= 1. + vary * (hair - .5 + .5 * v);
    } else if (brush < 5.5) {
      // A fleck of gold leaf or a lamp: square-shouldered and bright.
      float d = max(abs(s - L * .5) / (L * .5 + .7), abs(v)) + (fine - .5) * .3;
      a = smoothstep(1. + f, .8 - f, d);
    } else {
      // Pine tuft: needles spread from one point.
      vec2 q = vec2(s + .2, v * 1.15);
      float r = length(q) / (L + .9), t = atan(q.y, max(q.x, 1e-3)) * 4.4;
      float spoke = floor(t + .5), h = texture(uNoise, vec2(spoke * .137 + seed, .37)).r;
      float off = abs(t - spoke) * r * (L + .9) / 4.4;
      a = smoothstep(.12 + f, .12 - f * .5, off) * smoothstep(.62 + .4 * h, .52 + .4 * h, r) * step(-.1, q.x);
      a = max(a, .8 * smoothstep(.42, .2, r));
      col *= 1. + vary * (h - .5) * 2.;
    }
    a *= vTint.a;
    if (a < .004) discard;
    if (uWet > .5) {
      oPaint = vec4(a * exp(-max(0., vAge * uSps) * 1.9) * (vHand.w > .5 ? 1. : .8));
      return;
    }
    oPaint = vec4(clamp(col, 0., 1.) * a, a);
  }`;

export function createCanvas(renderer, noise) {
  const width = Math.min(2304, renderer.capabilities.maxTextureSize), height = Math.round((width * FIELD.y) / FIELD.x);
  const options = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const sheets = Object.fromEntries(LAYERS.map((id) => [id, new THREE.WebGLRenderTarget(width, height, options)]));
  const damp = new THREE.WebGLRenderTarget(640, 480, options);
  const geometry = new THREE.InstancedBufferGeometry();
  const points = [], faces = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    points.push(i / SEGMENTS, -1, 0, i / SEGMENTS, 1, 0);
    if (i) faces.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  const make = (wet, more) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader, fragmentShader, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uStrokes: { value: null }, uNoise: { value: noise }, uFirst: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 }, uSps: { value: 0.1 }, uWet: { value: wet } },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, ...more,
  });
  const paint = make(0, { blendDst: THREE.OneMinusSrcAlphaFactor });
  const water = make(1, { blendDst: THREE.OneFactor, blendEquation: THREE.MaxEquation });
  const mesh = new THREE.Mesh(geometry, paint);
  mesh.frustumCulled = false;
  const camera = new THREE.Camera(), black = new THREE.Color(0, 0, 0);
  let book = null, laid = -1;

  function draw(target, material, page, from, to, first) {
    const last = upTo(page.born, to);
    if (last <= first) return;
    mesh.material = material;
    const u = material.uniforms;
    u.uStrokes.value = page.texture;
    u.uFrom.value = from;
    u.uTo.value = to;
    u.uFirst.value = first;
    material.uniformsNeedUpdate = true;
    geometry.instanceCount = last - first;
    renderer.setRenderTarget(target);
    renderer.render(mesh, camera);
  }
  const wipe = (target) => {
    renderer.setRenderTarget(target);
    renderer.setClearColor(black, 0);
    renderer.clear();
  };

  return {
    sheets, damp,
    /** `pages` is pack()'s result, or null for blank paper. */
    load(pages) {
      if (book) for (const page of Object.values(book)) page.texture.dispose();
      book = null;
      laid = -1;
      if (!pages) return;
      book = {};
      for (const id of LAYERS) {
        const { data, born, longest, count } = pages[id];
        const rows = Math.max(1, Math.ceil(count / ACROSS)), full = new Float32Array(rows * ACROSS * STRIDE);
        full.set(data);
        const texture = new THREE.DataTexture(full, ACROSS * 5, rows, THREE.RGBAFormat, THREE.FloatType);
        texture.needsUpdate = true;
        book[id] = { texture, born, longest };
      }
    },
    forget() { laid = -1; },
    /** Bring the sheets to `step`. */
    paint(step, sps) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      const again = laid < 0 || step < laid;
      if (again) for (const id of LAYERS) wipe(sheets[id]);
      const from = again ? -1 : laid;
      wipe(damp);
      if (book) {
        water.uniforms.uSps.value = sps;
        for (const id of LAYERS) {
          const page = book[id];
          if (step > from) draw(sheets[id], paint, page, from, step, again ? 0 : upTo(page.born, from - page.longest - 0.01));
          draw(damp, water, page, -1e6, step, upTo(page.born, step - 2.6 / sps));
        }
      }
      laid = step;
      renderer.setRenderTarget(null);
      renderer.autoClear = auto;
    },
    dispose() {
      this.load(null);
      for (const target of Object.values(sheets)) target.dispose();
      damp.dispose();
      geometry.dispose();
      paint.dispose();
      water.dispose();
    },
  };
}
