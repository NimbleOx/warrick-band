# Ignition

Open [Gravity Well](http://localhost:5467/?view=ignition#gravity-well) on the local preview. A heavy rocket is counted down, launched and flown to orbit over the length of the song, with every stage of the flight placed on one of the song's sections. With reduced motion the camera holds one composition for the pad, one for the climb and one for orbit, with no shake.

The picker entry in [visualizers.js](../visualizers.js) loads [index.js](index.js) on demand through the shared `scene` loader. The module exports `createScene(canvas, feeds)` and returns `setSong`, `frame` and `dispose`. The picker owns the canvas and animation loop. The scene owns its WebGL resources.

## The flight

[flight.js](flight.js) turns `song.info.sections` into a flight plan in bars. The state of the flight is a function of song position alone, so a seek lands on the right moment with the right hardware attached.

| Event | When |
| --- | --- |
| Countdown | From the first bar. The service arms swing clear over the last bars before liftoff. |
| Ignition and liftoff | The first drop, chorus or peak in the first quarter of the song, otherwise the first full section. |
| Cloud deck, booster separation, fairing | Spread between liftoff and the final burn. Each takes the nearest section boundary. |
| Coast | Every breakdown, bridge or interlude in between, and the build that follows it. Engines off. |
| Core separation and final burn | The last big entrance. The upper stage lights as the sun reaches the limb. |
| Orbit | The outro. The engine cuts off, the payload separates and unfolds its solar wings. |

A song without sections flies the same sequence at fixed shares of its length. A repeating song flies it once per 64 bars, dips to black over the seam and reopens on the pad.

[camera.js](camera.js) builds the shot list from the plan: fixed shots around each event, cut on the bar, and cycles of pad, tracking, chase and onboard shots between them. [shots.js](shots.js) holds the camera positions.

## What each instrument plays

[cast.js](cast.js) gives every recorded track its own place by family, using the recorded instrument first and the part's name second. [score.js](score.js) bakes each track into attack, level and pitch envelopes in sixteenth notes.

| Family | Tracks | On screen |
| --- | --- | --- |
| Sub bass | sub, bass guitar, contrabass, a solo piano's left hand | The engines. Each track drives its own engines: flame length, brightness, nozzle glow and camera shake. Before ignition and on a coast it warms the nozzle throats. |
| Mid bass | reese, wobble, growl, acid | Shock diamonds (their spacing follows pitch) and turbulence in the flame. |
| Kicks | kick, bass drum, boom | A bright front that leaves the nozzles and runs down the exhaust, and a flash in the nozzles. |
| Snares | snare, clap, rim, snap | Thruster puffs, one quad per track. On the pad the same valves vent vapour. Loud hits shake ice off the tanks. |
| Hats | hats, ride, shaker, small percussion | White strobes on the vehicle, one per track, and the tower's level lights before liftoff. They also flicker the vapour. |
| Skins | toms, congas, bongos, timpani | Amber beacons on the vehicle, and the red lights on the tower and masts. |
| Washes | crash, cymbals, risers, sweeps | A collar of condensation that swells off the vehicle. |
| Struck and plucked | piano, guitar, harp, mallets, pizzicato, arps | Rings of lights on the stack, lowest instrument lowest. Pitch is a bright row that moves within the ring. The core, the upper stage and the payload each carry the same ten rings, so they survive staging. |
| Lines | leads, strings, brass, winds | Telemetry trails in the wake. Pitch is the trail's offset and each note travels down it. Strings are twin filaments, brass a band, winds beads, synths a hard line. |
| Pads and voices | pads, choirs, organs, drones | Glowing cells in the cloud deck, then airglow shells along the limb, the aurora and a class of stars each. |

When a family has more tracks than places, the extra tracks share a place with another of the same kind. The capacities are in `CAPACITY`. The live spectrum drives the floodlights and searchlights, the brightness of the stars and aurora, and stands in for the bass until the recording arrives.

## How it is drawn

- [sky.js](sky.js) is one full-screen shader for everything beyond the pad: the apron and coast, the cloud deck, the air from twilight to black, the planet's limb, city lights, the sun, airglow, aurora and stars. It is drawn from the camera's height in kilometres with single scattering, so the same picture carries the flight from the ground to orbit.
- [vehicle.js](vehicle.js) and [pad.js](pad.js) build the hardware from lathed profiles and boxes ([build.js](build.js)). [hull.js](hull.js) lights it all from the sun, the floodlights and the exhaust, and looks up every built-in light in one small texture that the score rewrites each frame.
- [plume.js](plume.js) marches the exhaust through three volumes: the flame with its shock diamonds, the thin envelope it swells into at height, and the fire turned along the flame trench. [smoke.js](smoke.js) is the column left behind. Each puff belongs to a height on the flight path.
- [effects.js](effects.js) and [trails.js](trails.js) are the strobes, beacons, thruster jets, collars, ice, vapour and telemetry trails.
- [lens.js](lens.js) scatters highlights, adds a streak from the hottest sources, exposes and grades. The exposure opens for the pad at night and closes for the engines and for daylight.

On slower GPUs the moving picture steps down in resolution after a sustained dip below 28 frames per second. Everything is built in code. There are no image or model files.

## Checking it

Run `node --test src/ignition/*.test.js` from the project root.

In development, `window.__where = { step: 136 * 16, playing: true }` holds the start of the final burn in Gravity Well without starting audio (`delete window.__where` releases it). `window.__ignition.shot(960, 720)` draws one frame and returns it as a JPEG data URL, `window.__ignition.plan` is the flight plan and `window.__ignition.cast` lists where each track went. `window.__look = { at: [x, y, z], to: [x, y, z], fov }` stands the camera anywhere near the pad.
