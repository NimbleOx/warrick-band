import * as THREE from "three";
import { box, pair, pipe, rod, section, turned, weld } from "./forge.js";
import { CONSIST, MOST_CARS } from "./cast.js";
import { AIR } from "./air.js";

const HALF = CONSIST.car / 2;
export const WINDOW = { pitch: 1.5, width: 1.06, height: 0.86, sill: 2.02, x: 1.398 };
/** Where window `i` of a side sits along the carriage, counted from the tail end. */
export const windowAt = (i) => (i - (CONSIST.windows - 1) / 2) * WINDOW.pitch;

// One coach: a panelled body with tumblehome sides under an elliptical roof,
// on two bogies. Every carriage in the train is drawn from this.
function coach() {
  const paint = [], roof = [], soot = [], brass = [], steel = [];
  const side = [[1.31, 1.12], [1.4, 1.9], [1.385, 2.6], [1.36, 3.24]];
  const crown = Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * Math.PI;
    return [1.38 * Math.cos(t), 3.24 + 0.74 * Math.sin(t) ** 0.85];
  });
  paint.push(section([...side, ...crown.slice(1, -1), ...side.slice().reverse().map(([x, y]) => [-x, y])], -HALF, HALF));
  roof.push(section([[1.43, 3.2], ...crown.map(([x, y]) => [x * 1.025, y + 0.025]), [-1.43, 3.2]], -HALF - 0.06, HALF + 0.06, { closed: false }));
  // Rain strips, ventilators and the lamp housings along the roof.
  roof.push(pair((s) => box(0.04, 0.04, CONSIST.car, s * 1.05, 3.83, 0)));
  for (let i = 0; i < 9; i++) roof.push(turned([[0.16, 3.96], [0.13, 4.05], [0.05, 4.1], [0, 4.1]], { axis: "y", a: -8 + i * 2, sides: 10 }));
  // Gold lining above and below the windows, and along the solebar.
  brass.push(pair((s) => [
    box(0.012, 0.022, CONSIST.car - 0.3, s * 1.402, 1.93, 0), box(0.012, 0.022, CONSIST.car - 0.3, s * 1.378, 3.0, 0),
    box(0.012, 0.016, CONSIST.car - 0.3, s * 1.33, 1.24, 0),
    // Door handles and commode rails at each end.
    [-9.3, 9.3].map((a) => [pipe([[s * 1.41, 1.6, a], [s * 1.43, 1.9, a], [s * 1.41, 2.2, a]], 0.014, 6), box(0.02, 0.03, 0.14, s * 1.41, 1.85, a + (a > 0 ? -0.45 : 0.45))]),
  ]));
  // Doors, picked out by their seams.
  soot.push(pair((s) => [-9.72, -8.9, 8.9, 9.72].map((a) => box(0.012, 1.95, 0.02, s * 1.395, 2.2, a))));
  // Underframe, trussing, battery boxes and the gangway at each end.
  soot.push(box(2.56, 0.24, CONSIST.car, 0, 1.0, 0), box(1.9, 0.5, 2.6, 0, 0.66, 1.6), box(0.9, 0.44, 1.5, 0.5, 0.68, -2.2));
  soot.push(pair((s) => [
    pipe([[s * 1.2, 0.9, -5], [s * 1.2, 0.42, -2.4], [s * 1.2, 0.42, 2.4], [s * 1.2, 0.9, 5]], 0.03, 6),
    box(0.05, 0.5, 0.05, s * 1.2, 0.66, -2.4), box(0.05, 0.5, 0.05, s * 1.2, 0.66, 2.4),
    box(0.4, 0.03, 1.2, s * 1.22, 0.62, 9.2), box(0.4, 0.03, 1.2, s * 1.22, 0.62, -9.2),
  ]));
  for (const end of [1, -1]) {
    soot.push(box(1.1, 2.1, 0.44, 0, 2.2, end * (HALF + 0.2)), box(2.5, 0.3, 0.2, 0, 1.05, end * (HALF + 0.05)));
    soot.push(pair((s) => rod(0.09, end > 0 ? HALF : -HALF - 0.38, end > 0 ? HALF + 0.38 : -HALF, { x: s * 0.87, y: 1.08 })));
    steel.push(pair((s) => pipe([[s * 0.62, 1.25, end * (HALF + 0.03)], [s * 0.62, 3.2, end * (HALF + 0.03)]], 0.017, 6)));
    // Two four-wheel bogies.
    const at = end * 6.9;
    soot.push(box(1.7, 0.2, 0.5, 0, 0.72, at), pair((s) => [
      box(0.12, 0.26, 3.3, s * 1.02, 0.56, at), box(0.2, 0.3, 0.34, s * 1.04, 0.5, at + 1.25), box(0.2, 0.3, 0.34, s * 1.04, 0.5, at - 1.25),
      rod(0.1, -0.28, 0.28, { axis: "y", x: s * 1.02, y: 0.6, a: at + 0.3 }), rod(0.1, -0.28, 0.28, { axis: "y", x: s * 1.02, y: 0.6, a: at - 0.3 }),
    ]));
    for (const axle of [at + 1.25, at - 1.25]) {
      soot.push(rod(0.07, -0.76, 0.76, { axis: "x", y: 0.46, a: axle }));
      for (const s of [1, -1]) {
        steel.push(turned([[0.4, -0.065], [0.478, -0.065], [0.46, -0.02], [0.455, 0.065], [0.4, 0.065]], { axis: "x", x: s * 0.7525, y: 0.46, a: axle, sides: 28 }));
        soot.push(turned([[0, -0.07], [0.13, -0.07], [0.16, -0.04], [0.4, -0.035], [0.4, 0.035], [0.16, 0.04], [0.13, 0.07], [0, 0.07]], { axis: "x", x: s * 0.7525, y: 0.46, a: axle, sides: 28 }));
      }
    }
  }
  return { paint: weld(paint), roof: weld(roof), soot: weld(soot), brass: weld(brass), steel: weld(steel) };
}

/** Every carriage of the train as instances of one coach, with its windows. */
export function createCarriages(materials, air) {
  const parts = coach();
  const group = new THREE.Group();
  const bodies = ["paint", "roof", "soot", "brass", "steel"].map((name) => {
    const mesh = new THREE.InstancedMesh(parts[name], materials[name === "paint" ? "coach" : name], MOST_CARS + 2);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  });

  // Lit windows: lamplight falling from above on blinds, luggage racks and
  // the shapes of passengers. Each is an instrument's note.
  const most = (MOST_CARS + 2) * CONSIST.windows * 2;
  const pane = new THREE.PlaneGeometry(WINDOW.width, WINDOW.height);
  const glass = new THREE.InstancedBufferGeometry();
  glass.index = pane.index;
  glass.setAttribute("position", pane.getAttribute("position"));
  glass.setAttribute("uv", pane.getAttribute("uv"));
  const frames = new Float32Array(most * 16), glow = new Float32Array(most * 4);
  const frameAttribute = new THREE.InstancedBufferAttribute(frames, 16);
  const glowAttribute = new THREE.InstancedBufferAttribute(glow, 4);
  frameAttribute.setUsage(THREE.DynamicDrawUsage);
  glowAttribute.setUsage(THREE.DynamicDrawUsage);
  glass.setAttribute("frame", frameAttribute);
  glass.setAttribute("glow", glowAttribute);
  const windows = new THREE.Mesh(glass, new THREE.ShaderMaterial({
    uniforms: air.uniforms,
    vertexShader: /* glsl */`
      attribute mat4 frame;
      attribute vec4 glow;
      varying vec2 st;
      varying vec4 light;
      varying vec3 world, norm;
      void main() {
        st = uv;
        light = glow;
        vec4 p = frame * vec4(position, 1.);
        world = p.xyz;
        norm = normalize(mat3(frame) * vec3(0., 0., 1.));
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec2 st;
      varying vec4 light;
      varying vec3 world, norm;
      void main() {
        float seed = light.a;
        vec2 p = st;
        // A droplight over a fixed pane, with a wooden frame.
        float frame = smoothstep(0., .035, p.x) * smoothstep(1., .965, p.x) * smoothstep(0., .045, p.y) * smoothstep(1., .955, p.y);
        float bar = smoothstep(.012, .02, abs(p.y - .7)) * smoothstep(.008, .014, abs(p.x - .5) + step(p.y, .7));
        vec4 n = texture2D(grain, vec2(seed * 7.3, .5) + p * vec2(.05, .02));
        // The compartment beyond: brighter near its lamp, a blind part drawn,
        // someone sitting by the glass.
        float lampx = .3 + .4 * fract(seed * 5.7);
        float room = (.45 + .55 * p.y) * (.6 + .4 * exp(-6. * (p.x - lampx) * (p.x - lampx)));
        float blind = smoothstep(.0, .02, p.y - (1. - .55 * pow(fract(seed * 3.1), 3.)));
        float sits = step(.5, fract(seed * 9.7));
        vec2 seat = vec2(.2 + .6 * fract(seed * 13.3), .3 + .1 * fract(seed * 21.1));
        float head = mix(1., smoothstep(.085, .1, length((p - seat) * vec2(1., .8))), sits);
        float body = mix(1., max(smoothstep(-.02, .02, p.y - seat.y + .1 + 2.5 * pow(abs(p.x - seat.x), 1.6)), smoothstep(.15, .18, abs(p.x - seat.x))), sits);
        float rain = .86 + .14 * n.r;
        vec3 col = light.rgb * room * mix(1., .55, blind) * (.25 + .75 * head * body) * rain;
        col *= frame * bar;
        // Dark glass still shows the moon.
        vec3 v = normalize(cameraPosition - world);
        vec3 r = reflect(-v, norm);
        float fres = .05 + .7 * pow(1. - max(0., dot(norm, v)), 4.);
        col += hazeColor(r) * fres * 1.2 * openSky(world) * frame;
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  }));
  windows.frustumCulled = false;
  group.add(windows);
  pane.dispose();

  const matrix = new THREE.Matrix4(), local = new THREE.Matrix4(), turnL = new THREE.Matrix4().makeRotationY(-Math.PI / 2), turnR = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  return {
    group, glow,
    /** Car `i` now stands at `pose` (a Matrix4). */
    place(i, pose) {
      for (const mesh of bodies) mesh.setMatrixAt(i, pose);
      for (let w = 0; w < CONSIST.windows; w++) {
        for (const s of [1, -1]) {
          const k = (i * CONSIST.windows + w) * 2 + (s > 0 ? 0 : 1);
          local.makeTranslation(s * WINDOW.x, WINDOW.sill + WINDOW.height / 2, -windowAt(w)).multiply(s > 0 ? turnR : turnL);
          matrix.multiplyMatrices(pose, local).toArray(frames, k * 16);
        }
      }
    },
    commit(cars) {
      for (const mesh of bodies) {
        mesh.count = cars;
        mesh.instanceMatrix.needsUpdate = true;
      }
      glass.instanceCount = cars * CONSIST.windows * 2;
      frameAttribute.needsUpdate = glowAttribute.needsUpdate = true;
    },
    dispose() {
      for (const mesh of bodies) mesh.dispose();
    },
  };
}
