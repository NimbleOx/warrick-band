# Orrery

Open [Glacier Heart](http://localhost:5173/?view=orrery#glacier-heart) on the local preview. A brass astronomical clock the size of a chapel stands in a stone rotunda, lit from five lancets high in the back wall and by lanterns. Every recorded track drives one mechanism, so the rhythm section and every melody can be followed at once. Drag to look round the machine and double-click to reset. With reduced motion the camera holds one composition and the hammers, wires and pendulum keep still while the chimes and lamps still light.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and the animation loop. The scene owns its WebGL resources and rebuilds its environment map if the context is lost and restored.

## What plays what

[cast.js](cast.js) sorts the tracks into families by the recorded instrument first, then by the name the song gave it. Each family is a different kind of mechanism:

| Family | Mechanism |
| --- | --- |
| Kick | The great pendulum behind the machine. It reaches the end of a swing on every kick, and its shadow crosses the stair. A second kick layer becomes a trip hammer. |
| Snare, claps, rims, toms, congas, timpani | Trip hammers on bronze bowls, on the floor either side of the stair. |
| Hats, shakers, triangles, other small percussion | Escape wheels that advance one tooth for every hit while the anchor rocks. |
| Cymbals, gongs, risers | Hung gongs that ring on. A reversed cymbal glows up to its hit. |
| Bass | The heavy outer rings. A furnace port for each pitch glows slowly behind them while the note is held. |
| Piano and other keys | A ring of steel rods. |
| Bells, mallets, synth leads | A ring of hung bells. |
| Strings, guitars, harps | A ring of wires, plucked so they shake. |
| Brass and winds | A ring of copper tubes. |
| Pads, voices, organs, long bowed notes | The armillary rings round the core. They glow with the level and lean with the chord. |

The rings step down and outwards from the highest part to the bass. Each row of chimes runs from its lowest note on the left to its highest on the right, tallest to shortest, and a hammer is drawn back before each note so that it lands on it. A ring's gear turns to where the song's clock stood when its part last played: it ticks with its own rhythm, neighbours turn opposite ways, and a part that comes back after a rest spins to catch up. A solo piano fills three rings by register.

## The clock, the alignment and the camera

[timing.js](timing.js) keeps the song's time in bars, so a seek goes straight to the right picture.

- Each ring carries a planet. The planets turn at different whole numbers of revolutions and meet down the front of the stair at the alignment: the last drop, chorus, peak or final section that starts between 46% and 80% of the song (65% when no section is marked, and for a loop). The rings slow into line over four bars, the armillary rings come upright, and the core opens on the small sun the machine was tracking. They hold through that section, then move on and the core closes.
- The camera follows a path of eleven shots. Those before the alignment move to the nearest section start. It is square on for the alignment and ends on its opening composition, which a loop returns to every 64 bars.

[score.js](score.js) reads the silent recording in sixteenth notes: for each chime, the time since and until its strikes and whether a note is held. [motion.js](motion.js) turns those into the hammer stroke, the glow and the pendulum's swing. All are functions of position. Only the gears' catching up and the slow glows are smoothed from frame to frame.

The live spectrum is the ambient light: the low end brightens the lanterns, the middle the shafts of daylight, and the top the window glass and the dust.

## Files

- [machine.js](machine.js) builds the stair, rings, chimes, armillary, core, pendulum and drums for a song's cast and moves them. Chimes, hammers and drums are instanced. A song's machine is disposed when the next is built.
- [hall.js](hall.js) is the rotunda: floor, wall, columns, windows, lanterns, the shafts and the dust. An unseen wall with the lancets cut out of it stands in the sun's way, so one shadow map gives the window light on the floor and the pendulum's shadow.
- [kit.js](kit.js) has the shared metal shader (wear painted in each part's own space), the gear and lathe helpers and the halos.
- [lens.js](lens.js) renders in half-float, blooms the brightest light and grades the picture.

Everything is built in code. There are no image or model assets.

If the picture falls below 28 frames a second for a sustained spell while playing, the scene steps its resolution down, as Event Horizon does.

## Checking it

Run `node --test src/orrery/logic.test.js` from the project root.

In development the scene adds `window.__orrery`:

- `window.__where = { step: 80 * 16, sps: 15 / 150, playing: true }` pins the transport at bar 80 without starting audio. `delete window.__where` releases it.
- `__orrery.shot(960, 720)` draws that moment and returns a JPEG data URL, whether or not the tab is visible. A fourth argument of `true` draws it with reduced motion.
- `window.__view = { azimuth, elevation, distance, look, side, fov }` overrides the camera.
- `__orrery.layout` lists the cast: `tiers`, `rings`, `stations` and `pendulum`.
- `__orrery.play({ ...song, info: { ...song.info, length: undefined, sections: undefined } })` shows a song as a 64-bar loop. No song in the songbook loops at present.
- `__orrery.time()` gives the milliseconds one frame takes.
