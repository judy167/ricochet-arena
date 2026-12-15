// Exercise the same standalone file inside an opaque, unprivileged iframe.
const { chromium } = require("playwright-core"),
  A = require("node:assert/strict"),
  fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.route("https://panel.test/", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }),
    );
    await page.goto("https://panel.test/");
    await page.setContent(
      '<iframe sandbox="allow-scripts" allow="autoplay" style="border:0;width:360px;height:700px"></iframe>',
    );
    await page
      .locator("iframe")
      .evaluate((el, html) => (el.srcdoc = html), fs.readFileSync("index.html", "utf8"));
    const f = page.frames()[1];
    await f.waitForSelector("#label0");
    const blocked = await browser.newPage();
    await blocked.route("https://panel.test/blocked", (route) =>
      route.fulfill({
        contentType: "text/html",
        headers: { "Content-Security-Policy": "worker-src 'none'" },
        body: fs.readFileSync("index.html", "utf8"),
      }),
    );
    await blocked.goto("https://panel.test/blocked");
    await blocked.click("#start");
    await blocked.waitForSelector("#banner", { timeout: 5000 });
    A.match(await blocked.innerText("#headline"), /浏览器/);
    A.doesNotMatch(await blocked.innerText("#headline"), /NaN|undefined/);
    await blocked.close();
    const size = (w, h) =>
      page.locator("iframe").evaluate(
        (el, [w, h]) => {
          el.style.width = w + "px";
          el.style.height = h + "px";
        },
        [w, h],
      );
    for (const [w, h] of [
      [360, 700],
      [740, 360],
      [320, 568],
      [720, 520],
      [640, 360],
      [568, 320],
      [667, 375],
      [390, 530],
      [844, 390],
      [480, 320],
      [640, 480],
      [700, 501],
    ]) {
      await size(w, h);
      await f.waitForFunction((w) => innerWidth === w, w);
      A(
        await f.evaluate(() =>
          ["sound", "edit", "start", "speed"].every((id) => {
            const el = document.getElementById(id),
              r = el.getBoundingClientRect();
            return (
              r.left >= 0 &&
              document
                .elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
                ?.closest("button,select") === el &&
              r.top >= 0 &&
              r.bottom <= innerHeight &&
              r.right <= innerWidth &&
              el.scrollWidth <= el.clientWidth + 1
            );
          }),
        ),
        `visible controls ${w}`,
      );
    }
    await size(420, 620);
    await f.click("#edit");
    const importCode = (i, code) =>
      f.setInputFiles("#file" + i, {
        name: "friend.js",
        mimeType: "text/javascript",
        buffer: Buffer.from(code),
      });
    const good =
      "function decide(s,m){m.n=(m.n||0)+1;s.me.hp=999;s.rules.speed=5000;return {dx:200,dy:0,angle:0,fire:true,hp:999,damage:999}}";
    await importCode(
      2,
      `function decide(s,m){if(m.t!==undefined&&m.t>=s.t)throw Error('重复帧');m.t=s.t;return {dx:0,dy:0,angle:0,fire:false}}`,
    );
    await f.waitForFunction(() => !drafts[2].busy);
    A.match(await f.innerText("#msg2"), /导入成功/);
    await importCode(0, "function decide(){while(true){}}");
    await f.click("#preset0-2");
    await importCode(2, good);
    await importCode(3, good);
    await f.click("#clear1");
    await f.waitForFunction(() => drafts.filter(ready).length === 3);
    await f.fill("#name3", "小黄");
    await f.click("#apply");
    await f.click('[data-count="21"]');
    await f.selectOption("#speed", "8");
    await f.click("#start");
    await f.waitForFunction(() => world.time >= 40);
    A(
      await f.evaluate(
        () =>
          season.count === 21 &&
          workers.length === 3 &&
          world.p.every((o) => o.hp <= 100 && Math.hypot(o.vx, o.vy) <= 150.001) &&
          world.balls.every((b) => b.damage <= 40) &&
          slots[0].key === 2 &&
          slots[3].name === "小黄",
      ),
    );
    await f.waitForTimeout(2100);
    A(await f.evaluate(() => running && !$("editor").open));
    await size(320, 568);
    A(
      await f.evaluate(() => {
        banner(
          "超长选手名字测试样例一二、超长选手名字测试样例三四、超长选手名字测试样例五六、超长选手名字测试样例七八 并列获胜",
        );
        return $("banner").scrollHeight <= $("banner").clientHeight + 1;
      }),
      "long podium",
    );
    await f.evaluate(() => finish("测试结束"));
    await f.click("#edit");
    await importCode(
      3,
      'function decide(s){if(s.t>0.1)throw Error("脚本中断");return {dx:0,dy:0,angle:0,fire:false}}',
    );
    await f.waitForFunction(
      () => $("msg3").innerText.includes("导入成功") && drafts[3].code.includes("脚本中断"),
    );
    await f.click("#apply");
    await f.click("#start");
    await f.waitForFunction(() => !running && $("headline").innerText.includes("脚本中断"));
    A(await f.evaluate(() => workers.length === 0 && season.wins.every((n) => !n)));
    await f.click("#edit");
    await f.click("#preset3-1");
    await f.waitForFunction(() => ready(drafts[3]));
    await f.click("#apply");
    await f.click("#start");
    await f.waitForFunction(() => running && world.time >= 50);
    A.deepEqual(errors, []);
    console.log(
      "Sandboxed panel: narrow/landscape, concurrent uploads, stale validation, 3 players × 21, mutation isolation, long podium OK",
    );
  } finally {
    await browser.close();
  }
})();
