import * as THREE from "three";
import { dice } from "./geometry.js";
import trench from "./trench.webp";

// The distant canyon sits behind all the geometry. The rays in the water
// move over the crags, and the nearest suspended particles fall out of focus.
export function createSea(scene) {
  const clock = { value: 0 };
  const power = { value: 0 };
  const height = { value: 0 };
  const map = new THREE.TextureLoader().load(trench);
  map.colorSpace = THREE.SRGBColorSpace;
  const water = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, clock, power, framing: { value: new THREE.Vector2() } },
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform sampler2D map;
      uniform vec2 framing;
      uniform float clock, power;
      void main() {
        vec2 uv = .5 + (st - .5) * .935 + clamp(framing, vec2(-.032), vec2(.032));
        vec3 col = texture2D(map, uv).rgb;
        // The glow at the top also holds the picture while the WebP decodes.
        float haze = exp(-3.4 * length((uv - vec2(.31, 1.1)) * vec2(1.4, 1.)));
        col += vec3(.0, .08, .13) * haze;
        float slope = (uv.x - .29) / max(.1, 1.25 - uv.y);
        float ray = slope * 27. + clock * .13;
        float wave = sin(ray * 1.531 + 2.8 * cos(.62 * ray - clock * .08)) * cos(1.11 * ray);
        float shafts = .32 * pow(.51 + .49 * wave, 3.) + .11 * pow(.5 + .5 * sin(2.4 * ray + 1.4 * sin(1.43 * ray)), 4.);
        col *= .85 + (.38 + power * .18) * shafts * uv.y;
        gl_FragColor = vec4(col * vec3(.75, .85, 1.), 1.);
      }`,
  });
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), water);
  far.frustumCulled = false;
  far.renderOrder = -1;
  scene.add(far);

  const rng = dice(4513);
  const geo = new THREE.BufferGeometry();
  const positions = [];
  for (let i = 0; i < 5400; i++) positions.push(68 * (rng() - 0.5), 47 * rng(), 27 - 50 * rng());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const grains = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { clock, power, height },
    vertexShader: /* glsl */`
      uniform float clock, power, height;
      varying float intensity, nearLens;
      void main() {
        float seed = fract(sin(position.x * 23.687) * 2456.);
        vec3 p = position;
        p.y = mod(p.y - clock * (.09 + .16 * seed), 47.) - 23.5;
        p.x += sin(.4 * p.y + seed * 32. + clock * .31);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        nearLens = 1. - smoothstep(3., 11., -mv.z);
        gl_PointSize = max(1.3, height * (.043 + .143 * nearLens) * (.45 + seed) / max(1., -mv.z));
        intensity = (.036 + .55 * pow(seed, 5.)) * (.6 + .4 * sin(clock * .78 + seed * 87.) + .15 * power);
        intensity *= (.18 + smoothstep(-50., -6., mv.z)) * (1. - nearLens * .87);
      }`,
    fragmentShader: /* glsl */`
      varying float intensity, nearLens;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float sprite = (1. - smoothstep(.06 + .46 * nearLens, 1., r));
        gl_FragColor = vec4(.29, .78, 1., intensity * sprite);
      }`,
  });
  scene.add(new THREE.Points(geo, grains));
  return function update({ time, energy, camera, resolution }) {
    clock.value = time;
    power.value = energy;
    height.value = resolution;
    water.uniforms.framing.value.set(camera.rotation.y * -0.09, camera.rotation.x * 0.1);
  };
}
