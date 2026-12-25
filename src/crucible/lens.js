import * as THREE from "three";

const screen = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// The picture is drawn in linear light with room above white. Glare from the
// metal spreads over several scales, the air above it shimmers, and only then
// is the result squeezed onto the screen.
export function createLens(renderer, light) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(2, 2, { type, depthBuffer: false }));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);
  function pass(uniforms, fragmentShader) {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, vertexShader: screen, uniforms, fragmentShader,
    }));
    quad.frustumCulled = false;
    return quad;
  }
  const reduce = pass({ source: { value: null }, first: { value: 0 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float first;
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1., 1.);
      vec3 sum = texture2D(source, st).rgb * 4.;
      sum += texture2D(source, st + d).rgb + texture2D(source, st - d).rgb;
      sum += texture2D(source, st + e).rgb + texture2D(source, st - e).rgb;
      sum *= .125;
      // Only what is brighter than paper white flares. Clamp stray sparks so
      // one hot pixel cannot flicker the whole frame.
      if (first > .5) sum = min(sum, vec3(24.)) * smoothstep(.35, 1.6, max(sum.r, max(sum.g, sum.b)));
      gl_FragColor = vec4(sum, 1.);
    }`);
  const finish = pass({
    picture: { value: frame.texture }, blur: { value: levels.map((level) => level.texture) },
    field: light.field, clock: light.clock, shimmer: { value: 1 }, exposure: { value: 1 },
  }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture;
    uniform sampler2D blur[6];
    uniform highp sampler3D field;
    uniform float clock, shimmer, exposure;
    void main() {
      // Air rising off the metal bends the light. The glow below a pixel
      // says how hot the air in front of it is.
      float hot = dot(texture2D(blur[2], st - vec2(0., .07)).rgb + texture2D(blur[3], st - vec2(0., .13)).rgb, vec3(.3));
      vec3 wave = texture(field, vec3(st * vec2(5., 3.2) + vec2(0., -clock * .22), clock * .09)).rgb - .5;
      vec2 at = st + wave.xy * vec2(.0042, .0026) * shimmer * smoothstep(.08, 1.1, hot);
      vec3 light = texture2D(picture, at).rgb;
      light += .13 * texture2D(blur[0], at).rgb + .12 * texture2D(blur[1], at).rgb
             + .11 * texture2D(blur[2], at).rgb + .1 * texture2D(blur[3], at).rgb
             + .085 * texture2D(blur[4], at).rgb + .075 * texture2D(blur[5], at).rgb;
      // A faint warm streak across the hottest sources, as from an old lens.
      vec3 streak = vec3(0.);
      for (int i = 1; i <= 8; i++) {
        vec2 offset = vec2(.011 * float(i), 0.);
        vec3 flare = texture2D(blur[2], at + offset).rgb + texture2D(blur[2], at - offset).rgb;
        streak += max(vec3(0.), flare - 1.2) * (1. - float(i) / 9.);
      }
      light += streak * vec3(.02, .011, .005);
      vec2 p = st - .5;
      light *= exposure * (1.06 - dot(p, p) * 1.25);
      // Lift the shadows a touch towards blue so black rock keeps its shape.
      light += vec3(.0016, .0022, .0034);
      vec3 rgb = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
      gl_FragColor = vec4(rgb, 1.);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grain - .5) * .02;
    }`);
  let width = 0, height = 0;
  return {
    uniforms: finish.material.uniforms,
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
      finish.material.dispose();
      reduce.material.dispose();
      frame.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
