from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent
files = [
    "index.html",
    "base.css",
    "maverick.css",
    "pro-tools.css",
    "ollama.css",
    "fast-tools.css",
    "studio.css",
    "core.js",
    "maverick.js",
    "pro-tools.js",
    "editor-tools.js",
    "ollama.js",
    "fast-tools.js",
    "studio.js",
    "runtime-config.js",
    "shared/ollama-detection.js",
    "server.js",
    "test-image.js",
    "test-ollama.js",
    "benchmark-models.js",
    "cloudflare/worker.js",
    "cloudflare/worker.test.js",
    "cloudflare/wrangler.jsonc",
    "cloudflare/package.json",
    "cloudflare/package-lock.json",
    "cloudflare/.dev.vars.example",
    "package.json",
    "package-lock.json",
    ".gitignore",
    "README.md",
    "DESIGN.md",
    "GOAL.md",
]

missing = [name for name in files if not (root / name).is_file()]
if missing:
    raise SystemExit(f"Missing files: {', '.join(missing)}")

output = root.with_suffix(".zip")
with ZipFile(output, "w", ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(root / name, f"maverick-photo-editing/{name}")

print(f"Packaged {len(files)} files: {output}")
