import test from "node:test";
import assert from "node:assert/strict";
import { queries, pageInfo, recommendations, searchShows, sameShow, airDate } from "../core.js";
const title = "现在就出发 第四季 2026-12-17·花絮特辑";
const show = { title: "现在就出发 第4季" };
const status = pageInfo({ title, querySelector: () => null }, { duration: 1522 });
const ep = { title: "第10期花絮特辑：美食", date: "2026-12-17", duration: 1517 };
test("日期与花絮只用于分集匹配", () => {
  assert.equal(status.confident, true);
  assert.equal(status.date, ep.date);
  assert.deepEqual(queries(title), ["现在就出发 第4季", "现在就出发 第四季", "现在就出发"]);
  assert.equal(airDate("20261217"), ep.date);
  assert.equal(airDate("2026年12月17日"), ep.date);
  assert.equal(airDate("2026-02-30"), "");
});
test("搜不到指定季再回退，并保留去重的季度候选", async () => {
  const calls = [];
  const a = await searchShows(title, async (q) => {
    calls.push(q);
    return [
      { id: 1, title: "现在就出发 第3季" },
      ...(calls.length === 3 ? [{ id: 2, ...show }] : []),
    ];
  });
  assert.deepEqual(calls, queries(title));
  assert.equal(a.length, 2);
  assert.ok(sameShow("现在就出发S04", "现在就出发4"));
  assert.ok(!sameShow("现在就出发第4季花絮", show.title));
});
test("同日过滤正片并通过片长区分花絮", () => {
  const r = recommendations(status, show, [
    { ...ep, title: "第10期下" },
    { ...ep, date: "2026-12-10" },
    { ...ep, duration: 2900 },
    ep,
  ]);
  assert.equal(r[0].ep, ep);
  assert.ok(r[0].selected);
  assert.equal(recommendations(status, { title: "现在就出发第3季" }, [ep]).length, 0);
  assert.ok(!recommendations(status, show, [ep, { ...ep }])[0].selected);
});
test("缺少日期时按期数、上下集、关键词和时长筛选", () => {
  const r = recommendations(
    { ...status, date: "", clues: "第10期下 美食挑战", episode: "第10期下" },
    show,
    [{ title: "第10期上" }, { title: "第10期下 美食挑战", duration: 1517 }],
  );
  assert.equal(r.length, 1);
  assert.ok(r[0].reasons.includes("标题相近"));
});
