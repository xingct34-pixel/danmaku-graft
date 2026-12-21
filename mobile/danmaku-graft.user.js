// ==UserScript==
// @name         弹幕嫁接
// @namespace    https://github.com/xingct34-pixel/danmaku-graft
// @version      4.0.1
// @description  在视频网页搜节目、选集并播放跨站历史弹幕
// @license      AGPL-3.0
// @homepageURL  https://github.com/xingct34-pixel/danmaku-graft
// @downloadURL  https://raw.githubusercontent.com/xingct34-pixel/danmaku-graft/main/mobile/danmaku-graft.user.js
// @updateURL    https://raw.githubusercontent.com/xingct34-pixel/danmaku-graft/main/mobile/danmaku-graft.user.js
// @match        https://*/*
// @noframes
// @run-at       document-idle
// @sandbox      DOM
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      mesh.if.iqiyi.com
// @connect      pcw-api.iqiyi.com
// @connect      cmts.iqiyi.com
// @connect      pbaccess.video.qq.com
// @connect      dm.video.qq.com
// @connect      api.bilibili.com
// @connect      mobileso.bz.mgtv.com
// @connect      pcweb.api.mgtv.com
// @connect      galaxy.bz.mgtv.com
// @connect      bullet-ws.hitv.com
// @connect      m.so.tv.sohu.com
// @connect      pl.hd.sohu.com
// @connect      api.danmu.tv.sohu.com
// ==/UserScript==
(() => {
  // mobile/bridge.js
  var listeners = /* @__PURE__ */ new Set();
  var local = {
    async get(keys) {
      return Object.fromEntries([keys].flat().map((k) => [k, GM_getValue("pref:" + k)]));
    },
    async set(values) {
      const changes = {};
      for (const [key, newValue] of Object.entries(values)) {
        GM_setValue("pref:" + key, newValue);
        changes[key] = { newValue };
      }
      for (const fn of listeners) fn(changes, "local");
    }
  };
  var handler;
  var chrome = {
    storage: { local, onChanged: { addListener: (fn) => listeners.add(fn) } },
    runtime: {
      id: "graft-mobile",
      getManifest: () => ({ version: "4.0.1" }),
      getURL: () => "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAK70lEQVR4AcSZWZDU1RXGT09kZwDZIZoQDVTlAZ6SFxOpSlXykKoYibtR2WQZNgPKjBIxmRgQHVA2MZYEQhRiSnhLpVIV9AV8SXwDsxlNFTsDMiPLALL0ze875989/+npkaEqjtQ595z7ne+c+91/T/d0DTV2jX+rGq7WP9dwpe25+itp5dLL7iueuJR+JX/80/TskvBfLr6YGuU/vZB+8diF9HP5ovPpGfnCtrR8QVt6esG59PT8c+ln+LJ5Z9OyurPpqboz6am5Z9KTeMOc06lh9ulUP/uTVD+rtW3prJb6a8izLi/w/JNX961quJKSpSZL1j+RaZhiisQEKa+GqaiaRxLmGHNkQA6QlyKlbJh4WcqZhaYnZramx2e07NOR1bzTBZqWpdsRj6Y0kfGaHAfSDcihnoBRIlXSzhPGDgWslJBDwqqC92qGEmHQMo6TgEFJAWXhjtrEJdNPpSXTW27XkXnvcAGELy0Wi3t0iOZogg5RQyVWrkdRVI5iQwFjz+rmC3vuoGG+LQkFo0WNIM7RAkWBCmi2USimtOexaSeXUihb+QJ68qCrXajYHIZpNsNyg6hhnFyJgdKAOV+NMMidylZ1cmWkKpTrHTA4qmeY60GYIhWssHrRw+2vRPkC5Sefb6bRD7omBkEm5+Aw5LEv5aWoC/pMZntOwSOL07XkMGjQHSSiH54Vru4RLvcLrOINqxuqBiWIqgJgZCGGlTKrz4vICoaBlfOcgOpY8Fn9LC20E3wlUuFg3xERUMYiT7bgoWZ/Y/sFqE4MHsfRhWkCMCETQ0Ubx5SIn8fKecYXMeY4W1sSZ0VewdMDDHGieSc8osydBYJ4Opt0Im41Kxsu1wfAcDismkAzgUPCvFDGxC8N8hgk6nRDJRGigHfGAGU4NVRohhpKc4GixizM8zzmyijMe7C5vqZg1lgCwJTSoMBO5lPZK/dTlCdlJG6+SAQU8qipTYO6wsQ3/nmEhEHXqhHMiLQKFjUvF1JjDQfxCyOaYMsQR1lGkeDY8GeP28hV+PPHbdQLzTZa3tRsY5pO2JjVJ2zsmpP2ZfmLH9tN+M0vfWw3rz1lX5Gva7Gv4uPWt9i4Da32NfyWjZ+Y/NaXT9utm07b1/Hxr5wx+bjGNl2NcxMxtCGFPCceIBWtfw1qc0TIDhBFoEXbYc80W6FXDBP0eXvvUUUbPfWiH6NXCCnkmXjJAMAc4xUQIsG41LL1JsrcDCRZTf+idj3qg2+7wvEh2pW5LkkIjJW6WQ24JwJQS+4ZPRHjpmrseY+z0YFIPVREoc9XLeSJL3OwvJiRCBRLTYimzlrVjv7pku2540y3XNyqQz4DRAUiJcdVRe5POTCh/AjFBF1CgFjSXM6jXHX98NX4Oa1arACvh1tuRYR0aR+aBLSL112yHyHdFRosTLhYHksDqHayMT/o3QnrCrgebmlG6WzX5Itk5bWWfoTUAQFz0f4qgPkALk1a1cbP72uT/zioWy5u1SHXAF2TFnjS43LYYyB6EwthhyGeDQnGHZRzY1BnfgFLWQdnV4pHnWvkuxAvCTtWqQVUcADpEVv/UMuInrXDW3qhhfM5tpp4iujLXoGuxJeeQNt7fazlzYGM6hmT+JZ3v+QCXbzugRjMMRefYbyJyWRylbMocrbVS2Jt7/Wxg0uG2cHFQ+0A3uVV6P/vkkH2n/nhH8yrNfm/62rtX3MHuv9zzgD7h3z2APv7rP7u7z/az/bLZ/a1kviyUIRID6OthOmhC/OPUSUC4GFkYgKSiV+B+Yyq+s/+tbd9uHCwXf00yqWnxyjmaKh6maoUUHUxx9zE0y5jcAR63RN6hUHIMCYIcF3xXYg0jBI8dWQBYnVMo/N+YHmtNb/ej1Z1qo2IiVMSqogGoGwm2eLlQ2z5C8PIAvMWSFgOA5XJQyirb/RVIpLycDpBEKJ+hhK0CYw1qwuWXzpaYx8tGGyXW3kW1ISVZqlbeR7jahpnA2oLtmnHSBv/jfhdolamU6aLhNV5iqjtmAM4Hx6nqsdpSih58IV6OboQAIxhWs2Orh9gh1bWZj2BiafhNMKTdDIAjA3nQJvy4EBrenUE+3YDFtF7YJHLQGVynaLIIExFEH6R+YGaA0rdB2iJ3EexZRcWOfyP+Fk//8ENDGEWvUp8FjwQeKzkeYw2W7t1hH3/h/2VdnRmYIxRk3o5W6kc1A0CWxXZkmF8CjEnKxCyogJVLxHDEBVJu6iM53AcCAKPFYzVc8Vvfaevvbx9pPXuU2BqZ9PZTBCVHs8iR6obhBgZNbbO41MIgIpEgYhLEEA/LMyxhhW1tuY3Q2zNliH24pYb7aWt4Wt/O9TWbhtq67YNs/W/kw+3Da8Pt41vyEcgWj7SptUN6qw6h7z21hjb/NZY27xzrK3YMEqHc25Oh7iIAUEfmyyP9wDUzChCcYuLQbX7Z/SzEaP4pa1ND/josTfYzIU3cgksE4owSVQQ6Lk2/Ai5WgfiVaDOjj6k6hLJvnlbfFIA9Jh9+7sD0Mf5OhExGHs2JCgmp0aSvQKIpoBuLAogkNSAf0GGPmSEnnKOlvyDzt4DlN2CLOV+nwyj57ps+h3v2wPf29ctF7fL4YjA/KG6Joh58RT0i0woF2UncjsRvIQpvQ6/eKHYbfZncaWHRypxKCEEQA7qD9e4gCcBVBPvN+62nCC+8eeJds/UUd1ycaOr84oqVGPSWCHetYLx0QINggPMANOqbXSyu17r1avQLfG6pLhdzkeX9KAQLTIyMF4CmYB4BaTWcbEpKejJl7C/vZt9vezypP9/Ye875yRLalwo0n2vpZQr8imkAEeq0aEg8aRwuQK2Y/M5O3H8qqAe8WNHLttr6051IV5aJQPdaKspWjrvgtlUivc9XNVXNLTaokdO2sKH5Sf4+/wJm/8Q/pNm46/E+HGre+C4zZXff8zm3HfMZt931Gbfe9Rm3XvEZt1zxB69+4jNvPuwzbzrsM2465DN+PEhmz7lkE2bctCm3XnQpt55wB750QFrqDvSLfHoOs/HqDXClsUTN90wbkdaBYtaiiJ1TzzmMVgMkoHK5Doli/5wsjxgOthrUBaAO2Neh4B4Dk6NNWu3Dl3NHlwrBzIZU7ELDA5VijKyOMQH0oj5wSzUmSmTO0AvBEwJiBec1455yZeOmLicpRO9YLbzLxNW8ykkbtoP3j5Io+FXw7yXBaPMQHguXjvl9LoFgZnMd4AIBkWJECJWgbEVmNWZn80VoN7cWa7ZL8A3yUkqeDNMxXAGqCuHMb0sqsThjDIG1RIFtRHYksnYEGhnJg1s6YmcBJ6XfBHP9TiPHWRWaFpFSbZr9/hJlPnjrla8WKiZTAkSq/MYnosaSCXqOo5aYKDKcxhbQBmZLBOgZrYKFJnPudpUYu1zqYRBI4HvteINaGWD+StAtI3bhu61onX6/zLOzjVzboVQr1dgNIBwoAwCgcYQzLacO4+ii6JACsQqY88QWSVWv+udW/ZKs7x8AW02bB+xpmBpcvRqis4iUqzEHGVxWYoQCGrIDlXqVSWI8OCLeBJNC1x2YXAiUVfURG/HjCe/6+0Ja5BTtg4XELpx+8i9m3aM5B5pvw4R5sN8iYGMVNJ+ILV2zEu+dMCQSoNWAhU3XzphjONYrqFElGT7d+2eUMg/eQhunS7gKMsrvx896ddvji5YMTVwkfNAfjDzQpwnSjkoitTZl/JShId5QZFZWc4ujL5INEmas1bOTA07d48v7Ho73rDCK/1/AAAA//9Ybw1JAAAABklEQVQDAFfPdIDcoLLaAAAAAElFTkSuQmCC",
      onMessage: { addListener: (fn) => {
        handler = fn;
      } },
      sendMessage: (msg) => new Promise((resolve) => handler(msg, { id: "graft-mobile" }, resolve))
    }
  };
  function store(name) {
    const prefix = name + ":";
    const get2 = (k) => GM_getValue(prefix + k);
    return {
      get: get2,
      put: (value, k) => GM_setValue(prefix + k, value),
      delete: (k) => GM_deleteValue(prefix + k),
      getAll: () => GM_listValues().filter((k) => k.startsWith(prefix)).map((k) => GM_getValue(k)).filter(Boolean)
    };
  }
  async function query(name, key) {
    const table = store(name);
    return key === void 0 ? table.getAll() : table.get(key);
  }
  async function writeArchive(change) {
    const meta = store("info"), data = store("lines");
    const reads = [], writes = [];
    const read = (result2) => {
      const request2 = { result: result2 };
      reads.push(request2);
      return request2;
    };
    let result;
    change({
      get: (k) => read(meta.get(k)),
      getAll: () => read(meta.getAll()),
      put: (value, k) => writes.push(() => meta.put(value, k)),
      delete: (k) => writes.push(() => meta.delete(k))
    }, data, (value) => {
      result = value;
    });
    for (const request2 of reads) request2.onsuccess();
    for (const write of writes) write();
    return result;
  }
  function mobileFetch(u, options, origins) {
    const { signal, method = "GET", body, headers = {} } = options;
    const url = u.href;
    if (u.protocol !== "https:" || !"mesh.if.iqiyi.com,pcw-api.iqiyi.com,cmts.iqiyi.com,pbaccess.video.qq.com,dm.video.qq.com,api.bilibili.com,mobileso.bz.mgtv.com,pcweb.api.mgtv.com,galaxy.bz.mgtv.com,bullet-ws.hitv.com,m.so.tv.sohu.com,pl.hd.sohu.com,api.danmu.tv.sohu.com".split(",").includes(u.host))
      throw Error("未授权的弹幕来源");
    const origin = origins.find(([path]) => path === u.origin + u.pathname)?.[1];
    if (method === "POST") {
      if (!origin) throw Error("不支持该请求");
      headers.Origin = origin;
      headers.Referer = origin + "/";
    }
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      const abort = () => {
        reject(signal.reason);
        job.abort();
      };
      const finish = (fn) => (value) => {
        signal.removeEventListener("abort", abort);
        fn(value);
      };
      const failed = finish(() => reject(Error(u.hostname + " 请求失败，请检查篡改猴授权或换源")));
      const job = GM_xmlhttpRequest({
        url,
        method,
        headers,
        data: body,
        anonymous: true,
        redirect: "error",
        responseType: "arraybuffer",
        timeout: 15e3,
        onabort: failed,
        ontimeout: failed,
        onerror: failed,
        onload: finish((r) => {
          if (r.status !== 200 || !r.response || r.finalUrl && new URL(r.finalUrl).origin !== u.origin)
            return reject(Error(u.hostname + " 返回 " + r.status));
          resolve(new Response(r.response));
        })
      });
      signal.addEventListener("abort", abort, { once: true });
    });
  }

  // core.js
  function row(second, text2, color = 16777215, mode = 1) {
    if (!Number.isFinite(+second) || +second < 0 || typeof text2 !== "string" || !text2.trim())
      return null;
    return [+second, text2.trim().slice(0, 400), Number(color) & 16777215, Number(mode) || 1];
  }
  function decodeFile(raw) {
    const data = raw.trimStart();
    let lines = [];
    if (data.startsWith("<")) {
      for (const [, p, value] of data.matchAll(
        /<d\b[^>]*?\bp=["']([^"']+)["'][^>]*>([\s\S]*?)<\/d>/gi
      )) {
        const [s, m, , c] = p.split(",");
        const t = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(
          /&(lt|gt|quot|apos|amp|#\d+);/g,
          (_, k) => k[0] === "#" ? String.fromCodePoint(+k.slice(1)) : { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[k]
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
          item.mode ?? m
        );
      });
    }
    return ordered(lines);
  }
  var ordered = (rows) => rows.filter(Boolean).sort((a, b) => a[0] - b[0]);
  var clock = (s) => Math.floor(s / 60).toString().padStart(2, "0") + ":" + Math.floor(s % 60).toString().padStart(2, "0");
  var safeId = (...keys) => JSON.stringify(keys);
  function indexAt(rows, t) {
    let a = 0, b = rows.length;
    while (a < b) {
      const mid = a + b >> 1;
      if (rows[mid][0] < t) a = mid + 1;
      else b = mid;
    }
    return a;
  }
  var filters = [
    ["防剧透", /剧透|大结局|凶手是|真凶|最后死|下一集会/],
    ["少引战", /拉踩|黑粉|控评|粉丝滚|脑残粉|饭圈|糊咖/],
    ["去打卡", /打卡|签到|到此一游|第一[!！]*$|有人吗|集合啦/],
    ["少刷屏", /^(?:[\d\s]{3,}|[\p{Extended_Pictographic}\uFE0F\u200D\s]{2,})$/u]
  ];
  function signature(t) {
    return t.normalize("NFKC").toLowerCase().replace(/[\s。!！~…,.?，？]+$/gu, "").replace(/(.)\1{2,}/gu, "$1$1") || t;
  }
  function summarize(rows, options) {
    const leaders = /* @__PURE__ */ new Map(), visible = [];
    const blocks = options.block || [], packs = filters.filter((_, i) => options.packs?.includes(i));
    for (const [time, text2, color, mode] of rows) {
      if (options.reject ? options.reject(text2) : blocks.some((w) => text2.includes(w)) || packs.some(([, rx]) => rx.test(text2)))
        continue;
      const key = options.fuzzy ? signature(text2) : text2;
      const span = options.fold || (options.force?.includes(text2) ? 120 : 0);
      const group = leaders.get(key);
      if (span && group && time - group[0] <= span) {
        group[4]++;
        continue;
      }
      const line2 = [time, text2, color, mode, 1];
      if (span) leaders.set(key, line2);
      visible.push(line2);
    }
    return visible;
  }
  function mix(one, two, joinAt) {
    if (Number.isFinite(joinAt))
      return ordered([...one, ...two.map(([s, ...rest]) => [s + joinAt, ...rest])]);
    const key = (r) => Math.floor(r[0]) + "/" + r[1];
    const existing = new Set(one.map(key));
    return ordered([...one, ...two.filter((r) => !existing.has(key(r)))]);
  }
  function peaks(rows, duration) {
    const buckets = Array.from({ length: 72 }, () => ({ n: 0, total: 0, words: /* @__PURE__ */ new Map() }));
    if (!Number.isFinite(duration) || duration <= 0) return { bins: [], pins: [] };
    for (const [s, t] of rows) {
      if (s >= duration) break;
      const b = buckets[Math.min(71, Math.floor(s / duration * 72))], k = signature(t);
      b.n++;
      b.total += s;
      b.words.set(k, (b.words.get(k) || 0) + 1);
    }
    const pins = [];
    for (const b of [...buckets].sort((a, b2) => b2.n - a.n)) {
      if (b.n < 3 || pins.length === 3) break;
      const at = b.total / b.n;
      if (pins.some((p) => Math.abs(p.at - at) < duration / 8)) continue;
      const [word, count2] = [...b.words.entries()].sort((a, b2) => b2[1] - a[1])[0];
      pins.push({ at, tip: clock(at) + " · " + word.slice(0, 20) + " ×" + count2 });
    }
    return { bins: buckets.map((b) => b.n), pins };
  }
  function mark(title) {
    const hit = title.normalize("NFKC").match(/(?:第\s*0*(\d+)\s*[期集话回]|(?:EP|Episode)\s*0*(\d+))\s*\(?([上中下])?/i);
    return hit ? { n: Number(hit[1] || hit[2]), part: hit[3] || "" } : null;
  }
  function category(t) {
    if (/加更|plus版|会员版/i.test(t)) return "加更";
    if (/花絮|幕后|探班|彩蛋/.test(t)) return "花絮";
    if (/纯享|直拍/.test(t)) return "纯享";
    if (/预告|先导|预热|抢先|倒计时/.test(t)) return "预告";
    if (/提案会|精编|精彩集锦|番外|特辑|衍生|营业中|片段|剪辑/.test(t)) return "其他";
    return "正片";
  }
  function classifyEpisodes(list) {
    const split = new Set(list.filter((e) => !extra(e.title) && mark(e.title)?.part).map((e) => mark(e.title).n)).size >= 3;
    return new Map(
      list.map((e) => {
        const kind = category(e.title);
        return [e, split && kind === "正片" && !mark(e.title) ? "其他" : kind];
      })
    );
  }
  var extra = (t) => category(t) !== "正片";
  var datePattern = /((?:19|20)\d{2})[-./年]?(\d{1,2})[-./月]?(\d{1,2})日?(?!\d)/;
  function airDate(text2) {
    const m = String(text2 || "").normalize("NFKC").match(datePattern);
    if (!m) return "";
    const iso = [m[1], m[2].padStart(2, "0"), m[3].padStart(2, "0")].join("-");
    const d = new Date(iso);
    return Number.isFinite(+d) && d.toISOString().startsWith(iso) ? iso : "";
  }
  var seasonPattern = /(?:第\s*([一二三四五六七八九十\d]+)\s*季|S(\d{1,2})(?![a-z\d]))/i;
  function seasonName(t) {
    const m = t.match(seasonPattern);
    if (!m) return t;
    const number = m[1] || m[2];
    const digits = "〇一二三四五六七八九";
    const [a, b] = number.split("十");
    const n = Number(number) || (b === void 0 ? digits.indexOf(a) : (a ? digits.indexOf(a) : 1) * 10 + digits.indexOf(b));
    return m.index && n > 0 ? t.slice(0, m.index).trimEnd() + " 第" + n + "季" + t.slice(m.index + m[0].length) : t;
  }
  function queries(raw) {
    if (/^https?:|^BV|^ss\d+|^\d+$|^[\w-]+:[\w-]+$/i.test(raw)) return [raw];
    const title = seasonName(
      airDate(raw) || seasonPattern.test(raw) || mark(raw) ? suggest(raw) || raw : raw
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
  function sameShow(a, b) {
    const key = (t) => normalized(seasonName(t.normalize("NFKC").replace(/[《》]/g, ""))).replace(/第(\d+)季$/, "$1");
    return !!a && !!b && key(a) === key(b);
  }
  async function searchShows(query2, search) {
    const items = /* @__PURE__ */ new Map();
    for (const term of queries(query2)) {
      let found;
      try {
        found = await search(term);
      } catch (e) {
        if (items.size) break;
        throw e;
      }
      for (const item of found) items.set(item.id, item);
      if (found.some((x) => sameShow(suggest(query2) || query2, x.title))) break;
    }
    return [...items.values()];
  }
  function suggest(title) {
    const t = title.normalize("NFKC").replace(/^(?:正在播放|在线观看|播放中)\s*[:：-]?\s*/, "");
    const book = t.match(/《([^》]+)》\s*(第[一二三四五六七八九十\d]+季)?/);
    const show = (book ? book[1] + (book[2] || "") : t.replace(datePattern, " | ").split(/第\s*\d+\s*[期集话回]|[|｜_]| - |高清|免费在线观看|EP\d+/i)[0]).replace(/[\s·:：-]+(?:花絮|加更|纯享|预告|特辑).*$/, "").replace(/[\s·:：-]+$/g, "").trim();
    if (/https?:|@|[\\/?#=]|^(首页|视频播放|播放页|在线播放|正在播放|播放器)$/.test(show)) return "";
    return show.length >= 2 && show.length <= 40 ? show : "";
  }
  function pageInfo(doc, video) {
    const pick = (selector) => doc.querySelector(selector)?.textContent?.trim().slice(0, 100) || "";
    const active = pick(
      '[aria-current="true"],[aria-current="page"],.episode.active,.episodes .active,.playlist .active,[data-episode].active'
    );
    const heading = pick("h1");
    const title = doc.title || "";
    const label = [title, heading].find((t) => suggest(t) && (mark(t) || airDate(t) || t.includes("《"))) || (suggest(heading) ? heading : title);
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
      confident: !!(video && name && (episode || date || label.includes("《")))
    };
  }
  function normalized(t) {
    return t.normalize("NFKC").replace(/\s+/g, "").replace(
      /第([一二三四五六七八九十])季/g,
      (_, n) => "第" + "〇一二三四五六七八九十".indexOf(n) + "季"
    ).toLowerCase();
  }
  function matchesPage(status, show, ep) {
    if (!status?.name || normalized(status.name) !== normalized(show.title)) return false;
    const a = mark(status.episode || ""), b = mark(ep.title);
    if (status.duration > 600 && ep.duration > 0 && ep.duration < status.duration * 0.25)
      return false;
    return !!a && a.n === b?.n && a.part === b.part && category(status.episode) === category(ep.title);
  }
  function recommendations(status, show, list) {
    if (!sameShow(status?.name, show.title)) return [];
    const clues = status.clues || status.episode || "";
    const when = status.date || airDate(clues);
    const wanted = mark(status.episode || clues);
    const kind = category(clues);
    const tokens = (t) => new Set(
      Array.from(
        normalized(t).replace(datePattern, "").replace(/第\d+[季集期话]|花絮|加更|纯享|特辑|预告/g, "").matchAll(/(?=([\p{L}\d]{2}))/gu),
        (m) => m[1]
      )
    );
    const keys = tokens(normalized(clues).replaceAll(normalized(status.name), ""));
    const ranked = [];
    for (const ep of list) {
      const date = airDate(ep.date) || airDate(ep.title), m = mark(ep.title);
      if (wanted && m && (wanted.n !== m.n || wanted.part && m.part && wanted.part !== m.part))
        continue;
      if ((kind !== "正片" || wanted) && category(ep.title) !== kind) continue;
      const reasons = [];
      let score = 0, anchor = false;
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
          score += 25 - 12 * diff / tolerance;
          reasons.push("时长差 " + Math.round(diff) + " 秒");
        } else if (diff > tolerance * 3) score -= 12;
      }
      const terms = tokens(ep.title);
      const common = [...keys].filter((x) => terms.has(x)).length;
      if (common >= 2) {
        score += Math.min(10, common * 3);
        reasons.push("标题相近");
      }
      if (anchor || common >= 2 && score >= 25 || score >= 35 && reasons.length >= 2)
        ranked.push({ ep, score, reasons, anchor });
    }
    ranked.sort((a, b) => b.score - a.score);
    if (!ranked.length) return [];
    const best = ranked[0];
    const unique2 = best.anchor && best.score >= 30 && (!ranked[1] || best.score - ranked[1].score >= 6);
    return ranked.filter((x) => x.score >= best.score - 10).slice(0, 3).map((x, i) => ({ ...x, selected: unique2 && !i }));
  }
  function neighbor(list, id, inc = 1) {
    const mains = list.filter((e) => !extra(e.title)), at = mains.findIndex((e) => e.id === id);
    if (at < 0) return;
    const m = mark(mains[at].title);
    if (!m) return mains[at + inc];
    const forward = inc === 1, first = forward ? "上" : "下", end = forward ? "下" : "上";
    const same = m.part && m.part !== end;
    const candidates = mains.filter((e) => mark(e.title)?.n === (same ? m.n : m.n + inc));
    const parts = candidates.map((e) => mark(e.title).part);
    const part = same ? m.part === first && parts.includes("中") ? "中" : end : parts.includes(first) ? first : "";
    const matched = candidates.filter((e) => mark(e.title).part === part);
    if (matched.length === 1) return matched[0];
  }
  var sources = {
    iqiyi: "爱奇艺",
    tencent: "腾讯视频",
    mango: "芒果 TV",
    bili: "哔哩哔哩",
    sohu: "搜狐视频"
  };
  async function rpc(op, data = {}) {
    const r = await chrome.runtime.sendMessage({ ...data, op });
    if (r.error) throw Error(r.error);
    return r.value;
  }
  function element(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content != null) e.textContent = content;
    return e;
  }
  var defaults = {
    fold: 120,
    fuzzy: true,
    packs: [],
    block: [],
    force: [],
    density: 1,
    safe: true,
    theme: "auto",
    font: 17,
    opacity: 90,
    auto: true,
    discover: true,
    portion: 100,
    spoilers: 1,
    area: "top",
    avoidMouse: false,
    pauseFade: false,
    shortcuts: { k: "k", d: "d", "[": "[", "]": "]", ",": ",", ".": ".", h: "h", c: "c" }
  };
  var preferences = async () => ({
    ...defaults,
    ...(await chrome.storage.local.get("prefs")).prefs
  });

  // transfer.js
  var tasks = /* @__PURE__ */ new Map();
  var scratch = /* @__PURE__ */ new Map();
  var maxAge = 30 * 60 * 1e3;
  var maxFailures = 3;
  async function checkpointStore() {
    return null;
  }
  async function checkpoint(key, value) {
    const now = Date.now();
    const write = value !== void 0;
    if (write) scratch.delete(key);
    for (const [k, v] of scratch) if (v.updated < now - maxAge) scratch.delete(k);
    try {
      const db = await checkpointStore();
      if (db) {
        return await new Promise((resolve, reject) => {
          const tx2 = db.transaction("parts", "readwrite");
          const store2 = tx2.objectStore("parts");
          const req = write ? value ? store2.put(value, key) : store2.delete(key) : store2.get(key);
          if (value || !write) {
            let count2 = 0;
            const sweep2 = store2.index("updated").openKeyCursor(null, "prev");
            sweep2.onsuccess = () => {
              const item = sweep2.result;
              if (!item) return;
              if (++count2 > maxFailures || item.key < now - maxAge) store2.delete(item.primaryKey);
              item.continue();
            };
          }
          tx2.oncomplete = () => resolve(!write && req.result?.updated >= now - maxAge ? req.result : null);
          tx2.onabort = () => reject(tx2.error);
        });
      }
    } catch {
    }
    if (value) {
      scratch.set(key, value);
      if (scratch.size > maxFailures) scratch.delete(scratch.keys().next().value);
    }
    return scratch.get(key);
  }
  function prune() {
    for (const [key, t] of tasks) {
      if (t.finished && (Date.now() - t.finished > 3 * 60 * 1e3 || tasks.size > 24))
        tasks.delete(key);
    }
  }
  function progress(key) {
    prune();
    if (key !== void 0) return tasks.has(key) ? { ...tasks.get(key).state } : null;
    return Array.from(tasks.values(), (x) => ({ ...x.state }));
  }
  function cancel(key) {
    const task = tasks.get(key);
    if (!task || task.state.state !== "loading") return false;
    task.controller.abort(new Error("已取消下载"));
    task.state.state = "cancelled";
    return true;
  }
  function quality(lines, duration) {
    const seconds = Number.isFinite(+duration) && +duration > 0 ? +duration : 0;
    const occupied = /* @__PURE__ */ new Set(), last2 = /* @__PURE__ */ new Map();
    let repeats = 0;
    for (const [at, message] of lines) {
      if (at >= 0 && at < seconds) occupied.add(Math.floor(at / 60));
      if (at - (last2.get(message) ?? -Infinity) <= 10) repeats++;
      last2.set(message, at);
    }
    return {
      coverage: seconds ? Math.round(occupied.size * 100 / Math.ceil(seconds / 60)) : null,
      repeat: lines.length ? Math.round(repeats * 100 / lines.length) : 0,
      duration: seconds
    };
  }
  function download(info, api, save2) {
    prune();
    const { key, source, show, ep } = info;
    const active = tasks.get(key);
    if (active && ["loading", "saving"].includes(active.state.state)) return active.promise;
    const state = { key, source, show, ep, state: "loading", done: 0, total: 0, count: 0, error: "" };
    const task = { state, controller: new AbortController() };
    tasks.set(key, task);
    const signal = task.controller.signal;
    task.promise = (async () => {
      try {
        const lines = await api.read(show, ep, { key, state, signal });
        signal.throwIfAborted();
        if (!lines?.length) throw Error("没有可用弹幕，请尝试其他来源");
        state.count = lines.length;
        if (!state.total) state.done = state.total = 1;
        state.state = "saving";
        await save2({ ...info, quality: quality(lines, ep.duration) }, lines);
        state.state = "done";
        return key;
      } catch (error) {
        state.state = signal.aborted ? "cancelled" : "failed";
        state.error = signal.aborted ? "已取消下载" : error.message || "下载失败，请重试";
        throw Error(state.error);
      } finally {
        task.finished = Date.now();
      }
    })();
    return task.promise;
  }
  async function segments(duration, interval, read, task = {}, version = "") {
    const size2 = Math.ceil(duration / interval);
    if (!(size2 > 0 && size2 <= 600)) throw Error("片长未知或超出可获取范围");
    const { key, signal, state = {} } = task;
    const token = JSON.stringify([duration, interval, version]);
    const prior = key ? await checkpoint(key) : null;
    signal?.throwIfAborted();
    const reuse = prior?.token === token && Array.isArray(prior?.rows);
    const rows = reuse ? prior.rows : [];
    const pending = [];
    state.total = size2;
    state.done = 0;
    state.count = 0;
    for (let n = 0; n < size2; n++) {
      if (!Array.isArray(rows[n])) pending.push(n);
      else {
        state.done++;
        state.count += rows[n].length;
      }
    }
    let next = 0;
    const failed = [];
    async function consume() {
      while (next < pending.length && failed.length < 5) {
        const n = pending[next++];
        for (let pass = 0; pass < 2; pass++) {
          signal?.throwIfAborted();
          try {
            const lines = await read(n * interval, n);
            signal?.throwIfAborted();
            if (!Array.isArray(lines)) throw Error("弹幕格式异常");
            rows[n] = lines.filter(Boolean);
            state.count += rows[n].length;
            state.done++;
            break;
          } catch (e) {
            signal?.throwIfAborted();
            if (pass) failed.push([n + 1, e.message]);
            else await new Promise((resolve) => setTimeout(resolve, 350));
          }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(pending.length, 5) }, consume));
    signal?.throwIfAborted();
    if (failed.length) {
      if (key && state.done > 0) await checkpoint(key, { token, rows, updated: Date.now() });
      const retry = key && state.done > 0 ? "，重试会补齐缺段" : "";
      throw Error("分段 " + failed[0][0] + " 获取失败" + retry + "。" + failed[0][1]);
    }
    if (key && prior) await checkpoint(key, null);
    return ordered(rows.flat());
  }

  // sources.js
  var text = (s) => String(s || "").replace(/<[^>]+>|<<<|>>>/g, "").replace(/&amp;/g, "&").trim();
  var secs = (s) => String(s || 0).split(":").reduce((x, y) => x * 60 + (+y || 0), 0);
  var entry = (id, title, duration = 0) => ({
    id: String(id || ""),
    title: text(title),
    duration: secs(duration)
  });
  var unique = (a) => [...new Map(a.filter((x) => x.id && x.title).map((x) => [x.id, x])).values()];
  var postOrigins = [
    [
      "https://pbaccess.video.qq.com/trpc.videosearch.mobile_search.MultiTerminalSearch/MbSearch",
      "https://v.qq.com"
    ],
    [
      "https://pbaccess.video.qq.com/trpc.universal_backend_service.page_server_rpc.PageServer/GetPageData",
      "https://v.qq.com"
    ]
  ];
  async function request(url, params, body, signal) {
    const u = new URL(url);
    for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
    const r = await mobileFetch(u, {
      credentials: "omit",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15e3)]) : AbortSignal.timeout(15e3),
      ...body ? {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...u.hostname === "jadeite.migu.cn" ? { appid: "miguvideo" } : {}
        },
        body: JSON.stringify(body)
      } : {}
    }, postOrigins);
    if (!r.ok) throw Error(u.hostname + " 返回 " + r.status);
    return r;
  }
  var get = async (...args) => (await request(...args)).json();
  function chronological(a) {
    const order = (e) => {
      const m = mark(e.title);
      return m ? m.n * 4 + " 上中下".indexOf(m.part) : 1e6;
    };
    return unique(a).sort((x, y) => order(x) - order(y));
  }
  async function albums(q) {
    const r = await get("https://mesh.if.iqiyi.com/portal/lw/search/homePageV3", {
      key: q,
      current_page: 1,
      mode: 1,
      source: "input",
      pcv: "13.074.22699",
      version: "13.074.22699",
      pageNum: 1,
      pageSize: 25,
      scale: 200,
      userVip: 0,
      vipType: -1,
      osShortName: "win10"
    });
    return r.data.templates.flatMap(
      (t) => t.intentAlbumInfos || ([101, 102, 103].includes(+t.template) ? [t.albumInfo] : [])
    ).filter((a) => a?.qipuId);
  }
  var iqiyi = {
    async search(q) {
      return unique((await albums(q)).map((a) => entry(a.qipuId, a.title)));
    },
    async list(show) {
      const results = await albums(show.title);
      const a = results.filter((x) => String(x.qipuId) === show.id).sort((x, y) => (y.videos?.length || 0) - (x.videos?.length || 0))[0];
      return chronological(
        (a?.videos || []).map(
          (v) => entry(v.qipuId, v.title || v.subtitle, v.duration > 86400 ? v.duration / 1e3 : v.duration)
        )
      );
    },
    async read(show, ep, task = {}) {
      const id = ep.id;
      const { data } = await get(
        "https://pcw-api.iqiyi.com/video/video/baseinfo/" + id,
        null,
        null,
        task.signal
      );
      if (String(data.albumId) !== show.id) throw Error("专辑编号不匹配");
      ep.duration = Number(data.durationSec) || secs(data.duration);
      return segments(
        ep.duration,
        300,
        async (_, i) => {
          const path = [id.slice(-4, -2), id.slice(-2), id + "_300_" + (i + 1) + ".z"].join("/");
          const res = await request(
            "https://cmts.iqiyi.com/bullet/" + path,
            {
              business: "danmu",
              is_iqiyi: true,
              is_video_page: true,
              tvid: id,
              albumid: show.id,
              categoryid: data.channelId,
              qypid: "010102101000000000"
            },
            null,
            task.signal
          );
          const xml = await new Response(
            res.body.pipeThrough(new DecompressionStream("deflate"))
          ).text();
          if (!xml.includes("<danmu>")) throw Error("数据格式异常");
          return Array.from(xml.matchAll(/<bulletInfo>([\s\S]*?)<\/bulletInfo>/g), ([, s]) => {
            const value = (k) => s.split("<" + k + ">")[1]?.split("</" + k + ">")[0];
            return row(
              value("showTime"),
              text(value("content")),
              parseInt(value("color") || "ffffff", 16)
            );
          });
        },
        task
      );
    }
  };
  var bili = {
    async search(q) {
      const bv = q.match(/BV[a-zA-Z0-9]{10}/)?.[0];
      if (bv) {
        const { data } = await get("https://api.bilibili.com/x/web-interface/view", { bvid: bv });
        return [entry(bv, data.title)];
      }
      if (/^ss\d+$/.test(q)) return [entry(q.slice(2), q)];
      const r = await get("https://api.bilibili.com/x/web-interface/search/all/v2", { keyword: q });
      if (r.code) throw Error("哔哩哔哩暂不可用 " + r.code);
      return unique(
        r.data.result.flatMap((g) => g.data || []).filter((x) => x.season_id || x.bvid).map((x) => entry(x.season_id || x.bvid, x.title))
      ).sort((a, b) => Number(b.title === q) - Number(a.title === q));
    },
    async list(s) {
      if (s.id.startsWith("BV")) {
        const r2 = await get("https://api.bilibili.com/x/web-interface/view", { bvid: s.id });
        return r2.data.pages.map((v) => entry(v.cid, v.part, v.duration));
      }
      const r = await get("https://api.bilibili.com/pgc/view/web/season", { season_id: s.id });
      return chronological(
        r.result.episodes.map(
          (v) => entry(v.cid, [v.title, v.long_title].join(" "), v.duration / 1e3)
        )
      );
    },
    async read(s, e, task = {}) {
      return decodeFile(
        await (await request("https://api.bilibili.com/x/v1/dm/list.so", { oid: e.id }, null, task.signal)).text()
      );
    }
  };
  var mango = {
    async search(q) {
      const did = crypto.randomUUID().replaceAll("-", "");
      const r = await get("https://mobileso.bz.mgtv.com/aphone/search/rebirth/v2", {
        q,
        _support: "10100001",
        device: "iPhone",
        osVersion: 16,
        appVersion: "9.3.3",
        did,
        mac: did,
        seqId: did,
        ticket: "",
        userId: 0,
        osType: "android",
        type: 10,
        abroad: 0
      });
      return unique(
        r.data.contents.flatMap((x) => Array.isArray(x.data) ? x.data : []).map((x) => entry(x.clipId, x.title))
      );
    },
    async list(s) {
      const page = async (month) => (await get("https://pcweb.api.mgtv.com/variety/showlist", {
        collection_id: s.id,
        allowedRC: 1,
        month,
        page: 1,
        _support: "10000000"
      })).data;
      const first = await page("");
      const months = await Promise.all((first.tab_m || []).slice(0, 24).map((x) => page(x.m)));
      return chronological(
        [first, ...months].flatMap((x) => x.list || []).map((x) => entry(x.video_id, x.t1 + " " + x.t2, x.time))
      );
    },
    async read(s, e, task = {}) {
      const r = await get(
        "https://galaxy.bz.mgtv.com/getctlbarrage",
        {
          vid: e.id,
          cid: s.id,
          platform: 0,
          version: "8.1.39",
          uuid: crypto.randomUUID(),
          abroad: 0,
          os: "10.15.7",
          mac: "",
          ticket: "",
          pid: ""
        },
        null,
        task.signal
      );
      const path = r.data.cdn_version;
      if (!/^bullet\/[\w/.-]+$/.test(path)) throw Error("没有公开弹幕");
      return segments(
        e.duration,
        60,
        async (t) => {
          const x = await get(
            "https://bullet-ws.hitv.com/" + path + "/" + t / 60 + ".json",
            null,
            null,
            task.signal
          );
          if (x.status !== 0) throw Error("平台拒绝");
          return (x.data.items || []).map((c) => row(c.time / 1e3, c.content));
        },
        task,
        path
      );
    }
  };
  var sohu = {
    async search(q) {
      const aid = q.match(/^(?:aid:)?(\d+)$/i) || q.match(/[?&](?:aid|playlistid)=(\d+)/i);
      if (aid) return [entry(aid[1], "搜狐专辑 " + aid[1])];
      const r = await get("https://m.so.tv.sohu.com/search/pc/keyword", {
        key: q,
        type: 1,
        page: 1,
        page_size: 20,
        tabsChosen: 0,
        poster: 4,
        tuple: 6,
        extSource: 1,
        show_star_detail: 3,
        pay: 1,
        hl: 3,
        plat: -1,
        ssl: 0
      });
      if (!r.data?.items?.length) throw Error("搜狐暂未返回节目，可输入专辑 ID 或切换来源");
      return unique(
        r.data.items.map(
          (a) => entry(a.aid, a.album_name?.replaceAll("<<<", "").replaceAll(">>>", ""))
        )
      );
    },
    async list(s) {
      const r = await request("https://pl.hd.sohu.com/videolist", {
        playlistid: s.id,
        pagesize: 500,
        pagenum: 1
      });
      const bytes2 = await r.arrayBuffer();
      let json;
      try {
        json = new TextDecoder("utf-8", { fatal: true }).decode(bytes2);
      } catch {
        json = new TextDecoder("gbk").decode(bytes2);
      }
      return chronological(
        JSON.parse(json).videos.map(
          (e) => entry(e.vid, (e.showName || e.name) + " " + (e.subName || ""), e.playLength)
        )
      );
    },
    async read(s, e, task = {}) {
      return segments(
        e.duration,
        300,
        async (time) => {
          const res = await get(
            "https://api.danmu.tv.sohu.com/dmh5/dmListAll",
            {
              vid: e.id,
              aid: s.id,
              act: "dmlist_v2",
              pct: 2,
              time_begin: time,
              time_end: time + 300,
              dct: 1,
              request_from: "h5_js"
            },
            null,
            task.signal
          );
          return res.info.comments.map((c) => row(c.v, c.c, c.t?.c));
        },
        task
      );
    }
  };
  var tx = "https://pbaccess.video.qq.com/";
  var tencent = {
    async search(q) {
      const hit = q.match(/v\.qq\.com\/x\/cover\/([\w]+)\/([\w]+)\.html/) || q.match(/^([a-z0-9]{12,}):([a-z0-9]{10,})$/i);
      if (hit) return [{ ...entry(hit[1], "腾讯视频 · " + hit[2]), video: hit[2] }];
      const r = await get(
        tx + "trpc.videosearch.mobile_search.MultiTerminalSearch/MbSearch",
        { vplatform: 2 },
        {
          clientType: 1,
          version: "25071701",
          filterValue: "",
          retry: 0,
          isPrefetch: true,
          queryFrom: 0,
          searchDatakey: "",
          transInfo: "",
          isneedQc: true,
          preQid: "",
          adClientInfo: "",
          query: q,
          pagenum: 0,
          pagesize: 30,
          uuid: crypto.randomUUID(),
          extraInfo: { multi_terminal_pc: "1", themeType: "1", sugRelatedIds: "{}", appVersion: "" }
        }
      );
      if (!r.data?.normalList && !r.data?.areaBoxList)
        throw Error("腾讯搜索暂不可用，请重试或切换来源");
      const groups = [...r.data.areaBoxList || [], r.data.normalList];
      return unique(
        groups.flatMap((g) => g?.itemList || []).filter((x) => x.videoInfo?.coverDoc && x.doc?.id?.length !== 11).map((x) => entry(x.doc?.id, x.videoInfo?.title))
      );
    },
    async list(s) {
      if (s.video) return [entry(s.video, "单集 " + s.video)];
      const episodes = [], seen = /* @__PURE__ */ new Set();
      let cursor = "";
      do {
        seen.add(cursor);
        const r = await get(
          tx + "trpc.universal_backend_service.page_server_rpc.PageServer/GetPageData",
          { video_appid: 3000010, vversion_name: "8.2.96", vversion_platform: 2 },
          {
            has_cache: 1,
            pageParams: {
              cid: s.id,
              lid: "0",
              vid: "",
              req_from: "web_mobile",
              page_type: "detail_operation",
              page_id: "vsite_episode_list",
              id_type: "1",
              page_size: "100",
              page_context: cursor
            }
          }
        );
        if (!r.data?.module_list_datas) throw Error("腾讯分集暂不可用，请稍后重试");
        episodes.push(
          ...r.data.module_list_datas.flatMap((g) => g.module_datas).flatMap((g) => g.item_data_lists?.item_datas || []).map((v) => ({
            date: v.item_params?.publish_date?.slice(0, 10),
            ...entry(
              v.item_id,
              v.item_params?.c_title_output || v.item_params?.title,
              v.item_params?.duration
            )
          }))
        );
        const next = r.data.next_page_context;
        cursor = r.data.has_next_page && next && (typeof next === "string" ? next : JSON.stringify(next));
      } while (cursor && !seen.has(cursor) && seen.size < 30);
      return chronological(episodes);
    },
    async read(s, e, task = {}) {
      const base = "https://dm.video.qq.com/barrage/";
      const r = await get(base + "base/" + e.id, null, null, task.signal);
      const entries = Object.values(r.segment_index || {});
      if (!entries.length) throw Error("腾讯没有返回弹幕索引，请切换分集或来源");
      return segments(
        entries.length,
        1,
        async (i) => {
          const d = await get(
            base + "segment/" + e.id + "/" + entries[i].segment_name,
            null,
            null,
            task.signal
          );
          return (d.barrage_list || []).map((x) => row(x.time_offset / 1e3, x.content));
        },
        task,
        entries.map((x) => x.segment_name)
      );
    }
  };
  var adapters = { iqiyi, tencent, mango, sohu, bili };

  // library.js
  var MB = 1024 * 1024;
  var DAY = 864e5;
  var sourceName = (item) => sources[item.source] || "本地文件";
  var bytes = (item) => item.bytes || item.count * 48;
  var size = (n) => n >= MB ? (n / MB).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
  var total = (items) => items.reduce((sum, x) => sum + bytes(x), 0);
  var last = (item) => Math.max(item.lastUsed || 0, item.created || 0, item.restoredAt || 0);
  var canRemove = (item, includeFiles = false) => !item.favorite && (item.source !== "local" || includeFiles);
  function cleanupKeys(items, policy = {}, now = Date.now()) {
    const result = /* @__PURE__ */ new Set();
    if (!policy.days && !policy.limit && !policy.watched) return result;
    const cache = items.filter((x) => !x.trashUntil && x.source !== "local");
    const oldest = cache.filter(
      (x) => canRemove(x) && now - last(x) >= 6e4 && !(x.restoredAt && now - x.restoredAt < DAY)
    ).sort((a, b) => last(a) - last(b));
    let remaining = total(cache);
    function remove(item) {
      result.add(item.key);
      remaining -= bytes(item);
    }
    for (const item of oldest) {
      const unused = now - last(item);
      if (policy.days > 0 && unused >= policy.days * DAY || policy.watched && item.watched && unused >= DAY)
        remove(item);
    }
    if (policy.limit > 0)
      for (const item of oldest) {
        if (remaining <= policy.limit * MB) break;
        if (!result.has(item.key)) remove(item);
      }
    return result;
  }
  function libraryGroups(items) {
    const groups = /* @__PURE__ */ new Map();
    for (const item of items) {
      const id = JSON.stringify([item.source, item.show.id || item.show.title]);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(item);
    }
    return groups;
  }
  var format = "danmaku-graft/1";
  var maxFile = 48 * MB;
  function readImport(name, raw) {
    const data = raw.trimStart().startsWith("{") ? JSON.parse(raw) : null;
    if (data?.format !== format) return [{ title: name, show: "本地导入", rows: decodeFile(raw) }];
    if (!Array.isArray(data.entries) || !data.entries.length || data.entries.length > 5e3)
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
        rows
      };
    });
  }
  async function importEntry(entry2, raw) {
    const content = raw ?? JSON.stringify([entry2.show, entry2.title, entry2.rows]);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
    const key = "file:" + Array.from(new Uint8Array(hash)).join("-");
    await rpc("import", {
      key,
      show: { title: entry2.show },
      ep: { id: key, title: entry2.title },
      watched: entry2.watched,
      favorite: entry2.favorite,
      rows: entry2.rows
    });
  }
  async function exportBackup(items, progress2) {
    const prefix = '{"format":"' + format + '","entries":[';
    const chunks = [];
    let length = 0;
    for (const [i, item] of items.entries()) {
      progress2(i + 1, items.length);
      const { meta, lines } = await rpc("get", { key: item.key, peek: true });
      const part = new Blob([
        JSON.stringify({
          title: meta.ep.title,
          show: meta.show.title,
          favorite: !!meta.favorite,
          watched: !!meta.watched,
          rows: lines
        })
      ]);
      length += part.size + 1;
      if (length + prefix.length + 2 > maxFile) throw Error("备份超过 48 MB，请分批选择导出");
      if (i) chunks.push(",");
      chunks.push(part);
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([prefix, ...chunks, "]}"], { type: "application/json" })
    );
    link.download = "弹幕嫁接-" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) + "-" + items.length + "集.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3e4);
  }
  async function renderLibrary({
    active,
    body,
    display,
    notice,
    guard,
    use,
    send,
    status,
    button: button3,
    line: line2,
    input: input2,
    tile: tile2,
    count: count2,
    el
  }) {
    let archive2 = await rpc("archive");
    if (!active()) return;
    const root = el("div", "archive");
    const chosen = /* @__PURE__ */ new Set(), expanded = /* @__PURE__ */ new Set(), closed = /* @__PURE__ */ new Set();
    let manage = false, mode = "", busy2 = false, filter = "全部", undoTimer;
    const search = input2("搜节目、分集、来源");
    search.type = "search";
    const area = el("div", "archive-list"), top = el("div"), undo = el("div", "archive-undo");
    const heading = el("div"), importFiles = el("input");
    const groupControls = el("div");
    const hint = el("small", "archive-message");
    hint.setAttribute("role", "status");
    importFiles.type = "file";
    importFiles.accept = ".xml,.json";
    importFiles.multiple = true;
    importFiles.hidden = true;
    const action = (text2, fn, cls) => button3(text2, guard(fn), cls);
    const toggle2 = (key) => {
      if (chosen.has(key)) chosen.delete(key);
      else chosen.add(key);
    };
    const summary = (items) => count2(items.length) + " 集 · 约 " + size(total(items));
    const selected = () => archive2.items.filter((item) => chosen.has(item.key));
    function visible() {
      const q = normalized(search.value);
      return archive2.items.filter((item) => {
        if (filter === "已收藏" && !item.favorite) return false;
        if (filter === "已看完" && !item.watched) return false;
        if (filter === "本地" && item.source !== "local") return false;
        if (filter === "最近" && !item.lastUsed) return false;
        return normalized(item.show.title + item.ep.title + sourceName(item)).includes(q);
      }).sort((a, b) => filter === "最近" ? b.lastUsed - a.lastUsed : 0);
    }
    function selectMany(items, invert = false) {
      for (const { key } of items)
        if (invert) toggle2(key);
        else chosen.add(key);
      drawList();
    }
    async function reload(next) {
      archive2 = next || await rpc("archive");
      if (!active()) return;
      const keys = new Set(archive2.items.map((x) => x.key));
      for (const key of chosen) if (!keys.has(key)) chosen.delete(key);
      redraw();
    }
    async function edit(items, change) {
      await rpc("archiveFlags", { keys: items.map((x) => x.key), ...change });
      await reload();
    }
    function drawUndo() {
      clearTimeout(undoTimer);
      const groups = archive2.groups.filter((g) => g.until > Date.now());
      undo.replaceChildren(
        ...groups.map(
          (g) => line2(
            el("span", "", "已移除 " + g.count + " 集"),
            action(
              "撤销",
              async () => {
                const next = await rpc("archiveUndo", { batch: g.batch });
                await reload(next);
                if (!next.affected) notice("撤销期限已过");
              },
              "accent"
            )
          )
        )
      );
      if (groups.length)
        undoTimer = setTimeout(
          () => {
            if (active() && root.isConnected) drawUndo();
          },
          Math.max(0, Math.min(...groups.map((x) => x.until)) - Date.now()) + 60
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
      if (!confirm(
        "移除 " + description + "？" + (files ? "\n包含 " + files + " 个本地导入项。" : "") + (skipped ? "\n保留 " + skipped + " 个受保护条目。" : "") + "\n15 秒内可撤销。"
      ))
        return;
      const next = await rpc("archiveRemove", { keys: allowed.map((x) => x.key), includeFiles });
      mode = "";
      chosen.clear();
      await reload(next);
      body.scrollTop = 0;
      if (next.affected < allowed.length) notice("已跳过保护中、更新中或已移除的项目");
    }
    async function operation(fn) {
      if (busy2) return;
      busy2 = true;
      hint.textContent = "";
      for (const node of [heading, top, groupControls, area]) node.inert = true;
      body.scrollTop = 0;
      try {
        await fn();
      } finally {
        busy2 = false;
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
            const text2 = await f.text();
            const entries = readImport(f.name, text2);
            for (const entry2 of entries) {
              await importEntry(
                entry2,
                entries.length === 1 && entry2.title === f.name ? text2 : void 0
              );
              imported++;
            }
          } catch (e) {
            failures.push(f.name + " · " + e.message);
          }
        }
        hint.textContent = "已处理 " + imported + " 项，相同内容只保留一份" + (failures.length ? "。失败 " + failures.length + " 个文件，" + failures[0] : "");
        mode = "";
        filter = "全部";
        search.value = "";
      });
    }
    function backup(items) {
      return operation(async () => {
        await exportBackup(items, (i, n) => hint.textContent = "准备导出 " + i + " / " + n);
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
        let failed = 0, reason = "";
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
        hint.textContent = "已更新 " + (network.length - failed) + " 集" + (failed ? "，" + failed + " 集保留原缓存。" + reason : "") + "。重新加载弹幕后生效。";
      });
    }
    function settings() {
      const box = el("div", "archive-settings");
      const policy = { ...archive2.policy };
      const select = (name, key, values) => {
        const field = el("select");
        field.setAttribute("aria-label", name);
        for (const [v, label] of values) {
          const option = el("option", "", label);
          option.value = v;
          option.selected = (+policy[key] || 0) === v;
          field.append(option);
        }
        field.onchange = () => policy[key] = +field.value;
        return line2(el("span", "", name), field);
      };
      box.append(
        select("未使用时长", "days", [
          [0, "不清理"],
          [7, "7 天"],
          [30, "30 天"],
          [90, "90 天"]
        ]),
        select("在线缓存上限", "limit", [
          [0, "不限"],
          [100, "100 MB"],
          [500, "500 MB"],
          [1024, "1 GB"],
          [2048, "2 GB"]
        ]),
        select("清理已看完", "watched", [
          [0, "关闭"],
          [1, "闲置一天后"]
        ]),
        el(
          "small",
          "",
          "打开弹幕库或新增在线缓存时清理。空间按内容估算，超限时先移除最久没用的条目。收藏、本地文件受保护。"
        ),
        action(
          "保存清理规则",
          async () => {
            const targets = cleanupKeys(archive2.items, policy);
            if (targets.size && !confirm("新规则将移除 " + targets.size + " 集。继续保存？")) return;
            await chrome.storage.local.set({ archivePolicy: policy });
            mode = "";
            await reload();
            notice("已保存清理规则");
          },
          "primary"
        )
      );
      return box;
    }
    function drawActions(matches) {
      groupControls.replaceChildren();
      if (!manage) return;
      const set = selected();
      const options = line2(
        action("全选当前", () => selectMany(matches)),
        action("反选", () => selectMany(matches, true)),
        action("取消选择", () => {
          chosen.clear();
          drawList();
        }),
        el("small", "", "已选 " + chosen.size)
      );
      groupControls.append(options);
      if (!set.length) return;
      const favorite = set.every((x) => x.favorite), watched = set.every((x) => x.watched);
      groupControls.append(
        line2(
          action(favorite ? "取消收藏" : "收藏", () => edit(set, { favorite: !favorite })),
          action(watched ? "未看完" : "已看完", () => edit(set, { watched: !watched })),
          action("更新", () => refresh(set)),
          action("导出", () => backup(set)),
          action("移除 " + chosen.size, () => discard(set, true), "archive-danger")
        )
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
            archive2.items.length ? "没有符合条件的弹幕" : "在「搜节目」选集缓存，或把 XML、JSON 文件拖到这里"
          )
        );
        return;
      }
      for (const [id, items] of libraryGroups(matches)) {
        const card = el("div", "archive-group"), first = items[0];
        const title = first.show.title || "本地导入";
        const opened = !closed.has(id) && (expanded.has(id) || matches.length <= 12 || !!search.value);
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
          "archive-fold"
        );
        fold.setAttribute("aria-expanded", String(opened));
        const row2 = line2(fold, el("small", "", summary(items)));
        if (manage) {
          const all = items.every((x) => chosen.has(x.key));
          row2.append(action(all ? "取消组" : "选整组", () => selectMany(items, all), "accent"));
        }
        card.append(row2, el("small", "archive-source", sourceName(first)));
        if (opened)
          for (const item of items) {
            const { key } = item;
            const details = [
              item.favorite ? "已收藏" : "",
              item.watched ? "已看完" : "",
              count2(item.count) + " 条",
              new Date(item.created).toLocaleDateString("zh-CN")
            ].filter(Boolean).join(" · ");
            const isSelected = chosen.has(key);
            const main = tile2(
              item.ep.title,
              details,
              manage ? () => {
                toggle2(key);
                drawList();
              } : status?.video ? () => use(key) : () => {
                mode = mode === key ? "" : key;
                redraw();
              }
            );
            if (manage) {
              main.setAttribute("aria-pressed", String(isSelected));
              main.classList.toggle("match", isSelected);
            }
            const entry2 = line2(main);
            entry2.classList.add("archive-entry");
            if (manage)
              entry2.prepend(
                action(
                  isSelected ? "✓" : "○",
                  () => {
                    toggle2(key);
                    drawList();
                  },
                  isSelected ? "chosen" : "muted"
                )
              );
            else {
              const star = action(
                item.favorite ? "★" : "☆",
                () => edit([item], { favorite: !item.favorite }),
                "accent archive-star"
              );
              star.title = item.favorite ? "取消收藏" : "收藏并保护";
              star.setAttribute("aria-label", star.title);
              const more = action(
                "•••",
                () => {
                  mode = mode === key ? "" : key;
                  redraw();
                },
                "muted"
              );
              more.setAttribute("aria-label", "更多操作");
              entry2.append(star, more);
            }
            card.append(entry2);
            if (!manage && mode === key) {
              const menu = line2();
              if (status?.video && item.source !== "local")
                menu.append(
                  action("下一集", async () => {
                    await send({ action: "step", key, inc: 1 });
                    notice("已装填下一集");
                  })
                );
              if (item.source !== "local") menu.append(action("更新", () => refresh([item])));
              menu.append(
                action(
                  item.watched ? "未看完" : "已看完",
                  () => edit([item], { watched: !item.watched })
                ),
                action("导出", () => backup([item])),
                action("移除", () => discard([item], true), "archive-danger")
              );
              card.append(menu);
            }
          }
        area.append(card);
      }
    }
    function redraw() {
      heading.replaceChildren(
        line2(
          el("h2", "", summary(archive2.items)),
          action("导入", () => importFiles.click(), "accent"),
          action(
            manage ? "完成" : "管理",
            () => {
              manage = !manage;
              mode = "";
              chosen.clear();
              redraw();
            },
            manage ? "chosen" : ""
          ),
          action("更多", () => {
            mode = mode === "tools" ? "" : "tools";
            redraw();
          })
        )
      );
      top.replaceChildren();
      if (mode === "tools") {
        top.append(
          line2(
            action("清理已看完", () => discard(archive2.items.filter((x) => x.watched))),
            action("清空在线缓存", () => discard(archive2.items), "archive-danger"),
            action("自动清理", () => {
              mode = "settings";
              redraw();
            }),
            action("全部移除", () => discard(archive2.items, true), "archive-danger")
          )
        );
      }
      if (mode === "settings") top.append(settings());
      const tabs2 = line2(
        ...["全部", "最近", "已收藏", "已看完", "本地"].map(
          (label) => action(
            label,
            () => {
              filter = label;
              chosen.clear();
              redraw();
            },
            filter === label ? "chosen" : ""
          )
        )
      );
      top.append(tabs2);
      if (manage) {
        const platforms = [...new Set(archive2.items.map((x) => x.source))];
        if (platforms.length > 1) {
          const chips = el("div", "categories");
          for (const source of platforms)
            chips.append(
              action(
                "选 " + (sources[source] || "本地"),
                () => selectMany(archive2.items.filter((x) => x.source === source))
              )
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

  // worker.js
  async function save(info, lines) {
    if (!lines.length) throw Error("没有可用弹幕，请尝试其他来源");
    const bytes2 = new TextEncoder().encode(JSON.stringify(lines)).length;
    const saved = await writeArchive((meta, data, done) => {
      const lookup = meta.get(info.key);
      lookup.onsuccess = () => {
        const old = lookup.result;
        if (old?.trashUntil || old && info.source === "local") {
          done(old);
          return;
        }
        const record = {
          ...info,
          bytes: bytes2,
          count: lines.length,
          created: Date.now(),
          favorite: old?.favorite ?? !!info.favorite,
          watched: old?.watched ?? !!info.watched,
          lastUsed: old?.lastUsed || 0
        };
        meta.put(record, info.key);
        data.put(lines, info.key);
        done(record);
      };
    });
    if (info.source !== "local") await archive("prune").catch(() => {
    });
    return saved;
  }
  function archiveFlags(keys, flags) {
    return writeArchive((meta) => {
      for (const id of new Set(keys)) {
        const req = meta.get(id);
        req.onsuccess = () => {
          const old = req.result;
          if (!old || old.trashUntil) return;
          for (const k of ["favorite", "watched"])
            if (typeof flags[k] === "boolean") old[k] = flags[k];
          if (flags.used) old.lastUsed = Date.now();
          meta.put(old, id);
        };
      }
    });
  }
  var sweep;
  async function archive(op, { keys = [], includeFiles = false, batch } = {}) {
    const { archivePolicy = {} } = await chrome.storage.local.get("archivePolicy");
    const selection = new Set(keys);
    const changed = await writeArchive((meta, data, done) => {
      const req = meta.getAll();
      req.onsuccess = () => {
        const now = Date.now(), groups = /* @__PURE__ */ new Map(), items = [];
        const deleting = op === "archiveRemove";
        const auto = op === "archive" || op === "prune";
        const expired = auto ? cleanupKeys(req.result, archivePolicy, now) : /* @__PURE__ */ new Set();
        const token = crypto.randomUUID();
        let affected = 0;
        for (const item of req.result) {
          const id = item.key;
          if (item.trashUntil && item.trashUntil <= now) {
            meta.delete(id);
            data.delete(id);
            continue;
          }
          if (op === "archiveUndo" && batch && item.trashBatch === batch) {
            delete item.trashUntil;
            delete item.trashBatch;
            item.restoredAt = now;
            meta.put(item, id);
            affected++;
          } else if (!item.trashUntil && !busy(id) && (deleting && selection.has(id) && canRemove(item, includeFiles) || expired.has(id))) {
            item.trashUntil = now + 15e3;
            item.trashBatch = token;
            meta.put(item, id);
            affected++;
          }
          if (item.trashUntil) {
            const g = groups.get(item.trashBatch) || {
              batch: item.trashBatch,
              until: item.trashUntil,
              count: 0
            };
            g.count++;
            groups.set(g.batch, g);
          } else items.push(item);
        }
        done({
          items: items.sort((a, b) => b.created - a.created),
          groups: [...groups.values()],
          affected,
          policy: archivePolicy
        });
      };
    });
    clearTimeout(sweep);
    if (changed.groups.length) {
      const next = Math.min(...changed.groups.map((g) => g.until));
      sweep = setTimeout(() => archive("purge").catch(() => {
      }), Math.max(0, next - Date.now()) + 50);
    }
    return changed;
  }
  var waiting = /* @__PURE__ */ new Map();
  var draining = false;
  var busy = (key) => ["loading", "saving"].includes(progress(key)?.state);
  async function drain() {
    if (draining) return;
    draining = true;
    try {
      for (const [key, job] of waiting) {
        waiting.delete(key);
        try {
          await run({ ...job, op: "cache" });
        } catch {
        }
      }
    } finally {
      draining = false;
    }
  }
  async function run({
    op,
    source,
    q,
    show,
    ep,
    key,
    rows,
    refresh,
    keys,
    watched,
    favorite,
    peek,
    includeFiles,
    batch,
    episodes
  }) {
    const api = adapters[source];
    if (op === "library")
      return (await query("info")).filter((item) => !item.trashUntil).sort((a, b) => b.created - a.created);
    if (op === "archiveFlags") return archiveFlags(keys, { watched, favorite });
    if (["archive", "archiveUndo", "archiveRemove"].includes(op))
      return archive(op, { keys, includeFiles, batch });
    if (op === "get") {
      const [meta, lines] = await Promise.all([query("info", key), query("lines", key)]);
      if (!meta || !lines || meta.trashUntil) throw Error("缓存不存在");
      if (!peek) await archiveFlags([key], { used: true });
      return { meta, lines };
    }
    if (op === "delete") return archive("archiveRemove", { keys: [key], includeFiles: true });
    if (op === "import")
      return save({ source: "local", show, ep, key, watched, favorite }, ordered(rows));
    if (op === "progress") {
      if (key) return waiting.get(key) || progress(key);
      return [...progress().filter((x) => !waiting.has(x.key)), ...waiting.values()];
    }
    if (op === "cancel") return waiting.delete(key) || cancel(key);
    if (op === "quality") {
      const item = await query("info", key);
      if (!item || item.trashUntil) throw Error("请先缓存");
      return {
        key,
        count: item.count,
        quality: item.quality || quality(await query("lines", key), item.ep.duration)
      };
    }
    if (!Object.hasOwn(adapters, source)) throw Error("未知来源");
    if (op === "search") return api.search(q);
    if (op === "list") return api.list(show);
    if (op === "queue") {
      const saved = new Set((await query("info")).map((x) => x.key));
      let added = 0;
      for (const ep2 of episodes) {
        const key2 = safeId(source, show.id, ep2.id);
        if (!saved.has(key2) && !busy(key2) && !waiting.has(key2)) {
          waiting.set(key2, { key: key2, source, show, ep: ep2, state: "waiting", done: 0, total: 0, count: 0 });
          added++;
        }
      }
      drain();
      return added;
    }
    if (op === "cache") {
      const id = safeId(source, show.id, ep.id);
      const stored = await query("info", id);
      if (stored?.trashUntil) throw Error("正在移除，请在弹幕库撤销或稍后重试");
      if (!refresh && stored) return id;
      waiting.delete(id);
      return download({ source, show, ep, key: id }, api, save);
    }
    throw Error("未知操作");
  }
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !msg.op) return;
    run(msg).then(
      (value) => reply({ value }),
      (e) => reply({ error: e.message })
    );
    return true;
  });

  // mobile/layout.js
  function positionSheet(host, root) {
    const css = document.createElement("style");
    css.textContent = `
    .stage:not(:has(.dock button)), .stage:has(~ .pane) .dock { display:none }
    .pane { left:50%; top:auto; bottom:var(--gap); transform:translateX(-50%) }
    .dock { left:6px; bottom:8px; flex-wrap:nowrap; overflow-x:auto; pointer-events:auto }
    .dock button { flex:none; min-height:36px }
    @media(orientation:landscape) {
      .pane { left:auto; right:env(safe-area-inset-right); transform:none }
    }`;
    root.append(css);
    const viewport = window.visualViewport;
    const resize = () => {
      const height = viewport?.height || innerHeight;
      host.style.setProperty("--available", height + "px");
      host.style.setProperty("--gap", Math.max(0, host.clientHeight - height - (viewport?.offsetTop || 0)) + "px");
    };
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    const fs = document.fullscreenElement;
    if (fs && fs.tagName !== "VIDEO") fs.append(host);
  }

  // playback.js
  function finite(n, max = 86400) {
    if (!Number.isFinite(n) || Math.abs(n) > max) throw Error("数值超出范围");
    return n;
  }
  function timeline(value) {
    if (!value || !Array.isArray(value.cuts) || value.cuts.length > 500)
      throw Error("时间轴格式错误");
    const rate = finite(value.rate ?? 1);
    if (rate < 0.5 || rate > 2) throw Error("两点校准跨度不合理，请重新选点");
    const cuts = value.cuts.map(({ at, delay }) => ({ at: finite(at), delay: finite(delay) }));
    if (cuts.some(({ at }, i) => at < 0 || i && at <= cuts[i - 1].at))
      throw Error("校准点顺序错误");
    return { offset: finite(value.offset), rate, cuts };
  }
  function commentTime(map, t) {
    let delay = map.offset;
    for (const x of map.cuts) {
      if (x.at > t) break;
      delay = x.delay;
    }
    return map.rate * t - delay;
  }
  function videoTime(map, t, now = 0) {
    let best = Infinity, result = (t + map.offset) / map.rate;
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
  function calibrate(map, action) {
    switch (action.action) {
      case "shift": {
        const delta = finite(action.delta);
        return timeline({
          ...map,
          offset: map.offset + delta,
          cuts: map.cuts.map((c) => ({ ...c, delay: c.delay + delta }))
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
  function scopeKeys(meta) {
    if (!meta?.key) return {};
    return {
      episode: "block:" + meta.key,
      season: "block:" + safeId(meta.source, meta.show.id),
      stars: "stars:" + meta.key
    };
  }
  function patternOf(word) {
    if (!word.startsWith("正则:")) return null;
    const src = word.slice(3);
    if (!src || src.length > 56 || src.split("|").length > 5 || /[\\()[\]{}+?]/.test(src) || src.split("|").some((term) => !term.replace(/[.^$*]/g, "") || term.replace(".*", "").includes("*")))
      throw Error("规则限 56 字，可用 ^ $ . | 和一个 .*，不支持分组或重复量词");
    return new RegExp(src, "iu");
  }
  function ruleWords(input2) {
    if (!Array.isArray(input2) || input2.some((x) => typeof x !== "string" || x.length > 400))
      throw Error("请使用不超过 400 字的文本规则");
    const values = [...new Set(input2.map((s) => s.trim()).filter(Boolean))];
    if (values.length > 500) throw Error("每个范围最多 500 条规则");
    if (values.filter((x) => patternOf(x)).length > 10) throw Error("同一范围最多 10 条简易正则");
    return values;
  }
  function parseRuleFile(value) {
    if (value.length > 512e3) throw Error("文件过大");
    const txt = value.trim();
    return ruleWords(txt.startsWith("[") ? JSON.parse(txt) : txt.split(/\r?\n/));
  }
  function blockedBy(options) {
    const packs = filters.filter((x, i) => options.packs.includes(i));
    const rules = /* @__PURE__ */ new Map(), patterns = [];
    for (const word of options.block) {
      if (!word) continue;
      try {
        const pattern = patternOf(word);
        if (pattern) {
          patterns.push(pattern);
          continue;
        }
      } catch {
      }
      if (!rules.has(word[0])) rules.set(word[0], []);
      rules.get(word[0]).push(word);
    }
    return (text2) => {
      if (patterns.some((p) => p.test(text2))) return true;
      if (options.packs.includes(0)) {
        if (options.spoilers >= 1 && /凶手就是|后面.{0,8}(淘汰|死|反转)|最后.{0,6}(赢|冠军|淘汰)|冠军是|结局是|二刷.*知道/.test(
          text2
        ))
          return true;
        if (options.spoilers >= 2 && /下一集|后来|别急|前方|伏笔|二刷|三刷|回来看|最后|结局|预警/.test(text2))
          return true;
      }
      if (packs.some(([, re]) => re.test(text2))) return true;
      for (let i = 0; rules.size && i < text2.length; i++) {
        if (rules.get(text2[i])?.some((word) => text2.startsWith(word, i))) return true;
      }
      return false;
    };
  }
  function nearLines(list, at, query2, page = 0, noSpoilers = false) {
    const end = noSpoilers ? indexAt(list, at + 0.01) : list.length;
    let start = indexAt(list, at);
    if (query2) {
      const matches = [];
      for (let i = 0; i < end; i++) if (list[i][1].includes(query2)) matches.push(list[i]);
      const nearest = indexAt(matches, at);
      start = Math.max(0, Math.min(Math.max(0, matches.length - 20), nearest - 10) + page * 20);
      if (start >= matches.length) start = Math.max(0, matches.length - 20);
      return { rows: matches.slice(start, start + 20), total: matches.length, start };
    }
    start = Math.max(0, start - (noSpoilers ? 20 : 2));
    return { rows: list.slice(start, Math.min(end, start + 20)), total: end, start };
  }
  function download2(name, value) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(value, null, 2)], { type: "application/json" })
    );
    a.href = url;
    a.download = name + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3e4);
  }
  function fileButton(ui, title, fn) {
    return ui.button(title, () => {
      const file = document.createElement("input");
      file.type = "file";
      file.accept = ".json,.txt";
      file.onchange = ui.guard(async () => {
        const f = file.files[0];
        if (!f) return;
        if (f.size > 512e3) throw Error("请选择小于 500 KB 的文件");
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
  function renderPlaybackSettings(ui) {
    const { prefs, save: save2, body, el, line: line2, button: button3, notice, send, guard } = ui;
    const options = (label, key, items) => line2(
      el("h2", "", label),
      ...items.map(
        ([value, text2]) => button3(text2, () => save2({ [key]: value }), prefs[key] === value ? "chosen" : "")
      )
    );
    const range = el("input");
    range.type = "range";
    range.min = "20";
    range.max = "100";
    range.step = "5";
    range.value = prefs.opacity;
    range.setAttribute("aria-label", "弹幕不透明度");
    const percent = el("small", "", range.value + "%");
    range.oninput = () => percent.textContent = range.value + "%";
    range.onchange = () => save2({ opacity: +range.value });
    body.append(
      line2(el("h2", "", "不透明度"), range, percent),
      options("范围", "portion", [
        [25, "¼ 屏"],
        [50, "半屏"],
        [75, "¾ 屏"],
        [100, "全屏"]
      ]),
      options("位置", "area", [
        ["top", "上方"],
        ["center", "居中"],
        ["bottom", "下方"]
      ]),
      line2(
        ...[
          ["pauseFade", "暂停淡化"]
        ].map(
          ([key, name]) => button3(name, () => save2({ [key]: !prefs[key] }), prefs[key] ? "chosen" : "")
        )
      )
    );
    if (prefs.packs.includes(0))
      body.append(
        options("防剧透", "spoilers", [
          [0, "基础"],
          [1, "标准"],
          [2, "严格"]
        ])
      );
    const rules = disclosure(ui, "屏蔽词管理");
    body.append(rules);
    rules.ontoggle = guard(async () => {
      if (!rules.open) return;
      const current = await send({ action: "now" }).catch(() => ({}));
      await renderRules(ui, rules, current);
    });
  }
  async function renderRules(ui, box, current) {
    const { button: button3, line: line2, input: input2, el, notice, guard } = ui;
    const keys = scopeKeys(current);
    const scopes = [
      ["global", "全局"],
      ...current?.key ? [
        ["season", "本季"],
        ["episode", "本集"]
      ] : []
    ];
    const tools = el("div", "playrules");
    box.querySelector(".playrules")?.remove();
    box.append(tools);
    const tabs2 = el("div", "categories"), rows = el("div");
    const field = input2("搜索或添加文字");
    let scope = "global", words = [], undo = null;
    const selected = /* @__PURE__ */ new Set();
    async function get2(scope2) {
      return scope2 === "global" ? (await preferences()).block : (await chrome.storage.local.get(keys[scope2]))[keys[scope2]] || [];
    }
    async function change(fn) {
      const previous = await get2(scope);
      const next = ruleWords(fn(previous));
      if (scope === "global")
        await chrome.storage.local.set({ prefs: { ...await preferences(), block: next } });
      else await chrome.storage.local.set({ [keys[scope]]: next });
      undo = previous;
      words = next;
      selected.clear();
      draw();
    }
    function draw() {
      tabs2.replaceChildren(
        ...scopes.map(
          ([id, title]) => button3(
            title,
            guard(async () => {
              const next = await get2(id);
              scope = id;
              undo = null;
              words = next;
              selected.clear();
              field.value = "";
              draw();
            }),
            scope === id ? "chosen" : ""
          )
        )
      );
      const matched = words.filter((t) => t.includes(field.value.trim()));
      const all = matched.length && matched.every((w) => selected.has(w));
      const actions = line2(
        button3(all ? "取消全选" : "全选结果", () => {
          for (const w of matched)
            if (all) selected.delete(w);
            else selected.add(w);
          draw();
        }),
        button3(
          "移除 " + selected.size,
          guard(async () => {
            if (!selected.size) return notice("请先勾选");
            await change((list) => list.filter((w) => !selected.has(w)));
          })
        ),
        button3(
          "撤销",
          guard(async () => {
            if (!undo) return notice("没有可撤销的更改");
            await change(() => undo);
            undo = null;
          })
        )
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
        })
      );
    }
    words = await get2(scope);
    field.oninput = draw;
    tools.append(
      tabs2,
      line2(
        field,
        button3(
          "添加",
          guard(async () => {
            const w = field.value.trim();
            if (!w) return;
            field.value = "";
            await change((a) => [...a, w]);
          })
        )
      ),
      el(
        "small",
        "hint",
        "默认按原文匹配。简易正则示例「正则:^前方.*预警$」。导入会合并当前范围，支持每行一词或 JSON 数组。"
      ),
      line2(
        fileButton(ui, "导入", async (text2) => {
          const a = parseRuleFile(text2);
          await change((old) => [...old, ...a]);
          notice("已合并屏蔽词");
        }),
        button3("导出", () => download2("弹幕嫁接-屏蔽词", words))
      ),
      rows
    );
    draw();
  }
  async function renderPlaying(ui) {
    const { active, host, display, notice, send, line: line2, input: input2, el, button: button3, route, guard } = ui;
    let info = await send({ action: "now" }).catch(() => ({}));
    if (!active()) return;
    if (!info?.title) {
      display(
        el("h2", "", "当前没有装填弹幕"),
        el("small", "hint", "在视频页选一集，或从弹幕库继续观看。"),
        line2(
          button3("搜节目", () => route(0), "primary"),
          button3("打开弹幕库", () => route(1))
        )
      );
      return;
    }
    const { key } = info;
    const call = (action2, fields = {}) => send({ action: action2, ...fields, forKey: key });
    const title = el("h2", "ellipsis", info.title);
    title.title = info.title;
    const hide = button3(
      "",
      guard(async () => {
        await call("hide");
        await sync();
      })
    );
    const stop = button3(
      "停止",
      guard(async () => {
        await call("stop");
        route(2);
      }),
      "muted"
    );
    stop.title = "停止本次弹幕，不移除缓存";
    const timing = el("b", "playvalue"), field = input2("搜一句弹幕，点对齐同步画面");
    const calibrator = disclosure(ui, "精细校准与时间轴");
    const status = el("small", "hint");
    const detail = el("div", "playcuts");
    const marks = disclosure(ui, "我的书签");
    const stars = el("div", "playstars");
    const rules = disclosure(ui, "屏蔽与管理");
    const rows = el("div", "playrows"), pager = el("div");
    const actions = el("div", "categories");
    const choices = el("div", "categories");
    const tip = el("small", "hint");
    let scope = "episode", firstPoint = null, page = 0, serial = 0;
    const action = (name, fields = {}, message = "") => guard(async () => {
      await call(name, fields);
      if (message) notice(message);
      await sync();
    });
    const seek = (t) => button3(clock(t), action("seek", { t }), "muted");
    function blockChoices() {
      choices.replaceChildren(
        ...[
          ["episode", "仅本集"],
          ["season", "本季"],
          ["global", "全局"]
        ].map(
          ([id, label]) => button3(
            label,
            () => {
              scope = id;
              blockChoices();
            },
            scope === id ? "chosen" : ""
          )
        )
      );
    }
    blockChoices();
    rules.append(
      el("small", "hint", "下方弹幕列表点「屏蔽」时应用到"),
      choices,
      button3("撤销上次屏蔽", action("undoBlock", {}, "已撤销屏蔽"))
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
      status.textContent = current + " · " + map.cuts.length + " 个分段点 · 本季默认 " + info.seasonOffset.toFixed(1) + " 秒";
      tip.textContent = firstPoint ? "第一个点已记下。找到相隔至少 10 秒的另一画面，点对应弹幕的「第二点」。" : "点「对齐」只校准此刻以后的片段。两点校准修正整体漂移，会替换原分段，可撤销。";
      actions.replaceChildren(
        button3(
          firstPoint ? "取消两点" : "两点校准",
          () => {
            firstPoint = firstPoint ? null : {};
            redraw();
            update2();
          },
          firstPoint ? "chosen" : ""
        ),
        button3("用于本季", action("applySeason", {}, "本集基础偏移已作为本季默认值")),
        button3("重置本集", action("reset", {}, "已重置本集时间轴"))
      );
      if (firstPoint && !("at" in firstPoint))
        tip.textContent = "在第一个画面暂停，点对应弹幕的「第一点」。";
      detail.replaceChildren(
        ...map.cuts.map(
          (cut, i) => line2(
            button3(clock(cut.at), action("seekVideo", { at: cut.at }), "accent"),
            el("span", "", cut.delay.toFixed(2) + " 秒"),
            button3("删除该点", action("removeCut", { i }), "muted")
          )
        )
      );
      stars.replaceChildren(
        ...info.stars.map(
          ({ t, text: text2 }) => line2(
            seek(t),
            el("span", "", text2),
            button3("移除", action("unstar", { t, str: text2 }), "muted")
          )
        )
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
      await update2();
    }
    const fine = line2(
      ...[-5, -1, 1, 5].map(
        (delta) => button3((delta > 0 ? "+" : "") + delta + " 秒", action("shift", { delta }))
      )
    );
    calibrator.append(
      status,
      fine,
      actions,
      tip,
      detail,
      line2(
        button3("恢复本季默认", action("inherit")),
        fileButton(ui, "导入", async (text2) => {
          const d = JSON.parse(text2);
          if (d.format !== "dg-clock-1") throw Error("不是可用的时间轴文件");
          if (d.key !== key && !confirm("此文件来自其他分集，仍应用到当前集？")) return;
          const map = timeline(d.timeline);
          if (d.key === key && d.combination?.length && confirm("时间轴包含拼接或叠加记录。使用已缓存的分集还原？取消则只导入校准。")) {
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
        button3(
          "导出",
          () => download2("弹幕嫁接-时间轴", {
            format: "dg-clock-1",
            key,
            timeline: info.timeline,
            combination: info.combination
          })
        )
      )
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
            await update2();
            return;
          }
          await call("linear", { points: [firstPoint, point] });
          firstPoint = null;
        }
        await sync();
        notice("本集已校准，可撤销");
      });
    }
    const follow2 = button3(
      "跟随",
      () => {
        field.value = "";
        page = 0;
        update2();
      },
      "accent"
    );
    const update2 = guard(async () => {
      if (!active()) return;
      const token = ++serial;
      const response = await send({ action: "near", q: field.value.trim(), page });
      if (!active() || serial !== token) return;
      if (response?.key !== key) return route(2);
      const { rows: comments, start, total: total2 } = response;
      pager.replaceChildren();
      if (field.value.trim()) {
        const prev = button3("前一组", () => {
          page--;
          update2();
        }), next = button3("后一组", () => {
          page++;
          update2();
        });
        prev.disabled = !start;
        next.disabled = start + comments.length >= total2;
        pager.append(
          line2(
            el(
              "span",
              "",
              total2 ? start + 1 + "–" + (start + comments.length) + " / " + total2 : "没有匹配弹幕"
            ),
            prev,
            next
          )
        );
      }
      rows.replaceChildren(
        ...comments.map(([t, str, on]) => {
          const added = info.stars.some((x) => x.t === t && x.text === str);
          const star = button3(
            added ? "★" : "☆",
            action(added ? "unstar" : "star", { t, str }),
            "accent"
          );
          star.title = added ? "移除书签" : "收藏到本集书签";
          const block = button3(
            "屏蔽",
            guard(async () => {
              await call("block", { str, scope });
              await sync();
              if (rules.open) await renderRules(ui, rules, info);
              const undo = button3(
                "撤销",
                guard(async () => {
                  await call("undoBlock");
                  await sync();
                  if (rules.open) await renderRules(ui, rules, info);
                }),
                "accent"
              );
              pager.prepend(line2(el("span", "", "已屏蔽该内容"), undo));
            }),
            "muted"
          );
          block.title = { global: "全局屏蔽", episode: "仅本集屏蔽", season: "本季屏蔽" }[scope];
          return line2(
            seek(t),
            el("span", on ? "activeText" : "", str),
            star,
            button3(
              !firstPoint ? "对齐" : firstPoint.at == null ? "第一点" : "第二点",
              align(t),
              "accent"
            ),
            block
          );
        })
      );
    });
    const shift = (delta) => button3((delta > 0 ? "+" : "") + delta + " 秒", action("shift", { delta }));
    display(
      line2(title, hide, stop),
      line2(shift(-0.5), timing, shift(0.5), button3("撤销校准", action("undoTime"))),
      calibrator,
      marks,
      rules,
      line2(field, follow2),
      pager,
      rows
    );
    redraw();
    field.oninput = () => {
      page = 0;
      update2();
    };
    await update2();
    const interval = setInterval(() => {
      if (!active() || !host.isConnected) return clearInterval(interval);
      if (!field.value && !rows.matches(":hover") && !rows.matches(":focus-within")) update2();
    }, 1050);
  }

  // follow.js
  var followKey = (source, show) => safeId(source, show.id);
  var follows = async () => (await chrome.storage.local.get("follows")).follows || [];
  async function saveFollow(item, remove = false) {
    const key = followKey(item.source, item.show);
    const all = (await follows()).filter((x) => followKey(x.source, x.show) !== key);
    if (!remove) all.unshift(item);
    await chrome.storage.local.set({ follows: all });
  }
  function matchFollow(items, status) {
    if (!status?.video || !status.name) return;
    const here = items.filter(
      (x) => x.site && x.site === status.site && sameShow(x.alias, status.name)
    );
    const list = here.length ? here : items.filter((x) => sameShow(x.show.title, status.name));
    if (list.length === 1) return list[0];
  }
  function adjustedPage(status, item) {
    if (!item || !status?.video || item.site !== status.site || !item.alias || !sameShow(status.name, item.alias))
      return status;
    const corrected = { ...status, name: item.show.title };
    const m = mark(status.episode || "");
    if (m && item.delta) corrected.episode = "第" + (m.n + item.delta) + "集" + m.part;
    return corrected;
  }
  function strongMatch(status, show, ranked) {
    const top = ranked[0];
    if (!top?.selected || !sameShow(status?.name, show.title)) return false;
    const a = mark(status.episode || ""), b = mark(top.ep.title);
    if (a && (!b || a.n !== b.n || a.part !== b.part)) return false;
    if (status.date && top.ep.date && status.date !== top.ep.date) return false;
    if (category(status.clues || status.episode || "") !== category(top.ep.title)) return false;
    if (status.duration && top.ep.duration && Math.abs(status.duration - top.ep.duration) > Math.max(80, top.ep.duration * 0.1))
      return false;
    return !!a || !!(status.date && top.ep.date === status.date && status.duration && top.ep.duration);
  }
  function upcoming(list, ep, n, extras = false) {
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
  async function afterPlay({ source, show, ep }, items) {
    const follow2 = (await follows()).find((x) => x.source === source && x.show.id === show.id);
    if (!follow2) return;
    await saveFollow({ ...follow2, last: ep });
    const next = upcoming(items, ep, follow2.ahead || 0, follow2.extras);
    if (next.length) await rpc("queue", { source, show, episodes: next });
  }
  function joinSuggestion(list, status, show) {
    if (!status?.duration || !sameShow(status.name, show.title)) return;
    const m = mark(status.episode || "");
    if (!m || m.part || category(status.clues || "") !== "正片") return;
    const pair = list.filter((ep) => !extra(ep.title) && mark(ep.title)?.n === m.n);
    if (pair.length !== 2) return;
    const first = pair.find((x) => mark(x.title)?.part === "上"), second = pair.find((x) => mark(x.title)?.part === "下");
    if (!first?.duration || !second?.duration) return;
    if (Math.abs(first.duration + second.duration - status.duration) > Math.max(60, status.duration * 0.05))
      return;
    return { first, second, at: first.duration };
  }
  async function startFollow(video, player2, items, isCurrent) {
    const status = pageInfo(document, video), item = matchFollow(items, status);
    if (!item?.auto || !status.confident) return;
    const { source, show } = item;
    const page = adjustedPage(status, item);
    const eps = await rpc("list", { source, show });
    const ranked = recommendations(page, show, eps);
    if (!strongMatch(page, show, ranked) || !isCurrent()) return;
    const app2 = await player2();
    if ((await app2.command({ action: "now" }))?.title || !isCurrent()) return;
    const ep = ranked[0].ep;
    await app2.command(
      { action: "select", source, show, ep, mode: "replace", automatic: true },
      video,
      video.currentSrc
    );
    await afterPlay({ source, show, ep }, eps);
  }

  // art.js
  var paths = {
    search: "M20.5 20.5 16 16 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
    archive: "M4 5v14M9 5v14M14 6l5 13",
    play: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8.5l5.5 3.5-5.5 3.5Z",
    tune: "M3 7h5m5 0h8M3 17h9m5 0h4 M13 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
    close: "M6 6l12 12M6 18 18 6",
    downloads: "M12 3v12m-5-5 5 5 5-5M4 16v2q0 3 3 3h10q3 0 3-3v-2",
    follow: "M12 20.5C-6 10 6 -1 12 7c6-8 18 3 0 13.5Z",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    compare: "M3 8h17l-4-4M21 16H4l4 4",
    spark: "M11 3q0 8 8 9-8 1-8 9-1-8-8-9 7-1 8-9ZM19 2v5m-2.5-2.5h5"
  };
  function icon(key) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "glyph");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", paths[key]);
    svg.append(path);
    return svg;
  }
  function artwork() {
    const node = document.createElement("div");
    node.className = "art";
    node.setAttribute("aria-hidden", "true");
    node.innerHTML = `<svg viewBox="0 0 340 156" fill="none" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="iris" x2="0.7" y2="1"><stop stop-color="#aba9ff"/><stop offset=".55" stop-color="#796afa"/><stop offset="1" stop-color="#5142d3"/></linearGradient>
 <linearGradient id="foam" x1=".2" x2=".9" y2="1"><stop stop-color="#ebffff"/><stop offset="1" stop-color="#5bd7c4"/></linearGradient>
 <linearGradient id="glass" x1=".2" y1="0" x2=".65" y2="1"><stop stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
 <linearGradient id="coral" x1=".3" x2=".5" y2="1"><stop stop-color="#ffd4b0"/><stop offset="1" stop-color="#fa946c"/></linearGradient>
 <filter id="cast" x="-50%" y="-50%" width="200%" height="220%"><feDropShadow dx="0" dy="8" stdDeviation="6" flood-color="#372c9e" flood-opacity=".18"/></filter>
 </defs>
 <ellipse cx="170" cy="85" rx="137" ry="43" transform="rotate(-12 170 85)" stroke="currentColor" stroke-opacity=".23" stroke-dasharray="4 5"/>
 <g transform="rotate(-8 169 78)" filter="url(#cast)">
 <rect x="112" y="25" width="128" height="94" rx="26" fill="#483ac1"/>
 <rect x="104" y="20" width="130" height="94" rx="25" fill="url(#iris)" stroke="#b9b3ff" stroke-width="2"/>
 <rect x="115" y="30" width="108" height="73" rx="17" fill="url(#glass)" stroke="#d5d2ff" stroke-opacity=".68"/>
 <path d="M157 50Q157 43 164 47L192 63Q199 67 192 71L164 88Q157 92 157 84Z" fill="white"/>
 </g>
 <g transform="rotate(8 90 76)" filter="url(#cast)"><path d="M54 52h58q14 0 14 14v9q0 14-14 14H90l-13 10 1-10H54q-14 0-14-14v-9q0-14 14-14Z" fill="url(#foam)" stroke="#c1f7ef"/>
 <path d="M56 70h8m10 0h35" stroke="#267d87" stroke-width="6" stroke-linecap="round"/></g>
 <g transform="rotate(7 236 107)" filter="url(#cast)">
 <path d="M211 83h61q18 0 18 17v6q0 17-18 17h-6v12l-16-12h-39q-17 0-17-17v-6q0-17 17-17" fill="white"/>
 <path d="M213 103h30m10 0h18" stroke="#8a7dfd" stroke-width="6" stroke-linecap="round"/></g>
 <g transform="rotate(14 254 44)" filter="url(#cast)"><path d="M255 61C220 42 245 20 255 36 265 20 290 42 255 61Z" fill="url(#coral)"/></g>
 <path d="M76 23q12-1 13-14 1 13 13 14-12 1-13 14-1-13-13-14Z" fill="#ffb07e"/><path d="M277 66q9-1 10-11 1 10 10 11-9 1-10 11-1-10-10-11Z" fill="#9689ff"/>
 <circle cx="97" cy="121" r="6" fill="url(#coral)"/><circle cx="46" cy="109" r="4" fill="#9387fa"/><circle cx="303" cy="88" r="4" fill="#65d7c9"/>
 </svg>`;
    return node;
  }

  // insights.js
  function compareScore(info, duration) {
    const { quality: q, count: count2 } = info;
    const length = duration && q.duration ? Math.min(duration, q.duration) / Math.max(duration, q.duration) : null;
    const values = [
      [q.coverage, 0.4],
      [100 - q.repeat, 0.18],
      [Math.min(100, Math.log10(1 + count2) * 22), 0.17],
      [length == null ? null : length * 100, 0.25]
    ];
    return values.reduce((s, [n, w]) => s + (n ?? 0) * w, 0) / values.reduce((s, [n, w]) => s + (n == null ? 0 : w), 0);
  }
  async function compareSources(ui, base, src, selected) {
    const { line: line2, el, button: button3, guard, display, active, notice, count: count2, use, status } = ui;
    const ref = selected;
    const target = {
      ...status,
      video: true,
      name: base.title,
      episode: ref.title,
      clues: ref.title,
      date: ref.date || "",
      duration: ref.duration || status?.duration
    };
    const area = el("div");
    const list = [];
    const render = () => {
      if (!active()) return;
      area.replaceChildren();
      const sorted = [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
      for (const [i, item] of sorted.entries()) {
        const frame = el("div", "surface");
        const header = line2(el("h2", "", sources[item.source]));
        if (item.info && !i && sorted[1]?.info)
          header.append(el("small", "quality-best", "综合推荐"));
        frame.append(header);
        if (item.ep) {
          frame.append(
            el(
              "small",
              "hint",
              item.ep.title + " · " + (item.ep.duration ? clock(item.ep.duration) : "时长未知")
            )
          );
          if (item.info) {
            const { quality: q } = item.info;
            frame.append(
              el(
                "small",
                "",
                count2(item.info.count) + " 条 · 分钟覆盖 " + (q.coverage == null ? "未知" : q.coverage + "%") + " · 重复 " + q.repeat + "%"
              )
            );
            if (status?.video) header.append(button3("加载", () => use(item.info.key), "accent"));
          } else {
            header.append(
              button3(
                item.busy ? "获取中" : "缓存并比较",
                guard(() => measure(item)),
                "accent"
              )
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
    const all = button3(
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
      "primary"
    );
    all.disabled = true;
    display(
      line2(button3("‹ 返回", ui.back, "accent"), el("h2", "ellipsis", base.title), all),
      el(
        "small",
        "hint",
        "按集数或日期查找同集。比较时缓存弹幕，综合有弹幕的分钟占比、10 秒内重复率、条数和时长。请先核对片名。"
      ),
      area
    );
    const cached = await rpc("library");
    await Promise.all(
      [.../* @__PURE__ */ new Set([src, "tencent", "iqiyi", "mango", "bili", "sohu"])].map(async (source) => {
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
            if (!top?.selected || category(top.ep.title) !== category(ref.title) || ref.date && top.ep.date && ref.date !== top.ep.date || (mark(ref.title)?.part || "") !== (mark(top.ep.title)?.part || "")) {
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
      })
    );
    all.disabled = false;
  }
  async function following(ui, open) {
    const { line: line2, el, display, button: button3, guard, tile: tile2, active } = ui;
    display(line2(button3("‹ 返回", ui.back, "accent"), el("h2", "", "我的追剧")));
    const items = await follows();
    if (!active()) return;
    if (!items.length)
      ui.body.append(el("small", "hint", "在分集页点「追剧」，下次可直接从这里打开。"));
    for (const item of items) {
      const label = [sources[item.source], item.auto ? "自动加载" : "手动加载", item.last?.title].filter(Boolean).join(" · ");
      ui.body.append(
        line2(
          tile2(item.show.title, label, () => open(item.source, item.show)),
          button3(
            "取消追剧",
            guard(async () => {
              if (confirm("停止追剧并移除该节目匹配记忆？已缓存弹幕仍保留。")) {
                await saveFollow(item, true);
                following(ui, open);
              }
            }),
            "muted"
          )
        )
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
  function editFollow(ui, box, source, show, prior, done) {
    const { line: line2, el, button: button3, guard, input: input2, status, notice } = ui;
    const check = (label, on) => {
      const text2 = el("label", "playcheck", label), f = el("input");
      f.type = "checkbox";
      f.checked = on;
      text2.prepend(f);
      box.append(text2);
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
        [3, "后续 3 集"]
      ],
      prior?.ahead || 0
    );
    box.append(line2(el("span", "", "提前缓存"), ahead));
    let remember, alias, delta;
    if (status?.video && status.site) {
      remember = check("记住此网站的节目别名和集数差", !!prior?.alias && prior.site === status.site);
      alias = input2("本页的节目名称");
      alias.value = (prior?.site === status.site ? prior.alias : "") || status?.name || show.title;
      delta = input2("集数差");
      delta.type = "number";
      delta.min = -500;
      delta.max = 500;
      delta.value = prior?.site === status.site ? prior.delta || 0 : 0;
      delta.style.maxWidth = "74px";
      const group = line2(alias, delta);
      const sync = () => group.hidden = !remember.checked;
      remember.onchange = sync;
      sync();
      box.append(
        group,
        el("small", "hint", "本页第 1 集对应源站第 2 集时填 1。每条追剧记录可保存一个站点别名。")
      );
    }
    box.append(el("small", "hint", "自动加载只为已追节目查询分集。建议先确认同集的片长和编号一致。"));
    box.append(
      line2(
        button3(
          "保存追剧",
          guard(async () => {
            const data = {
              ...prior,
              source,
              show,
              auto: auto.checked,
              ahead: Number(ahead.value),
              extras: extras.checked
            };
            if (remember?.checked) {
              if (!alias.value.trim() || !delta.validity.valid) throw Error("请检查节目名和集数差");
              Object.assign(data, {
                site: status.site,
                alias: alias.value.trim(),
                delta: Number(delta.value)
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
          "primary"
        ),
        ...prior ? [
          button3(
            "取消追剧",
            guard(async () => {
              await saveFollow(prior, true);
              done(null);
            }),
            "muted"
          )
        ] : []
      )
    );
  }
  async function downloads(ui) {
    const { line: line2, el, display, button: button3, guard, host, active, notice, count: count2 } = ui;
    const list = el("div");
    const labels = {
      waiting: "排队",
      loading: "下载中",
      saving: "写入中",
      done: "已保存",
      failed: "未完成",
      cancelled: "已取消"
    };
    display(
      line2(
        button3("‹ 返回", ui.back, "accent"),
        el("h2", "", "下载任务"),
        button3(
          "取消全部",
          guard(async () => {
            for (const job of await rpc("progress")) await rpc("cancel", { key: job.key });
            notice("已停止等待和下载中的任务");
          }),
          "muted"
        )
      ),
      list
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
          (a, b) => Number(b.state === "loading") - Number(a.state === "loading")
        )) {
          const { source, show, ep, state, done, total: total2, key } = job;
          const block = el("div", "surface"), header = line2(el("h2", "ellipsis", ep.title));
          if (["loading", "waiting"].includes(state))
            header.append(
              button3(
                "取消",
                guard(() => rpc("cancel", { key })),
                "muted"
              )
            );
          if (["failed", "cancelled"].includes(state))
            header.append(
              button3(
                "重试",
                guard(() => rpc("cache", { source, show, ep, refresh: true })),
                "accent"
              )
            );
          const bar = el("progress");
          if (total2) {
            bar.max = total2;
            bar.value = done;
          }
          block.append(
            header,
            el(
              "small",
              "",
              sources[source] + " · " + labels[state] + (total2 ? " · " + done + "/" + total2 + " 段" : "") + " · " + count2(job.count) + " 条"
            )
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

  // panel.js
  var count = (n) => n.toLocaleString("zh-CN");
  function button(label, handler2, style = "") {
    const e = element("button", style, label);
    e.type = "button";
    e.onclick = handler2;
    return e;
  }
  function input(placeholder) {
    const e = element("input");
    e.placeholder = placeholder;
    e.setAttribute("aria-label", placeholder);
    return e;
  }
  function line(...nodes) {
    const e = element("div", "line");
    e.append(...nodes);
    return e;
  }
  function tile(name, details, fn) {
    const e = button("", fn, "tile");
    e.append(element("strong", "", name), element("small", "", details));
    return e;
  }
  var tabs = ["搜节目", "弹幕库", "播放中", "偏好"];
  function createPanel({ send, status, popup, close }) {
    const host = element("div");
    const root = host.attachShadow({ mode: "open" });
    const style = element("style");
    style.textContent = ':host {\n  all: initial;\n  display: block;\n}\n*,\n*::before,\n*::after {\n  box-sizing: border-box;\n}\n[hidden] {\n  display: none !important;\n}\nmain {\n  --bg: #f7f8fe;\n  --paper: white;\n  --ink: #21233e;\n  --sub: #64677d;\n  --edge: #e5e6f2;\n  --accent: #5744d5;\n  --soft: #eceaff;\n  --raised: #2b294b;\n  --tint: #eae6ff;\n  --mint: #dcf9f2;\n  width: 416px;\n  height: 590px;\n  max-width: 100vw;\n  max-height: 100vh;\n  display: flex;\n  position: relative;\n  flex-direction: column;\n  isolation: isolate;\n  overflow: hidden;\n  color-scheme: light;\n  color: var(--ink);\n  text-align: left;\n  font:\n    14px/1.55 "Segoe UI Variable Text",\n    "Segoe UI",\n    "Microsoft YaHei UI",\n    system-ui,\n    sans-serif;\n  background:\n    radial-gradient(ellipse 88% 44% at 0% -4%, var(--tint), transparent),\n    radial-gradient(ellipse 70% 55% at 108% 16%, var(--mint), transparent), var(--bg);\n}\nmain[data-theme="dark"] {\n  color-scheme: dark;\n}\n@media (prefers-color-scheme: dark) {\n  main[data-theme="auto"] {\n    color-scheme: dark;\n  }\n}\n@supports (color: light-dark(white, black)) {\n  main {\n    --bg: light-dark(#f7f8fe, #141522);\n    --paper: light-dark(#ffffffed, #232538);\n    --ink: light-dark(#21233e, #f4f4ff);\n    --sub: light-dark(#64677d, #b1b4c9);\n    --edge: light-dark(#e5e6f2, #36374c);\n    --accent: light-dark(#5744d5, #b6aeff);\n    --soft: light-dark(#ebe9ff, #383361);\n    --tint: light-dark(#e4deff, #38315c);\n    --mint: light-dark(#d6f8f3, #19393e);\n  }\n}\n.floating {\n  height: min(660px, 95vh);\n  max-width: 94vw;\n  border: 1px solid var(--edge);\n  border-radius: 28px;\n  box-shadow:\n    0 22px 75px #13113947,\n    0 4px 12px #1413331f;\n}\n.line {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n}\n.topbar {\n  padding: 17px 20px 14px;\n  gap: 9px;\n}\n.topbar img {\n  width: 34px;\n  height: 34px;\n  filter: drop-shadow(0 4px 6px #5043c626);\n}\nh1,\nh2 {\n  margin: 0;\n  font-weight: 700;\n  line-height: 1.4;\n}\nh1 {\n  font-size: 18px;\n  letter-spacing: 0.6px;\n}\nh2 {\n  font-size: 14px;\n  flex: 1;\n  min-width: 0;\n}\nsmall {\n  font-size: 12px;\n  line-height: 1.55;\n  color: var(--sub);\n  overflow-wrap: anywhere;\n}\n.brand {\n  margin-right: auto;\n  font-size: 11px;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n}\nbutton,\ninput,\nselect {\n  font: inherit;\n  color: inherit;\n  outline-offset: 2px;\n}\nbutton {\n  background: var(--paper);\n  border: 1px solid transparent;\n  font-size: 12px;\n  font-weight: 600;\n  line-height: 1.4;\n  min-height: 32px;\n  border-radius: 13px;\n  padding: 6px 10px;\n  cursor: pointer;\n  white-space: nowrap;\n  transition:\n    background 0.16s,\n    color 0.16s,\n    box-shadow 0.16s,\n    transform 0.16s;\n}\nbutton:hover {\n  background: var(--soft);\n  color: var(--accent);\n}\nbutton:active {\n  transform: scale(0.97);\n}\nbutton:disabled {\n  opacity: 0.52;\n  cursor: default;\n}\nbutton:focus-visible,\nsummary:focus-visible {\n  outline: 2px solid var(--accent);\n}\n.round {\n  border-radius: 50%;\n  width: 32px;\n  height: 32px;\n  padding: 0;\n  display: grid;\n  place-items: center;\n  color: var(--sub);\n  background: color-mix(in srgb, var(--paper) 62%, transparent);\n  position: relative;\n}\n.round:hover {\n  box-shadow: 0 4px 10px #51419618;\n  background: var(--paper);\n}\n.working::after {\n  content: "";\n  width: 9px;\n  height: 9px;\n  position: absolute;\n  top: 0;\n  right: 0;\n  border-radius: 50%;\n  border: 1px solid var(--paper);\n  background: #ff865e;\n}\n.glyph {\n  width: 17px;\n  height: 17px;\n  fill: none;\n  stroke: currentColor;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n  stroke-width: 1.9;\n  flex: none;\n}\ninput:not([type="checkbox"]),\nselect {\n  min-width: 0;\n  flex: 1;\n  height: 38px;\n  border: 1px solid var(--edge);\n  border-radius: 14px;\n  padding: 0 12px;\n  background: var(--paper);\n  font-size: 13px;\n}\ninput:focus,\nselect:focus {\n  outline: 2px solid var(--accent);\n  outline-offset: -1px;\n}\ninput::placeholder {\n  color: var(--sub);\n}\ninput[type="checkbox"],\nprogress {\n  accent-color: var(--accent);\n}\nprogress {\n  width: 100%;\n  height: 8px;\n}\nnav {\n  display: flex;\n  padding: 4px;\n  margin: 0 18px 4px;\n  border: 1px solid color-mix(in srgb, var(--paper) 76%, transparent);\n  border-radius: 21px;\n  background: color-mix(in srgb, var(--paper) 66%, transparent);\n  box-shadow: 0 6px 18px #22205c06;\n}\nnav button {\n  font-size: 13px;\n  color: var(--sub);\n  flex: 1;\n  padding: 0;\n  min-width: 0;\n  min-height: 34px;\n  border-radius: 17px;\n  background: none;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  gap: 5px;\n}\nnav .on,\nnav .on:hover,\n.primary,\n.primary:hover {\n  background: linear-gradient(120deg, #7664f8, #5c4ad8);\n  color: white;\n  box-shadow: 0 4px 11px #4a36d02b;\n}\n.primary {\n  padding: 8px 17px;\n  min-height: 37px;\n}\n.primary:hover {\n  filter: brightness(1.07);\n}\nsection {\n  padding: 14px 18px 24px;\n  flex: 1;\n  min-height: 0;\n  overflow: auto;\n  overscroll-behavior: contain;\n  scrollbar-width: thin;\n  scrollbar-color: var(--edge) transparent;\n}\nsection > .line {\n  margin-bottom: 10px;\n}\n.searchbar {\n  background: var(--paper);\n  color: var(--sub);\n  border-radius: 24px;\n  padding: 4px 5px 4px 15px;\n  border: 1px solid var(--edge);\n  box-shadow: 0 5px 17px #22205708;\n  gap: 0;\n}\n.searchbar:focus-within {\n  border-color: var(--accent);\n  box-shadow: 0 0 0 3px var(--soft);\n}\n.searchbar input[type="search"] {\n  outline: none;\n  border: none;\n  background: none;\n  color: var(--ink);\n  padding: 0 9px;\n}\n.searchbar .primary {\n  border-radius: 19px;\n  min-height: 36px;\n  font-size: 13px;\n  padding: 6px 21px;\n}\n.searchbar + .line {\n  margin: 13px 2px 7px;\n}\n.searchbar + .line button {\n  display: flex;\n  align-items: center;\n  gap: 4px;\n}\n.sources {\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 7px;\n}\n.sources button {\n  border-color: var(--edge);\n  padding: 8px 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  min-height: 37px;\n}\n.sources button::before {\n  content: "";\n  background: var(--dot, #8173f6);\n  border-radius: 50%;\n  display: inline-block;\n  width: 6px;\n  height: 6px;\n  vertical-align: 2px;\n  margin-right: 6px;\n}\n[data-source="iqiyi"] {\n  --dot: #52bf60;\n}\n[data-source="mango"] {\n  --dot: #ff8f3f;\n}\n[data-source="tencent"] {\n  --dot: #3c9ff5;\n}\n[data-source="bili"] {\n  --dot: #ef89ae;\n}\n[data-source="youku"] {\n  --dot: #47c9df;\n}\n[data-source="sohu"] {\n  --dot: #ef6557;\n}\n[data-source="migu"] {\n  --dot: #e370d8;\n}\n.sources button:has(b)::before {\n  display: none;\n}\nbutton b {\n  margin-left: 3px;\n  font-size: 10px;\n  font-variant-numeric: tabular-nums;\n}\n.accent,\n.muted {\n  background: transparent;\n  color: var(--accent);\n  padding: 5px 7px;\n}\n.muted {\n  color: var(--sub);\n}\n.chosen,\n.sources .chosen {\n  background: var(--soft);\n  color: var(--accent);\n  border-color: color-mix(in srgb, var(--accent) 48%, transparent);\n}\n.tile {\n  display: flex;\n  flex-direction: column;\n  align-items: flex-start;\n  text-align: left;\n  gap: 5px;\n  width: 100%;\n  min-width: 0;\n  flex: 1;\n  white-space: normal;\n  border: 1px solid var(--edge);\n  margin: 4px 0;\n  padding: 12px 14px;\n  border-radius: 18px;\n  box-shadow: 0 2px 4px #2e245303;\n}\n.tile:hover {\n  box-shadow: 0 6px 15px #4e39ae0d;\n  border-color: color-mix(in srgb, var(--accent) 42%, transparent);\n}\n.tile strong {\n  font-size: 13px;\n  line-height: 1.55;\n  display: -webkit-box;\n  -webkit-box-orient: vertical;\n  -webkit-line-clamp: 2;\n  overflow: hidden;\n  overflow-wrap: anywhere;\n}\n.tile small {\n  font-weight: 400;\n}\n.tile.match {\n  border-color: color-mix(in srgb, var(--accent) 58%, transparent);\n  background: linear-gradient(125deg, var(--soft), var(--paper));\n  color: var(--accent);\n}\n.match small {\n  color: var(--accent);\n}\n.hint {\n  display: block;\n  margin: 11px 1px;\n  overflow-wrap: anywhere;\n}\n.center {\n  text-align: center;\n  display: block;\n  margin: 5px 0;\n}\nh2.center {\n  font-size: 16px;\n  letter-spacing: 0.6px;\n}\n.art {\n  text-align: center;\n  margin: 16px auto 4px;\n  color: var(--accent);\n  width: 86%;\n}\n.art svg {\n  display: block;\n  width: 100%;\n  height: auto;\n}\n.results > .line:first-child {\n  margin-top: 18px;\n}\n.suggest {\n  display: block;\n  margin: 12px auto;\n  color: var(--accent);\n  background: var(--soft);\n  max-width: 96%;\n  white-space: normal;\n}\n.ellipsis {\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.line span {\n  flex: 1;\n  font-size: 12px;\n  overflow-wrap: anywhere;\n}\n.activeText,\n.quality-best {\n  color: var(--accent);\n  font-weight: bold;\n}\noutput:not(:empty) {\n  position: absolute;\n  bottom: 14px;\n  left: 16px;\n  right: 16px;\n  color: white;\n  background: var(--raised);\n  box-shadow: 0 5px 16px #0002;\n  border-radius: 17px;\n  padding: 12px 16px;\n  overflow-wrap: anywhere;\n  font-size: 13px;\n  pointer-events: none;\n}\n.categories {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 5px;\n  margin: 4px 0 10px;\n}\n.categories button {\n  min-height: 28px;\n  padding: 4px 8px;\n  font-variant-numeric: tabular-nums;\n}\n.context:empty {\n  display: none;\n}\n.context .hint {\n  margin: 8px 0 0;\n  display: block;\n}\n.surface {\n  background: var(--paper);\n  border: 1px solid var(--edge);\n  padding: 13px;\n  border-radius: 18px;\n  margin: 9px 0;\n}\n.surface .line {\n  margin: 6px 0;\n}\n.surface .hint {\n  margin: 6px 0;\n}\n.toolsbox button:not(.chosen, .primary, .accent, .muted) {\n  background: var(--bg);\n}\nsection[data-page="3"] > .line {\n  flex-wrap: wrap;\n}\nsection[data-page="3"] h2 {\n  font-size: 13px;\n}\nsection[data-page="3"] > .line button {\n  padding-inline: 8px;\n}\n@media (max-width: 380px) {\n  nav .glyph,\n  .sources button::before,\n  .brand {\n    display: none;\n  }\n  .topbar {\n    padding-inline: 12px;\n  }\n  section {\n    padding-inline: 10px;\n  }\n  .topbar .round:first-of-type {\n    margin-left: auto;\n  }\n  .line {\n    flex-wrap: wrap;\n  }\n  .line .tile {\n    min-width: 45%;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  * {\n    transition: none !important;\n  }\n}\n\n.setting-group {\n  padding: 13px 14px;\n  margin: 0 0 12px;\n  background: var(--paper);\n  border: 1px solid var(--edge);\n  border-radius: 21px;\n}\n.setting-group .setting-title {\n  color: var(--accent);\n  font-size: 13px;\n  letter-spacing: 0.8px;\n  margin: 1px 0 9px;\n}\n.setting-group > .line {\n  min-height: 37px;\n  gap: 4px;\n  flex-wrap: wrap;\n}\n.setting-group > .line h2 {\n  font-weight: 500;\n}\n.setting-group > .line button:not(.switch) {\n  background: var(--bg);\n  border-radius: 12px;\n  font-size: 12px;\n  padding: 4px 8px;\n  min-height: 29px;\n}\n.setting-group > .line button.chosen {\n  background: var(--soft);\n  border-color: transparent;\n}\n.setting-group > .hint {\n  margin: 6px 0 0;\n}\n.switch {\n  width: 39px;\n  min-height: 23px;\n  height: 23px;\n  padding: 2px;\n  background: color-mix(in srgb, var(--sub) 38%, var(--paper));\n  position: relative;\n}\n.switch::after {\n  content: "";\n  display: block;\n  width: 17px;\n  height: 17px;\n  background: white;\n  border-radius: 50%;\n  box-shadow: 0 1px 5px #1b16343d;\n  transition: transform 0.16s;\n}\n.switch[aria-checked="true"] {\n  background: #705cee;\n}\n.switch[aria-checked="true"]::after {\n  transform: translateX(16px);\n}\n.activity {\n  font-size: 12px;\n  background: var(--soft);\n  color: var(--accent);\n  min-height: 25px;\n  padding: 3px 10px;\n  margin: 4px 18px 0;\n}\n\n.archive > .archive-message:empty,\n.archive-undo:empty {\n  display: none;\n}\n.archive .line {\n  margin: 6px 0;\n  flex-wrap: wrap;\n  gap: 5px;\n}\n.archive .line:first-child {\n  margin-top: 0;\n}\n.archive input[type="search"] {\n  width: 100%;\n  margin: 7px 0;\n}\n.archive-group,\n.archive-settings,\n.archive-empty {\n  margin: 12px 0;\n  padding: 12px 13px;\n  border-radius: 20px;\n  background: var(--paper);\n  border: 1px solid var(--edge);\n}\n.archive-group .line:first-child {\n  margin-bottom: 0;\n}\n.archive-fold {\n  font-size: 14px;\n  flex: 1;\n  text-align: left;\n  padding: 0;\n  min-width: 75px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.archive-source {\n  display: block;\n  margin-bottom: 6px;\n}\n.archive .archive-entry {\n  flex-wrap: nowrap;\n  border-top: 1px solid var(--edge);\n  padding-top: 6px;\n  margin: 3px 0;\n}\n.archive button {\n  padding-inline: 8px;\n}\n.archive .tile {\n  border: none;\n  box-shadow: none;\n  padding: 8px;\n  gap: 4px;\n  min-width: 0;\n}\n.archive .archive-star {\n  font-size: 20px;\n  padding: 3px;\n}\n.archive-undo {\n  background: var(--soft);\n  padding: 5px 10px;\n  border-radius: 14px;\n}\n.archive-danger {\n  color: light-dark(#b22d46, #ff9aaf);\n  background: light-dark(#ffedf1, #3e232e);\n}\n.archive-message,\n.archive-empty {\n  display: block;\n  margin-top: 12px;\n}\n.archive-empty {\n  text-align: center;\n  padding: 30px;\n}\n.archive-settings select {\n  flex: none;\n  max-width: 58%;\n}\n.archive-settings small {\n  display: block;\n  margin: 10px 0;\n}\n\n.playfold {\n  margin: 7px 0;\n  border: 1px solid var(--edge);\n  background: var(--paper);\n  padding: 0 11px;\n  border-radius: 13px;\n}\n.playfold summary {\n  cursor: pointer;\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--accent);\n  padding: 8px 0;\n}\n.playfold[open] {\n  padding-bottom: 10px;\n}\n.playfold[open] > summary {\n  margin-bottom: 9px;\n  border-bottom: 1px solid var(--edge);\n}\n.playfold .line {\n  margin: 5px 0;\n  flex-wrap: wrap;\n}\n.playfold .hint {\n  margin: 7px 0;\n  line-height: 1.7;\n}\n.playfold button,\n.playrows button {\n  font-size: 12px;\n  min-height: 28px;\n  padding: 4px 6px;\n}\n.playfold button:not(.muted, .accent, .chosen) {\n  background: var(--bg);\n}\n.playkeys {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 6px 10px;\n  margin-bottom: 10px;\n}\n.playkeys label,\n.playcheck {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  font-size: 12px;\n}\n.playkeys label {\n  justify-content: space-between;\n}\n.playkeys input:not([type="checkbox"]) {\n  width: 45px;\n  flex: none;\n  height: 30px;\n  text-align: center;\n}\n.playcheck {\n  padding: 5px 0;\n  word-break: break-word;\n  cursor: pointer;\n}\n.playcheck input {\n  flex: none;\n  width: 15px;\n  height: 15px;\n  accent-color: var(--accent);\n}\n.playvalue {\n  flex: 1;\n  min-width: 55px;\n  text-align: center;\n  color: var(--accent);\n  font-size: 13px;\n}\n.playrows .line {\n  gap: 3px;\n  padding: 6px 0;\n  border-bottom: 1px solid var(--edge);\n}\n.playrows .line:hover {\n  background: var(--paper);\n}\n.playrows .line span {\n  overflow-wrap: anywhere;\n}\n.playrows .line .muted:first-child {\n  font-variant-numeric: tabular-nums;\n  padding-left: 0;\n}\n.playfold + .line {\n  margin: 10px 0;\n}\ninput[type="range"]:not([type="checkbox"]) {\n  accent-color: var(--accent);\n  height: 30px;\n}\n\n.floating {\n  width: min(100vw, 460px);\n  max-width: 100vw;\n  height: min(76dvh, 680px, var(--available));\n  max-height: 100dvh;\n  border-radius: 26px 26px 0 0;\n  padding-bottom: env(safe-area-inset-bottom);\n}\nsection { overscroll-behavior: contain; padding-inline: 14px; }\nnav { margin-inline: 12px; }\nnav button, .sources button, .primary, .topbar .round { min-height: 40px; }\n.topbar .round { width: 40px; }\ninput[type=search] { font-size: 16px; }\nbutton { touch-action: manipulation; }\n.sources { grid-template-columns: repeat(6,minmax(0,1fr)); }\n.sources button { grid-column: span 2; }\n.sources button:nth-child(n+4) { grid-column: span 3; }\n@media (orientation: landscape), (max-height: 490px) {\n  .floating { height: var(--available); border-radius: 0; }\n  .topbar { padding-block: 4px; }\n  section { padding-block: 8px 20px; }\n}\n@media (max-width: 380px) {\n  .searchbar { flex-wrap: nowrap; }\n  .topbar { flex-wrap: nowrap; gap: 4px; }\n  .results > .art { max-width: 178px; margin-top: 9px; }\n}\n';
    const panel = element("main", popup ? "popup" : "floating");
    const logo = element("img");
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
      element("h1", "", "弹幕嫁接"),
      element("small", "brand", "v" + chrome.runtime.getManifest().version),
      savedShows,
      queue,
      tool("关闭", "close", close)
    );
    const nav = element("nav"), body = element("section"), toast = element("output");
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
        queue.title = job ? (job.total ? job.done + "/" + job.total + " 段 · " : "") + count(job.count) + " 条 · 查看下载" : "下载任务";
        if (job && toast.textContent.startsWith("正在获取"))
          toast.textContent = "正在获取 · " + queue.title;
        const note = job ? job.total ? "已获取 " + job.done + "/" + job.total + " 段 · " + count(job.count) + " 条" : "正在连接 " + sources[job.source] : "";
        activity.hidden = !note;
        if (note && activity.textContent !== note) activity.textContent = note;
        setTimeout(check, job ? 650 : 2200);
      } catch {
      }
    };
    setTimeout(check, 400);
    root.append(style);
    const styled = Promise.resolve();
    root.append(panel);
    let discovered = false, view = status?.playing ? 2 : 0, epoch = 0, source = "iqiyi", comparison = false, term = "", results = /* @__PURE__ */ new Map(), noticeTimer, prefs;
    const display = (...nodes) => body.replaceChildren(...nodes);
    const notice = (s) => {
      toast.textContent = s;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => toast.textContent = "", 3800);
    };
    const guard = (fn) => async (...a) => {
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
        el: element,
        prefs,
        back: () => route(view)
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
        })
      );
      prefs = await preferences();
      if (ticket !== epoch) return;
      panel.dataset.theme = prefs.theme;
      display(element("small", "hint", "读取中…"));
      await guard([search, library, playing, settings][i])(ticket);
    }
    async function search(ticket) {
      const subs = await follows();
      if (ticket !== epoch) return;
      const q = input("输入节目名、BV 号或 ss 号");
      q.value = term;
      const submit = button("搜索", () => run2(q.value), "primary");
      q.type = "search";
      q.oninput = () => {
        if (!q.value) run2("");
      };
      const form = line(q, submit), chips = element("div", "sources"), rows = element("div", "results");
      form.classList.add("searchbar");
      form.prepend(icon("search"));
      const compare = button("全网比源", () => {
        comparison = !comparison;
        if (q.value.trim()) run2(q.value);
        else draw();
      });
      compare.prepend(icon("compare"));
      const caption = line(element("h2", "", "选择来源"), compare);
      const hint = status?.video ? status?.name || "" : "";
      let autoOpen = false;
      q.addEventListener("input", () => autoOpen = false);
      const context2 = element("div", "context");
      display(form, caption, chips, context2, rows);
      q.onkeydown = (e) => {
        if (e.key === "Enter" && !e.isComposing) run2(q.value);
      };
      function draw() {
        if (epoch !== ticket) return;
        q.placeholder = "输入剧名或综艺名";
        q.setAttribute("aria-label", "节目名称");
        context2.replaceChildren();
        if (source === "sohu") context2.append(element("small", "hint", "搜狐搜名不稳定，也可输入专辑 ID"));
        if (source === "youku" || source === "migu")
          context2.append(element("small", "hint", "可搜索和选集，获取弹幕需在偏好中连接兼容服务"));
        if (source === "ddp")
          context2.append(element("small", "hint", "请先在偏好中连接弹弹play 兼容服务"));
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
                if (q.value.trim() !== term || !results.has(k)) run2(q.value);
                else draw();
              },
              k === source ? "chosen" : ""
            );
            b.dataset.source = k;
            b.setAttribute("aria-pressed", String(k === source));
            if (comparison && a !== void 0)
              b.append(element("b", "", Array.isArray(a) ? a.length : a === null ? "…" : "!"));
            return b;
          })
        );
        const list = results.get(source);
        if (list === void 0) {
          const art = artwork();
          rows.replaceChildren(
            ...subs.length ? [
              line(
                element("h2", "", "继续追剧"),
                button("全部", () => savedShows.click(), "accent")
              ),
              ...subs.slice(0, 2).map(
                (item) => tile(
                  item.show.title,
                  sources[item.source] + " · " + (item.last?.title || "查看分集"),
                  () => episodes(item.source, item.show)
                )
              )
            ] : [
              art,
              element("h2", "center", "让弹幕跟着你走"),
              element(
                "small",
                "center",
                status?.video ? "搜到节目后，点选分集即可加载到当前视频" : "先缓存，再到视频页点「弹」加载"
              )
            ]
          );
          if (hint && !term)
            rows.append(button("识别到「" + hint + "」 · 点击搜索", () => run2(hint), "suggest"));
          return;
        }
        if (list === null) {
          rows.replaceChildren(element("small", "hint", "正在查询 " + sources[source] + "…"));
          return;
        }
        if (!Array.isArray(list) || !list.length) {
          rows.replaceChildren(
            element(
              "small",
              "hint",
              Array.isArray(list) ? "没有匹配节目，可切换来源或试试不带季数的剧名" : list
            ),
            button("重试", () => run2(term), "accent")
          );
          return;
        }
        rows.replaceChildren(
          element("small", "hint", sources[source] + "  ·  " + list.length + " 个结果")
        );
        const sorted = [...list].sort(
          (a, b) => Number(sameShow(b.title, suggest(term) || term)) - Number(sameShow(a.title, suggest(term) || term))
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
            tile(
              s.title,
              sources[source] + (s.video ? "  ·  单集" : "  ·  查看分集"),
              () => episodes(source, s)
            )
          );
      }
      function run2(value) {
        const keyword = value.trim();
        if (comparison && /^https?:/i.test(keyword)) comparison = false;
        q.value = keyword;
        if (keyword !== term) results = /* @__PURE__ */ new Map();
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
          for (const key of comparison && !/^https?:/i.test(keyword) ? Object.keys(sources) : [source]) {
            if (map.get(key) === null || Array.isArray(map.get(key)) && map.get(key).length)
              continue;
            map.set(key, null);
            searchShows(keyword, (query2) => rpc("search", { source: key, q: query2 })).then(
              (a) => map.set(key, a),
              (e) => map.set(key, e.message)
            ).finally(() => {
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
        run2(hint);
      } else draw();
    }
    async function episodes(src, show) {
      const token = ++epoch;
      source = src;
      const back = button("‹ 返回", () => route(0), "accent");
      display(back, element("small", "hint", "获取分集…"));
      await guard(async () => {
        let eps, cache;
        try {
          [eps, cache] = await Promise.all([rpc("list", { source: src, show }), rpc("library")]);
          if (!eps.length) throw Error("没有找到可用分集");
        } catch (e) {
          if (epoch === token)
            display(
              back,
              element("small", "hint", e.message),
              button("重新获取", () => episodes(src, show), "accent")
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
        const rows = element("div"), filter = input("筛选期数、日期或标题");
        let active = "全部";
        const categories = element("div", "categories");
        const kinds = classifyEpisodes(eps);
        eps.sort((a, b) => Number(kinds.get(a) !== "正片") - Number(kinds.get(b) !== "正片"));
        const counts = /* @__PURE__ */ new Map([["全部", eps.length]]);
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
        const box = element("div", "surface toolsbox");
        box.hidden = true;
        let mode = "";
        const toggle2 = (key2, fn) => {
          box.replaceChildren();
          mode = mode === key2 ? "" : key2;
          box.hidden = !mode;
          if (mode) fn();
        };
        const follow2 = button(
          sub ? "已追剧" : "＋ 追剧",
          () => toggle2("follow", () => {
            editFollow(context(token), box, src, show, sub, (item) => {
              mode = "";
              box.hidden = true;
              sub = item;
              follow2.textContent = sub ? "已追剧" : "＋ 追剧";
              follow2.classList.toggle("chosen", !!sub);
            });
          }),
          sub ? "chosen" : "accent"
        );
        const schedule2 = guard(async (targets) => {
          const n = await rpc("queue", { source: src, show, episodes: targets });
          notice(n ? "已加入 " + n + " 集 · 右上角查看下载" : "已缓存或没有更多待下载分集");
          mode = "";
          box.hidden = true;
        });
        const batch = button(
          "批量缓存",
          () => toggle2("batch", () => {
            const list = visible(), anchor = ranked.find((x) => x.selected)?.ep || original.find((x) => x.id === sub?.last?.id) || original.find(
              (x) => x.id === playingNow?.ep?.id && playingNow.source === src && playingNow.show.id === show.id
            );
            const targets = anchor ? upcoming(original, anchor, 3, sub?.extras) : list.filter((e) => !saved.has(key(e))).slice(0, 3);
            const start = input("起始"), end = input("结束");
            for (const field of [start, end]) {
              field.type = "number";
              field.min = 1;
              field.max = 9999;
            }
            box.append(
              element(
                "small",
                "hint",
                anchor ? "从「" + anchor.title + "」之后开始" : "将按筛选结果的顺序缓存"
              ),
              button(
                (anchor ? "缓存后续 " : "缓存前 ") + targets.length + " 集",
                () => schedule2(targets),
                "chosen"
              ),
              element("small", "hint", "按期数或集数指定范围，沿用当前分类。无编号时按列表序号。"),
              line(
                start,
                end,
                button(
                  "加入下载",
                  () => {
                    if (!start.value || !end.value || !start.validity.valid || !end.validity.valid || +start.value > +end.value)
                      return notice("请填写正确的集数范围");
                    const targets2 = list.filter((x, i) => {
                      const n = mark(x.title)?.n ?? i + 1;
                      return n >= +start.value && n <= +end.value;
                    });
                    if (targets2.length > 10 && !confirm("下载 " + targets2.length + " 条分集弹幕？"))
                      return;
                    schedule2(targets2);
                  },
                  "primary"
                )
              )
            );
          })
        );
        const compare = button(
          "比同集",
          () => toggle2("compare", () => {
            const sel = element("select");
            sel.setAttribute("aria-label", "选择比较分集");
            for (const [i, x] of eps.entries()) {
              const opt = element("option", "", x.title);
              opt.value = i;
              opt.selected = x.id === ranked[0]?.ep.id;
              sel.append(opt);
            }
            box.append(
              element("small", "hint", "选择基准分集，按节目名检索其他来源。"),
              line(
                sel,
                button(
                  "查找同集",
                  () => openPage(
                    (ui) => compareSources(
                      { ...ui, back: () => episodes(src, show) },
                      show,
                      src,
                      eps[+sel.value]
                    )
                  ),
                  "primary"
                )
              )
            );
          })
        );
        const join = button(
          "发现上下集 · 拼接",
          () => toggle2("join", () => {
            const field = input("下集起点（秒）");
            field.type = "number";
            field.step = "0.1";
            field.value = pair.at;
            box.append(
              element("small", "hint", pair.first.title + " ＋ " + pair.second.title),
              element("small", "hint", "下集起点（秒） · 预计 " + clock(pair.at)),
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
                      mode: "replace"
                    });
                    const result = await send({
                      action: "select",
                      source: src,
                      show,
                      ep: pair.second,
                      mode: "join",
                      joinAt
                    });
                    notice("已拼接 " + count(result.n) + " 条弹幕");
                  }),
                  "primary"
                )
              )
            );
          }),
          "chosen"
        );
        const key = (ep) => safeId(src, show.id, ep.id);
        const visible = () => eps.filter((e) => {
          if (active !== "全部" && kinds.get(e) !== active) return false;
          const f = filter.value.trim();
          return /^\d{1,3}$/.test(f) && mark(e.title) ? +f === mark(e.title).n : e.title.includes(f) || !!e.date?.includes(f);
        });
        const cacheEp = async (ep) => {
          const id = await rpc("cache", { source: src, show, ep });
          saved.add(id);
          draw();
          return id;
        };
        let choice = 0;
        const select = (ep, mode2) => guard(async () => {
          const turn = ++choice;
          notice("正在获取 " + ep.title);
          if (status?.video) {
            const r = await send({ action: "select", source: src, show, ep, mode: mode2 });
            if (turn !== choice || epoch !== token) return;
            if (mode2 === "replace") afterPlay({ source: src, show, ep }, original).catch(() => {
            });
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
            element(
              "small",
              "hint",
              a.length + " 集 · " + (status?.video ? "点击装填，＋叠加，接 按当前时间拼接" : "点击选集存入弹幕库")
            )
          );
          const highlights = new Map(ranked.map((x) => [x.ep, x]));
          const ordered2 = [
            ...ranked.map((x) => x.ep).filter((ep) => a.includes(ep)),
            ...a.filter((ep) => !highlights.has(ep))
          ];
          for (const ep of ordered2) {
            const match = highlights.get(ep);
            const hit = match?.selected;
            const b = tile(
              ep.title,
              (match ? (hit ? certain ? "当前页推荐" : "建议核对" : "可能匹配") + " · " + match.reasons.join(" · ") + " · " : ep.date ? ep.date + " · " : "") + (saved.has(key(ep)) ? "已缓存" : ep.duration ? clock(ep.duration) : sources[src]),
              select(ep, "replace")
            );
            if (hit) b.classList.add("match");
            const group = line(b);
            if (status?.video) {
              const plus = button("＋", select(ep, "overlay")), append = button("接", select(ep, "join"));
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
          line(back, element("h2", "ellipsis", show.title), follow2),
          line(filter, batch, compare),
          ...pair ? [join] : [],
          box,
          categories,
          rows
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
      if (ticket !== epoch) return;
      const save2 = guard(async (change) => {
        const scroll = body.scrollTop;
        await chrome.storage.local.set({ prefs: { ...await preferences(), ...change } });
        if (ticket === epoch) {
          await route(3);
          body.scrollTop = scroll;
        }
      });
      const section = (label, ...nodes) => {
        const box = element("div", "setting-group");
        box.append(element("h2", "setting-title", label), ...nodes);
        return box;
      };
      const options = (name, key, choices) => line(
        element("h2", "", name),
        ...choices.map(
          ([v, t]) => button(t, () => save2({ [key]: v }), prefs[key] === v ? "chosen" : "")
        )
      );
      display(
        section(
          "外观与排版",
          options("主题", "theme", [
            ["auto", "系统"],
            ["light", "浅色"],
            ["dark", "深色"]
          ]),
          options("密度", "density", [
            [0, "清爽"],
            [1, "标准"],
            [2, "满屏"],
            [3, "自适应"]
          ]),
          options("折叠", "fold", [
            [0, "关"],
            [8, "8 秒"],
            [30, "30 秒"],
            [120, "2 分"],
            [300, "5 分"]
          ]),
          options("字号", "font", [
            [17, "小"],
            [22, "中"],
            [28, "大"]
          ])
        )
      );
      const behavior = section("观看习惯");
      body.append(behavior);
      for (const [key, label] of [
        ["fuzzy", "相似弹幕合并"],
        ["safe", "避开底部字幕"],
        ["auto", "同页自动续集"],
        ["discover", "打开面板自动搜剧名"]
      ]) {
        const sw = button("", () => save2({ [key]: !prefs[key] }), "switch");
        sw.setAttribute("role", "switch");
        sw.setAttribute("aria-label", label);
        sw.setAttribute("aria-checked", String(!!prefs[key]));
        behavior.append(line(element("h2", "", label), sw));
      }
      behavior.append(element("small", "hint", "自动识别仅发送节目名到当前来源，可随时关闭。"));
      const safety = section("内容过滤");
      body.append(safety);
      safety.append(
        line(
          ...filters.map(
            ([name], i) => button(
              name,
              () => save2({
                packs: prefs.packs.includes(i) ? prefs.packs.filter((n) => n !== i) : [...prefs.packs, i]
              }),
              prefs.packs.includes(i) ? "chosen" : ""
            )
          )
        )
      );
      const styleBox = section("显示区域");
      body.append(styleBox);
      renderPlaybackSettings({ ...context(ticket), save: save2, body: styleBox });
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

  // screen.js
  function primary() {
    return [...document.querySelectorAll("video")].sort(
      (a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight
    )[0];
  }
  function attach() {
    const host = element("div");
    host.id = "graft-view";
    host.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483646;display:block";
    const root = host.attachShadow({ mode: "closed" });
    document.documentElement.append(host);
    const stage = element("div", "stage"), canvas = element("canvas"), pen = canvas.getContext("2d");
    const css = element("style");
    css.textContent = "*{box-sizing:border-box} .stage{position:absolute;overflow:hidden} canvas{display:block;width:100%;height:100%} button,.hint{font:600 12px/1.5 system-ui,sans-serif;border:0;border-radius:9px;background:#102929ee;color:white;padding:6px 10px;pointer-events:auto;cursor:pointer}button:hover{background:#0b695c} .dock,.inspect,.hint{position:absolute;display:flex;align-items:center;gap:4px;padding:4px;border:1px solid #ffffff23;border-radius:13px;backdrop-filter:blur(12px);background:#102929e8} .dock{left:14px;bottom:62px} .dock button{background:transparent;color:#c8ffea} .dock button:hover{background:#ffffff24} .inspect{pointer-events:auto;z-index:4}.inspect button:first-child{background:#087969}.hint{bottom:102px;left:14px;max-width:85%;padding:8px 12px;pointer-events:none}.pin{position:absolute;bottom:29px;width:14px;height:14px;border-radius:50%;padding:0;background:#7affcd;border:2px solid #fff;box-shadow:0 0 9px #35ffc4;transform:translateX(-50%)}[hidden]{display:none!important}.pane{position:absolute;left:18px;top:2vh;pointer-events:auto;z-index:8}";
    css.textContent += ".dock,.inspect,.hint{border-radius:20px;background:linear-gradient(110deg,#242141ee,#16162ce8);backdrop-filter:blur(22px);box-shadow:0 8px 35px #110c332e;padding:6px;gap:2px;color:#eeeefe;max-width:94%;flex-wrap:wrap}.dock button,.inspect button{color:#f4f3ff;border-radius:16px;padding:7px 10px}.dock button:first-child,.inspect button:first-child{background:#7261ef;color:white}.dock button:hover{background:#6858d2}.recovery{pointer-events:auto;bottom:12%;font:13px system-ui;padding-left:14px}.hint{padding:10px 15px}.pin{background:#897aff;box-shadow:0 0 12px #bbadff}.pane{left:min(3vw,24px)}";
    const dock = element("div", "dock"), pins = element("div"), hint = element("div", "hint"), inspect = element("div", "inspect");
    hint.hidden = inspect.hidden = true;
    stage.append(canvas, pins, dock, hint, inspect);
    root.append(css, stage);
    positionSheet(host, root);
    let video, src, panel, meta, raw = [], lines = [], ticket = 0, offset = 0, prefs, frame = 0, lastMove = 0, alt = false, flashTimer, chart = { bins: [], pins: [] }, savedDuration, hit = [], mapKey, seasonKey;
    let width = 0, height = 0, lanes = [], cursor = 0, prior = -100, lastSize = 0;
    const flash = (s) => {
      hint.textContent = s;
      hint.hidden = false;
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => hint.hidden = true, 2700);
    };
    const safe = (fn) => async (...a) => {
      try {
        return await fn(...a);
      } catch (e) {
        flash(e.message);
      }
    };
    function control(name, fn, style = "") {
      const b = element("button", style, name);
      b.onclick = safe(fn);
      return b;
    }
    function hide() {
      panel?.remove();
      panel = null;
    }
    let map = { rate: 1, offset: 0, cuts: [] }, scoped = {}, history = [], undoWord, hidden = false, held = false, pointer = {}, blocked, clean = [], seasonOffset = 0, originalSite, combination = [], watchedKeys = [];
    const clockNow = () => commentTime(map, video.currentTime);
    const protect = () => prefs.packs.includes(0);
    const visibility = () => {
      hidden = !hidden;
      inspect.hidden = true;
      tools();
      lastMove = performance.now();
    };
    function toggle2() {
      if (panel) return hide();
      panel = createPanel({
        send: (x) => command(x),
        status: { ...pageInfo(document, primary()), playing: !!meta },
        close: hide
      });
      panel.className = "pane";
      root.append(panel);
    }
    function tools() {
      dock.replaceChildren(
        control("弹幕嫁接", toggle2),
        control("‹", () => step(-1)),
        control("−", () => shift(-0.5)),
        control((offset > 0 ? "+" : "") + offset.toFixed(1) + "s", () => shift(-offset)),
        control("+", () => shift(0.5)),
        control(hidden ? "恢复" : "隐藏", visibility),
        control(["清爽", "标准", "满屏", "自适应"][prefs.density], density),
        control("›", () => step(1)),
        control("停止", stop)
      );
    }
    function refresh() {
      prior = -100;
      const keys = scopeKeys(meta);
      blocked = blockedBy({
        ...prefs,
        block: [...prefs.block, ...scoped[keys.episode] || [], ...scoped[keys.season] || []]
      });
      clean = raw.filter((x) => !blocked(x[1]));
      lines = summarize(clean, { ...prefs, block: [], packs: [] });
      savedDuration = null;
      tools();
    }
    async function update2(fields) {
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
    const density = () => update2({ density: (prefs.density + 1) % 4 });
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
        rpc("archiveFlags", { keys: watchedKeys, watched: true }).catch(() => {
        });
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
      const id = args.key || await rpc("cache", args);
      const entry2 = await rpc("get", { key: id });
      const key = safeId(location.origin, entry2.meta.source, entry2.meta.show.id);
      const timingKey = safeId(key, id, Number.isFinite(v.duration) ? Math.round(v.duration) : 0);
      const data = await chrome.storage.local.get([
        key,
        timingKey,
        ...Object.values(scopeKeys(entry2.meta))
      ]);
      const config = await preferences();
      if (my !== ticket || v !== primary() || url !== v.currentSrc)
        throw Error("视频或选择已变更，本次装填取消");
      if (meta && video === v && ["join", "overlay"].includes(args.mode)) {
        raw = mix(raw, entry2.lines, args.mode === "join" ? args.joinAt ?? v.currentTime : null);
        combination.push({
          key: id,
          mode: args.mode,
          ...args.mode === "join" ? { at: args.joinAt ?? v.currentTime } : {}
        });
        watchedKeys.push(id);
        meta = { ...meta, ep: { ...meta.ep, title: meta.ep.title + " + " + entry2.meta.ep.title } };
      } else {
        meta = entry2.meta;
        raw = entry2.lines;
        seasonKey = key;
        mapKey = timingKey;
        seasonOffset = Number(data[key]) || 0;
        const saved = data[mapKey];
        inherited = !saved || Array.isArray(saved) && !saved.length;
        map = timeline(
          saved && !Array.isArray(saved) ? saved : { offset: seasonOffset, cuts: saved || [] }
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
      const my = ++ticket, v = primary(), url = v?.currentSrc;
      const current = key ? (await rpc("get", { key })).meta : meta;
      if (!current || current.source === "local") throw Error("请先选择在线节目");
      const { source, show } = current;
      const items = await rpc("list", { source, show }), ep = neighbor(items, current.ep.id, inc);
      if (my !== ticket) return;
      if (!ep) throw Error("找不到相邻正片，请在列表中选择");
      if (automatic && !matchesPage(pageInfo(document, v), show, ep)) return;
      const result = await load({ source, show, ep }, v, url);
      afterPlay({ source, show, ep }, items).catch(() => {
      });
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
      const t = video.currentTime, at = clockNow(), keys = scopeKeys(meta);
      const stars = scoped[keys.stars] || [];
      switch (m.action) {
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
            combination
          };
        case "restoreMix": {
          const now = ticket;
          if (!Array.isArray(m.items) || !m.items.length || m.items.length > 20)
            throw Error("组合最多 20 个额外片段");
          const base = await rpc("get", { key: meta.key, peek: true });
          let joined = base.lines;
          let label = base.meta.ep.title;
          for (const item of m.items) {
            if (!["join", "overlay"].includes(item.mode) || typeof item.key !== "string" || item.mode === "join" && (!Number.isFinite(item.at) || item.at < 0 || item.at >= v.duration))
              throw Error("请检查片段的类型和拼接时间");
            const entry2 = await rpc("get", { key: item.key, peek: true });
            joined = mix(joined, entry2.lines, item.mode === "join" ? item.at : null);
            label += " + " + entry2.meta.ep.title;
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
            rows: page.rows.map(([s, text2]) => [s, text2, Math.abs(s - at) < 0.75])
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
          const next = ruleWords(undo ? words.filter((t2) => t2 !== undoWord.str) : [...words, m.str]);
          undoWord = undo ? null : { str: m.str, key };
          if (!key) return update2({ block: next });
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
          apply(() => command({ action: "block", str }))
        ),
        control(
          "收藏",
          apply(() => command({ action: "star", t: item.t, str }))
        ),
        control(
          "折叠",
          apply(() => update2({ force: [...prefs.force, str] }))
        ),
        control(
          "复制",
          apply(() => navigator.clipboard.writeText(str))
        ),
        control("×", () => inspect.hidden = true)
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
            "pin"
          );
          pin.style.left = Math.max(2, Math.min(98, p.at / video.duration * 100)) + "%";
          pin.title = p.tip;
          pin.onpointerenter = () => flash(p.tip);
          pins.append(pin);
        }
      }
      const max = Math.max(1, ...chart.bins), step2 = width / 72;
      chart.bins.forEach((n, i) => {
        pen.fillStyle = i * step2 < width * video.currentTime / video.duration ? "#7af7cc" : "#ffffff7f";
        pen.fillRect(i * step2, height - 22, Math.max(1, step2 - 2), -Math.sqrt(n / max) * 16);
      });
    }
    function launch(at, size2, tracks, speed) {
      while (cursor < lines.length && lines[cursor][0] <= at) {
        const [t, str, c, mode, n] = lines[cursor++];
        let lane = lanes.findIndex((track) => !track.length || track.at(-1).tail < t);
        if (lane < 0) continue;
        const label = str + (n > 1 ? "  ×" + n : ""), w = Math.ceil(pen.measureText(label).width) + 18;
        lanes[lane].push({ t, text: str, label, w, c, n, tail: t + (w + 18) / speed });
      }
    }
    function renderComments() {
      const size2 = Math.round(prefs.font * (document.fullscreenElement ? 1.15 : 1));
      const speed = Math.max(90, width / 9) / Math.sqrt(Math.max(1, video.playbackRate));
      const at = clockNow();
      const slot = Math.floor(at / 4) * 4;
      const freq = (indexAt(lines, slot + 4) - indexAt(lines, slot - 2)) / 6;
      const fraction = Math.min(
        prefs.portion / 100,
        prefs.safe ? 0.82 : 1,
        [0.33, 0.72, 1, freq >= 18 ? 0.42 : freq >= 8 ? 0.58 : 0.8][prefs.density]
      );
      const tracks = Math.max(1, Math.floor((height - 10) * fraction / (size2 + 11)));
      pen.font = "600 " + size2 + "px system-ui,sans-serif";
      pen.textBaseline = "middle";
      if (at < prior || at - prior > 1 || tracks !== lanes.length || lastSize !== size2) {
        lanes = Array.from({ length: tracks }, () => []);
        cursor = indexAt(lines, at - width / speed - 2);
      }
      lastSize = size2;
      prior = at;
      launch(at, size2, tracks, speed);
      hit = [];
      const alpha = prefs.opacity / 100 * (prefs.pauseFade && video.paused ? 0.34 : 1);
      const space = Math.max(0, height * (prefs.safe ? 0.82 : 1) - tracks * (size2 + 11));
      const origin = prefs.area === "center" ? space / 2 : prefs.area === "bottom" ? space : 0;
      lanes.forEach((track, i) => {
        const y = origin + 8 + i * (size2 + 11);
        while (track.length && (at - track[0].t) * speed > width + track[0].w) track.shift();
        for (const item of track) {
          const x = width - (at - item.t) * speed;
          pen.globalAlpha = alpha * (prefs.avoidMouse && Math.abs(pointer.y - y) < 55 && pointer.x > x - 33 && pointer.x < x + item.w + 33 ? 0.16 : 1);
          hit.push({ ...item, x, y, h: size2 + 6 });
          if (item.n > 1) {
            pen.fillStyle = "#062f31e6";
            pen.beginPath();
            pen.roundRect(x, y, item.w, size2 + 6, 18);
            pen.fill();
            pen.fillStyle = "#9affd5";
          } else {
            pen.strokeStyle = "#000c";
            pen.lineWidth = 3;
            pen.lineJoin = "round";
            pen.strokeText(item.label, x + 9, y + size2 / 2 + 3);
            pen.fillStyle = "#" + item.c.toString(16).padStart(6, "0");
          }
          pen.fillText(item.label, x + 9, y + size2 / 2 + 3);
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
      const w = Math.floor(rect.width), h = Math.floor(rect.height);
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
        (a) => e.clientX - b.x >= a.x && e.clientX - b.x < a.x + a.w && e.clientY - b.y >= a.y && e.clientY - b.y < a.y + a.h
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
      true
    );
    canvas.onclick = (e) => {
      const a = over(e), b = canvas.getBoundingClientRect();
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
    window.addEventListener("blur", () => alt = false);
    document.addEventListener("fullscreenchange", () => {
      const fs = document.fullscreenElement;
      if (fs?.tagName !== "VIDEO") (fs || document.documentElement).append(host);
    });
    let pending = false, choice, choiceTimer;
    function clearChoice() {
      choice?.remove();
      clearTimeout(choiceTimer);
    }
    function promptChange(text2, v) {
      clearChoice();
      choice = element("div", "dock recovery");
      choice.append(
        element("span", "", text2),
        control("继续原集", () => {
          if (v !== primary()) return;
          bind(v);
          prior = -100;
          clearChoice();
        }),
        control("重新选集", () => {
          stop();
          hide();
          toggle2();
        }),
        control("×", stop)
      );
      root.append(choice);
      choiceTimer = setTimeout(stop, 2e4);
    }
    async function changeVideo() {
      if (!meta || pending) return;
      const v = primary();
      if (!v?.currentSrc || v === video && src === v.currentSrc) return;
      const next = v.currentSrc, old = meta, my = ticket;
      const current = () => my === ticket && v === primary() && v.currentSrc === next;
      pending = true;
      try {
        for (const ms of [850, 1250, 1900]) {
          await new Promise((r) => setTimeout(r, ms));
          if (!current()) return;
          const info = pageInfo(document, v);
          const sameDuration = info.duration && originalSite.duration && Math.abs(info.duration - originalSite.duration) < 4;
          if (sameDuration && info.title === originalSite.title && info.episode === originalSite.episode && info.name === originalSite.name && info.date === originalSite.date || matchesPage(info, old.show, old.ep) && (!old.ep.duration || sameDuration)) {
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
          if (ep && matchesPage(page, old.show, ep) && (!page.date || !ep.date || page.date === ep.date)) {
            await load({ source: old.source, show: old.show, ep, automatic: true }, v, next);
            afterPlay({ ...old, ep }, items).catch(() => {
            });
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
      panelOpen: () => !!panel,
      key: safe((k) => {
        if (k === "k") return toggle2();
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
      })
    };
  }

  // mobile/main.js
  var player;
  var launcher;
  var button2;
  var manual = 0;
  var app = () => player ??= attach();
  var primary2 = () => [...document.querySelectorAll("video")].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  function toggle() {
    manual++;
    app().key("k");
  }
  try {
    if (typeof GM_registerMenuCommand === "function") {
      GM_registerMenuCommand("弹幕嫁接 · 打开或收起", toggle);
      GM_registerMenuCommand("弹幕嫁接 · 显示或隐藏弹幕", () => player?.key("h"));
    }
  } catch (error) {
    console.warn("弹幕嫁接菜单不可用", error);
  }
  function update() {
    const video = primary2();
    const watch = /^(www\.)?showkan\.com$/.test(location.hostname) && location.pathname.startsWith("/watch/");
    if (!video && !launcher && !watch) return;
    if (!launcher) {
      launcher = document.createElement("div");
      const shadow = launcher.attachShadow({ mode: "closed" });
      button2 = document.createElement("button");
      button2.textContent = "弹";
      button2.ariaLabel = "打开弹幕嫁接";
      button2.style.cssText = "all:initial;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:linear-gradient(140deg,#867aff,#5037cf);color:white;font:600 17px system-ui;box-shadow:0 3px 18px #36236d50;touch-action:manipulation;cursor:pointer";
      button2.onclick = (e) => {
        if (e.isTrusted) toggle();
      };
      shadow.append(button2);
      launcher.style.cssText = "all:initial;position:fixed;z-index:2147483645;right:max(10px,env(safe-area-inset-right));bottom:max(18%,env(safe-area-inset-bottom));";
    }
    const fs = document.fullscreenElement;
    const parent = fs && fs.tagName !== "VIDEO" ? fs : document.documentElement;
    if (launcher.parentNode !== parent) parent.append(launcher);
    const visible = watch || video && video.clientWidth >= 140 && video.clientHeight >= 78;
    launcher.style.setProperty("display", visible && !player?.panelOpen() ? "block" : "none", "important");
  }
  document.addEventListener("fullscreenchange", update);
  update();
  setInterval(update, 1200);
  var attempted = /* @__PURE__ */ new WeakMap();
  async function follow(video) {
    if (!video || player || manual || video.paused || video !== primary2()) return;
    const src = video.currentSrc;
    if (!src || attempted.get(video) === src) return;
    attempted.set(video, src);
    const current = () => !manual && video === primary2() && !video.paused && video.currentSrc === src;
    const items = await follows();
    if (items.some((x) => x.auto) && current()) await startFollow(video, app, items, current);
  }
  var schedule = (video) => setTimeout(() => follow(video).catch(() => {
  }), 550);
  document.addEventListener("playing", (e) => {
    if (e.target instanceof HTMLVideoElement) {
      update();
      schedule(e.target);
    }
  }, true);
  schedule(primary2());
})();
