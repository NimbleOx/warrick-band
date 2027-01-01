import * as THREE from "three";
import { AIR } from "./air.js";

// One material for everything built, worn or alive, told apart by the kind
// in its paint (kit.js). Stains and seams are laid down in the frame of the
// thing itself, so they stay put while it moves.
const PLACE = /* glsl */`
  #include <skinning_pars_vertex>
  attribute vec4 paint, cue;
  uniform float uPixel;
  uniform vec4 uHaze;
  uniform vec4 uCloth; // wind in the sails and cloth, and where the wind is from
  varying vec3 vWorld, vNormal, vLocal, vFlat;
  varying vec4 vPaint, vCue;
  vec4 stand(vec3 p) {
    vec4 local = vec4(p, 1.);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    return modelMatrix * local;
  }
  void place() {
    int kind = int(paint.w);
    vec3 p = position, bent = normal;
    float t = uHaze.w;
    if (kind == 6) {
      // Canvas fills, and shivers along its free edge.
      float belly = sin(3.14159 * clamp(cue.y, 0., 1.)) * sin(3.14159 * (.12 + .8 * clamp(cue.z, 0., 1.)));
      float shake = sin(t * 2.1 + cue.z * 9. + cue.x * 2.) * .35 + sin(t * 5.3 - cue.y * 14. + cue.z * 5.) * .12 * cue.y;
      float fills = uCloth.x * 6.5 + shake * (.4 + uCloth.x), puff = abs(sin(cue.z * 21.99)), between = puff * (.5 + uCloth.x) * 1.1 * sin(3.14159 * clamp(cue.y, .02, .98));
      p += normal * (belly * fills + between);
      // It is rounded, so it takes the light round it: along, then up.
      float along_ = 3.14159 * cos(3.14159 * cue.y) * sin(3.14159 * (.12 + .8 * cue.z)) * fills / 34.;
      float up_ = sin(3.14159 * cue.y) * (3.14159 * .8 * cos(3.14159 * (.12 + .8 * cue.z)) * fills + 21.99 * cos(cue.z * 21.99) * sign(sin(cue.z * 21.99)) * (.5 + uCloth.x) * 1.1) / 68.;
      bent = normalize(normal - vec3(normal.z, 0., -normal.x) * along_ - vec3(0., 1., 0.) * up_);
    } else if (kind == 5 || kind == 17 || kind == 20 || kind == 21) {
      // Loose cloth is pinned where its cue says 0.
      float a = sin(t * 3.1 + position.x * .9 + position.z * 1.3) + .5 * sin(t * 7.3 + position.y * 2. + position.x * 2.1);
      // Fine cloth moves as one with its hems and fringes, not along each one's own normal.
      vec3 way = kind == 5 ? normal * .09 : vec3(.035, .006, .03 * sin(t * 2.3 + position.x * 5.));
      p += (way * a + vec3(-.05, .02, 0.) * uCloth.x * (1. + .5 * a)) * cue.x;
    } else if (kind == 7) {
      float a = sin(t * 1.7 + position.x * .6 + position.z) * cue.x;
      p += vec3(a * .16 - .2 * uCloth.x * cue.x, a * .05, a * .1);
    }
    vec3 n = bent;
    #ifdef USE_SKINNING
      mat4 held = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y) + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w);
      held = bindMatrixInverse * held * bindMatrix;
      p = (held * vec4(p, 1.)).xyz;
      n = mat3(held) * n;
    #endif
    vec4 world = stand(p);
    #ifdef USE_INSTANCING
      n = mat3(instanceMatrix) * n;
    #endif
    if (kind == 8 && cue.w > 0.) {
      vec4 mid = stand(cue.xyz);
      float far = distance(mid.xyz, cameraPosition);
      world.xyz = mid.xyz + (world.xyz - mid.xyz) * max(1., .42 * far / (cue.w * uPixel));
    }
    vWorld = world.xyz;
    vLocal = position;
    vNormal = mat3(modelMatrix) * n;
    vFlat = normal;
    vPaint = paint;
    #ifdef USE_INSTANCING_COLOR
      // One pattern, many dyes: only what is woven changes.
      if (kind == 5 || kind == 17 || kind == 20 || kind == 21) vPaint.rgb *= instanceColor.rgb;
    #endif
    vCue = cue;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

export function createMatter(air, extra = {}) {
  const uniforms = {
    ...air, ...extra,
    uCloth: { value: new THREE.Vector4(0.6, 0, 0, 0) },
    // For the sails: which row of the score each reads, how many notes wide
    // it is, and the colour of its lamps.
    uLevels: { value: null }, uSails: { value: Array.from({ length: 4 }, () => new THREE.Vector4(-1, 1, 0, 0)) },
    uSailLight: { value: Array.from({ length: 4 }, () => new THREE.Vector3(1, 0.5, 0.2)) },
    uPaper: { value: Array.from({ length: 5 }, () => new THREE.Vector4(-1, 1, 0, 0)) },
    uPaperLight: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0.4, 1, 0.8)) },
    uSand: { value: 0 }, // how much sand has blown into every corner
  };
  return new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `${PLACE}\nvoid main() { place(); }`,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform sampler2D uLevels;
      uniform vec4 uSails[4], uCloth;
      uniform vec3 uSailLight[4];
      uniform vec4 uPaper[5];
      uniform vec3 uPaperLight[5];
      uniform float uSand;
      varying vec3 vWorld, vNormal, vLocal, vFlat;
      varying vec4 vPaint, vCue;
      void main() {
        int kind = int(vPaint.w);
        float ao = clamp((fract(vPaint.w) - .04) / .92, 0., 1.);
        vec3 albedo = max(vPaint.rgb, 0.), n = normalize(vNormal), view = cameraPosition - vWorld, glow = vec3(0.);
        float dist = length(view);
        view /= dist;
        if (dot(n, view) < 0.) n = -n;
        vec3 f = abs(vFlat);
        // Across and up the face, whichever way it is turned.
        vec2 face = f.y > .75 ? vLocal.xz : f.x > f.z ? vLocal.zy : vLocal.xy;
        float grain = max(length(dFdx(vLocal)), length(dFdy(vLocal)));
        float close = 1. - smoothstep(.012, .06, grain), mid = 1. - smoothstep(.08, .4, grain);
        float through = 0., shine = 0., gloss = 20., metal = 0., fuzz = 0., flesh = 0.;
        float broad = fbm(face * .06 + 3.), spots = fbm(face * .42 + 11.), fine = fbm(face * 2.6);
        float run = fbm(vec2(face.x * .85, face.y * .06) + 21.);
        vec2 dent = vec2(0.);

        if (kind == 0 || kind == 1) {
          // Mud plaster laid on by hand: patched, rain-streaked, straw in it.
          albedo *= .74 + .5 * broad;
          albedo *= 1. - .34 * smoothstep(.5, .78, run) * (1. - f.y);
          albedo = mix(albedo, albedo * vec3(1.12, 1.08, 1.02) + .01, smoothstep(.5, .72, spots) * .4 * mid);
          albedo *= mix(1., .8 + .4 * fine, mid);
          dent = (vec2(noise2(face * 1.7 + vec2(.2, 0.)), noise2(face * 1.7 + vec2(0., .2))) - noise2(face * 1.7)) * .7 * mid;
          dent += (vec2(noise2(face * 9. + vec2(.3, 0.)), noise2(face * 9. + vec2(0., .3))) - noise2(face * 9.)) * .4 * close;
        } else if (kind == 2) {
          float plank = floor(face.x / .32), along = noise2(vec2(face.x * 9., face.y * .7) + plank * 5.);
          albedo *= (.65 + .6 * along) * (.75 + .5 * hash11(plank)) * (.8 + .4 * broad);
          albedo *= mix(1., smoothstep(.0, .05, abs(fract(face.x / .32) - .5) * -1. + .5), mid);
          shine = .02;
        } else if (kind == 3) {
          // Riveted plate under old paint, rusting from the seams.
          vec2 cell = vec2(face.x / 3.4 + .5 * floor(face.y / 1.9), face.y / 1.9), at = fract(cell);
          vec2 edge = min(at, 1. - at) * vec2(3.4, 1.9);
          float seam = min(edge.x, edge.y), one = hash11(dot(floor(cell), vec2(7.3, 31.7)));
          float rust = smoothstep(.46, .7, spots * .62 + run * .3 + .22 * exp(-seam * 3.) + .16 * (1. - ao));
          albedo *= .72 + .5 * one;
          albedo = mix(albedo, mix(vec3(.2, .075, .03), vec3(.33, .14, .05), fine), rust * .8);
          albedo *= mix(1., smoothstep(.0, .05, seam) * .5 + .5, mid);
          vec2 rivet = vec2(fract(face.x / .42) - .5, 0.) * .42;
          rivet.y = edge.y - .16;
          float bolt = (1. - smoothstep(.03, .055, length(rivet))) * close;
          albedo *= 1. + .5 * bolt;
          dent = rivet * bolt * 9. + (vec2(noise2(face * .9), noise2(face * .9 + 40.)) - .5) * .16 * mid;
          shine = .16 * (1. - rust); gloss = 26.; metal = .3;
        } else if (kind == 4) {
          float dull = smoothstep(.35, .72, spots * .7 + .5 * (1. - ao));
          albedo = mix(albedo, albedo * vec3(.3, .34, .3), dull * .75);
          shine = .55 * (1. - .7 * dull); gloss = 44.; metal = .8;
        } else if (kind == 18) {
          // Skin: pores and a little oil; light goes in and comes back red.
          float fineness = 1. - smoothstep(.0005, .0028, grain), pore = noise3(vLocal * 950.) * .6 + noise3(vLocal * 2100.) * .4;
          albedo *= (.9 + .2 * noise3(vLocal * 75.)) * mix(1., .86 + .28 * pore, fineness);
          dent = vec2(noise3(vLocal * 950. + vec3(.7, 0., 0.)) - noise3(vLocal * 950.), noise3(vLocal * 950. + vec3(0., .7, 0.)) - noise3(vLocal * 950.)) * .22 * fineness;
          shine = .1 + .06 * pore; gloss = 15.; flesh = 1.;
        } else if (kind == 19) {
          float lock = noise3(vLocal * vec3(700., 120., 700.)) * .6 + noise3(vLocal * vec3(240., 50., 240.)) * .4;
          albedo *= .55 + .95 * lock;
          dent = vec2(lock - .5, 0.) * .5 * close;
          shine = .1; gloss = 14.; fuzz = .4; through = .15;
        } else if (kind == 20 || kind == 21) {
          // Wool: a twill up close, a nap that takes the light; felt has none
          // of the twill, and a woven band along its hem.
          vec3 q = vLocal + .004 * noise3(vLocal * 30.);
          float soft_ = noise3(q * 24.) * .55 + noise3(q * 70.) * .45, near_ = 1. - smoothstep(.0004, .0013, grain);
          float twill = kind == 21 ? sin((q.x + q.z) * 1500. + q.y * 2300.) * sin(q.y * 1900.) : noise3(q * 620.) * 2. - 1.;
          albedo *= (.74 + .52 * soft_) * (1. + .17 * twill * near_);
          dent = vec2(twill, twill * .6) * .1 * near_ + (vec2(noise3(q * 70. + vec3(.5, 0., 0.)), noise3(q * 70. + vec3(0., .5, 0.))) - noise3(q * 70.)) * .28 * mid;
          fuzz = .26; through = .16;
          float hem = vCue.y;
          if (hem > .0005) {
            if (kind == 21) albedo = mix(albedo, albedo * 2.4 + .01, step(abs(hem - .016), .0013) * step(.35, fract((vCue.z + vCue.w) * 90.)));
            else if (hem < .062) {
              vec2 at = (floor(vCue.zw / .0036) + .5) * .0036;
              float tooth = abs(fract((at.x + at.y * .0) / .036) - .5) * 2., into = (hem - .012) / .042;
              vec3 band = vec3(.3, .05, .032);
              if (into > 0. && into < 1.) band = abs(into - .5) * 2. < tooth ? vec3(.5, .3, .08) : vec3(.05, .07, .11);
              if (abs(into - .5) * 2. < tooth - .5) band = vec3(.34, .06, .035);
              albedo = band * (.7 + .6 * soft_) * (.85 + .3 * step(.5, fract(vCue.z / .0036)) * near_);
            }
          }
        } else if (kind == 17) {
          // Woven stuff in threads: a border, then rows of stepped lozenges.
          // Its cue says how far the hem is and where on the cloth this is.
          vec2 thread = vec2(.0052, .0052), at = (floor(vCue.zw / thread) + .5) * thread;
          float hem = vCue.y, blue = step(vPaint.r, vPaint.b);
          vec3 red = vec3(.33, .045, .03), gold = vec3(.5, .29, .07), ink = vec3(.022, .03, .062), bone = vec3(.5, .41, .28), field = vPaint.rgb;
          vec2 cell = fract(at / vec2(.145, .125)) - .5;
          cell.x = fract(at.x / .145 + .5 * mod(floor(at.y / .125), 2.)) - .5;
          float loz = abs(cell.x) * 2. + abs(cell.y) * 2.;
          vec3 cloth = field;
          if (loz < .84) cloth = mix(gold, red, blue);
          if (loz < .68) cloth = mix(ink, bone, blue);
          if (loz < .5) cloth = mix(bone, ink, blue);
          if (loz < .3) cloth = mix(red, gold, blue);
          if (loz < .12) cloth = mix(ink, red, blue);
          float tooth = abs(fract(at.x / .05 + at.y / .05) - .5) * 2.;
          if (hem < .1) cloth = mix(ink, bone, blue);
          if (hem < .086) cloth = tooth < .5 ? mix(gold, red, blue) : mix(red, ink, blue);
          if (hem < .034) cloth = mix(ink, red, blue);
          if (hem < .014) cloth = bone;
          vec2 over = fract(vCue.zw / thread) - .5;
          float warp = mod(floor(vCue.z / thread.x) + floor(vCue.w / thread.y), 2.);
          float ply = 1. - 1.5 * dot(over, over) * close;
          float age = noise2(vCue.zw * 9.) * .6 + noise2(vCue.zw * 31.) * .4;
          albedo = mix(cloth, vec3(dot(cloth, vec3(.34))) + .03, .12 + .3 * age) * (.78 + .44 * age) * ply * (1. - .12 * warp * close);
          dent = over * .5 * close * (warp > .5 ? vec2(1., .3) : vec2(.3, 1.)) + (vec2(noise2(vCue.zw * vec2(13., 3.) + vec2(.3, 0.)), noise2(vCue.zw * vec2(13., 3.) + vec2(0., .3))) - noise2(vCue.zw * vec2(13., 3.))) * .5 * mid;
          fuzz = .25; through = .2;
        } else if (kind == 5) {
          // Folds that fall with the cloth, a weave, and a faded hem.
          float fold = noise2(vec2(dot(face, vec2(9., .7)), face.y * .9) + 5.) * .65 + noise2(vec2(face.x * 21., face.y * 2.1)) * .35;
          albedo *= (.62 + .7 * fold) * (.85 + .3 * noise2(face * 2.1 + 3.));
          albedo *= .9 + .2 * noise2(face * vec2(420., 160.)) * close;
          dent.x += (noise2(vec2(dot(face + vec2(.02, 0.), vec2(9., .7)), face.y * .9) + 5.) - fold / .8) * 1.1 * mid;
          through = .55;
        } else if (kind == 6) {
          // Tanned canvas in cloths a pace wide, patched and stitched, with
          // the lamps behind it showing through where a note is held.
          float strip = vCue.y * 11., seam = abs(fract(strip) - .5);
          albedo *= (.72 + .5 * hash11(floor(strip) + vCue.x * 17.)) * (.7 + .6 * spots) * (.86 + .28 * broad);
          float patch_ = step(.8, hash11(floor(strip) * 3.1 + floor(vCue.z * 14.) * 7.7 + vCue.x));
          albedo = mix(albedo, albedo * vec3(1.45, 1.3, 1.1), patch_ * .6);
          albedo *= mix(1., smoothstep(.5, .46, seam) * .4 + .6, mid);
          through = .75;
          // A spar across it at every reef.
          float spar = abs(fract(vCue.z * 7. + .5) - .5) / 7. * 70.;
          albedo = mix(albedo * (.62 + .38 * smoothstep(.1, 1.4, spar)), vec3(.13, .08, .045), (1. - smoothstep(.16, .2, spar)) * mid);
          vec4 s = uSails[int(vCue.x + .5)];
          if (s.x > -.5) {
            float slot = clamp(vCue.z, 0., .999) * s.y, k = floor(slot), up = fract(slot);
            float level = texelFetch(uLevels, ivec2(int(k), int(s.x)), 0).r;
            float lamp = exp(-9. * (vCue.y - .5) * (vCue.y - .5)) * (.35 + .65 * sin(3.14159 * up));
            glow = uSailLight[int(vCue.x + .5)] * (level * level * 1.5 + level * .25 + s.z) * lamp * (.5 + .9 * albedo.r) * (.75 + .5 * spots);
          }
        } else if (kind == 7) {
          albedo *= .72 + .5 * noise3(vLocal * 3.1);
          shine = .12; gloss = 20.;
          through = .7;
        } else if (kind == 9) {
          shine = .05;
        } else if (kind == 10) {
          albedo *= .86 + .28 * noise2(vLocal.xy * 60.);
          through = .12; shine = .07; gloss = 16.;
        } else if (kind == 11) {
          shine = 1.2; gloss = 90.; metal = .2;
          glow = clearSky(reflect(-view, n), 2.) * .25 * (1. - uGloom.w);
        } else if (kind == 12) {
          // Hide: short hair lying down and back, lit along its tips.
          vec3 q = vLocal + .01 * vec3(noise3(vLocal * 9.), noise3(vLocal * 9. + 7.), noise3(vLocal * 9. + 13.));
          float lie = noise3(q * vec3(70., 26., 70.)), hair = noise3(q * vec3(310., 90., 310.)) * .6 + noise3(q * vec3(640., 170., 640.)) * .4;
          hair = mix(.5, hair, close);
          albedo *= (.72 + .36 * noise3(vLocal * 6.)) * (.88 + .24 * lie) * (.78 + .44 * hair);
          dent = (vec2(noise3(q * vec3(310., 90., 310.) + vec3(1.2, 0., 1.2)), noise3(q * vec3(310., 90., 310.) + vec3(0., 1.2, 0.))) - noise3(q * vec3(310., 90., 310.))) * .22 * close + (vec2(noise3(q * vec3(70., 26., 70.) + vec3(.8, 0., .8)), noise3(q * vec3(70., 26., 70.) + vec3(0., .8, 0.))) - lie) * .16 * mid;
          fuzz = .5;
          through = .05;
        } else if (kind == 13) {
          // What the sand has had for a century.
          float rib = smoothstep(.4, .7, spots * .7 + run * .35);
          albedo = mix(albedo * (.6 + .6 * broad), vec3(.25, .12, .06), rib * .7) * (.75 + .5 * fine);
          dent = (vec2(noise2(face * .7), noise2(face * .7 + 40.)) - .5) * .5 * mid;
        }
        if (kind == 16) {
          // An eye: its cue is how far round from the pupil this is, and which way.
          bool beast = vCue.x > 1.;
          float far = vCue.w, around = atan(vCue.y, vCue.z), fibre = noise2(vec2(around * 9., far * 5.)) * .6 + noise2(vec2(around * 27., far * 9. + 3.)) * .4;
          float pupil = beast ? max(abs(vCue.z) * .62, abs(vCue.y) * 1.7) : far, rim = beast ? .95 : .5, hole = beast ? .26 : .19;
          vec3 iris = vPaint.rgb * (.35 + .9 * fibre) * (.8 + .7 * (1. - smoothstep(hole, rim, far)));
          vec3 white = mix(vec3(.5, .46, .41), vec3(.42, .2, .15), smoothstep(.75, 1.35, far)) * (beast ? .16 : .7);
          albedo = mix(iris, white, smoothstep(rim - .035, rim + .035, far)) * (1. - .75 * smoothstep(rim - .13, rim - .01, far) * (1. - smoothstep(rim, rim + .05, far)));
          albedo = mix(vec3(.004), albedo, smoothstep(hole - .03, hole + .02, pupil));
          ao = mix(ao, 1., .3) * (1. - .6 * smoothstep(-.05, .55, vCue.y));
          shine = .32; gloss = 420.;
          glow += uLight * .9 * sunlit(vWorld) * smoothstep(.9975, .9992, dot(n, normalize(view + uSun)));
        }
        if (kind == 15) {
          float strand = noise2(vec2(atan(vLocal.z, vLocal.x) * 60., length(vLocal.xz) * 260.));
          albedo *= (.62 + .7 * strand) * (.8 + .3 * noise2(vLocal.xz * 19.));
          through = .22;
        }
        if (kind == 14) {
          // Oiled paper on hoops, with a flame inside.
          int site = int(vCue.x + .5);
          vec4 s = uPaper[site];
          float level = s.x < -.5 ? 0. : texelFetch(uLevels, ivec2(int(min(s.y - 1., floor(vCue.y * s.y))), int(s.x)), 0).r;
          float power = s.z + .5 * level + 3.4 * level * level;
          albedo *= .85 + .2 * sin(vLocal.y * 40.);
          glow = mix(uPaperLight[site], vec3(1., .6, .28), .35 * (1. - level)) * power * (.35 + .65 * abs(dot(n, view))) * (.8 + .2 * sin(vLocal.y * 40.)) * .8;
          through = .6;
        }
        if (kind == 8) { vec3 t = normalize(cross(n, view)); n = normalize(n + .5 * view); }
        vec3 right = f.y > .75 ? vec3(1., 0., 0.) : normalize(vec3(n.z, 0., -n.x) + 1e-5);
        n = normalize(n - right * dent.x - cross(n, right) * -dent.y);

        // Sand lies wherever it can.
        float lying = smoothstep(.55, .95, n.y) * (.35 + .6 * broad) * (kind == 10 || kind == 6 || kind == 12 || kind >= 16 ? .1 : 1.);
        lying = max(lying, uSand * smoothstep(.2, .8, broad + .4 * n.y));
        albedo = mix(albedo, vec3(.56, .39, .24), lying * .62);
        shine *= 1. - lying;

        float sunny = sunlit(vWorld + n * .12);
        float turn = dot(n, uSun), sun = max(turn, 0.) + through * max(-turn, 0.) * .8;
        vec3 sky = skylight(n) * ao * mix(vec3(1.), vec3(1.08, .96, .86), 1. - ao);
        vec3 lamps = lamplight(vWorld, n) * (.4 + .6 * ao);
        vec3 col = albedo * (1. - .5 * metal) * (sky + (uLight * sun * sunny + lamps) * .3183) + glow * uCloth.y;
        if (flesh > 0.) {
          // Under the skin: the shadow's edge is soft and red, and thin parts glow.
          float wrap = clamp((turn + .42) / 1.42, 0., 1.);
          vec3 deep = vec3(.95, .34, .2);
          col += albedo * .3183 * deep * .75 * (uLight * sunny * max(wrap * wrap - sun, 0.) + max(lamplight(vWorld, normalize(n + .7 * view)) - lamps, 0.) * 1.3);
          float edge = pow(clamp(1. - dot(n, view), 0., 1.), 4.);
          col += (sky + lamps * .3) * edge * .09;
        }
        // Dust in the light round every edge the sun is behind.
        float into = max(dot(-view, uSun), 0.), rim = pow(clamp(1. - abs(dot(n, view)), 0., 1.), 4.);
        col += uLight * vec3(1., .8, .58) * rim * into * into * .2 * sunny * (kind == 9 ? .3 : 1.);
        // Nap and fur catch the light where they are seen along their length.
        if (fuzz > 0.) {
          float graze = pow(clamp(1. - dot(n, view), 0., 1.), 3.);
          col += albedo * fuzz * graze * (sky * 1.2 + (uLight * sunny * (.25 + .75 * max(turn + .35, 0.)) + lamps) * .3183) * 1.6;
        }
        if (shine > 0.) {
          vec3 h = normalize(view + uSun);
          vec3 tone = mix(vec3(1.), albedo * 2.2, metal);
          col += uLight * tone * shine * pow(max(dot(n, h), 0.), gloss) * sunny * (gloss + 8.) * .012;
          vec3 back = reflect(-view, n);
          float edge = pow(clamp(1. - dot(n, view), 0., 1.), 5.);
          vec3 seen = mix(clearSky(normalize(vec3(back.x, abs(back.y) + .02, back.z)), 4.5), uGloom.rgb, uGloom.w);
          if (back.y < 0.) seen *= vec3(.4, .3, .22);
          col += seen * tone * shine * (.35 + edge) * ao;
          for (int i = 0; i < 8; i++) {
            vec3 to = uLampAt[i].xyz - vWorld;
            float d2 = dot(to, to);
            if (d2 > uLampAt[i].w * uLampAt[i].w) continue;
            col += uLampLight[i] * tone * shine * pow(max(dot(n, normalize(view + to / sqrt(d2 + 1e-4))), 0.), gloss) / (d2 + .1) * (flesh > 0. || kind == 19 ? .14 : .5);
          }
        }
        gl_FragColor = vec4(col, 1.);
      }`,
  });
}

/**
 * Two shadow maps from the sun: one over the whole city, one close about
 * whatever the lens is on. Everything the scene draws solid casts.
 */
export function createShadow(renderer, air, cloth) {
  const make = (size) => {
    const depthTexture = new THREE.DepthTexture(size, size, THREE.FloatType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    return new THREE.WebGLRenderTarget(size, size, { depthTexture });
  };
  const wide = make(3072), close = make(1024);
  const plain = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uPixel: air.uPixel, uHaze: air.uHaze, uCloth: cloth },
    vertexShader: `${PLACE}\nvoid main() { place(); }`,
    fragmentShader: "void main() { gl_FragColor = vec4(1.); }",
  });
  const beam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 9000);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const at = new THREE.Vector3();
  function draw(target, matrix, scene, centre, half, tall) {
    Object.assign(beam, { left: -half, right: half, top: tall, bottom: -tall });
    beam.position.copy(centre).addScaledVector(at.copy(air.uSun.value).setY(Math.max(0.004, air.uSun.value.y)).normalize(), 1200);
    beam.lookAt(centre);
    beam.updateProjectionMatrix();
    beam.updateMatrixWorld();
    matrix.copy(bias).multiply(beam.projectionMatrix).multiply(beam.matrixWorldInverse);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, beam);
  }
  const middle = new THREE.Vector3(0, 95, 0);
  return {
    update(scene, focus, reach) {
      air.uShaded.value = 0;
      if (air.uSun.value.y <= -0.004) return;
      const { uShadow, uCloseShadow } = air;
      uShadow.value = uCloseShadow.value = null;
      scene.overrideMaterial = plain;
      draw(wide, air.uShadowMatrix.value, scene, middle, 190, 135);
      draw(close, air.uCloseMatrix.value, scene, focus, reach, reach);
      scene.overrideMaterial = null;
      uShadow.value = wide.depthTexture;
      uCloseShadow.value = close.depthTexture;
      air.uShaded.value = 1;
    },
    dispose() {
      for (const target of [wide, close]) {
        target.depthTexture.dispose();
        target.dispose();
      }
      plain.dispose();
    },
  };
}
