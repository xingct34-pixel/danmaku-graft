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
  ["少刷屏", /^(?:[\d\s]{3,}|[\p{Extended_Pictographic}\uFE0F\u200D\s]{2,})$/u],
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
    if (
      options.reject
        ? options.reject(text)
        : blocks.some((w) => text.includes(w)) || packs.some(([, rx]) => rx.test(text))
    )
      continue;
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
const datePattern = /((?:19|20)\d{2})[-./年]?(\d{1,2})[-./月]?(\d{1,2})日?(?!\d)/;
export function airDate(text) {
  const m = String(text || "")
    .normalize("NFKC")
    .match(datePattern);
  if (!m) return "";
  const iso = [m[1], m[2].padStart(2, "0"), m[3].padStart(2, "0")].join("-");
  const d = new Date(iso);
  return Number.isFinite(+d) && d.toISOString().startsWith(iso) ? iso : "";
}
const seasonPattern = /(?:第\s*([一二三四五六七八九十\d]+)\s*季|S(\d{1,2})(?![a-z\d]))/i;
function seasonName(t) {
  const m = t.match(seasonPattern);
  if (!m) return t;
  const number = m[1] || m[2];
  const digits = "〇一二三四五六七八九";
  const [a, b] = number.split("十");
  const n =
    Number(number) ||
    (b === undefined ? digits.indexOf(a) : (a ? digits.indexOf(a) : 1) * 10 + digits.indexOf(b));
  return m.index && n > 0
    ? t.slice(0, m.index).trimEnd() + " 第" + n + "季" + t.slice(m.index + m[0].length)
    : t;
}
export function queries(raw) {
  if (/^https?:|^BV|^ss\d+|^\d+$|^[\w-]+:[\w-]+$/i.test(raw)) return [raw];
  const title = seasonName(
    airDate(raw) || seasonPattern.test(raw) || mark(raw) ? suggest(raw) || raw : raw,
  );
  const base = title.replace(/\s*第\d+季$/, "");
  const variants = [title];
  if (base !== title) {
    const n = +title.match(/第(\d+)季$/)[1];
    if (n > 0 && n <= 10) variants.push(base + " 第" + "〇一二三四五六七八九十"[n] + "季");
    variants.push(base);
  } else if (/[\u4e00-\u9fff]\d{1,2}$/.test(base)) variants.push(base.replace(/\d+$/, ""));
  return [...new Set(variants)].filter(Boolean);
}
export function sameShow(a, b) {
  const key = (t) =>
    normalized(seasonName(t.normalize("NFKC").replace(/[《》]/g, ""))).replace(/第(\d+)季$/, "$1");
  return !!a && !!b && key(a) === key(b);
}
export async function searchShows(query, search) {
  const items = new Map();
  for (const term of queries(query)) {
    let found;
    try {
      found = await search(term);
    } catch (e) {
      if (items.size) break;
      throw e;
    }
    for (const item of found) items.set(item.id, item);
    if (found.some((x) => sameShow(suggest(query) || query, x.title))) break;
  }
  return [...items.values()];
}
export function suggest(title) {
  const t = title.normalize("NFKC").replace(/^(?:正在播放|在线观看|播放中)\s*[:：-]?\s*/, "");
  const book = t.match(/《([^》]+)》\s*(第[一二三四五六七八九十\d]+季)?/);
  const show = (
    book
      ? book[1] + (book[2] || "")
      : t
          .replace(datePattern, " | ")
          .split(/第\s*\d+\s*[期集话回]|[|｜_]| - |高清|免费在线观看|EP\d+/i)[0]
  )
    .replace(/[\s·:：-]+(?:花絮|加更|纯享|预告|特辑).*$/, "")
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
    [title, heading].find((t) => suggest(t) && (mark(t) || airDate(t) || t.includes("《"))) ||
    (suggest(heading) ? heading : title);
  const n = /^\d{1,3}$/.test(active) ? "第" + active + "集" : active;
  const episode = [n, label, title, heading].find((t) => mark(t)) || "";
  const name = suggest(label);
  const clues = [n, label, title, heading].filter(Boolean).join(" ");
  const date = airDate(clues);
  const timing = Number.isFinite(video?.duration) ? video.duration : 0;
  return {
    video: !!video,
    site: doc.location?.origin || "",
    title,
    name,
    episode,
    clues,
    date,
    duration: timing,
    confident: !!(video && name && (episode || date || label.includes("《"))),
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
// Ranking is for display only. Automatic playback still requires an explicit episode match.
export function recommendations(status, show, list) {
  if (!sameShow(status?.name, show.title)) return [];
  const clues = status.clues || status.episode || "";
  const when = status.date || airDate(clues);
  const wanted = mark(status.episode || clues);
  const kind = category(clues);
  const tokens = (t) =>
    new Set(
      Array.from(
        normalized(t)
          .replace(datePattern, "")
          .replace(/第\d+[季集期话]|花絮|加更|纯享|特辑|预告/g, "")
          .matchAll(/(?=([\p{L}\d]{2}))/gu),
        (m) => m[1],
      ),
    );
  const keys = tokens(normalized(clues).replaceAll(normalized(status.name), ""));
  const ranked = [];
  for (const ep of list) {
    const date = airDate(ep.date) || airDate(ep.title),
      m = mark(ep.title);
    if (wanted && m && (wanted.n !== m.n || (wanted.part && m.part && wanted.part !== m.part)))
      continue;
    if ((kind !== "正片" || wanted) && category(ep.title) !== kind) continue;
    const reasons = [];
    let score = 0,
      anchor = false;
    if (when && date) {
      if (when === date) {
        score += 30;
        anchor = true;
        reasons.push(date);
      } else if (!wanted) continue;
      else score -= 20;
    }
    if (wanted && m) {
      score += 20;
      anchor = true;
      if (wanted.part && m.part) score += 6;
      reasons.push("集数一致");
    }
    if (kind === category(ep.title)) {
      score += 15;
      if (kind !== "正片") reasons.push(kind);
    } else score -= 15;
    if (ep.duration > 0 && status.duration > 0) {
      const diff = Math.abs(ep.duration - status.duration);
      const tolerance = Math.max(25, ep.duration * 0.06);
      if (diff <= tolerance) {
        score += 25 - (12 * diff) / tolerance;
        reasons.push("时长差 " + Math.round(diff) + " 秒");
      } else if (diff > tolerance * 3) score -= 12;
    }
    const terms = tokens(ep.title);
    const common = [...keys].filter((x) => terms.has(x)).length;
    if (common >= 2) {
      score += Math.min(10, common * 3);
      reasons.push("标题相近");
    }
    if (anchor || (common >= 2 && score >= 25) || (score >= 35 && reasons.length >= 2))
      ranked.push({ ep, score, reasons, anchor });
  }
  ranked.sort((a, b) => b.score - a.score);
  if (!ranked.length) return [];
  const best = ranked[0];
  const unique =
    best.anchor && best.score >= 30 && (!ranked[1] || best.score - ranked[1].score >= 6);
  return ranked
    .filter((x) => x.score >= best.score - 10)
    .slice(0, 3)
    .map((x, i) => ({ ...x, selected: unique && !i }));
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
  portion: 100,
  spoilers: 1,
  area: "top",
  avoidMouse: false,
  pauseFade: false,
  shortcuts: { k: "k", d: "d", "[": "[", "]": "]", ",": ",", ".": ".", h: "h", c: "c" },
};
export const preferences = async () => ({
  ...defaults,
  ...(await chrome.storage.local.get("prefs")).prefs,
});
