// The camera's glass. The scene is drawn in linear light, bright paper and
// sparks well above white; a pyramid of ever smaller, softer copies spreads
// that light as bloom before the picture is graded and compressed.
import * as THREE from "three";
import { SCREEN } from "./gl.js";

export function createLens(renderer, hdr) {
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const picture = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(2, 2, { type, depthBuffer: false }));
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triangle.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const camera = new THREE.Camera();
  function pass(uniforms, fragmentShader) {
    const mesh = new THREE.Mesh(triangle, new THREE.ShaderMaterial({ uniforms, vertexShader: SCREEN, fragmentShader, depthTest: false, depthWrite: false }));
    mesh.frustumCulled = false;
    return mesh;
  }
  const reduce = pass({ source: { value: null }, first: { value: 0 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float first;
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec3 sum = texture2D(source, st).rgb * 4.;
      sum += texture2D(source, st + d).rgb + texture2D(source, st - d).rgb;
      sum += texture2D(source, st + d * vec2(1., -1.)).rgb + texture2D(source, st - d * vec2(1., -1.)).rgb;
      sum *= .125;
      if (any(isnan(sum)) || any(isinf(sum))) sum = vec3(0.);
      sum = min(sum, 40.);
      // Only what is brighter than lit stone feeds the glow, softly.
      float bright = max(sum.r, max(sum.g, sum.b));
      gl_FragColor = vec4(sum * mix(1., smoothstep(.22, 1.5, bright), first), 1.);
    }`);
  const finish = pass({
    picture: { value: picture.texture }, soft: { value: levels.map((l) => l.texture) }, calm: { value: 0 },
  }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture;
    uniform sampler2D soft[6];
    void main() {
      vec3 c = texture2D(picture, st).rgb;
      c += .15 * texture2D(soft[0], st).rgb + .12 * texture2D(soft[1], st).rgb + .1 * texture2D(soft[2], st).rgb
         + .08 * texture2D(soft[3], st).rgb + .065 * texture2D(soft[4], st).rgb + .05 * texture2D(soft[5], st).rgb;
      vec2 p = st - .5;
      c *= 1. - .62 * smoothstep(.22, .86, length(p * vec2(1., .9)));
      c *= .92;
      // Filmic shoulder, then a grade: cool shadows, warm highlights.
      c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
      float luma = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(luma), c, 1.08);
      c += vec3(-.004, .002, .012) * (1. - smoothstep(0., .3, luma));
      c *= mix(vec3(1.), vec3(1.035, 1., .95), smoothstep(.3, .9, luma));
      gl_FragColor = vec4(max(c, 0.), 1.);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grain - .5) * .016;
    }`);
  return {
    picture,
    resize(w, h) {
      picture.setSize(w, h);
      for (const level of levels) {
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
        level.setSize(w, h);
      }
    },
    // The scene has already been drawn into `picture`.
    develop() {
      let input = picture;
      levels.forEach((level, i) => {
        reduce.material.uniforms.source.value = input.texture;
        reduce.material.uniforms.first.value = i ? 0 : 1;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      });
      renderer.setRenderTarget(null);
      renderer.render(finish, camera);
    },
    dispose() {
      triangle.dispose();
      reduce.material.dispose();
      finish.material.dispose();
      picture.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
