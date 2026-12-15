const A = require("node:assert/strict"),
  { arena, dist } = require("./arena"),
  { game } = require("./engine");
for (let mask = 3; mask < 16; mask++) {
  const seats = [0, 1, 2, 3].filter((k) => (mask >> k) & 1);
  if (seats.length < 2) continue;
  for (let seed = 0; seed < 20; seed++) {
    const map = arena(seed, seats),
      g = game(map);
    A.equal(g.p.length, seats.length);
    for (const [i, id] of seats.entries()) {
      const { me, foes, foe } = g.view(i);
      A.equal(me.id, id);
      A.equal(foes.length, seats.length - 1);
      A.deepEqual(foe, foes[0]);
      A.equal(me.x < 480, id === 0 || id === 3);
      A.equal(me.y < 270, id === 0 || id === 2);
      A(!me.zone);
      A(map.segs.every((l) => dist(me.x, me.y, l).d > 20));
      A(map.items.every((q) => Math.hypot(me.x - q.x, me.y - q.y) > 68));
    }
  }
}
const setup = (start, items = []) =>
  game({ seed: 123, start, items, paths: [], walls: [], segs: [], zones: [] });
let g = setup([
  [80, 200],
  [700, 200],
  [180, 200],
  [400, 200],
]);
g.p[2].cloak = 120;
A.deepEqual(
  g.view(0).foes.map((x) => x.id),
  [3, 1],
);
g.view(0).foes[0].hp = 500;
A.equal(g.p[3].hp, 100);
g.p[2].hp = 20;
A.equal(g.step([{ fire: true }]), false);
A.equal(g.step([]), false);
A.equal(g.p[2].hp, 0);
for (let i = 0; i < 10; i++) g.step([{}, {}, { fire: true, dx: 1 }]);
A.equal(g.p[2].shots, 0);
A.equal(g.p[2].x, 180);
g.p[0].hp = 0;
g.p[1].hp = 0;
A(g.step([]));
g = setup(
  [
    [70, 90],
    [890, 450],
    [496, 270],
    [464, 270],
  ],
  [{ x: 480, y: 270, type: "shield" }],
);
A.equal(g.items.length, 1);
g.step([{}, {}, { dx: 1 }]);
A(g.p[3].shield > 0);
A(g.view(3).me.spans.shield < 3.1);
g = setup([
  [300, 300],
  [335, 300],
  [370, 300],
  [405, 300],
]);
for (let j = 0; j < 20; j++) g.step([{ dx: 1 }, { dx: 1 }, { dx: 1 }, { dx: -1 }]);
for (let i = 1; i < 4; i++) A(g.p[i].x - g.p[i - 1].x >= 32);
g = setup([
  [100, 100],
  [200, 100],
  [300, 100],
  [400, 100],
]);
g.p.forEach((o) => (o.hp = 0.25));
g.map.zones = [{ type: "lava", x: 0, y: 0, w: 900, h: 500 }];
A(g.step([]));
A(g.p.every((o) => !o.hp));
console.log(
  "All seat combinations, cloak, nearest opponent, collision chains, knockout, shared pickup and simultaneous draw OK",
);
