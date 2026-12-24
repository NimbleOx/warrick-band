// Somebody for a part nobody's written a player for: they stand and move to
// the music. Any part still gets a person on stage.
import { Line, loudness } from "../score.js";
import { groove, makePlayer, sway } from "./common.js";

export function createStandIn(part, index, ctx) {
  const { fig, root, p } = makePlayer(ctx);
  const line = new Line((part.hits.length ? part.hits : part.notes).map((note) => ({ t: note.start, d: note.length, v: note.velocity })));
  const seed = ctx.random();
  const feel = groove(seed, "standIn");
  function update(f) {
    fig.neutral(p);
    const loud = loudness(line, f.pos, f.sps) * f.live;
    const g = feel.at(f);
    p.hips.y -= g.bounce * (0.4 + loud);
    p.hips.x += g.shift;
    p.sway = sway(f, seed) * 0.03 + g.sway;
    p.head.pitch = g.nod * (0.3 + loud);
    p.head.roll = g.sway * 0.5;
    fig.pose(p, f.dt);
  }
  return { root, update };
}
