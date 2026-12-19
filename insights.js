import {
  rpc,
  safeId,
  sources,
  searchShows,
  sameShow,
  mark,
  category,
  recommendations,
  clock,
} from "./core.js";
import { saveFollow, follows } from "./follow.js";

export function compareScore(info, duration) {
  const { quality: q, count } = info;
  const length =
    duration && q.duration ? Math.min(duration, q.duration) / Math.max(duration, q.duration) : null;
  const values = [
    [q.coverage, 0.4],
    [100 - q.repeat, 0.18],
    [Math.min(100, Math.log10(1 + count) * 22), 0.17],
    [length == null ? null : length * 100, 0.25],
  ];
  return (
    values.reduce((s, [n, w]) => s + (n ?? 0) * w, 0) /
    values.reduce((s, [n, w]) => s + (n == null ? 0 : w), 0)
  );
}
export async function compareSources(ui, base, src, selected) {
  const { line, el, button, guard, display, active, notice, count, use, status } = ui;
  const ref = selected;
  const target = {
    ...status,
    video: true,
    name: base.title,
    episode: ref.title,
    clues: ref.title,
    date: ref.date || "",
    duration: ref.duration || status?.duration,
  };
  const area = el("div");
  const list = [];
  const render = () => {
    if (!active()) return;
    area.replaceChildren();
    const sorted = [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    for (const [i, item] of sorted.entries()) {
      const frame = el("div", "surface");
      const header = line(el("h2", "", sources[item.source]));
      if (item.info && !i && sorted[1]?.info)
        header.append(el("small", "quality-best", "综合推荐"));
      frame.append(header);
      if (item.ep) {
        frame.append(
          el(
            "small",
            "hint",
            item.ep.title + " · " + (item.ep.duration ? clock(item.ep.duration) : "时长未知"),
          ),
        );
        if (item.info) {
          const { quality: q } = item.info;
          frame.append(
            el(
              "small",
              "",
              count(item.info.count) +
                " 条 · 分钟覆盖 " +
                (q.coverage == null ? "未知" : q.coverage + "%") +
                " · 重复 " +
                q.repeat +
                "%",
            ),
          );
          if (status?.video) header.append(button("加载", () => use(item.info.key), "accent"));
        } else {
          header.append(
            button(
              item.busy ? "获取中" : "缓存并比较",
              guard(() => measure(item)),
              "accent",
            ),
          );
        }
      }
      if (item.note) frame.append(el("small", "", item.note));
      area.append(frame);
    }
  };
  async function measure(item) {
    if (item.busy || item.info) return;
    item.busy = true;
    item.note = "";
    render();
    try {
      const key = await rpc("cache", { source: item.source, show: item.show, ep: item.ep });
      item.info = await rpc("quality", { key });
      item.score = compareScore(item.info, target.duration);
    } catch (e) {
      item.note = e.message;
    } finally {
      item.busy = false;
      render();
    }
  }
  const all = button(
    "比较匹配项",
    guard(async () => {
      const targets = list.filter((x) => x.ep && !x.info && !x.busy);
      if (!targets.length) return notice("暂时没有待比较的分集");
      if (!confirm("将下载并缓存 " + targets.length + " 个来源的对应分集，继续吗？")) return;
      for (const item of targets) {
        if (!active()) break;
        await measure(item);
      }
    }),
    "primary",
  );
  all.disabled = true;
  display(
    line(button("‹ 返回", ui.back, "accent"), el("h2", "ellipsis", base.title), all),
    el(
      "small",
      "hint",
      "按集数或日期查找同集。比较时缓存弹幕，综合有弹幕的分钟占比、10 秒内重复率、条数和时长。请先核对片名。",
    ),
    area,
  );
  const cached = await rpc("library");
  await Promise.all(
    [...new Set([src, "tencent", "iqiyi", "mango", "bili", "sohu"])].map(async (source) => {
      const item = { source, note: "匹配中…" };
      list.push(item);
      render();
      try {
        if (source === src) {
          item.show = base;
          item.ep = selected;
        } else {
          const shows = await searchShows(base.title, (q) => rpc("search", { source, q }));
          const exact = shows.filter((x) => sameShow(x.title, base.title));
          if (exact.length !== 1) {
            item.note = "未唯一匹配节目";
            return;
          }
          if (!active()) return;
          item.show = exact[0];
          const eps = await rpc("list", { source, show: item.show });
          const top = recommendations(target, item.show, eps)[0];
          if (
            !top?.selected ||
            category(top.ep.title) !== category(ref.title) ||
            (ref.date && top.ep.date && ref.date !== top.ep.date) ||
            (mark(ref.title)?.part || "") !== (mark(top.ep.title)?.part || "")
          ) {
            item.note = "分集不确定，未自动选择";
            return;
          }
          item.ep = top.ep;
        }
        item.note = "";
        const key = safeId(source, item.show.id, item.ep.id);
        if (cached.some((e) => e.key === key)) await measure(item);
      } catch (e) {
        item.note = e.message;
      } finally {
        render();
      }
    }),
  );
  all.disabled = false;
}
export async function following(ui, open) {
  const { line, el, display, button, guard, tile, active } = ui;
  display(line(button("‹ 返回", ui.back, "accent"), el("h2", "", "我的追剧")));
  const items = await follows();
  if (!active()) return;
  if (!items.length)
    ui.body.append(el("small", "hint", "在分集页点「追剧」，下次可直接从这里打开。"));
  for (const item of items) {
    const label = [sources[item.source], item.auto ? "自动加载" : "手动加载", item.last?.title]
      .filter(Boolean)
      .join(" · ");
    ui.body.append(
      line(
        tile(item.show.title, label, () => open(item.source, item.show)),
        button(
          "取消追剧",
          guard(async () => {
            if (confirm("停止追剧并移除该节目匹配记忆？已缓存弹幕仍保留。")) {
              await saveFollow(item, true);
              following(ui, open);
            }
          }),
          "muted",
        ),
      ),
    );
  }
}
function dropdown(el, name, items, value) {
  const s = el("select");
  s.setAttribute("aria-label", name);
  for (const [id, label] of items) {
    const op = el("option", "", label);
    op.value = id;
    s.append(op);
  }
  s.value = String(value);
  return s;
}
export function editFollow(ui, box, source, show, prior, done) {
  const { line, el, button, guard, input, status, notice } = ui;
  const check = (label, on) => {
    const text = el("label", "playcheck", label),
      f = el("input");
    f.type = "checkbox";
    f.checked = on;
    text.prepend(f);
    box.append(text);
    return f;
  };
  box.replaceChildren();
  box.append(el("h2", "", "追剧设置 · " + sources[source]));
  const auto = check("播放时自动加载明确匹配的分集", !!prior?.auto);
  const extras = check("预缓存时包含花絮和加更", !!prior?.extras);
  const ahead = dropdown(
    el,
    "提前缓存",
    [
      [0, "关闭"],
      [1, "后续 1 集"],
      [2, "后续 2 集"],
      [3, "后续 3 集"],
    ],
    prior?.ahead || 0,
  );
  box.append(line(el("span", "", "提前缓存"), ahead));
  let remember, alias, delta;
  if (status?.video && status.site) {
    remember = check("记住此网站的节目别名和集数差", !!prior?.alias && prior.site === status.site);
    alias = input("本页的节目名称");
    alias.value = (prior?.site === status.site ? prior.alias : "") || status?.name || show.title;
    delta = input("集数差");
    delta.type = "number";
    delta.min = -500;
    delta.max = 500;
    delta.value = prior?.site === status.site ? prior.delta || 0 : 0;
    delta.style.maxWidth = "74px";
    const group = line(alias, delta);
    const sync = () => (group.hidden = !remember.checked);
    remember.onchange = sync;
    sync();
    box.append(
      group,
      el("small", "hint", "本页第 1 集对应源站第 2 集时填 1。每条追剧记录可保存一个站点别名。"),
    );
  }
  box.append(el("small", "hint", "自动加载只为已追节目查询分集。建议先确认同集的片长和编号一致。"));
  box.append(
    line(
      button(
        "保存追剧",
        guard(async () => {
          const data = {
            ...prior,
            source,
            show,
            auto: auto.checked,
            ahead: Number(ahead.value),
            extras: extras.checked,
          };
          if (remember?.checked) {
            if (!alias.value.trim() || !delta.validity.valid) throw Error("请检查节目名和集数差");
            Object.assign(data, {
              site: status.site,
              alias: alias.value.trim(),
              delta: Number(delta.value),
            });
          } else if (remember && prior?.site === status.site) {
            delete data.alias;
            delete data.site;
            delete data.delta;
          }
          await saveFollow(data);
          notice("已保存追剧设置");
          done(data);
        }),
        "primary",
      ),
      ...(prior
        ? [
            button(
              "取消追剧",
              guard(async () => {
                await saveFollow(prior, true);
                done(null);
              }),
              "muted",
            ),
          ]
        : []),
    ),
  );
}
export async function downloads(ui) {
  const { line, el, display, button, guard, host, active, notice, count } = ui;
  const list = el("div");
  const labels = {
    waiting: "排队",
    loading: "下载中",
    saving: "写入中",
    done: "已保存",
    failed: "未完成",
    cancelled: "已取消",
  };
  display(
    line(
      button("‹ 返回", ui.back, "accent"),
      el("h2", "", "下载任务"),
      button(
        "取消全部",
        guard(async () => {
          for (const job of await rpc("progress")) await rpc("cancel", { key: job.key });
          notice("已停止等待和下载中的任务");
        }),
        "muted",
      ),
    ),
    list,
  );
  let stamp = "";
  async function poll() {
    if (!active() || !host.isConnected) return;
    const jobs = await rpc("progress");
    const id = JSON.stringify(jobs);
    if (!active()) return;
    if (stamp !== id) {
      stamp = id;
      list.replaceChildren();
      if (!jobs.length)
        list.append(el("small", "hint", "暂无任务。最近完成的下载可以在弹幕库找到。"));
      for (const job of jobs.sort(
        (a, b) => Number(b.state === "loading") - Number(a.state === "loading"),
      )) {
        const { source, show, ep, state, done, total, key } = job;
        const block = el("div", "surface"),
          header = line(el("h2", "ellipsis", ep.title));
        if (["loading", "waiting"].includes(state))
          header.append(
            button(
              "取消",
              guard(() => rpc("cancel", { key })),
              "muted",
            ),
          );
        if (["failed", "cancelled"].includes(state))
          header.append(
            button(
              "重试",
              guard(() => rpc("cache", { source, show, ep, refresh: true })),
              "accent",
            ),
          );
        const bar = el("progress");
        if (total) {
          bar.max = total;
          bar.value = done;
        }
        block.append(
          header,
          el(
            "small",
            "",
            sources[source] +
              " · " +
              labels[state] +
              (total ? " · " + done + "/" + total + " 段" : "") +
              " · " +
              count(job.count) +
              " 条",
          ),
        );
        if (state === "loading") block.append(bar);
        if (job.error) block.append(el("small", "hint", job.error));
        list.append(block);
      }
    }
    setTimeout(guard(poll), 550);
  }
  await poll();
}
