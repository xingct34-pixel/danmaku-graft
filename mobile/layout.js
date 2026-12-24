let sheetChanged;
export function onSheetChange(fn) { sheetChanged = fn; }
export function viewportRect() {
  const v = window.visualViewport;
  return { x:v?.offsetLeft || 0, y:v?.offsetTop || 0,
    width:v?.width || innerWidth, height:v?.height || innerHeight };
}

export function positionSheet(host, root) {
  const css = document.createElement("style");
  css.textContent = `
    .stage:not(:has(.dock button)), .stage:has(~ .pane) .dock { display:none }
    .pane { left:var(--center); top:auto; bottom:var(--gap); transform:translateX(-50%) }
    .dock { left:max(6px,env(safe-area-inset-left)); bottom:max(8px,env(safe-area-inset-bottom));
      flex-wrap:nowrap; overflow-x:auto; pointer-events:auto; scrollbar-width:none }
    .dock button { flex:none; min-height:38px; min-width:38px; touch-action:manipulation }
    .dock.recovery { flex-wrap:wrap; bottom:12% }
    @media(orientation:landscape) {
      .pane { left:auto; right:max(var(--end),env(safe-area-inset-right)); transform:none }
    }`;
  root.append(css);
  const viewport = window.visualViewport;
  let frame;
  const resize = () => {
    const {x, y, width, height} = viewportRect();
    host.style.setProperty("--sheet-width", width + "px");
    host.style.setProperty("--center", x + width / 2 + "px");
    host.style.setProperty("--end", Math.max(0, host.clientWidth - width - x) + "px");
    host.style.setProperty("--available", height + "px");
    host.style.setProperty("--gap", Math.max(0, host.clientHeight - height - y) + "px");
    // Keep the field above the IME without scrolling the underlying video page.
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const field = root.querySelector(".pane")?.shadowRoot?.activeElement;
      const section = field?.closest("section");
      if (!section || !field.matches("input,textarea,select")) return;
      const r = field.getBoundingClientRect(), a = section.getBoundingClientRect();
      if (r.bottom > a.bottom - 6) section.scrollTop += r.bottom - a.bottom + 6;
      else if (r.top < a.top + 6) section.scrollTop += r.top - a.top - 6;
    });
  };
  new MutationObserver(() => { resize(); sheetChanged?.(); }).observe(root, { childList:true });
  resize();
  viewport?.addEventListener("resize", resize);
  viewport?.addEventListener("scroll", resize);
  window.addEventListener("resize", resize);
  const fs = document.fullscreenElement;
  if (fs && fs.tagName !== "VIDEO") fs.append(host);
}
