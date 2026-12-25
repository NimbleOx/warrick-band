import * as THREE from "three";

// Trace each impact parameter once. A light ray and the origin span a plane.
// In that plane u = Schwarzschild radius / distance obeys u'' = 1.5u² - u
// as a function of azimuth. The observer starts at infinity. One column
// stores the entire orbit, including rays that fall through the horizon.
function orbits() {
  const width = 2048, height = 384;
  const data = new Uint16Array(width * height * 2);
  const half = THREE.DataUtils.toHalfFloat;
  const h = 3 * Math.PI / (height - 1);
  const critical = 1.5 * Math.sqrt(3);
  for (let x = 0; x < width; x++) {
    const q = (x + 0.5) / width;
    const impact = critical * q / (1 - q);
    let u = 0, velocity = 1 / impact, bend = 0;
    for (let y = 0; y < height; y++) {
      const i = 2 * (x + y * width);
      data[i] = half(Math.min(1, u));
      if (u >= 1 || bend) continue;
      // Leapfrog, with interpolation through the last step back to infinity.
      velocity += h * 0.5 * (1.5 * u - 1) * u;
      u += h * velocity;
      velocity += h * 0.5 * (1.5 * u - 1) * u;
      if (u < 0) {
        bend = h * (y + 1) - u / velocity - Math.PI;
        u = 0;
      }
    }
    data[x * 2 + 1] = half(bend);
  }
  const map = new THREE.DataTexture(data, width, height, THREE.RGFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// A tile of independent noise channels. Fractional samples are filtered on
// the GPU, including the fine fibres in the foreshortened part of the disk.
function turbulence() {
  const data = new Uint8Array(256 * 256 * 4);
  let seed = 353;
  for (let i = 0; i < data.length; i++) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const map = new THREE.DataTexture(data, 256, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

export const screenVertex = /* glsl */`
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy, 1., 1.);
  }`;

export function createSpace() {
  const uniforms = {
    paths: { value: orbits() }, turbulence: { value: turbulence() },
    centre: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() },
    roll: { value: 0 }, tilt: { value: 0 }, radius: { value: 0 },
    time: { value: 0 }, heat: { value: 0 }, chord: { value: 0 }, orbit: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms, vertexShader: screenVertex,
    fragmentShader: /* glsl */`
      varying vec2 coord;
      uniform sampler2D paths, turbulence;
      uniform vec2 size, centre;
      uniform float roll, tilt, radius, time, heat, chord, orbit;
      const float PI = 3.14159265;

      mat2 turn(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, s, -s, c);
      }
      vec4 noiseAt(vec2 p) {
        return texture2D(turbulence, (p + 0.5) / 256.);
      }

      // Star footprints grow along the Einstein arcs. Limit the contribution
      // when many stars fall inside one pixel near the critical curve.
      vec3 field(vec2 p, float seed) {
        vec2 cell = floor(p);
        vec4 rnd = textureLod(turbulence, (cell + seed + 0.5) / 256., 0.);
        vec2 d = fract(p) - 0.16 - 0.68 * rnd.xy;
        float footprint = max(0.002, length(fwidth(p)) * 0.44);
        float mag = pow(rnd.w, 10.);
        float width = 0.009 + 0.019 * mag;
        float r2 = dot(d, d) / (width * width + footprint * footprint);
        float light = (exp(-r2) + 0.034 * mag * exp(-0.063 * r2))
                    * width * width / (width * width + footprint * footprint);
        vec3 tint = mix(vec3(0.43,0.72,1.), vec3(1.,0.72,0.45), smoothstep(.42,.96,rnd.z));
        return tint * light * (0.65 * rnd.w + 5.5 * mag);
      }

      float clouds(vec2 p) {
        float f = 0.;
        mat2 m = mat2(1.62, 1.23, -1.23, 1.62);
        float a = 0.52;
        for (int i = 0; i < 7; i++) {
          f += a * (noiseAt(p).r - 0.5);
          p = m * p + 25.7;
          a *= 0.57;
        }
        return f;
      }

      vec3 galaxy(vec3 dir) {
        vec2 p = vec2(atan(dir.x, -dir.z), asin(clamp(dir.y, -1., 1.)));
        p.x += orbit;
        vec2 lane = turn(0.55) * p;
        float warp = clouds(lane * 4. + 42.);
        float dust = clouds(lane * vec2(8.,16.) + warp * 2.);
        float fog = clouds(lane * 13. + dust * 1.3 + 19.);
        float band = exp(-2.8 * abs(lane.y + .4 + 0.65 * warp));
        float gas = (0.28 + 1.32 * band) * pow(max(0., 0.46 + dust + 0.4 * warp), 2.);
        vec3 sky = vec3(.0019,.0036,.008) + mix(vec3(.022,.061,.111), vec3(.125,.064,.077),
          smoothstep(.05,.42,warp)) * gas * (1. + 2. * fog);
        vec3 stars = field(p * 19., 17.) + .85 * field(p * 43., 122.) + .55 * field(p * 91., 3.);
        return sky + stars * (0.32 + 1.9 * gas) * (0.86 + 0.42 * chord);
      }

      // Evaluate the emitted light at an intersection with the disk. Differential
      // rotation winds the clouds into filaments. Cartesian sampling avoids an
      // azimuth seam, and lets the gas shear past the long luminous streamers.
      vec4 accretion(float q, vec2 radial, float phi, float order) {
        float invR = texture2D(paths, vec2(q, (0.5 + phi * (383. / (3. * PI))) / 384.)).r;
        if (invR < .055 || invR > .48) return vec4(0.);
        float r = 1. / invR;
        vec2 xz = vec2(radial.x * sin(phi), cos(phi));
        vec2 unit = normalize(xz);
        float speed = pow(3. / r, 1.5);
        vec2 local = turn(-time * .098 - 2.5 * speed - .36 * sin(.23 * time + speed * 4.)) * unit;
        float drift = clouds(local * 5. + r * 2.);
        float distance = r + drift * .059 * r;
        float rings = log(distance);
        vec2 p = vec2(rings * 20., local.y * 3.) + local.x;
        vec2 fine = vec2(rings * 93., local.x * 8. - 2. * rings) + local.y;
        float n = noiseAt(p).r * .55 + noiseAt(p * 2.1).g * .34
                + noiseAt(fine).b * .48 + noiseAt(fine * vec2(2.7,1.6)).a * .38
                + noiseAt(fine * 5.9).r * .24 + noiseAt(fine * 13.).b * .16;
        float cloud = noiseAt(local * (r * 1.45) + drift).g - 0.5;
        float filaments = exp(5.8 * (n - 1.1) + cloud * 2.8 + 2.2 * drift);
        float edge = smoothstep(2.26, 2.68, distance) * (1. - smoothstep(10., 18., distance));
        float beam = 1. - 0.39 * radial.x * sqrt(3. / r);
        float flux = edge * (0.055 + filaments) * pow(2.9 / r, 3.62) * beam * beam;
        float temp = clamp((4.5 / r - .45) * (.58 + .32 * beam) + .45 * (n - 1.), 0., 1.5);
        vec3 plasma = mix(vec3(1.,.125,.056), vec3(1.,.39,.17), smoothstep(.2,1.,temp));
        plasma = mix(plasma, vec3(1.,.84,.61), smoothstep(.93,1.55,temp));
        float brightness = (.43 + heat * .34) / (1. + order * 3.6);
        float alpha = edge * min(1., 1.55 * filaments) * (1. - smoothstep(5., 15., r));
        // The bright inner annulus remains continuous through the approaching limb.
        float ring = distance - 2.77;
        flux += 1.86 * exp(-49. * ring * ring) * beam;
        plasma += vec3(0., .15, .23) * smoothstep(.95,1.54,temp);
        return vec4(plasma * min(11., flux * brightness), alpha);
      }

      void main() {
        vec2 pixel = turn(-roll) * ((coord - centre) * size / size.y);
        float b = max(0.00001, length(pixel) / radius);
        vec2 radial = pixel / (b * radius);
        float q = b / (1. + b);
        float bend = texture2D(paths, vec2(q, .5 / 384.)).g;
        float theta = atan(length(pixel) * 1.45) - bend * .63;
        vec3 sky = galaxy(vec3(sin(theta) * radial, -cos(theta)));
        float aa = 1. / (size.y * radius);
        vec3 color = mix(vec3(.00032,.00045,.00082), sky, smoothstep(1., 1. + aa, b));

        // All crossings lie half an orbit apart. Back-to-front compositing lets
        // the foreground gas obscure both the shadow and the inverted far side.
        float phi = atan(tilt, -radial.y);
        for (int i = 2; i >= 0; i--) {
          vec4 disk = accretion(q, radial, phi + float(i) * PI, float(i));
          color = color * (1. - disk.a) + disk.rgb;
        }
        float rim = abs(b - 1.);
        float shine = .8 - .37 * radial.x;
        color += shine * vec3(1., .49, .18) * (.075 * exp(-rim * 40.) +
                 .7 * exp(-rim * 2. / (.002 + aa)));
        // Alpha distinguishes the distant sky for the close focus pass.
        gl_FragColor = vec4(color, 0.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

// Lit grains close to the spacecraft give the camera a nearby depth cue.
// The volume is in the ship's frame, so the relative velocity is along +Z.
// Project a short exposure of each trajectory to get its individual streak.
export function createDust({ time, size, heat }) {
  const positions = [];
  let seed = 9;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 1300; i++) {
    const a = random() * 2 * Math.PI, r = 5 + 50 * Math.sqrt(random());
    positions.push(r * Math.cos(a), r * Math.sin(a), random() * 120);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { time, size, heat }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform float time, heat;
      uniform vec2 size;
      varying vec3 tint;
      varying vec2 axis;
      varying float stretch;
      void main() {
        float seed = fract(position.z * .87);
        vec3 p = vec3(position.xy, mod(position.z + time * 9.,120.) - 60.);
        vec4 eye = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * eye;
        vec4 next = projectionMatrix * (eye + .076 * modelViewMatrix[2]);
        vec2 travel = (next.xy / next.w - gl_Position.xy / gl_Position.w) * size;
        axis = normalize(travel + vec2(.0001));
        stretch = 1. + min(6., length(travel) * .47);
        float fade = smoothstep(3.,16.,-eye.z) * (1. - smoothstep(50.,140.,-eye.z))
                    * (1. - smoothstep(44.,60.,abs(p.z)));
        gl_PointSize = stretch * clamp(size.y * .17 / max(1.,-eye.z), 1.9, 6.);
        tint = mix(vec3(.34,.59,1.), vec3(1.,.38,.091), smoothstep(.22,.32,seed));
        tint *= fade * (.055 + .68 * pow(seed,3.)) * (.67 + heat*.46);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 tint;
      varying vec2 axis;
      varying float stretch;
      void main() {
        vec2 p = (gl_PointCoord - .5) * vec2(1.,-1.);
        vec2 q = vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x))*stretch);
        gl_FragColor = vec4(tint * exp(-dot(q,q)*26.),1.);
      }`,
  }));
  dust.frustumCulled = false;
  return dust;
}
