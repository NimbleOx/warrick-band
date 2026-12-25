// The night behind everything: a deep blue dome with stars, a low moon
// downstream, thin moonlit cloud and two ranges of hills, warming toward the
// horizon as the festival gets louder. Drawn on a sphere round the camera.
import * as THREE from "three";
import { COMMON } from "./gl.js";

export function createSky(shared) {
  const material = new THREE.ShaderMaterial({
    uniforms: shared,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */`
      ${COMMON}
      varying vec3 ray;
      void main() {
        ray = position;
        vec3 p = position * 1800. + vec3(cameraPosition.x, 0., cameraPosition.z);
        p.y = (p.y + 2.) * flip;
        gl_Position = (projectionMatrix * viewMatrix * vec4(p, 1.)).xyww;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        float up = max(d.y, 0.);
        float turn = atan(d.z, d.x);
        vec3 color = mix(vec3(.02, .04, .1), vec3(.004, .008, .028), pow(up, .4));
        // The town's own light on the haze, and the moon's side of the sky.
        color += vec3(.3, .15, .07) * (.1 + .32 * glow) * exp(-up * 9.);
        float toMoon = max(dot(d, moonDir), 0.);
        color += vec3(.18, .25, .42) * (.07 * pow(toMoon, 4.) + .16 * pow(toMoon, 50.));

        // Stars, fewer toward the horizon and near the moon.
        vec3 cell = floor(d * 190.);
        vec3 f = fract(d * 190.) - .5;
        float r = hash(cell.xy + cell.z * 17.3);
        float star = step(.978, r) * smoothstep(.24, 0., length(f + .25 * (vec3(hash(cell.yz), hash(cell.zx), r) - .5)));
        float twinkle = .7 + .3 * sin(clock * (1. + 5. * fract(r * 71.)) + r * 300.) * (1. - still);
        color += vec3(.8, .88, 1.) * star * twinkle * (2. + 14. * fract(r * 311.) * fract(r * 311.))
          * smoothstep(.02, .3, up) * (1. - .8 * pow(toMoon, 8.));

        // Thin high cloud, silvered where it crosses the moon.
        vec2 cp = d.xz / (up + .09);
        float cloud = smoothstep(.5, .95, fbm(cp * .9 + vec2(clock * .004, 0.)) + .25 * fbm(cp * 3.1));
        color += cloud * (vec3(.012, .018, .034) + vec3(.2, .25, .34) * pow(toMoon, 14.)) * smoothstep(0., .12, up) * (1. - .6 * up);

        // The moon: a pale disc with seas, larger than life.
        float off = acos(clamp(dot(d, moonDir), -1., 1.));
        float disc = smoothstep(.0345, .0325, off);
        vec2 face = (d - moonDir).xy * 30.;
        float seas = .72 + .28 * smoothstep(.35, .7, fbm(face * 2.2 + 3.));
        color = mix(color, vec3(1., .93, .78) * 1.7 * seas * (1. - .25 * off / .034), disc * (1. - .55 * cloud));
        color += vec3(.5, .6, .85) * (.022 * exp(-off * 12.) + .1 * exp(-off * 55.));

        // Hills: a far blue range and a nearer dark one, their feet in mist.
        float ridge = .016 + .07 * fbm(vec2(turn * 2.4, 1.)) + .012 * noise(vec2(turn * 23., 4.));
        float front = .004 + .05 * fbm(vec2(turn * 3.7 + 9., 2.)) + .008 * noise(vec2(turn * 41., 7.));
        vec3 haze = vec3(.018, .03, .07) + vec3(.2, .1, .05) * (.1 + .3 * glow);
        color = mix(color, mix(haze, vec3(.009, .016, .042), smoothstep(0., .07, d.y)), smoothstep(ridge + .002, ridge - .002, d.y));
        color = mix(color, mix(haze, vec3(.004, .007, .018), smoothstep(0., .045, d.y)), smoothstep(front + .0015, front - .0015, d.y));
        // Fireworks bloom on the haze around them.
        for (int i = 0; i < 4; i++) {
          vec3 to = normalize(flashAt[i].xyz - eyeAt());
          color += flashHue[i] * flashAt[i].w * .014 * pow(max(dot(d, to), 0.), 20.);
        }
        if (d.y < 0.) color = haze;
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
