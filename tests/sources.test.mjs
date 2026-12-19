import test from "node:test";
import assert from "node:assert/strict";
import { adapters } from "../sources.js";
test("腾讯分组与普通专辑合并，过滤剪辑，翻页去重", async (t) => {
  let rules;
  globalThis.chrome = {
    runtime: { id: "unit" },
    declarativeNetRequest: {
      updateSessionRules: async (r) => {
        rules = r;
      },
    },
  };
  const album = { doc: { id: "album" }, videoInfo: { title: "节目 第4季", coverDoc: {} } };
  const clip = { doc: { id: "clip" }, videoInfo: { title: "剪辑" } };
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
    delete globalThis.chrome;
  });
  globalThis.fetch = async (url, opts) => {
    assert.equal(opts.credentials, "omit");
    const page = JSON.parse(opts.body).pageParams;
    if (!page)
      return Response.json({
        data: { areaBoxList: [{ itemList: [album] }], normalList: { itemList: [clip, album] } },
      });
    const ids = page.page_context ? [2, 3] : [1, 2];
    return Response.json({
      data: {
        has_next_page: !page.page_context,
        next_page_context: { index: 2 },
        module_list_datas: [
          {
            module_datas: [
              {
                item_data_lists: {
                  item_datas: ids.map((id) => ({
                    item_id: id,
                    item_params: { title: "第" + id + "集" },
                  })),
                },
              },
            ],
          },
        ],
      },
    });
  };
  const shows = await adapters.tencent.search("节目");
  assert.deepEqual(
    shows.map((x) => x.id),
    ["album"],
  );
  assert.deepEqual(
    (await adapters.tencent.list(shows[0])).map((x) => x.id),
    ["1", "2", "3"],
  );
  assert.equal(rules.addRules.length, 3);
  for (const { condition } of rules.addRules) {
    assert.deepEqual(condition.initiatorDomains, ["unit"]);
    assert.deepEqual(condition.requestMethods, ["post"]);
    assert.deepEqual(condition.resourceTypes, ["xmlhttprequest"]);
    assert.match(condition.urlFilter, /^\|https:.*(MbSearch\?|GetPageData\?|open-search\|)$/);
  }
});
