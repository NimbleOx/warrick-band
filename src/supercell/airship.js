import * as THREE from "three";

// The ship is modelled two units long with +x at the bow, +y up and +z to
// starboard, then scaled to 240 metres. Everything on it that plays is
// either a channel of the hull material (sail ribs, windows, engines) or a
// point in one shared cloud of lamps.
export const SCALE = 0.12;
const tau = Math.PI * 2;
const RIBS = 6, CHANNELS = 3 + 4 * RIBS;
const WINDOWS = 1, DRIVE = 2, SAIL = 3;

export const HUES = {
  lamps: [[1, 0.6, 0.22], [1, 0.84, 0.58], [1, 0.36, 0.15]],
  signals: [[0.45, 0.95, 1], [0.5, 1, 0.66], [0.62, 0.74, 1]],
  sails: [[1, 0.4, 0.5], [1, 0.72, 0.28], [0.82, 0.4, 1], [1, 0.52, 0.34]],
  fire: [[0.55, 0.5, 1], [0.38, 0.7, 1], [0.78, 0.5, 1]],
  beam: [[1, 0.86, 0.55], [1, 0.66, 0.42], [0.82, 0.9, 1]],
};

// Everything near the camera fades into the cloud in front of it. The cloud
// pass records how clear the air is as far as the ship.
export const VEIL = /* glsl */`
  uniform sampler2D clouds, depths;
  uniform vec2 resolution;
  float clearAir() { return texture2D(depths, gl_FragCoord.xy / resolution).g; }
  vec3 veiled(vec3 c) {
    vec2 uv = gl_FragCoord.xy / resolution;
    return mix(texture2D(clouds, uv).rgb, c, texture2D(depths, uv).g);
  }`;

function builder() {
  const position = [], paint = [], light = [], faces = [];
  return {
    // sample(u, v) → { p, paint, channel, emit, flex }
    sheet(cols, rows, sample) {
      const base = position.length / 3;
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          const s = sample(i / cols, j / rows);
          position.push(...s.p);
          paint.push(...(s.paint ?? [0.3, 0.28, 0.26]));
          light.push(s.channel ?? 0, s.emit ?? 0, s.flex ?? 0);
          if (i && j) {
            const n = base + j * (cols + 1) + i;
            faces.push(n - cols - 2, n - cols - 1, n, n, n - 1, n - cols - 2);
          }
        }
      }
    },
    geometry() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute("paint", new THREE.Float32BufferAttribute(paint, 3));
      geo.setAttribute("light", new THREE.Float32BufferAttribute(light, 3));
      geo.setIndex(faces);
      geo.computeVertexNormals();
      return geo;
    },
  };
}

// Radius of the envelope along its length, fullest ahead of the middle.
const girth = (s) => 0.235 * Math.pow(Math.sin(Math.PI * Math.pow(s, 1.28)), 0.6);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function hull(build) {
  // The envelope: 24 gores between ring frames, darker along the seams.
  build.sheet(72, 44, (u, v) => {
    const s = 0.004 + 0.992 * v, a = u * tau;
    const seam = Math.abs(Math.cos(12 * a)), frame = Math.abs(Math.cos(Math.PI * 11 * s));
    const r = girth(s) * (1 - 0.022 * Math.pow(1 - seam, 3) - 0.012 * Math.pow(frame, 14));
    const tone = 0.74 + 0.26 * seam * (1 - Math.pow(frame, 10)) - 0.1 * Math.sin(a * 6 + s * 9) ** 2;
    return {
      p: [s * 2 - 1, r * Math.cos(a) * 1.04, r * Math.sin(a) * 0.94],
      paint: [0.2 * tone, 0.175 * tone, 0.165 * tone],
    };
  });
  // The gondola slung beneath, with a strip of lit windows down each side.
  build.sheet(28, 30, (u, v) => {
    const s = v, a = u * tau;
    const taper = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * s)), 0.55);
    const y = Math.cos(a), z = Math.sin(a);
    const side = Math.abs(z) > 0.72 && s > 0.12 && s < 0.9;
    const pane = side && Math.abs(y) < 0.42 && Math.sin(s * 70) > -0.35;
    return {
      p: [-0.52 + 1.1 * s, -0.292 + 0.05 * y * taper - 0.012 * (1 - taper), 0.075 * z * taper],
      paint: pane ? [0.05, 0.04, 0.03] : [0.2, 0.125, 0.075],
      channel: WINDOWS, emit: pane ? 1 : 0,
    };
  });
  // Two engine cars on outriggers.
  for (const z of [-1, 1]) {
    build.sheet(14, 12, (u, v) => {
      const a = u * tau, r = 0.04 * Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * v)), 0.7);
      return {
        p: [-0.5 + 0.26 * v, -0.15 + r * Math.cos(a), z * 0.33 + r * Math.sin(a)],
        paint: [0.13, 0.13, 0.15], channel: DRIVE, emit: v < 0.12 ? 1 : 0,
      };
    });
  }
}

// A ribbed fin sail: ribs fan out from a root on the hull and the cloth
// between them sags back at its trailing edge, like the fin of a fish.
function sail(build, slot, root, out, back, length, from, to) {
  const normal = [out[1] * back[2] - out[2] * back[1], out[2] * back[0] - out[0] * back[2], out[0] * back[1] - out[1] * back[0]];
  const tips = [];
  build.sheet((RIBS - 1) * 6, 7, (u, v) => {
    const across = u * (RIBS - 1), rib = Math.round(across), off = across - rib;
    const angle = (from + (to - from) * u) * Math.PI / 180;
    const reach = length * (0.78 + 0.22 * Math.sin(Math.PI * (0.15 + 0.7 * u))) * (1 - 0.17 * Math.sin(Math.PI * Math.abs(off)) ** 2);
    const d = add([0, 0, 0], add([0, 0, 0], out, Math.cos(angle)), 1);
    const dir = add(d, back, Math.sin(angle));
    const belly = 0.045 * Math.sin(Math.PI * v) * Math.cos(Math.PI * off);
    const spine = Math.exp(-((off / 0.11) ** 2));
    return {
      p: add(add(root, dir, v * reach), normal, belly),
      paint: [(0.44 - 0.2 * spine) * (0.45 + 0.55 * v), (0.31 - 0.15 * spine) * (0.45 + 0.55 * v), (0.27 - 0.13 * spine) * (0.45 + 0.55 * v)],
      channel: SAIL + slot * RIBS + rib,
      emit: (0.1 + 0.9 * spine) * (0.25 + 0.75 * v),
      flex: v * v,
    };
  });
  for (let rib = 0; rib < RIBS; rib += RIBS - 1) {
    const angle = (from + (to - from) * rib / (RIBS - 1)) * Math.PI / 180;
    tips.push(add(root, add(add([0, 0, 0], out, Math.cos(angle)), back, Math.sin(angle)), length * 0.82));
  }
  return tips;
}

function hullMaterial(veil) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...veil,
      sunDir: { value: new THREE.Vector3(-1, 0.1, 0.2) },
      sunColour: { value: new THREE.Color() },
      skyColour: { value: new THREE.Color() },
      deckColour: { value: new THREE.Color() },
      flashAt: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
      flashColour: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
      glow: { value: Array.from({ length: CHANNELS }, () => new THREE.Vector3()) },
      time: { value: 0 },
      gust: { value: 0 },
    },
    vertexShader: /* glsl */`
      attribute vec3 paint, light;
      uniform float time, gust;
      uniform vec3 glow[${CHANNELS}];
      varying vec3 vNormal, vWorld, vPaint, vGlow, vLocal;
      varying float vPart;
      void main() {
        vec3 p = position;
        vLocal = position;
        vPart = light.x;
        // Sails luff from the root outwards, harder in a gust.
        float wave = sin(time * 2.3 + position.x * 9. + position.y * 7.) + .5 * sin(time * 5.1 + position.z * 13.);
        p += normal * light.z * (.012 + .03 * gust) * wave;
        vec4 world = modelMatrix * vec4(p, 1.);
        vWorld = world.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vPaint = paint;
        vGlow = glow[int(light.x + .5)] * light.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir, sunColour, skyColour, deckColour;
      uniform vec3 flashAt[3], flashColour[3];
      uniform vec3 glow[${CHANNELS}];
      varying vec3 vNormal, vWorld, vPaint, vGlow, vLocal;
      varying float vPart;
      ${VEIL}
      void main() {
        vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
        vec3 v = normalize(cameraPosition - vWorld);
        float wrap = max(dot(n, sunDir) * .8 + .2, 0.);
        // Cloth lets the afterglow through from behind.
        float through = max(-dot(n, sunDir), 0.) * .35;
        vec3 lit = sunColour * (wrap + through) + mix(deckColour, skyColour, n.y * .5 + .5);
        vec3 shine = sunColour * pow(max(dot(reflect(-sunDir, n), v), 0.), 18.) * .5;
        for (int i = 0; i < 3; i++) {
          vec3 l = flashAt[i] - vWorld;
          float reach = 1. / (1. + dot(l, l) * .08);
          l = normalize(l);
          lit += flashColour[i] * reach * (max(dot(n, l), 0.) * .85 + .15);
          shine += flashColour[i] * reach * pow(max(dot(reflect(-l, n), v), 0.), 14.) * .5;
        }
        float rim = pow(1. - max(dot(n, v), 0.), 3.5);
        vec3 c = vPaint * lit + shine * .5 + skyColour * rim * 1.6 + vGlow;
        if (vPart < .5 && abs(vLocal.x + .02) < .74) {
          // Two decks of portholes along the envelope give the ship its size.
          for (float deck = 0.; deck < 2.; deck++) {
            vec2 cell = vec2(fract(vLocal.x * 26. + deck * .5) - .5, (vLocal.y + .128 + .04 * deck) * 26.);
            float lit_ = step(.3, fract(sin(floor(vLocal.x * 26. + deck * .5) * 12.9898 + deck * 7.) * 43758.5));
            c += glow[${WINDOWS}] * .55 * lit_ * (1. - smoothstep(.12, .2, length(cell)));
          }
        }
        gl_FragColor = vec4(veiled(c), 1.);
      }`,
  });
}

/**
 * Returns { root, update(state) }. `state.voices` holds what each family is
 * playing, one entry per slot: { level, attack, pitch, notes }.
 */
export function createAirship(veil) {
  const root = new THREE.Group();
  root.scale.setScalar(SCALE);
  const build = builder();
  hull(build);
  const tips = [];
  // Three pairs of fin sails along the flanks and a fan of four at the stern.
  const pairs = [[0.36, 0.5, -24, 62], [-0.08, 0.6, -18, 70], [-0.5, 0.46, -12, 66]];
  pairs.forEach(([x, length, from, to], slot) => {
    for (const z of [-1, 1]) {
      const r = girth((x + 1) / 2);
      tips.push(...sail(build, slot, [x, 0.05, z * r * 0.9], [0, 0.34, z * 0.94], [-0.97, 0.24, 0], length, from, to));
    }
  });
  for (const [out, length] of [[[0, 1, 0], 0.4], [[0, -1, 0], 0.32], [[0, 0.12, 1], 0.42], [[0, 0.12, -1], 0.42]]) {
    tips.push(...sail(build, 3, [-0.8, 0, 0], out, [-1, 0, 0], length, 8, 78));
  }
  const body = new THREE.Mesh(build.geometry(), hullMaterial(veil));
  root.add(body);

  // Masts, stays and the three signal hoists.
  const masts = [[0.52, 0.2, 0.2], [-0.02, 0.24, 0.27], [-0.55, 0.19, 0.24]].map(([x, base, height]) =>
    [[x, base, 0], [x, base + height, 0]]);
  const bow = [1.12, 0.02, 0], stern = [-1.02, 0.34, 0];
  const top = masts.map((m) => m[1]);
  const hoists = [
    [bow, top[0]], [top[2], stern],
    [[0.08, -0.34, 0], [0.02, -0.72, 0]],
  ];
  const lines = [[[1, 0, 0], bow], ...masts, [top[0], top[1]], [top[1], top[2]], ...hoists,
    [[-0.3, -0.03, 0.2], [-0.37, -0.15, 0.33]], [[-0.3, -0.03, -0.2], [-0.37, -0.15, -0.33]]];
  for (let i = 0; i < 9; i++) {
    const x = -0.45 + i * 0.118, r = girth((x + 1) / 2);
    for (const z of [-1, 1]) lines.push([[x, -r * 0.82, z * r * 0.5], [x, -0.25, z * 0.045]]);
  }
  const rig = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines.flat(2), 3)),
    new THREE.ShaderMaterial({
      uniforms: { ...veil, tint: { value: new THREE.Color() } },
      vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */`
        uniform vec3 tint;
        ${VEIL}
        void main() { gl_FragColor = vec4(veiled(tint), 1.); }`,
    }));
  root.add(rig);

  // One cloud of points for every lamp, lantern and corona on the ship.
  const spots = [];
  const sets = {};
  function lampSet(kind, slot, points, size) {
    (sets[kind] ??= [])[slot] = { start: spots.length, count: points.length };
    for (const p of points) spots.push({ p, size });
  }
  const along = (a, b, n, pad = 0.08) => Array.from({ length: n }, (_, i) => {
    const t = pad + (1 - 2 * pad) * i / (n - 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  });
  const row = (n, from, to, place) => Array.from({ length: n }, (_, i) => place(from + (to - from) * i / (n - 1)));
  const flank = (x, z) => {
    const r = girth((x + 1) / 2);
    return [x, -0.08 * r / 0.235, z * r * 0.945];
  };
  // Running lights: low notes at the stern, high at the bow, on both flanks.
  lampSet("lamps", 0, [...row(22, -0.8, 0.84, (x) => flank(x, 1)), ...row(22, -0.8, 0.84, (x) => flank(x, -1))], 1);
  lampSet("lamps", 1, [...row(16, -0.46, 0.52, (x) => [x, -0.345, 0.03]), ...row(16, -0.46, 0.52, (x) => [x, -0.345, -0.03])], 0.9);
  lampSet("lamps", 2, row(20, -0.78, 0.8, (x) => [x, girth((x + 1) / 2) * 1.05 + 0.004, 0]), 0.95);
  hoists.forEach(([a, b], slot) => lampSet("signals", slot, along(a, b, 10), 1.7));
  lampSet("fire", 0, [bow, ...top], 1.5);
  lampSet("fire", 1, tips.slice(0, 12), 1.3);
  lampSet("fire", 2, [...tips.slice(12), stern, hoists[2][1]], 1.3);
  lampSet("drive", 0, [[-0.52, -0.15, 0.33], [-0.52, -0.15, -0.33]], 2.2);
  lampSet("nav", 0, [[0.2, -0.02, 0.24], [0.2, -0.02, -0.24], [-0.99, 0, 0]], 1);

  const place = new THREE.Float32BufferAttribute(spots.flatMap((s) => s.p), 3);
  const tint = new THREE.Float32BufferAttribute(new Float32Array(spots.length * 3), 3);
  tint.setUsage(THREE.DynamicDrawUsage);
  place.setUsage(THREE.DynamicDrawUsage);
  const lampGeometry = new THREE.BufferGeometry();
  lampGeometry.setAttribute("position", place);
  lampGeometry.setAttribute("tint", tint);
  lampGeometry.setAttribute("size", new THREE.Float32BufferAttribute(spots.map((s) => s.size), 1));
  const lamps = new THREE.Points(lampGeometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...veil, scale: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 tint;
      attribute float size;
      uniform float scale;
      varying vec3 vTint;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        vTint = tint;
        // A lamp is a few metres across but never smaller than a few pixels.
        gl_PointSize = max(3.4, size * scale * .03 / -eye.z) * step(.0004, dot(tint, vec3(1.)));
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vTint;
      ${VEIL}
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float core = 1. - smoothstep(.1, .5, d) + .28 * pow(max(1. - d, 0.), 2.4);
        gl_FragColor = vec4(vTint * core * (.25 + .75 * clearAir()), 1.);
      }`,
  }));
  lamps.frustumCulled = false;
  root.add(lamps);

  // Searchlights: three cones of light from the gondola.
  const cone = new THREE.CylinderGeometry(0.006, 0.065, 1, 24, 1, true);
  cone.translate(0, -0.5, 0);
  cone.rotateZ(Math.PI / 2); // along +x from its apex
  const beams = [[0.5, -0.33, 0], [0, -0.35, 0], [-0.45, -0.33, 0]].map((at, slot) => {
    const beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...veil, tint: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */`
        varying float vAlong;
        varying vec3 vNormal, vView;
        void main() {
          vAlong = position.x;
          vec4 world = modelMatrix * vec4(position, 1.);
          vNormal = normalize(mat3(modelMatrix) * normal);
          vView = normalize(cameraPosition - world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 tint;
        varying float vAlong;
        varying vec3 vNormal, vView;
        ${VEIL}
        void main() {
          // Brightest through the middle of the cone, and near the lamp.
          float core = pow(abs(dot(normalize(vNormal), vView)), 2.2);
          float fall = pow(1. - vAlong, 2.) / (.06 + vAlong * 2.4);
          gl_FragColor = vec4(tint * core * fall * .011 * (.3 + .7 * clearAir()), 1.);
        }`,
    }));
    beam.position.fromArray(at);
    beam.scale.setScalar(14);
    beam.visible = false;
    root.add(beam);
    return beam;
  });

  const colour = new THREE.Vector3();
  const tints = tint.array;
  function paintSet(kind, slot, shade) {
    const set = sets[kind][slot];
    for (let i = 0; i < set.count; i++) {
      shade(i, set.count, colour);
      colour.toArray(tints, (set.start + i) * 3);
    }
  }
  // Brightness of position `x` (0–1 along a row) for the notes sounding.
  function keyed(notes, x, width) {
    let sum = 0;
    for (const note of notes) sum += (note.level + 2.2 * note.attack) * Math.exp(-(((x - note.pitch) / width) ** 2));
    return sum;
  }

  const uniforms = body.material.uniforms;
  function update({ time, dt, calm, voices, energy, bass, flashes, sun, sky, deck }) {
    uniforms.time.value = time;
    uniforms.sunColour.value.copy(sun);
    uniforms.skyColour.value.copy(sky);
    uniforms.deckColour.value.copy(deck);
    rig.material.uniforms.tint.value.copy(sky).multiplyScalar(0.5);
    flashes.forEach((flash, i) => {
      uniforms.flashAt.value[i].copy(flash.at);
      uniforms.flashColour.value[i].copy(flash.colour);
    });
    const glow = uniforms.glow.value;
    glow[WINDOWS].set(1.5, 0.78, 0.3).multiplyScalar(0.9 + 0.5 * energy);
    glow[DRIVE].set(1.6, 0.55, 0.2).multiplyScalar(0.4 + 1.6 * bass);
    let gust = 0;
    for (let slot = 0; slot < 4; slot++) {
      const voice = voices.sails[slot];
      const [r, g, b] = HUES.sails[slot];
      gust = Math.max(gust, voice?.attack ?? 0);
      for (let rib = 0; rib < RIBS; rib++) {
        const lit = voice ? keyed(voice.notes, rib / (RIBS - 1), 0.13) : 0;
        glow[SAIL + slot * RIBS + rib].set(r, g, b).multiplyScalar(0.012 + 2.4 * lit);
      }
    }
    uniforms.gust.value = calm ? 0 : gust;

    HUES.lamps.forEach(([r, g, b], slot) => {
      const voice = voices.lamps[slot];
      const half = slot === 2 ? Infinity : sets.lamps[slot].count / 2;
      paintSet("lamps", slot, (i, n, out) => {
        const x = (i % half) / ((slot === 2 ? n : half) - 1);
        const lit = voice ? keyed(voice.notes, x, 0.045) : 0;
        out.set(r, g, b).multiplyScalar(0.06 + 9 * lit);
      });
    });
    HUES.signals.forEach(([r, g, b], slot) => {
      const voice = voices.signals[slot];
      paintSet("signals", slot, (i, n, out) => {
        // Lanterns climb the hoist with the pitch.
        const x = slot === 2 ? 1 - i / (n - 1) : i / (n - 1);
        const lit = voice ? keyed(voice.notes, x, 0.07) : 0;
        out.set(r, g, b).multiplyScalar(0.05 + 10 * lit);
      });
    });
    HUES.fire.forEach(([r, g, b], slot) => {
      const voice = voices.fire[slot];
      paintSet("fire", slot, (i, n, out) => {
        // Corona discharge crackles: each tip flickers on its own.
        const crackle = calm ? 0.6 : 0.55 + 0.45 * Math.sin(time * (31 + i * 7.3) + i * 2.1);
        out.set(r, g, b).multiplyScalar(voice ? (calm ? 1.6 * voice.level : 3.6 * voice.attack * crackle + 0.7 * voice.level) : 0);
      });
    });
    paintSet("drive", 0, (i, n, out) => out.set(1, 0.42, 0.14).multiplyScalar(0.5 + 2.4 * bass));
    paintSet("nav", 0, (i, n, out) => (i === 0 ? out.set(0.1, 1, 0.3) : i === 1 ? out.set(1, 0.08, 0.06) : out.set(1, 1, 1))
      .multiplyScalar(i === 2 && !calm ? 0.4 + 2 * Math.max(0, Math.sin(time * 2.4)) ** 20 : 0.7));
    tint.needsUpdate = true;

    // The ventral hoist swings under the gondola.
    const hang = sets.signals[2];
    for (let i = 0; i < hang.count; i++) {
      const down = (i + 1) / hang.count;
      const swing = calm ? 0 : down * down * (0.05 * Math.sin(time * 0.9) + 0.02 * Math.sin(time * 2.3 + 1));
      place.array[(hang.start + i) * 3] = spots[hang.start + i].p[0] - swing - 0.1 * down * down;
    }
    place.needsUpdate = true;

    beams.forEach((beam, slot) => {
      const voice = voices.beam[slot];
      // With reduced motion a searchlight comes up slowly instead of snapping on.
      const playing = voice ? voice.level + (calm ? 0 : 1.5 * voice.attack) : 0;
      const level = beam.userData.level = calm ? THREE.MathUtils.damp(beam.userData.level ?? 0, playing, 3.5, dt) : playing;
      beam.visible = level > 0.01;
      if (!beam.visible) return;
      const [r, g, b] = HUES.beam[slot];
      beam.material.uniforms.tint.value.set(r, g, b).multiplyScalar(level * 5);
      // Each lamp sweeps its own quarter; the pitch tilts it from the deck up.
      const sweep = (slot - 1) * 1.9 + (calm ? 0 : 0.3 * Math.sin(time * 0.31 + slot * 2));
      beam.rotation.set(0, sweep + 0.35, -1.05 + 1.5 * (voice?.pitch ?? 0.5), "YZX");
    });
  }

  return {
    root, update,
    setSize(height, fov) {
      lamps.material.uniforms.scale.value = height / Math.tan(fov * Math.PI / 360) * SCALE;
    },
    dispose() {
      body.geometry.dispose();
      body.material.dispose();
      rig.geometry.dispose();
      rig.material.dispose();
      lampGeometry.dispose();
      lamps.material.dispose();
      cone.dispose();
      for (const beam of beams) beam.material.dispose();
    },
  };
}
