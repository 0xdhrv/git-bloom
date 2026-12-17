---
name: git-bloom
description: Turn a local Git checkout or public GitHub repository into an animated Git Bloom timeline, interactive site, MP4, PNG, or live wallpaper. Use for visualizing repository growth and exporting Git history graphics.
---

# Git Bloom

## Choose the history

- For a checkout, use the CLI. Read the requested ref directly with `--ref` (default `HEAD`). Keep the user's working tree and branch intact. Local history stays on the machine.
- For a public GitHub HTTPS or SSH link without a checkout, open https://git-bloom.dhrv.pw/, enter the repository and choose **Generate**. SSH links use the public API. Never request SSH keys. Report sampling when shown. Use the CLI for exact file counts or a particular revision.
- For a timestamp file, use **Open local file**. To create one from a checkout, redirect `git log --format=%ct` to a fresh temporary file. Browser imports count active UTC days, while the CLI counts files.

## Run the CLI

Resolve this skill's real directory first. If `../../cli/run.js` exists relative to it, run it with Node.js 20+ using its absolute path. In a fresh source checkout, run `npm ci` in the Git Bloom root to generate `dist/`. Use `--ui` to launch the browser app locally without selecting a checkout. Otherwise use an installed `git-bloom` or substitute `npx git-bloom` for the command below.

```sh
git-bloom "$REPO" --out "$SITE" --serve --json
git-bloom "$REPO" --theme sunflower --shape square --png "$IMAGE" --json
git-bloom "$REPO" --theme rings --duration 11 --cast "$CAST" --json
git-bloom "$REPO" --theme crystal --wallpaper "$LOOP.mp4" --motion orbit --duration 22 --json
git-bloom "$REPO" --theme helix --duration 11 --mp4 "$MOVIE" --json
```

Choose one command for the requested result. Use fresh output paths outside the checkout unless directed otherwise. For a static site omit `--serve`. For a live preview keep the process running and return its loopback URL. PNG and MP4 exports require Chrome or `CHROME_PATH`.

For a label-free static wallpaper use `--wallpaper desktop.png --size 3840x2160` with Chrome. For a silent live loop use `--wallpaper live.mp4 --motion drift --duration 22` with even dimensions. Both wallpaper formats share framing, history and color settings. Use `--motion orbit` for a full rotation.

For a timeline movie with `--mp4`, choose `--sound classic`, `--sound sonnet` for chamber music, `--sound lofi` or `--sound ambient` for a score, or `--silent` for a movie without music. MP4 supports `--intro "Title"` and `--outro "Title"` within the selected duration. Add `--no-labels` to hide the graph title and stats. Use `--help` for themes, shapes and durations.

Use `--cast` for a silent terminal recording with classic, sunflower, rings, galaxy, helix, city, terraces or grove. City, terraces and grove support `--angle 0|90|180|270` for isometric views. Replay with `asciinema play`. For interactive terminal playback, use `--tui` in a TTY without `--json`. Neither terminal mode needs Chrome.

Use `--mode extensions` only for counting Raycast extension manifests. The default title exposes the folder name, so use `--title` when a different public label is requested.

## Verify and deliver

Check the JSON summary against `git rev-list --count` at the same revision. Flag shallow checkouts. Check image dimensions or movie duration and streams with available tools. Return the output path or preview link. A static export is local unless the user asks to publish it.
