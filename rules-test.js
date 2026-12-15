const A = require("node:assert/strict"),
  { game, chance } = require("./engine");
const idle = {},
  fire = { fire: true, angle: 0 },
  go = { dx: 1 },
  make = (opt = {}) =>
    game({
      seed: 1,
      start: [
        [100, 270],
        [800, 270],
      ],
      paths: [],
      walls: [],
      segs: [],
      zones: [],
      items: [],
      ...opt,
    });
function step(g, a = idle, b = idle, n = 1) {
  for (let i = 0; i < n; i++) g.step([a, b]);
  return g;
}
let g = make(),
  s = g.view(0);
s.me.hp = 999;
s.foe.hp = 0;
s.rules.speed = 900;
step(g, { ...go, dx: 500, hp: 999, damage: 666, speed: 900, fire: true });
A.equal(g.p[0].x, 115);
A.equal(g.p[0].hp, 100);
A.equal(g.p[1].hp, 100);
A.equal(g.balls[0].damage, 20);
A.equal(g.balls[0].left, 440);
step(g, idle, idle, 11);
A.equal(g.balls.length, 0);
const wall = (x) => ({ a: [x, 20], b: [x, 520] });
g = make({ segs: [wall(150), wall(40)] });
step(g, fire);
step(g);
A.equal(g.balls[0].bounces, 1);
A.equal(g.balls[0].left, 240);
step(g, idle, idle, 2);
A.equal(g.balls.length, 0);
A.equal(g.p[0].hp, 100);
A(chance(32) < 0.1 && chance(48) < 0.26 && chance(64) === 1);
const zone = (type) => [{ x: 10, y: 10, w: 400, h: 400, type }];
g = step(make({ zones: zone("ice") }), go);
A(Math.abs(g.p[0].x - 104.5) < 1e-6);
g = step(make({ zones: zone("lava") }), idle, idle, 10);
A.equal(g.p[0].hp, 75);
g = step(make({ zones: zone("storm") }), { ...go, ...fire });
A.equal(g.balls.length, 0);
A.equal(g.p[0].x, 115);
g.map.zones = [];
step(g, fire);
A.equal(g.balls.length, 0);
step(g, fire, idle, 10);
A(g.balls.length);
console.log(
  "isolated snapshot, speed cap, damage, range, bounce, no self, proximity, ice/lava/storm OK",
);
