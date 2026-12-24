// Eclipse stages live players. An instrument's layers can share a station,
// while two independent lines on the same instrument need separate hands.
import { castBand } from "../lineup.js";
import { chords } from "../score.js";

// Keep the cached track view untouched. Band marks its working copies with
// playing techniques (bowed, plucked, short). The note arrays stay shared.
function stageTracks(tracks, song) {
  const description = song.info.description ?? "";
  const has = (sample) => tracks.some((t) => t.sample === sample);
  const clock = tracks.some((t) => t.name === "tockSynth");
  const prepared = [];
  for (const track of tracks) {
    const t = { ...track };
    if (!t.sample) {
      // Environmental sounds and mechanical noises don't need a performer.
      if (/^(drip|heart|clicker|scratchVoice)$/.test(t.name) || (t.name === "pop" && t.voice === "NoiseSynth")) continue;
      if (t.name === "chick" && has("guitar-nylon")) continue; // slap on the strings
      if (clock && /^(tickSynth|tockSynth|scratch|chime)$/.test(t.name)) continue;
      if (t.name === "knockSynth" && has("contrabass-pizz")) Object.assign(t, { kind: "notes", name: "bass slap" });

      // 'voice' also means a synth oscillator. Keep real choirs, vocal
      // hooks and call-and-response parts distinct from those oscillators.
      if (/^voices?$/i.test(t.name) && !/choir|singing|vocalist/i.test(description)) {
        t.name = /acid bass/i.test(description) ? "acid" : t.name === "voices" ? "chords" : "lead";
      }
      if (t.name === "chop" && /vocal[ -]chop/i.test(description)) t.name = "vocal";
      if (t.name === "flute") t.sample = "flute";
      if (t.name === "siren") t.name = "pad siren";
      if (/^log(Body|Knock)$/.test(t.name)) Object.assign(t, { kind: "notes", name: "log bass" });
      if (t.name === "answer" && song.info.tags?.includes("rhythm-section")) t.name = "bass answer";
    }
    prepared.push(t);
  }
  return prepared;
}

function single(part, events, index) {
  const tracks = [...new Set(events.map((event) => event.from))];
  const id = index ? `${part.id}-${index + 1}` : part.id;
  return { ...part, id, players: 1, tracks, notes: events };
}

// Separate players have separate entrances, rests and light cues. Give
// the lead the top line and the lower players the harmonies as they enter.
function section(part, sps) {
  if (part.players === 1) return [part];
  const lines = Array.from({ length: part.players }, () => []);
  for (const chord of chords(part.notes, sps)) {
    const notes = chord.notes.sort((a, b) => b.midi - a.midi);
    const count = Math.min(lines.length, notes.length);
    for (let i = 0; i < count; i++) {
      lines[i].push(notes[Math.round(i * (notes.length - 1) / Math.max(1, count - 1))]);
    }
  }
  return lines.filter((line) => line.length).map((notes, i) => single(part, notes, i));
}

// The recorder combines two marimbas built by the same helper into
// 'bars'. The first pattern is on the sixteenth, the second can slip
// behind it. Keep the low pulses on the first player's other mallet.
function marimbas(part) {
  const left = [], right = [];
  let last = -1;
  for (const note of part.notes) {
    if (note.from.name !== "bars") {
      left.push(note);
      continue;
    }
    const step = Math.floor(note.start + 0.001);
    (last === step || note.start - step > 0.001 ? right : left).push(note);
    last = step;
  }
  return [left, right].filter((notes) => notes.length).map((notes, i) => single(part, notes, i));
}

function split(part, key) {
  const lines = new Map();
  for (const note of part.notes) {
    const name = key(note.from);
    if (!lines.has(name)) lines.set(name, []);
    lines.get(name).push(note);
  }
  return [...lines.values()].map((notes, i) => single(part, notes, i));
}

function percussion(part, kit) {
  // A machine clap on the backbeat belongs with the kit's snare.
  // Without a kit (e.g. palmas and cajón), give the claps their own hands.
  const shaker = part.hits.filter((hit) => hit.target === "shake");
  const claps = part.hits.filter((hit) => hit.target === "clap");
  let hands = part.hits.filter((hit) => hit.target !== "shake" && hit.target !== "clap");
  // A lone electronic bell can be covered by the kit's ride bell.
  if (kit && hands.length && hands.every((hit) => hit.from.name === "handBell")) {
    kit.hits.push(...hands);
    kit.hits.sort((a, b) => a.start - b.start);
    kit.tracks.push(...new Set(hands.map((hit) => hit.from)));
    hands = [];
  }
  if (kit && claps.length) {
    for (const hit of claps) hit.target = "snare";
    kit.hits.push(...claps);
    kit.hits.sort((a, b) => a.start - b.start);
    kit.tracks.push(...new Set(claps.map((hit) => hit.from)));
  }
  const out = [];
  for (const [id, hits] of [["percussion", hands], ["shaker", shaker], ["claps", kit ? [] : claps]]) {
    if (hits.length) out.push({ ...single(part, hits), id, label: id, hits, notes: [] });
  }
  return out;
}

function combine(player, other) {
  player.tracks.push(...other.tracks);
  player.notes = player.notes.concat(other.notes).sort((a, b) => a.start - b.start);
}

export function castEclipse(tracks, song) {
  const sps = 15 / song.info.bpm;
  // Separate a second bass guitar before octave doubling is folded into
  // the main part. Muting a single instrument alone is not a second part.
  const prepared = stageTracks(tracks, song);
  const answering = (t) => t.sample === "bass-electric" && /^(muted|answer)$/.test(t.name);
  const duet = prepared.some((t) => t.sample === "bass-electric" && !answering(t)) && prepared.some(answering);
  const parts = castBand(duet ? prepared.filter((t) => !answering(t)) : prepared);
  if (duet) {
    for (const player of castBand(prepared.filter(answering))) parts.push({ ...player, id: "second-bass" });
  }
  const find = (id) => parts.find((p) => p.id === id);
  const kit = find("drums");
  const lead = find("synth-lead");
  const pad = find("synth-chords");
  const upright = find("upright");
  const bass = find("bass-synth");
  // A sustained pad can sit on the lower half of a lead player's board.
  // Leave rhythmic chord parts and distinct keyboard instruments alone.
  if (lead && pad?.model === "synth" && pad.tracks.every((t) => /pad/i.test(t.name))) {
    combine(lead, pad);
    parts.splice(parts.indexOf(pad), 1);
  }
  if (upright && bass?.tracks.every((t) => t.name === "sub")) {
    // The bowed bass's sub layer follows the bow. Keep the acoustic
    // fingering rather than asking the player to jump octaves.
    upright.tracks.push(...bass.tracks);
    parts.splice(parts.indexOf(bass), 1);
  }

  const players = parts.flatMap((part) => {
    if (part.role === "percussion") return percussion(part, kit);
    if (part.role === "guitar") return split(part, (t) => /^(lead[A-Z]?|strummer)$/.test(t.name) ? t.name : "rhythm");
    if (part.id === "marimba" && part.tracks.some((t) => t.name === "lowMarimba")) return marimbas(part);
    if (part.id === "clarinet" || (part.role === "voice" && part.tracks.every((t) => /^voice[A-Z]$/.test(t.name)))) {
      return split(part, (t) => t.name);
    }
    if (part.role === "wind" || part.role === "voice") return section(part, sps);
    if (part.role === "strings" && part.notes.every((n, i) => !i || (n.start - part.notes[i - 1].start) * sps >= 0.035)) {
      // A single ostinato shouldn't produce two identical bow strokes.
      const role = part.notes.some((n) => n.midi < 55) ? "cello" : "violin";
      return [{ ...part, role, label: role, players: 1 }];
    }
    return [part];
  });

  // A trumpet can take a mute during a rest. Don't double the solo onto
  // the other brass players or make a third trumpeter wait for one passage.
  const muted = players.find((p) => p.id === "trumpet-harmon");
  const trumpet = players.find((p) => p.id === "trumpet");
  if (trumpet && muted && !muted.notes.some((m) => trumpet.notes.some((n) => m.start < n.start + n.length && n.start < m.start + m.length))) {
    combine(trumpet, muted);
    trumpet.changeMute = true;
    players.splice(players.indexOf(muted), 1);
  }
  return players;
}
