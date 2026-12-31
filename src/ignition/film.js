import * as THREE from "three";

// The camera's side of the picture. In order:
//   frame    hull, pad and sky, multisampled, with a depth texture
//   shade    contact shadow worked out from that depth, half size
//   volumes  cloud and smoke, half size (volumes.js)
//   film     the three together, then flames, lamps and trails over them
//   focus    a lens blur by depth
//   glare    highlights scattered at six scales, and a long anamorphic streak
//   finish   exposure, a filmic curve that lets fire go orange before white,
//            grade, vignette and grain
export function createFilm(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
  depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
  const frame = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4, depthTexture });
  const flat = (options) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, ...options });
  const shade = flat({ type: THREE.UnsignedByteType });
  const volumes = flat({ count: 2 });
  const film = flat(), focus = flat(), streak = [flat(), flat()];
  const levels = Array.from({ length: 6 }, () => flat());
  const mirrorTarget = new THREE.WebGLRenderTarget(1, 1, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const targets = [frame, shade, volumes, film, focus, ...streak, ...levels, mirrorTarget];

  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const passes = [];
  function pass(uniforms, fragmentShader) {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, uniforms, fragmentShader,
      vertexShader: "varying vec2 coord; void main() { coord = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    }));
    quad.frustumCulled = false;
    passes.push(quad);
    return quad;
  }
  const lens = { depthMap: { value: depthTexture }, nearFar: { value: new THREE.Vector2(1, 1000) }, scope: { value: new THREE.Vector2(1, 1) }, size: { value: new THREE.Vector2(1, 1) } };
  const distance = /* glsl */`
    uniform sampler2D depthMap;
    uniform vec2 nearFar, scope, size;
    float far(vec2 at) {
      float d = textureLod(depthMap, at, 0.).r;
      return d >= 1. ? 1e6 : nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x));
    }`;

  // Contact shadow: how much of a small hemisphere above each point is filled.
  const occlude = pass(lens, /* glsl */`
    varying vec2 coord;
    ${distance}
    vec3 at(vec2 uv) { float z = far(uv); return vec3((uv * 2. - 1.) * scope * z, -z); }
    void main() {
      float z = far(coord);
      if (z > 9000.) { gl_FragColor = vec4(1.); return; }
      vec2 px = 1. / size;
      vec3 p = at(coord);
      vec3 r = at(coord + vec2(px.x, 0.)) - p, l = p - at(coord - vec2(px.x, 0.));
      vec3 u = at(coord + vec2(0., px.y)) - p, d = p - at(coord - vec2(0., px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + 1e-9);
      float radius = clamp(z * .035, .25, 7.);
      vec2 reach = radius / (z * scope) * .5;
      float spin = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      float sum = 0.;
      for (int i = 0; i < 12; i++) {
        float k = (float(i) + .5) / 12., a = spin + float(i) * 2.4;
        vec3 q = at(coord + reach * sqrt(k) * vec2(cos(a), sin(a))) - p;
        float d2 = dot(q, q);
        sum += max(0., dot(q, n) / sqrt(d2 + 1e-6) - .12) * clamp(1.4 - d2 / (radius * radius), 0., 1.);
      }
      gl_FragColor = vec4(vec3(clamp(1. - sum / 12. * 2.3, 0., 1.)), 1.);
    }`);

  const join = pass({ ...lens, picture: { value: frame.texture }, occlusion: { value: shade.texture }, mist: { value: volumes.textures[0] } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D picture, occlusion, mist;
    ${distance}
    void main() {
      vec4 sharp = texture2D(picture, coord);
      if (!(dot(sharp.rgb, vec3(1.)) < 1e6)) sharp = vec4(0., 0., 0., 1.);
      vec2 px = 2. / size;
      float z = far(coord), total = 0., ao = 0., weight = 0.;
      vec4 veil = vec4(0.);
      // Gather the half-size layers from texels at a like depth, over the
      // 4 by 4 patch their dither repeats in.
      for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
        vec2 o = vec2(float(i), float(j)) - 1.5;
        vec2 at = coord + o * px;
        float near = far(at);
        float like = exp(-abs(near - z) / (z * .04 + .3) * 2.) + 1e-4;
        float w = like * exp(-dot(o, o) * .16);
        veil += textureLod(mist, at, 0.) * w;
        ao += textureLod(occlusion, at, 0.).r * w;
        weight += w;
      }
      veil /= weight;
      ao /= weight;
      // Lamps and fire are not darkened by what stands near them.
      float bright = dot(sharp.rgb, vec3(.3, .5, .2));
      ao = mix(ao * ao, 1., smoothstep(.5, 3., bright));
      gl_FragColor = vec4(sharp.rgb * ao * (1. - veil.a) + veil.rgb, 1.);
    }`);

  const defocus = pass({ ...lens, picture: { value: film.texture }, aim: { value: new THREE.Vector2(1, 0) } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D picture;
    uniform vec2 aim; // distance in focus, strength
    ${distance}
    float circle(float z) { return min(abs(1. - aim.x / z) * aim.y, z > 9e5 ? .22 : 1.); }
    void main() {
      float z = far(coord), mine = circle(z), most = size.y * .014;
      vec3 sum = texture2D(picture, coord).rgb;
      float total = 1.;
      float spin = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      for (int i = 0; i < 30; i++) {
        float k = sqrt((float(i) + .5) / 30.), a = spin * .15 + float(i) * 2.39996;
        // Slightly oval, as an anamorphic lens draws it.
        vec2 o = vec2(cos(a) * .82, sin(a) * 1.12) * k * most;
        vec2 at = coord + o / size;
        float other = far(at), blur = circle(other);
        if (other > z) blur = min(blur, mine * 1.6);
        float w = smoothstep(k - .12, k + .06, blur);
        sum += min(textureLod(picture, at, 0.).rgb, 80.) * w;
        total += w;
      }
      gl_FragColor = vec4(sum / total, 1.);
    }`);

  const reduce = pass({ source: { value: null }, limit: { value: 1e4 } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D source;
    uniform float limit;
    vec3 tap(vec2 at) { vec3 c = texture2D(source, at).rgb; return dot(c, vec3(1.)) < 1e6 ? min(c, limit) : vec3(0.); }
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1., 1.);
      gl_FragColor = vec4((tap(coord) * 4. + tap(coord + d) + tap(coord - d) + tap(coord + e) + tap(coord - e)) * .125, 1.);
    }`);
  const smear = pass({ source: { value: null }, stride: { value: 0 }, floor2: { value: 0 } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D source;
    uniform float stride, floor2;
    void main() {
      vec3 sum = vec3(0.);
      float total = 0.;
      for (int i = -8; i <= 8; i++) {
        float w = exp(-abs(float(i)) * .34) * (1. - abs(float(i)) / 9.);
        sum += max(texture2D(source, coord + vec2(float(i) * stride, 0.)).rgb - floor2, 0.) * w;
        total += w;
      }
      gl_FragColor = vec4(sum / total, 1.);
    }`);

  const uniforms = {
    picture: { value: film.texture }, blur: { value: levels.map((level) => level.texture) }, smeared: { value: streak[1].texture },
    exposure: { value: 1 }, fade: { value: 0 }, clock: { value: 0 }, hdr: { value: hdr ? 1 : 0 }, glareOf: { value: 1 },
    source: { value: new THREE.Vector3() }, // the sun on screen, and how much of it shows
    warmth: { value: 0 }, shape: { value: 1 },
  };
  const finish = pass(uniforms, /* glsl */`
    varying vec2 coord;
    uniform sampler2D picture, smeared;
    uniform sampler2D blur[6];
    uniform float exposure, fade, clock, hdr, warmth, shape, glareOf;
    uniform vec3 source;
    // Troy Sobotka's AgX, in Benjamin Wrensch's polynomial fit: bright colours
    // walk towards white instead of clipping, so fire keeps its orange.
    vec3 curve(vec3 c) {
      c = mat3(.842479062, .042328242, .042375655, .0784336, .878468636, .0784336, .079223745, .079166127, .879142974) * c;
      c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.);
      vec3 c2 = c * c, c4 = c2 * c2;
      c = 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + .4298 * c2 + .1191 * c - .00232;
      // The look: more contrast, richer colour, cool shadows under warm lights.
      c = pow(max(c, 0.), vec3(1.32, 1.3, 1.24));
      float luma = dot(c, vec3(.2126, .7152, .0722));
      c = luma + (c - luma) * 1.28;
      c = mix(c, c * vec3(.93, .99, 1.1), (1. - smoothstep(0., .5, luma)) * (.8 - .5 * warmth));
      return mat3(1.19687900512, -.0528968517, -.0529716355, -.0980208811, 1.15190312990, -.0980434501, -.0990297440, -.0989611768, 1.15107367264) * c;
    }
    void main() {
      vec2 p = coord - .5;
      vec2 fringe = p * dot(p, p) * .0035;
      vec3 light = vec3(texture2D(picture, coord + fringe).r, texture2D(picture, coord).g, texture2D(picture, coord - fringe).b);
      vec3 glare = .085 * texture2D(blur[0], coord).rgb + .075 * texture2D(blur[1], coord).rgb
        + .07 * texture2D(blur[2], coord).rgb + .06 * texture2D(blur[3], coord).rgb
        + .05 * texture2D(blur[4], coord).rgb + .045 * texture2D(blur[5], coord).rgb;
      light += (glare * glareOf + texture2D(smeared, coord).rgb * vec3(.05, .12, .3)) * hdr;
      // Reflections between the elements when the sun is in the shot.
      if (source.z > .001) {
        vec2 axis = source.xy - .5;
        for (int i = 0; i < 5; i++) {
          float k = i == 0 ? -.35 : i == 1 ? -.62 : i == 2 ? .42 : i == 3 ? -1.05 : -1.4;
          float size2 = i == 0 ? .05 : i == 1 ? .024 : i == 2 ? .018 : i == 3 ? .1 : .042;
          vec2 q = (p - axis * k) * vec2(shape, 1.);
          float r = length(q) / size2;
          float ghost = smoothstep(1., .82, r) * (.35 + .65 * smoothstep(.4, 1., r));
          vec3 tint = i == 0 ? vec3(.3, .7, 1.) : i == 1 ? vec3(1., .6, .25) : i == 2 ? vec3(.6, 1., .7) : i == 3 ? vec3(.35, .45, 1.) : vec3(1., .4, .5);
          light += tint * ghost * source.z * .035 / exposure;
        }
      }
      light *= exposure * (1.06 - dot(p, p) * 1.15);
      // Half AgX, half a per-channel film curve: the first alone turns bright
      // orange to salmon, the second alone turns it to lemon.
      vec3 film2 = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
      film2 = pow(clamp(film2, 0., 1.), vec3(1. / 2.2));
      vec3 c = clamp(mix(curve(light), film2, .5), 0., 1.) * (1. - fade);
      c = mix(c, c * c * (3. - 2. * c), .42);
      float luma = dot(c, vec3(.3, .6, .1));
      vec3 s = fract(vec3(gl_FragCoord.xyx + 97. * fract(clock * 7.3)) * .1031);
      s += dot(s, s.yzx + 33.33);
      float n = fract((s.x + s.y) * s.z) + fract((s.x + s.z) * s.y) - 1.;
      c += n * (.008 + .012 * (1. - luma));
      gl_FragColor = vec4(c, 1.);
    }`);

  const reflected = new THREE.PerspectiveCamera();
  const facing = new THREE.Vector3(), above = new THREE.Vector3(), aim = new THREE.Vector3();
  const mirrorMatrix = new THREE.Matrix4();
  // What flames, lamps and trails need to sit behind things and in the smoke.
  const over = {
    depthMap: lens.depthMap, nearFar: lens.nearFar, size: lens.size, veil: { value: volumes.textures[1] }, solid: { value: 1 },
  };
  const draw = (quad, target) => {
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
  };

  return {
    uniforms, over, mirror: { texture: mirrorTarget.texture, matrix: mirrorMatrix }, frame,
    resize(w, h) {
      const half = [Math.ceil(w / 2), Math.ceil(h / 2)];
      frame.setSize(w, h);
      film.setSize(w, h);
      focus.setSize(w, h);
      shade.setSize(...half);
      volumes.setSize(...half);
      mirrorTarget.setSize(...half);
      lens.size.value.set(w, h);
      uniforms.shape.value = w / h;
      for (const level of levels) {
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
        level.setSize(w, h);
      }
      for (const long of streak) long.setSize(levels[1].width, levels[1].height);
      // Size the depth texture now: a pass that samples it before the frame is
      // drawn would otherwise give it storage at the old size, for good.
      renderer.initRenderTarget(frame);
    },
    /** The scene upside down below the apron, for its wet concrete. */
    reflect(world, glows, view, floor) {
      view.getWorldDirection(facing);
      aim.copy(view.position).add(facing);
      reflected.copy(view, false);
      reflected.position.set(view.position.x, 2 * floor - view.position.y, view.position.z);
      above.set(0, 1, 0).applyQuaternion(view.quaternion);
      reflected.up.set(above.x, -above.y, above.z);
      reflected.lookAt(aim.x, 2 * floor - aim.y, aim.z);
      reflected.projectionMatrix.copy(view.projectionMatrix);
      reflected.projectionMatrixInverse.copy(view.projectionMatrixInverse);
      reflected.updateMatrixWorld(true);
      mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(reflected.projectionMatrix).multiply(reflected.matrixWorldInverse);
      over.solid.value = 0;
      renderer.setRenderTarget(mirrorTarget);
      renderer.clear();
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(world, reflected);
      renderer.render(glows, reflected);
      renderer.autoClear = auto;
      over.solid.value = 1;
    },
    /** `volumesScene` may be null. `pull` is { distance, strength } of the lens blur. */
    render(world, glows, volumesScene, view, pull) {
      const half = Math.tan(view.fov * Math.PI / 360);
      lens.scope.value.set(half * view.aspect, half);
      lens.nearFar.value.set(view.near, view.far);
      renderer.setRenderTarget(frame);
      renderer.clear();
      renderer.render(world, view);
      draw(occlude, shade);
      renderer.setRenderTarget(volumes);
      renderer.clear();
      if (volumesScene) renderer.render(volumesScene, camera);
      draw(join, film);
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(glows, view);
      renderer.autoClear = auto;
      let picture = film;
      if (pull.strength > 0.01) {
        defocus.material.uniforms.aim.value.set(pull.distance, pull.strength);
        draw(defocus, focus);
        picture = focus;
      }
      uniforms.picture.value = picture.texture;
      let input = picture;
      for (const level of levels) {
        reduce.material.uniforms.source.value = input.texture;
        // Clamp the sun and the engine cores once, so a few pixels of
        // enormous value can't turn the whole frame white.
        reduce.material.uniforms.limit.value = input === picture ? 46 / uniforms.exposure.value : 1e4;
        draw(reduce, level);
        input = level;
      }
      const S = smear.material.uniforms;
      S.source.value = levels[1].texture;
      S.stride.value = 0.004;
      S.floor2.value = 4.5 / uniforms.exposure.value;
      draw(smear, streak[0]);
      S.source.value = streak[0].texture;
      S.stride.value = 0.034;
      S.floor2.value = 0;
      draw(smear, streak[1]);
      draw(finish, null);
    },
    dispose() {
      plane.dispose();
      depthTexture.dispose();
      for (const quad of passes) quad.material.dispose();
      for (const target of targets) target.dispose();
    },
  };
}

// Shared by everything drawn over the film: hide behind solid things with a
// soft edge, and dim inside smoke.
export const overChunk = /* glsl */`
  uniform sampler2D depthMap, veil;
  uniform vec2 nearFar, size;
  uniform float solid;
  float sceneDepth() {
    float d = textureLod(depthMap, gl_FragCoord.xy / size, 0.).r;
    return d >= 1. || solid < .5 ? 1e7 : nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x));
  }
  float smokeAhead() { return solid < .5 ? 1. : 1. - .92 * texture2D(veil, gl_FragCoord.xy / size).a; }
  float seen(float soft) {
    float mine = 1. / gl_FragCoord.w;
    return clamp((sceneDepth() - mine) / (soft + mine * .002), 0., 1.) * smokeAhead();
  }`;
