// Chromium viewport regression with simulated Tampermonkey and Tencent responses.
const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({channel:"chromium"});
  try {
    const p = await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const script = path.join(__dirname,"danmaku-graft.user.js");
    const source = require("node:fs").readFileSync(script,"utf8");
    assert.match(source,/^\/\/ @match +https:\/\/\*\/\*$/m);
    assert.doesNotMatch(source,/@sandbox|秀看诊断|嫁接诊断/);
    const other = await browser.newPage();
    await other.route("https://video.invalid/**", r => r.fulfill({contentType:"text/html",body:"<body></body>"}));
    await other.goto("https://video.invalid/");
    await other.evaluate(()=>{ window.GM_getValue = () => undefined; });
    await other.addScriptTag({path:script});
    assert.equal(await other.locator("body + div").count(),0);
    await other.evaluate(()=>document.body.append(document.createElement("video")));
    await other.waitForSelector("body + div",{timeout:3500});
    await other.close();
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(4500);
    await p.route("https://showkan.com/watch/test", r => r.fulfill({
      contentType:"text/html; charset=utf-8",
      body:'<meta name="viewport" content="width=device-width,initial-scale=1"><title>《周末放映室 第2季》第3集</title><style>body{margin:0;background:#22203d}video{width:100%;height:200px;background:linear-gradient(155deg,#32365c,#131428)}</style><video muted playsinline></video>'
    }));
    await p.goto("https://showkan.com/watch/test");
    await p.evaluate(() => {
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function() { return attach.call(this,{mode:"open"}); };
      const store = new Map([["pref:source","tencent"]]);
      window.GM_getValue = k => structuredClone(store.get(k));
      window.GM_setValue = (k,v) => store.set(k,structuredClone(v));
      window.GM_deleteValue = k => store.delete(k);
      window.GM_listValues = () => [...store.keys()];
      window.testVideo = document.querySelector("video");
      testVideo.remove();
      window.calls = [];
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(...args) {
        if (args[0] === "一起看" && args[1] < 350) window.painted = true;
        return draw.apply(this,args);
      };
      window.GM_xmlhttpRequest = o => {
        calls.push([o.url,o.anonymous,o.headers.Origin,o.headers.Referer]);
        const item_datas = Array.from({length:8},(_,i)=>({item_id:String(i+1),
          item_params:{title:"第"+(i+1)+"集",duration:120}}));
        const payload = o.url.includes("MbSearch") ?
          {data:{normalList:{itemList:[{doc:{id:"test"},videoInfo:{coverDoc:true,title:"周末放映室 第2季"}}]}}} :
          o.url.includes("GetPageData") ?
          {data:{module_list_datas:[{module_datas:[{item_data_lists:{item_datas}}]}]}} :
          o.url.includes("/base/") ? {segment_index:[{segment_name:"part"}]} :
          {barrage_list:[{time_offset:1000,content:"一起看"}]};
        setTimeout(()=>o.onload({status:200,response:new TextEncoder().encode(JSON.stringify(payload)).buffer}),30);
        return {abort(){}};
      };
    });
    await p.addScriptTag({path:path.join(__dirname,"danmaku-graft.user.js")});
    const tap = name => p.getByRole("button",{name,exact:true}).first().tap();
    const snap = async name => {
      await p.waitForTimeout(200);
      if (process.env.SHOTS) await p.screenshot({path:path.join(process.env.SHOTS,name+".png")});
      assert(await p.locator("main").evaluate(m => {
        const r = m.getBoundingClientRect();
        return r.top >= -1 && r.left >= -1 && r.right <= innerWidth+1 && r.bottom <= innerHeight+1 &&
          m.querySelector("section").scrollWidth <= m.clientWidth+1;
      }),name);
    };
    try {
      await p.getByRole("button",{name:"打开弹幕嫁接"}).waitFor();
      await p.evaluate(()=>document.body.append(testVideo));
      await tap("打开弹幕嫁接");
      const ep = p.getByText("第3集",{exact:true}).first();
      await ep.waitFor();
      await snap("phone");
      await ep.tap();
      await p.getByText(/已装填/).first().waitFor();
      await p.waitForSelector("main",{state:"detached"});
      await p.waitForFunction(()=>document.querySelector("#graft-view").shadowRoot.querySelector("canvas").width===390);
      await p.evaluate(()=>{ document.querySelector("video").currentTime = 2; });
      await p.waitForFunction(()=>window.painted);
      const calls = await p.evaluate(()=>window.calls);
      assert.equal(calls.length,4);
      for(const [url,anon,origin,ref] of calls) {
        assert(anon);
        assert.equal(origin,url.includes("pbaccess.")?"https://v.qq.com":undefined);
        assert.equal(ref,origin && origin+"/");
      }
      await tap("打开弹幕嫁接");
      await tap("弹幕库");
      await p.getByText(/第3集/).first().waitFor();
      await p.emulateMedia({colorScheme:"dark"});
      await p.setViewportSize({width:360,height:740});
      await snap("phone-library");
      await tap("搜节目");
      await p.getByText("第3集",{exact:true}).first().waitFor();
      await tap("‹ 返回");
      await p.locator("input[type=search]").fill("");
      await p.locator("input[type=search]").blur();
      await snap("phone-search");
      await p.locator("input[type=search]").fill("周末放映室");
      await tap("搜索");
      await p.getByText("周末放映室 第2季",{exact:true}).first().tap();
      await ep.waitFor();
      await p.setViewportSize({width:844,height:390});
      await snap("phone-wide");
      await tap("偏好");
      await snap("phone-settings");
      await tap("弹幕库");
      await tap("管理");
      await tap("全选当前");
      p.once("dialog", d => d.accept());
      await tap("移除 1");
      await tap("撤销");
      await p.getByText(/第3集/).first().waitFor();
      assert.equal(await p.evaluate(()=>GM_listValues().filter(k=>k.startsWith("info:")).length),1);
      assert.deepEqual(errors,[]);
      console.log("Mobile UI, recognition, requests, playback and archive passed");
    } catch(e) {
      console.log(errors,await p.locator("main").allInnerTexts(),await p.evaluate(()=>calls));
      throw e;
    }
  } finally { await browser.close(); }
})();
