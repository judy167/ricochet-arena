// Dual-track acceptance test: real workers keep the live watchdog; replay mode
// accepts slow decisions, records only actions, and reproduces the same series.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 868 } });
    const errors = [];
    page.on("pageerror", (e) => {
      console.log(e.stack);
      errors.push(e.message);
    });
    page.setDefaultTimeout(120000);
    const url = pathToFileURL(process.cwd() + "/index.html").href;
    await page.goto(url);

    // A. Defaults and bilingual labels.
    assert.equal(await page.getAttribute('#tracks [data-track="live"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute('#tracks [data-track="replay"]', "aria-pressed"), "false");
    assert.equal(await page.evaluate(() => trackMode), "live");
    await page.evaluate(() => setLang("en"));
    assert.equal((await page.textContent('#tracks [data-track="replay"]')).trim(), "Replay");
    await page.evaluate(() => setLang("zh"));

    // B. The live watchdog is still 1800/600 ms; offline workers can overrun it.
    const timing = await page.evaluate(async () => {
      const code =
        "function decide(s){const end=performance.now()+800;while(performance.now()<end){}return {dx:0,dy:0,angle:0,fire:false}}";
      const live = runner(code, "slow-live");
      await live.ask({});
      let liveError = "";
      try {
        await live.ask({});
      } catch (e) {
        liveError = e.message;
      }
      live.close();
      const offline = runner(code, "slow-offline", { timeout: 0, firstTimeout: 0 });
      const t0 = performance.now();
      const move = await offline.ask({});
      const elapsed = performance.now() - t0;
      offline.close();
      return { liveError, elapsed, move, timeoutText: T("runnerTimeout") };
    });
    assert(timing.liveError.includes(timing.timeoutText), timing.liveError);
    assert(timing.elapsed >= 780, String(timing.elapsed));
    assert.equal(timing.move.fire, false);
    console.log("watchdogs", timing.liveError, "offline ms", Math.round(timing.elapsed));

    // C. Stop must terminate a worker that never returns, without late playback.
    await page.evaluate(() => {
      slots[0].code = "function decide(){while(true){}}";
    });
    await page.click('#tracks [data-track="replay"]');
    assert.equal(await page.evaluate(() => trackMode), "replay");
    await page.click("#start");
    await page.waitForFunction(() => preparing && !$("prepare").hidden);
    assert.equal(await page.isDisabled("#pause"), true);
    await page.click("#stop");
    await page.waitForFunction(() => !running && replayRun === null && workers.length === 0);
    await page.waitForTimeout(350);
    assert(await page.evaluate(() => !running && replayRun === null && !preparing && $("prepare").hidden && $("replayBadge").hidden));

    // D. Reload and run a full four-bot series through both phases.
    await page.reload();
    await page.selectOption("#speed", "8");
    await page.fill("#seedInput", "dual-track-regression-2026");
    await page.click('#tracks [data-track="replay"]');
    await page.click("#start");
    const during = await page.evaluate(() => ({
      preparing,
      hidden: $("prepare").hidden,
      title: $("prepareTitle").textContent,
      detail: $("prepareDetail").textContent,
      badge: $("replayBadge").hidden,
    }));
    assert.equal(during.preparing, true);
    assert.equal(during.hidden, false);
    assert(during.title.includes("预计算"), during.title);
    assert(during.detail.length > 0);
    assert.equal(during.badge, true);
    if (process.env.QA) await page.screenshot({ path: process.env.QA + "dual-track-preparing.png" });

    await page.waitForFunction(
      () => replayRun?.playing === true,
      null,
      { timeout: 180000 },
    );
    const planned = await page.evaluate(() =>
      replayRun.rounds.map((r) => ({ winner: r.winner, actions: r.actions.length, mapSeed: r.map.seed })),
    );
    assert(planned.length >= 11, "a full best-of-11 series");
    assert(planned.every((r) => r.actions > 0 && Number.isFinite(r.mapSeed)));
    const first = await page.evaluate(() => ({
      preparing,
      hidden: $("prepare").hidden,
      badge: $("replayBadge").hidden,
      workers: workers.length,
      playing: replayRun.playing,
      round: season.round,
      queued: queue.length,
      // One engine step records up to six snapshots, so refilling stops at
      // the target and may overshoot by the final step.
      maxQueue: REPLAY_BUFFER_FRAMES + 6,
    }));
    assert.equal(first.preparing, false);
    assert.equal(first.hidden, true);
    assert.equal(first.badge, false);
    assert.equal(first.workers, 0);
    assert.equal(first.playing, true);
    assert.equal(first.round, 1);
    assert(first.queued > 0 && first.queued <= first.maxQueue, JSON.stringify(first));
    if (process.env.QA) {
      await page.waitForFunction(() => frame.time > 200);
      await page.screenshot({ path: process.env.QA + "dual-track-replaying.png" });
    }

    const wins = [0, 0, 0, 0];
    for (const r of planned) if (r.winner !== null) wins[r.winner]++;
    await page.waitForFunction(() => !running && !$("banner").hidden, null, { timeout: 180000 });
    const final = await page.evaluate(() => ({
      wins: [...season.wins],
      finished: season.finished,
      leaders: [...season.leaders],
      workers: workers.length,
      replayRun,
      preparing,
      footerVisible: getComputedStyle($("start")).display !== "none" && $("start").getBoundingClientRect().width > 0,
      headline: $("headline").textContent,
      badge: $("replayBadge").hidden,
    }));
    assert.deepEqual(final.wins, wins);
    assert.equal(final.finished, true);
    assert.equal(final.leaders.length, 1);
    assert.equal(final.workers, 0);
    assert.equal(final.replayRun, null);
    assert.equal(final.preparing, false);
    assert.equal(final.footerVisible, true);
    assert.equal(final.badge, true);
    assert(final.headline.length > 0);
    console.log("replayed rounds", planned.length, "wins", wins.join("/"), "headline", final.headline);
    if (process.env.QA) await page.screenshot({ path: process.env.QA + "dual-track-finished.png" });

    // E. The untouched live track still advances through real workers.
    await page.reload();
    await page.selectOption("#speed", "8");
    await page.fill("#seedInput", "dual-track-live-smoke");
    await page.click("#start");
    await page.waitForFunction(() => running && !preparing && replayRun === null && workers.length > 0 && frame.time > 80);
    assert.equal(await page.evaluate(() => trackMode), "live");
    await page.click("#stop");
    assert.equal(await page.evaluate(() => !running && workers.length === 0), true);
    console.log("live smoke ok");

    // F. Footer and preparation card remain inside narrow viewports.
    await page.reload();
    for (const [width, height] of [[320, 660], [390, 824], [1280, 720], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert(
        await page.evaluate(() => {
          const box = (sel) => document.querySelector(sel).getBoundingClientRect();
          return (
            document.body.scrollWidth <= innerWidth &&
            box("#start").bottom <= innerHeight &&
            [...document.querySelectorAll("footer button")].every((b) => {
              const r = b.getBoundingClientRect();
              return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0;
            })
          );
        }),
        "footer overflow at " + width + "x" + height,
      );
    }
    assert.deepEqual(errors, []);
    console.log("dual-track-test OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
