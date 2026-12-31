import * as THREE from "three";
import { AIR } from "./air.js";
import { dice } from "./gl.js";
import { assign } from "./flocks.js";
import { WINGBEAT, falconShape, speckShape, starlingShape, wingTexture } from "./plumage.js";
import { DRUM_SPAN, PITCH_SPAN, PULSE_SPAN } from "./score.js";
import { SQUASH } from "./wheel.js";

// One texel per bird. The flight of the whole flock is worked out on the GPU
// each frame into three small textures (where, which way, how bright), and
// everything that draws a bird reads its texel: a dart of a few pixels for
// most, a feathered model for those near the lens, and both again in the
// mirrored pass for the water.
const ACROSS = 512;
export const MOST = ACROSS * 256;
export const HISTORY = 128;
const NEAR = 0.27; // the share of birds that have a model to turn into
const CLOSE = 46; // metres from the lens at which they do
const KINDS = { thunder: 1, crack: 2, tick: 3 };

const FLIGHT = /* glsl */`
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  layout(location = 0) out vec4 oPlace;
  layout(location = 1) out vec4 oFlight;
  layout(location = 2) out vec4 oShine;
  uniform sampler2D uSeedA, uSeedB, uSeedC, uLanes, uTrail;
  uniform vec3 uCentre, uRoost;
  uniform vec4 uWheel;   // radius, phase, tilt about x, tilt about z
  uniform vec4 uFlow;    // the flock's clock, its speed in m/s, spread, stir
  uniform vec4 uFate;    // seconds since the falcon struck, roost 0-1, motion 0-1, rows in the trail
  uniform float uDark;

  vec3 onWheel(float angle, float dist, float height) {
    float x = dist * cos(angle), z = dist * sin(angle) * ${SQUASH.toFixed(3)};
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
    vec3 c = texelFetch(uSeedC, texel, 0).xyz;            // a place in the unit ball
    int lane = int(a.w + .5);
    vec4 where = texelFetch(uLanes, ivec2(0, lane), 0);   // along, out, high, length
    vec4 hue = texelFetch(uLanes, ivec2(1, lane), 0);     // tint, how active
    vec4 form = texelFetch(uLanes, ivec2(2, lane), 0);    // reach, swing, girth, kind
    vec4 come = texelFetch(uLanes, ivec2(3, lane), 0);    // arrival 0-1, bearing, share strung out, -
    float clock = uFlow.x, speed = uFlow.y, spread = uFlow.z, stir = uFlow.w;
    float radius = uWheel.x, motion = uFate.z, row = float(lane) + 1.;
    float turn = b.x * 6.2832;

    // ── The body: every part is mixed through it ──
    // Birds fill a shape evenly right up to its skin, which is what gives a
    // murmuration its edge. The shape is a deep lens that draws out into a
    // tail, pinches at a waist and swells again as it turns.
    float tail = .5 + .5 * sin(clock * .13 + .6), waist = .5 + .5 * sin(clock * .19 + 2.4), belly = sin(clock * .105 + 4.);
    float along = c.x + .16 * belly * (1. - c.x * c.x);
    float taper = mix(1., .3, tail * smoothstep(.35, -1., along)) * mix(1., .52, .6 * (1. - tail) * smoothstep(-.2, 1., along));
    float neck = along - .5 * sin(clock * .083);
    taper *= 1. - .58 * waist * exp(-neck * neck * 22.);
    vec3 body = vec3(along * 64. * (1. + .3 * tail), c.y * 27. * taper, c.z * 11.5 * sqrt(taper)) * spread;
    // It banks as it goes, a wave of banking running from head to tail, so
    // that part of it is seen edge-on, nearly black, and part face-on.
    float bank = .75 * sin(clock * .27) + .35 * sin(clock * .16 + 2.) + (.9 * sin(clock * .21 + 1.) + .35) * body.x * .019 / spread;
    body.yz = mat2(cos(bank), -sin(bank), sin(bank), cos(bank)) * body.yz;

    // ── The strands: a playing part streams out of it ──
    float stretch = smoothstep(0., 1., hue.a) * step(b.y, come.z);
    float d = (.5 - a.x) * where.w, behind = a.x * where.w;
    // The melody stays in the air where it was flown: a bird this far
    // behind the head is where the head was that long ago. A flash runs
    // down the strand several times faster than the birds fly.
    vec4 slow = past(behind / speed, ${PITCH_SPAN.toFixed(1)}, row);
    vec4 older = past(behind / speed + .12, ${PITCH_SPAN.toFixed(1)}, row);
    float pitch = slow.r * 2. - 1.;
    float climb = ((slow.r - older.r) * 2. / .12) * form.y * stretch;
    float twist = d * .045 + clock * .22 + row * 1.7;
    // Thick at the root, where it leaves the body, and drawn to a point.
    float fine = form.z * mix(1.2, .34, smoothstep(.72, 0., a.x)) * mix(1., .45, smoothstep(.8, 1., a.x));
    vec2 band = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * (vec2(a.y * 4.6, a.z * 1.5) * fine);
    // It leaves along the body's flank and swings clear towards its head.
    float leave = smoothstep(1., .25, a.x);
    vec3 strand = vec3(where.x * spread + d + where.w * .18,
      where.y * spread + leave * form.x + band.x + 7. * sin(d * .03 + clock * .31 + row),
      where.z * spread * (.35 + .65 * leave) + band.y + form.y * pitch * (.35 + .65 * leave) + 4. * sin(d * .041 - clock * .27 + row * 2.));

    // Within the body a part's notes break from its own quarter and spread.
    vec3 home = vec3(clamp(where.x, -44., 44.), clamp(where.y, -14., 14.), clamp(where.z * .3, -7., 7.)) * spread;
    float from = length((body - home) * vec3(1., 1.3, 1.6));
    vec4 fast = past(mix(from / 62., behind / 48., stretch), ${PULSE_SPAN.toFixed(1)}, row);
    float pulse = fast.g, level = fast.b;
    // The surge forward is the same flash, spread over a few frames.
    float surge = (pulse + past(behind / 48. + .04, ${PULSE_SPAN.toFixed(1)}, row).g + past(behind / 48. + .08, ${PULSE_SPAN.toFixed(1)}, row).g) / 3.;
    strand.x += surge * 2.6;

    vec3 q = mix(body, strand, stretch);

    // Slow folds through everything, so that the body leans and curls.
    q += vec3(sin(q.y * .03 + q.z * .024 + clock * .23), sin(q.x * .026 - clock * .19 + 1.7), sin(q.x * .031 + q.y * .02 + clock * .17 + 4.)) * vec3(6., 12., 13.) * (.55 + .6 * spread);
    q += vec3(sin(q.z * .09 + clock * .5), sin(q.x * .075 - clock * .43), sin(q.x * .06 + q.y * .08 + clock * .47)) * vec3(1.6, 2.6, 3.2);

    // The bass leans on the whole cloud: waves of bunching run out from the
    // core, the belly sags and it draws in.
    float reach = length(q * vec3(.6, 1., 1.25));
    vec4 drums = past(reach / 85., ${DRUM_SPAN.toFixed(1)}, 0.);
    float bass = past(abs(q.x) / 140., ${DRUM_SPAN.toFixed(1)}, 0.).a;
    q.x += motion * bass * 5.2 * sin(q.x * .19 - clock * 2.4);
    q.z -= motion * bass * (6. + 5. * sin(q.x * .045 + clock * .6));
    q.yz *= 1. - .2 * bass * motion;

    // A kick is a shock that leaves the core as a shell.
    vec3 outwards = normalize(q + vec3(.01, .02, .03));
    q += outwards * drums.r * motion * (3.4 + .1 * reach);
    // Hats shiver the skin, as ripples that run round it.
    float fringe = smoothstep(.72, 1., length(c)) * (1. - stretch);
    float hat = past(fract(reach * .06 + b.w * .12) * .14, ${DRUM_SPAN.toFixed(1)}, 0.).b;
    q += outwards * hat * fringe * 2.1 * motion;
    // A snare runs from head to tail as a band of birds that roll their
    // wings to the sun together.
    float flip = past((100. - q.x) / 260., ${DRUM_SPAN.toFixed(1)}, 0.).g;

    // Each bird keeps its own small distance.
    q += vec3(sin(clock * (.7 + .5 * b.w) + turn), sin(clock * (.9 + .4 * b.y) + turn * 1.7), sin(clock * (.8 + .3 * b.z) + turn * 2.3)) * (.45 + 1.1 * stir);

    // The falcon goes through the core. The flock bursts away from its line
    // and takes a few seconds to find itself again.
    float t = uFate.x;
    float burst = 0., rush = 0.;
    vec3 flee = normalize(q * vec3(.75, 1., 1.3) + (vec3(b.w, b.y, b.x) - .5) * 26.);
    if (t > 0. && motion > .5) {
      float open = 1. - exp(-t / .24), close = exp(-t / 2.9);
      float far = 26. + 74. * b.w * b.w + 16. * b.y;
      burst = open * close * far;
      rush = (exp(-t / .24) / .24 * close - open * close / 2.9) * far;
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
      gate.y = 30. + 46. * group;
      gate += c.xzy * vec3(34., 7., 16.);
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
    float order = clamp(.5 + .32 * (q.z / 26.) + .5 * (b.z - .5), 0., 1.);
    float pour = clamp(uFate.y * 1.55 - order * .55, 0., 1.);
    if (pour > 0.) {
      float e = pour * pour * (3. - 2. * pour);
      vec3 site = uRoost + vec3(a.y * 11., 1. + 1.5 * b.w, a.z * 7.);
      vec3 neck = uRoost + vec3(a.y * 2.6 + 6. * sin(clock * .4), 26., a.z * 2.6 + 3.);
      // A curve through the neck halfway down, with a corkscrew round it.
      vec3 control = 2. * neck - .5 * (pos + site);
      vec3 path = (1. - e) * (1. - e) * pos + 2. * (1. - e) * e * control + e * e * site;
      vec3 tangent = 2. * (1. - e) * (control - pos) + 2. * e * (site - control);
      float screw = e * 6. + turn;
      float wide = 5. * sin(e * 3.14159) * (.4 + b.w);
      path += vec3(cos(screw), 0., sin(screw)) * wide;
      fwd = normalize(mix(fwd, normalize(tangent + vec3(-sin(screw), 0., cos(screw)) * wide * 2.), smoothstep(0., .15, pour)));
      pos = path;
      seen *= 1. - smoothstep(.9, 1., pour);
    }


    // Nothing flies through the ground.
    pos.y = max(pos.y, .8 + 2. * b.w);

    // Lean into the turn of the wheel; roll right over on a snare.
    float roll = -.34 + .25 * sin(clock * 1.1 + turn) + flip * 1.25 * motion + pulse * .5 * (.3 + .7 * stretch) + .5 * burst / 60. + bank * .22 * (1. - stretch);
    // Not every bird catches the light at once: the flash is a glitter.
    float phase = fract(b.x * 7. + clock * .8 + pulse * .2);
    float glitter = smoothstep(.6, .96, phase), few = smoothstep(.93, .995, phase);
    float near = exp(-from * .028);
    float lit = mix(pulse * few * (.2 + .8 * near), pulse * (.3 + .7 * glitter) + .14 * level * glitter, stretch);
    vec3 shine = mix(hue.rgb, vec3(1., .9, .75), .15) * lit + vec3(1., .93, .8) * (.6 * flip * (.06 + .94 * glitter) + .35 * hat * fringe * few);
    shine *= 1. - .5 * uDark;
    // Above one, the bird also shows more wing: the bass darkens the cloud.
    oPlace = vec4(pos, seen * (1. + .7 * bass * motion));
    oFlight = vec4(fwd, roll);
    oShine = vec4(shine, 1. + .8 * pulse + 1.2 * min(1., burst / 30.) + .5 * stir);
  }
`;

// Read a bird's texel, turn it to face the way it flies, and beat its wings.
const PERCH = /* glsl */`
  uniform sampler2D uPlace, uFlight, uShine;
  uniform float uTime, uPixel, uSize, uBeat;
  uniform int uNear;
  attribute vec3 limb;
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  ${WINGBEAT}
  struct Bird { vec4 place, shine; vec3 ahead, right, up; float id; };
  Bird birdOf(int index) {
    ivec2 texel = ivec2(index % ${ACROSS}, index / ${ACROSS});
    Bird bird;
    bird.place = texelFetch(uPlace, texel, 0);
    bird.shine = texelFetch(uShine, texel, 0);
    vec4 flight = texelFetch(uFlight, texel, 0);
    bird.id = float(index);
    vec3 f = flight.xyz, r = normalize(cross(f, vec3(0., 1., 0.)) + vec3(1e-4, 0., 0.)), u = cross(r, f);
    float c = cos(flight.w), s = sin(flight.w);
    bird.ahead = f;
    bird.right = r * c + u * s;
    bird.up = cross(bird.right, f);
    return bird;
  }
  void pose(Bird bird, inout vec3 p, inout vec3 n) {
    // Starlings beat fast and then close their wings for a moment. Each
    // bird keeps its own time.
    float turn = hash(bird.id) * 6.2832;
    float beat = uTime * (10. + 3.5 * hash(bird.id + .5)) * uBeat + turn * 3.;
    float glide = smoothstep(.55, .85, sin(uTime * .9 * uBeat + turn * 5.)) * step(bird.shine.a, 1.5);
    float stroke = mix(sin(beat), .12, glide);
    float fold = mix(.42 * max(0., cos(beat)), .3, glide) + .06;
    beatWing(p, n, limb, stroke, mix(-cos(beat), 0., glide), fold, vec3(.06, .024, .04));
  }
`;

const PLUMAGE = /* glsl */`
  uniform sampler2D uWing;
  uniform float uBarred;
  varying vec3 vNormal, vWorld, vShine, vLimb, vBody;
  varying vec2 vAt;
  void main() {
    if (uMirror > .5 && vWorld.y < 0.) discard;
    vec3 view = normalize(cameraPosition - vWorld), n = normalize(vNormal);
    bool below = dot(n, view) < 0.;
    if (below) n = -n;
    vec3 albedo, col;
    float through = 0., gloss = .6, grain = 0.;
    if (vLimb.z > .5 && vLimb.z < 1.5) {
      vec4 wing = texture2D(uWing, vec2(vAt.x, vAt.y));
      if (wing.a < .5) discard;
      grain = wing.r;
      // Each wing feather has a pale edge; the light comes through brown.
      albedo = mix(vec3(.03, .027, .03) * (.5 + 1.5 * wing.r), vec3(.3, .21, .12), wing.g * .5);
      if (uBarred > .5) {
        float bars = smoothstep(.35, .65, fract(vAt.y * 5.5 + vAt.x * 7. + .4 * noise2(vAt * 40.)));
        albedo = below || n.y * dot(n, view) < 0. ? mix(vec3(.42, .36, .28), vec3(.09, .08, .075), bars) : vec3(.075, .085, .1) * (.6 + wing.r);
      }
      through = uBarred > .5 ? .35 : .85;
      gloss = .35;
    } else if (vLimb.z > 2.5) {
      albedo = uBarred > .5 ? vec3(.09, .09, .1) : vec3(.1, .085, .06);
    } else {
      float dots = noise2(vBody.xz * 105. + vBody.y * 70.);
      albedo = vec3(.017, .017, .021);
      // In winter a starling is flecked all over, most on the breast.
      if (uBarred < .5) albedo = mix(albedo, vec3(.42, .33, .2), smoothstep(.72, .84, dots) * (.4 + .6 * smoothstep(.04, -.03, vBody.y)) * step(vLimb.z, .5));
      else {
        float pale = smoothstep(.02, -.02, vBody.y - .02 * smoothstep(.1, .2, vBody.x));
        float bars = smoothstep(.4, .6, fract(vBody.x * 34. + .5 * dots));
        albedo = mix(vec3(.05, .056, .066), mix(vec3(.26, .235, .2), vec3(.14, .125, .11), bars * .6 * smoothstep(.14, .06, vBody.x)), pale);
        // The dark hood and moustache.
        albedo = mix(albedo, vec3(.03, .033, .04), smoothstep(.165, .185, vBody.x) * smoothstep(-.022, .006, vBody.y));
        if (vLimb.z > 1.5) albedo = mix(vec3(.05, .052, .06), vec3(.085, .083, .083), smoothstep(.3, .7, fract(vAt.x * 6.)));
      }
      if (vLimb.z > 1.5) through = .5;
    }
    col = lit(albedo, n, vWorld, 0., 1.);
    // Backlit wings glow the colour of strong tea.
    float behind = max(dot(-n, uSun), 0.);
    col += uLight * vec3(.2, .1, .042) * through * behind * (.3 + .8 * grain) * .3183 * .75;
    // Oil on water: the sheen slides from purple to green as the angle does.
    vec3 h = normalize(view + uSun);
    float sheen = pow(max(dot(n, h), 0.), 22.), edge = pow(clamp(1. - dot(n, view), 0., 1.), 4.);
    vec3 oil = mix(vec3(.55, .2, .75), vec3(.12, .62, .42), smoothstep(.55, .95, dot(n, view) + .3 * vBody.x));
    if (uBarred > .5) oil = vec3(.12, .13, .15);
    col += (uLight * sheen * .11 + skylight(n) * (.03 + .32 * edge)) * oil * gloss * 1.6;
    col += uLight * edge * pow(clamp(dot(-view, uSun), 0., 1.), 4.) * vec3(.5, .4, .3) * mix(.2, .07, uBarred);
    col += vShine * (uLight * .06 + skylight(vec3(0., 1., 0.)) * .22) * (.4 + max(dot(n, uSun), 0.) + .4 * through);
    gl_FragColor = vec4(inMist(col, vWorld), 1.);
  }
`;

export function createBirds(scene, air, renderer) {
  // Positions need more than half-float precision a few hundred metres out.
  const precise = renderer.extensions.has("EXT_color_buffer_float");
  const rng = dice(7741);
  const rows = MOST / ACROSS;
  const seedA = new Float32Array(MOST * 4), seedB = new Float32Array(MOST * 4), seedC = new Float32Array(MOST * 4);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-6, rng()))) * Math.cos(2 * Math.PI * rng());
  const within = (x, most) => Math.max(-most, Math.min(most, x));
  for (let i = 0; i < MOST; i++) {
    seedA.set([rng(), within(gauss(), 2.2), within(gauss(), 2.2), 0], i * 4);
    seedB.set([rng(), rng(), rng(), rng()], i * 4);
    const y = rng() * 2 - 1, a = rng() * 2 * Math.PI, r = Math.cbrt(rng()), w = Math.sqrt(1 - y * y);
    // One in seven flies loose round the outside.
    const loose = r * (rng() < 0.14 ? 1.04 + 0.42 * rng() ** 2 : 1);
    seedC.set([loose * w * Math.cos(a), loose * y, loose * w * Math.sin(a), 0], i * 4);
  }
  const data = (array, width, height, type = THREE.FloatType) => {
    const texture = new THREE.DataTexture(array, width, height, THREE.RGBAFormat, type);
    texture.needsUpdate = true;
    return texture;
  };
  const texA = data(seedA, ACROSS, rows), texB = data(seedB, ACROSS, rows), texC = data(seedC, ACROSS, rows);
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
      uSeedA: { value: texA }, uSeedB: { value: texB }, uSeedC: { value: texC }, uLanes: { value: lanes }, uTrail: { value: trail },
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
  const wing = wingTexture();

  const uniforms = {
    ...air, uWing: { value: wing }, uBarred: { value: 0 },
    uPlace: { value: state.textures[0] }, uFlight: { value: state.textures[1] }, uShine: { value: state.textures[2] },
    uTime: { value: 0 }, uNear: { value: 0 }, uSize: { value: 0.6 }, uBeat: { value: 1 },
  };
  // The many: dark darts, a few pixels each.
  const specks = new THREE.InstancedMesh(speckShape(), new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    // Too small to be in the depth, so they leave their cover in the frame's
    // alpha instead: the lens draws the mist behind them, not over them.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      ${PERCH}
      varying vec3 vNormal, vWorld, vShine;
      varying float vSeen, vWing;
      void main() {
        Bird bird = birdOf(gl_InstanceID);
        float dist = length(bird.place.xyz - cameraPosition);
        // Close to, a bird is either drawn properly by the other mesh or
        // keeps out of the way.
        float hide = gl_InstanceID < uNear ? step(dist, ${CLOSE.toFixed(1)}) : smoothstep(${(CLOSE + 10).toFixed(1)}, ${(CLOSE - 12).toFixed(1)}, dist);
        if (bird.place.w <= .001 || hide >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 p = position, n = normal;
        pose(bird, p, n);
        float size = uSize * (.86 + .3 * hash(bird.id + .25)) * (1. + .5 * max(bird.place.w - 1., 0.));
        // Never thinner than a couple of pixels: far birds keep their size
        // on screen and give up opacity instead.
        float grow = max(1., 2.5 * dist / (size * uPixel));
        vSeen = min(bird.place.w, 1.) * pow(1. / grow, .8) * (1. - hide);
        vWing = abs(limb.x);
        vWorld = bird.place.xyz + (bird.ahead * p.x + bird.up * p.y + bird.right * p.z) * size * grow;
        vNormal = bird.ahead * n.x + bird.up * n.y + bird.right * n.z;
        vShine = bird.shine.rgb;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vNormal, vWorld, vShine;
      varying float vSeen, vWing;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 view = normalize(cameraPosition - vWorld), n = normalize(vNormal);
        if (dot(n, view) < 0.) n = -n;
        float face = max(dot(n, uSun), 0.), ahead = clamp(dot(-view, uSun), 0., 1.);
        vec3 col = vec3(.02, .019, .024) * (skylight(n) + uLight * .3183 * face);
        col += uLight * vec3(.2, .1, .042) * .12 * vWing * max(dot(-n, uSun), 0.) * pow(ahead, 2.);
        col += uLight * vec3(.13, .1, .15) * .1 * pow(max(dot(n, normalize(view + uSun)), 0.), 16.);
        col += vShine * (uLight * .3 + skylight(vec3(0., 1., 0.)) * .8) * (.6 + .8 * face + .4 * vWing);
        gl_FragColor = vec4(inMist(col, vWorld) * vSeen, vSeen);
      }`,
  }), MOST);
  // The few: feathered, solid, and in the depth the lens focuses by.
  const models = new THREE.InstancedMesh(starlingShape(), new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${PERCH}
      attribute vec2 at;
      varying vec3 vNormal, vWorld, vShine, vLimb, vBody;
      varying vec2 vAt;
      void main() {
        Bird bird = birdOf(gl_InstanceID);
        float dist = length(bird.place.xyz - cameraPosition);
        if (bird.place.w <= .001 || dist > ${CLOSE.toFixed(1)} || dist < 1.1) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 p = position, n = normal;
        vBody = p;
        pose(bird, p, n);
        float size = uSize * (.86 + .3 * hash(bird.id + .25));
        vWorld = bird.place.xyz + (bird.ahead * p.x + bird.up * p.y + bird.right * p.z) * size;
        vNormal = bird.ahead * n.x + bird.up * n.y + bird.right * n.z;
        vShine = bird.shine.rgb;
        vLimb = limb;
        vAt = at;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: `${AIR}${PLUMAGE}`,
  }), Math.ceil(MOST * NEAR));
  for (const mesh of [specks, models]) {
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
  }
  specks.renderOrder = 5;

  // The falcon is posed on the CPU: there is only one.
  const stoop = { value: new THREE.Vector4(0, 0, 1, 0) }; // stroke, late, fold, -
  const hunter = new THREE.Mesh(falconShape(), new THREE.ShaderMaterial({
    uniforms: { ...air, uWing: { value: wing }, uBarred: { value: 1 }, uStoop: stoop }, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform vec4 uStoop;
      attribute vec3 limb;
      attribute vec2 at;
      varying vec3 vNormal, vWorld, vShine, vLimb, vBody;
      varying vec2 vAt;
      ${WINGBEAT}
      void main() {
        vec3 p = position, n = normal;
        vBody = p;
        beatWing(p, n, limb, uStoop.x, uStoop.y, uStoop.z, vec3(.055, .022, .05));
        vWorld = (modelMatrix * vec4(p, 1.)).xyz;
        vNormal = mat3(modelMatrix) * n;
        vShine = vec3(0.);
        vLimb = limb;
        vAt = at;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: `${AIR}${PLUMAGE}`,
  }));
  hunter.frustumCulled = false;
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
  function fly(renderer, { score, step, flock: wheel, evening, windows, clock, speed, spread, stir, motion, time, count, strike, dark, roost, close }) {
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
    specks.count = flocks.length ? Math.min(MOST, count) : 0;
    // Models only when the camera is anywhere near the birds.
    models.count = uniforms.uNear.value = close ? Math.round(specks.count * NEAR) : 0;
    // Fewer birds are each a little larger, so the flock keeps its weight.
    uniforms.uSize.value = 0.6 * (110000 / Math.max(1, count)) ** 0.24;
    const height = Math.ceil(specks.count / ACROSS);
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
    for (const item of [texA, texB, texC, lanes, trail, wing, state, flight, quad.geometry]) item.dispose();
  }
  return {
    cast, fly, dispose, uniforms, hunter, stoop, state,
    // A mirrored bird is never near enough to need its feathers.
    mirrored(on) { models.visible = !on; },
  };
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
