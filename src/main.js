import { FIGHTERS } from "./fighters.js";
import { preloadFighterAssets, drawFighterSprite, drawPortrait, propImages, cfkFrames } from "./sprites.js";
import { STAGES, GROUND_Y, drawStage } from "./stages.js";
import { audio } from "./audio.js";

preloadFighterAssets();

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = "high";

const W = canvas.width; // 640
const H = canvas.height; // 360
const GRAVITY = 0.54;
const STAGE_LEFT = 42;
const STAGE_RIGHT = W - 42;
const MAX_ULTI = 100;

// Toolbar buttons
const btnCrt = document.getElementById("btn-crt");
const btnBgm = document.getElementById("btn-bgm");
const btnSfx = document.getElementById("btn-sfx");
const btnFull = document.getElementById("btn-fullscreen");
const crtOverlay = document.getElementById("crt-overlay");
const screenFrame = document.getElementById("screen-frame");

btnCrt.addEventListener("click", () => {
  const off = crtOverlay.classList.toggle("off");
  btnCrt.classList.toggle("active", !off);
  btnCrt.textContent = off ? "CRT: OFF" : "CRT: ON";
});
btnBgm.addEventListener("click", () => {
  const next = !audio.bgmEnabled;
  audio.setBgm(next);
  btnBgm.classList.toggle("active", next);
  btnBgm.textContent = next ? "MUSICA: ON" : "MUSICA: OFF";
});
btnSfx.addEventListener("click", () => {
  const next = !audio.sfxEnabled;
  audio.setSfx(next);
  btnSfx.classList.toggle("active", next);
  btnSfx.textContent = next ? "SFX: ON" : "SFX: OFF";
});
btnFull.addEventListener("click", () => {
  if (!document.fullscreenElement) screenFrame.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});

// Input tracking
const keys = {};
const justPressed = {};
window.addEventListener("keydown", (e) => {
  const code = e.code;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
    e.preventDefault();
  }
  if (!keys[code]) justPressed[code] = true;
  keys[code] = true;
  audio.ensureCtx();
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});
function consumeKey(code) {
  if (justPressed[code]) {
    justPressed[code] = false;
    return true;
  }
  return false;
}
function clearJustPressed() {
  for (const k in justPressed) justPressed[k] = false;
}

// Game state
let state = "TITLE";
let time = 0;
let stateTimer = 0;
let gameMode = "1P";
let difficulty = "NORMAL";
const DIFFS = ["FACIL", "NORMAL", "PICANTE"];

let p1Idx = 3; // Pancho default so it's instant fun!
let p2Idx = 4; // Saimon
let stageIdx = 0;
let p1Confirmed = false;
let p2Confirmed = false;

let roundNum = 1;
let roundTime = 99;
let roundTimeAcc = 0;
let p1Wins = 0;
let p2Wins = 0;

let p1 = null;
let p2 = null;
let projectiles = [];
let particles = [];
let popups = [];
let afterimages = []; // ghost trails for dashes, uppercuts, kicks, and ultis
let summons = []; // co-op summoned allies (e.g. Nacho's ULTI!)
let scheduledEvents = []; // delayed multi-hit / second vehicle pass!
let speechBanner = null; // { fighter, speaker, text, color, timer, maxTimer }
let ultiCinemaTimer = 0; // locks both players during ULTI animation so it plays smoothly!
let isPaused = false;
let pauseIdx = 0;
const PAUSE_ITEMS = ["CONTINUAR", "REINICIAR PELEA", "PERSONAJES", "MENU PRINCIPAL"];

let hitstop = 0;
let shakeTime = 0;
let shakeAmp = 0;
let flashAlpha = 0;
let flashColor = "#ffffff";
let ultiFreeze = null;
let roundWinner = null;
let roundEndReason = "K.O.!";
let matchWinner = null;

function makeFighter(template, x, facing, playerNum) {
  return {
    playerNum,
    data: template,
    x,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing,
    hp: template.stats.hp,
    maxHp: template.stats.hp,
    ulti: 50, // empieza con 50% para que puedas probar las ultis enseguida!
    ultiReadyNotified: false,
    ultiFormTimer: 0,
    anim: "idle",
    actionTimer: 0,
    actionCooldown: 0,
    attackHit: false,
    attackType: null,
    hurtTimer: 0,
    koProgress: 0,
    blockActive: false,
    combo: 0,
    comboTimer: 0,
    chainStep: 0,
    chainWindow: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDir: 0,
    aiTimer: 0,
    aiAction: "idle",
  };
}

function addShake(amp, dur) {
  shakeAmp = Math.max(shakeAmp, amp);
  shakeTime = Math.max(shakeTime, dur);
}

function spawnParticles(x, y, color, count = 10, speed = 4.2, gravity = 0.14) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.35 + Math.random() * 0.85) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 1.3,
      life: 18 + Math.random() * 18,
      maxLife: 36,
      size: Math.random() > 0.5 ? 3 : 6,
      color,
      gravity,
    });
  }
}

function spawnPopup(x, y, text, color = "#ffcc33", scale = 1) {
  popups.push({ x, y, text, color, scale, life: 48 });
}

function showSpeech(fighter, text, color = "#ffcc33", dur = 4.6) {
  speechBanner = { fighter, speaker: fighter.name, text, color, timer: dur, maxTimer: dur };
}

function schedule(delaySec, fn) {
  scheduledEvents.push({ timer: delaySec, fn });
}

function drawText(text, x, y, size = 12, color = "#ffffff", align = "center", shadow = "#000000") {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (shadow) {
    ctx.fillStyle = shadow;
    ctx.fillText(text, Math.round(x + 2), Math.round(y + 2));
  }
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
}

function startMatch() {
  p1Wins = 0;
  p2Wins = 0;
  roundNum = 1;
  matchWinner = null;
  state = "VS_SPLASH";
  stateTimer = 2.1;
  audio.menuSelect();
}

function startRound() {
  p1 = makeFighter(FIGHTERS[p1Idx], 168, 1, 1);
  p2 = makeFighter(FIGHTERS[p2Idx], W - 168, -1, 2);
  projectiles = [];
  particles = [];
  popups = [];
  afterimages = [];
  summons = [];
  scheduledEvents = [];
  speechBanner = null;
  roundTime = 99;
  roundTimeAcc = 0;
  roundWinner = null;
  ultiFreeze = null;
  state = "ROUND_INTRO";
  stateTimer = 1.65;
  audio.roundBell();
}

function pickQuote(fighter) {
  const qs = fighter.ulti.quotes || [fighter.ulti.tagline];
  return qs[Math.floor(Math.random() * qs.length)];
}

function triggerUlti(caster, target) {
  const quote = pickQuote(caster.data);
  caster.ulti = 0;
  caster.ultiReadyNotified = false;
  caster.anim = "ulti";
  caster.attackType = "ulti";
  caster.actionTimer = 0.72;
  caster.actionCooldown = 0.85;
  caster.attackHit = false;
  caster.vx = 0;
  caster.ultiFormTimer = ["saimon", "pancho", "boffa", "ceru"].includes(caster.data.id) ? 7.0 : 5.0;

  if (caster.data.id === "saimon") {
    // Shirt explodes into flying navy/grey fabric shards!
    spawnParticles(caster.x, caster.y - 84, "#1b2840", 16, 6.2, 0.2);
    spawnParticles(caster.x, caster.y - 84, "#70747d", 12, 5.4, 0.2);
  }
  if (caster.data.id === "mari") {
    // Dramatic leg fracture snap sparks!
    spawnParticles(caster.x + caster.facing * 12, caster.y - 36, "#ffffff", 16, 5.5, 0.16);
    spawnPopup(caster.x, caster.y - 52, "CRACK!", "#ff3b5c", 1.2);
  }

  ultiFreeze = { caster, target, quote, timer: 2.15, maxTimer: 2.15 };
  ultiCinemaTimer = 2.8;
  state = "ULTI_FREEZE";
  flashColor = caster.data.ulti.color;
  flashAlpha = 0.68;
  addShake(6, 0.32);
  audio.ultiFreeze();
}

function fireUltiEffect(caster, quote) {
  const u = caster.data.ulti;
  const f = caster.facing;
  audio.ultiBlast();
  addShake(9, 0.36);
  showSpeech(caster.data, quote, u.color2, 4.6);

  if (u.type === "cachunga") {
    // Camioneta fletera CACHUNGA (sin fondo, texto legible!) pasando LENTO dos veces!
    spawnVehicle("cachunga", caster.playerNum, W + 140, -1, 5.4, 17);
    schedule(2.05, () => {
      if (state === "FIGHT") {
        audio.ultiBlast();
        addShake(7, 0.28);
        spawnVehicle("cachunga", caster.playerNum, -140, 1, 5.6, 17);
      }
    });
  } else if (u.type === "cars") {
    // Primero VW Suran gris, luego Renault Logan gris oscuro — LENTOS y legibles!
    spawnVehicle("suran", caster.playerNum, -140, 1, 5.6, 16);
    schedule(1.9, () => {
      if (state === "FIGHT") {
        audio.ultiBlast();
        addShake(7, 0.28);
        spawnVehicle("logan", caster.playerNum, -140, 1, 6.2, 18);
      }
    });
  } else if (u.type === "iron_leg") {
    // Ráfaga de patadas metálicas con Pierna de Hierro real!
    for (let i = 0; i < 3; i++) {
      schedule(i * 0.45, () => {
        if (state !== "FIGHT") return;
        caster.anim = "kick";
        caster.actionTimer = 0.32;
        caster.vx = f * 5.2;
        audio.hitHeavy();
        spawnParticles(caster.x + f * 30, caster.y - 54, "#e8f0fa", 12, 4.2);
        projectiles.push({
          kind: "iron_slash",
          owner: caster.playerNum,
          x: caster.x + f * 26,
          y: caster.y - 56,
          vx: f * 5.8,
          facing: f,
          w: 58,
          h: 64,
          color: "#d9e6f5",
          color2: "#ffd447",
          damage: 11,
          life: 60,
          hitOnce: false,
        });
      });
    }
  } else if (u.type === "mma_wine") {
    // Combo MMA (en cuero todo el tiempo!) + botellazo final en la cabeza!
    const target = caster.playerNum === 1 ? p2 : p1;
    for (let i = 0; i < 3; i++) {
      schedule(i * 0.42, () => {
        if (state !== "FIGHT") return;
        const dir = target.x >= caster.x ? 1 : -1;
        caster.facing = dir;
        caster.anim = i % 2 === 0 ? "punch" : "kick";
        caster.actionTimer = 0.28;
        caster.x += dir * 32;
        spawnAfterimage(caster);
        audio.hitHeavy();
        if (Math.abs(target.x - caster.x) < 135) {
          applyHit(caster, target, 7, false, true);
        }
      });
    }
    schedule(1.45, () => {
      if (state !== "FIGHT") return;
      const dir = target.x >= caster.x ? 1 : -1;
      caster.facing = dir;
      caster.anim = "punch";
      caster.actionTimer = 0.34;
      audio.whiff();
      projectiles.push({
        kind: "wine_bottle",
        owner: caster.playerNum,
        x: caster.x + dir * 28,
        y: caster.y - 104,
        vx: dir * 6.8,
        facing: dir,
        w: 32,
        h: 44,
        color: "#a81d38",
        color2: "#ffd94a",
        damage: 14,
        life: 110,
        hitOnce: false,
      });
    });
  } else if (u.type === "switch_laser") {
    const colors = ["#00c3e3", "#ff3c28", "#39ff14", "#ffcc33", "#c84bff"];
    for (let i = 0; i < 3; i++) {
      schedule(i * 0.45, () => {
        if (state !== "FIGHT") return;
        audio.ultiBlast();
        projectiles.push({
          kind: "switch_beam",
          owner: caster.playerNum,
          x: caster.x + f * 34,
          y: caster.y - 78 + (i - 1) * 20,
          vx: 0,
          facing: f,
          w: 480,
          h: 22,
          color: colors[i % colors.length],
          color2: "#ffffff",
          damage: 11,
          life: 36,
          hitOnce: false,
        });
      });
    }
  } else if (u.type === "soccer_barrage") {
    for (let i = 0; i < 5; i++) {
      schedule(i * 0.34, () => {
        if (state !== "FIGHT") return;
        audio.hitLight();
        projectiles.push({
          kind: "soccer",
          owner: caster.playerNum,
          x: caster.x + f * 28,
          y: caster.y - 48 - (i % 3) * 28,
          vx: f * (6.2 + (i % 2) * 0.8),
          facing: f,
          w: 32,
          h: 32,
          color: "#ffffff",
          color2: "#181822",
          damage: 7,
          life: 120,
          hitOnce: false,
        });
      });
    }
  } else if (u.type === "vape_barrage") {
    const vapeKeys = ["vape1", "vape2", "vape3", "vape1", "vape2"];
    for (let i = 0; i < vapeKeys.length; i++) {
      schedule(i * 0.36, () => {
        if (state !== "FIGHT") return;
        audio.whiff();
        spawnParticles(caster.x + f * 24, caster.y - 92, "#e8edf5", 6, 2.4, -0.05);
        projectiles.push({
          kind: "vape",
          propKey: vapeKeys[i],
          owner: caster.playerNum,
          x: caster.x + f * 28,
          y: caster.y - 54 - (i % 3) * 26,
          vx: f * (5.4 + (i % 2) * 0.8),
          facing: f,
          w: 38,
          h: 40,
          color: "#ffffff",
          color2: "#38e8ff",
          damage: 7,
          life: 120,
          hitOnce: false,
        });
      });
    }
  } else if (u.type === "boxing_combo") {
    const target = caster.playerNum === 1 ? p2 : p1;
    const steps = ["jab", "cross", "punch", "uppercut"];
    steps.forEach((move, i) => {
      schedule(i * 0.38, () => {
        if (state !== "FIGHT") return;
        const dir = target.x >= caster.x ? 1 : -1;
        caster.facing = dir;
        caster.anim = move;
        caster.actionTimer = 0.28;
        caster.x += dir * 32;
        spawnAfterimage(caster);
        audio.hitHeavy();
        if (Math.abs(target.x - caster.x) < 135) {
          const isKo = i === steps.length - 1;
          applyHit(caster, target, isKo ? 13 : 8, isKo, true);
          if (isKo) {
            target.vy = -8.6;
            spawnPopup(target.x, target.y - 154, "KO BOX!", "#ff3b4e", 1.25);
          }
        }
      });
    });
  } else if (u.type === "show_barrage") {
    const items = [
      { kind: "mic", propKey: "mic", w: 44, h: 52, spd: 5.8, dmg: 7 },
      { kind: "speaker", propKey: "speaker", w: 40, h: 56, spd: 5.0, dmg: 10 },
      { kind: "speaker", propKey: "flstudio", w: 40, h: 52, spd: 5.6, dmg: 8 },
      { kind: "mic", propKey: "mic", w: 44, h: 52, spd: 6.0, dmg: 7 },
    ];
    items.forEach((it, i) => {
      schedule(i * 0.44, () => {
        if (state !== "FIGHT") return;
        audio.hitLight();
        projectiles.push({
          kind: it.kind,
          propKey: it.propKey,
          owner: caster.playerNum,
          x: caster.x + f * 28,
          y: caster.y - 56 - (i % 2) * 32,
          vx: f * it.spd,
          facing: f,
          w: it.w,
          h: it.h,
          color: "#262235",
          color2: "#c855ff",
          damage: it.dmg,
          life: 120,
          hitOnce: false,
        });
      });
    });
  } else if (u.type === "summon_cfk") {
    // Invoca a su aliada para que pelee cuerpo a cuerpo junto a Nacho con animaciones reales!
    const spawnX = Math.max(STAGE_LEFT + 10, Math.min(STAGE_RIGHT - 10, caster.x - f * 58));
    summons.push({
      propKey: "cfk",
      owner: caster.playerNum,
      x: spawnX,
      y: GROUND_Y,
      facing: f,
      timer: 7.0,
      attackCd: 0.45,
      lungeTimer: 0,
      anim: "idle",
      comboStep: 0,
    });
    spawnParticles(spawnX, GROUND_Y - 72, "#38b6ff", 18, 5.2, 0.06);
    spawnParticles(spawnX, GROUND_Y - 72, "#ffe047", 12, 4.4, 0.06);
    spawnPopup(spawnX, GROUND_Y - 160, "VAMOS A VOLVER!", "#38b6ff", 1.1);
  } else if (u.type === "peace_wave") {
    // Onda gigante con la mano haciendo la V de la paz / victoria!
    projectiles.push({
      kind: "peace_hand",
      owner: caster.playerNum,
      x: caster.x + f * 32,
      y: caster.y - 78,
      vx: f * 5.6,
      facing: f,
      w: 62,
      h: 82,
      color: "#38b6ff",
      color2: "#ffe047",
      damage: u.damage,
      life: 115,
      hitOnce: false,
    });
  } else if (u.type === "plunger_drop") {
    // Peru primero se come una HAMBURGUESA (+12 HP!) y luego cae la sopapa destapacaños del cielo y pega!
    const target = caster.playerNum === 1 ? p2 : p1;
    projectiles.push({
      kind: "burger",
      owner: caster.playerNum,
      x: caster.x + f * 24,
      y: caster.y - 118,
      vx: 0,
      vy: 1.8,
      facing: f,
      w: 44,
      h: 36,
      color: "#e6a23c",
      color2: "#7d3d22",
      damage: 0,
      life: 48,
      hitOnce: true,
    });
    schedule(0.6, () => {
      if (state !== "FIGHT") return;
      caster.hp = Math.min(caster.maxHp, caster.hp + 12);
      spawnPopup(caster.x, caster.y - 154, "ÑAM! +12 HP", "#42f57b", 1.15);
      spawnParticles(caster.x + f * 14, caster.y - 96, "#e6a23c", 14, 3.6, 0.16);
      audio.menuSelect();
    });
    schedule(0.95, () => {
      if (state !== "FIGHT") return;
      projectiles.push({
        kind: "plunger",
        owner: caster.playerNum,
        x: target.x,
        y: -60,
        vx: 0,
        vy: 6.4,
        facing: f,
        w: 58,
        h: 86,
        color: "#d93644",
        color2: "#c28e5c",
        damage: 16,
        life: 95,
        hitOnce: false,
      });
    });
    schedule(1.85, () => {
      if (state !== "FIGHT") return;
      caster.anim = "punch";
      caster.actionTimer = 0.34;
      audio.hitHeavy();
      projectiles.push({
        kind: "plunger",
        owner: caster.playerNum,
        x: caster.x + f * 36,
        y: caster.y - 74,
        vx: f * 6.8,
        vy: 0,
        facing: f,
        w: 60,
        h: 72,
        color: "#d93644",
        color2: "#c28e5c",
        damage: 16,
        life: 95,
        hitOnce: false,
      });
    });
  } else if (u.type === "boca_flag") {
    // Boffa ya cambió a su skin real de Boca (blanca/amarilla + piluso)! Ahora golpea con la bandera!
    projectiles.push({
      kind: "boca_drop",
      owner: caster.playerNum,
      x: caster.x,
      y: -50,
      vx: 0,
      vy: 5.2,
      facing: f,
      w: 56,
      h: 64,
      color: "#f5f5f5",
      color2: "#ffd000",
      damage: 0,
      life: 52,
      hitOnce: true,
    });
    for (let i = 0; i < 2; i++) {
      schedule(0.75 + i * 0.72, () => {
        if (state !== "FIGHT") return;
        caster.anim = i === 0 ? "punch" : "kick";
        caster.actionTimer = 0.36;
        caster.vx = f * 5.2;
        audio.ultiBlast();
        projectiles.push({
          kind: "boca_flag",
          owner: caster.playerNum,
          x: caster.x + f * 52,
          y: caster.y - 84,
          vx: f * 6.0,
          vy: 0,
          facing: f,
          w: 162,
          h: 66,
          color: "#0b3d91",
          color2: "#ffd000",
          damage: 16,
          life: 110,
          hitOnce: false,
        });
      });
    }
  } else {
    projectiles.push({
      kind: "smoke",
      owner: caster.playerNum,
      x: caster.x + f * 28,
      y: caster.y - 68,
      vx: f * 4.8,
      facing: f,
      w: 62,
      h: 82,
      color: "#c2cad9",
      color2: "#ff7733",
      damage: u.damage,
      life: 110,
      hitOnce: false,
    });
  }
}

function spawnVehicle(kind, owner, startX, dir, speed, damage) {
  const isTruck = kind === "cachunga";
  projectiles.push({
    kind,
    owner,
    x: startX,
    y: GROUND_Y - (isTruck ? 56 : 34),
    vx: dir * speed,
    facing: dir,
    w: isTruck ? 186 : 146,
    h: isTruck ? 112 : 68,
    color: isTruck ? "#f2f4f8" : kind === "suran" ? "#a6b0bd" : "#4b525e",
    color2: isTruck ? "#0b3d91" : "#22262e",
    damage,
    life: 160,
    hitOnce: false,
  });
}

function applyHit(attacker, defender, rawDamage, isHeavy, isUlti = false) {
  let dmg = Math.round(rawDamage * attacker.data.stats.power);
  const blocking = defender.blockActive && defender.hurtTimer <= 0 && !isUlti;
  if (blocking) {
    dmg = Math.max(1, Math.round(dmg * 0.22));
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.vx = attacker.facing * 3.4;
    defender.ulti = Math.min(MAX_ULTI, defender.ulti + 8);
    attacker.ulti = Math.min(MAX_ULTI, attacker.ulti + 4);
    audio.block();
    spawnParticles(defender.x - defender.facing * 18, defender.y - 78, "#38e8ff", 9, 3.6);
    spawnPopup(defender.x, defender.y - 142, "BLOCK", "#38e8ff");
    hitstop = 0.04;
    return;
  }

  defender.hp = Math.max(0, defender.hp - dmg);
  defender.hurtTimer = isUlti ? 0.38 : isHeavy ? 0.28 : 0.2;
  defender.anim = "hurt";
  defender.vx = attacker.facing * (isUlti ? 7.4 : isHeavy ? 5.6 : 3.2);
  if ((isHeavy || isUlti) && defender.y >= GROUND_Y - 1) {
    defender.vy = isUlti ? -6.4 : -3.6;
  }

  if (!isUlti) {
    attacker.ulti = Math.min(MAX_ULTI, attacker.ulti + (isHeavy ? 14 : 9));
  }
  defender.ulti = Math.min(MAX_ULTI, defender.ulti + (isUlti ? 14 : isHeavy ? 12 : 8));

  if (attacker.ulti >= MAX_ULTI && !attacker.ultiReadyNotified) {
    attacker.ultiReadyNotified = true;
    audio.ultiReady();
    spawnPopup(attacker.x, attacker.y - 166, "ULTI READY!", "#ffcc33");
  }
  if (defender.ulti >= MAX_ULTI && !defender.ultiReadyNotified) {
    defender.ultiReadyNotified = true;
    audio.ultiReady();
  }

  attacker.combo += 1;
  attacker.comboTimer = 1.25;

  const sparkColor = isUlti ? attacker.data.ulti.color : isHeavy ? "#ffcc33" : "#ffffff";
  spawnParticles(
    defender.x - attacker.facing * 14,
    defender.y - 78,
    sparkColor,
    isUlti ? 18 : isHeavy ? 14 : 9,
    isUlti ? 5.6 : 4.2
  );
  spawnPopup(
    defender.x + (Math.random() - 0.5) * 18,
    defender.y - 134,
    `-${dmg}`,
    isUlti ? "#ff5c7c" : isHeavy ? "#ffcc33" : "#ffffff"
  );

  if (isUlti) {
    audio.ultiBlast();
    addShake(10, 0.26);
    hitstop = 0.06;
    flashColor = attacker.data.ulti.color2;
    flashAlpha = 0.36;
  } else if (isHeavy) {
    audio.hitHeavy();
    addShake(6, 0.14);
    hitstop = 0.06;
  } else {
    audio.hitLight();
    addShake(3, 0.08);
    hitstop = 0.035;
  }

  if (defender.hp <= 0) {
    endRound(attacker.playerNum === 1 ? "p1" : "p2", "K.O.!");
  }
}

function endRound(winner, reason) {
  if (state === "ROUND_OVER" || state === "MATCH_OVER") return;
  roundWinner = winner;
  roundEndReason = reason;
  state = "ROUND_OVER";
  stateTimer = 2.6;
  scheduledEvents = [];
  flashColor = "#ffffff";
  flashAlpha = 0.55;
  addShake(12, 0.36);
  audio.ko();

  if (winner === "p1") {
    p1Wins++;
    p2.anim = "ko";
    p2.koProgress = 0;
    p1.anim = "victory";
  } else if (winner === "p2") {
    p2Wins++;
    p1.anim = "ko";
    p1.koProgress = 0;
    p2.anim = "victory";
  }
}

function readHumanControls(playerNum) {
  if (playerNum === 1) {
    return {
      left: !!keys["KeyA"],
      right: !!keys["KeyD"],
      up: consumeKey("KeyW"),
      down: !!keys["KeyS"],
      punch: consumeKey("KeyF"),
      kick: consumeKey("KeyG"),
      ulti: consumeKey("KeyH"),
      dash: consumeKey("ShiftLeft"),
    };
  }
  return {
    left: !!keys["ArrowLeft"],
    right: !!keys["ArrowRight"],
    up: consumeKey("ArrowUp"),
    down: !!keys["ArrowDown"],
    punch: consumeKey("KeyJ") || consumeKey("Digit1") || consumeKey("Numpad1"),
    kick: consumeKey("KeyK") || consumeKey("Digit2") || consumeKey("Numpad2"),
    ulti: consumeKey("KeyL") || consumeKey("Digit3") || consumeKey("Numpad3"),
    dash: consumeKey("ShiftRight"),
  };
}

function readCpuControls(cpu, opp, dt) {
  cpu.aiTimer -= dt;
  const dist = Math.abs(opp.x - cpu.x);
  const towardRight = opp.x > cpu.x;
  const aggression = difficulty === "FACIL" ? 0.35 : difficulty === "PICANTE" ? 0.85 : 0.58;
  const ctrl = { left: false, right: false, up: false, down: false, punch: false, kick: false, ulti: false };

  if (cpu.aiTimer <= 0) {
    cpu.aiTimer = 0.14 + Math.random() * 0.18;
    const r = Math.random();
    if (cpu.ulti >= MAX_ULTI && dist < 380 && r < aggression) cpu.aiAction = "ulti";
    else if (dist > 82) cpu.aiAction = r < 0.78 ? "approach" : r < 0.9 ? "jump_in" : "idle";
    else if (opp.actionTimer > 0 && r < (difficulty === "PICANTE" ? 0.45 : 0.25)) cpu.aiAction = "block";
    else if (r < aggression * 0.75) cpu.aiAction = Math.random() > 0.48 ? "kick" : "punch";
    else if (r < 0.85) cpu.aiAction = "retreat";
    else cpu.aiAction = "idle";
  }

  if (cpu.aiAction === "approach") { if (towardRight) ctrl.right = true; else ctrl.left = true; }
  else if (cpu.aiAction === "retreat") { if (towardRight) ctrl.left = true; else ctrl.right = true; }
  else if (cpu.aiAction === "jump_in") { ctrl.up = true; if (towardRight) ctrl.right = true; else ctrl.left = true; cpu.aiAction = "approach"; }
  else if (cpu.aiAction === "block") ctrl.down = true;
  else if (cpu.aiAction === "punch") { ctrl.punch = true; cpu.aiAction = "idle"; }
  else if (cpu.aiAction === "kick") { ctrl.kick = true; cpu.aiAction = "idle"; }
  else if (cpu.aiAction === "ulti") { ctrl.ulti = true; cpu.aiAction = "idle"; }
  return ctrl;
}

function spawnAfterimage(f) {
  afterimages.push({
    data: f.data,
    x: f.x,
    y: f.y,
    facing: f.facing,
    anim: f.anim,
    life: 10,
    maxLife: 10,
  });
}

function updateFighter(f, opp, ctrl, dt) {
  if (f.ultiFormTimer > 0) f.ultiFormTimer -= dt;
  if (f.chainWindow > 0) {
    f.chainWindow -= dt;
    if (f.chainWindow <= 0) f.chainStep = 0;
  }
  if (f.dashCooldown > 0) f.dashCooldown -= dt;
  if (f.comboTimer > 0) {
    f.comboTimer -= dt;
    if (f.comboTimer <= 0) f.combo = 0;
  }
  if (f.actionCooldown > 0) f.actionCooldown -= dt;

  if (f.y >= GROUND_Y - 1 && f.hurtTimer <= 0 && f.actionTimer <= 0 && f.dashTimer <= 0) {
    f.facing = opp.x >= f.x ? 1 : -1;
  }
  f.blockActive = false;

  const grounded = f.y >= GROUND_Y - 1;

  if (f.hurtTimer > 0) {
    f.hurtTimer -= dt;
    f.vx *= 0.88;
  } else if (f.dashTimer > 0) {
    f.dashTimer -= dt;
    f.anim = "dash";
    f.vx = f.dashDir * 9.8;
    if (Math.floor(time * 60) % 2 === 0) spawnAfterimage(f);
  } else if (f.actionTimer > 0) {
    f.actionTimer -= dt;
    f.vx *= f.attackType === "ulti" ? 0.94 : 0.82;
    if (
      (f.attackType === "uppercut" || f.attackType === "cross" || f.attackType === "sweep" || f.attackType === "ulti") &&
      Math.floor(time * 60) % 3 === 0
    ) {
      spawnAfterimage(f);
    }

    if (
      !f.attackHit &&
      f.attackType &&
      f.attackType !== "ulti" &&
      f.actionTimer < 0.19 &&
      f.actionTimer > 0.03
    ) {
      const isHeavy =
        f.attackType === "kick" ||
        f.attackType === "cross" ||
        f.attackType === "uppercut" ||
        f.attackType === "sweep" ||
        f.attackType === "air_kick";
      const extraRange =
        f.attackType === "sweep" ? 28 : f.attackType === "kick" || f.attackType === "air_kick" ? 24 : 14;
      const range = f.data.stats.range * 2.55 + extraRange;
      const dx = (opp.x - f.x) * f.facing;
      const dy = Math.abs(opp.y - f.y);
      if (dx > -10 && dx <= range && dy < 78) {
        f.attackHit = true;
        const dmg =
          f.attackType === "uppercut" ? 13 :
          f.attackType === "cross" ? 10 :
          f.attackType === "sweep" ? 11 :
          f.attackType === "kick" || f.attackType === "air_kick" ? 11 : 7;
        applyHit(f, opp, dmg, isHeavy, false);
        if (f.attackType === "uppercut") {
          opp.vy = -8.4;
          spawnPopup(opp.x, opp.y - 140, "GANCHO!", "#ffcc33", 1.1);
        } else if (f.attackType === "sweep") {
          opp.vy = -5.0;
          spawnPopup(opp.x, opp.y - 120, "BARRIDA!", "#ff6b6b", 1.05);
        }
      }
    }
    if (f.actionTimer <= 0) f.attackType = null;
  } else {
    const spd = f.data.stats.speed * 1.65;
    if (ctrl.ulti && f.ulti >= MAX_ULTI) {
      triggerUlti(f, opp);
      return;
    }
    if (ctrl.dash && f.dashCooldown <= 0) {
      const dir = ctrl.left ? -1 : ctrl.right ? 1 : f.facing;
      f.dashDir = dir;
      f.dashTimer = 0.16;
      f.dashCooldown = 0.42;
      f.anim = "dash";
      audio.whiff();
      spawnParticles(f.x, GROUND_Y - 6, "#d9d0f5", 6, 3.2, 0.04);
      return;
    }

    if (ctrl.punch && f.actionCooldown <= 0) {
      if (!grounded) {
        f.anim = "punch"; f.attackType = "punch"; f.actionTimer = 0.24; f.actionCooldown = 0.28; f.attackHit = false;
      } else if (ctrl.down) {
        // S + F = GANCHO / UPPERCUT!
        f.anim = "uppercut"; f.attackType = "uppercut"; f.actionTimer = 0.34; f.actionCooldown = 0.4; f.attackHit = false;
        f.vy = -6.2; f.y = GROUND_Y - 1; f.vx = f.facing * 2.8;
      } else {
        // 3-hit chain: Jab -> Cross -> Uppercut finisher!
        const step = f.chainStep % 3;
        if (step === 0) {
          f.anim = "jab"; f.attackType = "jab"; f.actionTimer = 0.19; f.actionCooldown = 0.2; f.vx = f.facing * 2.2;
        } else if (step === 1) {
          f.anim = "cross"; f.attackType = "cross"; f.actionTimer = 0.24; f.actionCooldown = 0.26; f.vx = f.facing * 3.4;
        } else {
          f.anim = "uppercut"; f.attackType = "uppercut"; f.actionTimer = 0.32; f.actionCooldown = 0.42;
          f.vy = -5.6; f.y = GROUND_Y - 1; f.vx = f.facing * 3.0;
        }
        f.chainStep = step + 1;
        f.chainWindow = 0.55;
        f.attackHit = false;
      }
      audio.whiff();
    } else if (ctrl.kick && f.actionCooldown <= 0) {
      if (!grounded) {
        // Patada voladora!
        f.anim = "air_kick"; f.attackType = "air_kick"; f.actionTimer = 0.28; f.actionCooldown = 0.32; f.attackHit = false;
        f.vx = f.facing * 3.6;
      } else if (ctrl.down) {
        // S + G = BARRIDA!
        f.anim = "sweep"; f.attackType = "sweep"; f.actionTimer = 0.3; f.actionCooldown = 0.38; f.attackHit = false;
        f.vx = f.facing * 4.6;
      } else {
        f.anim = "kick"; f.attackType = "kick"; f.actionTimer = 0.28; f.actionCooldown = 0.33; f.attackHit = false;
        f.vx = f.facing * 3.0;
      }
      audio.whiff();
    } else if (ctrl.down && grounded) {
      // Holding away while crouched blocks; otherwise crouch ready for uppercut/sweep!
      const holdingAway = (f.facing === 1 && ctrl.left) || (f.facing === -1 && ctrl.right);
      f.anim = holdingAway ? "block" : "block";
      f.blockActive = true;
      f.vx = 0;
    } else {
      let move = 0;
      if (ctrl.left) move -= 1;
      if (ctrl.right) move += 1;
      f.vx = move * spd;
      if (ctrl.up && grounded) {
        f.vy = f.data.stats.jump * 1.65; f.y = GROUND_Y - 1; audio.jump(); spawnParticles(f.x, GROUND_Y, "#d0c8dc", 6, 2.4, 0.08);
      }
      if (!grounded) f.anim = "jump";
      else if (move !== 0) f.anim = "walk";
      else f.anim = "idle";
    }
  }

  f.vy += GRAVITY;
  f.x += f.vx;
  f.y += f.vy;

  if (f.y >= GROUND_Y) {
    if (f.vy > 4.2) spawnParticles(f.x, GROUND_Y, "#cfc7db", 5, 2.0, 0.05);
    f.y = GROUND_Y;
    f.vy = 0;
  }
  f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
}

function resolvePushbox() {
  const minDist = 48;
  const dx = p2.x - p1.x;
  const dy = Math.abs(p2.y - p1.y);
  if (Math.abs(dx) < minDist && dy < 72) {
    const push = (minDist - Math.abs(dx)) * 0.5;
    const dir = dx >= 0 ? 1 : -1;
    p1.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p1.x - dir * push));
    p2.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p2.x + dir * push));
  }
}

function updateProjectiles() {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.x += pr.vx;
    if (pr.vy) pr.y += pr.vy;
    pr.life -= 1;
    if ((pr.kind === "plunger" || pr.kind === "boca_drop") && pr.y >= GROUND_Y - 40) {
      pr.y = GROUND_Y - 40;
      pr.vy = 0;
    }

    if (pr.kind === "cachunga" || pr.kind === "suran" || pr.kind === "logan") {
      if (Math.random() < 0.7) {
        spawnParticles(pr.x - pr.facing * (pr.w * 0.48), GROUND_Y - 8, "#cfd4dc", 1, 2.6, -0.05);
      }
    } else if (pr.kind === "vape" && Math.random() < 0.85) {
      spawnParticles(pr.x - pr.facing * 12, pr.y, "#e8edf5", 1, 1.5, -0.06);
    }

    const attacker = pr.owner === 1 ? p1 : p2;
    const defender = pr.owner === 1 ? p2 : p1;

    if (!pr.hitOnce) {
      let hit = false;
      if (pr.kind === "switch_beam") {
        const left = pr.facing === 1 ? pr.x : pr.x - pr.w;
        const right = pr.facing === 1 ? pr.x + pr.w : pr.x;
        hit = defender.x >= left - 22 && defender.x <= right + 22 && Math.abs(defender.y - 78 - pr.y) < 62;
      } else {
        hit =
          Math.abs(defender.x - pr.x) < pr.w * 0.52 + 22 &&
          Math.abs(defender.y - 60 - pr.y) < pr.h * 0.65 + 48;
      }
      if (hit) {
        pr.hitOnce = true;
        applyHit(attacker, defender, pr.damage, true, true);
        if (pr.kind === "wine_bottle") {
          // Shatter glass + red wine splash on the opponent's head!
          spawnParticles(defender.x, defender.y - 118, "#e6f5ff", 16, 6.2, 0.22);
          spawnParticles(defender.x, defender.y - 118, "#a81d38", 18, 5.4, 0.18);
          spawnPopup(defender.x, defender.y - 158, "CRASH!", "#ffd94a", 1.35);
          pr.life = 0;
        } else if (pr.kind === "soccer" || pr.kind === "vape" || pr.kind === "mic") {
          pr.life = 0;
        }
      }
    }

    if (pr.life <= 0 || pr.x < -280 || pr.x > W + 280) {
      projectiles.splice(i, 1);
    }
  }
}

function updateParticles(dt) {
  for (let i = afterimages.length - 1; i >= 0; i--) {
    afterimages[i].life -= 1;
    if (afterimages[i].life <= 0) afterimages.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx; pt.y += pt.vy; pt.vy += pt.gravity; pt.life -= 1;
    if (pt.life <= 0) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.y -= 0.85; pop.life -= 1;
    if (pop.life <= 0) popups.splice(i, 1);
  }
  for (let i = summons.length - 1; i >= 0; i--) {
    const sm = summons[i];
    sm.timer -= dt;
    sm.attackCd -= dt;
    if (sm.lungeTimer > 0) {
      sm.lungeTimer -= dt;
      if (sm.lungeTimer <= 0) sm.anim = "idle";
    }
    const owner = sm.owner === 1 ? p1 : p2;
    const opp = sm.owner === 1 ? p2 : p1;
    const dist = opp.x - sm.x;
    sm.facing = dist >= 0 ? 1 : -1;
    if (Math.abs(dist) > 58 && sm.lungeTimer <= 0) {
      sm.x += sm.facing * 3.1;
    }
    sm.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, sm.x));
    if (state === "FIGHT" && sm.attackCd <= 0 && opp.hp > 0) {
      const seq = ["punch", "uppercut", "kick", "sweep"];
      sm.anim = seq[sm.comboStep % seq.length];
      sm.comboStep += 1;
      sm.attackCd = 0.78;
      sm.lungeTimer = 0.34;
      audio.hitLight();
      if (Math.abs(dist) < 115) {
        applyHit(owner, opp, 7, sm.anim === "uppercut" || sm.anim === "kick", false);
      } else {
        projectiles.push({
          kind: "peace_hand",
          owner: sm.owner,
          x: sm.x + sm.facing * 26,
          y: sm.y - 78,
          vx: sm.facing * 6.0,
          facing: sm.facing,
          w: 58,
          h: 72,
          color: "#38b6ff",
          color2: "#ffe047",
          damage: 7,
          life: 90,
          hitOnce: false,
        });
      }
    }
    if (sm.timer <= 0) {
      spawnParticles(sm.x, sm.y - 72, "#38b6ff", 12, 3.8, 0.05);
      summons.splice(i, 1);
    }
  }
  for (let i = scheduledEvents.length - 1; i >= 0; i--) {
    scheduledEvents[i].timer -= dt;
    if (scheduledEvents[i].timer <= 0) {
      const fn = scheduledEvents[i].fn;
      scheduledEvents.splice(i, 1);
      fn();
    }
  }
  if (speechBanner) {
    speechBanner.timer -= dt;
    if (speechBanner.timer <= 0) speechBanner = null;
  }
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 2.2);
  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
}

// --- UPDATE ---
function update(dt) {
  time += dt;

  if (state === "TITLE") {
    if (consumeKey("KeyA") || consumeKey("ArrowLeft") || consumeKey("KeyD") || consumeKey("ArrowRight")) {
      gameMode = gameMode === "1P" ? "2P" : "1P";
      audio.menuMove();
    }
    if (consumeKey("Tab")) {
      difficulty = DIFFS[(DIFFS.indexOf(difficulty) + 1) % DIFFS.length];
      audio.menuMove();
    }
    if (consumeKey("Enter") || consumeKey("Space")) {
      p1Confirmed = false; p2Confirmed = false; state = "SELECT"; audio.menuSelect();
    }
  } else if (state === "SELECT") {
    if (consumeKey("Escape")) { state = "TITLE"; audio.menuBack(); return; }
    if (consumeKey("KeyQ") || consumeKey("KeyE")) {
      stageIdx = (stageIdx + (consumeKey("KeyE") ? 1 : -1) + STAGES.length) % STAGES.length;
      audio.menuMove();
    }
    if (!p1Confirmed) {
      if (consumeKey("KeyA")) { p1Idx = (p1Idx - 1 + FIGHTERS.length) % FIGHTERS.length; audio.menuMove(); }
      if (consumeKey("KeyD")) { p1Idx = (p1Idx + 1) % FIGHTERS.length; audio.menuMove(); }
      if (consumeKey("KeyF") || consumeKey("Space") || consumeKey("Enter")) { p1Confirmed = true; audio.menuSelect(); }
    } else if (consumeKey("KeyS")) { p1Confirmed = false; audio.menuBack(); }

    if (gameMode === "2P") {
      if (!p2Confirmed) {
        if (consumeKey("ArrowLeft")) { p2Idx = (p2Idx - 1 + FIGHTERS.length) % FIGHTERS.length; audio.menuMove(); }
        if (consumeKey("ArrowRight")) { p2Idx = (p2Idx + 1) % FIGHTERS.length; audio.menuMove(); }
        if (consumeKey("KeyJ") || consumeKey("Digit1") || consumeKey("Enter")) {
          if (p1Confirmed || consumeKey("KeyJ")) { p2Confirmed = true; audio.menuSelect(); }
        }
      } else if (consumeKey("ArrowDown")) { p2Confirmed = false; audio.menuBack(); }
    } else if (p1Confirmed && !p2Confirmed) {
      if (consumeKey("ArrowLeft") || consumeKey("KeyA")) { p2Idx = (p2Idx - 1 + FIGHTERS.length) % FIGHTERS.length; audio.menuMove(); }
      if (consumeKey("ArrowRight") || consumeKey("KeyD")) { p2Idx = (p2Idx + 1) % FIGHTERS.length; audio.menuMove(); }
      if (consumeKey("Enter") || consumeKey("Space") || consumeKey("KeyF")) { p2Confirmed = true; audio.menuSelect(); }
    }
    if (p1Confirmed && p2Confirmed) startMatch();
  } else if (state === "VS_SPLASH") {
    stateTimer -= dt;
    if (stateTimer <= 0 || consumeKey("Enter") || consumeKey("Space")) startRound();
  } else if (state === "ROUND_INTRO") {
    stateTimer -= dt;
    updateParticles(dt);
    if (stateTimer <= 0) {
      state = "FIGHT"; audio.fight(); spawnPopup(W / 2, H / 2 - 20, "PELEEN!", "#ffcc33", 1.3);
    }
  } else if (state === "ULTI_FREEZE") {
    ultiFreeze.timer -= dt;
    updateParticles(dt);
    if (ultiFreeze.timer <= 0) {
      const { caster, quote } = ultiFreeze;
      ultiFreeze = null;
      state = "FIGHT";
      fireUltiEffect(caster, quote);
    }
  } else if (state === "FIGHT") {
    if (consumeKey("Escape") || consumeKey("KeyP")) {
      isPaused = !isPaused;
      pauseIdx = 0;
      audio.menuMove();
      clearJustPressed();
      return;
    }
    if (isPaused) {
      if (consumeKey("ArrowUp") || consumeKey("KeyW")) { pauseIdx = (pauseIdx - 1 + PAUSE_ITEMS.length) % PAUSE_ITEMS.length; audio.menuMove(); }
      if (consumeKey("ArrowDown") || consumeKey("KeyS")) { pauseIdx = (pauseIdx + 1) % PAUSE_ITEMS.length; audio.menuMove(); }
      if (consumeKey("Enter") || consumeKey("Space")) executePauseAction(pauseIdx);
      clearJustPressed();
      return;
    }
    if (hitstop > 0) { hitstop -= dt; updateParticles(dt); return; }
    // Lock manual inputs while an ULTI cinema sequence is actively playing!
    const emptyCtrl = { left: false, right: false, up: false, down: false, punch: false, kick: false, ulti: false, dash: false };
    let c1, c2;
    if (ultiCinemaTimer > 0) {
      ultiCinemaTimer -= dt;
      c1 = emptyCtrl;
      c2 = emptyCtrl;
    } else {
      c1 = readHumanControls(1);
      c2 = gameMode === "2P" ? readHumanControls(2) : readCpuControls(p2, p1, dt);
    }
    updateFighter(p1, p2, c1, dt);
    if (state === "FIGHT") updateFighter(p2, p1, c2, dt);
    if (state === "FIGHT") { resolvePushbox(); updateProjectiles(); }
    roundTimeAcc += dt;
    if (roundTimeAcc >= 1) {
      roundTimeAcc -= 1;
      roundTime = Math.max(0, roundTime - 1);
      if (roundTime === 0) {
        if (p1.hp > p2.hp) endRound("p1", "TIEMPO!");
        else if (p2.hp > p1.hp) endRound("p2", "TIEMPO!");
        else endRound("draw", "EMPATE!");
      }
    }
    updateParticles(dt);
  } else if (state === "ROUND_OVER") {
    stateTimer -= dt;
    if (p1?.anim === "ko") {
      const prev = p1.koProgress;
      p1.koProgress = Math.min(1, p1.koProgress + dt * 2.2);
      if (prev < 0.72 && p1.koProgress >= 0.72) spawnParticles(p1.x - p1.facing * 24, GROUND_Y - 4, "#d0c8dc", 12, 3.6, 0.06);
    }
    if (p2?.anim === "ko") {
      const prev = p2.koProgress;
      p2.koProgress = Math.min(1, p2.koProgress + dt * 2.2);
      if (prev < 0.72 && p2.koProgress >= 0.72) spawnParticles(p2.x - p2.facing * 24, GROUND_Y - 4, "#d0c8dc", 12, 3.6, 0.06);
    }
    updateParticles(dt);
    if (stateTimer <= 0) {
      if (p1Wins >= 2) { matchWinner = "p1"; state = "MATCH_OVER"; audio.victory(); }
      else if (p2Wins >= 2) { matchWinner = "p2"; state = "MATCH_OVER"; audio.victory(); }
      else { roundNum++; startRound(); }
    }
  } else if (state === "MATCH_OVER") {
    updateParticles(dt);
    if (consumeKey("Enter") || consumeKey("Space") || consumeKey("KeyR")) startMatch();
    else if (consumeKey("Escape")) { p1Confirmed = false; p2Confirmed = false; state = "SELECT"; audio.menuBack(); }
  }

  clearJustPressed();
}

// --- VEHICLE & PROJECTILE RENDERING ---
function executePauseAction(idx) {
  isPaused = false;
  audio.menuSelect();
  if (idx === 0) return; // CONTINUAR
  if (idx === 1) startMatch(); // REINICIAR PELEA
  if (idx === 2) { p1Confirmed = false; p2Confirmed = false; state = "SELECT"; } // PERSONAJES
  if (idx === 3) { p1Confirmed = false; p2Confirmed = false; state = "TITLE"; } // MENU PRINCIPAL
}

function drawVehicle(pr) {
  const img = propImages[pr.kind];
  ctx.save();
  ctx.translate(Math.round(pr.x), Math.round(pr.y));
  // Keep Cachunga text readable on BOTH directions (never mirror "CACHUNGA"!)
  if (pr.kind === "cachunga") {
    if (pr.facing === 1) ctx.scale(1, 1);
  } else {
    ctx.scale(pr.facing, 1);
  }

  if (img && img.complete && img.naturalWidth > 0) {
    const h = pr.kind === "cachunga" ? 132 : 98;
    const w = h * (img.naturalWidth / img.naturalHeight);
    // Ground shadow under tires
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(0, h / 2 - 2, w * 0.44, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Direct transparent cutout vehicle (NO rounded box around it!)
    ctx.drawImage(img, -w / 2, -h / 2, w, h);

    // Speed lines trailing behind
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 2;
    const tail = pr.kind === "cachunga" ? (pr.facing === -1 ? 1 : -1) : -1;
    for (let i = 0; i < 4; i++) {
      const ly = -h * 0.34 + i * (h * 0.22);
      ctx.beginPath();
      ctx.moveTo(tail * (w / 2 + 4), ly);
      ctx.lineTo(tail * (w / 2 + 32 + (i % 2) * 18), ly);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  ctx.restore();
}

function drawProjectiles() {
  for (const pr of projectiles) {
    if (pr.kind === "cachunga" || pr.kind === "suran" || pr.kind === "logan") {
      drawVehicle(pr);
      continue;
    }
    ctx.save();
    if (pr.kind === "switch_beam") {
      const startX = pr.facing === 1 ? pr.x : pr.x - pr.w;
      ctx.fillStyle = pr.color;
      ctx.fillRect(startX, pr.y - pr.h / 2, pr.w, pr.h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(startX, pr.y - pr.h / 4, pr.w, pr.h / 2);
    } else if (pr.kind === "soccer") {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(time * 18 * pr.facing);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#14141c";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#181822";
      ctx.fillRect(-5, -5, 10, 10);
      ctx.fillRect(-14, -3, 5, 6);
      ctx.fillRect(9, -3, 5, 6);
    } else if (pr.kind === "iron_slash") {
      const legImg = propImages.mari_leg;
      if (legImg && legImg.complete && legImg.naturalWidth > 0) {
        ctx.translate(pr.x, pr.y);
        ctx.scale(pr.facing, 1);
        ctx.rotate(Math.sin(time * 24) * 0.25);
        ctx.drawImage(legImg, -46, -32, 92, 60);
      } else {
        ctx.fillStyle = pr.color;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 26, -0.9, 0.9); ctx.fill();
      }
    } else if (pr.kind === "wine_bottle") {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(time * 22 * pr.facing);
      ctx.fillStyle = "#2b4228";
      ctx.strokeStyle = "#111611";
      ctx.lineWidth = 2;
      ctx.fillRect(-8, -14, 16, 30);
      ctx.strokeRect(-8, -14, 16, 30);
      ctx.fillRect(-4, -28, 8, 16);
      ctx.fillStyle = "#b81d38";
      ctx.fillRect(-5, -31, 10, 5);
      ctx.fillStyle = "#fff4d9";
      ctx.fillRect(-6, -4, 12, 13);
      ctx.fillStyle = "#a81d38";
      ctx.font = "bold 7px monospace";
      ctx.textAlign = "center";
      ctx.fillText("SF", 0, 5);
    } else if (pr.kind === "peace_hand") {
      // Giant extended hand making the Peace / Victory "V" sign!
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = "rgba(56,182,255,0.28)";
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f2c9b1";
      ctx.strokeStyle = "#0b3d91";
      ctx.lineWidth = 3;
      // Palm
      ctx.beginPath(); ctx.roundRect(-18, 0, 36, 32, 8); ctx.fill(); ctx.stroke();
      // Extended V fingers
      ctx.save(); ctx.translate(-9, 2); ctx.rotate(-0.28);
      ctx.beginPath(); ctx.roundRect(-7, -38, 14, 42, 6); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.translate(9, 2); ctx.rotate(0.28);
      ctx.beginPath(); ctx.roundRect(-7, -38, 14, 42, 6); ctx.fill(); ctx.stroke(); ctx.restore();
      drawText("V", 0, 16, 12, "#0b3d91", "center", "#ffe047");
    } else if (pr.kind === "burger") {
      // Juicy retro hamburger that Peru eats before swinging the plunger!
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = "#e6a23c"; // top bun
      ctx.strokeStyle = "#5c3415";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -6, 20, 10, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#42c759"; ctx.fillRect(-19, -6, 38, 4); // lettuce
      ctx.fillStyle = "#ffcc33"; ctx.fillRect(-18, -2, 36, 3); // cheese
      ctx.fillStyle = "#6e341b"; ctx.fillRect(-19, 1, 38, 6); // patty
      ctx.fillStyle = "#e6a23c"; ctx.fillRect(-18, 7, 36, 6); ctx.strokeRect(-18, 7, 36, 6); // bottom bun
    } else if (pr.kind === "plunger") {
      // Giant red rubber plunger (sopapa destapacaños)!
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.vy === 0 && pr.vx === 0 ? 0 : Math.sin(time * 16) * 0.25);
      // Wooden handle
      ctx.fillStyle = "#c48f5a"; ctx.strokeStyle = "#2b1a0e"; ctx.lineWidth = 2;
      ctx.fillRect(-5, -42, 10, 52); ctx.strokeRect(-5, -42, 10, 52);
      // Red rubber cup
      ctx.fillStyle = "#d93644";
      ctx.beginPath();
      ctx.moveTo(-24, 28); ctx.lineTo(-14, 4); ctx.lineTo(14, 4); ctx.lineTo(24, 28);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ff6b78"; ctx.fillRect(-10, 10, 6, 14);
    } else if (pr.kind === "boca_drop") {
      // Falling white/yellow Boca Juniors jersey + bucket hat!
      ctx.translate(pr.x, pr.y);
      // Jersey
      ctx.fillStyle = "#f4f6fa"; ctx.strokeStyle = "#0b3d91"; ctx.lineWidth = 2;
      ctx.fillRect(-24, -6, 48, 38); ctx.strokeRect(-24, -6, 48, 38);
      ctx.fillStyle = "#ffd000"; ctx.fillRect(-24, 8, 48, 12);
      // Piluso bucket hat
      ctx.fillStyle = "#0b3d91";
      ctx.beginPath(); ctx.ellipse(0, -16, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-16, -32, 32, 16);
      ctx.fillStyle = "#ffd000"; ctx.fillRect(-16, -24, 32, 5);
    } else if (pr.kind === "boca_flag") {
      // Giant waving Boca Juniors flag reading "SIEMPRE MONO NUNCA SAPO"!
      ctx.translate(pr.x, pr.y);
      // Pole
      ctx.fillStyle = "#e6e6eb"; ctx.fillRect(-78, -36, 5, 92);
      // Flag
      ctx.fillStyle = "#0b3d91"; ctx.strokeStyle = "#ffd000"; ctx.lineWidth = 3;
      ctx.fillRect(-73, -30, 152, 58); ctx.strokeRect(-73, -30, 152, 58);
      ctx.fillStyle = "#ffd000"; ctx.fillRect(-73, -10, 152, 18);
      drawText("SIEMPRE MONO", 3, -19, 6.5, "#ffffff", "center", "#041640");
      drawText("NUNCA SAPO", 3, 18, 6.5, "#ffffff", "center", "#041640");
      drawText("BOCA", 3, -1, 7, "#0b3d91", "center", null);
    } else if (pr.kind === "smoke") {
      ctx.fillStyle = "rgba(195,205,220,0.75)";
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 26, 0, Math.PI * 2);
      ctx.arc(pr.x - 16, pr.y + 10, 20, 0, Math.PI * 2);
      ctx.arc(pr.x + 14, pr.y - 12, 18, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === "vape") {
      const vi = propImages[pr.propKey || "vape1"];
      ctx.translate(pr.x, pr.y);
      ctx.rotate(time * 16 * pr.facing);
      if (vi && vi.complete && vi.naturalWidth > 0) {
        ctx.drawImage(vi, -18, -20, 36, 40);
      }
    } else if (pr.kind === "mic") {
      const mi = propImages[pr.propKey || "mic"];
      ctx.translate(pr.x, pr.y);
      ctx.rotate(time * 18 * pr.facing);
      if (mi && mi.complete && mi.naturalWidth > 0) {
        ctx.drawImage(mi, -22, -26, 44, 52);
      }
    } else if (pr.kind === "speaker") {
      const si = propImages[pr.propKey || "speaker"];
      ctx.translate(pr.x, pr.y);
      ctx.rotate(time * (pr.propKey === "flstudio" ? 16 : 8) * pr.facing);
      if (si && si.complete && si.naturalWidth > 0) {
        ctx.drawImage(si, -22, -28, 44, 56);
      }
    }
    ctx.restore();
  }
}

function drawHud() {
  const barW = 224;
  const barH = 16;
  const barY = 22;

  drawPortrait(ctx, p1.data, 12, 10, 44, false, p1.ultiFormTimer > 0);
  drawPortrait(ctx, p2.data, W - 56, 10, 44, true, p2.ultiFormTimer > 0);
  ctx.strokeStyle = "#ffcc33";
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 10, 44, 44);
  ctx.strokeRect(W - 56, 10, 44, 44);

  const p1Ratio = Math.max(0, p1.hp / p1.maxHp);
  ctx.fillStyle = "#161121"; ctx.fillRect(62, barY, barW, barH);
  ctx.fillStyle = p1Ratio < 0.28 ? "#ff3b5c" : "#38e8ff";
  ctx.fillRect(62, barY, Math.floor(barW * p1Ratio), barH);
  ctx.strokeStyle = "#f2ecff"; ctx.lineWidth = 1.5; ctx.strokeRect(62, barY, barW, barH);

  const p2Ratio = Math.max(0, p2.hp / p2.maxHp);
  ctx.fillStyle = "#161121"; ctx.fillRect(W - 62 - barW, barY, barW, barH);
  const p2Fill = Math.floor(barW * p2Ratio);
  ctx.fillStyle = p2Ratio < 0.28 ? "#ff3b5c" : "#ff6b6b";
  ctx.fillRect(W - 62 - p2Fill, barY, p2Fill, barH);
  ctx.strokeStyle = "#f2ecff"; ctx.strokeRect(W - 62 - barW, barY, barW, barH);

  ctx.fillStyle = "#141020"; ctx.fillRect(W / 2 - 26, 12, 52, 34);
  ctx.strokeStyle = "#ffcc33"; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 26, 12, 52, 34);
  drawText(String(roundTime).padStart(2, "0"), W / 2, 29, 16, roundTime <= 10 ? "#ff3b5c" : "#ffcc33");

  drawText(p1.data.name, 64, 13, 9, "#f7f5ff", "left");
  drawText(p2.data.name, W - 64, 13, 9, "#f7f5ff", "right");

  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < p1Wins ? "#ffcc33" : "#2f2842"; ctx.fillRect(264 - i * 14, 44, 10, 10);
    ctx.fillStyle = i < p2Wins ? "#ffcc33" : "#2f2842"; ctx.fillRect(W - 274 + i * 14, 44, 10, 10);
  }

  const uW = 164; const uH = 9; const uY = 44;
  const p1Full = p1.ulti >= MAX_ULTI;
  const p2Full = p2.ulti >= MAX_ULTI;
  const blink = Math.sin(time * 16) > 0;

  ctx.fillStyle = "#120f1c"; ctx.fillRect(62, uY, uW, uH);
  ctx.fillStyle = p1Full ? (blink ? "#ffffff" : "#ffcc33") : p1.data.ulti.color;
  ctx.fillRect(62, uY, Math.floor(uW * (p1.ulti / MAX_ULTI)), uH);
  ctx.strokeStyle = p1Full ? "#ffcc33" : "#5e547a"; ctx.lineWidth = 1.5; ctx.strokeRect(62, uY, uW, uH);
  if (p1Full) drawText("ULTI [H]", 144, uY + 18, 8, "#ffcc33");

  ctx.fillStyle = "#120f1c"; ctx.fillRect(W - 62 - uW, uY, uW, uH);
  const p2uFill = Math.floor(uW * (p2.ulti / MAX_ULTI));
  ctx.fillStyle = p2Full ? (blink ? "#ffffff" : "#ffcc33") : p2.data.ulti.color;
  ctx.fillRect(W - 62 - p2uFill, uY, p2uFill, uH);
  ctx.strokeStyle = p2Full ? "#ffcc33" : "#5e547a"; ctx.strokeRect(W - 62 - uW, uY, uW, uH);
  if (p2Full) drawText(gameMode === "2P" ? "ULTI [L]" : "ULTI!", W - 144, uY + 18, 8, "#ffcc33");

  if (p1.combo >= 2) drawText(`${p1.combo} HITS!`, 96, 86, 11, "#38e8ff");
  if (p2.combo >= 2) drawText(`${p2.combo} HITS!`, W - 96, 86, 11, "#ff6b6b");
  ctx.lineWidth = 1;

  // Speech dialog bubble WITH fighter face portrait on the side + typewriter reveal!
  if (speechBanner) {
    const elapsed = speechBanner.maxTimer - speechBanner.timer;
    const chars = Math.min(speechBanner.text.length, Math.floor(elapsed * 22) + 1);
    const shown = speechBanner.text.slice(0, chars);
    ctx.fillStyle = "rgba(12, 9, 24, 0.94)";
    ctx.fillRect(54, 304, W - 108, 48);
    ctx.strokeStyle = speechBanner.color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(54, 304, W - 108, 48);
    drawPortrait(ctx, speechBanner.fighter, 58, 308, 40, false, true);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(58, 308, 40, 40);
    drawText(speechBanner.speaker, 110, 319, 8, speechBanner.color, "left");
    const qSize = speechBanner.text.length > 34 ? 6.2 : 8.2;
    drawText(`"${shown}"`, 110, 336, qSize, "#ffffff", "left");
    ctx.lineWidth = 1;
  }
}

function drawParticles() {
  for (const pt of particles) {
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  for (const pop of popups) {
    drawText(pop.text, pop.x, pop.y, Math.round(11 * pop.scale), pop.color);
  }
}

function renderTitle() {
  drawStage(ctx, "vereda", time, W, H);
  ctx.fillStyle = "rgba(8, 6, 18, 0.54)";
  ctx.fillRect(0, 0, W, H);

  FIGHTERS.forEach((f, i) => {
    const spacing = FIGHTERS.length > 1 ? 560 / (FIGHTERS.length - 1) : 0;
    drawFighterSprite(ctx, f, {
      x: 40 + i * spacing, y: GROUND_Y + 8, facing: i < FIGHTERS.length / 2 ? 1 : -1,
      anim: "idle", t: time + i * 0.6, targetHeight: 96,
    });
  });

  drawText("LOS FARSANTES", W / 2, 62, 26, "#ffcc33", "center", "#6b0e20");
  drawText("KOMBAT", W / 2, 100, 32, "#ff3b5c", "center", "#1b050b");
  drawText("ARCADE EDITION", W / 2, 130, 9, "#38e8ff");

  ctx.fillStyle = "#161124"; ctx.fillRect(W / 2 - 178, 150, 356, 30);
  ctx.strokeStyle = "#4b416b"; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 178, 150, 356, 30);
  drawText(gameMode === "1P" ? "> 1P VS CPU" : "  1P VS CPU", W / 2 - 88, 165, 10, gameMode === "1P" ? "#38e8ff" : "#8b83a8");
  drawText(gameMode === "2P" ? "> 2P LOCAL" : "  2P LOCAL", W / 2 + 88, 165, 10, gameMode === "2P" ? "#ff3b5c" : "#8b83a8");
  if (gameMode === "1P") drawText(`CPU: ${difficulty}  [TAB]`, W / 2, 196, 8, "#d9d0f5");
  if (Math.sin(time * 5.5) > -0.25) drawText("ENTER O CLICK PARA PELEAR", W / 2, 340, 10, "#ffcc33");
}

function renderSelect() {
  ctx.fillStyle = "#110d1f"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#19132d";
  for (let i = -H; i < W; i += 36) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 18, 0); ctx.lineTo(i + 18 - 90, H); ctx.lineTo(i - 90, H); ctx.closePath(); ctx.fill();
  }
  drawText("ELEGI TU FARSANTE", W / 2, 24, 15, "#ffcc33");
  drawText(`ESCENARIO: < ${STAGES[stageIdx].name} > [Q/E]`, W / 2, 46, 8, "#a49bc4");

  const f1 = FIGHTERS[p1Idx]; const f2 = FIGHTERS[p2Idx];
  ctx.fillStyle = "rgba(56,232,255,0.08)"; ctx.fillRect(24, 62, 212, 184);
  ctx.strokeStyle = p1Confirmed ? "#42f57b" : "#38e8ff"; ctx.lineWidth = 2; ctx.strokeRect(24, 62, 212, 184);
  drawText(p1Confirmed ? "P1 LISTO!" : "P1 [A/D + F]", 130, 76, 8, p1Confirmed ? "#42f57b" : "#38e8ff");
  drawFighterSprite(ctx, f1, { x: 130, y: 204, facing: 1, anim: p1Confirmed ? "victory" : "idle", t: time, targetHeight: 112 });
  drawText(f1.name, 130, 218, 12, "#ffffff");
  drawText(f1.ulti.name, 130, 234, 6.5, f1.ulti.color);

  ctx.fillStyle = "rgba(255,59,92,0.08)"; ctx.fillRect(W - 236, 62, 212, 184);
  ctx.strokeStyle = p2Confirmed ? "#42f57b" : "#ff3b5c"; ctx.strokeRect(W - 236, 62, 212, 184);
  const p2Label = p2Confirmed ? "P2 LISTO!" : gameMode === "2P" ? "P2 [←/→ + J]" : "CPU [←/→ + ENTER]";
  drawText(p2Label, W - 130, 76, 7, p2Confirmed ? "#42f57b" : "#ff3b5c");
  drawFighterSprite(ctx, f2, { x: W - 130, y: 204, facing: -1, anim: p2Confirmed ? "victory" : "idle", t: time, targetHeight: 112 });
  drawText(f2.name, W - 130, 218, 12, "#ffffff");
  drawText(f2.ulti.name, W - 130, 234, 6.5, f2.ulti.color);

  drawText("VS", W / 2, 152, 22, "#ffcc33", "center", "#6b0e20");

  // Confirm button under preview boxes for clear 2-step mouse selection!
  if (!p1Confirmed) {
    ctx.fillStyle = "#162a3d";
    ctx.fillRect(72, 226, 116, 15);
    ctx.strokeStyle = "#38e8ff";
    ctx.strokeRect(72, 226, 116, 15);
    drawText("CONFIRMAR P1", 130, 234, 6, "#38e8ff");
  }
  if (!p2Confirmed) {
    ctx.fillStyle = "#3d1624";
    ctx.fillRect(W - 188, 226, 116, 15);
    ctx.strokeStyle = "#ff3b5c";
    ctx.strokeRect(W - 188, 226, 116, 15);
    drawText("CONFIRMAR P2", W - 130, 234, 6, "#ff3b5c");
  }

  // 2-row x 7-col grid so all 13 fighters fit cleanly and spaciously!
  const cols = 7;
  const size = 46;
  const gapX = 10;
  const gapY = 14;
  const totalW = cols * size + (cols - 1) * gapX;
  const startX = (W - totalW) / 2;
  const startY = 242;
  FIGHTERS.forEach((f, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const px = startX + col * (size + gapX);
    const py = startY + row * (size + gapY);
    drawPortrait(ctx, f, px, py, size);
    const isP1 = i === p1Idx; const isP2 = i === p2Idx;
    ctx.lineWidth = isP1 || isP2 ? 3 : 1.5;
    ctx.strokeStyle = isP1 && isP2 ? "#ffcc33" : isP1 ? "#38e8ff" : isP2 ? "#ff3b5c" : "#4b416b";
    ctx.strokeRect(px, py, size, size);
    if (isP1) drawText("P1", px + 11, py + 8, 5.5, "#38e8ff");
    if (isP2) drawText("P2", px + size - 11, py + size - 7, 5.5, "#ff3b5c");
    drawText(f.name, px + size / 2, py + size + 7, 5.5, isP1 || isP2 ? "#ffffff" : "#968eb5");
  });
  ctx.lineWidth = 1;
}

function renderVsSplash() {
  const f1 = FIGHTERS[p1Idx]; const f2 = FIGHTERS[p2Idx];
  ctx.fillStyle = "#0e0a1a"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = f1.color; ctx.globalAlpha = 0.25; ctx.fillRect(0, 0, W / 2, H);
  ctx.fillStyle = f2.color; ctx.fillRect(W / 2, 0, W / 2, H); ctx.globalAlpha = 1;

  drawPortrait(ctx, f1, 46, 72, 160, false);
  drawPortrait(ctx, f2, W - 206, 72, 160, true);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
  ctx.strokeRect(46, 72, 160, 160); ctx.strokeRect(W - 206, 72, 160, 160);

  drawText(f1.name, 126, 256, 15, "#ffffff");
  drawText(`ULTI: ${f1.ulti.name}`, 126, 282, 6.5, f1.ulti.color);
  drawText(f2.name, W - 126, 256, 15, "#ffffff");
  drawText(`ULTI: ${f2.ulti.name}`, W - 126, 282, 6.5, f2.ulti.color);
  drawText("VS", W / 2, 152, 34, "#ffcc33", "center", "#6b0e20");
  drawText(STAGES[stageIdx].name, W / 2, 326, 10, "#d6cff0");
  ctx.lineWidth = 1;
}

function renderFight() {
  ctx.save();
  if (shakeTime > 0) {
    ctx.translate(Math.round((Math.random() * 2 - 1) * shakeAmp), Math.round((Math.random() * 2 - 1) * shakeAmp));
  }

  drawStage(ctx, STAGES[stageIdx].id, time, W, H);
  if (state === "ULTI_FREEZE" && ultiFreeze) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)"; ctx.fillRect(0, 0, W, H);
  }

  for (const ghost of afterimages) {
    drawFighterSprite(ctx, ghost.data, {
      x: ghost.x,
      y: ghost.y,
      facing: ghost.facing,
      anim: ghost.anim,
      t: time,
      alpha: 0.38 * (ghost.life / ghost.maxLife),
      trail: true,
    });
  }

  drawFighterSprite(ctx, p1.data, {
    x: p1.x, y: p1.y, facing: p1.facing, anim: p1.anim, t: time,
    hurtTimer: p1.hurtTimer, ultiFormTimer: p1.ultiFormTimer,
    ultiAura: p1.ulti >= MAX_ULTI || p1.attackType === "ulti",
    koProgress: p1.koProgress,
  });
  drawFighterSprite(ctx, p2.data, {
    x: p2.x, y: p2.y, facing: p2.facing, anim: p2.anim, t: time,
    hurtTimer: p2.hurtTimer, ultiFormTimer: p2.ultiFormTimer,
    ultiAura: p2.ulti >= MAX_ULTI || p2.attackType === "ulti",
    koProgress: p2.koProgress,
  });

  for (const sm of summons) {
    const frameKey = sm.anim || "idle";
    const simg = (cfkFrames[frameKey]?.complete && cfkFrames[frameKey].naturalWidth > 0)
      ? cfkFrames[frameKey]
      : propImages[sm.propKey];
    if (!simg || !simg.complete || simg.naturalWidth === 0) continue;
    const sh = frameKey === "sweep" ? 112 : 142;
    const sw = sh * (simg.naturalWidth / simg.naturalHeight);
    ctx.save();
    ctx.translate(Math.round(sm.x), Math.round(sm.y));
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath(); ctx.ellipse(0, 2, Math.max(26, sw * 0.42), 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(56,182,255,0.24)";
    ctx.beginPath(); ctx.ellipse(0, -sh * 0.5, sw * 0.65, sh * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(sm.facing, 1);
    if (sm.lungeTimer > 0) ctx.translate(14, -4);
    ctx.drawImage(simg, -sw / 2, -sh, sw, sh);
    ctx.restore();
  }

  drawProjectiles();
  drawParticles();
  drawHud();

  if (state === "ULTI_FREEZE" && ultiFreeze) {
    const c = ultiFreeze.caster;
    const elapsed = ultiFreeze.maxTimer - ultiFreeze.timer;
    const chars = Math.min(ultiFreeze.quote.length, Math.floor(elapsed * 18) + 1);
    const shownQuote = ultiFreeze.quote.slice(0, chars);
    ctx.fillStyle = c.data.ulti.color; ctx.fillRect(0, 106, W, 128);
    ctx.fillStyle = "#0e0a1a"; ctx.fillRect(0, 112, W, 116);
    const px = c.facing === 1 ? 26 : W - 130;
    drawPortrait(ctx, c.data, px, 118, 104, c.facing !== 1, true);
    ctx.strokeStyle = "#ffcc33"; ctx.lineWidth = 3; ctx.strokeRect(px, 118, 104, 104);
    const tx = c.facing === 1 ? W / 2 + 50 : W / 2 - 50;
    drawText(c.data.name, tx, 134, 10, c.data.ulti.color2);
    drawText(c.data.ulti.name, tx, 158, 12.5, "#ffcc33");
    const fqSize = ultiFreeze.quote.length > 34 ? 6.0 : 8.5;
    drawText(`"${shownQuote}"`, tx, 194, fqSize, "#ffffff");
    ctx.lineWidth = 1;
  }

  if (isPaused) {
    ctx.fillStyle = "rgba(8, 6, 18, 0.78)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#161124";
    ctx.fillRect(W / 2 - 140, 84, 280, 192);
    ctx.strokeStyle = "#ffcc33";
    ctx.lineWidth = 3;
    ctx.strokeRect(W / 2 - 140, 84, 280, 192);
    drawText("PAUSA", W / 2, 114, 18, "#ffcc33");
    PAUSE_ITEMS.forEach((label, i) => {
      const y = 152 + i * 28;
      const sel = i === pauseIdx;
      drawText(sel ? `> ${label} <` : label, W / 2, y, 9, sel ? "#38e8ff" : "#d0c8e8");
    });
    ctx.lineWidth = 1;
  }

  if (state === "ROUND_INTRO") {
    drawText(roundNum >= 3 ? "ROUND FINAL" : `ROUND ${roundNum}`, W / 2, H / 2 - 14, 22, "#ffcc33", "center", "#6b0e20");
  }
  if (state === "ROUND_OVER") {
    drawText(roundEndReason, W / 2, H / 2 - 18, 30, "#ff3b5c", "center", "#000000");
    if (roundWinner === "p1" || roundWinner === "p2") {
      const winnerName = roundWinner === "p1" ? p1.data.name : p2.data.name;
      drawText(`${winnerName} GANA EL ROUND`, W / 2, H / 2 + 24, 11, "#ffcc33");
    }
  }
  if (state === "MATCH_OVER") {
    ctx.fillStyle = "rgba(10, 8, 22, 0.62)"; ctx.fillRect(0, 74, W, 178);
    const champ = matchWinner === "p1" ? p1.data : p2.data;
    drawPortrait(ctx, champ, W / 2 - 40, 86, 80, false, true);
    ctx.strokeStyle = "#ffcc33"; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 40, 86, 80, 80);
    drawText(champ.name, W / 2, 184, 20, "#ffcc33", "center", "#6b0e20");
    drawText("CAMPEON!", W / 2, 210, 14, "#42f57b");
    drawText("ENTER: REVANCHA    ESC: PERSONAJES", W / 2, 236, 8, "#ffffff");
  }

  if (flashAlpha > 0) {
    ctx.fillStyle = flashColor; ctx.globalAlpha = flashAlpha; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function render() {
  if (state === "TITLE") renderTitle();
  else if (state === "SELECT") renderSelect();
  else if (state === "VS_SPLASH") renderVsSplash();
  else renderFight();
}

canvas.addEventListener("click", (e) => {
  audio.ensureCtx();
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * W;
  const my = ((e.clientY - rect.top) / rect.height) * H;
  if (state === "TITLE") {
    if (my >= 150 && my <= 180 && mx >= W / 2 - 178 && mx <= W / 2 + 178) {
      gameMode = mx < W / 2 ? "1P" : "2P"; audio.menuMove();
    } else {
      p1Confirmed = false; p2Confirmed = false; state = "SELECT"; audio.menuSelect();
    }
  } else if (state === "SELECT") {
    // Confirm buttons
    if (!p1Confirmed && mx >= 72 && mx <= 188 && my >= 224 && my <= 243) {
      p1Confirmed = true; audio.menuSelect(); return;
    }
    if (!p2Confirmed && mx >= W - 188 && mx <= W - 72 && my >= 224 && my <= 243) {
      p2Confirmed = true; audio.menuSelect();
      if (p1Confirmed) startMatch();
      return;
    }
    const cols = 7;
    const size = 46;
    const gapX = 10;
    const gapY = 14;
    const totalW = cols * size + (cols - 1) * gapX;
    const startX = (W - totalW) / 2;
    const startY = 242;
    let clicked = false;
    FIGHTERS.forEach((_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const px = startX + col * (size + gapX);
      const py = startY + row * (size + gapY);
      if (mx >= px && mx <= px + size && my >= py && my <= py + size) {
        clicked = true;
        if (!p1Confirmed) {
          if (p1Idx === i) { p1Confirmed = true; audio.menuSelect(); }
          else { p1Idx = i; audio.menuMove(); } // 1st click previews!
        } else if (!p2Confirmed) {
          if (p2Idx === i) { p2Confirmed = true; audio.menuSelect(); startMatch(); }
          else { p2Idx = i; audio.menuMove(); } // 1st click previews!
        }
      }
    });
    if (!clicked && my >= 34 && my <= 58) {
      stageIdx = (stageIdx + 1) % STAGES.length; audio.menuMove();
    }
  } else if (state === "FIGHT" && isPaused) {
    PAUSE_ITEMS.forEach((_, i) => {
      const y = 152 + i * 28;
      if (mx >= W / 2 - 120 && mx <= W / 2 + 120 && my >= y - 12 && my <= y + 12) {
        executePauseAction(i);
      }
    });
  } else if (state === "MATCH_OVER") {
    startMatch();
  }
});

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
