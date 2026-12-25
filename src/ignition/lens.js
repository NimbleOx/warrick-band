import * as THREE from "three";

// The picture is drawn in linear light, where the engines are thousands of
// times brighter than the pad at night. Scatter the highlights over several
// scales (glare in the lens and the air), add a horizontal streak from the
// hottest sources, then expose, grade and add grain.
export function createLens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4 });
  const levels = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }));
  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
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
  const reduce = pass({ source: { value: null }, limit: { value: 1e4 } }, /* glsl */`
    varying vec2 coord;
    uniform sampler2D source;
    uniform float limit;
    void main() {
      vec2 d = 1.3 / vec2(textureSize(source, 0));
      vec2 e = d * vec2(-1., 1.);
      vec3 sum = min(texture2D(source, coord).rgb, limit) * 4.;
      sum += min(texture2D(source, coord + d).rgb, limit) + min(texture2D(source, coord - d).rgb, limit);
      sum += min(texture2D(source, coord + e).rgb, limit) + min(texture2D(source, coord - e).rgb, limit);
      gl_FragColor = vec4(sum * .125, 1.);
    }`);
  const uniforms = {
    picture: { value: frame.texture },
    blur: { value: levels.map((level) => level.texture) },
    exposure: { value: 1 },
    fade: { value: 0 },
    mist: { value: new THREE.Vector4() }, // the colour of the cloud we are inside, and how deep
    clock: { value: 0 },
    hdr: { value: hdr ? 1 : 0 },
  };
  const lens = pass(uniforms, /* glsl */`
    varying vec2 coord;
    uniform sampler2D picture;
    uniform sampler2D blur[6];
    uniform float exposure, fade, clock, hdr;
    uniform vec4 mist;
    void main() {
      vec2 p = coord - .5;
      // A little colour fringing towards the corners.
      vec2 fringe = p * dot(p, p) * .0045;
      vec3 light = vec3(texture2D(picture, coord + fringe).r, texture2D(picture, coord).g, texture2D(picture, coord - fringe).b);
      vec3 glare = .09 * texture2D(blur[0], coord).rgb + .08 * texture2D(blur[1], coord).rgb
        + .07 * texture2D(blur[2], coord).rgb + .055 * texture2D(blur[3], coord).rgb
        + .04 * texture2D(blur[4], coord).rgb + .03 * texture2D(blur[5], coord).rgb;
      vec3 streak = vec3(0.);
      for (int i = 1; i <= 14; i++) {
        float reach = float(i) / 14.;
        vec2 offset = vec2(.19 * reach * reach + .004, 0.);
        vec3 flare = texture2D(blur[1], coord + offset).rgb + texture2D(blur[1], coord - offset).rgb;
        streak += max(vec3(0.), flare * exposure - 2.2) * (1. - reach) * (1. - reach);
      }
      light = (light + glare * hdr) * exposure + streak * vec3(.01, .017, .034) * hdr;
      // Inside the cloud deck everything is lost in lit mist.
      light = mix(light, mist.rgb * exposure + light * .25, mist.a);
      light *= 1.08 - dot(p, p) * 1.25;
      // Filmic curve, then a slightly cool shadow and warm highlight grade.
      vec3 rgb = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
      float luma = dot(rgb, vec3(.2126, .7152, .0722));
      rgb = mix(rgb, rgb * vec3(.94, .99, 1.09), (1. - luma) * .55);
      rgb = mix(vec3(luma), rgb, 1.08);
      rgb *= 1. - fade;
      gl_FragColor = vec4(max(rgb, 0.), 1.);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy + 37. * fract(clock), vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grain - .5) * .024;
    }`);
  return {
    uniforms,
    resize(w, h) {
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
        // Clamp the sun and the engine cores once, so a few pixels of
        // enormous value can't turn the whole frame white.
        reduce.material.uniforms.limit.value = input === frame ? 60 / uniforms.exposure.value : 1e4;
        renderer.setRenderTarget(level);
        renderer.render(reduce, camera);
        input = level;
      }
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
