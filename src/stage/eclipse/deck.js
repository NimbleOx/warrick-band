// The roof is made of sealed metal panels. The same wear map breaks up the
// reflection, catches highlights on the edges and darkens the joints.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { dice, mesh, painted } from "../parts.js";

function panels() {
  const random = dice("deck");
  const map = painted(1024, (ctx, n) => {
    const field = ctx.createImageData(n, n);
    const grain = field.data;
    for (let i = 0; i < grain.length; i += 4) {
      const a = Math.floor(95 + random() * 120);
      grain[i] = grain[i + 1] = grain[i + 2] = a;
      grain[i + 3] = 255;
    }
    ctx.putImageData(field, 0, 0);
    // Mottled patches of worn plating, then long, fine brushed scratches.
    for (let size = 8; size < 512; size *= 2) {
      ctx.globalAlpha = 0.22;
      ctx.drawImage(ctx.canvas, 0, 0, size, size, 0, 0, n, n);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 12000; i++) {
      ctx.fillStyle = random() < 0.5 ? "#0c101421" : "#eeffff28";
      ctx.fillRect(random() * n, random() * n, random() ** 5 * 110, 1);
    }
    for (let i = 0; i < 4; i++) {
      for (let x = (i % 2) * -256; x < n; x += 512) {
        const y = i * 256;
        ctx.fillStyle = "rgba(0,0,0," + random() * 0.12 + ")";
        ctx.fillRect(x, y, 512, 256);
        ctx.strokeStyle = "#e0e0e0";
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, 506, 250);
        ctx.strokeStyle = "#131313";
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, 512, 256);
        for (const u of [x + 13, x + 499]) for (const v of [y + 13, y + 243]) {
          ctx.beginPath();
          ctx.arc(u, v, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "#333";
          ctx.fill();
        }
        if (random() < 0.35) {
          ctx.fillStyle = "#353535";
          for (let j = 0; j < 10; j++) ctx.fillRect(x + 28 + 10 * j, y + 14, 5, 14);
        }
      }
    }
  });
  map.colorSpace = THREE.NoColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

export function createDeck(room, radius) {
  const map = panels();
  const tiling = radius * 2 / 3.6;
  map.repeat.setScalar(tiling);
  const floor = new THREE.CircleGeometry(radius, 128);
  const surface = new THREE.MeshLambertMaterial({
    color: 0x141f28, map, bumpMap: map, bumpScale: 0.009,
  });
  room.add(mesh(floor, surface, { turn: [-Math.PI / 2, 0, 0], shadow: false }));

  // Only the reflected light is added to the shaded metal. Stretch highlights
  // away from the camera, as they appear on a rough surface at grazing angles.
  const mirror = new Reflector(floor, {
    textureWidth: 640, textureHeight: 400, multisample: 0,
    shader: {
      name: "Wet steel",
      uniforms: { ...Reflector.ReflectorShader.uniforms, wear: { value: null }, tiles: { value: tiling } },
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec4 projected;
        varying vec2 panel;
        varying float facing;
        void main() {
          projected = textureMatrix * vec4(position, 1.);
          panel = uv;
          vec4 eye = modelViewMatrix * vec4(position, 1.);
          facing = dot(normalMatrix * normal, normalize(-eye.xyz));
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse, wear;
        uniform float tiles;
        varying vec4 projected;
        varying vec2 panel;
        varying float facing;
        void main() {
          vec2 p = projected.xy / projected.w;
          float m = texture2D(wear, panel * tiles).r;
          float fleck = texture2D(wear, panel * tiles * 0.57, -1.5).r;
          float rough = 0.004 + abs(fleck - 0.52) * 0.09;
          p.y += (fleck - 0.52) * 0.17 + (m - 0.53) * 0.026;
          p.x += (m - 0.54) * 0.026;
          vec3 light = vec3(0.);
          for (int i = -3; i <= 3; i++) {
            vec2 uv = p + vec2(0., float(i) * rough);
            light += texture2D(tDiffuse, uv).rgb * (4. - abs(float(i))) / 16.;
          }
          float gloss = 0.09 + 0.60 * pow(1. - clamp(facing, 0., 1.), 3.);
          gl_FragColor = vec4(light * gloss * smoothstep(0.21, 0.63, m), 1.);
        }`,
    },
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.0006;
  mirror.material.uniforms.wear.value = map;
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.material.blending = THREE.AdditiveBlending;
  mirror.renderOrder = -3;
  room.add(mirror);
}
