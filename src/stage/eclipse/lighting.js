// Concert lighting, hung from the two side trusses and a low rail upstage.
// The lamps and the haze share one clock so motion stops in reduced motion.
import * as THREE from "three";
import { box, dice, group, merged, mesh, metal, painted, pipe, V } from "../parts.js";

const WARM = 0xff8732;
const COOL = 0x55daff;
const BACK = -5.7;

// Mirrored noise. The higher octaves give the edges of the smoke detail
// without evaluating a noise function for every pixel on every frame.
function clouds() {
  const random = dice("fog");
  const texture = painted(512, (ctx, size) => {
    for (let k = 4; k <= 128; k *= 2) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = k;
      const layer = canvas.getContext("2d");
      for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
        const value = Math.floor(random() * 256);
        layer.fillStyle = `rgb(${value}, ${value}, ${value})`;
        layer.fillRect(x, y, 1, 1);
      }
      ctx.globalAlpha = 4 / k;
      ctx.drawImage(canvas, 0, 0, size, size);
    }
  });
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

function haze(room, uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */`
      varying vec2 coord;
      varying vec3 world;
      void main() {
        coord = uv;
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D clouds;
      uniform float time, power;
      varying vec2 coord;
      varying vec3 world;
      void main() {
        vec2 p = world.xy * vec2(0.23, 0.54) + world.z;
        float n = texture2D(clouds, p - vec2(time * 0.014, time * 0.021)).r;
        n *= texture2D(clouds, p * 1.96 + n * 0.44 + vec2(time * 0.031, 0.)).r;
        float veil = 1.35 * smoothstep(0., 0.22, coord.y) * exp(-coord.y * 3.6) * smoothstep(0., 0.23, min(coord.x, 1. - coord.x));
        vec3 color = mix(vec3(1., 0.32, 0.092), vec3(0.08, 0.54, 0.93), smoothstep(0.6, 3.6, abs(world.x)));
        gl_FragColor = vec4(color * power, veil * (n + 0.06) * (1. - smoothstep(0.56, 1., coord.y)));
      }`,
  });
  for (const [z, high] of [[-5.3, 3.5], [-3.4, 2.1], [-0.6, 0.92]]) {
    const fog = new THREE.Mesh(new THREE.PlaneGeometry(17, high), material);
    fog.position.set(0, high / 2, z);
    room.add(fog);
  }
}

// A cone through haze, integrated across its width. Construct the quad
// around the lamp's axis in view space so it faces the orbiting camera.
function shaft(uniforms, color, aim) {
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({
    uniforms: { ...uniforms, color: { value: new THREE.Color(color) }, aim: { value: aim } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */`
      uniform vec3 aim;
      varying vec2 coord;
      void main() {
        vec3 start = modelViewMatrix[3].xyz;
        vec3 dir = mat3(viewMatrix) * aim;
        vec3 side = normalize(cross(start, dir));
        coord = vec2(uv.x * 2. - 1., uv.y);
        vec3 eye = start + dir * uv.y + side * coord.x * (0.105 + 0.72 * uv.y);
        gl_Position = projectionMatrix * vec4(eye, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 color;
      uniform sampler2D clouds;
      uniform float time, power;
      varying vec2 coord;
      void main() {
        float n = texture2D(clouds, coord * vec2(0.12, 1.) - vec2(0., time * 0.055)).r;
        float across = 1. - smoothstep(0., 1., abs(coord.x));
        float falloff = pow(1. - coord.y, 2.) / (0.8 + coord.y * 5.);
        gl_FragColor = vec4(color * power * 1.6, across * falloff * (0.45 + n));
      }`,
  }));
  beam.frustumCulled = false;
  return beam;
}

export function createLighting(room) {
  const uniforms = { clouds: { value: clouds() }, time: { value: 0 }, power: { value: 0 } };
  haze(room, uniforms);
  const rig = group([], { name: "lighting rig", at: [0, 0, BACK] });
  room.add(rig);
  const halo = painted(128, (ctx, n) => {
    const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [stop, alpha] of [[0, 1], [0.09, 0.56], [0.23, 0.17], [0.47, 0.049], [1, 0]]) {
      fade.addColorStop(stop, `rgba(255,255,255,${alpha})`);
    }
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, n, n);
  });
  const lights = [];
  const beams = [];
  const steel = [];
  const housings = [];
  const add = (parts, geometry, x, y, z) => parts.push(geometry.clone().translate(x, y, z));
  const bar = (a, b, r) => {
    const dir = b.clone().sub(a);
    const tube = new THREE.CylinderGeometry(r, r, dir.length(), 8);
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()));
    steel.push(tube.translate(...a.lerp(b, 0.5).toArray()));
  };
  function lamps(color, strength, size) {
    const source = new THREE.MeshBasicMaterial({ color, fog: false });
    const glow = new THREE.SpriteMaterial({ color, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const bulbs = [];
    lights.push({ source, glow, color, strength, bulbs });
    return (x, y, z, radius) => {
      add(housings, new THREE.CylinderGeometry(radius * 1.28, radius * 1.1, 0.26, 16).rotateX(Math.PI / 2), x, y, z - 0.134);
      bulbs.push(new THREE.CircleGeometry(radius, 16).translate(x, y, z));
      const bloom = new THREE.Sprite(glow);
      bloom.scale.set(size, size, 1);
      bloom.position.set(x, y, z + 0.024);
      rig.add(bloom);
    };
  }
  const cold = lamps(COOL, 6.8, 2.4);
  const warm = lamps(WARM, 5.1, 1.5);
  const rail = lamps(0xff9135, 3.6, 1.1);
  const strip = [];
  const guide = new THREE.MeshBasicMaterial({ fog: false });
  lights.push({ source: guide, color: 0xff7426, strength: 3, bulbs: strip });
  add(housings, box(13.5, 0.18, 0.34), 0, 0.09, 0);
  for (const s of [-1, 1]) {
    const x = 4.42 * s;
    // Square trusses, diagonal bracing and the power looms hanging off them.
    for (const dx of [-0.19, 0.19]) for (const z of [-0.16, 0.16]) {
      bar(V(x + dx, 0, z), V(x + dx, 7, z), 0.03);
    }
    for (let i = 0; i < 17; i++) {
      const dx = i % 2 ? 0.19 : -0.19;
      bar(V(x + dx, i * 0.41, 0.16), V(x - dx, (i + 1) * 0.41, 0.16), 0.016);
      bar(V(x - 0.19, i * 0.41, dx), V(x - 0.19, (i + 1) * 0.41, -dx), 0.014);
    }
    for (const j of [0, 1, 2]) {
      steel.push(pipe([[x, 5.4, 0], [x + s * 0.46, 4.6 - j * 0.27, 0.3], [x + s * 1.22, 4.46 - j * 0.31, 0.53], [x + s * 2.4, 5.4, 1.1]], 0.012 + j * 0.005));
    }
    add(housings, box(0.57, 0.46, 0.72), x, 0.23, 0);
    for (const y of [1.72, 2.08, 2.44, 2.8]) warm(x, y, 0.44, 0.11);
    for (const y of [3.48, 4.36]) {
      cold(x, y, 0.44, 0.14);
      const dir = V(-s * (y < 4 ? 2.8 : 5.1), -y, 5);
      const beam = shaft(uniforms, COOL, dir);
      beam.position.set(x, y, 0.44);
      beams.push({ dir, base: dir.x, phase: (y - 3.48) * 3.2 + s * 0.24 });
      rig.add(beam);
    }
    for (let i = 0; i < 11; i++) {
      const u = (i + 0.5) * 0.61 * s;
      add(strip, box(0.54, 0.032, 0.05), u, 0.115, 0.18);
      if (i === 0 || i === 7) continue;
      for (const dx of [-0.1, 0.1]) rail(u + dx, 0.295, 0.21, 0.073);
    }
  }
  for (const { bulbs, source } of lights) rig.add(mesh(merged(bulbs), source, { shadow: false, receive: false }));
  rig.add(mesh(merged(steel), metal(0x69727f, 0.42), { shadow: false }));
  rig.add(mesh(merged(housings), metal(0x303744, 0.55), { shadow: false }));

  return (time, energy, pulse, up) => {
    uniforms.time.value = time;
    uniforms.power.value = up * (0.72 + energy * 0.36 + pulse * 0.24);
    for (const { dir, base, phase } of beams) dir.x = base * (1 + Math.sin(time * 0.46 + phase) * 0.18);
    for (const { source, glow, color, strength } of lights) {
      source.color.setHex(color).multiplyScalar(strength * up * (1 + energy * 0.36 + pulse * 0.8));
      if (glow) glow.opacity = uniforms.power.value;
    }
  };
}
