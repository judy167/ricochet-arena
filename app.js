const $ = (id) => document.getElementById(id),
  order = [0, 2, 3, 1],
  positions = ["左上", "右下", "右上", "左下"];
const defaultName = (i) => "选手" + (i + 1);
let slots = teams.map((_, id) => ({
  id,
  name: defaultName(id),
  key: id < 2 ? id + 1 : 0,
  code: [sources.neon, sources.astra][id] || "",
  file: "",
}));
let world,
  season,
  workers = [],
  running = false,
  roundDone = false,
  queue = [],
  frame,
  busy = false,
  last = 0,
  debt = 0,
  count = 11,
  epoch = 0,
  between = 0;
const players = () => slots.filter((s) => s.code);
const seeds = new Set();
function randomMap() {
  let n;
  do {
    n = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (seeds.has(n));
  seeds.add(n);
  return arena(
    n,
    players().map((s) => s.id),
  );
}
function score(p) {
  for (let i = 0; i < 4; i++) {
    const o = p.find((q) => q.id === i),
      el = $("label" + i);
    el.style.visibility = o ? "visible" : "hidden";
    el.classList.toggle("out", o?.hp === 0);
    $("n" + i).textContent = o ? slots[i].name : "";
    $("wins" + i).textContent = season ? season.wins[i] : "";
  }
  $("round").textContent = season ? `${season.round} / ${season.count}` : "";
}
function banner(text = "", variant = "") {
  $("banner").hidden = !text;
  $("banner").className = variant + (text.length > 18 ? " long" : "");
  $("headline").textContent = text;
}
function dispose() {
  epoch++;
  workers.forEach((w) => w.close());
  workers = [];
  busy = false;
  queue = [];
}
function resetBoard() {
  dispose();
  world = game(randomMap());
  kicks = [];
  flash = [];
  sparks = [];
  roundDone = false;
  debt = between = 0;
  frame = { p: world.p.map((_, i) => world.view(i).me), b: [], items: world.items, time: 0 };
  score(frame.p);
  banner();
  draw(world.map, frame);
}
function finish(text, style = "") {
  dispose();
  running = false;
  document.body.classList.remove("running");
  banner(text, style);
}
function nextRound() {
  resetBoard();
  try {
    for (const s of players()) workers.push(runner(s.code, positions[s.id] + " " + s.name));
    pump();
  } catch (e) {
    finish(e.message, "error");
  }
}
// Only buffer one decision ahead. Effects are emitted on presentation, never in simulation.
async function pump() {
  if (busy || roundDone || !running || queue.length > 5) return;
  const token = epoch;
  busy = true;
  try {
    const moves = await Promise.all(
      workers.map((w, i) => (world.p[i].hp ? w.ask(world.view(i)) : null)),
    );
    if (token !== epoch) return;
    roundDone = world.step(moves, (p, balls, items, time) =>
      queue.push({ p, b: balls.map((b) => ({ ...b })), items: items.slice(), time }),
    );
  } catch (e) {
    if (token === epoch) finish(e.message, "error");
  } finally {
    if (token === epoch) {
      busy = false;
      if (queue.length <= 5) pump();
    }
  }
}
function result(now) {
  const id = world.winner;
  const round = season.round;
  season.end(id);
  score(frame.p);
  $("round").textContent = `${round} / ${season.count}`;
  dispose();
  if (season.finished) {
    const top = season.leaders;
    const names = top.map((i) => slots[i].name).join("、");
    finish(!season.wins[top[0]] ? "全场平局" : names + (top.length > 1 ? " 并列获胜" : " 获胜"));
    sound.play("win");
  } else {
    banner(id === null ? "本局平局" : slots[id].name + " 胜", "small");
    between = now + Math.max(380, 950 / +$("speed").value);
  }
}
function loop(now) {
  const dt = Math.max(0, Math.min(100, now - last));
  last = now;
  if (running && !document.hidden) {
    if (between) {
      if (now >= between) nextRound();
    } else {
      debt = Math.min(360, debt + dt * +$("speed").value);
      while (queue.length && debt >= 10 * (queue[0].time - frame.time)) {
        const prev = frame;
        frame = queue.shift();
        debt -= 10 * (frame.time - prev.time);
        effects(prev, frame);
        if (prev.p.some((o, i) => o.hp && !frame.p[i].hp)) score(frame.p);
      }
      if (!queue.length && roundDone) result(now);
      else pump();
    }
  }
  if (
    !document.hidden &&
    !$("editor").open &&
    (running || sparks.length || (!reduced.matches && now - lastPaint >= 50))
  ) {
    draw(world.map, frame, now);
    lastPaint = now;
  }
  requestAnimationFrame(loop);
}
let lastPaint = 0;
$("start").onclick = () => {
  if (running || players().length < 2 || $("editor").open) return;
  sound.enable();
  sound.play("start");
  running = true;
  document.body.classList.add("running");
  seeds.clear();
  season = series(
    players().map((s) => s.id),
    count,
  );
  nextRound();
};
for (const el of $("counts").children)
  el.onclick = () => {
    if (!running) {
      count = +el.dataset.count;
      for (const btn of $("counts").children) btn.setAttribute("aria-pressed", String(btn === el));
    }
  };
function audioIcon() {
  $("sound").innerHTML = icon(sound.muted ? "volume-off" : "volume");
  $("sound").setAttribute("aria-label", sound.muted ? "打开声音" : "静音");
}
$("sound").onclick = () => {
  sound.toggle();
  audioIcon();
};
audioIcon();
$("banner").insertAdjacentHTML("afterbegin", icon("trophy"));
$("edit").insertAdjacentHTML("afterbegin", icon("users"));
$("start").insertAdjacentHTML("afterbegin", icon("player-play-filled"));
$("speed").before(document.createRange().createContextualFragment(icon("chevrons-right")));
$("close").innerHTML = icon("x");
portrait($("mark"), "#ffcf4a");
// Each seat owns its draft, file input, probe worker and revision counter.
let drafts = [];
function ready(d) {
  return Boolean(d.code) && !d.busy;
}
function report(i) {
  const d = drafts[i],
    el = $("seat" + i),
    msg = $("msg" + i);
  el.dataset.state = d.busy ? "busy" : d.error ? "error" : ready(d) ? "ready" : "empty";
  msg.textContent = d.busy
    ? "正在检查…"
    : d.error || (d.file ? "导入成功 · " + d.file : d.code ? "已就绪" : "未加入");
  if (ready(d)) msg.insertAdjacentHTML("afterbegin", icon("check"));
  for (let k = 1; k <= 2; k++)
    $("preset" + i + "-" + k).setAttribute("aria-pressed", String(d.key === k));
  $("clear" + i).disabled = !(d.busy || d.code || d.error);
  const n = drafts.filter(ready).length;
  $("apply").disabled = n < 2;
  $("ready").textContent = n < 2 ? "至少需要 2 位选手" : n + " 位选手已就绪";
}
function cancelProbe(d) {
  d.rev++;
  d.probe?.close();
  d.probe = null;
  d.busy = false;
}
async function choose(i, key, file) {
  const d = drafts[i];
  cancelProbe(d);
  const rev = d.rev;
  Object.assign(d, { key, code: "", file: "", error: "", busy: !!(key || file) });
  report(i);
  if (!d.busy) return;
  let probe;
  try {
    if (file && file.size > 131072) throw Error("文件超过 128 KiB");
    const code = file ? await file.text() : key === 1 ? sources.neon : sources.astra;
    if (rev !== d.rev) return;
    if (!code.trim()) throw Error("脚本为空");
    probe = d.probe = runner(code, positions[i]);
    const trial = game(arena(46, [i, i ^ 1]));
    const move = await probe.ask(trial.view(0));
    trial.step([move]);
    trial.p[1].cloak = 100;
    await probe.ask(trial.view(0));
    if (rev === d.rev) Object.assign(d, { code, file: file?.name || "" });
  } catch (e) {
    if (rev === d.rev) {
      d.key = 0;
      d.error = String(e.message || e).slice(0, 120);
    }
  } finally {
    probe?.close();
    if (rev === d.rev) {
      d.probe = null;
      d.busy = false;
      report(i);
    }
  }
}
for (const i of order) {
  const right = [1, 2].includes(i);
  const hud = [0, 2].includes(i) ? $("north") : $("south");
  hud.insertAdjacentHTML(
    "beforeend",
    `<div id="label${i}" class="label ${right ? "right" : ""}" style="--team:${teams[i]}"><i></i><span id="n${i}"></span><b id="wins${i}"></b></div>`,
  );
  $("seats").insertAdjacentHTML(
    "beforeend",
    `<section class="seat" id="seat${i}" style="--team:${teams[i]}" aria-label="${positions[i]}">
 <div class="seatHead"><canvas id="tank${i}" width="100" height="100"></canvas><input id="name${i}" type="text" maxlength="12" autocomplete="off" aria-label="${positions[i]}选手名" placeholder="${defaultName(i)}"><button id="clear${i}" class="square" aria-label="移除${positions[i]}选手">${icon("x")}</button></div>
 <div class="options"><button id="preset${i}-1">预设1</button><button id="preset${i}-2">预设2</button><button id="import${i}">${icon("upload")}导入</button></div><input type="file" id="file${i}" accept=".js,.txt" hidden><div class="msg" role="status" id="msg${i}"></div></section>`,
  );
  portrait($("tank" + i), teams[i], right);
  $("clear" + i).onclick = () => choose(i, 0);
  for (let k = 1; k <= 2; k++) $("preset" + i + "-" + k).onclick = () => choose(i, k);
  $("import" + i).onclick = () => $("file" + i).click();
  $("file" + i).onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) choose(i, 0, f);
  };
}
$("edit").onclick = () => {
  if (running) return;
  drafts = slots.map((s) => ({ ...s, rev: 0 }));
  for (const i of order) {
    $("name" + i).value = slots[i].name;
    report(i);
  }
  $("editor").showModal();
};
function discard() {
  drafts.forEach(cancelProbe);
  drafts = [];
}
$("close").onclick = () => {
  discard();
  $("editor").close();
};
$("editor").oncancel = discard;
$("apply").onclick = () => {
  if (running || drafts.filter(ready).length < 2) return;
  slots = drafts.map((d, i) => ({
    id: i,
    name: $("name" + i).value.trim() || defaultName(i),
    code: ready(d) ? d.code : "",
    key: ready(d) ? d.key : 0,
    file: ready(d) ? d.file : "",
  }));
  discard();
  $("editor").close();
  season = null;
  resetBoard();
};
window.addEventListener("pagehide", () => {
  discard();
  dispose();
  running = false;
  sound.ctx?.suspend();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) {
    $("editor").close();
    document.body.classList.remove("running");
    season = null;
    resetBoard();
  }
});
resetBoard();
requestAnimationFrame(loop);
