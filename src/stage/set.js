// The room the band plays in: a dark stage, a glow on the wall behind, a few
// beams of light through the haze, and the lamps that light the players.
import * as THREE from "three";
import { ACCENT, BLUE, CREAM, NIGHT, dispose, ease, gloss, lit, matte, mesh, painted, cylinder, torus, box, group } from "./parts.js";

const STAGE = 8.2; // the radius of the floor

// A soft round glow, bright in the middle
const glowTexture = () =>
  painted(256, (ctx, size) => {
    const fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.35, "rgba(255,255,255,0.42)");
    fade.addColorStop(0.7, "rgba(255,255,255,0.1)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  }, { shared: true });

// A beam: bright where it leaves the lamp, gone by the floor
const beamTexture = () =>
  painted(128, (ctx, size) => {
    const fade = ctx.createLinearGradient(0, 0, 0, size);
    fade.addColorStop(0, "rgba(255,255,255,0)");
    fade.addColorStop(0.25, "rgba(255,255,255,0.16)");
    fade.addColorStop(1, "rgba(255,255,255,0.9)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  }, { shared: true });

// Boards, faintly: the floor's only decoration
const floorTexture = () =>
  painted(1024, (ctx, size) => {
    ctx.fillStyle = "#8a8a8f";
    ctx.fillRect(0, 0, size, size);
    const boards = 26;
    for (let i = 0; i < boards; i++) {
      const shade = 128 + Math.round(Math.sin(i * 12.9898) * 43758.5453 % 1 * 14);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
      ctx.fillRect(0, (i * size) / boards, size, size / boards - 1.5);
      // Where one board ends and the next begins
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      for (let k = 0; k < 3; k++) ctx.fillRect(((i * 0.37 + k * 0.33) % 1) * size, (i * size) / boards, 1.5, size / boards);
    }
  }, { shared: true });

/**
 * Builds the set into `scene`. Returns { update(frame), riser(...), clear(), radius }.
 */
export function createSet(scene) {
  const room = group([], { name: "set" });
  scene.add(room);
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.Fog(NIGHT, 20, 46);

  // ── The floor ──
  const boards = floorTexture();
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  boards.repeat.set(1.6, 1.6);
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2e38, roughness: 0.5, metalness: 0.05, map: boards });
  const floor = mesh(cylinder(STAGE, STAGE, 0.24, 96), [matte(0x1b1c22, 0.8), floorMaterial, matte(0x1b1c22, 0.8)], { at: [0, -0.12, 0], shadow: false });
  room.add(floor);
  // A strip of light round the edge of the stage
  const edge = lit(ACCENT, { strength: 1.6 });
  const strip = mesh(torus(STAGE + 0.01, 0.022, Math.PI * 2, 128), edge, { at: [0, -0.03, 0], turn: [Math.PI / 2, 0, 0], shadow: false, receive: false });
  room.add(strip);
  // The ground the stage stands on, lost in the dark
  room.add(mesh(new THREE.CircleGeometry(60, 48), matte(0x101116, 1), { at: [0, -0.24, 0], turn: [-Math.PI / 2, 0, 0], shadow: false }));

  // ── The wall behind: nothing but a glow ──
  const glow = glowTexture();
  const halo = (color, width, height, at) => {
    const material = new THREE.MeshBasicMaterial({
      map: glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    });
    const made = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    made.position.set(...at);
    made.renderOrder = -2;
    room.add(made);
    return material;
  };
  const warm = halo(ACCENT, 30, 17, [0, 3.2, -13]);
  const cool = halo(BLUE, 46, 12, [0, 8.5, -14]);
  const pool = halo(CREAM, 20, 20, [0, 0.012, 0]); // light pooled on the floor
  room.children.at(-1).rotation.x = -Math.PI / 2;

  // ── Beams through the haze ──
  const fade = beamTexture();
  const beams = [];
  const beamShape = new THREE.ConeGeometry(1.15, 11, 40, 1, true);
  beamShape.translate(0, -5.5, 0); // the point is the lamp
  beamShape.userData.shared = true;
  [
    [-6.2, -3.4, ACCENT, 0.0],
    [-3.1, -5.0, CREAM, 1.7],
    [0, -5.6, ACCENT, 3.1],
    [3.1, -5.0, CREAM, 4.4],
    [6.2, -3.4, BLUE, 5.9],
  ].forEach(([x, z, color, phase]) => {
    const material = new THREE.MeshBasicMaterial({
      color, map: fade, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, fog: false, toneMapped: false,
    });
    const cone = new THREE.Mesh(beamShape, material);
    cone.position.set(x, 10.4, z);
    cone.renderOrder = 5;
    room.add(cone);
    beams.push({ cone, material, phase, lean: -x * 0.035 });
  });

  // ── Lamps ──
  const sky = new THREE.HemisphereLight(0x9fb0d0, 0x2a1c14, 0.55);
  // The key light: warm, high and to one side, and the only one that throws shadows
  const key = new THREE.SpotLight(0xffe1bd, 520, 40, 0.62, 0.7, 1.6);
  key.position.set(-5.5, 11.5, 9.5);
  key.target.position.set(0, 0.8, -0.8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 5;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 5;
  // A cool fill from the other side, so the shadows aren't black
  const fill = new THREE.DirectionalLight(0x8fb4e0, 0.75);
  fill.position.set(7, 5, 8);
  // And a light from behind that picks out everybody's outline
  const rim = new THREE.SpotLight(ACCENT, 1100, 40, 0.8, 0.8, 1.5);
  rim.position.set(1.5, 9, -11);
  rim.target.position.set(0, 1, 0);
  const rimCool = new THREE.DirectionalLight(0xa8c4ee, 0.9);
  rimCool.position.set(-8, 6, -7);
  room.add(sky, key, key.target, fill, rim, rim.target, rimCool);

  // Platforms for the back rows, made for each band
  const risers = group([], { name: "risers" });
  room.add(risers);

  let pulse = 0;
  let level = 0;

  return {
    radius: STAGE,
    key,
    /** A platform `high` tall, centred on (x, z), turned `yaw`. */
    riser(x, z, wide, deep, high, yaw = 0) {
      const top = gloss(0x2b2d37, 0.5);
      const made = group([
        mesh(box(wide, high, deep, 0.03), top, { at: [0, high / 2, 0] }),
        mesh(box(wide + 0.02, 0.02, deep + 0.02, 0.008), lit(ACCENT, { strength: 0.9 }), { at: [0, high - 0.05, 0], shadow: false }),
      ], { at: [x, 0, z], turn: [0, yaw, 0] });
      made.children[1].material.glow = 0.55;
      risers.add(made);
      return made;
    },
    clearRisers() {
      for (const child of [...risers.children]) {
        risers.remove(child);
        dispose(child);
      }
    },
    /**
     * `energy` and `bass` (0 to 1) are how loud the music is; `lights` is how
     * far up the house has the stage lights (0 between songs).
     */
    update({ dt, time, energy, bass, beat, lights, calm }) {
      level = ease(level, energy, dt, 0.5);
      pulse = Math.max(calm ? 0 : beat, ease(pulse, 0, dt, 0.35));
      const up = lights;
      warm.opacity = up * (0.1 + level * 0.22 + pulse * 0.07);
      cool.opacity = up * (0.07 + level * 0.1);
      pool.opacity = up * 0.05;
      edge.glow = up * (0.45 + pulse * 0.55);
      key.intensity = 520 * up;
      rim.intensity = up * (520 + level * 500 + pulse * 220);
      fill.intensity = 0.75 * up;
      rimCool.intensity = 0.9 * up;
      sky.intensity = 0.12 + 0.43 * up;
      for (const beam of beams) {
        const sway = calm ? 0 : Math.sin(time * 0.23 + beam.phase) * 0.09;
        beam.cone.rotation.set(0.2 + (calm ? 0 : Math.cos(time * 0.17 + beam.phase) * 0.05), 0, beam.lean + sway);
        beam.material.opacity = up * (0.018 + level * 0.04 + pulse * 0.02);
      }
    },
  };
}
