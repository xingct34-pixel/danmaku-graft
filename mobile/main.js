import "../worker.js";
import { attach } from "../screen.js";
import { follows, startFollow } from "../follow.js";
import { onSheetChange, viewportRect } from "./layout.js";

let player, launcher, manual = 0;
const app = () => player ??= attach();
const primary = () => [...document.querySelectorAll("video")]
  .sort((a,b) => b.clientWidth*b.clientHeight - a.clientWidth*a.clientHeight)[0];
function toggle() {
  manual++;
  app().key("k");
}
// Some mobile script managers omit or reject menu registration.
try {
  if (typeof GM_registerMenuCommand === "function") {
    GM_registerMenuCommand("弹幕嫁接 · 打开或收起", toggle);
    GM_registerMenuCommand("弹幕嫁接 · 显示或隐藏弹幕", () => player?.key("h"));
    GM_registerMenuCommand("弹幕嫁接 · 悬浮球手势", () => launcher?.help());
  }
} catch (error) { console.warn("弹幕嫁接菜单不可用", error); }

// Only this 44px control consumes gestures. Never store a URL or touch coordinates.
function makeLauncher() {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const button = document.createElement("button");
  const label = document.createElement("span");
  const css = document.createElement("style");
  const guide = "拖动贴边 · 双击显隐 · 按住清屏";
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
  const key = "launcher:position";
  let saved, taught;
  try {
    saved = GM_getValue(key);
    taught = GM_getValue("launcher:guided");
  } catch {} // A disabled store shouldn't disable playback.
  let left = saved?.left === true;
  let ratio = Number.isFinite(saved?.ratio) ? clamp(saved.ratio, 0, 1) : null;
  let gesture, idle, clearLabel, pendingTap, visible;
  host.style.cssText = "all:initial;position:fixed!important;z-index:2147483645!important;width:44px;height:44px;pointer-events:none";
  css.textContent = `
    button { all:initial; display:grid; place-items:center; box-sizing:border-box; width:44px; height:44px;
      background:linear-gradient(140deg,#958bff,#543bd0 84%); color:white; border:1px solid #ffffff66;
      border-radius:50%; font:650 17px system-ui; box-shadow:0 4px 16px #24146152,inset 0 1px 2px #ffffff5e;
      cursor:pointer; touch-action:none; pointer-events:auto; user-select:none; -webkit-tap-highlight-color:transparent;
      transition:opacity .24s,transform .24s }
    button.idle:not(:focus-visible) { opacity:.45 }
    button:focus-visible { outline:3px solid #9af3e0; outline-offset:2px }
    button:active { transform:scale(.94) }
    button.held { background:#22695e }
    span { position:absolute; top:50%; transform:translateY(-50%); right:52px;
      font:600 12px/1.45 system-ui; color:white; white-space:nowrap; border-radius:16px;
      background:#201e39f2; padding:8px 12px; box-shadow:0 4px 16px #221d5340 }
    span:empty { display:none }
    span.left { left:52px; right:auto }
    @media(prefers-reduced-motion:reduce) { button { transition:none } }
  `;
  button.textContent = "弹";
  button.ariaLabel = "打开弹幕嫁接";
  button.setAttribute("aria-description", guide);
  label.setAttribute("role", "status");
  root.append(css, button, label);
  function wake() {
    clearTimeout(idle);
    button.classList.remove("idle");
    idle = setTimeout(() => { if (!gesture) button.classList.add("idle"); }, 3200);
  }
  function tip(text, duration = 1650) {
    clearTimeout(clearLabel);
    label.textContent = text;
    if (duration) clearLabel = setTimeout(() => label.textContent = "", duration);
  }
  function help() {
    wake();
    tip(guide, 4400);
  }
  function bounds() {
    const { x, y, width, height } = viewportRect();
    // Leave room for native scrubbers when a video fills a landscape display.
    const floor = width > height ? 68 : 16;
    return { x:x+10, y:y+12, dx:Math.max(0, width-64), dy:Math.max(0, height-56-floor) };
  }
  function place(x, y) {
    host.style.left = `clamp(env(safe-area-inset-left),${x}px,calc(100% - 44px - env(safe-area-inset-right)))`;
    host.style.top = `clamp(env(safe-area-inset-top),${y}px,calc(100% - 44px - env(safe-area-inset-bottom)))`;
  }
  function snap() {
    if (gesture || !visible) return;
    const b = bounds();
    const x = b.x + (left ? 0 : b.dx);
    let y = b.y + b.dy * (ratio ?? .79);
    // Respect an explicit position. For a first visit, prefer the free area below the video.
    const r = ratio == null && primary()?.getBoundingClientRect();
    if (r && y + 44 > r.top && y < r.bottom && x + 44 > r.left && x < r.right) {
      if (r.bottom + 12 <= b.y + b.dy) y = r.bottom + 12;
      else if (r.top - 56 >= b.y) y = r.top - 56;
    }
    label.classList.toggle("left", left);
    place(x, y);
  }
  function cancelTap() {
    clearTimeout(pendingTap);
    pendingTap = undefined;
  }
  function cancel() {
    cancelTap();
    clearTimeout(gesture?.timer);
    if (gesture?.clearing) player?.key("release");
    gesture = null;
    button.classList.remove("held");
    tip("");
    snap();
  }
  button.oncontextmenu = e => e.preventDefault();
  button.onpointerdown = e => {
    if (!e.isTrusted || !e.isPrimary || e.button || gesture) return;
    e.stopPropagation();
    button.setPointerCapture(e.pointerId);
    const g = gesture = { id:e.pointerId, x:e.clientX, y:e.clientY, pair:!!pendingTap,
      originX:host.offsetLeft, originY:host.offsetTop };
    cancelTap();
    wake();
    tip("");
    g.timer = setTimeout(async () => {
      const state = await player?.command({action:"now"});
      if (gesture !== g || g.drag) return;
      g.held = true;
      if (!state?.key) return help();
      if (state.hidden) return tip("弹幕已隐藏 · 双击恢复");
      g.clearing = true;
      player.key("c");
      button.classList.add("held");
      tip("松开恢复", 0);
    }, 420);
  };
  button.onpointermove = e => {
    if (!e.isTrusted || gesture?.id !== e.pointerId || gesture.held) return;
    const g = gesture, dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.drag && Math.hypot(dx, dy) < 9) return;
    clearTimeout(g.timer);
    g.drag = true;
    const b = bounds();
    place(clamp(g.originX + dx, b.x, b.x + b.dx), clamp(g.originY + dy, b.y, b.y + b.dy));
  };
  button.onpointerup = async e => {
    if (!e.isTrusted || gesture?.id !== e.pointerId) return;
    e.stopPropagation();
    const g = gesture;
    if (g.drag) {
      const b = bounds();
      left = host.offsetLeft < b.x + b.dx / 2;
      ratio = clamp((host.offsetTop - b.y) / (b.dy || 1), 0, 1);
      try { GM_setValue(key, {left, ratio}); } catch {}
    }
    cancel();
    wake();
    if (g.drag || g.held) return;
    const state = await player?.command({action:"now"});
    if (!state?.key) return toggle();
    if (g.pair) {
      player.key("h");
      tip(state.hidden ? "已显示弹幕" : "弹幕已隐藏 · 双击恢复");
      return;
    }
    pendingTap = setTimeout(() => { pendingTap = undefined; toggle(); }, 285);
  };
  button.onclick = e => {
    e.stopPropagation();
    // Pointer taps were handled on release. Retain keyboard and assistive activation.
    if (e.isTrusted && !e.detail && !e.pointerType) { cancelTap(); toggle(); }
  };
  button.onpointercancel = button.onlostpointercapture = e => {
    if (e.isTrusted && gesture?.id === e.pointerId) cancel();
  };
  window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); });
  window.visualViewport?.addEventListener("scroll", snap);
  window.visualViewport?.addEventListener("resize", snap);
  window.addEventListener("resize", snap);
  function show(parent, next) {
    if (host.parentNode !== parent) { cancel(); parent.append(host); snap(); }
    if (visible === next) return;
    visible = next;
    host.style.setProperty("display", next ? "block" : "none", "important");
    if (!next) return cancel();
    snap();
    wake();
    if (player && !taught) player.command({action:"now"}).then(state => {
      if (!visible || !state.key) return;
      taught = true;
      help();
      try { GM_setValue("launcher:guided", true); } catch {}
    });
  }
  return {show, help};
}

function update() {
  const video = primary();
  const watch = /^(www\.)?showkan\.com$/.test(location.hostname) && location.pathname.startsWith("/watch/");
  const fs = document.fullscreenElement;
  const parent = fs && fs.tagName !== "VIDEO" ? fs : document.documentElement;
  const rect = video?.getBoundingClientRect();
  const eligible = watch || !!(rect && rect.width >= 140 && rect.height >= 78 &&
    rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth &&
    getComputedStyle(video).visibility === "visible");
  if (!eligible && !launcher) return;
  launcher ??= makeLauncher();
  const typing = document.activeElement?.matches("input,textarea,select") || document.activeElement?.isContentEditable;
  launcher.show(parent, eligible && !typing && !player?.panelOpen());
}
onSheetChange(update);
document.addEventListener("fullscreenchange", update);
update();
setInterval(update, 1200);

const attempted = new WeakMap();
async function follow(video) {
  if (!video || player || manual || video.paused || video !== primary()) return;
  const src = video.currentSrc;
  if (!src || attempted.get(video) === src) return;
  attempted.set(video, src);
  const current = () => !manual && video === primary() && !video.paused && video.currentSrc === src;
  const items = await follows();
  if (items.some(x => x.auto) && current()) await startFollow(video, app, items, current);
}
const schedule = video => setTimeout(() => follow(video).catch(() => {}), 550);
document.addEventListener("playing", e => {
  if (e.target instanceof HTMLVideoElement) { update(); schedule(e.target); }
}, true);
schedule(primary());
