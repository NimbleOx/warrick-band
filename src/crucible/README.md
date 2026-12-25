# Crucible

Open [Pressure Hull](http://localhost:5173/?view=crucible#pressure-hull) on the local preview. Drag to look around from wherever the camera is and double-click to let go. With reduced motion the camera holds one framing, the hammers rest and the sparks stay down, while the fires still answer the notes.

Hover over a machine to see which instrument works it. Click or tap to pin the name and follow the part through the song. Click or tap anywhere else to clear it.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources.

## The hall

A foundry inside a mountain of columnar basalt. A great bell is being cast at the centre, inside a mould of ten staves that stands on an island in a moat of molten metal. The river that feeds the moat runs from a pool under the falls on the back wall and out through the gate at the front, where the camera comes in. Three stepped tiers wrap round the bell like the seats of a theatre, open to the front, and each machine stands on the lip of one, facing the casting.

- [cast.js](cast.js) gives every recorded track a machine and a place to stand. The recorded instrument decides the family before the song's name for the part does. A solo piano is shared between three racks, one for each register.
- [score.js](score.js) reads the player's silent track recording in sixteenth notes. Each reading is a function of the position alone, so a seek lands on the same picture as playing up to it. A generative part can vary between the recorded take and live playback, so the live spectrum also drives the river, the embers and the heat haze.
- [route.js](route.js) plans the camera and the casting in bars. One camera key is placed on each phrase from `song.info.sections`, and the mould breaks on the last big entrance between 46% and 80% of the song. A section with a name but no `type` is judged by how busy the recording is there. A song with no sections peaks at 65%. A looping song lowers the mould again before it comes round to its opening shot.
- [hall.js](hall.js) builds the rock, the tiers and the floor. The river is not modelled: the floor shader looks down through the opening to the metal below it.
- [works.js](works.js) builds the machines from [iron.js](iron.js), one material for cold frames and glowing billets alike. [bell.js](bell.js) is the bell, its mould and the hoist. [air.js](air.js) is everything loose: sparks, embers, dust, steam, smoke and the shafts of daylight.
- [light.js](light.js) holds the lighting every material shares, and [lens.js](lens.js) the bloom, heat shimmer and tone mapping.

## Who plays what

| Track | Machine | What the notes do |
| --- | --- | --- |
| Kick, toms, timpani | Drop-hammer | The ram is let go in time to land on the note. Sparks fly from the billet, dust falls from the roof and the river surges. |
| Snare, claps, rim | Trip hammer | The helve is tripped by its wheel and each blow throws a fan of sparks towards the bell. |
| Hi-hats | Fire pot on a chain from the roof | Each tick pays out a link, jolts the pot and flares it. |
| Cymbals, shakers, risers | Steam valve | The handwheel turns a notch and a jet of steam goes up. |
| Other percussion | Rivet gun at the foot of the mould | Each hit sets the next rivet in the row. |
| Sub bass | Fall from a furnace mouth on the back wall | The fall widens while the note sounds. The river swells, brightens and lights the hall from below. |
| Mid bass (reese, wobble, electric bass) | Paddle wheel astride the moat | The wheel turns while the line plays and the metal churns. |
| Brass, stabs | Ladle on a hoist | Pitch sets how high the ladle hangs and so how far the metal falls. The ladle tips further the louder the note. |
| Strings, guitar, harp, plucks | Wire tower | Pitch raises the crosshead, so a high note is a long wire. The wires glow while the note sounds. |
| Mallets, bells, keyboards | Rack of ingot moulds | The pour travels along the rack to the bar for the pitch, long bars for low notes, and that bar lights. |
| Pads, organ, drones | Furnace | The door lifts with the pitch and the fire behind it breathes with the chord. |
| Voices, woodwind | Gas stacks | Breath becomes flame, and the pitch decides which pipes burn tallest. |
| Lead synths, arps, anything else | Tap on a mast | The carriage climbs with the tune and pours a thin stream. |

Every pour runs down a runner in the floor to the moat. The mould fills with the share of the song's notes played so far: heat shows at its joints up to that level. In the bar before the last big entrance the whole mould glows through its cracks. On the entrance the staves are hauled up to the roof and the bell is hoisted off its core, white at first. It cools through the last chorus and goes dark in the outro.

## Checking it

Run `node --test "src/crucible/*.test.js"` from the project root.

In development, set `window.__where = { step: 136 * 16, sps: 15 / 170, playing: true }` to see the mould break in Pressure Hull without starting audio. Use `delete window.__where` to release the override. `window.__view = { eye: [x, y, z], to: [x, y, z], fov }` looks from anywhere. `window.__crucible.shot(w, h)` draws frames on demand and returns a JPEG data URL, which helps when the preview pane is hidden and animation frames do not run.

On a slow GPU the scene steps its resolution down after a sustained dip below 28 frames a second while playing. A still frame keeps full resolution.

Everything is built in code: there are no image or model files.
