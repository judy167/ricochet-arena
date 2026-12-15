const A = require("node:assert/strict"),
  { game } = require("./engine");
const make = (type, d = 820, x = 70) =>
  game({
    seed: 1,
    paths: [],
    walls: [],
    segs: [],
    zones: [],
    items: [{ x, y: 270, type }],
    start: [
      [70, 270],
      [70 + d, 270],
    ],
  });
for (let type of ["shield", "power", "prism", "cloak"])
  for (let [distance, duration] of [
    [32, 3],
    [426, 6.5],
    [820, 10],
    [860, 10],
  ]) {
    const g = make(type, distance);
    A.equal(g.view(0).me[type], duration);
    g.step([{ dy: 1 }, {}]);
    A.equal(g.view(0).me[type], duration - 0.1);
  }
let g = make("cloak");
A.equal(g.view(1).foe, null);
A(g.view(0).foe);
g.step([{ dx: 1 }, {}]);
A.equal(g.view(1).foe, null);
g.p[0].cd = 10;
g.step([{ fire: true }, {}]);
A.equal(g.view(1).foe, null);
g.step([{ fire: true }, {}]);
A.equal(g.view(1).foe.x, g.p[0].x);
A.equal(g.view(0).me.cloak, 0);
g = make("cloak", 426);
for (let i = 0; i < 64; i++) g.step([{}, {}]);
A.equal(g.view(1).foe, null);
g.step([{}, {}]);
A(g.view(1).foe);
g = make("cloak");
g.map.zones = [{ type: "storm", x: 10, y: 220, w: 100, h: 100 }];
g.step([{}, {}]);
g.step([{ fire: true }, {}]);
A.equal(g.view(1).foe, null);
A.equal(g.p[0].shots, 0);
console.log(
  "4 buff types, distance scaling, time lock, hidden snapshot, cooldown, storm, reveal, expiry OK",
);
