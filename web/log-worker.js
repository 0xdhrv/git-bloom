import { fromDates, readLog } from "./timeline.js";

self.onmessage = async ({ data: file }) => {
  try {
    const dates = await readLog(file, (progress) =>
      self.postMessage({ progress }),
    );
    self.postMessage({ timeline: fromDates(dates, "My repo") });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
