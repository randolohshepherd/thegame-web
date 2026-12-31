# The Game — Browser Edition

A standalone browser edition of **The Game**, running the unmodified Python engine from `../thegame` directly in the browser via **Pyodide (WebAssembly)** — zero backend server required.

## Features
- **Unmodified Python engine**: Bundles `../thegame` read-only into `public/thegame_bundle.zip`.
- **Drawn Tile & Sprite Graphics**: Custom Canvas-drawn artwork for terrain, depth bands (Town, Upper Dungeon, The Sunken Halls, The Burning Deep), 26 scenery objects, items, NPCs, merchants, and 32+ monsters & villains.
- **Redesigned Browser Controls**:
  - **Keyboard**: `WASD` + `QEZX` (diagonals) + Arrow keys + Numpad, `Shift` + direction to run, `Space`/`.` to wait, `1`–`9` for dialogue choices.
  - **Mouse / Touch**: Click adjacent tiles to step/attack/talk/open, click distant seen tiles to auto-walk, interactive 8-way ray-preview Aim Mode for bows/wands/scrolls, contextual action pills, and dedicated Pack/Gear, Trade, and Journal panels.
- **Web Audio Engine**: Uses all 62 synthesized WAV sounds from `../thegame`, including 900 ms crossfading room ambience loops.
- **Browser Saves + Desktop Compatibility**: Autosaves to `localStorage` with JSON Export/Import compatible with `~/.local/share/thegame/save.json`.

## Syncing & Running Locally

```bash
# Bundle ../thegame and audio assets into public/
python3 build.py

# Serve public/ locally
python3 -m http.server 8080 --directory public
```

## Deploying (Free Static Hosting)
Deploy the `public/` directory to **Cloudflare Pages**, **GitHub Pages**, **Netlify**, or **Firebase Hosting** (`$0/mo`, no backend required).
