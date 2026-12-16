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
  const skinName = world?.map ? mapSkin(world.map) : "";
  const boost = world?.map ? mapBoost(world.map) : "";
  const esc = frame?.escalation || 0;
  const dmgText = esc > 0 ? T("dmgEffect", (frame.dmgScale || 1).toFixed(2).replace(/\.?0+$/, "")) : "";
  const roundPrefix = season
    ? season.overtime
      ? T("roundOvertime", season.round)
      : T("roundN", season.round, season.count)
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
        ? T("seedRef", activeRefereeInput, curSeed)
        : T("seedN", curSeed)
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
  btn.innerHTML = `${icon(paused ? "player-play-filled" : "pause")}<span>${T(paused ? "resume" : "pause")}</span>`;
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
      workers.push(runner(s.code, posAt(s.id) + " " + s.name));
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
  const skinName = world?.map ? mapSkin(world.map) : "";
  const boost = world?.map ? mapBoost(world.map) : "";
  $("round").textContent =
    (season.overtime ? T("roundOvertime", round) : T("roundN", round, season.count)) + ` · ${skinName} · ${boost}`;
  hudCache.round = $("round").textContent;
  dispose();
  if (season.finished) {
    const top = season.leaders;
    const names = top.map((i) => slots[i].name).join(pick("、", ", "));
    finish(!season.wins[top[0]] ? T("drawMatch") : names + " " + (top.length > 1 ? T("winTie") : T("win")));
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

$("start").onclick = () => {
  if (running || players().length < 2 || $("editor").open) return;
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
};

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
  $("volume").title=T("volumeValue", percent);
  $("volume").setAttribute("aria-valuetext",percent+"%");
  $("sound").title=T(sound.muted ? "unmuteLong" : "mute");
  $("sound").innerHTML = icon(sound.muted ? "volume-off" : "volume");
  $("sound").setAttribute("aria-label", T(sound.muted ? "unmute" : "mute"));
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
$("speed").before(document.createRange().createContextualFragment(icon("chevrons-right")));
$("close").innerHTML = icon("x");
portrait($("mark"), "#ffcf4a", false, 0);
updatePauseUI();
$("seedTag").onclick = async () => {
  if (!world?.map?.seed) return;
  const txt = activeRefereeInput
    ? T("seedRefGame", activeRefereeInput, world.map.seed)
    : T("seedSeries", world.map.seed, matchSeedLog.join(", "));
  try {
    await navigator.clipboard?.writeText(activeRefereeInput || String(world.map.seed));
    $("seedTag").textContent = T("copied", activeRefereeInput || "#" + world.map.seed);
    setTimeout(() => {
      hudCache.seed = "";
      if (frame) score(frame.p, true);
    }, 1200);
  } catch {
    prompt(T("copyPrompt"), txt);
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
    ? T("checking")
    : d.error || (d.file ? T("importedMsg", d.file) : d.code ? T("readyMsg") : T("emptyMsg"));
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
async function choose(i, key, file) {
  const d = drafts[i];
  cancelProbe(d);
  const rev = d.rev;
  Object.assign(d, { key, code: "", file: "", error: "", busy: !!(key || file) });
  report(i);
  if (!d.busy) return;
  let probe;
  try {
    if (file && file.size > 131072) throw Error(T("errBig"));
    const presetObj = PRESETS.find((p) => p.key === key);
    const code = file ? await file.text() : sources[presetObj.id];
    if (rev !== d.rev) return;
    if (!code.trim()) throw Error(T("errEmpty"));
    probe = d.probe = runner(code, posAt(i));
    const trial = game(arena(46, [i, i ^ 1]));
    const move = await probe.ask(trial.view(0));
    trial.step([move]);
    trial.p[1].cloak = 100;
    await probe.ask(trial.view(0));
    if (rev === d.rev) {
      Object.assign(d, { code, file: file?.name || "" });
      if (presetObj && (!$("name" + i).value.trim() || isPresetName($("name" + i).value.trim()))) {
        $("name" + i).value = presetName(presetObj);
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
 <div class="options">${presetBtns}<button id="import${i}">${icon("upload")}${T("importBtn")}</button></div><input type="file" id="file${i}" accept=".js,.txt" hidden><div class="msg" role="status" id="msg${i}"></div></section>`,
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
// ── language switch ─────────────────────────────────────────────────────────
// template.html carries data-i18n attributes for the static text; everything
// built here has to be redrawn by hand.
function relabelSeats() {
  for (let i = 0; i < 4; i++) {
    const inp = $("name" + i);
    if (!inp) continue;
    const cur = inp.value.trim();
    if (!cur || isPresetName(cur)) inp.value = defaultName(i);
    slots[i].name = inp.value.trim() || defaultName(i);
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
  audioIcon();
  updateScreen();
  if (frame) score(frame.p, true);
};
for (const btn of document.querySelectorAll("#langRow button")) btn.onclick = () => setLang(btn.dataset.lang);

resetBoard();
requestAnimationFrame(loop);

loadMaterials();
