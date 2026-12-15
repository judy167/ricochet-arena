// Run only bundled, trusted contestants here. Never feed external scripts to Node.
const { arena } = require("./arena"),
  { game } = require("./engine"),
  fs = require("node:fs"),
  A = require("node:assert/strict");
const bots = ["neon", "astra"].map((n) =>
  Function("return (" + fs.readFileSync(n + ".js", "utf8") + "\n)")(),
);
function simulate(seed) {
  const g = game(arena(seed)),
    m = [{}, {}];
  for (let j = 0; j < 1800; j++) {
    const actions = bots.map((f, i) => f(g.view(i), m[i]));
    const done = g.step(actions);
    for (let o of g.p) {
      A(o.hp >= 0 && o.hp <= 100);
      A(Math.hypot(o.vx, o.vy) < 150.001);
    }
    if (done)
      return { seed, time: g.time, hp: g.p.map((o) => o.hp), picks: g.p.map((o) => o.picks) };
  }
  throw Error("QA exceeded budget, no result declared");
}
for (const seed of [41, 42, 43, 44, 45, 46]) {
  const a = simulate(seed);
  A.deepEqual(simulate(seed), a);
  console.log(a);
}
