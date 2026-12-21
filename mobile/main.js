import "../worker.js";
import { attach } from "../screen.js";
import { follows, startFollow } from "../follow.js";

let player, launcher, button, manual = 0;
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
  }
} catch (error) { console.warn("弹幕嫁接菜单不可用", error); }

function update() {
  const video = primary();
  const watch = /^(www\.)?showkan\.com$/.test(location.hostname) && location.pathname.startsWith("/watch/");
  if (!video && !launcher && !watch) return;
  if (!launcher) {
    launcher = document.createElement("div");
    const shadow = launcher.attachShadow({ mode: "closed" });
    button = document.createElement("button");
    button.textContent = "弹";
    button.ariaLabel = "打开弹幕嫁接";
    button.style.cssText = "all:initial;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:linear-gradient(140deg,#867aff,#5037cf);color:white;font:600 17px system-ui;box-shadow:0 3px 18px #36236d50;touch-action:manipulation;cursor:pointer";
    button.onclick = e => { if (e.isTrusted) toggle(); };
    shadow.append(button);
    launcher.style.cssText = "all:initial;position:fixed;z-index:2147483645;right:max(10px,env(safe-area-inset-right));bottom:max(18%,env(safe-area-inset-bottom));";
  }
  const fs = document.fullscreenElement;
  const parent = fs && fs.tagName !== "VIDEO" ? fs : document.documentElement;
  if (launcher.parentNode !== parent) parent.append(launcher);
  const visible = watch || (video && video.clientWidth >= 140 && video.clientHeight >= 78);
  launcher.style.setProperty("display", visible && !player?.panelOpen() ? "block" : "none", "important");
}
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
