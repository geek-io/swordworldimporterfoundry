const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Shared window behaviour: one window per id, module styling, drag sources for documents. */
export class SwiApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = { classes: ["swi-app"], window: { resizable: true }, position: { width: 900, height: 720 } };

  /** Make every [data-uuid] row draggable as a Foundry document. */
  _bindDrags() {
    for (const el of this.element.querySelectorAll("[data-uuid][draggable=true]")) el.addEventListener("dragstart", (ev) => {
      ev.stopPropagation();
      ev.dataTransfer.setData("text/plain", JSON.stringify({ type: el.dataset.type, uuid: el.dataset.uuid }));
      ev.dataTransfer.effectAllowed = "all";
    });
  }
  /** Show the running step without re-rendering the window. */
  _progress(label, n, all) {
    const box = this.element?.querySelector(".swi-progress");
    if (!box) return;
    box.querySelector(".swi-progress-label").textContent = all ? `${label} (${n}/${all})` : label;
    const bar = box.querySelector("progress");
    if (all) { bar.max = all; bar.value = n; } else bar.removeAttribute("value");
  }
}
export const { DialogV2 } = foundry.applications.api;
