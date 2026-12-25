import * as THREE from "three";
import { AIR, dice } from "./air.js";
import { assign } from "./flocks.js";
import { DRUM_SPAN, PITCH_SPAN, PULSE_SPAN } from "./score.js";

// One texel per bird. The flight of the whole flock is worked out on the GPU
// each frame into three small textures (where, which way, how bright), and
// the instanced starlings only have to read their own texel. The mirrored
// pass for the water reads the same textures.
const ACROSS = 512;
export const MOST = ACROSS * 200;
export const HISTORY = 128;
const KINDS = { thunder: 1, crack: 2, tick: 3 };

// A starling a wingspan wide: a spindle body, a fanned tail and two pointed
// wings hinged at the shoulder. `limb` is the side (-1, 0 body, 1) and how
// far out along the wing a vertex sits, which is all the wing-beat needs.
function starling() {
  const points = [], limbs = [], faces = [];
  const add = (x, y, z, side = 0, span = 0) => {
    points.push(x, y, z);
    limbs.push(side, span);
    return points.length / 3 - 1;
  };
  const beak = add(0.27, -0.005, 0);
  const head = [add(0.15, 0.048, 0), add(0.15, 0.004, 0.04), add(0.15, -0.036, 0), add(0.15, 0.004, -0.04)];
  const back = [add(-0.02, 0.056, 0), add(-0.02, -0.002, 0.062), add(-0.02, -0.06, 0), add(-0.02, -0.002, -0.062)];
  const rump = add(-0.2, 0.008, 0);
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    faces.push(beak, head[k], head[n], head[k], back[k], back[n], head[k], back[n], head[n], rump, back[n], back[k]);
  }
  faces.push(rump, add(-0.34, 0.012, -0.055), add(-0.34, 0.012, 0.055));
  const shoulder = 0.045;
  for (const s of [-1, 1]) {
    const at = (x, z) => add(x, 0.022, s * z, s, (z - shoulder) / (0.5 - shoulder));
    const rootLead = at(0.1, shoulder), rootTrail = at(-0.1, shoulder);
    const wristLead = at(0.135, 0.26), elbowTrail = at(-0.115, 0.17), wristTrail = at(-0.07, 0.29);
    const tip = at(-0.075, 0.5);
    faces.push(rootLead, wristLead, rootTrail, rootTrail, wristLead, elbowTrail, elbowTrail, wristLead, wristTrail, wristLead, tip, wristTrail);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("limb", new THREE.Float32BufferAttribute(limbs, 2));
  geometry.setIndex(faces);
  return geometry;
}

// A peregrine in a stoop: a heavier body, the wings half closed and swept
// back into a point.
function falconShape() {
  const points = [], faces = [];
  const add = (x, y, z) => points.push(x, y, z) / 3 - 1;
  const beak = add(0.4, -0.01, 0);
  const rings = [[0.26, 0.06], [0.02, 0.085], [-0.25, 0.05]].map(([x, r]) =>
    Array.from({ length: 6 }, (_, k) => add(x, r * Math.cos(k * Math.PI / 3) * 0.85, r * Math.sin(k * Math.PI / 3))));
  const vent = add(-0.42, 0, 0);
  for (let k = 0; k < 6; k++) {
    const n = (k + 1) % 6;
    faces.push(beak, rings[0][k], rings[0][n], vent, rings[2][n], rings[2][k]);
    for (let j = 0; j < 2; j++) faces.push(rings[j][k], rings[j + 1][k], rings[j + 1][n], rings[j][k], rings[j + 1][n], rings[j][n]);
  }
  faces.push(vent, add(-0.8, 0.01, -0.09), add(-0.8, 0.01, 0.09));
  // The crossbow: out to the wrist, then sharply back to a point.
  for (const s of [-1, 1]) {
    const lead = add(0.22, 0.03, s * 0.07), trail = add(-0.22, 0.03, s * 0.07);
    const wrist = add(0.3, 0.07, s * 0.42), hand = add(-0.12, 0.05, s * 0.36), tip = add(-0.58, 0.06, s * 0.64);
    faces.push(lead, wrist, trail, trail, wrist, hand, wrist, tip, hand);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  geometry.dispose();
  return flat;
}

const FLIGHT = /* glsl */`
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  layout(location = 0) out vec4 oPlace;
  layout(location = 1) out vec4 oFlight;
  layout(location = 2) out vec4 oShine;
  uniform sampler2D uSeedA, uSeedB, uLanes, uTrail;
  uniform vec3 uCentre, uRoost;
  uniform vec4 uWheel;   // radius, phase, tilt about x, tilt about z
  uniform vec4 uFlow;    // the flock's clock, its speed in m/s, spread, stir
  uniform vec4 uFate;    // seconds since the falcon struck, roost 0-1, motion 0-1, rows in the trail
  uniform float uDark;

  vec3 onWheel(float angle, float dist, float height) {
    float x = dist * cos(angle), z = dist * sin(angle);
    float cx = cos(uWheel.z), sx = sin(uWheel.z), cz = cos(uWheel.w), sz = sin(uWheel.w);
    float y1 = height * cx - z * sx, z1 = height * sx + z * cx;
    return uCentre + vec3(x * cz - y1 * sz, x * sz + y1 * cz, z1);
  }
  vec4 past(float seconds, float span, float row) {
    float x = clamp(seconds / span, 0., 1.) * ${(HISTORY - 1).toFixed(1)} + .5;
    return texture(uTrail, vec2(x / ${HISTORY.toFixed(1)}, (row + .5) / uFate.w));
  }

  void main() {
    ivec2 texel = ivec2(gl_FragCoord.xy);
    vec4 a = texelFetch(uSeedA, texel, 0), b = texelFetch(uSeedB, texel, 0);
    int lane = int(a.w + .5);
    vec4 where = texelFetch(uLanes, ivec2(0, lane), 0);   // along, out, high, length
    vec4 hue = texelFetch(uLanes, ivec2(1, lane), 0);     // tint, how active
    vec4 form = texelFetch(uLanes, ivec2(2, lane), 0);    // reach, swing, girth, kind
    vec4 come = texelFetch(uLanes, ivec2(3, lane), 0);    // arrival 0-1, bearing, lead, -
    float clock = uFlow.x, speed = uFlow.y, spread = uFlow.z, stir = uFlow.w;
    float radius = uWheel.x, motion = uFate.z, row = float(lane) + 1.;

    // Along the strand. At rest the birds of a part hang in a lobe of the
    // cloud; as it plays they string out head to tail.
    float u = a.x;
    float bell = .55 * log((u + .003) / (1.003 - u));
    // Half of a pitched part strings out; the rest, and the drums, keep
    // to the body of the flock.
    float stretch = smoothstep(0., 1., hue.a) * step(b.y, come.z);
    float d = mix(bell * 38. * spread, (.5 - u) * where.w, stretch);
    float behind = max(0., where.w * .5 - d);

    // The melody stays in the air where it was flown: a bird this far
    // behind the head is where the head was that long ago. A flash runs
    // down the strand several times faster than the birds fly.
    vec4 slow = past(behind / speed, ${PITCH_SPAN.toFixed(1)}, row);
    vec4 older = past(behind / speed + .12, ${PITCH_SPAN.toFixed(1)}, row);
    vec4 fast = past(behind / 48., ${PULSE_SPAN.toFixed(1)}, row);
    // The contour already glides between notes and settles in a silence,
    // so nothing here may switch on or off with a note.
    float pitch = slow.r * 2. - 1.;
    float climb = ((slow.r - older.r) * 2. / .12) * form.y * stretch;
    float pulse = fast.g, level = fast.b;
    // The surge forward is the same flash, spread over a few frames.
    float surge = (pulse + past(behind / 48. + .04, ${PULSE_SPAN.toFixed(1)}, row).g + past(behind / 48. + .08, ${PULSE_SPAN.toFixed(1)}, row).g) / 3.;

    // Across it. The body is a thick sheet that banks and twists along its
    // length, showing the eye now its edge and now its face, which is where
    // a murmuration's dark bands come from. A strand is a narrow band that
    // twists faster.
    float twist = d * .04 + clock * .19 + row * 1.7;
    vec2 band = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * (vec2(a.y * 6.5, a.z * 2.2) * form.z);
    float bank = .8 * sin(clock * .27) + .45 * sin(clock * .16 + 2.) + .013 * (where.x * .45 * spread + d) * sin(clock * .21 + 1.);
    vec2 sheet = mat2(cos(bank), -sin(bank), sin(bank), cos(bank)) * (vec2(a.y * 23., a.z * 7.) * spread);
    vec2 across = mix(sheet, band, stretch);

    // Cloud coordinates: metres ahead of the core, outward from the wheel's
    // axis, and up.
    vec3 q = vec3(where.x * spread * mix(.45, 1., stretch) + d + surge * 2.6 * stretch,
      where.y * spread * mix(.45, 1., stretch) + stretch * form.x + across.x,
      where.z * mix(.3, .55 + .45 * spread, stretch) + across.y + stretch * form.y * pitch);

    // Slow folds through the whole cloud, so lobes smear into sheets and tendrils.
    vec3 fold = vec3(sin(q.y * .043 + q.z * .031 + clock * .23), sin(q.z * .05 + q.x * .027 - clock * .19 + 1.7), sin(q.x * .036 + q.y * .04 + clock * .17 + 4.));
    q += fold * (9. + 14. * (1. - stretch)) * spread;
    q += vec3(sin(q.z * .11 + clock * .5), sin(q.x * .09 - clock * .43), sin(q.y * .1 + clock * .47)) * 2.6;

    // The bass leans on everything: waves of bunching run out from the
    // core, the belly sags and the cloud draws in.
    float reach = length(q * vec3(.6, 1., 1.25));
    vec4 drums = past(reach / 85., ${DRUM_SPAN.toFixed(1)}, 0.);
    float bass = past(abs(q.x) / 140., ${DRUM_SPAN.toFixed(1)}, 0.).a;
    q.x += motion * bass * 6.5 * sin(q.x * .17 - clock * 2.4);
    q.z -= motion * bass * (7. + 6. * sin(q.x * .045 + clock * .6));
    q.yz *= 1. - .2 * bass * motion;

    // A kick is a shock that leaves the core as a shell.
    vec3 outwards = normalize(q + vec3(.01, .02, .03));
    q += outwards * drums.r * motion * (5.5 + .11 * reach);
    // Hats shiver the fringe.
    float fringe = smoothstep(1.1, 2.3, length(vec3(bell, a.y, a.z)));
    // The shiver runs round the fringe as ripples, not bird by bird.
    float hat = past(fract(reach * .06 + b.w * .12) * .14, ${DRUM_SPAN.toFixed(1)}, 0.).b;
    q += outwards * hat * fringe * 2.4 * motion;
    // A snare runs through the cloud from head to tail as a band of birds
    // that roll their wings to the sun together.
    float flip = past((120. - q.x) / 300., ${DRUM_SPAN.toFixed(1)}, 0.).g;

    // Each bird has its own small wandering.
    float turn = b.x * 6.2832;
    q += vec3(sin(clock * (.7 + .5 * b.w) + turn), sin(clock * (.9 + .4 * b.y) + turn * 1.7), sin(clock * (.8 + .3 * b.z) + turn * 2.3)) * (1.2 + 2.4 * stir);

    // The falcon goes through the core. The flock bursts away from its line
    // and takes a few seconds to find itself again.
    float t = uFate.x;
    float burst = 0., rush = 0.;
    vec3 flee = normalize(q + (vec3(b.w, b.y, b.x) - .5) * 34.);
    if (t > 0. && motion > .5) {
      float open = 1. - exp(-t / .2), close = exp(-t / 2.7);
      float far = 34. + 78. * b.w * b.w + 18. * b.y;
      burst = open * close * far;
      rush = (exp(-t / .2) / .2 * close - open * close / 2.7) * far;
      // They come back round in a spiral, not along the line they left by.
      float spin = .9 * open * close * (b.y - .3);
      q.xy = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * q.xy;
      q += flee * burst;
    }

    float angle = uWheel.y + q.x / radius;
    float dist = radius + q.y;
    vec3 pos = onWheel(angle, dist, q.z);
    vec3 fwd = normalize(onWheel(angle + .02, dist, q.z) - pos);
    vec3 outward = normalize(onWheel(angle, dist + 1., q.z) - pos);
    vec3 upward = cross(outward, fwd);
    fwd = normalize(fwd + upward * clamp(climb / speed, -.9, .9)
      + (fwd * flee.x + outward * flee.y + upward * flee.z) * clamp(rush / speed, -1.5, 4.));
    float seen = 1.;

    // Late arrivals come in low from the edge of the marsh in small groups
    // and swing round into their place.
    float group = floor(b.z * 5.) / 5.;
    float join = smoothstep(0., 1., clamp(come.x * 1.7 - group * .7, 0., 1.));
    if (join < 1.) {
      float bearing = come.y + group * 7.3;
      vec3 gate = uCentre + vec3(cos(bearing), 0., sin(bearing)) * (radius + 560.);
      gate.y = 24. + 40. * group;
      gate += vec3(a.y, a.z * .5, bell * .7) * 13.;
      vec3 line = pos - gate;
      vec3 swing = normalize(cross(line, vec3(0., 1., 0.)));
      float bow = sin(join * 3.14159) * (group - .4) * 190.;
      vec3 path = mix(gate, pos, join) + swing * bow + vec3(0., 9. * sin(join * 9. + turn) * (1. - join), 0.);
      fwd = normalize(mix(normalize(line + swing * cos(join * 3.14159) * (group - .4) * 380.), fwd, join * join));
      pos = path;
      seen *= smoothstep(0., .05, join);
    }

    // Last of all they pour down a narrowing spout into the reeds, the
    // lowest birds first.
    float order = clamp(.5 + .32 * (q.z / 30.) + .5 * (b.z - .5), 0., 1.);
    float pour = clamp(uFate.y * 2.5 - order * 1.5, 0., 1.);
    if (pour > 0.) {
      float e = pour * pour * (3. - 2. * pour);
      vec3 site = uRoost + vec3(a.y * 30., .5 + 1.4 * b.w, a.z * 20.);
      vec3 neck = uRoost + vec3(a.y * 5. + 10. * sin(clock * .4), 42., a.z * 5. + 6.);
      // A curve through the neck halfway down, with a corkscrew round it.
      vec3 control = 2. * neck - .5 * (pos + site);
      vec3 path = (1. - e) * (1. - e) * pos + 2. * (1. - e) * e * control + e * e * site;
      vec3 tangent = 2. * (1. - e) * (control - pos) + 2. * e * (site - control);
      float screw = e * 9. + turn;
      float wide = 9. * sin(e * 3.14159) * (.4 + b.w);
      path += vec3(cos(screw), 0., sin(screw)) * wide;
      fwd = normalize(mix(fwd, normalize(tangent + vec3(-sin(screw), 0., cos(screw)) * wide * 2.), smoothstep(0., .15, pour)));
      pos = path;
      seen *= 1. - smoothstep(.9, 1., pour);
    }

    // Lean into the turn of the wheel; roll right over on a snare.
    float roll = -.32 + .25 * sin(clock * 1.1 + turn) + flip * 1.25 * motion + pulse * .55 + .5 * burst / 60.;
    float kind = form.w;
    // Not every bird catches the light at once: the flash is a glitter.
    float glitter = smoothstep(.62, .96, fract(b.x * 7. + clock * .8 + pulse * .2));
    float few = smoothstep(.9, .99, fract(b.x * 7. + clock * .8 + pulse * .2));
    float lit = pulse * (kind > .5 ? .6 * few : mix(.55 * few, .35 + .65 * glitter, stretch)) + .16 * level * stretch * glitter;
    vec3 shine = mix(hue.rgb, vec3(1., .9, .75), .22) * lit + vec3(1., .95, .85) * (.6 * flip * (.1 + .9 * glitter) + .4 * hat * fringe * few);
    shine *= 1. - .6 * uDark;
    // Above one, the bird also shows more wing: the bass darkens the cloud.
    oPlace = vec4(pos, seen * (1. + .6 * bass * motion));
    oFlight = vec4(fwd, roll);
    oShine = vec4(shine, 1. + .8 * pulse + 1.2 * min(1., burst / 30.) + .5 * stir);
  }
`;

const BIRD_VERTEX = /* glsl */`
  uniform sampler2D uPlace, uFlight, uShine;
  uniform float uTime, uPixel, uSize, uBeat;
  attribute vec2 limb;
  varying vec3 vNormal, vWorld, vShine;
  varying float vSeen, vWing;
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  void main() {
    ivec2 texel = ivec2(gl_InstanceID % ${ACROSS}, gl_InstanceID / ${ACROSS});
    vec4 place = texelFetch(uPlace, texel, 0);
    vec4 flight = texelFetch(uFlight, texel, 0);
    vec4 shine = texelFetch(uShine, texel, 0);
    float id = float(gl_InstanceID);
    vec3 f = flight.xyz;
    vec3 r = normalize(cross(f, vec3(0., 1., 0.)) + vec3(1e-4, 0., 0.));
    vec3 u = cross(r, f);
    float c = cos(flight.w), s = sin(flight.w);
    vec3 right = r * c + u * s;
    vec3 up = cross(right, f);

    // Starlings beat fast and then hold their wings for a moment. Each
    // bird keeps its own time.
    float turn = hash(id) * 6.2832;
    float beat = uTime * (10. + 3.5 * hash(id + .5)) * uBeat + turn * 3.;
    float glide = smoothstep(.62, .9, sin(uTime * .8 * uBeat + turn * 5.)) * step(shine.a, 1.3);
    float stroke = mix(sin(beat), .18, glide);
    vec3 p = position;
    vec3 n = normalize(vec3(.25 * sign(position.x - .05), position.y, position.z) + 1e-4);
    vWing = abs(limb.x);
    if (limb.x != 0.) {
      float angle = .82 * stroke * (.35 + .65 * limb.y) + .45 * sin(beat - 1.3) * limb.y * limb.y * (1. - glide);
      float out_ = abs(p.z) - .045;
      p.z = limb.x * (.045 + out_ * cos(angle));
      p.y += out_ * sin(angle);
      n = vec3(0., cos(angle), -limb.x * sin(angle));
    }
    float size = uSize * (.84 + .34 * hash(id + .25)) * (1. + .45 * max(place.w - 1., 0.));
    // Never thinner than a pixel and a half: far birds keep their size on
    // screen and give up opacity instead.
    float dist = length(place.xyz - cameraPosition);
    float grow = max(1., 2.6 * dist / (size * uPixel));
    // A bird about to hit the lens fades instead.
    vSeen = min(place.w, 1.) * pow(1. / grow, .9) * smoothstep(1.2, 4.5, dist);
    vec3 world = place.xyz + (f * p.x + up * p.y + right * p.z) * size * grow;
    vNormal = f * n.x + up * n.y + right * n.z;
    vWorld = world;
    vShine = shine.rgb;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
    if (place.w <= .001) gl_Position = vec4(2., 2., 2., 1.);
  }
`;

const BIRD_FRAGMENT = /* glsl */`
  ${AIR}
  varying vec3 vNormal, vWorld, vShine;
  varying float vSeen, vWing;
  void main() {
    if (uMirror > .5 && vWorld.y < 0.) discard;
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 n = normalize(vNormal);
    if (dot(n, view) < 0.) n = -n;
    // Near-black plumage with an oily sheen. Wings pass a little of the
    // low sun when they are between it and the eye.
    float facing = max(dot(n, uSun), 0.);
    float through = pow(max(dot(-view, uSun), 0.), 3.) * vWing * (1. - facing);
    vec3 body = vec3(.018, .018, .024);
    vec3 col = body * (uAmbient * 1.2 + uLight * (.5 * facing + .3 * through));
    col += uLight * vec3(.14, .1, .2) * pow(max(dot(reflect(-view, n), uSun), 0.), 12.);
    // What the music adds: wings catching the sun in the part's own colour.
    col += vShine * (uLight * 1.5 + uGlow * 1.) * (.7 + .9 * facing + .5 * vWing);
    float alpha = vSeen * (1. - .8 * mistAmount(cameraPosition, vWorld));
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export function createBirds(scene, air, renderer) {
  // Positions need more than half-float precision a few hundred metres out.
  const precise = renderer.extensions.has("EXT_color_buffer_float");
  const rng = dice(7741);
  const rows = MOST / ACROSS;
  const seedA = new Float32Array(MOST * 4), seedB = new Float32Array(MOST * 4);
  const gauss = () => {
    const u = Math.max(1e-6, rng()), v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  for (let i = 0; i < MOST; i++) {
    seedA.set([rng(), Math.max(-2.6, Math.min(2.6, gauss())), Math.max(-2.6, Math.min(2.6, gauss())), 0], i * 4);
    seedB.set([rng(), rng(), rng(), rng()], i * 4);
  }
  const data = (array, width, height, type = THREE.FloatType) => {
    const texture = new THREE.DataTexture(array, width, height, THREE.RGBAFormat, type);
    texture.needsUpdate = true;
    return texture;
  };
  const texA = data(seedA, ACROSS, rows), texB = data(seedB, ACROSS, rows);
  let lanes = data(new Float32Array(16), 4, 1);
  let trail = data(new Uint8Array(HISTORY * 4), HISTORY, 1, THREE.UnsignedByteType);
  trail.magFilter = trail.minFilter = THREE.LinearFilter;

  const state = new THREE.WebGLRenderTarget(ACROSS, rows, {
    count: 3, type: precise ? THREE.FloatType : THREE.HalfFloatType,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false,
  });
  const flight = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: {
      uSeedA: { value: texA }, uSeedB: { value: texB }, uLanes: { value: lanes }, uTrail: { value: trail },
      uCentre: { value: new THREE.Vector3() }, uRoost: { value: new THREE.Vector3() },
      uWheel: { value: new THREE.Vector4() }, uFlow: { value: new THREE.Vector4() },
      uFate: { value: new THREE.Vector4(-100, 0, 1, 1) }, uDark: { value: 0 },
    },
    vertexShader: /* glsl */`
      in vec3 position;
      void main() { gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: FLIGHT,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flight);
  quad.frustumCulled = false;
  const still = new THREE.Camera();

  const uniforms = {
    ...air.uniforms,
    uPlace: { value: state.textures[0] }, uFlight: { value: state.textures[1] }, uShine: { value: state.textures[2] },
    uTime: { value: 0 }, uPixel: { value: 800 }, uSize: { value: 0.62 }, uBeat: { value: 1 },
  };
  const feathers = new THREE.ShaderMaterial({
    uniforms, vertexShader: BIRD_VERTEX, fragmentShader: BIRD_FRAGMENT,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true,
  });
  const shape = starling();
  const flock = new THREE.InstancedMesh(shape, feathers, MOST);
  flock.frustumCulled = false;
  flock.renderOrder = 5;
  flock.count = 0;
  scene.add(flock);

  // The falcon is posed on the CPU: there is only one.
  const hunter = new THREE.Mesh(falconShape(), new THREE.ShaderMaterial({
    uniforms: air.uniforms, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true,
    vertexShader: /* glsl */`
      varying vec3 vNormal, vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        vNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vNormal, vWorld;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 n = normalize(vNormal);
        if (dot(n, view) < 0.) n = -n;
        // Slate above, barred cream below.
        vec3 plumage = mix(vec3(.26, .22, .18), vec3(.03, .035, .045), smoothstep(-.2, .3, normalize(vNormal).y));
        vec3 col = plumage * (uAmbient * .9 + uLight * (.1 + .9 * max(dot(n, uSun), 0.)));
        col += uLight * .2 * pow(1. - max(dot(n, view), 0.), 3.);
        float alpha = 1. - mistAmount(cameraPosition, vWorld);
        gl_FragColor = vec4(col * alpha, alpha);
      }`,
  }));
  hunter.frustumCulled = false;
  hunter.renderOrder = 6;
  hunter.visible = false;
  scene.add(hunter);

  let flocks = [], laneData = new Float32Array(16), trailData = new Uint8Array(HISTORY * 4);

  /** Hand the birds out between the song's parts. */
  function cast(list) {
    flocks = list;
    const count = Math.max(1, list.length);
    const owners = assign(MOST, list.map((flock) => flock.share));
    // Within a part, birds are also handed a place along the strand in an
    // even walk, so a prefix of the list still fills every strand.
    const seen = new Uint32Array(count);
    for (let i = 0; i < MOST; i++) {
      const k = owners[i];
      seedA[i * 4] = ((seen[k]++ + 0.5) * 0.7548776662) % 1;
      seedA[i * 4 + 3] = k;
    }
    texA.needsUpdate = true;
    lanes.dispose();
    trail.dispose();
    laneData = new Float32Array(16 * count);
    trailData = new Uint8Array(HISTORY * 4 * (count + 1));
    lanes = data(laneData, 4, count);
    trail = data(trailData, HISTORY, count + 1, THREE.UnsignedByteType);
    trail.magFilter = trail.minFilter = THREE.LinearFilter;
    flight.uniforms.uLanes.value = lanes;
    flight.uniforms.uTrail.value = trail;
    flight.uniforms.uFate.value.w = count + 1;
    list.forEach((flock, k) => {
      laneData.set([flock.along, flock.out, flock.high, flock.length, ...flock.tint, 0,
        flock.reach, flock.swing, flock.girth, KINDS[flock.family] ?? 0,
        1, (k * 2.39996 + 0.8) % (2 * Math.PI), flock.strung, 0], k * 16);
    });
  }

  /**
   * Fly one frame. `score` and `step` give the music, `flock` the wheel,
   * `evening` the story so far and `windows` each part's arrival in bars.
   */
  function fly(renderer, { score, step, flock: wheel, evening, windows, clock, speed, spread, stir, motion, time, count, strike, dark, roost }) {
    const f = flight.uniforms;
    f.uCentre.value.fromArray(wheel.centre);
    f.uWheel.value.set(wheel.radius, wheel.phase, wheel.tilt[0], wheel.tilt[1]);
    f.uFlow.value.set(clock, speed, spread, stir);
    f.uFate.value.set(strike, evening.roost, motion, flocks.length + 1);
    f.uDark.value = dark;
    f.uRoost.value.fromArray(roost);
    if (score && flocks.length) {
      score.history(trailData, HISTORY, step);
      trail.needsUpdate = true;
      for (let k = 0; k < flocks.length; k++) {
        laneData[k * 16 + 7] = score.part(k, step).active;
        const [from, to] = windows[k] ?? [-2, -1];
        laneData[k * 16 + 12] = evening.lap > 0 ? 1 : clamp01((evening.bar - from) / (to - from));
      }
      lanes.needsUpdate = true;
    }
    uniforms.uTime.value = time;
    uniforms.uBeat.value = 0.35 + 0.65 * motion;
    flock.count = flocks.length ? Math.min(MOST, count) : 0;
    const height = Math.ceil(flock.count / ACROSS);
    if (!height) return;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(state);
    state.scissorTest = true;
    state.scissor.set(0, 0, ACROSS, height);
    state.viewport.set(0, 0, ACROSS, rows);
    renderer.render(quad, still);
    renderer.setRenderTarget(before);
  }

  function dispose() {
    for (const item of [texA, texB, lanes, trail, state, flight, quad.geometry, feathers, shape, hunter.geometry, hunter.material]) item.dispose();
    flock.dispose();
  }
  return { cast, fly, dispose, uniforms, hunter, mesh: flock, state };
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
