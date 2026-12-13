// Rhythm section for the bass-led scores. All clocks derive from the bar and
// sixteenth, including pickup notes, so a section can be cued on its own.
import * as Tone from "tone";
import { collector, everyStep, hit, label, lineAt, noteAt, sectionAt, steps } from "./music.js";
import { kit, loadSamples, sampler } from "./samples.js";
import { roomImpulse } from "./room.js";

const transpose = (note, n) => Tone.Frequency(note).transpose(n).toNote();
const pick = (bars, index) => bars[index % bars.length];
const sampleNames = (sound) => [
  "drums", sound.lead, sound.keys, sound.reply,
  ...(sound.hand ? ["hand-percussion"] : []),
  ...(sound.finger ? ["bass-electric"] : []),
];

export const preload = (sound) => Promise.all([...new Set(sampleNames(sound))].map(loadSamples));

// Eighth-note or sixteenth-note lines, one string per bar. A dash ties the
// previous cell, a dot leaves space. Return lengths in sixteenths either way.
function melodicEvent(line, step) {
  const stride = line.trim().split(/\s+/).length === 8 ? 2 : 1;
  if (step % stride) return;
  const event = lineAt(line, step / stride);
  if (event) return { note: event.note, length: event.length * stride };
}

// A chart row starts with the bass note, followed by the actual voicing.
// The sub stays in E1–Eb2. Octave pops and leaps belong to the upper layer.
function subPitch(note) {
  const midi = Tone.Frequency(note).toMidi();
  return Tone.Midi(28 + ((midi - 28) % 12 + 12) % 12).toFrequency();
}

function instruments(add, sound) {
  const out = add(new Tone.Gain(sound.gain).toDestination());
  const space = add(new Tone.Convolver(roomImpulse(sound.room, { bright: 5100 })));
  space.chain(add(new Tone.Filter({ type: "highpass", frequency: 230, rolloff: -24 })), add(new Tone.Gain(.85)), out);
  const delay = add(new Tone.FeedbackDelay({ delayTime: sound.delay ?? "8n.", maxDelay: 3, feedback: .29, wet: 1 }));
  delay.chain(add(new Tone.Filter(2700, "lowpass")), add(new Tone.Gain(sound.echo)), out);

  const drumBus = add(new Tone.Filter(9200, "lowpass").connect(out));
  const kitLevels = {
    kick: -11, snare: -6, ghost: -10, rim: -9, hat: -16, hatPedal: -17, hatOpen: -17, ride: -16,
    bell: -13, tom: -6, tomLow: -6, crash: -15, ...sound.drums,
  };
  // Panned parts keep their low end in the middle: a crossover at 220 Hz sends
  // it around the panner, so a low conga, harp or guitar string can't pull the
  // bottom of the mix to one side. Each half is two Butterworth sections, so
  // the halves add back up flat. Web Audio reads a lowpass or highpass Q in dB,
  // where Butterworth is -3.01; Tone.Filter refuses a negative Q, so these are
  // plain biquads.
  function panned(pan, destination) {
    const input = add(new Tone.Gain(1));
    const half = (type) => {
      const section = () => add(new Tone.BiquadFilter({ type, frequency: 220, Q: 20 * Math.log10(Math.SQRT1_2) }));
      const first = section(), second = section();
      first.connect(second);
      return [first, second];
    };
    const [lowIn, lowOut] = half("lowpass"), [highIn, highOut] = half("highpass");
    const panner = add(new Tone.Panner(pan));
    input.fan(lowIn, highIn);
    lowOut.chain(add(new Tone.Panner(0)), destination);
    highOut.chain(panner, destination);
    return { input, panner };
  }

  const drums = add(kit("drums", { levels: kitLevels }).connect(drumBus));
  const hand = sound.hand && add(kit("hand-percussion", { volume: sound.handLevel ?? -10 }));
  if (hand) hand.connect(panned(-.24, drumBus).input);
  const kick = add(label(new Tone.MembraneSynth({
    octaves: sound.sweep ?? 4, pitchDecay: sound.pitchDecay ?? .022, volume: -6,
    envelope: { attack: .002, decay: sound.tail, sustain: 0, release: .04 },
  }), "kick").connect(out));
  // Keep a short, tuned body under the sampled crack on the heavier snares.
  const snare = sound.shell && add(label(new Tone.MembraneSynth({
    octaves: .65, pitchDecay: .017, volume: -14,
    envelope: { attack: .0015, decay: .15, sustain: 0, release: .03 },
  }), "snare").connect(drumBus));
  const duck = add(new Tone.Gain(1).connect(out));
  const sub = add(label(new Tone.Synth({
    oscillator: { type: "custom", partials: [1, .16, .055] },
    envelope: { attack: .008, decay: .35, sustain: .88, release: .055, releaseCurve: "linear" },
    volume: sound.sub ?? -10,
  }), "sub").connect(duck));
  const edge = add(new Tone.Filter({ frequency: 550, type: "lowpass", rolloff: -24, Q: .62 }));
  edge.chain(add(new Tone.Filter(95, "highpass")), duck);
  const upper = sound.finger
    ? sampler("bass-electric", { volume: sound.bite, release: .075 })
    : new Tone.Synth({
        oscillator: sound.wave, volume: sound.bite,
        envelope: { attack: .006, decay: sound.decay ?? .28, sustain: sound.hold ?? .55, release: .055 },
      });
  add(label(upper, sound.finger ? "bass guitar" : "mid bass").connect(edge));

  // An electric guitar recorded straight from its pickups sounds like a synth
  // pluck until it goes through an amplifier. `amp` is one: a drive that makes
  // the notes sing and sustain, then a speaker, which passes little under
  // 110 Hz or over `top`. The drive sets its own output level whatever goes
  // in, so the part's level (db) comes after it and `input` only says how hard
  // the guitar hits the drive.
  function voice(name, db, pan, send, release, amp) {
    const player = add(label(sampler(name, { release, volume: amp ? amp.input ?? 0 : db }), name));
    const { input, panner } = panned(pan, out);
    if (amp) {
      player.chain(
        add(new Tone.Filter({ type: "highpass", frequency: 110, rolloff: -12 })),
        add(new Tone.Distortion({ distortion: amp.drive ?? .4, oversample: "4x" })),
        add(new Tone.Filter({ type: "lowpass", frequency: amp.top ?? 4000, rolloff: -24 })),
        add(new Tone.Volume(db)),
        input,
      );
    } else player.connect(input);
    panner.connect(add(new Tone.Gain(send).connect(space)));
    return { player, panner };
  }
  const keys = voice(sound.keys, sound.chordDb, -.23, .27, sound.release ?? .29);
  const lead = voice(sound.lead, sound.leadDb, .06, .36, .19, sound.amp);
  const reply = voice(sound.reply, sound.replyDb, .32, .32, .21);
  lead.panner.connect(delay);
  return { out, drums, hand, kick, snare, duck, sub, upper, edge, keys, lead, reply };
}

// Bass cells: r root, o octave, f fifth, t third, s seventh, n next root,
// c chromatic approach to it. The third, fifth and seventh are the ones the
// chart's voicing has: a flat fifth under a half-diminished chord, a sharp
// fifth under Bb/D, a major seventh under a major-seventh chord.
function bassPitch(symbol, root, chord, next) {
  const tonic = Tone.Frequency(root).toMidi();
  const has = (interval) => chord.some(n => (Tone.Frequency(n).toMidi() - tonic) % 12 === interval);
  const first = (...intervals) => intervals.find(has) ?? intervals[0];
  switch (symbol) {
    case "n": return next;
    case "c": return transpose(next, -1);
    case "t": return transpose(root, has(4) ? 4 : 3);
    case "r": return root;
    case "f": return transpose(root, first(7, 6, 8));
    case "s": return transpose(root, first(10, 11));
    case "o": return transpose(root, 12);
    default: throw new Error("Unknown bass cell " + symbol);
  }
}

const cymbals = new Set(["hat", "ride", "hatOpen", "bell"]);
const hands = new Set(["clap", "claps", "conga", "congaHigh", "congaLow", "shaker", "claves", "anvil", "woodblock"]);

export function perform(info, { sound, charts, beats, lines, bass, fills }, play) {
  const { add, dispose } = collector();
  const band = instruments(add, sound);
  const rows = Object.fromEntries(Object.entries(charts).map(([name, bars]) => [name, bars.map(bar => bar.split(" "))]));
  const row = (section, i) => pick(rows[section.chart], i);
  const end = info.length - 1;

  add(everyStep(({ time, bar, step }) => {
    if (bar > end) return;
    const s = sectionAt(info, bar);
    const b = s.bar;
    const [root, ...chord] = row(s, b);
    const last = b === s.bars - 1;
    const nextSection = info.sections[s.index + 1];
    const next = last && nextSection ? row(nextSection, 0)[0] : row(s, b + 1)[0];
    const position = (b + step / 16) / s.bars;
    const ending = bar === end;
    const fill = last && s.fill ? fills[s.fill] : null;
    const groove = beats[s.beat];
    const phase = b * 16 + step;
    const unit = steps(1);
    const level = s.level ?? 1;
    // Deterministic microtiming keeps a loose snare and crisp low end on seeks.
    const touch = .5 + .5 * Math.sin((bar * 16 + step) * 19.13);
    const brightness = s.cut + (s.rise ?? 0) * position;
    const pulse = sound.pulse?.(phase, b, s) ?? 1;
    band.edge.frequency.rampTo(brightness * pulse, unit * .88, time);
    if (ending) band.out.gain.rampTo(sound.gain * Math.min(1, (15 - step) / 10), unit * .85, time);

    function drum(name, velocity, offset = 0, rate = 1) {
      if (!velocity) return;
      const t = time + unit * offset;
      if (name === "kick") {
        band.kick.triggerAttackRelease(sound.tune, .16, t, velocity);
        const g = band.duck.gain;
        g.cancelAndHoldAtTime(t);
        g.linearRampToValueAtTime(.28, t + .005);
        g.linearRampToValueAtTime(1, t + Math.min(.108, unit * .92));
      }
      const late = name === "snare" ? sound.late : name === "kick" ? 0 : touch * .006;
      if (name === "snare" && band.snare) {
        band.snare.triggerAttackRelease(sound.shell, .086, t + late, velocity);
      }
      const player = hands.has(name) ? band.hand : band.drums;
      player.play(name, t + late, velocity, { rate: rate * (sound.rates?.[name] ?? 1) });
    }

    // Fills replace the last beats of the groove. Retain the bass pickup on
    // short fills, let the longer drum breaks take the whole foreground.
    const inFill = fill && step >= fill.from;
    if (!ending) {
      const pattern = inFill ? fill.hits : groove;
      for (const [name, grid] of Object.entries(pattern)) {
        const v = hit(grid, inFill ? step : phase);
        if (!v) continue;
        const accent = cymbals.has(name) ? (step % 4 === 2 ? .85 : .62) : name === "kick" ? .98 : .91;
        drum(name, v * accent * level * (.94 + .06 * touch));
      }
      if (s.crash && !phase) drum("crash", .76);
      if (s.lift && last && step === 8) band.drums.play("crash", time, .57, { reverse: unit * 8 });
    }

    function low(note, length, velocity = .91, glide = 0) {
      const dur = unit * length * .9;
      const pitch = subPitch(note);
      band.sub.triggerAttackRelease(pitch, dur, time, velocity);
      const top = sound.finger ? note : transpose(note, 12);
      const bend = glide ? [[0, glide * 100], [Math.min(.12, dur * .65), 0]] : undefined;
      if (sound.finger) band.upper.triggerAttackRelease(top, dur, time, velocity, { bend });
      else band.upper.triggerAttackRelease(top, dur, time, velocity);
      if (glide) {
        const slide = (node, hz) => {
          node.frequency.setValueAtTime(hz * 2 ** (glide / 12), time);
          node.frequency.exponentialRampToValueAtTime(hz, time + bend[1][0]);
        };
        slide(band.sub, pitch);
        if (!sound.finger) slide(band.upper, Tone.Frequency(top).toFrequency());
      }
    }

    if (!ending && s.bass && !(inFill && fill.from <= 8)) {
      const note = noteAt(pick(bass[s.bass], b), step);
      if (note) {
        const pitch = bassPitch(note.symbol, root, chord, next);
        const bend = note.length >= 3 && step === 0 && b % 4 === 2 ? sound.slide : 0;
        low(pitch, note.length, (s.weight ?? .95) * (note.length === 1 ? .76 : 1), bend);
      }
    }

    function strike(part, notes, length, velocity, offset = 0, bend) {
      band[part].player.triggerAttackRelease(notes, length * unit, time + unit * offset + .003 * touch, velocity, { bend });
    }
    function comp(grid, volume, roll = .008) {
      const n = noteAt(grid, step);
      if (!n) return;
      chord.forEach((pitch, i) => strike("keys", pitch, n.length * .91, volume * (n.symbol === "o" ? .51 : 1), i * roll / unit));
    }
    function sing(part, name, volume, shift = 0, delay = 0) {
      if (!name) return;
      const event = melodicEvent(pick(lines[name], b), step);
      if (!event) return;
      const pitch = shift ? transpose(event.note, shift) : event.note;
      let bend = part === "lead" && sound.scoop && event.length >= 4 ? [[0, -sound.scoop], [.065, 0]] : undefined;
      // A guitarist's vibrato on a held note: the string pushed up `vibrato`
      // cents and let back, about five times a second, starting once the
      // note has settled
      const held = event.length * .89 * unit;
      if (part === "lead" && sound.vibrato && held > .5) {
        bend ??= [[0, 0]];
        for (let t = .3, up = true; t < held; t += .095, up = !up) bend.push([t, up ? sound.vibrato : 0]);
      }
      strike(part, pitch, event.length * .89, volume * (step % 4 ? .9 : 1), delay, bend);
    }

    if (ending) {
      if (!step) {
        drum("kick", .87);
        low(root, 7);
        strike("keys", chord, 10, .64);
      }
      sound.coda?.({ step, drum, strike, chord });
    } else {
      play({ s, b, step, phase, chord, root, inFill, drum, low, comp, sing, strike, transpose });
    }
  }));
  return dispose;
}
