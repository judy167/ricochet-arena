// Exercise the bilingual roster and match controls in Chromium.
const { chromium } = require("playwright-core");
const A = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(process.env.GAME_URL ? 25000 : 8000);
    const url = process.env.GAME_URL || pathToFileURL(path.resolve("index.html")).href;
    await p.goto(url, {waitUntil:"domcontentloaded"});
    const open = p.getByText("Open the page",{exact:true});
    if (await open.count()) await open.click();
    await p.waitForFunction(() => typeof frame === "object" && frame);
    async function language(code) {
      await p.click("#guideBtn");
      await p.click(code === "en" ? "#langEn" : "#langZh");
      A.equal(await p.getAttribute("html","lang"),code === "en" ? "en" : "zh-CN");
      A((await p.innerText("#guideList")).includes(code === "en" ? "20 s" : "20 秒"));
      await p.click("#guideBtn");
    }
    const upload = async name => {
      await p.setInputFiles("#file0", { name, mimeType:"text/javascript",
        buffer:Buffer.from("function decide(){return {dx:0,dy:0,angle:0,fire:true,mastery:'ice'}}") });
      await p.waitForFunction(name => $("msg0").textContent.includes(name),name);
    };
    A.equal(await p.innerText("#start"),"开始比赛");
    await p.click("#edit");
    await upload("First.bot.js");
    A.equal(await p.inputValue("#name0"),"First.bot");
    await upload("abcdefghijklmnop-extra.txt");
    A.equal(await p.inputValue("#name0"),"abcdefghijklmnop");
    await p.click("#apply");
    await p.click("#edit");
    await upload("Falcon.JS");
    A.equal(await p.inputValue("#name0"),"Falcon");
    await p.fill("#name0","My tank");
    await upload("new.js");
    A.equal(await p.inputValue("#name0"),"My tank");
    await p.click("#preset1-4");
    await p.click("#apply");
    await language("en");
    A.equal(await p.innerText("#n0"),"My tank");
    A.equal(await p.innerText("#n1"),"Frost Guardian");
    A.equal(await p.innerText("#start"),"Start match");
    A.equal(await p.getAttribute("#musicVolume","aria-label"),"Music");
    for (const [width,height] of [[320,640],[390,844],[540,360],[844,390],[1366,768]]) {
      await p.setViewportSize({width,height});
      A(await p.evaluate(()=>document.body.scrollWidth<=innerWidth && $("start").getBoundingClientRect().bottom<=innerHeight),width+"px setup");
    }
    await p.fill("#seedInput","dual");
    await p.click("#start");
    await p.waitForFunction(()=>frame.time>20);
    A.equal(await p.innerText("#round strong"), "1");
    A(!(await p.innerText("#round")).includes("<"));
    await p.click("#pause");
    const seed=await p.evaluate(()=>world.map.seed);
    for (const [width,height] of [[320,640],[390,844],[540,360],[844,390],[768,1024],[1024,768],[1366,768]]) {
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      const layout=await p.evaluate(()=>{
        const box=sel=>document.querySelector(sel).getBoundingClientRect();
        return [document.body.scrollWidth-innerWidth,box("#label3").right-box("#restart").left,
          box("#stop").right-box("#label1").left,box("#stop").bottom-innerHeight,
          Math.abs(box("#round").left+box("#round").right-innerWidth)/2,
          box("h1").right-box(".actions").left];
      });
      if (process.env.QA) {
        console.log(width,layout.map(Math.round));
        if([320,540,1366].includes(width))await p.screenshot({path:process.env.QA+"en"+width+".png"});
      }
      A(layout.every(v=>v<2),width+"px: "+layout);
    }
    await language("zh");
    A(await p.evaluate(()=>paused && running && frame.time>0));
    await p.click("#restart");
    await p.waitForFunction(()=>!paused && running && frame.time>15);
    A.deepEqual(await p.evaluate(()=>[season.round,world.map.seed,workers.length,season.wins.reduce((a,b)=>a+b,0)]),[1,seed,4,0]);
    await language("en");
    await p.click("#stop");
    A(await p.evaluate(()=>!running && !paused && !season && !queue.length && !workers.length && !sound.track));
    A(await p.isVisible("#edit"));
    A(await p.isHidden("#restart"));
    A.equal(await p.inputValue("#seedInput"),"dual");
    await p.click("#start");
    await p.waitForFunction(()=>running && frame.time>20);
    await p.click("#stop");
    await p.reload({waitUntil:"domcontentloaded"});
    await p.waitForFunction(()=>document.documentElement.lang==="en" && typeof frame==="object" && frame);
    A.deepEqual(errors,[]);
    console.log("Auto names, custom names, languages, pause, restart, stop and reload OK");
  } finally { await browser.close(); }
})();
