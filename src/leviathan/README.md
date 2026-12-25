# Leviathan

Open [Pressure Hull](http://localhost:5182/?view=leviathan#pressure-hull) on the local preview. Drag to look around the trench and double-click open water to reset. With reduced motion the camera and the schools hold their positions while the lights respond gently.

Hover over a coral colony to see its instrument. Click or tap to pin the name and follow the part through the song. Click or tap open water to clear it.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources.

- [score.js](score.js) reads the player's silent track recording in sixteenth notes. A generative part can vary between the recorded take and live playback. Live spectrum levels also drive the glow and breathing.
- [garden.js](garden.js) anchors one colony per recorded track in a crevice on the [reef](reef.js). [Instrument families](species.js) determine the form, including broad plates for sub bass, branching fans for strings and trumpet sponges for brass. The tips bend with pitch and flare at each attack, lighting the rock around the colony. Reversed hits without a recorded duration swell into the next bar.
- [schools.js](schools.js) steers three schools along separate paths. Pitch shifts the path, attacks accelerate the group and each tail leaves a short history of its actual positions.
- [dive.js](dive.js) arcs the camera around the reef and times the approach to the song's arrangement. The final major entrance between 46% and 80% of the song gets the closest shot. Unmarked songs peak at 65%. A repeating song uses the same 64 bars as the Band recording.

Run `node --test scripts/leviathan/*.test.mjs` from the project root. In development, set `window.__where = { step: 104 * 16, sps: 15 / 170, playing: true }` to inspect the start of Crush Depth in Pressure Hull without starting audio. Use `delete window.__where` to release the override.

## Distant canyon

[trench.webp](trench.webp) is the distant environment only. It was generated with the built-in imagegen tool and encoded as WebP at quality 92. The craft, creature, fish, reef, suspended particles and their motion are built in code.

<details>
<summary>Original image prompt</summary>

```text
Use case: stylized-concept
Asset type: Distant underwater environment matte painting for a real-time 3D game. Landscape 4:3 aspect ratio, full bleed.
Primary request: Cinematic ultra-detailed realistic view from within an IMMENSE deep-sea abyssal canyon, looking horizontally into open dark ocean many hundreds of meters underwater.
Composition: Entire central 70% of frame must be NEGATIVE SPACE of hazy luminous water to composite a real-time 3D creature later. Distant sheer craggy cliff faces and towering spires at the extreme left and right edges ONLY, barely visible through rich blue water fog. Fine suspended particles and sparse tiny distant silhouettes of schools of fish near the edges give epic scale.
Lighting: Dazzling shafts of cyan light cascade from an unseen source way high up at top center-left, hazy turquoise fading into bottomless rich inky navy dark below. Dark moody cinematic realism, exquisite volumetric lighting, high dynamic range, striking contrast, slight texture.
Exclude: No surface visible, no seabed, no sun disc, no characters or large creatures, no submarine, no objects in the middle, no text, no vignette.
```

</details>
