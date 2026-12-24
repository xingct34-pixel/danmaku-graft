import { rpc, sources, decodeFile, normalized, clock } from "./core.js";

const MB = 1024 * 1024,
  DAY = 86400000;
const sourceName = (item) => sources[item.source] || "本地文件";
const bytes = (item) => item.bytes || item.count * 48;
const size = (n) => (n >= MB ? (n / MB).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB");
const total = (items) => items.reduce((sum, x) => sum + bytes(x), 0);
const last = (item) => Math.max(item.lastUsed || 0, item.created || 0, item.restoredAt || 0);
export const canRemove = (item, includeFiles = false) =>
  !item.favorite && (item.source !== "local" || includeFiles);

export function cleanupKeys(items, policy = {}, now = Date.now()) {
  const result = new Set();
  if (!policy.days && !policy.limit && !policy.watched) return result;
  // Avoid erasing newly downloaded or recently restored content while in use.
  const cache = items.filter((x) => !x.trashUntil && x.source !== "local");
  const oldest = cache
    .filter(
      (x) => canRemove(x) && now - last(x) >= 60000 && !(x.restoredAt && now - x.restoredAt < DAY),
    )
    .sort((a, b) => last(a) - last(b));
  let remaining = total(cache);
  function remove(item) {
    result.add(item.key);
    remaining -= bytes(item);
  }
  for (const item of oldest) {
    const unused = now - last(item);
    if (
      (policy.days > 0 && unused >= policy.days * DAY) ||
      (policy.watched && item.watched && unused >= DAY)
    )
      remove(item);
  }
  if (policy.limit > 0)
    for (const item of oldest) {
      if (remaining <= policy.limit * MB) break;
      if (!result.has(item.key)) remove(item);
    }
  return result;
}

export function libraryGroups(items) {
  const groups = new Map();
  for (const item of items) {
    const id = JSON.stringify([item.source, item.show.id || item.show.title]);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups;
}

const format = "danmaku-graft/1";
const maxFile = 48 * MB;
export function readImport(name, raw) {
  const data = raw.trimStart().startsWith("{") ? JSON.parse(raw) : null;
  if (data?.format !== format) return [{ title: name, show: "本地导入", rows: decodeFile(raw) }];
  if (!Array.isArray(data.entries) || !data.entries.length || data.entries.length > 5000)
    throw Error("备份格式不正确");
  return data.entries.map((item) => {
    if (typeof item?.title !== "string" || !Array.isArray(item.rows)) throw Error("备份条目不正确");
    const rows = decodeFile(JSON.stringify(item.rows));
    if (!rows.length) throw Error("备份中有空的弹幕");
    return {
      title: item.title.trim().slice(0, 180) || name,
      show: typeof item.show === "string" ? item.show.slice(0, 120) : "本地导入",
      favorite: item.favorite === true,
      watched: item.watched === true,
      ...(Number.isFinite(item.resumeSec) && item.resumeSec >= 0 && item.resumeSec <= 360000
        ? { resumeSec: item.resumeSec } : {}),
      rows,
    };
  });
}

async function importEntry(entry, raw) {
  const content = raw ?? JSON.stringify([entry.show, entry.title, entry.rows]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
  const key = "file:" + Array.from(new Uint8Array(hash)).join("-");
  // Always restore as local content. Never import remote IDs, preferences or connection addresses.
  await rpc("import", {
    key,
    show: { title: entry.show },
    ep: { id: key, title: entry.title },
    watched: entry.watched,
    favorite: entry.favorite,
    resumeSec: entry.resumeSec,
    rows: entry.rows,
  });
}

async function exportBackup(items, progress) {
  const prefix = '{"format":"' + format + '","entries":[';
  const chunks = [];
  let length = 0;
  for (const [i, item] of items.entries()) {
    progress(i + 1, items.length);
    const { meta, lines } = await rpc("get", { key: item.key, peek: true });
    const part = new Blob([
      JSON.stringify({
        title: meta.ep.title,
        show: meta.show.title,
        favorite: !!meta.favorite,
        watched: !!meta.watched,
        resumeSec: meta.resumeSec,
        rows: lines,
      }),
    ]);
    length += part.size + 1;
    if (length + prefix.length + 2 > maxFile) throw Error("备份超过 48 MB，请分批选择导出");
    if (i) chunks.push(",");
    chunks.push(part);
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([prefix, ...chunks, "]}"], { type: "application/json" }),
  );
  link.download =
    "弹幕嫁接-" + new Date().toISOString().slice(0, 10) + "-" + items.length + "集.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function renderLibrary({
  active,
  body,
  display,
  notice,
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
}) {
  let archive = await rpc("archive");
  if (!active()) return;
  const root = el("div", "archive");
  const chosen = new Set(),
    expanded = new Set(),
    closed = new Set();
  let manage = false,
    mode = "",
    busy = false,
    filter = "全部",
    undoTimer;
  const search = input("搜节目、分集、来源");
  search.type = "search";
  const area = el("div", "archive-list"),
    top = el("div"),
    undo = el("div", "archive-undo");
  const heading = el("div"),
    importFiles = el("input");
  const groupControls = el("div");
  const hint = el("small", "archive-message");
  hint.setAttribute("role", "status");
  importFiles.type = "file";
  importFiles.accept = ".xml,.json";
  importFiles.multiple = true;
  importFiles.hidden = true;
  const action = (text, fn, cls) => button(text, guard(fn), cls);
  const toggle = (key) => {
    if (chosen.has(key)) chosen.delete(key);
    else chosen.add(key);
  };
  const summary = (items) => count(items.length) + " 集 · 约 " + size(total(items));
  const selected = () => archive.items.filter((item) => chosen.has(item.key));
  function visible() {
    const q = normalized(search.value);
    return archive.items
      .filter((item) => {
        if (filter === "已收藏" && !item.favorite) return false;
        if (filter === "已看完" && !item.watched) return false;
        if (filter === "本地" && item.source !== "local") return false;
        if (filter === "最近" && !item.lastUsed) return false;
        return normalized(item.show.title + item.ep.title + sourceName(item)).includes(q);
      })
      .sort((a, b) => (filter === "最近" ? b.lastUsed - a.lastUsed : 0));
  }
  function selectMany(items, invert = false) {
    for (const { key } of items)
      if (invert) toggle(key);
      else chosen.add(key);
    drawList();
  }
  async function reload(next) {
    archive = next || (await rpc("archive"));
    if (!active()) return;
    const keys = new Set(archive.items.map((x) => x.key));
    for (const key of chosen) if (!keys.has(key)) chosen.delete(key);
    redraw();
  }
  async function edit(items, change) {
    await rpc("archiveFlags", { keys: items.map((x) => x.key), ...change });
    await reload();
  }
  function drawUndo() {
    clearTimeout(undoTimer);
    const groups = archive.groups.filter((g) => g.until > Date.now());
    undo.replaceChildren(
      ...groups.map((g) =>
        line(
          el("span", "", "已移除 " + g.count + " 集"),
          action(
            "撤销",
            async () => {
              const next = await rpc("archiveUndo", { batch: g.batch });
              await reload(next);
              if (!next.affected) notice("撤销期限已过");
            },
            "accent",
          ),
        ),
      ),
    );
    if (groups.length)
      undoTimer = setTimeout(
        () => {
          if (active() && root.isConnected) drawUndo();
        },
        Math.max(0, Math.min(...groups.map((x) => x.until)) - Date.now()) + 60,
      );
  }
  async function discard(items, includeFiles = false) {
    const allowed = items.filter((item) => canRemove(item, includeFiles));
    if (!allowed.length) {
      notice("没有可清理的条目。收藏已保护，本地文件可手动选中移除。");
      return;
    }
    const files = allowed.filter((x) => x.source === "local").length;
    const skipped = items.length - allowed.length;
    const description = allowed.length === 1 ? "「" + allowed[0].ep.title + "」" : summary(allowed);
    if (
      !confirm(
        "移除 " +
          description +
          "？" +
          (files ? "\n包含 " + files + " 个本地导入项。" : "") +
          (skipped ? "\n保留 " + skipped + " 个受保护条目。" : "") +
          "\n15 秒内可撤销。",
      )
    )
      return;
    const next = await rpc("archiveRemove", { keys: allowed.map((x) => x.key), includeFiles });
    mode = "";
    chosen.clear();
    await reload(next);
    body.scrollTop = 0;
    if (next.affected < allowed.length) notice("已跳过保护中、更新中或已移除的项目");
  }
  async function operation(fn) {
    if (busy) return;
    busy = true;
    hint.textContent = "";
    for (const node of [heading, top, groupControls, area]) node.inert = true;
    body.scrollTop = 0;
    try {
      await fn();
    } finally {
      busy = false;
      for (const node of [heading, top, groupControls, area]) node.inert = false;
      if (active()) await reload();
    }
  }
  async function upload(files) {
    if (!files.length) return;
    await operation(async () => {
      let imported = 0;
      const failures = [];
      for (const [index, f] of files.entries()) {
        try {
          hint.textContent = "正在导入 " + (index + 1) + " / " + files.length;
          if (!/\.(xml|json)$/i.test(f.name) || f.size > maxFile)
            throw Error("仅支持 48 MB 内的 XML 或 JSON");
          const text = await f.text();
          const entries = readImport(f.name, text);
          for (const entry of entries) {
            await importEntry(
              entry,
              entries.length === 1 && entry.title === f.name && entry.resumeSec == null ? text : undefined,
            );
            if (entry.resumeSec != null) {
              const id = JSON.stringify(["local", entry.show]);
              closed.delete(id);
              expanded.add(id);
            }
            imported++;
          }
        } catch (e) {
          failures.push(f.name + " · " + e.message);
        }
      }
      hint.textContent =
        "已处理 " +
        imported +
        " 项，相同内容只保留一份" +
        (failures.length ? "。失败 " + failures.length + " 个文件，" + failures[0] : "");
      mode = "";
      filter = "全部";
      search.value = "";
    });
  }
  function backup(items) {
    return operation(async () => {
      await exportBackup(items, (i, n) => (hint.textContent = "准备导出 " + i + " / " + n));
      hint.textContent = "已生成 " + items.length + " 集 JSON 备份。导入后作为本地文件保存。";
    });
  }
  function refresh(items) {
    const network = items.filter((x) => x.source !== "local");
    if (!network.length) {
      notice("只有在线来源可更新");
      return;
    }
    return operation(async () => {
      let failed = 0,
        reason = "";
      for (const [i, item] of network.entries()) {
        const { source, show, ep } = item;
        hint.textContent = "更新弹幕 " + (i + 1) + " / " + network.length + " · " + ep.title;
        try {
          await rpc("cache", { source, show, ep, refresh: true });
        } catch (e) {
          failed++;
          reason = e.message;
        }
      }
      hint.textContent =
        "已更新 " +
        (network.length - failed) +
        " 集" +
        (failed ? "，" + failed + " 集保留原缓存。" + reason : "") +
        "。重新加载弹幕后生效。";
    });
  }
  function settings() {
    const box = el("div", "archive-settings");
    const policy = { ...archive.policy };
    const select = (name, key, values) => {
      const field = el("select");
      field.setAttribute("aria-label", name);
      for (const [v, label] of values) {
        const option = el("option", "", label);
        option.value = v;
        option.selected = (+policy[key] || 0) === v;
        field.append(option);
      }
      field.onchange = () => (policy[key] = +field.value);
      return line(el("span", "", name), field);
    };
    box.append(
      select("未使用时长", "days", [
        [0, "不清理"],
        [7, "7 天"],
        [30, "30 天"],
        [90, "90 天"],
      ]),
      select("在线缓存上限", "limit", [
        [0, "不限"],
        [100, "100 MB"],
        [500, "500 MB"],
        [1024, "1 GB"],
        [2048, "2 GB"],
      ]),
      select("清理已看完", "watched", [
        [0, "关闭"],
        [1, "闲置一天后"],
      ]),
      el(
        "small",
        "",
        "打开弹幕库或新增在线缓存时清理。空间按内容估算，超限时先移除最久没用的条目。收藏、本地文件受保护。",
      ),
      action(
        "保存清理规则",
        async () => {
          const targets = cleanupKeys(archive.items, policy);
          if (targets.size && !confirm("新规则将移除 " + targets.size + " 集。继续保存？")) return;
          await chrome.storage.local.set({ archivePolicy: policy });
          mode = "";
          await reload();
          notice("已保存清理规则");
        },
        "primary",
      ),
    );
    return box;
  }
  function drawActions(matches) {
    groupControls.replaceChildren();
    if (!manage) return;
    const set = selected();
    const options = line(
      action("全选当前", () => selectMany(matches)),
      action("反选", () => selectMany(matches, true)),
      action("取消选择", () => {
        chosen.clear();
        drawList();
      }),
      el("small", "", "已选 " + chosen.size),
    );
    groupControls.append(options);
    if (!set.length) return;
    const favorite = set.every((x) => x.favorite),
      watched = set.every((x) => x.watched);
    groupControls.append(
      line(
        action(favorite ? "取消收藏" : "收藏", () => edit(set, { favorite: !favorite })),
        action(watched ? "未看完" : "已看完", () => edit(set, { watched: !watched })),
        action("更新", () => refresh(set)),
        action("导出", () => backup(set)),
        action("移除 " + chosen.size, () => discard(set, true), "archive-danger"),
      ),
    );
  }
  function drawList() {
    const matches = visible();
    drawActions(matches);
    area.replaceChildren();
    if (!matches.length) {
      area.append(
        el(
          "small",
          "archive-empty",
          archive.items.length
            ? "没有符合条件的弹幕"
            : "在「搜节目」选集缓存，或把 XML、JSON 文件拖到这里",
        ),
      );
      return;
    }
    for (const [id, items] of libraryGroups(matches)) {
      const card = el("div", "archive-group"),
        first = items[0];
      const title = first.show.title || "本地导入";
      const opened =
        !closed.has(id) && (expanded.has(id) || matches.length <= 12 || !!search.value);
      const fold = action(
        (opened ? "▾  " : "▸  ") + title,
        () => {
          if (opened) {
            expanded.delete(id);
            closed.add(id);
          } else {
            expanded.add(id);
            closed.delete(id);
          }
          drawList();
        },
        "archive-fold",
      );
      fold.setAttribute("aria-expanded", String(opened));
      const row = line(fold, el("small", "", summary(items)));
      if (manage) {
        const all = items.every((x) => chosen.has(x.key));
        row.append(action(all ? "取消组" : "选整组", () => selectMany(items, all), "accent"));
      }
      card.append(row, el("small", "archive-source", sourceName(first)));
      if (opened)
        for (const item of items) {
          const { key } = item;
          const details = [
            item.favorite ? "已收藏" : "",
            item.watched ? "已看完" : "",
            item.resumeSec > 0 && !status?.video ? "接力 " + clock(item.resumeSec) : "",
            count(item.count) + " 条",
            new Date(item.created).toLocaleDateString("zh-CN"),
          ]
            .filter(Boolean)
            .join(" · ");
          const isSelected = chosen.has(key);
          const main = tile(
            item.ep.title,
            details,
            manage
              ? () => {
                  toggle(key);
                  drawList();
                }
              : status?.video
                ? () => use(key)
                : () => {
                    mode = mode === key ? "" : key;
                    redraw();
                  },
          );
          if (manage) {
            main.setAttribute("aria-pressed", String(isSelected));
            main.classList.toggle("match", isSelected);
          }
          const entry = line(main);
          entry.classList.add("archive-entry");
          if (manage)
            entry.prepend(
              action(
                isSelected ? "✓" : "○",
                () => {
                  toggle(key);
                  drawList();
                },
                isSelected ? "chosen" : "muted",
              ),
            );
          else {
            const star = action(
              item.favorite ? "★" : "☆",
              () => edit([item], { favorite: !item.favorite }),
              "accent archive-star",
            );
            star.title = item.favorite ? "取消收藏" : "收藏并保护";
            star.setAttribute("aria-label", star.title);
            const more = action(
              "•••",
              () => {
                mode = mode === key ? "" : key;
                redraw();
              },
              "muted",
            );
            more.setAttribute("aria-label", "更多操作");
            entry.append(star, more);
          }
          card.append(entry);
          if (!manage && item.resumeSec > 0 && status?.video) {
            const resume = action("从 " + clock(item.resumeSec) + " 继续",
              () => use(key, "replace", true), "chosen");
            resume.title = "加载弹幕并跳到接力进度，点上方标题可只加载弹幕";
            const bar = line(resume, el("small", "", "点标题仅加载弹幕"));
            bar.classList.add("archive-resume");
            card.append(bar);
          }
          if (!manage && mode === key) {
            const menu = line();
            if (status?.video && item.source !== "local")
              menu.append(
                action("下一集", async () => {
                  await send({ action: "step", key, inc: 1 });
                  notice("已装填下一集");
                }),
              );
            if (item.source !== "local") menu.append(action("更新", () => refresh([item])));
            menu.append(
              action(item.watched ? "未看完" : "已看完", () =>
                edit([item], { watched: !item.watched }),
              ),
              action("导出", () => backup([item])),
              action("移除", () => discard([item], true), "archive-danger"),
            );
            card.append(menu);
          }
        }
      area.append(card);
    }
  }
  function redraw() {
    heading.replaceChildren(
      line(
        el("h2", "", summary(archive.items)),
        action("导入", () => importFiles.click(), "accent"),
        action(
          manage ? "完成" : "管理",
          () => {
            manage = !manage;
            mode = "";
            chosen.clear();
            redraw();
          },
          manage ? "chosen" : "",
        ),
        action("更多", () => {
          mode = mode === "tools" ? "" : "tools";
          redraw();
        }),
      ),
    );
    top.replaceChildren();
    if (mode === "tools") {
      top.append(
        line(
          action("清理已看完", () => discard(archive.items.filter((x) => x.watched))),
          action("清空在线缓存", () => discard(archive.items), "archive-danger"),
          action("自动清理", () => {
            mode = "settings";
            redraw();
          }),
          action("全部移除", () => discard(archive.items, true), "archive-danger"),
        ),
      );
    }
    if (mode === "settings") top.append(settings());
    const tabs = line(
      ...["全部", "最近", "已收藏", "已看完", "本地"].map((label) =>
        action(
          label,
          () => {
            filter = label;
            chosen.clear();
            redraw();
          },
          filter === label ? "chosen" : "",
        ),
      ),
    );
    top.append(tabs);
    if (manage) {
      const platforms = [...new Set(archive.items.map((x) => x.source))];
      if (platforms.length > 1) {
        const chips = el("div", "categories");
        for (const source of platforms)
          chips.append(
            action("选 " + (sources[source] || "本地"), () =>
              selectMany(archive.items.filter((x) => x.source === source)),
            ),
          );
        top.append(chips);
      }
    }
    drawUndo();
    drawList();
  }
  importFiles.onchange = guard(async () => {
    const files = [...importFiles.files];
    importFiles.value = "";
    await upload(files);
  });
  root.ondragover = (e) => e.preventDefault();
  root.ondrop = guard(async (e) => {
    e.preventDefault();
    await upload([...e.dataTransfer.files]);
  });
  search.oninput = () => {
    chosen.clear();
    drawList();
  };
  root.append(heading, importFiles, search, top, hint, undo, groupControls, area);
  display(root);
  redraw();
}
