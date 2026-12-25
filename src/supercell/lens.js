import * as THREE from "three";

const screen = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Lightning, lamps and the low sun bleed across several scales of glare
// before the picture is graded for dusk and compressed for the display.
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.Camera();
  function pass(uniforms, fragmentShader) {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, vertexShader: screen, uniforms, fragmentShader,
    }));
    quad.frustumCulled = false;
    return quad;
  }
  const reduce = pass({ source: { value: null }, knee: { value: 0 } }, /* glsl */`
    varying vec2 st;
    uniform sampler2D source;
    uniform float knee;
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1., 1.);
      vec3 sum = texture2D(source, st).rgb * 4.;
      sum += texture2D(source, st + d).rgb + texture2D(source, st - d).rgb;
      sum += texture2D(source, st + e).rgb + texture2D(source, st - e).rgb;
      sum *= .125;
      // Only the first reduction thresholds: soft clouds stay out of the glare.
      float peak = max(sum.r, max(sum.g, sum.b));
      sum *= mix(1., smoothstep(.55, 2.2, peak), knee);
      gl_FragColor = vec4(min(sum, vec3(60.)), 1.);
    }`);
  const grade = pass({
    picture: { value: frame.texture },
    blur: { value: levels.map((level) => level.texture) },
  }, /* glsl */`
    varying vec2 st;
    uniform sampler2D picture;
    uniform sampler2D blur[6];
    void main() {
      vec2 p = st - .5;
      vec3 c = texture2D(picture, st).rgb;
      c += .2 * texture2D(blur[0], st).rgb + .2 * texture2D(blur[1], st).rgb + .17 * texture2D(blur[2], st).rgb
         + .14 * texture2D(blur[3], st).rgb + .11 * texture2D(blur[4], st).rgb + .09 * texture2D(blur[5], st).rgb;
      c *= 1.06 - dot(p, p) * 1.15;
      // Bruise the shadows towards violet and warm the highlights.
      float luma = dot(c, vec3(.2126, .7152, .0722));
      c = mix(c, c * vec3(.9, .86, 1.2) + vec3(.004, .0, .011), 1. - smoothstep(.0, .5, luma));
      c *= vec3(1.04, 1., .95) * 1.08;
      c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
      c = clamp(c, 0., 1.);
      c = mix(c, c * c * (3. - 2. * c), .3);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grain - .5) * .02;
    }`);
  return {
    frame,
    resize(w, h) {
      frame.setSize(w, h);
      for (const level of levels) {
        w = Math.ceil(w / 2);
        h = Math.ceil(h / 2);
        level.setSize(w, h);
      }
    },
    /** Call after the scene has been drawn into `frame`. */
    render() {
      let input = frame;
      levels.forEach((level, i) => {
        reduce.material.uniforms.source.value = input.texture;
        reduce.material.uniforms.knee.value = i ? 0 : 1;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      });
      renderer.setRenderTarget(null);
      renderer.render(grade, camera);
    },
    dispose() {
      plane.dispose();
      grade.material.dispose();
      reduce.material.dispose();
      frame.dispose();
      for (const level of levels) level.dispose();
    },
  };
}
