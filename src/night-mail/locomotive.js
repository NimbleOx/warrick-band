import * as THREE from "three";
import { ball, box, pair, pipe, plate, rod, section, turned, weld } from "./forge.js";
import { AXLES, CRANK, DRIVER, MAIN_ROD, RETURN_CRANK, ECCENTRIC_ROD, LINK, VALVE, crank, linkage, tau } from "./gear.js";
import { dice } from "./air.js";

// A big express engine, drawn `a` metres ahead of its middle driving axle.
const GAUGE = 0.7525; // half the distance between railheads
const AXIS = 2.98; // the boiler's centre line above the rails
export const LAMP = [0, 4.24, 7.02]; // x, y, a of the headlamp's lens
export const CHIMNEY = [0, 4.62, 6.1];
export const FIREBOX = [0, 2.5, -5.2];
export const ASHPAN = [0, 0.75, -3.9];
export const COCKS = [1.12, 0.62, 5.2]; // cylinder drain cocks, each side
export const WHISTLE = [0.32, 4.34, -4.25];
export const VALVES = [0, 4.2, -2.95]; // safety valves
const ROD_X = 1.1, COUPLING_X = 0.95;

function drivingWheel(main) {
  const iron = [], steel = [];
  // Tyre with its flange inboard, then the rim it is shrunk on to.
  steel.push(turned([[0.9, -0.07], [1.03, -0.07], [1.03, -0.045], [DRIVER, -0.03], [DRIVER - 0.006, 0.07], [0.9, 0.07]], { axis: "x", sides: 56 }));
  iron.push(turned([[0.8, -0.05], [0.905, -0.055], [0.905, 0.06], [0.8, 0.05], [0.8, -0.05]], { axis: "x", sides: 56 }));
  iron.push(turned([[0, -0.1], [0.21, -0.1], [0.23, 0.07], [0.15, 0.1], [0, 0.1]], { axis: "x", sides: 24 }));
  const spokes = 19;
  for (let i = 0; i < spokes; i++) {
    const spoke = new THREE.CylinderGeometry(0.026, 0.04, 0.63, 6);
    spoke.scale(0.75, 1, 1.5).translate(0, 0.515, 0); // oval, broad side to the wind
    spoke.rotateX((i / spokes) * tau);
    iron.push(spoke.toNonIndexed());
  }
  // The crank boss, and opposite it the weight that balances the rods.
  iron.push(rod(0.15, -0.06, 0.1, { axis: "x", a: CRANK }));
  const weight = new THREE.Shape();
  weight.absarc(0, 0, 0.86, Math.PI - 0.72, Math.PI + 0.72, false);
  weight.absarc(-0.05, 0, 0.42, Math.PI + 1.1, Math.PI - 1.1, true);
  const crescent = new THREE.ExtrudeGeometry(weight, { depth: 0.1, bevelEnabled: false, curveSegments: 16 });
  iron.push(crescent.rotateY(Math.PI / 2).translate(-0.045, 0, 0).toNonIndexed());
  steel.push(rod(0.062, 0.05, main ? 0.46 : 0.26, { axis: "x", a: CRANK }));
  if (main) {
    // The return crank that drives the valve gear.
    const arm = box(0.045, RETURN_CRANK + 0.12, 0.1, 0.44, -RETURN_CRANK / 2, CRANK);
    steel.push(arm, rod(0.04, 0.4, 0.5, { axis: "x", a: CRANK, y: -RETURN_CRANK }));
  }
  for (const list of [iron, steel]) for (const g of list) for (const name of Object.keys(g.attributes)) {
    if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
  }
  return { iron: weld(iron), steel: weld(steel) };
}

function smallWheel(radius) {
  return {
    steel: turned([[radius - 0.07, -0.065], [radius + 0.03, -0.065], [radius + 0.03, -0.045], [radius, -0.03], [radius - 0.005, 0.065], [radius - 0.07, 0.065]], { axis: "x", sides: 36 }),
    iron: weld([
      turned([[0, -0.03], [radius - 0.06, -0.03], [radius - 0.06, 0.04], [0.16, 0.05], [0.13, 0.1], [0, 0.1]], { axis: "x", sides: 36 }),
    ]),
  };
}

// A rod drawn from its first pin towards the front, with a boss at each end.
function link(length, deep, thick = 0.045, taper = 0.75) {
  const bar = new THREE.BoxGeometry(thick, deep, length, 1, 1, 6);
  const p = bar.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getZ(i)) / (length / 2);
    p.setY(i, p.getY(i) * (taper + (1 - taper) * (1 - t * t) * 0.6 + (1 - taper) * 0.4));
  }
  bar.translate(0, 0, -length / 2);
  bar.computeVertexNormals();
  const boss = (a) => rod(deep * 0.78, -thick * 0.75, thick * 0.75, { axis: "x", a, sides: 16 });
  return weld([bar.toNonIndexed(), boss(0), boss(length)].map((g) => {
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    return g;
  }));
}

function body() {
  const iron = [], soot = [], brass = [], copper = [], steel = [], red = [];
  // Frames, buffer beam and what hangs from them.
  soot.push(pair((s) => plate([[-6.25, 0.78], [7.6, 0.78], [7.6, 1.78], [5.6, 1.78], [5.2, 1.55], [-2.4, 1.55], [-2.9, 1.2], [-6.25, 1.2]], 0.07, s * 0.6)));
  red.push(box(2.66, 0.52, 0.2, 0, 1.46, 7.7));
  soot.push(pair((s) => [
    rod(0.1, 7.78, 8.36, { x: s * 0.87, y: 1.5 }), rod(0.25, 8.36, 8.6, { x: s * 0.87, y: 1.5, end: 0.27, sides: 28 }),
    box(0.3, 0.32, 0.5, s * 0.87, 1.5, 7.95),
  ]));
  soot.push(box(0.09, 0.2, 0.5, 0, 1.36, 8.02), box(0.16, 0.34, 0.09, 0, 1.3, 8.3));
  // A guard iron ahead of each leading wheel, and the brake pipe.
  soot.push(pair((s) => pipe([[s * GAUGE, 1.2, 7.55], [s * GAUGE, 0.6, 7.72], [s * GAUGE, 0.2, 7.62]], 0.035)));
  copper.push(pipe([[0.42, 1.25, 7.82], [0.45, 1.0, 7.98], [0.42, 0.72, 8.02]], 0.03));
  // The running boards step down ahead of the cylinders.
  iron.push(pair((s) => [
    box(0.66, 0.05, 11.2, s * 1.05, 2.07, 0.9),
    plate([[6.5, 2.095], [6.5, 2.045], [7.02, 1.75], [7.8, 1.75], [7.8, 1.8], [7.04, 1.8]], 0.66, s * 1.05),
  ]));
  red.push(pair((s) => box(0.02, 0.09, 11.2, s * 1.385, 2.0, 0.9)));
  brass.push(pair((s) => box(0.012, 0.016, 11.2, s * 1.397, 2.048, 0.9)));

  // Cylinders with their valve chests, covers and steam pipes.
  iron.push(pair((s) => [
    rod(0.37, 4.08, 5.24, { x: s * ROD_X, y: DRIVER, sides: 28 }),
    rod(0.215, 3.95, 5.38, { x: s * (ROD_X - 0.02), y: DRIVER + 0.63, sides: 20 }),
    box(0.5, 0.75, 1.1, s * 0.88, DRIVER + 0.34, 4.66),
    pipe([[s * 1.02, DRIVER + 0.8, 4.66], [s * 1.04, 2.2, 4.9], [s * 0.94, 2.62, 5.45]], 0.14, 12),
  ]));
  steel.push(pair((s) => [
    rod(0.39, 5.24, 5.3, { x: s * ROD_X, y: DRIVER, sides: 28, end: 0.3 }),
    rod(0.39, 4.02, 4.08, { x: s * ROD_X, y: DRIVER, sides: 28 }),
    rod(0.23, 5.38, 5.43, { x: s * (ROD_X - 0.02), y: DRIVER + 0.63, end: 0.16 }),
    rod(0.23, 3.9, 3.95, { x: s * (ROD_X - 0.02), y: DRIVER + 0.63 }),
    // Slide bars above and below the crosshead, and the valve spindle guide.
    box(0.11, 0.05, 1.56, s * ROD_X, DRIVER + 0.2, 3.28), box(0.11, 0.05, 1.56, s * ROD_X, DRIVER - 0.2, 3.28),
    rod(0.03, 3.2, 3.95, { x: s * (ROD_X - 0.02), y: DRIVER + VALVE.y }),
  ]));
  brass.push(pair((s) => [rod(0.045, 0.56, 0.7, { x: s * ROD_X, y: 0, a: 4.3, axis: "y" }), rod(0.045, 0.56, 0.7, { x: s * ROD_X, y: 0, a: 5.05, axis: "y" })]));
  // The motion bracket carries the slide bars and the expansion link.
  soot.push(pair((s) => [
    plate([[2.42, 1.34], [2.52, 1.34], [2.52, 2.05], [2.42, 2.05]], 0.76, s * 0.98),
    box(0.08, 0.5, 0.5, s * (ROD_X + 0.11), DRIVER + LINK.y, LINK.a),
    box(0.2, 0.07, 1.5, s * 1.02, DRIVER + 0.92, 1.9),
  ]));

  // Boiler, firebox, smokebox.
  iron.push(turned([[1.07, -2.62], [1.07, 5.22]], { y: AXIS, sides: 48 }));
  soot.push(turned([[1.105, 5.2], [1.105, 6.98], [1.07, 7.04]], { y: AXIS, sides: 48 }));
  soot.push(turned([[0, 7.3], [0.3, 7.285], [0.62, 7.22], [0.9, 7.1], [1.0, 7.03], [1.07, 7.03]].reverse(), { y: AXIS, sides: 48 }));
  steel.push(turned([[1.075, 7.0], [1.085, 7.06], [1.03, 7.07]], { y: AXIS, sides: 48 }));
  // Door straps, the dart handles and the handrail over the smokebox front.
  steel.push(rod(0.03, 7.28, 7.42, { y: AXIS }), box(0.03, 0.34, 0.03, 0, AXIS - 0.12, 7.41), box(0.26, 0.03, 0.03, 0.09, AXIS, 7.38));
  steel.push(pipe(Array.from({ length: 13 }, (_, i) => {
    const t = -1.25 + (2.5 * i) / 12;
    return [0.98 * Math.sin(t), AXIS + 0.98 * Math.cos(t) - 0.1, 7.14];
  }), 0.022));
  for (const a of [-1.75, -0.1, 1.7, 3.5, 5.16]) brass.push(turned([[1.078, a - 0.03], [1.086, a], [1.078, a + 0.03]], { y: AXIS, sides: 48 }));
  // A square-shouldered firebox, wider than the barrel, with washout plugs.
  const shoulder = [[1.14, 2.07], [1.14, 3.42], [1.06, 3.8], [0.84, 4.0], [0.4, 4.07], [-0.4, 4.07], [-0.84, 4.0], [-1.06, 3.8], [-1.14, 3.42], [-1.14, 2.07]];
  iron.push(section(shoulder, -5.02, -2.6));
  brass.push(pair((s) => [-4.4, -3.8, -3.2].map((a) => rod(0.04, -0.018, 0.018, { axis: "x", x: s * 1.147, y: 3.5, a }))));
  soot.push(box(1.36, 1.3, 2.25, 0, 1.42, -3.95), box(1.5, 0.12, 2.0, 0, 0.74, -3.95));
  // Chimney with a copper cap, brass dome, safety valves and whistle.
  soot.push(turned([[0.5, 3.98], [0.36, 4.1], [0.3, 4.22], [0.275, 4.5]], { axis: "y", a: CHIMNEY[2], sides: 28 }));
  soot.push(turned([[0.2, 4.6], [0.2, 4.0]], { axis: "y", a: CHIMNEY[2], sides: 20 }));
  copper.push(turned([[0.275, 4.5], [0.34, 4.56], [0.345, 4.6], [0.3, 4.63], [0.2, 4.6]], { axis: "y", a: CHIMNEY[2], sides: 28 }));
  brass.push(turned([[0.5, 3.96], [0.44, 4.06], [0.42, 4.3], [0.36, 4.45], [0.2, 4.54], [0, 4.56]], { axis: "y", a: 1.9, sides: 32 }));
  brass.push(pair((s) => [rod(0.06, 4.02, 4.26, { axis: "y", x: s * 0.14, a: VALVES[2], end: 0.045 }), ball(0.065, s * 0.14, 4.27, VALVES[2])]));
  brass.push(rod(0.035, 4.1, 4.3, { axis: "y", x: WHISTLE[0], a: WHISTLE[2] }), rod(0.05, 4.3, 4.42, { axis: "y", x: WHISTLE[0], a: WHISTLE[2], end: 0.03 }));
  // Handrails, the pipe run along the boiler and the smoke deflectors.
  steel.push(pair((s) => [
    pipe([[s * 1.16, 3.4, -2.5], [s * 1.16, 3.4, 5.1], [s * 1.19, 3.4, 6.9]], 0.022),
    [-2.2, -0.4, 1.4, 3.2, 5.0, 6.6].map((a) => rod(0.017, -0.06, 0.06, { axis: "x", x: s * 1.11, y: 3.4, a })),
  ]));
  copper.push(pair((s) => [
    pipe([[s * 1.2, 2.3, -4.4], [s * 1.22, 2.26, 1.5], [s * 1.2, 2.3, 3.6], [s * 1.08, 2.5, 4.0]], 0.035),
    pipe([[s * 0.95, 1.5, -5.6], [s * 1.0, 1.1, -5.2], [s * 0.98, 0.95, -4.4]], 0.045),
  ]));
  iron.push(pair((s) => plate([[5.02, 2.1], [7.08, 2.1], [7.08, 3.6], [6.84, 3.98], [5.02, 3.98]], 0.03, s * 1.37)));
  steel.push(pair((s) => [box(0.3, 0.035, 0.035, s * 1.23, 3.72, 5.5), box(0.3, 0.035, 0.035, s * 1.23, 3.72, 6.4)]));
  // The name, in brass on a red ground.
  red.push(pair((s) => box(0.012, 0.3, 1.5, s * 1.388, 3.05, 6.05)));
  brass.push(pair((s) => [
    box(0.014, 0.022, 1.56, s * 1.392, 3.21, 6.05), box(0.014, 0.022, 1.56, s * 1.392, 2.89, 6.05),
    box(0.014, 0.34, 0.022, s * 1.392, 3.05, 6.82), box(0.014, 0.34, 0.022, s * 1.392, 3.05, 5.28),
    Array.from({ length: 9 }, (_, i) => box(0.016, 0.15, 0.085, s * 1.393, 3.05, 5.45 + i * 0.15)),
  ]));

  // The cab: side sheets with a cut-out, a spectacle plate and an arched roof.
  const cabSide = [[-6.32, 2.07], [-4.68, 2.07], [-4.68, 4.16], [-6.32, 4.16], [-6.32, 3.5], [-6.1, 3.2], [-6.1, 2.6], [-6.32, 2.4]];
  const cabLight = [[-5.9, 3.2], [-5.0, 3.2], [-5.0, 3.86], [-5.9, 3.86]];
  iron.push(pair((s) => plate(cabSide, 0.035, s * 1.35, [cabLight])));
  brass.push(pair((s) => [
    box(0.02, 0.03, 0.96, s * 1.37, 3.18, -5.45), box(0.02, 0.03, 0.96, s * 1.37, 3.88, -5.45),
    box(0.02, 0.72, 0.03, s * 1.37, 3.53, -4.98), box(0.02, 0.72, 0.03, s * 1.37, 3.53, -5.92),
    pipe([[s * 1.37, 2.15, -6.36], [s * 1.37, 3.4, -6.36]], 0.02),
  ]));
  const front = new THREE.Shape([[-1.35, 2.07], [1.35, 2.07], [1.35, 4.16], [-1.35, 4.16]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const s of [1, -1]) {
    const glass = new THREE.Path();
    glass.absellipse(s * 0.98, 3.6, 0.2, 0.3, 0, tau, false);
    front.holes.push(glass);
  }
  const spectacle = new THREE.ExtrudeGeometry(front, { depth: 0.035, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, 4.68);
  iron.push(spectacle.toNonIndexed());
  const arch = Array.from({ length: 15 }, (_, i) => {
    const t = -1 + (2 * i) / 14;
    return [1.42 * t, 4.14 + 0.3 * (1 - t * t)];
  });
  iron.push(section([...arch, ...arch.slice().reverse().map(([x, y]) => [x, y + 0.035])], -6.72, -4.6));
  soot.push(box(2.66, 0.05, 1.7, 0, 2.07, -5.5));
  // The backhead inside, with its regulator and gauges.
  soot.push(box(2.1, 1.9, 0.06, 0, 3.0, -5.05));
  brass.push(box(0.5, 0.04, 0.05, 0.2, 3.5, -5.1), rod(0.07, -5.14, -5.1, { x: -0.5, y: 3.6 }), rod(0.07, -5.14, -5.1, { x: 0.55, y: 3.72 }));
  copper.push(pipe([[-0.7, 3.2, -5.1], [-0.72, 3.8, -5.12], [-0.3, 3.95, -5.1]], 0.025), pipe([[0.75, 2.6, -5.1], [0.8, 3.3, -5.12]], 0.025));
  // The headlamp on its bracket, and two marker lamps on the beam.
  soot.push(box(0.3, 0.06, 0.4, 0, 4.03, 6.84), rod(0.215, 6.7, 7.0, { y: LAMP[1], sides: 24 }));
  brass.push(turned([[0.2, 6.99], [0.235, 7.0], [0.235, 7.03], [0.2, 7.04]], { y: LAMP[1], sides: 24 }));
  soot.push(pair((s) => [box(0.2, 0.26, 0.2, s * 0.86, 1.9, 7.72), rod(0.08, 7.82, 7.86, { x: s * 0.86, y: 1.92 })]));
  // The trailing truck's frame and the front bogie's.
  soot.push(box(1.3, 0.22, 2.3, 0, 0.5, 5.35), box(1.3, 0.2, 1.3, 0, 0.6, -4.3));
  soot.push(pair((s) => [box(0.1, 0.3, 2.4, s * 0.95, 0.52, 5.35), box(0.12, 0.34, 1.5, s * 0.98, 0.62, -4.3)]));
  // Brake hangers and sand pipes between the drivers.
  soot.push(pair((s) => [1.08, -1.08, -3.2].map((a) => [box(0.08, 0.7, 0.1, s * GAUGE, 0.75, a), box(0.14, 0.3, 0.07, s * GAUGE, 0.78, a + 0.05)])));
  copper.push(pair((s) => [3.3, 1.12, -1.04].map((a) => pipe([[s * 0.86, 1.9, a - 0.1], [s * 0.84, 1.0, a - 0.02], [s * GAUGE, 0.12, a + 0.14]], 0.018, 6))));
  return { iron: weld(iron), soot: weld(soot), brass: weld(brass), copper: weld(copper), steel: weld(steel), red: weld(red) };
}

function tender() {
  const iron = [], soot = [], brass = [], steel = [], red = [];
  const front = -7.0, back = -13.9;
  // A tank with a flared coping round the coal space.
  const tank = [[1.32, 1.25], [1.32, 3.02], [1.42, 3.26], [1.38, 3.3], [1.26, 3.06], [-1.26, 3.06], [-1.38, 3.3], [-1.42, 3.26], [-1.32, 3.02], [-1.32, 1.25]];
  iron.push(section(tank, back, front));
  iron.push(box(2.6, 0.5, 0.05, 0, 3.05, back + 0.03), box(2.6, 0.9, 0.05, 0, 3.45, front - 0.12));
  brass.push(pair((s) => [box(0.02, 0.025, front - back, s * 1.425, 3.275, (front + back) / 2), box(0.012, 0.016, 6.6, s * 1.327, 1.5, (front + back) / 2)]));
  red.push(pair((s) => box(0.012, 0.03, 6.6, s * 1.326, 1.33, (front + back) / 2)));
  soot.push(box(2.5, 0.42, 6.9, 0, 1.05, (front + back) / 2));
  red.push(box(2.66, 0.5, 0.18, 0, 1.3, back - 0.05));
  soot.push(pair((s) => [
    rod(0.1, back - 0.62, back - 0.1, { x: s * 0.87, y: 1.42 }), rod(0.25, back - 0.72, back - 0.62, { x: s * 0.87, y: 1.42, sides: 28 }),
    [-8.35, -10.45, -12.55].map((a) => [box(0.16, 0.34, 0.42, s * 1.02, 0.66, a), box(0.07, 0.07, 1.5, s * 1.04, 0.92, a), box(0.1, 0.5, 0.1, s * 0.92, 0.6, a + 0.75)]),
    // Steps and a handrail at the footplate end, a ladder at the back.
    pipe([[s * 1.34, 1.3, front + 0.05], [s * 1.34, 3.2, front + 0.05]], 0.02),
    box(0.34, 0.03, 0.3, s * 1.2, 0.5, front + 0.25), box(0.34, 0.03, 0.3, s * 1.2, 0.9, front + 0.25),
  ]));
  steel.push(pipe([[0.5, 1.3, back - 0.03], [0.5, 3.3, back - 0.03]], 0.018), pipe([[0.9, 1.3, back - 0.03], [0.9, 3.3, back - 0.03]], 0.018));
  for (let i = 0; i < 6; i++) steel.push(box(0.4, 0.02, 0.02, 0.7, 1.6 + i * 0.3, back - 0.03));
  soot.push(box(2.3, 0.04, 1.0, 0, 2.07, front + 0.4));
  // Coal, heaped high towards the shovelling plate.
  const rng = dice(404);
  const heap = new THREE.PlaneGeometry(2.5, 5.4, 16, 30);
  const p = heap.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const edge = Math.min(1, (1.25 - Math.abs(x)) * 3) * Math.min(1, (2.7 - Math.abs(y)) * 2);
    p.setZ(i, edge * (0.34 + 0.2 * rng() + 0.3 * Math.cos(x * 1.1) * (0.5 + 0.5 * Math.sin(y * 0.9 + 1))));
  }
  heap.rotateX(-Math.PI / 2).translate(0, 3.0, 10.2);
  heap.computeVertexNormals();
  const coal = heap.toNonIndexed();
  for (const name of Object.keys(coal.attributes)) if (!["position", "normal", "uv"].includes(name)) coal.deleteAttribute(name);
  coal.computeVertexNormals();
  return { iron: weld(iron), soot: weld(soot), brass: weld(brass), steel: weld(steel), red: weld(red), coal };
}

export function createLocomotive(materials) {
  const group = new THREE.Group();
  const add = (geometry, material, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  };
  const shell = body(), tank = tender();
  for (const name of ["iron", "soot", "brass", "copper", "steel", "red"]) add(shell[name], materials[name]);
  for (const name of ["iron", "soot", "brass", "steel", "red"]) add(tank[name], materials[name]);
  add(tank.coal, materials.coal);

  // Wheels: each side of an axle turns with its own crank.
  const wheels = [];
  const main = drivingWheel(true), other = drivingWheel(false);
  const mount = (geometry, a, y, side, spin) => {
    const hub = new THREE.Group();
    hub.position.set(side * GAUGE, y, -a);
    hub.scale.x = side;
    add(geometry.iron, materials.soot, hub);
    add(geometry.steel, materials.steel, hub);
    group.add(hub);
    wheels.push({ hub, side, spin });
  };
  AXLES.forEach((a, i) => {
    for (const side of [1, -1]) mount(i === 1 ? main : other, a, DRIVER, side, 1);
    add(rod(0.11, -GAUGE, GAUGE, { axis: "x", y: DRIVER, a }), materials.soot);
  });
  const bogie = smallWheel(0.48), trailing = smallWheel(0.58), tenderWheel = smallWheel(0.6);
  for (const side of [1, -1]) {
    for (const a of [4.5, 6.2]) mount(bogie, a, 0.48, side, DRIVER / 0.48);
    mount(trailing, -4.3, 0.58, side, DRIVER / 0.58);
    for (const a of [-8.35, -10.45, -12.55]) mount(tenderWheel, a, 0.6, side, DRIVER / 0.6);
  }

  // The motion, each side a quarter turn apart.
  const coupling = link(AXLES[0] - AXLES[2], 0.16, 0.05, 0.8);
  const mainRod = link(MAIN_ROD, 0.19, 0.05, 0.62);
  const eccentricRod = link(ECCENTRIC_ROD, 0.09, 0.03, 0.8);
  const radiusRod = link(1.72, 0.08, 0.03, 0.9);
  const lever = link(1.16, 0.085, 0.03, 0.7);
  const union = link(0.36, 0.07, 0.03, 0.9);
  const crosshead = weld([box(0.14, 0.34, 0.42, 0, 0, 0), box(0.05, 0.36, 0.1, 0.03, -0.3, -0.08), rod(0.07, -0.09, 0.09, { axis: "x" })]);
  const pistonRod = rod(0.042, 0, 1, { sides: 12 });
  const expansion = weld([box(0.05, LINK.tail + LINK.reach + 0.16, 0.1, 0, (LINK.reach - LINK.tail) / 2, 0), rod(0.07, -0.05, 0.05, { axis: "x" })]);
  const sides = [1, -1].map((side) => {
    const rig = new THREE.Group();
    rig.scale.x = side;
    group.add(rig);
    const part = (geometry, x) => {
      const mesh = add(geometry, materials.steel, rig);
      mesh.position.x = x;
      return mesh;
    };
    return {
      side, coupling: part(coupling, COUPLING_X), main: part(mainRod, ROD_X), eccentric: part(eccentricRod, ROD_X + 0.11),
      radius: part(radiusRod, ROD_X + 0.02), lever: part(lever, ROD_X - 0.06), union: part(union, ROD_X - 0.06),
      crosshead: part(crosshead, ROD_X), piston: part(pistonRod, ROD_X), expansion: part(expansion, ROD_X + 0.06),
    };
  });
  // Lay a rod from one joint to another.
  const span = (mesh, from, to) => {
    mesh.position.y = DRIVER + from.y;
    mesh.position.z = -from.a;
    mesh.rotation.x = Math.atan2(to.y - from.y, to.a - from.a);
  };

  return {
    group,
    turn(step) {
      for (const { hub, side, spin } of wheels) hub.rotation.x = crank(step, side) * spin;
      for (const rig of sides) {
        const m = linkage(crank(step, rig.side));
        span(rig.coupling, m.pins[2], m.pins[0]);
        span(rig.main, m.pin, m.crosshead);
        rig.crosshead.position.set(rig.crosshead.position.x, DRIVER, -m.crosshead.a);
        rig.piston.position.set(rig.piston.position.x, DRIVER, -m.crosshead.a);
        rig.piston.scale.z = 4.1 - m.crosshead.a;
        span(rig.eccentric, m.eccentric, m.foot);
        rig.expansion.position.set(rig.expansion.position.x, DRIVER + m.pivot.y, -m.pivot.a);
        rig.expansion.rotation.x = m.swing;
        span(rig.radius, m.block, { a: m.block.a + 1.72, y: VALVE.y + 0.06 });
        span(rig.lever, m.leverFoot, m.leverTop);
        span(rig.union, m.drop, m.leverFoot);
      }
    },
  };
}
