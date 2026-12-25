# Sumi

Open [Roll Call](http://localhost:5291/?view=sumi#roll-call) on the local preview. The view starts on a blank sheet with one red seal. As the song plays, every recorded track paints its own part of an ink landscape. Colour arrives with the last big entrance, and the outro pulls back to the finished, dry sheet. With reduced motion the camera holds one view of the whole sheet, the trees and water stay still, and fresh ink bleeds and dries more slowly.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources.

## What each instrument paints

[brushes.js](brushes.js) gives every track a family. The recorded instrument decides first, then the name the song gave it.

| Family | Brush | Subject |
| --- | --- | --- |
| Sub bass | broad pale wash | the far peaks |
| Mid bass (reese, electric and double bass) | darker wash | the near ridges |
| Strings | fan of needles | the pines, whose trunks and boughs grow only as far as the notes need |
| Guitar, harp, koto | hair line | the strands of the willow |
| Mallets and bells | dab | upper notes are birds, lower notes are reeds |
| Woodwinds | one-stroke leaf | the bamboo |
| Brass | dry bristle | texture on the rock faces |
| Pads, voices, organ, risers | clear water | bands of mist that lift the ink behind them |
| Piano and other keys | fine line | level lines on the lake, and the pavilion |
| Synth leads | bone line | outlines of the ridges and their folds, and the boat |
| Kick | heavy drop | the banks and the rocks in the lake |
| Toms, timpani | round blot | stepping stones |
| Snare, claps | flicked spatter | moss along the crests |
| Rims, congas, small percussion | dotting | lichen in threes |
| Hats, shakers | fine dash | ripples, each inside a ring that runs out and fades |
| Cymbals | ring | wide rings on the lake |

The pavilion goes up line by line with the keys, or with the next melodic part if the song has none; the boat does the same with the leads.

Pitch sets how high a stroke sits within its subject and duration sets its length. Each stroke lands dark and wet, then dries to its settled tone. A second part in the same family paints somewhere else (a second string section plants pines on the far point).

A song with no bass has its kick build the whole land from drops. A song with nothing low at all lends the ground the bottom half of its lowest instrument. A lone instrument is split into three registers, so a solo piano paints mountains, lake and pines.

## How it works

- [painting.js](painting.js) plans the picture before a note sounds. Each part gets a list of places sorted by height. A note takes the free place nearest its pitch, so the painting at any position depends only on the notes before it and a seek shows the right picture at once. Once a part has covered its subject, later notes only wet a place again and leave nothing behind when they dry.
- [ink.js](ink.js) draws every stroke as an instanced ribbon along a curve. One shader holds the nine brushes and stencils the washes to their ridge. The strokes sit on five sheets from far to near, ink and mist alternating, and add up as absorbance rather than colour.
- [paper.js](paper.js) develops the ink on the paper. Pigment gathers at the edge of a wash, settles into the tooth of the sheet and skips its high points, and wet ink feathers along the fibres. It also draws the sheet, the desk, the seal and the water that washes a looping song clean.
- [camera.js](camera.js) is choreographed in bars: the flat sheet, a move inside as the first section ends, a new view on each section, a push towards the sun at the flood and the return in the outro. The flood starts at the last big entrance between 46% and 80% of the song, or at 65% if no section is marked.
- [score.js](score.js) bakes envelopes from the recording. They stand in for the live spectrum until the audio starts. The live spectrum then drives how wet the sheet is, how far fresh ink bleeds, and the movement of the mist, the trees and the water.

On a slow GPU the moving picture steps its resolution down after a sustained dip below 28 fps. A still frame keeps every pixel.

Run `node --test src/sumi/*.test.js` from the project root.

In development, `window.__where = { step: 110 * 16, sps: 15 / 170, playing: true }` pins the transport without audio (`delete window.__where` releases it). `window.__sumi.shot(1200, 900)` draws one frame at that size and returns a JPEG data URL, which still works while the preview pane is hidden. `window.__sumi.loop()` replays the current song as a 64-bar loop, since no song in the book loops at the moment.

Everything is built in code. There are no image or model assets.
