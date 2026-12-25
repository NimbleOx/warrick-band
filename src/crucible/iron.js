import * as THREE from "three";
import { lighting } from "./light.js";

// Every machine in the hall is the same sooty iron. Each vertex knows which
// track it belongs to (see forge in kit.js) and how hot that track makes it,
// so one material draws cold frames, glowing billets and white-hot wire.
export function createIron(light) {
  return new THREE.ShaderMaterial({
    uniforms: light,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float owner, key;
      attribute vec3 heat;
      varying vec3 world, facing, hue;
      varying float warmth, picked;
      #define TRACKS ${light.signal.value.length}
      uniform vec4 signal[TRACKS];
      uniform vec3 tint[TRACKS];
      void main() {
        vec4 s = signal[int(owner)];
        // A rack of bars lights the one nearest the note being played.
        float match = key > 5. ? 1. : exp(-pow((s.z - key) * 5.5, 2.));
        warmth = heat.x + match * (heat.y * s.x + heat.z * s.y);
        hue = tint[int(owner)];
        picked = s.w;
        vec4 at = modelMatrix * vec4(position, 1.);
        world = at.xyz;
        facing = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 world, facing, hue;
      varying float warmth, picked;
      ${lighting}
      void main() {
        // Hoist chains run up out of sight through the ring girder.
        if (world.y > 45.2) discard;
        vec3 V = normalize(cameraPosition - world);
        vec3 N = normalize(facing);
        if (dot(N, V) < 0.) N = -N;
        vec3 pits = texture(field, world * .21).rgb - .5;
        vec3 scale = texture(field, world * .043 + .5).rgb;
        N = normalize(N + .07 * pits);
        float rust = smoothstep(.5, .95, scale.r + .2 * pits.g);
        // Plate iron: a seam every arm's length and a row of rivets along it.
        float upright = 1. - abs(N.y);
        float lap = fract(world.y / 1.25) - .5;
        float seam = (1. - smoothstep(.006, .02, abs(abs(lap) - .47))) * upright;
        vec2 dot2 = vec2(fract(dot(world.xz, vec2(-N.z, N.x)) / .34) - .5, (abs(lap) - .4) * 3.6);
        float stud = (1. - smoothstep(.12, .2, length(dot2))) * upright;
        vec3 metal = mix(vec3(.019, .02, .023), vec3(.04, .024, .016), .6 * rust) * (.85 + .3 * scale.g) * (1. - .6 * seam);
        float gloss = mix(.85, .3, rust) * (1. + 1.6 * stud);
        vec3 col = illuminate(world, N, V, metal, gloss, 34.);
        // Hot metal: dull red through to white, in the track's own colour.
        float t = warmth * (.92 + .16 * scale.b);
        col *= 1. - .8 * smoothstep(.25, .8, t);
        col += hue * fire(t) * (.15 + 1.15 * t * t);
        // The instrument under the pointer: its edges catch a little more light.
        col += hue * picked * (.06 + .5 * pow(1. - abs(dot(N, V)), 2.));
        gl_FragColor = vec4(haze(col, world), 1.);
      }`,
  });
}
