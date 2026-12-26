# Resonance

Open [Dust Devil](http://localhost:5173/?view=resonance#dust-devil) on the local preview. A ruined desert temple stands round a circular floor of sand, and the figures in the sand are the sound: the floor is a vibrating plate, and the sand gathers on the lines where it is still. The whole floor is in the picture at every moment. Drag to walk round it (up to rise over it, down to drop towards it) and double-click to let go. With reduced motion the camera holds one frame, the monoliths barely leave their bases and the sand moves slowly.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources and lays the sand again if the context is lost and restored.

## The floor

- [plate.js](plate.js) is the physics of a thin circular plate with a free edge, the kind Chladni bowed. It solves the edge conditions for ninety modes (the first eight match Leissa's published values) and maps a spectrum onto them: the loudest tone in each of three bands (bass, middle, treble) shakes the modes either side of its frequency. The scale is drawn in a little from a real plate's, so the lowest bass note already has a figure to it and 3 kHz still falls on ridges the sand can draw. The loudest tone also sets how many axes the figure has, and the quieter bands fill in the same symmetry, as they would on a plate held to suit that tone. Each note of a bass line draws its own star; a new symmetry has to last about a fifth of a second before the floor is redrawn, so a kick doesn't scatter it.
- [sand.js](sand.js) is the sand: a depth of grains on a 256 by 256 grid, stepped on the graphics card. Grains drift down the gradient of the shaking and pile on the nodal lines, slide when a slope passes about 30 degrees and spread where the plate is lively. Every flow is worked out once per face between two cells, so sand is moved and never made. The figure takes a second or two to gather, holds while the tone holds and melts into the next when the harmony changes.
- [floor.js](floor.js) draws it as a height field over a plate of dark stone inlaid with bronze: ridges with crests, their own shadows, grain and glints, and the bare inlay where the sand has danced away.
- The kit plays the floor. Kicks, toms and congas (and timpani) jolt the plate: the sand hops and thousands of grains leap off the ridges. Snares, claps and rims throw a ring of dust that runs out to the rim. Hats, shakers and cymbals shiver the ridges. [air.js](air.js) draws all of it from the age of each strike, so nothing has to be remembered and a seek lands mid-leap.

While the song plays the live spectrum draws the figure. With no audio running (before the first Play, or seeking with Play off) the notes written at that position stand in for it, so a stopped song still shows the figure of the bar it is parked on.

## The monoliths

[cast.js](cast.js) gives every pitched track a monolith in a socket on the ring round the plate, basses at the back and leads flanking the entrance; [stones.js](stones.js) builds them. A stone leaves its base a moment before its phrase, rides higher for higher notes, shivers at each attack while a pulse of light runs up its inlaid script and dust falls from it, and sinks back two seconds after its part rests. A song for piano alone stands as three registers.

| Family | Tracks | Stone | Inlay |
| --- | --- | --- | --- |
| Bass | sub, electric bass, contrabass | a broad slab | carnelian |
| Growl bass | reese, wobble, acid | a leaning shard | acid yellow |
| Keys | piano, Rhodes, organ, harpsichord | a stepped stele | gold |
| Strings | bowed and plucked strings, guitar, harp | a three-sided blade that turns as it rises | turquoise |
| Brass | horn, trumpet, trombone, tuba | an eight-sided horn, flared at the mouth | amber |
| Winds | flute, reeds, sax, whistle | a slender reed with collars | lapis |
| Mallets and bells | vibraphone, marimba, kalimba, bells, timpani | a stack of drums | jade |
| Voices and pads | choir, pads, drones | a tuning fork | violet |
| Lead | synth leads, arps and anything else | a five-sided obelisk | rose |

## The film

[shots.js](shots.js) cuts the song in bars, so a seek (even with Play off) lands on the right frame. Every shot holds the whole floor: down from the entrance, round the hall under the capitals, across the sand to whichever monolith has most to play, leaning in over the roof's edge, and straight down to read the figure. [camera.js](camera.js) only says where the camera stands; `fit` works out the tilt and the lens that keep the plate's entire rim in the picture, clear of the view picker, whatever shape the picture is. A monolith that would stand between the camera and the sand is drawn faint (`hides`).

The roof is a stone iris of twelve wedges ([glsl.js](glsl.js)). The song opens on a dark hall with one slot open and one shaft of light. The slots slide open one by one as the sun climbs, and a build pulls the ridges tighter and stirs the resting stones. On the last big entrance between 40% and 82% of the song (the loudest section there, if none is marked as a drop or chorus; 65% if nothing is marked at all) the whole roof draws back with the camera rising through it, every stone is in the air and the floor locks into a six-sided rosette. In the outro the stones sink, the sand blurs and the camera climbs back the way it came. A repeating song closes the roof again and ends on its opening frame.

One shadow map from the sun lights every surface and the air: [lens.js](lens.js) walks each line of sight through the dust to draw the shafts, then adds glare and grades the picture. [temple.js](temple.js) is the building, the dunes and the sky. Everything is built in code; there are no image or model files.

On a slow graphics card the picture steps down twice (render size, steps through the air, then the sand grid) after a sustained dip below 27 frames a second.

## Checking it

Run `node --test src/resonance/*.test.js` from the project root: the plate's modes and the mapping from spectrum to figure, the reading of the score, who stands where, the plan of shots, and that the whole floor stays in the picture.

In development:

- `window.__where = { step: 44 * 16, sps: 15 / 96, playing: true }` pins the transport at the climax of Dust Devil without starting audio. `delete window.__where` releases it.
- `window.__view = { at: [0, 30, 0.5], to: [0, 0, 0], fov: 50 }` moves the camera; `window.__calm = true` shows the reduced-motion version; `window.__tier = 0` (to 2) pins the quality tier.
- `window.__resonance` holds the renderer, the sand (`sand.heard` is what the last frame heard in each band), the score and the plan of shots.
