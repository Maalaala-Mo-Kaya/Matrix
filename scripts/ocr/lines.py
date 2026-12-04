"""Line OCR spike: PP-OCRv5 detection + recognition only, rows rebuilt from line positions.

Usage: python lines.py <samples_dir> <out_dir> <variant> [only]
variant: mobile or server (Paddle PP-OCRv5), rapid-v5, rapid-v6 or rapid-v6-tiny (ONNX Runtime via RapidOCR).
Writes <out_dir>/<variant>/<name>.lines.json (raw lines), <name>.csv and <name>.md (rebuilt rows,
as an HTML table that rows.py can score), and appends timings to <out_dir>/report.md.
"""
import csv, json, math, os, re, statistics, sys, time
from pathlib import Path
from PIL import Image

samples, out, variant = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
only = sys.argv[4].split(",") if len(sys.argv) > 4 and sys.argv[4] else None
dest = out / variant
dest.mkdir(parents=True, exist_ok=True)
report = out / "report.md"

CODE = re.compile(r"^[A-Z]{2,6}\s?-?\d{3,4}[A-Z]?$")
PREFIX = re.compile(r"^[A-Z]{2,6}$")
DIGITS = re.compile(r"^\d{3,4}$")
NUM = re.compile(r"^\(?\d{1,2}\)?$")
YEARS = ["FIRST", "SECOND", "THIRD", "FOURTH"]


LOOKALIKE = str.maketrans({"B": "8", "O": "0", "D": "0", "I": "1", "L": "1", "S": "5", "Z": "2"})


def fix_code(text):
    """'COMP610B' -> 'COMP6108': after the letter prefix, letters that look like digits become digits.
    Codes have 4 digits, so a 5-digit run means one letter was read as a digit:
    a leading 5 is an S of the prefix (ETHN56101 -> ETHNS6101) and a trailing 8/0/4 is the
    suffix letter (THC61438 -> THC6143B). 'A16260' -> 'AI6260' (one-letter prefix, I read as 1)."""
    t = text.strip().upper().replace(" ", "")
    m = re.match(r"^([A-Z]{1,6})(\d[0-9A-Z]{2,4})$", t)
    if not m:
        return text
    pre, rest = m[1], m[2][0] + m[2][1:].translate(LOOKALIKE)
    if len(pre) == 1:
        if not rest.startswith("1") or len(rest) != 5:
            return text
        pre, rest = pre + "I", rest[1:]
    if len(rest) == 5 and rest.isdigit():
        if rest[0] == "5":
            pre, rest = pre + "S", rest[1:]
        elif rest[-1] in "804":
            rest = rest[:4] + {"8": "B", "0": "D", "4": "A"}[rest[-1]]
    fixed = pre + rest
    return fixed if CODE.match(fixed) else text


def line(text, poly, score):
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    # Slope from the top edge (points 0 -> 1) of the detection box.
    (x0, y0), (x1, y1) = poly[0], poly[1]
    return {"text": fix_code(text).strip(), "score": float(score), "x0": min(xs), "x1": max(xs),
            "cx": sum(xs) / len(xs), "cy": sum(ys) / len(ys), "h": max(ys) - min(ys),
            "w": max(xs) - min(xs), "slope": (y1 - y0) / (x1 - x0) if x1 != x0 else 0.0}


def rebuild(lines, page_w):
    """One row per course code: numbers to its right on the same (skewed) baseline are lec, lab, units."""
    span = 0.45 * page_w  # each semester table is about half the page wide
    half = 0.5 * page_w  # the prospectus has two columns of tables; rows and headings stay in their own column
    col = lambda m: int(m["cx"] > half)
    used = set()
    anchors = []
    for i, l in enumerate(lines):
        t = l["text"].upper().replace(" ", "")
        if CODE.match(l["text"].upper()) or CODE.match(t):
            anchors.append((i, re.sub(r"[\s-]", "", t)))
        elif PREFIX.match(t):  # code split over two lines: "MATH" above "6200"
            below = [j for j, m in enumerate(lines) if DIGITS.match(m["text"]) and 0 < m["cy"] - l["cy"] < 2.2 * l["h"]
                     and abs(m["cx"] - l["cx"]) < 3 * l["h"]]
            if below:
                j = below[0]; used.add(j)
                merged = dict(l); merged["cy"] = (l["cy"] + lines[j]["cy"]) / 2; merged["h"] = l["h"] * 2
                lines[i] = merged
                anchors.append((i, t + lines[j]["text"]))
    rows = []
    for i, code in anchors:
        a = lines[i]
        near = [m["slope"] for m in lines if m["w"] > 150 and abs(m["cy"] - a["cy"]) < 200 and 0 < m["cx"] - a["cx"] < span]
        slope = statistics.median(near) if near else 0.0
        same = []
        for j, m in enumerate(lines):
            if j == i or j in used or col(m) != col(a) or not (a["x1"] < m["cx"] < a["x0"] + span):
                continue
            expect = a["cy"] + slope * (m["cx"] - a["cx"])
            if abs(m["cy"] - expect) < 0.6 * max(a["h"], m["h"], 12):
                same.append(m)
        same.sort(key=lambda m: m["cx"])
        nums = [m["text"].replace(" ", "") for m in same if NUM.match(m["text"].replace(" ", ""))][:3]
        if not nums:
            continue  # a code with no unit numbers after it is a prerequisite or an LLP row
        if len(nums) == 1:
            nums = ["", "", nums[0]]  # only the units column was read
        nums += [""] * (3 - len(nums))
        title = " ".join(m["text"] for m in same if not NUM.match(m["text"].replace(" ", "")) and m["w"] > 60)[:120]
        # Year and semester: nearest heading above in the same column.
        def heading(words):
            best = None
            for m in lines:
                u = m["text"].upper()
                if any(w in u for w in words) and m["cy"] < a["cy"] and col(m) == col(a):
                    if best is None or m["cy"] > best["cy"]:
                        best = m
            return best["text"] if best else ""
        year = heading([f"{y} YEAR" for y in YEARS])
        sem = heading(["SEMEST"])  # the right page edge may cut it to SEMESTE
        rows.append({"year": year, "semester": sem, "code": code, "title": title,
                     "lec": nums[0], "lab": nums[1], "units": nums[2]})
    return rows


t0 = time.time()
if variant.startswith("rapid"):
    # ONNX Runtime engine (RapidOCR): detection on the page, then recognition only on lines narrower than
    # MAXW of the page (table cells and titles; the long prose lines are skipped, which is most of the cost).
    # rapid-v5 = PP-OCRv5 mobile, rapid-v6 = PP-OCRv6 small, rapid-v6-tiny = PP-OCRv6 tiny recognition,
    # rapid-hybrid = tiny for every line, then small again for code-like or low-confidence lines.
    import cv2
    import numpy as np
    from rapidocr import ModelType, OCRVersion, RapidOCR
    from rapidocr.ch_ppocr_rec.typings import TextRecInput
    from rapidocr.utils.process_img import get_rotate_crop_image
    maxw = float(os.environ.get("OCR_MAXW", "0.45"))
    hybrid = variant == "rapid-hybrid"
    if variant == "rapid-v5":
        dv, dm, rv, rm = OCRVersion.PPOCRV5, ModelType.MOBILE, OCRVersion.PPOCRV5, ModelType.MOBILE
    else:
        dv, dm = OCRVersion.PPOCRV6, ModelType.SMALL
        rv, rm = OCRVersion.PPOCRV6, (ModelType.TINY if variant == "rapid-v6-tiny" else ModelType.SMALL)
    engine = RapidOCR(params={"Global.use_cls": False, "Global.log_level": "warning",
                              "Det.ocr_version": dv, "Det.model_type": dm,
                              "Rec.ocr_version": rv, "Rec.model_type": rm,
                              "EngineConfig.onnxruntime.intra_op_num_threads": 4})
    det_model, rec_model = engine._load_det_model(), engine._load_rec_model()
    if hybrid:
        # Tiny model reads every line; the small model re-reads only short or unsure lines (codes, unit numbers).
        rec_model = RapidOCR(params={"Global.use_cls": False, "Global.log_level": "warning",
                                     "Rec.ocr_version": OCRVersion.PPOCRV6, "Rec.model_type": ModelType.TINY,
                                     "EngineConfig.onnxruntime.intra_op_num_threads": 4})._load_rec_model()
        sure_model = engine._load_rec_model()

    def read(path):
        img = cv2.imread(path)
        boxes = det_model(img).boxes
        boxes = [] if boxes is None else [b for b in boxes if b[:, 0].max() - b[:, 0].min() < maxw * img.shape[1]]
        crops = [get_rotate_crop_image(img, np.asarray(b, dtype=np.float32)) for b in boxes]
        rec = rec_model(TextRecInput(img=crops)) if crops else None
        txts = list(rec.txts) if rec else []
        scores = list(rec.scores) if rec else []
        if hybrid and crops:
            def unsure(t, sc):
                t = t.strip()
                digits = sum(ch.isdigit() for ch in t)
                code_like = len(t) <= 12 and (digits >= 3 or (digits and re.search(r"[A-Za-z]", t)))
                return bool(code_like) or sc < float(os.environ.get("OCR_REDO_SCORE", "0.85"))
            redo = [k for k, (t, sc) in enumerate(zip(txts, scores)) if unsure(t, sc)]
            print(f"hybrid: small model re-reads {len(redo)} of {len(crops)} lines", flush=True)
            if redo:
                again = sure_model(TextRecInput(img=[crops[k] for k in redo]))
                for k, t, sc in zip(redo, again.txts, again.scores):
                    txts[k], scores[k] = t, sc
        return list(zip(txts, [b.tolist() for b in boxes], scores))
else:
    from paddleocr import PaddleOCR
    ocr = PaddleOCR(device="cpu", use_doc_orientation_classify=False, use_doc_unwarping=False,
                    use_textline_orientation=False, cpu_threads=8,
                    text_detection_model_name=f"PP-OCRv5_{variant}_det",
                    text_recognition_model_name=f"PP-OCRv5_{variant}_rec")

    def read(path):
        res = list(ocr.predict(path))[0]
        polys = [p.tolist() if hasattr(p, "tolist") else p for p in res["rec_polys"]]
        return list(zip(res["rec_texts"], polys, res["rec_scores"]))
log = [f"\n## {variant}", f"Model load {time.time() - t0:.1f}s", "",
       "| image | run | OCR s | rebuild s | lines | rows |", "|---|---|---|---|---|---|"]
for img in sorted(samples.glob("*.jpg")):
    if only and img.stem not in only:
        continue
    small = dest / f"{img.stem}.jpg"
    with Image.open(img) as im:
        im.thumbnail((2000, 2000))
        im.convert("RGB").save(small, quality=92)
        page_w = im.size[0]
    for run in (1, 2):
        s = time.time()
        found = read(str(small))
        ocr_s = time.time() - s
        s = time.time()
        lines = [line(t, p, sc) for t, p, sc in found]
        rows = rebuild(lines, page_w)
        rb_s = time.time() - s
        log.append(f"| {img.name} | {run} | {ocr_s:.1f} | {rb_s:.2f} | {len(lines)} | {len(rows)} |")
    (dest / f"{img.stem}.lines.json").write_text(json.dumps(lines, indent=1), encoding="utf-8")
    with open(dest / f"{img.stem}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]) if rows else ["code"]); w.writeheader(); w.writerows(rows)
    cells = "".join(f"<tr><td>{r['code']}</td><td>{r['title']}</td><td>{r['lec']}</td><td>{r['lab']}</td><td>{r['units']}</td></tr>" for r in rows)
    (dest / f"{img.stem}.md").write_text(f"<table>{cells}</table>\n", encoding="utf-8")
with open(report, "a", encoding="utf-8") as f:
    f.write("\n".join(log) + "\n")
