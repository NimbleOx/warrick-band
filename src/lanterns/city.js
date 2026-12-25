// The town and everyone in it, under one light: the moon and its shadows,
// the lamps along the quays, the shop fronts, the lanterns passing overhead
// (aura.js) and every big shell. The same material paints the buildings and
// the scattered props. Walls, tiles, stone and cloth are drawn from metres
// along each surface, with relief; wet paving mirrors the lamps and shops.
import * as THREE from "three";
import { COMMON, MOON } from "./gl.js";
import { QUAY, RIVER } from "./plan.js";
import { createProps, MIRRORED, SEEN } from "./props.js";
import { buildTown } from "./town.js";

const VERTEX = /* glsl */`
  ${COMMON}
  attribute vec3 st;
  attribute vec4 paint;
  #ifdef SCATTERED
    attribute vec4 place, turn;
  #endif
  varying vec3 world, norm, metres;
  varying vec4 hand; // a lantern this person holds: where, and how bright
  varying float open;
  flat varying vec4 ink; // material, seed, glow, whose it is
  void main() {
    vec3 p = position;
    norm = normal;
    metres = st;
    open = paint.w;
    ink = vec4(floor(paint.x * 255. + .5), paint.y, paint.z, 0.);
    hand = vec4(0.);
    #ifdef SCATTERED
      float sort = floor(turn.w + .01), holds = fract(turn.w + .01);
      ink.w = turn.z;
      if (sort == 1.) {
        // People shift their weight.
        float sway = smoothstep(.2, 1.6, p.y) * (1. - still);
        p.x += .018 * sway * sin(clock * (.6 + .5 * turn.z) + turn.z * 60.);
        p.z += .024 * sway * sin(clock * (.45 + .4 * turn.z) + turn.z * 91.);
      } else if (sort == 2. && ink.x > 6.5) {
        // Leaves move on the breeze, the ends of the fronds most.
        float gust = .5 + .5 * sin(clock * .37 + place.x * .06);
        float loose = (.3 + smoothstep(4.5, 1.5, p.y)) * (.4 + .8 * gust) * (1. - still);
        p.x -= loose * (.07 + .09 * sin(clock * 1.3 + p.z * 1.7 + turn.z * 40.));
        p.z += loose * .06 * sin(clock * 1.7 + p.x * 2.1 + turn.z * 70.);
      }
      vec3 lamp = holds > .4 ? vec3(.42, 1.86, 0.) : vec3(.47, .95, .12);
      mat2 spin = mat2(turn.x, turn.y, -turn.y, turn.x);
      p.xz = spin * p.xz;
      norm.xz = spin * norm.xz;
      lamp.xz = spin * lamp.xz;
      p = p * place.w + place.xyz;
      metres.z *= place.w;
      if (holds > .1) hand = vec4(lamp * place.w + place.xyz, holds > .4 ? .55 : .8);
    #endif
    world = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p.x, p.y * flip, p.z, 1.);
  }`;

const FRAGMENT = /* glsl */`
  ${COMMON}
  uniform sampler2D moonMap;
  uniform mat4 moonView;
  varying vec3 world, norm, metres;
  varying vec4 hand;
  varying float open;
  flat varying vec4 ink;

  // How much of a pattern survives when one repeat of it covers this
  // fraction of a pixel. A face seen edge-on has no usable derivative
  // (the mirrored pass meets a few): draw it plain.
  float sharp(float covered) {
    float f = clamp(1.7 - covered * 1.7, 0., 1.);
    return isnan(f) ? 0. : f;
  }
  float grainOf(vec2 p) { return fract(52.982 * fract(dot(p, vec2(.06711056, .00583715)))); }

  float moonlit(vec3 p, vec3 n) {
    vec4 at = moonView * vec4(p + n * .12 + moonDir * .1, 1.);
    vec3 q = at.xyz * .5 + .5;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return .75;
    float a = grainOf(gl_FragCoord.xy) * 6.2832, sum = 0.;
    vec2 texel = 1.4 / vec2(textureSize(moonMap, 0));
    for (float i = 0.; i < 8.; i++) {
      float r = sqrt((i + .5) / 8.) * 1.6;
      vec2 o = vec2(cos(a + i * 2.4), sin(a + i * 2.4)) * r * texel;
      sum += step(q.z, texture2D(moonMap, q.xy + o).r);
    }
    return sum / 8.;
  }

  const vec3 WARMTH = vec3(1., .5, .19);
  float bank(vec3 p) { return p.z < 0. ? -1. : 1.; }
  vec3 post(vec3 p, float k) {
    return vec3((floor(p.x / 9.) + .5 + k) * 9., ${(QUAY + 4.05).toFixed(2)}, bank(p) * ${(RIVER + 0.8).toFixed(1)});
  }

  // The lamp posts stand every nine metres along both quays, with a string
  // of lanterns from each to the house fronts. Shop fronts and stalls light
  // the inner half of the promenade. The streets behind are lit by strings
  // close enough together to count as a line of light.
  vec3 lamps(vec3 p, vec3 n, float above, float wrap) {
    vec3 sum = vec3(0.);
    float side = bank(p);
    float az = abs(p.z);
    if (az < ${(RIVER + 30).toFixed(1)}) {
      for (float k = -1.; k <= 1.; k++) {
        for (float j = 0.; j < 2.; j++) {
          vec3 d = post(p, k) + vec3(0., -.5 * j, side * j * 4.6) - p;
          float r2 = dot(d, d);
          sum += WARMTH * (1.9 - j * 1.) * max((dot(n, d) * inversesqrt(r2) + wrap) / (1. + wrap), 0.) / (1. + r2 * .13);
        }
      }
      // Light spilling from the shops, strongest low down and close in.
      float in2 = max(33.2 - az, 0.);
      vec3 toShop = normalize(vec3(0., .9 - above * .4, side * 1.6));
      sum += vec3(1., .54, .22) * .95 * max((dot(n, toShop) + wrap) / (1. + wrap), 0.) * exp(-in2 * .42) * exp(-max(above - 2.4, 0.) * 1.1) * step(az, 33.6);
    }
    float row = clamp(floor((az - 39.5) / 17.), 0., 6.);
    vec2 d = vec2(48. + 17. * row + (row > 5. ? 6. : 0.) - az, 5.7 - above);
    float r2 = dot(d, d);
    float lit = smoothstep(-350., -320., p.x) * smoothstep(540., 510., p.x) * smoothstep(33., 40., az);
    sum += WARMTH * .75 * lit * (max(dot(n.zy * vec2(side, 1.), d) * inversesqrt(r2), 0.) * .8 + .2) / (1. + r2 * .3);
    // On the bridges the lamps stand along both parapets.
    if (az < ${RIVER.toFixed(1)} && p.y > 2.) sum += WARMTH * .55 * (.4 + .6 * max(n.y, 0.)) * exp(-max(above - 2.6, 0.) * .6);
    // Floodlights at the waterline wash up the piers and arches.
    if (az < ${(RIVER + 3).toFixed(1)}) sum += vec3(1., .47, .17) * (1. - abs(n.y)) * (.85 * exp(-max(p.y, 0.) * .3) + .14) * smoothstep(-.5, .6, p.y);
    return sum * (.72 + .45 * glow);
  }

  // What a wet stone sees along r: the sky, the moon, the lamps drawn out
  // into streaks, and the lit fronts of the houses.
  vec3 gleam(vec3 p, vec3 r, float moon) {
    vec3 sum = mix(vec3(.05, .05, .07), vec3(.008, .016, .045), sqrt(max(r.y, 0.)));
    sum += vec3(.75, .85, 1.) * 3. * pow(max(dot(r, moonDir), 0.), 260.) * moon;
    float side = bank(p);
    for (float k = -1.; k <= 2.; k++) {
      vec3 l = post(p, k * sign(r.x + 1e-4)) - p;
      float t = max(dot(l, r), 0.);
      vec3 miss = r * t - l;
      float wide = .16 + t * .012;
      sum += WARMTH * 5. * exp(-dot(miss.xz, miss.xz) / (wide * wide) - miss.y * miss.y * .55) * step(.01, t);
    }
    float toFront = (side * 33.6 - p.z) / (abs(r.z) < 1e-3 ? 1e-3 : r.z);
    if (toFront > 0. && toFront < 70.) {
      vec3 h = p + r * toFront;
      float up = h.y - ${QUAY.toFixed(1)};
      vec2 g = vec2(h.x / 1.75, up / 3.);
      vec2 id = floor(g), f = fract(g);
      float blur = min(.45, .06 + toFront * .012);
      float pane = smoothstep(.15 - blur * .3, .15 + blur, f.x) * smoothstep(.85 + blur * .3, .85 - blur, f.x)
        * smoothstep(.1, .1 + blur * .7, f.y) * smoothstep(.9, .9 - blur * .7, f.y);
      float on = id.y < .5 ? .8 : step(hash(id + 4.), .36);
      sum += vec3(1., .5, .18) * 1.5 * pane * on * smoothstep(13., 4., up) * exp(-toFront * .03);
    }
    return sum;
  }

  // A shop, or a room, behind its window: a box with shelves along the back,
  // a warm light under the ceiling and now and then somebody in it.
  vec3 room(vec2 f, vec3 dir, float key, float shop) {
    vec3 r = vec3(dir.x / 1.75, dir.y / 3., max(dir.z, .05) / 2.4);
    vec3 o = vec3(f, 0.);
    vec3 to = vec3(((r.x > 0. ? 1. : 0.) - o.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x), ((r.y > 0. ? 1. : 0.) - o.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y), 1. / r.z);
    float t = min(to.x, min(to.y, to.z));
    vec3 h = o + r * t;
    vec3 light = vec3(.3 + .4 * fract(key * 7.), .82, .45);
    vec3 off = (h - light) * vec3(1.75, 3., 2.4);
    float lit = 1. / (.35 + dot(off, off) * .55);
    vec3 color;
    if (t == to.z) {
      vec2 s = h.xy * vec2(9., 7.);
      vec2 id = floor(s), q = fract(s);
      float shelf = step(.12, q.y);
      float jar = shelf * step(abs(q.x - .5), .22 + .2 * hash(id + key * 50.)) * step(q.y, .4 + .55 * hash(id.yx + key * 31.));
      vec3 goods = .35 + .65 * vec3(hash(id + key * 9.), hash(id + key * 17. + 3.), hash(id + key * 23. + 7.));
      color = mix(vec3(.34, .2, .1), goods * vec3(1., .72, .5), jar) * (.55 + .45 * shelf);
    } else if (t == to.y) color = r.y > 0. ? vec3(.3, .18, .09) : vec3(.42, .27, .15);
    else color = vec3(.55, .36, .2);
    color *= lit * vec3(1., .66, .34) * 2.3;
    color += vec3(1., .7, .36) * 3. * smoothstep(.02, .0, length((o.xy + r.xy * (light.z / r.z) - light.xy) * vec2(1.75, 3.)) - .12) * step(light.z / r.z, t);
    // The keeper, a dark shape against the shelves.
    if (fract(key * 13.7) < .55) {
      float mid = .55 / r.z;
      vec2 q = (o.xy + r.xy * mid - vec2(.25 + .5 * fract(key * 29.), 0.)) * vec2(1.75, 3.);
      float body = min(length(q - vec2(0., 1.52)) - .12, max(length(vec2(q.x, max(q.y - 1.1, 0.))) - .24, -q.y));
      if (mid < t) color *= mix(.12, 1., smoothstep(-.01, .03, body));
    }
    return color * mix(.8, 1.15, shop);
  }

  void main() {
    float kind = ink.x, seed = ink.y, above = metres.z;
    vec2 st = metres.xy;
    vec3 toEye = eyeAt() - world;
    float dist = length(toEye);
    vec3 view = toEye / dist;
    vec3 dx = dFdx(world), dy = dFdy(world);
    vec3 plane = cross(dx, dy);
    float area = dot(plane, plane);
    plane = area > 0. && !any(isnan(plane)) ? plane * inversesqrt(area) : view;
    if (dot(plane, view) < 0.) plane = -plane;
    // Nothing under the water is mirrored, and the mirror never looks up
    // at the underside of the ground.
    if (flip < 0. && (world.y < .03 || ((kind == 5. || kind == 11.) && norm.y * view.y < 0.))) discard;
    vec3 n = normalize(norm);
    if (any(isnan(n))) n = plane;
    if (dot(n, plane) < 0.) n = -n;
    vec3 flat_ = n;
    // The directions in which the pattern runs along the surface.
    vec2 sx = dFdx(st), sy = dFdy(st);
    float turnOver = sx.x * sy.y - sx.y * sy.x;
    vec3 T = (dx * sy.y - dy * sx.y) * sign(turnOver), B = (dy * sx.x - dx * sy.x) * sign(turnOver);
    float lt = dot(T, T), lb = dot(B, B);
    T = lt > 1e-12 ? T * inversesqrt(lt) : vec3(0.);
    B = lb > 1e-12 ? B * inversesqrt(lb) : vec3(0.);
    if (any(isnan(T)) || any(isnan(B))) T = B = vec3(0.);
    vec2 tilt = vec2(0.); // the slope of the relief along T and B

    vec3 albedo = vec3(.2), emit = vec3(0.);
    float gloss = 0., sheen = 0., wrap = .12, thin = 0., wet = 0.;
    float shade = open;

    if (kind == 0.) {
      // Lime plaster between dark timbers, stained toward the ground.
      vec3 lime = mix(vec3(.2, .16, .125), vec3(.36, .3, .235), hash(vec2(seed * 91., 3.)));
      lime = mix(lime, vec3(.26, .13, .085), step(.8, hash(vec2(seed * 41., 8.))));
      vec2 g = st / vec2(1.75, 3.);
      vec2 id = floor(g), f = fract(g);
      float shop = id.y < .5 ? 1. : 0.;
      float crisp = sharp(max(fwidth(g.x), fwidth(g.y)) * 6.);
      float beam = smoothstep(.055, .045, f.y), stud = smoothstep(.035, .025, abs(f.x - .5) - .462);
      float brace = step(.7, hash(id + seed * 37.)) * smoothstep(.03, .02, abs(f.x - f.y * .6 - .2)) * step(f.y, .28) * (1. - shop);
      float timber = max(max(beam, stud), brace);
      float grime = noise(st * vec2(1.1, .35) + seed * 40.) * .6 + noise(st * 5. + seed * 9.) * .4;
      albedo = mix(lime * (.6 + .6 * mix(.5, grime, crisp)), vec3(.055, .032, .021) * (.7 + .6 * noise(st * vec2(3., 30.))), timber * crisp);
      albedo *= .55 + .45 * smoothstep(0., 1.6, st.y);
      tilt = crisp * vec2(noise(st * 7. + 3.) - .5, noise(st * 7. + 9.) - .5) * .25 * (1. - timber);
      float r = hash(id + seed * 517.3);
      float on = step(r, .3 + .42 * shop + .08 * glow);
      vec2 lo = mix(vec2(.2, .28), vec2(.1, .1), shop), hi = mix(vec2(.8, .78), vec2(.9, .84), shop);
      vec2 w = smoothstep(lo, lo + .02, f) * smoothstep(hi, hi - .02, f);
      float pane = w.x * w.y * step(0., st.y);
      vec2 inPane = (f - lo) / (hi - lo);
      vec2 lattice = abs(fract(inPane * mix(vec2(4., 5.), vec2(3., 2.), shop)) - .5);
      float bars = smoothstep(.41, .455, max(lattice.x, lattice.y)) * mix(1., step(.72, inPane.y), shop);
      vec3 tint = mix(vec3(1., .4, .11), vec3(1., .64, .3), hash(id.yx + seed * 77.1));
      float flicker = .92 + .08 * sin(clock * (1.5 + 3. * r) + r * 90.) * (1. - still);
      float bright = (.55 + 1.5 * hash(id + seed * 13.7)) * flicker;
      // Far away a window is smaller than a pixel: show the wall's average instead.
      float fine = sharp(max(fwidth(g.x), fwidth(g.y)) * 2.);
      float paneArea = mix(.3, .58, shop);
      // Lit windows spill a little onto the wall round them.
      vec2 away = max(max(lo - f, f - hi), 0.) * vec2(1.75, 3.);
      vec3 spill = tint * on * (1. - pane) * exp(-length(away) * 3.4) * .16 * crisp;
      // Upstairs the light comes through paper, brightest near its lamp, and
      // someone's shadow falls on it here and there.
      vec2 lampAt = vec2(.3 + .4 * fract(r * 37.), .35 + .3 * fract(r * 53.));
      vec3 paper = tint * (.35 + 1.5 * exp(-dot(inPane - lampAt, inPane - lampAt) * 3.2));
      vec2 who = (inPane - vec2(.35 + .3 * fract(r * 91.), 0.)) * vec2(1.05, 1.5);
      float figure = min(length(who - vec2(0., .78)) - .13, length(vec2(who.x, max(who.y - .42, 0.))) - .26);
      if (fract(r * 211.) < .3) paper *= mix(.22, 1., smoothstep(-.02, .09, figure));
      vec3 glass = paper;
      if (shop > .5 && flip > 0. && dist < 95. && on > .5 && pane > 0.) {
        vec3 inward = vec3(dot(-view, T), -view.y, dot(-view, -flat_));
        glass = mix(paper, room(inPane, inward, r, shop), smoothstep(95., 70., dist));
      } else if (shop > .5) glass = tint * (.5 + .4 * noise(inPane * vec2(6., 9.) + r * 40.));
      emit = mix(vec3(1., .5, .2) * .75 * paneArea * (.3 + .42 * shop) * step(0., st.y) * (.2 + 1.1 * hash(vec2(seed * 211., id.y))),
        glass * bright * pane * on * (1. - .85 * bars) + spill * bright, fine);
      albedo = mix(albedo, vec3(.018, .02, .028), fine * pane * (1. - on) * .85);
      gloss = fine * pane * (1. - on) * .7;
    } else if (kind == 1.) {
      // Glazed tiles: half-round rolls running down the slope, in courses.
      vec2 g = st / vec2(.3, .36);
      float roll = fract(g.x), course = fract(g.y);
      vec2 id = floor(g);
      float fine = sharp(max(fwidth(g.x) * 1.3, fwidth(g.y)));
      albedo = mix(vec3(.045, .058, .075), vec3(.075, .062, .055), hash(vec2(seed * 31., 5.))) * (.75 + .5 * mix(.5, hash(id + seed * 9.), fine));
      // Moss and wear, larger than a tile.
      albedo *= .7 + .6 * noise(st * .55 + seed * 60.);
      if (st.y < 0.) {
        // The round ends along the eave.
        vec2 q = vec2(roll - .5, (st.y + .13) / .3);
        float disc = length(q);
        albedo *= .35 + 1.1 * smoothstep(.46, .4, disc) * (.6 + .4 * smoothstep(.1, .14, abs(disc - .22)));
      } else {
        float s = roll * 2. - 1.;
        tilt = vec2(s / sqrt(max(1.08 - s * s, .1)) * .75, -.35 + .9 * smoothstep(.12, .0, course)) * fine;
        albedo *= mix(.8, (.42 + .75 * sqrt(max(1. - s * s, 0.))) * (.55 + .45 * smoothstep(.0, .16, course)), fine);
      }
      gloss = .55;
      sheen = 1.;
    } else if (kind == 2.) {
      // Dressed stone, each block set a little proud or shy of the next.
      vec2 g = st / vec2(1.3, .62);
      g.x += .5 * floor(g.y);
      vec2 f = fract(g), id = floor(g);
      float fine = sharp(fwidth(g.y) * 1.5);
      vec2 edge = min(f, 1. - f) * vec2(1.3, .62);
      float joint = smoothstep(.0, .035, min(edge.x, edge.y));
      float close = sharp(fwidth(g.y) * 9.), mid = sharp(fwidth(g.y) * 3.);
      float rough = .5 + (noise(st * 6. + seed * 20.) - .5) * .6 * mid + (noise(st * 19.) - .5) * .4 * close;
      albedo = mix(vec3(.17, .16, .155), vec3(.21, .185, .16), hash(id + seed)) * (.55 + .5 * seed) * mix(1., (.72 + .5 * rough) * (.42 + .58 * joint), fine);
      tilt = fine * (vec2(noise(st * 9.) - .5, noise(st * 9. + 40.) - .5) * .5 * close
        + vec2(smoothstep(.06, 0., f.x * 1.3) - smoothstep(.06, 0., (1. - f.x) * 1.3), smoothstep(.06, 0., f.y * .62) - smoothstep(.06, 0., (1. - f.y) * .62)) * .6);
      gloss = .25;
      // Weed and damp at the waterline.
      float damp = smoothstep(1.5, .1, world.y);
      albedo *= mix(vec3(1.), vec3(.3, .42, .3), damp);
      gloss += .5 * damp;
    } else if (kind == 3.) {
      // Oiled timber, or rope and bamboo when the seed is high.
      vec2 g = st * vec2(1.4, 1.4);
      float fine = sharp(max(fwidth(st.x), fwidth(st.y)) * 14.);
      float rings = noise(vec2(st.x * 2.3, st.y * 21.) + seed * 70.) * .6 + noise(vec2(st.x * 6., st.y * 60.)) * .4;
      vec3 wood = mix(vec3(.075, .04, .026), vec3(.2, .115, .06), fract(seed * 1.0));
      if (seed > .86) wood = seed < .92 ? vec3(.3, .045, .03) : vec3(.27, .2, .11);
      albedo = wood * mix(.85, .5 + .75 * rings, fine);
      gloss = .22;
    } else if (kind == 4.) {
      // Festival clothes: a dye for each person, a pattern for some.
      float who = fract(ink.w * 7.13 + .07);
      vec3 dye = who < .22 ? vec3(.035, .06, .16) : who < .36 ? vec3(.3, .04, .045) : who < .48 ? vec3(.33, .28, .2)
        : who < .6 ? vec3(.05, .12, .1) : who < .72 ? vec3(.36, .13, .05) : who < .84 ? vec3(.13, .06, .16) : vec3(.12, .13, .15);
      vec3 trim = who < .48 ? vec3(.5, .33, .12) : who < .72 ? vec3(.42, .36, .27) : vec3(.38, .07, .06);
      // Worn cotton, not plastic: every dye a little greyed, no two alike.
      float worn = fract(ink.w * 57.1);
      dye = mix(vec3(dot(dye, vec3(.3, .55, .15))), dye, .62 + .2 * worn) * (.62 + .4 * worn);
      trim = mix(vec3(dot(trim, vec3(.3, .55, .15))), trim, .7) * .68;
      float fine = sharp(max(fwidth(st.x), fwidth(st.y)) * 9.);
      if (seed < .1) {
        float cut = fract(ink.w * 31.7);
        vec2 q = st * vec2(17., 13.);
        float motif = cut < .3 ? smoothstep(.36, .3, length(fract(q + vec2(.5 * floor(q.y), 0.)) - .5)) * step(.45, hash(floor(q) + ink.w * 90.))
          : cut < .5 ? step(.72, fract(st.x * 16.)) : cut < .65 ? step(.7, fract(st.y * 9. + abs(fract(st.x * 8.) - .5))) : 0.;
        albedo = mix(dye, trim, motif * fine * .75);
      } else albedo = seed < .4 ? trim : seed < .6 ? vec3(.42, .37, .3) : vec3(.42, .31, .16) * (.6 + .5 * fract(st.y * 30.));
      albedo *= .82 + .36 * noise(st * 38.) * fine;
      wrap = .3;
      sheen = -.5;
    } else if (kind == 5.) {
      albedo = vec3(.05, .05, .042) * (.6 + .8 * noise(world.xz * .12)) * (.7 + .6 * noise(world.xz * .9));
    } else if (kind == 7.) {
      // Leaves, thin enough for a lamp to shine through.
      float leaf = noise(world.xz * 3.1 + world.y * 2.7 + ink.w * 30.);
      albedo = (seed < .3 ? vec3(.075, .115, .04) : seed < .7 ? mix(vec3(.2, .05, .025), vec3(.24, .13, .03), leaf) : mix(vec3(.4, .2, .24), vec3(.5, .33, .36), leaf)) * (.55 + .8 * leaf);
      wrap = .75;
      thin = 1.;
    } else if (kind == 8.) {
      albedo = mix(vec3(.42, .25, .165), vec3(.24, .13, .08), fract(ink.w * 5.3));
      wrap = .4;
      gloss = .12;
    } else if (kind == 9.) {
      albedo = vec3(.016, .012, .012) * (.7 + .6 * noise(st * vec2(60., 3.)));
      if (fract(ink.w * 17.) > .86) albedo = vec3(.22, .21, .2);
      gloss = .3;
    } else if (kind == 10.) {
      // Striped awnings, lit from beneath by the stall.
      float c = fract(ink.w * 5.1);
      vec3 dye = c < .35 ? vec3(.5, .05, .04) : c < .6 ? vec3(.05, .11, .28) : c < .8 ? vec3(.5, .24, .05) : vec3(.06, .22, .17);
      float stripe = smoothstep(.45, .5, abs(fract(st.x / .5) - .5) * 2.);
      albedo = mix(dye, vec3(.5, .43, .32), stripe) * (.85 + .3 * noise(st * 21.));
      emit = albedo * vec3(1., .55, .24) * 1.5 * (.7 + .4 * glow) * smoothstep(-.2, 1.2, st.y);
      wrap = .4;
    } else if (kind == 11.) {
      // The promenade: broad worn flags, wet from the evening's rain.
      vec2 g = st / vec2(1.15, .78);
      g.x += .5 * floor(g.y) + .13 * hash(vec2(floor(g.y), 3.));
      vec2 id = floor(g), f = fract(g);
      float fine = sharp(max(fwidth(g.x), fwidth(g.y)) * 1.4);
      vec2 edge = min(f, 1. - f) * vec2(1.15, .78);
      float joint = smoothstep(.0, .028, min(edge.x, edge.y));
      float close = sharp(fwidth(g.y) * 14.);
      float rough = noise(st * 3.3) * .5 + noise(st * 11.) * .3 + mix(.5, noise(st * 37.), close) * .2;
      albedo = mix(vec3(.15, .14, .135), vec3(.21, .18, .15), hash(id)) * mix(.8, (.5 + .85 * rough) * (.3 + .7 * joint), fine);
      float pool = smoothstep(.44, .62, noise(world.xz * .34 + 7.) * .65 + noise(world.xz * 1.1) * .35);
      wet = mix(.42, 1., pool);
      albedo *= mix(1., .5, wet);
      tilt = fine * ((vec2(hash(id + 3.), hash(id + 9.)) - .5) * .05 + (vec2(noise(st * 8.), noise(st * 8. + 30.)) - .5) * .16 * close) * (1. - .8 * pool)
        + (vec2(noise(st * 1.7 + 11.), noise(st * 1.7 + 51.)) - .5) * .03;
      wet *= mix(1., .4 + .6 * joint, fine);
    } else if (kind == 12.) {
      vec3 tint = mix(vec3(1., .42, .12), vec3(1., .72, .4), seed);
      albedo = vec3(.3, .2, .12);
      emit = tint * ink.z * (1.2 + .5 * glow) * (.6 + .5 * noise(st * 9.));
    } else {
      // Paper: banners, cabin screens and the pavilion's clerestory.
      float c = fract(seed * 5.37);
      vec3 tint = c < .4 ? vec3(1., .17, .08) : c < .75 ? vec3(1., .46, .14) : vec3(1., .66, .34);
      float body = 1.;
      if (st.x <= 1.01 && st.y <= 1.01) {
        // A banner, with a column of brushed characters.
        vec2 q = vec2(st.x * 2. - 1., fract(st.y * 4.) * 2. - 1.) * 1.5;
        float key = floor(st.y * 4.) + seed * 30.;
        float brush = 1.;
        for (float i = 0.; i < 4.; i++) {
          float a = floor(hash(vec2(key, i)) * 4.) * .785;
          vec2 o = (vec2(hash(vec2(i, key)), hash(vec2(i + 5., key))) - .5) * 1.1;
          vec2 u = mat2(cos(a), sin(a), -sin(a), cos(a)) * (q - o);
          brush = min(brush, smoothstep(.06, .13, length(vec2(max(abs(u.x) - .55, 0.), u.y))));
        }
        body = mix(1., brush, .85) * (.6 + .4 * smoothstep(0., .1, min(st.x, 1. - st.x)));
      } else body = .55 + .45 * smoothstep(.02, .06, min(abs(fract(st.x * 1.25) - .5), abs(fract(st.y * 1.1 + .5) - .5)));
      albedo = vec3(.3);
      emit = tint * ink.z * (1.35 + .8 * glow) * body;
    }

    if (flip > 0.) n = normalize(n - T * tilt.x - B * tilt.y);
    float facing = max(dot(n, view), 0.);

    float moon = max(dot(n, moonDir) + thin * .3, 0.);
    float seen = flip > 0. && (moon > 0. || wet > 0.) ? moonlit(world, flat_) : .6;
    vec3 light = vec3(.42, .56, .95) * 1.15 * moon * seen;
    // The night sky, and warm light bounced up from the streets.
    light += (vec3(.03, .048, .1) * (.55 + .45 * n.y) + vec3(.05, .026, .012) * (.6 - .4 * n.y) * (.5 + glow) * exp(-max(above, 0.) * .14)) * shade;
    light += lamps(world, n, above, wrap) * mix(shade, 1., .25);
    vec3 over = auraAt(world.xz);
    light += over * (.3 + .7 * clamp(n.y + .25, 0., 1.)) * shade * 1.15;
    if (hand.w > 0.) {
      vec3 d = hand.xyz - world;
      float r2 = dot(d, d);
      light += vec3(1., .52, .2) * hand.w * 2.2 * max((dot(n, d) * inversesqrt(r2) + .25) / 1.25, 0.) / (.12 + r2 * 2.4) * (.7 + .5 * glow);
    }
    vec3 shine = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec3 d = flashAt[i].xyz - world;
      float r2 = dot(d, d);
      vec3 to = d * inversesqrt(r2);
      float power = flashAt[i].w / (1. + r2 * .0007);
      light += flashHue[i] * power * (max(dot(n, to), 0.) * .85 + .1 * shade);
      shine += flashHue[i] * power * pow(max(dot(reflect(-to, n), view), 0.), 22.);
    }
    vec3 color = albedo * light + emit;

    float graze = pow(1. - facing, 5.);
    vec3 r = reflect(-view, n);
    if (wet > 0. && flip > 0.) {
      color += gleam(world, r, seen) * (.035 + .75 * graze) * wet * mix(shade, 1., .5);
      color += shine * wet * .25 + over * graze * wet * .6;
    } else if (gloss > 0.) {
      // Polished edges: the moon, a shell, the glow of the street.
      vec3 h = normalize(moonDir + view);
      color += vec3(.6, .75, 1.) * gloss * seen * (pow(max(dot(n, h), 0.), 48.) * .5 * step(0., dot(flat_, moonDir) + .25) + .05 * graze);
      color += (shine * .3 + over * graze * .5) * gloss;
      color += WARMTH * gloss * .05 * graze * (.5 + glow) * exp(-max(above, 0.) * .2);
    }
    // A fringe of light through the edges of cloth.
    if (sheen < 0.) color += light * pow(1. - facing, 3.) * .05;
    // Lamplight through leaves.
    if (thin > 0.) color += albedo * lamps(world, -n, above, .4) * .7;
    color = mist(color, world);
    gl_FragColor = vec4(any(isnan(color)) ? vec3(0.) : color, 1.);
  }`;

// Metres of town the shadow map covers, along the river and across it.
const LIT = { x: [-290, 230], reach: 100 };

export function createCity(shared) {
  const town = buildTown();
  shared.moonView.value = new THREE.Matrix4();
  const make = (scattered, fragmentShader = FRAGMENT) => new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide, vertexShader: VERTEX, fragmentShader, defines: scattered ? { SCATTERED: "" } : {},
  });
  const material = make(false), scattered = make(true);
  const group = new THREE.Group();
  const props = createProps(scattered, town.spots);
  group.add(props.group);

  const blocks = [];
  let triangles = 0;
  for (const block of town.blocks) {
    const meshes = {};
    const sphere = new THREE.Sphere();
    const box = new THREE.Box3();
    for (const level of ["always", "plain", "fine"]) {
      if (!block[level].triangles) continue;
      triangles += block[level].triangles;
      const geometry = block[level].geometry();
      geometry.computeBoundingBox();
      box.union(geometry.boundingBox);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      meshes[level] = mesh;
      group.add(mesh);
    }
    box.getBoundingSphere(sphere);
    blocks.push({ ...meshes, box, sphere });
    // The builder's arrays are on the GPU now.
    for (const level of ["always", "plain", "fine"]) block[level] = null;
  }

  // The moon stands still and so does the town, so its shadows are drawn
  // once, from the moon's side, into one large map.
  const moonMap = new THREE.WebGLRenderTarget(4096, 2048, { depthTexture: new THREE.DepthTexture(4096, 2048, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  shared.moonMap.value = moonMap.depthTexture;
  let drawn = false;
  function shadows(renderer) {
    if (drawn) return;
    drawn = true;
    const middle = new THREE.Vector3((LIT.x[0] + LIT.x[1]) / 2, 10, 0);
    const moon = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1400);
    moon.position.copy(middle).addScaledVector(MOON, 700);
    moon.lookAt(middle);
    moon.updateMatrixWorld();
    // Just wide enough for the river, the quays and the first rows behind.
    const corner = new THREE.Vector3();
    const box = new THREE.Box3();
    for (const x of LIT.x) for (const y of [0, 26]) for (const z of [-LIT.reach, LIT.reach]) box.expandByPoint(corner.set(x, y, z).applyMatrix4(moon.matrixWorldInverse));
    Object.assign(moon, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: 100, far: 1300 });
    moon.updateProjectionMatrix();
    moon.layers.enable(SEEN);
    const blank = "void main() { gl_FragColor = vec4(1.); }";
    const flat = make(false, blank), many = make(true, blank);
    const scene = new THREE.Scene();
    const parent = group.parent;
    scene.add(group);
    props.all();
    group.traverse((node) => { if (node.material) node.material = node.material === material ? flat : many; });
    for (const b of blocks) {
      if (b.always) b.always.visible = true;
      if (b.plain) b.plain.visible = !b.fine;
      if (b.fine) b.fine.visible = true;
    }
    renderer.setRenderTarget(moonMap);
    renderer.clear();
    renderer.render(scene, moon);
    group.traverse((node) => { if (node.material) node.material = node.material === flat ? material : scattered; });
    parent?.add(group);
    flat.dispose();
    many.dispose();
    shared.moonView.value.multiplyMatrices(moon.projectionMatrix, moon.matrixWorldInverse);
  }

  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), ball = new THREE.Sphere();
  return {
    group, lamps: town.lamps, people: town.spots.people, triangles, props,
    shadows,
    // The context came back empty: the map has to be drawn again.
    forget() { drawn = false; },
    // Show the blocks this pass can see: the fine model within reach, the
    // plain one beyond it and in the river's reflection.
    show(camera, mirrored, near = 1) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const b of blocks) {
        ball.copy(b.sphere);
        if (mirrored) ball.center.y *= -1;
        const seen = frustum.intersectsSphere(ball);
        const close = !mirrored && b.fine && b.box.distanceToPoint(camera.position) < 105 * near;
        if (b.always) b.always.visible = seen;
        if (b.plain) b.plain.visible = seen && !close;
        if (b.fine) b.fine.visible = seen && close;
      }
    },
    layers(camera, mirrored) {
      camera.layers.set(0);
      camera.layers.enable(mirrored ? MIRRORED : SEEN);
    },
    dispose() {
      moonMap.depthTexture.dispose();
      moonMap.dispose();
      props.dispose();
    },
  };
}
