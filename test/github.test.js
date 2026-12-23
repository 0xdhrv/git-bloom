import test from "node:test";
import assert from "node:assert/strict";
import { repository, loadHistory } from "../dist/github.js";
test("Only public GitHub repository paths are accepted", () => {
  for (const input of [
    "org/project",
    " git@github.com:org/project.git ",
    "git@github.com:org/project",
    "ssh://git@github.com/org/project.git",
    "ssh://git@github.com:22/org/project.git",
    "ssh://git@ssh.github.com:443/org/project.git",
    "https://github.com/org/project.git",
    "github.com/org/project/?tab=readme",
  ])
    assert.equal(repository(input), "org/project");
  for (const input of [
    "owner/..",
    "https://other.com/org/name",
    "org/project/pulls",
    "github.com/owner/name/tree/main",
    "org/.git",
    "git@other.com:org/project.git",
    "git@github.com.example.org:org/project.git",
    "ssh://git@github.com@evil.example/org/project",
    "git@github.com:org/project/tree/main",
    "git@github.com:org/..",
    "git@github.com:org/.git",
    "git@github.com:github.com/org/project",
  ])
    assert.throws(() => repository(input));
});
test("Sampling spans the first and last pages and pins the revision", async (t) => {
  const pages = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url.origin, "https://api.github.com");
    assert.equal(url.pathname, "/repos/org/project/commits");
    const page = Number(url.searchParams.get("page"));
    if (page !== 1) assert.equal(url.searchParams.get("sha"), "abc");
    pages.push(page);
    return Response.json(
      Array(page === 25 ? 18 : 100).fill({
        sha: "abc",
        commit: { committer: { date: "2026-01-01T00:00:00Z" } },
      }),
      {
        headers: {
          link: '<https://api.github.com/repos/o/r/commits?per_page=100&page=25>; rel="last"',
        },
      },
    );
  });
  const result = await loadHistory(
    "git@github.com:org/project.git",
    new AbortController().signal,
    () => {},
  );
  assert.equal(result.total, 2418);
  assert.equal(result.dates.length, 1118);
  assert.equal(pages.length, 12);
  assert.equal(pages.at(-1), 25);
});
test("Empty, inaccessible and rate-limited histories surface actionable errors", async (t) => {
  let status;
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status }),
  );
  for (const [code, pattern] of [
    [404, /public/],
    [409, /no commits/],
    [429, /later/],
  ]) {
    status = code;
    await assert.rejects(
      loadHistory("org/project", new AbortController().signal, () => {}),
      pattern,
    );
  }
});

test("the displayed repository matches the request after stripping one clone suffix", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url.pathname, "/repos/owner/demo.git/commits");
    return Response.json([
      { sha: "abc", commit: { committer: { date: "2026-01-01" } } },
    ]);
  });
  const result = await loadHistory(
    "git@github.com:owner/demo.git.git",
    new AbortController().signal,
    () => {},
  );
  assert.equal(result.repo, "owner/demo.git");
});

test("GitHub date and path filters are applied to every page", async (t) => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(url);
    return Response.json(
      [{ sha: "abc", commit: { committer: { date: "2024-02-29" } } }],
      {
        headers: {
          link: '<https://api.github.com/repos/org/project/commits?page=2>; rel="last"',
        },
      },
    );
  });
  await loadHistory("org/project", new AbortController().signal, () => {}, {
    since: "2024-02-28",
    until: "2024-02-29",
    path: "src/a & b",
  });
  assert.equal(urls.length, 2);
  for (const { searchParams: p } of urls) {
    assert.equal(p.get("since"), "2024-02-28T00:00:00.000Z");
    assert.equal(p.get("until"), "2024-02-29T23:59:59.000Z");
    assert.equal(p.get("path"), "src/a & b");
  }
});
