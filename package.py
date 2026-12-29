"""Build the Glyph install ZIP, using only the Python standard library."""
from pathlib import Path
import json
import re
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
manifest = json.loads((ROOT / "glyph-plugin.json").read_text(encoding="utf-8"))
assert manifest["schema"] == 2 and manifest["kind"] == "extension"
assert re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", manifest["id"])
assert re.fullmatch(r"\d+\.\d+\.\d+", manifest["version"])
assert manifest["main"] == "main.js"
assert set(manifest["permissions"]) == {"playback", "library", "search"}
assert (ROOT / manifest["main"]).is_file()
dist = ROOT / "dist"
dist.mkdir(exist_ok=True)
output = dist / f'{manifest["id"]}-v{manifest["version"]}.zip'
with ZipFile(output, "w", ZIP_DEFLATED) as archive:
    for name in ("glyph-plugin.json", manifest["main"], "README.md", "LICENSE"):
        archive.write(ROOT / name, name)
with ZipFile(output) as archive:
    assert archive.testzip() is None
print(output)
