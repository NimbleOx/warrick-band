import assert from "node:assert/strict";
import test from "node:test";
import { BAR, LAND, createRoute, plan } from "./route.js";

const song = {
  bpm: 170, length: 176,
  sections: [
    { type: "intro", start: 0 }, { type: "build", start: 16 }, { type: "drop", start: 24 }, { type: "drop", start: 56 },
    { type: "breakdown", start: 72 }, { type: "build", start: 96 }, { type: "drop", start: 104 }, { type: "drop", start: 136 },
    { type: "outro", start: 160 },
  ],
};
const kindsOf = (map) => map.zones.map(({ kind, start, end }) => `${kind} ${start}-${end}`);

test("sections become country: station, cuttings, a tunnel for the breakdown, open land for the outro", () => {
  const map = plan(song, song.length);
  assert.equal(map.zones[0].kind, "station");
  assert.equal(map.kinds[20], "cutting");
  assert.equal(map.kinds[72], "tunnel");
  assert.equal(map.kinds[87], "tunnel");
  assert.equal(map.kinds[90], "cutting", "a long breakdown comes back up for air");
  assert.equal(map.zones.at(-1).kind, "plain");
  assert.equal(map.zones.at(-1).start, 160);
  assert.equal(map.zones.reduce((bars, zone) => bars + zone.end - zone.start, 0), song.length);
});

test("the last big entrance with room to run on bursts from a tunnel onto the viaduct", () => {
  const map = plan(song, song.length);
  assert.equal(map.peak, 136);
  assert.deepEqual(kindsOf(map).filter((z) => /^(tunnel 13|viaduct)/.test(z)), ["tunnel 132-136", "viaduct 136-152"]);
  // A drop too late to leave room is passed over for the one before.
  const late = plan({ length: 100, sections: [{ type: "intro", start: 0 }, { type: "drop", start: 48 }, { type: "chorus", start: 58 }, { type: "drop", start: 96 }] }, 100);
  assert.equal(late.peak, 58);
  assert.equal(late.kinds[58], "viaduct");
  assert.equal(late.kinds[57], "tunnel");
});

test("a breakdown that leads into the big moment keeps its tunnel for the end", () => {
  const map = plan({ length: 96, sections: [{ type: "intro", start: 0 }, { type: "drop", start: 8 }, { type: "breakdown", start: 32 }, { type: "drop", start: 56 }, { type: "outro", start: 80 }] }, 96);
  assert.equal(map.kinds[33], "cutting");
  assert.equal(map.kinds[40], "tunnel");
  assert.equal(map.kinds[55], "tunnel");
  assert.equal(map.kinds[56], "viaduct");
});

test("a song without sections, and a loop, still get a whole journey", () => {
  const bare = plan({ length: 80 }, 80);
  assert.deepEqual(kindsOf(bare), ["station 0-8", "forest 8-48", "tunnel 48-52", "viaduct 52-68", "moor 68-80"]);
  const loop = plan({}, 64);
  assert.ok(loop.loop);
  assert.equal(loop.zones[0].kind, "station");
  assert.equal(loop.zones.at(-1).kind, "station", "a loop runs back into the station it left");
  assert.ok(loop.kinds.includes("viaduct"));
});

test("distance along the rails and distance on the map convert both ways", () => {
  const route = createRoute(song);
  assert.equal(route.arc(0), 0);
  for (const s of [0, 37.5, 1000, 3333, song.length * BAR]) {
    assert.ok(Math.abs(route.arc(route.along(s)) - s) < 1e-6);
    assert.ok(route.along(s) <= s + 1e-9, "a curved line is longer than its map");
  }
  // The rails are never stretched: a metre of track is a metre of travel.
  const a = route.place(2000), b = route.place(2001);
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 1) < 1e-3);
});

test("the viaduct sits on the tightest part of a right-hand curve", () => {
  const route = createRoute(song);
  const [from, to] = route.viaduct;
  const mid = (from + to) / 2;
  assert.ok(Math.abs(route.slope(mid)) < 0.05);
  assert.ok(route.x(mid) < route.x(from) && route.x(mid) < route.x(to));
});

test("the land is level beside the rails, falls away under the viaduct and covers a tunnel", () => {
  const route = createRoute(song);
  const at = (bar, side) => {
    const p = route.place(bar * BAR, side);
    return route.height(p.x, p.z);
  };
  for (const bar of [2, 12, 20, 60, 110, 170]) assert.ok(Math.abs(at(bar, 2.5) + 0.62) < 1e-9, `formation at bar ${bar}`);
  assert.ok(at(144, 0) < -50, "a gorge under the viaduct");
  assert.ok(at(80, 0) > 10, "a hill over the tunnel");
  assert.ok(at(20, 14) > 3, "the sides of a cutting");
  assert.ok(route.inTunnel(route.along(80 * BAR)) && !route.inTunnel(route.along(60 * BAR)));
  assert.deepEqual(route.land(route.along(8 * BAR - 300)).map((v) => +v.toFixed(3)), Object.values(LAND.station));
});

test("a loop's line and land close after one lap", () => {
  const route = createRoute({ bpm: 120 }, 64);
  const lap = route.lap;
  for (const f of [0, 210.5, 900]) {
    assert.ok(Math.abs(route.x(f) - route.x(f + lap)) < 1e-6);
    assert.ok(Math.abs(route.slope(f) - route.slope(f + lap)) < 1e-9);
  }
  assert.ok(Math.abs(route.arc(lap) - 64 * BAR) < 0.01);
  assert.deepEqual(route.land(-40), route.land(lap - 40));
});
