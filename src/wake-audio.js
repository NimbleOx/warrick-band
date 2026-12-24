// Getting sound out of a phone.
//
// A browser only lets a page make sound once it's been tapped, which
// Tone.start() sees to. An iPhone asks two more things:
//
//   · Sound a page makes itself (rather than through an <audio> element) is
//     treated like a game's: it's silent while the ring/silent switch is on
//     silent. A page can say it's a player instead (Safari on iOS 17 and
//     later). Before that the only way was to have an <audio> element playing,
//     so on an older iPhone a silent one is kept going.
//   · A phone call, the lock screen or a trip to another app leaves the page's
//     sound "interrupted", and it stays that way until it's asked to carry on,
//     which is only listened to from inside a tap.
import * as Tone from "tone";

const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let hush = null; // the silent <audio> an older iPhone needs

// A quarter of a second of silence, as a WAV file
function silence() {
  const frames = 2000; // at 8000 a second, one byte each
  const bytes = new Uint8Array(44 + frames).fill(128, 44); // 8-bit sound rests at 128
  const view = new DataView(bytes.buffer);
  const text = (at, letters) => [...letters].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + frames, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); // the size of what follows, which says: plain samples,
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); // one channel,
  view.setUint32(24, 8000, true); // 8000 a second,
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8 bits each
  text(36, "data");
  view.setUint32(40, frames, true);
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

function throughTheSilentSwitch() {
  if (navigator.audioSession) {
    try {
      if (navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback";
    } catch {
      // it stays as it was
    }
    return;
  }
  if (!apple || hush) return;
  hush = new Audio(silence());
  hush.loop = true;
  hush.setAttribute("x-webkit-airplay", "deny"); // nothing worth sending to a speaker across the room
  hush.play().catch(() => (hush = null)); // try again at the next tap
}

/**
 * Starts the page's sound, or starts it again. Call it from inside a tap or a
 * key press, before anything is awaited, and every time: a phone may have
 * stopped the sound since the last one. Resolves once it's running.
 */
export function wakeAudio() {
  throughTheSilentSwitch();
  return Tone.start();
}

/**
 * From now on, when a song should be sounding (`playing()` says) and the phone
 * has stopped the sound, coming back to the page or the next tap starts it again.
 * (Only then: starting it for nothing would stop the music of another app.)
 */
export function keepAudioAwake(playing) {
  const wake = () => {
    if (playing() && Tone.getContext().state !== "running") wakeAudio().catch(() => {});
  };
  for (const type of ["click", "touchend", "keydown"]) document.addEventListener(type, wake, { capture: true, passive: true });
  // Newer iPhones let it carry on without a tap; the older ones wait for one
  document.addEventListener("visibilitychange", () => !document.hidden && wake());
}
