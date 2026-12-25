// One material for the whole town. Moonlight from downstream rims the roofs,
// the lamps along the quays and streets pool on the stone, the windows are
// drawn from each wall's own metres, and every big shell lights the lot.
import * as THREE from "three";
import { COMMON } from "./gl.js";
import { QUAY, RIVER } from "./plan.js";
import { buildTown } from "./town.js";

export function createCity(shared) {
  const { geometry, lamps } = buildTown();
  const material = new THREE.ShaderMaterial({
    uniforms: shared,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${COMMON}
      attribute vec4 paint;
      varying vec3 world, norm;
      varying vec2 st;
      varying vec4 ink;
      void main() {
        world = position;
        norm = normal;
        st = uv;
        ink = paint;
        gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y * flip, position.z, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec3 world, norm;
      varying vec2 st;
      varying vec4 ink;

      // The lamp posts stand every nine metres along both quays, with a string
      // of lanterns from each to the house fronts. The streets behind are lit
      // by strings close enough together to count as a line of light.
      vec3 lamps(vec3 p, vec3 n, float above) {
        const vec3 warm = vec3(1., .55, .22);
        vec3 sum = vec3(0.);
        float side = p.z < 0. ? -1. : 1.;
        float az = abs(p.z);
        if (az < ${(RIVER + 30).toFixed(1)}) {
          float lx = (floor(p.x / 9.) + .5) * 9.;
          for (float k = -1.; k <= 1.; k++) {
            for (float j = 0.; j < 2.; j++) {
              vec3 d = vec3(lx + 9. * k, ${(QUAY + 4.05).toFixed(2)} - j * .4, side * (${(RIVER + 0.8).toFixed(1)} + j * 4.6)) - p;
              float r2 = dot(d, d);
              sum += warm * (1.5 - j * .7) * (max(dot(n, d) * inversesqrt(r2), 0.) * .85 + .15) / (1. + r2 * .1);
            }
          }
        }
        float row = clamp(floor((az - 39.5) / 17.), 0., 6.);
        vec2 d = vec2(48. + 17. * row + (row > 5. ? 6. : 0.) - az, 5.7 - above);
        float r2 = dot(d, d);
        float lit = smoothstep(-350., -320., p.x) * smoothstep(540., 510., p.x);
        sum += warm * .55 * lit * (max(dot(n.zy * vec2(side, 1.), d) * inversesqrt(r2), 0.) * .8 + .2) / (1. + r2 * .34);
        return sum * (.8 + .45 * glow);
      }

      // How much of a pattern survives when one repeat of it covers this
      // fraction of a pixel. A face seen edge-on has no usable derivative
      // (the mirrored pass meets a few): draw it plain.
      float sharp(float covered) {
        float f = clamp(1.7 - covered * 1.7, 0., 1.);
        return isnan(f) ? 0. : f;
      }

      void main() {
        float kind = ink.x, seed = ink.y, above = ink.z;
        vec3 view = normalize(eyeAt() - world);
        vec3 n = normalize(norm);
        // Nothing under the water is mirrored, and the mirror never looks up
        // at the underside of the ground.
        if (flip < 0. && (world.y < .03 || (dot(n, view) < 0. && (kind > 4.5 && kind < 5.5 || n.y > .99)))) discard;
        if (dot(n, view) < 0.) n = -n;
        vec3 albedo, emit = vec3(0.);
        float sheen = 0.;

        if (kind < .5) {
          // Plaster between dark timbers, darker toward the eaves.
          albedo = mix(vec3(.13, .11, .1), vec3(.25, .21, .18), hash(vec2(seed * 91., 3.)));
          vec2 g = st / vec2(1.75, 3.);
          vec2 id = floor(g), f = fract(g);
          float shop = id.y < .5 ? 1. : 0.;
          // Dark timbers: a beam at every floor, a post between the windows
          // and a brace across some of the panels.
          float crisp = sharp(max(fwidth(g.x), fwidth(g.y)) * 6.);
          float timber = max(smoothstep(.07, .05, f.y), smoothstep(.045, .03, abs(f.x - .5) - .455));
          float brace = step(.72, hash(id + seed * 37.)) * smoothstep(.035, .02, abs(f.x - f.y * .6 - .2)) * step(f.y, .3);
          albedo *= (1. - .62 * max(timber, brace) * crisp) * (.86 + .28 * noise(st * 2.3 + seed * 40.) * crisp);
          albedo *= .65 + .35 * smoothstep(0., 1.1, st.y);
          float r = hash(id + seed * 517.3);
          float on = step(r, .4 + .28 * shop + .08 * glow);
          vec2 lo = mix(vec2(.2, .28), vec2(.1, .1), shop), hi = mix(vec2(.8, .78), vec2(.9, .84), shop);
          vec2 w = smoothstep(lo, lo + .035, f) * smoothstep(hi, hi - .035, f);
          float pane = w.x * w.y * step(0., st.y);
          vec2 lattice = abs(fract((f - lo) / (hi - lo) * vec2(3., 4.)) - .5);
          float glass = smoothstep(.36, .44, max(lattice.x, lattice.y));
          vec3 tint = mix(vec3(1., .46, .14), vec3(1., .76, .42), hash(id.yx + seed * 77.1));
          float flicker = .9 + .1 * sin(clock * (1.5 + 3. * r) + r * 90.) * (1. - still);
          float bright = (.9 + 2.2 * hash(id + seed * 13.7)) * flicker;
          // Far away a window is smaller than a pixel: show the wall's average instead.
          float fine = sharp(max(fwidth(g.x), fwidth(g.y)) * 2.);
          float paneArea = mix(.3, .58, shop);
          // Lit windows spill a little onto the wall round them.
          vec2 away = max(max(lo - f, f - hi), 0.) * vec2(1.75, 3.);
          vec3 spill = tint * on * (1. - pane) * exp(-length(away) * 3.2) * .1 * crisp;
          emit = mix(vec3(1., .6, .28) * 1.1 * paneArea * (.4 + .28 * shop) * step(0., st.y) * (.25 + 1.1 * hash(vec2(seed * 211., id.y))),
            tint * bright * pane * on * (1. - .72 * glass) + spill * bright, fine);
          albedo *= 1. - fine * pane * (1. - on) * .7;
        } else if (kind < 1.5) {
          // Glazed tiles in courses, catching the moon.
          float course = fract(st.y / .44);
          float tile = fract(st.x / .3 + .5 * floor(st.y / .44));
          float fine = sharp(fwidth(st.y / .44) * 1.3);
          albedo = vec3(.07, .09, .135) * (.75 + .5 * hash(vec2(seed * 31., 5.)));
          albedo *= mix(1., (.62 + .5 * course) * (.86 + .28 * smoothstep(.0, .2, abs(tile - .5))), fine);
          sheen = 1.;
        } else if (kind < 2.5) {
          // Dressed stone.
          vec2 g = st / vec2(1.3, .62);
          g.x += .5 * floor(g.y);
          vec2 f = fract(g);
          float fine = sharp(fwidth(g.y) * 1.5);
          float mortar = smoothstep(.0, .05, f.x) * smoothstep(.0, .09, f.y);
          albedo = vec3(.15, .15, .165) * (.7 + .5 * seed) * mix(1., (.8 + .35 * hash(floor(g))) * (.55 + .45 * mortar), fine);
          sheen = .25;
          // Weed and damp at the waterline.
          albedo *= .45 + .55 * smoothstep(.1, 1.4, world.y);
        } else if (kind < 3.5) {
          albedo = vec3(.11, .075, .055) * (.7 + .6 * seed);
        } else if (kind < 4.5) {
          float c = fract(seed * 7.13);
          albedo = c < .3 ? vec3(.03, .04, .09) : c < .55 ? vec3(.1, .03, .035) : c < .75 ? vec3(.1, .07, .035) : vec3(.06, .06, .065);
          albedo *= .5 + .6 * smoothstep(0., 1.7, above);
        } else if (kind < 5.5) {
          albedo = vec3(.05, .052, .05) * (.8 + .4 * noise(world.xz * .12));
        } else if (kind > 6.5) {
          // Leaves: dark, mottled, and a little translucent to the lamps below.
          albedo = vec3(.035, .06, .03) * (.6 + .9 * noise(world.xz * 2.1 + world.y * 1.7 + seed * 30.));
          n = normalize(n + vec3(0., .5, 0.));
        } else {
          // Paper: banners, cabin screens and the pavilion's clerestory.
          float c = fract(seed * 5.37);
          vec3 tint = c < .4 ? vec3(1., .2, .12) : c < .75 ? vec3(1., .56, .2) : vec3(1., .8, .52);
          vec2 lattice = abs(fract(st * vec2(.8, 1.1) + .5) - .5);
          float frame = st.x > 1.01 ? smoothstep(.03, .09, min(lattice.x, lattice.y)) : 1.;
          albedo = vec3(.3);
          emit = tint * ink.w * (2.4 + 1.4 * glow) * (.35 + .65 * frame);
        }

        vec3 light = vec3(.5, .62, .95) * .32 * max(dot(n, moonDir), 0.);
        light += vec3(.048, .072, .135) * (.35 + .65 * max(n.y, 0.));
        light += lamps(world, n, above);
        // The sky lanterns overhead warm whatever faces up, more as the sky fills.
        light += vec3(1., .56, .26) * (.03 * glow + .13 * aloft) * (.25 + .75 * max(n.y, 0.));
        vec3 shine = vec3(0.);
        for (int i = 0; i < 4; i++) {
          vec3 d = flashAt[i].xyz - world;
          float r2 = dot(d, d);
          vec3 to = d * inversesqrt(r2);
          float power = flashAt[i].w / (1. + r2 * .0007);
          light += flashHue[i] * power * (max(dot(n, to), 0.) * .8 + .2);
          shine += flashHue[i] * power * pow(max(dot(reflect(-to, n), view), 0.), 14.) * sheen;
        }
        vec3 color = albedo * light + emit;
        // Wet tiles and worn stone throw the moon back along the roofs.
        float grazing = pow(1. - max(dot(n, view), 0.), 4.);
        color += sheen * (vec3(.62, .74, 1.) * (.13 * pow(max(dot(reflect(-moonDir, n), view), 0.), 30.) + .02 * grazing) + shine * .25);
        color = mist(color, world);
        gl_FragColor = vec4(any(isnan(color)) ? vec3(0.) : color, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, lamps };
}
