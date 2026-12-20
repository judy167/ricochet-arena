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
  mastery: ["", "", "", ""],
};

const players = () => slots.filter((s) => s.code);
const seeds = new Set();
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
  updateRound();
}

function updateRound(round = season?.round, overtime = season?.overtime) {
  const map = world.map;
  const skin = ARENA_SKINS[map.skin ?? 0];
  const key = [round,season?.count,overtime,map.skin].join("/");
  if (hudCache.round === key) return;
  hudCache.round = key;
  const [title,detail] = map.boostLabel.split(" · ");
  const [symbol,color] = {
    lava: ["flame","#ffa16e"], ice: ["snowflake","#79d7f3"], storm: ["bolt","#c4a3ff"],
  }[map.boostType];
  const counter = !season ? "" : overtime
    ? '<span class="counter">加赛 <strong>'+round+'</strong> 局</span>'
    : '<span class="counter">第 <strong>'+round+'</strong><i>/</i>'+season.count+' 局</span>';
  $("round").innerHTML = counter + '<span class="mapName">'+skin.name+'</span>' +
    '<span class="boost" style="--element:'+color+'">'+icon(symbol)+'<b>'+title+'</b> · '+detail+'</span>';
}

function banner(text = "", variant = "") {
  $("banner").hidden = !text;
  $("banner").className = variant + (text.length > 18 ? " long" : "");
  $("headline").textContent = text;
}

function updatePauseUI() {
  const btn = $("pause");
  btn.innerHTML = icon(paused ? "player-play-filled" : "pause");
  btn.disabled = !running;
  btn.title = paused ? "继续" : "暂停";
  btn.setAttribute("aria-pressed", String(paused));
  btn.setAttribute("aria-label", paused ? "继续" : "暂停");
  $("pausePill").hidden = !paused || !running;
}

function syncMusic() {
  sound.music(world?.map.skin, running && !paused && !document.hidden && sound.volume("music") > 0);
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
  const overtime = season.overtime;
  season.end(id);
  score(frame.p, true);
  updateRound(round, overtime);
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
  if (e.code === "Space" && running && !$("editor").open && !e.repeat && !e.target.closest("input,select,button:not(#pause),#settingsPanel")) {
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

for (const [key, name] of [["music", "背景音乐"], ["effects", "音效"]]) {
  const slider = $(key+"Volume"), mute = $(key+"Mute");
  function renderLevel() {
    const level = Math.round(sound.volume(key) * 100);
    slider.value = level;
    slider.style.setProperty("--level", level + "%");
    slider.setAttribute("aria-valuetext", level + "%");
    mute.innerHTML = icon(key === "music" ? (level ? "music" : "music-off") : (level ? "volume" : "volume-off"));
    mute.setAttribute("aria-pressed", String(!level));
    mute.title = (level ? "静音" : "恢复") + name;
    mute.setAttribute("aria-label", mute.title);
    if (key === "music") syncMusic();
  }
  slider.oninput = () => {
    sound.setVolume(key, Number(slider.value) / 100);
    renderLevel();
  };
  mute.onclick = () => { sound.toggle(key); renderLevel(); };
  renderLevel();
}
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
  if (e.code === "Escape") {
    if (panelOpen) {
      const trigger = panelOpen.trigger;
      showPanel(null);
      trigger.focus();
    } else if (root.classList.contains("theater")) switchScreen();
  }
  if(e.code==="KeyF" && !e.target.matches("input[type=text]")) {
    e.preventDefault();
    switchScreen();
  }
});
updateScreen();

// These panels live outside the game loop. They never call setPaused or stop audio.
let panelOpen = null;
function placeSettings() {
  const panel = $("settingsPanel");
  if (!panel.hidden) {
    const space = panel.closest("header").getBoundingClientRect().top;
    panel.classList.toggle("above", space >= panel.offsetHeight + 5);
  }
}
new ResizeObserver(placeSettings).observe(document.querySelector("main"));
window.addEventListener("resize", placeSettings);
function showPanel(next) {
  if (panelOpen) {
    panelOpen.panel.hidden = true;
    panelOpen.trigger.setAttribute("aria-expanded","false");
  }
  panelOpen = next;
  if (next) {
    next.panel.hidden = false;
    placeSettings();
    next.trigger.setAttribute("aria-expanded","true");
  }
}
for (const [button, panel, glyph] of [
  ["guideBtn", "guidePop", "info"],
  ["settingsBtn", "settingsPanel", "settings"],
]) {
  const item = { trigger: $(button), panel: $(panel) };
  item.trigger.innerHTML = icon(glyph);
  item.trigger.onclick = () => showPanel(panelOpen === item ? null : item);
}
function dismissOutside(e) {
  if (panelOpen && !panelOpen.panel.contains(e.target) && !panelOpen.trigger.contains(e.target))
    showPanel(null);
}
document.addEventListener("pointerdown",dismissOutside);
document.addEventListener("focusin",dismissOutside);

const legendItems = [
  ["info", "#ffcf4a", "地形", "三域蔓延，可叠加。三系大招消耗 6 层，冷却 20 秒。每 10 秒持续伤害 ×1.5，最多 4 次"],
  ["flame", "#ff6f2e", "火域", "灼烧，3 层获火弹。大招持续 10 秒，每第三发为火爆弹"],
  ["snowflake", "#5ce1ff", "冰域", "减速，3 层获冰弹。冰甲最多 100 点，每 3 秒回 10%。破盾后原地冰封无敌 3 秒"],
  ["bolt", "#c785ff", "雷域", "禁射、感电，3 层获近距离连锁雷弹。三颗雷球每 2 秒瞬间连成三角闪电"],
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
$("speed").onchange = () => { $("speedText").textContent = $("speed").value + "×"; };
$("speed").onchange();
$("restart").innerHTML = `${icon("refresh")}<span>重新开始</span>`;
$("stop").innerHTML = `${icon("player-stop-filled")}<span>停止</span>`;

$("close").innerHTML = icon("x");
portrait($("mark"), "#ffcf4a", false, 0);
updatePauseUI();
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
    updatePauseUI();
    season = null;
    resetBoard();
  }
});
resetBoard();
requestAnimationFrame(loop);

if (musicData === null) {
  window.addEventListener("load", () => setTimeout(loadMaterials, 0), { once: true });
} else {
  loadMaterials();
}
