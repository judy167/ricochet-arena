const A = require("node:assert/strict");
const { game, RULES } = require("./engine");
const { arena } = require("./arena");
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
function cast(seed, action = {}) {
  const map = arena(seed,[3,1,2]);
  Object.assign(map, {
    walls: [], segs: [], paths: [], items: [], zones: [],
    start: [[20,20],[920,510],[920,30]]
  });
  const g = game(map);
  g.step([{mastery:"storm"},{mastery:"storm"},{mastery:"storm"}]);
  g.p[0].debuffs.shock.stacks = 5;
  g.step([{ult:true, ...action}]);
  return g;
}
const orbs = g => g.view(0).ballLightnings;
const override = {
  angle: 2.45, stormBallSpeed: 999, target: 1, vx: 99, vy: -88,
  ballLightnings: [{x:0,y:0}], stormBallMinGap: 0, stormBallCount: 100,
};
A.equal(RULES.stormBallSpeed,42);
let minGap = Infinity;
const layouts = new Set();
for (let seed=0; seed<500; seed++) {
  const g = cast(seed);
  const a = orbs(g);
  A.equal(a.length,3);
  A(a.every(o => o.owner===3));
  layouts.add(JSON.stringify(a));
  A.deepEqual(a,orbs(cast(seed,override)));
  for (let i=0;i<a.length;i++)
    for(let j=0;j<i;j++) minGap = Math.min(minGap,distance(a[i],a[j]));
  g.step([override]);
  orbs(g).forEach((o,i) => A(Math.abs(distance(o,a[i]) - 4.2)<1e-7));
}
A(minGap>=400);
A.equal(layouts.size,500);
console.log("500 casts, minimum first-snapshot gap",minGap.toFixed(2));

// Force two eligible targets on opposite sides. The lower HP target wins the lock.
const g = cast(23), twin = cast(23,override);
const forged=orbs(g);
forged[0].x=0;
for(let i=0;i<5;i++) {
  g.step([override]); twin.step([]);
  A.deepEqual(orbs(g),orbs(twin));
}
const j=orbs(g).findIndex(o=>o.x>125 && o.x<810 && o.y>100 && o.y<440);
A(j>=0);
const start=orbs(g)[j];
// Clear the initial storm charges before changing the fixture opponents to other elements.
for (const o of g.p.slice(1)) Object.assign(o.debuffs.shock,{stacks:0,timer:0});
Object.assign(g.p[1],{mastery:"lava",x:start.x-70,y:start.y,hp:190});
Object.assign(g.p[2],{mastery:"ice",x:start.x+70,y:start.y,hp:155});
g.step([override]);
const locked=orbs(g)[j];
A(Math.abs(locked.x-start.x-4.83)<1e-7);
A.equal(g.p[1].hp,190);
A(g.p[2].hp<155);
g.p[1].mastery=g.p[2].mastery="storm";
g.step([]);
A(Math.abs(distance(orbs(g)[j],locked)-4.2)<1e-7);
while(g.time<1010) g.step([]);
A.equal(orbs(g).length,0);
console.log("Referee steering, chase speed, release, expiry and snapshot isolation OK");
