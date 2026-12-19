import { row, decodeFile, mark, sameShow } from "./core.js";
import { segments } from "./transfer.js";
const text = (s) =>
  String(s || "")
    .replace(/<[^>]+>|<<<|>>>/g, "")
    .replace(/&amp;/g, "&")
    .trim();
const secs = (s) =>
  String(s || 0)
    .split(":")
    .reduce((x, y) => x * 60 + (+y || 0), 0);
const entry = (id, title, duration = 0) => ({
  id: String(id || ""),
  title: text(title),
  duration: secs(duration),
});
const unique = (a) => [...new Map(a.filter((x) => x.id && x.title).map((x) => [x.id, x])).values()];
const postOrigins = [
  [
    "https://pbaccess.video.qq.com/trpc.videosearch.mobile_search.MultiTerminalSearch/MbSearch",
    "https://v.qq.com",
  ],
  [
    "https://pbaccess.video.qq.com/trpc.universal_backend_service.page_server_rpc.PageServer/GetPageData",
    "https://v.qq.com",
  ],
  ["https://jadeite.migu.cn/search/v3/open-search", "https://www.miguvideo.com"],
];
let ruleSetup;
function setupRequests() {
  // Only this extension's own three program lookup endpoints. Never touch tab traffic.
  return (ruleSetup ??= chrome.declarativeNetRequest
    .updateSessionRules({
      removeRuleIds: [1, 2, 3],
      addRules: postOrigins.map(([endpoint, origin], i) => ({
        id: i + 1,
        condition: {
          urlFilter: "|" + endpoint + (i === 2 ? "|" : "?"),
          isUrlFilterCaseSensitive: true,
          initiatorDomains: [chrome.runtime.id],
          requestMethods: ["post"],
          resourceTypes: ["xmlhttprequest"],
        },
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "Origin", operation: "set", value: origin },
            { header: "Referer", operation: "set", value: origin + "/" },
          ],
        },
      })),
    })
    .catch((error) => {
      ruleSetup = undefined;
      throw error;
    }));
}
async function request(url, params, body, signal) {
  if (body && postOrigins.some(([endpoint]) => endpoint === url)) await setupRequests();
  const u = new URL(url);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const r = await fetch(u, {
    credentials: "omit",
    redirect: "error",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    ...(body
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(u.hostname === "jadeite.migu.cn" ? { appid: "miguvideo" } : {}),
          },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!r.ok) throw Error(u.hostname + " 返回 " + r.status);
  return r;
}
const get = async (...args) => (await request(...args)).json();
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
    osShortName: "win10",
  });
  return r.data.templates
    .flatMap(
      (t) => t.intentAlbumInfos || ([101, 102, 103].includes(+t.template) ? [t.albumInfo] : []),
    )
    .filter((a) => a?.qipuId);
}
const iqiyi = {
  async search(q) {
    return unique((await albums(q)).map((a) => entry(a.qipuId, a.title)));
  },
  async list(show) {
    const results = await albums(show.title);
    const a = results
      .filter((x) => String(x.qipuId) === show.id)
      .sort((x, y) => (y.videos?.length || 0) - (x.videos?.length || 0))[0];
    return chronological(
      (a?.videos || []).map((v) =>
        entry(v.qipuId, v.title || v.subtitle, v.duration > 86400 ? v.duration / 1000 : v.duration),
      ),
    );
  },
  async read(show, ep, task = {}) {
    const id = ep.id;
    const { data } = await get(
      "https://pcw-api.iqiyi.com/video/video/baseinfo/" + id,
      null,
      null,
      task.signal,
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
            qypid: "010102101000000000",
          },
          null,
          task.signal,
        );
        const xml = await new Response(
          res.body.pipeThrough(new DecompressionStream("deflate")),
        ).text();
        if (!xml.includes("<danmu>")) throw Error("数据格式异常");
        return Array.from(xml.matchAll(/<bulletInfo>([\s\S]*?)<\/bulletInfo>/g), ([, s]) => {
          const value = (k) => s.split("<" + k + ">")[1]?.split("</" + k + ">")[0];
          return row(
            value("showTime"),
            text(value("content")),
            parseInt(value("color") || "ffffff", 16),
          );
        });
      },
      task,
    );
  },
};
const bili = {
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
      r.data.result
        .flatMap((g) => g.data || [])
        .filter((x) => x.season_id || x.bvid)
        .map((x) => entry(x.season_id || x.bvid, x.title)),
    ).sort((a, b) => Number(b.title === q) - Number(a.title === q));
  },
  async list(s) {
    if (s.id.startsWith("BV")) {
      const r = await get("https://api.bilibili.com/x/web-interface/view", { bvid: s.id });
      return r.data.pages.map((v) => entry(v.cid, v.part, v.duration));
    }
    const r = await get("https://api.bilibili.com/pgc/view/web/season", { season_id: s.id });
    return chronological(
      r.result.episodes.map((v) =>
        entry(v.cid, [v.title, v.long_title].join(" "), v.duration / 1000),
      ),
    );
  },
  async read(s, e, task = {}) {
    return decodeFile(
      await (
        await request("https://api.bilibili.com/x/v1/dm/list.so", { oid: e.id }, null, task.signal)
      ).text(),
    );
  },
};
const mango = {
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
      abroad: 0,
    });
    return unique(
      r.data.contents
        .flatMap((x) => (Array.isArray(x.data) ? x.data : []))
        .map((x) => entry(x.clipId, x.title)),
    );
  },
  async list(s) {
    const page = async (month) =>
      (
        await get("https://pcweb.api.mgtv.com/variety/showlist", {
          collection_id: s.id,
          allowedRC: 1,
          month,
          page: 1,
          _support: "10000000",
        })
      ).data;
    const first = await page("");
    const months = await Promise.all((first.tab_m || []).slice(0, 24).map((x) => page(x.m)));
    return chronological(
      [first, ...months]
        .flatMap((x) => x.list || [])
        .map((x) => entry(x.video_id, x.t1 + " " + x.t2, x.time)),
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
        pid: "",
      },
      null,
      task.signal,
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
          task.signal,
        );
        if (x.status !== 0) throw Error("平台拒绝");
        return (x.data.items || []).map((c) => row(c.time / 1000, c.content));
      },
      task,
      path,
    );
  },
};
const sohu = {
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
      ssl: 0,
    });
    if (!r.data?.items?.length) throw Error("搜狐暂未返回节目，可输入专辑 ID 或切换来源");
    return unique(
      r.data.items.map((a) =>
        entry(a.aid, a.album_name?.replaceAll("<<<", "").replaceAll(">>>", "")),
      ),
    );
  },
  async list(s) {
    const r = await request("https://pl.hd.sohu.com/videolist", {
      playlistid: s.id,
      pagesize: 500,
      pagenum: 1,
    });
    const bytes = await r.arrayBuffer();
    let json;
    try {
      json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      json = new TextDecoder("gbk").decode(bytes);
    }
    return chronological(
      JSON.parse(json).videos.map((e) =>
        entry(e.vid, (e.showName || e.name) + " " + (e.subName || ""), e.playLength),
      ),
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
            request_from: "h5_js",
          },
          null,
          task.signal,
        );
        return res.info.comments.map((c) => row(c.v, c.c, c.t?.c));
      },
      task,
    );
  },
};

const tx = "https://pbaccess.video.qq.com/";
const tencent = {
  async search(q) {
    const hit =
      q.match(/v\.qq\.com\/x\/cover\/([\w]+)\/([\w]+)\.html/) ||
      q.match(/^([a-z0-9]{12,}):([a-z0-9]{10,})$/i);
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
        extraInfo: { multi_terminal_pc: "1", themeType: "1", sugRelatedIds: "{}", appVersion: "" },
      },
    );
    if (!r.data?.normalList && !r.data?.areaBoxList)
      throw Error("腾讯搜索暂不可用，请重试或切换来源");
    const groups = [...(r.data.areaBoxList || []), r.data.normalList];
    return unique(
      groups
        .flatMap((g) => g?.itemList || [])
        .filter((x) => x.videoInfo?.coverDoc && x.doc?.id?.length !== 11)
        .map((x) => entry(x.doc?.id, x.videoInfo?.title)),
    );
  },
  async list(s) {
    if (s.video) return [entry(s.video, "单集 " + s.video)];
    const episodes = [],
      seen = new Set();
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
            page_context: cursor,
          },
        },
      );
      if (!r.data?.module_list_datas) throw Error("腾讯分集暂不可用，请稍后重试");
      episodes.push(
        ...r.data.module_list_datas
          .flatMap((g) => g.module_datas)
          .flatMap((g) => g.item_data_lists?.item_datas || [])
          .map((v) => ({
            date: v.item_params?.publish_date?.slice(0, 10),
            ...entry(
              v.item_id,
              v.item_params?.c_title_output || v.item_params?.title,
              v.item_params?.duration,
            ),
          })),
      );
      const next = r.data.next_page_context;
      cursor =
        r.data.has_next_page && next && (typeof next === "string" ? next : JSON.stringify(next));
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
          task.signal,
        );
        return (d.barrage_list || []).map((x) => row(x.time_offset / 1000, x.content));
      },
      task,
      entries.map((x) => x.segment_name),
    );
  },
};
async function gateway() {
  const { endpoint } = await chrome.storage.local.get("endpoint");
  if (!endpoint) throw Error("此来源需要先在偏好设置中连接兼容弹弹play 的服务");
  return endpoint;
}
const ddp = {
  async search(q, task = {}) {
    const r = await get(
      (await gateway()) + "/api/v2/search/anime",
      { keyword: q },
      null,
      task.signal,
    );
    return unique(r.animes.map((a) => entry(a.animeId, a.animeTitle)));
  },
  async list(s, task = {}) {
    const r = await get(
      (await gateway()) + "/api/v2/bangumi/" + encodeURIComponent(s.id),
      null,
      null,
      task.signal,
    );
    return r.bangumi.episodes.map((e) => entry(e.episodeId, e.episodeTitle));
  },
  async read(s, e, task = {}) {
    const r = await get(
      (await gateway()) + "/api/v2/comment/" + encodeURIComponent(e.id),
      {
        format: "json",
        withRelated: true,
      },
      null,
      task.signal,
    );
    if (r.videoDuration) e.duration = +r.videoDuration;
    return decodeFile(JSON.stringify(r));
  },
};
async function viaGateway(show, ep, task = {}) {
  const options = await ddp.search(show.title, task);
  const exact = options.filter((x) => sameShow(x.title, show.title));
  if (exact.length !== 1) throw Error("服务中未唯一匹配该季，请改用弹弹play 手动选择");
  const candidates = (await ddp.list(exact[0], task)).filter((x) => x.title === ep.title);
  if (candidates.length !== 1) throw Error("分集名称不同，请改用弹弹play 手动选择");
  return ddp.read(exact[0], candidates[0], task);
}
const youku = {
  async search(q) {
    const r = await get("https://search.youku.com/api/search", {
      keyword: q,
      site: 1,
      categories: 0,
      ftype: 0,
      ob: 0,
      pg: 1,
    });
    return unique(
      r.pageComponentList.map((x) =>
        entry(x.commonData?.showId, x.commonData?.titleDTO?.displayName),
      ),
    );
  },
  async list(s) {
    const videos = [];
    for (let page = 1; page <= 30; page++) {
      const r = await get("https://openapi.youku.com/v2/shows/videos.json", {
        client_id: "53e6cc67237fc59a",
        package: "com.huawei.hwvplayer.youku",
        ext: "show",
        show_id: s.id,
        page,
        count: 100,
      });
      if (!Array.isArray(r.videos)) throw Error("优酷暂未返回分集，请稍后重试");
      if (!r.videos.length || (videos.length && r.videos[0].id === videos[0].id)) break;
      videos.push(...r.videos);
      if (!r.total || videos.length >= Number(r.total)) break;
    }
    return unique(videos.map((x) => entry(x.id, x.title, x.duration)));
  },
  read: viaGateway,
};
const migu = {
  async search(q) {
    const id = q.match(/^(\d+)$/) || q.match(/[?&](?:cid|contentId)=(\d+)/i);
    if (id) {
      const r = await get(
        "https://v3-sc.miguvideo.com/program/v4/cont/content-info/" + id[1] + "/1",
      );
      return [entry(id[1], r.body.data.name)];
    }
    const r = await get("https://jadeite.migu.cn/search/v3/open-search", null, {
      k: q,
      pageIdx: 1,
      pageSize: 20,
      ct: 101,
      mediaSource: 9000000,
      appVersion: "6.1.1.00",
      isCorrectWord: 1,
      copyrightTerminal: 3,
      searchScene: 2,
      uiVersion: "A3.26.0",
    });
    return unique(
      (r.body?.contentInfoList || [])
        .map((x) => x.shortMediaAsset)
        .filter(Boolean)
        .map((x) => entry(x.extraData?.episodeList?.[0]?.programId, x.name)),
    );
  },
  async list(s) {
    const r = await get("https://v3-sc.miguvideo.com/program/v4/cont/content-info/" + s.id + "/1");
    return chronological(
      r.body.data.datas.map((x) => entry(x.programId || x.pID, x.name, x.duration)),
    );
  },
  read: viaGateway,
};
export const adapters = { iqiyi, tencent, mango, sohu, bili, youku, migu, ddp };
