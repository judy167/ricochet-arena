const { chromium } = require("playwright-core"),
  A = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1240, height: 820 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(
      process.env.GAME_URL || require("url").pathToFileURL(process.cwd() + "/index.html").href,
    );
    A.equal(await page.title(), "坦克大战");
    A.equal(await page.locator("#skin,#seed,#seek,#log").count(), 0);
    const shot = async (name) => {
      if (process.env.QA) await page.screenshot({ path: process.env.QA + name + ".png" });
    };
    const text = (sel) => page.locator(sel).innerText(),
      wait = (sel, val) =>
        page.waitForFunction(
          ([sel, val]) => document.querySelector(sel)?.textContent.includes(val),
          [sel, val],
        );
    const upload = (i, code) =>
      page.setInputFiles("#file" + i, {
        name: "bot.js",
        mimeType: "text/javascript",
        buffer: Buffer.from(code),
      });
    await shot("home");
    await page.click("#edit");
    A.equal(await page.locator(".seat").count(), 4);
    await page.click("#clear1");
    A(await page.isDisabled("#apply"));
    await page.click("#preset2-1");
    await wait("#msg2", "就绪");
    A(await page.isEnabled("#apply"));
    await page.fill("#name2", "木星");
    await page.fill("#name0", "雪豹");
    for (const [js, msg] of [
      ["function decide( }", "错误"],
      ["function decide(){while(true){}}", "超时"],
      ["function decide(){return {}}", "有限"],
      ["", "空"],
      [" ".repeat(131073), "128"],
    ]) {
      await upload(3, js);
      await wait("#msg3", msg);
      A.equal(await page.inputValue("#name2"), "木星");
      A(await page.isEnabled("#apply"));
    }
    await page.setInputFiles("#file3", "example.js");
    await wait("#msg3", "导入成功");
    await page.click("#preset1-2");
    await wait("#msg1", "就绪");
    await shot("import");
    for (const width of [360, 680, 1280]) {
      await page.setViewportSize({ width, height: width === 360 ? 690 : 780 });
      A(
        await page.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            document.querySelector("dialog").scrollWidth <=
              document.querySelector("dialog").clientWidth + 1,
        ),
      );
      if (width === 360) await shot("narrow");
    }
    await page.click("#apply");
    await page.click("#edit");
    A.equal(await page.inputValue("#name2"), "木星");
    A.match(await text("#msg3"), /导入成功/);
    await page.fill("#name2", "未提交");
    await page.keyboard.press("Escape");
    A.equal(await text("#n2"), "木星");
    await page.selectOption("#speed", "4");
    await page.click("#start");
    await page.waitForFunction(() => world.time > 100);
    A(
      await page.evaluate(
        () => world.p.length === 4 && workers.length === 4 && sound.ctx.state === "running",
      ),
    );
    await shot("match");
    await page.click("#sound");
    A(await page.evaluate(() => sound.muted));
    await page.click("#sound");
    await page.selectOption("#speed", "8");
    await page.waitForFunction(() => season.finished, null, { timeout: 180000 });
    await page.waitForTimeout(400);
    A.match(await text("#headline"), /获胜|全场平局/);
    await shot("final");
    console.log(
      "Real four-player series:",
      await text("#headline"),
      await page.evaluate(() => [season.round, season.wins]),
    );
    A(
      await page.evaluate(
        () =>
          !running &&
          workers.length === 0 &&
          season.round === 11 &&
          season.leaders.every(
            (i) => !season.wins[i] || $("headline").textContent.includes(slots[i].name),
          ),
      ),
    );
    await page.click("#edit");
    await page.click("#clear0");
    await page.click("#clear1");
    await page.click("#apply");
    await page.click('[data-count="31"]');
    await page.click("#start");
    await page.waitForFunction(() => world.time > 50);
    A.deepEqual(await page.evaluate(() => [season.count, ...world.p.map((o) => o.id)]), [31, 2, 3]);
    A.deepEqual(errors, []);
    console.log(
      "Seats, validation, cancel, sound, speed, corner names, four-player series, sparse restart OK",
    );
  } finally {
    await browser.close();
  }
})();
