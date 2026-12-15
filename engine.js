"use strict";
const geometry =
  typeof module === "undefined"
    ? { dist, spawn, randomStream }
    : require("./arena");
const RULES = Object.freeze({
  speed: 150,
  radius: 16,
  hp: 100,
  damage: 20,
  cooldown: 0.6,
  bulletSpeed: 400,
  bulletRadius: 4,
  range: 480,
  bounceLoss: 160,
  ice: 0.3,
  lava: 25,
  stormTail: 1,
  buffMin: 3,
  buffMax: 10,
  buffNear: 32,
  buffFar: 820,
});
function duration(d) {
  const { buffMin, buffMax, buffNear, buffFar } = RULES;
  const t = Math.max(0, Math.min(1, (d - buffNear) / (buffFar - buffNear)));
  return Math.round(100 * (buffMin + (buffMax - buffMin) * t));
}
function chance(d) {
  return 0.05 + 0.95 * Math.min(1, Math.max(0, (d - 32) / 32)) ** 3;
}
function action(a) {
  const num = (x) =>
    Number.isFinite(x) ? Math.max(-1e6, Math.min(1e6, x)) : 0;
  const dx = num(a?.dx),
    dy = num(a?.dy),
    k = Math.max(1, Math.hypot(dx, dy));
  return {
    dx: dx / k,
    dy: dy / k,
    angle: num(a?.angle),
    fire: a?.fire === true || a?.fire === 1,
  };
}
function game(map) {
  const R = RULES,
    roll = geometry.randomStream(map.seed ^ 936313),
    loot = geometry.randomStream(map.seed ^ 911);
  const p = map.start.map(([x, y], i) => ({
    x,
    y,
    vx: 0,
    vy: 0,
    hp: R.hp,
    angle: i * Math.PI,
    cd: 0,
    lock: 0,
    locked: false,
    shots: 0,
    hits: 0,
    misses: 0,
    shield: 0,
    power: 0,
    prism: 0,
    cloak: 0,
    spans: {},
    picks: 0,
  }));
  let balls = [],
    time = 0,
    seq = 0,
    items = structuredClone(map.items);
  const zone = (o) =>
    map.zones.find(
      (z) => o.x >= z.x && o.x <= z.x + z.w && o.y >= z.y && o.y <= z.y + z.h,
    )?.type;
  const status = (o) => {
    o.zone = zone(o);
    if (o.zone === "storm") o.lock = 100;
    o.locked = o.lock > 0;
  };
  p.forEach(status);
  const snap = (o) => ({
    ...o,
    cd: o.cd / (o.power ? 200 : 100),
    lock: o.lock / 100,
    shield: o.shield / 100,
    power: o.power / 100,
    prism: o.prism / 100,
    cloak: o.cloak / 100,
    spans: { ...o.spans },
  });
  function view(i) {
    return structuredClone({
      W: 960,
      H: 540,
      t: time / 100,
      me: snap(p[i]),
      foe: p[1 - i].cloak ? null : snap(p[1 - i]),
      rules: R,
      paths: map.paths,
      walls: map.walls,
      zones: map.zones,
      items,
      balls: balls.map(
        ({ id, x, y, vx, vy, bounces, owner, left, damage, until }) => ({
          id,
          x,
          y,
          vx,
          vy,
          bounces,
          mine: owner === i,
          left,
          damage,
          free: Math.max(0, (until - time) / 100),
        }),
      ),
    });
  }
  function contact(x, y, r) {
    let best = null,
      d = r + 4;
    for (let l of map.segs) {
      let a = geometry.dist(x, y, l);
      if (a.d < d) {
        best = a;
        d = a.d;
      }
    }
    return best;
  }
  function move(o, a) {
    const k = (R.speed / 100) * (o.zone === "ice" ? R.ice : 1);
    let x = o.x + a.dx * k,
      y = o.y + a.dy * k;
    if (x < 16 || x > 944) x = o.x;
    if (y < 16 || y > 524) y = o.y;
    const h = contact(x, y, 16);
    if (h) {
      const u = h.dx / h.d,
        v = h.dy / h.d,
        z = (x - o.x) * u + (y - o.y) * v;
      x -= u * z;
      y -= v * z;
      if (contact(x, y, 16) || x < 16 || y < 16 || x > 944 || y > 524)
        return { x: o.x, y: o.y };
    }
    return { x, y };
  }
  // A pickup cannot go to the first player merely because of array ordering.
  function pickups() {
    if (time > 0 && time % 500 === 0) {
      for (let j = 0; j < 2; j++) {
        const type = ["shield", "power", "prism", "cloak"][
          Math.floor(loot() * 4)
        ];
        let item = geometry.spawn(map, items, p, loot, type);
        // With no match clock, a stalled game can eventually exhaust all free spots.
        while (!item && items.length) {
          items.shift();
          item = geometry.spawn(map, items, p, loot, type);
        }
        if (item) items.push(item);
      }
    }
    items = items.filter(({ x, y, type }) => {
      const a = p.map((o) => Math.hypot(o.x - x, o.y - y));
      if (Math.min(...a) > 29 || a[0] === a[1]) return true;
      const o = p[+(a[1] < a[0])];
      o[type] = duration(Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y));
      o.spans[type] = o[type] / 100;
      o.picks++;

      return false;
    });
  }
  pickups();
  function shoot(o, i, a) {
    o.angle = a.angle;
    if (!a.fire || o.locked || o.cd) return;
    o.cloak = 0;
    o.cd = Math.round(R.cooldown * 100);
    const foe = p[1 - i],
      rate = chance(Math.hypot(foe.x - o.x, foe.y - o.y));
    for (let angle of o.prism
      ? [o.angle - 0.24, o.angle, o.angle + 0.24]
      : [o.angle]) {
      o.shots++;
      balls.push({
        id: ++seq,
        x: o.x,
        y: o.y,
        vx: R.bulletSpeed * Math.cos(angle),
        vy: R.bulletSpeed * Math.sin(angle),
        owner: i,
        damage: R.damage * (o.power ? 2 : 1),
        left: R.range,
        bounces: 0,
        until: o.prism ? time + o.prism : 0,
        accurate: roll() < rate,
      });
    }
  }
  function fly(b) {
    const target = p[1 - b.owner];
    for (let j = 0; j < 2; j++) {
      const length = b.until > time ? 2 : Math.min(2, b.left);
      let x = b.x + (b.vx * length) / 400,
        y = b.y + (b.vy * length) / 400;
      const h = contact(x, y, 4),
        bx = x < 4 || x > 956,
        by = y < 4 || y > 536;
      if (h || bx || by) {
        if (b.until <= time && b.bounces >= 1) return false;
        b.bounces++;
        b.left -= R.bounceLoss;
        if (b.until <= time && b.left <= 0) return false;
        if (h) {
          const nx = h.dx / h.d,
            ny = h.dy / h.d,
            k = 2 * (nx * b.vx + ny * b.vy);
          b.vx -= nx * k;
          b.vy -= ny * k;
        }
        if (bx) b.vx = -b.vx;
        if (by) b.vy = -b.vy;
        x = b.x + (b.vx * length) / 400;
        y = b.y + (b.vy * length) / 400;
        if (contact(x, y, 4) || x < 4 || x > 956 || y < 4 || y > 536) {
          x = b.x;
          y = b.y;
        }
      }
      b.x = x;
      b.y = y;
      b.left -= length;
      if (Math.hypot(target.x - x, target.y - y) <= 20) {
        if (!b.accurate) p[b.owner].misses++;
        else if (!target.shield) {
          target.hp -= b.damage;
          p[b.owner].hits++;
        }
        return false;
      }
      if (b.until <= time && b.left <= 0) return false;
    }
    return true;
  }
  function step(raw, record) {
    if (p.some((o) => o.hp === 0)) return true;
    const a = [action(raw[0]), action(raw[1])],
      old = p.map(snap);
    p.forEach((o, i) => shoot(o, i, a[i]));
    for (let j = 0; j < 10; j++) {
      const n = p.map((o, i) => move(o, a[i])),
        apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) >= 32;
      if (apart(...n)) p.forEach((o, i) => Object.assign(o, n[i]));
      else {
        let ok = n.map((a, i) => apart(a, p[1 - i]));
        if (ok[0] !== ok[1]) {
          let k = +ok[1];
          Object.assign(p[k], n[k]);
        }
      }
      for (const o of p) {
        o.lock = Math.max(0, o.lock - 1);
        status(o);
      }
      balls = balls.filter(fly);
      for (const o of p) {
        if (o.zone === "lava" && !o.shield) o.hp -= R.lava / 100;
        o.hp = Math.max(o.hp, 0);
        o.cd = Math.max(0, o.cd - (o.power ? 2 : 1));
        for (const k of ["shield", "power", "prism", "cloak"]) if (o[k]) o[k]--;
      }
      time++;
      pickups();
      balls = balls.filter(
        (b) => b.until > time || (b.left > 0 && b.bounces <= 1),
      );
      const done = p.some((o) => o.hp === 0);
      p.forEach((o, i) => {
        o.vx = ((o.x - old[i].x) * 100) / (j + 1);
        o.vy = ((o.y - old[i].y) * 100) / (j + 1);
      });
      if (record && (j % 2 || done)) record(p.map(snap), balls, items, time);
      if (done) return true;
    }
    return false;
  }
  return {
    map,
    p,
    step,
    view,
    get balls() {
      return balls;
    },
    get items() {
      return items;
    },
    get time() {
      return time;
    },
  };
}
if (typeof module !== "undefined")
  module.exports = { game, chance, action, RULES };
