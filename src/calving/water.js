import * as THREE from "three";
import { weather } from "./glsl.js";
import { SHELF, dice, faceZ, tau } from "./shape.js";

const RINGS = 6;

// Where the wall meets the sea, along x, so the water knows how near the
// ice is: the shelf shows turquoise through the water at its foot.
function shoreTexture() {
  const size = 1024;
  const data = new Uint16Array(size);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1) * 2 - 1) * SHELF.half;
    data[i] = THREE.DataUtils.toHalfFloat(Math.max(faceZ(x, 0.5), faceZ(x, 3)));
  }
  const texture = new THREE.DataTexture(data, size, 1, THREE.RedFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The sea is a mirror: the scene is drawn again from below the surface and
 * the water looks that picture up, pushed about by its own waves.
 */
export function createWater(u, renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const target = new THREE.WebGLRenderTarget(4, 4, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType });
  const below = new THREE.PerspectiveCamera();
  const uniforms = {
    ...u,
    sky: { value: target.texture },
    project: { value: new THREE.Matrix4() },
    shore: { value: shoreTexture() },
    rings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -1, 0)) },
    swell: { value: 0 },
    still: { value: 0 },
    seam: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      uniform mat4 project;
      varying vec3 wp;
      varying vec4 mirrored;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        wp = world.xyz;
        mirrored = project * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      uniform sampler2D sky, shore;
      uniform vec4 rings[${RINGS}];
      uniform float swell, still;
      uniform vec3 seam;
      varying vec3 wp;
      varying vec4 mirrored;

      void main() {
        vec3 toEye = cameraPosition - wp;
        float range = length(toEye);
        vec3 V = toEye / range;
        vec2 p = wp.xz;
        // Long swells, then two sizes of ripple that calm with distance.
        float rough = (1. - .86 * still) * (.55 + 1.2 * swell);
        vec2 slope = vec2(0.);
        slope += .05 * vec2(.8, .6) * cos(dot(p, vec2(.8, .6)) * .09 + clock * .5);
        slope += .04 * vec2(-.5, .86) * cos(dot(p, vec2(-.5, .86)) * .17 - clock * .62);
        slope += .03 * vec2(.2, -.98) * cos(dot(p, vec2(.2, -.98)) * .31 + clock * .9);
        vec3 a = texture(grain, vec3(p * .017 + clock * vec2(.004, .007), clock * .012)).xyz - .5;
        vec3 b = texture(grain, vec3(p * .071 - clock * vec2(.011, .004), clock * .021 + .5)).xyz - .5;
        slope += (.22 * a.xy + .1 * b.xy / (1. + range * .012));
        slope *= rough;
        // Each calving sends one ring out from where the slab went in.
        float crestLine = 0.;
        for (int i = 0; i < ${RINGS}; i++) {
          vec4 ring = rings[i];
          if (ring.z < 0.) continue;
          vec2 from = p - ring.xy;
          float d = length(from) + .001;
          float front = d - 11. * ring.z;
          float packet = exp(-front * front / (30. + 14. * ring.z)) * ring.w / (1. + .04 * d) * exp(-ring.z * .22);
          slope += from / d * packet * .5 * cos(front * .7);
          crestLine += packet * (.5 + .5 * sin(front * .7));
        }
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));

        // Look up the mirrored picture, stretched down the way water does.
        vec2 st = mirrored.xy / mirrored.w * .5 + .5;
        vec2 push = N.xz * vec2(.9, 2.6) / (1. + range * .006);
        vec3 seen = texture2D(sky, st + push * .05).rgb;
        seen = mix(seen, texture2D(sky, st + push * .09 + vec2(0., .004)).rgb, .35);

        float facing = max(dot(N, V), 0.);
        float fresnel = .05 + .95 * pow(clamp(1. - facing, 0., 1.), 3.6);
        // Close to the wall the ice below the surface shows through.
        float wall = texture2D(shore, vec2(wp.x / ${(2 * SHELF.half).toFixed(1)} + .5, .5)).r;
        float near = wp.z - wall;
        vec3 depths = vec3(.002, .011, .02) + horizon * .05;
        vec3 shelf = (vec3(.03, .34, .38) * (zenith + horizon + aurora) * 2.4 + vec3(.04, .5, .5) * seam);
        depths += shelf * exp(-max(near, 0.) / 7.) * (.6 + .8 * a.z);
        vec3 col = mix(depths, seen, fresnel);
        col += seen * crestLine * .35;
        // A thread of broken light where the swell slaps the ice.
        float lap = smoothstep(1.6, 0., abs(near - .4 + 1.5 * a.x)) * (.4 + .6 * b.z + .6 * swell);
        col += (horizon + aurora + zenith) * lap * .5;
        gl_FragColor = vec4(fogged(col, wp), 1.);
      }`,
  });
  const geo = new THREE.PlaneGeometry(6000, 6000);
  geo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(geo, material);
  sea.frustumCulled = false;
  const up = new THREE.Vector3(), target3 = new THREE.Vector3(), forward = new THREE.Vector3();

  return {
    sea,
    uniforms,
    resize(w, h) {
      target.setSize(Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2)));
    },
    /** Draw the world as the water sees it. The sea itself sits this one out. */
    reflect(scene, camera) {
      camera.getWorldDirection(forward);
      target3.copy(camera.position).add(forward);
      below.position.set(camera.position.x, -camera.position.y, camera.position.z);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      below.up.set(up.x, -up.y, up.z);
      below.lookAt(target3.x, -target3.y, target3.z);
      below.fov = camera.fov;
      below.aspect = camera.aspect;
      below.near = camera.near;
      below.far = camera.far;
      below.updateProjectionMatrix();
      below.updateMatrixWorld();
      uniforms.project.value.copy(below.projectionMatrix).multiply(below.matrixWorldInverse);
      sea.visible = false;
      u.mirror.value = 1;
      renderer.setRenderTarget(target);
      renderer.render(scene, below);
      u.mirror.value = 0;
      sea.visible = true;
    },
    dispose() {
      geo.dispose();
      material.dispose();
      uniforms.shore.value.dispose();
      target.dispose();
    },
  };
}

/** Brash ice: small blocks riding the swell near the wall. */
export function createBrash(u) {
  const count = 340;
  const rng = dice(881);
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.72 + 0.5 * Math.sin(p.getX(i) * 9 + p.getY(i) * 5) * Math.cos(p.getZ(i) * 7);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.55, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const material = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */`
      varying vec3 wp, wn;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
        wp = world.xyz;
        wn = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      varying vec3 wp, wn;
      void main() {
        if (mirror > .5 && wp.y < 0.) discard;
        vec3 V = normalize(cameraPosition - wp);
        vec3 N = normalize(cross(dFdx(wp), dFdy(wp)));
        if (dot(N, wn) < 0.) N = -N;
        vec3 body = mix(vec3(.05, .3, .4), vec3(.72, .84, .92), smoothstep(-.1, .5, wp.y + .3 * N.y));
        vec3 col = body * skyLight(N) * 2.;
        col += (horizon + aurora) * pow(1. - max(dot(N, V), 0.), 4.) * .6;
        col += body * LAMP * lampPower * lampFree * beamAt(wp) * 1.4;
        gl_FragColor = vec4(fogged(col, wp), 1.);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, material, count);
  mesh.frustumCulled = false;
  const floes = Array.from({ length: count }, () => {
    // Most of it drifts within a few lengths of the wall.
    const out = 3 + 150 * rng() ** 2.2;
    const x = (rng() * 2 - 1) * 260;
    return {
      x, z: Math.max(faceZ(x, 0.5), faceZ(x, 3)) + out,
      size: (0.25 + 1.9 * rng() ** 3) * (1 + 14 / (10 + out)),
      phase: rng() * tau, turn: rng() * tau, rate: 0.5 + rng(),
    };
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const at = new THREE.Vector3(), scale = new THREE.Vector3();
  return {
    mesh,
    update(time, swell, still, rings) {
      const lift = (0.12 + 0.5 * swell) * (1 - 0.85 * still);
      for (let i = 0; i < count; i++) {
        const f = floes[i];
        let y = lift * Math.sin(time * 0.5 * f.rate + f.phase + f.x * 0.09);
        // Ride the rings as they pass.
        for (const ring of rings) {
          const d = Math.hypot(f.x - ring.x, f.z - ring.z);
          const front = d - 11 * ring.age;
          y += 1.3 * ring.size * Math.exp(-front * front / (30 + 14 * ring.age)) / (1 + 0.04 * d) * Math.exp(-ring.age * 0.22) * Math.sin(front * 0.7);
        }
        e.set(0.25 * lift * Math.sin(time * 0.4 * f.rate + f.phase), f.turn + 0.02 * time * (f.rate - 1), 0.25 * lift * Math.cos(time * 0.33 + f.phase));
        q.setFromEuler(e);
        m.compose(at.set(f.x, y - 0.12 * f.size, f.z), q, scale.setScalar(f.size));
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
