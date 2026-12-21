// 幽影刺客（Phantom - 高智商潜行游击型）：抢隐身/疾风精准绕后背刺，显形期靠侧翼拉扯与反弹补刀
function decide(s, m) {
  const { me, foes, walls, zones, items, balls, W, H } = s;
  const hypot = Math.hypot,
    atan2 = Math.atan2,
    cos = Math.cos,
    sin = Math.sin,
    min = Math.min,
    max = Math.max;
  const mastery = "lava";
  if (me.panic > 0) {
    m.escT = m.stuckT = m.dx = m.dy = 0; m.lx = null;
    return {dx:0,dy:0,angle:me.angle,fire:false,ult:false,mastery};
  }
  m.t = (m.t || 0) + 1;

  const clearPt = (x, y, r) => {
    if (x < r || x > W - r || y < r || y > H - r) return false;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i],
        qx = max(w.x, min(w.x + w.w, x)),
        qy = max(w.y, min(w.y + w.h, y));
      if ((x - qx) * (x - qx) + (y - qy) * (y - qy) < r * r) return false;
    }
    return true;
  };
  const hasLOS = (x1, y1, x2, y2) => {
    const steps = max(6, Math.ceil(hypot(x2 - x1, y2 - y1) / 22));
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      if (!clearPt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4.5)) return false;
    }
    return true;
  };
  // Circle vs. actual expanding perimeter, including concave notches.
  const zoneAt = (x,y) => {
    let found = null;
    for (const z of zones) {
      if (x < z.x-16 || x > z.x+z.w+16 || y < z.y-16 || y > z.y+z.h+16) continue;
      const p = z.poly;
      let hit = !p?.length;
      if (p) for (let i=0,j=p.length-1;i<p.length;j=i++) {
        const ax=p[j][0], ay=p[j][1], u=p[i][0]-ax, v=p[i][1]-ay;
        const t=max(0,min(1,((x-ax)*u+(y-ay)*v)/(u*u+v*v||1)));
        if ((x-ax-t*u)**2+(y-ay-t*v)**2 <= 256) {hit=true;break;}
        if ((ay>y)!==(p[i][1]>y) && x<ax+(y-ay)*u/v) hit=!hit;
      }
      if (hit && mastery!==z.type) return z.type;
      if (hit) found=z.type;
    }
    return found;
  };

  // 用真实边界找最近的安全入口，避开重叠异系及即将消失的地形。
  const onIce = mastery !== "ice" && me.zones?.includes("ice");
  const stack = me.debuffs?.["burn"]?.stacks ?? 0;
  const preparing = me.ultCd <= 3 && me.ultStacks < s.rules.ultCost && !me.iceArmorHp;
  const refill = (me.ammo?.["fire"] || 0) < 1.5 && (me.ammoCd?.["fire"] || 0) < 2 && stack < 3;
  const need = preparing || refill;
  let inlet = null;
  if (need) for (const z of zones) {
    if (z.type !== mastery) continue;
    const x0 = z.cx ?? z.x+z.w/2, y0 = z.cy ?? z.y+z.h/2;
    const consider = (x,y) => {
      const d = hypot(x-me.x,y-me.y);
      if (d >= (inlet?.d ?? 265) || (z.ttl != null && z.ttl < d/1.5+25)) return;
      if (clearPt(x,y,17) && zoneAt(x,y) === mastery) inlet = {x,y,d};
    };
    if (zoneAt(me.x,me.y) === mastery) consider(me.x,me.y);
    consider(x0,y0);
    for (let i=0;i<(z.poly?.length||0);i+=4) {
      const [x,y]=z.poly[i];consider(x*.92+x0*.08,y*.92+y0*.08);
    }
  }

  const maxHp = s.rules?.hp || 200;

  // 防墙角振荡脱困记忆
  const moved = m.lx != null ? hypot(me.x - m.lx, me.y - m.ly) : 10;
  m.lx = me.x;
  m.ly = me.y;
  if (moved < 2.2 && !onIce && !(me.debuffs?.freeze?.timer > 0)) {
    m.stuckT = (m.stuckT || 0) + 1;
    if (m.stuckT >= 3) {
      let bestA = atan2(H / 2 - me.y, W / 2 - me.x),
        bestC = -1;
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI * 2) / 16;
        let c = 0;
        if (clearPt(me.x + cos(a) * 26, me.y + sin(a) * 26, 17.5)) c += 1;
        if (clearPt(me.x + cos(a) * 52, me.y + sin(a) * 52, 17.5)) c += 2;
        if (clearPt(me.x + cos(a) * 84, me.y + sin(a) * 84, 17.5)) c += 2;
        if (c > bestC) {
          bestC = c;
          bestA = a;
        }
      }
      m.escAng = bestA;
      m.escT = 8;
      m.stuckT = 0;
    }
  } else {
    m.stuckT = 0;
  }

  if (!foes || !foes.length) {
    const goal = inlet || items[0] || { x: W / 2, y: H / 2 };
    let bestA = atan2(goal.y - me.y, goal.x - me.x), bestS = -1e9;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI * 2) / 16, ux = cos(a), uy = sin(a);
      const nx = me.x + ux * 24, ny = me.y + uy * 24;
      if (!clearPt(nx, ny, 17.5)) continue;
      let sc = (hypot(goal.x - me.x, goal.y - me.y) - hypot(goal.x - nx, goal.y - ny)) * 2;
      if (!clearPt(me.x + ux * 48, me.y + uy * 48, 17.5)) sc -= 35;
      const ground = zoneAt(nx,ny);
      if (ground) sc += ground === mastery ? (need ? 50 : 5) : -140;
      sc += (ux * (m.dx || 0) + uy * (m.dy || 0)) * 12;
      if (sc > bestS) { bestS = sc; bestA = a; }
    }
    m.dx = cos(bestA); m.dy = sin(bestA);
    return { dx: m.dx, dy: m.dy, angle: bestA, fire: false, mastery: "lava" };
  }

  const fireReady = me.ultReady || me.ultFire || me.ammo?.fire;
  let target = foes[0],
    bestTScore = -1e9;
  for (const f of foes) {
    const d = hypot(f.x - me.x, f.y - me.y);
    const sc = (maxHp - f.hp) * 0.95 - d * 0.6 + (hasLOS(me.x, me.y, f.x, f.y) ? 160 : 0);
    const priority = sc + (f.panic > 0 ? 55 : 0) - (f.mastery === mastery && fireReady ? 110 : 0);
    if (priority > bestTScore) {
      bestTScore = priority;
      target = f;
    }
  }
  const dFoe = hypot(target.x - me.x, target.y - me.y);

  let gx = target.x,
    gy = target.y,
    chasingBackstab = false;
  if (me.cloak > 0.3) {
    // 隐身状态：计算目标正后方 54px 的切入点（避免贴撞卡住）
    gx = max(32, min(W - 32, target.x - cos(target.angle) * 54));
    gy = max(32, min(H - 32, target.y - sin(target.angle) * 54));
    chasingBackstab = true;
  } else {
    let bestIt = null,
      bestItScore = -1e9;
    for (const it of items) {
      const d = hypot(it.x - me.x, it.y - me.y);
      let val = 80;
      if (it.type === "cloak") val = 285;
      else if (it.type === "haste") val = 245;
      else if (it.type === "medkit") val = me.hp <= maxHp * 0.78 ? 320 + (maxHp - me.hp) * 0.5 * 2.3 : -200;
      else if (it.type === "vamp") val = 255;
      else if (it.type === "power") val = 250;
      else if (it.type === "shield") val = 245;
      const sc = val - d * 0.88;
      if (sc > bestItScore) {
        bestItScore = sc;
        bestIt = it;
      }
    }
    if (inlet && bestItScore < 155 && dFoe > 145 && target.hp > 38) {
      gx = inlet.x; gy = inlet.y;
    } else if (bestIt && bestItScore > 42) {
      gx = bestIt.x;
      gy = bestIt.y;
    }
  }

  const spd = onIce ? (me.haste ? 37.5 : 15) : 150 * (me.haste ? 1.35 : 1) * (me.cloak ? .94 : 1) * (me.debuffs?.slow?.timer ? .76 : 1);
  const flankDir = Math.floor(m.t / 32) % 2 ? 1 : -1;
  const hasSight = hasLOS(me.x, me.y, target.x, target.y);
  const idealD = max(130, (foes.length >= 3 ? (me.cloak > 0 ? 125 : 240) : (me.cloak > 0 ? 115 : 220)) - (s.escalation || 0) * 14);
  let bestSc = -1e12,
    bdx = 0,
    bdy = 0;

  for (let i = 0; i <= 16; i++) {
    const ang = (i * Math.PI * 2) / 16;
    const ux = i === 16 ? 0 : cos(ang),
      uy = i === 16 ? 0 : sin(ang);
    const nx1 = me.x + ux * spd * 0.12,
      ny1 = me.y + uy * spd * 0.12;
    const nx2 = me.x + ux * spd * 0.27,
      ny2 = me.y + uy * spd * 0.27;
    if (!clearPt(nx1, ny1, 17.5)) continue;
    let sc = 0;
    if (!clearPt(nx2, ny2, 17.5)) sc -= 40;

    if (m.escT > 0) {
      sc += (ux * cos(m.escAng) + uy * sin(m.escAng)) * 95;
    }

    for (let bi = 0; bi < balls.length; bi++) {
      const b = balls[bi];
      if (b.mine) continue;
      const rx = nx1 - b.x,
        ry = ny1 - b.y;
      const rvx = ux * spd - b.vx,
        rvy = uy * spd - b.vy;
      const rv2 = rvx * rvx + rvy * rvy || 1;
      const tHit = max(0, min(0.8, -(rx * rvx + ry * rvy) / rv2));
      const md = hypot(rx + rvx * tHit, ry + rvy * tHit);
      if (md < 25) sc -= (27 - md) * 212 / (tHit + 0.08);
      else if (md < 42) sc -= (42 - md) * 20 / (tHit + 0.12);
    }

    // 显形期防集火 + 贴撞分离
    for (const f of foes) {
      const df = hypot(f.x - nx2, f.y - ny2);
      if (df < 54) sc -= (54 - df) * 4.5;
      else if (!chasingBackstab && df < 165) sc -= (165 - df) * 1.25;
      else if (chasingBackstab && f !== target && df < 140) sc -= (140 - df) * 1.1;
    }

    const zt = zoneAt(nx1, ny1);
    const esc = s.dmgScale || 1;
    // 隐身期间绝对避开扣血地形以免破隐
    if (zt === "lava") sc += need && !chasingBackstab ? 76 : 6;
    else if (zt === "ice") sc -= (chasingBackstab ? 260 : 125) * esc;
    else if (zt === "storm") sc -= (chasingBackstab ? 220 : 95) * esc;

    if (!chasingBackstab && gx === target.x && gy === target.y) {
      const dfNext = hypot(target.x - nx2, target.y - ny2);
      sc -= Math.abs(dfNext - idealD) * 0.62;
      if (!hasSight) sc += (dFoe - dfNext) * 1.35;
      const tx = -(target.y - me.y) / (dFoe || 1),
        ty = (target.x - me.x) / (dFoe || 1);
      sc += (ux * tx + uy * ty) * 34 * flankDir;
    } else {
      const d0 = hypot(gx - me.x, gy - me.y),
        d1 = hypot(gx - nx2, gy - ny2);
      sc += (d0 - d1) * (chasingBackstab ? 3.0 : 2.3);
    }
    sc += (ux * (m.dx || 0) + uy * (m.dy || 0)) * 13;
    if (sc > bestSc) {
      bestSc = sc;
      bdx = ux;
      bdy = uy;
    }
  }
  if (m.escT > 0) m.escT--;

  const hasElem = (me.ammo?.fire || 0) > 0 || (me.ammo?.ice || 0) > 0 || (me.ammo?.lightning || 0) > 0;
  const bSpd = (me.vamp > 0 ? 460 : 400) * (hasElem ? 1.5 : 1) * (me.ultFire ? s.rules.ultFireSpeedMult : 1);
  let px = target.x,
    py = target.y;
  for (let k = 0; k < 2; k++) {
    const tLead = min(target.panic > 0 ? 0.18 : 0.7, hypot(px - me.x, py - me.y) / bSpd);
    px = max(20, min(W - 20, target.x + target.vx * tLead));
    py = max(20, min(H - 20, target.y + target.vy * tLead));
  }
  let aim = atan2(py - me.y, px - me.x);
  let fire = false;
  if (!me.locked && me.cd <= 0.02) {
    if (me.cloak > 0.25) {
      // 隐身时等待近距背面黄金窗口再出手背刺
      const inAng = atan2(me.y - target.y, me.x - target.x);
      const diff = Math.abs(atan2(sin(inAng - target.angle), cos(inAng - target.angle)));
      if ((dFoe <= 135 && diff > Math.PI * 0.55 || dFoe > 235 || me.cloak < 1.5 || target.hp <= 36) && dFoe < 420 && hasLOS(me.x, me.y, target.x, target.y)) {
        fire = true;
      }
    } else if (hypot(px - me.x, py - me.y) < (me.ricochet > 0 ? 600 : 475) && hasLOS(me.x, me.y, px, py)) {
      fire = true;
    } else {
      // 显形期反弹补刀
      const mirrors = [
        [px, -py, "h", 4],
        [px, 2 * H - py, "h", H - 4],
        [-px, py, "v", 4],
        [2 * W - px, py, "v", W - 4],
      ];
      for (const [mx, my, axis, plane] of mirrors) {
        const md = hypot(mx - me.x, my - me.y);
        if (md > (me.ricochet > 0 ? 580 : 450)) continue;
        const tP = axis === "h" ? (plane - me.y) / (my - me.y || 1) : (plane - me.x) / (mx - me.x || 1);
        if (tP <= 0.05 || tP >= 0.95) continue;
        const bx = me.x + (mx - me.x) * tP,
          by = me.y + (my - me.y) * tP;
        if (hasLOS(me.x, me.y, bx, by) && hasLOS(bx, by, px, py)) {
          aim = atan2(my - me.y, mx - me.x);
          fire = true;
          break;
        }
      }
    }
  }

  m.dx = bdx;
  m.dy = bdy;
  const ult = Boolean(me.ultReady && !me.ultCd && (fire || (!chasingBackstab && hasSight && dFoe < 390)));
  // 距大招仅差一层时留弹；近战、收割和隐身出手优先。
  if (preparing && me.ultStacks === s.rules.ultCost - 1 && me.zones?.includes(mastery) &&
      me.ammo?.["fire"] && dFoe > 175 && target.hp > 46 && !me.cloak && !me.ultFire) fire = false;
  return { dx: bdx, dy: bdy, angle: aim, fire, mastery: "lava", ult };
}