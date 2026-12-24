import test from "node:test";
import assert from "node:assert/strict";
import { readImport } from "../library.js";
import { timeline, makeHandoff, recapLines } from "../playback.js";
import { row } from "../core.js";

const meta = {
  show: { title: "周末放映室", id: "private" },
  ep: { title: "第三集", url: "https://example.invalid/secret" },
  key: "device", source: "example", watched: true, favorite: true,
};
const rows = Array.from({ length: 120 }, (_, i) => row(i, "一起看 " + i, 0x77eeff, 5));
const plain = timeline({ offset: 0, cuts: [] });

test("单集接力只包含标题、进度、弹幕，颜色和位置往返保留", () => {
  const { json, count } = makeHandoff(meta, rows, plain, 62.3456);
  assert.equal(count, 120);
  const [copy] = readImport("接力.json", json);
  assert.equal(copy.resumeSec, 62.345);
  assert.equal(copy.show, meta.show.title);
  assert.deepEqual(copy.rows, rows);
  assert.deepEqual(Object.keys(JSON.parse(json).entries[0]).sort(), ["resumeSec", "rows", "show", "title"]);
  assert.doesNotMatch(json, /private|secret|device/);
});
test("负偏移避免零秒堆叠，分段裁切和重复按视频出现顺序保留", () => {
  const map = timeline({offset:-2, rate:2, cuts:[{at:2,delay:-6},{at:4,delay:0}]});
  const [copy] = readImport("x", makeHandoff(meta, rows.slice(0,14), map, 4.2).json);
  assert.deepEqual(copy.rows.map(r=>r[0]), [0,.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5]);
  assert.deepEqual(copy.rows.map(r=>Number(r[1].slice(4))), [2,3,4,5,10,11,12,13,8,9,10,11,12,13]);
  assert.deepEqual(recapLines(rows, map, 4.2).rows.at(-1), [8,"一起看 8",false,4]);
});
test("刚才 30 秒按真实播放时间分页，不提前展示未来弹幕", () => {
  const now = recapLines(rows, plain, 70);
  const before = recapLines(rows, plain, 70, 1);
  assert.deepEqual([now.start, now.end, now.total, now.last], [40,70,31,1]);
  assert.equal(now.rows.at(-1)[0],70);
  assert.deepEqual([...before.rows,...now.rows].map(r=>r[0]),rows.slice(40,71).map(r=>r[0]));
  assert.equal(recapLines(rows, plain, 0).rows.length,1);
  assert.equal(recapLines([], plain, 20).total,0);
});
test("异常进度被忽略，旧备份无进度仍可用", () => {
  for (const resumeSec of [undefined, null, "30", -1, 360001]) {
    const json = JSON.stringify({format:"danmaku-graft/1",entries:[{title:"第一集",rows,resumeSec}]});
    assert.equal(readImport("x",json)[0].resumeSec, undefined);
  }
  assert.throws(()=>makeHandoff(meta, [], plain, 3), /没有可导出/);
  assert.throws(()=>makeHandoff(meta, rows, plain, NaN), /进度/);
});
test("接力包超出安卓端容量时明确报错，避免静默截断", () => {
  assert.throws(()=>makeHandoff(meta, Array(150001).fill(rows[0]), plain, 0), /15 万条/);
  assert.throws(()=>makeHandoff(meta, Array(12501).fill(row(1, "长".repeat(400))), plain, 0), /500 万字/);
});
