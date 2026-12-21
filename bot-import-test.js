// Run only the published README example and fixed test fixtures in the browser.
const { chromium } = require("playwright-core");
const A = require("node:assert/strict");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const sample = fs
  .readFileSync("README.md", "utf8")
  .split(/```js\r?\n/)[1]
  .split("```")[0];
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 810 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.goto(process.env.GAME_URL || pathToFileURL(path.resolve("index.html")).href);
    await p.waitForFunction(() => textures.rock && textures.ice && textures.storm && textures.lava);
    A.deepEqual(await p.evaluate(() => players().map((x) => x.name)), [
      "烈焰突击",
      "棱镜狙击",
      "幽影刺客",
      "寒冰守卫",
    ]);
    await p.click("#edit");
    const upload = (i, code) =>
      p.setInputFiles("#file" + i, {
        name: "bot.js",
        mimeType: "text/javascript",
        buffer: Buffer.from(code),
      });
    const wait = (i, t) =>
      p.waitForFunction(([i, t]) => $("msg" + i).textContent.includes(t), [i, t]);
    for (const id of [0, 1, 3]) await p.click("#clear" + id);
    A(await p.isDisabled("#apply"));
    await p.fill("#name2", "蓝莓");
    await p.fill("#name3", "柠檬");
    await upload(2, sample);
    await wait(2, "导入成功");
    for (const [src, expected] of [
      ["function decide( }", "错误"],
      ["function decide(){return {}}", "有限"],
      ["function decide(){while(true){}}", "超时"],
      ["function decide(s){return {dx:s.foe.x,dy:0,angle:0,fire:false}}", "TypeError"],
      [" ".repeat(131073), "脚本为空"],
    ]) {
      await upload(3, src);
      await wait(3, expected);
      A(await p.isDisabled("#apply"));
      A.equal(await p.inputValue("#name2"), "蓝莓");
    }
    // Put the entry point after the padding to catch rejection or truncation.
    const largeScript = "/*" + "x".repeat(1024 * 1024) + "*/\n" + sample;
    await upload(3, largeScript);
    await wait(3, "导入成功");
    A(await p.isEnabled("#apply"));
    await p.click("#apply");
    await p.click("#edit");
    await p.fill("#name3", "撤销");
    await p.click("#close");
    A.deepEqual(await p.evaluate(() => players().map((x) => x.name)), ["蓝莓", "柠檬"]);
    await p.fill("#seedInput", "crystal");
    await p.click('[data-count="51"]');
    await p.click("#start");
    await p.waitForFunction(() => world.time >= 45 || !running);
    A(
      await p.evaluate(
        () =>
          running &&
          workers.length === 2 &&
          season.count === 51 &&
          world.p.every((o) => o.mastery === "ice" && o.shots > 0) &&
          $("n2").textContent === "蓝莓" &&
          $("n3").textContent === "柠檬",
      ),
    );
    await p.click("#pause");
    const result = await p.evaluate(() => {
      const ids = [2, 3],
        map = arena(46, ids),
        g = game(map);
      const repeat = JSON.stringify(map) === JSON.stringify(arena(46, ids));
      g.step([{ mastery: "ice" }, { mastery: "storm" }]);
      g.p[1].cloak = 100;
      const hidden = g.view(0).foe === null && g.view(0).foes.length === 0;
      g.p[0].debuffs.frost.stacks = 6;
      const canUse = g.view(0).me.ultReady;
      g.step([{ ult: true }, {}]);
      const armor = g.view(0).me.iceArmorHp;
      if (g.view(0).me.ultCd !== 19.9 || RULES.panicChance !== 0.1) throw Error("stale rules");
      const q0 = g.p[0];
      Object.assign(q0.debuffs.burn, { timer: 450, stacks: 2 });
      q0.panicRoll = () => 0.05;
      for (let i = 0; i < 10; i++) g.step([{}, {}]);
      const panicking = g.view(0).me;
      if (panicking.panic !== 3 || !panicking.locked || !panicking.iceArmorHp)
        throw Error("armor bypassed panic");
      const paint = (tank) => {
        const c = document.createElement("canvas");
        c.width = 960;
        c.height = 540;
        drawDebuffBar(c.getContext("2d"), tank, 200);
        return c.toDataURL();
      };
      const marker = paint(panicking);
      panicking.debuffs.panic.timer = 0;
      if (paint(panicking) === marker) throw Error("missing panic badge");
      g.step([{ fire: true, dx: -1, ult: true }, {}]);
      if (g.view(0).me.shots || g.view(0).me.panic !== 2.9) throw Error("script bypassed panic");
      for (const count of [11, 21, 31, 51]) {
        const q = series([0, 2, 3], count);
        for (let i = 0; i < count - 1; i++) q.end(ids[i % 2]);
        q.end(null);
        if (q.finished || !q.overtime || q.activeSeats.join() !== "2,3") throw Error("tie");
        q.end(null);
        q.end(3);
        if (!q.finished || q.leaders.join() !== "3") throw Error("overtime");
      }
      return { repeat, hidden, canUse, armor };
    });
    A.deepEqual(result, { repeat: true, hidden: true, canUse: true, armor: 100 });
    A.deepEqual(errors, []);
    console.log(
      "README example, validation recovery, sparse seats, two workers, seed replay, cloak, ice armor and 11/21/31/51 overtime OK",
    );
  } finally {
    await browser.close();
  }
})();
