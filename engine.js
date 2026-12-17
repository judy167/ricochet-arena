"use strict";
const geometry =
  typeof module === "undefined"
    ? { dist, spawn, growthProfile, expandZone, makeOrganicPoly, randomStream, BUFF_TYPES }
    : require("./arena");

const RULES = Object.freeze({
  speed: 150,
  radius: 16,
  tankSep: 44,
  hp: 200,
  damage: 20,
  cooldown: 0.6,
  bulletSpeed: 400,
  bulletRadius: 4,
  range: 480,
  bounceLoss: 150,
  // Elemental terrains & debuffs
  ice: 0.1,
  lava: 2,
  frostDps: 1.4,
  shockDps: 1,
  debuffDuration: 5,
  slowFactor: 0.76,
  slowDuration: 1.8,
  freezeChance: 0.06,
  freezeDuration: 1.6,
  paralyzeDuration: 1.25,
  panicChance: 0.1,
  panicDuration: 3,
  // Elemental ultimates spend six stacks; cooldown starts on cast.
  ultCost: 6,
  ultCooldown: Object.freeze({ lava: 25, storm: 25, ice: 30 }),
  ultFireDuration: 10,
  ultFireRateMult: 4.0,
  ultFireSpeedMult: 1.45,
  fireBombMult: 1.75,
  fireBombRadius: 100,
  firePoolRadius: 56,
  firePoolDuration: 10,
  iceArmorCap: 100,
  iceArmorRegen: 0.10,
  iceArmorRegenInterval: 3,
  iceArmorParalyzeFactor: 0.4,
  iceShardHp: 10,
  iceShardSpeedMult: 10,
  iceShardRadius: 2,
  stormLinkInterval: 2,
  stormBallCount: 3,
  stormBallDuration: 10,
  stormBallLockRange: 108,
  stormBallSpeed: 42,
  stormBallMinGap: 400,
  stormBallZapCd: 1.5,
  stormBallDmgMult: 2.0,
  // Elemental ammo upgrade
  ammoTriggerStacks: 3,
  ammoDuration: 10,
  ammoCooldown: 20,
  fireMult: 1.42,
  iceMult: 1.05,
  lightningMult: 1.3,
  elemSpeedMult: 1.5,
  elemRadiusMult: 1.3,
  elemAccBoost: 0.65,
  chainRange: 210,
  chainDecay: 0.54,
  chainMaxJumps: 99,
  // Buffs & medkit
  buffMin: 3.5,
  buffMax: 8.0,
  buffNear: 32,
  buffFar: 820,
  buffTtl: 18,
  medkitHeal: 40,
  medkitInterval: 10,
  medkitTtl: 14,
  shieldHp: 65,
  powerDmg: 1.45,
  powerRate: 1.35,
  prismSideDmg: 0.85,
  hasteSpeed: 1.35,
  ricochetBonus: 0.18,
  vampRatio: 0.38,
  cloakScale: 0.72,
  backstabMult: 1.95,
  backstabRange: 135,
});

const ALL_BUFFS = geometry.BUFF_TYPES || [
  "shield",
  "power",
  "prism",
  "cloak",
  "haste",
  "ricochet",
  "vamp",
];

function duration(d) {
  const { buffMin, buffMax, buffNear, buffFar } = RULES;
  const t = Math.max(0, Math.min(1, (d - buffNear) / (buffFar - buffNear)));
  return Math.round(100 * (buffMin + (buffMax - buffMin) * t));
}

function chance(d) {
  return 0.05 + 0.95 * Math.min(1, Math.max(0, (d - 32) / 32)) ** 3;
}

function normMastery(m) {
  if (m === "lava" || m === "fire") return "lava";
  if (m === "ice" || m === "frost") return "ice";
  if (m === "storm" || m === "lightning" || m === "shock") return "storm";
  return null;
}

function action(a) {
  const num = (x) => (Number.isFinite(x) ? Math.max(-1e6, Math.min(1e6, x)) : 0);
  const dx = num(a?.dx),
    dy = num(a?.dy),
    k = Math.max(1, Math.hypot(dx, dy));
  return {
    dx: dx / k,
    dy: dy / k,
    angle: num(a?.angle),
    fire: a?.fire === true || a?.fire === 1,
    mastery: normMastery(a?.mastery),
    ult: a?.ult === true || a?.ult === 1,
  };
}

function game(map) {
  const R = RULES,
    roll = geometry.randomStream((map.seed ^ 936313) >>> 0),
    loot = geometry.randomStream((map.seed ^ 911) >>> 0);

  const skin = map.skin ?? 0;
  const mod = {
    burnDps: skin === 1 ? 2.5 : R.lava,
    burnMax: skin === 4 ? 650 : 500,
    fireMult: skin === 1 ? 1.52 : R.fireMult,
    fireDur: skin === 4 ? 1200 : R.ammoDuration * 100,
    frostDps: skin === 5 ? 2.0 : R.frostDps,
    freezeChance: skin === 2 ? 0.10 : R.freezeChance,
    slowMax: skin === 2 ? 240 : 180,
    iceDur: skin === 5 ? 1200 : R.ammoDuration * 100,
    shockDps: skin === 3 ? 1.5 : R.shockDps,
    paralyzeMax: skin === 3 ? 160 : 125,
    chainRange: skin === 0 ? 300 : R.chainRange,
    chainDecay: skin === 0 ? 0.62 : R.chainDecay,
  };

  function makeDebuffs() {
    return {
      panic: { stacks: 0, timer: 0, max: R.panicDuration * 100 },
      burn: { stacks: 0, timer: 0, max: mod.burnMax },
      frost: { stacks: 0, timer: 0, max: 500 },
      shock: { stacks: 0, timer: 0, max: 500 },
      slow: { stacks: 0, timer: 0, max: mod.slowMax },
      freeze: { stacks: 0, timer: 0, max: 160 },
      paralyze: { stacks: 0, timer: 0, max: mod.paralyzeMax },
    };
  }

  let zones = map.zones.map((z) => ({ ...z }));
  const profiles = map.zones.map(geometry.growthProfile);
  let tempZones = [];
  const stormDamage = R.damage * R.lightningMult * R.stormBallDmgMult;
  let ballLightnings = [];
  let iceShards = [], shardId = 0;
  // Each seat has its own referee RNG. Firing and imported actions cannot steer the orbs.
  const stormRng = Array.from({length: 4}, (_, id) =>
    geometry.randomStream((map.seed ^ Math.imul(id + 1, 0x37c2f571)) >>> 0));

  function spawnStorm(owner) {
    const rng = stormRng[p[owner].id];
    const points = [];
    // Extra clearance keeps the first bot snapshot separated even during a chase.
    const gap = R.stormBallMinGap + 10;
    for (let attempt = 0; attempt < 64; attempt++) {
      points.length = 0;
      for (let j = 0; j < R.stormBallCount; j++) {
        const point = { x: 70 + rng() * 820, y: 55 + rng() * 430 };
        if (points.some(q => distance(q, point) < gap)) break;
        points.push(point);
      }
      if (points.length === R.stormBallCount) break;
    }
    if (points.length !== R.stormBallCount) {
      // Either orientation of this jittered triangle guarantees > 410 px.
      const flip = rng() < .5;
      points.length = 0;
      for (const x of [70 + rng()*90, 430 + rng()*100, 800 + rng()*90]) {
        const y = 55 + rng()*50;
        points.push({x, y: (points.length === 1) === flip ? y : 540-y});
      }
    }
    for (const point of points) {
      const angle = rng() * 2 * Math.PI;
      ballLightnings.push({
        ...point,
        vx: Math.cos(angle) * R.stormBallSpeed,
        vy: Math.sin(angle) * R.stormBallSpeed,
        owner,
        ttl: R.stormBallDuration * 100,
        maxTtl: R.stormBallDuration * 100,
        zapCd: 20,
      });
    }
  }
  let escalation = 0;
  const getDmgScale = () => Math.min(5.0625, 1.5 ** escalation);

  const p = map.start.map(([x, y], i) => {
    const startAngle = Math.atan2(270 - y, 480 - x);
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      hp: R.hp,
      id: map.seats?.[i] ?? i,
      angle: startAngle,
      heading: startAngle,
      cd: 0,
      lock: 0,
      locked: false,
      shots: 0,
      hits: 0,
      misses: 0,
      shield: 0,
      shieldHp: 0,
      power: 0,
      prism: 0,
      cloak: 0,
      haste: 0,
      ricochet: 0,
      vamp: 0,
      spans: {},
      picks: 0,
      buffHistory: [],
      debuffs: makeDebuffs(),
      ammo: { fire: 0, ice: 0, lightning: 0 },
      ammoCd: { fire: 0, ice: 0, lightning: 0 },
      mastery: null,
      burnClock: 0,
      fleeTicks: 0,
      // Separate per-seat stream: visual frames and other players cannot advance it.
      panicRoll: geometry.randomStream((map.seed ^ Math.imul((map.seats?.[i] ?? i)+1,0x743b75ad)) >>> 0),
      ultCd: 0,
      ultFire: 0,
      ultFireShots: 0,
      ultStorm: 0,
      iceArmorHp: 0,
      iceArmorMax: 0,
      iceArmorTicks: 0,
      zones: [],
      zoneTick: { lava: 0, ice: 0, storm: 0 },
    };
  });

  let balls = [],
    time = 0,
    seq = 0,
    pendingEvents = [],
    items = map.items.map((it) => ({
      ...it,
      ttl: it.ttl ?? (it.type === "medkit" ? R.medkitTtl * 100 : R.buffTtl * 100),
      maxTtl: it.maxTtl ?? (it.type === "medkit" ? R.medkitTtl * 100 : R.buffTtl * 100),
    }));

  const pointInPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };

  const tankTouchesZone = (o, z) => {
    const r = R.radius;
    if (o.x < z.x - r || o.x > z.x + z.w + r || o.y < z.y - r || o.y > z.y + z.h + r) return false;
    if (!z.poly || z.poly.length < 3) {
      const cx = Math.max(z.x, Math.min(o.x, z.x + z.w));
      const cy = Math.max(z.y, Math.min(o.y, z.y + z.h));
      return (o.x - cx) ** 2 + (o.y - cy) ** 2 <= r * r;
    }
    if (pointInPoly(o.x, o.y, z.poly)) return true;
    const r2 = r * r;
    for (let i = 0, j = z.poly.length - 1; i < z.poly.length; j = i++) {
      const ax = z.poly[j][0], ay = z.poly[j][1];
      const bx = z.poly[i][0], by = z.poly[i][1];
      const u = bx - ax, v = by - ay;
      const t = Math.max(0, Math.min(1, ((o.x - ax) * u + (o.y - ay) * v) / (u * u + v * v || 1)));
      const dx = o.x - ax - t * u, dy = o.y - ay - t * v;
      if (dx * dx + dy * dy <= r2) return true;
    }
    return false;
  };

  const zonesAt = (o) => {
    const hit = [];
    const allZ = zones.concat(tempZones);
    for (let k = 0; k < allZ.length; k++) {
      const z = allZ[k];
      if (!hit.includes(z.type) && tankTouchesZone(o, z)) hit.push(z.type);
    }
    return hit;
  };

  const totalDebuffStacks = (o) =>
    o.debuffs.burn.stacks + o.debuffs.frost.stacks + o.debuffs.shock.stacks;

  // Matching terrain is a resource, not a status ailment. Hostile elemental
  // effects are filtered separately so that mixed hits keep their other elements.
  const immune = (o, kind) =>
    (o.mastery === "lava" && ["burn", "panic"].includes(kind)) ||
    (o.mastery === "ice" && ["frost", "freeze", "slow"].includes(kind)) ||
    (o.mastery === "storm" && ["shock", "paralyze"].includes(kind));
  const canCast = (o) =>
    o.hp > 0 && !o.debuffs.panic.timer && o.ultCd === 0 &&
    totalDebuffStacks(o) >= R.ultCost && !o.ultFire && o.iceArmorHp <= 0 && !o.ultStorm;
  const updateStatus = (o) => {
    o.zones = zonesAt(o);
    o.zone = o.zones[0];
    if (o.iceArmorHp > 0) {
      o.lock = 0;
      o.debuffs.freeze.timer = 0;
      o.debuffs.freeze.stacks = 0;
      const paralyze = o.debuffs.paralyze;
      paralyze.timer = Math.min(paralyze.timer, Math.round(paralyze.max * R.iceArmorParalyzeFactor));
      o.debuffs.slow.timer = 0;
      o.debuffs.slow.stacks = 0;
      o.locked = o.debuffs.panic.timer > 0 || o.debuffs.paralyze.timer > 0;
      return;
    }
    if (o.mastery === "storm") o.lock = 0;
    const inStorm = o.mastery !== "storm" && o.zones.includes("storm");
    const paralyzed = o.debuffs.paralyze.timer > 0;
    const frozen = o.debuffs.freeze.timer > 0;
    if (inStorm) o.lock = Math.max(o.lock, 20);
    o.locked = o.debuffs.panic.timer > 0 || inStorm || paralyzed || frozen || o.lock > 0;
  };
  p.forEach(updateStatus);

  function checkAmmoUpgrade(o) {
    const checks = [
      ["burn", "fire", mod.fireDur],
      ["frost", "ice", mod.iceDur],
      ["shock", "lightning", R.ammoDuration * 100],
    ];
    for (const [debuffKey, ammoKey, dur] of checks) {
      if (
        o.debuffs[debuffKey].stacks >= R.ammoTriggerStacks &&
        o.ammo[ammoKey] === 0 &&
        o.ammoCd[ammoKey] === 0
      ) {
        o.ammo[ammoKey] = dur;
        pendingEvents.push({ type: "ammo", x: o.x, y: o.y, element: ammoKey, id: o.id });
      }
    }
  }

  function applyDebuff(o, kind, addStacks = 1, terrain = false) {
    if (o.hp <= 0 || (!terrain && immune(o,kind))) return;
    if (o.iceArmorHp > 0 && (kind === "slow" || kind === "freeze")) return;
    const d = o.debuffs[kind];
    if (!d) return;
    if (kind === "burn" && !d.stacks) o.burnClock = 0;
    d.timer = d.max;
    if (kind === "burn" || kind === "frost" || kind === "shock") {
      d.stacks = Math.min(6, d.stacks + addStacks);
      checkAmmoUpgrade(o);
    } else {
      d.stacks = 1;
    }
  }

  function dropLootOnDeath(o) {
    if (!o.buffHistory.length) return;
    const type = o.buffHistory[Math.floor(loot() * o.buffHistory.length)];
    const x = Math.max(36, Math.min(924, o.x));
    const y = Math.max(36, Math.min(504, o.y));
    items.push({
      x,
      y,
      type,
      ttl: 1500,
      maxTtl: 1500,
      dropped: true,
    });
    pendingEvents.push({ type: "drop", x, y, itemType: type });
  }

  function spawnTempZone(cx, cy, rx, ry, type, ttlSec, ownerId = -1) {
    const geom = geometry.makeOrganicPoly(cx, cy, rx, ry, roll, 16);
    tempZones.push({
      ...geom,
      type,
      boosted: false,
      stage: escalation,
      ttl: Math.round(ttlSec * 100),
      maxTtl: Math.round(ttlSec * 100),
      owner: ownerId,
      seed: Math.floor(roll() * 100000),
    });
  }

  function shatterIceArmor(owner) {
    const count = Math.max(1, Math.ceil(owner.iceArmorMax / R.iceShardHp));
    const speed = R.bulletSpeed * R.iceShardSpeedMult;
    pendingEvents.push({ type: "shatter", x: owner.x, y: owner.y, count, id: owner.id });
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count;
      iceShards.push({
        id: ++shardId, owner: owner.id, x: owner.x, y: owner.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius: R.iceShardRadius, damage: stormDamage,
      });
    }
  }

  // A shard travels 40 px per tick. Sweep the entire segment, taking the first
  // contact, even when the endpoints are on opposite sides of a thin wall.
  function circleContact(s, o, radius, vx = 0, vy = 0) {
    const x = o.x - s.x, y = o.y - s.y;
    const c = x*x + y*y - (radius + s.radius) ** 2;
    if (c <= 0) return 0;
    const dx = (s.vx - vx) / 100, dy = (s.vy - vy) / 100;
    const a = dx*dx + dy*dy, b = x*dx + y*dy;
    const disc = b*b - a*c;
    return b > 0 && disc >= 0 ? (b - Math.sqrt(disc)) / a : Infinity;
  }

  function shardContact(s) {
    const dx = s.vx / 100, dy = s.vy / 100, r = s.radius;
    let hit = Infinity, target = null;
    function block(t, tank = null) {
      if (t >= 0 && t < hit) { hit = t; target = tank; }
    }
    if (dx) block(((dx > 0 ? 960 - r : r) - s.x) / dx);
    if (dy) block(((dy > 0 ? 540 - r : r) - s.y) / dy);
    for (const w of map.walls) {
      const x1 = w.x - r - s.x, x2 = x1 + w.w + 2 * r;
      const y1 = w.y - r - s.y, y2 = y1 + w.h + 2 * r;
      if ((!dx && x1 * x2 > 0) || (!dy && y1 * y2 > 0)) continue;
      const enter = Math.max(0, dx ? Math.min(x1 / dx, x2 / dx) : 0, dy ? Math.min(y1 / dy, y2 / dy) : 0);
      const exit = Math.min(1, dx ? Math.max(x1 / dx, x2 / dx) : 1, dy ? Math.max(y1 / dy, y2 / dy) : 1);
      if (enter <= exit) block(enter);
    }
    for (const it of items) block(circleContact(s, it, 13));
    for (const b of balls) block(circleContact(s, b, b.radius || R.bulletRadius));
    for (const orb of ballLightnings) block(circleContact(s, orb, 10));
    for (const tank of p) {
      if (tank.hp > 0 && tank.id !== s.owner) block(circleContact(s, tank, R.radius), tank);
    }
    return { hit, target };
  }

  function advanceShards() {
    const contacts = iceShards.map(shardContact);
    // Only different bursts can intercept each other. Resolve crossings in time
    // order so a shard already stopped by a wall cannot block another shard.
    const crossings = [];
    for (let i = 0; i < iceShards.length; i++) {
      const a = iceShards[i];
      for (let j = 0; j < i; j++) {
        const b = iceShards[j];
        if (a.owner === b.owner) continue;
        const t = circleContact(a, b, b.radius, b.vx, b.vy);
        if (t <= 1) crossings.push({ i, j, t });
      }
    }
    for (const { i, j, t } of crossings.sort((a,b) => a.t - b.t)) {
      if (t < contacts[i].hit && t < contacts[j].hit) {
        contacts[i] = contacts[j] = { hit: t, target: null };
      }
    }
    iceShards = iceShards.filter((s, i) => {
      const { hit, target } = contacts[i];
      s.x += s.vx * Math.min(1, hit) / 100;
      s.y += s.vy * Math.min(1, hit) / 100;
      pendingEvents.push({ type: "iceShard", id: s.id, x: s.x, y: s.y, angle: Math.atan2(s.vy, s.vx) });
      if (hit > 1) return true;
      if (target && target.mastery !== "ice") dealDamage(target, s.damage);
      return false;
    });
  }

  function linkStorm(orbs) {
    const struck = new Set();
    for (let i = 0; i < orbs.length; i++) {
      const a = orbs[i], b = orbs[(i + 1) % orbs.length];
      const edge = { a: [a.x, a.y], b: [b.x, b.y] };
      pendingEvents.push({ type: "stormLink", x1: a.x, y1: a.y, x2: b.x, y2: b.y, first: i === 0 });
      for (const tank of p) {
        if (tank === p[a.owner] || tank.hp <= 0 || tank.mastery === "storm") continue;
        if (geometry.dist(tank.x, tank.y, edge).d <= R.radius) struck.add(tank);
      }
    }
    for (const tank of struck) dealDamage(tank, stormDamage);
  }

  function dealDamage(target, amount, ignoreShield = false) {
    if (target.hp <= 0 || amount <= 0) return 0;
    let dmg = amount;
    if (!ignoreShield && target.iceArmorHp > 0) {
      const absorbedIce = Math.min(target.iceArmorHp, dmg);
      target.iceArmorHp -= absorbedIce;
      dmg -= absorbedIce;
      if (target.iceArmorHp <= 0) {
        target.iceArmorHp = 0;
        shatterIceArmor(target);
      }
    }
    if (dmg <= 0) return 0;
    if (!ignoreShield && target.shield > 0 && target.shieldHp > 0) {
      const absorbed = Math.min(target.shieldHp, dmg);
      target.shieldHp -= absorbed;
      dmg -= absorbed;
      if (target.shieldHp <= 0) {
        target.shieldHp = 0;
        target.shield = 0;
      }
    }
    if (dmg <= 0) return 0;
    const prevHp = target.hp;
    target.hp = Math.max(0, target.hp - dmg);
    const dealt = prevHp - target.hp;
    // Taking real damage breaks stealth so DoT/chain/stray hits counter cloaked tanks
    if (dealt >= 0.5 && target.cloak > 0) target.cloak = 0;
    if (prevHp > 0 && target.hp <= 0) {
      dropLootOnDeath(target);
    }
    return dealt;
  }

  const snapDebuffs = (d) => ({
    panic: { ...d.panic },
    burn: { stacks: d.burn.stacks, timer: d.burn.timer, max: d.burn.max },
    frost: { stacks: d.frost.stacks, timer: d.frost.timer, max: d.frost.max },
    shock: { stacks: d.shock.stacks, timer: d.shock.timer, max: d.shock.max },
    slow: { stacks: d.slow.stacks, timer: d.slow.timer, max: d.slow.max },
    freeze: { stacks: d.freeze.stacks, timer: d.freeze.timer, max: d.freeze.max },
    paralyze: { stacks: d.paralyze.stacks, timer: d.paralyze.timer, max: d.paralyze.max },
  });

  const snap = (o) => ({
    x: o.x,
    y: o.y,
    vx: o.vx,
    vy: o.vy,
    hp: o.hp,
    id: o.id,
    angle: o.angle,
    heading: o.heading,
    zone: o.zone,
    zones: [...(o.zones || [])],
    mastery: o.mastery,
    ultStacks: totalDebuffStacks(o),
    ultReady: canCast(o),
    panic: o.debuffs.panic.timer / 100,
    ultCd: o.ultCd / 100,
    ultFire: o.ultFire / 100,
    ultStorm: o.ultStorm / 100,
    iceArmorHp: Math.ceil(o.iceArmorHp),
    iceArmorMax: o.iceArmorMax,
    cd: o.cd / (o.power ? Math.round(100 * R.powerRate) : 100),
    lock: o.lock / 100,
    locked: o.locked,
    shots: o.shots,
    hits: o.hits,
    misses: o.misses,
    shield: o.shield / 100,
    shieldHp: Math.round(o.shieldHp),
    power: o.power / 100,
    prism: o.prism / 100,
    cloak: o.cloak / 100,
    haste: o.haste / 100,
    ricochet: o.ricochet / 100,
    vamp: o.vamp / 100,
    spans: { ...o.spans },
    picks: o.picks,
    debuffs: snapDebuffs(o.debuffs),
    ammo: {
      fire: o.ammo.fire / 100,
      ice: o.ammo.ice / 100,
      lightning: o.ammo.lightning / 100,
    },
    ammoCd: {
      fire: o.ammoCd.fire / 100,
      ice: o.ammoCd.ice / 100,
      lightning: o.ammoCd.lightning / 100,
    },
  });

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const living = () => p.filter((o) => o.hp > 0);

  function view(i) {
    const foes = living()
      .filter((o) => o !== p[i] && !o.cloak)
      .sort((a, b) => distance(a, p[i]) - distance(b, p[i]) || a.id - b.id)
      .map(snap);
    const activeZones = zones.concat(tempZones);
    return {
      W: 960,
      H: 540,
      t: time / 100,
      escalation,
      dmgScale: getDmgScale(),
      me: snap(p[i]),
      foes,
      foe: foes[0] ?? null,
      rules: R,
      paths: map.paths,
      walls: map.walls,
      zones: activeZones.map((z) => ({ ...z, poly: z.poly ? z.poly.map((pt) => [...pt]) : undefined })),
      zoneShadows: [], // Legacy bot API
      iceShards: iceShards.map((shard) => ({ ...shard })),
      ballLightnings: ballLightnings.map((bl) => ({ x: bl.x, y: bl.y, owner: p[bl.owner].id, ttl: bl.ttl / 100 })),
      items: items.map(({ x, y, type, ttl, dropped }) => ({
        x,
        y,
        type,
        ttl: ttl / 100,
        dropped: Boolean(dropped),
      })),
      balls: balls.map(
        ({ id, x, y, vx, vy, bounces, maxBounces, owner, left, damage, elements, radius }) => ({
          id,
          x,
          y,
          vx,
          vy,
          bounces,
          maxBounces,
          owner: p[owner].id,
          mine: owner === i,
          left,
          damage,
          elements: [...elements],
          radius,
          free: 0,
        }),
      ),
    };
  }

  function contact(x, y, r) {
    let best = null,
      d = r + 4;
    for (let k = 0; k < map.segs.length; k++) {
      const a = geometry.dist(x, y, map.segs[k]);
      if (a.d < d) {
        best = a;
        d = a.d;
      }
    }
    return best;
  }

  // Iterative multi-wall push-out: smoothly slides along corners & joints, never snags!
  function resolveWalls(x, y) {
    const minDist = R.radius + 4.1;
    for (let iter = 0; iter < 4; iter++) {
      if (x < 16) x = 16;
      else if (x > 944) x = 944;
      if (y < 16) y = 16;
      else if (y > 524) y = 524;
      let pushed = false;
      for (let k = 0; k < map.segs.length; k++) {
        const h = geometry.dist(x, y, map.segs[k]);
        if (h.d < minDist) {
          if (h.d > 1e-5) {
            const push = minDist - h.d;
            x += (h.dx / h.d) * push;
            y += (h.dy / h.d) * push;
          } else {
            x += 1;
            y += 1;
          }
          pushed = true;
        }
      }
      if (!pushed) break;
    }
    return {
      x: Math.max(16, Math.min(944, x)),
      y: Math.max(16, Math.min(524, y)),
    };
  }

  function fearCheck(o) {
    if (o.mastery === "lava" || !o.debuffs.burn.stacks || o.debuffs.panic.timer) {
      o.burnClock=0;
      return false;
    }
    if (++o.burnClock < 100) return false;
    o.burnClock=0;
    return o.panicRoll() < R.panicChance;
  }

  function flee(o,k) {
    // Keep a heading for a short run; turn immediately if a wall cuts it off.
    if (o.fleeTicks <= 0) {
      o.angle=o.panicRoll()*Math.PI*2;
      o.fleeTicks=32+Math.floor(o.panicRoll()*27);
    }
    o.fleeTicks--;
    for(let n=0;n<8;n++){
      const dx=Math.cos(o.angle)*k,dy=Math.sin(o.angle)*k;
      const pos=resolveWalls(o.x+dx,o.y+dy);
      if (Math.hypot(pos.x-o.x,pos.y-o.y) >= k*.75) return pos;
      o.angle += Math.PI*(.55+.3*o.panicRoll());
    }
    o.fleeTicks=0;
    return {x:o.x,y:o.y};
  }

  function move(o, a) {
    if (o.debuffs.freeze.timer > 0) return { x: o.x, y: o.y };
    let mult = 1;
    const onIce = o.mastery !== "ice" && o.zones.includes("ice");
    if (onIce) mult *= o.iceArmorHp > 0 ? 0.85 : R.ice;
    else if (o.debuffs.slow.timer > 0) mult *= R.slowFactor;
    if (o.cloak > 0) mult *= 0.94;
    if (o.haste > 0) {
      mult = onIce ? Math.max(mult, 0.25) : Math.min(1.42, mult * R.hasteSpeed);
    }
    const k = (R.speed / 100) * mult;
    if(o.debuffs.panic.timer) return flee(o,k);
    return resolveWalls(o.x + a.dx * k, o.y + a.dy * k);
  }

  function pickups() {
    items = items.filter((it) => {
      it.ttl--;
      return it.ttl > 0;
    });

    const aliveCount = Math.max(2, living().length);

    // Every 5s: spawn buffs up to dynamic player-scaled cap
    if (time > 0 && time % 500 === 0) {
      const maxBuffs = Math.min(6, Math.max(2, Math.ceil(aliveCount * 1.25)));
      const currentBuffs = items.filter((it) => it.type !== "medkit").length;
      const toSpawn =
        currentBuffs >= maxBuffs ? 0 : aliveCount >= 3 && currentBuffs <= maxBuffs - 2 ? 2 : 1;

      for (let j = 0; j < toSpawn; j++) {
        const type = ALL_BUFFS[Math.floor(loot() * ALL_BUFFS.length)];
        const item = geometry.spawn(map, items, living(), loot, type, zones);
        if (item) {
          item.ttl = R.buffTtl * 100;
          item.maxTtl = R.buffTtl * 100;
          items.push(item);
        }
      }
    }

    // Every 10s: medkits and damage escalation are independent of terrain growth!
    if (time > 0 && time % (R.medkitInterval * 100) === 0) {
      const maxMeds = aliveCount >= 3 ? 2 : 1;
      const currentMedkits = items.filter((it) => it.type === "medkit").length;
      if (currentMedkits < maxMeds) {
        const med = geometry.spawn(map, items, living(), loot, "medkit", zones);
        if (med) {
          med.ttl = R.medkitTtl * 100;
          med.maxTtl = R.medkitTtl * 100;
          items.push(med);
        }
      }

      escalation++;
      if (escalation <= 4) {
        pendingEvents.push({ type: "escalation", dmgScale: getDmgScale() });
      }
    }

    // Resolve pickups
    items = items.filter((item) => {
      const { x, y, type } = item;
      const candidates = living()
        .filter((o) => type !== "medkit" || o.hp < R.hp)
        .map((o) => ({ o, d: distance(o, { x, y }) }))
        .sort((a, b) => a.d - b.d);
      if (!candidates.length || candidates[0].d > 29) return true;
      if (candidates.length >= 2 && candidates[0].d === candidates[1].d) return true;

      const o = candidates[0].o;
      if (type === "medkit") {
        const before = o.hp;
        o.hp = Math.min(R.hp, o.hp + R.medkitHeal);
        const healed = Math.round(o.hp - before);
        o.picks++;
        pendingEvents.push({ type: "heal", x: o.x, y: o.y, amount: healed, id: o.id });
        return false;
      }

      const others = living().filter((q) => q !== o);
      const nearestDist = others.length
        ? Math.min(...others.map((q) => distance(o, q)))
        : R.buffFar;
      let dur = duration(nearestDist);
      if (type === "cloak") dur = Math.round(dur * R.cloakScale);
      o[type] = dur;
      o.spans[type] = dur / 100;
      if (type === "shield") o.shieldHp = R.shieldHp;
      if (!o.buffHistory.includes(type)) o.buffHistory.push(type);
      o.picks++;
      return false;
    });
  }

  function shoot(o, i, a) {
    if (o.debuffs.freeze.timer > 0 || o.debuffs.panic.timer > 0) return;
    o.angle = a.angle;
    if (!a.fire || o.locked || o.cd) return;

    const fromCloak = o.cloak > 0;
    o.cloak = 0;
    o.cd = Math.round((R.cooldown * 100) / (o.ultFire > 0 ? R.ultFireRateMult : 1));

    const elements = [];
    if (o.ammo.fire > 0) {
      elements.push("fire");
      if (o.debuffs.burn.stacks > 0) {
        o.debuffs.burn.stacks--;
        if (o.debuffs.burn.stacks === 0) o.debuffs.burn.timer = 0;
      }
    }
    if (o.ammo.ice > 0) {
      elements.push("ice");
      if (o.debuffs.frost.stacks > 0) {
        o.debuffs.frost.stacks--;
        if (o.debuffs.frost.stacks === 0) o.debuffs.frost.timer = 0;
      }
    }
    if (o.ammo.lightning > 0) {
      elements.push("lightning");
      if (o.debuffs.shock.stacks > 0) {
        o.debuffs.shock.stacks--;
        if (o.debuffs.shock.stacks === 0) o.debuffs.shock.timer = 0;
      }
    }

    const dmgScale = getDmgScale();
    const rawBase = R.damage * (o.power ? R.powerDmg : 1);
    // Escalation scales elemental bonus damage by 1.5x every 10s!
    // Freeze the elemental mix and escalation at launch, not on impact.
    function baseFor(mastery) {
      let mult=1;
      if(mastery!=="lava" && elements.includes("fire")) mult*=mod.fireMult;
      if(mastery!=="ice" && elements.includes("ice")) mult*=R.iceMult;
      if(mastery!=="storm" && elements.includes("lightning")) mult*=R.lightningMult;
      return rawBase + rawBase*(Math.min(2.25,mult)-1)*dmgScale;
    }
    const baseDmg = baseFor(null);

    const hasElem = elements.length > 0;
    const speed =
      R.bulletSpeed *
      (o.vamp ? 1.15 : 1) *
      (hasElem ? R.elemSpeedMult : 1) *
      (o.ultFire > 0 ? R.ultFireSpeedMult : 1);
    const radius = R.bulletRadius * (hasElem ? R.elemRadiusMult : 1);
    const maxBounces = 1 + (o.prism ? 1 : 0) + (o.ricochet ? 2 : 0);
    const rates = p.map((q) => {
      const base = chance(distance(q, o));
      return hasElem ? Math.min(1, base + (1 - base) * R.elemAccBoost) : base;
    });
    let isFireBomb = false;
    if (o.ultFire > 0) {
      o.ultFireShots = (o.ultFireShots || 0) + 1;
      if (o.ultFireShots % 3 === 0) isFireBomb = true;
    }
    const bombMult = isFireBomb ? R.fireBombMult : 1;
    const angles = o.prism ? [o.angle - 0.22, o.angle, o.angle + 0.22] : [o.angle];

    angles.forEach((angle, idx) => {
      o.shots++;
      const spreadScale = o.prism && idx !== 1 ? R.prismSideDmg : 1;
      balls.push({
        id: ++seq,
        x: o.x,
        y: o.y,
        ox: o.x,
        oy: o.y,
        vx: speed * Math.cos(angle),
        vy: speed * Math.sin(angle),
        speed,
        radius: isFireBomb ? radius * 1.35 : radius,
        owner: i,
        damage: baseDmg * spreadScale * bombMult,
        byMastery: {
          lava: baseFor("lava") * spreadScale,
          ice: baseFor("ice") * spreadScale * bombMult,
          storm: baseFor("storm") * spreadScale * bombMult,
        },
        left: R.range + (o.ricochet ? 180 : 0),
        bounces: 0,
        maxBounces,
        fromCloak,
        fromUltFire: o.ultFire > 0,
        isFireBomb,
        ricochetBuff: o.ricochet > 0,
        vampBuff: o.vamp > 0,
        elements: [...elements],
        accuracy: roll(),
        rates,
      });
    });
  }

  function triggerChainLightning(startTarget, startIdx, ownerIdx, initialDmg) {
    // Resolve targets by distance from the first hit, checking reach at each hop.
    const targets = [];
    for (let k = 0; k < p.length; k++) {
      if (k === startIdx || k === ownerIdx || p[k].hp <= 0 || p[k].mastery === "storm") continue;
      targets.push({ idx: k, tank: p[k], d: distance(startTarget, p[k]) });
    }
    targets.sort((a, b) => a.d - b.d || a.tank.id - b.tank.id);

    let curr = startTarget;
    let dmg = initialDmg * mod.chainDecay;
    for (let jump = 1; jump <= targets.length; jump++) {
      if (dmg < 0.5) break;
      const nxt = targets[jump - 1].tank;
      if (distance(curr, nxt) > mod.chainRange) break;
      dealDamage(nxt, dmg);
      applyDebuff(nxt, "shock", 1);
      pendingEvents.push({
        type: "lightning",
        x1: curr.x,
        y1: curr.y,
        x2: nxt.x,
        y2: nxt.y,
        jump,
      });
      curr = nxt;
      dmg *= mod.chainDecay;
    }
  }

  function fly(b) {
    const sub = b.speed > 500 ? 3 : 2;
    const stepLen = b.speed / (100 * sub);
    const bRad = b.radius || R.bulletRadius;
    for (let j = 0; j < sub; j++) {
      const length = Math.min(stepLen, b.left);
      if (length <= 0) return false;
      let x = b.x + (b.vx * length) / b.speed,
        y = b.y + (b.vy * length) / b.speed;
      const h = contact(x, y, 4),
        bx = x < 4 || x > 956,
        by = y < 4 || y > 536;
      if (h || bx || by) {
        if (b.bounces >= b.maxBounces) return false;
        b.bounces++;
        b.left -= b.ricochetBuff ? R.bounceLoss * 0.55 : R.bounceLoss;
        if (b.left <= 0) return false;
        if (h) {
          const nx = h.dx / (h.d || 1),
            ny = h.dy / (h.d || 1),
            k = 2 * (nx * b.vx + ny * b.vy);
          b.vx -= nx * k;
          b.vy -= ny * k;
        }
        if (bx) b.vx = -b.vx;
        if (by) b.vy = -b.vy;
        x = b.x + (b.vx * length) / b.speed;
        y = b.y + (b.vy * length) / b.speed;
        if (contact(x, y, 4) || x < 4 || x > 956 || y < 4 || y > 536) {
          x = b.x;
          y = b.y;
        }
      }
      b.x = x;
      b.y = y;
      b.left -= length;

      let idx = -1,
        best = R.radius + bRad;
      for (let i = 0; i < p.length; i++) {
        if (i !== b.owner && active[i] && p[i].hp > 0) {
          const d = distance(p[i], b);
          if (d < best || (d === best && (idx < 0 || ((p[i].id + time) % p.length) < ((p[idx].id + time) % p.length)))) {
            idx = i;
            best = d;
          }
        }
      }

      if (idx >= 0) {
        const target = p[idx];
        const shooter = p[b.owner];
        const inAngle = Math.atan2(-b.vy, -b.vx);
        const angleDiff = Math.abs(
          Math.atan2(Math.sin(inAngle - target.angle), Math.cos(inAngle - target.angle)),
        );
        const shotDist = Math.hypot(target.x - b.ox, target.y - b.oy);
        // Balanced stealth backstab: close-range rear strike guarantees 100% hit + 1.85x dmg
        const isBackstab =
          b.fromCloak && shotDist <= R.backstabRange && angleDiff > Math.PI * 0.55;

        if (!isBackstab && b.accuracy >= b.rates[idx]) {
          shooter.misses++;
          return false;
        }

        let finalDmg = b.byMastery?.[target.mastery] ?? b.damage;
        if (b.ricochetBuff && b.bounces > 0) {
          finalDmg *= 1 + Math.min(0.54, b.bounces * R.ricochetBonus);
        }
        if (isBackstab) {
          finalDmg *= R.backstabMult;
          pendingEvents.push({
            type: "backstab",
            x: target.x,
            y: target.y,
            dmg: Math.round(finalDmg),
          });
        }

        const dealt = dealDamage(target, finalDmg);
        shooter.hits++;
        if (!isBackstab && dealt > 0) {
          pendingEvents.push({
            type: "dmg",
            x: target.x,
            y: target.y,
            dmg: Math.round(dealt),
            elem: b.elements[0] || null,
            bomb: Boolean(b.isFireBomb),
          });
        }

        if (b.vampBuff && dealt > 0 && shooter.hp > 0) {
          const healed = Math.min(R.hp - shooter.hp, dealt * R.vampRatio);
          if (healed > 0) shooter.hp += healed;
        }

        if (b.elements.length) {
          pendingEvents.push({
            type: "elemHit",
            x: target.x,
            y: target.y,
            elements: [...b.elements],
          });
        }
        if (b.elements.includes("fire")) {
          applyDebuff(target, "burn", 1);
        }
        if (b.isFireBomb) {
          spawnTempZone(target.x, target.y, R.firePoolRadius, R.firePoolRadius * 0.9, "lava", R.firePoolDuration, shooter.id);
          pendingEvents.push({ type: "fireBomb", x: target.x, y: target.y, r: R.fireBombRadius });
          for (let k = 0; k < p.length; k++) {
            if (k === b.owner || k === idx || p[k].hp <= 0 || p[k].mastery === "lava") continue;
            if (distance(target, p[k]) <= R.fireBombRadius + R.radius) {
              const splashDealt = dealDamage(p[k], finalDmg);
              applyDebuff(p[k], "burn", 1);
              if (splashDealt > 0) {
                pendingEvents.push({ type: "dmg", x: p[k].x, y: p[k].y, dmg: Math.round(splashDealt), elem: "fire", bomb: true });
              }
            }
          }
        }
        if (b.elements.includes("ice")) {
          applyDebuff(target, "frost", 1);
          applyDebuff(target, "slow", 1);
          if (!immune(target,"freeze") && !target.iceArmorHp && roll() < mod.freezeChance) {
            applyDebuff(target, "freeze", 1);
            pendingEvents.push({ type: "freeze", x: target.x, y: target.y });
          }
        }
        if (b.elements.includes("lightning")) {
          applyDebuff(target, "shock", 1);
          if (roll() < 0.55) applyDebuff(target, "paralyze", 1);
          triggerChainLightning(target, idx, b.owner, finalDmg);
        }
        return false;
      }

      if (b.left <= 0) return false;
    }
    return true;
  }

  let active = [],
    lastDamage = 0;
  const over = () => living().length <= 1 || time - lastDamage >= 6000;

  function step(raw, record) {
    if (over()) return true;
    const a = p.map((_, i) => action(raw[i])),
      old = p.map(snap);

    if (time <= 50) {
      const mList = ["lava", "ice", "storm"];
      p.forEach((o, i) => {
        if (!o.mastery) {
          o.mastery = a[i]?.mastery || mList[(map.seed + o.id) % 3];
          updateStatus(o);
        }
      });
    }

    p.forEach((o, i) => {
      if (o.hp <= 0) return;
      if (a[i].ult && canCast(o)) {
        o.ultCd = R.ultCooldown[o.mastery] * 100;
        let need = R.ultCost;
        const order =
          o.mastery === "lava"
            ? ["burn", "frost", "shock"]
            : o.mastery === "ice"
              ? ["frost", "burn", "shock"]
              : ["shock", "burn", "frost"];
        for (const dk of order) {
          if (need <= 0) break;
          const take = Math.min(need, o.debuffs[dk].stacks);
          o.debuffs[dk].stacks -= take;
          if (o.debuffs[dk].stacks === 0) o.debuffs[dk].timer = 0;
          need -= take;
        }
        if (o.mastery === "lava") {
          o.ultFire = R.ultFireDuration * 100;
          o.ultFireShots = 0;
          o.ammo.fire = Math.max(o.ammo.fire, R.ultFireDuration * 100);
        } else if (o.mastery === "ice") {
          o.iceArmorHp = o.iceArmorMax = Math.min(o.hp, R.iceArmorCap);
          o.iceArmorTicks = 0;
          updateStatus(o);
        } else {
          o.ultStorm = R.stormBallDuration * 100;
          spawnStorm(i);
        }
        pendingEvents.push({ type: "ult", x: o.x, y: o.y, mastery: o.mastery, id: o.id });
      }
      shoot(o, i, a[i]);
    });

    for (let j = 0; j < 10; j++) {
      active = p.map((o) => o.hp > 0);
      if (time % 4 === 0) zones = map.zones.map((z,i) => geometry.expandZone(z, profiles[i], (time+1)/100));
      const before = p.reduce((sum, o) => sum + o.hp, 0);
      const n = p.map((o, i) => (active[i] ? move(o, a[i]) : { x: o.x, y: o.y }));

      // Smooth elastic tank-to-tank separation + wall re-projection (never deadlocks!)
      for (let pass = 0; pass < 3; pass++) {
        let collided = false;
        for (let u = 0; u < p.length; u++) {
          if (!active[u]) continue;
          for (let v = u + 1; v < p.length; v++) {
            if (!active[v]) continue;
            let dx = n[v].x - n[u].x,
              dy = n[v].y - n[u].y;
            const d = Math.hypot(dx, dy);
            if (d >= R.tankSep) continue;
            collided = true;
            if (d < 0.01) {
              const ang = (u + 1) * 1.3 + v * 2.1;
              dx = Math.cos(ang);
              dy = Math.sin(ang);
            } else {
              dx /= d;
              dy /= d;
            }
            const push = (R.tankSep + 0.2 - d) * 0.52;
            const rvx = n[u].x - p[u].x - (n[v].x - p[v].x);
            const rvy = n[u].y - p[u].y - (n[v].y - p[v].y);
            const cross = dx * rvy - dy * rvx;
            const side = cross >= 0 ? 1 : -1;
            const tx = -dy * side,
              ty = dx * side;
            const slip = Math.max(0.55, push * 0.9);
            n[u] = resolveWalls(n[u].x - dx * push + tx * slip, n[u].y - dy * push + ty * slip);
            n[v] = resolveWalls(n[v].x + dx * push - tx * slip, n[v].y + dy * push - ty * slip);
          }
        }
        if (!collided) break;
      }

      p.forEach((o, i) => {
        if (!active[i]) return;
        const mx = n[i].x - o.x,
          my = n[i].y - o.y;
        if (Math.hypot(mx, my) > 0.05) o.heading = Math.atan2(my, mx);
        o.x = n[i].x;
        o.y = n[i].y;
      });

      for (const o of p) {
        if (o.hp <= 0) continue;
        o.lock = Math.max(0, o.lock - 1);
        updateStatus(o);

        for (const [zName, dKey] of [
          ["lava", "burn"],
          ["ice", "frost"],
          ["storm", "shock"],
        ]) {
          if (o.zones.includes(zName)) {
            if (o.zoneTick[zName] === 0) o.zoneTick[zName] = 20;
            o.zoneTick[zName] -= o.mastery === zName ? 2 : 1;
            if (o.zoneTick[zName] <= 0) {
              applyDebuff(o, dKey, 1, true);
              o.zoneTick[zName] = 100;
            }
          } else {
            o.zoneTick[zName] = 0;
          }
        }
      }

      balls = balls.filter(fly);
      if (iceShards.length) advanceShards();

      const dmgScale = getDmgScale();

      tempZones = tempZones.filter((tz) => {
        tz.ttl--;
        return tz.ttl > 0;
      });

      // Update Storm Ult wandering ball lightnings (3x tank range lowest-HP lock-on, 2x lightning dmg)
      let pulses;
      for (const bl of ballLightnings) {
        bl.ttl--;
        // Group by caster and cast age so simultaneous storms never cross-link.
        if ((bl.maxTtl - bl.ttl) % (R.stormLinkInterval * 100) === 0) {
          pulses ??= new Map();
          if (!pulses.has(bl.owner)) pulses.set(bl.owner, []);
          pulses.get(bl.owner).push(bl);
        }
        if (!bl.ttl) continue;
        if (bl.zapCd > 0) bl.zapCd--;
        let lockedTarget = null;
        let lowestHp = Infinity;
        for (let k = 0; k < p.length; k++) {
          if (k === bl.owner || p[k].hp <= 0 || p[k].mastery === "storm") continue;
          const d = distance(bl, p[k]);
          if (d <= R.stormBallLockRange && (p[k].hp < lowestHp || (p[k].hp === lowestHp && p[k].id < (lockedTarget?.id ?? 99)))) {
            lowestHp = p[k].hp;
            lockedTarget = p[k];
          }
        }
        if (lockedTarget) {
          const ang = Math.atan2(lockedTarget.y - bl.y, lockedTarget.x - bl.x);
          bl.vx = Math.cos(ang) * R.stormBallSpeed * 1.15;
          bl.vy = Math.sin(ang) * R.stormBallSpeed * 1.15;
          if (bl.zapCd <= 0) {
            bl.zapCd = Math.round(R.stormBallZapCd * 100);
            dealDamage(lockedTarget, stormDamage);
            applyDebuff(lockedTarget, "shock", 1);
            if (roll() < 0.35) applyDebuff(lockedTarget, "paralyze", 1);
            pendingEvents.push({
              type: "lightning",
              x1: bl.x,
              y1: bl.y,
              x2: lockedTarget.x,
              y2: lockedTarget.y,
              jump: 1,
            });
          }
        } else {
          const turn = time % 55 === 0 ? (stormRng[p[bl.owner].id]() - .5) * 1.4 : 0;
          const angle = Math.atan2(bl.vy, bl.vx) + turn;
          bl.vx = Math.cos(angle) * R.stormBallSpeed;
          bl.vy = Math.sin(angle) * R.stormBallSpeed;
        }
        bl.x += bl.vx / 100;
        bl.y += bl.vy / 100;
        if (bl.x < 24) { bl.x = 24; bl.vx = Math.abs(bl.vx); }
        else if (bl.x > 936) { bl.x = 936; bl.vx = -Math.abs(bl.vx); }
        if (bl.y < 24) { bl.y = 24; bl.vy = Math.abs(bl.vy); }
        else if (bl.y > 516) { bl.y = 516; bl.vy = -Math.abs(bl.vy); }
      }
      if (pulses) {
        for (const orbs of pulses.values()) linkStorm(orbs);
      }
      if (ballLightnings.some(bl => !bl.ttl)) ballLightnings = ballLightnings.filter(bl => bl.ttl > 0);

      for (const o of p) {
        if (o.hp > 0) {
          // Escalation scales all terrain/debuff DoT by 1.5x every 10s!
          const burnDps = o.mastery === "lava" ? 0 : o.debuffs.burn.stacks * mod.burnDps;
          const frostDps = o.mastery === "ice" ? 0 : o.debuffs.frost.stacks * mod.frostDps;
          const shockDps = o.mastery === "storm" ? 0 : o.debuffs.shock.stacks * mod.shockDps;
          const dot = ((burnDps + frostDps + shockDps) * dmgScale) / 100;
          if (dot > 0) dealDamage(o, dot);

          const panicNow = o.hp > 0 && fearCheck(o);
          for (const dKey of Object.keys(o.debuffs)) {
            const d = o.debuffs[dKey];
            if (d.timer > 0) {
              d.timer--;
              if (d.timer === 0) d.stacks = 0;
            }
          }

          for (const aKey of ["fire", "ice", "lightning"]) {
            if (o.ammo[aKey] > 0) {
              o.ammo[aKey]--;
              if (o.ammo[aKey] === 0) {
                o.ammoCd[aKey] = R.ammoCooldown * 100;
              }
            } else if (o.ammoCd[aKey] > 0) {
              o.ammoCd[aKey]--;
              if (o.ammoCd[aKey] === 0) checkAmmoUpgrade(o);
            }
          }

          if (!o.debuffs.burn.stacks) o.burnClock = 0;
          if (panicNow) {
            applyDebuff(o,"panic");
            o.fleeTicks=0;
            pendingEvents.push({type:"panic",id:o.id,x:o.x,y:o.y});
          }
          if (o.iceArmorHp > 0 && ++o.iceArmorTicks === R.iceArmorRegenInterval * 100) {
            o.iceArmorTicks = 0;
            o.iceArmorHp = Math.min(o.iceArmorMax, o.iceArmorHp + o.iceArmorMax * R.iceArmorRegen);
          }
          if (o.ultCd > 0) o.ultCd--;
          if (o.ultFire > 0) o.ultFire--;
          if (o.ultStorm > 0) o.ultStorm--;
          o.cd = Math.max(0, o.cd - (o.power ? R.powerRate : 1));
          for (const k of ALL_BUFFS) {
            if (o[k] > 0) {
              o[k]--;
              if (k === "shield" && o[k] === 0) o.shieldHp = 0;
            }
          }
          updateStatus(o);
        }
      }

      time++;
      pickups();
      balls = balls.filter((b) => b.left > 0 && b.bounces <= b.maxBounces);
      if (p.reduce((sum, o) => sum + o.hp, 0) < before) lastDamage = time;
      const done = over();
      p.forEach((o, i) => {
        o.vx = ((o.x - old[i].x) * 100) / (j + 1);
        o.vy = ((o.y - old[i].y) * 100) / (j + 1);
      });
      if (record && (j % 2 || done)) {
        const activeZones = zones.concat(tempZones);
        record(p.map(snap), balls, items, time, pendingEvents, activeZones, escalation, getDmgScale(), [], ballLightnings);
        pendingEvents = [];
      }
      if (done) return true;
    }
    return false;
  }

  return {
    map,
    p,
    step,
    view,
    get winner() {
      const left = living();
      return left.length === 1 ? left[0].id : null;
    },
    get balls() {
      return balls;
    },
    get items() {
      return items;
    },
    get zones() {
      return zones;
    },
    get escalation() {
      return escalation;
    },
    get dmgScale() {
      return getDmgScale();
    },
    get time() {
      return time;
    },
    get events() {
      return pendingEvents;
    },
  };
}

if (typeof module !== "undefined") module.exports = { game, chance, action, RULES, ALL_BUFFS };
