import test from "node:test";
import assert from "node:assert/strict";
import { cleanupKeys, libraryGroups, canRemove, readImport } from "../library.js";
import {
  calibrate,
  commentTime,
  videoTime,
  timeline,
  nearLines,
  ruleWords,
  blockedBy,
} from "../playback.js";
import { segments, quality, download, cancel, progress } from "../transfer.js";
import { upcoming, joinSuggestion, adjustedPage, strongMatch, matchFollow } from "../follow.js";
import { compareScore } from "../insights.js";
import { recommendations, defaults } from "../core.js";
const day = 86400000;
test("清理容量按最久未使用，收藏、本地、刚恢复和新缓存受保护", () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({
    key: i,
    created: i * day,
    bytes: 1024 * 1024,
  }));
  rows[0].favorite = true;
  rows[1].source = "local";
  rows[3].restoredAt = 5 * day;
  assert.deepEqual([...cleanupKeys(rows, { limit: 4 }, 5 * day)], [2]);
  assert.deepEqual([...cleanupKeys(rows, { days: 1 }, 5 * day)], [2, 4]);
  assert.ok(!canRemove(rows[0], true));
  assert.ok(!canRemove(rows[1]));
  assert.ok(canRemove(rows[1], true));
});
test("备份按本地内容恢复，不信任文件提供的来源或站点", () => {
  const raw = JSON.stringify({
    format: "danmaku-graft/1",
    entries: [{ title: "上", source: "tencent", rows: [[1, "看"]] }],
  });
  const [ep] = readImport("file.json", raw);
  assert.equal(ep.source, undefined);
  assert.equal(ep.rows[0][1], "看");
  assert.throws(() => readImport("x", '{"format":"danmaku-graft/1","entries":[]}'));
  assert.equal(
    libraryGroups([
      { source: "a", show: { id: 1 } },
      { source: "b", show: { id: 1 } },
    ]).size,
    2,
  );
});
const show = { id: "A", title: "快乐周末 第2季" };
const status = {
  video: true,
  site: "https://site.test",
  name: "快乐周末2",
  episode: "第4期",
  duration: 7500,
};
const parts = ["第4期上", "第4期加更", "第4期下", "第5期上", "第5期下"].map((title, id) => ({
  title,
  id,
  duration: 3750,
}));
test("从当前期续缓存，不混入加更；合并版识别需要匹配上下集总时长", () => {
  assert.deepEqual(
    upcoming(parts, parts[0], 2).map((x) => x.id),
    [2, 3],
  );
  assert.deepEqual(
    upcoming(parts, parts[0], 2, true).map((x) => x.id),
    [1, 2],
  );
  assert.equal(joinSuggestion(parts, status, show).at, 3750);
  assert.equal(joinSuggestion(parts, { ...status, duration: 3700 }, show), undefined);
});
test("站点别名和集数差不跨站，多个来源冲突不自动加载", () => {
  const item = { show, site: status.site, alias: "周末秀", delta: 2, source: "iqiyi" };
  const info = { ...status, name: item.alias, episode: "第2期上", duration: 3750 };
  assert.equal(matchFollow([item], info), item);
  assert.equal(matchFollow([item], { ...info, site: "https://other.test" }), undefined);
  assert.equal(matchFollow([item, { ...item, source: "mango" }], status), undefined);
  const page = adjustedPage(info, item);
  const results = recommendations(page, show, parts);
  assert.ok(strongMatch(page, show, results));
  assert.ok(!strongMatch({ ...page, duration: 500 }, show, results));
});
test("两点线性校准、反向定位、分段和导入校验", () => {
  const base = timeline({ offset: 0, cuts: [] });
  const map = calibrate(base, {
    action: "linear",
    points: [
      { at: 10, t: 8 },
      { at: 1010, t: 1018 },
    ],
  });
  assert.equal(commentTime(map, 1010), 1018);
  assert.equal(videoTime(map, 8), 10);
  const cut = calibrate(map, { action: "align", at: 120, t: 100 });
  assert.equal(commentTime(cut, 120), 100);
  assert.equal(videoTime(cut, 100, 120), 120);
  assert.throws(() => timeline({ offset: 0, cuts: [{ at: 1, delay: NaN }] }));
  assert.throws(() =>
    calibrate(map, {
      action: "linear",
      points: [
        { at: 1, t: 3 },
        { at: 2, t: 8 },
      ],
    }),
  );
});
test("防剧透时隐藏未来评论，搜索优先定位当前时刻", () => {
  const rows = Array.from({ length: 800 }, (_, i) => [i, "同一句话"]);
  assert.equal(nearLines(rows, 520, "同一句话").rows[10][0], 520);
  assert.ok(nearLines(rows, 520, "同一句话", 0, true).rows.every((x) => x[0] <= 520));
  const reject = blockedBy({ ...defaults, packs: [0], block: ["正则:^前方.*预警$", "跳过"] });
  assert.ok(reject("前方剧情预警"));
  assert.ok(reject("最后的冠军是他"));
  assert.ok(!reject("欢迎回来"));
  assert.throws(() => ruleWords(["正则:(a+)+$"]));
  assert.throws(() => ruleWords(["正则:.*"]));
});
test("失败分段可以补齐，成功的段不再请求", async () => {
  const calls = [0, 0, 0];
  const task = { key: "parts", state: {} };
  const read = async (t, n) => {
    calls[n]++;
    if (n === 1 && calls[n] < 3) throw Error("暂时失败");
    return [[t, "ok"]];
  };
  await assert.rejects(segments(30, 10, read, task), /重试/);
  assert.equal(task.state.done, 2);
  assert.equal((await segments(30, 10, read, task)).length, 3);
  assert.deepEqual(calls, [1, 3, 1]);
});
test("同一分集合并任务，取消后不写入", async () => {
  const info = { key: "a", ep: {}, show },
    api = { read: async () => [[0, "ok"]] };
  let saved = 0;
  const job = download(info, api, () => saved++);
  assert.equal(
    download(info, api, () => saved++),
    job,
  );
  assert.ok(cancel("a"));
  await assert.rejects(job);
  assert.equal(progress("a").state, "cancelled");
  assert.equal(saved, 0);
});
test("比源统计有弹幕的分钟和十秒内重复，时长缺失时不伪造覆盖率", () => {
  const entries = [
    [0, "A"],
    [5, "A"],
    [121, "A"],
    [124, "B"],
  ];
  const q = quality(entries, 180);
  assert.equal(q.coverage, 67);
  assert.equal(q.repeat, 25);
  assert.equal(quality(entries, 0).coverage, null);
  assert.ok(
    compareScore({ quality: q, count: 4 }, 180) >
      compareScore({ quality: { ...q, coverage: 20 }, count: 4 }, 180),
  );
});
