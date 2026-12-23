import { fromDates, readLog } from "./timeline.js";

self.onmessage = async ({ data: file }) => {
  try {
    const dates = await readLog(file, (progress) =>
      self.postMessage({ progress }),
    );
    const title = file.name.replace(/\.txt$/i, "").trim() || "My repo";
    self.postMessage({ timeline: fromDates(dates, title) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
