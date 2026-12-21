"use strict";
const BUFF_TYPES = ["shield", "power", "prism", "cloak", "haste", "ricochet", "vamp"];
const WALL_STYLES = ["armor", "bevel", "hazard", "tech"];
const SKIN_BOOSTS = [
  { type: "storm", label: "雷域强化 · 连锁高伤", labelEn: "Bolt field · chain damage" },
  { type: "lava", label: "火域强化 · 灼烧加伤", labelEn: "Fire field · stronger burn" },
  { type: "ice", label: "冰域强化 · 极寒易冻", labelEn: "Ice field · higher freeze chance" },
  { type: "storm", label: "雷域强化 · 麻痹延时", labelEn: "Bolt field · longer stun" },
  { type: "lava", label: "火域强化 · 烈焰延时", labelEn: "Fire field · longer burn" },
  { type: "ice", label: "冰域强化 · 霜蚀加伤", labelEn: "Ice field · frostbite damage" },
];

// High-quality Mulberry32 PRNG (no LCG low-bit correlation, reproducible per seed)
function randomStream(seed) {
  let a = (seed ^ 0x6d2b79f5) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist(x, y, { a, b }) {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    denom = u * u + v * v || 1,
    t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / denom));
  const dx = x - a[0] - t * u,
    dy = y - a[1] - t * v;
  return { dx, dy, d: Math.sqrt(dx * dx + dy * dy) };
}

// Generous clearance (>=64px between walls, >=58px from outer borders & spawn points)
function segClear(a, b, segs, allowPoint, starts) {
  const steps = Math.max(6, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    if (x < 68 || x > 892 || y < 58 || y > 482) return false;
    for (const [cx, cy] of starts) {
      if (Math.hypot(x - cx, y - cy) < 68) return false;
    }
    for (const l of segs) {
      if (allowPoint && Math.hypot(x - allowPoint[0], y - allowPoint[1]) < 26) continue;
      if (dist(x, y, l).d < 64) return false;
    }
  }
  return true;
}

// Temporary ability surfaces use a fixed outline.
function makeOrganicPoly(cx, cy, rx, ry, rng, ptsCount = 18) {
  const pts = [];
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < ptsCount; i++) {
    const baseA = (i / ptsCount) * Math.PI * 2;
    const ang = baseA + (rng() - 0.5) * 0.18;
    const wave =
      1 +
      0.22 * Math.sin(baseA * 2 + p1) +
      0.16 * Math.cos(baseA * 3 + p2) +
      0.10 * Math.sin(baseA * 5 + p3) +
      (rng() - 0.5) * 0.14;
    const px = Math.max(18, Math.min(942, cx + Math.cos(ang) * rx * wave));
    const py = Math.max(18, Math.min(522, cy + Math.sin(ang) * ry * wave));
    pts.push([Math.round(px * 10) / 10, Math.round(py * 10) / 10]);
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  return {
    cx: Math.round(cx),
    cy: Math.round(cy),
    x: Math.round(minX),
    y: Math.round(minY),
    w: Math.max(16, Math.round(maxX - minX)),
    h: Math.max(16, Math.round(maxY - minY)),
    poly: pts,
  };
}

// Each ray advances at an independent positive speed in each growth phase.
// Fixed bearings give nested polygons even when adjacent lobes grow at different rates.
function growthProfile(z) {
  if (!z.growing) return null;
  const rng = randomStream(z.seed);
  const phases = Array.from({ length: 6 }, () => Array.from({ length: 9 }, () => rng() * Math.PI * 2));
  const inward = Math.atan2(270 - z.cy, 480 - z.cx);
  return Array.from({ length: 96 }, (_, i) => {
    const a = (i + (rng() - .5) * .49) * Math.PI / 48;
    const u = Math.cos(a), v = Math.sin(a);
    const edge = Math.min((u < 0 ? 6 - z.cx : 954 - z.cx) / u, (v < 0 ? 6 - z.cy : 534 - z.cy) / v);
    const lobes = phases.map(p =>
      .24*Math.sin(2*a+p[0]) + .17*Math.cos(3*a+p[1]) + .11*Math.cos(5*a+p[2]) +
      .09*Math.sin(8*a+p[3]) + .055*Math.sin(14*a+p[4]) + .04*Math.cos(23*a+p[5]) + .07*(rng()-.5));
    const start = (z.boosted ? 54 : 46) * (1 + lobes[0]);
    const speed = (z.boosted ? 5.7 : 5.1) * (1 + .26*Math.cos(a-inward) + lobes[1]*.72);
    const radii = [start];
    for (let k = 0; k < 4; k++)
      radii.push(radii[k] + 13 * speed * Math.max(.25, 1 + lobes[k+2]*1.32));
    return { u, v, edge, radii, speed };
  });
}

function expandZone(z, rays, seconds) {
  if (!rays) return z;
  const k = Math.min(3, Math.floor(seconds / 13)), t = Math.min(1, seconds / 13 - k);
  let x = 960, y = 540, right = 0, bottom = 0;
  const poly = rays.map(({ u, v, edge, radii, speed }) => {
    const r = Math.min(edge, radii[k] + (radii[k+1]-radii[k])*t + Math.max(0,seconds-52)*speed*.56);
    const px = z.cx + r*u, py = z.cy + r*v;
    x = Math.min(x, px); y = Math.min(y, py);
    right = Math.max(right, px); bottom = Math.max(bottom, py);
    return [px, py];
  });
  return { ...z, x, y, w: right-x, h: bottom-y, poly, stage: Math.floor(seconds / 10) };
}

function generateZones(segs, rng, boostType, starts = []) {
  const types = ["lava", "ice", "storm"];
  for (let i = 2; i; i--) {
    const j = Math.floor(rng() * (i+1));
    [types[i],types[j]] = [types[j],types[i]];
  }
  // Reject whole triples to keep the distribution random without favouring a corner.
  const centers = [];
  for (let i = 0; i < 900 && centers.length < 3; i++) {
    if (i % 60 === 0) centers.length = 0;
    const cx = 106 + Math.floor(rng()*749), cy = 88 + Math.floor(rng()*365);
    if (starts.some(([x,y]) => Math.hypot(cx-x,cy-y) < 126) ||
        centers.some(([x,y]) => Math.hypot(cx-x,cy-y) < 302) ||
        segs.some(l => dist(cx,cy,l).d < 30)) continue;
    centers.push([cx,cy]);
  }
  if (centers.length < 3) {
    const y = rng() < .5 ? 214 : 326;
    centers.splice(0, 3, [182,y], [480,540-y], [778,y]);
  }
  return types.map((type,i) => {
    const [cx,cy] = centers[i];
    const z = { cx, cy, type, boosted: type === boostType, seed: Math.floor(rng()*4294967296), growing:true };
    return expandZone(z, growthProfile(z), 0);
  });
}

function arena(seed, seats = [0, 1]) {
  const baseAnchors = [
    [66, 66],
    [894, 474],
    [894, 66],
    [66, 474],
  ];
  if (
    seats.length < 2 ||
    seats.length > 4 ||
    new Set(seats).size !== seats.length ||
    seats.some((k) => !Number.isInteger(k) || !baseAnchors[k])
  )
    throw Error("Invalid seats");

  const rng = randomStream((seed ^ 0x9ea55621) >>> 0),
    pick = (n) => Math.floor(rng() * n),
    paths = [],
    segs = [],
    walls = [],
    joints = [],
    items = [];

  // Anti-overfitting: randomly permute spawn corners & add safe position jitter (+-28px)
  const shuffledIdx = [0, 1, 2, 3];
  for (let i = shuffledIdx.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [shuffledIdx[i], shuffledIdx[j]] = [shuffledIdx[j], shuffledIdx[i]];
  }
  const start = seats.map((_, idx) => {
    const [bx, by] = baseAnchors[shuffledIdx[idx]];
    const jx = Math.round((rng() - 0.5) * 56);
    const jy = Math.round((rng() - 0.5) * 56);
    return [
      Math.max(40, Math.min(920, bx + jx)),
      Math.max(40, Math.min(500, by + jy)),
    ];
  });

  const mapStyle = WALL_STYLES[pick(WALL_STYLES.length)];

  function addSeg(ring, ax, ay, bx, by, style = mapStyle, shape = "bar") {
    const x0 = Math.min(ax, bx),
      y0 = Math.min(ay, by),
      w = Math.abs(bx - ax),
      h = Math.abs(by - ay);
    const a = [x0, y0],
      b = [x0 + w, y0 + h];
    segs.push({ a, b, ring, style, shape });
    paths.push({ ring, kind: shape === "bar" ? "line" : "corner", shape, style, points: [a, b], width: 8 });
    walls.push({ x: x0 - 4, y: y0 - 4, w: w + 8, h: h + 8, style, shape });
  }

  // 1. High-entropy procedural L/T corner walls across the whole arena (not fixed anchors!)
  const cornerCount = 3 + pick(4); // 3..6 corner structures
  let placedCorners = 0;
  for (let attempt = 0; attempt < 110 && placedCorners < cornerCount; attempt++) {
    const ax = 140 + pick(680);
    const ay = 100 + pick(340);
    const lenH = 52 + pick(56);
    const lenV = 44 + pick(46);
    const dirH = rng() < 0.5 ? 1 : -1;
    const dirV = rng() < 0.5 ? 1 : -1;
    const pA = [ax, ay];
    const pH = [ax + dirH * lenH, ay];
    const pV = [ax, ay + dirV * lenV];
    if (!segClear(pA, pH, segs, null, start)) continue;
    if (!segClear(pA, pV, segs, pA, start)) continue;
    const style = rng() < 0.65 ? mapStyle : WALL_STYLES[pick(WALL_STYLES.length)];
    const isT = rng() < 0.38;
    if (isT) {
      const lenBack = 32 + pick(30);
      const pH2 = [ax - dirH * lenBack, ay];
      if (segClear(pA, pH2, segs, pA, start)) {
        addSeg(1, pH2[0], pH2[1], pH[0], pH[1], style, "T");
        addSeg(1, pA[0], pA[1], pV[0], pV[1], style, "T");
        joints.push({ x: ax, y: ay, style, shape: "T" });
        placedCorners++;
        continue;
      }
    }
    addSeg(1, pA[0], pA[1], pH[0], pH[1], style, "L");
    addSeg(1, pA[0], pA[1], pV[0], pV[1], style, "L");
    joints.push({ x: ax, y: ay, style, shape: "L" });
    placedCorners++;
  }

  // 2. Add 2-5 complementary straight cover bars of varied lengths
  const barTargets = 2 + pick(4);
  for (let attempt = 0; attempt < 95 && walls.length < placedCorners * 2 + barTargets; attempt++) {
    const horiz = rng() < 0.52;
    const len = horiz ? 64 + pick(92) : 52 + pick(76);
    const ax = 110 + pick(740 - (horiz ? len : 0));
    const ay = 70 + pick(400 - (horiz ? 0 : len));
    const bx = horiz ? ax + len : ax;
    const by = horiz ? ay : ay + len;
    if (segClear([ax, ay], [bx, by], segs, null, start)) {
      const style = rng() < 0.7 ? mapStyle : WALL_STYLES[pick(WALL_STYLES.length)];
      addSeg(attempt % 3, ax, ay, bx, by, style, "bar");
    }
  }

  const skin = pick(6);
  const boostInfo = SKIN_BOOSTS[skin];
  const tankSkins = [0, 1, 2, 3].map(() => pick(6));
  const zones = generateZones(segs, rng, boostInfo.type, start);

  const map = {
    seats: [...seats],
    paths,
    segs,
    walls,
    joints,
    zones,
    start,
    items,
    seed: seed >>> 0,
    skin,
    boostType: boostInfo.type,
    boostLabel: boostInfo.label,
    boostLabelEn: boostInfo.labelEn,
    tankSkins,
    wallStyle: mapStyle,
  };

  const initBuffCount = Math.min(4, Math.max(2, seats.length));
  const pool = [...BUFF_TYPES];
  for (let k = 0; k < initBuffCount; k++) {
    const type = pool.splice(pick(pool.length), 1)[0];
    const it = spawn(
      map,
      items,
      start.map(([x, y]) => ({ x, y })),
      rng,
      type,
      zones,
    );
    if (it) {
      it.ttl = 1800;
      it.maxTtl = 1800;
      items.push(it);
    }
  }
  return map;
}

function spawn(map, items, tanks, rng, type, activeZones = map.zones) {
  const ok = (x, y) =>
    tanks.every((o) => Math.hypot(o.x - x, o.y - y) > 68) &&
    items.every((o) => Math.hypot(o.x - x, o.y - y) > 46) &&
    map.segs.every((l) => dist(x, y, l).d >= 28) &&
    activeZones.every(
      (z) => x < z.x - 12 || x > z.x + z.w + 12 || y < z.y - 12 || y > z.y + z.h + 12,
    );
  for (let j = 0; j < 260; j++) {
    const x = 100 + 10 * Math.floor(rng() * 77),
      y = 40 + 10 * Math.floor(rng() * 47);
    if (ok(x, y)) return { x, y, type };
  }
  const okRelaxed = (x, y) =>
    tanks.every((o) => Math.hypot(o.x - x, o.y - y) > 60) &&
    items.every((o) => Math.hypot(o.x - x, o.y - y) > 40) &&
    map.segs.every((l) => dist(x, y, l).d >= 28);
  for (let j = 0; j < 200; j++) {
    const x = 80 + 10 * Math.floor(rng() * 81),
      y = 40 + 10 * Math.floor(rng() * 47);
    if (okRelaxed(x, y)) return { x, y, type };
  }
  return null;
}

if (typeof module !== "undefined")
  module.exports = { arena, dist, spawn, growthProfile, expandZone, generateZones, makeOrganicPoly, randomStream, BUFF_TYPES, WALL_STYLES, SKIN_BOOSTS };
