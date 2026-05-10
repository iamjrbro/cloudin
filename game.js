// ============================================================
//  CLOUD RUNNER — game.js
//  Analista de Cloud v2.0
// ============================================================

const canvas = document.getElementById('game');
const ctx    = canvas.getContext('2d');
a
// ── CONSTANTS ────────────────────────────────────────────────
const W          = 900;
const H          = 380;a
const GROUND     = H - 60;
const GRAVITY    = 0.6;
const JUMP_POWER = -14;
const BASE_SPEED = 5;

// ── STATE ────────────────────────────────────────────────────
let state          = 'intro';   // 'intro' | 'playing' | 'dead'
let score          = 0;
let hiScore        = 0;
let speed          = BASE_SPEED;
let frame          = 0;
let shields        = 3;
let shieldCooldown = 0;
let doubleJumpAvail = true;

// ── PLAYER ───────────────────────────────────────────────────
const player = {
  x: 100, y: GROUND,
  w: 38,  h: 52,
  vy: 0,
  onGround:  true,
  dashTimer: 0,
  invincible: 0,
  runFrame:  0,
  runTick:   0,
};

// ── ENTITY POOLS ─────────────────────────────────────────────
let obstacles        = [];
let powerups         = [];
let particles        = [];
let backgroundClouds = [];
let dataPackets      = [];
let dustParticles    = [];

// ── TIMERS ───────────────────────────────────────────────────
let obstacleTimer    = 0;
let obstacleInterval = 90;
let powerupTimer     = 0;
let powerupInterval  = 300;
let messageTimer     = 0;
let messageText      = '';

// ── OBSTACLE / POWERUP TYPES ─────────────────────────────────
const OBSTACLE_TYPES = [
  { label: '403',  color: '#ff4466', glow: '#ff004488', w: 30, h: 55, desc: 'FORBIDDEN'    },
  { label: '500',  color: '#ff6622', glow: '#ff330044', w: 35, h: 60, desc: 'SERVER ERROR' },
  { label: 'DDOS', color: '#ff2288', glow: '#ff008844', w: 28, h: 48, desc: 'ATTACK'       },
  { label: 'BUG',  color: '#cc44ff', glow: '#8800ff44', w: 32, h: 52, desc: 'BUG'          },
  { label: '404',  color: '#ffaa00', glow: '#ff880044', w: 30, h: 55, desc: 'NOT FOUND'    },
];

const POWERUP_TYPES = [
  { label: '⚡', text: 'BOOST',  color: '#ffdd00', effect: 'boost'  },
  { label: '🛡', text: 'SHIELD', color: '#ff85b8', effect: 'shield' },
  { label: '☁',  text: 'CLOUD+', color: '#ffb347', effect: 'points' },
];

// ── UTILITIES ────────────────────────────────────────────────
function rand(a, b)  { return a + Math.random() * (b - a); }
function randi(a, b) { return Math.floor(rand(a, b + 1)); }
function lerp(a, b, t) { return a + (b - a) * t; }

function emit(x, y, color, n = 8, opts = {}) {
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd   = rand(opts.minSpd || 1, opts.maxSpd || 4);
    particles.push({
      x, y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - (opts.upBias || 1),
      life: 1,
      decay: rand(0.02, 0.05),
      size: rand(opts.minSz || 2, opts.maxSz || 5),
      color,
      gravity: opts.gravity ?? 0.1,
    });
  }
}

function showMessage(text) {
  messageText  = text;
  messageTimer = 80;
}

// ── INIT BACKGROUND ──────────────────────────────────────────
function initBackground() {
  // Parallax background clouds
  backgroundClouds = [];
  for (let i = 0; i < 6; i++) {
    backgroundClouds.push({
      x: Math.random() * W * 1.5,
      y: 30 + Math.random() * 100,
      scale: 0.5 + Math.random() * 1.0,
      speed: 0.4 + Math.random() * 0.5,
      alpha: 0.08 + Math.random() * 0.12,
    });
  }
  // Floating dust particles
  dustParticles = [];
  for (let i = 0; i < 40; i++) {
    dustParticles.push({
      x:     Math.random() * W,
      y:     Math.random() * H,
      r:     0.6 + Math.random() * 1.4,
      vx:    rand(-0.15, 0.15),
      vy:   -rand(0.1, 0.3),
      alpha: 0.2 + Math.random() * 0.4,
    });
  }
}

// ── SPAWN ────────────────────────────────────────────────────
function spawnObstacle() {
  const type = OBSTACLE_TYPES[randi(0, OBSTACLE_TYPES.length - 1)];
  const tall = Math.random() < 0.25;
  const low  = Math.random() < 0.2 && !tall;
  obstacles.push({
    x: W + 20,
    y: tall ? GROUND - type.h - 60 : (low ? GROUND - 28 : GROUND - type.h + 14),
    w: type.w,
    h: tall ? type.h + 60 : type.h,
    speed,
    type,
    pulse: 0,
  });
}

function spawnPowerup() {
  const type = POWERUP_TYPES[randi(0, POWERUP_TYPES.length - 1)];
  powerups.push({
    x: W + 20,
    y: GROUND - 70 - Math.random() * 50,
    w: 28, h: 28,
    speed,
    type,
    bob: Math.random() * Math.PI * 2,
  });
}

function spawnDataPacket() {
  dataPackets.push({
    x:     W,
    y:     rand(40, GROUND - 40),
    vx:   -rand(2, 4),
    vy:    rand(-0.5, 0.5),
    size:  rand(4, 8),
    life:  1,
    decay: 0.005,
    color: Math.random() < 0.5 ? '#ff85b8' : '#ffb347',
  });
}

// ── COLLISION ────────────────────────────────────────────────
function collide(a, b) {
  const m = 8;
  return (
    a.x + m < b.x + b.w - m &&
    a.x + a.w - m > b.x + m &&
    a.y + m < b.y + b.h - m &&
    a.y + a.h - m > b.y + m
  );
}

// ── HELPERS ──────────────────────────────────────────────────
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r);
  c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h);
  c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r);
  c.arcTo(x, y, x + r, y, r);
  c.closePath();
}

function drawCloudShape(cx, x, y, scale, color) {
  cx.fillStyle = color;
  cx.beginPath();
  cx.arc(x,             y,             22 * scale, 0, Math.PI * 2);
  cx.arc(x + 28*scale,  y -  8*scale,  28 * scale, 0, Math.PI * 2);
  cx.arc(x + 58*scale,  y,             22 * scale, 0, Math.PI * 2);
  cx.arc(x + 18*scale,  y +  8*scale,  18 * scale, 0, Math.PI * 2);
  cx.arc(x + 42*scale,  y +  8*scale,  18 * scale, 0, Math.PI * 2);
  cx.fill();
}

// ── DRAW: BACKGROUND ─────────────────────────────────────────
function drawBackground() {
  // Sky gradient – sunset
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0,    '#1a0530');
  sky.addColorStop(0.25, '#7d1f5e');
  sky.addColorStop(0.55, '#e8476a');
  sky.addColorStop(0.78, '#f9a05e');
  sky.addColorStop(1,    '#ffd68a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun halo
  const sunX = W * 0.72, sunY = GROUND + player.h - 2;
  const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 140);
  halo.addColorStop(0,   'rgba(255,220,100,0.55)');
  halo.addColorStop(0.3, 'rgba(255,140, 60,0.22)');
  halo.addColorStop(1,   'rgba(255, 80,120,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // Sun disk
  ctx.save();
  ctx.shadowColor = '#ffe080'; ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(sunX, sunY + 8, 28, 0, Math.PI * 2);
  const disk = ctx.createRadialGradient(sunX, sunY+8, 0, sunX, sunY+8, 28);
  disk.addColorStop(0,   '#fffbe0');
  disk.addColorStop(0.5, '#ffcc44');
  disk.addColorStop(1,   '#ff8822');
  ctx.fillStyle = disk;
  ctx.fill();
  ctx.restore();

  // Light rays
  ctx.save();
  ctx.globalAlpha = 0.065;
  for (let r = 0; r < 8; r++) {
    const angle = (r / 8) * Math.PI - Math.PI/2 + (frame * 0.003);
    ctx.strokeStyle = '#ffe8a0'; ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY + 8);
    ctx.lineTo(sunX + Math.cos(angle)*400, sunY + 8 + Math.sin(angle)*400);
    ctx.stroke();
  }
  ctx.restore();

  // Parallax clouds (warm tinted)
  backgroundClouds.forEach(c => {
    if (state === 'playing') c.x -= c.speed;
    if (c.x < -200) { c.x = W + 100; c.y = 30 + Math.random()*100; }
    const pct = c.y / (H * 0.5);
    const r   = Math.round(lerp(220, 255, pct));
    const g   = Math.round(lerp(120, 200, pct));
    const b   = Math.round(lerp(160, 180, pct));
    drawCloudShape(ctx, c.x, c.y, c.scale, `rgba(${r},${g},${b},${c.alpha*1.8})`);
  });

  // Floating dust
  dustParticles.forEach(dp => {
    if (state === 'playing') {
      dp.x += dp.vx; dp.y += dp.vy;
      if (dp.y < -4) { dp.y = H + 4; dp.x = Math.random()*W; }
      if (dp.x < -4) dp.x = W + 4;
      if (dp.x > W + 4) dp.x = -4;
    }
    ctx.save();
    ctx.globalAlpha = dp.alpha;
    ctx.fillStyle   = '#ffeebb';
    ctx.shadowColor = '#ffcc66'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(dp.x, dp.y, dp.r, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  });

  // Silhouette hills
  ctx.save();
  ctx.fillStyle = 'rgba(80,20,60,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, GROUND + player.h - 10);
  ctx.bezierCurveTo(100, GROUND-60,  200, GROUND-40,  320, GROUND-80);
  ctx.bezierCurveTo(440, GROUND-110, 530, GROUND-50,  640, GROUND-70);
  ctx.bezierCurveTo(760, GROUND-90,  860, GROUND-40,  W,   GROUND-30);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ── DRAW: FLOOR ──────────────────────────────────────────────
function drawFloor() {
  const baseY  = GROUND + player.h;
  const gridOff = (frame * (state === 'playing' ? speed : 0)) % 60;

  // Glow line
  ctx.shadowColor = '#ff85b8'; ctx.shadowBlur = 14;
  ctx.strokeStyle = '#ffb3cc'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, baseY); ctx.lineTo(W, baseY);
  ctx.stroke(); ctx.shadowBlur = 0;

  // Perspective grid
  ctx.strokeStyle = 'rgba(255,150,120,0.09)'; ctx.lineWidth = 1;
  for (let gx = -gridOff; gx < W; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, baseY);
    ctx.lineTo(lerp(gx, W/2, 0.6), baseY + 50);
    ctx.stroke();
  }

  // Floor fill
  const fg = ctx.createLinearGradient(0, baseY, 0, H);
  fg.addColorStop(0, 'rgba(80,20,50,0.75)');
  fg.addColorStop(1, 'rgba(30,5,20,0.95)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, baseY, W, H - baseY);
}

// ── DRAW: PLAYER ─────────────────────────────────────────────
function drawPlayer() {
  const p = player;
  // Blink when invincible
  if (p.invincible > 0 && Math.floor(frame/4) % 2 === 0) return;

  ctx.save();

  // Ground shadow
  ctx.fillStyle = 'rgba(255,133,184,0.18)';
  ctx.beginPath();
  ctx.ellipse(p.x + p.w/2, GROUND + p.h + 4, p.w*0.4, 6, 0, 0, Math.PI*2);
  ctx.fill();

  // Glow
  ctx.shadowColor = p.dashTimer > 0 ? '#ffdd00' : '#ff85b8';
  ctx.shadowBlur  = p.dashTimer > 0 ? 20 : 8;

  const px = p.x, py = p.y;
  const runPhase = Math.floor(p.runFrame / 8) % 4;
  const legOff   = p.onGround ? [0,-4,0,-4][runPhase] : 0;
  const leg2Off  = p.onGround ? [-4,0,-4,0][runPhase] : 0;

  // Head
  ctx.fillStyle = '#ff99bb'; ctx.fillRect(px+6,  py,    26, 18);
  // Hair
  ctx.fillStyle = '#cc3366'; ctx.fillRect(px+4,  py,    28,  8);
  ctx.fillRect(px+4, py+8, 6, 10);
  // Face
  ctx.fillStyle = '#ffd0a0'; ctx.fillRect(px+10, py+8,  20, 14);
  // Eyes
  ctx.fillStyle = '#003366';
  ctx.fillRect(px+13, py+13, 4, 4);
  ctx.fillRect(px+22, py+13, 4, 4);
  // Glasses
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.5;
  ctx.strokeRect(px+12, py+12, 6, 5);
  ctx.strokeRect(px+21, py+12, 6, 5);
  ctx.beginPath(); ctx.moveTo(px+18,py+14); ctx.lineTo(px+21,py+14); ctx.stroke();
  ctx.shadowColor = p.dashTimer > 0 ? '#ffdd00' : '#ff85b8';
  ctx.shadowBlur  = p.dashTimer > 0 ? 20 : 8;
  // Shirt
  ctx.fillStyle = '#7d1f5e'; ctx.fillRect(px+6, py+22, 26, 18);
  // Cloud icon
  ctx.fillStyle = '#ffb3cc';
  ctx.beginPath();
  ctx.arc(px+16, py+30, 4, 0, Math.PI*2);
  ctx.arc(px+21, py+28, 5, 0, Math.PI*2);
  ctx.arc(px+26, py+30, 4, 0, Math.PI*2);
  ctx.fill();
  // Pants
  ctx.fillStyle = '#1a2a4a';
  ctx.fillRect(px+6,  py+40, 12, 14);
  ctx.fillRect(px+20, py+40, 12, 14);
  // Legs
  ctx.fillStyle = '#ffd0a0';
  ctx.fillRect(px+7,  py+44,          10, 10 + legOff);
  ctx.fillRect(px+21, py+44,          10, 10 + leg2Off);
  ctx.fillStyle = '#223355';
  ctx.fillRect(px+7,  py+44+legOff+4, 10, 6);
  ctx.fillRect(px+21, py+44+leg2Off+4,10, 6);

  ctx.shadowBlur = 0;
  ctx.restore();

  // Dash trail
  if (p.dashTimer > 0) {
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.13 * (4 - i);
      ctx.fillStyle   = '#ffdd00';
      ctx.fillRect(p.x - i*12, p.y + 10, p.w, p.h - 20);
    }
    ctx.globalAlpha = 1;
  }
}

// ── DRAW: OBSTACLE ───────────────────────────────────────────
function drawObstacle(o) {
  o.pulse = (o.pulse + 0.08) % (Math.PI * 2);
  ctx.save();
  ctx.shadowColor = o.type.glow;
  ctx.shadowBlur  = 18 + 6 * Math.sin(o.pulse);

  const grad = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y + o.h);
  grad.addColorStop(0, o.type.color + 'cc');
  grad.addColorStop(1, o.type.color + '66');
  ctx.fillStyle = grad;
  ctx.fillRect(o.x, o.y, o.w, o.h);

  ctx.strokeStyle = o.type.color; ctx.lineWidth = 2;
  ctx.strokeRect(o.x, o.y, o.w, o.h);

  ctx.shadowBlur = 0;
  ctx.fillStyle  = '#fff';
  ctx.font       = "bold 10px 'Share Tech Mono'";
  ctx.textAlign  = 'center';
  ctx.fillText(o.type.label, o.x + o.w/2, o.y + o.h/2 - 2);
  ctx.font       = "7px 'Share Tech Mono'";
  ctx.fillStyle  = '#ffffff88';
  ctx.fillText(o.type.desc, o.x + o.w/2, o.y + o.h/2 + 9);

  // Scanlines
  for (let sy = o.y; sy < o.y + o.h; sy += 6) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(o.x, sy, o.w, 2);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

// ── DRAW: POWERUP ────────────────────────────────────────────
function drawPowerup(pu) {
  pu.bob += 0.07;
  const by = Math.sin(pu.bob) * 5;
  ctx.save();
  ctx.shadowColor = pu.type.color; ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(pu.x + pu.w/2, pu.y + pu.h/2 + by, pu.w/2, 0, Math.PI*2);
  ctx.fillStyle   = pu.type.color + '33'; ctx.fill();
  ctx.strokeStyle = pu.type.color; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle   = '#fff';
  ctx.font        = '14px Arial';
  ctx.textAlign   = 'center';
  ctx.fillText(pu.type.label, pu.x + pu.w/2, pu.y + pu.h/2 + by + 5);
  ctx.restore(); ctx.textAlign = 'left';
}

// ── DRAW: PARTICLES ──────────────────────────────────────────
function drawParticles() {
  particles.forEach(p => {
    ctx.save();
    ctx.globalAlpha  = p.life;
    ctx.fillStyle    = p.color;
    ctx.shadowColor  = p.color; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  });
}

function drawDataPackets() {
  dataPackets.forEach(dp => {
    ctx.save();
    ctx.globalAlpha = dp.life * 0.7;
    ctx.fillStyle   = dp.color;
    ctx.shadowColor = dp.color; ctx.shadowBlur = 8;
    ctx.fillRect(dp.x, dp.y, dp.size, dp.size * 0.5);
    ctx.restore();
  });
}

// ── DRAW: FLOATING MESSAGE ───────────────────────────────────
function drawMessage() {
  if (messageTimer <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, messageTimer / 40);
  ctx.font        = "bold 18px 'Orbitron'";
  ctx.fillStyle   = '#ffdd00';
  ctx.shadowColor = '#ffdd00'; ctx.shadowBlur = 20;
  ctx.textAlign   = 'center';
  ctx.fillText(messageText, W/2, GROUND - 80);
  ctx.restore(); ctx.textAlign = 'left';
}

// ── DRAW: INTRO SCREEN ───────────────────────────────────────
function drawIntroScreen() {
  drawBackground(); drawFloor();

  ctx.save();
  ctx.fillStyle = 'rgba(30,5,20,0.90)';
  roundRect(ctx, W/2 - 230, H/2 - 125, 460, 258, 12); ctx.fill();
  ctx.strokeStyle = '#ff85b8'; ctx.lineWidth = 1.5;
  roundRect(ctx, W/2 - 230, H/2 - 125, 460, 258, 12); ctx.stroke();
  ctx.restore();

  ctx.font        = "bold 36px 'Orbitron'";
  ctx.fillStyle   = '#ffb3cc';
  ctx.shadowColor = '#ff85b8'; ctx.shadowBlur = 24;
  ctx.textAlign   = 'center';
  ctx.fillText('☁ CLOUD RUNNER', W/2, H/2 - 65);
  ctx.shadowBlur  = 0;

  ctx.font      = "13px 'Share Tech Mono'";
  ctx.fillStyle = '#ffb347cc';
  ctx.fillText('ANALISTA DE CLOUD — SURVIVAL MODE', W/2, H/2 - 38);

  ctx.fillStyle = '#ffe0ecaa';
  ctx.font      = "11px 'Share Tech Mono'";
  ctx.fillText('Desvie dos erros de servidor que ameaçam sua infra!', W/2, H/2 - 10);

  const controls = [
    ['SPACE / ↑', 'Pular (duplo pulo disponível!)'],
    ['⚡ BOOST',   'Power-up de velocidade'],
    ['🛡 SHIELD',  'Protege de 1 colisão'],
    ['☁ CLOUD+',  'Bônus de pontos'],
  ];
  controls.forEach((c, i) => {
    ctx.font      = "bold 10px 'Orbitron'";
    ctx.fillStyle = '#ffb347';
    ctx.textAlign = 'right';
    ctx.fillText(c[0], W/2 - 8, H/2 + 22 + i * 20);
    ctx.font      = "10px 'Share Tech Mono'";
    ctx.fillStyle = '#ffe0ecaa';
    ctx.textAlign = 'left';
    ctx.fillText(c[1], W/2 + 8, H/2 + 22 + i * 20);
  });

  if (Math.floor(frame/25) % 2 === 0) {
    ctx.font        = "bold 12px 'Orbitron'";
    ctx.fillStyle   = '#fff';
    ctx.textAlign   = 'center';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 10;
    ctx.fillText('[ PRESSIONE SPACE PARA INICIAR ]', W/2, H/2 + 118);
    ctx.shadowBlur  = 0;
  }
  ctx.textAlign = 'left';
}

// ── DRAW: GAME OVER SCREEN ───────────────────────────────────
function drawGameOverScreen() {
  // Semi-transparent overlay
  ctx.fillStyle = 'rgba(10,0,15,0.55)';
  ctx.fillRect(0, 0, W, H);

  // Panel
  ctx.save();
  ctx.fillStyle = 'rgba(20,3,15,0.96)';
  roundRect(ctx, W/2 - 230, H/2 - 115, 460, 240, 12); ctx.fill();
  ctx.strokeStyle = '#ff4466'; ctx.lineWidth = 1.5;
  roundRect(ctx, W/2 - 230, H/2 - 115, 460, 240, 12); ctx.stroke();
  ctx.restore();

  // Title
  ctx.font        = "bold 30px 'Orbitron'";
  ctx.fillStyle   = '#ff4466';
  ctx.shadowColor = '#ff4466'; ctx.shadowBlur = 24;
  ctx.textAlign   = 'center';
  ctx.fillText('💀 SISTEMA DOWN', W/2, H/2 - 62);
  ctx.shadowBlur  = 0;

  // Subtitle
  ctx.font      = "12px 'Share Tech Mono'";
  ctx.fillStyle = '#ff446699';
  ctx.fillText('INCIDENTE DETECTADO — SLA COMPROMETIDO', W/2, H/2 - 36);

  // ── SCORE (centralizado, numa linha só) ──
  const scoreStr  = String(score).padStart(6, '0');
  const hiStr     = String(hiScore).padStart(6, '0');

  ctx.font      = "bold 13px 'Orbitron'";

  // Labels acima
  ctx.fillStyle = '#ff85b888';
  ctx.fillText('SCORE', W/2 - 90, H/2 - 6);
  ctx.fillStyle = '#ffdd0088';
  ctx.fillText('HI-SCORE', W/2 + 70, H/2 - 6);

  // Valores abaixo dos labels
  ctx.font        = "bold 20px 'Orbitron'";
  ctx.fillStyle   = '#ff85b8';
  ctx.shadowColor = '#ff85b8'; ctx.shadowBlur = 10;
  ctx.fillText(scoreStr, W/2 - 90, H/2 + 22);

  ctx.fillStyle   = '#ffdd00';
  ctx.shadowColor = '#ffdd00'; ctx.shadowBlur = 10;
  ctx.fillText(hiStr, W/2 + 70, H/2 + 22);
  ctx.shadowBlur = 0;

  // New record
  if (score > 0 && score >= hiScore) {
    ctx.font        = "bold 11px 'Share Tech Mono'";
    ctx.fillStyle   = '#ffdd00';
    ctx.shadowColor = '#ffdd00'; ctx.shadowBlur = 12;
    ctx.fillText('✦ NOVO RECORDE! ✦', W/2, H/2 + 52);
    ctx.shadowBlur = 0;
  }

  // Restart prompt (blinking)
  if (Math.floor(frame/25) % 2 === 0) {
    ctx.font        = "bold 12px 'Orbitron'";
    ctx.fillStyle   = '#fff';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 10;
    ctx.fillText('[ SPACE — REINICIAR ]', W/2, H/2 + 100);
    ctx.shadowBlur = 0;
  }
  ctx.textAlign = 'left';
}

// ── HUD UPDATE ───────────────────────────────────────────────
function updateHUD() {
  document.getElementById('score-display').textContent = String(score).padStart(4, '0');
  for (let i = 0; i < 3; i++) {
    document.getElementById(`pip${i}`).className =
      'shield-pip' + (i < shields ? '' : ' empty');
  }
  document.getElementById('status-right').textContent =
    `SLA: ${shields > 0 ? '99.9%' : 'CRITICAL'} UPTIME  |  SPEED: ${speed.toFixed(1)}`;
}

// ── RESET ────────────────────────────────────────────────────
function resetGame() {
  score = 0; speed = BASE_SPEED; shields = 3;
  shieldCooldown = 0; doubleJumpAvail = true;
  obstacles = []; powerups = []; particles = []; dataPackets = [];
  obstacleTimer = 0; obstacleInterval = 90;
  powerupTimer  = 0; messageTimer = 0;
  player.y = GROUND; player.vy = 0;
  player.onGround = true; player.dashTimer = 0;
  player.invincible = 0; player.runFrame = 0;
  state = 'playing';
  document.getElementById('status-left').textContent =
    'SPACE / ↑ — JUMP  |  DOUBLE-JUMP AVAILABLE';
}

// ── MAIN LOOP ────────────────────────────────────────────────
function loop() {
  frame++;

  if (state === 'intro') {
    drawIntroScreen();
    requestAnimationFrame(loop);
    return;
  }

  if (state === 'playing') {
    // Score + speed ramp
    if (frame % 6 === 0) {
      score++;
      if (score % 50 === 0) speed = Math.min(14, BASE_SPEED + score / 60);
    }

    // Physics
    player.vy += GRAVITY;
    player.y  += player.vy;
    if (player.y >= GROUND) {
      player.y = GROUND; player.vy = 0;
      player.onGround = true; doubleJumpAvail = true;
    } else {
      player.onGround = false;
    }

    player.runTick++;
    if (player.onGround)  player.runFrame++;
    if (player.dashTimer  > 0) player.dashTimer--;
    if (player.invincible > 0) player.invincible--;
    if (shieldCooldown    > 0) shieldCooldown--;

    // Spawn
    if (++obstacleTimer >= obstacleInterval) {
      obstacleTimer = 0;
      obstacleInterval = Math.max(45, 90 - score / 5);
      spawnObstacle();
    }
    if (++powerupTimer >= powerupInterval) {
      powerupTimer = 0;
      powerupInterval = 250 + randi(0, 100);
      spawnPowerup();
    }
    if (frame % 20 === 0 && Math.random() < 0.4) spawnDataPacket();

    // Obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.x -= player.dashTimer > 0 ? o.speed * 1.6 : o.speed;

      if (collide(player, o) && player.invincible === 0) {
        emit(player.x + player.w/2, player.y + player.h/2, '#ff4466', 16, { maxSpd:5, minSz:3, maxSz:6 });
        emit(player.x + player.w/2, player.y + player.h/2, '#ffffff',  8, { maxSpd:3, upBias:2 });
        if (shields > 0) {
          shields--; shieldCooldown = 60; player.invincible = 80;
          showMessage('🛡 SHIELD ABSORVED!');
          obstacles.splice(i, 1);
        } else {
          state   = 'dead';
          hiScore = Math.max(hiScore, score);
          emit(player.x + player.w/2, player.y + player.h/2, '#ff4466', 30, { maxSpd:7, upBias:3 });
        }
      }
    }
    obstacles = obstacles.filter(o => o.x > -80);

    // Powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
      const pu = powerups[i];
      pu.x -= speed;
      if (collide(player, { x: pu.x, y: pu.y, w: pu.w, h: pu.h })) {
        emit(pu.x + pu.w/2, pu.y + pu.h/2, pu.type.color, 14, { maxSpd:4, upBias:2, minSz:3, maxSz:7 });
        if      (pu.type.effect === 'boost')                { player.dashTimer = 120; showMessage('⚡ BOOST ATIVADO!'); }
        else if (pu.type.effect === 'shield' && shields < 3) { shields = Math.min(3, shields+1); showMessage('🛡 +1 SHIELD!'); }
        else if (pu.type.effect === 'points')               { score += 30; showMessage('☁ +30 CLOUD POINTS!'); }
        powerups.splice(i, 1);
      }
    }
    powerups = powerups.filter(p => p.x > -80);

    // Particles
    particles   = particles.filter(p  => { p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.life -= p.decay; return p.life > 0; });
    dataPackets = dataPackets.filter(dp => { dp.x += dp.vx; dp.y += dp.vy; dp.life -= dp.decay; return dp.life > 0 && dp.x > -20; });

    if (messageTimer > 0) messageTimer--;
  }

  // Draw
  drawBackground();
  drawDataPackets();
  drawFloor();
  obstacles.forEach(drawObstacle);
  powerups.forEach(drawPowerup);
  drawPlayer();
  drawParticles();
  drawMessage();
  if (state === 'dead') drawGameOverScreen();

  updateHUD();
  requestAnimationFrame(loop);
}

// ── INPUT ────────────────────────────────────────────────────
function jump() {
  if (state === 'intro' || state === 'dead') { resetGame(); return; }
  if (player.onGround) {
    player.vy = JUMP_POWER; player.onGround = false;
    emit(player.x + player.w/2, player.y + player.h, '#ff85b8', 6, { maxSpd:2, upBias:-1, gravity:0.05 });
  } else if (doubleJumpAvail) {
    doubleJumpAvail = false;
    player.vy = JUMP_POWER * 0.85;
    emit(player.x + player.w/2, player.y + player.h, '#ffb347', 10, { maxSpd:3, upBias:0, gravity:0.05 });
    showMessage('✦ DOUBLE JUMP!');
    document.getElementById('status-left').textContent = 'DUPLO PULO USADO — AGUARDE ATERRISAGEM';
  }
}

document.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); jump(); }
});
canvas.addEventListener('click', jump);
canvas.addEventListener('touchstart', e => { e.preventDefault(); jump(); }, { passive: false });

// ── MUSIC PLAYER ─────────────────────────────────────────────
(function initMusic() {
  const audio       = new Audio();
  audio.loop        = false;
  let playlist      = [];
  let currentTrack  = 0;
  let isPlaying     = false;

  const fileInput    = document.getElementById('music-file');
  const btnPlay      = document.getElementById('mc-play');
  const btnPrev      = document.getElementById('mc-prev');
  const btnNext      = document.getElementById('mc-next');
  const titleEl      = document.getElementById('music-title');
  const volInput     = document.getElementById('music-vol');
  const progressWrap = document.getElementById('music-progress-wrap');
  const progressFill = document.getElementById('music-progress-fill');

  audio.volume = parseFloat(volInput.value);

  function loadTrack(idx) {
    if (!playlist.length) return;
    audio.src     = playlist[idx].url;
    titleEl.textContent = `♪  ${playlist[idx].name}`;
  }

  function playAudio()  { audio.play().catch(() => {}); isPlaying = true;  btnPlay.textContent = '⏸'; }
  function pauseAudio() { audio.pause();                isPlaying = false; btnPlay.textContent = '▶'; }

  function nextTrack() {
    currentTrack = (currentTrack + 1) % playlist.length;
    loadTrack(currentTrack);
    if (isPlaying) playAudio();
  }

  function prevTrack() {
    currentTrack = (currentTrack - 1 + playlist.length) % playlist.length;
    loadTrack(currentTrack);
    if (isPlaying) playAudio();
  }

  // Try auto-loading song.mp3 from same folder
  fetch('song.mp3', { method: 'HEAD' })
    .then(r => {
      if (r.ok) {
        playlist = [{ name: 'song.mp3 (padrão)', url: 'song.mp3' }];
        loadTrack(0);
        playAudio();
      }
    })
    .catch(() => { /* no song.mp3 found – that's fine */ });

  // File picker (supports multiple files → playlist)
  fileInput.addEventListener('change', e => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    playlist.forEach(t => { if (t.url.startsWith('blob:')) URL.revokeObjectURL(t.url); });
    playlist = files.map(f => ({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) }));
    currentTrack = 0;
    loadTrack(0);
    playAudio();
  });

  btnPlay.addEventListener('click', () => { if (!playlist.length) return; isPlaying ? pauseAudio() : playAudio(); });
  btnNext.addEventListener('click', () => { if (playlist.length > 0) nextTrack(); });
  btnPrev.addEventListener('click', () => { if (playlist.length > 0) prevTrack(); });
  audio.addEventListener('ended',   () => { if (playlist.length > 1) nextTrack(); else { isPlaying = false; btnPlay.textContent = '▶'; } });

  volInput.addEventListener('input', () => { audio.volume = parseFloat(volInput.value); });

  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    progressFill.style.width = (audio.currentTime / audio.duration * 100) + '%';
  });
  progressWrap.addEventListener('click', e => {
    if (!audio.duration) return;
    const rect = progressWrap.getBoundingClientRect();
    audio.currentTime = ((e.clientX - rect.left) / rect.width) * audio.duration;
  });
})();

// ── BOOT ─────────────────────────────────────────────────────
initBackground();
loop();
