import * as THREE from "three";
import { PLATE, WALL } from "./hall.js";
import { ROOF_TOP } from "./glsl.js";

const vertexShader = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// The air in the hall is full of dust. Walk each line of sight through it
// and ask the shadow map, at every step, whether the sun reaches that point:
// the shafts under the roof slots, and the dark behind every column in them.
const airShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D depth, shadowMap;
  uniform highp sampler3D grain;
  uniform mat4 unproject, shadowMatrix;
  uniform vec3 eye, sunDir, sunColor, skyColor;
  uniform float clock, frame, thick, flood, jolt;
  uniform vec3 puff; // the snare's ring of dust: radius, width, strength
  const int STEPS = SAMPLES;
  void main() {
    float z = texture2D(depth, st).r;
    vec4 far = unproject * vec4(st * 2. - 1., z * 2. - 1., 1.);
    vec3 ray = far.xyz / far.w - eye;
    float reach = length(ray);
    ray /= reach;
    // Only the air under the roof and inside the piers is dusty.
    float t0 = 0., t1 = reach;
    if (abs(ray.y) > 1e-4) {
      float a = (0. - eye.y) / ray.y, b = (${ROOF_TOP.toFixed(2)} - eye.y) / ray.y;
      t0 = max(t0, min(a, b));
      t1 = min(t1, max(a, b));
    } else if (eye.y < 0. || eye.y > ${ROOF_TOP.toFixed(2)}) t1 = -1.;
    float qa = dot(ray.xz, ray.xz), qb = dot(eye.xz, ray.xz), qc = dot(eye.xz, eye.xz) - ${((WALL + 1.5) ** 2).toFixed(1)};
    float disc = qb * qb - qa * qc;
    if (qa > 1e-6 && disc > 0.) {
      float s = sqrt(disc);
      t0 = max(t0, (-qb - s) / qa);
      t1 = min(t1, (-qb + s) / qa);
    } else if (qc > 0.) t1 = -1.;
    vec3 sum = vec3(0.);
    if (t1 > t0) {
      float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy + frame * vec2(47., 17.), vec2(.06711, .005837))));
      float stride = (t1 - t0) / float(STEPS);
      float shafts = 0., fog = 0.;
      for (int i = 0; i < STEPS; i++) {
        vec3 p = eye + ray * (t0 + (float(i) + jitter) * stride);
        vec3 c = (shadowMatrix * vec4(p, 1.)).xyz * .5 + .5;
        float lit = c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. ? 1. : step(c.z - .0012, texture2D(shadowMap, c.xy).r);
        float r = length(p.xz);
        float cloud = texture(grain, p * .045 + vec3(.011, -.006, .004) * clock).r;
        float wisp = texture(grain, p * .21 + vec3(-.02, .013, .017) * clock).g;
        float dust = (.25 + 1.5 * cloud * cloud + .5 * wisp) * (1. + 1.1 * exp(-p.y * .45));
        // What the kit throws up off the plate.
        float onPlate = 1. - smoothstep(${(PLATE - 1).toFixed(1)}, ${(PLATE + 1.5).toFixed(1)}, r);
        dust += onPlate * 5. * jolt * exp(-p.y * 1.6);
        dust += 9. * puff.z * exp(-pow((r - puff.x) / puff.y, 2.)) * exp(-p.y / (.5 + .12 * puff.x));
        shafts += lit * dust;
        fog += dust;
      }
      float toward = dot(ray, sunDir);
      // Dust throws most of its light onward, so the shafts blaze when
      // looking up them and only glow from the side.
      float g = .62;
      float phase = (1. - g * g) / pow(1. + g * g - 2. * g * toward, 1.5) * .25 + .22;
      sum = sunColor * shafts * stride * thick * phase;
      sum += skyColor * (.01 + .02 * flood) * fog * stride * thick;
    }
    gl_FragColor = vec4(sum, 1.);
  }`;

const reduceShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D source, air;
  uniform float first;
  void main() {
    vec2 d = 1.3 / vec2(textureSize(source, 0));
    vec2 e = d * vec2(-1., 1.);
    vec3 sum = texture2D(source, st).rgb * 4.;
    sum += texture2D(source, st + d).rgb + texture2D(source, st - d).rgb;
    sum += texture2D(source, st + e).rgb + texture2D(source, st - e).rgb;
    sum *= .125;
    if (first > .5) {
      sum += texture2D(air, st).rgb;
      // Only what is brighter than paper spreads.
      float level = max(sum.r, max(sum.g, sum.b));
      sum *= smoothstep(.7, 2.6, level);
    }
    gl_FragColor = vec4(sum, 1.);
  }`;

// The air is drawn at half size with a dither. Spreading it over a few
// texels hides both, and dust glows a little past its edges anyway.
const spreadShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D source;
  void main() {
    vec2 d = 1.4 / vec2(textureSize(source, 0));
    vec3 sum = texture2D(source, st).rgb * .2;
    sum += .125 * (texture2D(source, st + d).rgb + texture2D(source, st - d).rgb
      + texture2D(source, st + d * vec2(1., -1.)).rgb + texture2D(source, st + d * vec2(-1., 1.)).rgb);
    sum += .075 * (texture2D(source, st + d * vec2(2., 0.)).rgb + texture2D(source, st - d * vec2(2., 0.)).rgb
      + texture2D(source, st + d * vec2(0., 2.)).rgb + texture2D(source, st - d * vec2(0., 2.)).rgb);
    gl_FragColor = vec4(sum, 1.);
  }`;

const finishShader = /* glsl */`
  varying vec2 st;
  uniform sampler2D picture, air;
  uniform sampler2D blur[5];
  uniform float exposure, shade, glare;
  void main() {
    vec3 c = texture2D(picture, st).rgb + texture2D(air, st).rgb;
    c += glare * (.1 * texture2D(blur[0], st).rgb + .1 * texture2D(blur[1], st).rgb + .09 * texture2D(blur[2], st).rgb
      + .08 * texture2D(blur[3], st).rgb + .07 * texture2D(blur[4], st).rgb);
    vec2 p = st - .5;
    c *= exposure * (1. - shade * smoothstep(.2, .82, length(p * vec2(1., 1.12))));
    // Shadows lean cool and highlights warm, as film stock does in the desert.
    float level = dot(c, vec3(.2126, .7152, .0722));
    c = mix(c * vec3(.97, .99, 1.05), c * vec3(1.04, 1., .95), smoothstep(.02, .7, level));
    c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    gl_FragColor.rgb += (dither - .5) * .014;
  }`;

/** The scene to a floating-point frame, the air over it, glare, then film. */
export function createLens(renderer, world) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  frame.depthTexture = new THREE.DepthTexture(4, 4);
  const raw = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const air = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const levels = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.Camera();
  const pass = (fragmentShader, uniforms, defines) => {
    const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines: defines ?? {}, depthTest: false, depthWrite: false }));
    mesh.frustumCulled = false;
    return mesh;
  };
  const airPass = pass(airShader, {
    depth: { value: frame.depthTexture }, shadowMap: world.shadowMap, shadowMatrix: world.shadowMatrix, grain: world.grain,
    unproject: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() },
    sunDir: world.sunDir, sunColor: world.sunColor, skyColor: world.skyColor, clock: world.clock, flood: world.flood,
    frame: { value: 0 }, thick: { value: 0.015 }, jolt: { value: 0 }, puff: { value: new THREE.Vector3(0, 1, 0) },
  }, { SAMPLES: 36 });
  const spread = pass(spreadShader, { source: { value: raw.texture } });
  const reduce = pass(reduceShader, { source: { value: null }, air: { value: air.texture }, first: { value: 0 } });
  const finish = pass(finishShader, {
    picture: { value: frame.texture }, air: { value: air.texture }, blur: { value: levels.map((l) => l.texture) },
    exposure: { value: 1 }, shade: { value: 0.5 }, glare: { value: 1 },
  });
  let width = 0, height = 0, count = 0;

  return {
    air: airPass.material.uniforms,
    film: finish.material.uniforms,
    /** Fewer steps through the air on a slow card. */
    quality(samples) {
      if (airPass.material.defines.SAMPLES === samples) return;
      airPass.material.defines.SAMPLES = samples;
      airPass.material.needsUpdate = true;
    },
    render(scene, view, w, h) {
      if (w !== width || h !== height) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        frame.setSize(w, h);
        raw.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        air.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        let lw = w, lh = h;
        for (const level of levels) {
          lw = Math.ceil(lw / 2);
          lh = Math.ceil(lh / 2);
          level.setSize(lw, lh);
        }
      }
      renderer.setRenderTarget(frame);
      renderer.render(scene, view);
      const u = airPass.material.uniforms;
      u.unproject.value.multiplyMatrices(view.matrixWorld, view.projectionMatrixInverse);
      u.eye.value.copy(view.position);
      u.frame.value = count = (count + 1) % 8;
      renderer.setRenderTarget(raw);
      renderer.render(airPass, camera);
      renderer.setRenderTarget(air);
      renderer.render(spread, camera);
      let input = frame;
      for (const level of levels) {
        reduce.material.uniforms.source.value = input.texture;
        reduce.material.uniforms.first.value = input === frame ? 1 : 0;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      }
      renderer.setRenderTarget(null);
      renderer.render(finish, camera);
    },
    dispose() {
      plane.dispose();
      for (const mesh of [airPass, spread, reduce, finish]) mesh.material.dispose();
      frame.depthTexture.dispose();
      frame.dispose();
      raw.dispose();
      air.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
