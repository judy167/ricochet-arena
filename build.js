const fs = require("node:fs"),
  read = (n) => fs.readFileSync(n, "utf8");
const sources = Object.fromEntries(
  ["rush", "sniper", "phantom", "guardian"].map((k) => [k, read(k + ".js")]),
);
const materialData = Object.fromEntries(["rock","lava","ice","storm"].map(k=>[
  k, "data:image/webp;base64,"+fs.readFileSync("materials/"+k+".webp").toString("base64")
]));
const musicData = Object.fromEntries(["dawn", "horizon"].map(name => [
  name, fs.readFileSync("audio/" + name + ".mp3").toString("base64")
]));
const gameCode =
  "const sources=" +
  JSON.stringify(sources).replaceAll("<", "\\u003c") +
  ";\n" +
  ["i18n.js", "arena.js", "engine.js", "series.js", "icons.js", "music.js", "sound.js", "surfaces.js", "draw.js", "runner.js", "library.js", "app.js"]
    .map(read)
    .join("\n");
const template = read("template.html");
function build(filename, html, materials, music) {
  const js = "const musicData=" + JSON.stringify(music) + ";\n" +
    "const materialData=" + JSON.stringify(materials) + ";\n" + gameCode;
  fs.writeFileSync(filename, html.replace("/*LIB*/", () => js));
}

// Keep the downloadable edition self-contained. The web edition only needs
// the referee, bots and interface before the first round can start.
build("index.html", template, materialData, musicData);
// GitHack redirects images and audio to the original repository.
const assets = "'self' https://raw.githubusercontent.com/judy167/ricochet-arena/";
build("play.html",
  template.replace("img-src data:;", "img-src data: " + assets + "; media-src " + assets + ";"),
  Object.fromEntries(Object.keys(materialData).map(k => [k, "materials/" + k + ".webp"])),
  null);
