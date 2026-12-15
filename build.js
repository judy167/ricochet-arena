const fs = require("node:fs"),
  read = (n) => fs.readFileSync(n, "utf8");
const sources = Object.fromEntries(
  ["rush", "sniper", "phantom", "guardian"].map((k) => [k, read(k + ".js")]),
);
const materialData = Object.fromEntries(["rock","lava","ice","storm"].map(k=>[
  k, "data:image/webp;base64,"+fs.readFileSync("materials/"+k+".webp").toString("base64")
]));
const musicData = Object.fromEntries(["overdrive", "voltage"].map(name => [
  name, fs.readFileSync("audio/" + name + ".mp3").toString("base64")
]));
const js =
  "const musicData=" + JSON.stringify(musicData) + ";\n" +
  "const materialData=" + JSON.stringify(materialData) + ";\n" +
  "const sources=" +
  JSON.stringify(sources).replaceAll("<", "\\u003c") +
  ";\n" +
  ["arena.js", "engine.js", "series.js", "icons.js", "music.js", "sound.js", "surfaces.js", "draw.js", "runner.js", "app.js"]
    .map(read)
    .join("\n");
fs.writeFileSync(
  "index.html",
  read("template.html").replace("/*LIB*/", () => js),
);
