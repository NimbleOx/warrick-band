import * as THREE from "three";
import { FIELD, HORIZON, LAYERS, SHEET } from "./land.js";

const vertexShader = /* glsl */`
  out vec2 st;
  void main() { st = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// First the sheets are laid over one another, sliding apart a little as the
// camera moves in. Between them hangs live mist; the lake stirs and the
// great tree moves in the wind.
const assemble = /* glsl */`
  precision highp float;
  in vec2 st;
  out vec4 oColour;
  uniform sampler2D uSky, uFar, uPeaks, uLake, uShore, uNear, uDamp, uNoise;
  uniform vec4 uView;             // centre and half size of the frame on the page
  uniform vec3 uSun, cMist, cPaper, cGlow;
  uniform float uIn, uTime, uWave, uSway, uMist, uLight, uSide;
  vec2 centre, away;
  vec2 at(vec2 page, float depth) {
    vec2 p = page - depth * .3 * uIn * centre + away * depth * .2 * uIn;
    return p / vec2(${FIELD.x.toFixed(2)}, ${FIELD.y.toFixed(2)}) * .5 + .5;
  }
  vec3 col; float done, wet;
  void over(sampler2D sheet, vec2 uv) {
    vec4 c = texture(sheet, uv);
    col = col * (1. - c.a) + c.rgb;
    done = max(done, c.a);
    wet = mix(wet, texture(uDamp, uv).r, c.a);
  }
  float cloud(vec2 p) {
    return texture(uNoise, p * vec2(.0042, .013) + vec2(uTime * .00042, 0.)).r * .55
      + texture(uNoise, p * vec2(.0105, .03) - vec2(uTime * .0007, uTime * .0001)).g * .3
      + texture(uNoise, p * vec2(.024, .062) + vec2(uTime * .0011, .4)).b * .15;
  }
  void main() {
    centre = uView.xy;
    away = (st * 2. - 1.) * uView.zw;
    vec2 page = centre + away;
    col = cPaper; done = 0.; wet = 0.;
    over(uSky, at(page, 1.));
    over(uFar, at(page, .72));
    float low = smoothstep(2.9, -1.2, page.y);
    float drift = smoothstep(.4, .72, cloud(page + 11.));
    vec3 mist = mix(cMist, cGlow, .3 * uLight * exp(-length(page - uSun.xy) * .35));
    col = mix(col, mist, done * uMist * .34 * drift * low);
    over(uPeaks, at(page, .46));
    float valley = smoothstep(1.35, -1.1, page.y) * smoothstep(${(HORIZON - 0.75).toFixed(2)}, ${(HORIZON + 0.1).toFixed(2)}, page.y);
    col = mix(col, mist, done * uMist * .62 * smoothstep(.33, .66, cloud(page * 1.15 + 31.)) * valley);
    float near = clamp((${HORIZON.toFixed(2)} - page.y) / 4.5, 0., 1.);
    vec2 ripple = vec2(texture(uNoise, page * vec2(.011, .09) + vec2(uTime * .004, uTime * .011)).r - .5,
      texture(uNoise, page * vec2(.02, .12) - vec2(0., uTime * .013)).g - .5);
    over(uLake, at(page + ripple * vec2(.24, .05) * (.12 + near) * uWave, .22));
    // Bright paint on the water glitters.
    float glitter = texture(uNoise, page * vec2(.05, .31) + vec2(uTime * .009, -uTime * .017)).b;
    col += col * smoothstep(.55, .9, dot(col, vec3(.3, .59, .11))) * smoothstep(.55, .8, glitter) * .35 * uWave * uLight * step(page.y, ${HORIZON.toFixed(2)});
    over(uShore, at(page, .16));
    float reach = clamp((page.y + 2.4) / 7., 0., 1.);
    vec2 wind = reach * uSway * (vec2(sin(uTime * .8 + page.y * .7), .35 * cos(uTime * .63 + page.x * .8)) * .028
      + (texture(uNoise, page * .021 + uTime * .006).rg - .5) * .05);
    over(uNear, at(page + wind, -.16));
    oColour = vec4(col, clamp(.35 * done + .65 * wet, 0., 1.));
  }`;

// What drifts on the air once the light has come: leaves or blossom off the
// great tree, and at night fireflies over the grass.
const driftVertex = /* glsl */`
  precision highp float;
  uniform vec4 uView;
  uniform float uTime, uSide, uLight, uFly, uSway;
  out vec2 q; out float fade; flat out float pick;
  float h(float n) { return fract(sin(float(gl_InstanceID) * 12.9898 + n * 78.233) * 43758.5453); }
  void main() {
    float t = uTime * mix(.045, .02, uFly) * (.7 + .6 * h(1.)) + h(2.);
    float turn = floor(t), f = fract(t);
    vec2 p; float size, a;
    if (uFly > .5) {
      p = vec2((h(3. + turn) * 2. - 1.) * 8., -4.9 + h(4. + turn) * 3.2) + .5 * vec2(sin(f * 19. + h(5.) * 6.), .5 * sin(f * 27. + h(6.) * 6.));
      size = .055; a = 0.;
      fade = pow(.5 + .5 * sin(uTime * (1. + h(7.)) + h(8.) * 6.3), 3.) * sin(f * 3.1416);
    } else {
      vec2 from = vec2(-uSide * (2.2 + h(3. + turn) * 6.), 5.6 - h(4. + turn) * 3.6);
      p = from + vec2(uSide * f * (3. + 4. * h(5.)) * (.6 + uSway), -f * 9.5) + .32 * vec2(sin(f * 21. + h(6.) * 6.), cos(f * 17. + h(7.) * 6.));
      size = .032 + .03 * h(8.); a = f * 16. * (h(9.) - .5) + h(10.) * 6.;
      fade = smoothstep(0., .06, f) * smoothstep(1., .85, f);
    }
    fade *= smoothstep(h(11.), h(11.) + .2, uLight * 1.2);
    q = position.xy;
    pick = h(12.);
    vec2 r = position.xy * vec2(1., uFly > .5 ? 1. : .55 + .4 * sin(f * 40. + h(13.) * 6.)) * size;
    r = vec2(r.x * cos(a) - r.y * sin(a), r.x * sin(a) + r.y * cos(a));
    gl_Position = vec4((p + r - uView.xy) / uView.zw, 0., 1.);
  }`;
const driftFragment = /* glsl */`
  precision highp float;
  in vec2 q; in float fade; flat in float pick;
  out vec4 oColour;
  uniform vec3 cLeaf, cLeafLit, cLamp;
  uniform float uFly;
  void main() {
    float r = length(q);
    if (uFly > .5) {
      float a = (exp(-r * r * 26.) + .3 * exp(-r * r * 5.)) * fade * smoothstep(1., .7, r);
      oColour = vec4(cLamp * a, a * .4);
      return;
    }
    float a = smoothstep(1., .8, length(q * vec2(1., 1.25)) + .2 * q.x) * fade * .95;
    oColour = vec4(mix(cLeaf, cLeafLit, pick * .5 + .4 + .2 * q.y) * a, a);
  }`;

const soften = /* glsl */`
  precision highp float;
  in vec2 st;
  out vec4 oColour;
  uniform sampler2D uSource;
  uniform vec2 uTexel;
  uniform float uCut;
  void main() {
    vec3 sum = vec3(0.); float all = 0.;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      float w = exp(-float(x * x + y * y) * .32);
      vec3 c = texture(uSource, st + vec2(x, y) * uTexel).rgb;
      sum += w * max(vec3(0.), c - uCut) * (uCut > 0. ? 1. / (1. - uCut) : 1.); all += w;
    }
    oColour = vec4(sum / all, 1.);
  }`;

// Then it is looked at: raking light over the ridges of paint and the tooth
// of the paper, the glow of the finished sky, and at the end the mount, the
// frame and the wall it hangs on.
const finish = /* glsl */`
  precision highp float;
  in vec2 st;
  out vec4 oColour;
  uniform sampler2D uPicture, uGlowMap, uNoise;
  uniform vec4 uView;
  uniform vec2 uPixel;
  uniform vec3 uSun, uSeal, cPaper, cGlow, cSun, cSilk;
  uniform float uTime, uLight, uNight, uWash, uDampness, uStamp, uEdge, uBeat;
  float grain(vec2 p) {
    return texture(uNoise, p * .31).r * .45 + texture(uNoise, p * .12 + .3).g * .33 + texture(uNoise, p * .045).b * .22;
  }
  float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
  void main() {
    vec2 page = uView.xy + (st * 2. - 1.) * uView.zw;
    vec4 picture = texture(uPicture, st);
    vec3 col = picture.rgb;
    float wet = clamp((picture.a - .35) / .65, 0., 1.), done = clamp(picture.a / .35, 0., 1.);
    vec2 d = vec2(.0105) / uView.zw * .5;
    float ridge = lum(texture(uPicture, st + vec2(-d.x, d.y)).rgb) - lum(texture(uPicture, st + vec2(d.x, -d.y)).rgb);
    float g = grain(page), tilt = g - grain(page + vec2(.022, -.022));
    float weave = texture(uNoise, vec2(page.x * .9, page.y * .02)).a * .5 + texture(uNoise, vec2(page.x * .02, page.y * .9)).r * .5 - .5;

    // Water crosses a looping page and lifts the paint with it.
    float gone = 0.;
    if (uWash > 0.) {
      float at = page.x - mix(-13., 13., uWash) + (texture(uNoise, page * .0052 + .3).b - .5) * 3. + (texture(uNoise, page * .021).r - .5) * .9 + page.y * .2;
      vec3 run = vec3(0.);
      for (int i = 0; i < 9; i++) {
        vec2 o = vec2(float(i) * .011 - .02, (texture(uNoise, page * .03 + float(i) * .13).g - .5) * .07);
        run += texture(uPicture, clamp(st - o * smoothstep(3., 0., at), .001, .999)).rgb;
      }
      col = mix(col, mix(run / 9., cPaper, .3), smoothstep(2.8, .4, at));
      gone = smoothstep(.7, -2.8, at);
      col = mix(col, cPaper, gone);
      col *= 1. - .1 * exp(-at * at * 1.6) - .05 * smoothstep(-9., 0., at) * step(at, 0.);
      wet = max(wet * (1. - gone), .6 * exp(-at * at * .5));
      done *= 1. - gone;
    }
    col *= 1. + (g - .5) * mix(.13, .1, done) + weave * .045;
    col *= 1. + tilt * mix(.26, .13, done) + clamp(ridge, -.25, .25) * .55 * done;
    col *= 1. - .05 * uDampness;
    // Fresh paint is deeper and catches the window.
    col = mix(col, col * col * 1.12 + col * .02, .32 * wet);
    col += wet * .13 * smoothstep(.5, .78, g + .12 * sin(uTime * 1.3 + page.x * 2.));

    // The light in the finished picture.
    float r = length(page - uSun.xy);
    vec3 halo = texture(uGlowMap, st).rgb;
    float angle = atan(page.y - uSun.y, page.x - uSun.x);
    float rays = texture(uNoise, vec2(angle * .055, uTime * .0011)).r * .6 + texture(uNoise, vec2(angle * .13 + .3, uTime * .0017)).g * .4;
    rays = smoothstep(.4, .75, rays) * exp(-r * .24) * smoothstep(uSun.z * .8, uSun.z * 2.6, r);
    vec3 shine = cGlow * (.15 * exp(-r * r * .1) + .2 * rays) * smoothstep(uSun.z * .4, uSun.z * 1.6, r) + cSun * .05 * exp(-r * r * 1.5);
    shine *= uLight * done * (1. + .25 * uBeat) * (1. - .35 * uNight);
    col = 1. - (1. - clamp(col, 0., 1.)) * (1. - clamp(shine, 0., 1.));
    col += halo * (.06 + .2 * uLight) * done;

    // The painter's seal, pressed when the work is finished.
    vec2 sp = (page - uSeal.xy) / uSeal.z;
    sp = vec2(sp.x * .998 - sp.y * .055, sp.x * .055 + sp.y * .998) / mix(1.25, 1., smoothstep(0., 1., uStamp));
    float box = max(abs(sp.x), abs(sp.y)) + (texture(uNoise, page * .3).b - .5) * .09;
    float hills = max(max(.66 - abs(sp.x + .05) * 1.55, .28 - abs(sp.x + .56) * 1.3), .16 - abs(sp.x - .55) * 1.2);
    float cut = smoothstep(.085, .05, abs(sp.y - .02 - hills)) * step(-.22, hills);
    cut = max(cut, smoothstep(.07, .04, abs(sp.y + .42 - .06 * sin(sp.x * 7.5))) * step(abs(sp.x), .72));
    cut = max(cut, smoothstep(.07, .04, abs(sp.y + .68 - .06 * sin(sp.x * 7.5 + 1.6))) * step(abs(sp.x), .72));
    float stamp = smoothstep(1., .93, box) * (1. - cut) * smoothstep(.1, .36, g + .22) * smoothstep(0., .35, uStamp);
    col = mix(col, vec3(.72, .12, .07) * (.82 + .3 * g), stamp * .95 * (1. - gone));

    vec2 away = abs(page) - vec2(${SHEET.x.toFixed(1)}, ${SHEET.y.toFixed(1)});
    float out_ = max(away.x, away.y);
    if (uEdge > 0. && out_ > -.05) {
      float px = uPixel.y * uView.w * 2.;
      float thread = (texture(uNoise, vec2(page.x * 1.9, page.y * .06)).r + texture(uNoise, vec2(page.x * .06, page.y * 1.9)).g) * .5;
      vec2 k = page * 1.55; vec2 cell = abs(fract(k) - .5);
      float figure = smoothstep(.05, .02, abs(length(cell) - .3)) + smoothstep(.05, .02, abs(cell.x + cell.y - .5));
      vec3 silk = cSilk * (.72 + .5 * thread + .1 * figure);
      silk = mix(silk, vec3(.8, .62, .3) * (.7 + .6 * thread), smoothstep(px, 0., abs(out_ - .13) - .035));
      silk *= 1. - .35 * smoothstep(.12, 0., out_);
      vec3 wood = vec3(.105, .062, .042) * (.7 + .8 * texture(uNoise, away.x > away.y ? page.yx * vec2(.02, .5) : page * vec2(.02, .5)).r);
      float rail = (out_ - 1.0) / .3;
      wood *= .6 + 1.1 * exp(-(rail - .3) * (rail - .3) * 14.) + .3 * step(0., page.y) * smoothstep(.75, 1., rail);
      float lamp = exp(-dot(page * vec2(.085, .1) + vec2(0., -.22), page * vec2(.085, .1) + vec2(0., -.22)) * 1.5);
      vec3 wall = mix(vec3(.085, .078, .08), vec3(.56, .5, .44), lamp) * (.94 + .12 * texture(uNoise, page * .05).r);
      vec2 thrown = abs(page - vec2(.16, -.34)) - vec2(${(SHEET.x + 1.3).toFixed(1)}, ${(SHEET.y + 1.3).toFixed(1)});
      wall *= 1. - .72 * smoothstep(.85, -.1, max(thrown.x, thrown.y));
      vec3 rim = mix(silk, wood, smoothstep(-px, px, out_ - 1.));
      rim = mix(rim, wall, smoothstep(-px, px, out_ - 1.3));
      col = mix(col, rim, smoothstep(-px, px, out_));
      // The gallery light falls on the picture too.
      col *= mix(1., .8 + .26 * exp(-dot(page * vec2(.075, .1) - vec2(0., .2), page * vec2(.075, .1) - vec2(0., .2)) * 1.4), uEdge * step(out_, 1.3));
    }
    vec2 corner = st - .5;
    col *= 1. - .3 * smoothstep(.12, .62, dot(corner, corner) * 1.35);
    float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
    oColour = vec4(col + (dither - .5) / 180., 1.);
  }`;

export function createGallery(renderer, canvas, noise) {
  const options = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const picture = new THREE.WebGLRenderTarget(4, 4, options);
  const small = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, options));
  const plane = new THREE.PlaneGeometry(2, 2), camera = new THREE.Camera();
  const v3 = () => ({ value: new THREE.Vector3() });
  const shared = {
    uView: { value: new THREE.Vector4() }, uNoise: { value: noise }, uTime: { value: 0 }, uLight: { value: 0 },
    uSun: v3(), cPaper: { value: new THREE.Vector3(0.945, 0.915, 0.85) }, cGlow: v3(), cMist: v3(), cSun: v3(), cSilk: v3(),
  };
  const quad = (fragmentShader, uniforms) => {
    const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader,
      uniforms: { ...shared, ...uniforms }, depthTest: false, depthWrite: false }));
    mesh.frustumCulled = false;
    return mesh;
  };
  const sheets = Object.fromEntries(LAYERS.map((id) => [`u${id[0].toUpperCase()}${id.slice(1)}`, { value: canvas.sheets[id].texture }]));
  const lay = quad(assemble, { ...sheets, uDamp: { value: canvas.damp.texture }, uIn: { value: 0 }, uWave: { value: 0 }, uSway: { value: 0 }, uMist: { value: 0 }, uSide: { value: 1 } });
  const blur = quad(soften, { uSource: { value: null }, uTexel: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const show = quad(finish, {
    uPicture: { value: picture.texture }, uGlowMap: { value: small[2].texture }, uPixel: { value: new THREE.Vector2() },
    uSeal: { value: new THREE.Vector3(6.35, -4.55, 0.42) }, uNight: { value: 0 }, uWash: { value: 0 }, uDampness: { value: 0 }, uStamp: { value: 0 },
    uEdge: { value: 0 }, uBeat: { value: 0 },
  });
  const floating = new THREE.InstancedBufferGeometry();
  floating.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  floating.setIndex([0, 1, 2, 0, 2, 3]);
  floating.instanceCount = 70;
  const drift = new THREE.Mesh(floating, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: driftVertex, fragmentShader: driftFragment, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...shared, uSide: lay.material.uniforms.uSide, uSway: lay.material.uniforms.uSway, uFly: { value: 0 }, cLeaf: v3(), cLeafLit: v3(), cLamp: v3() },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }));
  drift.frustumCulled = false;
  const pass = (mesh, target) => {
    renderer.setRenderTarget(target);
    renderer.render(mesh, camera);
  };
  return {
    lay: lay.material.uniforms, show: show.material.uniforms, shared,
    dress(land) {
      const { palette, sun, side } = land;
      shared.uSun.value.set(sun.x, sun.y, sun.r);
      for (const [name, key] of [["cGlow", "glow"], ["cMist", "mist"], ["cSun", "sun"]]) shared[name].value.set(...palette[key]);
      const d = drift.material.uniforms;
      d.uFly.value = land.night ? 1 : 0;
      d.cLeaf.value.set(...palette.leaf[1]);
      d.cLeafLit.value.set(...palette.leaf[2]);
      d.cLamp.value.set(...palette.lamp);
      const [r, g, b] = palette.rockShade;
      shared.cSilk.value.set(r * 0.55 + 0.1, g * 0.55 + 0.1, b * 0.5 + 0.09);
      lay.material.uniforms.uSide.value = side;
      show.material.uniforms.uNight.value = land.night ? 1 : 0;
      show.material.uniforms.uSeal.value.x = side * 6.35;
    },
    resize(w, h) {
      picture.setSize(w, h);
      small.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))));
      show.material.uniforms.uPixel.value.set(1 / w, 1 / h);
    },
    render() {
      pass(lay, picture);
      if (shared.uLight.value > 0.02) {
        renderer.autoClear = false;
        pass(drift, picture);
        renderer.autoClear = true;
      }
      const u = blur.material.uniforms;
      let from = picture;
      small.forEach((to, i) => {
        u.uSource.value = from.texture;
        u.uTexel.value.set(1.2 / from.width, 1.2 / from.height);
        u.uCut.value = i ? 0 : 0.8;
        pass(blur, to);
        from = to;
      });
      pass(show, null);
    },
    dispose() {
      plane.dispose();
      floating.dispose();
      for (const mesh of [lay, blur, show, drift]) mesh.material.dispose();
      picture.dispose();
      for (const t of small) t.dispose();
    },
  };
}
