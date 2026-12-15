const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  let b = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await b.newPage({ viewport: { width: 1120, height: 850 } }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 180));
    });
    page.setDefaultTimeout(5000);
    await page.goto(require("url").pathToFileURL(process.cwd() + "/index.html").href);
    await page.waitForFunction(() => gameState.time >= 50);
    await page.click("#play");
    await page.waitForTimeout(120);
    const before = await page.evaluate(() => frames[frame].time);
    await page.click("#step");
    await page.waitForFunction((t) => frames[frame].time > t, before);
    for (let width of [1120, 390]) {
      await page.setViewportSize({ width, height: 850 });
      for (let i = 0; i < 3; i++) {
        await page.selectOption("#skin", String(i));
        assert(
          await page.evaluate(
            () =>
              document.body.scrollWidth <= innerWidth &&
              document.querySelector("canvas").clientWidth > innerWidth * 0.8,
          ),
        );
        await page.screenshot({ path: `../qa2-${width}-${i}.png` });
      }
    }
    assert((await page.textContent("#readout")).includes("下次 +2"));
    await page.click("#swap");
    await page.waitForFunction(() => gameState.time > 0 && gameState.p[0].x > 480);
    await page.click("#random");
    await page.waitForFunction(() => gameState.time >= 30);
    await page.click("#edit");
    await page.fill(
      "#source",
      "function decide(s,m){ s.me.hp=800;if(s.foe)s.foe.hp=0;s.rules.speed=9999;return {dx:100,dy:0,angle:0,fire:true,hp:999,damage:900}}",
    );
    await page.click("#apply");
    await page.waitForFunction(() => gameState.time >= 20);
    assert(
      await page.evaluate(
        () =>
          gameState.p[0].hp <= 100 &&
          gameState.p[1].hp > 0 &&
          gameState.balls.every((b) => b.damage <= 40) &&
          Math.abs(gameState.p[0].vx) < 151,
      ),
    );
    await page.click("#edit");
    await page.fill("#source", "function decide(){while(true){}}");
    await page.click("#apply");
    await page.waitForFunction(() => document.querySelector("#error").textContent.includes("超时"));
    await page.click("#edit");
    await page.fill("#source", "function decide( }");
    await page.click("#apply");
    await page.waitForFunction(() => document.querySelector("#error").textContent.length > 0);
    await page.click("#edit");
    await page.selectOption("#preset", "example");
    await page.click("#apply");
    await page.waitForFunction(() => gameState.time >= 30);
    await page.click("#play");
    await page.click("#replay");
    await page.waitForFunction(() => gameState.time >= 50);
    await page.evaluate(() => {
      const e = document.querySelector("#seek");
      e.value = 1;
      e.dispatchEvent(new Event("input"));
    });
    assert(await page.evaluate(() => frame === 1 && !playing));
    await page.click("#edit");
    await page.selectOption("#side", "1");
    await page.setInputFiles("#file", "example.js");
    await page.waitForFunction(() => document.querySelector("#source").value.includes("入门示例"));
    await page.click("#inspect");
    assert((await page.textContent("#debug")).includes("rules"));
    await page.click("#apply");
    await page.waitForFunction(() => gameState.time >= 30);
    assert.equal(await page.textContent("#n1"), "BOT B");
    await page.click("#edit");
    await page.selectOption("#preset", "astra");
    await page.click("#apply");
    await page.click("#edit");
    await page.selectOption("#side", "0");
    await page.selectOption("#preset", "neon");
    await page.click("#apply");
    await page.fill("#seed", "46");
    await page.click("#load");
    await page.selectOption("#speed", "8");
    await page.waitForFunction(() => ended, null, { timeout: 20000 });
    assert.deepEqual(
      await page.evaluate(() => [
        gameState.time,
        ...gameState.p.map((o) => o.hp),
        ...gameState.p.map((o) => o.picks),
      ]),
      [2273, 60, 0, 0, 1],
    );
    console.log("file import, snapshot, seed 46 full browser match OK");
    console.log(
      "UI: dual worker, pause/step, 3 skins × 2 sizes, swap/random, mutation, timeout, syntax recovery, seek OK",
      errors,
    );
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})();