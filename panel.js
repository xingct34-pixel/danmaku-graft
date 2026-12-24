import { icon, artwork } from "./art.js";
import { renderLibrary } from "./library.js";
import { renderPlaying, renderPlaybackSettings } from "./playback.js";
import { following, editFollow, downloads, compareSources } from "./insights.js";
import {
  follows,
  matchFollow,
  adjustedPage,
  afterPlay,
  upcoming,
  joinSuggestion,
  strongMatch,
} from "./follow.js";
import {
  element as el,
  sources,
  mark,
  classifyEpisodes,
  recommendations,
  sameShow,
  searchShows,
  suggest,
  rpc,
  safeId,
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
  const tool = (label, name, fn) => {
    const b = button("", fn, "round");
    b.append(icon(name));
    b.title = label;
    b.setAttribute("aria-label", label);
    return b;
  };
  const queue = tool("下载任务", "downloads", () => openPage(downloads));
  const savedShows = tool("我的追剧", "follow", () => openPage((ui) => following(ui, episodes)));
  const header = line(
    logo,
    el("h1", "", "弹幕嫁接"),
    el("small", "brand", "v" + chrome.runtime.getManifest().version),
    savedShows,
    queue,
    tool("关闭", "close", close),
  );
  const nav = el("nav"),
    body = el("section"),
    toast = el("output");
  header.classList.add("topbar");
  toast.setAttribute("role", "status");
  const activity = button("", () => queue.click(), "activity");
  activity.hidden = true;
  panel.append(header, nav, activity, body, toast);
  const check = async () => {
    if (!host.isConnected || !chrome.runtime?.id) return;
    try {
      const jobs = await rpc("progress");
      const job = jobs.find((j) => j.state === "loading");
      queue.classList.toggle("working", !!job);
      queue.title = job
        ? (job.total ? job.done + "/" + job.total + " 段 · " : "") +
          count(job.count) +
          " 条 · 查看下载"
        : "下载任务";
      if (job && toast.textContent.startsWith("正在获取"))
        toast.textContent = "正在获取 · " + queue.title;
      const note = job
        ? job.total
          ? "已获取 " + job.done + "/" + job.total + " 段 · " + count(job.count) + " 条"
          : "正在连接 " + sources[job.source]
        : "";
      activity.hidden = !note;
      if (note && activity.textContent !== note) activity.textContent = note;
      setTimeout(check, job ? 650 : 2200);
    } catch {}
  };
  setTimeout(check, 400);
  root.append(style);
  for (const css of ["library.css", "playback.css"]) {
    const sheet = style.cloneNode();
    sheet.href = chrome.runtime.getURL(css);
    root.append(sheet);
  }
  // Avoid a jump in button positions while the isolated panel styles load.
  panel.hidden = true;
  const styled = Promise.all(
    [...root.querySelectorAll("link")].map(
      (sheet) =>
        new Promise((resolve) => {
          if (sheet.sheet) resolve();
          else sheet.onload = sheet.onerror = resolve;
        }),
    ),
  );
  root.append(panel);
  let discovered = false,
    view = status?.playing ? 2 : 0,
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
  const use = guard(async (key, mode = "replace", resume = false) => {
    notice("正在装填…");
    const result = await send({ action: "load", key, mode, resume });
    notice("已装填 " + count(result.n) + " 条弹幕");
    if (!popup) setTimeout(close, 600);
  });
  function context(ticket) {
    return {
      ticket,
      active: () => ticket === epoch,
      host,
      body,
      display,
      notice,
      route,
      guard,
      use,
      send,
      status,
      button,
      line,
      input,
      tile,
      count,
      el,
      prefs,
      back: () => route(view),
    };
  }
  function openPage(renderer) {
    body.scrollTop = 0;
    body.dataset.page = "sub";
    guard(renderer)(context(++epoch));
  }
  async function route(i) {
    view = i;
    const ticket = ++epoch;
    body.scrollTop = 0;
    body.dataset.page = i;
    nav.replaceChildren(
      ...tabs.map((t, j) => {
        const b = button(t, () => route(j), j === i ? "on" : "");
        b.prepend(icon(["search", "archive", "play", "tune"][j]));
        b.setAttribute("aria-pressed", String(i === j));
        return b;
      }),
    );
    prefs = await preferences();
    if (ticket !== epoch) return;
    panel.dataset.theme = prefs.theme;
    display(el("small", "hint", "读取中…"));
    await guard([search, library, playing, settings][i])(ticket);
  }
  async function search(ticket) {
    const subs = await follows();
    if (ticket !== epoch) return;
    const q = input("输入节目名、BV 号或 ss 号");
    q.value = term;
    const submit = button("搜索", () => run(q.value), "primary");
    q.type = "search";
    q.oninput = () => {
      if (!q.value) run("");
    };
    const form = line(q, submit),
      chips = el("div", "sources"),
      rows = el("div", "results");
    form.classList.add("searchbar");
    form.prepend(icon("search"));
    const compare = button("全网比源", () => {
      comparison = !comparison;
      if (q.value.trim()) run(q.value);
      else draw();
    });
    compare.prepend(icon("compare"));
    const caption = line(el("h2", "", "选择来源"), compare);
    const hint = status?.video ? status?.name || "" : "";
    let autoOpen = false;
    q.addEventListener("input", () => (autoOpen = false));
    const context = el("div", "context");
    display(form, caption, chips, context, rows);
    q.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) run(q.value);
    };
    function draw() {
      if (epoch !== ticket) return;
      q.placeholder = "输入剧名或综艺名，例如 现在就出发";
      q.setAttribute("aria-label", "节目名称");
      context.replaceChildren();
      if (source === "sohu") context.append(el("small", "hint", "搜狐搜名不稳定，也可输入专辑 ID"));
      if (source === "youku" || source === "migu")
        context.append(el("small", "hint", "可搜索和选集，获取弹幕需在偏好中连接兼容服务"));
      if (source === "ddp")
        context.append(el("small", "hint", "请先在偏好中连接弹弹play 兼容服务"));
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
          b.dataset.source = k;
          b.setAttribute("aria-pressed", String(k === source));
          if (comparison && a !== undefined)
            b.append(el("b", "", Array.isArray(a) ? a.length : a === null ? "…" : "!"));
          return b;
        }),
      );
      const list = results.get(source);
      if (list === undefined) {
        const art = artwork();
        rows.replaceChildren(
          ...(subs.length
            ? [
                line(
                  el("h2", "", "继续追剧"),
                  button("全部", () => savedShows.click(), "accent"),
                ),
                ...subs
                  .slice(0, 2)
                  .map((item) =>
                    tile(
                      item.show.title,
                      sources[item.source] + " · " + (item.last?.title || "查看分集"),
                      () => episodes(item.source, item.show),
                    ),
                  ),
              ]
            : [
                art,
                el("h2", "center", "让弹幕跟着你走"),
                el(
                  "small",
                  "center",
                  status?.video
                    ? "搜到节目后，点选分集即可加载到当前视频"
                    : "先选集缓存，再到视频页按 " +
                        (prefs.shortcuts?.k
                          ? "Alt + " + prefs.shortcuts.k.toUpperCase()
                          : "工具栏图标") +
                        " 加载",
                ),
              ]),
        );
        if (hint && !term)
          rows.append(button("识别到「" + hint + "」 · 点击搜索", () => run(hint), "suggest"));
        return;
      }
      if (list === null) {
        rows.replaceChildren(el("small", "hint", "正在查询 " + sources[source] + "…"));
        return;
      }
      if (!Array.isArray(list) || !list.length) {
        rows.replaceChildren(
          el(
            "small",
            "hint",
            Array.isArray(list) ? "没有匹配节目，可切换来源或试试不带季数的剧名" : list,
          ),
          button("重试", () => run(term), "accent"),
        );
        return;
      }
      rows.replaceChildren(
        el("small", "hint", sources[source] + "  ·  " + list.length + " 个结果"),
      );
      const sorted = [...list].sort(
        (a, b) =>
          Number(sameShow(b.title, suggest(term) || term)) -
          Number(sameShow(a.title, suggest(term) || term)),
      );
      if (autoOpen && !comparison && q.value === hint && term === hint) {
        const exact = sorted.filter((s) => sameShow(s.title, hint));
        autoOpen = false;
        if (exact.length === 1) {
          episodes(source, exact[0]);
          return;
        }
      }
      for (const s of sorted)
        rows.append(
          tile(s.title, sources[source] + (s.video ? "  ·  单集" : "  ·  查看分集"), () =>
            episodes(source, s),
          ),
        );
    }
    function run(value) {
      const keyword = value.trim();
      if (comparison && /^https?:/i.test(keyword)) comparison = false;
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
          searchShows(keyword, (query) => rpc("search", { source: key, q: query }))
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
    if (!discovered && prefs.discover && status?.confident && !term) {
      discovered = true;
      const known = matchFollow(subs, status);
      if (known) {
        source = known.source;
        term = known.show.title;
        results.set(source, [known.show]);
        return episodes(source, known.show);
      }
      if (source === "ddp") {
        draw();
        return;
      }
      autoOpen = true;
      run(hint);
    } else draw();
  }
  async function episodes(src, show) {
    const token = ++epoch;
    source = src;
    const back = button("‹ 返回", () => route(0), "accent");
    display(back, el("small", "hint", "获取分集…"));
    await guard(async () => {
      let eps, cache;
      try {
        [eps, cache] = await Promise.all([rpc("list", { source: src, show }), rpc("library")]);
        if (!eps.length) throw Error("没有找到可用分集");
      } catch (e) {
        if (epoch === token)
          display(
            back,
            el("small", "hint", e.message),
            button("重新获取", () => episodes(src, show), "accent"),
          );
        return;
      }
      if (epoch !== token) return;
      const playingNow = status?.video ? await send({ action: "now" }).catch(() => null) : null;
      let sub = (await follows()).find((x) => x.source === src && x.show.id === show.id);
      if (token !== epoch) return;
      const page = adjustedPage(status, sub);
      const ranked = recommendations(page, show, eps);
      const certain = strongMatch(page, show, ranked);
      const pair = joinSuggestion(eps, page, show);
      const original = [...eps];
      const saved = new Set(cache.map((c) => c.key));
      const rows = el("div"),
        filter = input("筛选期数、日期或标题");
      let active = "全部";
      const categories = el("div", "categories");
      const kinds = classifyEpisodes(eps);
      eps.sort((a, b) => Number(kinds.get(a) !== "正片") - Number(kinds.get(b) !== "正片"));
      const counts = new Map([["全部", eps.length]]);
      for (const ep of eps) {
        const kind = kinds.get(ep);
        counts.set(kind, (counts.get(kind) || 0) + 1);
      }
      for (const kind of ["全部", "正片", "加更", "花絮", "纯享", "预告", "其他"]) {
        if (!counts.has(kind)) continue;
        const tab = button(kind + " " + counts.get(kind), () => {
          active = kind;
          draw();
        });
        tab.dataset.kind = kind;
        categories.append(tab);
      }
      const box = el("div", "surface toolsbox");
      box.hidden = true;
      let mode = "";
      const toggle = (key, fn) => {
        box.replaceChildren();
        mode = mode === key ? "" : key;
        box.hidden = !mode;
        if (mode) fn();
      };
      const follow = button(
        sub ? "已追剧" : "＋ 追剧",
        () =>
          toggle("follow", () => {
            editFollow(context(token), box, src, show, sub, (item) => {
              mode = "";
              box.hidden = true;
              sub = item;
              follow.textContent = sub ? "已追剧" : "＋ 追剧";
              follow.classList.toggle("chosen", !!sub);
            });
          }),
        sub ? "chosen" : "accent",
      );
      const schedule = guard(async (targets) => {
        const n = await rpc("queue", { source: src, show, episodes: targets });
        notice(n ? "已加入 " + n + " 集 · 右上角查看下载" : "已缓存或没有更多待下载分集");
        mode = "";
        box.hidden = true;
      });
      const batch = button("批量缓存", () =>
        toggle("batch", () => {
          const list = visible(),
            anchor =
              ranked.find((x) => x.selected)?.ep ||
              original.find((x) => x.id === sub?.last?.id) ||
              original.find(
                (x) =>
                  x.id === playingNow?.ep?.id &&
                  playingNow.source === src &&
                  playingNow.show.id === show.id,
              );
          const targets = anchor
            ? upcoming(original, anchor, 3, sub?.extras)
            : list.filter((e) => !saved.has(key(e))).slice(0, 3);
          const start = input("起始"),
            end = input("结束");
          for (const field of [start, end]) {
            field.type = "number";
            field.min = 1;
            field.max = 9999;
          }
          box.append(
            el(
              "small",
              "hint",
              anchor ? "从「" + anchor.title + "」之后开始" : "将按筛选结果的顺序缓存",
            ),
            button(
              (anchor ? "缓存后续 " : "缓存前 ") + targets.length + " 集",
              () => schedule(targets),
              "chosen",
            ),
            el("small", "hint", "按期数或集数指定范围，沿用当前分类。无编号时按列表序号。"),
            line(
              start,
              end,
              button(
                "加入下载",
                () => {
                  if (
                    !start.value ||
                    !end.value ||
                    !start.validity.valid ||
                    !end.validity.valid ||
                    +start.value > +end.value
                  )
                    return notice("请填写正确的集数范围");
                  const targets = list.filter((x, i) => {
                    const n = mark(x.title)?.n ?? i + 1;
                    return n >= +start.value && n <= +end.value;
                  });
                  if (targets.length > 10 && !confirm("下载 " + targets.length + " 条分集弹幕？"))
                    return;
                  schedule(targets);
                },
                "primary",
              ),
            ),
          );
        }),
      );
      const compare = button("比同集", () =>
        toggle("compare", () => {
          const sel = el("select");
          sel.setAttribute("aria-label", "选择比较分集");
          for (const [i, x] of eps.entries()) {
            const opt = el("option", "", x.title);
            opt.value = i;
            opt.selected = x.id === ranked[0]?.ep.id;
            sel.append(opt);
          }
          box.append(
            el("small", "hint", "选择基准分集，按节目名检索其他来源。"),
            line(
              sel,
              button(
                "查找同集",
                () =>
                  openPage((ui) =>
                    compareSources(
                      { ...ui, back: () => episodes(src, show) },
                      show,
                      src,
                      eps[+sel.value],
                    ),
                  ),
                "primary",
              ),
            ),
          );
        }),
      );
      const join = button(
        "发现上下集 · 拼接",
        () =>
          toggle("join", () => {
            const field = input("下集起点（秒）");
            field.type = "number";
            field.step = "0.1";
            field.value = pair.at;
            box.append(
              el("small", "hint", pair.first.title + " ＋ " + pair.second.title),
              el("small", "hint", "下集起点（秒） · 预计 " + clock(pair.at)),
              line(
                field,
                button(
                  "拼接加载",
                  guard(async () => {
                    const joinAt = Number(field.value);
                    if (!(joinAt > 0 && joinAt < page.duration))
                      throw Error("起点应在当前视频时长内");
                    notice("正在获取上下集…");
                    for (const ep of [pair.first, pair.second]) await cacheEp(ep);
                    if (token !== epoch) return;
                    await send({
                      action: "select",
                      source: src,
                      show,
                      ep: pair.first,
                      mode: "replace",
                    });
                    const result = await send({
                      action: "select",
                      source: src,
                      show,
                      ep: pair.second,
                      mode: "join",
                      joinAt,
                    });
                    notice("已拼接 " + count(result.n) + " 条弹幕");
                  }),
                  "primary",
                ),
              ),
            );
          }),
        "chosen",
      );
      const key = (ep) => safeId(src, show.id, ep.id);
      const visible = () =>
        eps.filter((e) => {
          if (active !== "全部" && kinds.get(e) !== active) return false;
          const f = filter.value.trim();
          return /^\d{1,3}$/.test(f) && mark(e.title)
            ? +f === mark(e.title).n
            : e.title.includes(f) || !!e.date?.includes(f);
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
          notice("正在获取 " + ep.title);
          if (status?.video) {
            const r = await send({ action: "select", source: src, show, ep, mode });
            if (turn !== choice || epoch !== token) return;
            if (mode === "replace") afterPlay({ source: src, show, ep }, original).catch(() => {});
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
        for (const item of categories.children) {
          item.classList.toggle("chosen", item.dataset.kind === active);
          item.setAttribute("aria-pressed", String(item.dataset.kind === active));
        }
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
        const highlights = new Map(ranked.map((x) => [x.ep, x]));
        const ordered = [
          ...ranked.map((x) => x.ep).filter((ep) => a.includes(ep)),
          ...a.filter((ep) => !highlights.has(ep)),
        ];
        for (const ep of ordered) {
          const match = highlights.get(ep);
          const hit = match?.selected;
          const b = tile(
            ep.title,
            (match
              ? (hit ? (certain ? "当前页推荐" : "建议核对") : "可能匹配") +
                " · " +
                match.reasons.join(" · ") +
                " · "
              : ep.date
                ? ep.date + " · "
                : "") +
              (saved.has(key(ep)) ? "已缓存" : ep.duration ? clock(ep.duration) : sources[src]),
            select(ep, "replace"),
          );
          if (hit) b.classList.add("match");
          const group = line(b);
          if (status?.video) {
            const plus = button("＋", select(ep, "overlay")),
              append = button("接", select(ep, "join"));
            plus.title = "与当前弹幕叠加";
            append.title = "接在当前播放位置之后";
            group.append(plus, append);
          }
          rows.append(group);
        }
      }
      body.scrollTop = 0;
      filter.oninput = draw;
      display(
        line(back, el("h2", "ellipsis", show.title), follow),
        line(filter, batch, compare),
        ...(pair ? [join] : []),
        box,
        categories,
        rows,
      );
      draw();
    })();
  }
  function library(ticket) {
    return renderLibrary(context(ticket));
  }
  function playing(ticket) {
    return renderPlaying(context(ticket));
  }
  async function settings(ticket) {
    const { endpoint = "" } = await chrome.storage.local.get("endpoint");
    if (ticket !== epoch) return;
    const save = guard(async (change) => {
      const scroll = body.scrollTop;
      await chrome.storage.local.set({ prefs: { ...(await preferences()), ...change } });
      if (ticket === epoch) {
        await route(3);
        body.scrollTop = scroll;
      }
    });
    const section = (label, ...nodes) => {
      const box = el("div", "setting-group");
      box.append(el("h2", "setting-title", label), ...nodes);
      return box;
    };
    const options = (name, key, choices) =>
      line(
        el("h2", "", name),
        ...choices.map(([v, t]) =>
          button(t, () => save({ [key]: v }), prefs[key] === v ? "chosen" : ""),
        ),
      );
    display(
      section(
        "外观与排版",
        options("主题", "theme", [
          ["auto", "系统"],
          ["light", "浅色"],
          ["dark", "深色"],
        ]),
        options("密度", "density", [
          [0, "清爽"],
          [1, "标准"],
          [2, "满屏"],
          [3, "自适应"],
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
      ),
    );
    const behavior = section("观看习惯");
    body.append(behavior);
    for (const [key, label] of [
      ["fuzzy", "相似弹幕合并"],
      ["safe", "避开底部字幕"],
      ["auto", "同页自动续集"],
      ["discover", "打开面板自动搜剧名"],
    ]) {
      const sw = button("", () => save({ [key]: !prefs[key] }), "switch");
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-label", label);
      sw.setAttribute("aria-checked", String(!!prefs[key]));
      behavior.append(line(el("h2", "", label), sw));
    }
    behavior.append(el("small", "hint", "自动识别仅发送节目名到当前来源，可随时关闭。"));
    const safety = section("内容过滤");
    body.append(safety);
    safety.append(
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
    const styleBox = section("显示区域");
    body.append(styleBox);
    renderPlaybackSettings({ ...context(ticket), save, body: styleBox });
    const service = el("details", "playfold");
    service.append(el("summary", "", "兼容服务"));
    body.append(service);
    const url = input("兼容服务地址 https://…");
    url.value = endpoint;
    service.append(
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
    styled.then(() => {
      panel.hidden = false;
    });
  });
  return host;
}
