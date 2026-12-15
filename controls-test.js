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
   A(await p.evaluate(()=>document.body.scrollWidth<=innerWidth && $("start").getBoundingClientRect().bottom<=innerHeight), width+"px");
 }
 A.equal(await p.inputValue("#volume"),"50");
 await p.click("#fullscreen");
 await p.waitForFunction(()=>!!document.fullscreenElement);
 await p.keyboard.press("f");
 await p.waitForFunction(()=>!document.fullscreenElement);
 await p.fill("#seedInput","crystal");
 await p.click("#start");
 await p.waitForFunction(()=>frame.time>80 && sound.ctx.state==="running" && sound.track===scores[world.map.skin].name);
 A(Math.abs((await p.evaluate(()=>sound.gain))-.42)<.001);
 await p.locator("#volume").press("End");
 await p.waitForTimeout(200);
 A(Math.abs((await p.evaluate(()=>sound.gain))-.84)<.001);
 await p.click("#sound");A(await p.evaluate(()=>sound.muted));
 await p.click("#sound");A.equal(await p.inputValue("#volume"),"100");
 await p.click("#pause");
 const time=await p.evaluate(()=>frame.time);
 await p.waitForTimeout(250);
 A.equal(await p.evaluate(()=>frame.time),time);
 A.equal(await p.evaluate(()=>sound.track),null);
 const levels=await p.evaluate(async()=>{
   const ctx=sound.ctx;
   const m=[];
   const analyser=ctx.createAnalyser();
   const samples=new Float32Array(analyser.fftSize);
   const original=AudioNode.prototype.connect;
   let listened=false;
   AudioNode.prototype.connect=function(dest,...args){
     if(!listened && this instanceof GainNode && dest instanceof GainNode) {
       listened=true;
       original.call(this,analyser);
     }
     return original.call(this,dest,...args);
   };
   for(let i=0;i<6;i++) {
     listened=false;
     sound.music(i,true);
     await new Promise(r=>setTimeout(r,260));
     analyser.getFloatTimeDomainData(samples);
     if(!samples.some(v=>Math.abs(v)>.001)) throw Error("silent music "+i);
     m.push(sound.track);
   }
   AudioNode.prototype.connect=original;
   sound.music(0,false);
   return m;
 });
 A.equal(new Set(levels).size,6);
 console.log("Six tracks",levels);
 await p.selectOption("#speed","8");
 await p.click("#pause");
 await p.waitForFunction(()=>frame.time>900);
 if(process.env.QA) await p.screenshot({path:process.env.QA+"match.png"});
 await p.waitForFunction(()=>season.round>=2,null,{timeout:30000});
 console.log(await p.evaluate(()=>[season.round,frame.time,sound.track,world.map.skin]));
 await p.waitForFunction(()=>season.finished,null,{timeout:170000});
 A(await p.evaluate(()=>!running && !workers.length && !sound.track && season.leaders.length===1));
 console.log("Final",await p.evaluate(()=>[season.round,season.wins,$("headline").textContent]));
 A.deepEqual(errors,[]);
 }finally{await b.close()}
})();
