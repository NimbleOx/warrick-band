// What every shader in the scene shares: one set of uniforms (the clock, the
// festival's glow, the fireworks lighting the town) and the GLSL for the
// night air and the paper shapes.
//
// The river's reflection is drawn by rendering the scene a second time with
// `flip` at -1: every vertex shader multiplies its world height by it, which
// mirrors the town in the water plane without a second camera.
import * as THREE from "three";

export const MOON = new THREE.Vector3(0.93, 0.21, -0.3).normalize();

export function createShared() {
  return {
    flip: { value: 1 },
    clock: { value: 0 }, // seconds of wall time, for flames and ripples
    now: { value: 0 }, // seconds into the song
    glow: { value: 0 }, // how loud the night is, 0 to 1
    bass: { value: 0 },
    still: { value: 0 }, // 1 with reduced motion
    outro: { value: 0 },
    aloft: { value: 0 }, // how full the sky is, 0 to 1
    moonDir: { value: MOON },
    frame: { value: new THREE.Vector2(1, 1) }, // drawing buffer, in pixels
    flashAt: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // xyz and strength
    flashHue: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
    papers: { value: 1e9 }, // pixels across at which a card becomes a solid lantern
    aura: { value: null }, // the light the lanterns throw down, seen from above
    auraBox: { value: new THREE.Vector4(-300, -96, 480, 192) }, // its corner and size, in metres
    moonMap: { value: null }, // what the moon can see
    moonView: { value: new THREE.Matrix4() },
  };
}

export const COMMON = /* glsl */`
  uniform float flip, clock, now, glow, bass, still, outro, aloft;
  uniform vec3 moonDir;
  uniform vec2 frame;
  uniform vec4 flashAt[4];
  uniform vec3 flashHue[4];
  uniform float papers;
  uniform sampler2D aura;
  uniform vec4 auraBox;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0., gain = .5;
    for (int i = 0; i < 4; i++) {
      sum += gain * noise(p);
      p = p * 2.03 + 7.1;
      gain *= .5;
    }
    return sum;
  }

  // The coloured light of the lanterns overhead, at a place on the ground.
  vec3 auraAt(vec2 xz) {
    vec2 at = (xz - auraBox.xy) / auraBox.zw;
    vec2 edge = smoothstep(vec2(0.), vec2(.08), at) * smoothstep(vec2(1.), vec2(.92), at);
    vec3 sum = texture2D(aura, at).rgb;
    // The eye adapts: a hundred lanterns are not a hundred times one.
    return sum / (1. + 1.1 * max(sum.r, max(sum.g, sum.b))) * edge.x * edge.y;
  }

  // The camera as the mirrored pass sees it.
  vec3 eyeAt() { return vec3(cameraPosition.x, cameraPosition.y * flip, cameraPosition.z); }

  // How much air a ray crosses when the air thins with height.
  float column(float density, float fall, vec3 eye, float slope, float dist) {
    return density * exp(-max(eye.y, 0.) * fall) * (1. - exp(-dist * slope * fall)) / (slope * fall);
  }
  // Night air in two layers: thin blue haze up to the hilltops, and a low
  // mist over the river and streets that the lamps turn amber. Both are
  // brighter toward the moon and round a bursting shell.
  vec3 mist(vec3 color, vec3 p) {
    vec3 eye = eyeAt();
    vec3 ray = p - eye;
    float dist = length(ray);
    vec3 dir = ray / dist;
    float slope = abs(dir.y) < 1e-3 ? 1e-3 : dir.y;
    float high = column(.0021, .016, eye, slope, dist);
    float low = column(.0046, .085, eye, slope, dist);
    float veil = 1. - exp(-high - low);
    vec3 blue = vec3(.011, .02, .052);
    vec3 amber = mix(blue, vec3(.115, .05, .03) * (.4 + .75 * glow + .3 * aloft), .8);
    vec3 air = (blue * high + amber * low) / max(high + low, 1e-5);
    // Every lantern colours the damp air beneath it.
    if (flip > 0.) {
      vec3 hung = vec3(0.);
      for (float i = .5; i < 4.; i++) {
        vec3 q = eye + dir * min(dist, 170.) * i / 4.;
        hung += auraAt(q.xz) * exp(-max(q.y, 0.) * .045);
      }
      air += hung * .06;
    }
    air += vec3(.42, .5, .68) * .045 * pow(max(dot(dir, moonDir), 0.), 6.);
    for (int i = 0; i < 4; i++) {
      vec3 to = flashAt[i].xyz - eye;
      air += flashHue[i] * flashAt[i].w * .012 * pow(max(dot(dir, normalize(to)), 0.), 12.);
    }
    return mix(color, air, veil);
  }

  // Signed distance to a paper lantern's outline. The body fits in a unit
  // square; q.y points up.
  float box(vec2 q, vec2 size, float bevel) {
    vec2 d = abs(q) - size + bevel;
    return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - bevel;
  }
  float paper(vec2 q, float shape) {
    if (shape < .5) return box(vec2(q.x / (.86 + .32 * (q.y + .5)), q.y), vec2(.34, .56), .13); // tall, flared sky lantern
    if (shape < 1.5) return min(length(q) - .47, box(vec2(q.x, abs(q.y) - .5), vec2(.17, .06), .02)); // globe with caps
    if (shape < 2.5) return box(q, vec2(.62, .4), .24); // broad drum
    if (shape < 3.5) return max(abs(q.x) * .5 + abs(q.y) * .69, abs(q.x)) - .42; // tall hexagon
    if (shape < 4.5) { // onion bulb
      float y = q.y + .12;
      float r = .46 * (1. - .62 * smoothstep(0., .78, y));
      return length(vec2(q.x, min(y, 0.) + max(y - .72, 0.))) - r;
    }
    if (shape < 5.5) return (abs(q.x) + abs(q.y) * .82 - .5) * .7; // diamond
    if (shape < 6.5) return box(q, vec2(.21, .6), .2); // slim tube
    if (shape < 7.5) return box(q, vec2(.4, .4), .03); // cube
    if (shape < 8.5) return box(vec2(q.x / (1.16 - .42 * (q.y + .5)), q.y), vec2(.36, .48), .1); // bell
    return box(vec2(q.x, q.y + .2), vec2(.5, .17), .16); // floating bowl
  }
  // Lit paper, as colour and cover. The flame sits at the foot: the paper is
  // brightest round it and darkens toward the crown and the edges, like a
  // cylinder lit from inside, with bamboo hoops and a darker frame. As a
  // lantern cools (\`heat\` falls) the paper dims faster than the flame, so an
  // old one is a coal in a faint shell. Outside the paper is a small halo.
  vec4 lit(vec2 q, float d, vec3 color, float shape, float px, float heat) {
    float body = smoothstep(px, -px, d);
    float flame = exp(-1.9 * length((q - vec2(0., shape > 8.5 ? -.05 : -.32)) * vec2(1.25, 1.)));
    float curve = sqrt(clamp(1. - q.x * q.x * 2.9, 0., 1.));
    float hoops = shape > 8.5 || px > .05 ? 1. : 1. - .22 * smoothstep(.36, .5, abs(fract(q.y * 3.6 + .25) - .5));
    float edge = smoothstep(-.085, -.015, d);
    float warm = min(heat, 1.7);
    // As the flame sinks the light reddens, like a coal.
    color *= mix(vec3(1., .7, .56), vec3(1.), smoothstep(.1, 1.1, heat));
    warm = pow(warm, .72) * 1.12;
    vec3 dye = mix(color * color, mix(color, vec3(1., .72, .38), .3), clamp(flame * 1.3 * curve, 0., 1.));
    vec3 glowing = dye * (.1 + 1.75 * flame) * (.42 + .58 * curve) * hoops * (1. - .5 * edge) * warm
      + vec3(1., .78, .5) * pow(flame, 4.) * 1.1 * warm;
    // A trace of glow on the damp air, gone before the edge of the card.
    float halo = exp(-max(d, 0.) * 5.) * .05 * (1. - body) * warm * (1. - smoothstep(.75, 1.35, length(q)));
    return vec4(glowing * body + color * halo, body * min(.9, .25 + heat * 1.4));
  }
`;

// A screen-filling triangle for the lens and the water's blur.
export const SCREEN = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;
