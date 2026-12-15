const $ = (id) => document.getElementById(id),
  tags = { shield: "无敌", power: "强化", prism: "三弹道", cloak: "隐身" },
  format = (t) =>
    [Math.floor(t / 6000), Math.floor(t / 100) % 60]
      .map((v) => String(v).padStart(2, "0"))
      .join(":");
const slots = ["neon", "astra"].map((key) => ({
  key,
  code: sources[key],
  name: key.toUpperCase(),
}));
let map,
  gameState,
  playing = false,
  ended = false,
  frame = 0,
  frames = [],
  workers = [],
  flipped = false,
  epoch = 0,
  busy = false,
  debt = 0,
  last = 0,
  seed = 0,
  trace = [],
  stopped = false;
function theme() {
  styleId = +$("skin").value;
  C = palettes[styleId];
  C.forEach((x, i) => document.body.style.setProperty("--c" + i, x));
  document.body.dataset.s = styleId;
  paint();
}
function note(time, text) {
  const el = document.createElement("div");
  el.textContent = format(time) + "　" + text;
  $("log").prepend(el);
  if ($("log").children.length > 80) $("log").lastChild.remove();
}
function keep(p, b, items, time) {
  const prev = frames.at(-1)?.p;
  if (prev)
    p.forEach((o, i) => {
      for (let k of Object.keys(tags))
        if (o[k] > prev[i][k]) note(time, slots[i].name + " 拾取 " + tags[k]);
      if (prev[i].cloak > 0 && !o.cloak)
        note(
          time,
          slots[i].name + (o.shots > prev[i].shots ? " 开火现身" : " 隐身结束"),
        );
      if (o.hits > prev[i].hits) note(time, slots[i].name + " 命中");
      if (o.misses > prev[i].misses) note(time, slots[i].name + " 近距落空");
    });
  frames.push({ p, b: b.map((v) => ({ ...v })), items: [...items], time });
}
function halt() {
  playing = false;
  workers.forEach((w) => w.close());
  workers = [];
}
function problem(e) {
  halt();
  stopped = true;
  $("error").textContent =
    String(e.message || e).slice(0, 220) + "。点击「脚本调试」修改后重开。";
  paint();
}
function load(value) {
  epoch++;
  halt();
  busy = ended = stopped = false;
  seed = value >>> 0;
  $("seed").value = seed;
  $("log").replaceChildren();
  $("error").textContent = "";
  map = arena(seed);
  if (flipped) map.start.reverse();
  gameState = game(map);
  frames = [];
  frame = debt = 0;
  trace = [];
  keep(
    gameState.p.map((o) => ({ ...o })),
    [],
    gameState.items,
    0,
  );
  slots.forEach((s, i) => ($("n" + i).textContent = s.name));
  $("round").textContent = "三环 · " + (flipped ? "换边" : "首局");
  try {
    for (const [i, s] of slots.entries())
      workers.push(runner(s.code, (i ? "B " : "A ") + s.name));
    playing = true;
    paint();
  } catch (e) {
    problem(e);
  }
}
function paint() {
  if (!frames.length) return;
  const { p, b, items, time } = frames[frame];
  draw(map, p, b, items, time);
  p.forEach((o, i) => {
    $("h" + i).textContent = Math.ceil(o.hp);
    $("b" + i).style.width = o.hp + "%";
    const status = [
      o.zone === "ice" ? "减速" : o.zone === "lava" ? "灼烧" : "",
      o.locked ? "禁射" : "",
    ]
      .filter(Boolean)
      .join(" ");
    $("s" + i).textContent = `命中 ${o.hits}/${o.shots} · ${status || "正常"}`;
    $("f" + i).textContent =
      Object.keys(tags)
        .filter((k) => o[k] > 0)
        .map((k) => `${tags[k]} ${o[k].toFixed(1)}s`)
        .join(" / ") || `拾取 ${o.picks}　近距落空 ${o.misses}`;
  });
  $("clock").textContent = format(time);
  $("seek").max = frames.length - 1;
  $("seek").value = frame;
  const over = ended && frame === frames.length - 1;
  if (over) playing = false;
  $("play").textContent =
    over || stopped ? "再开一局" : playing ? "暂停" : "继续";
  $("state").textContent = stopped
    ? "脚本中止"
    : over
      ? p[0].hp === p[1].hp
        ? "平局"
        : slots[+!p[0].hp].name + " 获胜"
      : playing
        ? "对战中"
        : "已暂停";
  $("readout").textContent =
    `${(time / 100).toFixed(2)} s　·　场上增益 ${items.length}　·　${over ? "已结束" : `下次 +2：${((500 - (time % 500)) / 100).toFixed(1)} s`}`;
}
async function advance(single = false) {
  if (busy || stopped || ended) return;
  const id = epoch;
  busy = true;
  try {
    const snap = workers.map((w, i) => gameState.view(i));
    const acts = await Promise.all(workers.map((w, i) => w.ask(snap[i])));
    if (id !== epoch) return;
    trace = snap.map((s, i) => ({ action: acts[i], state: s }));
    ended = gameState.step(acts, keep);
    if (single) frame = frames.length - 1;
    if (ended) {
      workers.forEach((w) => w.close());
      workers = [];
    }
  } catch (e) {
    if (id === epoch) problem(e);
  } finally {
    if (id === epoch) {
      busy = false;
      paint();
    }
  }
}
function loop(t) {
  if (playing) {
    debt = Math.min(
      320,
      debt + Math.min(100, t - last) * Number($("speed").value),
    );
    while (debt >= 20 && frame < frames.length - 1) {
      frame++;
      debt -= 20;
    }
    if (frame > 15000) {
      frames.splice(0, 5000);
      frame -= 5000;
    }
    if (frame === frames.length - 1 && !ended && !busy) advance();
    paint();
  }
  last = t;
  requestAnimationFrame(loop);
}
$("play").onclick = () => {
  if (stopped || (ended && frame === frames.length - 1)) return load(seed);
  playing = !playing;
  paint();
};
$("step").onclick = () => {
  playing = false;
  if (frame < frames.length - 1) {
    frame = Math.min(frames.length - 1, frame + 5);
    paint();
  } else advance(true);
};
$("seek").oninput = () => {
  playing = false;
  frame = +$("seek").value;
  paint();
};
$("skin").onchange = theme;
$("swap").onclick = () => {
  flipped = !flipped;
  load(seed);
};
$("replay").onclick = () => load(seed);
$("random").onclick = () => {
  flipped = false;
  load(crypto.getRandomValues(new Uint32Array(1))[0]);
};
$("load").onclick = () => {
  let s = $("seed").value;
  if (!/^\d+$/.test(s) || +s > 4294967295) {
    $("seed").value = seed;
    return;
  }
  load(+s);
};
$("rulesBtn").onclick = () => {
  $("rules").open = !$("rules").open;
  if ($("rules").open) window.scrollTo(0, document.body.scrollHeight);
};
function pickSide() {
  let slot = slots[+$("side").value];
  $("preset").value = slot.key;
  $("source").value = slot.code;
  $("hint").textContent = $("debug").textContent = "";
  $("file").value = "";
}
$("edit").onclick = () => {
  playing = false;
  paint();
  pickSide();
  $("editor").showModal();
};
$("close").onclick = () => $("editor").close();
$("side").onchange = pickSide;
$("preset").onchange = () => {
  const k = $("preset").value;
  if (k !== "custom") $("source").value = sources[k];
};
$("source").oninput = () => ($("preset").value = "custom");
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 131072) {
    $("hint").textContent = "文件超过 128 KiB";
    return;
  }
  $("source").value = await f.text();
  $("preset").value = "custom";
};
$("inspect").onclick = () => {
  const i = +$("side").value;
  $("debug").textContent =
    "最近一次实际决策（非回看帧）\n" +
    JSON.stringify(trace[i] || gameState.view(i), null, 2);
};
$("apply").onclick = () => {
  const i = +$("side").value,
    key = $("preset").value,
    code = $("source").value;
  if (!code.trim() || new Blob([code]).size > 131072) {
    $("hint").textContent = "请提供非空且不超过 128 KiB 的脚本";
    return;
  }
  slots[i] = {
    key,
    code,
    name: key === "custom" ? "BOT " + (i ? "B" : "A") : key.toUpperCase(),
  };
  $("editor").close();
  load(seed);
};
$("export").onclick = () => {
  const link = document.createElement("a");
  link.download = "player-" + $("side").value + ".js";
  link.href = URL.createObjectURL(
    new Blob([$("source").value], { type: "text/javascript" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
};
document.onkeydown = (e) => {
  if (
    $("editor").open ||
    ["SELECT", "INPUT", "BUTTON"].includes(e.target.tagName)
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    $("play").click();
  }
};
window.onpagehide = halt;
theme();
$("random").click();
requestAnimationFrame(loop);
