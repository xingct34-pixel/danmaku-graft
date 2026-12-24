import {
  timeline,
  calibrate,
  blockedBy,
  scopeKeys,
  nearLines,
  recapLines,
  makeHandoff,
  ruleWords,
  commentTime,
  videoTime,
} from "./playback.js";
import { afterPlay, adjustedPage, matchFollow, follows } from "./follow.js";
import { createPanel } from "./panel.js";
import {
  clock,
  element as el,
  preferences,
  indexAt,
  peaks,
  defaults,
  rpc,
  summarize,
  mix,
  neighbor,
  pageInfo,
  matchesPage,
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
  css.textContent +=
    ".dock,.inspect,.hint{border-radius:20px;background:linear-gradient(110deg,#242141ee,#16162ce8);backdrop-filter:blur(22px);box-shadow:0 8px 35px #110c332e;padding:6px;gap:2px;color:#eeeefe;max-width:94%;flex-wrap:wrap}.dock button,.inspect button{color:#f4f3ff;border-radius:16px;padding:7px 10px}.dock button:first-child,.inspect button:first-child{background:#7261ef;color:white}.dock button:hover{background:#6858d2}.recovery{pointer-events:auto;bottom:12%;font:13px system-ui;padding-left:14px}.hint{padding:10px 15px}.pin{background:#897aff;box-shadow:0 0 12px #bbadff}.pane{left:min(3vw,24px)}";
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
  let map = { rate: 1, offset: 0, cuts: [] },
    scoped = {},
    history = [],
    undoWord,
    hidden = false,
    held = false,
    pointer = {},
    blocked,
    clean = [],
    seasonOffset = 0,
    originalSite,
    combination = [],
    watchedKeys = [];
  const clockNow = () => commentTime(map, video.currentTime);
  const protect = () => prefs.packs.includes(0);
  const visibility = () => {
    hidden = !hidden;
    inspect.hidden = true;
    tools();
    lastMove = performance.now();
  };
  function toggle() {
    if (panel) return hide();
    panel = createPanel({
      send: (x) => command(x),
      status: { ...pageInfo(document, primary()), playing: !!meta },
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
      control(hidden ? "恢复" : "隐藏", visibility),
      control(["清爽", "标准", "满屏", "自适应"][prefs.density], density),
      control("›", () => step(1)),
      control("停止", stop),
    );
  }
  function refresh() {
    prior = -100;
    const keys = scopeKeys(meta);
    blocked = blockedBy({
      ...prefs,
      block: [...prefs.block, ...(scoped[keys.episode] || []), ...(scoped[keys.season] || [])],
    });
    clean = raw.filter((x) => !blocked(x[1]));
    lines = summarize(clean, { ...prefs, block: [], packs: [] });
    savedDuration = null;
    tools();
  }
  async function update(fields) {
    prefs = { ...prefs, ...fields };
    await chrome.storage.local.set({ prefs });
  }
  chrome.storage.onChanged.addListener((changes) => {
    if (!meta) return;
    const keys = scopeKeys(meta);
    if (changes.prefs) prefs = { ...defaults, ...changes.prefs.newValue };
    for (const key of Object.values(keys))
      if (changes[key]) scoped[key] = changes[key].newValue || [];
    if (changes.prefs || changes[keys.episode] || changes[keys.season]) refresh();
  });
  const density = () => update({ density: (prefs.density + 1) % 4 });
  function shift(delta) {
    return adjust({ action: "shift", delta });
  }
  function adjust(m) {
    const before = { map, seasonOffset, inherit: inherited };
    if (m.action === "undoTime") {
      const old = history.pop();
      if (!old) throw Error("还没有校准记录");
      map = old.map;
      seasonOffset = old.seasonOffset;
      inherited = old.inherit;
    } else {
      if (m.action === "applySeason") seasonOffset = map.offset;
      else if (m.action === "inherit") {
        map = timeline({ cuts: [], offset: seasonOffset });
        inherited = true;
      } else {
        if (m.action === "removeCut") map = { ...map, cuts: map.cuts.filter((_, i) => i !== m.i) };
        else map = calibrate(map, { ...m, at: video.currentTime });
        inherited = false;
      }
      history.push(before);
      if (history.length > 30) history.shift();
    }
    offset = map.offset;
    prior = -100;
    savedDuration = null;
    tools();
    const data = { [mapKey]: inherited ? [] : map };
    if (before.seasonOffset !== seasonOffset) data[seasonKey] = seasonOffset;
    return chrome.storage.local.set(data);
  }
  let inherited = true;
  const watched = () => {
    if (video?.currentSrc === src && watchedKeys.length)
      rpc("archiveFlags", { keys: watchedKeys, watched: true }).catch(() => {});
  };
  function bind(v) {
    video?.removeEventListener("ended", watched);
    video = v;
    src = v.currentSrc;
    v.addEventListener("ended", watched);
  }
  function stop() {
    ticket++;
    clearChoice();
    video?.removeEventListener("ended", watched);
    meta = null;
    raw = [];
    clean = [];
    hit = [];
    lanes = [];
    scoped = {};
    hidden = held = false;
    inspect.hidden = true;
    lines = [];
    stage.hidden = true;
    inspect.hidden = true;
    cancelAnimationFrame(frame);
  }
  async function load(args, v = primary(), url = v?.currentSrc) {
    if (!v) throw Error("当前页面没有可用视频");
    const my = ++ticket;
    clearChoice();
    const id = args.key || (await rpc("cache", args));
    const entry = await rpc("get", { key: id });
    // A handoff already carries calibrated times. Keep other local shows' offsets out.
    const showKey = entry.meta.source === "local" && entry.meta.resumeSec != null
      ? ["relay", entry.meta.show.title] : entry.meta.show.id;
    const key = safeId(location.origin, entry.meta.source, showKey);
    const timingKey = safeId(key, id, Number.isFinite(v.duration) ? Math.round(v.duration) : 0);
    const data = await chrome.storage.local.get([
      key,
      timingKey,
      ...Object.values(scopeKeys(entry.meta)),
    ]);
    const config = await preferences();
    if (my !== ticket || v !== primary() || url !== v.currentSrc)
      throw Error("视频或选择已变更，本次装填取消");
    if (args.resume === true) {
      const pos = entry.meta.resumeSec;
      if (entry.meta.source !== "local" || args.mode !== "replace" ||
          !Number.isFinite(pos) || pos <= 0 || !Number.isFinite(v.duration) || pos >= v.duration)
        throw Error("接力进度不在当前视频内，请检查分集或点标题只加载弹幕");
      v.currentTime = pos;
    }
    if (meta && video === v && ["join", "overlay"].includes(args.mode)) {
      raw = mix(raw, entry.lines, args.mode === "join" ? (args.joinAt ?? v.currentTime) : null);
      combination.push({
        key: id,
        mode: args.mode,
        ...(args.mode === "join" ? { at: args.joinAt ?? v.currentTime } : {}),
      });
      watchedKeys.push(id);
      meta = { ...meta, ep: { ...meta.ep, title: meta.ep.title + " + " + entry.meta.ep.title } };
    } else {
      meta = entry.meta;
      raw = entry.lines;
      seasonKey = key;
      mapKey = timingKey;
      seasonOffset = Number(data[key]) || 0;
      const saved = data[mapKey];
      inherited = !saved || (Array.isArray(saved) && !saved.length);
      map = timeline(
        saved && !Array.isArray(saved) ? saved : { offset: seasonOffset, cuts: saved || [] },
      );
      offset = map.offset;
      history = [];
      scoped = data;
      undoWord = null;
      originalSite = pageInfo(document, v);
      combination = [];
      watchedKeys = [id];
      hidden = false;
    }
    prefs = config;
    bind(v);
    stage.hidden = false;
    lastMove = performance.now();
    inspect.hidden = true;
    refresh();
    cancelAnimationFrame(frame);
    paint();
    if (args.automatic) flash("已匹配 · " + meta.ep.title);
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
    if (automatic && !matchesPage(pageInfo(document, v), show, ep)) return;
    const result = await load({ source, show, ep }, v, url);
    afterPlay({ source, show, ep }, items).catch(() => {});
    return result;
  }
  async function command(m, v = primary(), url = v?.currentSrc) {
    if (m.action === "load" || m.action === "select") {
      if (["overlay", "join"].includes(m.mode) && (!meta || v !== video))
        throw Error("请先加载第一集弹幕，再叠加或接续");
      return load(m, v, url);
    }
    if (m.forKey && m.forKey !== meta?.key) throw Error("播放内容已切换，请重新打开面板");
    if (!meta && ["now", "near"].includes(m.action)) return {};
    if (m.action === "stop") {
      stop();
      return true;
    }
    if (m.action === "step") return step(m.inc, m.key);
    if (!meta) throw Error("尚未装填弹幕，请先在弹幕库中选择");
    const t = video.currentTime,
      at = clockNow(),
      keys = scopeKeys(meta);
    const stars = scoped[keys.stars] || [];
    switch (m.action) {
      case "handoff":
      case "recap": {
        if (video !== v || !video.isConnected || video.currentSrc !== src)
          throw Error("视频已切换，请重新打开面板");
        if (m.action === "handoff") return makeHandoff(meta, clean, map, t);
        const end = Number.isFinite(m.end) ? Math.max(0, Math.min(m.end, t)) : t;
        return { ...recapLines(clean, map, end, m.page), key: meta.key };
      }
      case "now":
        return {
          ...meta,
          title: meta.ep.title,
          offset,
          time: t,
          timeline: map,
          seasonOffset,
          hidden,
          held,
          stars,
          combination,
        };
      case "restoreMix": {
        const now = ticket;
        if (!Array.isArray(m.items) || !m.items.length || m.items.length > 20)
          throw Error("组合最多 20 个额外片段");
        const base = await rpc("get", { key: meta.key, peek: true });
        let joined = base.lines;
        let label = base.meta.ep.title;
        for (const item of m.items) {
          if (
            !["join", "overlay"].includes(item.mode) ||
            typeof item.key !== "string" ||
            (item.mode === "join" &&
              (!Number.isFinite(item.at) || item.at < 0 || item.at >= v.duration))
          )
            throw Error("请检查片段的类型和拼接时间");
          const entry = await rpc("get", { key: item.key, peek: true });
          joined = mix(joined, entry.lines, item.mode === "join" ? item.at : null);
          label += " + " + entry.meta.ep.title;
        }
        if (now !== ticket || v !== video || v.currentSrc !== src) throw Error("视频已切换");
        combination = m.items;
        watchedKeys = [base.meta.key, ...m.items.map((x) => x.key)];
        raw = joined;
        meta = { ...base.meta, ep: { ...base.meta.ep, title: label } };
        refresh();
        return true;
      }
      case "hide":
        visibility();
        return true;
      case "near": {
        const page = nearLines(clean, at, m.q, m.page, protect());
        return {
          ...page,
          key: meta.key,
          rows: page.rows.map(([s, text]) => [s, text, Math.abs(s - at) < 0.75]),
        };
      }
      case "unstar":
      case "star": {
        const list = stars.filter((x) => x.t !== m.t || x.text !== m.str);
        if (m.action === "star") list.push({ t: m.t, text: m.str });
        scoped[keys.stars] = list.sort((a, b) => a.t - b.t);
        return chrome.storage.local.set({ [keys.stars]: scoped[keys.stars] });
      }
      case "block":
      case "undoBlock": {
        const undo = m.action === "undoBlock";
        if (undo && !undoWord) throw Error("没有可撤销的屏蔽");
        const key = undo ? undoWord.key : m.scope === "global" ? null : keys[m.scope || "episode"];
        const words = key ? scoped[key] || [] : prefs.block;
        if (!undo && words.includes(m.str)) throw Error("已屏蔽");
        const next = ruleWords(undo ? words.filter((t) => t !== undoWord.str) : [...words, m.str]);
        undoWord = undo ? null : { str: m.str, key };
        if (!key) return update({ block: next });
        scoped[key] = next;
        return chrome.storage.local.set({ [key]: next });
      }
      case "seek":
        video.currentTime = videoTime(map, m.t, t);
        return true;
      case "seekVideo":
        video.currentTime = m.at;
        return true;
      default:
        return adjust(m);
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
        "收藏",
        apply(() => command({ action: "star", t: item.t, str })),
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
      chart = peaks(clean, video.duration);
      pins.replaceChildren();
      for (const p of chart.pins) {
        const pin = control(
          "",
          () => {
            video.currentTime = Math.max(0, videoTime(map, p.at, video.currentTime) - 4);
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
    const at = clockNow();
    const slot = Math.floor(at / 4) * 4;
    const freq = (indexAt(lines, slot + 4) - indexAt(lines, slot - 2)) / 6;
    const fraction = Math.min(
      prefs.portion / 100,
      prefs.safe ? 0.82 : 1,
      [0.33, 0.72, 1, freq >= 18 ? 0.42 : freq >= 8 ? 0.58 : 0.8][prefs.density],
    );
    const tracks = Math.max(1, Math.floor(((height - 10) * fraction) / (size + 11)));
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
    const alpha = (prefs.opacity / 100) * (prefs.pauseFade && video.paused ? 0.34 : 1);
    const space = Math.max(0, height * (prefs.safe ? 0.82 : 1) - tracks * (size + 11));
    const origin = prefs.area === "center" ? space / 2 : prefs.area === "bottom" ? space : 0;
    lanes.forEach((track, i) => {
      const y = origin + 8 + i * (size + 11);
      while (track.length && (at - track[0].t) * speed > width + track[0].w) track.shift();
      for (const item of track) {
        const x = width - (at - item.t) * speed;
        pen.globalAlpha =
          alpha *
          (prefs.avoidMouse &&
          Math.abs(pointer.y - y) < 55 &&
          pointer.x > x - 33 &&
          pointer.x < x + item.w + 33
            ? 0.16
            : 1);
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
    dock.hidden = held || !active;
    pins.hidden = !active;
    pen.clearRect(0, 0, width, height);
    if (hidden || held) {
      pins.hidden = true;
      hit = [];
      canvas.style.pointerEvents = "none";
      return;
    }
    renderComments();
    if (active && !protect()) drawGraph();
    else pins.hidden = true;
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
      if (meta && prefs.avoidMouse) {
        const b = canvas.getBoundingClientRect();
        pointer = { x: e.clientX - b.x, y: e.clientY - b.y };
      }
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
  let pending = false,
    choice,
    choiceTimer;
  function clearChoice() {
    choice?.remove();
    clearTimeout(choiceTimer);
  }
  function promptChange(text, v) {
    clearChoice();
    choice = el("div", "dock recovery");
    choice.append(
      el("span", "", text),
      control("继续原集", () => {
        if (v !== primary()) return;
        bind(v);
        prior = -100;
        clearChoice();
      }),
      control("重新选集", () => {
        stop();
        hide();
        toggle();
      }),
      control("×", stop),
    );
    root.append(choice);
    choiceTimer = setTimeout(stop, 20000);
  }
  async function changeVideo() {
    if (!meta || pending) return;
    const v = primary();
    if (!v?.currentSrc || (v === video && src === v.currentSrc)) return;
    const next = v.currentSrc,
      old = meta,
      my = ticket;
    const current = () => my === ticket && v === primary() && v.currentSrc === next;
    pending = true;
    try {
      for (const ms of [850, 1250, 1900]) {
        await new Promise((r) => setTimeout(r, ms));
        if (!current()) return;
        const info = pageInfo(document, v);
        const sameDuration =
          info.duration &&
          originalSite.duration &&
          Math.abs(info.duration - originalSite.duration) < 4;
        if (
          (sameDuration &&
            info.title === originalSite.title &&
            info.episode === originalSite.episode &&
            info.name === originalSite.name &&
            info.date === originalSite.date) ||
          (matchesPage(info, old.show, old.ep) && (!old.ep.duration || sameDuration))
        ) {
          bind(v);
          prior = -100;
          clearChoice();
          return;
        }
        if (info.confident && info.episode !== originalSite.episode && v.readyState > 0) break;
      }
      if (!current()) return;
      if (prefs.auto && old.source !== "local") {
        const items = await rpc("list", { source: old.source, show: old.show });
        const info = pageInfo(document, v);
        const page = adjustedPage(info, matchFollow(await follows(), info));
        const ep = neighbor(items, old.ep.id);
        if (!current()) return;
        if (
          ep &&
          matchesPage(page, old.show, ep) &&
          (!page.date || !ep.date || page.date === ep.date)
        ) {
          await load({ source: old.source, show: old.show, ep, automatic: true }, v, next);
          afterPlay({ ...old, ep }, items).catch(() => {});
          return;
        }
      }
      promptChange("画面已切换，确认弹幕", v);
    } catch (e) {
      if (meta === old && v === primary() && v.currentSrc === next)
        promptChange("续集失败 · " + e.message.slice(0, 42), v);
    } finally {
      pending = false;
    }
  }
  setInterval(() => {
    if (!choice?.isConnected) changeVideo();
  }, 550);
  return {
    command,
    key: safe((k) => {
      if (k === "k") return toggle();
      if (!meta) return;
      lastMove = performance.now();
      if (k === "release" || k === "c") {
        held = k === "c";
        if (held) {
          inspect.hidden = true;
          hint.hidden = true;
        }
        return;
      }
      if (k === "h") return visibility();
      if (k === "d") return density();
      if (k === "[" || k === "]") return shift(k === "[" ? -0.5 : 0.5);
      return step(k === "," ? -1 : 1);
    }),
  };
}
