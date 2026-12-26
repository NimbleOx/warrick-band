// The river. The town, the sky and every lantern are drawn a second time,
// mirrored in the water plane, into a half-size picture; the river then looks
// that picture up through its own ripples. A slope along the line of sight
// moves a reflection much further than one across it, which is what draws
// lights out into long vertical streaks. Bass makes the ripples steeper and
// sends rings out from the barges.
import * as THREE from "three";
import { COMMON } from "./gl.js";
import { RIVER } from "./plan.js";

// Slopes of two sets of travelling waves that tile, so the river can scroll
// through them for ever.
function ripples() {
  const size = 256;
  let seed = 4127;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sets = [0, 1].map(() => Array.from({ length: 14 }, () => {
    const angle = rng() * Math.PI * 2, k = 2 + Math.floor(rng() * 9);
    // More of the waves run with the stream than across it.
    return { kx: Math.round(Math.cos(angle) * k * 1.3), ky: Math.round(Math.sin(angle) * k * 0.8), phase: rng() * 6.283, gain: 1 / (1 + k * 0.35) };
  }));
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      sets.forEach((waves, set) => {
        let sx = 0, sy = 0;
        for (const w of waves) {
          const c = Math.cos(((w.kx * x + w.ky * y) / size) * 6.283185 + w.phase) * w.gain;
          sx += c * w.kx;
          sy += c * w.ky;
        }
        data[i + set * 2] = 128 + 127 * Math.max(-1, Math.min(1, sx / 9));
        data[i + set * 2 + 1] = 128 + 127 * Math.max(-1, Math.min(1, sy / 9));
      });
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function createWater(shared, hdr) {
  const mirror = new THREE.WebGLRenderTarget(4, 4, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
  });
  const texture = ripples();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      mirror: { value: mirror.texture },
      ripples: { value: texture },
      rings: { value: [new THREE.Vector2(-38, 7), new THREE.Vector2(-10, -8), new THREE.Vector2(-74, -3)] },
    },
    vertexShader: /* glsl */`
      varying vec3 world;
      varying float span; // tan of half the field of view
      void main() {
        world = position;
        span = 1. / projectionMatrix[1][1];
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform sampler2D mirror, ripples;
      uniform vec2 rings[3];
      varying vec3 world;
      varying float span;
      void main() {
        vec3 ray = world - cameraPosition;
        float dist = length(ray);
        vec3 v = ray / dist;
        vec2 p = world.xz;
        vec2 flow = vec2(clock * .3, 0.) * (1. - .8 * still);
        vec2 slope = (texture2D(ripples, (p - flow) * .037).rg - .5) * .45
          + (texture2D(ripples, (p - flow * 1.6) * .11 + .37).ba - .5) * .7
          + (texture2D(ripples, (p.yx + flow.yx * .7) * .33).rg - .5) * .6;
        // The barges the low instruments stand on shake rings out across the river.
        for (int i = 0; i < 3; i++) {
          vec2 out2 = p - rings[i];
          float r = length(out2);
          slope += out2 / max(r, .5) * sin(r * 1.5 - now * 7.5) * exp(-r * .055) * bass * .9 * (1. - .7 * still);
        }
        float steep = .026 + .075 * bass;
        slope *= steep;
        vec2 ahead = normalize(v.xz);
        float along = dot(slope, ahead), across = dot(slope, vec2(-ahead.y, ahead.x));
        vec2 uv = gl_FragCoord.xy / frame;
        vec2 shift = vec2(across * abs(v.y) * frame.y / frame.x, along) / span;
        // Ripples too small to see at this distance still smear the reflection.
        float foot = max(length(dFdx(p)), length(dFdy(p)));
        float smear = min(.13, steep * (.85 + 1.3 * (1. - exp(-foot * .7))) / span);
        // Eleven taps up the streak, each from a copy of the mirror soft
        // enough to cover the gap to the next.
        float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
        float level = clamp(log2(smear * .2 * frame.y * .5) + .4, 0., 2.6);
        vec3 sum = vec3(0.);
        float total = 0.;
        for (float i = -5.; i <= 5.; i++) {
          float q = (i + .5 * jitter) / 5.;
          float w = exp(-q * q * 2.2);
          vec2 at = uv + shift + vec2(0., q) * smear;
          sum += textureLod(mirror, clamp(at, .002, .998), level).rgb * w;
          total += w;
        }
        // Glitter: small facets that each show one sharp piece of the scene,
        // turned a little further than the swell beneath them.
        float close = exp(-foot * 1.6);
        vec2 fine = (texture2D(ripples, p * .61 - flow * .4).rg - .5) + (texture2D(ripples, p.yx * 1.37 + flow.yx * .5).ba - .5);
        fine *= (.05 + .07 * bass) * close * (1. - .5 * still);
        vec2 kick = vec2(dot(fine, vec2(-ahead.y, ahead.x)) * abs(v.y) * frame.y / frame.x, dot(fine, ahead)) / span;
        vec3 glint = textureLod(mirror, clamp(uv + shift * 1.3 + kick, .002, .998), clamp(level - 1.2, 0., 2.)).rgb;
        float mirrored = mix(.5, 1., pow(1. - abs(v.y), 3.));
        vec3 seen = mix(sum / total * 1.35, glint * 1.5, .22 + .33 * close);
        vec3 color = vec3(.0025, .008, .014) + seen * mirrored + auraAt(p) * .03;
        // Dark under the quay walls.
        color *= .35 + .65 * smoothstep(${RIVER.toFixed(1)}, ${(RIVER - 2.5).toFixed(1)}, abs(world.z));
        gl_FragColor = vec4(mist(color, world), 1.);
      }`,
  });
  const geometry = new THREE.PlaneGeometry(4400, RIVER * 2, 1, 1).rotateX(-Math.PI / 2).translate(600, 0, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    // Draw the mirrored town before the real one.
    reflect(renderer, scene, camera, width, height) {
      const w = Math.max(2, Math.round(width / 2)), h = Math.max(2, Math.round(height / 2));
      if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h);
      mesh.visible = false;
      shared.flip.value = -1;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, camera);
      shared.flip.value = 1;
      mesh.visible = true;
    },
    dispose() {
      mirror.dispose();
      texture.dispose();
    },
  };
}
