// Escenarios retro 16-bit (640x360) inspirados en las fotos de Los Farsantes Kombat

export const STAGES = [
  { id: "vereda", name: "LA VEREDA" },
  { id: "pileta", name: "LA PILETA" },
  { id: "patio", name: "EL PATIO" },
];

export const GROUND_Y = 312;

export function drawStage(ctx, stageId, t, w, h) {
  if (stageId === "pileta") {
    drawPoolStage(ctx, t, w, h);
  } else if (stageId === "patio") {
    drawPatioStage(ctx, t, w, h);
  } else {
    drawVeredaStage(ctx, t, w, h);
  }
}

function drawSky(ctx, w, h, top, mid, bot, t, stars = 36) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < stars; i++) {
    const sx = (i * 97 + 23) % w;
    const sy = (i * 53 + 13) % Math.floor(h * 0.42);
    const twinkle = Math.sin(t * 2.4 + i * 1.9) > 0.2;
    ctx.fillStyle = twinkle ? "#fff8d6" : "#7e86b8";
    ctx.fillRect(sx, sy, twinkle ? 2 : 1, twinkle ? 2 : 1);
  }
}

function drawVeredaStage(ctx, t, w, h) {
  drawSky(ctx, w, h, "#090e24", "#172047", "#382c59", t, 44);

  // Crescent Moon
  ctx.fillStyle = "#fff4c2";
  ctx.beginPath();
  ctx.arc(528, 52, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0e1532";
  ctx.beginPath();
  ctx.arc(538, 47, 19, 0, Math.PI * 2);
  ctx.fill();

  // Neighborhood houses silhouette
  const houses = [
    [20, 148, 120, 118, "#25223b"],
    [156, 122, 160, 144, "#2d2745"],
    [340, 136, 134, 130, "#232038"],
    [492, 128, 132, 138, "#2b2642"],
  ];
  for (const [x, y, bw, bh, c] of houses) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = "#19152a";
    ctx.fillRect(x - 4, y - 6, bw + 8, 8);
  }

  // Warm glowing windows
  const wins = [
    [42, 170], [82, 170], [186, 148], [228, 148], [270, 148],
    [372, 162], [420, 162], [520, 154], [568, 154],
  ];
  for (const [wx, wy] of wins) {
    ctx.fillStyle = "#141020";
    ctx.fillRect(wx, wy, 18, 24);
    ctx.fillStyle = (wx + wy) % 3 === 0 ? "#ffb954" : "#3a4970";
    ctx.fillRect(wx + 3, wy + 3, 12, 18);
  }

  // Parked retro car behind iron fence (inspired by Tossi photo)
  ctx.fillStyle = "#c9ced9";
  ctx.fillRect(408, 224, 124, 30);
  ctx.fillStyle = "#e2e6f0";
  ctx.fillRect(426, 202, 80, 24);
  ctx.fillStyle = "#263559";
  ctx.fillRect(434, 208, 28, 16);
  ctx.fillRect(468, 208, 30, 16);
  ctx.fillStyle = "#14141c";
  ctx.beginPath();
  ctx.arc(432, 256, 13, 0, Math.PI * 2);
  ctx.arc(508, 256, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff3b5c";
  ctx.fillRect(404, 234, 6, 8);

  // Low brick curb wall + iron fence
  ctx.fillStyle = "#544c59";
  ctx.fillRect(0, 244, w, 28);
  ctx.fillStyle = "#12121a";
  for (let x = 0; x < w; x += 16) {
    ctx.fillRect(x, 166, 3, 80);
    ctx.beginPath();
    ctx.moveTo(x - 3, 166);
    ctx.lineTo(x + 1.5, 152);
    ctx.lineTo(x + 6, 166);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(0, 178, w, 3);
  ctx.fillRect(0, 228, w, 3);

  // Street lamp with volumetric cone glow
  const lx = 318;
  ctx.fillStyle = "#1b1926";
  ctx.fillRect(lx, 58, 5, 214);
  ctx.fillRect(lx - 14, 54, 33, 8);
  const pulse = 0.14 + Math.sin(t * 3.5) * 0.025;
  const cone = ctx.createLinearGradient(0, 62, 0, GROUND_Y + 18);
  cone.addColorStop(0, `rgba(255, 222, 130, ${pulse * 1.9})`);
  cone.addColorStop(1, "rgba(255, 222, 130, 0)");
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(lx - 8, 62);
  ctx.lineTo(lx + 12, 62);
  ctx.lineTo(lx + 150, GROUND_Y + 20);
  ctx.lineTo(lx - 144, GROUND_Y + 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff4b8";
  ctx.fillRect(lx - 9, 58, 23, 7);

  // Sidewalk & street floor
  ctx.fillStyle = "#524c5c";
  ctx.fillRect(0, 272, w, 40);
  ctx.fillStyle = "#3a3545";
  for (let x = 0; x < w; x += 54) {
    ctx.fillRect(x, 272, 2, 40);
  }
  ctx.fillStyle = "#857e94";
  ctx.fillRect(0, GROUND_Y, w, 6);
  ctx.fillStyle = "#262330";
  ctx.fillRect(0, GROUND_Y + 6, w, h - GROUND_Y - 6);
  ctx.fillStyle = "#e0c248";
  for (let x = 0; x < w; x += 72) {
    ctx.fillRect(x, GROUND_Y + 28, 36, 5);
  }
}

function drawPoolStage(ctx, t, w, h) {
  drawSky(ctx, w, h, "#061524", "#0e2940", "#184259", t, 46);

  const trees = [
    [52, 198, 96], [150, 184, 118], [260, 206, 86], [472, 186, 112], [584, 196, 98],
  ];
  for (const [tx, ty, r] of trees) {
    ctx.fillStyle = "#0e261d";
    ctx.beginPath();
    ctx.arc(tx, ty - 20, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#16382b";
    ctx.beginPath();
    ctx.arc(tx - 8, ty - 28, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }

  // Quincho / gazebo
  ctx.fillStyle = "#261b17";
  ctx.fillRect(290, 166, 178, 86);
  ctx.fillStyle = "#3f2d24";
  ctx.beginPath();
  ctx.moveTo(274, 168);
  ctx.lineTo(379, 126);
  ctx.lineTo(484, 168);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1a120f";
  ctx.fillRect(300, 168, 7, 84);
  ctx.fillRect(452, 168, 7, 84);
  const qg = ctx.createRadialGradient(379, 202, 8, 379, 202, 74);
  qg.addColorStop(0, "rgba(255, 192, 92, 0.35)");
  qg.addColorStop(1, "rgba(255, 192, 92, 0)");
  ctx.fillStyle = qg;
  ctx.fillRect(300, 168, 160, 84);

  // String lights
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 20) {
    const sag = Math.sin((x / w) * Math.PI) * 28;
    if (x === 0) ctx.moveTo(x, 118 + sag);
    else ctx.lineTo(x, 118 + sag);
  }
  ctx.stroke();
  for (let x = 24; x < w - 18; x += 36) {
    const sag = Math.sin((x / w) * Math.PI) * 28;
    const glow = Math.sin(t * 3 + x * 0.1) > -0.3;
    ctx.fillStyle = glow ? "#ffe885" : "#806b34";
    ctx.beginPath();
    ctx.arc(x, 118 + sag, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#1f3d29";
  ctx.fillRect(0, 240, w, 16);

  const wg = ctx.createLinearGradient(0, 256, 0, 304);
  wg.addColorStop(0, "#14728a");
  wg.addColorStop(1, "#0d4a5e");
  ctx.fillStyle = wg;
  ctx.fillRect(0, 256, w, 48);
  ctx.fillStyle = "rgba(110, 232, 255, 0.45)";
  for (let i = 0; i < 34; i++) {
    const rx = ((i * 43 + t * 28) % (w + 40)) - 20;
    const ry = 262 + (i % 5) * 8;
    ctx.fillRect(rx, ry, 20 + (i % 3) * 8, 2);
  }

  ctx.fillStyle = "#e0d0aa";
  ctx.fillRect(0, 304, w, 10);
  ctx.fillStyle = "#bda77c";
  ctx.fillRect(0, GROUND_Y, w, h - GROUND_Y);
  ctx.fillStyle = "#94805c";
  for (let x = 0; x < w; x += 42) {
    ctx.fillRect(x, GROUND_Y, 2, h - GROUND_Y);
  }
}

function drawPatioStage(ctx, t, w, h) {
  drawSky(ctx, w, h, "#0d0f24", "#1b1f3d", "#2c294f", t, 36);

  const wallTop = 132;
  ctx.fillStyle = "#5c2e22";
  ctx.fillRect(0, wallTop, w, 146);
  for (let y = wallTop; y < 278; y += 12) {
    const off = ((y - wallTop) / 12) % 2 === 0 ? 0 : 14;
    for (let x = -14; x < w + 14; x += 28) {
      ctx.fillStyle = (x + y) % 5 === 0 ? "#733b2b" : "#592b1f";
      ctx.fillRect(x + off, y, 25, 10);
    }
  }
  for (const cx of [112, 314, 516]) {
    ctx.fillStyle = "#6c6e78";
    ctx.fillRect(cx, wallTop - 10, 18, 156);
    ctx.fillStyle = "#8a8c96";
    ctx.fillRect(cx + 3, wallTop - 10, 4, 156);
  }

  const balloons = [
    { x: 56, y: 152, c: "#1d1d26" },
    { x: 78, y: 162, c: "#bfc5d1" },
    { x: 46, y: 170, c: "#f0f3f8" },
    { x: 572, y: 150, c: "#1d1d26" },
    { x: 594, y: 164, c: "#bfc5d1" },
    { x: 556, y: 170, c: "#ffd447" },
  ];
  balloons.forEach((b, i) => {
    const by = b.y + Math.sin(t * 2.2 + i) * 4;
    ctx.strokeStyle = "#484857";
    ctx.beginPath();
    ctx.moveTo(b.x, by + 12);
    ctx.lineTo(b.x, by + 40);
    ctx.stroke();
    ctx.fillStyle = b.c;
    ctx.beginPath();
    ctx.ellipse(b.x, by, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.arc(b.x - 4, by - 5, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  for (const plx of [190, 434]) {
    ctx.fillStyle = "#8a4830";
    ctx.fillRect(plx, 250, 22, 24);
    ctx.fillStyle = "#2d7d44";
    ctx.fillRect(plx + 3, 226, 7, 24);
    ctx.fillStyle = "#3ca35a";
    ctx.fillRect(plx + 12, 220, 7, 30);
    ctx.fillStyle = "#1f592f";
    ctx.fillRect(plx + 7, 214, 8, 36);
  }

  ctx.fillStyle = "#4d4c54";
  ctx.fillRect(0, 276, w, 36);
  ctx.fillStyle = "#393842";
  ctx.fillRect(0, GROUND_Y, w, h - GROUND_Y);
  ctx.fillStyle = "#706e7a";
  ctx.fillRect(0, 276, w, 3);
  ctx.fillStyle = "#2c2b36";
  for (let x = 0; x < w; x += 64) {
    ctx.fillRect(x, 276, 2, h - 276);
  }
}
