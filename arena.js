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
    t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v)));
  const dx = x - a[0] - t * u,
    dy = y - a[1] - t * v;
  return { dx, dy, d: Math.sqrt(dx * dx + dy * dy) };
}
function arena(seed, seats = [0, 1]) {
  const corners = [
    [56, 56],
    [904, 484],
    [904, 56],
    [56, 484],
  ];
  if (
    seats.length < 2 ||
    seats.length > 4 ||
    new Set(seats).size !== seats.length ||
    seats.some((k) => !Number.isInteger(k) || !corners[k])
  )
    throw Error("Invalid seats");
  const rng = randomStream(seed ^ 0x9ea55621),
    pick = (n) => Math.floor(rng() * n),
    paths = [],
    segs = [],
    walls = [],
    zones = [],
    items = [],
    start = seats.map((id) => corners[id]);
  // Three sparse rings. Slide each bar independently; corners are optional.
  function bar(ring, x, y, dx, dy, size) {
    const a = [x, y],
      b = [x + dx * size, y + dy * size];
    segs.push({ a, b, ring });
    paths.push({ ring, kind: "line", points: [a, b], width: 8 });
    walls.push({ x: x - 4, y: y - 4, w: 8 + dx * size, h: 8 + dy * size });
  }
  for (let r = 0; r < 3; r++) {
    const x = 100 + 90 * r,
      y = 54 + 60 * r,
      w = 960 - 2 * x,
      h = 540 - 2 * y;
    const share = () => 0.23 + 0.04 * rng();
    for (const Y of [y, 540 - y]) {
      const n = r === 0 ? 2 : 1,
        span = w / n;
      for (let j = 0; j < n; j++) {
        const size = Math.round(span * share()),
          pad = 40;
        const offset = pad + pick(span - size - 2 * pad + 1);
        bar(r, x + j * span + offset, Y, 1, 0, size);
      }
    }
    for (const X of [x, 960 - x]) {
      const size = Math.round(h * share());
      const offset = pick(h / 2 - 32 - size + 1);
      bar(r, X, pick(2) ? y + offset : 540 - y - size - offset, 0, 1, size);
    }
  }
  for (let i = 0; i < 6; i++) {
    let choices = [];
    for (let x = 110; x <= 760; x += 20)
      for (let y = 20; y <= 440; y += 20) {
        if (zones.some((z) => Math.abs(x - z.x) < 110 && Math.abs(y - z.y) < 90)) continue;
        if (segs.every((l) => dist(x + 48, y + 36, l).d > 17)) choices.push([x, y]);
      }
    const [x, y] = choices[pick(choices.length)];
    zones.push({ x, y, w: 96, h: 72, type: ["storm", "ice", "lava"][i % 3] });
  }
  const map = { seats: [...seats], paths, segs, walls, zones, start, items, seed: seed >>> 0 };
  const kinds = ["shield", "power", "prism", "cloak"];
  kinds.splice(pick(4), 1);
  for (let type of kinds)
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
      (z) => x < z.x - 17 || x > z.x + z.w + 17 || y < z.y - 17 || y > z.y + z.h + 17,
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
if (typeof module !== "undefined") module.exports = { arena, dist, spawn, randomStream };
