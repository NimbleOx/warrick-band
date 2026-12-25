// Fireworks for the drums. Each burst is one instance of a ball of sparks; a
// spark's place is a function of its age, so a burst looks the same whether
// the song played up to it or was dropped into the middle of it. Only the
// bursts alight right now are sent to the GPU.
//
//   shells    kicks, toms and crashes: a rising comet, then a big ball
//   crackles  snares and claps: a tight burst that flickers out
//   sparklers hats and small percussion: fountains along the bridge parapets
import * as THREE from "three";
import { COMMON } from "./gl.js";
import { after } from "./score.js";

const VERTEX = /* glsl */`
  ${COMMON}
  attribute vec3 corner; // along the streak (0 head, 1 tail), side, spark number
  attribute vec4 centre; // xyz and start (s)
  attribute vec4 form; // radius, seconds alight, fall, flicker
  attribute vec4 fire; // rgb and seed
  attribute float lead; // seconds of comet before the burst
  varying float level, across, along;
  varying vec3 hue;

  vec3 scatter(float n, float seed) {
    float a = hash(vec2(n, seed * 91.7)) * 6.2832, z = hash(vec2(seed * 53.3, n)) * 2. - 1.;
    return vec3(sqrt(1. - z * z) * cos(a), z, sqrt(1. - z * z) * sin(a));
  }
  // Sparks leave fast and are stopped by the air, then sag.
  vec3 where(float n, float age) {
    float life = form.y;
    if (age < 0.) {
      // The comet climbing from its barge.
      float t = 1. + age / max(lead, .01);
      vec3 from = vec3(centre.x - 3., .9, centre.z);
      return mix(from, centre.xyz, 1. - (1. - t) * (1. - t)) + vec3(0., 0., .6 * sin(t * 9. + fire.a * 40.));
    }
    float speed = n < 110. ? .78 + .22 * hash(vec2(n * 1.7, fire.a * 13.)) : .25 + .5 * hash(vec2(n * 1.7, fire.a * 13.));
    float reach = form.x * speed * (1. - exp(-age * 5.5 / life));
    return centre.xyz + scatter(n, fire.a) * reach - vec3(0., form.z * age * age * (.4 + .6 * speed), 0.);
  }
  void main() {
    float n = corner.z;
    float life = form.y;
    float tail = (lead > 0. ? .2 : .1) * (.5 + .5 * life) * (1. - .5 * still);
    // Every corner of a streak shares the head's age, so a spark is drawn
    // whole or not at all. The tail is where the head was a moment ago, and
    // never earlier than the burst (or later than it, for the comet).
    float age = now - centre.w;
    bool comet = age < 0.;
    float mine = age - corner.x * tail, other = age - (1. - corner.x) * tail;
    vec3 p = where(n, comet ? min(mine, 0.) : max(mine, 0.));
    vec3 pOther = where(n, comet ? min(other, 0.) : max(other, 0.));
    float t = clamp(age / life, 0., 1.);
    level = comet ? (n < .5 && age > -lead ? .5 : 0.) : (1. - t) * (1. - t);
    // The first instant is white hot.
    float flash = comet ? 0. : exp(-age * 9.);
    hue = mix(fire.rgb, vec3(1., .95, .85), .06 + .5 * flash);
    // While the ball is still small its sparks lie on top of one another:
    // let it brighten as it opens instead of flashing white.
    float open = 1. - exp(-max(age, 0.) * 5.5 / life);
    if (!comet) level *= .02 + open * open;
    // Crackle: each spark blinks on its own clock, more toward the end.
    float blink = step(.5 - .6 * t, hash(vec2(n, floor(now * 26.) + fire.a * 7.)));
    level *= mix(1., mix(blink * 1.5, .75, still), form.w * smoothstep(.15, .5, t));
    level *= 1. - .6 * still;
    along = corner.x;
    p.y *= flip;
    pOther.y *= flip;
    vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.);
    vec4 clipOther = projectionMatrix * viewMatrix * vec4(pOther, 1.);
    vec2 dir = (clip.xy / clip.w - clipOther.xy / clipOther.w) * frame;
    dir = length(dir) > 1e-4 ? normalize(dir) : vec2(0., 1.);
    if (corner.x > .5) dir = -dir;
    // Wide enough to see from across the town, never thinner than a pixel and a half.
    float metres = (.045 + .002 * form.x) * projectionMatrix[1][1] * frame.y / clip.w;
    float width = max(1.5, metres);
    level *= min(1., metres / 1.5 + .45);
    across = corner.y;
    clip.xy += vec2(-dir.y, dir.x) * corner.y * width / frame * clip.w * 2.;
    gl_Position = level > .001 ? clip : vec4(2., 2., 2., 1.);
  }`;
const FRAGMENT = /* glsl */`
  varying float level, across, along;
  varying vec3 hue;
  void main() {
    // A bright head with a tail that thins and cools behind it.
    float soft = 1. - across * across;
    float body = soft * soft * (.12 + .88 * exp(-along * 5.)) * (1. - along);
    gl_FragColor = vec4(mix(hue, hue * vec3(1., .6, .4), along) * level * body * 4.2, 1.);
  }`;

// One ball of `sparks` streaks, drawn for up to `most` bursts at once.
function volley(shared, sparks, most) {
  const corner = [], index = [];
  for (let n = 0; n < sparks; n++) {
    corner.push(0, -1, n, 0, 1, n, 1, 1, n, 1, -1, n);
    index.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("corner", new THREE.Float32BufferAttribute(corner, 3));
  geometry.setIndex(index);
  const buffers = { centre: 4, form: 4, fire: 4, lead: 1 };
  const attributes = {};
  for (const [name, size] of Object.entries(buffers)) {
    attributes[name] = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attributes[name]);
  }
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  let list = [];
  let longest = 4.5;
  return {
    mesh,
    load(bursts) {
      list = bursts;
      longest = bursts.reduce((most2, b) => Math.max(most2, b.life + b.lead), 0.5);
    },
    // Copy in whatever is alight at `seconds`. For a loop, also the bursts
    // from either side of the seam.
    update(seconds, span, wraps, lit) {
      let count = 0;
      for (const shift of wraps ? [0, -span, span] : [0]) {
        const t = seconds + shift;
        for (let i = after(list, t + 1.2) - 1; i >= 0 && count < most; i--) {
          const b = list[i];
          if (t - b.start > longest) break;
          if (t > b.start + b.life || t < b.start - b.lead) continue;
          attributes.centre.array.set([b.x, b.y, b.z, b.start - shift], count * 4);
          attributes.form.array.set([b.radius, b.life, b.fall, b.flicker], count * 4);
          attributes.fire.array.set([...b.color, b.seed], count * 4);
          attributes.lead.array[count] = b.lead;
          count++;
          if (b.light && t >= b.start) lit?.push({ ...b, age: t - b.start });
        }
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      for (const a of Object.values(attributes)) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * a.itemSize);
        a.needsUpdate = count > 0;
      }
    },
  };
}

export function createFireworks(shared) {
  const kinds = { shell: volley(shared, 230, 28), crackle: volley(shared, 84, 40), sparkler: volley(shared, 30, 160) };
  const lit = [];
  let glare = [0, 0, 0, 0];
  return {
    meshes: Object.values(kinds).map((k) => k.mesh),
    load(score) {
      for (const [name, kind] of Object.entries(kinds)) kind.load(score.fireworks[name]);
    },
    // Returns nothing; writes the four brightest shells into the shared
    // lights that the town, the mist and the sky read.
    update(seconds, score, calm, dt) {
      lit.length = 0;
      for (const kind of Object.values(kinds)) kind.update(seconds, score.span, score.loop, lit);
      for (const b of lit) b.power = b.light * b.velocity * Math.exp(-b.age * (calm ? 1.2 : 4.2)) * (b.radius / 16);
      lit.sort((a, b) => b.power - a.power);
      for (let i = 0; i < 4; i++) {
        const b = lit[i];
        // With reduced motion the town brightens and dims slowly instead of flashing.
        const wanted = b ? b.power * (calm ? 0.4 : 2.1) : 0;
        glare[i] = calm ? glare[i] + (wanted - glare[i]) * Math.min(1, dt * 2.5) : wanted;
        if (b) {
          shared.flashAt.value[i].set(b.x, b.y, b.z, glare[i]);
          shared.flashHue.value[i].set(...b.color);
        } else shared.flashAt.value[i].w = glare[i];
      }
    },
    dispose() {
      for (const kind of Object.values(kinds)) kind.mesh.geometry.dispose();
    },
  };
}
