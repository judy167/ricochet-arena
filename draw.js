const teams = ["#51e6ba", "#ff7968", "#69bcff", "#ffd060"];
const field = document.getElementById("field"),
  ink = field.getContext("2d", { alpha: false }),
  tau = 2 * Math.PI,
  reduced = matchMedia("(prefers-reduced-motion:reduce)"),
  glyphs = Object.fromEntries(Object.entries(symbols).map(([k, d]) => [k, new Path2D(d)]));

const traits = {
  shield: ["#58f0c6", "shield-check"],
  prism: ["#ec97ff", "arrows-split"],
  cloak: ["#9bd6ff", "ghost"],
  power: ["#ffd05a", "chevrons-right"],
  haste: ["#7cff7a", "wind"],
  ricochet: ["#ff9f43", "ricochet"],
  vamp: ["#ff5e9c", "heart"],
  medkit: ["#ff4d5a", "cross"],
};

const ARENA_SKINS = [
  { name: "深空实验室", bg: "#101e27", tile: "rgba(155,224,250,", grid: "#7cd8ff28", accent: "#51e6ba", wallA: "#475c6c", wallB: "#a2bccb", trim: "#7ce8ff" },
  { name: "黑曜熔炉", bg: "#1b1416", tile: "rgba(255,175,130,", grid: "#ff9a5a26", accent: "#ff7968", wallA: "#4f3e42", wallB: "#9d8388", trim: "#ff8c42" },
  { name: "极地冰库", bg: "#0f1b2b", tile: "rgba(160,218,255,", grid: "#74caff2a", accent: "#69bcff", wallA: "#415974", wallB: "#9dc5e2", trim: "#84e8ff" },
  { name: "霓虹矩阵", bg: "#161128", tile: "rgba(210,160,255,", grid: "#c88cff2a", accent: "#d892ff", wallA: "#473b66", wallB: "#a391cf", trim: "#ff6be6" },
  { name: "荒漠掩体", bg: "#1e1b13", tile: "rgba(245,220,160,", grid: "#ffd88426", accent: "#ffd060", wallA: "#5f5540", wallB: "#b8a682", trim: "#ffd060" },
  { name: "翡翠雷达", bg: "#0e1f1b", tile: "rgba(145,245,210,", grid: "#5bf2bd28", accent: "#4de8a8", wallA: "#34594e", wallB: "#84baa7", trim: "#7cff9b" },
];

const MASTERY_STACK = {lava:"burn", ice:"frost", storm:"shock"};
const DEBUFF_STYLE = {
  panic: { color: "#ffb86e", bg: "#4e1a14", icon: "ghost", stackable: false },
  burn: { color: "#ff6b35", bg: "#3a1409", icon: "flame", stackable: true },
  frost: { color: "#5cd6ff", bg: "#0b2738", icon: "snowflake", stackable: true },
  shock: { color: "#c084fc", bg: "#24113d", icon: "bolt", stackable: true },
  slow: { color: "#7cc8ff", bg: "#0d253b", icon: "slow", stackable: false },
  freeze: { color: "#b0f7ff", bg: "#0a394b", icon: "freeze", stackable: false },
  paralyze: { color: "#f0abfc", bg: "#370f42", icon: "bolt", stackable: false },
};

const ELEM_COLOR = {
  fire: "#ff6f2e",
  ice: "#5ce1ff",
  lightning: "#c785ff",
};

function rect(c, x, y, w, h, color, r = 0) {
  c.fillStyle = color;
  if (!r) return c.fillRect(x, y, w, h);
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function line(c, x, y, X, Y, color, w = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

function circle(c, x, y, r, col, w = 0, start = 0, arc = tau) {
  c.beginPath();
  c.arc(x, y, r, start, start + arc);
  if (w) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
}

function stamp(c, key, x, y, size, col, lw = 2.2) {
  const g = glyphs[key];
  if (!g) return;
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = col;
  c.lineWidth = lw;
  c.lineCap = c.lineJoin = "round";
  c.stroke(g);
  c.restore();
}

function tank(c, hue, heading, aim, kick = 0, skin = 0, ammo = null, now = 0) {
  c.save();
  c.rotate(heading);
  rect(c, -17, -14, 36, 33, "#050b10aa", 6);
  for (const y of [-12, 12]) {
    rect(c, -17, y - 5, 34, 10, "#090f15", 3);
    rect(c, -15, y - 3.5, 30, 7, skin === 4 ? "#73828e" : "#5e6b75", 2);
    for (let x = -13; x < 15; x += 5) rect(c, x, y - 3.5, 2, 7, "#26313a");
  }
  rect(c, -16, -11, 32, 23, hue, skin === 3 ? 6 : 4);
  rect(c, -16, 7, 31, 5, "#050c1258", 2);
  rect(c, -14, -10, 28, 2.2, "#ffffff77", 1);

  if (skin === 0) {
    rect(c, -14, -2.5, 28, 1.8, "#ffffff66", 1);
    rect(c, -14, 1.5, 28, 1.8, "#ffffff66", 1);
  } else if (skin === 1) {
    rect(c, -10, -8, 20, 16, "#0d1a2460", 3);
    rect(c, -7, -5, 14, 10, hue, 2);
  } else if (skin === 2) {
    for (let x = -12; x <= 6; x += 6) {
      line(c, x, -9, x + 4, 0, "#0b141c90", 2.2);
      line(c, x + 4, 0, x, 9, "#0b141c90", 2.2);
    }
  } else if (skin === 3) {
    rect(c, -15, -10, 30, 20, "#09131a55", 4);
    line(c, -12, -9, 12, -9, "#ffffff99", 1.5);
    line(c, -12, 9, 12, 9, "#ffffff99", 1.5);
  } else if (skin === 4) {
    for (const rx of [-12, -4, 4, 11]) {
      circle(c, rx, -8, 1.3, "#0d1820bb");
      circle(c, rx, 8, 1.3, "#0d1820bb");
    }
    rect(c, -13, -5, 24, 10, "#ffffff26", 2);
  } else {
    rect(c, -16, -11, 15, 23, "#0b182248", 3);
    rect(c, 3, -9, 4, 18, "#ffffff4a", 1);
  }

  for (let x = -13; x < -6; x += 3) rect(c, x, -6, 1.7, 12, "#0b1d2ba0");
  for (const y of [-7, 5]) rect(c, 12, y, 3, 3, "#fffad7", 1);
  c.restore();

  c.save();
  c.rotate(aim);
  const activeElems = ammo ? ["fire", "ice", "lightning"].filter((k) => ammo[k] > 0) : [];
  if (activeElems.length) {
    const pulse = reduced.matches ? 0 : Math.sin(now / 110) * 1.6;
    const glowCol =
      activeElems.length === 1
        ? ELEM_COLOR[activeElems[0]]
        : activeElems.includes("fire") && activeElems.includes("lightning")
          ? "#ff92f4"
          : "#82f7ff";
    rect(c, 0, -8 - pulse * 0.3, 29 - kick, 16 + pulse * 0.6, glowCol + "55", 6);
    circle(c, 25 - kick, 0, 5.5 + pulse * 0.5, glowCol + "88");
    circle(c, 25 - kick, 0, 2.5, "#ffffffdd");
  }
  rect(c, 0, -5, 27 - kick, 10, "#10181e", 2);
  rect(c, 0, -3, 26 - kick, 6, hue, 1);
  rect(c, 20 - kick, -4, 6, 8, activeElems.length ? ELEM_COLOR[activeElems[0]] : "#dce9ea", 1);
  rect(c, 21 - kick, 1, 5, 3, "#687982");
  circle(c, 0, 1, 11, "#091217");
  circle(c, 0, 0, 9.4, hue);
  if (skin === 5) circle(c, 0, 0, 8, "#ffffff55", 1.3);
  circle(c, -1, -1, 6.7, "#10253466");
  circle(c, -2, -2, 5, hue);
  circle(c, -3, -3, 2, "#fff9");
  c.restore();
}

function portrait(node, color, right = false, skin = 0) {
  const c = node.getContext("2d");
  c.setTransform(2, 0, 0, 2, 50, 50);
  c.clearRect(-25, -25, 50, 50);
  if (right) c.scale(-1, 1);
  tank(c, color, -0.23, -0.6, 0, skin);
}

const wallLayer = document.createElement("canvas");
const floorLayer = document.createElement("canvas");
let cached;

function drawWallSeg(c, wObj, theme) {
  const { x, y, w, h, style } = wObj;
  c.save();
  c.translate(x + 4, y + 4);
  if (h > w) c.rotate(Math.PI / 2);
  const n = Math.max(w, h);
  rect(c, -5, -3, n + 2, 13, "#04080ec0", 4);
  rect(c, -4, -4, n, 9, theme.wallA, 3);
  rect(c, -4, -4, n, 6, theme.wallB, 2);
  rect(c, -2, -4, n - 4, 1.6, "#f4fbffdd");

  if (style === "hazard") {
    c.save();
    c.beginPath();
    c.roundRect(-4, -4, n, 8, 2);
    c.clip();
    for (let i = -8; i < n + 8; i += 14) line(c, i, -5, i + 7, 6, "#141a20b0", 3.5);
    c.restore();
  } else if (style === "tech") {
    line(c, 6, -1, n - 14, -1, theme.trim + "99", 1.6);
    for (let i = 14; i < n - 14; i += 20) circle(c, i, -1, 1.6, theme.trim);
  } else {
    for (let i = 16; i < n - 12; i += 18) rect(c, i, -4, 1.2, 7, "#24313b90");
  }

  for (const a of [0, n - 8]) {
    rect(c, a - 4, -4, 8, 9, "#2a3742", 2);
    rect(c, a - 2, -2.5, 4, 5, theme.trim, 1);
  }
  c.restore();
}

function terrain(map) {
  cached = map;
  floorLayer.width = 1920;
  floorLayer.height = 1080;
  const c = floorLayer.getContext("2d", { alpha: false });
  c.scale(2, 2);
  const rng = randomStream((map.seed ^ 187) >>> 0);
  const theme = ARENA_SKINS[(map.skin ?? 0) % ARENA_SKINS.length];

  rect(c, 0, 0, 960, 540, theme.bg);
  for (let x = 0; x < 960; x += 60) {
    for (let y = 0; y < 540; y += 60) {
      rect(c, x + 1, y + 1, 59, 59, `${theme.tile}${0.016 + rng() * 0.026})`);
      rect(c, x - 1, y - 1, 3, 3, theme.grid);
    }
  }

  c.save();
  c.setLineDash([8, 9]);
  circle(c, 480, 270, 86, theme.grid, 1.5);
  line(c, 480, 0, 480, 540, theme.grid);
  line(c, 0, 270, 960, 270, theme.grid);
  c.restore();
  circle(c, 480, 270, 68, theme.accent + "1f", 2);
  circle(c, 480, 270, 6, theme.accent + "38");

  const g = c.createRadialGradient(480, 270, 150, 480, 270, 560);
  g.addColorStop(0, "#050b0f00");
  g.addColorStop(1, "#04090e98");
  rect(c, 0, 0, 960, 540, g);

  drawBedrock(c,theme,rng);
  for (const [i,id] of map.seats.entries()) {
    c.save();
    if (map.start[i][0]>480) {
      c.translate(960, 0);
      c.scale(-1, 1);
    }
    if (map.start[i][1]>270) {
      c.translate(0, 540);
      c.scale(1, -1);
    }
    const col = teams[id];
    for (let z = 0; z < 3; z++) {
      c.beginPath();
      c.moveTo(0, 108 - z * 12);
      c.lineTo(108 - z * 12, 0);
      c.lineTo(0, 0);
      c.fillStyle = col + "10";
      c.fill();
    }
    line(c, 12, 10, 64, 10, col, 3);
    line(c, 10, 10, 10, 64, col, 3);
    c.restore();
  }

  wallLayer.width = 1920;
  wallLayer.height = 1080;
  const walls = wallLayer.getContext("2d");
  walls.scale(2,2);
  paintWalls(walls,map,theme);
}

function paintWalls(c,map,theme) {
  for (const wObj of map.walls) drawWallSeg(c, wObj, theme);

  for (const jt of map.joints || []) {
    c.save();
    c.translate(jt.x, jt.y);
    rect(c, -7, -6, 15, 15, "#04080eb8", 4);
    rect(c, -6, -6, 12, 12, "#26333e", 3);
    rect(c, -4.5, -4.5, 9, 9, theme.wallB, 2);
    circle(c, 0, 0, 2.7, theme.trim);
    c.restore();
  }
}

let sparks = [],
  rings = [],
  bolts = [],
  shardFlashes = new Map(),
  popups = [],
  kicks = [],
  flash = [],
  treadMarks = [],
  prevTankPos = [];

function particles(x, y, color, n, scale) {
  if (reduced.matches) return;
  const t = performance.now();
  for (let j = 0; j < n; j++) {
    const a = Math.random() * tau,
      s = (0.35 + Math.random()) * scale;
    sparks.push({
      x,
      y,
      u: Math.cos(a) * s,
      v: Math.sin(a) * s,
      color: j % 3 ? color : "#fff4cc",
      t,
      life: 160 + Math.random() * 260,
    });
  }
  if (sparks.length > 160) sparks = sparks.slice(-160);
}

function addRing(x, y, color, maxR = 36, life = 300, lw = 3) {
  if (reduced.matches) return;
  rings.push({ x, y, color, maxR, lw, t: performance.now(), life });
  if (rings.length > 24) rings = rings.slice(-24);
}

function addPopup(x, y, text, color) {
  if (reduced.matches) return;
  popups.push({ x, y, text, color, t: performance.now(), life: 800 });
  if (popups.length > 18) popups = popups.slice(-18);
}

function effects(prev, now) {
  if (!prev) return;
  const t = performance.now();
  now.p.forEach((o, i) => {
    const a = prev.p[i],
      color = teams[o.id];
    if (o.shots > a.shots) {
      kicks[i] = t + 85;
      sound.play("shot");
      const activeElems = ["fire", "ice", "lightning"].filter((k) => o.ammo?.[k] > 0);
      const muzzleCol = activeElems.length ? ELEM_COLOR[activeElems[0]] : color;
      particles(o.x + Math.cos(o.angle) * 27, o.y + Math.sin(o.angle) * 27, muzzleCol, 6, 22);
    }
    if (a.hp > o.hp && (a.hp - o.hp >= 1 || !o.hp)) {
      flash[i] = t + 110;
      particles(o.x, o.y, color, o.hp ? 12 : 36, o.hp ? 26 : 78);
      if (!o.hp) addRing(o.x, o.y, color, 56, 400, 4);
      sound.play(o.hp ? "hit" : "ko");
    }
    if (a.picks < o.picks) {
      particles(o.x, o.y, color, 14, 38);
      addRing(o.x, o.y, color, 32, 260, 2.5);
      sound.play("pick");
    }
    if (o.hp > 0) {
      const lp = prevTankPos[i];
      if (!lp) {
        prevTankPos[i] = { x: o.x, y: o.y };
      } else {
        const md = Math.hypot(o.x - lp.x, o.y - lp.y);
        if (md >= 5.5) {
          const ang = Math.atan2(o.y - lp.y, o.x - lp.x);
          const nx = -Math.sin(ang) * 8.2, ny = Math.cos(ang) * 8.2;
          treadMarks.push({
            x1: lp.x + nx, y1: lp.y + ny, x2: o.x + nx, y2: o.y + ny,
            x3: lp.x - nx, y3: lp.y - ny, x4: o.x - nx, y4: o.y - ny,
            t, life: 2600
          });
          if (treadMarks.length > 260) treadMarks.splice(0, treadMarks.length - 260);
          prevTankPos[i] = { x: o.x, y: o.y };
        }
      }
    } else {
      prevTankPos[i] = null;
    }
  });
  for (const b of now.b) {
    if (b.bounces > (prev.b.find((x) => x.id === b.id)?.bounces || 0)) {
      const bCol = b.elements?.length ? ELEM_COLOR[b.elements[0]] : "#ffc359";
      particles(b.x, b.y, bCol, 6, 18);
      addRing(b.x, b.y, bCol, 15, 170, 2);
      sound.play("bounce");
    }
  }
  for (const ev of now.events || []) {
    if (ev.type === "iceShard") {
      // Keep the last visible tip even when playback skips several simulation ticks.
      shardFlashes.set(ev.id, { ...ev, t });
    } else if (ev.type === "stormLink") {
      bolts.push({ ...ev, t, life: 155 });
      if (ev.first) sound.play("lightning");
    } else if (ev.type === "lightning") {
      bolts.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, t, life: 320 });
      particles(ev.x2, ev.y2, "#dfadff", 10, 30);
      addRing(ev.x2, ev.y2, "#c785ff", 30, 240, 2.6);
      sound.play("lightning");
    } else if (ev.type === "elemHit") {
      for (const el of ev.elements) {
        const col = ELEM_COLOR[el];
        particles(ev.x, ev.y, col, 10, 30);
        addRing(ev.x, ev.y, col, 34, 280, 2.8);
      }
    } else if (ev.type === "backstab") {
      particles(ev.x, ev.y, "#ffe066", 24, 56);
      addRing(ev.x, ev.y, "#ffe066", 46, 340, 3.6);
      addPopup(ev.x, ev.y - 26, `背刺 -${ev.dmg}!`, "#ffe066");
      sound.play("backstab");
    } else if (ev.type === "heal") {
      particles(ev.x, ev.y, "#5cff9d", 14, 34);
      addRing(ev.x, ev.y, "#5cff9d", 32, 280, 2.6);
      addPopup(ev.x, ev.y - 22, `+${ev.amount}`, "#5cff9d");
      sound.play("heal");
    } else if (ev.type === "panic") {
      addPopup(ev.x, ev.y - 24, "恐慌！", "#ffba70");
      addRing(ev.x, ev.y, "#ff935b", 35, 300, 2.6);
    } else if (ev.type === "freeze") {
      particles(ev.x, ev.y, "#9befff", 18, 38);
      addRing(ev.x, ev.y, "#a5f3fc", 40, 340, 3.2);
      addPopup(ev.x, ev.y - 24, "冻僵!", "#a5f3fc");
      sound.play("freeze");
    } else if (ev.type === "ammo") {
      const label = { fire: "火弹充能!", ice: "冰弹充能!", lightning: "雷弹充能!" }[ev.element];
      const col = ELEM_COLOR[ev.element];
      particles(ev.x, ev.y, col, 18, 42);
      addRing(ev.x, ev.y, col, 44, 360, 3.2);
      addPopup(ev.x, ev.y - 28, label, col);
      sound.play("ammo");
    } else if (ev.type === "drop") {
      particles(ev.x, ev.y, "#ffd060", 12, 30);
      addRing(ev.x, ev.y, "#ffd060", 26, 260, 2);
    } else if (ev.type === "ult") {
      const uCol = ev.mastery === "lava" ? "#ff6b35" : ev.mastery === "ice" ? "#5ce1ff" : "#ffe156";
      const uTxt = ev.mastery === "lava" ? "熔岩狂潮!" : ev.mastery === "ice" ? "极寒冰甲!" : "球形闪电!";
      particles(ev.x, ev.y, uCol, 28, 62);
      addRing(ev.x, ev.y, uCol, 64, 420, 4);
      addPopup(ev.x, ev.y - 30, uTxt, uCol);
      sound.play("ammo");
    } else if (ev.type === "shatter") {
      particles(ev.x, ev.y, "#9befff", 16, 38);
      addPopup(ev.x, ev.y - 30, "冰甲碎裂!", "#9befff");
      sound.play("freeze");
    } else if (ev.type === "fireBomb") {
      particles(ev.x, ev.y, "#ff6b2b", 26, 72);
      addRing(ev.x, ev.y, "#ff8b3d", ev.r || 68, 380, 3.8);
      sound.play("hit");
    } else if (ev.type === "dmg") {
      const dCol = ev.bomb ? "#ff9b42" : ev.elem ? ELEM_COLOR[ev.elem] : "#ffffff";
      addPopup(ev.x + (Math.random() - 0.5) * 14, ev.y - 20, `-${ev.dmg}`, dCol);
    } else if (ev.type === "escalation") {
      addPopup(480, 42, `元素伤害 ×${ev.dmgScale.toFixed(2).replace(/\.?0+$/, "")}`, "#ffcf4a");
    }
  }
  if (bolts.length > 18) bolts = bolts.slice(-18);
}

function drawTreadMarks(c, now) {
  treadMarks = treadMarks.filter((m) => now - m.t < m.life);
  if (!treadMarks.length) return;
  c.save();
  c.lineCap = "round";
  c.strokeStyle = "#080c12";
  c.lineWidth = 2.6;
  for (let i = 0; i < treadMarks.length; i++) {
    const m = treadMarks[i];
    const k = 1 - (now - m.t) / m.life;
    c.globalAlpha = 0.22 * k * k;
    c.beginPath();
    c.moveTo(m.x1, m.y1);
    c.lineTo(m.x2, m.y2);
    c.moveTo(m.x3, m.y3);
    c.lineTo(m.x4, m.y4);
    c.stroke();
  }
  c.restore();
}

function drawBallLightnings(c, balls, now) {
  if (!balls || !balls.length) return;
  for (let i = 0; i < balls.length; i++) {
    const bl = balls[i];
    c.save();
    circle(c, bl.x, bl.y, 108, "#a855f710", 1);
    circle(c, bl.x, bl.y, 16, "#a855f744");
    circle(c, bl.x, bl.y, 10, "#d8b4fecc");
    circle(c, bl.x, bl.y, 5, "#ffffff");
    if (!reduced.matches) {
      c.strokeStyle = "#f3e8ff";
      c.lineWidth = 1.6;
      for (let k = 0; k < 3; k++) {
        const a = now / 120 + (k * tau) / 3;
        c.beginPath();
        c.moveTo(bl.x + Math.cos(a) * 6, bl.y + Math.sin(a) * 6);
        c.lineTo(bl.x + Math.cos(a + 0.4) * 15, bl.y + Math.sin(a + 0.4) * 15);
        c.stroke();
      }
    }
    c.restore();
  }
}

function drawIceShards(c, now) {
  for (const [id, tip] of shardFlashes) {
    const fade = Math.max(0, now - tip.t) / 95;
    if (fade >= 1) { shardFlashes.delete(id); continue; }
    c.save();
    c.translate(tip.x, tip.y);
    c.rotate(tip.angle);
    c.globalAlpha = 1 - fade;
    if (!reduced.matches) {
      const tail = c.createLinearGradient(-65, 0, -15, 0);
      tail.addColorStop(0, "#49cfff00");
      tail.addColorStop(1, "#7beaffaa");
      c.fillStyle = tail;
      c.beginPath();
      c.moveTo(-65, 0);
      c.lineTo(-17, -3);
      c.lineTo(-17, 3);
      c.fill();
    }
    // Two facets share a bright, needle-like tip.
    for (const side of [-1, 1]) {
      c.fillStyle = side < 0 ? "#e1fcff" : "#48caff";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-21, side * 4);
      c.lineTo(-17, 0);
      c.fill();
    }
    c.restore();
  }
}

function drawLightningBolt(c, x1, y1, x2, y2, alpha, link) {
  const segs = link ? Math.max(6, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 21)) : 6;
  const dx = x2 - x1,
    dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len,
    ny = dx / len;
  c.save();
  c.globalAlpha = alpha;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  c.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = Math.sin(i * 23.1 + alpha * 42) * (link ? 4 : 14);
    c.lineTo(x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter);
  }
  c.lineTo(x2, y2);
  c.strokeStyle = "#a855f788";
  c.lineWidth = 9.5;
  c.stroke();
  c.strokeStyle = "#d8b4fe";
  c.lineWidth = 4.2;
  c.stroke();
  c.strokeStyle = "#ffffff";
  c.lineWidth = 1.8;
  c.stroke();
  c.restore();
}

function drawDebuffBar(c, o, barTop) {
  if (!o.debuffs) return;
  const active = [];
  for (const key of ["panic", "burn", "frost", "shock", "slow", "freeze", "paralyze"]) {
    const d = o.debuffs[key];
    if (d && d.timer > 0) active.push({ key, ...d });
  }
  if (!active.length) return;

  const r = 9.2,
    gap = 22;
  const totalW = (active.length - 1) * gap;
  const startX = Math.max(18, Math.min(942 - totalW, o.x - totalW / 2));
  const cy = o.y < 54 ? barTop + 23 : barTop - 14;

  for (let idx = 0; idx < active.length; idx++) {
    const d = active[idx];
    const st = DEBUFF_STYLE[d.key];
    const charge = d.key === MASTERY_STACK[o.mastery];
    const cx = startX + idx * gap;
    const ratio = Math.max(0, Math.min(1, d.timer / d.max));

    circle(c, cx, cy + 1, r + 1, "#04080ecc");
    circle(c, cx, cy, r, st.bg);

    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, r - 0.5, -Math.PI / 2, -Math.PI / 2 + tau * ratio);
    c.closePath();
    c.fillStyle = st.color + "44";
    c.fill();

    circle(c, cx, cy, r, "#0c131a", 1.3);
    circle(c, cx, cy, r, st.color, 2.2, -Math.PI / 2, tau * ratio);
    stamp(c, st.icon, cx, cy, 11.5, st.color, 2.4);

    const bx = cx + 6.8,
      by = cy + 6.5;
    circle(c, bx, by, 5, charge ? "#0b543d" : "#090f15");
    circle(c, bx, by, 5, charge ? "#71ffd0" : st.color, 1.2);
    if (st.stackable) {
      c.fillStyle = "#ffffff";
      c.font = "bold 7.6px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(d.stacks), bx, by + 0.4);
    } else {
      circle(c, bx, by, 2, st.color);
    }
  }
}

function drawBodyBuffsAndDebuffs(c, o, now) {
  const pulse = reduced.matches ? 0 : Math.sin(now / 170);
  const spin = reduced.matches ? 0 : now / 460;

  // Mastery-exclusive hull aura VFX
  if (o.mastery === "lava") {
    circle(c, 0, 0, 20.5, "#ff6b3555", 2);
    if (!reduced.matches) {
      for (let k = 0; k < 3; k++) {
        const a = spin * 1.4 + (k * tau) / 3;
        circle(c, Math.cos(a) * 20, Math.sin(a) * 20, 2.5, "#ffae52cc");
      }
    }
  } else if (o.mastery === "ice") {
    c.strokeStyle = "#7beaff88";
    c.lineWidth = 1.8;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = spin * 0.45 + (k * tau) / 6;
      const px = Math.cos(a) * 21.5, py = Math.sin(a) * 21.5;
      k === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
    }
    c.closePath();
    c.stroke();
  } else if (o.mastery === "storm") {
    circle(c, 0, 0, 20.5, "#ffe15655", 1.8);
    if (!reduced.matches) {
      c.strokeStyle = "#ffe875aa";
      c.lineWidth = 1.4;
      for (let k = 0; k < 2; k++) {
        const a = spin * 2.1 + k * Math.PI;
        c.beginPath();
        c.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        c.lineTo(Math.cos(a + 0.35) * 23, Math.sin(a + 0.35) * 23);
        c.lineTo(Math.cos(a + 0.7) * 18, Math.sin(a + 0.7) * 18);
        c.stroke();
      }
    }
  }

  if (o.iceArmorHp > 0) {
    const ratio = Math.max(0.25, o.iceArmorHp / (o.iceArmorMax || o.iceArmorHp));
    circle(c, 0, 0, 26 + pulse * 1.2, `rgba(110,235,255,${0.2 + 0.18 * ratio})`);
    c.save();
    c.rotate(-spin * 0.4);
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = (k * tau) / 8;
      const px = Math.cos(ang) * 26, py = Math.sin(ang) * 26;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.strokeStyle = "#b8f6ff";
    c.lineWidth = 2.8;
    c.stroke();
    c.restore();
  }

  if (o.shield > 0) {
    const maxSh = typeof RULES !== "undefined" ? RULES.shieldHp : 65;
    const ratio = Math.max(0.25, (o.shieldHp || maxSh) / maxSh);
    circle(c, 0, 0, 24 + pulse, `rgba(88,240,198,${0.16 + 0.16 * ratio})`);
    c.save();
    c.rotate(spin * 0.55);
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (k * tau) / 6;
      const px = Math.cos(ang) * 24,
        py = Math.sin(ang) * 24;
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.strokeStyle = "#6bf7d2ee";
    c.lineWidth = 2.4;
    c.stroke();
    c.restore();
  }

  if (o.power > 0) {
    circle(c, 0, 0, 22 + pulse * 1.6, "#ffd05a33");
    circle(c, 0, 0, 21, "#ffe066ee", 2.2, spin, Math.PI * 0.72);
    circle(c, 0, 0, 21, "#ffe066ee", 2.2, spin + Math.PI, Math.PI * 0.72);
  }

  if (o.prism > 0) {
    circle(c, 0, 0, 23, "#ec97ff66", 1.6);
    for (let k = 0; k < 3; k++) {
      const a = spin * 1.5 + (k * tau) / 3;
      circle(c, Math.cos(a) * 23, Math.sin(a) * 23, 3.6, "#f3b0ff");
      circle(c, Math.cos(a) * 23, Math.sin(a) * 23, 1.6, "#ffffff");
    }
  }

  if (o.haste > 0) {
    const back = (o.heading ?? o.angle) + Math.PI;
    c.save();
    c.rotate(back);
    for (const off of [-9, 0, 9]) line(c, 16, off, 30 + pulse * 3.5, off, "#7cff7aee", 2.6);
    c.restore();
  }

  if (o.ricochet > 0) {
    for (let k = 0; k < 3; k++) {
      const a = -spin * 1.6 + (k * tau) / 3;
      c.save();
      c.translate(Math.cos(a) * 22, Math.sin(a) * 22);
      c.rotate(a + Math.PI / 4);
      rect(c, -2.8, -2.8, 5.6, 5.6, "#ffaa44", 1);
      c.restore();
    }
  }

  if (o.vamp > 0) {
    circle(c, 0, 0, 20, "#ff5e9c44", 1.6);
    for (let k = 0; k < 3; k++) {
      const a = -spin * 1.2 + (k * tau) / 3;
      circle(c, Math.cos(a) * 20, Math.sin(a) * 20, 3.2, "#ff6ba8ee");
    }
  }

  if (o.cloak > 0) {
    c.save();
    c.setLineDash([4, 4]);
    circle(c, 0, 0, 21, "#9bd6ffbb", 1.6);
    c.restore();
  }

  if (o.panic > 0) {
    circle(c, 0, 0, 23, "#ff975c", 2.8, -Math.PI/2, tau*o.panic/RULES.panicDuration);
  }
  if (o.mastery !== "lava" && o.debuffs?.burn?.stacks > 0) {
    const n = Math.min(6, o.debuffs.burn.stacks + 2);
    for (let k = 0; k < n; k++) {
      const a = spin * 2 + (k * tau) / n;
      const r = 16 + Math.sin(now / 100 + k * 2) * 3.5;
      circle(c, Math.cos(a) * r, Math.sin(a) * r - 2, 4, "#ff6b35cc");
      circle(c, Math.cos(a) * r, Math.sin(a) * r - 3, 2, "#fff080ee");
    }
  }

  if (o.mastery !== "ice" && o.debuffs?.frost?.stacks > 0) {
    circle(c, 0, 0, 20, "#63dcff77", 2.4);
  }

  if (o.mastery !== "storm" && (o.debuffs?.shock?.stacks > 0 || o.debuffs?.paralyze?.timer > 0)) {
    c.strokeStyle = "#e6b8ff";
    c.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const a = spin * 3.4 + (k * tau) / 3;
      c.beginPath();
      c.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      c.lineTo(Math.cos(a + 0.35) * 22, Math.sin(a + 0.35) * 22);
      c.lineTo(Math.cos(a + 0.7) * 15, Math.sin(a + 0.7) * 15);
      c.stroke();
    }
  }
}

function draw(map, f, now = performance.now()) {
  if (cached !== map) terrain(map);
  const c = ink;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(floorLayer, 0, 0);
  c.scale(2, 2);

  drawDynamicZones(c, f.zones || map.zones);
  drawTreadMarks(c, now);
  c.drawImage(wallLayer,0,0,960,540);

  const pulse = reduced.matches ? 0 : Math.sin(now / 220);

  for (let ii = 0; ii < f.items.length; ii++) {
    const { type, x, y, ttl, maxTtl, dropped } = f.items[ii];
    if (ttl !== undefined && ttl < 400 && Math.floor(now / 140) % 2 === 0) continue;

    if (type === "medkit") {
      circle(c, x, y, 20 + pulse * 2.2, "#4dff9e34");
      rect(c, x - 13, y - 13, 26, 26, "#f7fcf9", 6);
      c.strokeStyle = "#3ce88a";
      c.lineWidth = 2.2;
      c.beginPath();
      c.roundRect(x - 13, y - 13, 26, 26, 6);
      c.stroke();
      rect(c, x - 3.2, y - 8.5, 6.4, 17, "#ff3347", 1.5);
      rect(c, x - 8.5, y - 3.2, 17, 6.4, "#ff3347", 1.5);
      continue;
    }

    const [color, key] = traits[type] || ["#fff", "bolt"];
    circle(c, x, y, 19 + pulse * 2, color + "30");
    if (dropped) circle(c, x, y, 21, "#ffd060bb", 1.6);
    circle(c, x, y, 14.5, "#0c141b");
    const ratio = ttl && maxTtl ? Math.max(0, Math.min(1, ttl / maxTtl)) : 1;
    circle(c, x, y, 14, color + "44", 1.8);
    circle(c, x, y, 14, color, 2.4, -Math.PI / 2, tau * ratio);
    stamp(c, key, x, y, 17, color, 2.3);
  }

  for (let bi = 0; bi < f.b.length; bi++) {
    const b = f.b[bi];
    const elems = b.elements || [];
    const baseColor = teams[f.p[b.owner].id];
    const mainCol = elems.length ? ELEM_COLOR[elems[0]] : baseColor;
    const secCol = elems.length > 1 ? ELEM_COLOR[elems[1]] : mainCol;

    line(c, b.x, b.y, b.x - b.vx * 0.075, b.y - b.vy * 0.075, secCol + "66", elems.length ? 8.5 : 5.5);
    line(c, b.x, b.y, b.x - b.vx * 0.038, b.y - b.vy * 0.038, mainCol, elems.length ? 4.8 : 3.2);

    if (elems.includes("lightning") && !reduced.matches) {
      const tx = b.x - b.vx * 0.035,
        ty = b.y - b.vy * 0.035;
      line(c, b.x, b.y, tx + Math.sin(now * 0.1 + b.id) * 6, ty + Math.cos(now * 0.1 + b.id) * 6, "#ffffff", 1.7);
    }
    if (elems.includes("fire")) circle(c, b.x, b.y, 11, "#ff6b3555");
    if (elems.includes("ice")) circle(c, b.x, b.y, 10.5, "#5ce1ff55");
    if (elems.length >= 2) circle(c, b.x, b.y, 12.5, "#ffffff55", 1.8);

    const br = b.isFireBomb ? 8.2 : elems.length ? 5.9 : 4.5;
    if (b.isFireBomb) circle(c, b.x, b.y, 15, '#ff6b2b66');
    circle(c, b.x, b.y, elems.length ? 11.2 : 7, mainCol + "55");
    circle(c, b.x, b.y, br, mainCol);
    circle(c, b.x, b.y, elems.length ? 3.5 : 2.8, "#ffffff");
  }

  for (let i = 0; i < f.p.length; i++) {
    const o = f.p[i];
    const { x, y, hp, angle, vx, vy, cloak } = o,
      col = teams[o.id],
      tSkin = map.tankSkins?.[o.id] ?? 0;

    if (!hp) {
      circle(c, x, y, 18, "#060b10bb");
      circle(c, x, y, 15, "#152029dd");
      circle(c, x, y, 15, col + "99", 1.8);
      stamp(c, "skull", x, y, 20, col, 2.3);
      continue;
    }

    c.save();
    c.translate(x, y);
    if (cloak) c.globalAlpha = 0.32;

    drawBodyBuffsAndDebuffs(c, o, now);

    const kick = Math.max(0, (kicks[i] || 0) - now) / 85;
    tank(
      c,
      col,
      Math.hypot(vx, vy) > 1 ? Math.atan2(vy, vx) : (o.heading ?? angle),
      angle,
      reduced.matches ? 0 : 4 * kick,
      tSkin,
      o.ammo,
      now,
    );

    if (o.debuffs?.freeze?.timer > 0) {
      rect(c, -19, -19, 38, 38, "#6de5ff58", 7);
      c.strokeStyle = "#dffaff";
      c.lineWidth = 2.4;
      c.beginPath();
      c.roundRect(-19, -19, 38, 38, 7);
      c.stroke();
      line(c, -13, -13, 7, 13, "#ffffff88", 1.8);
      line(c, 2, -14, 14, 2, "#ffffff77", 1.6);
    }

    if (kick && !reduced.matches)
      circle(c, 28 * Math.cos(angle), 28 * Math.sin(angle), 8 * kick, "#fff1a9");
    if (flash[i] > now && !reduced.matches) circle(c, 0, 0, 19, "#fff8");
    c.restore();

    const left = Math.max(8, Math.min(o.iceArmorHp > 0 ? 869 : 890, x - 20)),
      top = y < 46 ? y + 24 : y - 31;
    rect(c, left, top, 40, 6.8, "#050a0fe6", 2.5);
    const maxHp = typeof RULES !== "undefined" ? RULES.hp : 200;
    const maxSh = typeof RULES !== "undefined" ? RULES.shieldHp : 65;
    rect(c, left + 1, top + 1, (Math.max(0, hp) / maxHp) * 38, 4.8, col, 1.5);
    if (o.shield > 0 && o.shieldHp > 0) {
      const sw = Math.min(38, (o.shieldHp / maxSh) * 38);
      rect(c, left + 1, top + 1, sw, 2.2, "#9effe4", 1);
    }
    if (o.mastery) {
      const mCol = o.mastery === "lava" ? "#ff7a3c" : o.mastery === "ice" ? "#6be7ff" : "#ffe166";
      circle(c, left - 4.5, top + 3.4, 3.2, "#070c12");
      circle(c, left - 4.5, top + 3.4, 2.1, mCol);
      if (o.ultCd > 0 || o.ultReady) {
        const fraction = o.ultReady ? 1 : 1 - o.ultCd / RULES.ultCooldown[o.mastery];
        rect(c, left, top + 7, 40, 2, "#051018");
        rect(c, left, top + 7, 40 * fraction, 2, o.ultReady ? "#fff5b4" : mCol);
      }
    }
    const hpNum = String(Math.ceil(Math.max(0, hp)));
    const armorTxt = o.iceArmorHp > 0 ? `+${Math.ceil(o.iceArmorHp)}` : "";
    c.save();
    c.font = "800 9.5px 'Segoe UI', sans-serif";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.lineWidth = 2.8;
    c.strokeStyle = "#05090eee";
    const tx = Math.min(932, left + 43);
    c.strokeText(hpNum, tx, top + 3.5);
    c.fillStyle = "#eef6ff";
    c.fillText(hpNum, tx, top + 3.5);
    if (armorTxt) {
      const ax = tx + c.measureText(hpNum).width + 2;
      c.strokeText(armorTxt, ax, top + 3.5);
      c.fillStyle = "#8ef2ff";
      c.fillText(armorTxt, ax, top + 3.5);
    }
    c.restore();

    drawDebuffBar(c, o, top);
  }

  drawBallLightnings(c, f.ballLightnings, now);

  rings = rings.filter((rg) => now - rg.t < rg.life);
  for (let ri = 0; ri < rings.length; ri++) {
    const rg = rings[ri];
    const k = (now - rg.t) / rg.life;
    c.save();
    c.globalAlpha = (1 - k) * 0.85;
    circle(c, rg.x, rg.y, 8 + rg.maxR * k, rg.color, rg.lw * (1 - k * 0.5));
    c.restore();
  }

  drawIceShards(c, now);
  bolts = bolts.filter((bt) => now - bt.t < bt.life);
  for (let li = 0; li < bolts.length; li++) {
    const bt = bolts[li];
    drawLightningBolt(c, bt.x1, bt.y1, bt.x2, bt.y2, 1 - (now - bt.t) / bt.life, bt.type === "stormLink");
  }

  sparks = sparks.filter((s) => now - s.t < s.life);
  for (let si = 0; si < sparks.length; si++) {
    const s = sparks[si];
    const k = (now - s.t) / s.life;
    c.globalAlpha = 1 - k;
    line(c, s.x + s.u * k, s.y + s.v * k, s.x + s.u * (k + 0.18), s.y + s.v * (k + 0.18), s.color, 2.8);
  }
  c.globalAlpha = 1;

  popups = popups.filter((pp) => now - pp.t < pp.life);
  for (let pi = 0; pi < popups.length; pi++) {
    const pp = popups[pi];
    const k = (now - pp.t) / pp.life;
    c.save();
    c.globalAlpha = Math.max(0, 1 - k * k);
    c.font = "900 12.5px 'Segoe UI', 'PingFang SC', sans-serif";
    c.textAlign = "center";
    c.lineWidth = 3.2;
    c.strokeStyle = "#060c12ee";
    c.strokeText(pp.text, pp.x, pp.y - k * 26);
    c.fillStyle = pp.color;
    c.fillText(pp.text, pp.x, pp.y - k * 26);
    c.restore();
  }
}