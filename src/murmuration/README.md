# Murmuration

Open [Pressure Hull](http://localhost:5407/?view=murmuration#pressure-hull) on the local preview (use whichever port your dev server is on). A flock of starlings wheels over a marsh as the sun goes down. Drag to look around and double-click to reset. With reduced motion the camera holds the wide shot, the flock slows to a drift, and the falcon stays away.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources and builds everything in code: there are no image or model files.

## What the music does

Every recorded track is a sub-flock. [flocks.js](flocks.js) sorts instruments into families, each with its own colour of glint, and gives the bass and the most melodic part the most birds.

| Family | Instruments | Glint | In the flock |
| --- | --- | --- | --- |
| Lead | the most melodic part, and synth leads | pale gold | the longest strand, above and outside the body |
| Bass | sub, bass synths, double and electric bass | copper | the belly strand under the body; also leans on the whole cloud |
| Keys | piano, electric pianos, organ, chords, arps | amber | a strand on a flank or through the body |
| Strings and plucked | strings, guitar, harp, plucks | rose | the same |
| Brass | horns, stabs | flame | the same |
| Woodwinds | flute, reeds, sax | green | the same |
| Mallets and bells | vibraphone, marimba, kalimba, bells | teal | the same |
| Pads and voices | pads, choirs, drones | violet | a thicker strand |
| Kick and toms | kick, toms, timpani | ember | stay in the body; each hit is a shock that leaves the core as a shell |
| Snare and claps | snare, clap, rim, snap | white | stay in the body; each hit rolls a band of birds to the sun, head to tail |
| Hats and small percussion | hats, shakers, cymbals, congas | silver | stay in the body; each hit shivers the fringe |

- While a pitched part plays, some of its birds string out from the body into a strand. The melody stays in the air where it was flown, so a strand's height is the last six seconds of its line. Each attack runs down the strand as a band of birds catching the sun and surging forward.
- The rest of a part's birds stay in the body and glitter in its colour on each note.
- Bass notes send waves of bunching out from the core, sag the belly, draw the cloud in and darken it.
- The body is a thick sheet that banks and twists, so it shows now its edge and now its face. A tight flock wheels in a smaller, faster circle.
- The live spectrum warms the light and the haze and stirs the birds.

## The evening

[evening.js](evening.js) reads `song.info.sections` in bars, so a seek goes straight to the right light, shot and flock.

- Parts that play in the first bars are in the sky when the song opens. The rest arrive from the edges of the marsh during the introduction, in small groups, each ahead of its first note.
- Builds draw the flock in; breakdowns let it drift wide.
- A falcon strikes on the last big entrance between 46% and 80% of the song (65% if no section is marked). The flock balls up as it closes, bursts, and re-forms over the next few bars.
- From the outro the birds pour down a spout into the reeds by the tower, lowest first, and the sun sets.
- The camera goes wide from the channel, low over the water, further back for a breakdown, up on a crane for a build, inside the flock for the dive, and back to the tower for dusk.
- A looping song (no `length`) never lands, has the dive on every lap, and is back on its opening shot at the seam.

## Files

- [score.js](score.js) bakes the silent recording into envelopes once. It also writes the recent past of the drums, the bass and every part into a small texture each frame.
- [birds.js](birds.js) works out each bird's flight on the GPU into three textures, one texel per bird: position, heading and roll, and glint. The instanced starlings read their texel, as does the mirrored pass. Nothing is carried from frame to frame, so a seek needs no settling. This is a closed-form flow, not a neighbour-by-neighbour boids simulation.
- [wheel.js](wheel.js) holds the flock's path, the sun, the sky's colours by sun height, and the shots. [ground.js](ground.js) says where the water is.
- [air.js](air.js) is the sky and the mist every material shares. [marsh.js](marsh.js) builds the banks, water, reeds, tower, tree and far shore. [lens.js](lens.js) draws the mirrored pass, the shafts of light from the sun, bloom and the grade.

On a slow GPU the flock is thinned first (96,000 birds down to about 14,000), then the resolution drops. Frames from a background tab are not counted.

## Checking it

Run `node --test src/murmuration/*.test.js` from the project root.

In development, set `window.__where = { step: 136 * 16, sps: 15 / 170, playing: true }` to see the falcon strike in Pressure Hull without starting audio, and `delete window.__where` to release it. `window.__murmuration.shot(width, height, frames)` draws frames on demand and returns a JPEG data URL, which is useful when the preview pane is hidden. `window.__murmuration.state()` lists the parts, their families and the plan for the evening.
