import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const VERTEX = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

/**
 * The picture goes through four stages: a mirrored pass for the water, the
 * scene itself, shafts of light dragged out from the sun through whatever
 * stands in front of it (birds included), and a grade.
 */
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const picture = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  const reflection = new THREE.WebGLRenderTarget(4, 4, { type });
  const shaftsA = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const shaftsB = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.6, 1.9);

  // Drag the bright sky towards the sun twice, the second time with a
  // twelfth of the reach, which fills in the gaps the first one leaves.
  const drag = (first) => new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { source: { value: null }, sun: { value: new THREE.Vector2() }, reach: { value: first ? 0.92 : 0.92 / 12 } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */`
      uniform sampler2D source;
      uniform vec2 sun;
      uniform float reach;
      varying vec2 st;
      void main() {
        vec2 stride = (sun - st) * reach / 12.;
        vec3 sum = vec3(0.);
        float weight = 1., total = 0.;
        for (int i = 0; i < 12; i++) {
          vec3 c = texture2D(source, st + stride * float(i)).rgb;
          ${first ? "c = min(c, vec3(9.)) * smoothstep(1.5, 5., dot(c, vec3(.3, .5, .2)));" : ""}
          sum += c * weight;
          total += weight;
          weight *= ${first ? ".93" : ".985"};
        }
        gl_FragColor = vec4(sum / total, 1.);
      }`,
  }));
  const first = drag(true), second = drag(false);

  const finish = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      picture: { value: picture.texture }, shafts: { value: shaftsB.texture },
      strength: { value: 0 }, exposure: { value: 1 }, grain: { value: 0 }, dusk: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */`
      uniform sampler2D picture, shafts;
      uniform float strength, exposure, grain, dusk;
      varying vec2 st;
      void main() {
        vec3 c = texture2D(picture, st).rgb;
        c += texture2D(shafts, st).rgb * strength;
        c *= exposure;
        // A long lens at a low sun: the corners fall away, the shadows keep
        // a little blue and the lights stay warm.
        vec2 off = st - .5;
        c *= 1. - .5 * smoothstep(.22, .78, length(off * vec2(1., .9)));
        float luma = dot(c, vec3(.26, .6, .14));
        c = mix(vec3(luma), c, 1.16);
        // A little more shoulder and toe than the tone curve gives alone.
        c = .2 * pow(max(c, 0.) / .2, vec3(1.22));
        c += vec3(.0016, .003, .0065) * (1. + 1.5 * dusk);
        c *= mix(vec3(.96, 1., 1.07), vec3(1.05, 1., .95), smoothstep(.05, .9, luma));
        gl_FragColor = vec4(max(c, 0.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float dither = fract(52.982 * fract(dot(gl_FragCoord.xy + grain, vec2(.06711, .005837))));
        gl_FragColor.rgb += (dither - .5) * .02;
      }`,
  }));

  let width = 0, height = 0;
  const projected = new THREE.Vector3();
  return {
    reflection,
    get height() { return height; },
    resize(w, h) {
      if (w === width && h === height) return false;
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      picture.setSize(w, h);
      reflection.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      shaftsA.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      shaftsB.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      bloom.setSize(w, h);
      return true;
    },
    /** Draw the main view. `sun` is its direction; `look` holds exposure, time and how far dusk has come. */
    render(scene, camera, sun, look) {
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      // Shafts only make sense with the sun in front of the lens.
      projected.copy(camera.position).addScaledVector(sun, 1000).project(camera);
      const ahead = projected.z < 1 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(projected.x), Math.abs(projected.y)), 1.0, 1.9) : 0;
      const strength = hdr ? ahead * look.shafts : 0;
      if (strength > 0.004) {
        for (const pass of [first, second]) pass.material.uniforms.sun.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
        first.material.uniforms.source.value = picture.texture;
        renderer.setRenderTarget(shaftsA);
        first.render(renderer);
        second.material.uniforms.source.value = shaftsA.texture;
        renderer.setRenderTarget(shaftsB);
        second.render(renderer);
      }
      if (hdr) bloom.render(renderer, null, picture);
      const u = finish.material.uniforms;
      u.strength.value = strength > 0.004 ? strength : 0;
      u.exposure.value = look.exposure;
      u.grain.value = look.time * 60 % 61;
      u.dusk.value = look.dusk;
      renderer.setRenderTarget(null);
      finish.render(renderer);
    },
    dispose() {
      bloom.dispose();
      for (const target of [picture, reflection, shaftsA, shaftsB]) target.dispose();
      for (const quad of [first, second, finish]) {
        quad.material.dispose();
        quad.dispose();
      }
    },
  };
}
