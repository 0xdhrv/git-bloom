---
version: alpha
name: Git Bloom
description: A local Git history player and browser workspace.
colors:
  primary: "#FF6900"
  orange:
    700: "#A64000"
  gray:
    0: "#ffffff"
    50: "#faf9f7"
    100: "#efeeeb"
    200: "#d8d6d1"
    300: "#b8b7bf"
    600: "#65615c"
    700: "#434348"
    800: "#2a2a2e"
    850: "#202023"
    875: "#201f1d"
    900: "#121214"
    950: "#070709"
  accent: "{colors.primary}"
  on-accent: "{colors.gray.875}"
  light:
    accent-text: "{colors.orange.700}"
    surface-page: "{colors.gray.50}"
    surface-raised: "{colors.gray.0}"
    surface-sunken: "{colors.gray.100}"
    border-default: "{colors.gray.200}"
    content-primary: "{colors.gray.875}"
    content-secondary: "{colors.gray.600}"
  dark:
    accent-text: "{colors.primary}"
    surface-page: "{colors.gray.900}"
    surface-raised: "{colors.gray.850}"
    surface-sunken: "{colors.gray.800}"
    border-default: "{colors.gray.700}"
    content-primary: "#f5f4f3"
    content-secondary: "{colors.gray.300}"
  player:
    surface-canvas: "{colors.gray.950}"
    surface-panel: "#202024"
    surface-hover: "#343439"
    content-player: "#f7f7f9"
    content-player-muted: "#aaaab3"
    track: "#38383e"
  ink:
    surface-canvas: "#f5f1e8"
    surface-panel: "#fffdf7"
    surface-hover: "#efe9dd"
    content-player: "#231b17"
    content-player-muted: "#736458"
    track: "#d4cec0"
  canvas:
    stars: "#060b17"
    aurora: "#031718"
    orbit: "#0d0819"
    ember: "#160b07"
    canopy: "#100a19"
    fern: "#041812"
    crystal: "#050f20"
typography:
  body: {fontFamily: Inter, fontSize: 15px, fontWeight: 400, lineHeight: 1.5}
  heading: {fontFamily: Inter, fontSize: 26px, fontWeight: 650, letterSpacing: -0.05em}
  label: {fontFamily: Inter, fontSize: 14px, fontWeight: 500}
  data: {fontFamily: OpenMono, fontSize: 13px, fontWeight: 400, lineHeight: 1.55}
rounded:
  control: 8px
  card: 13px
  preview: 14px
  dialog: 20px
spacing:
  gap-inline: 8px
  gap-group: 12px
  inset-panel: 16px
motion:
  feedback: {duration: 200ms}
  selection: {duration: 260ms, timingFunction: "cubic-bezier(0.2, 0.85, 0.22, 1)"}
  disclosure: {duration: 280ms, timingFunction: "cubic-bezier(0.2, 0.8, 0.2, 1)"}
shadows:
  light: "0 0 0 1px #0000000c, 0 1px 3px #0000000c, 0 5px 12px -6px #00000014"
  dark: "0 0 0 1px #ffffff1a"
  player: "0 0 0 1px #ffffff1c"
  ink: "0 0 0 1px #0001, 0 2px 4px #0001, 0 8px 24px #0001"
componentFolders: [web, pages]
runtimeProperties: [pad, top, hair, segment, segment-edge, width, x]
aliases:
  gray-1: surface-page
  gray-2: surface-raised
  gray-3: surface-sunken
  gray-6: border-default
  gray-10: content-secondary
  gray-12: content-primary
  bg: surface-canvas
  panel: surface-panel
  hover: surface-hover
  ink: content-player
  muted: content-player-muted
  raised: shadow-raised
  edge: shadow-panel
---

# Git Bloom

## Overview

The interface frames a repository’s history. Keep the graph’s own colors independent of controls. Edit the tokens above and run `npm run ds:theme` to regenerate the shared stylesheet.

## Colors

- **accent** uses the logo’s orange for primary actions, loading, focus and playback progress. Avoid orange body text on light backgrounds because its contrast is too low. Use accent-text for small actions and content-primary for body copy.
- **on-accent** gives button labels 5.70:1 contrast against orange.
- **accent-text** gives small links, hover text and notices a darker shade on light surfaces.
- **surface-page** sets the background of Create, Docs, Sound and Examples.
- **surface-raised** carries the form, snippets and cards.
- **surface-sunken** sits behind code and control tracks.
- **border-default** separates the footer from the page.
- **content-primary** carries titles, inputs and selected labels.
- **content-secondary** carries hints, descriptions and idle controls.
- **surface-canvas** sits behind previews and gallery images. Player themes can change their canvas independently.
- **surface-panel** carries menus and the export sheet.
- **surface-hover** highlights player choices.
- **content-player** carries the repository name, counts and dates.
- **content-player-muted** labels timeline units and export options.
- **track** marks unplayed history and caption borders.

The front matter’s aliases are deprecated CSS names. Existing callers continue to resolve them.

## Typography

- **body** uses Inter for page copy.
- **heading** uses Inter for page headings, with responsive sizing.
- **label** uses Inter for controls.
- **data** uses OpenMono for code, dates and counts.

## Layout

- **gap-inline** separates items in a row.
- **gap-group** separates related controls.
- **inset-panel** pads panels.

## Elevation

- **shadow-raised** separates forms and cards from the page.
- **shadow-panel** lifts the export sheet and menu above the graph.
- **segment** highlights the selected option.
- **segment-edge** follows the highlight across the track.

## Shapes

- **radius-control** rounds compact controls and their sliding selections.
- **radius-card** rounds site panels.
- **radius-preview** rounds gallery images.
- **radius-dialog** rounds the export sheet.

## Motion

- **motion-feedback** times local feedback.
- **motion-selection** and **ease-selection** move the selected segment.
- **motion-disclosure** and **ease-disclosure** expand or collapse details.

## Components

The shared controls in `pages/` and `web/` use the UI SDK registered in `src/ui.js`.
The HTML files contain the screens that call them. The sibling metadata files list accepted styles and examples.

- `ui-segmented-control` shows a short set of choices together, as in the command picker and export settings.
- `ui-select` opens the theme list from a single labeled trigger.
