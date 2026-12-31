/**
 * Procedural Canvas 2D drawn artwork for The Game — Browser Edition.
 * Every terrain tile, scenery object, item, NPC, merchant, monster, and villain
 * is drawn as a crisp illustrated icon with depth-band color palettes.
 */

export const PALETTES = {
  town: {
    bg: "#121318",
    wallTop: "#6d665b",
    wallFace: "#4a443c",
    wallLine: "#2d2924",
    floorA: "#36332c",
    floorB: "#3d3931",
    floorJoint: "#27241f",
    passage: "#45392a",
    passageSpeck: "#5a4a36",
    accent: "#d9b468",
  },
  outpost: {
    bg: "#111015",
    wallTop: "#5c5560",
    wallFace: "#3c3640",
    wallLine: "#231f27",
    floorA: "#312c30",
    floorB: "#393338",
    floorJoint: "#221e22",
    passage: "#3f3329",
    passageSpeck: "#544335",
    accent: "#f0a94b",
  },
  dungeon: {
    bg: "#0c0e13",
    wallTop: "#555c69",
    wallFace: "#353a44",
    wallLine: "#1e2229",
    floorA: "#242830",
    floorB: "#2a2f39",
    floorJoint: "#191c22",
    passage: "#352b22",
    passageSpeck: "#4a3c2f",
    accent: "#8fb3d9",
  },
  sunken: {
    bg: "#081018",
    wallTop: "#49738f",
    wallFace: "#2b4b61",
    wallLine: "#172b3a",
    floorA: "#1c3140",
    floorB: "#213a4c",
    floorJoint: "#12212c",
    passage: "#243b42",
    passageSpeck: "#33535c",
    accent: "#6ee0e8",
  },
  burning: {
    bg: "#140908",
    wallTop: "#8f4324",
    wallFace: "#592416",
    wallLine: "#2b0f0a",
    floorA: "#2f1b19",
    floorB: "#38211e",
    floorJoint: "#1f100e",
    passage: "#3d2218",
    passageSpeck: "#63321e",
    accent: "#ff8833",
  },
};

function hash2d(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// ---------------------------------------------------------------- Terrain

export function drawTerrain(ctx, tile, px, py, s, band, time) {
  const pal = PALETTES[band] || PALETTES.dungeon;
  const n = hash2d(tile.x, tile.y);

  if (tile.t === "wall") {
    // 3D beveled stone masonry block
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(px, py, s, s);
    // Top cap
    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(px + 1, py + 1, s - 2, s * 0.68);
    // Mortar lines
    ctx.strokeStyle = pal.wallLine;
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(px, py + s * 0.36);
    ctx.lineTo(px + s, py + s * 0.36);
    ctx.moveTo(px, py + s * 0.70);
    ctx.lineTo(px + s, py + s * 0.70);
    const split1 = (tile.x + tile.y) % 2 === 0 ? 0.5 : 0.32;
    ctx.moveTo(px + s * split1, py);
    ctx.lineTo(px + s * split1, py + s * 0.36);
    ctx.moveTo(px + s * (1 - split1), py + s * 0.36);
    ctx.lineTo(px + s * (1 - split1), py + s * 0.70);
    ctx.stroke();
    // Subtle burning deep ember crack
    if (band === "burning" && n > 0.72) {
      ctx.strokeStyle = `rgba(255, 115, 30, ${0.45 + 0.25 * Math.sin(time * 3 + n * 10)})`;
      ctx.lineWidth = Math.max(1, s * 0.04);
      ctx.beginPath();
      ctx.moveTo(px + s * 0.25, py + s * 0.2);
      ctx.lineTo(px + s * 0.45, py + s * 0.52);
      ctx.lineTo(px + s * 0.72, py + s * 0.64);
      ctx.stroke();
    }
    // Top rim highlight
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(px + 1, py + 1, s - 2, Math.max(1, s * 0.06));
    return;
  }

  if (tile.t === "passage") {
    ctx.fillStyle = pal.passage;
    ctx.fillRect(px, py, s, s);
    ctx.fillStyle = pal.passageSpeck;
    const p1 = hash2d(tile.x + 11, tile.y + 3);
    const p2 = hash2d(tile.x + 5, tile.y + 19);
    ctx.beginPath();
    ctx.arc(px + s * (0.2 + p1 * 0.55), py + s * (0.2 + p2 * 0.55), s * 0.08, 0, Math.PI * 2);
    ctx.arc(px + s * (0.25 + p2 * 0.5), py + s * (0.25 + n * 0.5), s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
    return;
  }

  // Floor base (also under doors & stairs)
  ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? pal.floorA : pal.floorB;
  ctx.fillRect(px, py, s, s);
  ctx.strokeStyle = pal.floorJoint;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
  if (n > 0.78) {
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(px + s * 0.16, py + s * 0.16, s * 0.3, s * 0.22);
  }

  if (tile.t === "door_closed" || tile.t === "door_locked") {
    // Stone doorframe
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(px, py, s * 0.16, s);
    ctx.fillRect(px + s * 0.84, py, s * 0.16, s);
    // Wooden door panel
    roundRect(ctx, px + s * 0.14, py + s * 0.1, s * 0.72, s * 0.8, s * 0.06);
    ctx.fillStyle = "#8a572c";
    ctx.fill();
    ctx.strokeStyle = "#4d2e14";
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.stroke();
    // Plank lines & iron straps
    ctx.fillStyle = "#5c6470";
    ctx.fillRect(px + s * 0.16, py + s * 0.26, s * 0.68, s * 0.08);
    ctx.fillRect(px + s * 0.16, py + s * 0.66, s * 0.68, s * 0.08);
    // Brass handle
    ctx.fillStyle = "#f0c850";
    ctx.beginPath();
    ctx.arc(px + s * 0.70, py + s * 0.50, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
    if (tile.t === "door_locked") {
      // Prominent golden padlock badge
      ctx.strokeStyle = "#ffd95c";
      ctx.lineWidth = Math.max(1.5, s * 0.06);
      ctx.beginPath();
      ctx.arc(px + s * 0.5, py + s * 0.44, s * 0.11, Math.PI, 0);
      ctx.stroke();
      roundRect(ctx, px + s * 0.35, py + s * 0.44, s * 0.3, s * 0.24, s * 0.04);
      ctx.fillStyle = "#e6b422";
      ctx.fill();
      ctx.strokeStyle = "#5e4106";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (tile.t === "door_open") {
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(px, py, s * 0.14, s);
    ctx.fillRect(px + s * 0.86, py, s * 0.14, s);
    // Swung-open door leaf at top edge
    ctx.fillStyle = "#7a4c25";
    ctx.fillRect(px + s * 0.14, py + s * 0.06, s * 0.56, s * 0.16);
    ctx.strokeStyle = "#3f250e";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + s * 0.14, py + s * 0.06, s * 0.56, s * 0.16);
  } else if (tile.t === "stairs_down" || tile.t === "stairs_up") {
    const down = tile.t === "stairs_down";
    // Recessed stairwell
    roundRect(ctx, px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8, s * 0.08);
    ctx.fillStyle = down ? "#101218" : "#2d3528";
    ctx.fill();
    ctx.strokeStyle = down ? "#7de882" : "#ffe07d";
    ctx.lineWidth = Math.max(1.2, s * 0.045);
    ctx.stroke();
    // Stepped stone treads
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const frac = i / steps;
      const shade = down ? 130 - i * 24 : 75 + i * 28;
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 4})`;
      const sy = py + s * (0.18 + frac * 0.64);
      const sw = s * (down ? 0.68 - frac * 0.24 : 0.44 + frac * 0.24);
      ctx.fillRect(px + (s - sw) / 2, sy, sw, s * 0.13);
    }
    // Clear directional chevron
    ctx.fillStyle = down ? "#66ff7a" : "#ffe875";
    ctx.beginPath();
    if (down) {
      ctx.moveTo(px + s * 0.5, py + s * 0.84);
      ctx.lineTo(px + s * 0.34, py + s * 0.64);
      ctx.lineTo(px + s * 0.66, py + s * 0.64);
    } else {
      ctx.moveTo(px + s * 0.5, py + s * 0.16);
      ctx.lineTo(px + s * 0.34, py + s * 0.36);
      ctx.lineTo(px + s * 0.66, py + s * 0.36);
    }
    ctx.closePath();
    ctx.fill();
  }
}

// ---------------------------------------------------------------- Scenery

export function drawFeature(ctx, feature, px, py, s, time) {
  const name = (feature.name || "").toLowerCase();
  const cx = px + s * 0.5;
  const cy = py + s * 0.5;

  if (feature.kind === "lore") {
    // Parchment lore page with glowing seal
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.12);
    roundRect(ctx, -s * 0.26, -s * 0.32, s * 0.52, s * 0.64, s * 0.05);
    ctx.fillStyle = "#efe3c2";
    ctx.fill();
    ctx.strokeStyle = "#8a6d3b";
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.stroke();
    ctx.fillStyle = "#6e5636";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(-s * 0.17, -s * 0.18 + i * s * 0.1, s * (i === 3 ? 0.22 : 0.34), s * 0.04);
    }
    ctx.fillStyle = "#c93b3b";
    ctx.beginPath();
    ctx.arc(s * 0.11, s * 0.17, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (name.includes("lava")) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2 + px * 0.1);
    ctx.fillStyle = "#b82908";
    ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
    ctx.fillStyle = `rgba(255, ${130 + Math.floor(pulse * 70)}, 20, 0.9)`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.36, s * 0.22, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff18a";
    ctx.beginPath();
    ctx.ellipse(cx - s * 0.06, cy - s * 0.03, s * 0.16, s * 0.07, 0.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (name.includes("pool") || name.includes("water")) {
    const wave = Math.sin(time * 2.5 + px * 0.08) * s * 0.03;
    ctx.fillStyle = "#1d4f8a";
    roundRect(ctx, px + s * 0.06, py + s * 0.08, s * 0.88, s * 0.84, s * 0.26);
    ctx.fill();
    ctx.strokeStyle = "#69b7ff";
    ctx.lineWidth = Math.max(1.2, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(px + s * 0.22, cy - s * 0.1 + wave);
    ctx.quadraticCurveTo(cx, cy - s * 0.18 + wave, px + s * 0.78, cy - s * 0.1 + wave);
    ctx.moveTo(px + s * 0.28, cy + s * 0.12 - wave);
    ctx.quadraticCurveTo(cx, cy + s * 0.04 - wave, px + s * 0.72, cy + s * 0.12 - wave);
    ctx.stroke();
    return;
  }

  if (name.includes("fountain")) {
    ctx.fillStyle = "#8a929e";
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2d7dd2";
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    const spritz = 0.08 + 0.04 * Math.sin(time * 5);
    ctx.fillStyle = "#b8e6ff";
    ctx.beginPath();
    ctx.arc(cx, cy, s * spritz, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (name.includes("well")) {
    ctx.fillStyle = "#7a7d82";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.05, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#173c63";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.05, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a4f2b";
    ctx.fillRect(px + s * 0.18, py + s * 0.18, s * 0.64, s * 0.11);
    return;
  }

  if (name.includes("brazier") || name.includes("furnace") || name.includes("candles")) {
    const fl = Math.sin(time * 9 + px) * s * 0.04;
    // Glowing aura
    const grad = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.48);
    grad.addColorStop(0, "rgba(255, 165, 40, 0.45)");
    grad.addColorStop(1, "rgba(255, 120, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, s, s);
    // Iron bowl / base
    ctx.fillStyle = "#484d57";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.14, s * 0.26, 0, Math.PI);
    ctx.fill();
    // Flame
    ctx.fillStyle = "#ff6b1a";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.18, cy + s * 0.1);
    ctx.quadraticCurveTo(cx + fl, cy - s * 0.38, cx + s * 0.18, cy + s * 0.1);
    ctx.fill();
    ctx.fillStyle = "#ffe566";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.09, cy + s * 0.1);
    ctx.quadraticCurveTo(cx - fl * 0.6, cy - s * 0.18, cx + s * 0.09, cy + s * 0.1);
    ctx.fill();
    return;
  }

  if (name.includes("mushroom") || name.includes("fungus")) {
    const giant = name.includes("giant");
    const capCol = giant ? "#9c59d1" : "#67b86e";
    const drawShroom = (ox, oy, sc) => {
      ctx.fillStyle = "#e3d6b8";
      ctx.fillRect(ox - s * 0.07 * sc, oy, s * 0.14 * sc, s * 0.24 * sc);
      ctx.fillStyle = capCol;
      ctx.beginPath();
      ctx.arc(ox, oy + s * 0.04 * sc, s * 0.22 * sc, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#e8ffd6";
      ctx.beginPath();
      ctx.arc(ox - s * 0.07 * sc, oy - s * 0.06 * sc, s * 0.04 * sc, 0, Math.PI * 2);
      ctx.arc(ox + s * 0.07 * sc, oy - s * 0.03 * sc, s * 0.03 * sc, 0, Math.PI * 2);
      ctx.fill();
    };
    if (giant) {
      drawShroom(cx, cy + s * 0.04, 1.3);
    } else {
      drawShroom(cx - s * 0.14, cy + s * 0.08, 0.85);
      drawShroom(cx + s * 0.15, cy - s * 0.02, 0.72);
    }
    return;
  }

  if (name.includes("crystal")) {
    const glow = 0.65 + 0.35 * Math.sin(time * 2.8 + px);
    ctx.fillStyle = `rgba(95, 235, 255, ${0.22 * glow})`;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
    const shard = (ox, oy, w, h, rot, col) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, h * 0.4);
      ctx.lineTo(-w, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    shard(cx - s * 0.14, cy + s * 0.1, s * 0.1, s * 0.28, -0.35, "#46c2e8");
    shard(cx + s * 0.14, cy + s * 0.1, s * 0.1, s * 0.26, 0.35, "#74d8ff");
    shard(cx, cy + s * 0.06, s * 0.13, s * 0.36, 0, "#a8f0ff");
    return;
  }

  if (name.includes("altar")) {
    roundRect(ctx, px + s * 0.14, py + s * 0.28, s * 0.72, s * 0.48, s * 0.06);
    ctx.fillStyle = "#8a857e";
    ctx.fill();
    ctx.fillStyle = "#8e2d3b";
    ctx.fillRect(px + s * 0.24, py + s * 0.30, s * 0.52, s * 0.44);
    ctx.fillStyle = "#ffd966";
    ctx.fillRect(cx - s * 0.04, py + s * 0.36, s * 0.08, s * 0.28);
    ctx.fillRect(cx - s * 0.12, py + s * 0.44, s * 0.24, s * 0.07);
    return;
  }

  if (name.includes("statue")) {
    ctx.fillStyle = "#6c727d";
    ctx.fillRect(px + s * 0.24, py + s * 0.70, s * 0.52, s * 0.18);
    ctx.fillStyle = "#9aa3b0";
    ctx.beginPath();
    ctx.arc(cx, py + s * 0.28, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    roundRect(ctx, px + s * 0.30, py + s * 0.40, s * 0.40, s * 0.32, s * 0.08);
    ctx.fill();
    return;
  }

  if (name.includes("sarcophagus")) {
    roundRect(ctx, px + s * 0.22, py + s * 0.12, s * 0.56, s * 0.76, s * 0.12);
    ctx.fillStyle = "#7a756c";
    ctx.fill();
    ctx.strokeStyle = "#45423c";
    ctx.lineWidth = Math.max(1.2, s * 0.04);
    ctx.stroke();
    ctx.fillStyle = "#b8a878";
    ctx.fillRect(cx - s * 0.04, py + s * 0.26, s * 0.08, s * 0.44);
    ctx.fillRect(cx - s * 0.14, py + s * 0.36, s * 0.28, s * 0.07);
    return;
  }

  if (name.includes("grave")) {
    ctx.fillStyle = "#52463a";
    ctx.beginPath();
    ctx.ellipse(cx, py + s * 0.76, s * 0.32, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8d9299";
    ctx.beginPath();
    ctx.arc(cx, py + s * 0.38, s * 0.2, Math.PI, 0);
    ctx.lineTo(cx + s * 0.2, py + s * 0.74);
    ctx.lineTo(cx - s * 0.2, py + s * 0.74);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (name.includes("throne")) {
    ctx.fillStyle = "#b58b2a";
    ctx.fillRect(px + s * 0.26, py + s * 0.14, s * 0.48, s * 0.46);
    ctx.fillStyle = "#8f1d2c";
    ctx.fillRect(px + s * 0.32, py + s * 0.22, s * 0.36, s * 0.34);
    ctx.fillStyle = "#d4a93d";
    ctx.fillRect(px + s * 0.2, py + s * 0.56, s * 0.6, s * 0.26);
    return;
  }

  if (name.includes("anvil")) {
    ctx.fillStyle = "#5a606b";
    ctx.beginPath();
    ctx.moveTo(px + s * 0.14, py + s * 0.42);
    ctx.lineTo(px + s * 0.84, py + s * 0.42);
    ctx.lineTo(px + s * 0.72, py + s * 0.60);
    ctx.lineTo(px + s * 0.78, py + s * 0.78);
    ctx.lineTo(px + s * 0.22, py + s * 0.78);
    ctx.lineTo(px + s * 0.32, py + s * 0.58);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (name.includes("table") || name.includes("bunk") || name.includes("rack") || name.includes("lectern")) {
    ctx.fillStyle = "#825530";
    roundRect(ctx, px + s * 0.16, py + s * 0.28, s * 0.68, s * 0.44, s * 0.06);
    ctx.fill();
    ctx.strokeStyle = "#4d2f18";
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.stroke();
    return;
  }

  if (name.includes("column")) {
    ctx.fillStyle = "#9198a3";
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4a5059";
    ctx.lineWidth = Math.max(1.2, s * 0.05);
    ctx.stroke();
    return;
  }

  if (name.includes("mirror")) {
    roundRect(ctx, px + s * 0.26, py + s * 0.14, s * 0.48, s * 0.72, s * 0.1);
    ctx.fillStyle = "#85d0f2";
    ctx.fill();
    ctx.strokeStyle = "#d4af4f";
    ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.stroke();
    return;
  }

  if (name.includes("rubble")) {
    ctx.fillStyle = "#6c6f75";
    ctx.beginPath();
    ctx.arc(cx - s * 0.16, cy + s * 0.1, s * 0.14, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.14, cy + s * 0.12, s * 0.16, 0, Math.PI * 2);
    ctx.arc(cx, cy - s * 0.08, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Fallback stone/wood prop (vent, pick, etc.)
  ctx.fillStyle = "#8f7e67";
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3d3328";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---------------------------------------------------------------- Objects & Items

export function drawChest(ctx, chest, px, py, s) {
  const x = px + s * 0.18;
  const y = py + s * 0.26;
  const w = s * 0.64;
  const h = s * 0.48;
  roundRect(ctx, x, y, w, h, s * 0.06);
  ctx.fillStyle = chest.opened ? "#543a24" : "#9c622b";
  ctx.fill();
  ctx.strokeStyle = "#3d240f";
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.stroke();
  if (chest.opened) {
    // Dark hollow inside
    ctx.fillStyle = "#1c120a";
    ctx.fillRect(x + s * 0.06, y + s * 0.06, w - s * 0.12, h * 0.42);
  } else {
    // Gold trim & clasp
    ctx.fillStyle = "#e3b844";
    ctx.fillRect(x, y + h * 0.38, w, s * 0.07);
    ctx.fillRect(px + s * 0.44, y + h * 0.32, s * 0.12, s * 0.18);
  }
}

export function drawGold(ctx, px, py, s) {
  const coins = [[-0.12, 0.1], [0.12, 0.12], [0, -0.04], [-0.04, 0.18], [0.14, 0]];
  for (const [ox, oy] of coins) {
    ctx.fillStyle = "#f2c12e";
    ctx.beginPath();
    ctx.ellipse(px + s * (0.5 + ox), py + s * (0.5 + oy), s * 0.13, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#946808";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function drawCorpse(ctx, px, py, s) {
  const cx = px + s * 0.5;
  const cy = py + s * 0.54;
  ctx.fillStyle = "#8a3a3a";
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.08, s * 0.28, s * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d9cfc1";
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.18, cy - s * 0.06);
  ctx.lineTo(cx + s * 0.18, cy + s * 0.1);
  ctx.moveTo(cx + s * 0.16, cy - s * 0.08);
  ctx.lineTo(cx - s * 0.14, cy + s * 0.12);
  ctx.stroke();
  ctx.fillStyle = "#e8dfd1";
  ctx.beginPath();
  ctx.arc(cx - s * 0.1, cy - s * 0.1, s * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

function potionColor(name) {
  const n = name.toLowerCase();
  if (n.includes("heal") || n.includes("crimson") || n.includes("red") || n.includes("ruby") || n.includes("life")) return "#e63956";
  if (n.includes("blue") || n.includes("azure") || n.includes("cobalt")) return "#3b9eff";
  if (n.includes("green") || n.includes("emerald") || n.includes("jade")) return "#3dd672";
  if (n.includes("amber") || n.includes("gold") || n.includes("yellow")) return "#f5c236";
  if (n.includes("violet") || n.includes("purple") || n.includes("indigo")) return "#b56bff";
  if (n.includes("silver") || n.includes("white") || n.includes("milky")) return "#d9ecf5";
  if (n.includes("black") || n.includes("dark") || n.includes("smoky")) return "#6e6880";
  return "#ec5ce0";
}

export function drawItem(ctx, item, px, py, s) {
  const cx = px + s * 0.5;
  const cy = py + s * 0.5;
  const kind = item.kind || "item";
  const name = (item.name || "").toLowerCase();

  if (kind === "potion") {
    ctx.fillStyle = potionColor(name);
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.1, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d9f0ff";
    ctx.lineWidth = Math.max(1.2, s * 0.045);
    ctx.stroke();
    // Neck + cork
    ctx.fillStyle = "#b5d9ed";
    ctx.fillRect(cx - s * 0.07, cy - s * 0.22, s * 0.14, s * 0.16);
    ctx.fillStyle = "#a36c3b";
    ctx.fillRect(cx - s * 0.08, cy - s * 0.28, s * 0.16, s * 0.08);
    // Specular glint
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.arc(cx - s * 0.07, cy + s * 0.04, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (kind === "scroll") {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.45);
    roundRect(ctx, -s * 0.28, -s * 0.14, s * 0.56, s * 0.28, s * 0.08);
    ctx.fillStyle = "#f2e2b8";
    ctx.fill();
    ctx.strokeStyle = "#8a6835";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#c93b4b";
    ctx.fillRect(-s * 0.05, -s * 0.15, s * 0.1, s * 0.30);
    ctx.restore();
    return;
  }

  if (kind === "wand") {
    ctx.strokeStyle = "#9c622e";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(px + s * 0.22, py + s * 0.78);
    ctx.lineTo(px + s * 0.74, py + s * 0.26);
    ctx.stroke();
    ctx.fillStyle = name.includes("frost") ? "#73e6ff" : name.includes("lightning") ? "#fff066" : name.includes("sleep") ? "#c48aff" : "#ff8533";
    ctx.beginPath();
    ctx.arc(px + s * 0.75, py + s * 0.25, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (kind === "weapon") {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.75);
    if (name.includes("axe")) {
      ctx.fillStyle = "#8c572b";
      ctx.fillRect(-s * 0.04, -s * 0.32, s * 0.08, s * 0.64);
      ctx.fillStyle = "#c8d4e0";
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.28);
      ctx.quadraticCurveTo(s * 0.34, -s * 0.16, 0, s * 0.02);
      ctx.fill();
    } else {
      const len = name.includes("dagger") ? 0.24 : 0.36;
      ctx.fillStyle = name.includes("sun") || name.includes("flame") ? "#ffbb44" : name.includes("frost") ? "#8fe8ff" : "#cfdbe8";
      ctx.beginPath();
      ctx.moveTo(0, -s * len);
      ctx.lineTo(s * 0.08, s * 0.12);
      ctx.lineTo(-s * 0.08, s * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#d9a940";
      ctx.fillRect(-s * 0.16, s * 0.10, s * 0.32, s * 0.07);
      ctx.fillStyle = "#6e4422";
      ctx.fillRect(-s * 0.045, s * 0.16, s * 0.09, s * 0.18);
    }
    ctx.restore();
    return;
  }

  if (kind === "bow") {
    ctx.strokeStyle = "#b0743b";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath();
    ctx.arc(cx - s * 0.06, cy, s * 0.28, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = "#e8dfc8";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.01, cy - s * 0.27);
    ctx.lineTo(cx + s * 0.01, cy + s * 0.27);
    ctx.stroke();
    return;
  }

  if (kind === "ammo") {
    ctx.strokeStyle = "#d9b073";
    ctx.lineWidth = Math.max(1.5, s * 0.055);
    ctx.beginPath();
    ctx.moveTo(px + s * 0.24, py + s * 0.76);
    ctx.lineTo(px + s * 0.74, py + s * 0.26);
    ctx.stroke();
    ctx.fillStyle = "#d4e0eb";
    ctx.beginPath();
    ctx.moveTo(px + s * 0.78, py + s * 0.22);
    ctx.lineTo(px + s * 0.62, py + s * 0.24);
    ctx.lineTo(px + s * 0.76, py + s * 0.38);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (kind === "armor") {
    if (name.includes("shield")) {
      ctx.fillStyle = "#7a99b8";
      ctx.beginPath();
      ctx.moveTo(cx, py + s * 0.18);
      ctx.lineTo(px + s * 0.76, py + s * 0.28);
      ctx.lineTo(px + s * 0.68, py + s * 0.62);
      ctx.lineTo(cx, py + s * 0.82);
      ctx.lineTo(px + s * 0.32, py + s * 0.62);
      ctx.lineTo(px + s * 0.24, py + s * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#d9e8f5";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (name.includes("helm") || name.includes("cap") || name.includes("crown")) {
      ctx.fillStyle = "#8fa5bd";
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.06, s * 0.26, Math.PI, 0);
      ctx.lineTo(cx + s * 0.26, cy + s * 0.22);
      ctx.lineTo(cx - s * 0.26, cy + s * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1c222b";
      ctx.fillRect(cx - s * 0.16, cy + s * 0.02, s * 0.32, s * 0.07);
    } else {
      // Breastplate
      ctx.fillStyle = "#7f9ec2";
      ctx.beginPath();
      ctx.moveTo(px + s * 0.24, py + s * 0.22);
      ctx.lineTo(px + s * 0.76, py + s * 0.22);
      ctx.lineTo(px + s * 0.70, py + s * 0.76);
      ctx.lineTo(px + s * 0.30, py + s * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#cbe0f5";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    return;
  }

  if (kind === "food") {
    if (name.includes("apple")) {
      ctx.fillStyle = "#de3c3c";
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.05, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#52b848";
      ctx.beginPath();
      ctx.ellipse(cx + s * 0.08, cy - s * 0.2, s * 0.1, s * 0.05, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (name.includes("cheese")) {
      ctx.fillStyle = "#f2c94c";
      ctx.beginPath();
      ctx.moveTo(px + s * 0.2, py + s * 0.68);
      ctx.lineTo(px + s * 0.8, py + s * 0.68);
      ctx.lineTo(px + s * 0.56, py + s * 0.26);
      ctx.closePath();
      ctx.fill();
    } else {
      // Loaf / ration
      ctx.fillStyle = "#c98b44";
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.04, s * 0.3, s * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#78491b";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    return;
  }

  if (kind === "ring" || kind === "amulet") {
    ctx.strokeStyle = "#ffd154";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy + (kind === "amulet" ? s * 0.06 : 0), s * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ff66c4";
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.18, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (kind === "valuable" || kind === "treasure") {
    ctx.fillStyle = kind === "treasure" ? "#ffd747" : "#4cf2d6";
    ctx.beginPath();
    ctx.moveTo(cx, py + s * 0.16);
    ctx.lineTo(px + s * 0.8, cy);
    ctx.lineTo(cx, py + s * 0.84);
    ctx.lineTo(px + s * 0.2, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    return;
  }

  // Fallback item pouch
  ctx.fillStyle = "#c4b08b";
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------- Encounters (NPC, Merchant, Event)

export function drawEncounter(ctx, enc, px, py, s, time) {
  const cx = px + s * 0.5;
  const cy = py + s * 0.5;

  if (enc.kind === "event") {
    const alpha = enc.done ? 0.35 : 0.85;
    const pulse = 1 + 0.12 * Math.sin(time * 4);
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.38 * pulse);
    grad.addColorStop(0, "#f2b8ff");
    grad.addColorStop(0.5, "#9c4dff");
    grad.addColorStop(1, "rgba(156,77,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.38 * pulse, 0, Math.PI * 2);
    ctx.fill();
    // 4-point star
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.22);
    ctx.lineTo(cx + s * 0.06, cy - s * 0.06);
    ctx.lineTo(cx + s * 0.22, cy);
    ctx.lineTo(cx + s * 0.06, cy + s * 0.06);
    ctx.lineTo(cx, cy + s * 0.22);
    ctx.lineTo(cx - s * 0.06, cy + s * 0.06);
    ctx.lineTo(cx - s * 0.22, cy);
    ctx.lineTo(cx - s * 0.06, cy - s * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  const isMerchant = enc.kind === "merchant";
  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(cx, py + s * 0.82, s * 0.26, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak / body
  ctx.fillStyle = isMerchant ? "#c98b24" : "#2e9ca8";
  ctx.beginPath();
  ctx.moveTo(cx, py + s * 0.24);
  ctx.lineTo(px + s * 0.76, py + s * 0.80);
  ctx.lineTo(px + s * 0.24, py + s * 0.80);
  ctx.closePath();
  ctx.fill();
  // Head
  ctx.fillStyle = "#f2cfa9";
  ctx.beginPath();
  ctx.arc(cx, py + s * 0.30, s * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // Hood / Hat
  ctx.fillStyle = isMerchant ? "#ffd24c" : "#56dce8";
  ctx.beginPath();
  ctx.arc(cx, py + s * 0.26, s * 0.16, Math.PI, 0);
  ctx.fill();
  // Indicator dot (coin for merchant, speech dot for active NPC)
  if (isMerchant) {
    ctx.fillStyle = "#ffe047";
    ctx.beginPath();
    ctx.arc(px + s * 0.76, py + s * 0.22, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4d3200";
    ctx.font = `bold ${Math.max(8, Math.floor(s * 0.2))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$", px + s * 0.76, py + s * 0.23);
  } else if (!enc.done) {
    ctx.fillStyle = "#7cf7ff";
    ctx.beginPath();
    ctx.arc(px + s * 0.76, py + s * 0.20, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- Hero

export function drawHero(ctx, px, py, s, time) {
  const cx = px + s * 0.5;
  const bob = Math.sin(time * 3.5) * s * 0.025;

  // Warm torchlight halo
  const aura = ctx.createRadialGradient(cx, py + s * 0.5, s * 0.1, cx, py + s * 0.5, s * 0.72);
  aura.addColorStop(0, "rgba(255, 224, 120, 0.24)");
  aura.addColorStop(1, "rgba(255, 200, 80, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, py + s * 0.5, s * 0.72, 0, Math.PI * 2);
  ctx.fill();

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.beginPath();
  ctx.ellipse(cx, py + s * 0.84, s * 0.28, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cape
  ctx.fillStyle = "#c93b3b";
  ctx.beginPath();
  ctx.moveTo(cx, py + s * 0.30 + bob);
  ctx.lineTo(px + s * 0.76, py + s * 0.78 + bob);
  ctx.lineTo(px + s * 0.24, py + s * 0.78 + bob);
  ctx.closePath();
  ctx.fill();

  // Armored tunic
  roundRect(ctx, px + s * 0.34, py + s * 0.40 + bob, s * 0.32, s * 0.34, s * 0.08);
  ctx.fillStyle = "#5278a8";
  ctx.fill();
  ctx.strokeStyle = "#d9e6f5";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Head + golden crest
  ctx.fillStyle = "#f5d3b3";
  ctx.beginPath();
  ctx.arc(cx, py + s * 0.28 + bob, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe052";
  ctx.beginPath();
  ctx.arc(cx, py + s * 0.24 + bob, s * 0.15, Math.PI, 0);
  ctx.fill();

  // Gleaming sword in right hand
  ctx.strokeStyle = "#eef6ff";
  ctx.lineWidth = Math.max(1.8, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(px + s * 0.72, py + s * 0.56 + bob);
  ctx.lineTo(px + s * 0.88, py + s * 0.24 + bob);
  ctx.stroke();
}

// ---------------------------------------------------------------- Monsters & Villains

function monsterArchetype(name) {
  const n = name.toLowerCase();
  if (n.includes("dragon")) return "dragon";
  if (n.includes("spider")) return "spider";
  if (n.includes("centipede") || n.includes("worldgnawer")) return "worm";
  if (n.includes("bat") || n.includes("stirge")) return "bat";
  if (n.includes("rat") || n.includes("jackal") || n.includes("hound") || n.includes("cat")) return "beast";
  if (n.includes("cube")) return "cube";
  if (n.includes("watcher")) return "eye";
  if (n.includes("elemental")) return "elemental";
  if (n.includes("mindreaver")) return "squid";
  if (n.includes("mimic")) return "mimic";
  if (n.includes("skeleton") || n.includes("skeletal")) return "skeleton";
  if (n.includes("lich") || n.includes("wraith") || n.includes("vampire")) return "undead_lord";
  if (n.includes("zombie") || n.includes("ghoul") || n.includes("drowned")) return "zombie";
  if (n.includes("gargoyle")) return "gargoyle";
  if (n.includes("rust")) return "bug";
  if (n.includes("troll") || n.includes("ogre") || n.includes("bugbear")) return "brute";
  return "raider"; // kobold, goblin, hobgoblin, orc
}

export function drawMonster(ctx, m, px, py, s, time) {
  const cx = px + s * 0.5;
  const cy = py + s * 0.5;
  const name = (m.name || "").toLowerCase();
  const arch = monsterArchetype(name);
  const isVillain = m.state === "villain";

  ctx.save();
  if (m.sensed_only) {
    ctx.globalAlpha = 0.7;
  }

  // Villain boss halo
  if (isVillain) {
    const pulse = 0.36 + 0.05 * Math.sin(time * 5);
    ctx.strokeStyle = "#f25cff";
    ctx.lineWidth = Math.max(2, s * 0.065);
    ctx.beginPath();
    ctx.arc(cx, cy, s * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.48)";
  ctx.beginPath();
  ctx.ellipse(cx, py + s * 0.84, s * 0.28, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  if (arch === "dragon") {
    // Crimson/gold wings
    ctx.fillStyle = "#991b1b";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px + s * 0.06, py + s * 0.16);
    ctx.lineTo(px + s * 0.24, py + s * 0.62);
    ctx.moveTo(cx, cy);
    ctx.lineTo(px + s * 0.94, py + s * 0.16);
    ctx.lineTo(px + s * 0.76, py + s * 0.62);
    ctx.fill();
    // Body & horned head
    ctx.fillStyle = "#d92b2b";
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.1, s * 0.24, s * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f5a623";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.16, py + s * 0.22);
    ctx.lineTo(cx - s * 0.26, py + s * 0.06);
    ctx.lineTo(cx - s * 0.05, py + s * 0.18);
    ctx.moveTo(cx + s * 0.16, py + s * 0.22);
    ctx.lineTo(cx + s * 0.26, py + s * 0.06);
    ctx.lineTo(cx + s * 0.05, py + s * 0.18);
    ctx.fill();
    ctx.fillStyle = "#ffe866";
    ctx.fillRect(cx - s * 0.1, cy - s * 0.06, s * 0.06, s * 0.06);
    ctx.fillRect(cx + s * 0.04, cy - s * 0.06, s * 0.06, s * 0.06);
  } else if (arch === "spider") {
    ctx.strokeStyle = isVillain ? "#d966ff" : "#3a3542";
    ctx.lineWidth = Math.max(1.5, s * 0.055);
    for (const side of [-1, 1]) {
      for (const a of [-0.6, -0.2, 0.2, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + side * s * 0.26, cy + a * s * 0.55 - s * 0.08);
        ctx.lineTo(cx + side * s * 0.42, cy + a * s * 0.72 + s * 0.08);
        ctx.stroke();
      }
    }
    ctx.fillStyle = isVillain ? "#5c1b78" : "#2b2733";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.06, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff3b3b";
    ctx.fillRect(cx - s * 0.09, cy - s * 0.04, s * 0.05, s * 0.05);
    ctx.fillRect(cx + s * 0.04, cy - s * 0.04, s * 0.05, s * 0.05);
  } else if (arch === "cube") {
    const wob = Math.sin(time * 4) * s * 0.03;
    roundRect(ctx, px + s * 0.16 - wob * 0.5, py + s * 0.18 + wob * 0.5, s * 0.68 + wob, s * 0.64 - wob, s * 0.12);
    ctx.fillStyle = "rgba(85, 224, 210, 0.65)";
    ctx.fill();
    ctx.strokeStyle = "#a6fff5";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Floating skull inside
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.arc(cx + s * 0.06, cy, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  } else if (arch === "eye") {
    // Floating watcher / beholder
    ctx.strokeStyle = "#9c48b8";
    ctx.lineWidth = Math.max(1.5, s * 0.055);
    for (const ang of [-2.4, -1.8, -1.2, -0.7]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * s * 0.4, cy + Math.sin(ang) * s * 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = "#7a3099";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.04, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.04, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff2e4c";
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.04, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (arch === "elemental") {
    const fl = Math.sin(time * 8) * s * 0.05;
    ctx.fillStyle = "#ff5514";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.26, py + s * 0.80);
    ctx.quadraticCurveTo(cx + fl, py + s * 0.04, cx + s * 0.26, py + s * 0.80);
    ctx.fill();
    ctx.fillStyle = "#ffe047";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.14, py + s * 0.76);
    ctx.quadraticCurveTo(cx - fl * 0.5, py + s * 0.22, cx + s * 0.14, py + s * 0.76);
    ctx.fill();
  } else if (arch === "bat") {
    const flap = Math.sin(time * 9) * s * 0.07;
    ctx.fillStyle = name.includes("vampire") ? "#7a1c3b" : "#5e506e";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px + s * 0.1, cy - s * 0.18 + flap);
    ctx.lineTo(px + s * 0.22, cy + s * 0.16);
    ctx.lineTo(cx, cy + s * 0.08);
    ctx.lineTo(px + s * 0.78, cy + s * 0.16);
    ctx.lineTo(px + s * 0.9, cy - s * 0.18 + flap);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff4545";
    ctx.fillRect(cx - s * 0.07, cy - s * 0.03, s * 0.045, s * 0.045);
    ctx.fillRect(cx + s * 0.025, cy - s * 0.03, s * 0.045, s * 0.045);
  } else if (arch === "mimic") {
    drawChest(ctx, { opened: false }, px, py, s);
    // Snapping teeth + tongue!
    ctx.fillStyle = "#2b0a14";
    ctx.fillRect(px + s * 0.22, py + s * 0.44, s * 0.56, s * 0.16);
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px + s * (0.26 + i * 0.13), py + s * 0.44, s * 0.06, s * 0.07);
    }
    ctx.fillStyle = "#ff4d94";
    ctx.beginPath();
    ctx.ellipse(cx, py + s * 0.58, s * 0.14, s * 0.07, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (arch === "skeleton") {
    ctx.fillStyle = "#e8e2d5";
    ctx.beginPath();
    ctx.arc(cx, py + s * 0.30, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - s * 0.04, py + s * 0.44, s * 0.08, s * 0.32);
    ctx.fillRect(cx - s * 0.18, py + s * 0.48, s * 0.36, s * 0.06);
    ctx.fillRect(cx - s * 0.14, py + s * 0.58, s * 0.28, s * 0.06);
    ctx.fillStyle = "#181a1f";
    ctx.fillRect(cx - s * 0.08, py + s * 0.26, s * 0.05, s * 0.06);
    ctx.fillRect(cx + s * 0.03, py + s * 0.26, s * 0.05, s * 0.06);
  } else if (arch === "undead_lord" || arch === "squid") {
    ctx.fillStyle = arch === "squid" ? "#7a46a8" : name.includes("vampire") ? "#6e162e" : "#3b235c";
    ctx.beginPath();
    ctx.moveTo(cx, py + s * 0.20);
    ctx.lineTo(px + s * 0.80, py + s * 0.82);
    ctx.lineTo(px + s * 0.20, py + s * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = arch === "squid" ? "#b37ae6" : "#d9e2ec";
    ctx.beginPath();
    ctx.arc(cx, py + s * 0.30, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff4275";
    ctx.fillRect(cx - s * 0.08, py + s * 0.27, s * 0.05, s * 0.05);
    ctx.fillRect(cx + s * 0.03, py + s * 0.27, s * 0.05, s * 0.05);
  } else if (arch === "beast") {
    const col = name.includes("ash") ? "#c4562d" : name.includes("cat") ? "#a17ae6" : name.includes("rat") ? "#8c7a6b" : "#b58d59";
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.1, s * 0.28, s * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - s * 0.20, cy - s * 0.02, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffdf4f";
    ctx.fillRect(cx - s * 0.26, cy - s * 0.06, s * 0.05, s * 0.05);
  } else if (arch === "worm") {
    ctx.fillStyle = name.includes("world") ? "#b5482a" : "#9c7e2f";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + s * (0.24 + i * 0.17), cy + (i % 2 ? -s * 0.08 : s * 0.08), s * (0.14 + (i === 0 ? 0.04 : 0)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffe666";
    ctx.fillRect(px + s * 0.18, cy - s * 0.04, s * 0.06, s * 0.06);
  } else if (arch === "brute" || arch === "gargoyle") {
    const col = arch === "gargoyle" ? "#7e8591" : name.includes("troll") ? "#4a7d4a" : "#9c5e3a";
    ctx.fillStyle = col;
    roundRect(ctx, px + s * 0.22, py + s * 0.34, s * 0.56, s * 0.46, s * 0.12);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, py + s * 0.28, s * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff5938";
    ctx.fillRect(cx - s * 0.09, py + s * 0.24, s * 0.06, s * 0.06);
    ctx.fillRect(cx + s * 0.03, py + s * 0.24, s * 0.06, s * 0.06);
  } else {
    // Raiders, zombies, bugs
    const col =
      arch === "zombie" ? (name.includes("drowned") ? "#4d8a8a" : "#6c8c62") :
      arch === "bug" ? "#a85632" :
      name.includes("orc") ? "#5b8546" :
      name.includes("kobold") ? "#b85f3b" : "#68a347";
    ctx.fillStyle = col;
    roundRect(ctx, px + s * 0.30, py + s * 0.42, s * 0.40, s * 0.36, s * 0.1);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, py + s * 0.30, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff4d4d";
    ctx.fillRect(cx - s * 0.08, py + s * 0.26, s * 0.05, s * 0.05);
    ctx.fillRect(cx + s * 0.03, py + s * 0.26, s * 0.05, s * 0.05);
  }

  // Status badges (asleep / fleeing)
  if (m.state === "asleep") {
    ctx.fillStyle = "#a3d8ff";
    ctx.font = `bold ${Math.max(8, Math.floor(s * 0.22))}px sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("zZ", px + s * 0.94, py + s * 0.04);
  } else if (m.state === "fleeing") {
    ctx.fillStyle = "#ffbe4f";
    ctx.font = `bold ${Math.max(9, Math.floor(s * 0.24))}px sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("!", px + s * 0.92, py + s * 0.04);
  }

  // Injured HP bar
  if (m.max_hp > 0 && m.hp < m.max_hp) {
    const bw = s * 0.76;
    const bh = Math.max(3, s * 0.1);
    const bx = px + (s - bw) / 2;
    const by = py + s * 0.86;
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(bx, by, bw, bh);
    const frac = Math.max(0, m.hp / m.max_hp);
    ctx.fillStyle = frac > 0.5 ? "#5bd669" : frac > 0.25 ? "#f0b43c" : "#f04848";
    ctx.fillRect(bx + 1, by + 1, Math.max(1, (bw - 2) * frac), bh - 2);
  }

  ctx.restore();
}

// ---------------------------------------------------------------- Legend Preview Helper

export function renderLegendIcon(canvas, section, entry) {
  const ctx = canvas.getContext("2d");
  const s = canvas.width;
  ctx.clearRect(0, 0, s, s);
  const t = 0;

  if (section === "Places") {
    const map = {
      you: () => { drawTerrain(ctx, { x: 0, y: 0, t: "floor" }, 0, 0, s, "dungeon", t); drawHero(ctx, 0, 0, s, t); },
      wall: () => drawTerrain(ctx, { x: 0, y: 0, t: "wall" }, 0, 0, s, "dungeon", t),
      floor: () => drawTerrain(ctx, { x: 0, y: 0, t: "floor" }, 0, 0, s, "dungeon", t),
      passage: () => drawTerrain(ctx, { x: 0, y: 0, t: "passage" }, 0, 0, s, "dungeon", t),
      "closed door": () => drawTerrain(ctx, { x: 0, y: 0, t: "door_closed" }, 0, 0, s, "dungeon", t),
      "open door": () => drawTerrain(ctx, { x: 0, y: 0, t: "door_open" }, 0, 0, s, "dungeon", t),
      "stairs up": () => drawTerrain(ctx, { x: 0, y: 0, t: "stairs_up" }, 0, 0, s, "dungeon", t),
      "stairs down": () => drawTerrain(ctx, { x: 0, y: 0, t: "stairs_down" }, 0, 0, s, "dungeon", t),
    };
    (map[entry.name] || map.floor)();
    return;
  }

  drawTerrain(ctx, { x: 0, y: 0, t: "floor" }, 0, 0, s, "dungeon", t);

  if (section === "Scenery") {
    drawFeature(ctx, { name: entry.name, kind: "scenery" }, 0, 0, s, t);
  } else if (section === "Creatures") {
    drawMonster(ctx, { name: entry.name, state: "hostile", hp: 10, max_hp: 10 }, 0, 0, s, t);
  } else {
    const n = entry.name.toLowerCase();
    if (n === "gold") drawGold(ctx, 0, 0, s);
    else if (n.includes("read")) drawFeature(ctx, { name: "lore", kind: "lore" }, 0, 0, s, t);
    else if (n === "chest") drawChest(ctx, { opened: false }, 0, 0, s);
    else if (n === "open chest") drawChest(ctx, { opened: true }, 0, 0, s);
    else if (n.includes("body")) drawCorpse(ctx, 0, 0, s);
    else if (n.includes("talk")) drawEncounter(ctx, { kind: "character", done: false }, 0, 0, s, t);
    else if (n.includes("merchant")) drawEncounter(ctx, { kind: "merchant", done: false }, 0, 0, s, t);
    else if (n.includes("strange")) drawEncounter(ctx, { kind: "event", done: false }, 0, 0, s, t);
    else {
      const kindMap = {
        potion: "potion", weapon: "weapon", armor: "armor", food: "food",
        bow: "bow", arrows: "ammo", wand: "wand", scroll: "scroll",
        "gem or valuable": "valuable", ring: "ring", amulet: "amulet",
        treasure: "treasure", dagger: "weapon", "battle axe": "weapon",
        bread: "food", apple: "food", cheese: "food",
      };
      drawItem(ctx, { name: entry.name, kind: kindMap[n] || "item" }, 0, 0, s);
    }
  }
}
