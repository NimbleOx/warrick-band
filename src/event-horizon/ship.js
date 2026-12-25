import * as THREE from "three";

// The survey ship. Nose points down -Z. Assemble the pressure hull, flight
// surfaces, engine housings and exposed machinery into one flat-shaded mesh.
const iron = 0, slate = 1, enamel = 2, copper = 3, glass = 4, orange = 5;
const lamp = 6, port = 7, starboard = 8, ion = 9;

function airframe(model) {
  const xyz = [], finish = [];
  function triangle(m, a, b, c) {
    xyz.push(...a, ...b, ...c);
    finish.push(m, m, m);
  }
  function quad(m, a, b, c, d) {
    triangle(m, a, b, c);
    triangle(m, a, c, d);
  }
  // Join successive sections, closing both ends.
  function skin(m, sections) {
    const count = sections[0].length;
    for (let j = 1; j < sections.length; j++) {
      const a = sections[j - 1], b = sections[j];
      for (let i = 0; i < count; i++) {
        const k = (i + 1) % count;
        quad(m, a[i], a[k], b[k], b[i]);
      }
    }
    const a = sections[0], b = sections.at(-1);
    for (let i = 2; i < count; i++) {
      triangle(m, a[0], a[i], a[i - 1]);
      triangle(m, b[0], b[i - 1], b[i]);
    }
  }
  // Octagonal frames: z, centre height, half-width, half-height, lateral offset.
  function hull(m, x, ...frames) {
    skin(m, frames.map(([z, y, w, h, dx = 0]) =>
      [[-.62,-1],[.62,-1],[1,-.35],[1,.32],[.62,1],[-.62,1],[-1,.32],[-1,-.35]]
        .map(([u, v]) => [x + dx + w * u, y + v * h, z])));
  }
  function rail(m, x, y, z, w, h, length) {
    hull(m, x, [z - length / 2, y, w / 2, h / 2], [z + length / 2, y, w / 2, h / 2]);
  }
  function round(m, x, y, z, r, end, next = r, sides = 20) {
    skin(m, [[z,r], [end,next]].map(([at, radius]) => Array.from({ length: sides }, (_, i) => {
      const angle = (i + .5) * 2 * Math.PI / sides;
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), at];
    })));
  }
  // Swept foil, with a thin leading edge and a ridge aft of it.
  function foil(m, side, ...ribs) {
    skin(m, ribs.map(([x, y, nose, tail, h]) => {
      const ridge = .74 * nose + .26 * tail;
      return [[nose,0],[ridge,h],[tail,h*.36],[tail,-h*.36],[ridge,-h]]
        .map(([z, t]) => [x * side, y + t, z]);
    }));
  }

  const tools = { hull, foil, rail, round };
  const jets = model === "flagship" ? flagship(tools) : escort(model, tools);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute("finish", new THREE.Float32BufferAttribute(finish,1));
  geometry.computeVertexNormals();
  return { geometry, jets };
}

function flagship({ hull, foil, rail, round }) {
  // Deep keel, raised ceramic shield, cockpit blister and dorsal spine.
  hull(iron, 0, [-6.1,.02,.16,.09],[-3.5,.03,.68,.42],[-.3,0,1.22,.68],[2.64,-.05,1.16,.54],[3.3,0,.69,.38]);
  hull(enamel, 0, [-6.24,.04,.12,.09],[-5.54,.09,.34,.2],[-3.78,.16,.64,.31],[-2.42,.18,.75,.35]);
  hull(slate, 0, [-4.86,.32,.19,.08],[-3.15,.51,.55,.38],[-1.36,.54,.68,.44],[-.9,.55,.64,.32]);
  hull(glass, 0, [-4.68,.36,.20,.1],[-3.1,.56,.53,.41],[-2.33,.61,.59,.46],[-1.49,.61,.65,.41]);
  for (const [z,y,w,h] of [[-3.15,.56,.557,.43],[-2.27,.615,.616,.48],[-1.54,.61,.673,.43]]) {
    hull(iron, 0, [z,y,w,h],[z+.075,y,w,h]);
  }
  hull(enamel, 0, [-1.52,.64,.68,.46],[-.93,.63,.73,.46],[.3,.59,.69,.36],[1.9,.47,.53,.19]);
  hull(orange, 0, [-1.24,.649,.71,.47],[-.87,.638,.747,.462]);
  hull(slate, 0, [.08,.81,.34,.19],[1.84,.65,.37,.27],[2.93,.49,.24,.14]);
  rail(iron, 0,.92,.95,.34,.18,1.7);
  for (let i = 0; i < 10; i++) rail(slate, 0,1.015,.26+i*.146,.33,.05,.065);
  rail(iron, 0,0,3.26,1.42,.72,.48);
  for (let i = -3; i <= 3; i++) {
    rail(slate, i*.19,0,3.5,.164,.46,.09);
    rail(ion, i*.19,0,3.56,.12,.2,.04);
  }
  for (const s of [-1, 1]) {
    // A layered, notched delta. The rails at the tips carry range finders.
    foil(iron,s,[.48,0,-3.72,2.5,.39],[2.3,.025,-.82,2.67,.23],[4.6,.34,2.47,3.46,.055]);
    foil(enamel,s,[.74,.085,-3.30,1.1,.4],[2.2,.08,-.97,1.55,.24],[4.57,.38,2.34,3.2,.065]);
    foil(slate,s,[2.08,.094,.12,2.72,.26],[3.98,.285,2.38,3.42,.11]);
    foil(orange,s,[3.36,.29,.68,2.88,.20],[3.68,.326,1.16,3.0,.176]);
    foil(enamel,s,[3.72,.33,1.22,3.12,.16],[4.55,.394,2.41,3.45,.078]);
    foil(iron,s,[4.33,.335,2.05,3.42,.1],[4.85,.84,3.24,3.95,.033]);
    hull(slate,s*4.55,[1.28,.39,.02,.02],[2.39,.4,.119,.12],[3.76,.44,.089,.083]);
    rail(s < 0 ? port : starboard,s*4.55,.47,3.75,.09,.032,.17);
    // The radiators are inset in the wing roots. Two lengths of heat pipe
    // run aft from each one to the corresponding nozzle.
    hull(iron,2.65*s,[.33,.349,.14,.06],[1.15,.365,.33,.08],[2.65,.312,.31,.06]);
    for (let i=0; i<12; i++) {
      const z = 1.19 + i * .119;
      rail(slate,2.65*s,.44-.005*i,z,.51,.047,.049);
    }
    for (let i=0; i<2; i++) {
      round(i ? copper : slate,(2.32+i*.081)*s,.408,.07,.039,2.69);
      rail(lamp,(2.32+i*.081)*s,.455,.51,.032,.027,.094);
    }
    rail(iron,s*4.55,.469,2.89,.16,.17,.72);
    round(copper,s*4.55,.426,1.14,.035,2.71);
    round(slate,s*4.55,.426,.82,.017,1.15);
    // Shoulder strakes leave the machinery along the sides of the cockpit visible.
    hull(slate,0,[-5.4,.04,.046,.09,s*.39],[-2.72,.09,.23,.3,s*.73],[-.2,.11,.29,.41,s*.83]);
    hull(enamel,0,[-4.31,.25,.064,.06,s*.52],[-1.6,.34,.195,.18,s*.81],[1.34,.39,.25,.16,s*.85]);
    rail(copper,s*.89,.56,.61,.086,.092,2.93);
    for (let i=0; i<13; i++) rail(i===3 ? lamp : iron,.86*s,.566,-1.34+i*.166,.24,.08,.107);
    rail(iron,s*.55,.39,2.03,.43,.42,1.7);
    for (let i=0; i<8; i++) round(i%3===0 ? copper : slate,s*(.38+.051*i),.59,1.04,.034,2.94-i*.04);
    for (let i=0; i<4; i++) rail(slate,.58*s,.605,1.42+i*.38,.46,.074,.083);

    // Each nacelle has a dark intake, segmented shell, cooling vanes,
    // concentric nozzle lips and an incandescent annular exhaust.
    const x = s*1.61;
    round(iron,x,.11,-1.61,.43,3.27,.68,12);
    hull(slate,x,[-2.24,.10,.24,.18],[-1.55,.15,.5,.42],[.65,.14,.71,.62],[2.83,.14,.693,.62]);
    hull(enamel,x,[-1.87,.21,.416,.29],[-.31,.235,.63,.5],[.46,.255,.654,.52]);
    hull(orange,x,[.48,.25,.654,.52],[.89,.25,.69,.56]);
    hull(enamel,x,[.92,.21,.711,.61],[2.3,.2,.735,.616],[2.56,.19,.68,.55]);
    for (let i=0; i<6; i++) rail(iron,x+s*.246,.819,1.17+i*.18,.27,.04,.115);
    rail(iron,x,.785,.11,.36,.155,1.49);
    rail(lamp,x,.871,.02,.087,.021,.45);
    foil(iron,s,[1.55,.72,.02,2.58,.092],[1.96,1.72,1.87,3.05,.068],[2.13,2.03,2.61,3.11,.035]);
    foil(enamel,s,[1.56,.76,.05,1.74,.055],[2.06,1.91,2.29,2.94,.05]);
    foil(orange,s,[1.97,1.745,1.86,3.1,.085],[2.05,1.9,2.23,3.14,.073]);
    rail(iron,x+s*.43,.63,.4,.092,.12,2.21);
    for (let i=0; i<9; i++) {
      rail(i%4===0 ? lamp : slate,x+s*.456,.693,-.44+i*.19,.077,.024,.072);
    }
    rail(port,2.13*s,2.046,3.052,.052,.039,.118);
    round(iron,x,.11,2.55,.67,3.82,.54);
    for (let i=0; i<6; i++) round(i===2 ? copper : slate,x,.11,2.76+i*.139,.701-i*.023,2.822+i*.139);
    for (let i=0; i<16; i++) {
      const a = Math.PI * i / 8;
      const dx = Math.cos(a), dy = Math.sin(a);
      hull(i%2===0 ? iron : slate,x,
        [3.17,.11+.642*dy,.083,.083,.642*dx],[3.92,.11+.532*dy,.082,.073,.532*dx]);
    }
    for (let i=0; i<20; i++) {
      const a = i * Math.PI / 10;
      const dx = .57 * Math.cos(a), dy = .57 * Math.sin(a);
      round(i%4===0 ? lamp : iron,x+dx,.11+dy,3.8,.03,3.941,.021,6);
    }
    round(copper,x,.11,3.78,.582,3.965,.514);
    round(iron,x,.11,3.967,.484,4.02,.484);
    round(ion,x,.11,4.022,.445,4.045);
    round(slate,x,.11,4.048,.346,4.092);
    round(ion,x,.11,4.1,.297,4.112);
  }
  return [[-1.61,.11,4.12,1], [1.61,.11,4.12,1]];
}

// Lower-detail frames for the rest of the formation. All dimensions, including
// the exhaust origins, are local to the hull. The silhouettes remain distinct
// even when the engines are idling or the ship crosses the hot disk.
function escort(model, { hull, foil, rail, round }) {
  const jets = [];
  function engine(x, y, end, r) {
    round(iron,x,y,end-2.8,r*.94,end-.25,r,12);
    round(slate,x,y,end-1.47,r*1.1,end-.85,r,12);
    round(copper,x,y,end-.78,r*1.02,end-.7,r*1.02,12);
    round(iron,x,y,end-.7,r,end,r*.81,12);
    round(ion,x,y,end,r*.72,end+.03,r*.69,12);
    round(slate,x,y,end+.04,r*.52,end+.08,r*.47,12);
    round(ion,x,y,end+.09,r*.41,end+.11,r*.4,12);
    jets.push([x, y, end+.13, r/.61]);
  }

  const broad = model === "manta" || model === "hammer";
  const nose = broad ? -3.95 : -5.75;
  const girth = broad ? 1.26 : .82;
  hull(iron,0,[nose,.1,.14,.09],[-1,.02,girth,.64],[2.4,0,girth,.5],[3.1,0,.6,.32]);
  hull(enamel,0,[nose-.12,.08,.11,.07],[-1.46,.22,girth,.48],[1.9,.25,girth*.75,.35]);
  hull(glass,0,[nose*.73,.36,.17,.08],[-1,.65,.55,.47],[.75,.55,.55,.28]);
  hull(slate,0,[-.78,.74,.57,.42],[.23,.72,.6,.39],[2.87,.37,.39,.15]);
  rail(ion,0,1.166,-.37,.16,.038,.7);
  for (let i=0; i<6; i++) rail(iron,0,1.07-i*.075,.57+i*.29,.62,.1,.13);

  if (model === "dart" || model === "manta") engine(0,-.02,3.89,.81);
  for (const s of [-1,1]) {
    if (model === "hammer") {
      // Blunt, armoured percussion ship with two oversized drive assemblies.
      foil(iron,s,[.64,.04,-2.8,2.73,.49],[3.86,.14,.3,3.41,.17]);
      foil(slate,s,[3.1,.1,-.4,3.2,.24],[4.2,.92,1.72,3.43,.11]);
      const x = 2.09*s;
      hull(slate,x,[-2.13,.09,.51,.44],[-1.13,.11,.99,.86],[2.68,.13,1.01,.9]);
      hull(enamel,x,[-1.89,.22,.55,.49],[.26,.26,1,.87],[1.93,.24,.98,.86]);
      rail(ion,x,1.135,.79,.36,.048,1.37);
      for (let i=0;i<4;i++) rail(iron,x,1.13,.02+i*.43,1,.055,.102);
      foil(iron,s,[1.24,.61,-.4,2.95,.12],[1.33,1.98,1.38,3.4,.064]);
      engine(x,.09,4.11,1.02);
    } else if (model === "manta") {
      // One broad continuous swept wing and two small wingtip drives.
      foil(iron,s,[.45,0,-3.2,2.71,.51],[3.48,.19,-.1,3.68,.27],[5.86,1,3.05,4.09,.076]);
      foil(enamel,s,[.51,.17,-3.12,1,.46],[3.48,.32,.15,2.6,.21],[5.77,1.04,3.01,3.91,.069]);
      foil(ion,s,[1.12,.3,1.66,1.89,.14],[5.52,.98,3.35,3.55,.065]);
      hull(slate,s*3.33,[.33,.39,.11,.09],[1.85,.46,.62,.53],[3.35,.35,.52,.42]);
      engine(s*3.33,.34,4.19,.50);
    } else if (model === "kite") {
      // Forward-swept outriggers with the engines set into their roots.
      foil(iron,s,[.47,.02,-2.63,2.94,.51],[2.75,.3,-1.31,3.58,.36],[4.58,1.03,-2.64,-1.58,.088]);
      foil(enamel,s,[1,.38,-1.93,1.85,.27],[2.66,.54,-1.14,2.87,.22],[4.56,1.064,-2.57,-1.52,.087]);
      hull(slate,s*2.3,[-.82,.52,.32,.14],[1.66,.48,.76,.57],[2.83,.48,.64,.51]);
      rail(ion,s*2.3,1.043,1.8,.14,.066,1.24);
      rail(lamp,s*4.51,1.066,-2.22,.097,.091,.51);
      engine(s*2.3,.48,3.78,.69);
    } else if (model === "lancer") {
      // The long centre keel sits between two slender vertical vanes.
      foil(slate,s,[.49,.23,-4.41,3.29,.39],[1.88,0,-1.28,3.74,.27],[3.12,-.61,2.64,3.06,.097]);
      foil(enamel,s,[1.63,.15,-1.44,2.97,.23],[2.13,1.96,.32,3.58,.064],[2.32,2.44,1.62,3.37,.043]);
      rail(ion,s*2.31,2.424,2.53,.071,.099,1.63);
      engine(s*1.47,.03,4.17,.78);
    } else if (model === "fork") {
      // Twin forward booms and a high, narrow split tail.
      foil(iron,s,[.56,.05,-2.77,2.79,.4],[3.41,-.28,-1.37,2.33,.105]);
      const x = s*2.14;
      hull(slate,x,[-5.13,-.1,.13,.13],[-.32,.03,.72,.51],[2.6,.04,.78,.62]);
      hull(enamel,x,[-4.41,.11,.075,.052],[-.59,.27,.52,.37],[1.42,.37,.56,.42]);
      foil(enamel,s,[2.16,.58,-.71,2.83,.12],[2.73,1.96,2.32,3.55,.065]);
      rail(ion,x,.71,.26,.16,.17,1.62);
      engine(x,.04,3.63,.735);
    } else {
      // Single-engine interceptor with high, raked stabilisers.
      foil(iron,s,[.52,0,-3.7,2.82,.31],[3.45,-.17,1.92,4.26,.13],[4.01,.63,3.5,4.86,.054]);
      foil(enamel,s,[.68,.16,-3.3,1.71,.31],[3.43,-.09,1.92,3.84,.12]);
      foil(slate,s,[.72,.27,-.49,3.4,.21],[1.62,2.04,2.26,4.37,.06]);
      rail(ion,s*1.62,2.03,3.36,.076,.092,1.4);
      hull(slate,1.43*s,[-1.66,.06,.11,.12],[.04,.17,.42,.43],[3.58,.18,.24,.31]);
      rail(ion,s*1.43,.2,3.58,.23,.32,.075);
    }
    rail(copper,s*.82,.57,-.37,.12,.13,2.4);
    rail(lamp,s*.81,.65,-.29,.13,.08,.34);
  }
  return jets;
}

function plating(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float finish;
      uniform mat4 diskProjection;
      varying vec3 p, n, view;
      varying float surface;
      varying vec3 fromDisk;
      void main() {
        fromDisk = (diskProjection * modelMatrix * vec4(position,1.)).xyz * .5 + .5;
        p = position;
        n = normalMatrix * normal;
        surface = finish;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        view = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 p, n, view;
      varying float surface;
      varying vec3 fromDisk;
      uniform vec3 sun;
      uniform sampler2D depth;
      uniform bool flagship;
      uniform vec3 exhaustColor;
      uniform float firing, nose;
      float visibility(float cosine) {
        if (!flagship) return 1.;
        float result = 0.;
        float bias = .00058 + .002 * (1. - cosine);
        for (int y=-1; y<=1; y++) {
          for (int x=-1; x<=1; x++) {
            result += step(fromDisk.z - bias, texture2D(depth, fromDisk.xy + vec2(x,y)/768.).r);
          }
        }
        return result / 9.;
      }
      uniform float drive, heat;
      float hash(vec2 p) {
        vec3 a = fract(p.xyx * vec3(.123, .137, .117));
        a += dot(a, a.yzx + 31.9);
        return fract((a.x + a.y) * a.z);
      }
      void main() {
        vec3 normal = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec3 eye = normalize(view);
        vec3 refl = reflect(-eye,normal);
        float rim = pow(1. - abs(dot(eye,normal)), 3.);
        int id = int(surface+.5);
        vec3 paint = vec3(.045,.052,.065);
        if(id==1) paint = vec3(.12,.146,.188);
        if(id==2) paint = vec3(.38,.4,.43);
        if(id==3) paint = vec3(.48,.225,.083);
        if(id==4) paint = vec3(.015,.046,.07);
        if(id==5) paint = vec3(.56,.066,.018);
        // Staggered plates, seams, inspection ports and fine surface wear.
        vec2 grid = vec2((abs(p.x) + p.y * .43) * 3.2, p.z * 1.44);
        grid.y += floor(grid.x) * .325;
        vec2 cell = floor(grid);
        vec2 st = fract(grid);
        vec2 edge = min(st,1.-st);
        float wear = hash(cell);
        float detail = 1. - smoothstep(.09,.55,length(fwidth(grid)));
        float panel = .42 + .62 * wear;
        float seam = min(edge.x, edge.y * 2.2);
        panel *= .1 + .9 * smoothstep(.012,.060,seam);
        float bevel = smoothstep(.018,.051,seam) * (1. - smoothstep(.055,.087,seam));
        if (length((edge - vec2(.109,.067)) * vec2(1.,2.2)) < .034) panel = .04;
        if(wear > .72 && st.x > .32 && st.x < .87 && st.y > .47 && st.y < .77) {
          panel *= .4 + .6 * step(.5,fract(st.y * 19.));
        }
        if (wear < .37 && st.x > .18 && st.x < .6 && st.y > .13 && st.y < .31) panel *= .26;
        panel += (hash(floor(p.xz * 95.))-.5) * .2;
        if (id!=4) paint *= mix(.81,panel,detail);
        if (id==0 && p.y > 1.14 && p.z > 1.92) {
          // Paired chevrons on the stabilisers.
          float mark = p.z - (p.y - 1.17) * .71;
          if(mark > 2.09 && mark < 2.48 && p.y < 1.78) {
            paint = fract((mark - 2.09) * 5.) > .36 ? vec3(.63,.68,.74) : paint;
          }
        }

        vec3 warm = vec3(1.,.45,.16) * (.91 + .29 * heat);
        vec3 cold = vec3(.31,.52,.82);
        float key = max(0., dot(normal,sun));
        float reflection = max(0.,dot(refl,sun));
        float sky = max(0., normal.y*.7 - normal.x*.51 + .21);
        float occlusion = .49 + .51 * smoothstep(.15,.84,p.y);
        float shadow = visibility(key);
        warm *= .11 + .89 * shadow;
        vec3 light = paint * (.018 + cold * sky * .36 + warm * key * key * .97) * occlusion;
        float rough = mix(.52, .17 + .85 * wear, detail);
        light += warm * (rough * .088 * pow(reflection,6.) + 2.1 * pow(reflection,95. - 40.*rough));
        light += (cold * .021 + warm * .19 * key) * bevel * detail;
        light += warm * rim * (.021 + key * .91);
        float engine = max(0., 1. - length(vec3(abs(p.x) - 1.61,p.y-.11,p.z-4.2)) * .68);
        light += exhaustColor * .38 * engine * engine * (.63 + drive);
        if (!flagship && id==2) light += exhaustColor * (.011 + drive * .072);
        if (p.z > 3.15 && id == 1) light += vec3(.025,.064,.098) * max(0.,normal.y);
        light += cold * (.045 * rim + .071 * pow(max(refl.y,0.),6.));
        if(id==4) light = light * .21 + warm * pow(max(0.,refl.y),38.);
        if(id==6) light = vec3(2.2,1.75,.92);
        if(id==7) light = vec3(6.,.05,.008);
        if(id==8) light = vec3(.026,2.7,1.3);
        // Leave headroom for the note attack even on the smaller jets.
        if(id==9) light = (exhaustColor + .026) * (.19 + 9.1 * drive * drive);
        // Reflected light from the emitter runs back along the cockpit.
        light += exhaustColor * firing * 1.4 * exp(-.95 * (p.z - nose));
        gl_FragColor = vec4(light,1.);
      }`,
  });
}

function exhaust(uniforms) {
  // A camera-facing ribbon through each engine axis, tapered by distance
  // downstream. Both ends follow the ship as the camera banks around it.
  return new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 v;
      uniform float drive;
      uniform bool calm;
      void main() {
        v = vec2(uv.x * 2. - 1.,uv.y);
        vec3 axis = mat3(modelViewMatrix) * vec3(0.,0.,1.);
        vec3 origin = modelViewMatrix[3].xyz;
        vec3 across = normalize(cross(axis,origin));
        float power = calm ? .49 : drive;
        vec3 p = origin + (1.5 + power * 3.55) * v.y * axis
                 + across * v.x * length(axis) * (.72 + power * .19);
        gl_Position = projectionMatrix * vec4(p,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 v;
      uniform float drive;
      uniform vec3 exhaustColor;
      void main() {
        float d = v.x / (1. - .76 * v.y);
        float flame = exp(-d*d*8.) * pow(1.-v.y,3.);
        vec3 light = exhaustColor * (flame + 2. * pow(flame,3.)) + vec3(.17) * pow(flame,5.);
        gl_FragColor = vec4(light * (.24+1.1*drive),1.);
      }`,
  });
}

export function createShip(model = "flagship") {
  const uniforms = {
    diskProjection: { value: new THREE.Matrix4() }, depth: { value: null },
    calm: { value: false }, flagship: { value: model === "flagship" }, exhaustColor: { value: new THREE.Color("#43b8ff") },
    sun: { value: new THREE.Vector3() }, drive: { value: 0 }, heat: { value: 0 },
  };
  const { geometry, jets } = airframe(model);
  geometry.computeBoundingBox();
  uniforms.nose = { value: geometry.boundingBox.min.z };
  uniforms.firing = { value: 0 };
  const ship = new THREE.Mesh(geometry, plating(uniforms));
  const jet = exhaust(uniforms);
  const plane = new THREE.PlaneGeometry(2,2);
  for (const [x,y,z,r] of jets) {
    const jetStream = new THREE.Mesh(plane,jet);
    jetStream.position.set(x,y,z);
    jetStream.scale.setScalar(r);
    ship.add(jetStream);
  }
  return ship;
}


// A shallow orthographic depth map gives the fins, vanes and pipes their own
// moving shadows. Only the solid airframe casts onto itself.
export function createShadow(ship) {
  const target = new THREE.WebGLRenderTarget(768, 768, { depthTexture: new THREE.DepthTexture(768, 768) });
  const camera = new THREE.OrthographicCamera(-7, 7, 7, -7, 1, 22);
  const caster = new THREE.Mesh(ship.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }));
  const u = ship.material.uniforms;
  u.depth.value = target.depthTexture;
  return {
    render(renderer) {
      camera.position.copy(u.sun.value).multiplyScalar(11);
      camera.lookAt(0, 0, 0);
      caster.quaternion.copy(ship.quaternion);
      renderer.setRenderTarget(target);
      renderer.render(caster, camera);
      u.diskProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    },
    dispose() {
      target.dispose();
      caster.material.dispose();
    },
  };
}
