# Caravan

Open [Pressure Hull](http://localhost:5173/?view=caravan#pressure-hull) on the local preview. A walking city crosses a sea of dunes at dusk, and the song is its journey: found on the horizon in the intro, met among its legs in the builds, halted in yellow air before a sandstorm in the breakdowns, and walking out of the storm's wall on the last big entrance with every light burning. With reduced motion the camera holds one composition and the hull, banners and birds move gently.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources, steps its resolution down after a sustained dip below 28 fps, and draws again after a lost context is restored.

## What plays what

[cast.js](cast.js) gives every recorded track a family from its recorded instrument, then the name the song gave it, then how low it plays. A family with fewer instruments than places spreads over all of them; with more, the last ones share a place in another colour of light.

| Family | Tracks | On the city |
| --- | --- | --- |
| kick | kick, bass drum | The twelve legs. A foot lands on every kick, sinks, and throws up a plume; its knee lamp flashes. |
| piston | snare, clap, snap, rim, ghost notes | Pistons along the flanks and at the stern, each with a steam vent. |
| hammer | toms, congas, bongos, cajón, frame drum, timpani | Trip hammers on the bow and stern rails. |
| wheel | hats, ride, shaker, tambourine | Cog wheels on the flanks that turn one tooth a hit. |
| chime | triangle, cowbell, claves, woodblock and other small percussion | Bells and pennants swinging from davits. |
| flare | crash, cymbals, risers, reversed hits | Signal mirrors on the mast heads. A reversed cymbal swells instead of flashing. |
| furnace | sub bass (or the lowest bass, if there is no sub) | The fire behind the grilles along the keel, its light on the sand, and a tremor in the hull and the dust. |
| joint | mid basses, electric bass, contrabass | Rings of light in the hips and knees. |
| windows | piano and other keyboards | The houses' windows, warm gold. |
| strings | bowed strings | Lamps strung from tower to tower, rose. |
| sails | plucked and struck strings: guitar, harp, pizzicato, spiccato | The panels of the four battened sails, lit from inside, orange. |
| banners | brass and saxophones | Banners that drop down the walls on their notes, red. |
| lanterns | woodwinds, mallets, bells | Paper lanterns along the galleries and round the dome, jade. |
| glass | synth chords, stabs and arpeggios | The glazed galleries of the engine house and the stern, blue. |
| spire | synth leads | The windows winding up the three towers, and the two searchlights, pale blue. |
| smoke | pads, voices, drones | The colour of the smoke from the three funnels and of the high cloud. |

In every melodic district the lights are in pitch order, low to high, so a line runs along its row or up its tower. A lone instrument (a solo piano) plays every district at once. Households light their own lamps as the sun goes down, whoever is playing.

## How it is put together

- [score.js](score.js) reads the player's silent track recording in sixteenth notes. Every value is a function of position, so a seek lands on the same lights and the same steam.
- [gait.js](gait.js) works the walk out once from the kick: which legs each footfall brings down (two a beat on a four-on-the-floor, four on a half-time stomp, each side keeping its share planted), where each foot is planted, and how far the hull has travelled. Where the kick rests for two bars, and in a song with none, the city keeps a slow march on the bar lines.
- [journey.js](journey.js) turns `info.sections` into shots, weather and time of day, in bars. The last big entrance between 46% and 80% of the song is the storm, preferring one that follows a build or a breakdown. Sections with no `type` are read from how busy their bars are. Unmarked songs storm at 65%. A repeating song uses the same 64 bars as the Band recording, holds the hour and returns to its opening shot.
- [camera.js](camera.js) is the shot list. [index.js](index.js) keeps the lens above the sand and the city in sight over any dune.
- [air.js](air.js) is one atmosphere for everything: the sky's colours by the hour, the haze, and the storm as a billowing front that solid things fade into and lamps carry through.
- [desert.js](desert.js) bakes a tile of long dunes (height, slope, and how high the sun must be to clear the next crest) and draws it on rings round the camera. [sky.js](sky.js) is the dome. [film.js](film.js) adds bloom, shafts from the sun and the grade.
- [walker.js](walker.js) is the hull, the legs (two bones from hip to planted foot), the furnace and the machinery. [city.js](city.js) is the town, and every light in it as one instanced draw for solid lights and one for glows. [dust.js](dust.js) is the plumes, wake, steam and smoke, the birds and the outriders.

Everything is built in code. There are no image or model files.

Run `node --test "src/caravan/*.test.js"` from the project root. In development, set `window.__where = { step: 104 * 16, sps: 15 / 170, playing: true }` to stand at the storm in Pressure Hull without starting audio, and `delete window.__where` to release it. `window.__view = { eye, look, fov }` moves the camera, `window.__weather = { dusk, dust, storm, wall, stars, blaze }` overrides the journey, and `__caravan.shot(1200, 900)` draws a frame on demand and returns it as a JPEG data URL.
