import * as THREE from "three";

const screen = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// The ink arrives as absorbance (how much of each colour it takes out of
// the light) with the wetness of the sheet in alpha. The paper does the
// rest: pigment gathers at the edge of a drying wash, settles into the
// valleys of the sheet and skips its high points, wet ink feathers along
// the fibres, and the light that is left comes back off the paper.
const develop = /* glsl */`
  uniform sampler2D uInk, uSoft, uNoise;
  uniform vec2 uPixel;
  uniform vec4 uView;       // centre of the frame on the sheet, and half its width and height there
  uniform vec3 uSeal;       // where the seal sits, and its half size
  uniform float uTime, uWet, uWash, uDamp, uFlood, uDry, uScale, uCalm, uShade;
  varying vec2 st;

  float fibres(vec2 g, vec2 along) {
    vec2 across = vec2(-along.y, along.x);
    return texture2D(uNoise, vec2(dot(g, along) * .011, dot(g, across) * .26)).r;
  }
  float tooth(vec2 g) {
    return texture2D(uNoise, g * .34).r * .5 + texture2D(uNoise, g * .13 + .37).g * .32 + texture2D(uNoise, g * .041).b * .18;
  }

  void main() {
    vec2 page = uView.xy + (st * 2. - 1.) * uView.zw;
    vec2 g = page;
    float relief = tooth(g);
    float mottle = texture2D(uNoise, g * .013 + .2).a;
    float fibre = max(max(smoothstep(.7, .93, fibres(g, vec2(.94, .34))), smoothstep(.72, .93, fibres(g + 7., vec2(-.5, .87)))),
      smoothstep(.75, .95, fibres(g + 3., vec2(.26, -.97))));

    // The sheet, a little ragged where it was torn to size.
    vec2 over = abs(page) - vec2(8., 6.);
    float outside = max(over.x, over.y) + (texture2D(uNoise, g * .017).g - .5) * .1 + (relief - .5) * .03;
    float sheet = smoothstep(.02, -.02, outside);

    // Wet ink wanders along the fibres before it is fixed.
    float damp = clamp(texture2D(uSoft, st).a, 0., 1.);
    vec2 wander = (texture2D(uNoise, g * .037).rg - .5) * uPixel * (2.5 + 9. * damp + 4. * uWet) * (1. - .6 * uCalm);
    vec4 sharp = texture2D(uInk, st + wander) / uScale;
    vec4 soft = texture2D(uSoft, st + wander) / uScale;
    float wet = clamp(soft.a, 0., 1.);
    // Ink creeps out from an edge along the fibres, further while wet.
    vec3 creep = max(soft.rgb - sharp.rgb, 0.);
    float thread = texture2D(uNoise, g * .57 + .11).g * .6 + fibre * .8;
    // The soft copy is a fixed few pixels wide: on a small canvas let it count for less.
    float reach = clamp(.0009 / uPixel.y, .3, 1.);
    vec3 absorb = mix(sharp.rgb, soft.rgb, .34 * wet * reach) + creep * (.5 + 1.4 * wet) * (.2 + 1.3 * thread) * reach;
    float dense = dot(sharp.rgb, vec3(.333)), around = dot(soft.rgb, vec3(.333));
    float edge = clamp((dense - around) / (around + .1), -.35, 1.);
    absorb *= 1. + .6 * edge * (1. - .5 * wet);
    absorb *= 1. + (relief - .5) * mix(1.5, .16, clamp(dense, 0., 1.));
    absorb *= smoothstep(.02, .34, relief + dense * 1.3 + wet);
    absorb += fibre * .05 * dense;

    // At the end of a loop the page is washed clean from the left, the
    // ink lifting into the water and running ahead of it.
    float lifted = 0.;
    if (uWash > 0.) {
      float ragged = texture2D(uNoise, g * .0045 + .3).b * 2.6 + texture2D(uNoise, g * .019).r * .8 + (relief - .5) * .35;
      float at = page.x - mix(-12., 12., uWash) + ragged - 1.7 + page.y * .22;
      float gone = smoothstep(.9, -2.2, at);
      // Ink ahead of the water is dragged a little way with it before it lets go.
      vec3 dragged = texture2D(uSoft, st + vec2(-.035, .012) * smoothstep(2.5, 0., at)).rgb / uScale;
      absorb = mix(absorb, dragged, .7 * smoothstep(2.2, 0., at) * step(0., at));
      absorb = absorb * (1. - gone) + vec3(.2, .19, .18) * exp(-at * at * 1.4) * min(1., around * 3. + .12);
      lifted = smoothstep(-9., 0., at) * step(at, 0.) * .9 + exp(-at * at * 3.) * .6;
    }
    absorb *= sheet;

    vec3 paper = vec3(.93, .905, .845) * (1. + .05 * (mottle - .5)) - fibre * vec3(.03, .034, .042);
    paper *= 1. + .13 * (relief - tooth(g + vec2(.02, -.02)));
    paper *= mix(vec3(1.), vec3(1.03, 1., .955), .6 * uFlood);
    vec3 colour = paper * exp(-absorb * 1.55);
    colour *= 1. - .07 * wet - .06 * max(uDamp, lifted);
    // Wet ink catches the window.
    colour += .1 * wet * (1. - uDry) * smoothstep(.56, .8, relief + .12 * sin(uTime * .7 + page.x * 3.)) * clamp(dense * 2., 0., 1.);

    // The seal: the one colour on the sheet until the dawn.
    // It stays in the frame when the camera goes inside, below the picker's buttons.
    vec2 seat = clamp(uSeal.xy, uView.xy - uView.zw + uSeal.z * 2.2,
      uView.xy + uView.zw - vec2(uSeal.z * 2.2, uSeal.z + .2 * uView.w));
    vec2 sp = (page - seat) / uSeal.z;
    sp = vec2(sp.x * .9986 - sp.y * .052, sp.x * .052 + sp.y * .9986);
    float box = max(abs(sp.x), abs(sp.y)) + (texture2D(uNoise, g * .3).b - .5) * .1;
    float cut = 0.;
    float hills = max(max(.66 - abs(sp.x + .05) * 1.55, .28 - abs(sp.x + .56) * 1.3), .16 - abs(sp.x - .55) * 1.2);
    cut = max(cut, smoothstep(.085, .05, abs(sp.y - .02 - hills)) * step(-.22, hills));
    cut = max(cut, smoothstep(.07, .04, abs(sp.y + .42 - .06 * sin(sp.x * 7.5))) * step(abs(sp.x), .72));
    cut = max(cut, smoothstep(.07, .04, abs(sp.y + .68 - .06 * sin(sp.x * 7.5 + 1.6))) * step(abs(sp.x), .72));
    float press = smoothstep(.16, .42, relief + .28) * (.78 + .3 * texture2D(uNoise, g * .11 + .6).g);
    float stamp = smoothstep(1., .93, box) * (1. - cut) * press * sheet;
    colour = mix(colour, colour * vec3(.84, .17, .1), stamp * .93);

    // The desk the sheet lies on, and the sheet's shadow across it.
    vec2 fall = abs(page - vec2(.14, -.2)) - vec2(8., 6.);
    float shade = smoothstep(1.1, -.1, max(fall.x, fall.y));
    vec3 desk = vec3(.083, .074, .068) * (.82 + .36 * texture2D(uNoise, g * vec2(.004, .09)).r) * (1. - .62 * shade);
    colour = mix(desk, colour, sheet);

    vec2 corner = st - .5;
    colour *= 1. - uShade * smoothstep(.36, 1., dot(corner, corner) * 2.6);
    float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
    gl_FragColor = vec4(colour + (dither - .5) / 160., 1.);
  }`;

const reduce = /* glsl */`
  uniform sampler2D uSource;
  uniform vec2 uTexel;
  varying vec2 st;
  void main() {
    vec2 d = uTexel * 1.3, e = d * vec2(-1., 1.);
    vec4 sum = texture2D(uSource, st) * 4.;
    sum += texture2D(uSource, st + d) + texture2D(uSource, st - d) + texture2D(uSource, st + e) + texture2D(uSource, st - e);
    gl_FragColor = sum * .125;
  }`;

/** Renders the ink sheets, softens a copy, and develops both on the paper. */
export function createPaper(renderer, noise) {
  const float = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = float ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const options = { type, depthBuffer: false, stencilBuffer: false };
  const ink = new THREE.WebGLRenderTarget(4, 4, options);
  const half = new THREE.WebGLRenderTarget(2, 2, options);
  const soft = new THREE.WebGLRenderTarget(1, 1, options);
  const plane = new THREE.PlaneGeometry(2, 2);
  const still = new THREE.Camera();
  const pass = (uniforms, fragmentShader) => {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      uniforms, vertexShader: screen, fragmentShader, depthTest: false, depthWrite: false,
    }));
    quad.frustumCulled = false;
    return quad;
  };
  const blur = pass({ uSource: { value: null }, uTexel: { value: new THREE.Vector2() } }, reduce);
  const uniforms = {
    uInk: { value: ink.texture }, uSoft: { value: soft.texture }, uNoise: { value: noise },
    uPixel: { value: new THREE.Vector2() }, uView: { value: new THREE.Vector4(0, 0, 9, 6.75) },
    uSeal: { value: new THREE.Vector3(6.72, 4.62, 0.47) },
    uTime: { value: 0 }, uWet: { value: 0 }, uWash: { value: 0 }, uDamp: { value: 0 }, uFlood: { value: 0 },
    uDry: { value: 0 }, uCalm: { value: 0 }, uShade: { value: 0.3 },
    // Without a float buffer the ink is stored at a quarter strength so
    // the darkest passages still fit in eight bits.
    uScale: { value: float ? 1 : 0.25 },
  };
  const paper = pass(uniforms, develop);
  const blank = new THREE.Color(0, 0, 0);

  function soften(source, target) {
    blur.material.uniforms.uSource.value = source.texture;
    blur.material.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
    renderer.setRenderTarget(target);
    renderer.render(blur, still);
  }

  return {
    uniforms, scale: uniforms.uScale.value,
    resize(w, h) {
      ink.setSize(w, h);
      half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      soft.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      uniforms.uPixel.value.set(1 / w, 1 / h);
    },
    render(scene, camera) {
      renderer.setRenderTarget(ink);
      renderer.setClearColor(blank, 0);
      renderer.clear();
      renderer.render(scene, camera);
      soften(ink, half);
      soften(half, soft);
      renderer.setRenderTarget(null);
      renderer.render(paper, still);
    },
    dispose() {
      plane.dispose();
      paper.material.dispose();
      blur.material.dispose();
      ink.dispose();
      half.dispose();
      soft.dispose();
    },
  };
}
