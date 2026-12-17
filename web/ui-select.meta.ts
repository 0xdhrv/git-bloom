import type { ComponentMeta } from "../scripts/component.ts";

export default {
  component: "ui-select",
  whenNotToUse: [],
  limits: {},
  replaces: [],
  allowedClasses: [],
  allowedStyles: ["margin", "width", "flex"],
  example: `<ui-select default-value="classic">
        <ui-select-label class="sr">Visualization theme</ui-select-label>
        <ui-select-trigger
          ><button>
            <ui-select-value></ui-select-value
            ><svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path d="m4 6 4 4 4-4" />
            </svg></button
        ></ui-select-trigger>
        <ui-select-content></ui-select-content>
      </ui-select>`,
} satisfies ComponentMeta;
