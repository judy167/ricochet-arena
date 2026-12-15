"use strict";
const geometry = typeof module === "undefined" ? { dist, spawn, randomStream } : require("./arena");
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
  const num = (x) => (Number.isFinite(x) ? Math.max(-1e6, Math.min(1e6, x)) : 0);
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
    id: map.seats?.[i] ?? i,
    angle: Math.atan2(270 - y, 480 - x),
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
    map.zones.find((z) => o.x >= z.x && o.x <= z.x + z.w && o.y >= z.y && o.y <= z.y + z.h)?.type;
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
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const living = () => p.filter((o) => o.hp > 0);
  function view(i) {
    const foes = living()
      .filter((o) => o !== p[i] && !o.cloak)
      .sort((a, b) => distance(a, p[i]) - distance(b, p[i]) || a.id - b.id)
      .map(snap);
    return structuredClone({
      W: 960,
      H: 540,
      t: time / 100,
      me: snap(p[i]),
      foes,
      foe: foes[0] ?? null,
      rules: R,
      paths: map.paths,
      walls: map.walls,
      zones: map.zones,
      items,
      balls: balls.map(({ id, x, y, vx, vy, bounces, owner, left, damage, until }) => ({
        id,
        x,
        y,
        vx,
        vy,
        bounces,
        owner: p[owner].id,
        mine: owner === i,
        left,
        damage,
        free: Math.max(0, (until - time) / 100),
      })),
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
      if (contact(x, y, 16) || x < 16 || y < 16 || x > 944 || y > 524) return { x: o.x, y: o.y };
    }
    return { x, y };
  }
  // A pickup cannot go to the first player merely because of array ordering.
  function pickups() {
    if (time > 0 && time % 500 === 0) {
      for (let j = 0; j < 2; j++) {
        const type = ["shield", "power", "prism", "cloak"][Math.floor(loot() * 4)];
        let item = geometry.spawn(map, items, living(), loot, type);
        // With no match clock, a stalled game can eventually exhaust all free spots.
        while (!item && items.length) {
          items.shift();
          item = geometry.spawn(map, items, living(), loot, type);
        }
        if (item) items.push(item);
      }
    }
    items = items.filter(({ x, y, type }) => {
      const candidates = living()
        .map((o) => ({ o, d: distance(o, { x, y }) }))
        .sort((a, b) => a.d - b.d);
      if (candidates.length < 2 || candidates[0].d > 29 || candidates[0].d === candidates[1].d)
        return true;
      const o = candidates[0].o;
      o[type] = duration(Math.min(...candidates.slice(1).map((q) => distance(o, q.o))));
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
    const rates = p.map((q) => chance(distance(q, o)));
    for (let angle of o.prism ? [o.angle - 0.24, o.angle, o.angle + 0.24] : [o.angle]) {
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
        accuracy: roll(),
        rates,
      });
    }
  }
  function fly(b) {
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
      // Only the closest overlapping live opponent can absorb this round.
      let idx = -1,
        best = R.radius + R.bulletRadius;
      for (let i = 0; i < p.length; i++)
        if (i !== b.owner && active[i]) {
          const d = distance(p[i], b);
          if (d < best || (d === best && (idx < 0 || p[i].id < p[idx].id))) {
            idx = i;
            best = d;
          }
        }
      if (idx >= 0) {
        const target = p[idx];
        if (b.accuracy >= b.rates[idx]) p[b.owner].misses++;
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
  let active = [],
    lastDamage = 0;
  const over = () => living().length <= 1 || time - lastDamage >= 6000;
  function step(raw, record) {
    if (over()) return true;
    const a = p.map((_, i) => action(raw[i])),
      old = p.map(snap);
    p.forEach((o, i) => {
      if (o.hp > 0) shoot(o, i, a[i]);
    });
    for (let j = 0; j < 10; j++) {
      active = p.map((o) => o.hp > 0);
      const before = p.reduce((sum, o) => sum + o.hp, 0);
      const n = p.map((o, i) => (active[i] ? move(o, a[i]) : o));
      // Resolve conflicts as a batch. A blocked move may block a follower too.
      for (let pass = 0; pass < p.length; pass++) {
        const stop = new Set();
        for (let u = 0; u < p.length; u++)
          for (let v = u + 1; v < p.length; v++) {
            if (!active[u] || !active[v] || distance(n[u], n[v]) >= 32) continue;
            const left = distance(n[u], p[v]) < 32,
              right = distance(n[v], p[u]) < 32;
            if (left || !right) stop.add(u);
            if (right || !left) stop.add(v);
          }
        if (!stop.size) break;
        for (const i of stop) n[i] = p[i];
      }
      p.forEach((o, i) => Object.assign(o, n[i]));
      for (const o of p) {
        if (!o.hp) continue;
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
      balls = balls.filter((b) => b.until > time || (b.left > 0 && b.bounces <= 1));
      if (p.reduce((sum, o) => sum + o.hp, 0) < before) lastDamage = time;
      const done = over();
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
    get time() {
      return time;
    },
  };
}
if (typeof module !== "undefined") module.exports = { game, chance, action, RULES };
