// Compare the real master output with music only and with a dense effects loop.
const A = require("node:assert/strict"),
  { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const p = await browser.newPage();
    await p.goto(require("url").pathToFileURL(process.cwd() + "/index.html").href);
    const result = await p.evaluate(async () => {
      const connect = AudioNode.prototype.connect;
      let meter;
      AudioNode.prototype.connect = function (to, ...args) {
        if (to instanceof AudioDestinationNode) {
          meter = this.context.createAnalyser();
          meter.fftSize = 4096;
          connect.call(this, meter);
        }
        return connect.call(this, to, ...args);
      };
      sound.enable();
      AudioNode.prototype.connect = connect;
      await sound.ctx.resume();
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const data = new Float32Array(meter.fftSize);
      async function measure(track, fx, volume = 0.5) {
        sound.setVolume("music", volume);
        sound.setVolume("effects", volume);
        await sound.music(track, track >= 0);
        await wait(220);
        let energy = 0,
          peak = 0,
          frames = 0;
        const start = sound.ctx.currentTime;
        while (sound.ctx.currentTime - start < 2.2) {
          if (fx) {
            sound.play("shot");
            if (frames % 2 === 0) sound.play("hit");
            if (frames % 4 === 0) sound.play("bounce");
            if (frames % 10 === 0) sound.play("ko");
          }
          await wait(84);
          meter.getFloatTimeDomainData(data);
          for (const x of data) {
            energy += x * x;
            peak = Math.max(peak, Math.abs(x));
          }
          frames++;
        }
        sound.music(track, false);
        await wait(300);
        return {
          db: Math.round(100 * 10 * Math.log10(energy / (data.length * frames))) / 100,
          peak,
        };
      }
      const effects = await measure(-1, true),
        tracks = [];
      for (const skin of [1,0]) tracks.push(await measure(skin, false));
      const full = await measure(1, true, 1);
      const fast = await measure(0, true, 1);
      return { effects, tracks, full, fast };
    });
    console.log(JSON.stringify(result));
    A(
      result.tracks.every((t) => result.effects.db >= t.db - 1 && result.effects.db <= t.db + 5),
      "dense combat effects should be audible alongside the music",
    );
    A(result.fast.peak < 1 && result.full.peak < 1, "clipping");
  } finally {
    await browser.close();
  }
})();
