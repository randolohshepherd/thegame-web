/**
 * Pyodide loader & thin async interface to python/bridge.py (unpacked from
 * thegame_bundle.zip). Keeps all Python calls clean and returns plain JS objects.
 */

export class GameEngine {
  constructor() {
    this.pyodide = null;
    this.bridge = null;
  }

  async boot(onProgress = () => {}) {
    onProgress("Loading Python WebAssembly runtime…", 25);
    this.pyodide = await window.loadPyodide({
      indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/",
    });

    onProgress("Downloading dungeon engine bundle…", 65);
    const res = await fetch("./thegame_bundle.zip?v=3");
    if (!res.ok) {
      throw new Error(`Failed to fetch thegame_bundle.zip (${res.status})`);
    }
    const zipBytes = await res.arrayBuffer();

    onProgress("Unpacking game library and stories…", 85);
    this.pyodide.unpackArchive(zipBytes, "zip");

    onProgress("Starting world…", 95);
    this.bridge = this.pyodide.pyimport("web_bridge");
    onProgress("Ready!", 100);
  }

  initGame(savedJson = null, seed = null) {
    return JSON.parse(this.bridge.init_game(savedJson, seed));
  }

  newGame(seed = null) {
    return JSON.parse(this.bridge.new_game(seed));
  }

  runCommand(command, confirmSell = null) {
    return JSON.parse(this.bridge.run_command(command, confirmSell));
  }

  manualSave() {
    return JSON.parse(this.bridge.manual_save());
  }

  loadSave(savedJson) {
    return JSON.parse(this.bridge.load_save(savedJson));
  }

  reviveFromSave(savedJson) {
    return JSON.parse(this.bridge.revive_from_save(savedJson));
  }

  findPath(tx, ty) {
    return JSON.parse(this.bridge.find_path(tx, ty));
  }

  getLegend() {
    return JSON.parse(this.bridge.get_legend());
  }
}
