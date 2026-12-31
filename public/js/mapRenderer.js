/**
 * Interactive HTML5 Canvas map renderer with smooth centering, fog of war,
 * hover tooltips, click-to-step/walk, and 8-direction Aim Mode ray previews.
 */

import {
  PALETTES,
  drawChest,
  drawCorpse,
  drawEncounter,
  drawFeature,
  drawGold,
  drawHero,
  drawItem,
  drawMonster,
  drawTerrain,
} from "./sprites.js";

const DIR_VECTORS = [
  { name: "north", dx: 0, dy: -1 },
  { name: "northeast", dx: 1, dy: -1 },
  { name: "east", dx: 1, dy: 0 },
  { name: "southeast", dx: 1, dy: 1 },
  { name: "south", dx: 0, dy: 1 },
  { name: "southwest", dx: -1, dy: 1 },
  { name: "west", dx: -1, dy: 0 },
  { name: "northwest", dx: -1, dy: -1 },
];

export class MapRenderer {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = callbacks; // { onTileClick, onAimCommit, onHoverChange }
    this.tileSize = 34;
    this.state = null;
    this.tileIndex = new Map();
    this.hoverTile = null;
    this.aimMode = null; // { verb, label } | null
    this.aimDir = null;
    this.camX = 0;
    this.camY = 0;
    this.cssW = 1;
    this.cssH = 1;
    this._raf = 0;

    this._bindEvents();
    this._resize();
    this._startLoop();
  }

  setState(state) {
    this.state = state;
    this.tileIndex.clear();
    if (state?.map?.tiles) {
      for (const tile of state.map.tiles) {
        this.tileIndex.set(`${tile.x},${tile.y}`, tile);
      }
      this.camX = state.map.pos[0];
      this.camY = state.map.pos[1];
    }
  }

  setAimMode(mode) {
    this.aimMode = mode;
    this.aimDir = null;
    this.canvas.style.cursor = mode ? "crosshair" : "pointer";
  }

  setZoom(delta) {
    this.tileSize = Math.max(20, Math.min(52, this.tileSize + delta));
  }

  _bindEvents() {
    const ro = new ResizeObserver(() => this._resize());
    ro.observe(this.canvas.parentElement);

    let downPos = null;

    this.canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const coords = this._screenToTile(e.clientX, e.clientY);
      this.hoverTile = coords;
      if (this.aimMode && this.state) {
        this.aimDir = this._snapDirection(coords.x, coords.y);
      }
      if (this.cb.onHoverChange) {
        const info = this.describeTile(coords.x, coords.y);
        this.cb.onHoverChange(info, e.clientX, e.clientY);
      }
    });

    this.canvas.addEventListener("pointerleave", () => {
      this.hoverTile = null;
      this.aimDir = null;
      if (this.cb.onHoverChange) this.cb.onHoverChange(null);
    });

    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      downPos = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener("pointerup", (e) => {
      if (!this.state || !downPos) return;
      if (e.button !== 0 && e.pointerType === "mouse") {
        downPos = null;
        return;
      }
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      downPos = null;
      // Allow up to 16px jitter on click/tap so slight mouse/finger movement still registers
      if (dist > 16) return;

      const coords = this._screenToTile(e.clientX, e.clientY);
      const snapped = this._snapDirection(coords.x, coords.y);
      if (this.aimMode) {
        if (snapped && this.cb.onAimCommit) {
          this.cb.onAimCommit(snapped.name);
        }
        return;
      }
      if (this.cb.onTileClick) {
        this.cb.onTileClick(coords.x, coords.y, snapped ? snapped.name : null);
      }
    });

    this.canvas.addEventListener("contextmenu", (e) => {
      if (this.aimMode) {
        e.preventDefault();
        if (this.cb.onAimCancel) this.cb.onAimCancel();
      }
    });

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey) {
          e.preventDefault();
          this.setZoom(e.deltaY < 0 ? 4 : -4);
        }
      },
      { passive: false }
    );
  }

  _resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = window.devicePixelRatio || 1;
    this.cssW = Math.floor(rect.width);
    this.cssH = Math.floor(rect.height);
    this.canvas.width = Math.floor(this.cssW * dpr);
    this.canvas.height = Math.floor(this.cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _screenToTile(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (Math.abs(rect.width - this.cssW) > 2 || Math.abs(rect.height - this.cssH) > 2) {
      this._resize();
    }
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const originX = Math.round(this.cssW / 2 - (this.camX + 0.5) * this.tileSize);
    const originY = Math.round(this.cssH / 2 - (this.camY + 0.5) * this.tileSize);
    return {
      x: Math.floor((sx - originX) / this.tileSize),
      y: Math.floor((sy - originY) / this.tileSize),
    };
  }

  _snapDirection(tx, ty) {
    if (!this.state) return null;
    const [px, py] = this.state.map.pos;
    const dx = tx - px;
    const dy = ty - py;
    if (dx === 0 && dy === 0) return null;
    const angle = Math.atan2(dy, dx);
    // 8 sectors of 45 degrees each
    const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    // atan2=0 is east, +pi/4 is southeast, ..., -pi/2 is north
    const order = [
      DIR_VECTORS[2], // east
      DIR_VECTORS[3], // southeast
      DIR_VECTORS[4], // south
      DIR_VECTORS[5], // southwest
      DIR_VECTORS[6], // west
      DIR_VECTORS[7], // northwest
      DIR_VECTORS[0], // north
      DIR_VECTORS[1], // northeast
    ];
    return order[idx];
  }

  describeTile(tx, ty) {
    if (!this.state) return null;
    const [px, py] = this.state.map.pos;
    if (tx === px && ty === py) return "You (click to wait 1 turn)";
    const tile = this.tileIndex.get(`${tx},${ty}`);
    if (!tile) return null;
    const parts = [];
    if (tile.monster) {
      const m = tile.monster;
      const hp = m.max_hp ? ` (${m.hp}/${m.max_hp} HP)` : "";
      const tag = m.state === "villain" ? " [Villain]" : m.state === "asleep" ? " [Asleep]" : m.state === "fleeing" ? " [Fleeing]" : "";
      parts.push(`${m.name}${hp}${tag}`);
    }
    if (tile.encounter) {
      const e = tile.encounter;
      const role = e.kind === "merchant" ? "Merchant" : e.kind === "character" ? "Person" : "Strange event";
      parts.push(`${e.name} (${role})`);
    }
    if (tile.chest) {
      parts.push(tile.chest.opened ? "Open chest" : tile.chest.locked ? "Locked chest" : "Chest");
    }
    if (tile.item) parts.push(tile.item.called || tile.item.name);
    if (tile.gold) parts.push(`${tile.gold} gold`);
    if (tile.corpse) parts.push(`Body of ${tile.corpse.name}`);
    if (tile.feature) parts.push(tile.feature.name);
    if (!parts.length) {
      const names = {
        wall: "Wall",
        floor: "Floor",
        passage: "Passage",
        door_closed: "Closed door",
        door_locked: "Locked door",
        door_open: "Open door",
        stairs_up: "Stairs up",
        stairs_down: "Stairs down",
      };
      if (names[tile.t]) parts.push(names[tile.t]);
    }
    if (!parts.length) return null;
    return tile.vis ? parts.join(" · ") : `${parts.join(" · ")} (remembered)`;
  }

  _startLoop() {
    const tick = (now) => {
      this._render(now * 0.001);
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _render(time) {
    const ctx = this.ctx;
    const band = this.state?.band || "dungeon";
    const pal = PALETTES[band] || PALETTES.dungeon;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    if (!this.state?.map) return;

    const s = this.tileSize;
    const originX = Math.round(this.cssW / 2 - (this.camX + 0.5) * s);
    const originY = Math.round(this.cssH / 2 - (this.camY + 0.5) * s);

    const minX = Math.floor(-originX / s) - 1;
    const maxX = Math.ceil((this.cssW - originX) / s) + 1;
    const minY = Math.floor(-originY / s) - 1;
    const maxY = Math.ceil((this.cssH - originY) / s) + 1;

    const [heroX, heroY] = this.state.map.pos;

    for (const tile of this.state.map.tiles) {
      if (tile.x < minX || tile.x > maxX || tile.y < minY || tile.y > maxY) continue;
      const px = originX + tile.x * s;
      const py = originY + tile.y * s;

      if (tile.t !== "unknown") {
        drawTerrain(ctx, tile, px, py, s, band, time);
      }

      if (tile.feature) drawFeature(ctx, tile.feature, px, py, s, time);
      if (tile.chest) drawChest(ctx, tile.chest, px, py, s);
      if (tile.gold) drawGold(ctx, px, py, s);
      if (tile.item) drawItem(ctx, tile.item, px, py, s);
      if (tile.corpse) drawCorpse(ctx, px, py, s);
      if (tile.encounter) drawEncounter(ctx, tile.encounter, px, py, s, time);

      // Fog of war dim for remembered (non-visible) tiles
      if (!tile.vis && tile.t !== "unknown") {
        ctx.fillStyle = "rgba(8, 10, 16, 0.58)";
        ctx.fillRect(px, py, s, s);
      }

      // Draw monsters AFTER fog-of-war dim so ESP-sensed monsters shine through!
      if (tile.monster) {
        drawMonster(ctx, tile.monster, px, py, s, time);
      }
    }

    // Draw Hero on top
    drawHero(ctx, originX + heroX * s, originY + heroY * s, s, time);

    // Aim Mode ray preview
    if (this.aimMode && this.aimDir) {
      const { dx, dy } = this.aimDir;
      for (let step = 1; step <= 14; step++) {
        const rx = heroX + dx * step;
        const ry = heroY + dy * step;
        const t = this.tileIndex.get(`${rx},${ry}`);
        const rpx = originX + rx * s;
        const rpy = originY + ry * s;

        ctx.fillStyle = t?.monster ? "rgba(255, 85, 85, 0.36)" : "rgba(255, 215, 80, 0.22)";
        ctx.fillRect(rpx + 2, rpy + 2, s - 4, s - 4);
        ctx.strokeStyle = t?.monster ? "#ff5c5c" : "#ffd85c";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(rpx + 2, rpy + 2, s - 4, s - 4);

        if (!t || t.t === "wall" || t.t === "door_closed" || t.t === "door_locked" || t.monster) {
          break;
        }
      }
    } else if (this.hoverTile) {
      const { x, y } = this.hoverTile;
      const t = this.tileIndex.get(`${x},${y}`);
      if (t) {
        const hpx = originX + x * s;
        const hpy = originY + y * s;
        const adj = Math.abs(x - heroX) <= 1 && Math.abs(y - heroY) <= 1;
        ctx.strokeStyle = adj ? "rgba(255, 232, 130, 0.85)" : "rgba(180, 210, 255, 0.5)";
        ctx.lineWidth = adj ? 2 : 1.5;
        ctx.strokeRect(hpx + 1, hpy + 1, s - 2, s - 2);
      }
    }
  }
}
