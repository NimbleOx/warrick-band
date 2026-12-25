import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// The camera's own part of the picture: lamps and the sun bloom, shafts of
// light reach past whatever stands in front of the sun, and the frame is
// graded warm in the lights and violet in the shadows.
export function createFilm(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const target = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  const rays = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.7, 1.5);
  const vertexShader = /* glsl */`
    varying vec2 st;
    void main() {
      st = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }`;
  // March from each pixel towards the sun through a small copy of the
  // frame, keeping only what is bright enough to be sky around the sun.
  const shafts = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { picture: { value: target.texture }, sun: { value: new THREE.Vector3() } },
    vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D picture;
      uniform vec3 sun; // where it is on the frame, and how much of it shows
      varying vec2 st;
      void main() {
        vec2 step_ = (sun.xy - st) / 28.;
        float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
        vec2 at = st + step_ * jitter;
        vec3 sum = vec3(0.);
        float weight = 1.;
        for (int i = 0; i < 28; i++) {
          vec3 c = texture2D(picture, clamp(at, 0., 1.)).rgb;
          float near = exp(-7. * length((at - sun.xy) * vec2(1.33, 1.)));
          sum += min(max(c - 1.2, 0.), 6.) * near * weight;
          weight *= .955;
          at += step_;
        }
        gl_FragColor = vec4(sum * sun.z / 28., 1.);
      }`,
  }));
  const finish = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      picture: { value: target.texture }, rays: { value: rays.texture },
      look: { value: new THREE.Vector4(1, 0, 0, 0) }, // exposure, dust, shake x, shake y
    },
    vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D picture, rays;
      uniform vec4 look;
      varying vec2 st;
      void main() {
        vec2 uv = st + look.zw;
        // A touch of fringing towards the corners, as a long lens gives.
        vec2 off = (uv - .5) * dot(uv - .5, uv - .5) * .006;
        vec3 c = vec3(texture2D(picture, uv + off).r, texture2D(picture, uv).g, texture2D(picture, uv - off).b);
        vec3 shaft = texture2D(rays, uv).rgb;
        c += shaft * .6;
        c *= look.x * (1. - .46 * smoothstep(.2, .78, length(st - .5)));
        // Lift the shadows towards violet and keep the lights warm.
        float luma = dot(c, vec3(.2126, .7152, .0722));
        c += vec3(.012, .006, .03) * (1. - smoothstep(0., .35, luma)) * (1. - .7 * look.y);
        c = mix(c, c * vec3(1.06, 1., .9), smoothstep(.3, 1.6, luma));
        c = mix(vec3(luma), c, 1.08 - .2 * look.y);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
        gl_FragColor.rgb += (dither - .5) * .02;
      }`,
  }));
  const point = new THREE.Vector3();

  return {
    /** `sunDir` points at the sun. `look`: { exposure, dust, shake: [x, y] }. */
    render(scene, camera, width, height, sunDir, look) {
      if (target.width !== width || target.height !== height) {
        renderer.setSize(width, height, false);
        target.setSize(width, height);
        bloom.setSize(width, height);
        rays.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);

      // Shafts only while the sun is in front of the lens, fading as it leaves the frame.
      point.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
      const ahead = point.z < 1 ? 1 : 0;
      const inFrame = Math.max(0, 1 - Math.max(0, Math.max(Math.abs(point.x), Math.abs(point.y)) - 0.9) / 0.7);
      const strength = hdr ? ahead * inFrame * look.shafts : 0;
      shafts.material.uniforms.sun.value.set(point.x / 2 + 0.5, point.y / 2 + 0.5, strength);
      renderer.setRenderTarget(rays);
      if (strength > 0) shafts.render(renderer);
      else renderer.clear();
      if (hdr) bloom.render(renderer, null, target);
      finish.material.uniforms.look.value.set(look.exposure, look.dust, look.shake[0], look.shake[1]);
      renderer.setRenderTarget(null);
      finish.render(renderer);
    },
    dispose() {
      bloom.dispose();
      target.dispose();
      rays.dispose();
      shafts.material.dispose();
      shafts.dispose();
      finish.material.dispose();
      finish.dispose();
    },
  };
}
