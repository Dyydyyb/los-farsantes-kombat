// Cargador y renderizador de spritesheets (6 poses reales), skins de ULTI, props 16-bit y animaciones de victoria/KO
import { FIGHTERS } from "./fighters.js";

const baseImages = {};
const portraitImages = {};
const ultiSkinImages = {};
const ultiAnimFrames = {}; // { pancho: { idle, punch, uppercut, kick, sweep, hurt } }
const animFrames = {}; // { [fighterId]: { idle, punch, uppercut, kick, sweep, hurt } }
export const cfkFrames = {}; // { idle, punch, uppercut, kick, sweep, hurt }
export const propImages = {};

const ANIM_LIST = ["idle", "punch", "uppercut", "kick", "sweep", "hurt"];
const ULTI_SKINS = ["pancho", "saimon", "ceru", "boffa", "tossi", "mari", "alelol"];
const ULTI_ANIM_FIGHTERS = ["pancho"];
const PROP_LIST = [
  "mic",
  "speaker",
  "flstudio",
  "mari_leg",
  "vape1",
  "vape2",
  "vape3",
  "cachunga",
  "suran",
  "logan",
  "cfk",
];

let assetsReady = false;

const ASSET_V = "?v=6";

export function preloadFighterAssets() {
  let remaining =
    FIGHTERS.length * (2 + ANIM_LIST.length) +
    ULTI_SKINS.length +
    ULTI_ANIM_FIGHTERS.length * ANIM_LIST.length +
    ANIM_LIST.length +
    PROP_LIST.length;
  const done = () => {
    remaining -= 1;
    if (remaining <= 0) assetsReady = true;
  };

  for (const f of FIGHTERS) {
    const s = new Image();
    s.onload = done;
    s.onerror = done;
    s.src = `assets/fighters/${f.id}.png${ASSET_V}`;
    baseImages[f.id] = s;

    const p = new Image();
    p.onload = done;
    p.onerror = done;
    p.src = `assets/portraits/${f.id}.png${ASSET_V}`;
    portraitImages[f.id] = p;

    animFrames[f.id] = {};
    for (const a of ANIM_LIST) {
      const fr = new Image();
      fr.onload = done;
      fr.onerror = done;
      fr.src = `assets/anims/${f.id}/${a}.png${ASSET_V}`;
      animFrames[f.id][a] = fr;
    }
  }

  for (const id of ULTI_SKINS) {
    const u = new Image();
    u.onload = done;
    u.onerror = done;
    u.src = `assets/fighters/${id}_ulti.png${ASSET_V}`;
    ultiSkinImages[id] = u;
  }

  for (const id of ULTI_ANIM_FIGHTERS) {
    ultiAnimFrames[id] = {};
    for (const a of ANIM_LIST) {
      const fr = new Image();
      fr.onload = done;
      fr.onerror = done;
      fr.src = `assets/anims/${id}_ulti/${a}.png${ASSET_V}`;
      ultiAnimFrames[id][a] = fr;
    }
  }

  for (const a of ANIM_LIST) {
    const fr = new Image();
    fr.onload = done;
    fr.onerror = done;
    fr.src = `assets/anims/cfk/${a}.png${ASSET_V}`;
    cfkFrames[a] = fr;
  }

  for (const pr of PROP_LIST) {
    const pi = new Image();
    pi.onload = done;
    pi.onerror = done;
    pi.src = `assets/props/${pr}.png${ASSET_V}`;
    propImages[pr] = pi;
  }
}

export function areAssetsReady() {
  return assetsReady;
}

function hasUltiSkin(id) {
  const img = ultiSkinImages[id];
  return img && img.complete && img.naturalWidth > 0;
}

function pickFrame(fighterId, anim, ultiFormTimer, t = 0) {
  // Ceru shadow-boxing signature pose during victory / select!
  if (anim === "victory" && fighterId === "ceru") {
    const seq = ["punch", "idle", "uppercut", "punch"];
    const key = seq[Math.floor(t * 4.5) % seq.length];
    const cand = animFrames[fighterId]?.[key];
    if (cand && cand.complete && cand.naturalWidth > 0) {
      return { img: cand, isRealPose: true, poseKey: key };
    }
  }

  let key = "idle";
  if (anim === "punch" || anim === "jab" || anim === "cross") key = "punch";
  else if (anim === "uppercut") key = "uppercut";
  else if (anim === "kick" || anim === "air_kick") key = "kick";
  else if (anim === "sweep") key = "sweep";
  else if (anim === "hurt" || anim === "ko") key = "hurt";
  else if (anim === "crouch") key = "sweep";
  else key = "idle";

  // Pancho in Boca Juniors ULTI now has ALL 6 REAL articulated poses!
  if (ultiFormTimer > 0 && ultiAnimFrames[fighterId]?.[key]?.complete && ultiAnimFrames[fighterId][key].naturalWidth > 0) {
    return { img: ultiAnimFrames[fighterId][key], isRealPose: key !== "idle", poseKey: key };
  }

  // Saimon, Ceru & Boffa stay in their real ULTI SKIN for the ENTIRE duration of the ulti (except KO)!
  if (ultiFormTimer > 0 && hasUltiSkin(fighterId) && anim !== "ko") {
    return { img: ultiSkinImages[fighterId], isRealPose: true, poseKey: "ulti_skin" };
  }

  // Pancho & Boffa flex their Boca skins on victory too!
  if (anim === "victory" && hasUltiSkin(fighterId) && (fighterId === "pancho" || fighterId === "boffa")) {
    return { img: ultiSkinImages[fighterId], isRealPose: true, poseKey: "ulti_skin" };
  }

  const frames = animFrames[fighterId] || {};

  const candidate = frames[key];
  if (candidate && candidate.complete && candidate.naturalWidth > 0) {
    return { img: candidate, isRealPose: key !== "idle", poseKey: key };
  }
  return { img: baseImages[fighterId], isRealPose: false, poseKey: "base" };
}

function drawSignaturePoseProps(ctx, fighterId, drawW, drawH, t, ultiFormTimer) {
  // Subtle, charming character-specific props during victory / select (NO ugly box overlays!)
  ctx.save();
  if (fighterId === "saimon") {
    // Takes a cool sip from a shiny whisky flask pulled from his pocket!
    const lift = 0.5 + 0.5 * Math.sin(t * 2.8);
    const fx = drawW * 0.16;
    const fy = -drawH * (0.52 + lift * 0.24);
    ctx.translate(fx, fy);
    ctx.rotate(-0.45 * lift);
    ctx.fillStyle = "#c9d4e3";
    ctx.strokeStyle = "#1a1c24";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-8, -11, 16, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#8a99ad";
    ctx.fillRect(-3, -16, 6, 5);
    ctx.strokeRect(-3, -16, 6, 5);
  } else if (fighterId === "mari") {
    // Holds up his real metallic cybernetic leg prop!
    const leg = propImages.mari_leg;
    if (leg && leg.complete && leg.naturalWidth > 0) {
      const bob = Math.sin(t * 3.5) * 4;
      ctx.save();
      ctx.translate(drawW * 0.42, -drawH * 0.62 + bob);
      ctx.rotate(-0.28);
      ctx.drawImage(leg, -26, -34, 52, 34);
      ctx.restore();
    }
  } else if (fighterId === "valencho") {
    // Orbiting RØDE mic & FL Studio fruit!
    const mic = propImages.mic;
    const fl = propImages.flstudio;
    if (mic && mic.complete && mic.naturalWidth > 0) {
      const mx = drawW * 0.42;
      const my = -drawH * 0.72 + Math.sin(t * 3) * 6;
      ctx.drawImage(mic, mx - 14, my - 16, 28, 32);
    }
    if (fl && fl.complete && fl.naturalWidth > 0) {
      const fx = -drawW * 0.42;
      const fy = -drawH * 0.64 + Math.cos(t * 3.2) * 6;
      ctx.drawImage(fl, fx - 12, fy - 18, 24, 36);
    }
  } else if (fighterId === "alelol") {
    // Floating Fume Pro vape + soft vapor puffs!
    const vape = propImages.vape1;
    if (vape && vape.complete && vape.naturalWidth > 0) {
      ctx.drawImage(vape, drawW * 0.34, -drawH * 0.68 + Math.sin(t * 3.2) * 4, 24, 26);
    }
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.8 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(220,232,245,${(1 - ph) * 0.5})`;
      ctx.beginPath();
      ctx.arc(drawW * 0.24 + ph * 22, -drawH * 0.84 - ph * 22, 4 + ph * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fighterId === "tito") {
    // Summoning glow icon pointing at his fleet!
    const suran = propImages.suran;
    if (suran && suran.complete && suran.naturalWidth > 0) {
      ctx.globalAlpha = 0.75 + Math.sin(t * 4) * 0.2;
      ctx.drawImage(suran, drawW * 0.14, -36, 64, 34);
    }
  } else if (fighterId === "mauro") {
    // Spinning soccer ball juggling
    const by = -28 - Math.abs(Math.sin(t * 4.8)) * 34;
    ctx.translate(drawW * 0.36, by);
    ctx.rotate(t * 8);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#181822";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#181822";
    ctx.fillRect(-4, -4, 8, 8);
  } else if (fighterId === "juli") {
    // Chill rising smoke wisps
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.65 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(210,220,235,${(1 - ph) * 0.45})`;
      ctx.beginPath();
      ctx.arc(drawW * 0.2 + Math.sin(t * 3 + i) * 5, -drawH * 0.84 - ph * 26, 4 + ph * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fighterId === "tossi") {
    // Neon green/cyan gamer pulses
    const r = 18 + Math.sin(t * 6) * 6;
    ctx.strokeStyle = "#39ff14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(drawW * 0.25, -drawH * 0.62, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFighterSprite(ctx, fighter, state) {
  const {
    x,
    y,
    facing = 1,
    anim = "idle",
    t = 0,
    hurtTimer = 0,
    ultiFormTimer = 0,
    ultiAura = false,
    alpha = 1,
    targetHeight = 148,
    trail = false,
    koProgress = 0,
  } = state;

  const { img, isRealPose, poseKey } = pickFrame(fighter.id, anim, ultiFormTimer, t);
  const scaleH = fighter.stats.height || 1.0;
  const poseHeightRatio = poseKey === "sweep" ? 0.78 : poseKey === "uppercut" ? 1.06 : 1.0;
  const drawH = targetHeight * scaleH * poseHeightRatio;
  const aspect = img && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.56;
  const drawW = drawH * aspect;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));

  // Ground shadow
  if (!trail) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 2, anim === "ko" ? drawH * 0.45 : Math.max(28, drawW * 0.4), 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aura behind fighter
  if (!trail && anim !== "ko" && (ultiAura || ultiFormTimer > 0)) {
    const auraColor = fighter.ulti.color;
    const pulse = 1 + Math.sin(t * 22) * 0.14;
    const grad = ctx.createRadialGradient(0, -drawH * 0.52, 10, 0, -drawH * 0.52, drawH * 0.58 * pulse);
    grad.addColorStop(0, auraColor);
    grad.addColorStop(0.55, `${auraColor}55`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -drawH * 0.5, Math.max(46, drawW * 0.65) * pulse, drawH * 0.58 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = fighter.ulti.color2;
    for (let i = 0; i < 6; i++) {
      const px = Math.sin(t * 7 + i * 2.1) * Math.max(36, drawW * 0.32);
      const py = -((t * 90 + i * 28) % drawH);
      ctx.fillRect(px, py, 3, 7);
    }
  }

  ctx.scale(facing, 1);

  let sx = 1;
  let sy = 1;
  let rot = 0;
  let ox = 0;
  let oy = 0;

  if (anim === "idle") {
    const b = Math.sin(t * 5.2);
    sy = 1 + b * 0.02;
    sx = 1 - b * 0.012;
  } else if (anim === "walk") {
    const w = Math.sin(t * 15);
    rot = w * 0.055;
    oy = -Math.abs(w) * 6;
  } else if (anim === "dash") {
    rot = 0.14;
    ox = 6;
    oy = -4;
  } else if (anim === "block") {
    sy = 0.94;
    ox = -4;
  } else if (anim === "punch" || anim === "jab" || anim === "cross") {
    ox = anim === "cross" ? 14 : 8;
    if (!isRealPose) rot = 0.14;
  } else if (anim === "uppercut") {
    ox = 6;
    oy = -14;
  } else if (anim === "kick" || anim === "air_kick") {
    ox = 12;
    if (anim === "air_kick") rot = 0.1;
  } else if (anim === "sweep") {
    ox = 12;
    oy = 2;
  } else if (anim === "hurt") {
    ox = -8;
  } else if (anim === "victory") {
    // Grounded confident breathing/stance — NO ugly jumping!
    const b = Math.sin(t * 4);
    sy = 1 + b * 0.025;
    sx = 1 - b * 0.015;
  } else if (anim === "ko") {
    // Smooth dramatic knockdown fall onto the ground with tiny bounce!
    const p = Math.min(1, Math.max(0, koProgress));
    const eased = p < 0.72 ? (p / 0.72) ** 2 : 1 - Math.sin(((p - 0.72) / 0.28) * Math.PI) * 0.08;
    rot = -eased * Math.PI * 0.49;
    oy = -Math.sin(eased * Math.PI) * 26 - eased * 18;
    ox = -eased * 18;
  }

  ctx.translate(ox, oy);
  ctx.rotate(rot);
  ctx.scale(sx, sy);

  if (trail) {
    ctx.filter = "brightness(1.3) saturate(1.4)";
  } else if (hurtTimer > 0 && anim === "hurt") {
    ctx.filter = "brightness(1.85) saturate(0.35)";
  }

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
  } else {
    ctx.fillStyle = fighter.color;
    ctx.fillRect(-20, -drawH, 40, drawH);
  }
  ctx.filter = "none";

  // Character-specific energy accents & signature victory/select props
  if (!trail) {
    if (anim === "victory") {
      drawSignaturePoseProps(ctx, fighter.id, drawW, drawH, t, ultiFormTimer);
    } else if (anim === "jab" || anim === "punch" || anim === "cross") {
      const gx = drawW * 0.46;
      const gy = -drawH * 0.68;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, 22);
      grad.addColorStop(0, "rgba(255,255,255,0.85)");
      grad.addColorStop(0.5, fighter.accent);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (anim === "block") {
      const sxBar = drawW * 0.34;
      const grad = ctx.createLinearGradient(sxBar, -drawH * 0.9, sxBar, 0);
      grad.addColorStop(0, "rgba(56,232,255,0.1)");
      grad.addColorStop(0.5, "rgba(56,232,255,0.85)");
      grad.addColorStop(1, "rgba(56,232,255,0.1)");
      ctx.fillStyle = grad;
      ctx.fillRect(sxBar, -drawH * 0.88, 7, drawH * 0.84);
    }
  }

  ctx.restore();
}

export function drawPortrait(ctx, fighter, x, y, size = 48, flipX = false, ultiForm = false) {
  const img = portraitImages[fighter.id];
  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.floor(x), Math.floor(y), Math.floor(size), Math.floor(size));
  ctx.clip();

  if (ultiForm) {
    ctx.filter = "contrast(1.12) saturate(1.22)";
  }

  if (img && img.complete && img.naturalWidth > 0) {
    if (flipX) {
      ctx.translate(x + size, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, size, size);
    } else {
      ctx.drawImage(img, x, y, size, size);
    }
  } else {
    ctx.fillStyle = "#161224";
    ctx.fillRect(x, y, size, size);
  }
  ctx.filter = "none";
  ctx.restore();
}
