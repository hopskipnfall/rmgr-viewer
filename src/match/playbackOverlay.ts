export function playbackOverlay(stage: HTMLElement, playlist?: HTMLElement) {
  let hideTimer: number | undefined;
  function hideTools() {
    window.clearTimeout(hideTimer);
    stage.classList.remove("playback-controls-visible");
  }
  function revealTools(event?: PointerEvent) {
    // A direct click on the collapsed playlist must not move its target.
    if (
      event &&
      playlist?.contains(event.target as Node) &&
      !stage.classList.contains("playback-controls-visible")
    )
      return;
    stage.classList.add("playback-controls-visible");
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!playlist?.matches(":hover")) hideTools();
    }, 1800);
  }
  stage.addEventListener("pointermove", revealTools);
  stage.addEventListener("pointerdown", revealTools);
  stage.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") hideTools();
  });
  return { revealTools, hideTools };
}
