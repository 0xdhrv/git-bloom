import assert from "node:assert/strict";
import test from "node:test";
import { publicTimeline, sharedRequest, shareLinks } from "../dist/share.js";

const origin = "https://git-bloom.dhrv.pw";
const choices = { theme: "fern", sound: "ambient", speed: 0.5 };
const data = {
  repo: "org/repo.git",
  ref: "abc123",
  title: "private log",
  frames: [[1, 2, 3]],
  filters: {
    since: "2024-02-29",
    until: "2024-03-01",
    path: 'src/a & "b"',
    token: "secret",
  },
};

test("share links round-trip the selected public history and pin the first GitHub request", async (t) => {
  const { link } = shareLinks(origin, data, choices);
  assert.doesNotMatch(link, /secret|private|frames/);
  const params = new URL(link).searchParams;
  const { input, filters, speed } = sharedRequest(params);
  assert.equal(params.get("theme"), "fern");
  assert.equal(params.get("sound"), "ambient");
  assert.equal(speed, 0.5);
  assert.equal(filters.path, data.filters.path);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/repos/org/repo.git/commits");
    assert.equal(url.searchParams.get("sha"), data.ref);
    assert.equal(url.searchParams.get("path"), data.filters.path);
    assert.equal(url.searchParams.get("since"), "2024-02-29T00:00:00.000Z");
    assert.equal(url.searchParams.get("until"), "2024-03-01T23:59:59.000Z");
    assert.equal(options.credentials, "omit");
    return Response.json([
      { sha: "abc123", commit: { committer: { date: "2024-03-01" } } },
    ]);
  });
  const restored = await publicTimeline(
    input,
    new AbortController().signal,
    () => {},
    filters,
  );
  assert.equal(restored.repo, data.repo);
  assert.equal(shareLinks(origin, restored, choices).link, link);
});

test("embeds escape query parameters and use the same public settings", () => {
  const { link, embed } = shareLinks(origin, data, choices);
  assert.match(embed, /^<iframe src="https:\/\/git-bloom.dhrv.pw\/embed\?/);
  assert.match(embed, /&amp;theme=fern/);
  assert.doesNotMatch(embed, /src\/a|secret|private|srcdoc/);
  const src = new URL(embed.match(/src="([^"]+)"/)[1].replaceAll("&amp;", "&"));
  assert.equal(src.search, new URL(link).search);
});

test("local imports cannot be shared and malformed links fail before fetching", () => {
  assert.throws(
    () => shareLinks(origin, { title: "private" }, choices),
    /public GitHub/,
  );
  for (const query of ["", "repo=bad", "repo=org/x&since=2025-02-29"])
    assert.throws(() => sharedRequest(new URLSearchParams(query)));
  assert.equal(
    sharedRequest(new URLSearchParams("repo=org/x&speed=200")).speed,
    1,
  );
});
