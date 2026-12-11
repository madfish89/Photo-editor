from pathlib import Path

root = Path(__file__).resolve().parent
template = (root / "index.template.html").read_text()
css = (root / "maverick.css").read_text()
js = (root / "maverick.js").read_text()
html = template.replace("/* EXTENDED_CSS */", css).replace("/* EXTENDED_JS */", js)
(root / "index.html").write_text(html)
print(f"Built Maverick index.html ({len(html):,} characters)")
