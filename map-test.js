const A = require("node:assert/strict"),
  { arena, dist } = require("./arena");
let layouts = new Set(),
  lo = 1,
  hi = 0,
  overlap = false;
for (let i = 0; i < 200; i++) {
  const seats = [0, 1, 2, 3];
  const m = arena(i, seats);
  A.deepEqual(m, arena(i, seats));
  layouts.add(JSON.stringify(m.paths));
  A.equal(new Set(m.paths.map((l) => l.ring)).size, 3);
  let kept = 0,
    total = 0;
  for (let r = 0; r < 3; r++) {
    let x = 100 + 90 * r,
      y = 54 + 60 * r;
    total += 2 * (960 - 2 * x + 540 - 2 * y);
    const sides = m.segs.filter((l) => l.ring === r);
    A(sides.length >= 4);
    A(
      sides.every(
        ({ a, b }) =>
          Math.abs(a[1] - 270) >= 32 &&
          Math.abs(b[1] - 270) >= 32 &&
          (a[1] - 270) * (b[1] - 270) > 0,
      ),
    );
    for (let { a, b } of sides) {
      const horizontal = a[1] === b[1];
      A(horizontal ? [y, 540 - y].includes(a[1]) : a[0] === b[0] && [x, 960 - x].includes(a[0]));
      let len = Math.hypot(a[0] - b[0], a[1] - b[1]);
      A(len >= 35);
      kept += len;
      for (let z of m.zones) if (dist(z.x + 48, z.y + 36, { a, b }).d < 30) overlap = true;
    }
  }
  lo = Math.min(lo, kept / total);
  hi = Math.max(hi, kept / total);
  A(kept / total > 0.22 && kept / total < 0.28);
  for (let o of m.items) A(m.segs.every((l) => dist(o.x, o.y, l).d >= 24));
  A.equal(m.zones.length, 6);
  A.equal(m.items.length, 3);
  A.equal(new Set(m.items.map((u) => u.type)).size, 3);
  const open = (x, y) => m.segs.every((l) => dist(x, y, l).d >= 22);
  let seen = new Set([6 * 96 + 6]),
    q = [...seen];
  for (let j = 0; j < q.length; j++) {
    let p = q[j];
    for (let a of [p - 1, p + 1, p - 96, p + 96]) {
      let x = (a % 96) * 10,
        y = Math.floor(a / 96) * 10;
      if (x < 20 || x > 940 || y < 20 || y > 520 || seen.has(a)) continue;
      if (open(x, y)) {
        q.push(a);
        seen.add(a);
      }
    }
  }
  for (let { x, y } of [
    ...m.items,
    ...m.start.map(([x, y]) => ({ x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10 })),
    { x: 480, y: 270 },
  ])
    A(seen.has((y / 10) * 96 + x / 10));
}
A(overlap);
A.equal(layouts.size, 200);
console.log("200 unique layouts, connected spawns, center, items. Wall retention", lo, hi);
