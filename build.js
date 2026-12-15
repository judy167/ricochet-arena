const fs = require("node:fs"),
  read = (n) => fs.readFileSync(n, "utf8");
const sources = Object.fromEntries(["neon", "astra"].map((k) => [k, read(k + ".js")]));
const js =
  "const sources=" +
  JSON.stringify(sources).replaceAll("<", "\\u003c") +
  ";\n" +
  ["arena.js", "engine.js", "series.js", "icons.js", "sound.js", "draw.js", "runner.js", "app.js"]
    .map(read)
    .join("\n");
fs.writeFileSync(
  "index.html",
  read("template.html").replace("/*LIB*/", () => js),
);
