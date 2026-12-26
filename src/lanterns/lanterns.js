// The sky lanterns: one instanced quad per recorded note, placed by the
// vertex shader from the note and the song's position alone (flight.js), so
// nothing is simulated and a seek is free. Only the lanterns already let go
// are drawn. A looping song draws the pass before as well, lifted and fading,
// so the seam cannot be seen.
import * as THREE from "three";
import { GLSL } from "./flight.js";
import { COMMON } from "./gl.js";
import { after } from "./score.js";

const VERTEX = /* glsl */`
  ${COMMON}
  ${GLSL}
  attribute vec3 origin;
  attribute vec4 note; // start (s), ceiling (m), size (m), seed
  attribute vec4 tint; // rgb and shape
  attribute float power;
  uniform float span, ghost; // the song's length (s); 1 while drawing the pass before
  varying vec2 q;
  varying vec4 hue;
  varying float px, level;
  void main() {
    float seed = note.w;
    float when = now + ghost * span;
    vec4 at = flight(origin, note, when, span, outro);
    vec3 p = at.xyz;
    float age = when - note.x;
    level = at.w * power;
    // A lit lantern swings as it climbs and steadies as it cools.
    float live = (1. - still) * (.35 + .65 * exp(-age / 14.));
    float swing = sin(clock * (.7 + .5 * seed) + seed * 60.);
    p.x += .5 * swing * live;
    p.z += .5 * sin(clock * (.55 + .4 * seed) + seed * 23.) * live;
    p.y += .22 * sin(clock * 1.1 + seed * 91.) * live;
    level *= 1. + .1 * sin(clock * (7. + 5. * seed) + seed * 200.) * (1. - still);
    // Opening out of the hands that let it go.
    float size = note.z * (.35 + .65 * smoothstep(0., .5, age)) * (1. - .3 * outro);
    if (ghost > .5) {
      // Last pass's sky thins out from the oldest lantern to the newest
      // while the new pass begins underneath it.
      float gone = smoothstep(0., .34, now / span - .3 * (note.x / span));
      p.y += 60. * gone * gone;
      level *= 1. - gone;
    }
    p.y *= flip;
    vec4 view = viewMatrix * vec4(p, 1.);
    float pixels = size * projectionMatrix[1][1] * frame.y / max(-view.z, .1);
    float grow = max(1., 2.2 / pixels);
    level /= grow * grow;
    // Close enough to be a solid lantern (papers.js) instead of a card.
    if (flip > 0. && pixels >= papers && ghost < .5) level = 0.;
    if (ghost > .5) level *= smoothstep(4., 22., -view.z);
    if (level < .002) size = 0.;
    px = 1. / (pixels * grow);
    float lean = .16 * swing * live * position.y;
    q = position.xy * 1.5;
    hue = tint;
    view.xy += (position.xy + vec2(lean, 0.)) * vec2(1., flip) * size * 1.5 * grow;
    gl_Position = projectionMatrix * view;
  }`;
const FRAGMENT = /* glsl */`
  ${COMMON}
  varying vec2 q;
  varying vec4 hue;
  varying float px, level;
  void main() {
    gl_FragColor = lit(q, paper(q, hue.a), hue.rgb, hue.a, px * 1.5, level * 1.5);
  }`;

export function createLanterns(shared) {
  const quad = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
  const uniforms = (ghost) => ({ ...shared, span: { value: 1 }, ghost: { value: ghost } });
  const material = (ghost) => new THREE.ShaderMaterial({
    uniforms: uniforms(ghost), vertexShader: VERTEX, fragmentShader: FRAGMENT,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false, transparent: true,
  });
  const sky = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material(0));
  const before = new THREE.Mesh(sky.geometry, material(1));
  for (const mesh of [sky, before]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.visible = false;
  }
  let list = [], released = 0;

  // Called for each song. The geometry is replaced, since its size changes.
  function fly(score) {
    list = score.lanterns;
    const old = sky.geometry;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", quad);
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const origin = new Float32Array(list.length * 3), note = new Float32Array(list.length * 4);
    const tint = new Float32Array(list.length * 4), power = new Float32Array(list.length);
    list.forEach((l, i) => {
      origin.set([l.x, l.y, l.z], i * 3);
      note.set([l.start, l.ceiling, l.size, l.seed], i * 4);
      tint.set([...l.color, l.shape], i * 4);
      power[i] = l.bright;
    });
    geometry.setAttribute("origin", new THREE.InstancedBufferAttribute(origin, 3));
    geometry.setAttribute("note", new THREE.InstancedBufferAttribute(note, 4));
    geometry.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 4));
    geometry.setAttribute("power", new THREE.InstancedBufferAttribute(power, 1));
    sky.geometry = before.geometry = geometry;
    old.dispose();
    for (const mesh of [sky, before]) mesh.material.uniforms.span.value = score.span;
  }

  // `seconds` into this pass of the song; `lap` counts the passes of a loop.
  function update(seconds, lap) {
    released = after(list, seconds);
    sky.geometry.instanceCount = released;
    sky.visible = released > 0;
    before.visible = lap > 0 && list.length > 0;
  }
  // The second mesh shares the geometry but needs every lantern, so each
  // is drawn with its own count.
  sky.onBeforeRender = () => { sky.geometry.instanceCount = released; };
  before.onBeforeRender = () => { before.geometry.instanceCount = list.length; };

  return {
    meshes: [before, sky], fly, update,
    get released() { return released; },
    get geometry() { return sky.geometry; },
    dispose() { sky.geometry.dispose(); },
  };
}
