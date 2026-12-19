import { createPanel } from "./panel.js";
import {
  clock,
  element as el,
  preferences,
  indexAt,
  peaks,
  shifted,
  rpc,
  summarize,
  mix,
  neighbor,
  mark,
  suggest,
  safeId,
} from "./core.js";

function primary() {
  return [...document.querySelectorAll("video")].sort(
    (a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight,
  )[0];
}
export function attach() {
  const host = el("div");
  host.id = "graft-view";
  host.style.cssText =
    "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483646;display:block";
  const root = host.attachShadow({ mode: "closed" });
  document.documentElement.append(host);
  const stage = el("div", "stage"),
    canvas = el("canvas"),
    pen = canvas.getContext("2d");
  const css = el("style");
  css.textContent =
    "*{box-sizing:border-box} .stage{position:absolute;overflow:hidden} canvas{display:block;width:100%;height:100%} button,.hint{font:600 12px/1.5 system-ui,sans-serif;border:0;border-radius:9px;background:#102929ee;color:white;padding:6px 10px;pointer-events:auto;cursor:pointer}button:hover{background:#0b695c} .dock,.inspect,.hint{position:absolute;display:flex;align-items:center;gap:4px;padding:4px;border:1px solid #ffffff23;border-radius:13px;backdrop-filter:blur(12px);background:#102929e8} .dock{left:14px;bottom:62px} .dock button{background:transparent;color:#c8ffea} .dock button:hover{background:#ffffff24} .inspect{pointer-events:auto;z-index:4}.inspect button:first-child{background:#087969}.hint{bottom:102px;left:14px;max-width:85%;padding:8px 12px;pointer-events:none}.pin{position:absolute;bottom:29px;width:14px;height:14px;border-radius:50%;padding:0;background:#7affcd;border:2px solid #fff;box-shadow:0 0 9px #35ffc4;transform:translateX(-50%)}[hidden]{display:none!important}.pane{position:absolute;left:18px;top:2vh;pointer-events:auto;z-index:8}";
  const dock = el("div", "dock"),
    pins = el("div"),
    hint = el("div", "hint"),
    inspect = el("div", "inspect");
  hint.hidden = inspect.hidden = true;
  stage.append(canvas, pins, dock, hint, inspect);
  root.append(css, stage);
  let video,
    src,
    panel,
    meta,
    raw = [],
    lines = [],
    ticket = 0,
    cuts = [],
    offset = 0,
    prefs,
    frame = 0,
    lastMove = 0,
    alt = false,
    flashTimer,
    chart = { bins: [], pins: [] },
    savedDuration,
    hit = [],
    mapKey,
    seasonKey;
  let width = 0,
    height = 0,
    lanes = [],
    cursor = 0,
    prior = -100,
    lastSize = 0;
  const flash = (s) => {
    hint.textContent = s;
    hint.hidden = false;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (hint.hidden = true), 2700);
  };
  const safe =
    (fn) =>
    async (...a) => {
      try {
        return await fn(...a);
      } catch (e) {
        flash(e.message);
      }
    };
  function control(name, fn, style = "") {
    const b = el("button", style, name);
    b.onclick = safe(fn);
    return b;
  }
  function hide() {
    panel?.remove();
    panel = null;
  }
  function toggle() {
    if (panel) return hide();
    panel = createPanel({
      send: (x) => command(x),
      status: { video: !!primary(), title: document.title },
      close: hide,
    });
    panel.className = "pane";
    root.append(panel);
  }
  function tools() {
    dock.replaceChildren(
      control("弹幕嫁接", toggle),
      control("‹", () => step(-1)),
      control("−", () => shift(-0.5)),
      control((offset > 0 ? "+" : "") + offset.toFixed(1) + "s", () => shift(-offset)),
      control("+", () => shift(0.5)),
      control(["清爽", "标准", "满屏"][prefs.density], density),
      control("›", () => step(1)),
      control("卸载", stop),
    );
  }
  function refresh() {
    prior = -100;
    lines = summarize(raw, prefs);
    savedDuration = null;
    tools();
  }
  async function update(fields) {
    prefs = { ...prefs, ...fields };
    await chrome.storage.local.set({ prefs });
  }
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.prefs) {
      prefs = changes.prefs.newValue;
      if (meta) refresh();
    }
  });
  const density = () => update({ density: (prefs.density + 1) % 3 });
  function shift(delta) {
    if (!meta) return;
    offset = Math.round((offset + delta) * 100) / 100;
    cuts = cuts.map((c) => ({ ...c, delay: c.delay + delta }));
    prior = -100;
    tools();
    return chrome.storage.local.set({ [mapKey]: cuts, [seasonKey]: offset });
  }
  function stop() {
    ticket++;
    meta = null;
    raw = [];
    lines = [];
    stage.hidden = true;
    inspect.hidden = true;
    cancelAnimationFrame(frame);
  }
  async function load(args, v = primary(), url = v?.currentSrc) {
    if (!v) throw Error("当前页面没有可用视频");
    const my = ++ticket;
    const id = args.key || (await rpc("cache", args));
    const entry = await rpc("get", { key: id });
    const key = safeId(location.origin, entry.meta.source, entry.meta.show.id);
    const map = safeId(key, id, Math.round(v.duration || 0));
    const data = await chrome.storage.local.get([key, map]);
    const config = await preferences();
    if (my !== ticket || v !== primary() || url !== v.currentSrc)
      throw Error("视频或选择已变更，本次装填取消");
    if (meta && video === v && ["join", "overlay"].includes(args.mode)) {
      raw = mix(raw, entry.lines, args.mode === "join" ? v.currentTime : null);
      meta = { ...meta, ep: { ...meta.ep, title: meta.ep.title + " + " + entry.meta.ep.title } };
    } else {
      meta = entry.meta;
      raw = entry.lines;
      seasonKey = key;
      mapKey = map;
      offset = data[key] || 0;
      cuts = data[map] || [];
    }
    prefs = config;
    video = v;
    src = url;
    stage.hidden = false;
    lastMove = performance.now();
    inspect.hidden = true;
    refresh();
    cancelAnimationFrame(frame);
    paint();
    if (raw.length > 35000) flash("弹幕较多 · Alt + D 可切换清爽模式");
    return { n: raw.length };
  }
  async function step(inc, key, automatic = false) {
    const my = ++ticket,
      v = primary(),
      url = v?.currentSrc;
    const current = key ? (await rpc("get", { key })).meta : meta;
    if (!current || current.source === "local") throw Error("请先选择在线节目");
    const { source, show } = current;
    const items = await rpc("list", { source, show }),
      ep = neighbor(items, current.ep.id, inc);
    if (my !== ticket) return;
    if (!ep) throw Error("找不到相邻正片，请在列表中选择");
    if (automatic) {
      const clean = (t) => t.replace(/\s/g, "");
      const expected = mark(document.title);
      if (
        !expected ||
        clean(suggest(document.title)) !== clean(show.title) ||
        JSON.stringify(mark(ep.title)) !== JSON.stringify(expected)
      )
        return;
    }
    return load({ source, show, ep }, v, url);
  }
  async function command(m, v = primary(), url = v?.currentSrc) {
    if (m.action === "load" || m.action === "select") return load(m, v, url);
    if (m.action === "stop") {
      stop();
      return true;
    }
    if (m.action === "step") return step(m.inc, m.key);
    if (!meta) throw Error("尚未装填弹幕，请先在弹幕库中选择");
    const t = video.currentTime;
    switch (m.action) {
      case "now":
        return { title: meta.ep.title, offset };
      case "near": {
        const at = shifted(cuts, t, offset);
        let list = m.q ? raw.filter((r) => r[1].includes(m.q)) : raw;
        const start = m.q ? 0 : Math.max(0, indexAt(list, at) - 2);
        return list.slice(start, start + 60).map((r) => [r[0], r[1], Math.abs(r[0] - at) < 0.75]);
      }
      case "block":
        return update({ block: [...new Set([...prefs.block, m.str])] });
      case "align":
        cuts = [...cuts.filter((c) => Math.abs(c.at - t) > 0.1), { at: t, delay: t - m.t }].sort(
          (a, b) => a.at - b.at,
        );
        prior = -100;
        flash("已校准至 " + clock(t));
        return chrome.storage.local.set({ [mapKey]: cuts });
      case "shift":
        return shift(m.delta);
      case "reset":
        cuts = [];
        return shift(-offset);
      case "seek":
        video.currentTime = Math.max(0, m.t + t - shifted(cuts, t, offset));
        return true;
    }
  }
  function choose(x, y, item) {
    inspect.hidden = false;
    const str = item.text;
    const apply = (fn) => async () => {
      inspect.hidden = true;
      await fn();
      flash("已处理 · " + str.slice(0, 16));
    };
    inspect.replaceChildren(
      control(
        "屏蔽",
        apply(() => command({ action: "block", str })),
      ),
      control(
        "折叠",
        apply(() => update({ force: [...prefs.force, str] })),
      ),
      control(
        "复制",
        apply(() => navigator.clipboard.writeText(str)),
      ),
      control("×", () => (inspect.hidden = true)),
    );
    inspect.style.left = Math.max(6, Math.min(x - 48, width - inspect.offsetWidth - 6)) + "px";
    inspect.style.top = Math.max(6, Math.min(y + 14, height - inspect.offsetHeight - 6)) + "px";
  }
  function drawGraph() {
    if (video.duration !== savedDuration) {
      savedDuration = video.duration;
      chart = peaks(raw, video.duration);
      pins.replaceChildren();
      for (const p of chart.pins) {
        const pin = control(
          "",
          () => {
            video.currentTime = Math.max(0, p.at + offset - 4);
            flash(p.tip);
          },
          "pin",
        );
        pin.style.left = Math.max(2, Math.min(98, (p.at / video.duration) * 100)) + "%";
        pin.title = p.tip;
        pin.onpointerenter = () => flash(p.tip);
        pins.append(pin);
      }
    }
    const max = Math.max(1, ...chart.bins),
      step = width / 72;
    chart.bins.forEach((n, i) => {
      pen.fillStyle =
        i * step < (width * video.currentTime) / video.duration ? "#7af7cc" : "#ffffff7f";
      pen.fillRect(i * step, height - 22, Math.max(1, step - 2), -Math.sqrt(n / max) * 16);
    });
  }
  function launch(at, size, tracks, speed) {
    // Fixed pixels per video second keeps consecutive rows from overtaking one another.
    while (cursor < lines.length && lines[cursor][0] <= at) {
      const [t, str, c, mode, n] = lines[cursor++];
      let lane = lanes.findIndex((track) => !track.length || track.at(-1).tail < t);
      if (lane < 0) continue;
      const label = str + (n > 1 ? "  ×" + n : ""),
        w = Math.ceil(pen.measureText(label).width) + 18;
      lanes[lane].push({ t, text: str, label, w, c, n, tail: t + (w + 18) / speed });
    }
  }
  function renderComments() {
    const size = Math.round(prefs.font * (document.fullscreenElement ? 1.15 : 1));
    const speed = Math.max(90, width / 9) / Math.sqrt(Math.max(1, video.playbackRate));
    const at = shifted(cuts, video.currentTime, offset);
    const tracks = Math.max(
      1,
      Math.floor(
        ((height - 10) * Math.min(prefs.safe ? 0.82 : 1, [0.33, 0.72, 1][prefs.density])) /
          (size + 11),
      ),
    );
    pen.font = "600 " + size + "px system-ui,sans-serif";
    pen.textBaseline = "middle";
    if (at < prior || at - prior > 1 || tracks !== lanes.length || lastSize !== size) {
      lanes = Array.from({ length: tracks }, () => []);
      cursor = indexAt(lines, at - width / speed - 2);
    }
    lastSize = size;
    prior = at;
    launch(at, size, tracks, speed);
    hit = [];
    pen.globalAlpha = prefs.opacity / 100;
    lanes.forEach((track, i) => {
      const y = 8 + i * (size + 11);
      while (track.length && (at - track[0].t) * speed > width + track[0].w) track.shift();
      for (const item of track) {
        const x = width - (at - item.t) * speed;
        hit.push({ ...item, x, y, h: size + 6 });
        if (item.n > 1) {
          pen.fillStyle = "#062f31e6";
          pen.beginPath();
          pen.roundRect(x, y, item.w, size + 6, 18);
          pen.fill();
          pen.fillStyle = "#9affd5";
        } else {
          pen.strokeStyle = "#000c";
          pen.lineWidth = 3;
          pen.lineJoin = "round";
          pen.strokeText(item.label, x + 9, y + size / 2 + 3);
          pen.fillStyle = "#" + item.c.toString(16).padStart(6, "0");
        }
        pen.fillText(item.label, x + 9, y + size / 2 + 3);
      }
    });
    pen.globalAlpha = 1;
  }
  function paint() {
    if (!meta) return;
    frame = requestAnimationFrame(paint);
    const rect = video.getBoundingClientRect();
    if (!video.isConnected || video.currentSrc !== src) {
      stage.hidden = true;
      return;
    }
    const w = Math.floor(rect.width),
      h = Math.floor(rect.height);
    stage.hidden = !w || !h;
    if (stage.hidden) return;
    const dpr = Math.min(2, devicePixelRatio);
    if (w !== width || h !== height) {
      width = w;
      height = h;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      stage.style.width = w + "px";
      stage.style.height = h + "px";
      prior = -100;
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    stage.style.transform = "translate(" + rect.left + "px," + rect.top + "px)";
    const active = performance.now() - lastMove < 3300 || video.paused;
    dock.hidden = pins.hidden = !active;
    pen.clearRect(0, 0, width, height);
    renderComments();
    if (active) drawGraph();
  }
  const over = (e) => {
    const b = canvas.getBoundingClientRect();
    return hit.find(
      (a) =>
        e.clientX - b.x >= a.x &&
        e.clientX - b.x < a.x + a.w &&
        e.clientY - b.y >= a.y &&
        e.clientY - b.y < a.y + a.h,
    );
  };
  window.addEventListener(
    "pointermove",
    (e) => {
      lastMove = performance.now();
      canvas.style.pointerEvents = meta && (video.paused || alt) && over(e) ? "auto" : "none";
      canvas.style.cursor = "pointer";
    },
    true,
  );
  canvas.onclick = (e) => {
    const a = over(e),
      b = canvas.getBoundingClientRect();
    if (a && (video.paused || alt)) {
      e.stopPropagation();
      choose(e.clientX - b.x, e.clientY - b.y, a);
    }
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
    if (e.key === "Alt") alt = true;
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "Alt") {
      alt = false;
      canvas.style.pointerEvents = "none";
    }
  });
  window.addEventListener("blur", () => (alt = false));
  document.addEventListener("fullscreenchange", () => {
    const fs = document.fullscreenElement;
    if (fs?.tagName !== "VIDEO") (fs || document.documentElement).append(host);
  });
  let pending = 0;
  setInterval(() => {
    if (!meta) return;
    const v = primary();
    if (v && v.currentSrc && (v !== video || src !== v.currentSrc)) {
      if (!pending) {
        const old = meta;
        stop();
        if (!prefs.auto || old.source === "local") return;
        const my = ticket;
        pending = setTimeout(async () => {
          pending = 0;
          if (my !== ticket) return;
          meta = old;
          try {
            await step(1, undefined, true);
          } catch {
          } finally {
            if (meta === old) meta = null;
          }
        }, 850);
      }
    }
  }, 450);
  return {
    command,
    key: safe((k) => {
      if (k === "k") return toggle();
      if (!meta) return;
      lastMove = performance.now();
      if (k === "d") return density();
      if (k === "[" || k === "]") return shift(k === "[" ? -0.5 : 0.5);
      return step(k === "," ? -1 : 1);
    }),
  };
}
