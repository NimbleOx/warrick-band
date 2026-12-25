import * as THREE from "three";

// The camera's glass. Highlights scatter over several scales (a headlamp in
// mist flares much wider than a window), the brightest throw a thin
// horizontal streak, and the picture is graded for night before it is
// compressed for the screen.
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }));
  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.Camera();
  const vertexShader = /* glsl */`
    varying vec2 coord;
    void main() {
      coord = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }`;
  function pass(uniforms, fragmentShader) {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, vertexShader, uniforms, fragmentShader }));
    quad.frustumCulled = false;
    return quad;
  }
  const reduce = pass({ source: { value: null }, knee: { value: 0 } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D source;
    uniform float knee;
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1., 1.);
      vec3 sum = texture2D(source, coord).rgb * 4.;
      sum += texture2D(source, coord + d).rgb + texture2D(source, coord - d).rgb;
      sum += texture2D(source, coord + e).rgb + texture2D(source, coord - e).rgb;
      sum *= .125;
      // Only real lights bloom on the first step down.
      float bright = max(sum.r, max(sum.g, sum.b));
      sum *= mix(1., smoothstep(.0, 1.4, bright), knee);
      gl_FragColor = vec4(min(sum, vec3(60.)), 1.);
    }`);
  const lens = pass({
    picture: { value: frame.texture }, blur: { value: levels.map((level) => level.texture) },
    exposure: { value: 1.12 }, warmth: { value: 0 },
  }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D picture;
    uniform sampler2D blur[6];
    uniform float exposure, warmth;
    void main() {
      vec2 p = coord - .5;
      vec3 light = texture2D(picture, coord).rgb;
      light += .2 * texture2D(blur[0], coord).rgb + .2 * texture2D(blur[1], coord).rgb
        + .18 * texture2D(blur[2], coord).rgb + .16 * texture2D(blur[3], coord).rgb
        + .13 * texture2D(blur[4], coord).rgb + .12 * texture2D(blur[5], coord).rgb;
      vec3 streak = vec3(0.);
      for (int i = 1; i <= 10; i++) {
        vec2 offset = vec2(.011 * float(i), 0.);
        vec3 flare = texture2D(blur[2], coord + offset).rgb + texture2D(blur[2], coord - offset).rgb;
        streak += max(vec3(0.), flare - .9) * (1. - float(i) / 11.);
      }
      light += streak * vec3(.007, .01, .017);
      light *= exposure * (1.06 - dot(p, p) * 1.25);
      // Cool shadows, warm lights.
      float luma = dot(light, vec3(.2126, .7152, .0722));
      light = mix(light, light * vec3(.86, .97, 1.16), .55 * (1. - smoothstep(0., .28, luma)) * (1. - warmth));
      vec3 rgb = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
      gl_FragColor = vec4(rgb, 1.);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grain - .5) * .02;
    }`);
  let width = 0, height = 0;
  return {
    uniforms: lens.material.uniforms,
    resize(w, h) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      frame.setSize(w, h);
      for (const level of levels) {
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
        level.setSize(w, h);
      }
    },
    render(scene, view) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, view);
      let input = frame;
      levels.forEach((level, i) => {
        reduce.material.uniforms.source.value = input.texture;
        reduce.material.uniforms.knee.value = i ? 0 : 1;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      });
      renderer.setRenderTarget(null);
      renderer.render(lens, camera);
    },
    dispose() {
      plane.dispose();
      lens.material.dispose();
      reduce.material.dispose();
      frame.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
