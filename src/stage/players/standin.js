// Somebody for a part nobody's written a player for: they stand and move to
// the music. Any part still gets a person on stage.
import { Line, loudness } from "../score.js";
import { makePlayer, pulse, sway } from "./common.js";

export function createStandIn(part, index, ctx) {
  const { fig, root, p } = makePlayer(ctx);
  const line = new Line((part.hits.length ? part.hits : part.notes).map((note) => ({ t: note.start, d: note.length, v: note.velocity })));
  const seed = ctx.random();
  function update(f) {
    fig.neutral(p);
    const loud = loudness(line, f.pos, f.sps) * f.live;
    const beat = pulse(f);
    p.hips.y -= beat * 0.012 * (0.4 + loud);
    p.sway = sway(f, seed) * 0.03;
    p.head.pitch = beat * 0.06 * (0.3 + loud);
    fig.pose(p, f.dt);
  }
  return { root, update };
}
