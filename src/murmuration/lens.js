import * as THREE from "three";
import { AIR } from "./air.js";
import { createPasses } from "./gl.js";

const MIST = 620; // metres of near mist drawn as a volume

// The camera's side of the picture, in order:
//   mirror   the marsh from under the water, half size
//   frame    the marsh, multisampled, with its depth
//   mist     what lies on the water between here and there, with the sun's
//            light and shadows in it, half size, and contact shadow beside it
//   join     the two together
//   focus    a lens blur by depth
//   shafts   the sun dragged out past whatever stands in front of it
//   glare    bright light scattered at five sizes
//   finish   exposure, film curve, colour, vignette and grain
export function createLens(renderer, air) {
  const passes = createPasses(renderer);
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
  const flat = () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const frame = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4, depthTexture });
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mist = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, count: 2 });
  const joined = flat(), focused = flat(), shaftsA = flat(), shaftsB = flat();
  const levels = Array.from({ length: 5 }, flat), spread = Array.from({ length: 4 }, flat);

  const depth = {
    uDepth: { value: depthTexture }, uNearFar: { value: new THREE.Vector2(1, 1000) },
    uScope: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(1, 1) },
  };
  const DEPTH = /* glsl */`
    uniform sampler2D uDepth;
    uniform vec2 uNearFar, uScope, uSize;
    float farAt(vec2 at) {
      float d = textureLod(uDepth, at, 0.).r;
      return d >= 1. ? 1e6 : uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x));
    }
    float weave(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

  const fog = passes.make({
    ...air, ...depth, uEye: { value: new THREE.Vector3() }, uTurn: { value: new THREE.Matrix3() }, uAnimate: { value: 0 },
  }, /* glsl */`
    varying vec2 st;
    uniform vec3 uEye;
    uniform mat3 uTurn;
    uniform float uAnimate;
    layout(location = 1) out highp vec4 oShade;
    ${AIR}
    ${DEPTH}
    float bank(vec3 p) {
      float t = uMist.w;
      vec2 q = p.xz * .0105 + vec2(t * .006, t * .0025);
      float slow = fbm(q), fine = noise2(p.xz * .06 + vec2(t * .03, 0.) + p.y * .11);
      // Tongues of mist with clear air between them, hollow underneath.
      float lie = smoothstep(.32, .74, slow + .16 * fine - p.y * .012);
      return (.16 + 1.9 * lie) * exp(-uMist.z * max(p.y, 0.));
    }
    vec3 at(vec2 uv) { float z = farAt(uv); return vec3((uv * 2. - 1.) * uScope * z, -z); }
    void main() {
      vec3 ray = vec3((st * 2. - 1.) * uScope, -1.);
      float stretch = length(ray), z = farAt(st);
      vec3 dir = uTurn * (ray / stretch);
      float dist = min(z * stretch, ${MIST.toFixed(1)});

      // Mist, only through the layer that has any.
      const float LID = 26.;
      float from = 0., to = dist;
      if (uEye.y > LID) from = dir.y < -.001 ? (LID - uEye.y) / dir.y : 1e6;
      else if (dir.y > .001) to = min(to, (LID - uEye.y) / dir.y);
      vec3 sum = vec3(0.);
      float seen = 1.;
      float dither = fract(weave(gl_FragCoord.xy) + uAnimate * .618);
      if (to > from) {
        float cosine = dot(dir, uSun);
        // Droplets throw light forwards: the mist burns near the sun.
        float ahead = .0795775 * (mix(1., .36 / pow(max(1.64 - 1.6 * cosine, 1e-3), 1.5), .62) + .5);
        vec3 around = (skylight(vec3(0., 1., 0.)) * .6 + hazeColour(dir) * .55);
        float last = from, open = cloudlight((uEye + dir * mix(from, to, .4)).xz);
        for (int i = 0; i < 16; i++) {
          float u = (float(i) + dither) / 16.;
          float t = from + (to - from) * u * mix(u, 1., .35);
          vec3 p = uEye + dir * t;
          float d = bank(p) * uMist.y * (t - last);
          float gone = 1. - exp(-d);
          vec3 light = uLight * ahead * shadowed(p, open) * 1.25 + around * .8;
          for (int k = 0; k < ${"LAMPSN"}; k++) {
            vec3 lamp = uLampAt[k].xyz - p;
            light += uLampLight[k] * .11 / (dot(lamp, lamp) + 1.2);
          }
          sum += seen * gone * light;
          seen *= 1. - gone;
          last = t;
        }
      }

      // Contact shadow, from the depth of what is nearby.
      float shade = 1.;
      if (z < 170.) {
        vec2 px = 1. / uSize;
        vec3 p = at(st);
        vec3 r = at(st + vec2(px.x, 0.)) - p, l = p - at(st - vec2(px.x, 0.));
        vec3 u = at(st + vec2(0., px.y)) - p, d = p - at(st - vec2(0., px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + 1e-9);
        float radius = clamp(z * .03, .12, 5.);
        vec2 reach = min(radius / (z * uScope) * .5, vec2(.12));
        float block_ = 0.;
        for (int i = 0; i < 9; i++) {
          float k = (float(i) + .5) / 9., a = 6.2831853 * dither + float(i) * 2.4;
          vec3 q = at(st + reach * sqrt(k) * vec2(cos(a), sin(a))) - p;
          float d2 = dot(q, q);
          block_ += max(0., dot(q, n) / sqrt(d2 + 1e-6) - .14) * clamp(1.4 - d2 / (radius * radius), 0., 1.);
        }
        shade = mix(clamp(1. - block_ / 9. * 1.9, 0., 1.), 1., smoothstep(60., 170., z));
      }
      gl_FragColor = vec4(sum, seen);
      oShade = vec4(shade);
    }`.replace("LAMPSN", "2"));

  const join = passes.make({ ...depth, picture: { value: frame.texture }, veil: { value: mist.textures[0] }, contact: { value: mist.textures[1] } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture, veil, contact;
    ${DEPTH}
    void main() {
      vec4 sharp = texture2D(picture, st);
      if (!(dot(sharp.rgb, vec3(1.)) < 1e6)) sharp = vec4(0., 0., 0., 1.);
      float z = farAt(st), weight = 0., shade = 0.;
      vec4 sum = vec4(0.);
      vec2 half_ = vec2(textureSize(veil, 0));
      vec2 base = floor(st * half_ - .5);
      // The half-size layer, gathered from texels at a like depth over the
      // patch its dither repeats in.
      for (int j = -1; j < 3; j++) for (int i = -1; i < 3; i++) {
        vec2 at = (base + vec2(float(i), float(j)) + .5) / half_;
        vec4 v = textureLod(veil, at, 0.);
        float other = farAt(at);
        vec2 o = at * half_ - st * half_;
        float w = (exp(-abs(other - z) / (z * .05 + .3) * 2.) + 1e-4) * exp(-dot(o, o) * .2);
        sum += v * w;
        shade += textureLod(contact, at, 0.).r * w;
        weight += w;
      }
      sum /= weight;
      shade = mix(1., shade / weight, .8 * (1. - smoothstep(1.5, 5., dot(sharp.rgb, vec3(.3, .5, .2)))));
      // What the frame's alpha lacks is birds, which fly above the mist.
      float birds = clamp(1. - sharp.a, 0., 1.) * .94;
      gl_FragColor = vec4(sharp.rgb * shade * mix(sum.a, 1., birds) + sum.rgb * (1. - birds), 1.);
    }`);

  // A lens blur. Each neighbour lands here if its own circle of confusion
  // reaches this far, so soft things in front spill over sharp ones behind.
  const focus = passes.make({ ...depth, picture: { value: joined.texture }, uFocus: { value: new THREE.Vector3(100, 0, 0) } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture;
    uniform vec3 uFocus; // distance in focus, strength, most blur as a share of the height
    ${DEPTH}
    float circle(float z) { return min(abs(1. / uFocus.x - 1. / min(z, 1e5)) * uFocus.y, 1.); }
    void main() {
      float z = farAt(st), mine = circle(z), most = uSize.y * uFocus.z;
      vec3 sum = texture2D(picture, st).rgb;
      float total = 1.;
      float spin = weave(gl_FragCoord.xy) * 6.2831853;
      for (int i = 0; i < 34; i++) {
        float k = sqrt((float(i) + .5) / 34.), a = spin * .12 + float(i) * 2.39996;
        vec2 at = st + vec2(cos(a) * .94, sin(a) * 1.06) * k * most / uSize;
        float other = farAt(at), blur = circle(other);
        if (other > z + .02 * z) blur = min(blur, mine * 1.3);
        float w = smoothstep(k - .1, k + .04, blur);
        sum += min(textureLod(picture, at, 0.).rgb, 60.) * w;
        total += w;
      }
      gl_FragColor = vec4(sum / total, 1.);
    }`);

  const drag = (first) => passes.make({ source: { value: null }, sun: { value: new THREE.Vector2() }, gate: { value: 1 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform vec2 sun;
    uniform float gate;
    void main() {
      vec2 stride = (sun - st) * ${first ? ".985" : ".985 / 13."} / 13.;
      vec3 sum = vec3(0.);
      float weight = 1., total = 0.;
      for (int i = 0; i < 14; i++) {
        vec2 at = st + stride * float(i);
        vec3 c = texture2D(source, at).rgb;
        ${first ? "float bright = dot(c, vec3(.3, .55, .15)) * gate; vec2 q = abs(at - .5); c = min(c, vec3(24. / gate)) * smoothstep(7., 22., bright) * smoothstep(.56, .48, max(q.x, q.y));" : ""}
        sum += c * weight;
        total += weight;
        weight *= ${first ? ".87" : ".985"};
      }
      gl_FragColor = vec4(sum / total, 1.);
    }`);
  const first = drag(true), second = drag(false);

  const reduce = passes.make({ source: { value: null }, most: { value: 1e4 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float most;
    vec3 tap(vec2 at) { vec3 c = texture2D(source, at).rgb; return dot(c, vec3(1.)) < 1e6 ? min(c, most) : vec3(0.); }
    void main() {
      vec2 d = 1. / vec2(textureSize(source, 0));
      vec3 sum = tap(st) * 4.;
      for (int i = 0; i < 4; i++) sum += tap(st + (vec2(float(i & 1), float(i >> 1)) * 2. - 1.) * d);
      gl_FragColor = vec4(sum / 8., 1.);
    }`);
  const widen = passes.make({ source: { value: null }, finer: { value: null }, share: { value: 1 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source, finer;
    uniform float share;
    void main() {
      vec2 d = .5 / vec2(textureSize(source, 0));
      vec3 sum = vec3(0.);
      for (int i = 0; i < 4; i++) {
        vec2 o = vec2(float(i & 1), float(i >> 1)) * 2. - 1.;
        sum += texture2D(source, st + o * d).rgb * 2.;
        sum += texture2D(source, st + (abs(o.x + o.y) > 1. ? vec2(o.x, 0.) : vec2(0., o.y)) * d * 2.).rgb;
      }
      gl_FragColor = vec4(mix(texture2D(finer, st).rgb, sum / 12., share), 1.);
    }`);

  const finish = passes.make({
    picture: { value: null }, shafts: { value: shaftsB.texture }, glare: { value: spread[0].texture },
    uStrength: { value: 0 }, uExposure: { value: 1 }, uTime: { value: 0 }, uCool: { value: 0 }, uGlare: { value: 0.1 },
    uFlare: { value: new THREE.Vector3() }, uShape: { value: 1 }, uBlack: { value: 0 },
  }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture, shafts, glare;
    uniform float uStrength, uExposure, uTime, uCool, uGlare, uShape, uBlack;
    uniform vec3 uFlare;
    vec3 film(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      vec2 p = st - .5;
      vec2 split = p * dot(p, p) * .0026;
      vec3 c = vec3(texture2D(picture, st + split).r, texture2D(picture, st).g, texture2D(picture, st - split).b);
      c = mix(c, texture2D(glare, st).rgb, uGlare);
      c += texture2D(shafts, st).rgb * uStrength;
      // Reflections between the elements while the sun is in shot.
      if (uFlare.z > .002) {
        vec2 axis = uFlare.xy - .5;
        for (int i = 0; i < 4; i++) {
          float k = i == 0 ? -.42 : i == 1 ? -.78 : i == 2 ? .38 : -1.25;
          float size_ = i == 0 ? .045 : i == 1 ? .02 : i == 2 ? .014 : .085;
          float r = length((p - axis * k) * vec2(uShape, 1.)) / size_;
          float ghost = smoothstep(1., .86, r) * (.3 + .7 * smoothstep(.3, 1., r));
          c += (i == 0 ? vec3(.25, .6, .8) : i == 1 ? vec3(1., .55, .2) : i == 2 ? vec3(.5, 1., .6) : vec3(.5, .35, .9)) * ghost * uFlare.z * .02 / uExposure;
        }
      }
      c *= uExposure * (1.03 - .62 * smoothstep(.1, 1.05, dot(p, p) * 1.9));
      // Half of the curve acts on each colour alone, which takes fire to
      // yellow; half on the brightest, which keeps its hue.
      float top = max(max(c.r, c.g), max(c.b, 1e-5));
      vec3 kept = c / top * film(vec3(top));
      c = mix(film(c), kept, .38);
      float luma = dot(c, vec3(.26, .64, .1));
      // Shadows lean to the blue of the sky overhead, lights to the sun.
      vec3 cool = mix(vec3(.9, 1., 1.16), vec3(.66, .92, 1.36), uCool), warm = mix(vec3(1.05, 1., .93), vec3(1.03, .97, .98), uCool);
      c *= mix(cool, warm, smoothstep(.02, .62, luma));
      c = mix(vec3(luma), c, 1.1);
      c = pow(max(c, 0.), vec3(1. / 2.2));
      c = mix(c, c * c * (3. - 2. * c), .38);
      c *= 1. - uBlack;
      vec3 s = fract(vec3(gl_FragCoord.xyx + 97. * fract(uTime * 7.3)) * .1031);
      s += dot(s, s.yzx + 33.33);
      float n = fract((s.x + s.y) * s.z) + fract((s.x + s.z) * s.y) - 1.;
      gl_FragColor = vec4(c + n * (.009 + .012 * (1. - luma)), 1.);
    }`);

  let width = 0, height = 0;
  const at = new THREE.Vector3(), facing = new THREE.Vector3(), up = new THREE.Vector3();
  const under = new THREE.PerspectiveCamera(), under_ = new THREE.Matrix4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  return {
    mirror: { texture: mirror.texture, matrix: under_ },
    resize(w, h) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      const part = (target, k) => target.setSize(Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k)));
      renderer.setSize(w, h, false);
      for (const target of [frame, joined, focused]) target.setSize(w, h);
      part(mirror, 2);
      part(mist, 2);
      part(shaftsA, 4);
      part(shaftsB, 4);
      levels.forEach((level, i) => part(level, 2 ** (i + 1)));
      spread.forEach((level, i) => part(level, 2 ** (i + 1)));
      depth.uSize.value.set(w, h);
    },

    /** The same evening from under the water. */
    reflect(scene, camera, perMetre) {
      under.position.copy(camera.position).setY(-camera.position.y);
      camera.getWorldDirection(facing).add(camera.position);
      facing.y = -facing.y;
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      under.up.set(up.x, -up.y, up.z);
      under.lookAt(facing);
      under.projectionMatrix.copy(camera.projectionMatrix);
      under.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      under.updateMatrixWorld();
      under_.copy(bias).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
      air.uMirror.value = 1;
      air.uPixel.value = perMetre / 2;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, under);
      air.uMirror.value = 0;
      air.uPixel.value = perMetre;
    },

    render(scene, camera, look) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      depth.uNearFar.value.set(camera.near, camera.far);
      depth.uScope.value.set(tall * camera.aspect, tall);
      const m = fog.material.uniforms;
      m.uEye.value.copy(camera.position);
      m.uTurn.value.setFromMatrix4(camera.matrixWorld);
      m.uAnimate.value = 0;
      passes.draw(fog, mist);
      passes.draw(join, joined);
      let picture = joined;
      if (look.blur > 0.0005) {
        focus.material.uniforms.uFocus.value.set(look.focus, look.bite, look.blur);
        passes.draw(focus, focused);
        picture = focused;
      }

      // Shafts only make sense with the sun ahead of the lens.
      at.copy(camera.position).addScaledVector(air.uSun.value, 1000).project(camera);
      const away = Math.max(Math.abs(at.x), Math.abs(at.y));
      const ahead = at.z < 1 ? 1 - THREE.MathUtils.smoothstep(away, 1, 1.8) : 0;
      const strength = hdr ? ahead * look.shafts : 0;
      if (strength > 0.002) {
        for (const quad of [first, second]) quad.material.uniforms.sun.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
        first.material.uniforms.source.value = picture.texture;
        first.material.uniforms.gate.value = look.exposure;
        passes.draw(first, shaftsA);
        second.material.uniforms.source.value = shaftsA.texture;
        passes.draw(second, shaftsB);
      }

      reduce.material.uniforms.most.value = 26 / look.exposure;
      levels.forEach((level, i) => {
        reduce.material.uniforms.source.value = i ? levels[i - 1].texture : picture.texture;
        passes.draw(reduce, level);
      });
      for (let i = spread.length - 1; i >= 0; i--) {
        const u = widen.material.uniforms;
        u.source.value = i === spread.length - 1 ? levels[i + 1].texture : spread[i + 1].texture;
        u.finer.value = levels[i].texture;
        u.share.value = 0.62;
        passes.draw(widen, spread[i]);
      }

      const u = finish.material.uniforms;
      u.picture.value = picture.texture;
      u.uStrength.value = strength > 0.002 ? strength : 0;
      u.uExposure.value = look.exposure;
      u.uTime.value = look.time;
      u.uCool.value = look.cool;
      u.uGlare.value = hdr ? look.glare : 0;
      u.uBlack.value = look.black ?? 0;
      u.uShape.value = camera.aspect;
      u.uFlare.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5, at.z < 1 && away < 1 ? look.flare * (1 - THREE.MathUtils.smoothstep(away, 0.8, 1)) : 0);
      passes.draw(finish, null);
    },
    dispose() {
      passes.dispose();
      depthTexture.dispose();
      for (const target of [frame, mirror, mist, joined, focused, shaftsA, shaftsB, ...levels, ...spread]) target.dispose();
    },
  };
}
