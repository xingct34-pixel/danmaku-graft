import {
  element as el,
  sources,
  mark,
  extra,
  suggest,
  rpc,
  safeId,
  decodeFile,
  clock,
  filters,
  preferences,
} from "./core.js";
const count = (n) => n.toLocaleString("zh-CN");
function button(label, handler, style = "") {
  const e = el("button", style, label);
  e.type = "button";
  e.onclick = handler;
  return e;
}
function input(placeholder) {
  const e = el("input");
  e.placeholder = placeholder;
  e.setAttribute("aria-label", placeholder);
  return e;
}
function line(...nodes) {
  const e = el("div", "line");
  e.append(...nodes);
  return e;
}
function tile(name, details, fn) {
  const e = button("", fn, "tile");
  e.append(el("strong", "", name), el("small", "", details));
  return e;
}
const tabs = ["搜节目", "弹幕库", "播放中", "偏好"];
export function createPanel({ send, status, popup, close }) {
  const host = el("div");
  const root = host.attachShadow({ mode: "open" });
  const style = el("link");
  style.rel = "stylesheet";
  style.href = chrome.runtime.getURL("panel.css");
  const panel = el("main", popup ? "popup" : "floating");
  const logo = el("img");
  logo.src = chrome.runtime.getURL("icons/48.png");
  logo.alt = "";
  const header = line(
    logo,
    el("h1", "", "弹幕嫁接"),
    el("small", "brand", "Danmaku Graft"),
    button("×", close, "close"),
  );
  const nav = el("nav"),
    body = el("section"),
    toast = el("output");
  panel.append(header, nav, body, toast);
  root.append(style, panel);
  let view = 0,
    epoch = 0,
    source = "iqiyi",
    comparison = false,
    term = "",
    results = new Map(),
    noticeTimer,
    prefs;
  const display = (...nodes) => body.replaceChildren(...nodes);
  const notice = (s) => {
    toast.textContent = s;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (toast.textContent = ""), 3800);
  };
  const guard =
    (fn) =>
    async (...a) => {
      try {
        await fn(...a);
      } catch (e) {
        notice(e.message);
      }
    };
  const use = guard(async (key, mode = "replace") => {
    notice("正在装填…");
    const result = await send({ action: "load", key, mode });
    notice("已装填 " + count(result.n) + " 条弹幕");
    if (!popup) setTimeout(close, 600);
  });
  async function route(i) {
    view = i;
    const ticket = ++epoch;
    body.scrollTop = 0;
    nav.replaceChildren(...tabs.map((t, j) => button(t, () => route(j), j === i ? "on" : "")));
    prefs = await preferences();
    if (ticket !== epoch) return;
    panel.dataset.theme = prefs.theme;
    display(el("small", "hint", "读取中…"));
    await guard([search, library, playing, settings][i])(ticket);
  }
  function search(ticket) {
    const q = input("输入节目名、BV 号或 ss 号");
    q.value = term;
    const submit = button("搜索", () => run(q.value), "primary");
    const form = line(q, submit),
      chips = el("div", "sources"),
      rows = el("div", "results");
    const compare = button("全网比源", () => {
      comparison = !comparison;
      if (q.value.trim()) run(q.value);
      else draw();
    });
    const caption = line(el("h2", "", "选择来源"), compare);
    const hint = suggest(status?.title || "");
    display(form, caption, chips, rows);
    q.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) run(q.value);
    };
    function draw() {
      if (epoch !== ticket) return;
      q.placeholder =
        {
          tencent: "粘贴腾讯视频单集网址",
          sohu: "输入搜狐专辑 ID，例如 9434506",
          migu: "咪咕内容 ID · 弹幕需兼容服务",
          youku: "输入节目名 · 弹幕需兼容服务",
          bili: "输入节目名、BV 号或 ss 号",
          ddp: "请先在偏好中连接兼容服务",
        }[source] || "输入节目名，例如 种地吧";
      compare.className = comparison ? "accent chosen" : "accent";
      compare.setAttribute("aria-pressed", String(comparison));
      chips.replaceChildren(
        ...Object.entries(sources).map(([k, name]) => {
          const a = results.get(k);
          const b = button(
            name,
            () => {
              source = k;
              chrome.storage.local.set({ source });
              if (q.value.trim() !== term || !results.has(k)) run(q.value);
              else draw();
            },
            k === source ? "chosen" : "",
          );
          if (comparison && a !== undefined)
            b.append(el("b", "", Array.isArray(a) ? a.length : a === null ? "…" : "!"));
          return b;
        }),
      );
      const list = results.get(source);
      if (list === undefined) {
        const art = el("div", "art");
        art.innerHTML =
          '<svg width="174" height="94" viewBox="0 0 174 94" aria-hidden="true"><rect x="30" y="10" width="114" height="74" rx="14" fill="currentColor" opacity=".1"/><path d="M26 30h56M93 60h54" stroke="currentColor" stroke-width="17" stroke-linecap="round"/><path d="M118 27h33M27 62h29" stroke="currentColor" opacity=".34" stroke-width="6" stroke-linecap="round"/><path d="M25 30h8m6 0h29M105 60h23m6 0h8" stroke="white" stroke-width="3" stroke-linecap="round"/><circle cx="97" cy="30" r="4" fill="#ee8958"/></svg>';
        rows.replaceChildren(
          art,
          el("h2", "center", "喜欢的弹幕，换个网站接着看"),
          el(
            "small",
            "center",
            status?.video ? "选集后直接装填到当前视频" : "先存入弹幕库，再到播放页按 Alt + K",
          ),
        );
        if (hint)
          rows.append(button("识别到「" + hint + "」 · 点击搜索", () => run(hint), "suggest"));
        return;
      }
      if (list === null) {
        rows.replaceChildren(el("small", "hint", "正在查询 " + sources[source] + "…"));
        return;
      }
      if (!Array.isArray(list) || !list.length) {
        rows.replaceChildren(
          el("small", "hint", Array.isArray(list) ? "没有匹配节目，可点其他来源重搜" : list),
          button("重试", () => run(term), "accent"),
        );
        return;
      }
      rows.replaceChildren(
        el("small", "hint", sources[source] + "  ·  " + list.length + " 个结果"),
      );
      for (const s of list)
        rows.append(tile(s.title, sources[source] + "  ·  查看分集", () => episodes(source, s)));
    }
    function run(value) {
      const keyword = value.trim();
      q.value = keyword;
      if (keyword !== term) results = new Map();
      term = keyword;
      if (keyword) {
        if (/^https?:/i.test(keyword)) {
          if (!["tencent", "bili", "migu", "sohu"].includes(source)) {
            notice("请先切到链接对应的来源");
            return;
          }
          comparison = false;
        }
        const map = results;
        for (const key of comparison && !/^https?:/i.test(keyword)
          ? Object.keys(sources)
          : [source]) {
          if (map.get(key) === null || (Array.isArray(map.get(key)) && map.get(key).length))
            continue;
          map.set(key, null);
          rpc("search", { source: key, q: keyword })
            .then(
              (a) => map.set(key, a),
              (e) => map.set(key, e.message),
            )
            .finally(() => {
              if (map === results) draw();
            });
        }
      }
      draw();
    }
    draw();
  }
  async function episodes(src, show) {
    const token = ++epoch;
    const back = button("‹ 返回", () => route(0), "accent");
    display(back, el("small", "hint", "获取分集…"));
    await guard(async () => {
      const [eps, cache] = await Promise.all([rpc("list", { source: src, show }), rpc("library")]);
      if (epoch !== token) return;
      const saved = new Set(cache.map((c) => c.key));
      const rows = el("div"),
        filter = input("筛选期数、日期或标题");
      let main = true;
      const toggle = button("正片", () => {
        main = !main;
        draw();
      });
      const batch = button(
        "缓存 3 集",
        guard(async () => {
          batch.disabled = true;
          try {
            const targets = visible()
              .filter((e) => !saved.has(key(e)))
              .slice(0, 3);
            for (let i = 0; i < targets.length; i++) {
              batch.textContent = i + 1 + " / " + targets.length;
              await cacheEp(targets[i]);
            }
            notice("已缓存 " + targets.length + " 集");
          } finally {
            batch.disabled = false;
            batch.textContent = "缓存 3 集";
          }
        }),
      );
      const key = (ep) => safeId(src, show.id, ep.id);
      const visible = () =>
        eps.filter((e) => {
          if (main && extra(e.title)) return false;
          const f = filter.value.trim();
          return /^\d{1,3}$/.test(f) && mark(e.title)
            ? +f === mark(e.title).n
            : e.title.includes(f);
        });
      const cacheEp = async (ep) => {
        const id = await rpc("cache", { source: src, show, ep });
        saved.add(id);
        draw();
        return id;
      };
      let choice = 0;
      const select = (ep, mode) =>
        guard(async () => {
          const turn = ++choice;
          if (status?.video) {
            const r = await send({ action: "select", source: src, show, ep, mode });
            if (turn !== choice || epoch !== token) return;
            saved.add(key(ep));
            draw();
            notice("已装填 " + count(r.n) + " 条弹幕");
            if (!popup) setTimeout(close, 650);
          } else {
            await cacheEp(ep);
            notice("已存入弹幕库");
          }
        });
      function draw() {
        toggle.textContent = main ? "正片" : "全部";
        toggle.className = main ? "chosen" : "";
        const a = visible();
        rows.replaceChildren(
          el(
            "small",
            "hint",
            a.length +
              " 集 · " +
              (status?.video ? "点击装填，＋叠加，接 按当前时间拼接" : "点击选集存入弹幕库"),
          ),
        );
        for (const ep of a) {
          const m = mark(status?.title || "");
          const hit = m && JSON.stringify(m) === JSON.stringify(mark(ep.title));
          const b = tile(
            ep.title,
            (hit ? "当前页  ·  " : "") +
              (saved.has(key(ep)) ? "已缓存" : ep.duration ? clock(ep.duration) : sources[src]),
            select(ep, "replace"),
          );
          if (hit) b.classList.add("match");
          const group = line(b);
          if (status?.video)
            group.append(button("＋", select(ep, "overlay")), button("接", select(ep, "join")));
          rows.append(group);
        }
      }
      filter.oninput = draw;
      display(line(back, el("h2", "ellipsis", show.title)), line(filter, toggle, batch), rows);
      draw();
    })();
  }
  async function library(ticket) {
    const items = await rpc("library");
    if (ticket !== epoch) return;
    const file = el("input");
    file.type = "file";
    file.accept = ".xml,.json";
    file.hidden = true;
    const upload = guard(async (f) => {
      if (!f) return;
      const raw = await f.text();
      const key =
        "file:" +
        Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw))),
        ).join("-");
      await rpc("import", {
        key,
        show: { title: "本地" },
        ep: { id: key, title: f.name },
        rows: decodeFile(raw),
      });
      notice("已导入 " + f.name);
      route(1);
    });
    file.onchange = () => upload(file.files[0]);
    display(
      line(
        el("h2", "", "本地收藏 · " + items.length),
        button("导入 XML / JSON", () => file.click(), "primary"),
      ),
      file,
    );
    const tip = el(
      "small",
      "hint",
      status?.video
        ? "可拖放文件到这里。点击条目装填到当前视频。"
        : "可拖放文件到这里。打开视频后按 Alt + K 使用缓存。",
    );
    tip.ondragover = (e) => e.preventDefault();
    tip.ondrop = (e) => {
      e.preventDefault();
      upload(e.dataTransfer.files[0]);
    };
    body.append(tip);
    for (const item of items) {
      const group = line(
        tile(
          item.ep.title,
          item.show.title +
            "  ·  " +
            (sources[item.source] || "文件") +
            "  ·  " +
            count(item.count) +
            " 条",
          () => use(item.key),
        ),
      );
      if (status?.video && item.source !== "local")
        group.append(
          button(
            "下一集",
            guard(async () => {
              await send({ action: "step", key: item.key, inc: 1 });
              notice("已装填下一集");
            }),
          ),
        );
      group.append(
        button(
          "移除",
          guard(async () => {
            if (confirm("移除本地缓存「" + item.ep.title + "」？")) {
              await rpc("delete", { key: item.key });
              route(1);
            }
          }),
          "muted",
        ),
      );
      body.append(group);
    }
  }
  async function playing(ticket) {
    const info = await send({ action: "now" });
    if (ticket !== epoch) return;
    if (!info.title) {
      display(
        el("h2", "", "当前没有装填弹幕"),
        button("打开弹幕库", () => route(1), "primary"),
      );
      return;
    }
    const op = (action) =>
      guard(async () => {
        await send(action);
        route(2);
      });
    const offset = (delta) =>
      button((delta > 0 ? "+" : "") + delta + " 秒", op({ action: "shift", delta }));
    const stop = button("卸载", op({ action: "stop" }), "muted");
    const field = input("查找一句弹幕，点对齐同步当前画面");
    const rows = el("div"),
      follow = button(
        "跟随",
        () => {
          field.value = "";
          update();
        },
        "accent",
      );
    display(
      line(el("h2", "ellipsis", info.title), stop),
      line(
        offset(-0.5),
        el("b", "", info.offset.toFixed(1) + " 秒"),
        offset(0.5),
        button("清空校准", op({ action: "reset" })),
      ),
      line(field, follow),
      rows,
    );
    const update = guard(async () => {
      if (ticket !== epoch) return;
      const a = await send({ action: "near", q: field.value });
      rows.replaceChildren(
        ...a.map(([t, str, active]) =>
          line(
            button(
              clock(t),
              guard(() => send({ action: "seek", t })),
              "muted",
            ),
            el("span", active ? "activeText" : "", str),
            button("对齐", op({ action: "align", t }), "accent"),
            button("屏蔽", op({ action: "block", str }), "muted"),
          ),
        ),
      );
    });
    field.oninput = update;
    await update();
    const interval = setInterval(() => {
      if (epoch !== ticket || !host.isConnected) return clearInterval(interval);
      if (!field.value && !rows.matches(":hover")) update();
    }, 950);
  }
  async function settings(ticket) {
    const { endpoint = "" } = await chrome.storage.local.get("endpoint");
    if (ticket !== epoch) return;
    const save = guard(async (change) => {
      await chrome.storage.local.set({ prefs: { ...prefs, ...change } });
      route(3);
    });
    const options = (name, key, choices) =>
      line(
        el("h2", "", name),
        ...choices.map(([v, t]) =>
          button(t, () => save({ [key]: v }), prefs[key] === v ? "chosen" : ""),
        ),
      );
    display(
      options("主题", "theme", [
        ["auto", "系统"],
        ["light", "浅色"],
        ["dark", "深色"],
      ]),
      options("密度", "density", [
        [0, "清爽"],
        [1, "标准"],
        [2, "满屏"],
      ]),
      options("折叠", "fold", [
        [0, "关"],
        [8, "8 秒"],
        [30, "30 秒"],
        [120, "2 分"],
        [300, "5 分"],
      ]),
      options("字号", "font", [
        [17, "小"],
        [22, "中"],
        [28, "大"],
      ]),
    );
    for (const [key, label] of [
      ["fuzzy", "相似弹幕合并"],
      ["safe", "避开底部字幕"],
      ["auto", "同页自动续集"],
    ])
      body.append(
        line(
          el("h2", "", label),
          button(
            prefs[key] ? "开启" : "关闭",
            () => save({ [key]: !prefs[key] }),
            prefs[key] ? "chosen" : "",
          ),
        ),
      );
    body.append(
      line(
        ...filters.map(([name], i) =>
          button(
            name,
            () =>
              save({
                packs: prefs.packs.includes(i)
                  ? prefs.packs.filter((n) => n !== i)
                  : [...prefs.packs, i],
              }),
            prefs.packs.includes(i) ? "chosen" : "",
          ),
        ),
      ),
    );
    const words = input("屏蔽词，用逗号分隔");
    words.value = prefs.block.join("，");
    body.append(
      line(
        words,
        button("保存", () =>
          save({
            block: words.value
              .split(/[，,]/)
              .map((x) => x.trim())
              .filter(Boolean),
          }),
        ),
      ),
    );
    const url = input("兼容服务地址 https://…");
    url.value = endpoint;
    body.append(
      el(
        "small",
        "hint",
        "弹弹play、优酷和咪咕弹幕需要自备兼容服务。仅连接可信服务，搜索词及节目编号会发给该服务。",
      ),
      line(
        url,
        button(
          "连接",
          guard(async () => {
            if (!url.value.trim()) {
              await chrome.storage.local.remove("endpoint");
              notice("已断开");
              return;
            }
            const u = new URL(url.value);
            if (u.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(u.hostname))
              throw Error("请使用 HTTPS");
            if (!popup) throw Error("请从浏览器工具栏打开插件并授权");
            if (
              await chrome.permissions.request({ origins: [u.protocol + "//" + u.hostname + "/*"] })
            ) {
              await chrome.storage.local.set({
                endpoint: u.origin + u.pathname.replace(/\/+$/, ""),
              });
              notice("已保存服务地址");
            }
          }),
        ),
      ),
    );
  }
  chrome.storage.local.get("source").then((x) => {
    if (sources[x.source]) source = x.source;
    route(view);
  });
  return host;
}
