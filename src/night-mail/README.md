# Night Mail

Open [Pressure Hull](http://localhost:5173/?view=night-mail#pressure-hull) on the local preview. A steam locomotive hauls the mail through the night at the song's tempo. Drag to look around from wherever the camera is and double-click to let go. With reduced motion the camera holds one shot ahead of the engine, the smoke stops whipping about and the lights respond gently.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources.

## What plays what

[cast.js](cast.js) gives every recorded track something of its own. A solo instrument's registers get a carriage each.

| Part | On the train |
| --- | --- |
| Melodic instruments | A carriage each, in the order they were recorded. Pitch picks the window, low notes at the tail end and high notes towards the engine, so a tune runs along the train. A lamp on the roof and the light thrown on the ground carry the family's colour: cream for keys, rose for strings, gold for brass, jade for woodwind, ice blue for mallets, honey for guitars, blue and violet for synths. More than ten share carriages by family, each keeping its own run of windows. |
| Kick | The exhaust: a harder blast from the chimney, a flare under the smoke and embers in it. A second and third kick blow dust from under the drivers, left and right. |
| Snare, rim, snap | Steam from the cylinder cocks (first track right, second left), then from under the cab. Every snare also strikes sparks from the driving wheels. |
| Clap | Sparks from the driving wheels, one side each if there are two. |
| Hi-hat | Rail joints: a ring of cold light runs back along the rails under the train. A second hat runs forward from the tail. |
| Crash, ride, open hat | The whistle, then the safety valves. |
| Toms, congas, shaker | Hand lamps on the gangways between carriages, a signal colour for each track, rippling back down the train. |
| Deepest bass | The fire: the firebox door, the glow under the ashpan and along the track bed, and the light under the smoke. |
| Other basses | Throw the smoke column from side to side as it leaves the chimney. |
| Pads and voices | Curtains of light in the sky, one colour each, which also tint the smoke trail from within. |

The live spectrum lights the country: the mids lift the sky and haze, the highs brighten the moon and set the stars twinkling, and the lows stoke the fire.

## How it is made

- [gear.js](gear.js) turns the drivers once a beat, so the train covers the same length of track every bar and a faster song is a faster train. Each beat finds the right-hand piston at the front of its stroke. The four exhaust beats of a turn fall on the sixteenths. The coupling rods, connecting rods, crossheads and valve gear are solved from the crank angle.
- [route.js](route.js) lays the line out from `song.info.sections`. The first section leaves a station. Builds climb through cuttings. Breakdowns go underground (for at most sixteen bars). The last big entrance between 46% and 80% of the song bursts from a short tunnel onto the viaduct, which sits on the tightest part of a long right-hand curve. Other sections alternate forest and moorland with a lake. The last section runs out across open country as the night ends. A song without sections peaks at 65%. A repeating song runs back into the station it left. The same file gives the land's height, which [air.js](air.js) mirrors for the shaders.
- [shots.js](shots.js) cuts the camera in bars. Each kind of country has its own run of shots (beside the wheels, ahead of the engine, standing by the line as the train passes, along the carriages, over the tender) and the viaduct gets the burst from the portal, then the whole train in view. A shot is a function of how far through it we are, so a seek lands in the middle of the right move.
- [score.js](score.js) reads the player's silent track recording into envelopes, four samples to a sixteenth. A generative part can vary between the recorded take and live playback.
- [locomotive.js](locomotive.js) and [carriages.js](carriages.js) draw the rolling stock from the shapes in [forge.js](forge.js). [train.js](train.js) stands it on the rails, lights the windows and lamps, and writes the strip of light that the land's shaders read.
- [smoke.js](smoke.js) draws the exhaust, steam and sparks. Nothing is simulated: where a puff is follows from when it left the engine, and how strong it is from what the drums were doing then.
- [land.js](land.js) draws the ground, track, trees and water around the camera. [works.js](works.js) builds the station, tunnels, viaduct, poles and signals. [sky.js](sky.js) draws the sky, which is also the train's reflection map. [lens.js](lens.js) blooms and grades the picture.

Everything is built in code. There are no image or model files.

Run `node --test src/night-mail/*.test.js` from the project root. In development, set `window.__where = { step: 136 * 16, sps: 15 / 170, playing: true }` to inspect the burst onto the viaduct in Pressure Hull without starting audio. Use `delete window.__where` to release the override. `window.__nightMail.shot(step, width, height)` draws one moment and returns it as a JPEG data URL, which works while the preview is hidden.
