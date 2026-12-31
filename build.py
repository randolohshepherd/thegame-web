#!/usr/bin/env python3
"""Bundle the unmodified Python engine from ../thegame into public/ for Pyodide.

Never writes to or modifies ../thegame. Run this whenever ../thegame updates:
    python3 build.py
"""

from __future__ import annotations

import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UPSTREAM = ROOT.parent / "thegame"
UPSTREAM_PKG = UPSTREAM / "thegame"
PUBLIC = ROOT / "public"
BUNDLE_PATH = PUBLIC / "thegame_bundle.zip"
SOUNDS_DST = PUBLIC / "sounds"
BRIDGE_SRC = ROOT / "python" / "bridge.py"

# Files that require Textual, znmenu, or pygame — excluded from the browser bundle.
EXCLUDED_PY = {"app.py", "audio.py", "__main__.py"}


def main() -> None:
    if not UPSTREAM_PKG.is_dir():
        sys.exit(f"Could not find upstream package at {UPSTREAM_PKG}")

    PUBLIC.mkdir(parents=True, exist_ok=True)
    SOUNDS_DST.mkdir(parents=True, exist_ok=True)

    # 1. Pack thegame Python modules + TOML data + browser bridge into one zip.
    count = 0
    with zipfile.ZipFile(BUNDLE_PATH, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in sorted(UPSTREAM_PKG.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(UPSTREAM)
            if "__pycache__" in rel.parts:
                continue
            # Skip wav files in zip (served separately as static audio assets)
            if path.suffix == ".wav":
                continue
            if path.parent == UPSTREAM_PKG and path.name in EXCLUDED_PY:
                continue
            if path.suffix in {".py", ".toml"}:
                zf.write(path, arcname=rel.as_posix())
                count += 1

        if BRIDGE_SRC.is_file():
            zf.write(BRIDGE_SRC, arcname="web_bridge.py")
            count += 1

    # 2. Copy WAV sound files and generate manifest.json directly from sounds.RECIPES.
    sounds_src = UPSTREAM_PKG / "data" / "sounds"
    copied = 0
    for wav in sorted(sounds_src.glob("*.wav")):
        shutil.copy2(wav, SOUNDS_DST / wav.name)
        copied += 1

    # Read recipe -> file list without creating __pycache__ in ../thegame.
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(UPSTREAM))
    from thegame import sounds as sounds_mod  # noqa: E402

    manifest = {
        "ambience": list(sounds_mod.AMBIENCE),
        "recipes": {
            name: [p.name for p in sounds_mod.files(name) if p.exists()]
            for name in sounds_mod.RECIPES
        },
    }
    (SOUNDS_DST / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    size_kb = BUNDLE_PATH.stat().st_size / 1024
    print(f"Bundled {count} files into {BUNDLE_PATH.name} ({size_kb:.1f} KiB)")
    print(f"Copied {copied} audio files + manifest.json into {SOUNDS_DST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
