"""Pull curriculum rows (code, lec, lab, units) out of OCR Markdown/HTML tables, and score them.

Usage:
  python rows.py extract <file.md> <out.csv>
  python rows.py score <reference.csv> <file.md>   -> prints a one-line score and the misses
"""
import csv, html, re, sys

CODE = re.compile(r"^[A-Z]{2,6}\s?-?\d{3,4}[A-Z]?$")
NUM = re.compile(r"^\(?\d{1,2}\)?$")


def rows_from(md: str):
    out = []
    for table in re.findall(r"<table.*?</table>", md, flags=re.S | re.I):
        for tr in re.findall(r"<tr.*?>(.*?)</tr>", table, flags=re.S | re.I):
            cells = [html.unescape(re.sub(r"<.*?>", "", c)).strip()
                     for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, flags=re.S | re.I)]
            code_i = next((i for i, c in enumerate(cells) if CODE.match(c.replace("\n", " ").upper())), None)
            if code_i is None:
                continue
            nums = [c for c in cells[code_i + 1:] if NUM.match(c.replace(" ", ""))]
            if len(nums) < 3:
                nums += [""] * (3 - len(nums))
            code = re.sub(r"[\s-]", "", cells[code_i].upper())
            out.append((code, nums[0], nums[1], nums[2].replace(" ", "")))
    return out


def main():
    cmd = sys.argv[1]
    if cmd == "extract":
        rows = rows_from(open(sys.argv[2], encoding="utf-8").read())
        with open(sys.argv[3], "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f); w.writerow(["code", "lec", "lab", "units"]); w.writerows(rows)
        print(len(rows), "rows")
    else:
        ref = [tuple(r) for r in list(csv.reader(open(sys.argv[2], encoding="utf-8")))[1:]]
        got = rows_from(open(sys.argv[3], encoding="utf-8").read())
        got_codes = {}
        for g in got:
            got_codes.setdefault(g[0], g)
        code_ok = sum(1 for r in ref if r[0] in got_codes)
        full_ok = sum(1 for r in ref if got_codes.get(r[0]) == r)
        print(f"reference rows {len(ref)} | rows read {len(got)} | codes found {code_ok} | code+lec+lab+units exact {full_ok}")
        for r in ref:
            g = got_codes.get(r[0])
            if g != r:
                print("  expected", r, "got", g)


if __name__ == "__main__":
    main()
