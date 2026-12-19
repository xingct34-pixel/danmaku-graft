import {
  safeId,
  rpc,
  sameShow,
  mark,
  extra,
  category,
  classifyEpisodes,
  neighbor,
  recommendations,
  pageInfo,
} from "./core.js";

export const followKey = (source, show) => safeId(source, show.id);
export const follows = async () => (await chrome.storage.local.get("follows")).follows || [];
export async function saveFollow(item, remove = false) {
  const key = followKey(item.source, item.show);
  const all = (await follows()).filter((x) => followKey(x.source, x.show) !== key);
  if (!remove) all.unshift(item);
  await chrome.storage.local.set({ follows: all });
}
export function matchFollow(items, status) {
  if (!status?.video || !status.name) return;
  const here = items.filter(
    (x) => x.site && x.site === status.site && sameShow(x.alias, status.name),
  );
  const list = here.length ? here : items.filter((x) => sameShow(x.show.title, status.name));
  // Multiple subscriptions to a season are intentionally left for manual selection.
  if (list.length === 1) return list[0];
}
export function adjustedPage(status, item) {
  if (
    !item ||
    !status?.video ||
    item.site !== status.site ||
    !item.alias ||
    !sameShow(status.name, item.alias)
  )
    return status;
  const corrected = { ...status, name: item.show.title };
  const m = mark(status.episode || "");
  if (m && item.delta) corrected.episode = "第" + (m.n + item.delta) + "集" + m.part;
  return corrected;
}
export function strongMatch(status, show, ranked) {
  const top = ranked[0];
  if (!top?.selected || !sameShow(status?.name, show.title)) return false;
  const a = mark(status.episode || ""),
    b = mark(top.ep.title);
  if (a && (!b || a.n !== b.n || a.part !== b.part)) return false;
  if (status.date && top.ep.date && status.date !== top.ep.date) return false;
  if (category(status.clues || status.episode || "") !== category(top.ep.title)) return false;
  if (
    status.duration &&
    top.ep.duration &&
    Math.abs(status.duration - top.ep.duration) > Math.max(80, top.ep.duration * 0.1)
  )
    return false;
  return (
    !!a || !!(status.date && top.ep.date === status.date && status.duration && top.ep.duration)
  );
}
export function upcoming(list, ep, n, extras = false) {
  if (!ep || n <= 0) return [];
  if (extras) {
    const i = list.findIndex((x) => x.id === ep.id);
    return i === -1 ? [] : list.slice(i + 1, i + 1 + n);
  }
  const kinds = classifyEpisodes(list);
  const main = list.filter((x) => kinds.get(x) === "正片");
  const out = [];
  let current = ep;
  for (let i = 0; i < n; i++) {
    const next = neighbor(main, current.id);
    if (!next || out.some((x) => x.id === next.id) || next.id === ep.id) break;
    out.push(next);
    current = next;
  }
  return out;
}
export async function afterPlay({ source, show, ep }, items) {
  const follow = (await follows()).find((x) => x.source === source && x.show.id === show.id);
  if (!follow) return;
  await saveFollow({ ...follow, last: ep });
  const next = upcoming(items, ep, follow.ahead || 0, follow.extras);
  if (next.length) await rpc("queue", { source, show, episodes: next });
}
export function joinSuggestion(list, status, show) {
  if (!status?.duration || !sameShow(status.name, show.title)) return;
  const m = mark(status.episode || "");
  if (!m || m.part || category(status.clues || "") !== "正片") return;
  const pair = list.filter((ep) => !extra(ep.title) && mark(ep.title)?.n === m.n);
  if (pair.length !== 2) return;
  const first = pair.find((x) => mark(x.title)?.part === "上"),
    second = pair.find((x) => mark(x.title)?.part === "下");
  if (!first?.duration || !second?.duration) return;
  if (
    Math.abs(first.duration + second.duration - status.duration) >
    Math.max(60, status.duration * 0.05)
  )
    return;
  return { first, second, at: first.duration };
}
export async function startFollow(video, player, items, isCurrent) {
  const status = pageInfo(document, video),
    item = matchFollow(items, status);
  if (!item?.auto || !status.confident) return;
  const { source, show } = item;
  const page = adjustedPage(status, item);
  const eps = await rpc("list", { source, show });
  const ranked = recommendations(page, show, eps);
  if (!strongMatch(page, show, ranked) || !isCurrent()) return;
  const app = await player();
  if ((await app.command({ action: "now" }))?.title || !isCurrent()) return;
  const ep = ranked[0].ep;
  await app.command(
    { action: "select", source, show, ep, mode: "replace", automatic: true },
    video,
    video.currentSrc,
  );
  await afterPlay({ source, show, ep }, eps);
}
