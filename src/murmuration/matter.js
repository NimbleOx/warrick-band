import * as THREE from "three";
import { AIR } from "./air.js";
import { mould } from "./gl.js";

// One material for everything built or grown solid, told apart by `kind`:
//   0 wood   1 dressed stone   2 limewash   3 thatch   4 a lit window
//   5 ivy    6 bark            7 paint      8 iron
// `centre` is only set on thin things: the line down the middle of a twig,
// from which it is kept at least a pixel wide.
export function createForm() {
  const form = mould({ kind: 1, centre: 4 });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  const normal = new THREE.Matrix3(), ns = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return Object.assign(form, {
    absorb(geometry, matrix, kind) {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      const at = flat.attributes.position, n = flat.attributes.normal;
      normal.getNormalMatrix(matrix);
      for (let i = 0; i < at.count; i += 3) {
        [p, q, r].forEach((v, k) => v.fromBufferAttribute(at, i + k).applyMatrix4(matrix));
        ns.forEach((v, k) => v.fromBufferAttribute(n, i + k).applyMatrix3(normal).normalize());
        form.triangle(p, q, r, { kind }, ns);
      }
      if (flat !== geometry) flat.dispose();
    },
  });
}

const VERTEX = /* glsl */`
  attribute float kind;
  attribute vec4 centre;
  uniform float uPixel;
  uniform vec4 uMist;
  varying vec3 vWorld, vNormal;
  varying float vKind;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    if (centre.w > 0.) {
      vec4 mid = modelMatrix * vec4(centre.xyz, 1.);
      float wide = centre.w, far = distance(mid.xyz, cameraPosition);
      world.xyz = mid.xyz + (world.xyz - mid.xyz) * max(1., .34 * far / (wide * uPixel));
      // Twigs stir; branches hardly.
      float give = .02 / (wide * 40. + .6);
      world.xyz += vec3(sin(uMist.w * 1.3 + mid.x * .7), sin(uMist.w * 1.7 + mid.z) * .5, cos(uMist.w * 1.1 + mid.y * .6)) * give;
    }
    vWorld = world.xyz;
    vNormal = mat3(modelMatrix) * normal;
    vKind = kind;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

export function createMatter(air, extra) {
  return new THREE.ShaderMaterial({
    uniforms: { ...air, ...extra }, side: THREE.DoubleSide, vertexShader: VERTEX,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform float uHearth; // how bright the cottage window is
      varying vec3 vWorld, vNormal;
      varying float vKind;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 n = normalize(vNormal), view = normalize(cameraPosition - vWorld);
        if (dot(n, view) < 0.) n = -n;
        float dist = distance(vWorld, cameraPosition);
        int kind = int(vKind + .5);
        // Across and up the face, whichever way it is turned.
        vec3 tangent = abs(n.y) > .8 ? vec3(1., 0., 0.) : normalize(vec3(n.z, 0., -n.x));
        vec2 face = vec2(dot(vWorld, tangent), abs(n.y) > .8 ? vWorld.z : vWorld.y);
        vec3 albedo = vec3(.2), glow = vec3(0.);
        float through = 0., rough = 1.;
        if (kind == 1) {
          // Courses of block, no two quite one colour, with the mortar
          // weathered out. Up close each face is dressed and pitted.
          float near = 1. - smoothstep(25., 150., dist);
          // Nothing hand-cut is square: beds rise and fall, faces wander.
          face += (vec2(noise2(face * 1.4), noise2(face * 1.4 + 20.)) - .5) * .085;
          face.y += .14 * sin(face.y * 2.3) + .07 * sin(face.y * 5.1 + 1.);
          float course = floor(face.y / .45);
          vec2 block = vec2(face.x / (.72 + .3 * hash11(course)) + .5 * course, face.y / .45);
          float pits_ = fbm(face * 3.1 + 7.);
          vec2 cell = floor(block), in_ = fract(block);
          vec2 joint = min(in_, 1. - in_) * vec2(.85, .45);
          float mortar = smoothstep(.004, .03 + .05 * pits_, min(joint.x, joint.y));
          float tone = hash11(cell.x * 17.3 + cell.y * 131.7), pits = fbm(face * 5.5);
          float weather = fbm(face * .28 + 3.), streak = fbm(vec2(face.x * 1.6, face.y * .12));
          albedo = mix(vec3(.27, .235, .19), vec3(.46, .405, .325), .5 + (tone - .5) * .62 * near + (weather - .5) * .8);
          albedo *= mix(1., (.66 + .34 * mortar) * (.6 + .74 * pits), near);
          albedo *= .62 + .55 * smoothstep(.25, .7, streak);
          // Damp and green at the foot, lichen on the ledges.
          albedo = mix(albedo, vec3(.085, .1, .045), .62 * smoothstep(.46, .72, weather + .5 * exp(-(vWorld.y - 2.) * .4) - .06));
          albedo = mix(albedo, vec3(.24, .235, .13), .75 * smoothstep(.55, .9, n.y));
          vec2 lean = (vec2(noise2(face * 6.), noise2(face * 6. + 40.)) - .5) * .5 * near;
          lean += vec2(in_.x < .5 ? -1. : 1., in_.y < .5 ? -1. : 1.) * (1. - mortar) * vec2(joint.x < joint.y ? 1. : 0., joint.x < joint.y ? 0. : 1.) * .7 * near;
          n = normalize(n + tangent * lean.x + cross(n, tangent) * -lean.y);
        } else if (kind == 0) {
          float grain = fbm(vec2(face.x * 9., face.y * 9.) * vec2(.35, 1.) + 5.);
          albedo = mix(vec3(.09, .075, .06), vec3(.27, .235, .19), grain);
          albedo = mix(albedo, vec3(.035, .04, .028), smoothstep(.55, .05, vWorld.y));
          rough = .7;
        } else if (kind == 2) {
          albedo = vec3(.62, .57, .48) * (.66 + .5 * fbm(face * .9));
          albedo *= .55 + .45 * smoothstep(1.2, 3., vWorld.y);
        } else if (kind == 3) {
          albedo = mix(vec3(.12, .085, .05), vec3(.36, .27, .15), fbm(vec2(face.x * 7., face.y * 1.3)));
          through = .15;
        } else if (kind == 4) {
          albedo = vec3(.02);
          vec2 pane = abs(fract(face * vec2(2.2, 2.)) - .5);
          glow = vec3(1., .5, .16) * uHearth * smoothstep(.47, .4, max(pane.x, pane.y));
        } else if (kind == 5) {
          albedo = mix(vec3(.035, .06, .02), vec3(.12, .15, .045), hash11(floor(vWorld.x * 5.) + floor(vWorld.y * 5.) * 31.));
          through = .55;
        } else if (kind == 6) {
          albedo = mix(vec3(.05, .042, .035), vec3(.15, .13, .1), fbm(vec2(face.x * 7., face.y * 1.8)));
        } else if (kind == 7) {
          albedo = mix(vec3(.05, .13, .15), vec3(.2, .24, .22), fbm(face * 4.) * .7);
          rough = .5;
        } else {
          albedo = vec3(.045);
          rough = .4;
        }
        float sunny = sunlit(vWorld);
        vec3 col = lit(albedo, n, vWorld, through, sunny) + glow;
        // The sun grazing an edge.
        float graze = pow(clamp(1. - dot(n, view), 0., 1.), 3.) * pow(clamp(dot(-view, uSun), 0., 1.), 3.);
        col += albedo * uLight * graze * .5 * sunny;
        vec3 h = normalize(view + uSun);
        col += uLight * (1. - rough) * .05 * pow(max(dot(n, h), 0.), 28.) * sunny;
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
}

// One shadow map from the sun, over the abbey and the head of the channel.
// The light moves so slowly that it is redrawn only now and then.
export function createShadow(renderer, air) {
  const SIZE = 2048;
  const depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType);
  depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture });
  const plain = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "void main() { gl_FragColor = vec4(1.); }",
  });
  const beam = new THREE.OrthographicCamera(-130, 130, 60, -60, 1, 700);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const centre = new THREE.Vector3(-34, 8, -36);
  const stage = new THREE.Scene();
  let was = -9;
  return {
    /** What casts: the same geometry the scene draws. */
    cast({ geometry, matrixWorld }) {
      const mesh = new THREE.Mesh(geometry, plain);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(matrixWorld);
      mesh.frustumCulled = false;
      stage.add(mesh);
    },
    reset() { was = -9; },
    update() {
      const sun = air.uSun.value;
      air.uShaded.value = sun.y > 0.002 ? 1 : 0;
      if (sun.y <= 0.002 || Math.abs(sun.y - was) < 0.0006) return;
      was = sun.y;
      beam.position.copy(centre).addScaledVector(sun, 350);
      beam.lookAt(centre);
      beam.updateMatrixWorld();
      air.uShadowMatrix.value.copy(bias).multiply(beam.projectionMatrix).multiply(beam.matrixWorldInverse);
      air.uShadow.value = null;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(stage, beam);
      air.uShadow.value = depthTexture;
    },
    dispose() {
      target.dispose();
      depthTexture.dispose();
      plain.dispose();
    },
  };
}
