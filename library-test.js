// Browser regression test for the offline game and deployed branch.
const { chromium } = require("playwright-core");
const A = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const p = await browser.newPage({ viewport: {width: 1280, height: 810} });
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(process.env.GAME_URL ? 25000 : 8000);
    const url = process.env.GAME_URL || pathToFileURL(path.resolve("index.html")).href;
    await p.goto(url, {waitUntil: "domcontentloaded"});
    const open = p.getByText("Open the page", {exact: true});
    if (await open.count()) await open.click();
    const ready = () => p.waitForFunction(() => typeof frame === "object" && frame);
    await ready();
    const fixture = "function decide(s, m) {\n  return {dx: 0, dy: 0, angle: 0, fire: true};\n}";
    const upload = async (i, code, state = "ready") => {
      await p.setInputFiles("#file" + i, {
        name: "bot.js", mimeType: "text/javascript", buffer: Buffer.from(code)
      });
      await p.waitForFunction(([i, state]) => $("seat" + i).dataset.state === state, [i, state]);
    };
    const shot = async label => {
      if (process.env.QA) await p.screenshot({path: process.env.QA + label + ".png"});
    };
    await shot("home-scripts");
    await p.click("#libraryBtn");
    await p.fill("#scriptName", "极光");
    await p.fill("#scriptCode", fixture);
    await p.click("#saveScript");
    await p.waitForFunction(() => $("libraryList").value === "极光");
    await shot("scripts");
    await p.reload({waitUntil: "domcontentloaded"});
    await ready();
    await p.click("#libraryBtn");
    await p.selectOption("#libraryList", "极光");
    await p.waitForFunction(src => $("scriptCode").value === src, fixture);
    await p.selectOption("#libraryList", "");
    await p.fill("#scriptName", "草稿");
    await p.fill("#scriptCode", "function decide( }");
    await p.click("#saveScript");
    await p.waitForFunction(() => $("libraryList").value === "草稿");
    await p.click("#closeLibrary");
    await p.click("#edit");
    await p.selectOption("#saved0", "草稿");
    await p.waitForFunction(() => $("seat0").dataset.state === "error");
    await p.selectOption("#saved0", "极光");
    await p.waitForFunction(() => $("name0").value === "极光");
    await upload(1, fixture);
    await upload(2, fixture);
    await upload(3, "function decide( }", "error");
    await upload(3, fixture + "\n// version 2");
    await p.waitForFunction(() => $("saved0").options.length === 5);
    for (let i = 0; i < 4; i++) {
      A.deepEqual(await p.locator("#saved" + i + " option").evaluateAll(os => os.map(o => o.value)),
        ["", "bot (2).js", "bot.js", "极光", "草稿"]);
    }
    await shot("select-scripts");
    await p.click("#apply");
    await p.click("#start");
    await p.waitForFunction(() => frame.time > 10);
    await p.click("#stop");
    await p.reload({waitUntil: "domcontentloaded"});
    await ready();
    await p.click("#libraryBtn");
    await p.selectOption("#libraryList", "bot (2).js");
    await p.waitForFunction(() => $("scriptCode").value.endsWith("// version 2"));
    p.once("dialog", d => d.accept());
    await p.click("#deleteScript");
    await p.waitForFunction(() => $("libraryList").options.length === 4);
    await p.click("#closeLibrary");
    for (const width of [320, 390]) {
      await p.setViewportSize({width, height: 720});
      for (const [btn, id, close] of [["libraryBtn","library","closeLibrary"],["edit","editor","close"]]) {
        await p.click("#" + btn);
        await shot(id + width);
        A(await p.evaluate(id => $(id).scrollWidth <= $(id).clientWidth, id), id + width);
        await p.click("#" + close);
      }
    }
    await p.evaluate(() => Object.defineProperty(window, "indexedDB", {value: undefined}));
    await p.click("#edit");
    await upload(1, fixture);
    A((await p.innerText("#msg1")).includes("未能自动保存"));
    A(await p.isEnabled("#apply"));
    A.deepEqual(errors, []);
    console.log("Script library OK", p.url());
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
