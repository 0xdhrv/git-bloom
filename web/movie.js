export const sizes = {
  portrait: [720, 1280],
  square: [1080, 1080],
  landscape: [1280, 720],
};

// Cards fit inside the requested duration, leaving audio and video in sync.
export function scene(frame, seconds, intro, outro) {
  const time = (frame * seconds) / 1320;
  const start = intro ? 1.5 : 0;
  const end = seconds - (outro ? 1.5 : 0);
  const progress = Math.min(1, Math.max(0, (time - start) / (end - start)));
  const opacity = Math.min(1, Math.max(0, start - time, time - end) / 0.45);
  return { frame: Math.round(progress * 1320), opacity, ending: time > end };
}
