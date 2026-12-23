<div align="center">
  <br />
  <img src="./assets/git-bloom.svg" alt="Git Bloom’s orange flower opening above two leaves" width="96" height="96" />
  <h1>Git Bloom</h1>
  <p>Visualize Git history in your browser or terminal, with animations and music generated from your commits.</p>
  <p>
    <a href="https://git-bloom.dhrv.pw/">Create</a>
    ·
    <a href="https://git-bloom.dhrv.pw/docs">Documentation</a>
    ·
    <a href="https://git-bloom.dhrv.pw/docs#terminal">Terminal CLI</a>
    ·
    <a href="https://www.npmjs.com/package/git-bloom">npm</a>
    ·
    <a href="https://git-bloom.dhrv.pw/sound">Sound</a>
    ·
    <a href="https://git-bloom.dhrv.pw/examples">Examples</a>
  </p>
  <p>
    <a href="https://github.com/0xdhrv/git-bloom/stargazers"><img src="https://shieldcn.dev/github/stars/0xdhrv/git-bloom.svg?variant=secondary" alt="GitHub stars" /></a>
    <a href="https://github.com/0xdhrv/git-bloom/blob/main/LICENSE"><img src="https://shieldcn.dev/github/license/0xdhrv/git-bloom.svg?variant=secondary" alt="MIT license" /></a>
    <a href="https://github.com/0xdhrv/git-bloom/commits"><img src="https://shieldcn.dev/github/commits/0xdhrv/git-bloom.svg?variant=secondary" alt="Last commit" /></a>
    <a href="https://buymeacoffee.com/0xdhrv"><img src="https://shieldcn.dev/badge/buymecoffee-FFDD04.svg?size=default&amp;theme=neutral&amp;logo=buymeacoffee" alt="Buy Me a Coffee" /></a>
  </p>
  <br />
</div>

[Open Git Bloom](https://git-bloom.dhrv.pw/), paste an HTTPS or SSH clone link for a public GitHub repository
(such as `git@github.com:0xdhrv/git-bloom.git`) or `owner/repo`, and choose **Generate**. Press play to watch the first commit grow into the project you know today.

- **14 browser styles** including Classic, Pixels, a branching tree and a fractal fern.
- **Eight terminal themes** with isometric views, keyboard controls and asciicast recording.
- **Four soundtracks** with piano chords, a chamber ensemble, lo-fi beats or ambient swells.
- **Interactive playback** with date ranges, path filters, five speeds and milestones.
- **Local history** from a Git checkout or a file of up to five million timestamps.
- **Exports** as an interactive site, an MP4 with title cards, an animated WebP, a PNG with optional transparency, or a [static or live wallpaper](#static-and-live-wallpapers).

## Usage

Use Node.js 20+ and npm. These commands use the published package.

```sh
npx git-bloom --ui       # Open the browser app locally
npx git-bloom . --serve  # Visualize the current Git checkout
```

Open the printed URL. Press Ctrl+C to stop the server. The second command also saves a
static site in `git-bloom-site`. Choose a fresh folder with `--out` on subsequent runs.

To work on Git Bloom itself, [run from source](#development).

## Browser

Create accepts `owner/repo`, HTTPS links and GitHub SSH clone links such as
`git@github.com:0xdhrv/git-bloom.git` and `ssh://git@github.com/0xdhrv/git-bloom.git`.
It reads public history through the GitHub API without using SSH credentials.
For private repositories, use a local checkout or import a timestamp file.

The [playground](https://git-bloom.dhrv.pw/) starts with a synthetic history. Try dragging
the graph to rotate it or scrubbing the timeline to find a busy stretch.

### Share a public repository

After generating a public GitHub history, choose **Copy link** or **Copy embed**
below the player. Both preserve the loaded Git revision, applied dates and path,
theme, sound setting and playback speed. The embed gives visitors an interactive
player without the surrounding editor.

A link without a revision loads the latest history each time. For example,
[open Git Bloom’s history](https://git-bloom.dhrv.pw/?repo=0xdhrv/git-bloom&theme=fern&speed=2)
or put this HTML on a page that allows iframes.

```html
<iframe src="https://git-bloom.dhrv.pw/embed?repo=0xdhrv/git-bloom&amp;theme=fern"
  title="Git Bloom history" width="100%" height="480" loading="lazy"
  style="border:0" allowfullscreen></iframe>
```

Each viewer fetches public data from GitHub. Sampling and rate limits still
apply. The URL includes the selected path and revision. Local files and
checkout histories stay on your machine. Share those as exported files or
host the generated site yourself.

### Import a local log

For private repositories or a complete commit timeline, run this in your checkout.

```sh
git log --format=%ct > bloom.txt
```

Choose **Open local file** and select `bloom.txt`. The browser counts every commit and
active UTC day on your device. You can cancel the import while it runs.
The filename without `.txt` becomes the title in the preview and labeled exports.
Edit **Title** to rename it, or clear the field to use **My repo**.

<details>
  <summary>How Git Bloom counts commits, days and files</summary>

- **GitHub** requests commit metadata for the default branch directly from GitHub without
  credentials. Large histories use up to 12 pages of 100 commits, subject to rate limits.
  Pagination supplies the final count. Intermediate counts are estimates, and active days
  cover only the sample.
- **Local logs** contain timestamps alone. Git Bloom processes them in a background worker
  and draws up to 4,800 strands.
- **The CLI** counts commits reachable from the selected revision and tracks files through
  first-parent snapshots, including merged changes. It draws up to 4,800 file lifetimes.
  Shallow checkouts include only the history available locally.

</details>

## Themes and sound

[![Classic](./web/media/classic.webp)](https://git-bloom.dhrv.pw/?theme=classic) | [![Fern](./web/media/fern.webp)](https://git-bloom.dhrv.pw/?theme=fern) | [![Crystal](./web/media/crystal.webp)](https://git-bloom.dhrv.pw/?theme=crystal)
:---: | :---: | :---:
Classic | Fern | Crystal

[Browse all 14 themes](https://git-bloom.dhrv.pw/examples) or switch styles during playback.
The animation follows both elapsed time and commit order. Busy stretches add more notes.

[Listen to Classic, Sonnet, Lo-fi and Ambient](https://git-bloom.dhrv.pw/sound). Commit IDs and
messages influence the music and fractal shapes. The same history and settings give you
the same result. Timestamp files use dates alone. The player remembers your sound choice.

**Sonnet** sets a recurring melody in a minor key drawn from your history.
The flute introduces it over harp and bowed strings. The violin answers with
the pitch pattern reversed. Try `--sound sonnet --duration 44` for the complete
arrangement. The instruments are synthesized locally at 48 kHz in stereo.

## CLI

Run these examples from a Git checkout. Use `npx git-bloom --help` for the full option list.

```sh
npx git-bloom . --theme loops --title "My project" --out ../history --serve
```

| Option | Use |
| --- | --- |
| `--ref` | Choose a branch, tag or commit. Defaults to `HEAD`. |
| `--theme` | Start with a specific style. Defaults to `classic`. |
| `--font` | Supply a WOFF2 font you can redistribute. |
| `--json` | Print a machine-readable summary. |
| `--mode extensions` | Count Raycast extension manifests matching `extensions/*/package.json`. |

The exported site includes timestamps, counts, geometry, a numeric seed and the title.
It leaves out commit messages, author identities and file paths. Review the timeline and
title before sharing. The title defaults to your checkout folder name.

## Explore a range of history

In Create, open **Filters**. Drag the two date handles or enter UTC dates, then
choose **Apply filters**. Both days are included. For a public GitHub repository
you can also enter a single file or directory, such as `src/components`.
Timestamp files have no path data. **Clear filters** restores the full history.

Use the CLI for revision ranges, multiple paths and exclusions.

```sh
npx git-bloom . --since 2025-01-01 --until 2025-12-31 --out year
npx git-bloom . --last 30d --path src --path tests --exclude '**/*.lock' --out month
npx git-bloom . --from v1.0.0 --to v2.0.0 --milestones tags --speed 2 --serve
```

- `--since` and `--until` work independently. Alternatively, `--last 30d` includes
  today and the preceding 29 UTC days.
- `--from` starts at a reachable commit in topological order. `--to` selects
  the end revision in place of `--ref`. Both revisions are included.
- Repeat `--path` to include multiple paths and `--exclude` to subtract matches.
  Quote Git globs to prevent shell expansion. Paths start at the repository root.
  Edits advance the commit count even when the number of files stays the same.
- Counts restart at the first matching commit. Files already present in its
  first-parent snapshot remain visible until deleted. Filters also apply to exports.

### Playback and milestones

Choose **0.25×**, **0.5×**, **1×**, **2×** or **4×** in the player. Preview music
changes speed and pitch with playback. `--speed` sets the starting rate for an
interactive site or terminal session. Use `--duration` for recordings.

Open **Milestones** to pause at a point in history. The default `auto` mode
marks the first and latest commits and powers of ten starting at 100.
The CLI also marks the biggest net gain of at least two files or extensions
after the opening snapshot. A frame may contain multiple commits.
Intermediate GitHub milestones marked ≈ are estimates.

Use `--milestones tags` to show Git tags instead, `--milestones none` to turn
milestones off, or `--milestones milestones.json` with a file like this one.

```json
[
  { "ref": "v1.0.0", "label": "Public launch" },
  { "ref": "HEAD", "label": "Today" }
]
```

Only milestones on selected commits appear. Tag names and custom labels are
included in generated sites and can appear in recordings. Review them before sharing.
Use `--no-labels` to hide annotations in media and casts.

## Terminal playback and recording

Point the CLI at a Git checkout. Both commands
run entirely in the terminal using [TUI SDK](https://tui-sdk.dev/).

```sh
npx git-bloom /path/to/repo --tui --theme city
npx git-bloom /path/to/repo --cast history.cast --theme grove --angle 90 --duration 11
asciinema play history.cast
```

Press **Space** to pause, resume or replay, **← / →** to seek, **T** to cycle
through all eight themes, and **Q** to quit. **S** cycles playback speeds and **M** pauses at the next milestone, wrapping to the first. Press **I** to cycle through the
isometric views and **R** to rotate them a quarter turn. Set the starting angle
with `--angle 0`, `90`, `180` or `270` when using an isometric theme.

| Terminal theme | What changes as the repository grows |
| --- | --- |
| `classic` | A fan of glowing strands opens and sheds sparks. |
| `sunflower` | Spiral seeds turn inside a breathing ring of petals. |
| `rings` | Five tilted orbits carry files in opposite directions. |
| `galaxy` | Starlight curls into three arms around a pulsing core. |
| `helix` | Light travels along two rails joined by file rungs. |
| `city` | Neon towers rise by the water under a striped sun. |
| `terraces` | Waterfalls spill down shifting island terraces. |
| `grove` | Pines sway among fireflies at sunset. |

Each isometric plot groups sampled files using their path-derived geometry.
Deleting a file reduces its plot’s height. Use a UTF-8 terminal at least 32
columns wide and 12 rows tall. Try a 120 × 36 truecolor terminal for finer detail, soft glows and shaded landscapes. Set `NO_COLOR=1` for monochrome playback.

`--cast` writes a silent 80 × 24 [asciicast v2](https://docs.asciinema.org/manual/asciicast/v2/)
recording at 15 fps. Choose 11, 22 or 44 seconds. Only replay requires asciinema.
The recording includes the visible title, dates and counts. Use `--title` to
rename the project or `--no-labels` to hide these details. Add `--json` for a
machine-readable export summary. Neither mode creates a website or requires Chrome.

## Static and live wallpapers

Choose a theme, then open **Export → Wallpaper**. Choose a display size and a moment
in the timeline. Use **Framing** to leave space for icons or a phone clock. Use
**Color** to adjust the background, hue and glow. The preview updates as you edit.
Choose **Static · PNG** for a still or **Live · MP4** for a silent loop. Both are
label-free and use the same controls across all 14 themes.

Live mode keeps the selected history moment fixed. **Drift** gently sways around
the current angle. **Orbit** makes one full turn. Choose 11, 22 or 44 seconds
for the same movement at different speeds. Load the MP4 into a wallpaper player
that supports repeating video and enable loop playback.

Run these commands in a Git checkout with Node.js 20+, npm and Chrome.

```sh
npx git-bloom . --theme crystal --wallpaper desktop.png --size 3840x2160 \
  --background 'gradient:#271958' --horizontal 17 --glow 85 --zoom 132 --rotate 17
npx git-bloom . --theme canopy --wallpaper phone.png --size 1290x2796 \
  --vertical 11 --background 'gradient:#173556' --zoom 100 --glow 75
```

To export a silent loop, give `--wallpaper` an MP4 filename.

```sh
npx git-bloom . --theme crystal --wallpaper live.mp4 --motion orbit --duration 22 \
  --size 3840x2160 --horizontal 17 --background 'gradient:#271958' --glow 85
```

Live wallpaper defaults to Drift and 11 seconds at 30 fps. MP4 requires even
dimensions. The encoder tries H.264 first, then HEVC and VP9 when available.
If your wallpaper player cannot open a high-resolution export, try 1920x1080.

The default is 4K. Each side can be 320–7680 pixels with a maximum of 16,777,216
pixels. Use `--moment` (1–100%), `--zoom` (40–240%), `--horizontal` and
`--vertical` (−50 to 50%), `--rotate` and `--hue` (−180 to 180 degrees), or
`--glow` (0–100%). Pass integers without units. Quote hex colors such as
`'#112233'` for a solid background or `'gradient:#112233'` for a fade into the theme.

## Export

```sh
npx git-bloom . --theme orbit --mp4 orbit.mp4 --shape landscape \
  --duration 11 --sound lofi --intro "First commit" --outro "Today"

npx git-bloom . --theme aurora --png aurora.png --shape square
npx git-bloom . --theme fern --png fern.png --transparent --no-labels
npx git-bloom . --theme rings --webp rings.webp --shape landscape --duration 11
```

CLI media exports require Google Chrome. Set `CHROME_PATH` for a custom installation.
Add `--out site` to keep the interactive site too.

| Option | Values |
| --- | --- |
| `--shape` | `portrait` (720 × 1280), `square` (1080 × 1080) or `landscape` (1280 × 720) |
| `--duration` | 11, 22 or 44 seconds. MP4 uses 30 fps and animated WebP uses 12 fps. Both default to 44 seconds. |
| `--sound` | `classic`, `sonnet`, `lofi` or `ambient`. Use `--silent` to skip music. |
| `--intro`, `--outro` | Up to 80 characters each. Each card uses 1.5 seconds of the selected duration. |
| `--no-labels` | Hide the title, date and counts. |

**Export → WebP** makes a silent loop of the full timeline. Choose 11 seconds
for a smaller file. WebP requires a browser that can encode WebP images.
Choose MP4 for music and title cards.

**Export → PNG** captures the current frame in the browser and the final graph
in the CLI. Enable **Transparent background** or pass `--transparent` to remove
the background and edge fades. Turn off labels for just the artwork.

Browser MP4 export needs WebCodecs H.264 support over HTTPS or localhost.

## Agent skill

Use the [Git Bloom skill](skills/git-bloom/SKILL.md) with an agent that supports
local skills. Point it at the `skills/git-bloom` folder in this checkout.

Try “Export an 11-second landscape MP4 of this repository with the Orbit theme.”

## Development

Use Node.js 24 for development. The build bundles the terminal SDK so the installed
CLI continues to run on Node.js 20+.

```sh
npm ci
npm run dev
```

```sh
npm run cli -- /path/to/project --serve
npm run cli -- --help
```

Edit page content in `pages/`, the browser app in `web/`, the UI and encoder entry points in `src/`, and the CLI in `cli/`. The build generates `dist/` from source and reads the version from `package.json`. Restart `npm run dev` after edits to rebuild and serve the app.

| Command | Purpose |
| --- | --- |
| `npm start` or `npm run ui` | Serve the existing build on loopback |
| `npm run cli -- --version` | Print the CLI version |
| `npm run build` | Rebuild the site and CLI assets |
| `npm run ds:theme` | Generate the shared stylesheet from [DESIGN.md](DESIGN.md) |
| `npm run ds:validate` | Check theme consistency, component usage and new style violations |
| `npm run check` | Check types and styles, build, run tests and inspect npm contents without writing an archive |
| `npm run media` | Regenerate the example thumbnails and social cards in Chrome |
| `npm run smoke` | Launch the CLI and check the player and log import in Chrome |

<details>
  <summary>Releases and deployment</summary>

GitHub Actions runs checks on pull requests and pushes to `main`. Cloudflare builds
and deploys [git-bloom.dhrv.pw](https://git-bloom.dhrv.pw/) directly from the linked
repository. Manage the production branch and build settings in Cloudflare.

To publish a new version, update `package.json` and `package-lock.json` together.
Publish a stable GitHub release from that commit with a matching tag, such as `v0.0.5`.

The [release workflow](.github/workflows/publish.yml) checks the tag, builds the package,
runs the tests and publishes to npm using [trusted publishing](https://docs.npmjs.com/trusted-publishers/).
Prereleases are skipped.

</details>

## License

Code is available under the [MIT License](LICENSE).

[OpenMono](https://opencode.ai/font) and Inter use the SIL Open Font License.
See [OpenMono’s license](web/OpenMono-OFL.txt) and the license files in the build.
The terminal renderer bundles parts of [TUI SDK](https://github.com/vercel-labs/tui)
under Apache-2.0. Bundled libraries and third-party marks retain their own terms.
