// One comment is [seconds, text, RGB, placement]. All source formats stop at this boundary.
export function row(second, text, color = 16777215, mode = 1) {
  if (!Number.isFinite(+second) || +second < 0 || typeof text !== "string" || !text.trim())
    return null;
  return [+second, text.trim().slice(0, 400), Number(color) & 0xffffff, Number(mode) || 1];
}
export function decodeFile(raw) {
  const data = raw.trimStart();
  let lines = [];
  if (data.startsWith("<")) {
    for (const [, p, value] of data.matchAll(
      /<d\b[^>]*?\bp=["']([^"']+)["'][^>]*>([\s\S]*?)<\/d>/gi,
    )) {
      const [s, m, , c] = p.split(",");
      const t = value
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/&(lt|gt|quot|apos|amp|#\d+);/g, (_, k) =>
          k[0] === "#"
            ? String.fromCodePoint(+k.slice(1))
            : { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[k],
        );
      lines.push(row(s, t, c, m));
    }
  } else {
    const parsed = JSON.parse(data);
    const items = Array.isArray(parsed) ? parsed : parsed.comments || parsed.data;
    if (!Array.isArray(items)) throw Error("请选择 XML 或包含弹幕数组的 JSON");
    lines = items.map((item) => {
      if (Array.isArray(item)) return row(...item);
      const [s, m, c, x] = String(item.p || "").split(",");
      return row(
        item.time ?? item.t ?? s,
        item.m ?? item.text ?? item.content,
        item.color ?? (x != null && item.p.split(",").length >= 7 ? x : c),
        item.mode ?? m,
      );
    });
  }
  return ordered(lines);
}
export const ordered = (rows) => rows.filter(Boolean).sort((a, b) => a[0] - b[0]);
export const clock = (s) =>
  Math.floor(s / 60)
    .toString()
    .padStart(2, "0") +
  ":" +
  Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
export const safeId = (...keys) => JSON.stringify(keys);
export function indexAt(rows, t) {
  let a = 0,
    b = rows.length;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (rows[mid][0] < t) a = mid + 1;
    else b = mid;
  }
  return a;
}
export const filters = [
  ["防剧透", /剧透|大结局|凶手是|真凶|最后死|下一集会/],
  ["少引战", /拉踩|黑粉|控评|粉丝滚|脑残粉|饭圈|糊咖/],
  ["去打卡", /打卡|签到|到此一游|第一[!！]*$|有人吗|集合啦/],
];
export function signature(t) {
  return (
    t
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s。!！~…,.?，？]+$/gu, "")
      .replace(/(.)\1{2,}/gu, "$1$1") || t
  );
}
export function summarize(rows, options) {
  const leaders = new Map(),
    visible = [];
  const blocks = options.block || [],
    packs = filters.filter((_, i) => options.packs?.includes(i));
  for (const [time, text, color, mode] of rows) {
    if (blocks.some((w) => text.includes(w)) || packs.some(([, rx]) => rx.test(text))) continue;
    const key = options.fuzzy ? signature(text) : text;
    const span = options.fold || (options.force?.includes(text) ? 120 : 0);
    const group = leaders.get(key);
    if (span && group && time - group[0] <= span) {
      group[4]++;
      continue;
    }
    const line = [time, text, color, mode, 1];
    if (span) leaders.set(key, line);
    visible.push(line);
  }
  return visible;
}
export function mix(one, two, joinAt) {
  if (Number.isFinite(joinAt))
    return ordered([...one, ...two.map(([s, ...rest]) => [s + joinAt, ...rest])]);
  const key = (r) => Math.floor(r[0]) + "/" + r[1];
  const existing = new Set(one.map(key));
  return ordered([...one, ...two.filter((r) => !existing.has(key(r)))]);
}
export function peaks(rows, duration) {
  const buckets = Array.from({ length: 72 }, () => ({ n: 0, total: 0, words: new Map() }));
  if (!Number.isFinite(duration) || duration <= 0) return { bins: [], pins: [] };
  for (const [s, t] of rows) {
    if (s >= duration) break;
    const b = buckets[Math.min(71, Math.floor((s / duration) * 72))],
      k = signature(t);
    b.n++;
    b.total += s;
    b.words.set(k, (b.words.get(k) || 0) + 1);
  }
  const pins = [];
  for (const b of [...buckets].sort((a, b) => b.n - a.n)) {
    if (b.n < 3 || pins.length === 3) break;
    const at = b.total / b.n;
    if (pins.some((p) => Math.abs(p.at - at) < duration / 8)) continue;
    const [word, count] = [...b.words.entries()].sort((a, b) => b[1] - a[1])[0];
    pins.push({ at, tip: clock(at) + " · " + word.slice(0, 20) + " ×" + count });
  }
  return { bins: buckets.map((b) => b.n), pins };
}
export function shifted(cuts, t, offset) {
  let d = offset;
  for (const c of cuts) {
    if (c.at > t) break;
    d = c.delay;
  }
  return t - d;
}
export function mark(title) {
  const hit = title
    .normalize("NFKC")
    .match(/(?:第\s*0*(\d+)\s*[期集话回]|(?:EP|Episode)\s*0*(\d+))\s*\(?([上中下])?/i);
  return hit ? { n: Number(hit[1] || hit[2]), part: hit[3] || "" } : null;
}
export function category(t) {
  if (/加更|plus版|会员版/i.test(t)) return "加更";
  if (/花絮|幕后|探班|彩蛋/.test(t)) return "花絮";
  if (/纯享|直拍/.test(t)) return "纯享";
  if (/预告|先导|预热|抢先|倒计时/.test(t)) return "预告";
  if (/提案会|精编|精彩集锦|番外|特辑|衍生|营业中|片段|剪辑/.test(t)) return "其他";
  return "正片";
}
export function classifyEpisodes(list) {
  // Split variety seasons also carry unnumbered standalone features.
  const split =
    new Set(list.filter((e) => !extra(e.title) && mark(e.title)?.part).map((e) => mark(e.title).n))
      .size >= 3;
  return new Map(
    list.map((e) => {
      const kind = category(e.title);
      return [e, split && kind === "正片" && !mark(e.title) ? "其他" : kind];
    }),
  );
}
export const extra = (t) => category(t) !== "正片";
export function suggest(title) {
  const t = title.normalize("NFKC").replace(/^(?:正在播放|在线观看|播放中)\s*[:：-]?\s*/, "");
  const book = t.match(/《([^》]+)》\s*(第[一二三四五六七八九十\d]+季)?/);
  const show = (
    book
      ? book[1] + (book[2] || "")
      : t.split(/第\s*\d+\s*[期集话回]|[|｜_]| - |高清|免费在线观看|EP\d+/i)[0]
  )
    .replace(/[\s·:：-]+$/g, "")
    .trim();
  if (/https?:|@|[\\/?#=]|^(首页|视频播放|播放页|在线播放|正在播放|播放器)$/.test(show)) return "";
  return show.length >= 2 && show.length <= 40 ? show : "";
}
export function pageInfo(doc, video) {
  const pick = (selector) => doc.querySelector(selector)?.textContent?.trim().slice(0, 100) || "";
  const active = pick(
    '[aria-current="true"],[aria-current="page"],.episode.active,.episodes .active,.playlist .active,[data-episode].active',
  );
  const heading = pick("h1");
  const title = doc.title || "";
  const label =
    [title, heading].find((t) => suggest(t) && (mark(t) || t.includes("《"))) ||
    (suggest(heading) ? heading : title);
  const n = /^\d{1,3}$/.test(active) ? "第" + active + "集" : active;
  const episode = [n, label, title, heading].find((t) => mark(t)) || "";
  const name = suggest(label);
  const timing = Number.isFinite(video?.duration) ? video.duration : 0;
  return {
    video: !!video,
    title,
    name,
    episode,
    duration: timing,
    confident: !!(video && name && (episode || label.includes("《"))),
  };
}
export function normalized(t) {
  return t
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .replace(
      /第([一二三四五六七八九十])季/g,
      (_, n) => "第" + "〇一二三四五六七八九十".indexOf(n) + "季",
    )
    .toLowerCase();
}
export function matchesPage(status, show, ep) {
  if (!status?.name || normalized(status.name) !== normalized(show.title)) return false;
  const a = mark(status.episode || ""),
    b = mark(ep.title);
  if (status.duration > 600 && ep.duration > 0 && ep.duration < status.duration * 0.25)
    return false;
  return (
    !!a && a.n === b?.n && a.part === b.part && category(status.episode) === category(ep.title)
  );
}
export function neighbor(list, id, inc = 1) {
  const mains = list.filter((e) => !extra(e.title)),
    at = mains.findIndex((e) => e.id === id);
  if (at < 0) return;
  const m = mark(mains[at].title);
  if (!m) return mains[at + inc];
  const forward = inc === 1,
    first = forward ? "上" : "下",
    end = forward ? "下" : "上";
  const same = m.part && m.part !== end;
  const candidates = mains.filter((e) => mark(e.title)?.n === (same ? m.n : m.n + inc));
  const parts = candidates.map((e) => mark(e.title).part);
  const part = same
    ? m.part === first && parts.includes("中")
      ? "中"
      : end
    : parts.includes(first)
      ? first
      : "";
  const matched = candidates.filter((e) => mark(e.title).part === part);
  if (matched.length === 1) return matched[0];
}
export const sources = {
  iqiyi: "爱奇艺",
  tencent: "腾讯视频",
  mango: "芒果 TV",
  bili: "哔哩哔哩",
  youku: "优酷",
  sohu: "搜狐视频",
  migu: "咪咕视频",
  ddp: "弹弹play",
};

export async function rpc(op, data = {}) {
  const r = await chrome.runtime.sendMessage({ ...data, op });
  if (r.error) throw Error(r.error);
  return r.value;
}
export function element(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content != null) e.textContent = content;
  return e;
}
export const defaults = {
  fold: 120,
  fuzzy: true,
  packs: [],
  block: [],
  force: [],
  density: 1,
  safe: true,
  theme: "auto",
  font: 22,
  opacity: 90,
  auto: true,
  discover: true,
};
export const preferences = async () => ({
  ...defaults,
  ...(await chrome.storage.local.get("prefs")).prefs,
});
