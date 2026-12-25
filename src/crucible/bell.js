import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { forge, tau } from "./kit.js";
import { lighting } from "./light.js";

const STAVES = 10;
const FOOT = 2; // the top of the island the mould stands on
const HOIST = 44;
const smooth = (x, a = 0, b = 1) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// The outside of the bell from lip to crown, as [radius, height].
const OUTLINE = [[6.2, 0], [6.27, 0.3], [6.02, 0.82], [5.3, 1.9], [4.55, 3.6], [4, 5.6], [3.66, 7.6], [3.46, 9.4],
  [3.4, 10.6], [3.2, 11.5], [2.6, 12.25], [1.6, 12.75], [0.5, 12.96], [0.001, 13]];
const curve = new THREE.SplineCurve(OUTLINE.map(([r, y]) => new THREE.Vector2(r, y)));
const outline = curve.getSpacedPoints(96);
export function radiusAt(y) {
  const i = outline.findIndex((p) => p.y >= y);
  if (i <= 0) return i ? 0.001 : outline[0].x;
  const a = outline[i - 1], b = outline[i];
  return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
}

function bellGeometry() {
  // One closed wall: up the inside, round the lip and up the outside.
  const wall = (y) => 0.3 + 0.32 * (1 - smooth(y, 0.4, 2.6));
  const inner = [];
  for (let y = 12.3; y > 0.06; y -= 0.25) inner.push(new THREE.Vector2(Math.max(0.001, radiusAt(y + 0.5) - wall(y)), y));
  inner.unshift(new THREE.Vector2(0.001, 12.42));
  inner.push(new THREE.Vector2(5.68, 0.05));
  const shell = new THREE.LatheGeometry([...inner, ...outline], 160);
  // The crown it hangs by: six loops round a boss.
  const parts = [shell, new THREE.CylinderGeometry(0.62, 0.9, 1.3, 20).translate(0, 13.5, 0),
    new THREE.TorusGeometry(0.62, 0.2, 10, 24).rotateY(Math.PI / 2).translate(0, 14.5, 0)];
  for (let i = 0; i < 6; i++) {
    parts.push(new THREE.TorusGeometry(0.72, 0.19, 8, 14, Math.PI).translate(1.05, 12.92, 0).rotateY(i * tau / 6));
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

// One stave of the mould: a slice of a thick-walled cover that follows the
// bell a hand's breadth outside it, with a slab over the crown.
function staveGeometry() {
  const outer = (y) => Math.max(radiusAt(Math.min(y, 12.4)) + 0.95, 4.35);
  const loop = [];
  for (let y = 0; y <= 14.21; y += 0.71) loop.push([outer(y), y]);
  loop.push([1, 14.2], [1, 13.6]);
  for (let y = 13.6; y >= -0.01; y -= 0.68) loop.push([Math.max(1, outer(Math.max(0, y)) - 0.6 - 0.25 * smooth(y, 12.9, 13.6)), Math.max(0, y)]);
  const width = tau / STAVES - 0.016, steps = 7;
  const position = [], normal = [], trait = [];
  const at = ([r, y], angle) => [r * Math.sin(angle), y, r * Math.cos(angle)];
  const outside = (k) => k < 21 || k >= loop.length - 1;
  for (let k = 0; k < loop.length; k++) {
    const a = loop[k], b = loop[(k + 1) % loop.length];
    // Perpendicular to this stretch of the outline, pointing away from the clay.
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nr = (b[1] - a[1]) / length, ny = -(b[0] - a[0]) / length;
    for (let s = 0; s < steps; s++) {
      const quad = [[a, s], [b, s], [b, s + 1], [a, s], [b, s + 1], [a, s + 1]];
      for (const [p, step] of quad) {
        const angle = (step / steps - 0.5) * width;
        position.push(...at(p, angle));
        normal.push(nr * Math.sin(angle), ny, nr * Math.cos(angle));
        trait.push(1 - Math.abs(2 * step / steps - 1), outside(k) ? 0 : 1);
      }
    }
  }
  // The cut faces, where the staves meet and the light gets out.
  const faces = THREE.ShapeUtils.triangulateShape(loop.map(([r, y]) => new THREE.Vector2(r, y)), []);
  for (const side of [-1, 1]) {
    const angle = side * width / 2;
    for (const face of faces) {
      for (const k of side > 0 ? face : face.slice().reverse()) {
        position.push(...at(loop[k], angle));
        normal.push(side * Math.cos(angle), 0, -side * Math.sin(angle));
        trait.push(0, 0.5);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("trait", new THREE.Float32BufferAttribute(trait, 2));
  return geometry;
}

const vertex = /* glsl */`
  attribute vec2 trait;
  varying vec3 world, facing, local;
  varying vec2 part;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.);
    world = at.xyz;
    local = position;
    part = trait;
    facing = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;

export function createBell(scene, light, iron) {
  const state = { temper: { value: 1 }, fill: { value: 0 }, strain: { value: 0 }, open: { value: 0 } };

  const bronze = new THREE.ShaderMaterial({
    uniforms: { ...light, ...state },
    side: THREE.DoubleSide,
    vertexShader: vertex.replace("attribute vec2 trait;", "const vec2 trait = vec2(0.);"),
    fragmentShader: /* glsl */`
      varying vec3 world, facing, local;
      uniform float temper;
      ${lighting}

      float stroke(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.));
      }
      // A letter nobody can read: a stem and three strokes between six points.
      float rune(vec2 f, float id) {
        float d = stroke(f, vec2(.3, .16), vec2(.3, .84));
        for (int k = 0; k < 3; k++) {
          float h = fract(sin(id * 12.9898 + float(k) * 78.233) * 43758.5453);
          float g = fract(h * 61.7);
          vec2 a = vec2(.3 + .42 * step(.5, h), .16 + .34 * floor(fract(h * 7.) * 3.));
          vec2 b = vec2(.3 + .42 * step(.5, g), .16 + .34 * floor(fract(g * 7.) * 3.));
          d = min(d, stroke(f, a, b));
        }
        return d;
      }

      void main() {
        vec3 V = normalize(cameraPosition - world);
        vec3 N = normalize(facing);
        float inside = step(dot(N, vec3(local.x, 0., local.z)), 0.) * step(local.y, 12.3);
        if (dot(N, V) < 0.) N = -N;
        float y = local.y, turn = atan(local.x, local.z) / 6.2832 + .5;

        // Cast-in ornament: moulding wires, a band of script, tall arches
        // round the waist and a toothed border under the shoulder.
        float wires = 0., slope = 0.;
        for (int i = 0; i < 7; i++) {
          float at = float[7](.55, 1.35, 3.25, 4.85, 9.45, 10.35, 11.3)[i];
          float g = exp(-pow((y - at) / .085, 2.));
          wires += g;
          slope += -2. * (y - at) / .0072 * g;
        }
        float script = 1.;
        if (y > 3.5 && y < 4.6) {
          vec2 g = vec2(turn * 44., (y - 3.5) / 1.1);
          script = rune(fract(g), floor(g.x));
        }
        vec2 arch = vec2(abs(fract(turn * 8.) - .5) * 2., (y - 5.25) / 3.9);
        float span = .78 * (arch.y < .58 ? 1. : sqrt(max(0., 1. - pow((arch.y - .58) / .42, 2.))));
        float tracery = arch.y > 0. && arch.y < 1. ? abs(arch.x - span) : 1.;
        tracery = min(tracery, arch.y > 0. && arch.y < .9 ? abs(arch.x - span * .55) + .03 : 1.);
        float teeth = y > 9.6 && y < 10.2 ? abs(abs(fract(turn * 60.) - .5) - (y - 9.6) * .8) : 1.;
        float cut = max(max(1. - smoothstep(.045, .085, script), 1. - smoothstep(.02, .05, tracery)), 1. - smoothstep(.03, .06, teeth));
        cut *= 1. - inside;

        vec3 grain = texture(field, local * .3).rgb - .5;
        vec3 cloud = texture(field, local * .07 + .2).rgb;
        N = normalize(N + .09 * grain + vec3(0., -.07 * slope * (1. - inside), 0.));
        // Bronze under foundry scale. The script is cut in, so it stays dark
        // when cold and holds its heat longest.
        float crust = smoothstep(.4, .8, cloud.r * .6 + texture(field, local * .03).g * .5 + .35 * (1. - temper) - .15);
        vec3 bronze = mix(vec3(.2, .125, .055), vec3(.05, .042, .036), .75 * crust) * (.75 + .5 * cloud.g);
        bronze *= 1. - .7 * cut;
        bronze *= 1. - .55 * inside;
        float gloss = mix(2.6, .5, crust) * (1. + .8 * wires) * (1. - .8 * cut);
        vec3 col = illuminate(world, N, V, bronze, gloss, 48.);
        // Polished metal carries a picture of the room: fire below, sky above.
        vec3 R = reflect(-V, N);
        vec3 room = riverGlow() * .5 * (1. - smoothstep(-.75, .2, R.y)) + vec3(.5, .66, .9) * daylight * .3 * smoothstep(.45, 1., R.y);
        col += room * vec3(1., .72, .4) * (.25 + .75 * pow(1. - max(0., dot(N, V)), 3.)) * (1. - .85 * crust) * (1. - cut);

        // The thick sound bow and the crown lose their heat last.
        float mass = .12 * (1. - smoothstep(.3, 2.6, y)) + .08 * smoothstep(11.5, 13., y) + .1 * inside;
        float t = temper * (.84 + mass + .08 * cloud.b + .2 * cut - .1 * wires) - .2 * crust * (1. - temper);
        col *= 1. - .85 * smoothstep(.3, .75, t);
        col += fire(t) * (.45 + 2.3 * t * t * t);
        gl_FragColor = vec4(haze(col, world), 1.);
      }`,
  });

  const clay = new THREE.ShaderMaterial({
    uniforms: { ...light, ...state },
    side: THREE.DoubleSide,
    vertexShader: vertex,
    fragmentShader: /* glsl */`
      varying vec3 world, facing, local;
      varying vec2 part;
      uniform float temper, fill, strain, open;
      ${lighting}
      void main() {
        vec3 V = normalize(cameraPosition - world);
        vec3 N = normalize(facing);
        if (dot(N, V) < 0.) N = -N;
        float y = local.y;
        float turn = atan(local.x, local.z);
        vec3 grit = texture(field, local * .24).rgb - .5;
        vec3 cloud = texture(field, local * .06 + .6).rgb;
        float cracks = pow(1. - abs(2. * texture(field, local * .05 + cloud * .05).g - 1.), 7.);
        float face = 1. - step(.25, part.y); // the weathered outside
        // Baked loam, banded with iron hoops and their rivets.
        float hoop = 0., lipped = 0.;
        for (int i = 0; i < 4; i++) {
          float off = y - float[4](1.05, 4.4, 7.75, 11.1)[i];
          hoop = max(hoop, 1. - smoothstep(.34, .37, abs(off)));
          lipped += exp(-pow((abs(off) - .36) / .05, 2.)) * sign(off);
        }
        // An iron strongback runs up both edges of every stave.
        float strap = 1. - smoothstep(.2, .23, part.x);
        float iron = max(hoop, strap) * face;
        float stud = iron * (1. - smoothstep(.06, .09, length(vec2((fract(turn * 31.83) - .5) * .9, (fract(y / .9) - .5) * .9))));
        float soot = texture(field, vec3(turn * 4., y * .02, .37)).r;
        float course = smoothstep(0., .04, abs(fract(y / .68) - .5) - .46);
        vec3 loam = mix(vec3(.05, .032, .022), vec3(.02, .019, .019), smoothstep(.3, .7, soot + .03 * y)) * (.7 + .5 * cloud.r);
        loam *= (1. - .6 * cracks) * (1. - .45 * course);
        vec3 body = mix(loam, vec3(.03, .029, .03) + .05 * stud, iron);
        // Hoops stand proud of the clay, so their edges take the light.
        N = normalize(N + grit * mix(.16, .06, iron) + vec3(0., -.5 * lipped * face, 0.));
        vec3 col = illuminate(world, N, V, body, mix(.1, 1.2, iron), 30.);
        hoop = iron;

        // Where the metal has risen to, heat shows at the joints and through
        // every crack. In the last bar before it breaks the whole mould glows.
        float line = fill * 13.4;
        float below = 1. - smoothstep(line - .5, line + .35, y);
        float seam = 1. - smoothstep(0., .09, part.x);
        float brim = exp(-pow((y - line) / .4, 2.)) * step(.02, fill);
        float t = face * (below * (.5 + .5 * strain) * (seam + cracks * (.3 + .7 * strain)) + .5 * brim * (seam + .4 * cracks)
          + strain * (.25 * cracks + .1)) * (1. - .85 * hoop * (1. - seam));
        // The inside and the cut faces were against the bell a moment ago.
        t += (1. - face) * temper * (.6 + .25 * cloud.b + .15 * cracks) * (.35 + .65 * open + .4 * strain);
        col += fire(t * 1.06) * (.3 + 2.3 * t * t);
        gl_FragColor = vec4(haze(col, world), 1.);
      }`,
  });

  const root = new THREE.Group();
  root.position.y = FOOT;
  scene.add(root);
  const bell = new THREE.Mesh(bellGeometry(), bronze);
  // What the bell was cast round, left standing when it lifts.
  const core = new THREE.LatheGeometry(
    Array.from({ length: 26 }, (_, i) => new THREE.Vector2(Math.max(0.001, radiusAt(i * 0.48 + 0.5) - 0.75), i * 0.48)), 64);
  core.setAttribute("trait", new THREE.Float32BufferAttribute(new Float32Array(core.attributes.position.count * 2).fill(1), 2));
  const kernel = new THREE.Mesh(core, clay);
  root.add(bell, kernel);

  const slice = staveGeometry();
  const staves = Array.from({ length: STAVES }, (_, i) => {
    const mesh = new THREE.Mesh(slice, clay);
    mesh.rotation.order = "YXZ";
    root.add(mesh);
    return { mesh, angle: (i + 0.5) * tau / STAVES, order: ((i * 7) % STAVES) / STAVES };
  });

  // The hoist: a ring girder under the roof with a chain to every stave and
  // one heavy chain to the crown.
  const f = forge();
  f.ring(6.4, 0.5, [0, HOIST, 0], [Math.PI / 2, 0, 0], undefined, tau, 40);
  f.ring(1.5, 0.4, [0, HOIST, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4 + 0.4;
    f.beam([1.4 * Math.sin(a), HOIST, 1.4 * Math.cos(a)], [6.4 * Math.sin(a), HOIST, 6.4 * Math.cos(a)], 0.5, 0.7);
    f.beam([6.4 * Math.sin(a), HOIST, 6.4 * Math.cos(a)], [9 * Math.sin(a), HOIST + 0.15, 9 * Math.cos(a)], 0.45, 0.6);
  }
  const frame = new THREE.Mesh(f.build(), iron);
  scene.add(frame);
  function chainGeometry(length, size) {
    const links = forge();
    for (let i = 0; i * 0.42 * size < length; i++) {
      links.box(0.26 * size, 0.56 * size, 0.085 * size, [0, (i + 0.5) * 0.42 * size, 0], [0, i % 2 ? Math.PI / 2 : 0, 0]);
    }
    return links.build();
  }
  const light_chain = chainGeometry(33, 0.72), heavy_chain = chainGeometry(33, 1.5);
  for (const stave of staves) {
    stave.chain = new THREE.Mesh(light_chain, iron);
    scene.add(stave.chain);
  }
  const hawser = new THREE.Mesh(heavy_chain, iron);
  scene.add(hawser);
  const anchor = new THREE.Vector3();

  return {
    lamp: new THREE.Vector3(0, FOOT + 7.5, 0),
    /** reveal, strain, heat and fill are 0–1; `shake` in metres. */
    update({ reveal, strain, heat, fill, time, calm }) {
      state.temper.value = heat;
      state.fill.value = fill;
      state.strain.value = strain;
      state.open.value = reveal;
      const jolt = smooth(reveal, 0, 0.07);
      for (const stave of staves) {
        const { mesh, angle, order, chain } = stave;
        const u = smooth((reveal - 0.24 * order) / 0.76);
        const tremble = calm ? 0 : strain * (1 - reveal) * 0.035;
        const out = 0.42 * jolt + 1.25 * u + tremble * Math.sin(time * 47 + order * 40);
        const rise = 27.5 * u * u * (3 - 2 * u) + tremble * Math.sin(time * 61 + order * 9);
        mesh.position.set(out * Math.sin(angle), rise, out * Math.cos(angle));
        mesh.rotation.set(0.045 * jolt + 0.13 * Math.sin(Math.PI * u) + (calm ? 0 : 0.014 * u * Math.sin(time * 0.7 + order * 20)),
          angle + (calm ? 0 : 0.03 * u * Math.sin(time * 0.43 + order * 31)), 0);
        // The chain runs straight up from the stave's lifting eye.
        anchor.set(0, 14.2, 3.1).applyMatrix4(mesh.matrix.compose(mesh.position, mesh.quaternion, mesh.scale));
        chain.position.set(anchor.x, anchor.y + FOOT, anchor.z);
      }
      // Once the cover is clear the bell is hoisted off its core.
      const lift = 2.6 * smooth(reveal, 0.5, 1) + 0.9 * smooth(1 - heat, 0.3, 0.9) * reveal;
      // Until the mould is all but full there is no bell in it to see through the joints.
      bell.visible = kernel.visible = reveal > 0 || strain > 0 || fill > 0.97;
      bell.position.y = lift;
      bell.rotation.set(calm ? 0 : 0.011 * lift * Math.sin(time * 0.52), 0, calm ? 0 : 0.009 * lift * Math.sin(time * 0.37 + 1));
      hawser.position.set(0, FOOT + lift + 14.9, 0);
    },
  };
}
