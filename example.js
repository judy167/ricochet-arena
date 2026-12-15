// 入门示例：只控制动作。s 是本回合快照，m 是本局自己的记忆。
function decide(s, m) {
  const { me, items } = s;
  if (s.foe) m.last = s.foe;
  const foe = s.foe || m.last || { x: 480, y: 270 };
  const d = (o) => Math.hypot(o.x - me.x, o.y - me.y);
  let goal =
    items.filter((o) => d(o) < 260).sort((a, b) => d(a) - d(b))[0] || foe;
  let aim = Math.atan2(foe.y - me.y, foe.x - me.x);
  let heading = Math.atan2(goal.y - me.y, goal.x - me.x);
  if (goal === foe && d(foe) < 180) heading += Math.PI / 2;
  if (Math.hypot(me.vx, me.vy) < 10) m.turn = s.t + 0.55;
  if (s.t < m.turn) heading += 1.25;
  return {
    dx: Math.cos(heading),
    dy: Math.sin(heading),
    angle: aim,
    fire: !!s.foe && !me.locked && me.cd <= 0,
  };
}
