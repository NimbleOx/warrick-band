# Ten Thousand Lanterns

Open [Starfall Overture](http://localhost:5173/?view=lanterns#starfall-overture) on the local preview. A river town on festival night: every recorded note lets a paper lantern go, the drums are fireworks over the water, and nothing leaves the sky, so by the last bar it holds the whole song. Drag to look around and double-click to let go. With reduced motion the camera holds one wide frame, the lanterns stop swinging and the fireworks glow instead of flashing.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources and frees them all in `dispose`.

- [score.js](score.js) reads the player's silent track recording once, in song seconds: one lantern for each pitched note, one firework for each drum hit, and envelopes for the river. A generative part can vary between the recorded take and live playback. The live spectrum drives the glow of the lamps, the windows and the mist.
- [families.js](families.js) sorts the parts. The recorded instrument decides the paper, and a synthesizer goes by the name the song gave it.
- [plan.js](plan.js) is the town plan: the river, four bridges, the hill, and the spot on a quay, bridge, boat or barge where each part stands. Low instruments take the barges.
- [flight.js](flight.js) says where a lantern is from its note and the song's position alone. It leaves at four metres a second and eases off at the height of its pitch, drifts up the river on the breeze for the rest of the song, and cools from a bright flame to an ember so the newest notes are the brightest. The vertex shader in [lanterns.js](lanterns.js) is written from the same constants, so nothing is simulated and a seek lands on the right sky at once.
- [director.js](director.js) moves the camera in bars. The intro walks the quay, builds rise over the roofs, breakdowns skim the water, and the last big entrance between 46% and 82% of the song is the pull-back: up the river and down near the water, where the lanterns pass overhead and the whole sky stands over its reflection. The outro tilts up and lets the lanterns go into the stars. A song with no marked sections follows the same arc by proportion.
  A shot can also carry a focus distance and an opening for the lens, so the quay opens with the crowd soft in front and racks to the bridge.
- [town.js](town.js) builds the town in 60 m blocks: tiled roofs, framed windows, shopfronts, balconies and the stone bridges. [models.js](models.js) models what repeats (the crowd, trees, boats, stalls, lamp posts) and [props.js](props.js) scatters it. [papers.js](papers.js) holds the ten lanterns as solid models. All of it is made with the small modelling kit in [mould.js](mould.js).
- [city.js](city.js) is the material they share: tile, timber, plaster, stone, cloth and wet paving, lit by the moon with a shadow map drawn once, by the street lamps, by the shops, by every shell, and by the lanterns overhead. [aura.js](aura.js) draws all the lanterns from above into a small map, which is how a stream of them colours the roofs, the quay and the mist below it.
- [water.js](water.js) mirrors the scene in the river with a second, half-size pass and breaks it up through ripples that the bass steepens. [air.js](air.js) has the smoke the shells leave, the petals and embers near the camera, and the shadows the street lamps throw. [lamps.js](lamps.js), [fireworks.js](fireworks.js) and [sky.js](sky.js) are the fixed lights, the drums and the night.
- [lens.js](lens.js) is the camera's glass: contact shadows, focus, bloom, a faint sideways flare, a film curve and grain.

## Detail and speed

The whole model is about 1.3 million triangles, of which a frame draws 1.1 to 1.8 million with the reflection counted, in about 300 draw calls. The detail goes where the camera is:

- A block of the town shows its modelled windows, tiles and shopfronts within 105 m and a plain shell beyond that and in the river.
- Each person, tree, boat, stall and post has three models, chosen every frame by distance.
- A lantern is a flat card until it is about 25 pixels across, then a light model, then the full one from 105 pixels. The cards and the models follow the same flight path, so the change does not show.

On the Apple laptop it was built on, a 1.9 megapixel frame takes 5 to 13 ms, the longest in the pull-back. If frames drop below 28 a second the picture gets smaller in steps, then the contact shadows and the focus go and the detailed models come in closer.

## What each part becomes

| Part | In the scene |
| --- | --- |
| Bass, sub, reese | Broad red drum lanterns from the barges; the river ripples and the floating lamps swell with them |
| Piano, Rhodes, organ | Tall cream sky lanterns |
| Guitar, harp, plucks | Amber bells |
| Violin, cello, string sections | Rose globes |
| Horns, trumpet, trombone, sax | Saffron hexagons |
| Flute, clarinet, reeds | Slim jade tubes |
| Vibraphone, marimba, bells, timpani | Turquoise diamonds |
| Pads, choirs, voices | Violet bulbs |
| Synth leads and anything else | Magenta cubes |
| Kick, toms | Shells that break over the water below the main bridge and light the town |
| Crash, gong | A wide gold willow high over the river |
| Snare, clap, rim | Crackling bursts over the two banks |
| Hats, shakers, small percussion | Firecrackers running along the bridge parapets |

A second part of the same family flies the same shape in a neighbouring shade. Each part's unlit lanterns wait in a row where it stands and brighten as it plays. Higher notes rise higher (scaled to the song's own range) and longer notes are larger and brighter.

## Looping songs

A song with no `length` repeats every 64 bars. The pass before is drawn again above the new one, rising and thinning out from its oldest lantern to its newest, so the seam cannot be seen, and the camera comes home to its first frame. No song in the book loops at present: in development `__lanterns.asLoop()` hears the current one as a loop.

## Checking it

Run `node --test src/lanterns/*.test.js` from the project root. In development, set `window.__where = { step: 86 * 16, sps: 15 / 92, playing: true }` to hold Starfall Overture in its pull-back without starting audio, and `delete window.__where` to release it. `window.__view = { eye, aim, fov, focus, aperture }` places the camera by hand. `__lanterns.shot(w, h, calm)` draws one frame on demand and returns it as a JPEG data URL (the preview pane does not always run frames), and `__lanterns.state()` reports the parts, their places, the storyboard and what the renderer is holding. `__lanterns.stepDown(0.64)` shows the picture a slow machine gets.

The town, the lanterns, the water and the sky are built in code. There are no image or model files.
