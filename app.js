const $ = (id) => document.getElementById(id),
  order = [0, 2, 3, 1],
  positions = ["左上", "右下", "右上", "左下"];

const PRESETS = [
  { key: 1, id: "rush", label: "突击", name: "烈焰突击" },
  { key: 2, id: "sniper", label: "弹射", name: "棱镜狙击" },
  { key: 3, id: "phantom", label: "刺客", name: "幽影刺客" },
  { key: 4, id: "guardian", label: "守卫", name: "寒冰守卫" },
];
const defaultName = (i) => PRESETS[i]?.name || "选手" + (i + 1);
const fileStem = (name) => (name || "").replace(/\.(?:js|txt)$/i, "").trim().slice(0, 16);

let slots = teams.map((_, id) => ({
  id,
  name: PRESETS[id].name,
  key: PRESETS[id].key,
  code: sources[PRESETS[id].id] || "",
  file: "",
}));

let world,
  season,
  workers = [],
  running = false,
  paused = false,
  roundDone = false,
  queue = [],
  frame,
  busy = false,
  last = 0,
  debt = 0,
  count = 11,
  epoch = 0,
  between = 0,
  seedCounter = 0;

// Cached HUD state to avoid redundant DOM writes on every frame
const hudCache = {
  ammo: ["", "", "", ""],
  hp: [-1, -1, -1, -1],
  round: "",
  seed: "",
  mastery: ["", "", "", ""],
};

const players = () => slots.filter((s) => s.code);
const seeds = new Set();
let matchSeedLog = [];
let activeRefereeInput = "";

function hashSeedStr(str) {
  if (/^\d+$/.test(str)) return Number(str) >>> 0;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function randomMap() {
  let n;
  if (activeRefereeInput) {
    const base = hashSeedStr(activeRefereeInput);
    const roundIdx = season ? season.round : 1;
    let x = (base ^ Math.imul(roundIdx, 0x9e3779b1)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    n = (x ^ (x >>> 16)) >>> 0;
  } else {
    do {
      const buf = new Uint32Array(2);
      crypto.getRandomValues(buf);
      const entropy =
        (Date.now() >>> 0) ^
        (Math.floor(performance.now() * 1000) >>> 0) ^
        (++seedCounter * 0x9e3779b1);
      n = (buf[0] ^ Math.imul(buf[1] ^ entropy, 0x85ebca6b)) >>> 0;
    } while (seeds.has(n));
  }
  seeds.add(n);
  matchSeedLog.push(n);
  const roundSeats = season ? season.seatsForRound() : players().map((s) => s.id);
  return arena(n, roundSeats);
}

function score(p, force = false) {
  for (let i = 0; i < 4; i++) {
    const o = p.find((q) => q.id === i),
      el = $("label" + i);
    el.style.visibility = o ? "visible" : "hidden";
    el.classList.toggle("out", o?.hp === 0);
    const mKey = o?.mastery || "";
    if (force || hudCache.mastery[i] !== mKey) {
      hudCache.mastery[i] = mKey;
      const nameEl = $("n" + i);
      if (nameEl) {
        nameEl.textContent = o ? slots[i].name : "";
        nameEl.style.color =
          mKey === "lava" ? "#ff884d" : mKey === "ice" ? "#66e8ff" : mKey === "storm" ? "#ffe366" : "";
      }
      if (force) $("wins" + i).textContent = season ? season.wins[i] : "";
    }
    const hpPct = o ? Math.round(Math.max(0, Math.min(100, (o.hp / RULES.hp) * 100))) : 0;
    if (force || hudCache.hp[i] !== hpPct) {
      hudCache.hp[i] = hpPct;
      const bar = $("hpbar" + i);
      if (bar) bar.style.width = hpPct + "%";
    }
    let ammoHtml = "";
    if (o && o.hp > 0) {
      if (o.mastery === "lava") ammoHtml += '<em class="el-m el-fire" title="精通火域">精火</em>';
      else if (o.mastery === "ice") ammoHtml += '<em class="el-m el-ice" title="精通冰域">精冰</em>';
      else if (o.mastery === "storm") ammoHtml += '<em class="el-m el-bolt" title="精通雷域">精雷</em>';
      if (o.ammo?.fire > 0) ammoHtml += '<em class="el-fire">火弹</em>';
      if (o.ammo?.ice > 0) ammoHtml += '<em class="el-ice">冰弹</em>';
      if (o.ammo?.lightning > 0) ammoHtml += '<em class="el-bolt">雷弹</em>';
    }
    if (force || hudCache.ammo[i] !== ammoHtml) {
      hudCache.ammo[i] = ammoHtml;
      const ammoEl = $("ammo" + i);
      if (ammoEl) ammoEl.innerHTML = ammoHtml;
    }
  }
  const skinName = world?.map ? ARENA_SKINS[(world.map.skin ?? 0) % ARENA_SKINS.length].name : "";
  const boost = world?.map?.boostLabel || "";
  const esc = frame?.escalation || 0;
  const dmgText = esc > 0 ? ` · 特效×${(frame.dmgScale || 1).toFixed(2).replace(/\.?0+$/, "")}` : "";
  const roundPrefix = season
    ? season.overtime
      ? `加赛决胜 第 ${season.round} 局`
      : `第 ${season.round} / ${season.count} 局`
    : "";
  const roundText = roundPrefix
    ? `${roundPrefix} · ${skinName}${dmgText || " · " + boost}`
    : skinName
      ? `${skinName} · ${boost}`
      : "";
  if (force || hudCache.round !== roundText) {
    hudCache.round = roundText;
    $("round").textContent = roundText;
  }
  const curSeed = world?.map?.seed;
  const seedLabel =
    curSeed != null
      ? activeRefereeInput
        ? `裁判种子:${activeRefereeInput} · #${curSeed}`
        : `种子 #${curSeed}`
      : "";
  if (force || hudCache.seed !== seedLabel) {
    hudCache.seed = seedLabel;
    const tag = $("seedTag");
    if (tag) {
      tag.textContent = seedLabel;
      tag.style.display = seedLabel ? "inline-flex" : "none";
    }
  }
}

function banner(text = "", variant = "") {
  $("banner").hidden = !text;
  $("banner").className = variant + (text.length > 18 ? " long" : "");
  $("headline").textContent = text;
}

function updatePauseUI() {
  const btn = $("pause");
  btn.innerHTML = `${icon(paused ? "player-play-filled" : "pause")}<span>${paused ? "继续" : "暂停"}</span>`;
  btn.setAttribute("aria-pressed", String(paused));
  $("pausePill").hidden = !paused || !running;
}

function syncMusic() {
  sound.music(world?.map.skin, running && !paused && !document.hidden);
}
document.addEventListener("visibilitychange",syncMusic);
function setPaused(val) {
  if (!running) return;
  paused = Boolean(val);
  last = performance.now();
  debt = 0;
  updatePauseUI();
  syncMusic();
  if (!paused) pump();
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
  rings = [];
  bolts = [];
  popups = [];
  treadMarks = [];
  prevTankPos = [];
  roundDone = false;
  debt = between = 0;
  frame = {
    p: world.p.map((_, i) => world.view(i).me),
    b: [],
    items: world.items.map((it) => ({ ...it })),
    zones: world.zones.map((z) => ({ ...z })),
    ballLightnings: [],
    escalation: 0,
    dmgScale: 1,
    time: 0,
    events: [],
  };
  score(frame.p, true);
  banner();
  draw(world.map, frame);
}

function finish(text, style = "") {
  dispose();
  running = false;
  paused = false;
  document.body.classList.remove("running");
  updatePauseUI();
  syncMusic();
  banner(text, style);
}

function nextRound() {
  resetBoard();
  syncMusic();
  try {
    for (const seatId of world.map.seats) {
      const s = slots[seatId];
      workers.push(runner(s.code, positions[s.id] + " " + s.name));
    }
    pump();
  } catch (e) {
    finish(e.message, "error");
  }
}

async function pump() {
  if (busy || roundDone || !running || paused || queue.length > 9) return;
  const token = epoch;
  busy = true;
  try {
    const moves = await Promise.all(
      workers.map((w, i) => (world.p[i].hp ? w.ask(world.view(i)) : null)),
    );
    if (token !== epoch) return;
    roundDone = world.step(moves, (p, balls, items, time, events, zones, escalation, dmgScale, zoneShadows, ballLightnings) =>
      queue.push({
        p,
        b: balls.map((b) => ({ ...b, elements: [...(b.elements || [])] })),
        items: items.map((it) => ({ ...it })),
        zones: zones ? zones.map((z) => ({ ...z })) : world.zones.map((z) => ({ ...z })),
        ballLightnings: ballLightnings ? ballLightnings.map((bl) => ({ ...bl })) : [],
        escalation: escalation ?? 0,
        dmgScale: dmgScale ?? 1,
        time,
        events: events ? events.slice() : [],
      }),
    );
  } catch (e) {
    if (token === epoch) finish(e.message, "error");
  } finally {
    if (token === epoch) {
      busy = false;
      if (queue.length <= 9 && !paused) pump();
    }
  }
}

function result(now) {
  const id = world.winner;
  const round = season.round;
  season.end(id);
  score(frame.p, true);
  const skinName = world?.map ? ARENA_SKINS[(world.map.skin ?? 0) % ARENA_SKINS.length].name : "";
  const boost = world?.map?.boostLabel || "";
  $("round").textContent = (season.overtime ? `加赛决胜 第 ${round} 局` : `第 ${round} / ${season.count} 局`) + ` · ${skinName} · ${boost}`;
  hudCache.round = $("round").textContent;
  dispose();
  if (season.finished) {
    const top = season.leaders;
    const names = top.map((i) => slots[i].name).join("、");
    finish(!season.wins[top[0]] ? "全场平局" : names + (top.length > 1 ? " 并列获胜" : " 获胜"));
    sound.play("win");
  } else {
    const otNotice = season.overtime && round === season.count ? " · 并列加赛！" : "";
    banner((id === null ? "本局平局" : slots[id].name + " 胜") + otNotice, "small");
    between = now + Math.max(380, 950 / +$("speed").value);
  }
}

function loop(now) {
  const dt = Math.max(0, Math.min(80, now - last));
  last = now;
  let stepped = false;
  if (running && !paused && !document.hidden) {
    if (between) {
      if (now >= between) nextRound();
    } else {
      debt = Math.min(360, debt + dt * +$("speed").value);
      while (queue.length && debt >= 10 * (queue[0].time - frame.time)) {
        const prev = frame;
        frame = queue.shift();
        debt -= 10 * (frame.time - prev.time);
        effects(prev, frame);
        stepped = true;
      }
      if (stepped) score(frame.p, false);
      if (!queue.length && roundDone) result(now);
      else pump();
    }
  }
  if (
    !document.hidden &&
    !$("editor").open &&
    (running ||
      sparks.length ||
      rings.length ||
      bolts.length ||
      popups.length ||
      (!reduced.matches && now - lastPaint >= 50))
  ) {
    draw(world.map, frame, now);
    lastPaint = now;
  }
  requestAnimationFrame(loop);
}

let lastPaint = 0;

function startMatch() {
  if (players().length < 2 || $("editor").open) return;
  dispose();
  sound.enable();
  sound.play("start");
  running = true;
  paused = false;
  document.body.classList.add("running");
  updatePauseUI();
  seeds.clear();
  matchSeedLog = [];
  activeRefereeInput = ($("seedInput")?.value || "").trim();
  season = series(
    players().map((s) => s.id),
    count,
  );
  nextRound();
}

function stopMatch() {
  if (!running) return;
  running = false;
  paused = false;
  season = null;
  document.body.classList.remove("running");
  resetBoard();
  updatePauseUI();
  syncMusic();
}

$("start").onclick = () => {
  if (!running) startMatch();
};

$("restart").onclick = () => {
  if (running) startMatch();
};

$("stop").onclick = stopMatch;

$("pause").onclick = () => setPaused(!paused);

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && running && !$("editor").open && !document.activeElement?.matches("input[type=text]")) {
    e.preventDefault();
    setPaused(!paused);
  }
});

for (const el of $("counts").children)
  el.onclick = () => {
    if (!running) {
      count = +el.dataset.count;
      for (const btn of $("counts").children) btn.setAttribute("aria-pressed", String(btn === el));
    }
  };

function audioIcon() {
  const percent = Math.round(sound.volume*100);
  $("volume").value=percent;
  $("volume").title="音量 "+percent+"%";
  $("volume").setAttribute("aria-valuetext",percent+"%");
  $("sound").title=sound.muted ? "恢复声音" : "静音";
  $("sound").innerHTML = icon(sound.muted ? "volume-off" : "volume");
  $("sound").setAttribute("aria-label", sound.muted ? "打开声音" : "静音");
}
$("sound").onclick = () => {
  sound.toggle();
  syncMusic();
  audioIcon();
};
audioIcon();
$("volume").oninput=()=>{
  sound.setVolume(+$("volume").value/100);
  audioIcon();
};
const root=document.documentElement;
function updateScreen() {
  const full=!!document.fullscreenElement || root.classList.contains("theater");
  const label=full?"退出全屏":"全屏";
  $("fullscreen").innerHTML=icon(full?"shrink":"expand");
  $("fullscreen").setAttribute("aria-label",label);
  $("fullscreen").title=label+" (F)";
}
async function switchScreen(){
  if (document.fullscreenElement) await document.exitFullscreen().catch(()=>{});
  else if(root.classList.contains("theater")) root.classList.remove("theater");
  else {
    try { await root.requestFullscreen(); }
    catch {root.classList.add("theater");}
  }
  updateScreen();
}
$("fullscreen").onclick=switchScreen;
document.addEventListener("fullscreenchange",updateScreen);
window.addEventListener("keydown",e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||$("editor").open) return;
  if(e.code==="Escape" && root.classList.contains("theater")) switchScreen();
  if(e.code==="KeyF" && !e.target.matches("input[type=text]")) {
    e.preventDefault();
    switchScreen();
  }
});
updateScreen();

$("guideBtn").innerHTML = icon("info");
$("guideBtn").onclick = (e) => {
  e.stopPropagation();
  const pop = $("guidePop");
  const willOpen = pop.hidden;
  pop.hidden = !willOpen;
  $("guideBtn").setAttribute("aria-pressed", String(willOpen));
};
document.addEventListener("click", (e) => {
  const pop = $("guidePop");
  if (!pop.hidden && !pop.contains(e.target) && e.target !== $("guideBtn") && !$("guideBtn").contains(e.target)) {
    pop.hidden = true;
    $("guideBtn").setAttribute("aria-pressed", "false");
  }
});

const legendItems = [
  ["info", "#ffcf4a", "地形", "三域原地蔓延，交叠时效果叠加。每 10 秒持续伤害 ×1.5，最多 4 次"],
  ["flame", "#ff6f2e", "火域", "持续灼烧，叠满 3 层获得火弹"],
  ["snowflake", "#5ce1ff", "冰域", "降低移速，3 层获冰弹。极寒冰甲吸收 50 点伤害"],
  ["bolt", "#c785ff", "雷域", "无法射击+雷伤，3层获雷弹（麻痹+连锁闪电）"],
  ["cross", "#ff4d5a", "血包", "每10秒刷新，回复40生命值"],
  ["ghost", "#9bd6ff", "隐身", "近距背刺100%命中×1.95伤；受伤自动破隐"],
  ["shield-check", "#58f0c6", "护盾", "吸收65点伤害；击杀随机掉落敌方Buff"],
  ["ricochet", "#ff9f43", "弹射", "+2次反弹且每次反弹增伤18%"],
  ["wind", "#7cff7a", "疾风", "+35%移速并减缓减速效果"],
  ["heart", "#ff5e9c", "汲取", "38%伤害吸血 + 15%弹速"],
];
$("guideList").innerHTML = legendItems
  .map(
    ([ic, col, name, desc]) =>
      `<div class="gRow"><span class="gIc" style="color:${col}">${icon(ic)}</span><b>${name}</b><span>${desc}</span></div>`,
  )
  .join("");

$("banner").insertAdjacentHTML("afterbegin", icon("trophy"));
$("edit").insertAdjacentHTML("afterbegin", icon("users"));
$("start").insertAdjacentHTML("afterbegin", icon("player-play-filled"));
$("restart").innerHTML = `${icon("refresh")}<span>重新开始</span>`;
$("stop").innerHTML = `${icon("player-stop-filled")}<span>停止</span>`;
$("speed").before(document.createRange().createContextualFragment(icon("chevrons-right")));
$("close").innerHTML = icon("x");
portrait($("mark"), "#ffcf4a", false, 0);
updatePauseUI();
$("seedTag").onclick = async () => {
  if (!world?.map?.seed) return;
  const txt = activeRefereeInput
    ? `裁判种子: ${activeRefereeInput} (本局 #${world.map.seed})`
    : `本局种子: ${world.map.seed} | 序列: [${matchSeedLog.join(", ")}]`;
  try {
    await navigator.clipboard?.writeText(activeRefereeInput || String(world.map.seed));
    $("seedTag").textContent = "已复制 · " + (activeRefereeInput || "#" + world.map.seed);
    setTimeout(() => {
      hudCache.seed = "";
      if (frame) score(frame.p, true);
    }, 1200);
  } catch {
    prompt("复制裁判种子：", txt);
  }
};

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
  for (const pr of PRESETS)
    $("preset" + i + "-" + pr.key).setAttribute("aria-pressed", String(d.key === pr.key));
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
    const presetObj = PRESETS.find((p) => p.key === key);
    const code = file ? await file.text() : sources[presetObj.id];
    if (rev !== d.rev) return;
    if (!code.trim()) throw Error("脚本为空");
    probe = d.probe = runner(code, positions[i]);
    const trial = game(arena(46, [i, i ^ 1]));
    const move = await probe.ask(trial.view(0));
    trial.step([move]);
    trial.p[1].cloak = 100;
    await probe.ask(trial.view(0));
    if (rev === d.rev) {
      Object.assign(d, { code, file: file?.name || "" });
      const curName = $("name" + i).value.trim();
      const isAuto =
        !curName ||
        PRESETS.some((p) => p.name === curName) ||
        (d.autoName && curName === d.autoName);
      const nextName = file ? fileStem(file.name) : presetObj?.name || "";
      if (nextName && isAuto) {
        $("name" + i).value = nextName;
        d.autoName = nextName;
      }
    }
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
    `<div id="label${i}" class="label ${right ? "right" : ""}" style="--team:${teams[i]}"><i></i><div class="labelInfo"><div class="labelTop"><span id="n${i}"></span><span class="ammoTags" id="ammo${i}"></span></div><div class="hpTrack"><div class="hpFill" id="hpbar${i}"></div></div></div><b id="wins${i}"></b></div>`,
  );
  const presetBtns = PRESETS.map((pr) => `<button id="preset${i}-${pr.key}">${pr.label}</button>`).join("");
  $("seats").insertAdjacentHTML(
    "beforeend",
    `<section class="seat" id="seat${i}" style="--team:${teams[i]}" aria-label="${positions[i]}">
 <div class="seatHead"><canvas id="tank${i}" width="100" height="100"></canvas><input id="name${i}" type="text" maxlength="16" autocomplete="off" aria-label="${positions[i]}选手名" placeholder="${defaultName(i)}"><button id="clear${i}" class="square" aria-label="移除${positions[i]}选手">${icon("x")}</button></div>
 <div class="options">${presetBtns}<button id="import${i}">${icon("upload")}导入</button></div><input type="file" id="file${i}" accept=".js,.txt" hidden><div class="msg" role="status" id="msg${i}"></div></section>`,
  );
  portrait($("tank" + i), teams[i], right, i % 6);
  $("clear" + i).onclick = () => choose(i, 0);
  for (const pr of PRESETS) $("preset" + i + "-" + pr.key).onclick = () => choose(i, pr.key);
  $("import" + i).onclick = () => $("file" + i).click();
  $("file" + i).onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) choose(i, 0, f);
  };
}

$("edit").onclick = () => {
  if (running) return;
  drafts = slots.map((s) => ({
    ...s,
    rev: 0,
    autoName: fileStem(s.file) || PRESETS.find((p) => p.key === s.key)?.name || "",
  }));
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
  paused = false;
  syncMusic();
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

loadMaterials();
