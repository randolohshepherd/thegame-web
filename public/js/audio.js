/**
 * Web Audio engine replicating thegame/audio.py:
 * - Up to 3 unique SFX per turn, random take selection
 * - 900 ms smooth crossfade between room ambience loops
 * - Starts off until user enables sound (respects browser autoplay policy)
 */

const MOST_AT_ONCE = 3;
const SFX_VOLUME = 0.55;
const AMBIENCE_VOLUME = 0.22;
const FADE_SEC = 0.9;

export class WebAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.manifest = null;
    this.buffers = new Map();
    this.pendingLoads = new Map();
    this.currentAmbience = "";
    this.wantedAmbience = "";
    this.ambienceNode = null;
    this.ambienceGain = null;
  }

  async loadManifest() {
    if (this.manifest) return;
    try {
      const res = await fetch("./sounds/manifest.json");
      if (res.ok) this.manifest = await res.json();
    } catch {
      this.manifest = { ambience: [], recipes: {} };
    }
  }

  async setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.enabled) {
      await this.loadManifest();
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          this.enabled = false;
          return false;
        }
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        await this.ctx.resume();
      }
      this.setAmbience(this.wantedAmbience);
    } else {
      this._stopAmbience();
    }
    return this.enabled;
  }

  async _getBuffer(filename) {
    if (this.buffers.has(filename)) return this.buffers.get(filename);
    if (this.pendingLoads.has(filename)) return this.pendingLoads.get(filename);

    const promise = (async () => {
      try {
        const res = await fetch(`./sounds/${filename}`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const buf = await this.ctx.decodeAudioData(arr);
        this.buffers.set(filename, buf);
        return buf;
      } catch {
        return null;
      } finally {
        this.pendingLoads.delete(filename);
      }
    })();

    this.pendingLoads.set(filename, promise);
    return promise;
  }

  async playTurnSounds(names) {
    if (!this.enabled || !this.ctx || !this.manifest || !names?.length) return;
    const seen = new Set();
    for (const name of names) {
      if (seen.has(name)) continue;
      const files = this.manifest.recipes?.[name];
      if (!files || !files.length) continue;
      seen.add(name);
      const file = files[Math.floor(Math.random() * files.length)];
      this._playOneShot(file);
      if (seen.size >= MOST_AT_ONCE) break;
    }
  }

  async _playOneShot(filename) {
    const buf = await this._getBuffer(filename);
    if (!buf || !this.enabled || !this.ctx) return;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buf;
    gain.gain.value = SFX_VOLUME;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  async setAmbience(name) {
    this.wantedAmbience = name || "";
    if (!this.enabled || !this.ctx || !this.manifest) return;
    if (this.wantedAmbience === this.currentAmbience) return;

    const now = this.ctx.currentTime;
    // Fade out existing loop
    if (this.ambienceNode && this.ambienceGain) {
      const oldNode = this.ambienceNode;
      const oldGain = this.ambienceGain;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + FADE_SEC);
      setTimeout(() => {
        try { oldNode.stop(); } catch { /* already stopped */ }
      }, FADE_SEC * 1000 + 80);
      this.ambienceNode = null;
      this.ambienceGain = null;
    }

    this.currentAmbience = this.wantedAmbience;
    if (!this.wantedAmbience) return;

    const files = this.manifest.recipes?.[this.wantedAmbience];
    if (!files || !files.length) return;

    const targetName = this.wantedAmbience;
    const buf = await this._getBuffer(files[0]);
    if (!buf || !this.enabled || this.currentAmbience !== targetName) return;

    const startNow = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    gain.gain.setValueAtTime(0.0001, startNow);
    gain.gain.linearRampToValueAtTime(AMBIENCE_VOLUME, startNow + FADE_SEC);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.ambienceNode = src;
    this.ambienceGain = gain;
  }

  _stopAmbience() {
    if (this.ambienceNode) {
      try { this.ambienceNode.stop(); } catch { /* ignore */ }
      this.ambienceNode = null;
      this.ambienceGain = null;
    }
    this.currentAmbience = "";
  }
}
