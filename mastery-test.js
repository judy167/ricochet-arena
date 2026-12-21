const A = require("node:assert/strict"),
  { game, RULES } = require("./engine"),
  { arena } = require("./arena");
const cases = [
  ["ice", "frost", 20],
  ["storm", "shock", 20],
  ["lava", "burn", 20],
];
function setup(types = [], seed = 7) {
  const map = arena(seed);
  Object.assign(map, {
    start: [
      [240, 270],
      [860, 460],
    ],
    walls: [],
    segs: [],
    paths: [],
    items: [],
    zones: types.map((type) => ({ x: 0, y: 0, w: 600, h: 540, type })),
  });
  return game(map);
}
for (const [kind, k] of cases) {
  const g = setup([kind]);
  const o = g.p[0];
  g.step([{ mastery: kind, dx: 1 }]);
  A.equal(o.x, 255, kind + " normal speed");
  A.equal(o.locked, false);
  A.equal(o.debuffs[k].stacks, 1, kind + " first stack in 0.1s");
  for (let i = 0; i < 5; i++) g.step([{ dx: 1 }]);
  A.equal(o.debuffs[k].stacks, 2);
  A.equal(o.hp, 200);
  A.equal(o.x, 330);
  g.step([{ fire: true }]);
  A.equal(o.shots, 1);
  const other = setup([kind]);
  other.step([{ mastery: kind === "lava" ? "storm" : "lava" }]);
  A.equal(other.p[0].debuffs[k].stacks, 0);
  other.step([]);
  A.equal(other.p[0].debuffs[k].stacks, 1);
  A(other.p[0].hp < 200);
}
const mixed = setup(["storm", "ice"]);
mixed.step([{ mastery: "storm", dx: 1, fire: true }]);
A.equal(mixed.p[0].shots, 1);
A.equal(mixed.p[0].locked, false);
A(mixed.p[0].x < 243);
for (const [kind, k] of cases) {
  const g = setup();
  g.p[1].x = 360;
  g.p[1].y = 270;
  g.p[0].ammo[{lava:"fire",ice:"ice",storm:"lightning"}[kind]] = 100;
  g.step([{ mastery: kind, fire: true, angle: 0 }, { mastery: kind }]);
  g.step([]);
  g.step([]);
  const q = g.p[1];
  A.equal(q.hp, 180);
  A.equal(q.debuffs[k].stacks, 0);
  A(!q.locked && !q.debuffs.slow.timer);
}
console.log("Element immunity, base hit, mixed terrain and double charge OK");

for (const [kind, k, cd] of cases) {
  const g = setup([kind]);
  const o = g.p[0];
  g.step([{ mastery: kind }]);
  o.debuffs[k].stacks = 5;
  A(!g.view(0).me.ultReady);
  g.step([{ ult: true }]);
  A.equal(g.view(0).me.ultCd, 0);
  A.equal(g.view(0).me.ultStacks, 5);
  o.debuffs[k].stacks = 6;
  A(g.view(0).me.ultReady);
  g.step([{ ult: true }]);
  A.equal(g.view(0).me.ultCd, cd - 0.1);
  A(!g.view(0).me.ultReady);
  A.equal(g.view(0).me.ultStacks, 0);
  // Release the persistent armor early to isolate the timer from the active effect.
  o.iceArmorHp = 0;
  for (let t = 1; t < cd * 10; t++) {
    o.debuffs[k].stacks = 6;
    A(!g.view(0).me.ultReady);
    g.step([{ ult: true }]);
    A.equal(g.view(0).me.ultCd, (cd * 10 - t - 1) / 10);
  }
  A(g.view(0).me.ultReady);
  A.equal(g.events.filter((ev) => ev.type === "ult").length, 1);
  g.step([{ ult: true }]);
  A.equal(g.view(0).me.ultCd, cd - 0.1);
}
console.log("All ultimates 20s: exact cooldown and repeat cast OK");

const charged = setup();
charged.step([{ mastery: "ice" }]);
for (const kind of ["burn", "shock", "frost"]) charged.p[0].debuffs[kind].stacks = 2;
A(charged.view(0).me.ultReady);
charged.step([{ ult: true }]);
A.equal(charged.view(0).me.ultStacks, 0);
A.equal(charged.p[0].iceArmorHp, 100);
console.log("Five stacks blocked, six of one element or mixed stacks consumed on cast");

A.equal(RULES.panicChance, 0.1);
function burning(seed, mastery = "storm") {
  const g = setup([], seed);
  g.step([{ mastery }]);
  Object.assign(g.p[0].debuffs.burn, { timer: 500, stacks: 4 });
  return g;
}
function tick(g, n, move = {}) {
  for (let i = 0; i < n; i++) g.step([move]);
}
let found,
  procs = 0;
for (let seed = 1; seed <= 300; seed++) {
  const g = burning(seed);
  tick(g, 9);
  A(!g.view(0).me.panic);
  tick(g, 1);
  if (g.view(0).me.panic) {
    found ??= seed;
    procs++;
  }
}
A(procs > 12 && procs < 50, "unexpected first-second distribution " + procs);
function runaway(dir) {
  const g = burning(found);
  tick(g, 10);
  const q = g.p[0];
  A.equal(g.view(0).me.panic, 3);
  A.equal(g.view(0).me.debuffs.panic.timer, 300);
  A(!g.view(0).me.ultReady);
  const path = [];
  for (let i = 0; i < 30; i++) {
    A(g.view(0).me.locked);
    q.debuffs.burn.timer = 500;
    g.step([{ dx: dir, dy: -dir, angle: dir, fire: true, ult: true }]);
    path.push([q.x, q.y, q.angle]);
    A.equal(q.shots, 0);
    A.equal(q.ultCd, 0);
    A.equal(g.view(0).me.panic, (29 - i) / 10);
  }
  A(new Set(path.map(([x, y]) => x + "," + y)).size > 20);
  A(new Set(path.map((pt) => pt[2])).size >= 3);
  A(!q.locked);
  g.step([{ fire: true }]);
  A.equal(q.shots, 1);
  return path;
}
A.deepEqual(runaway(-1), runaway(1));
const immune = burning(found, "lava");
tick(immune, 50);
A.equal(immune.p[0].hp, 200);
A(!immune.view(0).me.panic);
console.log(
  "Burning: first eligible checks",
  procs,
  "/300. Seeded flight, exactly 3s, no refresh or script control OK",
);
// Live projectiles and secondary effects. Never inject damage directly.
function trio(kinds) {
  const map = arena(9, [0, 1, 2]);
  Object.assign(map, {
    start: [
      [240, 270],
      [360, 270],
      [360, 326],
    ],
    walls: [],
    segs: [],
    paths: [],
    items: [],
    zones: [],
  });
  const g = game(map);
  g.step(kinds.map((mastery) => ({ mastery })));
  // Equip only the attacker for these elemental projectile fixtures.
  const ammo = {lava:"fire", ice:"ice", storm:"lightning"};
  g.p[0].ammo[ammo[kinds[0]]] = 100;
  return g;
}
for (const element of ["lava", "ice", "storm"]) {
  const g = trio([element, element, element]);
  const [caster, victim, side] = g.p;
  side.shield = 500;
  side.shieldHp = 65;
  if (element === "lava") {
    caster.ultFire = 500;
    caster.ultFireShots = 2;
  }
  if (element === "ice") {
    victim.iceArmorHp = victim.iceArmorMax = 10;
  }
  g.step([{ fire: true, angle: 0 }]);
  tick(g, 2);
  A.equal(victim.hp, element === "ice" ? 200 : 180);
  A.equal(side.hp, 200);
  A.equal(side.shieldHp, 65);
  A.equal(side.locked, false);
  if (element === "ice") {
    A(g.events.some(e => e.type === "iceStasis"));
    A(g.view(1).me.iceStasis > 2.8);
    A(!g.view(0).zones.some(z => z.type === "ice"));
    A.equal(victim.debuffs.frost.stacks, 0);
  } else if (element === "lava") {
    A(g.view(0).zones.some((z) => z.type === element && z.ttl > 0));
    A(victim.debuffs.burn.stacks > 0);
    A(!caster.debuffs.freeze.timer);
    A.equal(caster.hp, 200);
  } else {
    caster.debuffs.shock.stacks = 6;
    g.step([{ ult: true }]);
    tick(g, 95);
    A.equal(victim.hp, 180);
    A.equal(side.hp, 200);
    A(!g.events.some((e) => e.type === "lightning"));
  }
}
const multi = trio(["ice", "lava", "storm"]);
multi.p[0].ammo.fire = 100;
multi.step([{ fire: true, angle: 0 }]);
tick(multi, 2);
A(multi.p[1].hp < 180 && multi.p[1].hp > 178);
A.equal(multi.p[1].debuffs.burn.stacks, 0);
A.equal(multi.p[1].debuffs.frost.stacks, 1);
console.log("Fire splash, ice stasis, temporary terrain, storm chain/orbs and mixed damage OK");
// An expired burn must not carry a partial second into the next burn.
const fresh = burning(found);
fresh.p[0].debuffs.burn.timer = 90;
tick(fresh, 9);
A.equal(fresh.p[0].debuffs.burn.stacks, 0);
Object.assign(fresh.p[0].debuffs.burn, { timer: 500, stacks: 1 });
tick(fresh, 1);
A.equal(fresh.view(0).me.panic, 0, "burn must last a continuous second");
tick(fresh, 9);
A.equal(fresh.view(0).me.panic, 3);
