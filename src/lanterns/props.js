// The crowd, trees, boats, stalls and lamp posts, drawn by the hundred. Every
// frame each one is sorted by its distance from the camera into a detailed, a
// middling or a simple model, and dropped if it is behind the camera or too
// far off to see. The river's reflection draws a simple set of its own.
import * as THREE from "three";
import { boat, bollard, person, POSES, post, stall, tree } from "./models.js";

// Which pass draws a mesh: the camera's layers pick them.
export const SEEN = 1, MIRRORED = 2;

// Metres at which each kind steps down a model, and where it stops.
const SORTS = {
  people: { model: person, kinds: POSES, steps: [17, 55, 260], mirror: [2, 90], radius: 1.4, sway: 1 },
  trees: { model: tree, kinds: ["willow", "maple", "blossom"], steps: [42, 130, 700], mirror: [1, 260], radius: 5, sway: 2 },
  boats: { model: boat, kinds: ["cabin", "open", "skiff", "barge"], steps: [34, 110, 700], mirror: [1, 260], radius: 8, sway: 3 },
  posts: { model: (kind, detail) => post(detail), kinds: [undefined], steps: [26, 80, 330], mirror: [2, 160], radius: 5, sway: 0 },
  bollards: { model: (kind, detail) => bollard(detail), kinds: [undefined], steps: [16, 45, 130], mirror: null, radius: 1, sway: 0 },
  stalls: { model: (kind, detail) => stall(detail), kinds: [undefined], steps: [26, 80, 330], mirror: [2, 120], radius: 3, sway: 0 },
};

export function createProps(material, spots) {
  const group = new THREE.Group();
  const sets = [];
  const geometries = [];
  for (const [name, sort] of Object.entries(SORTS)) {
    for (const kind of sort.kinds) {
      const list = spots[name].filter((s) => s.kind === kind);
      if (!list.length) continue;
      const items = list.map((s) => ({
        x: s.x, y: s.y, z: s.z,
        // People who raise or carry a lantern are lit by it.
        data: [s.x, s.y, s.z, s.scale ?? 1, Math.cos(s.yaw), Math.sin(s.yaw), s.seed, sort.sway + (kind === "carry" ? 0.25 : kind === "raise" ? 0.5 : 0)],
      }));
      const models = [0, 1, 2].map((detail) => sort.model(kind, detail));
      const drawn = models.map((m, detail) => layer(m, items.length, SEEN, detail));
      const mirrored = sort.mirror ? layer(models[sort.mirror[0]], items.length, MIRRORED) : null;
      sets.push({ ...sort, items, drawn, mirrored });
    }
  }
  function layer(model, most, pass) {
    const geometry = model.geometry(new THREE.InstancedBufferGeometry());
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(most * 8), 8);
    data.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("place", new THREE.InterleavedBufferAttribute(data, 4, 0));
    geometry.setAttribute("turn", new THREE.InterleavedBufferAttribute(data, 4, 4));
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.layers.set(pass);
    group.add(mesh);
    geometries.push(geometry);
    return { mesh, geometry, data, count: 0, put(item) { data.array.set(item.data, this.count++ * 8); } };
  }
  const send = (l) => {
    l.geometry.instanceCount = l.count;
    l.mesh.visible = l.count > 0;
    l.data.clearUpdateRanges();
    l.data.addUpdateRange(0, l.count * 8);
    if (l.count) l.data.needsUpdate = true;
  };
  return {
    group,
    // `frustum` culls what is off screen; `near` scales every distance down
    // on a machine that is struggling.
    choose(eye, ahead, near = 1) {
      for (const set of sets) {
        const { drawn, mirrored, steps, mirror, radius } = set;
        for (const l of drawn) l.count = 0;
        if (mirrored) mirrored.count = 0;
        for (const item of set.items) {
          const dx = item.x - eye.x, dy = item.y - eye.y, dz = item.z - eye.z;
          const front = dx * ahead.x + dy * ahead.y + dz * ahead.z;
          if (front < -radius) continue;
          const far = Math.hypot(dx, dy, dz) / near;
          // Outside a generous cone round the view.
          if (far > radius * 3 && front < far * near * 0.45) continue;
          const detail = far < steps[0] ? 0 : far < steps[1] ? 1 : far < steps[2] ? 2 : 3;
          if (detail < 3) drawn[detail].put(item);
          if (mirrored && far < mirror[1]) mirrored.put(item);
        }
        drawn.forEach(send);
        if (mirrored) send(mirrored);
      }
    },
    // Everything at once in the middling model, for the moon's shadow map.
    all() {
      for (const { items, drawn, mirrored } of sets) {
        for (const l of drawn) l.count = 0;
        if (mirrored) mirrored.count = 0;
        for (const item of items) drawn[1].put(item);
        drawn.forEach(send);
        if (mirrored) send(mirrored);
      }
    },
    dispose() {
      for (const g of geometries) g.dispose();
    },
  };
}
