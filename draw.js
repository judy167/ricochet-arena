const palettes = [
  [
    "#10151b",
    "#19232b",
    "#26333d",
    "#54636d",
    "#9babb3",
    "#47efbc",
    "#ff835a",
    "#5dc6fc",
    "#ff6746",
    "#cda4ff",
    "#eaf5fa",
  ],
  [
    "#eee9d9",
    "#faf7ea",
    "#e6dfca",
    "#76796d",
    "#454a44",
    "#007764",
    "#c63a26",
    "#148ba4",
    "#df5f21",
    "#905baa",
    "#242c2c",
  ],
  [
    "#1d1732",
    "#342952",
    "#463762",
    "#686087",
    "#b2a5cc",
    "#61e5ff",
    "#ffc644",
    "#52bce8",
    "#ff5559",
    "#d49aff",
    "#fff3ea",
  ],
];
let C = palettes[styleId],
  ctx = document.querySelector("canvas").getContext("2d");
ctx.scale(2, 2);
function draw(map, p, balls, items, time) {
  let c = ctx;
  function box(x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function line(x, y, X, Y, col, l = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.strokeStyle = col;
    c.lineWidth = l;
    c.stroke();
  }
  function dot(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  box(0, 0, 960, 540, C[1]);
  for (let i = 0; i < 960; i += 30)
    for (let j = 0; j < 540; j += 30) {
      if (styleId === 2 && ((i + j) / 30) % 2) box(i, j, 30, 30, C[2] + "70");
      else if (styleId === 1) dot(i, j, 1.6, C[3] + "77");
      else {
        line(i, j, i + 30, j, C[2]);
        line(i, j, i, j + 30, C[2]);
      }
    }
  c.setLineDash([5, 8]);
  line(480, 0, 480, 540, C[4] + "90");
  c.beginPath();
  c.arc(480, 270, 87, 0, 7);
  c.stroke();
  c.setLineDash([]);
  for (let { x, y, w, h, type } of map.zones) {
    let a = C[{ ice: 7, lava: 8, storm: 9 }[type]];
    box(x, y, w, h, a + "28");
    c.strokeStyle = a + "aa";
    c.strokeRect(x, y, w, h);
    c.save();
    c.translate(x + w / 2, y + h / 2);
    for (let i = 0; i < 3; i++) {
      if (type === "ice") {
        line(-15, 0, 15, 0, a, 2);
        for (let k of [-1, 1]) {
          line(k * 8, 0, k * 12, -4, a, 2);
          line(k * 8, 0, k * 12, 4, a, 2);
        }
        c.rotate(Math.PI / 3);
      } else if (type === "lava") {
        for (let j = -15; j < 15; j += 10) {
          line(j, i * 7 - 5, j + 5, i * 7 - 9, a, 2);
          line(j + 5, i * 7 - 9, j + 10, i * 7 - 5, a, 2);
        }
      }
    }
    if (type === "storm") {
      c.fillStyle = a;
      c.fill(new Path2D("M5 -17 L-11 3 H0 L-5 17 L11 -3 H0Z"));
    }
    c.restore();
  }
  c.save();
  // Bevelled rails. End markers only at open gates, never at joined corners.
  const rail = [
    ["#354553", "#8296a2", "#c0d1da", "#ffc566"],
    ["#564e43", "#8c8270", "#cac1ae", "#ffbd3f"],
    ["#352e4d", "#8172ab", "#cebee6", "#ffde78"],
  ][styleId];
  const ends = new Map();
  for (const { a, b } of map.segs)
    for (const pt of [a, b])
      ends.set(pt.join(), (ends.get(pt.join()) || 0) + 1);
  for (const z of map.walls)
    box(z.x - 1, z.y - 1, z.w + 2, z.h + 4, "#08091266");
  for (const { x, y, w, h } of map.walls) {
    box(x, y, w, h, rail[0]);
    box(x + 1, y + 1, w - 2, h - 3, rail[1]);
    box(x + 1, y + 1, w - 2, 1, rail[2]);
    if (h > w) box(x + 1, y + 1, 1, h - 3, rail[2]);
    const divs = Math.floor(Math.max(w, h) / 52);
    for (let k = 1; k < divs; k++) {
      if (w > h) box(x + Math.round((k * w) / divs), y, 1, h, rail[0]);
      else box(x, y + Math.round((k * h) / divs), w, 1, rail[0]);
    }
  }
  for (const { a, b } of map.segs)
    for (const pt of [a, b]) {
      const [x, y] = pt;
      if (ends.get(pt.join()) === 1) {
        box(x - 4, y - 4, 8, 8, rail[0]);
        box(x - 3, y - 3, 6, 5, rail[3]);
      } else {
        box(x - 4, y - 4, 8, 8, rail[1]);
        box(x - 2, y - 2, 3, 3, rail[0]);
      }
    }
  c.restore();
  for (let { x, y, type } of items) {
    c.save();
    c.translate(x, y);
    let a = {
      shield: "#29cfae",
      power: "#ffb641",
      prism: "#e28af5",
      cloak: "#71c5ff",
    }[type];
    dot(0, 0, 17, C[0]);
    dot(0, 0, 15, a);
    dot(0, 0, 12, "#151621");
    c.lineWidth = 2.3;
    c.strokeStyle = a;
    c.fillStyle = a;
    c.textAlign = "center";
    c.font = "bold 14px Consolas";
    if (type === "shield") c.stroke(new Path2D("M0 -8 L7 0 L0 8 L-7 0 Z"));
    else if (type === "cloak") {
      c.stroke(new Path2D("M-9 0 Q0 -11 9 0 Q0 11 -9 0 M-7 8 L7 -8"));
    } else if (type === "power") c.fillText("×2", 0, 5);
    else
      for (let x of [-7, 0, 7]) {
        line(0, 6, x, -5, a, 2);
        dot(x, -5, 2, a);
      }
    c.restore();
  }
  for (let o of p)
    for (let [k, col, r] of [
      ["shield", "#29cfae", 22],
      ["power", "#ffb641", 25],
      ["prism", "#e28af5", 28],
      ["cloak", "#71c5ff", 31],
    ])
      if (o[k] > 0) {
        c.beginPath();
        c.arc(
          o.x,
          o.y,
          r,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * o[k]) / (o.spans[k] || 10),
        );
        c.strokeStyle = col;
        c.lineWidth = 3;
        c.stroke();
      }
  p.forEach(({ x, y, angle, hp, vx, vy, locked, cloak }, i) => {
    let a = C[5 + i];
    c.save();
    c.translate(x, y);
    if (cloak && hp) {
      c.globalAlpha = 0.32;
    }
    if (!hp) {
      for (let k = 0; k < 12; k++) {
        c.rotate(0.524);
        line(8, 0, 26 + (k % 3) * 4, 0, a, 3);
      }
      c.restore();
      return;
    }
    c.save();
    c.rotate(Math.hypot(vx, vy) > 1 ? Math.atan2(vy, vx) : angle);
    for (let k of [-13, 13]) {
      box(-17, k - 4, 34, 8, "#101420");
      for (let t = -15; t < 16; t += 5) box(t, k - 3, 3, 6, C[4]);
    }
    box(-15, -10, 30, 20, a);
    box(-12, -8, 7, 16, "#0005");
    c.restore();
    c.rotate(angle);
    box(0, -5, 27, 10, "#101420");
    box(0, -3, 26, 6, a);
    dot(0, 0, 11, "#111723");
    dot(0, 0, 9, a);
    dot(-2, 0, 4, "#0005");
    c.restore();
    box(x - 17, y < 32 ? y + 23 : y - 27, 34, 4, "#080b10");
    box(
      x - 17,
      y < 32 ? y + 23 : y - 27,
      (34 * hp) / 100,
      4,
      locked ? C[9] : a,
    );
  });
  for (let b of balls) {
    let a = C[5 + b.owner];
    line(b.x, b.y, b.x - b.vx * 0.045, b.y - b.vy * 0.045, a + "99", 4);
    dot(b.x, b.y, 5, a);
    dot(b.x, b.y, 2, "white");
  }
}
