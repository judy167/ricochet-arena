const $ = (id) => document.getElementById(id),
  order = [0, 2, 3, 1];

// The interface language lives in i18n.js. Seat labels and arena/boost names
// follow it: the runner only uses them to prefix a bot's error message, the UI
// shows them as labels.
const POS_KEYS = ["posTL", "posBR", "posTR", "posBL"];
const posAt = (i) => T(POS_KEYS[i] ?? "posTL");
const mapSkin = (map) => {
  const s = ARENA_SKINS[(map.skin ?? 0) % ARENA_SKINS.length];
  return pick(s.name, s.nameEn);
};
const mapBoost = (map) => (map.boostLabel ? pick(map.boostLabel, map.boostLabelEn) : "");

// label/name hold i18n keys (see i18n.js) and are resolved on every render,
// so the preset buttons and the auto-filled names follow the language.
const PRESETS = [
  { key: 1, id: "rush", label: "pRush", name: "pRushName" },
  { key: 2, id: "sniper", label: "pSniper", name: "pSniperName" },
  { key: 3, id: "phantom", label: "pPhantom", name: "pPhantomName" },
  { key: 4, id: "guardian", label: "pGuardian", name: "pGuardianName" },
];
const fileStem = (name) => (name || "").replace(/\.(?:js|txt)$/i, "").trim().slice(0, 16);
const presetLabel = (p) => T(p.label);
const presetName = (p) => T(p.name);
// a field still holding a preset name in either language was never edited
const isPresetName = (v) => PRESETS.some((p) => v === I18N.zh[p.name] || v === I18N.en[p.name]);
const defaultName = (i) => (PRESETS[i] ? presetName(PRESETS[i]) : T("playerN", i + 1));

let slots = teams.map((_, id) => ({
  id,
  name: presetName(PRESETS[id]),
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
  seedCounter = 0,
  trackMode = "live",
  replayRun = null,
  preparing = false;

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
      if (o.mastery === "lava") ammoHtml += `<em class="el-m el-fire" title="${T("masteryLavaTitle")}">${T("masteryLava")}</em>`;
      else if (o.mastery === "ice") ammoHtml += `<em class="el-m el-ice" title="${T("masteryIceTitle")}">${T("masteryIce")}</em>`;
      else if (o.mastery === "storm") ammoHtml += `<em class="el-m el-bolt" title="${T("masteryStormTitle")}">${T("masteryStorm")}</em>`;
      if (o.ammo?.fire > 0) ammoHtml += `<em class="el-fire">${T("ammoLava")}</em>`;
      if (o.ammo?.ice > 0) ammoHtml += `<em class="el-ice">${T("ammoIce")}</em>`;
      if (o.ammo?.lightning > 0) ammoHtml += `<em class="el-bolt">${T("ammoStorm")}</em>`;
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
  const key = [lang,round,season?.count,overtime,map.skin].join("/");
  if (hudCache.round === key) return;
  hudCache.round = key;
  const skinName = mapSkin(map);
  const [title,detail] = mapBoost(map).split(" · ");
  const [symbol,color] = {
    lava: ["flame","#ffa16e"], ice: ["snowflake","#79d7f3"], storm: ["bolt","#c4a3ff"],
  }[map.boostType];
  const counter = !season ? "" : '<span class="counter">' +
    (overtime ? T("roundOvertime", "<strong>"+round+"</strong>") :
      T("roundN", "<strong>"+round+"</strong>", season.count).replace(" / ", "<i>/</i>")) + "</span>";
  $("round").innerHTML = counter + '<span class="mapName">'+skinName+'</span>' +
    '<span class="boost" style="--element:'+color+'">'+icon(symbol)+'<b>'+title+'</b><span class="divider"> · </span><span class="detail">'+detail+'</span></span>';
}

function banner(text = "", variant = "") {
  $("banner").hidden = !text;
  $("banner").className = variant + (text.length > 18 ? " long" : "");
  $("headline").textContent = text;
}

function updatePauseUI() {
  const btn = $("pause");
  btn.innerHTML = icon(paused ? "player-play-filled" : "pause");
  btn.disabled = !running || preparing;
  btn.title = T(paused ? "resume" : "pause");
  btn.setAttribute("aria-pressed", String(paused));
  btn.setAttribute("aria-label", T(paused ? "resume" : "pause"));
  $("pausePill").hidden = !paused || !running;
}

function syncMusic() {
  sound.music(world?.map.skin, running && !paused && !document.hidden && sound.volume("music") > 0);
}
document.addEventListener("visibilitychange",syncMusic);
function setPaused(val) {
  if (!running || preparing) return;
  paused = Boolean(val);
  last = performance.now();
  debt = 0;
  updatePauseUI();
  syncMusic();
  if (!paused) {
    if (trackMode === "replay") replayFeed();
    else pump();
  }
}

function dispose() {
  epoch++;
  workers.forEach((w) => w.close());
  workers = [];
  busy = false;
  queue = [];
}

function resetBoard(mapOverride) {
  dispose();
  world = game(mapOverride || randomMap());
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
  preparing = false;
  replayRun = null;
  document.body.classList.remove("running");
  clearReplayStatus();
  updatePauseUI();
  syncMusic();
  banner(text, style);
}

function nextRound() {
  if (trackMode === "replay") {
    const run = replayRun;
    if (!run?.playing || !run.rounds[run.position + 1]) return;
    run.position++;
    replayRound(run);
    return;
  }
  resetBoard();
  syncMusic();
  try {
    for (const seatId of world.map.seats) {
      const s = slots[seatId];
      workers.push(runner(s.code, posAt(s.id) + " " + s.name));
    }
    pump();
  } catch (e) {
    finish(e.message, "error");
  }
}

async function pump() {
  if (busy || roundDone || !running || paused || trackMode !== "live" || queue.length > 9) return;
  const token = epoch;
  busy = true;
  try {
    const moves = await Promise.all(
      workers.map((w, i) => (world.p[i].hp ? w.ask(world.view(i)) : null)),
    );
    if (token !== epoch) return;
    roundDone = world.step(moves, captureSnapshot);
  } catch (e) {
    if (token === epoch) finish(e.message, "error");
  } finally {
    if (token === epoch) {
      busy = false;
      if (queue.length <= 9 && !paused) pump();
    }
  }
}

// ── dual tracks ─────────────────────────────────────────────────────────────
// Live: workers answer while playback consumes a small rolling buffer.
// Replay: first record every round's actions without a thinking timeout, then
// replay the deterministic engine from those actions with no workers at all.
// Refill target; the last world.step may overshoot by up to its six snapshots.
const REPLAY_BUFFER_FRAMES = 90;
const OFFLINE_LIMITS = Object.freeze({ timeout: 0, firstTimeout: 0 });

function captureSnapshot(p, balls, items, time, events, zones, escalation, dmgScale, zoneShadows, ballLightnings) {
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
  });
}

function clearReplayStatus() {
  $("prepare").hidden = true;
  $("replayBadge").hidden = true;
  document.body.classList.remove("preparing");
}

function updatePreparation() {
  const run = replayRun;
  const visible = preparing && Boolean(run) && Boolean(run.rounds);
  $("prepare").hidden = !visible;
  document.body.classList.toggle("preparing", visible);
  if (!visible) return;
  const total = run.total;
  const current = run.round;
  const done = run.rounds.length;
  $("prepareTitle").textContent =
    current > total ? T("prepareOvertime", current) : T("prepareTitle", current, total);
  $("prepareDetail").textContent = T("prepareDetail");
  $("prepareDone").textContent = T("prepareDone", done, total);
  $("prepareFill").style.width = Math.min(100, (done / total) * 100) + "%";
}

async function prepareReplay(run) {
  try {
    const ids = players().map((s) => s.id);
    season = series(ids, count);
    const rounds = [];
    run.rounds = rounds;
    while (!season.finished) {
      if (replayRun !== run || !running) return;
      run.round = season.round;
      resetBoard();
      if (replayRun !== run || !running) return;
      updatePreparation();
      for (const seatId of world.map.seats) {
        const s = slots[seatId];
        workers.push(runner(s.code, posAt(s.id) + " " + s.name, OFFLINE_LIMITS));
      }
      const actions = [];
      let done = false;
      while (!done) {
        const moves = await Promise.all(
          workers.map((w, i) => (world.p[i].hp ? w.ask(world.view(i)) : null)),
        );
        if (replayRun !== run || !running) return;
        actions.push(moves);
        // No frame copies are made on this track: only the chosen actions and
        // one map reference are retained for each round.
        done = world.step(moves);
      }
      const record = { map: world.map, actions, winner: world.winner };
      const roundNo = season.round;
      season.end(record.winner);
      record.overtime = season.overtime && roundNo === season.count;
      rounds.push(record);
      dispose();
      updatePreparation();
      // Let the progress card paint between rounds even with fast bots.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (replayRun !== run || !running) return;
    preparing = false;
    season = series(ids, count);
    run.position = 0;
    run.playing = true;
    updatePreparation();
    updatePauseUI();
    replayRound(run);
  } catch (e) {
    if (replayRun === run) finish(e.message, "error");
  }
}

function replayRound(run) {
  const record = run.rounds?.[run.position];
  if (!record || replayRun !== run || !running) return;
  resetBoard(record.map);
  run.actions = record.actions;
  run.actionIndex = 0;
  $("replayBadge").hidden = false;
  replayFeed();
  updatePauseUI();
  syncMusic();
}

function replayFeed() {
  const run = replayRun;
  if (trackMode !== "replay" || preparing || !running || !run?.playing || roundDone) return;
  while (queue.length < REPLAY_BUFFER_FRAMES && run.actionIndex < run.actions.length) {
    const moves = run.actions[run.actionIndex++];
    roundDone = world.step(moves, captureSnapshot);
    if (roundDone) break;
  }
}

function winnerText() {
  const top = season.leaders;
  if (!season.wins[top[0]]) return T("drawMatch");
  const names = top.map(i => slots[i].name).join(pick("、", ", "));
  return names + " " + T(top.length > 1 ? "winTie" : "win");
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
    finish(winnerText());
    sound.play("win");
  } else {
    const otNotice = season.overtime && round === season.count ? T("tieNotice") : "";
    banner((id === null ? T("drawGame") : T("nameWin", slots[id].name)) + otNotice, "small");
    between = now + Math.max(380, 950 / +$("speed").value);
  }
}

function loop(now) {
  const dt = Math.max(0, Math.min(80, now - last));
  last = now;
  let stepped = false;
  if (running && !paused && !document.hidden) {
    if (preparing) {
      // Offline preparation has no frames to show yet.
    } else if (between) {
      if (now >= between) nextRound();
    } else {
      if (trackMode === "replay") replayFeed();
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
      else if (trackMode === "replay") replayFeed();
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
  if (players().length < 2 || $("editor").open || $("library").open) return;
  sound.enable();
  sound.play("start");
  running = true;
  paused = false;
  replayRun = null;
  preparing = false;
  clearReplayStatus();
  let nextReplayRun = null;
  if (trackMode === "replay") {
    nextReplayRun = { rounds: [], round: 1, total: count, playing: false };
    replayRun = nextReplayRun;
    preparing = true;
  }
  document.body.classList.add("running");
  updatePauseUI();
  seeds.clear();
  activeRefereeInput = ($("seedInput")?.value || "").trim();
  season = series(
    players().map((s) => s.id),
    count,
  );
  if (nextReplayRun) prepareReplay(nextReplayRun);
  else nextRound();
}

function stopMatch() {
  if (!running) return;
  running = false;
  paused = false;
  replayRun = null;
  preparing = false;
  season = null;
  document.body.classList.remove("running");
  clearReplayStatus();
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

function syncTrackUI() {
  for (const btn of $("tracks").children)
    btn.setAttribute("aria-pressed", String(btn.dataset.track === trackMode));
}
for (const btn of $("tracks").children)
  btn.onclick = () => {
    if (running) return;
    trackMode = btn.dataset.track === "replay" ? "replay" : "live";
    syncTrackUI();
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

const renderLevels = [];
for (const key of ["music", "effects"]) {
  const slider = $(key+"Volume"), mute = $(key+"Mute");
  function renderLevel() {
    const level = Math.round(sound.volume(key) * 100);
    slider.value = level;
    slider.style.setProperty("--level", level + "%");
    slider.setAttribute("aria-valuetext", level + "%");
    mute.innerHTML = icon(key === "music" ? (level ? "music" : "music-off") : (level ? "volume" : "volume-off"));
    mute.setAttribute("aria-pressed", String(!level));
    mute.title = T(level ? "muteChannel" : "unmuteChannel", T(key));
    mute.setAttribute("aria-label", mute.title);
    if (key === "music") syncMusic();
  }
  slider.oninput = () => {
    sound.setVolume(key, Number(slider.value) / 100);
    renderLevel();
  };
  mute.onclick = () => { sound.toggle(key); renderLevel(); };
  renderLevels.push(renderLevel);
  renderLevel();
}
const root=document.documentElement;
function updateScreen() {
  const full=!!document.fullscreenElement || root.classList.contains("theater");
  const label=T(full?"exitFullscreen":"fullscreen");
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
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||$("editor").open||$("library").open) return;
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

// Icons and colours are shared; the wording comes from legendRows().
const legendItems = [
  ["info", "#ffcf4a"],
  ["flame", "#ff6f2e"],
  ["snowflake", "#5ce1ff"],
  ["bolt", "#c785ff"],
  ["cross", "#ff4d5a"],
  ["ghost", "#9bd6ff"],
  ["shield-check", "#58f0c6"],
  ["ricochet", "#ff9f43"],
  ["wind", "#7cff7a"],
  ["heart", "#ff5e9c"],
];
function renderLegend() {
  $("guideList").innerHTML = legendItems
    .map(([ic, col], i) => {
      const [name, desc] = legendRows()[i] ?? ["", ""];
      return `<div class="gRow"><span class="gIc" style="color:${col}">${icon(ic)}</span><b>${name}</b><span>${desc}</span></div>`;
    })
    .join("");
}
renderLegend();

$("banner").insertAdjacentHTML("afterbegin", icon("trophy"));
$("edit").insertAdjacentHTML("afterbegin", icon("users"));
$("start").insertAdjacentHTML("afterbegin", icon("player-play-filled"));
$("speed").onchange = () => { $("speedText").textContent = $("speed").value + "×"; };
$("speed").onchange();
$("restart").innerHTML = `${icon("refresh")}<span data-i18n="restart">${T("restart")}</span>`;
$("stop").innerHTML = `${icon("player-stop-filled")}<span data-i18n="stop">${T("stop")}</span>`;

$("close").innerHTML = icon("x");
portrait($("mark"), "#ffcf4a", false, 0);
updatePauseUI();
initLibrary();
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
    ? T("checking")
    : d.error || (d.file ? T("importedMsg", d.file) : d.code ? T("readyMsg") : T("emptyMsg"));
  if (d.unsaved) msg.textContent += " · " + T("autoFailed");
  if (ready(d)) msg.insertAdjacentHTML("afterbegin", icon("check"));
  for (const pr of PRESETS)
    $("preset" + i + "-" + pr.key).setAttribute("aria-pressed", String(d.key === pr.key));
  $("clear" + i).disabled = !(d.busy || d.code || d.error);
  const n = drafts.filter(ready).length;
  $("apply").disabled = n < 2;
  $("ready").textContent = n < 2 ? T("needTwo") : T("readyN", n);
}
function cancelProbe(d) {
  d.rev++;
  d.probe?.close();
  d.probe = null;
  d.busy = false;
}
async function choose(i, key, file, savedName = "") {
  const d = drafts[i];
  cancelProbe(d);
  const rev = d.rev;
  Object.assign(d, { key, code: "", file: "", error: "", unsaved: false, busy: !!(key || file || savedName) });
  report(i);
  if (!d.busy) return;
  let probe;
  try {
    const presetObj = PRESETS.find((p) => p.key === key);
    const code = savedName ? await readScript(savedName) : file ? await file.text() : sources[presetObj.id];
    if (rev !== d.rev) return;
    if (!code.trim()) throw Error(T("errEmpty"));
    probe = d.probe = runner(code, posAt(i));
    const trial = game(arena(46, [i, i ^ 1]));
    const move = await probe.ask(trial.view(0));
    trial.step([move]);
    trial.p[1].cloak = 100;
    await probe.ask(trial.view(0));
    if (rev === d.rev) {
      probe.close();
      probe = d.probe = null;
      let sourceName = file?.name || savedName;
      if (file) {
        try {
          sourceName = await storeScript(file.name, code);
          refreshSavedMenus();
        } catch {
          if (rev === d.rev) d.unsaved = true;
        }
        if (rev !== d.rev) return;
      }
      Object.assign(d, { code, file: sourceName });
      const curName = $("name" + i).value.trim();
      const isAuto =
        !curName ||
        isPresetName(curName) ||
        (d.autoName && curName === d.autoName);
      const nextName = sourceName ? fileStem(sourceName) : presetName(presetObj);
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
  const presetBtns = PRESETS.map((pr) => `<button id="preset${i}-${pr.key}">${presetLabel(pr)}</button>`).join("");
  $("seats").insertAdjacentHTML(
    "beforeend",
    `<section class="seat" id="seat${i}" style="--team:${teams[i]}" aria-label="${posAt(i)}">
 <div class="seatHead"><canvas id="tank${i}" width="100" height="100"></canvas><input id="name${i}" type="text" maxlength="16" autocomplete="off" aria-label="${T("nameAria", posAt(i))}" placeholder="${defaultName(i)}"><button id="clear${i}" class="square" aria-label="${T("removePos", posAt(i))}">${icon("x")}</button></div>
 <div class="options">${presetBtns}<div class="importRow"><button id="import${i}">${icon("upload")}${T("importBtn")}</button><select id="saved${i}" disabled></select></div></div><input type="file" id="file${i}" accept=".js,.txt" hidden><div class="msg" role="status" id="msg${i}"></div></section>`,
  );
  portrait($("tank" + i), teams[i], right, i % 6);
  $("clear" + i).onclick = () => choose(i, 0);
  for (const pr of PRESETS) $("preset" + i + "-" + pr.key).onclick = () => choose(i, pr.key);
  $("import" + i).onclick = () => $("file" + i).click();
  $("saved" + i).onchange = e => {
    const name = e.target.value;
    e.target.value = "";
    if (name) choose(i, 0, null, name);
  };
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
    autoName: fileStem(s.file) || (s.key ? presetName(PRESETS[s.key - 1]) : ""),
  }));
  for (const i of order) {
    $("name" + i).value = slots[i].name;
    report(i);
  }
  refreshSavedMenus();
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
  preparing = false;
  replayRun = null;
  clearReplayStatus();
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
// ── language switch ─────────────────────────────────────────────────────────
// template.html carries data-i18n attributes for the static text; everything
// built here has to be redrawn by hand.
function relabelSeats() {
  for (let i = 0; i < 4; i++) {
    const inp = $("name" + i);
    if (!inp) continue;
    // Do not copy discarded edits or translate imported file names.
    const slot = slots[i];
    const preset = PRESETS.find(p => p.key === slot.key);
    if (preset && isPresetName(slot.name)) slot.name = presetName(preset);
    if (!drafts[i]) inp.value = slot.name;
    $("seat" + i).setAttribute("aria-label", posAt(i));
    inp.setAttribute("aria-label", T("nameAria", posAt(i)));
    inp.placeholder = defaultName(i);
    $("clear" + i).setAttribute("aria-label", T("removePos", posAt(i)));
    $("import" + i).innerHTML = `${icon("upload")}${T("importBtn")}`;
    for (const pr of PRESETS) $("preset" + i + "-" + pr.key).textContent = presetLabel(pr);
  }
}
afterLangChange = () => {
  renderLegend();
  relabelSeats();
  for (let i = 0; i < 4; i++) if (drafts[i]) report(i);
  updatePauseUI();
  renderLevels.forEach(render => render());
  updateScreen();
  updatePreparation();
  if (frame) score(frame.p, true);
  if (season?.finished) banner(winnerText());
};
for (const btn of document.querySelectorAll("#langRow button")) btn.onclick = () => setLang(btn.dataset.lang);

resetBoard();
requestAnimationFrame(loop);

if (musicData === null) {
  window.addEventListener("load", () => setTimeout(loadMaterials, 0), { once: true });
} else {
  loadMaterials();
}
