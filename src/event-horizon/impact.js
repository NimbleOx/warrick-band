import * as THREE from "three";

// Cut a rough sphere into solid wedges. Neighbouring pieces sample the same
// surface and share an edge until the hit, including the fine ridges.
function fracturedRock() {
  const shell = new THREE.IcosahedronGeometry(1, 0);
  const vertices = [], pivots = [], core = [];
  const origin = new THREE.Vector3();
  const { sin, cos } = Math;
  function surface(point) {
    const p = point.clone().normalize();
    const { x, y, z } = p;
    const size = .9 + .12 * sin(4*x + 2*y) * cos(5*z) + .09 * cos(8*y - 3*z)
      + .053 * sin(17*z + 10*x) + .04 * sin(67*x - 59*y + 83*z);
    return p.set(x * 1.2, y * .84, z).multiplyScalar(size);
  }
  const corners = shell.getAttribute("position");
  for (let i = 0; i < corners.count; i += 3) {
    const [a,b,c] = [0,1,2].map(j => new THREE.Vector3().fromBufferAttribute(corners, i + j));
    const pivot = a.clone().add(b).add(c).multiplyScalar(.25);
    function triangle(p, q, r, inside) {
      for (const v of [p, q, r]) {
        vertices.push(v.x, v.y, v.z);
        pivots.push(pivot.x, pivot.y, pivot.z);
        core.push(inside);
      }
    }
    function split(p, q, r, depth) {
      if (!depth) return triangle(surface(p), surface(q), surface(r), 0);
      const pq = p.clone().lerp(q,.5), qr = q.clone().lerp(r,.5), rp = r.clone().lerp(p,.5);
      split(p, pq, rp, depth - 1);
      split(q, qr, pq, depth - 1);
      split(r, rp, qr, depth - 1);
      split(pq, qr, rp, depth - 1);
    }
    split(a, b, c, 3);
    for (const [p,q] of [[a,b],[b,c],[c,a]]) {
      let prev = surface(p);
      for (let k = 1; k <= 8; k++) {
        const next = surface(p.clone().lerp(q, k / 8));
        triangle(next, prev, origin, 1);
        prev = next;
      }
    }
  }
  shell.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("pivot", new THREE.Float32BufferAttribute(pivots, 3));
  g.setAttribute("inside", new THREE.Float32BufferAttribute(core, 1));
  g.computeVertexNormals();
  return g;
}

export function asteroid(uniforms) {
  const mesh = new THREE.Mesh(fracturedRock(), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      attribute vec3 pivot;
      attribute float inside;
      uniform float age, seed;
      varying vec3 normalEye, eye, local;
      varying float hot;
      void main() {
        float t = max(0., age);
        float f = fract(sin(dot(pivot, vec3(12.,43.,65.)) + seed) * 891.7);
        vec3 axis = normalize(pivot.zxy + vec3(.38,-.23,f));
        float a = (f - .46) * t * 17.;
        float s = sin(a), c = cos(a);
        mat3 spin = mat3(c) + (1.-c)*outerProduct(axis,axis) + s *
          mat3(0.,axis.z,-axis.y, -axis.z,0.,axis.x, axis.y,-axis.x,0.);
        float remain = 1.-smoothstep(.0,.42+.55*f,t);
        vec3 p = pivot * (1. + t * (3.5 + 8.5*f)) + spin * (position-pivot) * remain;
        vec4 v = modelViewMatrix * vec4(p,1.);
        local = position;
        normalEye = normalMatrix * spin * normal;
        eye = -v.xyz;
        hot = inside;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 normalEye, eye, local;
      varying float hot;
      uniform vec3 sun, tint;
      uniform float age, power;
      float grit(vec3 p) {
        p = fract(floor(p)*.1031);
        p += dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main() {
        vec3 n = normalize(normalEye), view = normalize(eye);
        float rim = pow(max(0.,1.-dot(n,view)),2.);
        vec3 light = normalize(vec3(sun.xy,.0)+vec3(-.45,.4,-.32));
        float key = max(0.,dot(light,n));
        float dust = .42 + .54*grit(local*20.) + .62*grit(local*56.);
        vec3 rock = vec3(.014,.022,.04) * (.32+max(0.,n.y-.64*n.x));
        rock += vec3(1.,.48,.21) * key * (.35*key + rim);
        rock += vec3(.055,.12,.21) * max(0.,dot(n,vec3(.48,-.78,.25))) * (.3+rim);
        float hit = step(0.,age) * exp(-max(age,0.)*8.)*power;
        // The fresh cut glows deepest towards the centre. The outer crust
        // stays dark, catching the beam along the lips of the fracture.
        float melt = max(0.,1.-length(local)*1.24 + .15 * grit(local*16.));
        vec3 molten = vec3(1.,.085,.008) + melt * vec3(.3,.31,.1);
        rock += hit * (molten * hot * (8.*melt*melt + .06) + tint * (.025+.48*rim));
        gl_FragColor = vec4(rock * dust,1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

// A depth-tested ribbon, two diffraction flares and the ejecta share a
// single instanced draw. Expand in projection space for a fine, consistent
// beam even as the camera pulls back from the instrument that's firing.
export function laser(uniforms) {
  const ribbons = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2));
  ribbons.instanceCount = 148;
  const mesh = new THREE.Mesh(ribbons, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform vec3 from, hit, tint;
      uniform float age, seed, power, beam;
      varying vec2 p;
      varying vec3 glow;
      flat varying int kind;
      void main() {
        p = position.xy;
        vec4 start = projectionMatrix * viewMatrix * vec4(from,1.);
        vec4 end = projectionMatrix * viewMatrix * vec4(hit,1.);
        vec2 scale = 2. * vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.);
        kind = min(gl_InstanceID,3);
        vec4 clip = end;
        vec2 offset;
        if (kind == 0) {
          vec2 d = (end.xy/end.w - start.xy/start.w)/scale;
          vec2 along = d / max(length(d),.0001);
          clip = mix(start,end,uv.x);
          offset = vec2(-along.y,along.x) * p.y * .021;
          glow = pow(tint,vec3(1.55)) * beam;
        } else if (kind == 1) {
          clip = start;
          offset = p * .064;
          glow = tint * beam;
        } else if (kind == 2) {
          offset = p * .16;
          glow = mix(tint,vec3(1.,.38,.04),.58) * step(0.,age) * power * exp(-max(0.,age)*9.);
        } else {
          float i = float(gl_InstanceID);
          vec3 r = fract(sin(i*vec3(11.1,3.9,7.3)+seed)*519.17);
          float a = i * 2.4 + r.z * 3. + seed;
          vec2 dir = vec2(cos(a),sin(a));
          float t = max(age,0.);
          float speed = .12 + r.x * r.x * 1.13;
          float tail = .0018 + speed * r.y * (.032-.021*smoothstep(.0,.26,t));
          offset = dir * (.006 + speed*t + p.x*tail)
                   + vec2(-dir.y,dir.x) * p.y * (.00065+.0019*r.z);
          glow = mix(vec3(1.,.24,.026),tint,smoothstep(.35,.76,r.y))
            * power * step(0.,age) * (1.-smoothstep(.0,.18+.56*r.y,t));
        }
        clip.xy += scale * offset * clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 p;
      varying vec3 glow;
      flat varying int kind;
      void main() {
        float d = dot(p,p);
        vec3 light;
        if (kind == 0) {
          float r = abs(p.y);
          float core = 1.-smoothstep(.018,.062+.44*fwidth(p.y),r);
          light = glow * (exp(-r*5.) * .95 + 2.75*exp(-r*r*68.) + core*5.);
          light += vec3(length(glow) * core * 1.76);
        } else if (kind == 3) {
          light = glow * 5. * exp(-p.y*p.y*6.) * (1.-p.x*p.x) * (.7+.57*p.x);
        } else {
          float flare = exp(-abs(p.y)*66.-abs(p.x)*4.8);
          light = glow * (3.6*flare + .72*exp(-d*12.) + 12.*exp(-d*105.));
          light += vec3(length(glow)*5.*exp(-d*420.));
        }
        gl_FragColor = vec4(light,1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
