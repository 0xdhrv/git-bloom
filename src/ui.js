import "@ui-sdk/web/select";
import "@ui-sdk/web/segmented-control";

// A single highlight follows the selected segment, including keyboard changes.
for (const group of document.querySelectorAll("ui-segmented-control")) {
  function position() {
    const item = group.querySelector('[aria-checked="true"]');
    if (!item?.offsetWidth) return;
    group.style.setProperty("--x", item.offsetLeft + "px");
    group.style.setProperty("--width", item.offsetWidth + "px");
  }
  new MutationObserver(position).observe(group, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-checked"],
  });
  new ResizeObserver(position).observe(group);
  position();
}
