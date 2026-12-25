import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const up = new THREE.Vector3(0, 1, 0);

// The cones just bound the pixels to shade. Look up the distance between
// the viewing ray and each lamp's axis, with a narrow core and a soft skirt.
function searchlights() {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { time: { value: 0 }, power: { value: 1 } },
    vertexShader: `
      varying vec3 lamp, axis, point;
      void main() {
        lamp = modelViewMatrix[3].xyz;
        axis = normalize(modelViewMatrix[1].xyz);
        point = (modelViewMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * vec4(point, 1.);
      }`,
    fragmentShader: `
      varying vec3 lamp, axis, point;
      uniform float time, power;
      // Slow eddies of silt passing across the shaft of light.
      float silt(vec2 uv) {
        vec2 id = floor(uv);
        vec2 offset = fract(sin(mat2(27.5, 77.2, 4.3, 5.7) * id) * 421.4);
        vec2 p = fract(uv) - (offset * .76 + .12);
        return offset.x * exp(-240. * dot(p, p));
      }
      void main() {
        vec3 ray = normalize(point);
        float cosAngle = dot(axis, ray);
        float d = (cosAngle * dot(ray, lamp) - dot(axis, lamp)) / max(.001, 1. - cosAngle * cosAngle);
        float r = dot(lamp, normalize(cross(ray, axis)));
        float w = .09 + max(d, 0.) * .21;
        float u = r / w;
        float light = .55 * exp(-4. * u * u) + .45 * exp(-22. * u * u);
        vec2 drift = vec2(d + time * .11, r - time * .07);
        float dust = silt(2.1 * drift) + .6 * silt(3.1 * drift);
        light *= 1. + 4. * dust;
        light *= smoothstep(-.045, .04, d) * (1. - smoothstep(1., 10., d));
        light *= (1. - smoothstep(.78, .98, abs(u))) / (1. + 2.7 * w * d);
        gl_FragColor = vec4(vec3(.49, .84, 1.) * light * power, 1.);
      }`,
  });
}

export function createCraft() {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  hull.rotation.y = .25;
  root.add(hull);

  // Batch all the fittings with the same finish into a single draw.
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .32, roughness: .39 });
  const enamel = new THREE.MeshStandardMaterial({
    color: 0xffb21b, emissive: 0xff8204, emissiveIntensity: .42, roughness: .32,
  });
  const lights = new THREE.MeshBasicMaterial({ vertexColors: true });
  const beams = searchlights();
  const batches = new Map([[steel, []], [enamel, []], [lights, []]]);
  const dark = 0x182939, alloy = 0x91a7b1, rubber = 0x071018;
  const amber = new THREE.Color(10, .78, .02);
  const white = new THREE.Color(6, 9, 12);

  function fit(finish, shape, x, y, z) {
    const material = finish === enamel ? enamel : finish.isColor ? lights : steel;
    const geo = (shape.index ? shape.toNonIndexed() : shape).translate(x, y, z);
    geo.deleteAttribute("uv");
    if (material.vertexColors) {
      const colors = new Float32Array(geo.attributes.position.count * 3);
      const color = new THREE.Color(finish);
      for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    batches.get(material).push(geo);
  }
  const box = (w, h, d, r) => r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
  const wheel = (r, length) => new THREE.CylinderGeometry(r, r, length, 16).rotateZ(Math.PI / 2);
  const rim = (r, width) => new THREE.TorusGeometry(r, width, 6, 24).rotateY(Math.PI / 2);
  const ball = (r) => new THREE.SphereGeometry(r, 10, 7);
  function strut(color, r, start, end) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const rod = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 7);
    const middle = a.clone().lerp(b, .5);
    rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.sub(a).normalize()));
    fit(color, rod, ...middle);
  }

  // Pressure hull, syntactic foam jacket, access hatch and whip antenna.
  fit(dark, box(1.39, .7, .77, .18), -.19, -.024, 0);
  fit(enamel, box(1.15, .48, .83, .15), -.13, .164, 0);
  fit(dark, wheel(.225, .08).rotateZ(Math.PI / 2), -.18, .417, 0);
  fit(enamel, box(.33, .065, .2, .03), -.18, .476, 0);
  strut(alloy, .019, [-.48, .34, 0], [-.57, .74, 0]);
  fit(amber, ball(.039), -.57, .74, 0);
  fit(rubber, wheel(.427, .136), .384, 0, 0);
  fit(alloy, rim(.42, .017), .451, 0, 0);

  // Curved observation blister. A band of reflected surface light curves
  // around the glass and the instrument panel lights it from below.
  const dome = new THREE.SphereGeometry(.405, 32, 20);
  const glass = new THREE.ShaderMaterial({
    uniforms: { panel: { value: 1 } },
    vertexShader: `
      varying vec3 n, eye;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.);
        n = normalMatrix * normal;
        eye = -at.xyz;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      uniform float panel;
      void main() {
        vec3 N = normalize(n), V = normalize(eye);
        vec3 R = reflect(-V, N);
        float edge = pow(1. - max(dot(N, V), 0.), 3.);
        float surface = smoothstep(.78, 1., R.y + .08 * R.x);
        float glow = .04 + .62 * smoothstep(.12, .95, -N.y) * panel;
        vec3 tint = vec3(.06, .69, 1.);
        gl_FragColor = vec4(tint * (glow + edge) + vec3(.4, .9, 1.) * surface, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const canopy = new THREE.Mesh(dome, glass);
  canopy.scale.x = 1.15;
  canopy.position.x = .462;
  hull.add(canopy);
  fit(dark, rim(.402, .019).rotateZ(.54), .46, 0, 0);
  fit(alloy, rim(.403, .014).rotateZ(1.57).scale(1.15, 1, 1), .46, -.051, 0);

  for (const s of [-1, 1]) {
    // Twin propulsion pods, hazard stripes and cooling fins.
    const z = .405 * s;
    fit(rubber, wheel(.174, .83), -.514, -.053, z);
    fit(enamel, wheel(.181, .42), -.424, -.053, z);
    fit(dark, wheel(.19, .22), -.81, -.053, z);
    fit(alloy, rim(.182, .018), -.9, -.053, z);
    fit(amber, wheel(.16, .082), -.956, -.053, z);
    fit(dark, rim(.135, .027), -.99, -.053, z);
    for (const x of [-.58, -.48]) fit(dark, wheel(.19, .039), x, -.053, z);
    for (let j = 0; j < 4; j++) fit(dark, box(.042, .1, .036).rotateZ(-.28), -.46 + j * .077, .233, z);
    fit(white, box(.132, .028, .025), .207, .202, z);

    // Landing rails and braced outriggers.
    const foot = .303 * s;
    for (const x of [-.58, .31]) strut(alloy, .029, [x, -.3, foot], [x - .08, -.516, foot]);
    fit(dark, box(1.57, .062, .095, .028), -.08, -.524, foot);
    strut(enamel, .028, [.68, -.523, foot], [.82, -.443, foot]);

    // Offset searchlights diverge just enough to show both paths.
    const y = -.203 * s;
    strut(alloy, .039, [.21, y, z * .74], [.606, y, z]);
    fit(dark, wheel(.098, .225), .641, y, z);
    fit(white, ball(.073), .767, y, z);
    const shaft = new THREE.CylinderGeometry(2.5, .098, 11, 16).translate(0, 5.5, 0);
    const beam = new THREE.Mesh(shaft, beams);
    beam.position.set(.784, y, z);
    beam.quaternion.setFromUnitVectors(up, new THREE.Vector3(1, -.55 - s * .09, s * .055).normalize());
    hull.add(beam);
  }
  // Folded sampling claw.
  strut(enamel, .055, [.17, -.33, .25], [.66, -.419, .28]);
  fit(dark, ball(.078), .66, -.419, .28);
  strut(alloy, .033, [.66, -.419, .28], [.969, -.349, .28]);
  for (const s of [-1, 1]) strut(dark, .022, [.946, -.352, .28], [1.103, -.365 + s * .067, .28]);

  for (const [material, shapes] of batches) hull.add(new THREE.Mesh(mergeGeometries(shapes), material));
  return {
    root,
    update({ time, bass, energy }) {
      beams.uniforms.time.value = time;
      beams.uniforms.power.value = .92 + energy * .3;
      lights.color.setScalar(.8 + .3 * bass + .08 * Math.sin(time * 2.1));
      glass.uniforms.panel.value = 1. + energy * .6;
    },
  };
}
