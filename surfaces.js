// World-space textures stay anchored to the floor while the simulation uncovers new ground.
const textures = {};
const surfaceColors = {
  lava: { wash:"#ad563a", rim:"#da855b", opacity:.16 },
  ice: { wash:"#4b96a8", rim:"#91c3d2", opacity:.12 },
  storm: { wash:"#8058ac", rim:"#b18ad7", opacity:.15 }
};

function loadMaterials() {
  return Promise.all(Object.entries(materialData).map(async ([name,url]) => {
    const img = new Image();
    if (musicData === null && location.protocol !== "file:") img.crossOrigin = "anonymous";
    img.fetchPriority = "low";
    img.src = url;
    try {
      await img.decode();
      textures[name] = img;
      if (name === "rock") cached = null;
      draw(world.map,frame);
    } catch (err) {
      console.warn("地表材质加载失败", name, err);
    }
  }));
}

function drawBedrock(c,theme,rng) {
  c.save();
  if (textures.rock) {
    c.globalAlpha = .31;
    c.globalCompositeOperation = "soft-light";
    c.drawImage(textures.rock,0,0,960,540);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = .09;
    c.drawImage(textures.rock,0,0,960,540);
    c.globalAlpha = 1;
  }
  const light = c.createRadialGradient(475,236,40,480,250,505);
  light.addColorStop(0,theme.trim+"12");
  light.addColorStop(1,theme.trim+"00");
  rect(c,0,0,960,540,light);
  c.translate(480,270);
  for(let i=0;i<96;i++) {
    c.rotate(tau/96);
    const major = i%12 === 0;
    line(c,0,91,0,major ? 100 : 94,theme.trim+(major?"55":"2c"),major?2:1);
    if(major) circle(c,0,0,83,theme.trim+"3b",1.6,.07,Math.PI/4-.14);
  }
  c.restore();
  for (let i=0;i<1400;i++) {
    const x=rng()*960,y=rng()*540;
    rect(c,x,y,1+rng()*1.6,.75,rng()>.5?"#ebeada22":"#05060565");
  }
}

function zoneOutline(z) {
  const path = new Path2D();
  if(z.poly?.length) {
    path.moveTo(...z.poly[0]);
    for(let i=1;i<z.poly.length;i++) path.lineTo(...z.poly[i]);
    path.closePath();
  } else path.rect(z.x,z.y,z.w,z.h);
  return path;
}

// One quiet wash per element, even where several skill pools coincide.
// Source-over mixing lets the underlying floor, markings and other surfaces show through.
function drawDynamicZones(c,zones) {
  c.save();
  c.lineJoin="round";
  for (const [type,palette] of Object.entries(surfaceColors)) {
    const active=zones.filter(z=>z.type===type);
    if (!active.length) continue;
    const path=new Path2D();
    for(const z of active) path.addPath(zoneOutline(z));
    c.save();
    c.clip(path);
    c.globalAlpha=.135;
    rect(c,0,0,960,540,palette.wash);
    if(textures[type]) {
      c.globalAlpha=palette.opacity;
      c.drawImage(textures[type],0,0,960,540);
    }
    c.restore();
    c.globalAlpha=.30;
    c.lineWidth=.85;
    c.strokeStyle=palette.rim;
    c.stroke(path);
  }
  c.restore();
}
