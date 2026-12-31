# Murmuration

Open [Pressure Hull](http://localhost:5407/?view=murmuration#pressure-hull) on the local preview (use whichever port your dev server is on). A flock of starlings gathers over a tidal marsh as the sun goes down behind a ruined abbey. It is one continuous evening, from thin gold light and mist through a burning sunset to stars, a young moon and a lantern on the jetty, cut like a film to the song's sections.

Drag to look around and double-click to reset. With reduced motion the camera holds the opening shot, the flock slows to a drift, and the falcon stays away.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources and builds everything in code: there are no image or model files.

## What the music does

Every recorded track is a sub-flock. [flocks.js](flocks.js) sorts instruments into families, each with its own colour of glint, and gives the bass and the most melodic part the most birds.

| Family | Instruments | Glint | In the flock |
| --- | --- | --- | --- |
| Lead | the most melodic part, and synth leads | pale gold | the longest ribbon, above and outside the body |
| Bass | sub, bass synths, double and electric bass | copper | a ribbon under the belly; also folds, draws in and darkens the whole cloud |
| Keys | piano, electric pianos, organ, chords, arps | amber | a ribbon on a flank or through the body |
| Strings and plucked | strings, guitar, harp, plucks | rose | the same |
| Brass | horns, stabs | flame | the same |
| Woodwinds | flute, reeds, sax | green | the same |
| Mallets and bells | vibraphone, marimba, kalimba, bells | teal | the same |
| Pads and voices | pads, choirs, drones | violet | a thicker ribbon |
| Kick and toms | kick, toms, timpani | ember | stay in the body; each hit is a shock that leaves the core as a shell, and rings the water |
| Snare and claps | snare, clap, rim, snap | white | stay in the body; each hit rolls a band of birds to the sun, head to tail |
| Hats and small percussion | hats, shakers, cymbals, congas | silver | stay in the body; each hit ripples round its skin |

The part that leads keeps its own family's colour, whichever that is.

- While a pitched part plays, some of its birds stream out of the body as a ribbon. The melody stays in the air where it was flown, so a ribbon's height is the last six seconds of its line. Each attack runs down it as a band of birds catching the sun.
- The rest of a part's birds stay in the body, and its notes break from its own quarter of it.
- The live spectrum warms the light, thickens the mist, opens the lens a little and stirs the birds.

## The evening

[evening.js](evening.js) reads `song.info.sections` in bars, so a seek goes straight to the right light, shot and flock.

- Parts that play in the first bars are in the sky when the song opens. The rest arrive from the edges of the marsh during the introduction, in small groups, each ahead of its first note.
- Builds draw the flock in; breakdowns let it drift wide. Cloud towers up all through the song.
- A falcon strikes on the last big entrance between 46% and 80% of the song (65% if no section is marked). The flock balls up, bursts, and re-forms.
- From the outro the sun sets, the lantern and the cottage window are lit, and the birds pour down into the reeds.
- A looping song (no `length`) never lands, has the dive on every lap, and is back on its opening shot at the seam.

### The edit

Shots are cut on bar lines and last about 13 seconds at any tempo. The falcon's sequence is laid down first: `inside` the flock, `chase` on the falcon's shoulder as it stoops into the sun, then `burst` from the water below. Everything else is cut around it from a reel for each section's mood. [shots.js](shots.js) says where each one stands, how it moves, its lens and its focus. `abbey` works out where to stand so that the sun shows through the great window.

## Files

- [score.js](score.js) bakes the silent recording into envelopes once. It also writes the recent past of the drums, the bass and every part into a small texture each frame.
- [birds.js](birds.js) works out each bird's flight on the GPU into three textures, one texel per bird. Nothing is carried from frame to frame, so a seek needs no settling. This is a closed-form flow, not a neighbour-by-neighbour boids simulation. Most birds are drawn as darts a few pixels long; near the lens they become the feathered models in [plumage.js](plumage.js). [wheel.js](wheel.js) is the flock's path.
- [light.js](light.js) and [sky.js](sky.js) scatter sunlight through air, dust and ozone, so the sky's colours are worked out rather than chosen. Clouds are marched through a block of noise into a map of the dome, a strip at a time, and all at once after a seek.
- [air.js](air.js) is the shader code every material shares: haze that fades to the sky behind it, skylight, the sun's shadows and the two lamps.
- [ground.js](ground.js) says where the water is. [marsh.js](marsh.js) builds the banks, water and reeds; [ruin.js](ruin.js) the abbey; [props.js](props.js) the trees, jetty, boat, cottage, hedgerows and hills; [matter.js](matter.js) is their material and the shadow map.
- [lens.js](lens.js) is the camera: the mirrored pass, mist as a volume with the sun's shadows in it, contact shadow, focus, light shafts, glare and the film curve. Birds are too small to be in the depth, so they leave their cover in the frame's alpha and the mist is drawn behind them.
- [pace.js](pace.js) gives up birds, reeds and pixels together on a slow graphics card. It ignores background tabs, and takes back a step that didn't help, as on a 30 Hz screen.

## Checking it

Run `node --test src/murmuration/*.test.js` from the project root.

In development:

- `window.__where = { step: 135 * 16, sps: 15 / 170, playing: true }` shows the stoop in Pressure Hull without starting audio. `delete window.__where` releases it.
- `window.__view = { eye: [x, y, z], look: [x, y, z], fov: 40 }` moves the camera.
- `window.__murmuration.shot(width, height, frames)` draws frames on demand and returns a JPEG data URL, for when the preview pane is hidden. `.state()` lists the parts, their families and the cuts. `.level = 4` pins the lowest quality. `.places(count)` reads bird positions back, to check that nothing jumps between frames.
