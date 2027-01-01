import * as THREE from "three";
import { AIR } from "./air.js";
import { LIGHTS, seating, SITES } from "./cast.js";
import { SLOTS } from "./score.js";
import { BEACON } from "./spots.js";

// Every light in the city, in two draws: the panes and banners, which are
// solid, and the lamps, which are only glow and go on after the air. Each
// knows its row in the score and its place along that row, so a melody runs
// along a street or up a tower.
const ROWS = 64;
const KINDS = { pane: 0, lamp: 1, banner: 3, flare: 4 };
const MELODIC = ["windows", "strings", "sails", "banners", "lanterns", "glass", "spire"];

export function createLamps({ bright, over, air, depth, DEPTH, matter, city, walker }) {
  const { lights, stacks } = city;
  // Notes light a row low to high.
  for (const family of new Set(lights.map((l) => l.family))) {
    for (let site = 0; site < SITES[family]; site++) {
      const mine = lights.filter((l) => l.family === family && l.site === site).sort((a, b) => a.rank - b.rank);
      mine.forEach((l, i) => { l.order = i / Math.max(1, mine.length); });
    }
  }
  const levels = new Float32Array(SLOTS * ROWS);
  const levelMap = new THREE.DataTexture(levels, SLOTS, ROWS, THREE.RedFormat, THREE.FloatType);
  levelMap.needsUpdate = true;
  matter.uniforms.uLevels.value = levelMap;
  const uniforms = {
    ...air, ...depth, uLevels: { value: levelMap },
    uMood: { value: new THREE.Vector4() }, // how many homes are lit, how brightly everything burns, and the clock
  };
  const vertexShader = /* glsl */`
    attribute vec3 at, across, upward, tint;
    attribute vec4 lookup; // row, slot, kind, seed
    uniform sampler2D uLevels;
    uniform vec4 uMood, uHaze;
    varying vec3 vWorld, vTint, vRight, vUp;
    varying vec2 vUv, vHalf;
    varying vec4 vKind; // kind, note, home, seed
    void main() {
      float kind = lookup.z, seed = lookup.w;
      float note = lookup.x < 0. ? 0. : texelFetch(uLevels, ivec2(int(lookup.y), int(lookup.x)), 0).r;
      // Whoever is playing, people are at home: some windows dark, all wavering a little.
      float home = step(1. - uMood.x, fract(seed * 7.31)) * (.35 + .65 * fract(seed * 3.7)) * (.9 + .1 * sin(uHaze.w * (.7 + 2. * seed) + 40. * seed)) * uMood.y;
      vKind = vec4(kind, note, home, seed);
      vTint = tint;
      vUv = position.xy;
      vec2 uv = position.xy;
      vec3 centre = at, tall = upward;
      if (kind > 2.5 && kind < 3.5) {
        // A banner drops on its note and is hauled up after it.
        float fall = clamp(.14 + 1.6 * note + .3 * max(uMood.y - 1., 0.), 0., 1.);
        uv.y = uv.y * .5 + .5;
        tall *= fall;
        float wave = sin(uHaze.w * 2.7 + 9. * seed + 5. * uv.y) * uv.y * fall;
        centre += normalize(cross(across, upward)) * (.5 * wave + .5) + across * .35 * wave;
        vUv = vec2(position.x, uv.y);
      }
      vHalf = vec2(length(across), length(tall));
      vRight = normalize(mat3(modelMatrix) * across);
      vUp = normalize(mat3(modelMatrix) * upward);
      vec4 world = modelMatrix * vec4(centre, 1.);
      if (kind > .5 && kind < 1.5 || kind > 3.5) {
        float size = length(across) * (kind > 3.5 ? 1. : .6 + .4 * min(1., note));
        vWorld = world.xyz;
        vec4 view = viewMatrix * world;
        view.xy += uv * size;
        gl_Position = projectionMatrix * view;
      } else {
        world = modelMatrix * vec4(centre + across * uv.x + tall * uv.y, 1.);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    }`;
  const solidShader = /* glsl */`
    ${AIR}
    varying vec3 vWorld, vTint, vRight, vUp;
    varying vec2 vUv, vHalf;
    varying vec4 vKind;
    uniform vec4 uMood;
    void main() {
      vec3 n = normalize(cross(vRight, vUp)), view = normalize(cameraPosition - vWorld);
      float seed = vKind.w, sunny = sunlit(vWorld);
      if (vKind.x > 2.5) {
        if (dot(n, view) < 0.) n = -n;
        n = normalize(n + vRight * .35 * sin(vUv.y * 9. + seed * 20. - uHaze.w * 2.7));
        vec3 dye = vTint * vec3(.42, .3, .3);
        float hem = step(.8, abs(vUv.x)) + step(.95, vUv.y) + step(.4, sin(vUv.y * 40.)) * step(.55, abs(vUv.x)) * step(abs(vUv.x), .68);
        dye = mix(dye, vec3(.6, .45, .22), clamp(hem, 0., 1.) * .8);
        gl_FragColor = vec4(lit(dye, n, vWorld, .7, sunny) + vTint * dye * 3.2 * vKind.y * vKind.y * (1.2 - vUv.y) * uMood.w, 1.);
        return;
      }
      // Look into the room: a box behind the glass, with its lamp hung in it.
      vec2 p = vUv * vHalf;
      vec3 into = -vec3(dot(view, vRight), dot(view, vUp), dot(view, n));
      vec3 d = vec3(into.xy, max(abs(into.z), .06));
      vec3 room = vec3(1.5 + .9 * fract(seed * 5.1), 1.35, 2.4 + 2. * fract(seed * 9.7));
      if (vHalf.y > 2.) room = vec3(3., 5., 7.);
      vec2 shift = vec2((fract(seed * 3.3) - .5) * 1.2, .1);
      vec3 o = vec3(p + shift, 0.);
      vec3 t3 = vec3((sign(d.x) * room.x - o.x) / (d.x + sign(d.x) * 1e-4 + 1e-6), (sign(d.y) * room.y - o.y) / (d.y + sign(d.y) * 1e-4 + 1e-6), room.z / d.z);
      t3 = mix(t3, vec3(1e4), step(t3, vec3(0.)));
      float t = min(t3.x, min(t3.y, t3.z));
      vec3 hit = o + d * t;
      vec3 lamp = vec3((fract(seed * 13.) - .5) * .9, .75, room.z * .5);
      float l2 = dot(hit - lamp, hit - lamp);
      vec3 wash = mix(vec3(.75, .6, .42), vec3(.5, .33, .24), fract(seed * 11.3));
      if (t == t3.z && abs(hit.x + .3) < .55 && hit.y < .3) wash *= .35; // a chest, a doorway
      if (t == t3.y) wash *= d.y > 0. ? .8 : .45;
      vec3 across = cross(d, lamp - o);
      float beam2 = dot(across, across) / dot(d, d);
      float glowing = exp(-beam2 * 60.);
      // Half a curtain, and somebody passing now and then.
      float drape = step(.55, fract(seed * 17.)) * smoothstep(0., .06, sin(p.x * 14.) * .06 + vUv.x * sign(fract(seed * 21.) - .5) - .1);
      float walk = fract(uHaze.w * (.03 + .04 * fract(seed * 4.)) + seed * 9.) * 9. - 2.;
      float who = (1. - smoothstep(.2, .26, length((p - vec2(walk, -.25)) * vec2(1., .42)))) * step(.4, fract(seed * 29.));
      // One light, of the household or the note, and it colours the room.
      float power = (vKind.z * (1.1 + max(uMood.y - 1., 0.)) + vKind.y * vKind.y * 5. + vKind.y * .9) * uMood.w;
      vec3 tone = mix(vec3(1., .56, .2), vTint, clamp(vKind.y * 1.6 + step(2., vHalf.y), 0., 1.));
      vec3 inside = tone * power * (wash * (.18 + 1.5 / (1. + 1.6 * l2)) + 7. * glowing) * (1. - .8 * who);
      inside = mix(inside, tone * power * vec3(.55, .4, .3) * (.8 + .3 * sin(p.x * 40.)), drape * .85 * (1. - step(2., vHalf.y)));
      // Half of them have a lattice: small lozenges cut in a cedar screen.
      float lattice = step(.52, fract(seed * 23.7)) * (1. - step(2., vHalf.y));
      vec2 cell = vec2(p.x + p.y, p.x - p.y) / .19;
      float hole = smoothstep(.2, .3, abs(fract(cell.x) - .5)) * smoothstep(.2, .3, abs(fract(cell.y) - .5));
      vec3 screen = mix(lit(vec3(.15, .085, .045), n, vWorld, 0., sunny), tone * power * vec3(.62, .46, .32) + .0, 1. - hole);
      // Frame and bars.
      vec2 edge = vHalf - abs(p);
      float bars = min(min(edge.x, edge.y), min(abs(p.x), abs(p.y - vHalf.y * .3)));
      if (vHalf.y > 2.) bars = min(min(edge.x, edge.y), abs(fract(p.y / 1.3 + .5) - .5) * 1.3);
      float open = smoothstep(.02, .05, bars);
      float face = clamp(1. - abs(dot(n, view)), 0., 1.);
      vec3 pane = inside + clearSky(normalize(reflect(-view, n) + vec3(0., .05, 0.)), 3.) * (.05 + .5 * face * face * face * face) * (1. - uGloom.w);
      pane = mix(pane, screen, lattice);
      vec3 wood = lit(vec3(.1, .065, .04), n, vWorld, 0., sunny) + tone * power * .03;
      gl_FragColor = vec4(mix(wood, pane, open), 1.);
    }`;
  const glowShader = /* glsl */`
    ${AIR}
    ${DEPTH}
    varying vec3 vWorld, vTint, vRight, vUp;
    varying vec2 vUv, vHalf;
    varying vec4 vKind;
    uniform vec4 uMood;
    void main() {
      float r = length(vUv);
      if (r > 1.) discard;
      vec3 c;
      float note = vKind.y;
      if (vKind.x < 1.5) {
        float power = .07 * uMood.y + 2.8 * note * note + .4 * note + .9 * max(uMood.y - 1., 0.);
        // A bead of flame and the air lit round it.
        c = vTint * power * (exp(-r * r * 7.) * .16 + 5. * exp(-r * r * 260.) + .5 * exp(-r * r * 46.));
        c += vec3(1., .85, .6) * power * exp(-r * r * 420.) * 3.;
        c *= 1. - smoothstep(.7, 1., r);
      } else {
        // Light off a polished dish.
        vec2 p = abs(vUv);
        float rays = exp(-p.y * 46.) * exp(-p.x * 3.4) + .6 * exp(-p.x * 46.) * exp(-p.y * 4.6);
        c = vTint * note * note * 7. * (exp(-r * r * 90.) * 3. + rays + .2 * exp(-r * 8.)) * (1. - smoothstep(.6, 1., r));
      }
      c *= uMood.w;
      float z = 1. / gl_FragCoord.w, behind = farAt(gl_FragCoord.xy / uSize);
      c *= smoothstep(-.6 - .002 * z, .4, behind - z + .5);
      c *= (1. - hazeAmount(cameraPosition, vWorld)) * carried(vWorld);
      gl_FragColor = vec4(c, 1.);
    }`;
  const quad = new THREE.PlaneGeometry(2, 2);
  const draw = (list, solid) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.attributes.position);
    const put = (name, size, read) => {
      const data = new Float32Array(list.length * size);
      list.forEach((l, i) => data.set(read(l), i * size));
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    };
    put("at", 3, (l) => l.at);
    put("across", 3, (l) => l.across);
    put("upward", 3, (l) => l.up);
    put("tint", 3, () => [0, 0, 0]);
    put("lookup", 4, (l) => [-1, 0, KINDS[l.kind], l.seed]);
    geometry.instanceCount = list.length;
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader: solid ? solidShader : glowShader, side: THREE.DoubleSide,
      ...(solid ? {} : { blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }),
    }));
    mesh.frustumCulled = false;
    return { list, geometry, mesh };
  };
  const panes = draw(lights.filter((l) => l.kind === "pane" || l.kind === "banner"), true);
  const beads = draw(lights.filter((l) => l.kind === "lamp" || l.kind === "flare"), false);
  // These two ride on the hull, but are drawn in other passes than it is.
  const ride = new THREE.Group(), rideOver = new THREE.Group();
  ride.matrixAutoUpdate = rideOver.matrixAutoUpdate = false;
  ride.add(panes.mesh);
  rideOver.add(beads.mesh);
  bright.add(ride);
  over.add(rideOver);

  // ── Loose lamps: joints, knees, the outriders', and hers ──
  const LOOSE = 96;
  const loose = new THREE.InstancedBufferGeometry();
  loose.index = quad.index;
  loose.setAttribute("position", quad.attributes.position);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(LOOSE * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const shade = new THREE.InstancedBufferAttribute(new Float32Array(LOOSE * 4), 4).setUsage(THREE.DynamicDrawUsage);
  loose.setAttribute("place", place);
  loose.setAttribute("shade", shade);
  const looseMesh = new THREE.Mesh(loose, new THREE.ShaderMaterial({
    uniforms, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true,
    vertexShader: /* glsl */`
      attribute vec4 place, shade; // where and how wide; colour and how much of it is a star
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec4 vShade;
      varying float vWide;
      void main() {
        vWide = place.w;
        vUv = position.xy;
        vWorld = place.xyz;
        vShade = shade;
        vec4 view = viewMatrix * vec4(place.xyz, 1.);
        view.xy += position.xy * place.w;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${DEPTH}
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec4 vShade;
      varying float vWide;
      void main() {
        float r = length(vUv);
        if (r > 1.) discard;
        vec2 p = abs(vUv);
        float rays = exp(-p.y * 60.) * exp(-p.x * 5.) + exp(-p.x * 60.) * exp(-p.y * 5.);
        vec3 c = vShade.rgb * (exp(-r * r * 7.) * .1 + .5 * exp(-r * r * 60.) + 4. * exp(-r * r * 500.) + rays * vShade.a) * (1. - r * r) * (1. - r * r);
        float z = 1. / gl_FragCoord.w;
        float give = min(.4, vWide * .1);
        c *= smoothstep(-give - .002 * z, give, farAt(gl_FragCoord.xy / uSize) - z);
        c *= (1. - hazeAmount(cameraPosition, vWorld)) * carried(vWorld);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  looseMesh.frustumCulled = false;
  over.add(looseMesh);
  let used = 0;
  /** A glow at a place this frame: how wide, its colour, and how much of a star it throws. */
  const glow = (at, size, r, g, b, star = 0) => {
    if (used >= LOOSE || r + g + b < 0.002) return;
    place.setXYZW(used, at.x, at.y, at.z, size);
    shade.setXYZW(used, r * gain, g * gain, b * gain, star);
    used++;
  };

  // ── The beam: a shaft through clear air. In the storm the air pass draws it. ──
  const LONG = 2600;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(120, 2.6, LONG, 40, 1, true).translate(0, LONG / 2, 0).rotateZ(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...uniforms, power: { value: new THREE.Vector4() } }, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true,
    vertexShader: /* glsl */`
      varying vec3 vWorld, vOut;
      varying float vAlong;
      void main() {
        vAlong = position.x / ${LONG.toFixed(1)};
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        vOut = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${DEPTH}
      varying vec3 vWorld, vOut;
      varying float vAlong;
      uniform vec4 power;
      void main() {
        // Brightest through the middle of the shaft, gone at its skin.
        float core = pow(clamp(abs(dot(normalize(vOut), normalize(cameraPosition - vWorld))), 0., 1.), 2.6);
        float t = clamp(vAlong, 0., 1.), fade = (1. - t) * (1. - t) / (1. + 26. * t);
        float motes = .7 + .6 * noise2(vWorld.xz * .03 + uHaze.w * .4) * noise2(vWorld.xy * .05);
        float z = 1. / gl_FragCoord.w;
        vec3 c = power.rgb * power.w * core * fade * motes * smoothstep(-2., 60., farAt(gl_FragCoord.xy / uSize) - z);
        gl_FragColor = vec4(c * (1. - hazeAmount(cameraPosition, vWorld)) * carried(vWorld), 1.);
      }`,
  }));
  beam.frustumCulled = false;
  over.add(beam);
  const beamAt = new THREE.Vector3(), beamTo = new THREE.Vector3(1, 0, 0);

  let smoke = [], leads = [];
  function assign(cast, tracks, score) {
    const seats = {};
    const wide = cast.findIndex((part) => part.wide);
    for (const family of Object.keys(SITES)) {
      seats[family] = seating(cast, family);
      // A lone instrument plays every district at once.
      if (wide >= 0 && MELODIC.includes(family)) seats[family] = seats[family].map((_, site) => [[wide, site, SITES[family]]]);
    }
    const colourOf = (family, seat, site) => !seat ? LIGHTS[family][site % LIGHTS[family].length] : wide >= 0 && MELODIC.includes(family) ? LIGHTS[family][0] : cast[seat[0]].colour;
    for (const { list, geometry } of [panes, beads]) {
      const { tint, lookup } = geometry.attributes;
      list.forEach((l, i) => {
        const here = seats[l.family]?.[l.site] ?? [], seat = here[i % Math.max(1, here.length)];
        const [r, g, b] = colourOf(l.family, seat, l.site);
        let row = -1, slot = 0;
        if (seat) {
          row = seat[0];
          const size = score?.lines[row]?.count ?? 1;
          slot = tracks[row].kind === "hits" ? seat[1] : Math.min(size - 1, Math.floor(l.order * size));
        }
        tint.setXYZ(i, r * l.gain, g * l.gain, b * l.gain);
        lookup.setXY(i, row, slot);
      });
      tint.needsUpdate = lookup.needsUpdate = true;
    }
    seats.sails.forEach((here, site) => {
      const seat = here[0];
      matter.uniforms.uSails.value[site].set(seat ? seat[0] : -1, score?.lines[seat?.[0]]?.count ?? 1, 0, 0);
      matter.uniforms.uSailLight.value[site].set(...colourOf("sails", seat, site));
    });
    seats.lanterns.forEach((here, site) => {
      const seat = here[0];
      matter.uniforms.uPaper.value[site].set(seat ? seat[0] : -1, score?.lines[seat?.[0]]?.count ?? 1, 0, 0);
      matter.uniforms.uPaperLight.value[site].set(...colourOf("lanterns", seat, site));
    });
    leads = seats.spire.map((here) => here[0]?.[0] ?? -1);
    smoke = seats.smoke.map((here) => here[0]?.[0] ?? -1);
    smoke.forEach((track, site) => { stacks[site].colour = track < 0 ? [0.5, 0.45, 0.42] : cast[track].colour; });
  }

  let gain = 1;
  function begin(lens) {
    used = 0;
    gain = lens;
  }
  function update({ parts, journey, time, calm, mids, busy, camera }) {
    levels.fill(0);
    for (let row = 0; row < Math.min(ROWS, parts.length); row++) {
      // A note also warms the lamps either side of its own.
      const { slots } = parts[row];
      for (let s = 0; s < SLOTS; s++) levels[row * SLOTS + s] = Math.max(slots[s], 0.36 * (slots[s - 1] ?? 0), 0.36 * (slots[s + 1] ?? 0));
    }
    levelMap.needsUpdate = true;
    // More households light their lamps as the sun goes, and with the music.
    const evening = THREE.MathUtils.clamp(0.62 - 0.075 * journey.sun, 0.06, 0.82);
    const burning = Math.min(1, journey.lights);
    uniforms.uMood.value.set((evening + (calm ? 0 : 0.06 * busy + 0.12 * mids)) * (0.1 + 0.9 * burning), burning + 0.9 * Math.max(0, journey.lights - 1) + (calm ? 0 : 0.3 * mids * burning), time, gain);
    for (const sail of matter.uniforms.uSails.value) sail.z = 0.16 * Math.max(0, journey.lights - 1);
    for (const paper of matter.uniforms.uPaper.value) paper.z = 0.16 * burning + 0.5 * Math.max(0, journey.lights - 1);
    smoke.forEach((track, site) => { stacks[site].level = track < 0 ? 0 : parts[track]?.level ?? 0; });
    ride.matrix.copy(walker.root.matrixWorld);
    rideOver.matrix.copy(walker.root.matrixWorld);
    ride.matrixWorldNeedsUpdate = rideOver.matrixWorldNeedsUpdate = true;
    for (const { at, colour } of walker.joints) glow(at, 7, 0.5 * colour.x, 0.5 * colour.y, 0.5 * colour.z);
    for (const { at, colour } of walker.lanterns) glow(at, 8, 0.45 * colour.x, 0.45 * colour.y, 0.45 * colour.z);

    // The beacon: a white fire, a star of it on the lens, and a shaft that
    // leans on the lead's notes.
    beamAt.copy(BEACON).applyMatrix4(walker.root.matrixWorld);
    const lead = leads[0] >= 0 ? parts[leads[0]]?.level ?? 0 : 0;
    const power = journey.beacon * (0.86 + 0.3 * lead + 0.04 * Math.sin(time * 11) * Math.sin(time * 4.3));
    if (power > 0.002) {
      glow(beamAt, 42, 11 * power, 7.6 * power, 4.2 * power, 0.55);
      // Seen from close by, the halo is not in front of us but all round.
      const halo = power * THREE.MathUtils.smoothstep(beamAt.distanceTo(camera.position), 14, 110);
      glow(beamAt, 150, 0.5 * halo, 0.3 * halo, 0.15 * halo, 0);
    }
    beam.visible = power > 0.002;
    beam.position.copy(beamAt);
    beam.rotation.set(0, calm ? 0.2 : 0.42 * Math.sin(time * 0.21), -0.035 + 0.02 * Math.sin(time * 0.17));
    beam.material.uniforms.power.value.set(1, 0.78, 0.5, gain * power * (0.5 + 0.35 * lead));
    beamTo.set(1, 0, 0).applyEuler(beam.rotation);
    return power;
  }
  function finish(shaft = 1) {
    beam.material.uniforms.power.value.w *= shaft;
    loose.instanceCount = used;
    place.needsUpdate = shade.needsUpdate = true;
  }

  return {
    assign, begin, update, finish, glow, beamAt, beamTo,
    /** What the pads are playing, for the sky: up to three [r, g, b, level]. */
    washes: () => stacks.filter((_, site) => smoke[site] >= 0).map(({ colour, level }) => [...colour, level]),
    dispose() {
      levelMap.dispose();
      quad.dispose();
    },
  };
}
