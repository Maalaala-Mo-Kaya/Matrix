"""Classic PaddleOCR spike: PP-OCRv5 text + PP-StructureV3 tables (no generative model).

Usage: python structure.py <samples_dir> <out_dir> <variant> [only]
variant: server (PP-OCRv5 server det/rec, default models) or mobile (PP-OCRv5 mobile det/rec)
Writes <out_dir>/<variant>/<name>/... and appends timings to <out_dir>/report.md.
"""
import os, sys, time, traceback
from pathlib import Path
from PIL import Image

samples, out, variant = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
only = sys.argv[4].split(",") if len(sys.argv) > 4 and sys.argv[4] else None
dest = out / variant
dest.mkdir(parents=True, exist_ok=True)
report = out / "report.md"
lines = [f"\n## {variant}"]
t0 = time.time()
from paddleocr import PPStructureV3

opts = dict(
    device="cpu",
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False,
    use_seal_recognition=False,
    use_formula_recognition=False,
    use_chart_recognition=False,
    use_region_detection=False,
)
if variant == "mobile":
    opts.update(text_detection_model_name="PP-OCRv5_mobile_det", text_recognition_model_name="PP-OCRv5_mobile_rec")
pipe = PPStructureV3(**opts)
lines.append(f"Pipeline load {time.time() - t0:.1f}s")
lines += ["", "| image | run | seconds | tables |", "|---|---|---|---|"]
for img in sorted(samples.glob("*.jpg")):
    if only and img.stem not in only:
        continue
    small = dest / f"{img.stem}.jpg"
    with Image.open(img) as im:
        im.thumbnail((2000, 2000))
        im.convert("RGB").save(small, quality=92)
    for run in (1, 2):  # run 1 includes warm-up; run 2 is the steady-state time
        start = time.time()
        try:
            res = list(pipe.predict(str(small)))
            secs = time.time() - start
            tables = 0
            for page in res:
                page.save_to_markdown(save_path=str(dest / img.stem))
                page.save_to_json(save_path=str(dest / img.stem))
                md = page.markdown.get("markdown_texts", "") if hasattr(page.markdown, "get") else str(page.markdown)
                tables += md.count("<table")
            lines.append(f"| {img.name} | {run} | {secs:.1f} | {tables} |")
        except Exception as exc:
            lines.append(f"| {img.name} | {run} | - | FAILED {exc!r} |")
            lines += ["```", traceback.format_exc(), "```"]
        with open(report, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n"); lines = []
with open(report, "a", encoding="utf-8") as f:
    f.write("\n".join(lines) + f"\nTotal {time.time() - t0:.0f}s\n")
