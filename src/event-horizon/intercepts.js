import * as THREE from "three";
import { formation } from "./flight.js";
import { planVolleys } from "./volleys.js";
import { asteroid, laser } from "./impact.js";

const approach = 1.55, aftermath = 1.05, transit = .058;
const { clamp, smoothstep } = THREE.MathUtils;

// Block each encounter at the instant of interception, using the same marks
// as the tracking camera. Prefer a clear line of fire ahead of the ship and
// a patch of dark sky where the impact will read against the disk.
function intercept(shot, count, previous) {
  const { step, ship } = shot;
  const { pose, wings } = formation(step);
  const [x, y, range, yaw, pitch, , cx, cy, radius, , roll] = pose;
  const marks = [x, y, ...wings];
  // Measure from the projected bow, especially during the close flyby.
  const reach = ship ? 6 / (range * .58 + 35 + 4.3 * ship) : 9 / (range + 4);
  const sx = marks[2 * ship] + reach * Math.sin(yaw) * Math.cos(pitch) / 1.33;
  const sy = marks[2 * ship + 1] + reach * Math.sin(pitch + .1) + .023;
  const angle = Math.atan2(Math.sin(pitch + .1), Math.sin(yaw));
  const seed = step * 1.73 + ship * 7.43;
  let best, score = -Infinity;
  for (let i = 0; i < 56; i++) {
    const a = seed + i * 2.4;
    const length = .47 + .17 * Math.cos(seed * .49 + i * 1.78);
    const tx = clamp(sx + length * Math.cos(a) / 1.33, .1, .90);
    const ty = clamp(sy + length * Math.sin(a), .22, .85);
    const dx = (tx - sx) * 1.33, dy = ty - sy;
    const d = Math.hypot(dx, dy);
    if (d < .26) continue;
    const separation = Math.abs((ty - cy) * Math.cos(roll) - (tx - cx) * 1.33 * Math.sin(roll));
    const ring = Math.abs(Math.hypot((tx - cx) * 1.33, ty - cy) - 1.24 * radius);
    let value = 1.4 * Math.cos(Math.atan2(dy, dx) - angle) + .9 * d
      + .5 * smoothstep(separation, .01, .115) + .68 * smoothstep(ring, .14 * radius, .58 * radius)
      - .18 * smoothstep(ty, .79, .86);
    for (let j = 0; j < count; j++) {
      if (j === ship) continue;
      const px = (marks[2*j] - sx) * 1.33, py = marks[2*j + 1] - sy;
      const t = clamp((px * dx + py * dy) / (d * d), 0, 1);
      const clearance = Math.hypot(px - t * dx, py - t * dy);
      value -= 2 * (1 - smoothstep(clearance, .04, j ? .145 : 6 / range + .06));
    }
    if (previous && step === previous.step && Math.hypot(tx - previous.tx, ty - previous.ty) < .29) value -= 3;
    if (value > score) {
      score = value;
      best = { ...shot, tx, ty, seed, vx: -.12 * dx + .065 * Math.sin(seed), vy: -.15 * dy - .045 };
    }
  }
  return best;
}

export function createIntercepts(world) {
  const pool = [];
  const heading = new THREE.Vector3(), bearing = new THREE.Vector3();
  const turn = new THREE.Quaternion(), identity = new THREE.Quaternion();
  let events = [], secondsPerStep, period;
  function assign(parts, bars, sps, loop) {
    events = [];
    secondsPerStep = sps;
    period = loop ? bars * 16 : 0;
    if (!parts.length) return;
    for (const shot of planVolleys(parts, bars, sps, loop)) {
      events.push(intercept(shot, parts.length, events.at(-1)));
    }
  }

  function create() {
    const u = {
      from: { value: new THREE.Vector3() }, hit: { value: new THREE.Vector3() },
      tint: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() },
      seed: { value: 0 }, age: { value: 0 }, power: { value: 0 }, beam: { value: 0 },
    };
    const rock = asteroid(u), flash = laser(u);
    world.add(rock, flash);
    const item = { rock, flash, u };
    pool.push(item);
    return item;
  }

  // Derive approach, impact and breakup from transport time. No launch queue
  // or particle history to flush when seeking, changing tempo or wrapping.
  function update(vessels, camera, pose, step, active) {
    let used = 0;
    if (active) for (const event of events) {
      let delta = step - event.step;
      if (period) delta -= Math.max(0, Math.round(delta / period)) * period;
      const age = delta * secondsPerStep;
      if (age < -approach || age > aftermath) continue;
      const { rock, flash, u } = pool[used++] ?? create();
      const { seed, tx, ty, vx, vy, strength } = event;
      const { ship } = vessels[event.ship];
      const hull = ship.material.uniforms;
      const t = age - transit;
      const range = 130 / pose.fit;
      const depth = range * (1 - t * .51);
      const height = 2 * depth * Math.tan(camera.fov * Math.PI / 360);
      const size = range * (.018 + .013 * strength + .004 * Math.cos(seed));
      // Transverse velocity and closing speed are independent. The rock
      // continues through the point of contact as it comes apart.
      rock.visible = true;
      rock.position.set((tx - pose.x) * camera.aspect * height + vx * range * t,
        (ty - pose.y) * height + vy * range * t, camera.position.z - depth);
      rock.scale.setScalar(size * smoothstep(age, -approach, -.82));
      rock.rotation.set(seed + t * .75, seed * .74 - t * 1.31, seed + t * .46);
      // Lead the shot with a short bank. Limit the turn on the big ship so
      // the nose stays in frame when we are close over the engines.
      const lock = smoothstep(age, -.52, 0) * (1 - smoothstep(age, .16, .67));
      if (lock > 0) {
        heading.set(0,0,-1).applyQuaternion(ship.quaternion);
        bearing.subVectors(rock.position, ship.position).normalize();
        turn.setFromUnitVectors(heading, bearing);
        const limit = event.ship ? .39 : .23;
        const amount = lock * Math.min(1, limit / turn.angleTo(identity));
        ship.quaternion.premultiply(turn.slerp(identity, 1 - amount));
      }
      u.sun.value.copy(hull.sun.value);
      u.tint.value.copy(hull.exhaustColor.value);
      u.seed.value = seed;
      u.age.value = t;
      u.power.value = strength;
      flash.visible = age >= 0 && t < .75;
      if (!flash.visible) continue;
      const beam = strength * (1 - smoothstep(age, .14, .34));
      hull.firing.value = u.beam.value = beam;
      ship.localToWorld(u.from.value.set(0, .08, hull.nose.value - .06));
      u.hit.value.copy(rock.position).lerp(camera.position, 1.24 * size / depth);
      u.hit.value.lerp(u.from.value, 1 - smoothstep(age, 0, transit));
    }
    for (let i = used; i < pool.length; i++) pool[i].rock.visible = pool[i].flash.visible = false;
  }
  return { assign, update };
}
