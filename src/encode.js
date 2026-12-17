import {
  Output,
  BufferTarget,
  Mp4OutputFormat,
  CanvasSource,
  AudioBufferSource,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";

export async function encode(
  canvas,
  paint,
  progress,
  signal,
  music,
  duration = 44,
  loop = false,
) {
  const fps = 30;
  const options = {
    width: canvas.width,
    height: canvas.height,
    bitrate: Math.min(
      48_000_000,
      Math.max(6_000_000, canvas.width * canvas.height * 4),
    ),
  };
  // Some devices can encode 5K MP4 only with a newer codec.
  let codec;
  for (const candidate of loop ? ["avc", "hevc", "vp9"] : ["avc"]) {
    if (await canEncodeVideo(candidate, options)) {
      codec = candidate;
      break;
    }
  }
  if (!codec)
    throw Error(
      "MP4 encoding unavailable at this size. Try a smaller size in Chrome over HTTPS or localhost.",
    );
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, {
    codec,
    bitrate: options.bitrate,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(video, { frameRate: fps });
  let audio;
  if (music) {
    const format = {
      numberOfChannels: music.numberOfChannels,
      sampleRate: music.sampleRate,
    };
    const codec = (await canEncodeAudio("aac", format)) ? "aac" : "opus";
    if (!(await canEncodeAudio(codec, format)))
      throw Error("Audio encoding unavailable. Try exporting without music.");
    audio = new AudioBufferSource({ codec, bitrate: 256000 });
    output.addAudioTrack(audio);
  }
  try {
    await output.start();
    if (audio) {
      signal.throwIfAborted();
      await audio.add(music);
      audio.close();
    }
    for (let i = 0; i < duration * fps; i++) {
      signal.throwIfAborted();
      // Sample [0, 1) so a loop never repeats its first frame at the end.
      paint(loop ? i / (duration * fps) : Math.round((i * 44) / duration));
      await video.add(i / fps, 1 / fps);
      if (i % 15 === 0) {
        progress(Math.floor((i * 100) / (duration * fps)));
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    await output.finalize();
    return new Blob([output.target.buffer], { type: "video/mp4" });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
}
