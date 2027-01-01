# Caravan

Open [Pressure Hull](http://localhost:5173/?view=caravan#pressure-hull) on the local preview. Each song is a short film about a lamplighter and a walking city. With reduced motion the camera holds one composition, the city stands still, and the lightning is left out.

## The story

The great cities walk the sand by one another's light. One has been dark for a hundred years. A lamplighter carries a single flame across the desert to it.

| Act | In the song | What happens |
| --- | --- | --- |
| alone | intro | She leads two camels past the bones of a dead walker, and sees the city from a crest. |
| met | first build | She stands in its path. Its feet come down round her, and it hauls her aboard in a basket. |
| aboard | first big section and what follows | The city at work: streets, flank, gallery, underside. |
| lull | breakdown | The wind drops. She climbs the tower with the flame. |
| storm | the build before the climax | A wall of sand overtakes the city. She shelters the flame, then puts it to the wick. |
| alight | last big entrance | The beacon lights on the downbeat and the city walks out of the wall. |
| answered | outro | Night. Far off, other beacons answer, and the city goes on towards them. |

A short song drops shots from an act before it drops an act. A repeating song tells the story over 64 bars and returns to its opening shot.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources, steps its resolution down when frames run slow ([pace.js](pace.js)), and draws again after a lost context is restored.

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

Lengths are in metres. The city stands at the origin heading +x and the ground slides beneath it, so each shot can be staged on its own piece of the desert.

- [score.js](score.js) reads the player's silent track recording in sixteenth notes. Every value is a function of position, so a seek lands on the same lights and the same steam.
- [gait.js](gait.js) works the walk out once from the kick: which legs each footfall brings down, where each foot is planted, and how far the hull has travelled. The sand lets go of a foot slowly, the leg is heaved up, and it falls on the beat. Where the kick rests for two bars the city keeps a slow march on the bar lines.
- [story.js](story.js) turns `info.sections` into acts, shots, weather and time of day, in bars. The climax is the last big entrance between 46% and 80% of the song. Sections with no `type` are read from how busy their bars are. Unmarked songs climax at 65%.
- [shots.js](shots.js) is the shot list: where the lens is, what it focuses on, and who stands where. [spots.js](spots.js) holds the places on the city they use.
- [light.js](light.js), [sky.js](sky.js) and [air.js](air.js) are the sun's colour and exposure by its height, a scattering sky with marched clouds, and the haze, storm front and lamps that everything else is lit by. [lens.js](lens.js) marches the blown sand and the storm wall, then adds focus, shafts, glare and the film curve. The sky and the lens began as [Murmuration's](../murmuration).
- [dunes.js](dunes.js) bakes a repeating tile of dunes on the GPU and draws it on nested grids round the camera.
- [kit.js](kit.js) builds solid shapes and bakes the shade between them; [matter.js](matter.js) is their one material; [clay.js](clay.js) sculpts soft ones from distance fields, and [cloth.js](cloth.js) hangs a cloth on them and lets it settle.
- [walker.js](walker.js) is the hull, legs and machinery. [city.js](city.js) is the town, and [lamps.js](lamps.js) every light in it. [market.js](market.js) is its palms, washing, awnings, jars and stalls. [relics.js](relics.js) is the dead walker and the far cities. [dust.js](dust.js) is plumes, smoke, storks and footprints.
- [people.js](people.js) places and moves everybody. They are sculpted in [lamplighter.js](lamplighter.js), [camel.js](camel.js) and [townsfolk.js](townsfolk.js), with the heads, hands and boots they share in [figure.js](figure.js). The lamplighter and the three camels nearest the lens are skinned to bones, and their feet stay where they are put. Townsfolk come in three levels of detail by distance. Carving them all takes a few seconds of work, so [studio.js](studio.js) shares the jobs in [sculpt.js](sculpt.js) between workers ([sculptor.js](sculptor.js)) before the scene opens.

Everything is built in code. There are no image or model files.

Run `node --test "src/caravan/*.test.js"` from the project root. In development, set `window.__where = { step: 110 * 16, sps: 15 / 170, playing: true }` to stand at a bar of Pressure Hull without starting audio, and `delete window.__where` to release it. `window.__view = { eye, look, fov }` moves the camera and `window.__calm = true` tries reduced motion. `__caravan.shot(1200, 900)` draws a frame and returns it as a JPEG data URL, `__caravan.bench()` times one in milliseconds with `__where` set, and `__caravan.state` shows the cast and the planned shots.
