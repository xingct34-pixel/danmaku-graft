import { clock, indexAt, defaults, preferences, safeId, filters } from "./core.js";

// Convert between the video clock and the original comment timestamps.
// A positive offset delays comments. A cut resets the delay from its anchor on.
function finite(n, max = 86400) {
  if (!Number.isFinite(n) || Math.abs(n) > max) throw Error("数值超出范围");
  return n;
}
export function timeline(value) {
  if (!value || !Array.isArray(value.cuts) || value.cuts.length > 500)
    throw Error("时间轴格式错误");
  const rate = finite(value.rate ?? 1);
  if (rate < 0.5 || rate > 2) throw Error("两点校准跨度不合理，请重新选点");
  const cuts = value.cuts.map(({ at, delay }) => ({ at: finite(at), delay: finite(delay) }));
  if (cuts.some(({ at }, i) => at < 0 || (i && at <= cuts[i - 1].at)))
    throw Error("校准点顺序错误");
  return { offset: finite(value.offset), rate, cuts };
}
export function commentTime(map, t) {
  let delay = map.offset;
  for (const x of map.cuts) {
    if (x.at > t) break;
    delay = x.delay;
  }
  return map.rate * t - delay;
}
export function videoTime(map, t, now = 0) {
  let best = Infinity,
    result = (t + map.offset) / map.rate;
  for (let i = -1; i < map.cuts.length; i++) {
    const c = map.cuts[i];
    const at = (t + (c?.delay ?? map.offset)) / map.rate;
    if ((!c || c.at <= at) && !(at >= map.cuts[i + 1]?.at) && Math.abs(now - at) < best) {
      best = Math.abs(now - at);
      result = at;
    }
  }
  return Math.max(0, result);
}
export function calibrate(map, action) {
  switch (action.action) {
    case "shift": {
      const delta = finite(action.delta);
      return timeline({
        ...map,
        offset: map.offset + delta,
        cuts: map.cuts.map((c) => ({ ...c, delay: c.delay + delta })),
      });
    }
    case "align": {
      const { at, t } = action;
      const cuts = map.cuts.filter((c) => Math.abs(c.at - at) > 0.1);
      cuts.push({ at, delay: at * map.rate - t });
      return timeline({ ...map, cuts: cuts.sort((a, b) => a.at - b.at) });
    }
    case "linear": {
      const [a, b] = action.points;
      if (Math.abs(b.at - a.at) < 10) throw Error("两个画面需相隔至少 10 秒");
      const rate = (b.t - a.t) / (b.at - a.at);
      return timeline({ offset: a.at * rate - a.t, rate, cuts: [] });
    }
    case "reset":
      return timeline({ offset: 0, cuts: [] });
    case "importTime":
      return timeline(action.map);
    default:
      throw Error("未知校准请求");
  }
}
export function scopeKeys(meta) {
  if (!meta?.key) return {};
  return {
    episode: "block:" + meta.key,
    season: "block:" + safeId(meta.source, meta.show.id),
    stars: "stars:" + meta.key,
  };
}
// Limited regex grammar: literals, anchors, dot, one wildcard gap and alternatives.
// Reject repetitions, groups and backreferences before constructing any RegExp.
export function patternOf(word) {
  if (!word.startsWith("正则:")) return null;
  const src = word.slice(3);
  if (
    !src ||
    src.length > 56 ||
    src.split("|").length > 5 ||
    /[\\()[\]{}+?]/.test(src) ||
    src
      .split("|")
      .some((term) => !term.replace(/[.^$*]/g, "") || term.replace(".*", "").includes("*"))
  )
    throw Error("规则限 56 字，可用 ^ $ . | 和一个 .*，不支持分组或重复量词");
  return new RegExp(src, "iu");
}
export function ruleWords(input) {
  if (!Array.isArray(input) || input.some((x) => typeof x !== "string" || x.length > 400))
    throw Error("请使用不超过 400 字的文本规则");
  const values = [...new Set(input.map((s) => s.trim()).filter(Boolean))];
  if (values.length > 500) throw Error("每个范围最多 500 条规则");
  if (values.filter((x) => patternOf(x)).length > 10) throw Error("同一范围最多 10 条简易正则");
  return values;
}
export function parseRuleFile(value) {
  if (value.length > 512000) throw Error("文件过大");
  const txt = value.trim();
  return ruleWords(txt.startsWith("[") ? JSON.parse(txt) : txt.split(/\r?\n/));
}
// Compile restricted rules once when settings change.
export function blockedBy(options) {
  const packs = filters.filter((x, i) => options.packs.includes(i));
  const rules = new Map(),
    patterns = [];
  for (const word of options.block) {
    if (!word) continue;
    try {
      const pattern = patternOf(word);
      if (pattern) {
        patterns.push(pattern);
        continue;
      }
    } catch {}
    if (!rules.has(word[0])) rules.set(word[0], []);
    rules.get(word[0]).push(word);
  }
  return (text) => {
    if (patterns.some((p) => p.test(text))) return true;
    if (options.packs.includes(0)) {
      if (
        options.spoilers >= 1 &&
        /凶手就是|后面.{0,8}(淘汰|死|反转)|最后.{0,6}(赢|冠军|淘汰)|冠军是|结局是|二刷.*知道/.test(
          text,
        )
      )
        return true;
      if (
        options.spoilers >= 2 &&
        /下一集|后来|别急|前方|伏笔|二刷|三刷|回来看|最后|结局|预警/.test(text)
      )
        return true;
    }
    if (packs.some(([, re]) => re.test(text))) return true;
    for (let i = 0; rules.size && i < text.length; i++) {
      if (rules.get(text[i])?.some((word) => text.startsWith(word, i))) return true;
    }
    return false;
  };
}
export function nearLines(list, at, query, page = 0, noSpoilers = false) {
  const end = noSpoilers ? indexAt(list, at + 0.01) : list.length;
  let start = indexAt(list, at);
  if (query) {
    const matches = [];
    for (let i = 0; i < end; i++) if (list[i][1].includes(query)) matches.push(list[i]);
    const nearest = indexAt(matches, at);
    start = Math.max(0, Math.min(Math.max(0, matches.length - 20), nearest - 10) + page * 20);
    if (start >= matches.length) start = Math.max(0, matches.length - 20);
    return { rows: matches.slice(start, start + 20), total: matches.length, start };
  }
  start = Math.max(0, start - (noSpoilers ? 20 : 2));
  return { rows: list.slice(start, Math.min(end, start + 20)), total: end, start };
}
// A cut can skip a range or replay it. Walk the video segments in order and
// binary search their source ranges, keeping the original timestamp for stars.
function* mappedLines(list, map, from, until) {
  let count = 0;
  for (let i = -1; i < map.cuts.length; i++) {
    const seg = map.cuts[i];
    const start = Math.max(from, seg?.at ?? 0);
    const end = Math.min(until, map.cuts[i + 1]?.at ?? Infinity);
    if (start >= end) continue;
    const delay = seg?.delay ?? map.offset;
    const stop = indexAt(list, map.rate * end - delay);
    for (let j = indexAt(list, map.rate * start - delay); j < stop; j++) {
      if (++count > 150000) throw Error("超过 15 万条，请减少叠加的分集或增加屏蔽规则");
      yield [Math.max(0, (list[j][0] + delay) / map.rate), list[j]];
    }
  }
}

export function recapLines(list, map, end, page = 0) {
  const start = Math.max(0, end - 30);
  const matches = [];
  for (const [at, [s, text]] of mappedLines(list, map, start, end + 0.000001)) {
    if (at <= end) matches.push([s, text, false, at]);
  }
  const total = matches.length;
  const last = Math.max(0, Math.ceil(total / 20) - 1);
  const current = Math.min(last, Math.max(0, Math.trunc(page) || 0));
  const to = total - current * 20;
  return { rows: matches.slice(Math.max(0, to - 20), to), start, end, total, current, last };
}

export function makeHandoff(meta, list, map, time) {
  if (!Number.isFinite(time) || time < 0 || time > 360000) throw Error("当前进度无法接力");
  let chars = 0;
  const rows = [];
  for (const [at, [, text, rgb, mode]] of mappedLines(list, map, 0, Infinity)) {
    if ((chars += text.length) > 5000000) throw Error("超过 500 万字，请减少叠加的分集");
    if (at > 360000) throw Error("弹幕时间超过 100 小时，请检查校准");
    rows.push([Math.round(at * 1000) / 1000, text, rgb, mode]);
  }
  if (!rows.length) throw Error("当前没有可导出的弹幕，请检查屏蔽和时间轴");
  const entry = {
    show: String(meta.show.title || "本地导入").slice(0, 120),
    title: String(meta.ep.title || "接力").slice(0, 180),
    resumeSec: Math.floor(time * 1000) / 1000,
    rows,
  };
  const json = JSON.stringify({ format: "danmaku-graft/1", entries: [entry] });
  if (new TextEncoder().encode(json).length > 16 * 1024 * 1024)
    throw Error("接力包超过安卓端 16 MB 上限，请减少叠加的分集");
  return { json, count: rows.length, time: entry.resumeSec };
}

function download(name, value) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([typeof value === "string" ? value : JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function fileButton(ui, title, fn) {
  return ui.button(title, () => {
    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".json,.txt";
    file.onchange = ui.guard(async () => {
      const f = file.files[0];
      if (!f) return;
      if (f.size > 512000) throw Error("请选择小于 500 KB 的文件");
      await fn(await f.text());
    });
    file.click();
  });
}
function disclosure(ui, label) {
  const box = ui.el("details", "playfold");
  box.append(ui.el("summary", "", label));
  return box;
}
const keyNames = {
  k: "面板",
  d: "切换密度",
  "[": "提前",
  "]": "延后",
  ",": "上一集",
  ".": "下一集",
  h: "显隐",
  c: "按住清屏",
};
export function renderPlaybackSettings(ui) {
  const { prefs, save, body, el, line, button, notice, send, guard } = ui;
  const options = (label, key, items) =>
    line(
      el("h2", "", label),
      ...items.map(([value, text]) =>
        button(text, () => save({ [key]: value }), prefs[key] === value ? "chosen" : ""),
      ),
    );
  const range = el("input");
  range.type = "range";
  range.min = "20";
  range.max = "100";
  range.step = "5";
  range.value = prefs.opacity;
  range.setAttribute("aria-label", "弹幕不透明度");
  const percent = el("small", "", range.value + "%");
  range.oninput = () => (percent.textContent = range.value + "%");
  range.onchange = () => save({ opacity: +range.value });
  body.append(
    line(el("h2", "", "不透明度"), range, percent),
    options("范围", "portion", [
      [25, "¼ 屏"],
      [50, "半屏"],
      [75, "¾ 屏"],
      [100, "全屏"],
    ]),
    options("位置", "area", [
      ["top", "上方"],
      ["center", "居中"],
      ["bottom", "下方"],
    ]),
    line(
      ...[
        ["avoidMouse", "鼠标避让"],
        ["pauseFade", "暂停淡化"],
      ].map(([key, name]) =>
        button(name, () => save({ [key]: !prefs[key] }), prefs[key] ? "chosen" : ""),
      ),
    ),
  );
  if (prefs.packs.includes(0))
    body.append(
      options("防剧透", "spoilers", [
        [0, "基础"],
        [1, "标准"],
        [2, "严格"],
      ]),
    );
  const hot = disclosure(ui, "快捷键");
  const bindings = { ...defaults.shortcuts, ...prefs.shortcuts };
  hot.append(el("small", "hint", "用 Alt 加单个字母、数字或标点。留空可停用。"));
  const grid = el("div", "playkeys");
  for (const [key, name] of Object.entries(keyNames)) {
    const field = el("input");
    field.value = bindings[key] ?? key;
    field.maxLength = 1;
    field.oninput = () => (bindings[key] = field.value.toLowerCase().trim());
    const item = el("label", "", name);
    item.append(field);
    grid.append(item);
  }
  hot.append(
    grid,
    line(
      button("恢复默认", () => save({ shortcuts: defaults.shortcuts })),
      button(
        "保存快捷键",
        () => {
          const values = Object.values(bindings).filter(Boolean);
          if (values.some((v) => !/^[-a-z0-9,.;/[\]=]$/.test(v)))
            return notice("请使用单个英文字母、数字或常用标点");
          if (new Set(values).size !== values.length) return notice("快捷键重复了，请重新选择");
          save({ shortcuts: bindings });
        },
        "chosen",
      ),
    ),
  );
  const rules = disclosure(ui, "屏蔽词管理");
  body.append(hot, rules);
  rules.ontoggle = guard(async () => {
    if (!rules.open) return;
    const current = await send({ action: "now" }).catch(() => ({}));
    await renderRules(ui, rules, current);
  });
}
async function renderRules(ui, box, current) {
  const { button, line, input, el, notice, guard } = ui;
  const keys = scopeKeys(current);
  const scopes = [
    ["global", "全局"],
    ...(current?.key
      ? [
          ["season", "本季"],
          ["episode", "本集"],
        ]
      : []),
  ];
  const tools = el("div", "playrules");
  box.querySelector(".playrules")?.remove();
  box.append(tools);
  const tabs = el("div", "categories"),
    rows = el("div");
  const field = input("搜索或添加文字");
  let scope = "global",
    words = [],
    undo = null;
  const selected = new Set();
  async function get(scope) {
    return scope === "global"
      ? (await preferences()).block
      : (await chrome.storage.local.get(keys[scope]))[keys[scope]] || [];
  }
  async function change(fn) {
    const previous = await get(scope);
    const next = ruleWords(fn(previous));
    if (scope === "global")
      await chrome.storage.local.set({ prefs: { ...(await preferences()), block: next } });
    else await chrome.storage.local.set({ [keys[scope]]: next });
    undo = previous;
    words = next;
    selected.clear();
    draw();
  }
  function draw() {
    tabs.replaceChildren(
      ...scopes.map(([id, title]) =>
        button(
          title,
          guard(async () => {
            const next = await get(id);
            scope = id;
            undo = null;
            words = next;
            selected.clear();
            field.value = "";
            draw();
          }),
          scope === id ? "chosen" : "",
        ),
      ),
    );
    const matched = words.filter((t) => t.includes(field.value.trim()));
    const all = matched.length && matched.every((w) => selected.has(w));
    const actions = line(
      button(all ? "取消全选" : "全选结果", () => {
        for (const w of matched)
          if (all) selected.delete(w);
          else selected.add(w);
        draw();
      }),
      button(
        "移除 " + selected.size,
        guard(async () => {
          if (!selected.size) return notice("请先勾选");
          await change((list) => list.filter((w) => !selected.has(w)));
        }),
      ),
      button(
        "撤销",
        guard(async () => {
          if (!undo) return notice("没有可撤销的更改");
          await change(() => undo);
          undo = null;
        }),
      ),
    );
    rows.replaceChildren(
      actions,
      ...matched.map((word) => {
        const item = el("label", "playcheck");
        const check = el("input");
        check.type = "checkbox";
        check.checked = selected.has(word);
        check.onchange = () => {
          if (check.checked) selected.add(word);
          else selected.delete(word);
          draw();
        };
        item.append(check, el("span", "", word));
        return item;
      }),
    );
  }
  words = await get(scope);
  field.oninput = draw;
  tools.append(
    tabs,
    line(
      field,
      button(
        "添加",
        guard(async () => {
          const w = field.value.trim();
          if (!w) return;
          field.value = "";
          await change((a) => [...a, w]);
        }),
      ),
    ),
    el(
      "small",
      "hint",
      "默认按原文匹配。简易正则示例「正则:^前方.*预警$」。导入会合并当前范围，支持每行一词或 JSON 数组。",
    ),
    line(
      fileButton(ui, "导入", async (text) => {
        const a = parseRuleFile(text);
        await change((old) => [...old, ...a]);
        notice("已合并屏蔽词");
      }),
      button("导出", () => download("弹幕嫁接-屏蔽词", words)),
    ),
    rows,
  );
  draw();
}

export async function renderPlaying(ui) {
  const { active, host, display, notice, send, line, input, el, button, route, guard } = ui;
  let info = await send({ action: "now" }).catch(() => ({}));
  if (!active()) return;
  if (!info?.title) {
    display(
      el("h2", "", "当前没有装填弹幕"),
      el("small", "hint", "在视频页选一集，或从弹幕库继续观看。"),
      line(
        button("搜节目", () => route(0), "primary"),
        button("打开弹幕库", () => route(1)),
      ),
    );
    return;
  }
  const { key } = info;
  const call = (action, fields = {}) => send({ action, ...fields, forKey: key });
  const title = el("h2", "ellipsis", info.title);
  title.title = info.title;
  const hide = button(
    "",
    guard(async () => {
      await call("hide");
      await sync();
    }),
  );
  const stop = button(
    "停止",
    guard(async () => {
      await call("stop");
      route(2);
    }),
    "muted",
  );
  stop.title = "停止本次弹幕，不移除缓存";
  const timing = el("b", "playvalue"),
    field = input("搜一句弹幕，点对齐同步画面");
  const calibrator = disclosure(ui, "精细校准与时间轴");
  const status = el("small", "hint");
  const detail = el("div", "playcuts");
  const marks = disclosure(ui, "我的书签");
  const stars = el("div", "playstars");
  const rules = disclosure(ui, "屏蔽与管理");
  const rows = el("div", "playrows"),
    pager = el("div");
  const actions = el("div", "categories");
  const choices = el("div", "categories");
  const tip = el("small", "hint");
  let scope = "episode",
    firstPoint = null,
    page = 0,
    serial = 0;
  const action = (name, fields = {}, message = "") =>
    guard(async () => {
      await call(name, fields);
      if (message) notice(message);
      await sync();
    });
  const seek = (t) => button(clock(t), action("seek", { t }), "muted");
  function blockChoices() {
    choices.replaceChildren(
      ...[
        ["episode", "仅本集"],
        ["season", "本季"],
        ["global", "全局"],
      ].map(([id, label]) =>
        button(
          label,
          () => {
            scope = id;
            blockChoices();
          },
          scope === id ? "chosen" : "",
        ),
      ),
    );
  }
  blockChoices();
  rules.append(
    el("small", "hint", "下方弹幕列表点「屏蔽」时应用到"),
    choices,
    button("撤销上次屏蔽", action("undoBlock", {}, "已撤销屏蔽")),
  );
  rules.ontoggle = guard(async () => {
    if (rules.open) await renderRules(ui, rules, info);
  });
  function redraw() {
    title.textContent = title.title = info.title;
    hide.textContent = info.hidden ? "恢复" : "隐藏";
    timing.textContent = (info.offset > 0 ? "+" : "") + info.offset.toFixed(1) + " 秒";
    const map = info.timeline;
    const current = map.rate === 1 ? "正常速度" : "比例 " + map.rate.toFixed(4);
    status.textContent =
      current +
      " · " +
      map.cuts.length +
      " 个分段点 · 本季默认 " +
      info.seasonOffset.toFixed(1) +
      " 秒";
    tip.textContent = firstPoint
      ? "第一个点已记下。找到相隔至少 10 秒的另一画面，点对应弹幕的「第二点」。"
      : "点「对齐」只校准此刻以后的片段。两点校准修正整体漂移，会替换原分段，可撤销。";
    actions.replaceChildren(
      button(
        firstPoint ? "取消两点" : "两点校准",
        () => {
          firstPoint = firstPoint ? null : {};
          redraw();
          update();
        },
        firstPoint ? "chosen" : "",
      ),
      button("用于本季", action("applySeason", {}, "本集基础偏移已作为本季默认值")),
      button("重置本集", action("reset", {}, "已重置本集时间轴")),
    );
    if (firstPoint && !("at" in firstPoint))
      tip.textContent = "在第一个画面暂停，点对应弹幕的「第一点」。";
    detail.replaceChildren(
      ...map.cuts.map((cut, i) =>
        line(
          button(clock(cut.at), action("seekVideo", { at: cut.at }), "accent"),
          el("span", "", cut.delay.toFixed(2) + " 秒"),
          button("删除该点", action("removeCut", { i }), "muted"),
        ),
      ),
    );
    stars.replaceChildren(
      ...info.stars.map(({ t, text }) =>
        line(
          seek(t),
          el("span", "", text),
          button("移除", action("unstar", { t, str: text }), "muted"),
        ),
      ),
    );
    if (!info.stars.length) stars.append(el("small", "hint", "在弹幕旁点 ☆ 收藏，再点时间跳转。"));
    marks.querySelector("summary").textContent = "我的书签 · " + info.stars.length;
  }
  async function sync() {
    const latest = await send({ action: "now" });
    if (!active()) return;
    if (latest.key !== key) return route(2);
    info = latest;
    redraw();
    await update();
  }
  const fine = line(
    ...[-5, -1, 1, 5].map((delta) =>
      button((delta > 0 ? "+" : "") + delta + " 秒", action("shift", { delta })),
    ),
  );
  calibrator.append(
    status,
    fine,
    actions,
    tip,
    detail,
    line(
      button("恢复本季默认", action("inherit")),
      fileButton(ui, "导入", async (text) => {
        const d = JSON.parse(text);
        if (d.format !== "dg-clock-1") throw Error("不是可用的时间轴文件");
        if (d.key !== key && !confirm("此文件来自其他分集，仍应用到当前集？")) return;
        const map = timeline(d.timeline);
        if (
          d.key === key &&
          d.combination?.length &&
          confirm("时间轴包含拼接或叠加记录。使用已缓存的分集还原？取消则只导入校准。")
        ) {
          try {
            await call("restoreMix", { items: d.combination });
          } catch (e) {
            throw Error("还原失败，请先缓存对应分集。" + e.message);
          }
        }
        await call("importTime", { map });
        await sync();
        notice("已导入，可撤销");
      }),
      button("导出", () =>
        download("弹幕嫁接-时间轴", {
          format: "dg-clock-1",
          key,
          timeline: info.timeline,
          combination: info.combination,
        }),
      ),
    ),
  );
  marks.append(stars);
  function align(t) {
    return guard(async () => {
      if (!firstPoint) await call("align", { t });
      else {
        const point = { at: (await call("now")).time, t };
        if (firstPoint.at == null) {
          firstPoint = point;
          redraw();
          await update();
          return;
        }
        await call("linear", { points: [firstPoint, point] });
        firstPoint = null;
      }
      await sync();
      notice("本集已校准，可撤销");
    });
  }
  let recap = null;
  const relay = button("导出接力包", guard(async () => {
    relay.disabled = true;
    try {
      const pack = await call("handoff");
      const label = info.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").slice(0, 42);
      download("弹幕接力-" + label + "-" + clock(pack.time).replace(":", "分") + "秒", pack.json);
      notice("已生成 " + clock(pack.time) + " 的接力包 · " + pack.count.toLocaleString("zh-CN") + " 条");
    } finally {
      relay.disabled = false;
    }
  }), "accent");
  relay.title = "把本集已过滤的弹幕、校准和当前进度保存为 JSON，可在另一台设备导入";
  const recent = button("刚才 30 秒", () => {
    field.value = "";
    recap = {};
    page = 0;
    update();
  });
  recent.title = "固定最近 30 秒的弹幕列表，视频继续播放";
  const follow = button(
    "跟随",
    () => {
      recap = null;
      field.value = "";
      page = 0;
      update();
    },
    "accent",
  );
  const update = guard(async () => {
    if (!active()) return;
    const token = ++serial;
    recent.setAttribute("aria-pressed", String(!!recap));
    follow.setAttribute("aria-pressed", String(!recap && !field.value.trim()));
    const response = recap
      ? await call("recap", { end: recap.end, page })
      : await send({ action: "near", q: field.value.trim(), page });
    if (!active() || serial !== token) return;
    if (response?.key !== key) return route(2);
    const { rows: comments, start, total } = response;
    pager.replaceChildren();
    if (recap) {
      recap.end = response.end;
      page = response.current;
      const prev = button("更早", () => { page++; update(); });
      const next = button("更晚", () => { page--; update(); });
      prev.disabled = page >= response.last;
      next.disabled = !page;
      pager.append(line(el("span", "", clock(start) + " – " + clock(response.end) +
        (total ? " · " + total + " 条" : " · 暂无弹幕")), ...(response.last ? [prev, next] : [])));
    } else if (field.value.trim()) {
      const prev = button("前一组", () => {
          page--;
          update();
        }),
        next = button("后一组", () => {
          page++;
          update();
        });
      prev.disabled = !start;
      next.disabled = start + comments.length >= total;
      pager.append(
        line(
          el(
            "span",
            "",
            total ? start + 1 + "–" + (start + comments.length) + " / " + total : "没有匹配弹幕",
          ),
          prev,
          next,
        ),
      );
    }
    rows.replaceChildren(
      ...comments.map(([t, str, on, actual]) => {
        const added = info.stars.some((x) => x.t === t && x.text === str);
        const star = button(
          added ? "★" : "☆",
          action(added ? "unstar" : "star", { t, str }),
          "accent",
        );
        star.title = added ? "移除书签" : "收藏到本集书签";
        const block = button(
          "屏蔽",
          guard(async () => {
            await call("block", { str, scope });
            await sync();
            if (rules.open) await renderRules(ui, rules, info);
            const undo = button(
              "撤销",
              guard(async () => {
                await call("undoBlock");
                await sync();
                if (rules.open) await renderRules(ui, rules, info);
              }),
              "accent",
            );
            pager.prepend(line(el("span", "", "已屏蔽该内容"), undo));
          }),
          "muted",
        );
        block.title = { global: "全局屏蔽", episode: "仅本集屏蔽", season: "本季屏蔽" }[scope];
        return line(
          actual == null ? seek(t) : button(clock(actual), action("seekVideo", { at: actual }), "muted"),
          el("span", on ? "activeText" : "", str),
          star,
          button(
            !firstPoint ? "对齐" : firstPoint.at == null ? "第一点" : "第二点",
            align(t),
            "accent",
          ),
          block,
        );
      }),
    );
  });
  const shift = (delta) =>
    button((delta > 0 ? "+" : "") + delta + " 秒", action("shift", { delta }));
  const modes = line(follow, recent);
  modes.classList.add("playmodes");
  const quick = line(modes, relay);
  quick.classList.add("playquick");
  display(
    line(title, hide, stop),
    line(shift(-0.5), timing, shift(0.5), button("撤销校准", action("undoTime"))),
    calibrator,
    marks,
    rules,
    quick,
    line(field),
    pager,
    rows,
  );
  redraw();
  field.oninput = () => {
    recap = null;
    page = 0;
    update();
  };
  await update();
  const interval = setInterval(() => {
    if (!active() || !host.isConnected) return clearInterval(interval);
    if (!recap && !field.value && !rows.matches(":hover") && !rows.matches(":focus-within")) update();
  }, 1050);
}
