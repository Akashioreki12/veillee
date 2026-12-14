"""Build the Chrome Web Store zip: python scripts/package.py -> dist/veillee-<version>.zip"""
import json, pathlib, zipfile

root = pathlib.Path(__file__).resolve().parent.parent
version = json.loads((root / "manifest.json").read_text(encoding="utf-8"))["version"]
include = ["manifest.json", "background.js", "newtab.html", "blocked.html", "_locales", "css", "icons", "js", "art"]
skip = {"art/src", "art/README.md", "icons/icon.svg", "scripts"}
out = root / "dist" / f"veillee-{version}.zip"
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for item in include:
        p = root / item
        for f in ([p] if p.is_file() else sorted(p.rglob("*"))):
            rel = f.relative_to(root).as_posix()
            if f.is_dir() or any(rel == s or rel.startswith(s + "/") for s in skip):
                continue
            z.write(f, rel)
print(out, f"{out.stat().st_size // 1024} KB")
