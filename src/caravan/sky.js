import * as THREE from "three";
import { airGLSL } from "./air.js";

// The dome: a low sun, long cirrus lit from underneath, and the first
// stars. Pads and voices wash their colours through the high cloud.
export function createSky(scene, air) {
  const uniforms = {
    ...air.uniforms,
    wash: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    heaven: { value: new THREE.Vector4() }, // x: stars, y: clock, z: live brightness, w: storm overhead
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: /* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 ray;
      uniform vec3 wash[3];
      uniform vec4 heaven;
      ${airGLSL}

      float cirrus(vec2 p) {
        float n = texture2D(airNoise, p * vec2(.018, .06) + vec2(heaven.y * .0011, 0.)).r;
        n += .5 * texture2D(airNoise, p * vec2(.047, .15) + vec2(heaven.y * .002, .3)).g;
        n += .22 * texture2D(airNoise, p * vec2(.13, .37)).r;
        return n / 1.72;
      }

      void main() {
        vec3 d = normalize(ray);
        float up = max(d.y, 0.);
        vec3 col = skyColour(d);
        float toSun = dot(d, sunDir);

        // High cloud, combed out along the wind and thinning overhead.
        vec2 p = d.xz / (up + .16) * 5.;
        float veil = cirrus(p + vec2(0., 4.));
        float bands = smoothstep(.46, .72, veil) * smoothstep(.0, .09, d.y) * (1. - smoothstep(.45, .95, d.y));
        float wisps = smoothstep(.5, .9, cirrus(p * 2.3 + 9.)) * smoothstep(.02, .2, d.y) * .5;
        float cloud = clamp(bands + wisps * (1. - bands), 0., 1.);
        float under = pow(max(toSun, 0.), 2.) * .8 + .2;
        vec3 lit = glowColor * (1.5 * under) + horizon * .5;
        vec3 shade = mix(zenith, horizon, .35) * .8;
        float thick = smoothstep(.6, .85, veil);
        col = mix(col, mix(lit, shade, thick * .7), cloud * .78);
        // Three pads, three bands of the sky.
        for (int i = 0; i < 3; i++) {
          float band = exp(-pow((d.y - .2 - .17 * float(i)) / .16, 2.));
          col += wash[i] * band * (.1 + .5 * cloud + .16 * veil);
        }

        // The sun, a coin in the dust, and the light around it.
        float disc = smoothstep(.999895, .99994, toSun) * smoothstep(-.012, .004, d.y);
        float near = max(toSun, 0.);
        col += sunColor * (8. * disc + .3 * pow(near, 3000.) + .09 * pow(near, 400.) + .03 * pow(near, 40.)) * (1. - .7 * cloud);

        // Stars, a few at first.
        vec3 g = d * 190.;
        vec3 cell = floor(g);
        vec3 seed = fract(sin(vec3(dot(cell, vec3(12.99, 78.23, 37.72)), dot(cell, vec3(39.35, 11.14, 83.16)), dot(cell, vec3(73.16, 52.24, 9.15)))) * 43758.55);
        float star = 1. - smoothstep(0., .26, length(fract(g) - .5 - .3 * (seed.yzx - .5)) / (.25 + .75 * seed.x * seed.x));
        star *= step(.9, seed.z) * (.55 + .45 * sin(heaven.y * (1. + 3. * seed.y) + 40. * seed.x));
        col += vec3(.8, .86, 1.) * 2.4 * star * seed.x * heaven.x * smoothstep(.03, .3, d.y) * (1. - cloud);

        col *= 1. + .1 * heaven.z;
        vec4 dust = wall(cameraPosition, d, 6000., 1.);
        vec3 level = skyColour(normalize(vec3(d.x, .02 + .25 * up, d.z)));
        col = mix(col, mix(dust.rgb, level, hazeOver(cameraPosition, d, wallAt)), dust.a);
        // Below the horizon the dome is only haze.
        col = mix(col, skyColour(normalize(vec3(d.x, .02, d.z))), (1. - smoothstep(-.05, 0., d.y)) * (1. - dust.a));
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  return {
    /** `washes`: up to three [r, g, b, level] from the pads. */
    update({ stars, time, live, washes }) {
      uniforms.heaven.value.set(stars, time, live, 0);
      for (let i = 0; i < 3; i++) {
        const w = washes[i];
        if (w) uniforms.wash.value[i].set(w[0], w[1], w[2]).multiplyScalar(w[3]);
        else uniforms.wash.value[i].set(0, 0, 0);
      }
    },
  };
}
