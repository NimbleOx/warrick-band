# Calving

Open [Glacier Heart](http://localhost:5173/?view=calving#glacier-heart) on the local preview. The face of an Arctic ice shelf stands over dark water, from blue hour at the top of the song to full night two thirds through. A lighthouse is frozen inside it with its lamp still turning. The last big entrance of the song breaks the face open and lets the beam out. With reduced motion the camera holds one wide shot and the flashes are toned down.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources and frees them all in `dispose`.

## What each instrument does

[cast.js](cast.js) sorts every recorded track into one of five roles. Each track keeps its own element, so two snares or two leads can be told apart.

| Track | What it does |
| --- | --- |
| Snares, claps, rims, snaps | A fracture branches across the wall on the note and leaves a faint scar. Each track has its own colour and its own stretch of the wall. |
| Hats, cymbals, shakers, small percussion | A fine fissure flashes high on the wall and sheds ice dust. Frost on the wall glitters. |
| Kicks, toms, bass drum, timpani | A thud lights the ice from inside. The kick is low and wide. Each tom has its own place and colour. |
| Bass (sub, synth, electric, double bass, tuba) | A glowing seam inside the shelf that climbs with the note, and the swell of the sea. The heaviest notes calve slabs. |
| Everything else | A ribbon of aurora: pitch is height, each attack is a bright fold that crosses the sky in 7.5 seconds. Low instruments hang near the horizon and high ones overhead. |

Aurora colours go by family: synth leads green, strings violet, brass red, winds pale mint, keyboards cyan, mallets and bells pink, guitars and harp lime, pads and voices teal. A second instrument of a family leans towards the family's crown colour. A solo piano splits into a bass seam and two ribbons.

## How it is put together

- [score.js](score.js) reads the player's silent recording once into envelopes on a fine grid, so any value is a lookup by position. A generative part can vary between the recorded take and live playback. Live spectrum levels drive the ambient glow in the ice, the swell and the brightness of the lamp.
- [direct.js](direct.js) is the shot list, counted in bars: a cut on every section and about every sixteen bars inside long ones. It also gives the hour, the bar of the great calving and the stillness of the outro. The great calving is the last big entrance between 40% and 86% of the song. An unmarked song opens at 65%. A song with no length repeats over 64 bars, opens at bar 48 and returns to its opening shot with the face whole.
- [calve.js](calve.js) picks the heaviest bass note in each stretch of the song, hangs a slab where the camera will be looking when it goes, and gives the slab's pose as a function of the seconds since it let go. [fracture.js](fracture.js) does the same for cracks: a path is the same on every visit, so the scars a seek finds are the scars playing up to it would have left.
- [ice.js](ice.js) builds the shelf from the functions in [shape.js](shape.js) and shades it: frost and snow on the surface, and under it veils, strata and light looked up along the bent view ray. The slabs that seal the bay show a blurred picture of what stands behind them, which sharpens as the blows before the great calving wear the ice clear.
- [cracks.js](cracks.js) and [air.js](air.js) build every crack, grain of dust and drop of spray for the whole song once, each with the step it starts on. The shaders show the ones that are due.
- [sky.js](sky.js) draws the ribbons from a small texture that the score fills each frame with what each instrument played over the last 7.5 seconds. [water.js](water.js) draws the world again from below the surface for the reflection. [light.js](light.js) is the lighthouse and its beams. [lens.js](lens.js) spreads the glow of bright things and grades the picture.

Everything is built in code. There are no image or model files.

## Checking it

Run `node --test "src/calving/*.test.js"` from the project root.

In development, set `window.__where = { step: 128 * 16, sps: 15 / 150, playing: true }` to hold Glacier Heart at its great calving without starting audio. Use `delete window.__where` to release it. `window.__calving.shot(960, 720)` draws one frame on demand and returns it as a JPEG data URL, which works even when the page is not being painted. `window.__calving.show` holds the cast, the shot list and the slabs for the current song.

On a slow GPU the moving picture steps its resolution down after a sustained dip below 28 frames a second. The still picture stays at full size.
