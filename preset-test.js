// Only the four bundled presets. Do not load external submissions in Node.
const A = require("node:assert/strict"),
  { arena } = require("./arena"),
  { game } = require("./engine"),
  fs = require("node:fs");
const roles = ["rush", "sniper", "phantom", "guardian"],
  elements = ["lava", "storm", "lava", "ice"];
const bots = roles.map((n) => Function(fs.readFileSync(n + ".js", "utf8") + "\nreturn decide;")());
function duel(seed, order) {
  const g = game(arena(seed, order)),
    mem = order.map(() => ({})),
    zone = [0, 0, 0, 0],
    casts = [0, 0, 0, 0];
  let panics = 0;
  for (let n = 0; n < 1600; n++) {
    const moves = order.map((id, i) => {
      if (!g.p[i].hp) return {};
      const s = g.view(i);
      const a = bots[id](s, mem[i]);
      A([a.dx, a.dy, a.angle].every(Number.isFinite));
      A.equal(typeof a.fire, "boolean");
      if (s.me.zones.includes(elements[id])) zone[id]++;
      return a;
    });
    const done = g.step(moves, (_, b, it, t, events) => {
      for (const ev of events) {
        if (ev.type === "ult") casts[ev.id]++;
        if (ev.type === "panic") panics++;
      }
    });
    if (done) return { seed, order, winner: g.winner, time: g.time, zone, casts, panics };
  }
  throw Error("simulation budget exceeded");
}
if (process.argv.includes("--series")) {
  const stats = {
    wins: [0, 0, 0, 0],
    casts: [0, 0, 0, 0],
    zone: [0, 0, 0, 0],
    draws: 0,
    panics: 0,
    games: 0,
  };
  for (const seed of [41, 42, 43, 44])
    for (let k = 0; k < 4; k++) {
      const order = roles.map((_, i) => (i + k) % 4);
      const result = duel(seed, order);
      if (k === 0) A.deepEqual(duel(seed, order), result);
      stats.games++;
      stats.panics += result.panics;
      if (result.winner === null) stats.draws++;
      else stats.wins[result.winner]++;
      for (let i = 0; i < 4; i++) {
        stats.casts[i] += result.casts[i];
        stats.zone[i] += result.zone[i];
      }
    }
  console.log(roles, stats);
} else {
  for (const [i, mastery] of elements.entries()) {
    const g = game(arena(10));
    const s = g.view(0);
    Object.assign(s.me, { x: 450, y: 270, mastery, ultCd: 0, ultStacks: 3, ultReady: false });
    s.walls = [];
    s.items = [];
    s.foes = [];
    s.foe = null;
    s.zones = [{ type: mastery, x: 355, y: 225, w: 60, h: 90 }];
    const charge = bots[i](s, {});
    A.equal(charge.mastery, mastery);
    A(charge.dx < -0.5, roles[i] + " seek charge even with no visible foe");
    s.me.panic = 2;
    s.me.locked = true;
    const panic = bots[i](s, {});
    A(!panic.fire && !panic.ult && !panic.dx && !panic.dy);
    s.me.panic = 0;
    s.me.locked = false;
    s.me.ultCd = 12;
    s.me.ultStacks = 6;
    s.foe = { ...s.me, x: 620, id: 1 };
    s.foes = [s.foe];
    A(!bots[i](s, {}).ult);
  }
  console.log("Four presets: charge, panic, hidden foe, cooldown OK");
}
