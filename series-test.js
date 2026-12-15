const A = require("node:assert/strict");
const { series } = require("./series");
for (const count of [11, 21, 31]) {
  for (const seats of [
    [0, 3],
    [1, 2, 3],
    [0, 1, 2, 3],
  ]) {
    const m = series(seats, count);
    let winner = seats.at(-1);
    for (let i = 0; i < count; i++) {
      A.equal(m.finished, false);
      A.equal(m.round, i + 1);
      m.end(i === 2 ? null : winner);
    }
    A.equal(m.finished, true);
    A.deepEqual(m.leaders, [winner]);
    A.equal(m.wins[winner], count - 1);
    A.throws(() => m.end(winner));
  }
}
let m = series([0, 2, 3], 11);
for (let i = 0; i < 11; i++) m.end(i === 10 ? null : i % 2 ? 2 : 3);
A.deepEqual(m.leaders, [2, 3]);
A.throws(() => series([0], 11));
A.throws(() => series([0, 1], 12));
const { game } = require("./engine"),
  { arena } = require("./arena");
let g = game(arena(9, [0, 2, 3]));
for (let i = 0; i < 599; i++) A.equal(g.step([]), false);
A.equal(g.step([]), true);
A.equal(g.winner, null);
console.log(
  "11/21/31 × 2/3/4, sparse seats, shared title, no-progress draw and no double score OK",
);
