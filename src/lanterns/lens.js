// The camera's glass. The scene is drawn in linear light, bright paper and
// sparks well above white, with its depth kept alongside. From the depth come
// the soft dark where things meet and the focus of the lens; from the bright
// parts, bloom and a faint sideways flare. Then it is graded and compressed.
import * as THREE from "three";
import { SCREEN } from "./gl.js";

const DEPTH = /* glsl */`
  uniform sampler2D depth;
  uniform vec2 clip; // near and far, metres
  uniform vec2 span; // tan of half the view, across and up
  float metres(vec2 at) {
    float z = texture2D(depth, at).r * 2. - 1.;
    return 2. * clip.x * clip.y / (clip.y + clip.x - z * (clip.y - clip.x));
  }
  vec3 place(vec2 at) {
    float d = metres(at);
    return vec3((at * 2. - 1.) * span * d, -d);
  }
  float grainOf(vec2 p) { return fract(52.982 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
// One pixel that is not a number would spread through the glow as a black
// square. Compilers are free to optimise isnan() away, so look at the bits.
const SANE = /* glsl */`
  vec3 sane(vec3 c) {
    uvec3 e = floatBitsToUint(c) & 0x7f800000u;
    return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.) : c;
  }`;
const LENS = /* glsl */`
  uniform float focus, aperture; // metres, and pixels of blur at infinity for a picture 1000 tall
  // Radius of the blur disc at this distance, as a fraction of the height.
  float disc(float d) {
    float c = aperture * .001 * abs(1. - focus / d);
    return min(c, d < focus ? .012 : .0017);
  }`;

export function createLens(renderer, hdr) {
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const picture = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const plain = { type, depthBuffer: false };
  const contact = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  const soft = new THREE.WebGLRenderTarget(2, 2, plain);
  const flare = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, plain));
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(2, 2, plain));
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triangle.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const camera = new THREE.Camera();
  const seen = {
    depth: { value: picture.depthTexture }, clip: { value: new THREE.Vector2(0.6, 5000) }, span: { value: new THREE.Vector2(1, 1) },
    focus: { value: 40 }, aperture: { value: 0 }, clock: { value: 0 },
  };
  const passes = [];
  function pass(uniforms, fragmentShader, more = {}) {
    const mesh = new THREE.Mesh(triangle, new THREE.ShaderMaterial({ uniforms, vertexShader: SCREEN, fragmentShader, depthTest: false, depthWrite: false, ...more }));
    mesh.frustumCulled = false;
    passes.push(mesh);
    return mesh;
  }

  // How closed in each point is: a spiral of looks round it, near and wide.
  const occlude = pass({ ...seen }, /* glsl */`
    varying vec2 st;
    ${DEPTH}
    void main() {
      vec3 p = place(st);
      if (-p.z > 260.) { gl_FragColor = vec4(1.); return; }
      vec2 texel = 1. / vec2(textureSize(depth, 0));
      vec3 r = place(st + vec2(texel.x, 0.)) - p, l = p - place(st - vec2(texel.x, 0.));
      vec3 u = place(st + vec2(0., texel.y)) - p, d = p - place(st - vec2(0., texel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      float turn = grainOf(gl_FragCoord.xy) * 6.2832, sum = 0.;
      for (float i = 0.; i < 14.; i++) {
        float k = (i + .5) / 14.;
        float reach = mix(.12, 2.1, k * k);
        vec2 o = vec2(cos(turn + i * 2.4), sin(turn + i * 2.4)) * min(reach / -p.z, .16) / span * .5;
        vec3 v = place(st + o) - p;
        float dd = dot(v, v);
        sum += max(dot(v, n) * inversesqrt(dd + 1e-5) - .12, 0.) * smoothstep(1., .25, sqrt(dd) / (reach * 1.8));
      }
      float open = clamp(1. - sum / 14. * 2.6, 0., 1.);
      gl_FragColor = vec4(vec3(isnan(open) ? 1. : open * open), 1.);
    }`);
  // Out of focus: every bright point near and far opens into a disc.
  const blur = pass({ ...seen, source: { value: picture.texture } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    ${SANE}
    ${DEPTH}
    ${LENS}
    void main() {
      vec2 size = vec2(textureSize(source, 0));
      vec2 square = vec2(size.y / size.x, 1.);
      float here = metres(st), mine = disc(here);
      float turn = grainOf(gl_FragCoord.xy) * 6.2832;
      vec3 sum = min(sane(texture2D(source, st).rgb), 24.);
      float total = 1., most = mine;
      // Look only as far as something nearby could have spread.
      float WIDE = mine;
      for (float i = 0.; i < 8.; i++) {
        vec2 at = st + vec2(cos(i * 2.4), sin(i * 2.4)) * (.0015 + .0015 * i) * square;
        float d = metres(at);
        if (d < here) WIDE = max(WIDE, disc(d));
      }
      for (float i = 0.; i < 40.; i++) {
        float r = sqrt((i + .5) / 40.) * WIDE;
        vec2 at = st + vec2(cos(turn * .15 + i * 2.39996), sin(turn * .15 + i * 2.39996)) * r * square;
        float d = metres(at), c = disc(d);
        // A sharp thing in front does not bleed over what is behind it, and
        // nothing behind bleeds over a sharp edge in front.
        if (d > here) c = min(c, mine);
        float w = smoothstep(r - .0012, r + .0012, c) / (c * c * 9e3 + 1.);
        sum += min(sane(texture2D(source, at).rgb), 24.) * w;
        total += w;
        if (d < here) most = max(most, c * step(r, c));
      }
      gl_FragColor = vec4(sum / total, smoothstep(.0009, .003, most));
    }`);
  const reduce = pass({ source: { value: null }, first: { value: 0 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float first;
    ${SANE}
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec3 sum = texture2D(source, st).rgb * 4.;
      sum += texture2D(source, st + d).rgb + texture2D(source, st - d).rgb;
      sum += texture2D(source, st + d * vec2(1., -1.)).rgb + texture2D(source, st - d * vec2(1., -1.)).rgb;
      sum *= .125;
      sum = min(sane(sum), 30.);
      // Only what is brighter than lit stone feeds the glow, softly.
      float bright = max(sum.r, max(sum.g, sum.b));
      gl_FragColor = vec4(sum * mix(1., smoothstep(.3, 1.6, bright), first), 1.);
    }`);
  // Each small copy is laid back over the next one up, so the glow has no
  // squares in it.
  const spread = pass({ source: { value: null }, weight: { value: 1 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float weight;
    void main() {
      vec2 d = 1. / vec2(textureSize(source, 0));
      vec3 sum = texture2D(source, st).rgb * 4.;
      for (float i = -1.; i <= 1.; i += 2.) {
        sum += (texture2D(source, st + vec2(d.x * i, 0.)).rgb + texture2D(source, st + vec2(0., d.y * i)).rgb) * 2.;
        sum += texture2D(source, st + d * vec2(i, 1.)).rgb + texture2D(source, st + d * vec2(i, -1.)).rgb;
      }
      gl_FragColor = vec4(sum / 16. * weight, 1.);
    }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const smear = pass({ source: { value: null }, stride: { value: 1 }, first: { value: 1 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float stride, first;
    void main() {
      float d = stride / float(textureSize(source, 0).x);
      vec3 sum = vec3(0.);
      float total = 0.;
      for (float i = -7.; i <= 7.; i++) {
        float w = exp(-abs(i) * .28);
        vec3 c = texture2D(source, st + vec2(i * d, 0.)).rgb;
        sum += mix(c, max(c - 2.2, 0.), first) * w;
        total += w;
      }
      gl_FragColor = vec4(sum / total, 1.);
    }`);
  const finish = pass({
    ...seen, picture: { value: picture.texture }, contact: { value: contact.texture }, soft: { value: soft.texture },
    bloom: { value: levels[0].texture }, flare: { value: flare[1].texture }, rich: { value: 1 }, still: { value: 0 },
  }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture, contact, soft, bloom, flare;
    uniform float rich, clock, still;
    ${SANE}
    ${DEPTH}
    vec4 melted(vec2 at) {
      vec2 d = .75 / vec2(textureSize(soft, 0));
      return (texture2D(soft, at + d) + texture2D(soft, at - d) + texture2D(soft, at + vec2(d.x, -d.y)) + texture2D(soft, at + vec2(-d.x, d.y))) * .25;
    }
    vec3 pick(vec2 at) {
      vec4 s = texture2D(soft, at);
      return mix(texture2D(picture, at).rgb, s.rgb, s.a);
    }
    vec3 read(vec2 at) {
      vec3 c = sane(texture2D(picture, at).rgb);
      if (rich < .5) return c;
      // The contact shadow, smoothed only across surfaces at one distance.
      float here = metres(at), ao = 0., total = 0.;
      vec2 texel = 1. / vec2(textureSize(contact, 0));
      for (float y = -1.5; y <= 1.5; y++) for (float x = -1.5; x <= 1.5; x++) {
        vec2 q = at + vec2(x, y) * texel;
        float w = 1. / (1. + abs(metres(q) - here) * 12. / (1. + here * .1));
        ao += texture2D(contact, q).r * w;
        total += w;
      }
      ao /= total;
      float bright = max(c.r, max(c.g, c.b));
      c *= mix(ao, 1., smoothstep(.12, .9, bright));
      vec4 s = melted(at);
      return mix(c, s.rgb, s.a);
    }
    // A film curve (the ACES reference look, fitted by Stephen Hill).
    vec3 film(vec3 c) {
      c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
      c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
      return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
    }
    void main() {
      vec2 p = st - .5;
      vec3 c = read(st);
      // Cheap glass: colours part a little toward the corners.
      vec2 part = p * dot(p, p) * .0045;
      if (rich > .5) {
        c.r = mix(c.r, pick(st + part).r, .7 * smoothstep(.12, .4, length(p)));
        c.b = mix(c.b, pick(st - part).b, .7 * smoothstep(.12, .4, length(p)));
      }
      c += texture2D(bloom, st).rgb * .115;
      c += texture2D(flare, st).rgb * vec3(.5, .62, 1.) * .1;
      c *= 1. - .6 * smoothstep(.2, .85, length(p * vec2(1., .92)));
      c = film(c * 1.5);
      float luma = dot(c, vec3(.2126, .7152, .0722));
      // Teal in the shadows, amber in the lights.
      c = mix(vec3(luma), c, 1.1);
      c += vec3(-.003, .002, .008) * (1. - smoothstep(0., .25, luma));
      c *= mix(vec3(.97, 1., 1.05), vec3(1.03, 1., .95), smoothstep(.05, .7, luma));
      gl_FragColor = vec4(max(c, 0.), 1.);
      #include <colorspace_fragment>
      vec3 q = fract(vec3(gl_FragCoord.xyx) * .1031 + fract(clock * 7.3) * (1. - still));
      q += dot(q, q.yzx + 33.33);
      gl_FragColor.rgb += (fract((q.x + q.y) * q.z) - .5) * mix(.03, .012, luma);
    }`);
  const draw = (mesh, target) => {
    renderer.setRenderTarget(target);
    renderer.render(mesh, camera);
  };
  return {
    picture,
    resize(w, h) {
      picture.setSize(w, h);
      const half = (k) => [Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k))];
      contact.setSize(...half(2));
      soft.setSize(...half(2));
      for (const f of flare) f.setSize(...half(4));
      levels.forEach((level, i) => level.setSize(...half(2 ** (i + 1))));
    },
    // The scene has already been drawn into `picture`. `rich` is false on a
    // machine that is struggling: no contact shadows, no focus.
    develop(view, { focus = 40, aperture = 0, rich = true, clock = 0, calm = false }) {
      seen.clip.value.set(view.near, view.far);
      seen.span.value.set(1 / view.projectionMatrix.elements[0], 1 / view.projectionMatrix.elements[5]);
      seen.focus.value = focus;
      seen.aperture.value = aperture;
      seen.clock.value = clock;
      finish.material.uniforms.rich.value = rich ? 1 : 0;
      finish.material.uniforms.still.value = calm ? 1 : 0;
      if (rich) {
        draw(occlude, contact);
        draw(blur, soft);
      }
      let input = picture;
      levels.forEach((level, i) => {
        reduce.material.uniforms.source.value = input.texture;
        reduce.material.uniforms.first.value = i ? 0 : 1;
        draw(reduce, level);
        input = level;
      });
      smear.material.uniforms.source.value = levels[1].texture;
      smear.material.uniforms.stride.value = 1.5;
      smear.material.uniforms.first.value = 1;
      draw(smear, flare[0]);
      smear.material.uniforms.source.value = flare[0].texture;
      smear.material.uniforms.stride.value = 9;
      smear.material.uniforms.first.value = 0;
      draw(smear, flare[1]);
      renderer.autoClear = false;
      for (let i = levels.length - 1; i > 0; i--) {
        spread.material.uniforms.source.value = levels[i].texture;
        spread.material.uniforms.weight.value = 0.92;
        draw(spread, levels[i - 1]);
      }
      renderer.autoClear = true;
      draw(finish, null);
    },
    dispose() {
      triangle.dispose();
      for (const mesh of passes) mesh.material.dispose();
      picture.depthTexture.dispose();
      for (const target of [picture, contact, soft, ...flare, ...levels]) target.dispose();
    },
  };
}
