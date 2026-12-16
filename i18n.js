// ── Bilingual interface (Chinese by default, English one click away) ──
// The game was Chinese-only. This module holds every user-visible string in
// both languages, plus the small runtime that switches between them:
//
//   * static markup carries data-i18n / data-i18n-aria / data-i18n-title /
//     data-i18n-ph attributes (see template.html),
//   * everything built at runtime goes through T("key", ...placeholders) or
//     L(zh, en) for short inline pairs,
//   * setLang() flips the language, remembers it in localStorage and calls
//     afterLangChange() so app.js can re-render the parts it builds itself.
//
// Chinese stays the default, so existing players see nothing change until
// they press the button.
const LANG_KEY = "ricochet-lang";

const I18N = {
  zh: {
    // header, footer, editor
    title: "坦克大战 · Ricochet Arena",
    brand: "坦克大战",
    guide: "规则说明",
    mute: "静音",
    unmute: "打开声音",
    unmuteLong: "恢复声音",
    volume: "总音量",
    volumeValue: "音量 {0}%",
    fullscreen: "全屏",
    exitFullscreen: "退出全屏",
    importBots: "导入选手",
    seedTagTitle: "点击复制本局/系列赛裁判种子",
    arenaLabel: "坦克对战场地",
    pausedPill: "已暂停 · 按空格继续",
    gamesGroup: "比赛局数",
    gamesCount: "{0} 局",
    seedHint: "输入自定义裁判种子/赛盐可完全复现整组系列赛；留空则每局真随机",
    seedPlaceholder: "裁判种子(留空随机)",
    refSeedLabel: "裁判种子",
    speedLabel: "比赛速度",
    start: "开始比赛",
    rosterTitle: "导入选手",
    cancel: "取消",
    applyBots: "完成导入",
    langGroup: "界面语言",

    // seats and presets
    posTL: "左上",
    posBR: "右下",
    posTR: "右上",
    posBL: "左下",
    playerN: "选手{0}",
    pRush: "突击",
    pRushName: "烈焰突击",
    pSniper: "弹射",
    pSniperName: "棱镜狙击",
    pPhantom: "刺客",
    pPhantomName: "幽影刺客",
    pGuardian: "守卫",
    pGuardianName: "寒冰守卫",
    importBtn: "导入",
    nameAria: "{0}选手名",
    removePos: "移除{0}选手",

    // hud
    masteryLava: "精火",
    masteryIce: "精冰",
    masteryStorm: "精雷",
    masteryLavaTitle: "精通火域",
    masteryIceTitle: "精通冰域",
    masteryStormTitle: "精通雷域",
    ammoLava: "火弹",
    ammoIce: "冰弹",
    ammoStorm: "雷弹",
    roundN: "第 {0} / {1} 局",
    roundOvertime: "加赛决胜 第 {0} 局",
    dmgEffect: " · 特效×{0}",
    seedN: "种子 #{0}",
    seedRef: "裁判种子:{0} · #{1}",

    // pause, banner, seed clipboard
    pause: "暂停",
    resume: "继续",
    drawMatch: "全场平局",
    win: "获胜",
    winTie: "并列获胜",
    nameWin: "{0} 胜",
    drawGame: "本局平局",
    tieNotice: " · 并列加赛！",
    copyPrompt: "复制裁判种子：",
    copied: "已复制 · {0}",
    seedSeries: "本局种子: {0} | 序列: [{1}]",
    seedRefGame: "裁判种子: {0} (本局 #{1})",

    // roster editor + import feedback
    checking: "正在检查…",
    importedMsg: "导入成功 · {0}",
    readyMsg: "已就绪",
    emptyMsg: "未加入",
    needTwo: "至少需要 2 位选手",
    readyN: "{0} 位选手已就绪",
    errBig: "文件超过 128 KiB",
    errEmpty: "脚本为空",

    // bot runner messages (shown in the seat's status line)
    runnerBad: "应返回有限的 dx, dy, angle 和布尔 fire",
    runnerNoWorker: "当前环境无法启动独立脚本，请用浏览器打开游戏",
    runnerError: "脚本错误",
    runnerTimeout: "决策超时，已终止脚本",
    runnerStopped: "已停止",

    // in-world popups
    backstab: "背刺 -{0}!",
    panic: "恐慌！",
    frozen: "冻僵!",
    chargeLava: "火弹充能!",
    chargeIce: "冰弹充能!",
    chargeStorm: "雷弹充能!",
    ultLava: "熔岩狂潮!",
    ultIce: "极寒冰甲!",
    ultStorm: "球形闪电!",
    armorBreak: "冰甲碎裂!",
    elemScale: "元素伤害 ×{0}",

    // rules popover (icon and colour stay in app.js; only the words differ)
    legend: [
      ["地形", "三域原地蔓延，交叠时效果叠加。每 10 秒持续伤害 ×1.5，最多 4 次"],
      ["火域", "持续灼烧，叠满 3 层获得火弹"],
      ["冰域", "降低移速，3 层获冰弹。极寒冰甲吸收 50 点伤害"],
      ["雷域", "无法射击+雷伤，3层获雷弹（麻痹+连锁闪电）"],
      ["血包", "每10秒刷新，回复40生命值"],
      ["隐身", "近距背刺100%命中×1.95伤；受伤自动破隐"],
      ["护盾", "吸收65点伤害；击杀随机掉落敌方Buff"],
      ["弹射", "+2次反弹且每次反弹增伤18%"],
      ["疾风", "+35%移速并减缓减速效果"],
      ["汲取", "38%伤害吸血 + 15%弹速"],
    ],
  },

  en: {
    // header, footer, editor
    title: "Ricochet Arena",
    brand: "Ricochet Arena",
    guide: "Rules & legend",
    mute: "Mute",
    unmute: "Unmute",
    unmuteLong: "Unmute",
    volume: "Master volume",
    volumeValue: "Volume {0}%",
    fullscreen: "Fullscreen",
    exitFullscreen: "Exit fullscreen",
    importBots: "Import bots",
    seedTagTitle: "Click to copy this game's or this series' referee seed",
    arenaLabel: "Tank battle arena",
    pausedPill: "Paused · press space to resume",
    gamesGroup: "Games per match",
    gamesCount: "{0} games",
    seedHint: "Enter a referee seed or salt to reproduce the whole series exactly; leave it empty for a fresh random map each game",
    seedPlaceholder: "Referee seed (empty = random)",
    refSeedLabel: "Referee seed",
    speedLabel: "Match speed",
    start: "Start match",
    rosterTitle: "Import bots",
    cancel: "Cancel",
    applyBots: "Done",
    langGroup: "Interface language",

    // seats and presets
    posTL: "top-left",
    posBR: "bottom-right",
    posTR: "top-right",
    posBL: "bottom-left",
    playerN: "Player {0}",
    pRush: "Rush",
    pRushName: "Blaze Rush",
    pSniper: "Sniper",
    pSniperName: "Prism Sniper",
    pPhantom: "Phantom",
    pPhantomName: "Shade Phantom",
    pGuardian: "Guardian",
    pGuardianName: "Frost Guardian",
    importBtn: "Import",
    nameAria: "{0} bot name",
    removePos: "Remove the {0} bot",

    // hud
    masteryLava: "Fire",
    masteryIce: "Ice",
    masteryStorm: "Bolt",
    masteryLavaTitle: "Fire mastery",
    masteryIceTitle: "Ice mastery",
    masteryStormTitle: "Bolt mastery",
    ammoLava: "Fire shot",
    ammoIce: "Ice shot",
    ammoStorm: "Bolt shot",
    roundN: "Game {0} / {1}",
    roundOvertime: "Tie-break · game {0}",
    dmgEffect: " · effect ×{0}",
    seedN: "Seed #{0}",
    seedRef: "Referee seed: {0} · #{1}",

    // pause, banner, seed clipboard
    pause: "Pause",
    resume: "Resume",
    drawMatch: "Match drawn",
    win: " wins",
    winTie: " tie for the win",
    nameWin: "{0} wins",
    drawGame: "Game drawn",
    tieNotice: " · tie-break!",
    copyPrompt: "Referee seed:",
    copied: "Copied · {0}",
    seedSeries: "Game seed: {0} | series: [{1}]",
    seedRefGame: "Referee seed: {0} (game #{1})",

    // roster editor + import feedback
    checking: "Checking…",
    importedMsg: "Imported · {0}",
    readyMsg: "Ready",
    emptyMsg: "Empty",
    needTwo: "At least 2 bots needed",
    readyN: "{0} bots ready",
    errBig: "File is over 128 KiB",
    errEmpty: "Script is empty",

    // bot runner messages (shown in the seat's status line)
    runnerBad: "decide() must return finite dx, dy, angle and a boolean fire",
    runnerNoWorker: "This environment cannot run sandboxed bot scripts — open the game in a browser",
    runnerError: "Script error",
    runnerTimeout: "Decision timed out, script stopped",
    runnerStopped: "Stopped",

    // in-world popups
    backstab: "Backstab -{0}!",
    panic: "Panic!",
    frozen: "Frozen!",
    chargeLava: "Fire shot charged!",
    chargeIce: "Ice shot charged!",
    chargeStorm: "Bolt shot charged!",
    ultLava: "Lava Surge!",
    ultIce: "Absolute Zero!",
    ultStorm: "Ball Lightning!",
    armorBreak: "Ice armor shattered!",
    elemScale: "Elemental damage ×{0}",

    // rules popover
    legend: [
      ["Terrain", "The three fields spread outwards where they lie, and stack where they overlap. Damage over time ×1.5 every 10 s, up to 4 times"],
      ["Fire field", "Burns over time; three stacks grant a fire shot"],
      ["Ice field", "Slows you down; three stacks grant an ice shot. Ice armor absorbs 50 damage"],
      ["Bolt field", "You cannot fire and you take shock damage; three stacks grant a bolt shot (paralysis + chain lightning)"],
      ["Health pack", "Respawns every 10 s, restores 40 HP"],
      ["Cloak", "A point-blank backstab always hits for ×1.95 damage; taking a hit breaks the cloak"],
      ["Shield", "Absorbs 65 damage; a kill drops one of your opponent's buffs at random"],
      ["Ricochet", "+2 bounces, and each bounce adds 18% damage"],
      ["Gale", "+35% move speed, and slowing effects hurt less"],
      ["Lifesteal", "Heals for 38% of the damage you deal, +15% bullet speed"],
    ],
  },
};

// Reading storage can throw inside an opaque iframe (sandbox="allow-scripts"
// without allow-same-origin — the embed test does exactly that), so never let
// it take the page down.
function storedLang() {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

let lang = storedLang() === "en" ? "en" : "zh";
let afterLangChange = () => {};

const langTable = () => I18N[lang] || I18N.zh;

// T("key", ...values) fills {0}, {1}, … from the current language's table.
const T = (key, ...vals) => {
  let s = langTable()[key] ?? I18N.zh[key] ?? key;
  for (let i = 0; i < vals.length; i++) s = s.split("{" + i + "}").join(String(vals[i]));
  return s;
};
// pick(zh, en) chooses between a pair written at the call site.
const pick = (zh, en) => (lang === "en" ? en : zh);
// Rules popover rows, in table order — app.js pairs them with its icons.
const legendRows = () => langTable().legend;

function i18nArgs(el) {
  if (el.dataset.i18nArgs !== undefined) return el.dataset.i18nArgs.split("|");
  if (el.dataset.count !== undefined) return [el.dataset.count];
  return [];
}

// Fills every annotated node in template.html (and anything built later).
function applyStaticI18n() {
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = T(el.dataset.i18n, ...i18nArgs(el));
  for (const el of document.querySelectorAll("[data-i18n-aria]"))
    el.setAttribute("aria-label", T(el.dataset.i18nAria, ...i18nArgs(el)));
  for (const el of document.querySelectorAll("[data-i18n-title]")) el.title = T(el.dataset.i18nTitle, ...i18nArgs(el));
  for (const el of document.querySelectorAll("[data-i18n-ph]")) el.placeholder = T(el.dataset.i18nPh, ...i18nArgs(el));
}

// the popover chips show which language is active
function syncLangChips() {
  for (const b of document.querySelectorAll("#langRow [data-lang]"))
    b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
}

function setLang(next) {
  lang = next === "en" ? "en" : "zh";
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // private mode: the choice simply will not persist
  }
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title = T("title");
  syncLangChips();
  applyStaticI18n();
  afterLangChange();
}

const isEnglish = () => lang === "en";

document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
document.title = T("title");
syncLangChips();
applyStaticI18n();
