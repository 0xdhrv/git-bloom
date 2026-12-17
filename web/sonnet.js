import { activity, randomSequence } from "./rhythm.js";

// Semitones, relative to a minor tonic. The raised seventh belongs
// only to the dominant. Inversions keep the inner voices close together.
const chords = {
  i: [0, 12, 15, 19, 26],
  VI: [-4, 12, 15, 20, 24],
  III: [3, 10, 15, 19, 22],
  VII: [-2, 14, 17, 22, 26],
  iv: [-7, 12, 15, 20, 24],
  ii: [2, 12, 17, 20, 26],
  V: [-5, 11, 17, 19, 26],
  sus: [-5, 12, 17, 19, 26],
};
const phrases = [
  ["i", "VI", "III", "VII"],
  ["i", "iv", "ii", "V"],
  ["VI", "III", "iv", "i"],
  ["ii", "sus", "V", "i"],
];

export function sonnet(frames, seed, duration) {
  const random = randomSequence(seed);
  const tonic = [45, 47, 48, 50, 52][Math.floor(random() * 5)];
  // Each quarter of history contributes a pitch target. Reuse those
  // targets in reverse when the violin takes over from the flute.
  const motif = [1, 2, 3, 4].map((quarter) => {
    const [, commits, items] =
      frames[Math.floor((quarter * (frames.length - 1)) / 4)];
    return (commits + items + Math.floor(random() * 3)) % 3;
  });
  const bar = 2.75;
  const bars = duration / bar;
  const progression =
    bars === 4
      ? ["i", "iv", "V", "i"]
      : bars === 8
        ? [...phrases[0], "iv", "ii", "V", "i"]
        : phrases.flat();
  // Keep the opening and cadence, varying the middle phrase by history.
  if (bars > 4 && random() > 0.5) progression.splice(1, 3, "III", "VII", "VI");
  const energy = activity(frames, bars);
  const maxItems = Math.max(1, ...frames.map((f) => f[2]));
  const notes = [];
  let previous = tonic + 27;
  for (let b = 0; b < bars; b++) {
    const chord = chords[progression[b]];
    const start = b * bar;
    const last = b === bars - 1;
    const turn = b >= bars / 2 && !last;
    const density = energy[b];
    const items = frames[Math.floor(((b + 1) * (frames.length - 1)) / bars)][2];
    const size = Math.sqrt(items / maxItems);
    const arc = Math.sin((Math.PI * (b + 0.5)) / bars);
    const strength =
      (0.55 + 0.32 * density + 0.13 * size) * (0.74 + 0.26 * arc);
    function add(voice, beat, pitch, gain, length, pan, attack) {
      const time = start + (beat * bar) / 8 + random() * 0.016;
      notes.push([
        time,
        tonic + pitch,
        gain * strength * (0.94 + random() * 0.12),
        length,
        pan,
        attack,
        voice,
      ]);
    }
    add("cello", 0, chord[0] - 12, 0.125, 2.94, 0.23, 0.17);
    for (let j = 1; j <= 3; j++) {
      if (!b && j === 2) continue;
      const entrance = last ? 0 : j * 0.09 + (0.4 - 0.4 * density);
      add(
        "strings",
        entrance,
        chord[j],
        0.034 + size * 0.012,
        3.08,
        (j - 2) * 0.48,
        0.34 + random() * 0.28,
      );
    }
    // The harp traces each chord, leaving gaps during quiet stretches.
    for (let j = 0; j < (last ? 4 : 8); j++) {
      if (j % 2 && random() > density * 0.85) continue;
      const degree = [1, 2, 3, 4, 3, 2, 1, 2][j];
      add(
        "harp",
        j,
        chord[degree] + (j === 6 ? 12 : 0),
        0.122 - j * 0.005,
        2.25,
        -0.38,
        0.005,
      );
    }
    const rhythm = last ? [0] : density > 0.65 ? [0, 2, 3, 5, 6] : [0, 3, 5];
    for (const [j, beat] of rhythm.entries()) {
      const choice = motif[turn ? 3 - j : j];
      const target =
        tonic + 23 + choice * 4 + (turn ? 2 : 0) + (b % 4 === 2 ? 2 : 0);
      const pitches = chord
        .slice(1)
        .flatMap((v) => [v, v + 12])
        .filter((v) => v >= 19 && v <= 36);
      const cost = (p) =>
        Math.abs(tonic + p - target) +
        0.52 * Math.abs(tonic + p - previous) +
        (tonic + p === previous ? 3 : 0);
      const note = last
        ? 24
        : b === bars - 2 && j === rhythm.length - 1
          ? 23
          : pitches.reduce((a, v) => (cost(v) < cost(a) ? v : a));
      previous = tonic + note;
      const hold = (((rhythm[j + 1] ?? 8) - beat) * bar) / 8;
      const breath = j === rhythm.length - 1 && !last ? 0.18 : 0;
      const lead = turn ? "violin" : "flute";
      add(
        lead,
        beat,
        note,
        (turn ? 0.1 : 0.112) * (j === 0 ? 1 : 0.86),
        hold + 0.08 - breath,
        turn ? -0.21 : 0.13,
        turn ? 0.12 : 0.062,
      );
    }
    if (turn && size > 0.45)
      add("flute", 4, chord[3] + 12, 0.046, 1.48, 0.34, 0.21);
  }
  return notes.sort((a, b) => a[0] - b[0]);
}

// Relative harmonic amplitudes for bowed, blown and plucked voices.
const spectra = {
  strings: [1, 0.47, 0.34, 0.18, 0.16, 0.12, 0.08, 0.054, 0.04, 0.03],
  violin: [1, 0.55, 0.32, 0.25, 0.19, 0.14, 0.11, 0.08, 0.06, 0.04, 0.02],
  flute: [1, 0.14, 0.07, 0.028, 0.01],
  cello: [0.82, 1, 0.54, 0.34, 0.17, 0.13, 0.09, 0.052, 0.04, 0.03, 0.016],
  harp: [1, 0.42, 0.24, 0.12, 0.075, 0.04, 0.02],
};

function hall(ctx, random) {
  const convolver = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, ctx.sampleRate * 2.5, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel);
    let low = 0;
    for (let i = Math.floor(ctx.sampleRate * 0.024); i < samples.length; i++) {
      low = 0.76 * low + 0.24 * (random() * 2 - 1);
      samples[i] = low * (1 - i / samples.length) ** 3;
    }
  }
  convolver.buffer = impulse;
  return convolver;
}

export function orchestra(ctx, master, notes, seed) {
  const random = randomSequence(seed ^ 0x728b);
  const waves = {};
  for (const [name, values] of Object.entries(spectra)) {
    waves[name] = ctx.createPeriodicWave(
      new Float32Array(values.length + 1),
      new Float32Array([0, ...values]),
    );
  }
  // Short filtered air and bow noise soften the onset of the tonal voices.
  const air = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = air.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  const room = hall(ctx, random);
  const wet = ctx.createGain();
  wet.gain.value = 0.52;
  room.connect(wet).connect(master);
  for (const [time, midi, level, length, pan, attack, voice] of notes) {
    const pluck = voice === "harp";
    const end = time + length;
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const envelope = ctx.createGain();
    const gain = envelope.gain;
    gain.setValueAtTime(0, time);
    gain.linearRampToValueAtTime(level, time + attack);
    if (pluck) gain.exponentialRampToValueAtTime(level * 0.3, time + 0.22);
    if (!pluck) {
      gain.linearRampToValueAtTime(
        level * (voice === "strings" ? 1.32 : 0.72),
        time + length * 0.52,
      );
      gain.linearRampToValueAtTime(
        level * 0.89,
        end - Math.min(0.52, length * 0.34),
      );
      gain.linearRampToValueAtTime(
        level * 0.12,
        end - Math.min(0.13, length * 0.1),
      );
    }
    gain.exponentialRampToValueAtTime(0.00001, end);
    const filter = ctx.createBiquadFilter();
    filter.Q.value = 0.25;
    filter.frequency.setValueAtTime(pluck ? 5800 : 1200, time);
    filter.frequency.exponentialRampToValueAtTime(
      pluck ? 750 : 4100,
      time + (pluck ? length : attack * 1.4),
    );
    envelope.connect(filter);
    filter.connect(master);
    filter.connect(room);
    if (voice !== "strings") {
      const noise = ctx.createBufferSource();
      noise.buffer = air;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = voice === "flute" ? 3900 : 2300;
      const transient = ctx.createGain();
      transient.gain.setValueAtTime(0, time);
      transient.gain.linearRampToValueAtTime(
        level * (voice === "flute" ? 0.18 : 0.09),
        time + attack * 0.6,
      );
      transient.gain.exponentialRampToValueAtTime(
        0.00001,
        time + (pluck ? 0.06 : 0.45),
      );
      noise.connect(band).connect(transient).connect(filter);
      noise.start(time, random() * 0.45, 0.5);
    }
    const offsets =
      voice === "strings" ? [-7, 0, 7] : voice === "violin" ? [-3, 3] : [0];
    const vibrato = ctx.createOscillator();
    const depth = ctx.createGain();
    vibrato.frequency.value = 4.6 + random() * 1.2;
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(
      pluck ? 0 : voice === "violin" ? 12 : 6,
      time + Math.min(length * 0.6, 0.42),
    );
    vibrato.connect(depth);
    vibrato.start(time);
    vibrato.stop(end);
    for (const cents of offsets) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(waves[voice]);
      osc.frequency.value = frequency;
      const detune = cents + random() * 2 - 1;
      osc.detune.setValueAtTime(detune + (pluck ? 3 : -9 * random()), time);
      osc.detune.linearRampToValueAtTime(detune, time + attack);
      depth.connect(osc.detune);
      const section = ctx.createGain();
      section.gain.value = 1 / Math.sqrt(offsets.length);
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan + cents * 0.04;
      osc.connect(section).connect(stereo).connect(envelope);
      osc.start(time + (voice === "strings" ? random() * 0.045 : 0));
      osc.stop(end);
    }
  }
}
