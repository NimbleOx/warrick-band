import * as THREE from "three";
import { screenVertex } from "./space.js";

// Scatter the disk, engine cores and hull glints over several angular scales
// before compressing the highlights. Filter at each reduction to keep sharp
// subpixel streamers from turning into square patches of glare.
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(1, 1, { type, samples: 2 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }));
  const plane = new THREE.PlaneGeometry(2, 2);
  function pass(uniforms, fragmentShader) {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, vertexShader: screenVertex, uniforms, fragmentShader,
    }));
    quad.frustumCulled = false;
    return quad;
  }
  const reduce = pass({ source: { value: null } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D source;
    void main() {
      vec2 d = 1.34 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1.,1.);
      vec3 sum = texture2D(source, coord).rgb * 4.;
      sum += texture2D(source, coord+d).rgb + texture2D(source, coord-d).rgb;
      sum += texture2D(source, coord+e).rgb + texture2D(source, coord-e).rgb;
      gl_FragColor = vec4(sum * .125, 1.);
    }`);
  const lens = pass({
    picture: { value: frame.texture }, focus: { value: 0 },
    blur: { value: levels.map(level => level.texture) },
  }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D picture;
    uniform float focus;
    uniform sampler2D blur[6];
    void main() {
      vec2 p = coord - .5;
      vec4 sharp = texture2D(picture, coord);
      vec3 distant = mix(texture2D(blur[0], coord).rgb, texture2D(blur[1], coord).rgb, .36);
      vec3 light = mix(sharp.rgb, distant, focus * (1. - min(1.,sharp.a)));
      light += .12 * texture2D(blur[0], coord).rgb + .11 * texture2D(blur[1], coord).rgb
             + .095 * texture2D(blur[2], coord).rgb + .085 * texture2D(blur[3], coord).rgb
             + .065 * texture2D(blur[4], coord).rgb + .061 * texture2D(blur[5], coord).rgb;
      // A narrow blue horizontal diffraction streak from very hot sources.
      vec3 streak = vec3(0.);
      for (int i = 1; i <= 8; i++) {
        vec2 offset = vec2(.0085 * float(i), 0.);
        vec3 flare = texture2D(blur[2], coord + offset).rgb + texture2D(blur[2], coord - offset).rgb;
        streak += max(vec3(0.), flare - .52) * (1. - float(i) / 9.);
      }
      light += streak * vec3(.006, .009, .014);
      light *= 1.1 - dot(p,p) * 1.34;
      vec3 rgb = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
      gl_FragColor = vec4(rgb, 1.);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
      gl_FragColor.rgb += (grain - .5) * .022;
    }`);
  return {
    resize(w, h) {
      frame.setSize(w, h);
      for (const level of levels) {
        w = Math.ceil(w / 2);
        h = Math.ceil(h / 2);
        level.setSize(w, h);
      }
    },
    render(scene, camera) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      let input = frame;
      for (const level of levels) {
        reduce.material.uniforms.source.value = input.texture;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      }
      lens.material.uniforms.focus.value = .82 * (1 - THREE.MathUtils.smoothstep(camera.position.z, 12, 29));
      renderer.setRenderTarget(null);
      renderer.render(lens, camera);
    },
    dispose() {
      plane.dispose();
      lens.material.dispose();
      reduce.material.dispose();
      frame.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
