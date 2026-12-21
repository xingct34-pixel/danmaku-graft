export function positionSheet(host, root) {
  const css = document.createElement("style");
  css.textContent = `
    .stage:not(:has(.dock button)), .stage:has(~ .pane) .dock { display:none }
    .pane { left:50%; top:auto; bottom:var(--gap); transform:translateX(-50%) }
    .dock { left:6px; bottom:8px; flex-wrap:nowrap; overflow-x:auto; pointer-events:auto }
    .dock button { flex:none; min-height:36px }
    @media(orientation:landscape) {
      .pane { left:auto; right:env(safe-area-inset-right); transform:none }
    }`;
  root.append(css);
  const viewport = window.visualViewport;
  const resize = () => {
    const height = viewport?.height || innerHeight;
    host.style.setProperty("--available", height + "px");
    host.style.setProperty("--gap", Math.max(0, host.clientHeight - height - (viewport?.offsetTop || 0)) + "px");
  };
  resize();
  viewport?.addEventListener("resize", resize);
  viewport?.addEventListener("scroll", resize);
  window.addEventListener("resize", resize);
  const fs = document.fullscreenElement;
  if (fs && fs.tagName !== "VIDEO") fs.append(host);
}
