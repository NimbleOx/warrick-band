// Instruments and score playback for composed, finite songs. All musical choices
// (voicings, melodies, bass rhythms and section orchestration) live in the scores.
import * as Tone from "tone";
import { collector, everyStep, hit, label, lineAt, sectionAt, steps } from "./music.js";
import { roomImpulse } from "./room.js";
import { kit, loadSamples, sampler } from "./samples.js";

const PRESETS = {
  // Recorded (see samples.js). Their filters only follow the sections'
  // brightness; the recordings themselves already have the right tone.
  piano: { samples: "piano", release: .8, cutoff: 9000, ceiling: 10000, volume: 6.5 },
  felt: { samples: "piano", release: .8, cutoff: 2400, ceiling: 3200, volume: 6.5 }, // the same piano, darkened
  strings: { samples: "strings", attack: .45, release: 1.1, cutoff: 5000, ceiling: 7000, volume: -18 },
  guitar: { samples: "guitar-acoustic", release: .25, cutoff: 6000, ceiling: 7000, volume: -2, strummed: true }, // steel strings
  nylon: { samples: "guitar-nylon", release: .25, cutoff: 6000, ceiling: 7000, volume: -2, strummed: true },
  marimba: { samples: "marimba", release: .35, cutoff: 6000, ceiling: 7000, volume: 0 },
  vibes: { samples: "vibraphone", release: .8, cutoff: 6000, ceiling: 7000, volume: 0 },
  trumpet: { samples: "trumpet", attack: .01, release: .16, cutoff: 6000, ceiling: 7000, volume: -12.5 },
  horn: { samples: "horn", attack: .02, release: .3, cutoff: 5000, ceiling: 6000, volume: -12.5 },
  clarinet: { samples: "clarinet", attack: .02, release: .22, cutoff: 6000, ceiling: 7000, volume: -2.5 },
  violin: { samples: "violin", attack: .05, release: .45, cutoff: 6000, ceiling: 7000, volume: -2.5 }, // solo, for a soaring line
  bassGuitar: { samples: "bass-electric", release: .12, cutoff: 2400, ceiling: 2400, volume: -3 }, // electric bass, for bass:
  electric: { samples: "rhodes", release: .5, cutoff: 3800, ceiling: 5000, volume: -1 }, // a Rhodes electric piano
  wurli: { samples: "wurlitzer", release: .4, cutoff: 4200, ceiling: 5500, volume: -.5 }, // a Wurlitzer, reedier
  // Synthesized: sounds of their own (mallet, brass and reed are the machine
  // versions of marimba, trumpet and clarinet), or an instrument with no free
  // recordings (organ, a Hammond's drawbars: played: true gives it a player's feel)
  mallet: { fm: true, harmonicity: 3, index: 1.1, attack: .002, decay: .9, sustain: 0, release: .35, cutoff: 4600, volume: -3 },
  glass: { fm: true, harmonicity: 2.01, index: 3, attack: .005, decay: 1.8, sustain: .04, release: .8, cutoff: 4300, volume: -5 },
  reed: { wave: "triangle", attack: .035, decay: .15, sustain: .7, release: .22, cutoff: 3200, volume: -17 },
  brass: { wave: "sawtooth", attack: .025, decay: .2, sustain: .5, release: .16, cutoff: 1800, volume: -21 },
  organ: { wave: "custom", partials: [1, .55, .2, .35, 0, .1], attack: .012, decay: .1, sustain: .8, release: .18, cutoff: 2800, volume: -21, played: true },
  analog: { wave: "sawtooth", attack: .008, decay: .24, sustain: .35, release: .2, cutoff: 2600, volume: -21 },
  pluck: { wave: "triangle", attack: .003, decay: .28, sustain: .04, release: .2, cutoff: 3600, volume: -13 },
};

// Recorded drums: with sound.kit, each drum part plays a recording ("kit/hit",
// see samples.js). kit: true takes these; an object changes some of them, e.g.
// { rim: "hand-percussion/conga" }. Without it the drums are synthesized. Either
// way kickVolume, snareVolume, hatVolume, rimVolume and tomVolume set the levels.
const KIT = { kick: "drums/kick", snare: "drums/snare", hat: "drums/hat", rim: "drums/rim", tom: "drums/tom" };
const KIT_VOLUME = { kick: -4, snare: -23, hat: -24, rim: -23, tom: -10 };
const SYNTH_VOLUME = { kick: -13, snare: -16, hat: -25, rim: -23, tom: -19 };
const kitOf = (sound) => (sound.kit ? { ...KIT, ...(sound.kit === true ? {} : sound.kit) } : null);
const up = (note, semitones) => Tone.Frequency(note).transpose(semitones).toNote();
const grid = (text) => text.replace(/[\s|]/g, "");

// The room's tail in seconds, from a score's room (0-1, once Freeverb's
// roomSize): about as long as Freeverb rang, a little longer since this tail
// is smooth. ROOM_LEVEL leaves the reverb as loud as Freeverb was (the
// convolver scales its impulse well down, by about the same at every size);
// a score's roomVolume (dB) adjusts it.
const roomDecay = (size) => Math.max(.5, .12 / -Math.log10(Math.min(size, .95)));
const ROOM_LEVEL = 1.85;

// A player's feel. Played instruments (the recordings and the organ) land up to LATE milliseconds behind the beat, by a different amount
// every note, and no two notes are quite as loud. A recorded kit gets the same,
// its snare laying back the most. Synthesizers and drum machines keep their
// exact timing and only vary in loudness. hash() makes the feel the same on
// every playback and section jump; sound.feel scales it (0 turns it off).
const LATE = { lead: 14, chords: 10, accent: 8, bass: 6, kick: 3, snare: 8, hat: 6, rim: 6, tom: 6 };
function hash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Parts that take a preset name, and the preset each plays when the score
// doesn't say. "bass" is optional: without it the bass is the MonoSynth below;
// with it (bass: "piano", say) that preset plays the bass line.
const FALLBACK = { chords: "electric", lead: "reed", accent: "mallet", pad: "strings" };
const presetOf = (sound, part) => PRESETS[sound[part] ?? FALLBACK[part]];

/** Loads the recorded instruments a score's sound uses. */
export function loadArrangement(score) {
  const names = new Set(["chords", "lead", "accent", "pad", "bass"].map((part) => presetOf(score.sound, part)?.samples));
  for (const name of Object.values(kitOf(score.sound) ?? {})) names.add(name.split("/")[0]);
  names.delete(undefined);
  return Promise.all([...names].map(loadSamples));
}

function makeVoice(p, volume) {
  if (p.samples) return sampler(p.samples, { attack: p.attack, release: p.release, volume });
  const synthOptions = {
    oscillator: p.partials ? { type: "custom", partials: p.partials } : { type: p.wave ?? "sine" },
    envelope: { attack: p.attack, decay: p.decay, sustain: p.sustain, release: p.release, decayCurve: "linear" },
    volume,
  };
  if (p.fm) Object.assign(synthOptions, {
    harmonicity: p.harmonicity, modulationIndex: p.index, modulation: { type: "sine" },
    modulationEnvelope: { attack: .002, decay: .2, sustain: .1, release: .2 },
  });
  const synth = new Tone.PolySynth(p.fm ? Tone.FMSynth : Tone.Synth, synthOptions);
  synth.maxPolyphony = 24;
  return synth;
}

function instruments(options) {
  const { add, dispose } = collector();
  const out = add(new Tone.Gain(options.level ?? .85));
  out.connect(add(new Tone.Filter(30, "highpass").toDestination()));
  // The room's impulse is made once and kept, so it is there at once after a seek
  const room = add(new Tone.Convolver(roomImpulse(roomDecay(options.room ?? .7))));
  room.chain(add(new Tone.Gain(ROOM_LEVEL * Tone.dbToGain(options.roomVolume ?? 0))), out);
  const echo = add(new Tone.FeedbackDelay({ delayTime: options.delay ?? "8n.", feedback: options.feedback ?? .28, wet: 1 }));
  echo.chain(add(new Tone.Filter(2800, "lowpass")), add(new Tone.Gain(.2)), out);
  const send = (node, destination, amount) => node.connect(add(new Tone.Gain(amount).connect(destination)));
  const voices = {};
  for (const [part, pan] of [["chords", -.18], ["lead", .08], ["accent", .32], ["pad", -.08]]) {
    const p = presetOf(options, part);
    const synth = add(label(makeVoice(p, p.volume + (options[`${part}Volume`] ?? (part === "accent" ? -3 : 0))), part));
    const filter = add(new Tone.Filter({ frequency: p.cutoff, type: "lowpass", Q: .6, rolloff: -12 }));
    const panner = add(new Tone.Panner(pan));
    synth.chain(filter, panner, out);
    send(panner, room, part === "pad" ? .8 : .4);
    if (part === "chords" && options.chordEcho) send(panner, echo, options.chordEcho);
    if (part === "accent" || part === "lead") send(panner, echo, options.echo ?? .3);
    voices[part] = { synth, filter, cutoff: p.cutoff, ceiling: p.ceiling ?? 5500, played: Boolean(p.samples || p.played), strummed: p.strummed };
  }
  const bassGain = add(new Tone.Gain(1).connect(out));
  if (options.bass) {
    // A preset plays the bass line (a piano's left hand, say). Here bassVolume
    // adjusts the preset's volume, like leadVolume does for the lead.
    const p = presetOf(options, "bass");
    const synth = add(label(makeVoice(p, p.volume + (options.bassVolume ?? 0)), "bass"));
    const panner = add(new Tone.Panner(-.25));
    synth.chain(add(new Tone.Filter({ frequency: Math.min(p.cutoff, 5500), type: "lowpass", Q: .6, rolloff: -12 })), panner, bassGain);
    send(panner, room, .3);
    voices.bass = { synth, played: Boolean(p.samples || p.played) };
  } else {
    voices.bass = { synth: add(label(new Tone.MonoSynth({
      oscillator: { type: options.bassWave ?? "triangle" },
      filter: { type: "lowpass", Q: options.bassResonance ?? .6, rolloff: -24 },
      filterEnvelope: { attack: .005, decay: .15, sustain: .25, release: .12, baseFrequency: 140, octaves: 2, ...options.bassFilterEnvelope },
      envelope: { attack: .008, decay: .22, sustain: .45, release: .14 }, volume: options.bassVolume ?? -15,
    }).connect(bassGain), "bass")) };
  }
  const recorded = kitOf(options);
  const level = (part) => options[`${part}Volume`] ?? (recorded ? KIT_VOLUME : SYNTH_VOLUME)[part];
  const drums = {};
  if (recorded) {
    // One kit per part, so each has its own level; the hats stay a little dark
    for (const [part, name] of Object.entries(recorded)) {
      const [kitName, hitName] = name.split("/");
      const drum = add(kit(kitName, { volume: level(part) }));
      if (part === "hat") drum.chain(add(new Tone.Filter({ frequency: 7000, type: "lowpass", rolloff: -12 })), out);
      else drum.connect(out);
      drums[part] = (time, velocity) => drum.play(hitName, time, velocity);
    }
  } else {
    const kick = add(new Tone.MembraneSynth({ pitchDecay: .025, octaves: 5,
      envelope: { attack: .002, decay: .24, sustain: 0, release: .06 }, volume: level("kick"),
    }).connect(out));
    const snare = add(new Tone.NoiseSynth({ noise: { type: "pink" },
      envelope: { attack: .002, decay: .12, sustain: 0, release: .025 }, volume: level("snare"),
    }));
    snare.chain(add(new Tone.Filter(1000, "highpass")), add(new Tone.Filter(5200, "lowpass")), out);
    const hat = add(new Tone.NoiseSynth({ noise: { type: "white" },
      envelope: { attack: .001, decay: .035, sustain: 0, release: .015 }, volume: level("hat"),
    }));
    hat.chain(add(new Tone.Filter(3900, "highpass")), add(new Tone.Filter(6500, "lowpass")), out);
    const rim = add(new Tone.MembraneSynth({ pitchDecay: .006, octaves: 1.5,
      envelope: { attack: .001, decay: .05, sustain: 0, release: .02 }, volume: level("rim"),
    }));
    rim.chain(add(new Tone.Filter(600, "highpass")), out);
    const tom = add(new Tone.MembraneSynth({ pitchDecay: .04, octaves: 2,
      envelope: { attack: .003, decay: .18, sustain: 0, release: .04 }, volume: level("tom"),
    }).connect(out));
    for (const [name, drum] of Object.entries({ kick, snare, hat, rim, tom })) label(drum, name);
    drums.kick = (time, velocity) => kick.triggerAttackRelease("C1", .1, time, velocity);
    drums.snare = (time, velocity) => snare.triggerAttackRelease(.06, time, velocity);
    drums.hat = (time, velocity) => hat.triggerAttackRelease(.02, time, velocity);
    drums.rim = (time, velocity) => rim.triggerAttackRelease("G4", .02, time, velocity);
    drums.tom = (time, velocity) => tom.triggerAttackRelease("G2", .08, time, velocity);
  }
  return {
    add, dispose,
    played: (part) => voices[part].played ?? false,
    strummed: (part) => voices[part].strummed ?? false,
    recordedKit: Boolean(recorded),
    note(part, notes, length, time, velocity = .65) {
      if (notes && velocity > 0) voices[part].synth.triggerAttackRelease(notes, steps(length), time, Math.min(1, velocity));
    },
    drum(part, time, velocity) {
      drums[part](time, velocity);
      if (part === "kick") {
        bassGain.gain.cancelAndHoldAtTime(time);
        bassGain.gain.linearRampToValueAtTime(.52, time + .006);
        bassGain.gain.linearRampToValueAtTime(1, time + .085);
      }
    },
    mix(section, progress, remaining, time) {
      const brightness = (section.brightness ?? 1) + (section.open ?? 0) * progress;
      for (const part of ["chords", "lead", "pad"]) {
        voices[part].filter.frequency.rampTo(Math.min(voices[part].ceiling, voices[part].cutoff * brightness), steps(1), time);
      }
      out.gain.rampTo((options.level ?? .85) * Math.min(1, Math.max(0, remaining / 2)), steps(1), time);
    },
  };
}

// A score has named harmony/melody sequences, named grooves, and orchestration
// on info.sections. Each line has 16 tokens; '-' sustains and '.' rests. Bass
// grids use r=root, f=fifth, o=octave, n=next root and c=chromatic approach.
export function createArrangement(info, score) {
  const band = instruments(score.sound);
  const feel = score.sound.feel ?? 1;
  band.add(everyStep(({ time, bar, step }) => {
    if (bar >= info.length) return;
    const at = bar * 16 + step;
    // How late a part plays this step, and how much louder or softer
    const late = (part, played, salt) => (played ? feel * LATE[part] / 1000 * hash(at, salt) : 0);
    const vary = (spread, salt) => 1 + feel * spread * (2 * hash(at, salt) - 1);
    const s = sectionAt(info, bar);
    const sequence = score.harmony[s.harmony ?? "A"];
    const chordIndex = s.bar % sequence.length;
    const [root, ...chord] = sequence[chordIndex].split(" ");
    const nextRoot = sequence[(chordIndex + 1) % sequence.length].split(" ")[0];
    const position = bar + step / 16;
    const progress = (s.bar + step / 16) / s.bars;
    band.mix(s, progress, info.length - position, time);
    const groove = score.grooves[s.groove ?? "main"];
    const finish = s.bar === s.bars - 1;
    const fill = s.fill && finish && step >= 12;
    ["kick", "snare", "hat", "rim", "tom"].forEach((part, k) => {
      const pattern = (fill && groove.fill?.[part]) || groove[part];
      if (!pattern || !s.drums) return;
      const velocity = hit(pattern, (s.bar % 2) * 16 + step);
      if (velocity) {
        band.drum(part, time + late(part, band.recordedKit, 10 + k),
          velocity * s.drums * (part === "hat" && step % 4 ? .68 : .9) * vary(part === "hat" ? .12 : .06, 20 + k));
      }
    });
    // Pitched bass lines give a groove its own melody independent of the chords.
    if (s.bass && groove.bassLine) {
      const line = groove.bassLine[s.bar % groove.bassLine.length];
      const event = lineAt(line, step);
      if (event) band.note("bass", event.note, event.length * .86, time + late("bass", band.played("bass"), 1), s.bass * vary(.05, 2));
    } else if (s.bass) {
      const pattern = grid(groove.bass);
      const index = (s.bar * 16 + step) % pattern.length;
      const symbol = pattern[index];
      const note = { r: root, f: up(root, 7), o: up(root, 12), n: nextRoot, c: up(nextRoot, -1) }[symbol];
      if (note) {
        let duration = 1;
        while (index + duration < pattern.length && pattern[index + duration] === "-") duration++;
        band.note("bass", note, duration * .86, time + late("bass", band.played("bass"), 1), s.bass * vary(.05, 2));
      }
    }
    const comp = groove.comp;
    if (comp && s.chords) {
      const velocity = hit(comp, s.bar * 16 + step);
      if (velocity) {
        // Rolled attacks leave a little space around the bass and the kick. A
        // guitar strums back up on the off-beat eighths, top string first.
        const played = band.played("chords");
        const notes = band.strummed("chords") && step % 4 === 2 ? [...chord].reverse() : chord;
        const start = time + late("chords", played, 3);
        notes.forEach((note, i) => band.note("chords", note, s.chordLength ?? groove.chordLength ?? 3,
          start + i * (score.strum ?? .007) * (played ? vary(.4, 30 + i) : 1), velocity * s.chords * vary(.06, 40 + i)));
      }
    }
    if (s.pad && step === 0) band.note("pad", chord, 14.8, time, s.pad);
    const melody = score.melodies[s.melody];
    if (melody) {
      const event = lineAt(melody[s.bar % melody.length], step);
      if (event) {
        const note = s.octave ? up(event.note, s.octave * 12) : event.note;
        const part = s.melodyPart ?? "lead";
        const velocity = (s.lead ?? .75) * (step % 4 ? .87 : 1) * vary(.07, 4);
        const start = time + late("lead", band.played(part), 5);
        band.note(part, note, event.length * .91, start, velocity);
        if (s.double) band.note("accent", up(note, -12), event.length * .8, start + .012, s.double);
      }
    }
    // An independently composed answering line, when present, takes the place
    // of the arpeggio. Otherwise the arpeggio's period can cross bar lines.
    const answer = score.answers?.[s.answer];
    if (answer) {
      const event = lineAt(answer[s.bar % answer.length], step);
      if (event) band.note("accent", event.note, event.length * .85, time + late("accent", band.played("accent"), 6), (s.accent ?? .45) * vary(.06, 7));
    } else if (s.arp) {
      const pattern = score.arps[s.arp];
      const degree = pattern[(s.bar * 16 + step) % pattern.length];
      if (degree !== null) {
        const note = up(chord[degree % chord.length], 12 * Math.floor(degree / chord.length));
        const part = s.arpPart ?? "accent";
        band.note(part, note, score.arpLength ?? 1.6, time + late("accent", band.played(part), 6), (s.accent ?? .4) * (step % 4 ? .82 : 1) * vary(.06, 7));
      }
    }
  }));
  return band.dispose;
}
