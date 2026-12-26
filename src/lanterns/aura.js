// What the lanterns do to the town beneath them. Every lantern in the sky is
// splatted from above into a small map of the river and its banks, wide and
// faint when it is high, tight and bright when it has just been let go. The
// town, the crowd and the haze read the map as light, so a street warms in
// whatever colour is passing over it.
import * as THREE from "three";
import { GLSL } from "./flight.js";
import { COMMON } from "./gl.js";

export function createAura(shared, hdr) {
  const target = new THREE.WebGLRenderTarget(240, 96, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false });
  shared.aura.value = target.texture;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared, span: { value: 1 } },
    vertexShader: /* glsl */`
      ${COMMON}
      ${GLSL}
      uniform float span;
      attribute vec3 origin;
      attribute vec4 note, tint;
      attribute float power;
      varying vec2 q;
      varying vec3 hue;
      void main() {
        vec4 at = flight(origin, note, now, span, outro);
        float high = max(at.y - 4., 0.);
        float wide = 7. + high * .55;
        q = position.xy;
        hue = mix(tint.rgb, vec3(1., .6, .3), .25) * at.w * power * note.z * 9. / (wide * wide);
        vec2 p = (at.xz + position.xy * wide * 2. - auraBox.xy) / auraBox.zw;
        gl_Position = vec4(p * 2. - 1., 0., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 q;
      varying vec3 hue;
      void main() {
        float r = dot(q, q);
        gl_FragColor = vec4(hue * exp(-r * 4.) * (1. - smoothstep(.6, 1., r)), 1.);
      }`,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
  });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const camera = new THREE.Camera();
  return {
    // `geometry` is the cards' own, with its count already set.
    draw(renderer, geometry, span, some) {
      mesh.geometry = geometry;
      mesh.visible = some;
      material.uniforms.span.value = span;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
    },
    dispose() {
      material.dispose();
      target.dispose();
    },
  };
}
