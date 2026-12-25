# Supercell

An airship climbs through a storm at dusk. Run `npm run dev` and open `/?view=supercell#pressure-hull` on the local preview. Drag to look round the ship and double-click to let the camera go back. With reduced motion the camera holds one shot per place, the clouds stand still and lightning becomes a slow glow in the cloud.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources.

## What plays what

[cast.js](cast.js) gives every recorded track one element. Tracks of one family take separate slots (their own mast, hoist, ribbon and colour) until the ship runs out, then share the last one. Layers of one drum, such as the body under a recorded kick, are one part.

| Family | Element | Pitch |
| --- | --- | --- |
| Snares, claps, rims | Lightning forks that strike on the note and light the cloud from inside | |
| Kicks, toms, timpani | Flashes buried low in the cloud, with a shock ring through the vapour | Toms: where in the frame |
| Hi-hats | St Elmo's fire on the mast tops and fin tips | |
| Cymbals, shakers | Gusts of lit rain across the frame | |
| Other percussion | Hailstones glancing past, a different handful for each strike | |
| Sub and plain basses | A slow light rolling along the deck, and a swell in the cloud | |
| Mid basses | The nearest cloud wall folds and glows | |
| Keyboards | Running lights along the hull, the keel and the ridge | Stern to bow |
| Mallets and bells | Lanterns on the three signal hoists | Up the hoist |
| Plucked strings | Ribs of the fin sails, which luff on each attack | Rib by rib |
| Brass and stabs | Searchlights from the gondola | Tilt |
| Winds and lead lines | Lit kites on tethers, drawing the tune as a trail | Height |
| Voices, bowed strings | Aurora ribbons high in the storm | Height of the hem |
| Pads and drones | Hanging curtains of lit rain | Height of the bright band |

The live spectrum sets how bright the whole storm is and drives the sheet lightning deep in the tower.

## How it is built

- [world.js](world.js) is the storm's shape in kilometres: a cloud deck, a hollow tower with an anvil, and a broken ring of cloud that leaves a canyon round the tower. The same function runs in the shader and in JavaScript, where it finds the cloud that a fork or a buried flash belongs to.
- [storm.js](storm.js) marches the clouds at half size from that shape and a baked volume of [noise](noise.js). It lights them with the afterglow, eight lights for the music and two shock rings, and records how clear the air is as far as the ship, so the ship can fade into cloud in front of it.
- [flight.js](flight.js) charts the flight in bars from `song.info.sections`. The intro approaches the storm wall, other sections climb the canyon, breakdowns are the eye, and the last big entrance between 46% and 80% of the song breaks out above the anvil. Unmarked songs break out at 65%. The outro drifts away. The ship changes place inside cloud: a veil closes before the boundary and opens on the next place. Camera marks are spaced in bars from the start of each leg, so a seek lands on the right shot. A repeating song uses the same 64 bars as the Band recording and comes round to the storm wall a bar before it restarts.
- [score.js](score.js) reads the player's silent track recording in sixteenth notes as a function of position. A generative part can vary between the recorded take and live playback.
- [airship.js](airship.js) builds the ship. [weather.js](weather.js) draws the forks ([bolts.js](bolts.js) shapes them from the note's number, so a seek shows the same strike), the kites and the rain. [lens.js](lens.js) adds the glare and the grade.

Run `node --test src/supercell/*.test.js` from the project root. In development, set `window.__where = { step: 136 * 16, sps: 15 / 170, playing: true }` to see the breakout in Pressure Hull without starting audio, and `delete window.__where` to release it. `window.__supercell.shot(w, h)` draws one frame and returns it as a JPEG data URL, which also works while the tab is hidden. `window.__view = { dist, az, el, fov }` overrides the camera mark.

Everything in the picture is built in code. There are no image or model files.
