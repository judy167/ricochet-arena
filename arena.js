"use strict";
function randomStream(seed) {
  let a = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1) >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}
function dist(x, y, { a, b }) {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v)),
    );
  const dx = x - a[0] - t * u,
    dy = y - a[1] - t * v;
  return { dx, dy, d: Math.sqrt(dx * dx + dy * dy) };
}
function arena(seed) {
  const rng = randomStream(seed ^ 0x9ea55621),
    pick = (n) => Math.floor(rng() * n),
    paths = [],
    segs = [],
    walls = [],
    zones = [],
    items = [],
    start = [
      [70, 270],
      [890, 270],
    ];
  // Cut independent gates from each side. Keep corners anchored, not loose shards.
  function side(ring, x, y, dx, dy, length, gates) {
    const kept = gates ? Math.round(length * (0.43 + 0.12 * rng())) : length;
    const split = (total, n, min) => {
      if (!n) return [];
      const weights = Array.from({ length: n }, () => 0.15 + rng()),
        sum = weights.reduce((a, b) => a + b, 0);
      let left = total;
      return weights.map((v, i) => {
        const a =
          i === n - 1 ? left : min + Math.floor(((total - n * min) * v) / sum);
        left -= a;
        return a;
      });
    };
    const blocks = split(kept, gates + 1, 36),
      gaps = split(length - kept, gates, 78);
    let t = 0;
    blocks.forEach((size, j) => {
      const a = [x + t * dx, y + t * dy],
        b = [a[0] + dx * size, a[1] + dy * size];
      segs.push({ a, b, ring });
      paths.push({ ring, kind: "line", points: [a, b], width: 8 });
      walls.push({
        x: a[0] - 4,
        y: a[1] - 4,
        w: 8 + dx * size,
        h: 8 + dy * size,
      });
      t += size + (gaps[j] || 0);
    });
  }
  for (let r = 0; r < 4; r++) {
    const x = 100 + r * 90,
      y = 54 + r * 60,
      w = 960 - 2 * x,
      h = 540 - 2 * y;
    for (let Y of [y, 540 - y]) side(r, x, Y, 1, 0, w, r < 2 ? 2 : 1);
    for (let X of [x, 960 - x]) side(r, X, y, 0, 1, h, r === 3 ? 0 : 1);
  }
  for (let i = 0; i < 6; i++) {
    let choices = [];
    for (let x = 110; x <= 760; x += 20)
      for (let y = 20; y <= 440; y += 20) {
        if (
          zones.some((z) => Math.abs(x - z.x) < 110 && Math.abs(y - z.y) < 90)
        )
          continue;
        if (segs.every((l) => dist(x + 48, y + 36, l).d > 17))
          choices.push([x, y]);
      }
    const [x, y] = choices[pick(choices.length)];
    zones.push({ x, y, w: 96, h: 72, type: ["storm", "ice", "lava"][i % 3] });
  }
  const map = { paths, segs, walls, zones, start, items, seed: seed >>> 0 };
  for (let type of ["shield", "power", "prism"])
    items.push(
      spawn(
        map,
        items,
        start.map(([x, y]) => ({ x, y })),
        rng,
        type,
      ),
    );
  return map;
}
function spawn(map, items, tanks, rng, type) {
  const ok = (x, y) =>
    tanks.every((o) => Math.hypot(o.x - x, o.y - y) > 68) &&
    items.every((o) => Math.hypot(o.x - x, o.y - y) > 46) &&
    map.segs.every((l) => dist(x, y, l).d >= 26) &&
    map.zones.every(
      (z) =>
        x < z.x - 17 ||
        x > z.x + z.w + 17 ||
        y < z.y - 17 ||
        y > z.y + z.h + 17,
    );
  for (let j = 0; j < 300; j++) {
    let x = 100 + 10 * Math.floor(rng() * 77),
      y = 40 + 10 * Math.floor(rng() * 47);
    if (ok(x, y)) return { x, y, type };
  }
  for (let x = 40; x < 930; x += 10)
    for (let y = 40; y < 510; y += 10) if (ok(x, y)) return { x, y, type };
  return null;
}
if (typeof module !== "undefined")
  module.exports = { arena, dist, spawn, randomStream };
