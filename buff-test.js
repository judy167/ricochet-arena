const A = require("node:assert/strict"),
  { game } = require("./engine");
function start(type, opts = {}) {
  return game({
    seed: 3,
    start: [
      [100, 270],
      [300, 270],
    ],
    paths: [],
    walls: [],
    segs: [],
    zones: [],
    items: [{ type, x: 100, y: 270 }],
    ...opts,
  });
}
const shot = { fire: true, angle: 0 },
  back = { fire: true, angle: Math.PI };
function run(g, n, a = {}, b = {}) {
  while (n--) g.step([a, b]);
}
let g = start("power");
run(g, 1, shot);
A.equal(g.balls[0].damage, 40);
A.equal(g.view(0).me.power, 4.39);
run(g, 4, shot);
A.equal(g.p[0].shots, 2);
A.equal(g.p[1].hp, 60);
run(g, 40);
A.equal(g.p[0].power, 0);
run(g, 1, back);
A.equal(g.balls[0].damage, 20);
run(g, 40);
A.equal(g.items.length, 2);
g = start("shield", {
  zones: [{ type: "lava", x: 30, y: 40, w: 120, h: 300 }],
});
run(g, 44, {}, back);
A.equal(g.p[0].hp, 100);
run(g, 1, {}, back);
A.equal(g.p[0].hp, 99.75);
A.equal(g.p[0].shield, 0);
run(g, 6, {}, back);
A(g.p[0].hp < 80);
g = start("prism", {
  segs: [40, 155].map((x) => ({ a: [x, 0], b: [x, 540] })),
});
run(g, 1, shot);
A.equal(g.balls.length, 3);
run(g, 43);
A(g.balls.some((b) => b.bounces > 2));
A.equal(g.p[0].hp, 100);
run(g, 1);
A.equal(g.balls.length, 0);
g = start("prism", {
  start: [
    [100, 270],
    [850, 50],
  ],
});
run(g, 96);
run(g, 1, shot);
A.equal(g.balls.length, 3);
A.equal(g.balls[1].left, 440);
run(g, 11);
A.equal(g.balls.length, 0);
console.log(
  "power, double rate, shield, three paths, free bounces, expiry, respawn OK",
);
const { arena, dist } = require("./arena");
for (let seed = 0; seed < 20; seed++) {
  const m = arena(seed),
    world = game(m);
  A.equal(world.items.length, 3);
  for (let wave = 1; wave <= 9; wave++) {
    run(world, 49);
    A.equal(world.items.length, 3 + 2 * (wave - 1));
    run(world, 1);
    A.equal(world.items.length, 3 + 2 * wave);
    for (let o of world.items)
      A(m.segs.every((l) => dist(o.x, o.y, l).d >= 24));
  }
}
console.log("20 maps: 3 initial + 2 per 5s, no overlap");
