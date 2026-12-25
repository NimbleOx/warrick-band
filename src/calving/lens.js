import * as THREE from "three";
import { screenTriangle } from "./glsl.js";

const vertexShader = /* glsl */`
  varying vec2 st;
  void main() {
    st = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// The camera's glass: bright things (cracks, the lamp, the foot of a
// ribbon) spill light over several scales before the picture is graded.
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
  const triangle = screenTriangle();
  const camera = new THREE.Camera();
  function pass(uniforms, fragmentShader) {
    const mesh = new THREE.Mesh(triangle, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader, fragmentShader }));
    mesh.frustumCulled = false;
    return mesh;
  }
  const reduce = pass({ source: { value: null }, knee: { value: 0 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float knee;
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1., 1.);
      vec3 sum = texture2D(source, st).rgb * 4.;
      sum += texture2D(source, st + d).rgb + texture2D(source, st - d).rgb;
      sum += texture2D(source, st + e).rgb + texture2D(source, st - e).rgb;
      sum *= .125;
      // Only what is brighter than lit snow feeds the glow.
      float peak = max(sum.r, max(sum.g, sum.b));
      sum *= mix(1., smoothstep(.35, 1.6, peak), knee);
      gl_FragColor = vec4(min(sum, vec3(60.)), 1.);
    }`);
  const grade = pass({
    picture: { value: frame.texture },
    blur: { value: levels.map((level) => level.texture) },
    exposure: { value: 1 },
  }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture;
    uniform sampler2D blur[6];
    uniform float exposure;
    void main() {
      vec3 light = texture2D(picture, st).rgb;
      vec3 glow = .3 * texture2D(blur[0], st).rgb + .26 * texture2D(blur[1], st).rgb + .22 * texture2D(blur[2], st).rgb
        + .2 * texture2D(blur[3], st).rgb + .17 * texture2D(blur[4], st).rgb + .15 * texture2D(blur[5], st).rgb;
      // A faint horizontal streak from the very brightest points.
      vec3 streak = vec3(0.);
      for (int i = 1; i <= 7; i++) {
        vec2 offset = vec2(.011 * float(i), 0.);
        streak += (texture2D(blur[2], st + offset).rgb + texture2D(blur[2], st - offset).rgb) * (1. - float(i) / 8.);
      }
      light += glow * .62 + streak * vec3(.012, .016, .022);
      vec2 p = st - .5;
      light *= exposure * (1.06 - dot(p, p) * 1.15);
      // Lift the shadows a touch towards blue, then a filmic shoulder.
      light += vec3(.0008, .0014, .003);
      vec3 rgb = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
      // A little more colour and a firmer curve than the tone map alone.
      rgb = mix(vec3(dot(rgb, vec3(.2126, .7152, .0722))), rgb, 1.12);
      rgb = clamp(mix(rgb, rgb * rgb * (3. - 2. * rgb), .3), 0., 1.);
      gl_FragColor = vec4(rgb, 1.);
      #include <colorspace_fragment>
      float grainy = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grainy - .5) * .02;
    }`);
  return {
    frame,
    exposure: grade.material.uniforms.exposure,
    resize(w, h) {
      frame.setSize(w, h);
      for (const level of levels) {
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
        level.setSize(w, h);
      }
    },
    /** Call after the scene has been drawn into `frame`. */
    finish() {
      let input = frame;
      levels.forEach((level, i) => {
        reduce.material.uniforms.source.value = input.texture;
        reduce.material.uniforms.knee.value = i ? 0 : 1;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      });
      renderer.setRenderTarget(null);
      renderer.render(grade, camera);
    },
    dispose() {
      triangle.dispose();
      reduce.material.dispose();
      grade.material.dispose();
      frame.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
