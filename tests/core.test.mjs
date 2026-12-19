import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeFile,
  signature,
  row,
  summarize,
  peaks,
  mark,
  mix,
  neighbor,
  suggest,
  shifted,
  indexAt,
} from "../core.js";

test("XML 转义与色值", () => {
  assert.deepEqual(decodeFile('<i><d p="12.5,1,25,160,0">a&amp;b</d></i>'), [
    [12.5, "a&b", 160, 1],
  ]);
});
test("兼容 JSON，过滤空行并排序", () => {
  const data = [{ p: "10,1,15", m: "结束" }, { p: "-3,1,9", m: "异常" }, [2, "开始"], [1, "  "]];
  assert.deepEqual(
    decodeFile(JSON.stringify(data)).map((r) => r[1]),
    ["开始", "结束"],
  );
});
test("120 秒边界和变体", () => {
  assert.equal(signature("哈哈哈哈～"), signature("哈哈哈！"));
  const a = summarize([row(1, "哈哈"), row(121, "哈哈哈！"), row(122, "哈哈")], {
    fold: 120,
    fuzzy: true,
  });
  assert.deepEqual(
    a.map((x) => x[4]),
    [2, 1],
  );
});
test("自定义屏蔽与词包", () => {
  const a = summarize([row(1, "下一集会反转"), row(2, "不喜欢"), row(3, "其他")], {
    packs: [0],
    block: ["不喜欢"],
  });
  assert.equal(a[0][1], "其他");
});
test("跳转和分段对齐", () => {
  assert.equal(shifted([{ at: 60, delay: -4 }], 61, 2), 65);
  assert.equal(shifted([{ at: 60, delay: -4 }], 59, 2), 57);
  assert.equal(indexAt([[0], [1], [1], [3]], 1), 1);
});
test("拼接用指定时刻，叠加去重", () => {
  assert.equal(mix([row(5, "a")], [row(1, "b")], 5400)[1][0], 5401);
  assert.equal(mix([row(1.1, "a")], [row(1.5, "a")]).length, 1);
});
test("找高能点并排除越界数据", () => {
  const data = peaks([row(10, "反转"), row(10, "反转"), row(10, "!"), row(120, "a")], 120);
  assert.equal(data.pins.length, 1);
  assert.equal(data.pins[0].at, 10);
});
test("标题与上下集识别", () => {
  assert.equal(suggest("《任意节目 第4季》第1期下 高清"), "任意节目 第4季");
  assert.deepEqual(mark("第01期（下）"), { n: 1, part: "下" });
});
test("倒序、加更、跨期断档", () => {
  const list = ["第11期上", "第1期下", "第1期加更", "第1期上"].map((title, id) => ({ title, id }));
  assert.equal(neighbor(list, 3).id, 1);
  assert.equal(neighbor(list, 1), undefined);
  assert.equal(neighbor(list, 1, -1).id, 3);
});
