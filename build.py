"""Build index.html: inline src/logic.js into src/index.src.html."""
from pathlib import Path

root = Path(__file__).parent
src = (root / "src" / "index.src.html").read_text(encoding="utf-8")
logic = (root / "src" / "logic.js").read_text(encoding="utf-8")
assert "/*LOGIC*/" in src, "placeholder missing"
(root / "index.html").write_text(src.replace("/*LOGIC*/", logic), encoding="utf-8")
print("built index.html")
