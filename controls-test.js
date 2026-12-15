const {chromium}=require("playwright-core"), A=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
 try {
 const p=await b.newPage({viewport:{width:1366,height:768}});
 const errors=[];
 p.on("pageerror",e=>{console.log(e.stack);errors.push(e.message)});
 p.on("console",e=>{if(e.type()==="warning") console.log(e.text().slice(0,200))});
 p.setDefaultTimeout(6000);
 await p.goto(require("url").pathToFileURL(process.cwd()+"/index.html").href);
 await p.waitForFunction(()=>textures.rock && textures.storm && textures.ice && textures.lava);
 for (const [width,height] of [[320,660],[390,824],[844,390],[1280,720],[1366,768]]) {
   await p.setViewportSize({width,height});
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   A(await p.evaluate(()=>document.body.scrollWidth<=innerWidth && $("start").getBoundingClientRect().bottom<=innerHeight), width+"px");
 }
 A.equal(await p.locator("#seedTag").count(),0);
 await p.click("#settingsBtn");
 A.equal((await p.innerText("#settingsPanel")).trim(),"");
 A.equal(await p.inputValue("#musicVolume"),"0");
 A.equal(await p.getAttribute("#musicMute","aria-pressed"),"true");
 A.equal(await p.inputValue("#effectsVolume"),"50");
 await p.click("#fullscreen");
 await p.waitForFunction(()=>!!document.fullscreenElement);
 await p.keyboard.press("f");
 await p.waitForFunction(()=>!document.fullscreenElement);
 await p.keyboard.press("Escape");
 A(await p.isHidden("#settingsPanel"));
 await p.fill("#seedInput","crystal");
 await p.click("#start");
 await p.waitForFunction(()=>frame.time>80 && sound.ctx.state==="running");
 A.deepEqual(await p.evaluate(()=>[sound.track,sound.volume("music"),sound.volume("effects")]),[null,0,.5]);
 await p.click("#settingsBtn");
 await p.click("#musicMute");
 A.equal(await p.inputValue("#musicVolume"),"50");
 await p.waitForFunction(()=>sound.track===scores[skinScore[world.map.skin]].name);
 const before=await p.evaluate(()=>frame.time);
 await p.locator("#musicVolume").press("End");
 await p.locator("#effectsVolume").press("Home");
 A.deepEqual(await p.evaluate(()=>[sound.volume("music"),sound.volume("effects")]),[1,0]);
 await p.click("#effectsMute");
 await p.click("#musicMute");
 A.deepEqual(await p.evaluate(()=>[sound.volume("music"),sound.volume("effects")]),[0,.5]);
 await p.click("#musicMute");
 A.equal(await p.inputValue("#musicVolume"),"100");
 await p.waitForFunction(t=>frame.time>t+20,before);
 A(await p.evaluate(()=>running && !paused && !$("settingsPanel").hidden));
 for(const [width,height] of [[320,640],[390,824],[412,700],[844,390],[1366,768]]) {
   await p.setViewportSize({width,height});
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   A(await p.evaluate(()=>{
     const box=sel=>document.querySelector(sel).getBoundingClientRect();
     const panel=box("#settingsPanel");
     return panel.top>=0 && panel.bottom<=innerHeight && panel.left>=0 && panel.right<=innerWidth
       && Math.abs(box("#round").left+box("#round").right-innerWidth)<2
       && [".speed","#pause","#guideBtn","#settingsBtn"].every((s,i,a)=>
         Math.abs(box(s).width-box(s).height)<1 && box(s).height===box(".speed").height
         && (!i || box(a[i-1]).right<box(s).left))
       && box("footer").height===0
       && box("#round").bottom<=innerHeight && document.body.scrollWidth<=innerWidth;
   }),"controls at "+width);
 }
 await p.click("#settingsBtn");
 await p.click("#pause");
 const time=await p.evaluate(()=>frame.time);
 await p.click("#settingsBtn");
 await p.waitForTimeout(250);
 A.equal(await p.evaluate(()=>frame.time),time);
 A.equal(await p.evaluate(()=>sound.track),null);
 await p.keyboard.press("Escape");
 A.deepEqual(await p.evaluate(async()=>{
   const names=[];
   for(let skin=0;skin<6;skin++){
     await sound.music(skin,true);
     if(sound.track!==scores[skinScore[skin]].name) throw Error("wrong music");
     names.push(sound.track);
   }
   await sound.music(0,false);
   return [...new Set(names)].sort();
 }),["破晓行军","追光疾驰"]);
 await p.selectOption("#speed","8");
 A.equal(await p.innerText("#speedText"),"8×");
 await p.click("#pause");
 await p.waitForFunction(()=>frame.time>1050,null,{timeout:15000});
 A(await p.evaluate(()=>$("round").textContent.includes(world.map.boostLabel)));
 if(process.env.QA) await p.screenshot({path:process.env.QA+"match.png"});
 await p.waitForFunction(()=>season.round>=2,null,{timeout:30000});
 console.log(await p.evaluate(()=>[season.round,frame.time,sound.track,world.map.skin]));
 await p.waitForFunction(()=>season.finished,null,{timeout:170000});
 A(await p.evaluate(()=>!running && !workers.length && !sound.track && season.leaders.length===1));
 console.log("Final",await p.evaluate(()=>[season.round,season.wins,$("headline").textContent]));
 await p.reload();
 await p.waitForFunction(()=>typeof sound !== "undefined");
 A.deepEqual(await p.evaluate(()=>[sound.volume("music"),sound.volume("effects")]),[0,.5]);
 A.deepEqual(errors,[]);
 }finally{await b.close()}
})();
