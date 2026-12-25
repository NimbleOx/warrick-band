import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Render in half-float so a struck chime can be far brighter than the brass
// around it, let the bloom spread that light, then grade and tone-map once.
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const target = new THREE.WebGLRenderTarget(4, 4, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4 });
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.7, 1.15);
  const finish = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { picture: { value: target.texture }, warmth: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D picture;
      uniform float warmth;
      varying vec2 st;
      void main() {
        vec3 c = texture2D(picture, st).rgb;
        vec2 p = st - .5;
        c *= 1. - .62 * smoothstep(.24, .82, length(p * vec2(1., 1.12)));
        // Cool shadows, warm highlights: lamplight against the daylight.
        float luma = dot(c, vec3(.2126, .7152, .0722));
        c = mix(c * vec3(.9, .98, 1.1), c * vec3(1.08 + .05 * warmth, 1., .9), smoothstep(.04, .7, luma));
        gl_FragColor = vec4(c + vec3(.0012, .0014, .002), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
        gl_FragColor.rgb += (dither - .5) * .016;
      }`,
  }));
  return {
    warmth: finish.material.uniforms.warmth,
    render(scene, camera, width, height) {
      if (target.width !== width || target.height !== height) {
        renderer.setSize(width, height, false);
        target.setSize(width, height);
        bloom.setSize(width, height);
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      if (hdr) bloom.render(renderer, null, target);
      renderer.setRenderTarget(null);
      finish.render(renderer);
    },
    dispose() {
      bloom.dispose();
      target.dispose();
      finish.material.dispose();
      finish.dispose();
    },
  };
}
