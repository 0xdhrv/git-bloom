import { sonnet, orchestra } from "./sonnet.js";
import { activity, randomSequence } from "./rhythm.js";

export const styles = {
  classic: "Classic",
  sonnet: "Sonnet",
  lofi: "Lo-fi",
  ambient: "Ambient",
};

// Bass and four voices relative to C. Keep the upper parts close between
// chords so the inner lines move by step through the cadence.
const classic = [
  [0, 16, 19, 23, 26], // Cmaj9
  [-1, 14, 19, 21, 26], // Gadd9/B
  [-3, 12, 16, 19, 23], // Am9
  [-5, 12, 16, 19, 23], // Cmaj7/G
  [-7, 12, 16, 19, 21], // Fmaj9
  [-3, 12, 16, 19, 24], // Am7
  [2, 17, 21, 24, 28], // Dm9
  [-5, 17, 19, 23, 26], // G7
];
const lofi = [
  [-7, 12, 16, 21, 28],
  [-8, 14, 19, 23, 26],
  [-3, 12, 16, 19, 23],
  [-5, 12, 16, 21, 26],
];

export function compose(frames, seed, duration, style = "classic") {
  if (style === "sonnet") return sonnet(frames, seed, duration);
  const random = randomSequence(seed);
  const bars = duration / 2.75;
  const steps = bars * 8;
  const pulse = activity(frames, steps - Math.round((steps * 135) / 1320));
  const root = [46, 48, 50, 51][Math.floor(random() * 4)];
  const notes = [];
  const ambient = style === "ambient";
  const beat = style === "lofi";
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 2.75;
    const final = bar === bars - 1;
    const chord = final
      ? [0, 16, 19, 24, 26]
      : beat
        ? lofi[bar % 4]
        : bar === bars - 2
          ? classic[7]
          : bars === 4 && bar === 1
            ? classic[4]
            : classic[bar % 8];
    notes.push([start, root + chord[0], 0.16, 3.8, 0, 0.045]);
    for (let j = 1; j < chord.length; j++) {
      notes.push([
        start + j * (beat ? 0.013 : 0.043),
        root + chord[j],
        0.065 + random() * 0.02,
        ambient ? 5.8 : 3.6,
        (j - 2.5) * 0.3,
        ambient ? 0.6 : 0.015,
      ]);
    }
    for (let j = 0; j < 8; j++) {
      if (final && j >= 4) break;
      const i = bar * 8 + j;
      const level = pulse[i] ?? 0;
      if (j % 4 && random() > level * (ambient ? 0.32 : 0.82)) continue;
      const time = start + (j * 2.75) / 8 + (beat && j % 2 ? 0.052 : 0);
      const items =
        frames[
          Math.min(frames.length - 1, Math.floor((time * 1320) / duration))
        ][2];
      const degree = 1 + ((Math.floor(random() * 4) + items) % 4);
      const pitch = root + chord[degree] + (j % 4 ? 12 : 0);
      notes.push([
        time,
        pitch,
        0.065 + 0.06 * level,
        ambient ? 3.4 : 1.55,
        random() - 0.5,
        ambient ? 0.22 : 0.007,
      ]);
    }
  }
  return notes;
}

function percussion(context, master, seed, duration) {
  const random = randomSequence(seed);
  const noise = context.createBuffer(1, 9600, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * random() - 1;
  for (let i = 0; i < (duration / 2.75) * 8 - 4; i++) {
    const time = (i * 2.75) / 8 + (i % 2 ? 0.052 : 0);
    const kick = i % 8 === 0 || i % 8 === 5;
    const snare = i % 4 === 2;
    const node = kick
      ? context.createOscillator()
      : context.createBufferSource();
    const filter = context.createBiquadFilter();
    if (kick) {
      node.frequency.setValueAtTime(125, time);
      node.frequency.exponentialRampToValueAtTime(46, time + 0.09);
    } else node.buffer = noise;
    filter.type = kick ? "lowpass" : "bandpass";
    filter.frequency.value = kick ? 250 : snare ? 1600 : 6800;
    const gain = context.createGain();
    gain.gain.setValueAtTime(
      kick ? 0.22 : snare ? 0.093 : 0.03 + random() * 0.018,
      time,
    );
    gain.gain.exponentialRampToValueAtTime(
      0.00001,
      time + (kick ? 0.32 : snare ? 0.18 : 0.06),
    );
    node.connect(filter).connect(gain).connect(master);
    node.start(time);
    node.stop(time + 0.34);
  }
}

export async function score(frames, seed, duration, style = "classic") {
  const context = new OfflineAudioContext(2, duration * 48000, 48000);
  const master = context.createGain();
  const inputLevel = style === "sonnet" ? 1 : 1.5;
  master.gain.value = inputLevel;
  master.gain.setValueAtTime(inputLevel, duration - 1);
  master.gain.linearRampToValueAtTime(0, duration);
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.ratio.value = style === "sonnet" ? 2 : 5;
  master.connect(compressor).connect(context.destination);
  if (style === "sonnet") {
    orchestra(context, master, sonnet(frames, seed, duration), seed);
    const buffer = await context.startRendering();
    let peak = 0;
    for (let i = 0; i < 2; i++) {
      const channel = buffer.getChannelData(i);
      for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
    }
    const scale = 0.83 / Math.max(0.01, peak);
    for (let i = 0; i < 2; i++) {
      const channel = buffer.getChannelData(i);
      for (let j = 0; j < channel.length; j++) channel[j] *= scale;
    }
    return buffer;
  }
  const tone = context.createBiquadFilter();
  tone.frequency.value =
    style === "lofi" ? 1400 : style === "ambient" ? 2300 : 6300;
  tone.connect(master);
  const echo = context.createDelay();
  echo.delayTime.value = 0.515625;
  const feedback = context.createGain();
  feedback.gain.value = style === "ambient" ? 0.42 : 0.18;
  echo.connect(feedback);
  feedback.connect(echo);
  feedback.connect(tone);
  if (style === "lofi") percussion(context, master, seed, duration);
  for (const [time, midi, volume, length, pan, attack] of compose(
    frames,
    seed,
    duration,
    style,
  )) {
    const stereo = context.createStereoPanner();
    stereo.pan.value = pan;
    stereo.connect(tone);
    stereo.connect(echo);
    for (const partial of style === "classic"
      ? [1, 2.003, 3.009, 4.017]
      : [1, 2.003]) {
      const oscillator = context.createOscillator();
      const frequency = 440 * 2 ** ((midi - 69) / 12) * partial;
      oscillator.frequency.value = frequency;
      if (style === "lofi") {
        oscillator.type = "triangle";
        oscillator.detune.setValueAtTime(-6, time);
        oscillator.detune.linearRampToValueAtTime(4, time + 0.45);
      }
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0, time);
      envelope.gain.linearRampToValueAtTime(
        volume / partial ** 1.7,
        time + attack,
      );
      const end = time + length / Math.sqrt(partial);
      envelope.gain.exponentialRampToValueAtTime(0.00001, end);
      oscillator.connect(envelope).connect(stereo);
      oscillator.start(time);
      oscillator.stop(end);
    }
  }
  return context.startRendering();
}
