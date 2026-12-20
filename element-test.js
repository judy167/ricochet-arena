"use strict";
const A = require("node:assert/strict");
const { game, RULES } = require("./engine");
const { arena } = require("./arena");
const damage = RULES.damage * RULES.lightningMult * RULES.stormBallDmgMult;
function setup(mastery, extra = {}) {
  const map = arena(27, [3, 0, 2, 1].slice(0, mastery.length));
  Object.assign(map, {
    start: [[200,270], [350,270], [500,270], [800,400]].slice(0, mastery.length),
    walls: [], segs: [], paths: [], items: [], zones: [], skin: 0, ...extra,
  });
  const g = game(map);
  g.step(mastery.map(m => ({ mastery: m, ult: true })));
  for (const tank of g.p) {
    A(Object.values(tank.debuffs).every(d => !d.stacks && !d.timer));
    A(Object.values(tank.ammo).every(v => v === 0));
    A.equal(tank.ultCd, 0);
  }
  return g;
}
function tick(g, n) {
  for (let i = 0; i < n; i++) g.step([]);
}
for (const [kind, ammo] of [["ice","ice"],["lava","fire"],["storm","lightning"]]) {
  const plain = setup([kind,"ice"]);
  plain.step([{fire:true,angle:0}]);
  A.deepEqual(plain.balls[0].elements, []);
  A.equal(plain.balls[0].speed, RULES.bulletSpeed);
  const map = arena(18);
  Object.assign(map, {
    start:[[240,270],[860,460]], walls:[], segs:[], paths:[], items:[],
    zones:[{x:0,y:0,w:500,h:540,type:kind}],
  });
  const g = game(map);
  g.step([{mastery:kind}]);
  tick(g, 9);
  A.equal(g.view(0).me.ultStacks, 2);
  A.equal(g.p[0].ammo[ammo], 0);
  g.step([]);
  A.equal(g.view(0).me.ultStacks, 3);
  A(g.p[0].ammo[ammo] > 0);
  g.step([{fire:true,angle:0}]);
  A.deepEqual(g.balls[0].elements, [ammo]);
}
console.log("All masteries start with ordinary shots, 3 terrain stacks unlock elemental ammunition");
function castIce(hp, extra) {
  const g = setup(["ice","lava","storm"], extra);
  const o = g.p[0];
  o.hp = hp;
  o.debuffs.frost.stacks = 6;
  g.step([{ult:true}]);
  A.equal(o.iceArmorHp, Math.min(hp, 100));
  A.equal(o.iceArmorMax, Math.min(hp, 100));
  return g;
}
const low = castIce(75);
low.p[0].iceArmorHp = 60;
low.p[0].hp = 150;
tick(low, 29);
A.equal(low.p[0].iceArmorHp, 67.5);
const regen = castIce(200);
const tank = regen.p[0];
tank.iceArmorHp = 80;
tick(regen, 28); // 2.9 seconds since cast
A.equal(tank.iceArmorHp, 80);
tick(regen, 1);
A.equal(tank.iceArmorHp, 90); // 10% of the capped armor
tick(regen, 29);
A.equal(tank.iceArmorHp, 90);
tick(regen, 1);
A.equal(tank.iceArmorHp, 100);
tank.iceArmorHp = 99;
tick(regen, 30);
A.equal(tank.iceArmorHp, 100);
// Burning breaks the last fraction of armor on the last physics tick.
tank.iceArmorHp = 0.95;
Object.assign(tank.debuffs.burn, {stacks:5,timer:10});
regen.step([]);
A.equal(tank.iceArmorHp, 0);
A.equal(tank.hp, 200);
A.equal(regen.view(0).me.iceStasis, 3);
A.equal(regen.view(0).iceShards.length, 0);
A.equal(regen.p[1].hp, 200);
const fixed = [tank.x, tank.y, tank.angle, tank.shots];
// A late break can occur after cooldown. Freeze must still prevent recasting.
tank.ultCd = 0;
tank.debuffs.frost.stacks = 6;
Object.assign(tank.debuffs.shock, {stacks:1,timer:400});
const attempt = {dx:1, angle:1.5, fire:true, ult:true};
regen.p[1].ammo.fire = 500;
for (let i=1; i<=30; i++) {
  A(!regen.view(0).me.ultReady);
  regen.step([attempt, {fire:true, angle:Math.PI}]);
  A.deepEqual([tank.x, tank.y, tank.angle, tank.shots], fixed);
  A.equal(tank.hp, 200);
  A.equal(tank.debuffs.burn.stacks, 0);
  A.equal(tank.iceArmorHp, 0);
  A.equal(regen.view(0).me.iceStasis, (30-i)/10);
  A.equal(tank.locked, i < 30);
}
A(regen.p[1].hits > 0);
A.equal(regen.events.filter(e => e.type === "iceStasis").length, 1);
A(regen.view(0).me.ultReady);
regen.step([{...attempt,ult:false}]);
A(tank.hp < 200 && tank.x > fixed[0] && tank.shots > fixed[3]);
A.equal(tank.angle, 1.5);

const collision = castIce(100);
const frozen = collision.p[0];
frozen.iceArmorHp = 0.95;
Object.assign(frozen.debuffs.burn, {stacks:5,timer:10});
collision.step([]);
collision.p[1].x = frozen.x + RULES.tankSep;
collision.step([{}, {dx:-1}]);
A.deepEqual([frozen.x,frozen.y], [200,270]);
A(Math.hypot(collision.p[1].x-frozen.x, collision.p[1].y-frozen.y) >= RULES.tankSep);
console.log("Capped regen, 3s stasis, impact, DoT, collision, input lock and recovery OK");

const storm = setup(["storm","lava","ice","storm"]);
storm.p[0].debuffs.shock.stacks = storm.p[3].debuffs.shock.stacks = 6;
storm.step([{ult:true},{},{},{ult:true}]);
tick(storm, 17);
storm.step([], (...args) => {
  const orbs = args[9];
  if (args[3] !== 200) return;
  // One tank on a vertex, one exactly tangent, both far from the second storm.
  const pts = [[350,270],[700,270],[350,450],[40,40],[40,130],[100,40]];
  orbs.forEach((o,i) => Object.assign(o, {
    x:pts[i][0]-4.2, y:pts[i][1], vx:42, vy:0, zapCd:100,
  }));
});
storm.p[2].y = 254;
const links = () => storm.events.filter(e => e.type === "stormLink");
A.equal(links().length, 0);
storm.step([]);
A.equal(links().length, 6);
for (const o of storm.p.slice(1,3)) A.equal(o.hp, 200 - damage);
storm.step([]);
for (const o of storm.p.slice(1,3)) {
  A.equal(o.hp, 200 - damage);
  o.mastery = "storm";
}
for (let i = 22; i <= 100; i++) {
  storm.step([]);
  A.equal(links().length, 6 * Math.floor(i / 20));
}
A.equal(storm.view(0).ballLightnings.length, 0);
tick(storm, 20);
A.equal(links().length, 30);
console.log("Two independent storms, instantaneous damage, tangent, vertex, 2/4/6/8/10s pulses OK");
