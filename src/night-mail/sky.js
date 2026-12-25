import * as THREE from "three";
import { AIR } from "./air.js";

// The night sky: a low moon ahead and to the left, cloud lit along its
// edges, far ranges on the horizon and, for pads and voices, slow curtains
// of coloured light. It also lights the train as its reflection map.
export function createSky(air) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, twinkle: { value: 0 }, mirror: { value: 0 } },
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 ray;
      uniform float twinkle, mirror;
      ${AIR}
      float hash(vec3 p) {
        p = fract(p * .3183099 + .1);
        p *= 17.;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float cloud(vec2 p) {
        p *= 256.;
        return soft(p).r * .5 + soft(p * 2.03 + 31.).g * .27 + soft(p * 4.1 + 70.).b * .15 + soft(p * 8.3).a * .08;
      }
      void main() {
        vec3 d = normalize(ray);
        vec3 low = hazeColor(d);
        float up = max(d.y, 0.);
        float turn = atan(d.x, -d.z);
        float m = dot(d, moonDir);
        vec3 col = mix(low, zenith + dawn * vec3(.02, .07, .17), 1. - exp(-4.2 * up));

        // Stars thin out towards the moon and the dawn.
        vec3 g = d * 170.;
        vec3 id = floor(g);
        float h = hash(id);
        vec3 o = fract(g) - .5 - (vec3(hash(id + 7.), hash(id + 13.), hash(id + 29.)) - .5) * .7;
        float star = smoothstep(.12, 0., length(o)) * pow(h, 8.);
        star *= .6 + .4 * sin(clock * (1.5 + 5. * h) + h * 90.) + twinkle;
        col += vec3(.75, .86, 1.) * star * 12. * smoothstep(.02, .3, d.y) * (1. - .8 * dawn) * (1. - smoothstep(.9, 1., m));

        // Curtains of light for the pads and voices.
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          float height = .2 + .13 * fk + .05 * sin(turn * 2. + fk * 2.1 + clock * .05);
          float band = exp(-pow((d.y - height) / (.075 + .03 * fk), 2.));
          float rays = .35 + .65 * texture2D(grain, vec2(turn * .32 + fk * .37 + clock * .003, d.y * .12 + fk * .21)).r;
          col += pads[k] * band * rays;
        }

        vec2 cp = d.xz / (d.y + .17);
        vec2 drift = clock * vec2(.0009, .0003);
        // Long bars of cloud, stretched across the wind.
        vec2 bank = vec2(cp.x * .55 + cp.y * .25, cp.y - cp.x * .12);
        float n = cloud(bank * .0075 + drift);
        float cover = smoothstep(.5, .72, n) * smoothstep(-.01, .2, d.y);
        vec2 toMoon = moonDir.xz / (moonDir.y + .17) - cp;
        vec2 lean = normalize(toMoon) * 1.6;
        float lit = cloud(vec2((cp.x + lean.x) * .55 + (cp.y + lean.y) * .25, cp.y + lean.y - (cp.x + lean.x) * .12) * .0075 + drift);
        float edge = clamp((n - lit) * 7. + .45, 0., 1.);
        float near = pow(max(m, 0.), 5.);
        // Dark bodies with the moon in their thin edges.
        float rim = 4. * cover * (1. - cover);
        vec3 vapour = low * .5 + moonLight * (edge * .03 + rim * (.012 + 2.2 * near * near))
          + dawn * vec3(.5, .2, .12) * edge * smoothstep(-.2, .8, -d.z);
        col = mix(col, vapour, cover * .92);

        // The moon, a little larger than life.
        float angle = acos(clamp(m, -1., 1.));
        vec3 side = normalize(cross(moonDir, vec3(0., 1., 0.)));
        vec2 face = vec2(dot(d, side), dot(d, cross(side, moonDir))) / .021;
        float disc = smoothstep(.021, .0196, angle);
        float maria = cloud(face * .012 + .4);
        vec3 moon = vec3(1., .95, .84) * (5.2 - 3. * smoothstep(.42, .62, maria)) * (1. - .25 * dot(face, face));
        float veil = 1. - .82 * cover;
        col += moon * disc * veil * (1. - .6 * dawn);
        col += (vec3(.5, .62, .9) * exp(-angle * 24.) * .5 + vec3(.3, .42, .7) * exp(-angle * 6.) * .05) * (1. - .7 * dawn) * (.4 + .6 * veil);

        // Two ranges on the horizon, the nearer one darker.
        float far = .028 + .075 * texture2D(grain, vec2(turn * .3183, .13)).r + .03 * texture2D(grain, vec2(turn * 1.114, .37)).g;
        float nearer = .012 + .05 * texture2D(grain, vec2(turn * .6366 + .5, .61)).b + .016 * texture2D(grain, vec2(turn * 2.228, .83)).a;
        vec3 crag = low * .62 + moonLight * .02 * smoothstep(far * .5, far, d.y);
        col = mix(col, crag, smoothstep(far + .003, far - .003, d.y));
        col = mix(col, low * .4, smoothstep(nearer + .003, nearer - .003, d.y));
        if (d.y < 0.) col = mix(low * .4, low, smoothstep(0., -.08, d.y));
        // The reflection map wants something below the horizon too.
        if (mirror > .5 && d.y < 0.) col = low * .35;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;

  // What the wet iron reflects: the same sky, softened.
  const mirror = new THREE.Scene();
  const copy = new THREE.Mesh(dome.geometry, material);
  copy.frustumCulled = false;
  mirror.add(copy);
  let pmrem, map, seen = -1;
  function reflect(renderer, scene) {
    const dawn = air.uniforms.dawn.value;
    if (map && Math.abs(dawn - seen) < 0.12) return;
    seen = dawn;
    pmrem ??= new THREE.PMREMGenerator(renderer);
    const pads = air.uniforms.pads.value.map((c) => c.clone());
    for (const c of air.uniforms.pads.value) c.setScalar(0);
    material.uniforms.mirror.value = 1;
    const next = pmrem.fromScene(mirror, 0.02);
    material.uniforms.mirror.value = 0;
    air.uniforms.pads.value.forEach((c, i) => c.copy(pads[i]));
    map?.dispose();
    map = next;
    scene.environment = map.texture;
  }
  // After a lost context the old map went with it: draw another, and
  // leave the old one's handles alone (they belong to the dead context).
  function forget() {
    map = pmrem = null;
    seen = -1;
  }
  return {
    dome, material, reflect, forget,
    dispose() {
      map?.dispose();
      pmrem?.dispose();
      dome.geometry.dispose();
      material.dispose();
    },
  };
}
