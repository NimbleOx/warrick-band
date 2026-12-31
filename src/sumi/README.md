# Sumi

Open [Roll Call](http://localhost:5291/?view=sumi#roll-call) on the local preview. A sheet of blank paper becomes a finished landscape in full colour over the length of the song. Every stroke belongs to a note.

The work goes the way a painting does:

1. **Ink drawing** (from the first bar): the ridges, the rocks and the great tree in line.
2. **Washes** (from about 4% of the way to the outro): thin colour across the whole sheet.
3. **Body colour**, then **form**: solid paint laid along the shape of the land, the village, the boat, the woods.
4. **Detail**: finer strokes, leaves, windows and tiles, and the ink lines restated.
5. **Light** (from the last big entrance): the sun's edge on the crags, its road on the water, lamps, gold. Leaves or blossom start to fall, or fireflies come out at night.

In the outro the painter's red seal goes on and the camera steps back to show the picture framed on a wall. A looping song is washed clean with water instead and begins again. With reduced motion the camera holds one view of the whole sheet, and the water, trees and mist stay still.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`.

## What each instrument paints

[brushes.js](brushes.js) sorts tracks into families. The recorded instrument decides first, then the name the song gave it.

| Family | Paints first |
| --- | --- |
| Sub bass | the far mountains |
| Mid bass | the great peaks |
| Strings | the leaves and boughs of the great tree |
| Guitar, harp, koto | grasses and leaves |
| Mallets and bells | cranes, flowers, lamplight |
| Woodwinds | the clouds, the boat |
| Brass | the village, the lit rock |
| Pads, voices, organ | the sky |
| Piano and other keys | the lake |
| Synth leads | the ink drawing |
| Kick | our own bank |
| Toms, timpani | grasses and near rocks |
| Snare, claps | the woods across the water |
| Rims, congas, small percussion | the small trees on the crags |
| Hats, shakers | light on the water |
| Cymbals | the sun and the gold |

If a family isn't playing when its part of the picture is due, whoever is playing takes the work, so every song ends with a complete picture. Within a patch, higher notes paint higher on the page and the work moves across it with time. A held note works steadily through its strokes and a short one dashes them off. Notes with nothing left to paint lay a small glaze over ground already covered.

## How it works

- [land.js](land.js) chooses the country from the song's title and the light from its tags: `moonlit` for night and dark songs, `autumn`, `blossom` or `jade` (summer) for the rest. The same song always paints the same place.
- [study.js](study.js) ray-marches that country in 3D, once per song, as a reference for the painter: colour, coverage, and which way each surface runs. It takes about 0.2 to 0.9 seconds and is never shown.
- [subjects.js](subjects.js) draws what a painter knows by heart: the great tree (grown limb by limb), small trees, houses and the pagoda, the boat, cranes, grasses.
- [painting.js](painting.js) plans about 50,000 strokes from the study. Each follows the surface it describes and takes its colour from there. `assign` then deals them out to the notes on a timetable of passes.
- [canvas.js](canvas.js) lays the strokes on six sheets of depth with bristle, wash, line, leaf and needle brushes. Paint stays where it's laid, so a frame only draws what the brushes have covered since the last one. A seek repaints from the start in one go.
- [gallery.js](gallery.js) stacks the sheets with parallax, live mist, moving water and wind, then lights the surface: ridges of paint, paper tooth, wet strokes, glow, and the mount and frame.
- [camera.js](camera.js) is choreographed in bars. [score.js](score.js) bakes envelopes that stand in for the live spectrum before the audio starts.

On a slow GPU the moving picture steps its resolution down after a sustained dip below 28 fps. A still frame keeps every pixel.

Run `node --test src/sumi/*.test.js` from the project root.

In development, `window.__where = { step: 110 * 16, sps: 15 / 108, playing: true }` pins the transport without audio (`delete window.__where` releases it). `window.__sumi.shot(1200, 900)` draws one frame at that size and returns a JPEG data URL. `window.__sumi.loop()` replays the current song as a 64-bar loop, since no song in the book loops at the moment.

Everything is built in code. There are no image or model assets.
