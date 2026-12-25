import * as THREE from "three";

// Shade in world space, pattern in rest space so that the markings bend
// with the animal. The sub’s lamps and the blue light from overhead
// rake the raised edges from different directions.
const water = /* glsl */`
  varying vec3 local, world, norm;
  uniform float clock, pulse, rise, shadow;
  uniform highp sampler3D grain;
  vec4 noiseAt(vec3 p) {
    return texture(grain, p / 64.);
  }
  vec3 attenuate(vec3 light) {
    float d = length(cameraPosition - world);
    float high = smoothstep(-15., 8., world.y);
    vec3 fog = vec3(.002, .028, .065) * (.65 + high);
    float clear = exp(-.042 * max(0., d - 20.) - 1.27 * shadow);
    return mix(fog, light, clear);
  }
`;

export function skin(uniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: /* glsl */`
      attribute vec3 paint;
      varying vec3 pigment, local, world, norm;
      uniform float clock, pulse, rise, shadow;
      void main() {
        vec3 p = position;
        float swim = sin(clock * .68 - p.x * .23);
        p.z += 4.8 * smoothstep(9., 34., p.x) * swim;
        if (paint.b < 0.) {
          // Draw the lids across the curved surface of the eye.
          float lid = -paint.b * (.31 + .67 * shadow - .25 * rise);
          p.y *= 1. - lid;
          vec2 offset = p.xy / vec2(1., .92);
          float cornea = .68 * sqrt(max(.0, .96 * .96 - dot(offset, offset)));
          p.z = max(p.z, cornea + .018);
        } else {
          p.y += paint.b * (.79 * swim + .22 * cos(p.z + clock * 1.25));
          p.z += paint.b * .5 * sin(clock * 1.47 - p.y);
        }
        if (p.y < 0.) p.y += p.y * .052 * pulse;
        local = position;
        pigment = paint;
        world = (modelMatrix * vec4(p, 1.)).xyz;
        norm = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: water + /* glsl */`
      uniform vec3 lamp;
      varying vec3 pigment;
      void main() {
        vec3 V = normalize(cameraPosition - world);
        vec3 N = normalize(norm) * (gl_FrontFacing ? 1. : -1.);
        vec3 st = local;
        vec4 stone = noiseAt(st * 1.65);
        vec3 uv = st + .23 * stone.gba;
        vec4 marbling = noiseAt(uv * vec3(4.6, 8., 6.));
        vec4 pores = noiseAt(uv * 34.);
        float scale = stone.r * .38 + marbling.g * .45 + .25 * pores.g;
        N = normalize(N + (marbling.xyz - .5) * .23 + (pores.zyx - .5) * .43);
        float fresnel = pow(1. - clamp(dot(V, N), 0., 1.), 3.);
        vec3 L = normalize(vec3(-.53, .79, -.4));
        float edge = max(0., dot(N, L));
        float high = smoothstep(-3., 5., local.y);
        float fleck = 1. + 1.35 * smoothstep(.56, .84, scale);
        float shade = pigment.g * (.25 + .95 * scale);
        vec3 skin = mix(vec3(.034, .072, .13), vec3(.013, .042, .054), high);
        vec3 col = skin * (.09 + edge * .68 + .11 * high) * fleck;
        col += vec3(.022, .53, .63) * (pow(edge, 5.) * .44 + pow(edge, 1.6) * fresnel);
        col += vec3(.17, .54, .62) * pow(max(0., dot(N, normalize(V + L))), 40.);
        col += vec3(.006, .025, .068) * fresnel;
        vec3 ray = world - lamp;
        float cone = smoothstep(.78, .98, dot(normalize(ray), normalize(vec3(1., -.55, -.42))));
        col += cone * vec3(.22, .52, .53) * max(0., dot(N, -normalize(ray))) * exp(-.14 * length(ray));
        col *= shade * (1.04 + .19 * rise);

        // A lateral line of living photophores, with smaller flecks above it.
        float band = local.y - .46 * sin(.85 * local.x) - 2.1;
        float lane = exp(-band * band * .64);
        float cells = smoothstep(.62, .78, marbling.r) * smoothstep(.44, .82, stone.b);
        float stars = smoothstep(.69, .89, pores.b);
        float light = pigment.r + (.83 * cells + .58 * stars) * (lane + .19 * high);
        float wave = .5 + .5 * cos(clock * 2.1 - local.x * .82 - local.y * .28);
        vec3 glow = mix(vec3(.008, .41, .98), vec3(.01, 1., .72), wave);
        col += glow * light * (1.55 + 1.35 * rise) * (.27 + wave + pulse * .83);
        gl_FragColor = vec4(attenuate(col), 1.);
      }`,
  });
}

export function iris(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec3 local, world, norm;
      void main() {
        local = position;
        world = (modelMatrix * vec4(position, 1.)).xyz;
        norm = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: water + /* glsl */`
      void main() {
        vec2 p = local.xy + vec2(.12, -.06);
        float r = length(p);
        float a = atan(p.y, p.x);
        float fibers = noiseAt(vec3(a * 40.74, r * 3., 0.)).r;
        vec3 amber = mix(vec3(1., .108, .014), vec3(1., .76, .11), fibers * fibers);
        vec3 col = amber * (.5 + 2.9 * fibers + .4 * sin(80. * r)) * (1. - smoothstep(.42, .62, r));
        col += amber * 1.8 * exp(-68. * abs(r - .52));
        float pupil = length(p * vec2(1.41 + .42 * pulse, .82));
        col *= smoothstep(.266, .294, pupil);
        col *= (.72 - .12 * rise + .14 * pulse);
        vec3 V = normalize(cameraPosition - world);
        vec3 R = reflect(-V, normalize(norm));
        col += vec3(.1, .28, .36) * pow(max(R.y, 0.), 15.);
        col += vec3(3.) * (1. - smoothstep(.029, .069, length(p + vec2(.18, -.14))));
        gl_FragColor = vec4(attenuate(col), 1.);
      }`,
  });
}
