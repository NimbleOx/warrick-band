// The night behind everything: a deep dome of stars with the Milky Way
// across it, a low moon downstream with cloud drifting past it, and three
// ranges of hills with mist at their feet, warming toward the horizon as the
// festival gets louder. Drawn on a sphere round the camera.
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

      // One star at most in each cell of a grid laid over the dome.
      vec3 stars(vec3 d, float grid, float few, float size) {
        vec3 cell = floor(d * grid);
        vec3 f = fract(d * grid) - .5;
        float r = hash(cell.xy + cell.z * 17.3);
        vec3 at = .28 * (vec3(hash(cell.yz), hash(cell.zx), hash(cell.xy + 31.)) - .5) * 2.;
        float point = exp(-dot(f - at, f - at) * size);
        float mag = fract(r * 311.);
        float twinkle = .75 + .25 * sin(clock * (1. + 5. * fract(r * 71.)) + r * 300.) * (1. - still);
        vec3 tint = mix(vec3(1., .82, .62), vec3(.72, .84, 1.), fract(r * 913.));
        return tint * step(few, r) * point * twinkle * (.25 + 5. * mag * mag * mag * mag);
      }
      // Cloud on a flat ceiling, folded over itself by a slower drift.
      float cover(vec2 p) {
        vec2 q = p + vec2(clock * .006, clock * .001);
        q += .55 * vec2(noise(q * .8 + 3.), noise(q * .8 + 17.));
        float body = fbm(q * .9);
        return smoothstep(.43, .82, body + .22 * (noise(q * 7.) - .5) + .12 * (noise(q * 17.) - .5));
      }
      void main() {
        vec3 d = normalize(ray);
        float up = max(d.y, 0.);
        vec2 round2 = normalize(d.xz + 1e-5);
        float toMoon = max(dot(d, moonDir), 0.);
        vec3 color = mix(vec3(.013, .027, .062), vec3(.0022, .0052, .018), pow(up, .42));
        // The town's own light on the haze, and the moon's side of the sky.
        color += vec3(.3, .13, .055) * (.07 + .2 * glow + .1 * aloft) * exp(-up * 10.);
        color += vec3(.12, .19, .36) * (.075 * pow(toMoon, 5.) + .2 * pow(toMoon, 40.));

        // The Milky Way, high over the river.
        vec3 pole = normalize(vec3(.34, .3, .89));
        float band = dot(d, pole);
        float dust = fbm(vec2(atan(d.y, d.x) * 5., band * 9.));
        float milk = exp(-band * band * 16.) * (.35 + 1.1 * dust) * (1. - .75 * smoothstep(.45, .7, fbm(d.xy * 6. + d.z * 4.)) * exp(-band * band * 90.));
        float clear = smoothstep(.03, .38, up) * (1. - .85 * pow(toMoon, 6.));
        color += (vec3(.028, .034, .055) + vec3(.022, .012, .02) * dust) * milk * clear * (1. + .9 * outro);
        if (flip > 0.) color += (stars(d, 210., .986, 95.) + stars(d.zxy, 420., .984 - .012 * milk, 34.) * .5) * clear * 1.6;

        // Cloud, bright-edged where the moon is behind it.
        vec2 cp = d.xz / (up + .11);
        float c = cover(cp);
        vec2 toward = normalize(moonDir.xz) * .28;
        float thick = c > 0. ? cover(cp + toward) : 0.;
        float silver = exp(-thick * 2.1);
        vec3 cloud = vec3(.009, .015, .032) + vec3(.34, .43, .62) * silver * (.05 + .55 * pow(toMoon, 7.) + 1.1 * pow(toMoon, 60.))
          + vec3(.17, .075, .03) * exp(-up * 6.) * (.1 + .4 * glow);
        color = mix(color, cloud, c * .86 * smoothstep(0., .1, up) * (1. - .45 * up));

        // The moon: a pale disc with seas, larger than life.
        float off = acos(clamp(dot(d, moonDir), -1., 1.));
        float disc = smoothstep(.0318, .0308, off);
        if (disc > 0.) {
          vec2 face = (d - moonDir).zy * 31.;
          float seas = smoothstep(.42, .66, fbm(face * 1.7 + 5.3));
          float craters = noise(face * 13.) * .5 + noise(face * 27.) * .5;
          vec3 stone = mix(vec3(1., .94, .82), vec3(.5, .5, .52), seas * .75) * (.82 + .3 * craters) * sqrt(max(1. - .55 * off * off / .001, 0.));
          color = mix(color, stone * 2.1, disc * (1. - .72 * c));
        }
        color += vec3(.5, .62, .9) * (.028 * exp(-off * 9.) + .16 * exp(-off * 48.)) * (1. - .4 * c);

        // Hills, the far ones pale with moonlit air.
        vec3 haze = vec3(.012, .022, .05) + vec3(.2, .088, .035) * (.05 + .2 * glow + .08 * aloft) + vec3(.1, .14, .24) * .18 * pow(toMoon, 6.);
        for (float i = 0.; i < 3.; i++) {
          float rise = mix(.088, .034, i / 2.);
          float ridge = rise * (.25 + 1.25 * fbm(round2 * (2.1 + i * 1.3) + i * 9.)) + .006 * noise(round2 * (22. + i * 14.));
          float edge = max(fwidth(d.y), 5e-4) * 1.2;
          float inside = smoothstep(ridge + edge, ridge - edge, d.y);
          // A little light on the slopes that face the moon.
          float slope = noise(round2 * (31. + i * 12.) + d.y * 60.) * .5 + noise(round2 * 74. + d.y * 130.) * .5;
          vec3 land = mix(vec3(.013, .022, .046), vec3(.003, .005, .012), i / 2.) + vec3(.02, .028, .045) * slope * (1. - i * .4) * smoothstep(.3, 1., d.y / ridge);
          color = mix(color, mix(haze, land, smoothstep(0., rise * .85, d.y)), inside);
        }
        // Fireworks bloom on the haze around them.
        for (int i = 0; i < 4; i++) {
          vec3 to = normalize(flashAt[i].xyz - eyeAt());
          color += flashHue[i] * flashAt[i].w * (.012 + .05 * c) * pow(max(dot(d, to), 0.), 18.);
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
