import * as THREE from "three";
import eclipse from "./eclipse.webp";
import { dice } from "../parts.js";

// Resolves once the skyline has been fetched, so the loading screen can wait for
// it: the texture below then comes from the browser's cache.
export const ready = new Promise((resolve) => {
  const image = new Image();
  image.onload = image.onerror = resolve;
  image.src = eclipse;
});

// Project the skyline onto the inside of a cylinder at infinity. The wings
// continue round the sides when the camera orbits, without a second sun.
export function createSky(room) {
  const city = new THREE.TextureLoader().load(eclipse);
  city.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { city: { value: city }, light: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        vec3 eye = mat3(viewMatrix) * ray;
        gl_Position = projectionMatrix * vec4(eye, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D city;
      uniform float light;
      varying vec3 ray;
      void main() {
        float a = atan(ray.x, -ray.z);
        float h = ray.y / max(length(ray.xz), 0.01);
        float u = abs(a) * 1.07;
        // Use more of the panorama away from the centre of the lens.
        u += 0.09 * smoothstep(0.13, 0.43, u);
        float wing = max(0., u - 0.5);
        u = min(u, 0.5) + abs(mod(wing, 0.52) - 0.26) - 0.26;
        vec2 uv = vec2(0.5 + sign(a) * u, 0.67 + h * 2.14);
        vec3 c = texture2D(city, uv).rgb;
        float fade = smoothstep(0., 0.19, uv.y) * (1. - smoothstep(0.905, 1.02, uv.y));
        float distanceFade = 1. - 0.6 * smoothstep(0.30, 0.60, abs(a));
        // Reconstruct a hot core for the corona. Keep the city in blue haze.
        c *= vec3(0.88, 0.80, 0.91) + 2.3 * smoothstep(0.64, 1., c.r) * smoothstep(0.28, 0.9, c.g);
        c += vec3(0.005, 0.023, 0.038) * (1. - smoothstep(0.05, 0.53, uv.y));
        gl_FragColor = vec4(light * mix(vec3(0.006, 0.016, 0.024), c, fade * distanceFade), 1.);
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  room.add(dome);

  // Drifting cinders and dust. A single draw, with soft discs and slower,
  // smaller specks in the distance.
  const rand = dice("cinders");
  const points = new THREE.BufferGeometry();
  const positions = [];
  for (let i = 0; i < 800; i++) positions.push((rand() - 0.5) * 20, rand() * 7, rand() * 11 - 8);
  points.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const dust = new THREE.Points(points, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, light: { value: 0 }, height: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float time, height;
      varying float glow;
      void main() {
        vec3 p = position;
        float seed = fract(p.x * 49.35);
        p.y = mod(p.y + (0.045 + 0.19 * seed) * time, 7.);
        p.x += 0.58 * sin(time * 0.28 + p.z + p.y);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((0.014 + seed * 0.045) * height / -view.z, 1., 10.);
        glow = smoothstep(0., 0.6, p.y) * (1. - smoothstep(5.4, 7., p.y))
             * (0.55 + 0.45 * sin(seed * 94. + time * 1.7)) * seed;
      }`,
    fragmentShader: /* glsl */`
      uniform float light;
      varying float glow;
      void main() {
        vec2 xy = gl_PointCoord - 0.5;
        float falloff = max(0., 1. - dot(xy, xy) * 4.);
        gl_FragColor = vec4(vec3(2.4, 0.78, 0.19) * glow * light, pow(falloff, 3.));
      }`,
  }));
  room.add(dust);
  return (time, light, height) => {
    dome.material.uniforms.light.value = light;
    dust.material.uniforms.light.value = light;
    dust.material.uniforms.height.value = height;
    dust.material.uniforms.time.value = time;
  };
}
