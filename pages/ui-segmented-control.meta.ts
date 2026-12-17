import type { ComponentMeta } from "../scripts/component.ts";

export default {
  component: "ui-segmented-control",
  whenNotToUse: [],
  limits: {},
  replaces: [],
  allowedClasses: [],
  allowedStyles: ["margin", "width", "flex"],
  example: `<ui-segmented-control aria-label="Command" default-value="preview">
      <ui-segmented-control-item value="preview"
        >Preview</ui-segmented-control-item
      >
      <ui-segmented-control-item value="mp4">MP4</ui-segmented-control-item>
      <ui-segmented-control-item value="site">Site</ui-segmented-control-item>
    </ui-segmented-control>`,
} satisfies ComponentMeta;
