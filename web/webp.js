// Canvas encodes each opaque still. Keep its compressed image chunk and
// wrap the frames in a looping RIFF WebP without retaining raw pixels.
const fourCC = (bytes, offset) =>
  String.fromCharCode(...bytes.subarray(offset, offset + 4));

function header(name, length) {
  const bytes = new Uint8Array(8);
  bytes.set(new TextEncoder().encode(name));
  new DataView(bytes.buffer).setUint32(4, length, true);
  return bytes;
}

function dimensions(width, height, duration = 0) {
  const bytes = new Uint8Array(10);
  const view = new DataView(bytes.buffer);
  // Little-endian 24-bit fields, with the high byte overwritten by the next.
  view.setUint32(0, width - 1, true);
  view.setUint32(3, height - 1, true);
  view.setUint32(6, duration, true);
  return bytes;
}

async function still(canvas) {
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (blob?.type !== "image/webp")
    throw Error("This browser cannot encode WebP. Try Chrome.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (fourCC(bytes, 0) === "RIFF" && fourCC(bytes, 8) === "WEBP") {
    for (let pos = 12; pos + 8 <= bytes.length;) {
      const size = view.getUint32(pos + 4, true);
      const end = pos + 8 + size + (size % 2);
      if (end > bytes.length) break;
      if (["VP8 ", "VP8L"].includes(fourCC(bytes, pos)))
        return bytes.subarray(pos, end);
      pos = end;
    }
  }
  throw Error("Could not read the encoded WebP frame.");
}

export async function animatedWebP(canvas, paint, progress, signal, seconds) {
  const { width, height } = canvas;
  const count = seconds * 12;
  const time = (i) => Math.round((i * 1000) / 12);
  const size = dimensions(width, height);
  const parts = [
    "WEBP",
    header("VP8X", 10),
    new Uint8Array([2, 0, 0, 0]),
    size.subarray(0, 6),
    header("ANIM", 6),
    new Uint8Array(6), // Infinite loop.
  ];
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted();
    paint(Math.round((i * 1320) / (count - 1)));
    const image = await still(canvas);
    signal.throwIfAborted();
    const frame = dimensions(width, height, time(i + 1) - time(i));
    frame[9] = 2; // Replace the entire frame, without blending.
    parts.push(
      header("ANMF", 16 + image.length),
      new Uint8Array(6),
      frame,
      image,
    );
    progress(Math.floor(((i + 1) * 100) / count));
  }
  const body = new Blob(parts);
  return new Blob([header("RIFF", body.size), body], { type: "image/webp" });
}
