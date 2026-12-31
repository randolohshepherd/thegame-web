/**
 * Main browser controller for The Game — Browser Edition.
 *
 * Movement keys:
 *   WASD + QEZX (diagonals) + Arrow keys + Numpad (1-9, 5=wait)
 *   Shift + direction = Run straight until something needs attention
 *   Space / . / Numpad5 = Wait 1 turn
 */

import { WebAudioEngine } from "./audio.js";
import { GameEngine } from "./engine.js?v=3";
import { MapRenderer } from "./mapRenderer.js?v=3";
import { renderLegendIcon } from "./sprites.js";

const SAVE_KEY = "thegame_web_save_v1";
const PREFS_KEY = "thegame_web_prefs_v1";

// Exact movement map: WASD + QEZX + Arrows + Numpad
const MOVE_KEYS = {
  KeyW: "north",
  ArrowUp: "north",
  Numpad8: "north",

  KeyS: "south",
  ArrowDown: "south",
  Numpad2: "south",

  KeyA: "west",
  ArrowLeft: "west",
  Numpad4: "west",

  KeyD: "east",
  ArrowRight: "east",
  Numpad6: "east",

  KeyQ: "northwest",
  Numpad7: "northwest",

  KeyE: "northeast",
  Numpad9: "northeast",

  KeyZ: "southwest",
  Numpad1: "southwest",

  KeyX: "southeast",
  Numpad3: "southeast",
};

const SLOT_LABELS = {
  weapon: "Weapon",
  bow: "Bow",
  armor: "Armor",
  helmet: "Helmet",
  shield: "Shield",
  ring: "Ring",
  amulet: "Amulet",
};

// Matches thegame/game.py INVENTORY_SECTIONS order
const INVENTORY_SECTIONS = [
  { heading: "Weapons", icon: "⚔", kinds: ["weapon", "bow"] },
  { heading: "Arrows", icon: "🏹", kinds: ["ammo"] },
  { heading: "Armor", icon: "🛡", kinds: ["armor"] },
  { heading: "Wands", icon: "⚡", kinds: ["wand"] },
  { heading: "Scrolls", icon: "📜", kinds: ["scroll"] },
  { heading: "Potions", icon: "🧪", kinds: ["potion"] },
  { heading: "Food", icon: "🍖", kinds: ["food"] },
  { heading: "Rings & Amulets", icon: "💍", kinds: ["ring", "amulet"] },
  { heading: "Valuables", icon: "💎", kinds: ["valuable"] },
  { heading: "Quest & Other", icon: "✦", kinds: [] },
];
const SORTED_KINDS = new Set(INVENTORY_SECTIONS.flatMap((s) => s.kinds));

const engine = new GameEngine();
const audio = new WebAudioEngine();

let state = null;
let renderer = null;
let aimMode = null; // { commandPrefix, label, allowAround }
let walkTimer = null;
let toastTimer = null;
let legendBuilt = false;
let prevInventoryCounts = null; // Map<signature, totalQty> for highlighting newly obtained items

// DOM references
const $ = (id) => document.getElementById(id);

const els = {
  loadingOverlay: $("loading-overlay"),
  loadingStatus: $("loading-status"),
  loadingFill: $("loading-fill"),
  app: $("app"),
  locationTitle: $("location-title"),
  statusBadges: $("status-badges"),
  hpFill: $("hp-fill"),
  hpText: $("hp-text"),
  mpFill: $("mp-fill"),
  mpText: $("mp-text"),
  xpFill: $("xp-fill"),
  xpText: $("xp-text"),
  statAtk: $("stat-atk"),
  statDef: $("stat-def"),
  statGold: $("stat-gold"),
  statRevivals: $("stat-revivals"),
  mapCanvas: $("map-canvas"),
  aimBanner: $("aim-banner"),
  aimText: $("aim-text"),
  mapToast: $("map-toast"),
  mapTooltip: $("map-tooltip"),
  dpad: $("dpad"),
  actionBar: $("action-bar"),
  storyLog: $("story-log"),
  dialogueBox: $("dialogue-box"),
  tabPackBadge: $("tab-pack-badge"),
  tabGearBadge: $("tab-gear-badge"),
  gearAtk: $("gear-atk"),
  gearDef: $("gear-def"),
  gearGrid: $("gear-grid"),
  inventoryList: $("inventory-list"),
  packCount: $("pack-count"),
  storyTitle: $("story-title"),
  storyGoal: $("story-goal"),
  storyStage: $("story-stage"),
  questsSection: $("quests-section"),
  questsList: $("quests-list"),
  journalList: $("journal-list"),
  storyScore: $("story-score"),
  storyDeepest: $("story-deepest"),
  storyTurn: $("story-turn"),
  btnSound: $("btn-sound"),
  btnDpad: $("btn-dpad"),
  tradeTitle: $("trade-title"),
  tradeGold: $("trade-gold"),
  tradeBuyList: $("trade-buy-list"),
  tradeSellList: $("trade-sell-list"),
};

// ---------------------------------------------------------------- Persistence

function loadStoredSave() {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

function storeSave(jsonStr) {
  if (!jsonStr) return;
  try {
    localStorage.setItem(SAVE_KEY, jsonStr);
  } catch {
    showToast("Could not write save to browser storage.");
  }
}

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
  } catch {
    return {};
  }
}

function savePrefs(patch) {
  const next = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------- Toast & Modals

function showToast(text, duration = 2600) {
  els.mapToast.textContent = text;
  els.mapToast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.mapToast.classList.add("hidden"), duration);
}

function openModal(id) {
  stopAutoWalk();
  cancelAim();
  $(id).classList.remove("hidden");
}

function closeModal(id) {
  $(id).classList.add("hidden");
}

function anyModalOpen() {
  return Boolean(document.querySelector(".modal:not(.hidden)"));
}

function confirmDialog(title, message) {
  return new Promise((resolve) => {
    $("confirm-title").textContent = title;
    $("confirm-message").textContent = message;
    const modal = $("modal-confirm");
    modal.classList.remove("hidden");

    const cleanup = (ans) => {
      modal.classList.add("hidden");
      $("confirm-yes").onclick = null;
      $("confirm-no").onclick = null;
      resolve(ans);
    };
    $("confirm-yes").onclick = () => cleanup(true);
    $("confirm-no").onclick = () => cleanup(false);
  });
}

// ---------------------------------------------------------------- Story Log

function appendMessages(messages) {
  if (!messages?.length) return;
  for (const m of messages) {
    const p = document.createElement("p");
    p.className = `msg ${m.kind || "room"}`;
    p.textContent = m.text;
    els.storyLog.appendChild(p);
  }
  // Keep DOM snappy
  while (els.storyLog.children.length > 600) {
    els.storyLog.removeChild(els.storyLog.firstChild);
  }
  els.storyLog.scrollTop = els.storyLog.scrollHeight;
}

function clearLog() {
  els.storyLog.innerHTML = "";
}

// ---------------------------------------------------------------- Aim Mode & Auto-Walk

function enterAim(commandPrefix, label, allowAround = false) {
  stopAutoWalk();
  aimMode = { commandPrefix, label, allowAround };
  els.aimText.textContent = label;
  els.aimBanner.classList.remove("hidden");
  renderer.setAimMode(aimMode);
}

function cancelAim() {
  if (!aimMode) return;
  aimMode = null;
  els.aimBanner.classList.add("hidden");
  renderer?.setAimMode(null);
}

function commitAim(dirName) {
  if (!aimMode) return;
  const cmd = `${aimMode.commandPrefix} ${dirName}`;
  cancelAim();
  executeCommand(cmd);
}

function stopAutoWalk() {
  if (walkTimer) {
    clearTimeout(walkTimer);
    walkTimer = null;
  }
}

function startAutoWalk(steps) {
  stopAutoWalk();
  if (!steps.length) return;
  const queue = [...steps];

  const nextStep = () => {
    if (!queue.length || !state || state.over || anyModalOpen() || aimMode) {
      walkTimer = null;
      return;
    }
    const prevMonsters = new Set(
      (state.map?.tiles || [])
        .filter((t) => t.vis && t.monster)
        .map((t) => `${t.x},${t.y}:${t.monster.name}`)
    );
    const prevHp = state.player.health;
    const dir = queue.shift();
    const res = executeCommand(dir);

    // Stop auto-walk if anything noteworthy happened, combat started, or a new monster appeared
    const curMonsters = (state.map?.tiles || []).filter((t) => t.vis && t.monster);
    const newFoe = curMonsters.some(
      (t) => !prevMonsters.has(`${t.x},${t.y}:${t.monster.name}`)
    );
    const hasImportantMsg = (res.messages || []).some(
      (m) => m.kind === "combat" || m.kind === "story" || m.kind === "choice" || m.kind === "error"
    );
    if (
      res.only_error ||
      res.dead ||
      res.open_trade ||
      state.fighting ||
      state.player.health < prevHp ||
      newFoe ||
      hasImportantMsg ||
      state.dialogue?.answers?.length
    ) {
      walkTimer = null;
      return;
    }
    if (queue.length) {
      walkTimer = setTimeout(nextStep, 55);
    } else {
      walkTimer = null;
    }
  };
  nextStep();
}

// ---------------------------------------------------------------- Turn Execution

function applyResult(res, { clear = false } = {}) {
  if (clear) {
    clearLog();
    prevInventoryCounts = null;
  }

  if (res.autosave_json) {
    storeSave(res.autosave_json);
    showToast("Game autosaved.");
  }

  audio.playTurnSounds(res.sounds);
  audio.setAmbience(res.ambience);

  if (res.only_error) {
    showToast(res.messages[0]?.text || "Can't do that.");
    state = res.state;
    renderAll();
    return;
  }

  appendMessages(res.messages);
  state = res.state;
  renderAll();

  if (res.dead) {
    const saved = loadStoredSave();
    if (saved) {
      const revived = engine.reviveFromSave(saved);
      storeSave(revived.save_json);
      appendMessages(revived.messages);
      audio.playTurnSounds(revived.sounds);
      audio.setAmbience(revived.ambience);
      state = revived.state;
      prevInventoryCounts = null;
      renderAll();
    }
    return;
  }

  if (res.open_trade && state.merchant) {
    renderTradeModal();
    openModal("modal-trade");
  }
}

function executeCommand(command, confirmSell = null) {
  const res = engine.runCommand(command, confirmSell);
  applyResult(res);
  return res;
}

// ---------------------------------------------------------------- Rendering

function renderAll() {
  if (!state) return;
  renderer.setState(state);
  renderHeaderAndHud();
  renderActionBar();
  renderDialogue();
  renderPackAndGear();
  renderJournal();
  if (!$("modal-trade").classList.contains("hidden")) {
    if (state.merchant) renderTradeModal();
    else closeModal("modal-trade");
  }
}

function renderHeaderAndHud() {
  const loc = state.place
    ? `${state.room_name}, ${state.where}`
    : `${state.room_name}, Depth ${state.depth}`;
  els.locationTitle.textContent = loc;

  els.statusBadges.innerHTML = "";
  for (const word of state.status_words || []) {
    const span = document.createElement("span");
    span.className = `badge ${word === "VICTORY" ? "victory" : ""}`;
    span.textContent = word;
    els.statusBadges.appendChild(span);
  }
  if (state.fighting) {
    const span = document.createElement("span");
    span.className = "badge fighting";
    span.textContent = "FIGHTING";
    els.statusBadges.appendChild(span);
  } else if (state.over) {
    const span = document.createElement("span");
    span.className = "badge fighting";
    span.textContent = "DEAD";
    els.statusBadges.appendChild(span);
  }

  const p = state.player;
  const hpPct = Math.max(0, Math.min(100, (p.health / Math.max(1, p.max_health)) * 100));
  els.hpFill.style.width = `${hpPct}%`;
  els.hpFill.classList.toggle("low", hpPct <= 25);
  els.hpText.textContent = `${p.health}/${p.max_health}`;

  const mpPct = Math.max(0, Math.min(100, (p.mana / Math.max(1, p.max_mana)) * 100));
  els.mpFill.style.width = `${mpPct}%`;
  els.mpText.textContent = `${p.mana}/${p.max_mana}`;

  const xpPct = Math.max(0, Math.min(100, (p.experience / Math.max(1, p.next_xp)) * 100));
  els.xpFill.style.width = `${xpPct}%`;
  els.xpText.textContent = `Lv ${p.level}`;

  els.statAtk.textContent = p.attack;
  els.statDef.textContent = p.defense;
  els.statGold.textContent = p.gold;
  els.statRevivals.textContent = state.revivals;
}

function makePill(label, cls, onClick, title = "") {
  const btn = document.createElement("button");
  btn.className = `pill ${cls}`;
  btn.textContent = label;
  if (title) btn.title = title;
  btn.onclick = (e) => {
    btn.blur();
    onClick(e);
  };
  return btn;
}

function renderActionBar() {
  const bar = els.actionBar;
  bar.innerHTML = "";
  const a = state.actions;

  // Stairs
  if (a.stairs === "down") {
    bar.appendChild(makePill("⬇ Descend Stairs", "primary", () => executeCommand("down"), "Shortcut: > or Enter"));
  } else if (a.stairs === "up") {
    bar.appendChild(makePill("⬆ Ascend Stairs", "primary", () => executeCommand("up"), "Shortcut: < or Enter"));
  }

  // Trade
  if (state.merchant) {
    bar.appendChild(
      makePill(`🪙 Trade (${state.merchant.name})`, "primary", () => {
        renderTradeModal();
        openModal("modal-trade");
      })
    );
  }

  // Talkable NPCs (excluding already-adjacent merchant to avoid clutter)
  for (const name of a.talkable) {
    if (state.merchant && state.merchant.name === name) continue;
    bar.appendChild(makePill(`💬 Speak: ${name}`, "accent", () => executeCommand(`talk ${name}`)));
  }

  // Takeable loot
  if (a.takeable.length > 1) {
    bar.appendChild(makePill(`✋ Take All (${a.takeable.length})`, "primary", () => executeCommand("take all"), "Shortcut: T"));
  }
  for (const name of a.takeable.slice(0, 3)) {
    bar.appendChild(makePill(`Take ${name}`, "", () => executeCommand(`take ${name}`)));
  }

  // Open / Close / Examine / Eat corpse
  for (const name of a.openable.slice(0, 2)) {
    bar.appendChild(makePill(`🔓 Open ${name}`, "accent", () => executeCommand(`open ${name}`), "Shortcut: O"));
  }
  if (a.closable.length) {
    bar.appendChild(makePill("🚪 Close door", "", () => executeCommand("close door"), "Shortcut: C"));
  }
  for (const name of a.examinable.slice(0, 2)) {
    bar.appendChild(makePill(`🔍 Examine ${name}`, "", () => executeCommand(`look at ${name}`)));
  }
  for (const name of a.edible_here.slice(0, 2)) {
    bar.appendChild(makePill(`🍖 Eat ${name}`, "", () => executeCommand(`eat ${name}`)));
  }

  // Combat actions
  for (const name of a.attackable.slice(0, 2)) {
    bar.appendChild(makePill(`⚔ Attack ${name}`, "combat", () => executeCommand(`attack ${name}`)));
  }
  if (a.kickable.length) {
    const target = a.kickable[0];
    bar.appendChild(makePill(`🥾 Kick ${target}`, "combat", () => executeCommand(`kick ${target}`), "Shortcut: K"));
  }
  if (a.can_fire) {
    bar.appendChild(
      makePill("🏹 Fire", "combat", () => enterAim("fire", "Fire which way? Click map or press a direction key"), "Shortcut: F")
    );
  }
  if (a.zappable.length === 1) {
    const wand = a.zappable[0];
    bar.appendChild(
      makePill(`⚡ Zap ${wand}`, "combat", () => enterAim(`zap ${wand}`, `Zap ${wand} which way? Click map or press a direction key`), "Shortcut: V")
    );
  } else if (a.zappable.length > 1) {
    bar.appendChild(
      makePill("⚡ Zap Wand…", "combat", () => {
        switchSideTab("pack");
        showToast("Pick a wand to zap in your Backpack.");
      }, "Shortcut: V")
    );
  }
  if (state.fighting) {
    bar.appendChild(makePill("🏃 Flee", "danger", () => executeCommand("flee")));
  }

  // Always available utilities
  bar.appendChild(makePill("👁 Look", "", () => executeCommand("look"), "Look around (R)"));
  bar.appendChild(makePill("⏳ Wait", "", () => executeCommand("wait"), "Wait 1 turn (Space / .)"));
}

function renderDialogue() {
  const answers = state.dialogue?.answers || [];
  if (!answers.length) {
    els.dialogueBox.classList.add("hidden");
    els.dialogueBox.innerHTML = "";
    return;
  }
  els.dialogueBox.classList.remove("hidden");
  els.dialogueBox.innerHTML = "";

  const header = document.createElement("div");
  header.className = "dialogue-header";
  header.textContent = state.dialogue.speaker
    ? `Speaking with ${state.dialogue.speaker} — Choose an answer (keys 1–${answers.length})`
    : "Choose an answer";
  els.dialogueBox.appendChild(header);

  answers.forEach((text, i) => {
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.innerHTML = `<span class="choice-num">${i + 1}.</span><span></span>`;
    btn.querySelector("span:last-child").textContent = text;
    btn.onclick = () => executeCommand(`choose ${i + 1}`);
    els.dialogueBox.appendChild(btn);
  });
}

function itemStackKey(item) {
  // Equipped items always get their own row; identical unequipped items stack cleanly
  if (item.equipped_slot) return `eq:${item.equipped_slot}:${item.index}`;
  return `${item.kind}|${item.name}|${item.charges}|${item.attack_bonus}|${item.defense_bonus}|${item.key_item ? 1 : 0}`;
}

function renderPackAndGear() {
  // Dedicated Gear tab
  let equippedCount = 0;
  els.gearGrid.innerHTML = "";
  if (els.gearAtk) els.gearAtk.textContent = state.player.attack;
  if (els.gearDef) els.gearDef.textContent = state.player.defense;

  for (const [slot, label] of Object.entries(SLOT_LABELS)) {
    const item = state.equipment[slot];
    const card = document.createElement("div");
    card.className = `gear-slot ${item ? "equipped" : ""}`;
    if (item) {
      equippedCount++;
      const top = document.createElement("div");
      top.className = "gear-slot-top";

      const slotSpan = document.createElement("span");
      slotSpan.className = "slot-name";
      slotSpan.textContent = label;
      top.appendChild(slotSpan);

      top.appendChild(
        makePill("Unequip", "small", () => executeCommand(`equip ${item.name}`), `Unequip ${item.name}`)
      );
      card.appendChild(top);

      const nameEl = document.createElement("div");
      nameEl.className = "slot-item";
      const bonuses = [];
      if (item.attack_bonus) bonuses.push(`+${item.attack_bonus} Atk`);
      if (item.defense_bonus) bonuses.push(`+${item.defense_bonus} Def`);
      if (item.two_handed) bonuses.push("2H");
      if (item.element) bonuses.push(item.element);
      nameEl.textContent = bonuses.length ? `${item.name} (${bonuses.join(", ")})` : item.name;
      card.appendChild(nameEl);

      if (item.description) {
        const desc = document.createElement("div");
        desc.className = "slot-desc";
        desc.textContent = item.description;
        card.appendChild(desc);
      }
    } else {
      card.innerHTML = `<span class="slot-name">${label}</span><span class="slot-empty">Empty</span>`;
    }
    els.gearGrid.appendChild(card);
  }
  if (els.tabGearBadge) {
    els.tabGearBadge.textContent = String(equippedCount);
    els.tabGearBadge.classList.toggle("hidden", equippedCount === 0);
  }

  // Backpack counts & live tab badge
  const inv = state.inventory || [];
  els.packCount.textContent = `(${inv.length})`;
  if (els.tabPackBadge) {
    els.tabPackBadge.textContent = String(inv.length);
    els.tabPackBadge.classList.toggle("hidden", inv.length === 0);
  }

  // Detect newly added / increased items compared to the previous render
  const nextCounts = new Map();
  for (const item of inv) {
    const sig = `${item.kind}|${item.name}`;
    nextCounts.set(sig, (nextCounts.get(sig) || 0) + Math.max(1, item.count || 1));
  }
  const newlyAddedSigs = new Set();
  if (prevInventoryCounts !== null) {
    for (const [sig, qty] of nextCounts.entries()) {
      if (qty > (prevInventoryCounts.get(sig) || 0)) {
        newlyAddedSigs.add(sig);
      }
    }
  }
  prevInventoryCounts = nextCounts;

  if (newlyAddedSigs.size > 0) {
    els.tabPackBadge.classList.remove("pulse");
    // Force reflow so pulse restarts cleanly on consecutive pickups
    void els.tabPackBadge.offsetWidth;
    els.tabPackBadge.classList.add("pulse");
  }

  // Preserve current scroll position when nothing new was added
  const prevScrollTop = els.inventoryList.scrollTop;
  els.inventoryList.innerHTML = "";

  if (!inv.length) {
    const empty = document.createElement("p");
    empty.className = "muted-text";
    empty.textContent = "Your pack is empty.";
    els.inventoryList.appendChild(empty);
    return;
  }

  let firstNewRow = null;

  // Group backpack items by type in canonical INVENTORY_SECTIONS order
  for (const section of INVENTORY_SECTIONS) {
    const matched = inv.filter((item) =>
      section.kinds.length
        ? section.kinds.includes(item.kind)
        : !SORTED_KINDS.has(item.kind)
    );
    if (!matched.length) continue;

    // Sort: equipped first, then by kind order within section, then alphabetically
    matched.sort((a, b) => {
      const eqDiff = (a.equipped_slot ? 0 : 1) - (b.equipped_slot ? 0 : 1);
      if (eqDiff !== 0) return eqDiff;
      if (section.kinds.length > 1) {
        const kDiff = section.kinds.indexOf(a.kind) - section.kinds.indexOf(b.kind);
        if (kDiff !== 0) return kDiff;
      }
      return a.name.localeCompare(b.name);
    });

    // Stack identical unequipped items onto a single compact row
    const groupedRows = [];
    const byKey = new Map();
    for (const item of matched) {
      const key = itemStackKey(item);
      const qty = Math.max(1, item.count || 1);
      if (!item.equipped_slot && byKey.has(key)) {
        byKey.get(key).qty += qty;
      } else {
        const entry = { item, qty };
        groupedRows.push(entry);
        if (!item.equipped_slot) byKey.set(key, entry);
      }
    }

    const groupEl = document.createElement("div");
    groupEl.className = "inv-group";

    const headerEl = document.createElement("div");
    headerEl.className = "inv-group-header";
    const sectionQty = matched.reduce((s, it) => s + Math.max(1, it.count || 1), 0);
    headerEl.innerHTML = `<span>${section.icon} ${section.heading}</span><span class="inv-group-count">${sectionQty}</span>`;
    groupEl.appendChild(headerEl);

    for (const { item, qty } of groupedRows) {
      const row = document.createElement("div");
      const sig = `${item.kind}|${item.name}`;
      const isNew = newlyAddedSigs.has(sig);
      row.className = `inv-row${isNew ? " newly-added" : ""}`;
      row.title = item.description;
      if (isNew && !firstNewRow) firstNewRow = row;

      const top = document.createElement("div");
      top.className = "inv-top";

      const nameEl = document.createElement("span");
      nameEl.className = "inv-name";
      let label = qty > 1 ? `${item.name} ×${qty}` : item.name;
      if (item.kind === "wand") label += ` (${item.charges})`;
      else if (item.attack_bonus && item.kind !== "ammo") label += ` (+${item.attack_bonus})`;
      else if (item.defense_bonus) label += ` (+${item.defense_bonus})`;
      nameEl.textContent = label;
      top.appendChild(nameEl);

      if (item.equipped_slot) {
        const tag = document.createElement("span");
        tag.className = "inv-tag";
        tag.textContent = item.equipped_slot;
        top.appendChild(tag);
      } else if (item.key_item) {
        const tag = document.createElement("span");
        tag.className = "inv-tag quest";
        tag.textContent = "quest";
        top.appendChild(tag);
      }
      row.appendChild(top);

      const actions = document.createElement("div");
      actions.className = "inv-actions";

      if (item.usable) {
        const verb = item.kind === "scroll" ? "Read" : "Drink";
        actions.appendChild(
          makePill(verb, "primary small", () => {
            if (item.needs_aim) {
              enterAim(`use ${item.name}`, `Read ${item.name} which way? Click map or press a direction key`);
            } else {
              executeCommand(`use ${item.name}`);
            }
          })
        );
      }
      if (item.edible) {
        actions.appendChild(makePill("Eat", "primary small", () => executeCommand(`eat ${item.name}`)));
      }
      if (item.equippable) {
        actions.appendChild(
          makePill(item.equipped_slot ? "Unequip" : "Equip", "accent small", () => executeCommand(`equip ${item.name}`))
        );
      }
      if (item.zappable) {
        actions.appendChild(
          makePill("Zap", "combat small", () =>
            enterAim(`zap ${item.name}`, `Zap ${item.name} which way? Click map or press a direction key`)
          )
        );
      }
      if (!item.key_item) {
        actions.appendChild(makePill("Drop", "small", () => executeCommand(`drop ${item.name}`)));
      }

      row.appendChild(actions);
      groupEl.appendChild(row);
    }

    els.inventoryList.appendChild(groupEl);
  }

  // Scroll newly obtained item into view immediately, or restore previous scroll position
  if (firstNewRow && $("tab-pack").classList.contains("active")) {
    firstNewRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } else {
    els.inventoryList.scrollTop = prevScrollTop;
  }
}

function renderJournal() {
  const st = state.story;
  els.storyTitle.textContent = st.title;
  els.storyGoal.textContent = st.goal_met
    ? `✓ Goal complete: ${st.goal_text} Return to the surface!`
    : `Goal: ${st.goal_text}`;
  els.storyGoal.classList.toggle("done", Boolean(st.goal_met));

  if (st.stage_text) {
    els.storyStage.textContent = st.stage_text;
    els.storyStage.classList.remove("hidden");
  } else {
    els.storyStage.classList.add("hidden");
  }

  if (st.quests?.length) {
    els.questsSection.classList.remove("hidden");
    els.questsList.innerHTML = "";
    for (const q of st.quests) {
      const li = document.createElement("li");
      const status =
        q.state === "active"
          ? `level ${q.depth}`
          : q.state === "done"
          ? "done — awaiting reward"
          : "finished";
      li.textContent = `${q.title} (${status})`;
      els.questsList.appendChild(li);
    }
  } else {
    els.questsSection.classList.add("hidden");
  }

  els.journalList.innerHTML = "";
  if (!st.journal?.length) {
    const li = document.createElement("li");
    li.className = "muted-text";
    li.textContent = "Your deeds will be recorded here.";
    els.journalList.appendChild(li);
  } else {
    for (const entry of st.journal) {
      const li = document.createElement("li");
      li.textContent = entry;
      els.journalList.appendChild(li);
    }
  }

  els.storyScore.textContent = state.score;
  els.storyDeepest.textContent = st.deepest;
  els.storyTurn.textContent = state.turn;
}

function renderTradeModal() {
  const m = state.merchant;
  if (!m) return;
  els.tradeTitle.textContent = `Trade — ${m.name}`;
  els.tradeGold.textContent = state.player.gold;

  els.tradeBuyList.innerHTML = "";
  if (!m.buyable.length) {
    els.tradeBuyList.innerHTML = `<p class="muted-text">Nothing for sale.</p>`;
  } else {
    for (const w of m.buyable) {
      const row = document.createElement("div");
      row.className = "trade-row";
      row.innerHTML = `<div><strong></strong><div class="trade-price">${w.price} gold</div></div>`;
      row.querySelector("strong").textContent = w.name;
      const btn = makePill("Buy", w.can_afford ? "primary small" : "small", () => {
        const res = executeCommand(`buy ${w.name}`);
        if (!res.only_error) showToast(`Bought ${w.name} — added to Pack.`);
      });
      btn.disabled = !w.can_afford;
      row.appendChild(btn);
      els.tradeBuyList.appendChild(row);
    }
  }

  els.tradeSellList.innerHTML = "";
  if (!m.sellable.length) {
    els.tradeSellList.innerHTML = `<p class="muted-text">Nothing this merchant wants.</p>`;
  } else {
    for (const w of m.sellable) {
      const row = document.createElement("div");
      row.className = "trade-row";
      const badge = w.in_use ? ` (${w.in_use})` : "";
      row.innerHTML = `<div><strong></strong><div class="trade-price">${w.price} gold</div></div>`;
      row.querySelector("strong").textContent = `${w.name}${badge}`;
      const btn = makePill("Sell", "accent small", async () => {
        if (w.warning) {
          const ok = await confirmDialog("Sell equipped item?", w.warning);
          if (!ok) return;
          executeCommand(`sell ${w.name}`, w.name);
        } else {
          executeCommand(`sell ${w.name}`);
        }
      });
      row.appendChild(btn);
      els.tradeSellList.appendChild(row);
    }
  }
}

function buildLegendIfNeeded() {
  if (legendBuilt) return;
  legendBuilt = true;
  const legend = engine.getLegend();
  const container = $("legend-container");
  container.innerHTML = "";

  for (const [section, entries] of Object.entries(legend)) {
    const secDiv = document.createElement("div");
    secDiv.className = "legend-section";
    secDiv.innerHTML = `<h4>${section}</h4><div class="legend-grid"></div>`;
    const grid = secDiv.querySelector(".legend-grid");

    for (const entry of entries) {
      const item = document.createElement("div");
      item.className = "legend-item";
      const cvs = document.createElement("canvas");
      cvs.width = 48;
      cvs.height = 48;
      renderLegendIcon(cvs, section, entry);
      const lbl = document.createElement("span");
      lbl.textContent = entry.name;
      item.appendChild(cvs);
      item.appendChild(lbl);
      grid.appendChild(item);
    }
    container.appendChild(secDiv);
  }
}

function switchSideTab(tabName) {
  document.querySelectorAll(".side-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
}

// ---------------------------------------------------------------- Keyboard Input

function handleKeyDown(e) {
  if (!state) return;
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

  // Save shortcut
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
    e.preventDefault();
    doManualSave();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.code === "Escape") {
    if (aimMode) {
      cancelAim();
    } else if (anyModalOpen()) {
      document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
    } else {
      stopAutoWalk();
    }
    return;
  }

  if (anyModalOpen()) return;

  // Stop any running auto-walk on manual keypress
  stopAutoWalk();

  // Movement keys (WASD + QEZX + Arrows + Numpad)
  const dir = MOVE_KEYS[e.code];
  if (dir) {
    e.preventDefault();
    if (aimMode) {
      commitAim(dir);
    } else if (e.shiftKey) {
      executeCommand(`run ${dir}`);
    } else {
      executeCommand(dir);
    }
    return;
  }

  // Wait (Space, '.', Numpad5)
  if (e.code === "Space" || e.code === "Numpad5" || (e.key === "." && !e.shiftKey)) {
    e.preventDefault();
    if (aimMode?.allowAround) {
      const cmd = aimMode.commandPrefix;
      cancelAim();
      executeCommand(cmd);
    } else if (!aimMode) {
      executeCommand("wait");
    }
    return;
  }

  // Stairs (<, >, or Enter while on stairs)
  if (e.key === ">") {
    e.preventDefault();
    executeCommand("down");
    return;
  }
  if (e.key === "<") {
    e.preventDefault();
    executeCommand("up");
    return;
  }
  if (e.code === "Enter") {
    if (aimMode?.allowAround) {
      const cmd = aimMode.commandPrefix;
      cancelAim();
      executeCommand(cmd);
    } else if (state.actions.stairs) {
      executeCommand(state.actions.stairs);
    }
    return;
  }

  // Dialogue choices 1–9
  if (e.key >= "1" && e.key <= "9") {
    const answers = state.dialogue?.answers || [];
    if (answers.length) {
      executeCommand(`choose ${e.key}`);
    } else {
      showToast("You aren't speaking with anyone.");
    }
    return;
  }

  // Non-conflicting action shortcuts (never touch Q W E A S D Z X!)
  switch (e.code) {
    case "KeyT": {
      const list = state.actions.takeable;
      if (!list.length) showToast("There is nothing here to take.");
      else if (list.length === 1) executeCommand(`take ${list[0]}`);
      else executeCommand("take all");
      break;
    }
    case "KeyG":
      switchSideTab("gear");
      break;
    case "KeyF": {
      if (!state.actions.can_fire) showToast(state.actions.cant_fire || "You can't fire right now.");
      else enterAim("fire", "Fire which way? Click map or press a direction key");
      break;
    }
    case "KeyV": {
      const wands = state.actions.zappable;
      if (!wands.length) showToast("You have no wand with charges.");
      else if (wands.length === 1) enterAim(`zap ${wands[0]}`, `Zap ${wands[0]} which way? Click map or press a direction key`);
      else {
        switchSideTab("pack");
        showToast("Choose a wand to zap in your Backpack.");
      }
      break;
    }
    case "KeyK": {
      const list = state.actions.kickable;
      if (!list.length) showToast("Nothing next to you to kick.");
      else executeCommand(`kick ${list[0]}`);
      break;
    }
    case "KeyO": {
      const list = state.actions.openable;
      if (!list.length) showToast("Nothing here to open.");
      else executeCommand(`open ${list[0]}`);
      break;
    }
    case "KeyC": {
      if (state.actions.closable.length) executeCommand("close door");
      else showToast("No open door next to you.");
      break;
    }
    case "KeyR":
      executeCommand("look");
      break;
    case "KeyL":
      enterAim("look", "Look which way? Click map, press a direction key, or Enter for all around", true);
      break;
    case "KeyI":
      switchSideTab("pack");
      break;
    case "KeyJ":
      switchSideTab("journal");
      break;
    case "KeyM":
      toggleSound();
      break;
    case "Slash":
      if (e.shiftKey) {
        buildLegendIfNeeded();
        openModal("modal-help");
      }
      break;
  }
}

// ---------------------------------------------------------------- Topbar & Save Actions

async function toggleSound() {
  const on = await audio.setEnabled(!audio.enabled);
  els.btnSound.textContent = on ? "🔊 Sound On" : "🔇 Sound Off";
  els.btnSound.classList.toggle("active", on);
  showToast(on ? "Sound & ambience enabled." : "Sound muted.");
}

function toggleDpad() {
  const shown = els.dpad.classList.toggle("hidden") === false;
  els.btnDpad.classList.toggle("active", shown);
  savePrefs({ dpad: shown });
}

function doManualSave() {
  const res = engine.manualSave();
  if (!res.ok) {
    showToast(res.error);
    return;
  }
  storeSave(res.save_json);
  appendMessages([{ text: "Game saved.", kind: "info" }]);
  showToast("Game saved.");
}

async function doLoadSave() {
  const saved = loadStoredSave();
  if (!saved) {
    showToast("No saved game found in this browser yet.");
    return;
  }
  const ok = await confirmDialog("Load last save?", "Progress since your last save will be lost.");
  if (!ok) return;
  closeModal("modal-game");
  const res = engine.loadSave(saved);
  if (!res.ok) {
    showToast(res.error);
    return;
  }
  storeSave(res.save_json);
  applyResult(res, { clear: true });
}

async function doNewGame() {
  if (!state.over) {
    const ok = await confirmDialog("Start a new game?", "Your current adventure will be replaced.");
    if (!ok) return;
  }
  closeModal("modal-game");
  const res = engine.newGame();
  applyResult(res, { clear: true });
}

function doExportSave() {
  const res = engine.manualSave();
  const dataStr = res.ok ? res.save_json : loadStoredSave();
  if (!dataStr) {
    showToast("No save available to export yet.");
    return;
  }
  const blob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "save.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Exported save.json (compatible with desktop version).");
}

function doImportSave(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const res = engine.loadSave(String(reader.result || ""));
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    storeSave(res.save_json);
    closeModal("modal-game");
    applyResult(res, { clear: true });
    showToast("Imported save.json!");
  };
  reader.readAsText(file);
}

// ---------------------------------------------------------------- Bootstrap

function bindUI() {
  window.addEventListener("keydown", handleKeyDown);

  els.btnSound.onclick = toggleSound;
  els.btnDpad.onclick = toggleDpad;
  $("btn-save").onclick = doManualSave;
  $("btn-game-menu").onclick = () => openModal("modal-game");
  $("btn-help").onclick = () => {
    buildLegendIfNeeded();
    openModal("modal-help");
  };
  $("btn-aim-cancel").onclick = cancelAim;
  $("btn-zoom-in").onclick = () => renderer.setZoom(4);
  $("btn-zoom-out").onclick = () => renderer.setZoom(-4);

  // Game modal actions
  $("btn-modal-save").onclick = () => {
    doManualSave();
    closeModal("modal-game");
  };
  $("btn-modal-load").onclick = doLoadSave;
  $("btn-modal-new").onclick = doNewGame;
  $("btn-modal-export").onclick = doExportSave;
  $("input-import-save").onchange = (e) => {
    const file = e.target.files?.[0];
    if (file) doImportSave(file);
    e.target.value = "";
  };

  // Close buttons & backdrop click
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.onclick = () => closeModal(btn.dataset.close);
  });
  document.querySelectorAll(".modal").forEach((modal) => {
    modal.addEventListener("click", (e) => {
      if (e.target === modal && modal.id !== "modal-confirm") {
        modal.classList.add("hidden");
      }
    });
  });

  // Sidebar tabs
  document.querySelectorAll(".side-tab").forEach((tab) => {
    tab.onclick = () => switchSideTab(tab.dataset.tab);
  });

  // On-screen D-pad
  els.dpad.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      stopAutoWalk();
      if (btn.dataset.dir) {
        if (aimMode) commitAim(btn.dataset.dir);
        else executeCommand(btn.dataset.dir);
      } else if (btn.dataset.cmd) {
        executeCommand(btn.dataset.cmd);
      }
    };
  });

  // Restore preferences (auto-show D-pad on coarse touch pointers)
  const prefs = loadPrefs();
  const isTouch = window.matchMedia?.("(pointer: coarse)")?.matches;
  if (prefs.dpad ?? isTouch) {
    els.dpad.classList.remove("hidden");
    els.btnDpad.classList.add("active");
  }
}

async function boot() {
  bindUI();
  renderer = new MapRenderer(els.mapCanvas, {
    onTileClick(tx, ty, snappedDir) {
      if (!state) return;
      stopAutoWalk();
      const [px, py] = state.map.pos;
      const dx = tx - px;
      const dy = ty - py;
      if (dx === 0 && dy === 0) {
        executeCommand("wait");
        return;
      }
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
        const key = `${dx},${dy}`;
        const map = {
          "0,-1": "north", "0,1": "south", "-1,0": "west", "1,0": "east",
          "-1,-1": "northwest", "1,-1": "northeast", "-1,1": "southwest", "1,1": "southeast",
        };
        if (map[key]) executeCommand(map[key]);
        return;
      }
      // Distant tile: BFS path over explored floor (routing through unlocked doors)
      const steps = engine.findPath(tx, ty);
      if (steps.length) {
        startAutoWalk(steps);
      } else if (snappedDir) {
        // Fallback when clicking unexplored area or beyond a locked obstacle: step 1 tile that way
        executeCommand(snappedDir);
      }
    },
    onAimCommit(dirName) {
      commitAim(dirName);
    },
    onAimCancel() {
      cancelAim();
    },
    onHoverChange(text, clientX, clientY) {
      if (!text) {
        els.mapTooltip.classList.add("hidden");
        return;
      }
      els.mapTooltip.textContent = text;
      els.mapTooltip.style.left = `${clientX + 14}px`;
      els.mapTooltip.style.top = `${clientY + 14}px`;
      els.mapTooltip.classList.remove("hidden");
    },
  });

  try {
    await engine.boot((msg, pct) => {
      els.loadingStatus.textContent = msg;
      els.loadingFill.style.width = `${pct}%`;
    });

    const saved = loadStoredSave();
    const res = engine.initGame(saved);
    els.loadingOverlay.classList.add("hidden");
    els.app.classList.remove("hidden");
    // Force exact canvas dimensions immediately after unhiding
    renderer._resize();
    applyResult(res, { clear: true });
  } catch (err) {
    els.loadingStatus.textContent = `Startup error: ${err.message}`;
    els.loadingFill.style.background = "#eb5757";
    console.error(err);
  }
}

boot();
