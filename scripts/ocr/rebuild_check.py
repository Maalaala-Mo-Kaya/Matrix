"""Re-run only the row rebuild on saved OCR lines (no OCR) and show extra rows and year/semester counts.
Usage: python rebuild_check.py <name.lines.json> <name.jpg> <reference.csv>"""
import csv, json, sys
from collections import Counter
from PIL import Image
sys.argv, args = sys.argv[:1] + ["x", "x", "x"], sys.argv[1:]
src = open(__file__.replace("rebuild_check.py", "lines.py"), encoding="utf-8").read()
ns = {"__file__": "lines.py"}
exec(src[:src.index("dest = out / variant")], ns)
exec(src[src.index("CODE = re.compile"):src.index("t0 = time.time()")], ns)
L = json.load(open(args[0], encoding="utf-8"))
W = Image.open(args[1]).size[0]
rows = ns["rebuild"](L, W)
ref = {r["code"] for r in csv.DictReader(open(args[2], encoding="utf-8"))}
print("rows", len(rows), "| not in reference:", [(r["code"], r["lec"], r["lab"], r["units"]) for r in rows if r["code"] not in ref])
for k, v in sorted(Counter((r["year"], r["semester"]) for r in rows).items()):
    print(" ", k, v)
