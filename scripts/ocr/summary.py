"""Print rebuilt rows grouped by year/semester with unit sums, for checking against the photo.
Usage: python summary.py <rows.csv>"""
import csv, re, sys
from collections import OrderedDict
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))
groups = OrderedDict()
for r in rows:
    groups.setdefault((r["year"], r["semester"]), []).append(r)
def n(v):
    m = re.match(r"^\(?(\d+)\)?$", v or "")
    return (int(m[1]), v.startswith("(")) if m else (0, False)
for (y, s), rs in sorted(groups.items(), key=lambda kv: (["FIRST", "SECOND", "THIRD", "FOURTH"].index(kv[0][0].split()[0]) if kv[0][0].split() and kv[0][0].split()[0] in ["FIRST", "SECOND", "THIRD", "FOURTH"] else 9, kv[0][1])):
    main = sum(n(r["units"])[0] for r in rs if not n(r["units"])[1])
    bracket = sum(n(r["units"])[0] for r in rs if n(r["units"])[1])
    print(f"== {y} / {s}: {len(rs)} rows, units {main}({bracket})")
    for r in rs:
        print(f"   {r['code']:<11} {r['lec']:>3} {r['lab']:>3} {r['units']:>4}  {r['title'][:55]}")
