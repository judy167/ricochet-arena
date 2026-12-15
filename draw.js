const teams = ["#51e6ba", "#ff7968", "#69bcff", "#ffd060"];
const field = document.getElementById("field"),
  ink = field.getContext("2d"),
  tau = 2 * Math.PI,
  reduced = matchMedia("(prefers-reduced-motion:reduce)"),
  glyphs = Object.fromEntries(Object.entries(symbols).map(([k, d]) => [k, new Path2D(d)]));
const traits = {
  shield: ["#58f0c6", "shield-check"],
  prism: ["#ec97ff", "arrows-split"],
  cloak: ["#9bd6ff", "ghost"],
  power: ["#ffd05a", "chevrons-right"],
};
function rect(c, x, y, w, h, color, r = 0) {
  c.fillStyle = color;
  if (!r) return c.fillRect(x, y, w, h);
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function line(c, x, y, X, Y, color, w = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function circle(c, x, y, r, col, w = 0, start = 0, arc = tau) {
  c.beginPath();
  c.arc(x, y, r, start, start + arc);
  if (w) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
}
function stamp(c, key, x, y, size, col) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = col;
  c.lineWidth = 2.2;
  c.lineCap = c.lineJoin = "round";
  c.stroke(glyphs[key]);
  c.restore();
}
function tank(c, hue, heading, aim, kick = 0) {
  c.save();
  c.rotate(heading);
  rect(c, -17, -14, 36, 33, "#050b10aa", 6);
  for (const y of [-12, 12]) {
    rect(c, -17, y - 5, 34, 10, "#090f15", 3);
    rect(c, -15, y - 3.5, 30, 7, "#5e6b75", 2);
    for (let x = -13; x < 15; x += 5) rect(c, x, y - 3.5, 2, 7, "#26313a");
  }
  rect(c, -16, -11, 32, 23, hue, 4);
  rect(c, -16, 7, 31, 5, "#050c124f", 2);
  rect(c, -14, -10, 28, 2, "#ffffff66", 1);
  for (let x = -13; x < -6; x += 3) rect(c, x, -6, 1.7, 12, "#0b1d2ba0");
  for (let y of [-7, 5]) rect(c, 12, y, 3, 3, "#fffad7", 1);
  c.restore();
  c.save();
  c.rotate(aim);
  rect(c, 0, -5, 27 - kick, 10, "#10181e", 2);
  rect(c, 0, -3, 26 - kick, 6, hue, 1);
  rect(c, 20 - kick, -4, 6, 8, "#dce9ea", 1);
  rect(c, 21 - kick, 1, 5, 3, "#687982");
  circle(c, 0, 1, 11, "#091217");
  circle(c, 0, 0, 9.4, hue);
  circle(c, -1, -1, 6.7, "#10253466");
  circle(c, -2, -2, 5, hue);
  circle(c, -3, -3, 2, "#fff8");
  c.restore();
}
function portrait(node, color, right = false) {
  const c = node.getContext("2d");
  c.setTransform(2, 0, 0, 2, 50, 50);
  c.clearRect(-25, -25, 50, 50);
  if (right) c.scale(-1, 1);
  tank(c, color, -0.23, -0.6);
}
// Rasterize the floor just once per map; moving pieces keep subpixel precision.
const floorLayer = document.createElement("canvas");
let cached;
function terrain(map) {
  cached = map;
  floorLayer.width = 1920;
  floorLayer.height = 1080;
  const c = floorLayer.getContext("2d");
  c.scale(2, 2);
  const rng = randomStream(map.seed ^ 187),
    h = 185 + Math.floor(rng() * 26);
  rect(c, 0, 0, 960, 540, `hsl(${h},20%,15%)`);
  for (let x = 0; x < 960; x += 60)
    for (let y = 0; y < 540; y += 60) {
      rect(c, x + 1, y + 1, 59, 59, `rgba(206,230,240,${0.018 + rng() * 0.026})`);
      rect(c, x - 1, y - 1, 3, 3, "#d9f2ff28");
    }
  c.save();
  c.setLineDash([8, 9]);
  circle(c, 480, 270, 82, "#e0f4ff25", 1.5);
  line(c, 480, 0, 480, 540, "#dae8f526");
  c.restore();
  circle(c, 480, 270, 70, "#e0f4ff12", 2);
  circle(c, 480, 270, 6, "#d0efff18");
  const g = c.createRadialGradient(480, 270, 150, 480, 270, 560);
  g.addColorStop(0, "#050b0f00");
  g.addColorStop(1, "#050b0f80");
  rect(c, 0, 0, 960, 540, g);
  for (let id of map.seats) {
    c.save();
    if (id === 1 || id === 2) {
      c.translate(960, 0);
      c.scale(-1, 1);
    }
    if (id === 1 || id === 3) {
      c.translate(0, 540);
      c.scale(1, -1);
    }
    const col = teams[id];
    for (let z = 0; z < 3; z++) {
      c.beginPath();
      c.moveTo(0, 108 - z * 12);
      c.lineTo(108 - z * 12, 0);
      c.lineTo(0, 0);
      c.fillStyle = col + "0c";
      c.fill();
    }
    line(c, 12, 10, 64, 10, col, 3);
    line(c, 10, 10, 10, 64, col, 3);
    c.restore();
  }
  for (const { x, y, w, h, type } of map.zones) {
    const [col, key] = {
      ice: ["#70ceff", "snowflake"],
      lava: ["#ff804f", "flame"],
      storm: ["#c4a0ff", "bolt"],
    }[type];
    c.save();
    rect(c, x, y, w, h, col + "24", 8);
    c.clip();
    for (let dx = -h; dx < w; dx += 10) line(c, x + dx, y + h, x + dx + h, y, col + "13", 3);
    for (let u of [x, x + w])
      for (let v of [y, y + h]) {
        line(c, u, v, u + (u === x ? 14 : -14), v, col, 4);
        line(c, u, v, u, v + (v === y ? 14 : -14), col, 4);
      }
    stamp(c, key, x + w / 2, y + h / 2, 28, col);
    c.restore();
  }
  for (const { x, y, w, h } of map.walls) {
    c.save();
    c.translate(x + 4, y + 4);
    if (h > w) c.rotate(Math.PI / 2);
    const n = Math.max(w, h);
    rect(c, -5, -4, n + 2, 13, "#080f18aa", 4);
    rect(c, -4, -4, n, 9, "#536170", 3);
    rect(c, -4, -4, n, 6, "#a8bac6", 2);
    rect(c, -2, -4, n - 4, 1.4, "#eff8ff");
    for (let i = 16; i < n - 12; i += 19) rect(c, i, -4, 1, 7, "#45566388");
    for (let a of [0, n - 8]) {
      rect(c, a - 4, -4, 8, 9, "#364550", 2);
      rect(c, a - 2, -3, 4, 6, "#ffd065", 1);
    }
    c.restore();
  }
}
let sparks = [],
  kicks = [],
  flash = [];
function particles(x, y, color, n, scale) {
  if (reduced.matches) return;
  const t = performance.now();
  for (let j = 0; j < n; j++) {
    let a = Math.random() * tau,
      s = (0.3 + Math.random()) * scale;
    sparks.push({
      x,
      y,
      u: Math.cos(a) * s,
      v: Math.sin(a) * s,
      color: j % 3 ? color : "#ffebae",
      t,
      life: 130 + Math.random() * 240,
    });
  }
  sparks = sparks.slice(-180);
}
function effects(prev, now) {
  if (!prev) return;
  const t = performance.now();
  now.p.forEach((o, i) => {
    const a = prev.p[i],
      color = teams[o.id];
    if (o.shots > a.shots) {
      kicks[i] = t + 85;
      sound.play("shot");
      particles(o.x + Math.cos(o.angle) * 27, o.y + Math.sin(o.angle) * 27, color, 5, 18);
    }
    if (a.hp > o.hp && (a.hp - o.hp >= 1 || !o.hp)) {
      flash[i] = t + 105;
      particles(o.x, o.y, color, o.hp ? 12 : 36, o.hp ? 24 : 70);
      sound.play(o.hp ? "hit" : "ko");
    }
    if (a.picks < o.picks) {
      particles(o.x, o.y, color, 18, 40);
      sound.play("pick");
    }
  });
  for (const b of now.b)
    if (b.bounces > (prev.b.find((x) => x.id === b.id)?.bounces || 0)) {
      particles(b.x, b.y, "#ffc359", 6, 16);
      sound.play("bounce");
    }
}
function draw(map, f, now = performance.now()) {
  if (cached !== map) terrain(map);
  const c = ink;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(floorLayer, 0, 0);
  c.scale(2, 2);
  const pulse = reduced.matches ? 0 : Math.sin(now / 260);
  for (const { type, x, y } of f.items) {
    const [color, key] = traits[type];
    circle(c, x, y, 18 + pulse * 1.8, color + "25");
    circle(c, x, y, 15, "#10181e");
    circle(c, x, y, 14, color, 2);
    stamp(c, key, x, y, 19, color);
  }
  for (const b of f.b) {
    const color = teams[f.p[b.owner].id];
    line(c, b.x, b.y, b.x - b.vx * 0.055, b.y - b.vy * 0.055, color + "55", 5);
    line(c, b.x, b.y, b.x - b.vx * 0.027, b.y - b.vy * 0.027, color, 3);
    circle(c, b.x, b.y, 7, color + "44");
    circle(c, b.x, b.y, 4.5, color);
    circle(c, b.x, b.y, 2.6, "#fffde4");
  }
  f.p.forEach((o, i) => {
    const { x, y, hp, angle, vx, vy, cloak, locked } = o,
      col = teams[o.id];
    if (!hp) {
      circle(c, x, y, 15, "#05080c55");
      return;
    }
    c.save();
    c.translate(x, y);
    if (cloak) c.globalAlpha = 0.36;
    let rad = 23;
    for (const [key, [tint]] of Object.entries(traits))
      if (o[key] > 0) {
        circle(c, 0, 0, rad, tint + "20");
        circle(c, 0, 0, rad, tint, 2.5, -Math.PI / 2, (tau * o[key]) / o.spans[key]);
        rad += 4;
      }
    const kick = Math.max(0, (kicks[i] || 0) - now) / 85;
    tank(
      c,
      col,
      Math.hypot(vx, vy) > 1 ? Math.atan2(vy, vx) : angle,
      angle,
      reduced.matches ? 0 : 4 * kick,
    );
    if (kick && !reduced.matches)
      circle(c, 28 * Math.cos(angle), 28 * Math.sin(angle), 7 * kick, "#fff1a9");
    if (flash[i] > now && !reduced.matches) circle(c, 0, 0, 18, "#fff7");
    c.restore();
    const left = Math.max(1, Math.min(921, x - 19)),
      top = y < 34 ? y + 24 : y - 30;
    rect(c, left, top, 38, 6, "#060b10", 2);
    rect(c, left + 1, top + 1, hp * 0.36, 4, col, 1);
    if (locked) stamp(c, "bolt", left + 19, top + (y < 34 ? 10 : -7), 14, "#d3aeff");
  });
  sparks = sparks.filter((s) => now - s.t < s.life);
  for (const s of sparks) {
    const k = (now - s.t) / s.life;
    c.globalAlpha = 1 - k;
    line(
      c,
      s.x + s.u * k,
      s.y + s.v * k,
      s.x + s.u * (k + 0.17),
      s.y + s.v * (k + 0.17),
      s.color,
      2.6,
    );
  }
  c.globalAlpha = 1;
}
