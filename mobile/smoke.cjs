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
    await other.evaluate(()=>{ window.GM_getValue = key => key === "launcher:position" ? {left:true,ratio:.4} : undefined; });
    await other.addScriptTag({path:script});
    assert.equal(await other.locator("body + div").count(),0);
    await other.evaluate(()=>document.body.append(document.createElement("video")));
    await other.waitForSelector("body + div",{timeout:3500});
    assert((await other.locator("body + div").boundingBox()).x < 25, "restore saved side");
    await other.evaluate(()=>document.querySelector("video").hidden = true);
    await other.waitForSelector("body + div",{state:"hidden",timeout:3500});
    await other.close();
    await p.bringToFront();
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(8000);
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
    const bubble = p.getByRole("button",{name:"打开弹幕嫁接",exact:true});
    const touch = await p.context().newCDPSession(p);
    const finger = (type, point) => touch.send("Input.dispatchTouchEvent", {
      type, touchPoints:point ? [point] : [],
    });
    const center = async () => {
      const b = await bubble.boundingBox();
      return {x:b.x+b.width/2, y:b.y+b.height/2};
    };
    const twice = async () => {
      const {x,y} = await center();
      await p.touchscreen.tap(x,y);
      await p.touchscreen.tap(x,y);
    };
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
      await bubble.waitFor();
      await bubble.evaluate(b => b.click());
      assert.equal(await p.locator("main").count(), 0, "untrusted click ignored");
      await finger("touchStart", await center());
      await finger("touchMove", {x:74,y:380});
      await finger("touchEnd");
      assert((await center()).x < 48, "snap to left edge");
      const pos = await p.evaluate(()=>GM_getValue("launcher:position"));
      assert(pos.left && pos.ratio > .3 && pos.ratio < .6);
      await p.waitForTimeout(350);
      assert.equal(await p.locator("main").count(), 0, "drag must not open a sheet");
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
      await bubble.waitFor();
      await p.getByText(/拖动贴边/).first().waitFor();
      if (process.env.SHOTS) await p.screenshot({path:path.join(process.env.SHOTS,"phone-gestures.png")});
      await twice();
      await p.getByText("弹幕已隐藏 · 双击恢复",{exact:true}).waitFor();
      await p.evaluate(()=>window.painted = false);
      await p.waitForTimeout(350);
      assert.equal(await p.evaluate(()=>window.painted),false);
      assert.equal(await p.locator("main").count(),0,"double tap must not open a sheet");
      await twice();
      await p.waitForFunction(()=>window.painted);
      await finger("touchStart",await center());
      await p.getByText("松开恢复",{exact:true}).waitFor();
      await p.evaluate(()=>window.painted = false);
      await p.waitForTimeout(90);
      assert.equal(await p.evaluate(()=>window.painted),false);
      await finger("touchEnd");
      await p.waitForFunction(()=>window.painted);
      await finger("touchStart",await center());
      await p.getByText("松开恢复",{exact:true}).waitFor();
      await finger("touchCancel");
      await p.evaluate(()=>window.painted = false);
      await p.waitForFunction(()=>window.painted);
      const calls = await p.evaluate(()=>window.calls);
      assert.equal(calls.length,4);
      for(const [url,anon,origin,ref] of calls) {
        assert(anon);
        assert.equal(origin,url.includes("pbaccess.")?"https://v.qq.com":undefined);
        assert.equal(ref,origin && origin+"/");
      }
      await tap("打开弹幕嫁接");
      await tap("播放中");
      await tap("刚才 30 秒");
      await p.getByText(/00:00 – 00:02 · 1 条/).waitFor();
      await p.getByText("一起看",{exact:true}).waitFor();
      await snap("phone-playing");
      const [file] = await Promise.all([p.waitForEvent("download"),tap("导出接力包")]);
      assert.match(file.suggestedFilename(), /\.json$/);
      const handoff = JSON.parse(require("node:fs").readFileSync(await file.path(),"utf8"));
      assert.equal(handoff.format,"danmaku-graft/1");
      assert.equal(handoff.entries.length,1);
      const [entry] = handoff.entries;
      assert(entry.rows.some(row => row[1] === "一起看"));
      assert(Math.abs(entry.resumeSec - await p.evaluate(()=>testVideo.currentTime)) < .01);
      await p.locator("main output:not(:empty)").waitFor({state:"detached"});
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
      await p.setViewportSize({width:844,height:390});
      await p.locator("input[type=search]").focus();
      // Android's IME can shrink only visualViewport, leaving innerHeight unchanged.
      await p.evaluate(()=>{
        Object.defineProperty(visualViewport,"height",{value:204,configurable:true});
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await snap("phone-keyboard");
      const input = await p.locator("input[type=search]").boundingBox();
      assert(input.y >= 0 && input.y + input.height <= 204, "field stays above the keyboard");
      await p.evaluate(()=>{
        delete visualViewport.height;
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await p.setViewportSize({width:360,height:740});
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
      console.log("Mobile touch, viewport, UI, recognition, requests, playback, recap, handoff download and archive passed");
    } catch(e) {
      console.log(errors,await p.locator("main").allInnerTexts(),await p.evaluate(()=>calls));
      throw e;
    }
  } finally { await browser.close(); }
})();
