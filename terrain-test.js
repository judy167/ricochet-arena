const A = require("node:assert/strict");
const { arena, growthProfile, expandZone } = require("./arena");
const { game, RULES } = require("./engine");
const coords=new Set();
let gap=Infinity, spawnGap=Infinity;
for(let seed=0;seed<500;seed++) {
  const map=arena(seed,[0,1,2,3]);
  const zones=map.zones;
  A.deepEqual(zones,arena(seed,[0,1,2,3]).zones);
  A.deepEqual(zones.map(z=>z.type).sort(),["ice","lava","storm"]);
  coords.add(zones.map(z=>[z.cx,z.cy]).flat().join());
  for (const z of zones) {
    for(const q of zones) if(q!==z) gap=Math.min(gap,Math.hypot(q.cx-z.cx,q.cy-z.cy));
    for(const [x,y] of map.start) spawnGap=Math.min(spawnGap,Math.hypot(z.cx-x,z.cy-y));
    const rays=growthProfile(z);
    let previous=z;
    for (const t of [5,9.99,10.01,13,20,26,39,52,65,100]) {
      const next=expandZone(z,rays,t);
      A.equal(next.cx,z.cx);
      A.equal(next.cy,z.cy);
      for (let i=0;i<next.poly.length;i++) {
        const [x,y]=next.poly[i], [a,b]=previous.poly[i];
        A(Math.hypot(x-z.cx,y-z.cy)+1e-7>=Math.hypot(a-z.cx,b-z.cy));
        A(x>5.99 && y>5.99 && x<954.01 && y<534.01);
      }
      previous=next;
    }
  }
}
A(gap>=302 && spawnGap>=126 && coords.size===500);
console.log("500 layouts. Minimum zone / spawn spacing",gap,spawnGap);
const g=game(arena(73));
g.step([{mastery:"ice"},{}]);
g.p[0].debuffs.frost.stacks=6;
g.step([{ult:true},{}]);
A.equal(g.view(0).me.iceArmorHp,RULES.iceArmorCap);
A.equal(g.view(0).me.iceArmorMax,RULES.iceArmorCap);
const ids=g.zones.map(z=>[z.type,z.seed,z.cx,z.cy]);
while(g.time<2100) {
  const done=g.step([],(_,b,i,t,events,zones)=>{
    A.deepEqual(zones.filter(z=>z.growing).map(z=>[z.type,z.seed,z.cx,z.cy]),ids);
    A(!events.some(e=>["zones","zoneShadow"].includes(e.type)));
  });
  A(!done);
}
A.equal(g.dmgScale,2.25);
A.deepEqual(g.view(0).zoneShadows,[]);
const mixed=arena(5);
mixed.zones=["ice","lava","storm"].map(type=>({type,x:0,y:0,w:960,h:540}));
A.deepEqual(game(mixed).view(0).me.zones,["ice","lava","storm"]);
console.log("Armor, fixed origins across 10/20s, damage escalation and stacking OK");
