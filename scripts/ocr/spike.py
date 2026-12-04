"""OCR spike: run PaddleOCR-VL on the sample prospectus photos and write a report.

Usage: python spike.py <samples_dir> <out_dir>
Writes <out_dir>/<name>.md|.json per image and <out_dir>/report.md with timings.
"""

import sys
import time
import traceback
from pathlib import Path

samples, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
lines = ["# OCR spike report", ""]
t0 = time.time()
try:
    from paddleocr import PaddleOCRVL

    import os

    common = dict(
        pipeline_version="v1.6",
        device="cpu",
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_chart_recognition=False,
        use_seal_recognition=False,
    )
    if os.environ.get("OCR_LLAMA_URL"):
        # Quantized GGUF served by llama.cpp: all cores, no Python decoding loop.
        common.update(vl_rec_backend="llama-cpp-server", vl_rec_server_url=os.environ["OCR_LLAMA_URL"])
    pipe = PaddleOCRVL(**common)
    lines.append(f"Pipeline loaded in {time.time() - t0:.0f}s (CPU).")
except Exception:
    lines += ["Pipeline failed to load:", "```", traceback.format_exc(), "```"]
    (out / "report.md").write_text("\n".join(lines), encoding="utf-8")
    raise

lines += ["", "| image | seconds | tables | markdown chars | status |", "|---|---|---|---|---|"]
from PIL import Image

only = os.environ.get("OCR_ONLY")
for img in sorted(samples.glob("*.jpg")):
    if only and img.stem not in only.split(","):
        continue
    start = time.time()
    try:
        # Big photos slow the layout model; 2000 px on the long side is plenty for 10 px text at this scale.
        small = out / f"{img.stem}.small.jpg"
        with Image.open(img) as im:
            im.thumbnail((2000, 2000))
            im.convert("RGB").save(small, quality=92)
        results = pipe.predict(str(small))
        tables = 0
        for page in results:
            page.save_to_markdown(save_path=str(out / img.stem))
            page.save_to_json(save_path=str(out / img.stem))
            tables += str(page.markdown).count("<table")
        md = "".join(p.markdown.get("markdown_texts", "") if hasattr(p.markdown, "get") else str(p.markdown) for p in results)
        lines.append(f"| {img.name} | {time.time() - start:.0f} | {tables} | {len(md)} | ok |")
    except Exception as exc:
        lines.append(f"| {img.name} | {time.time() - start:.0f} | - | - | FAILED: {exc!r} |")
        lines += ["", "```", traceback.format_exc(), "```", ""]
    (out / "report.md").write_text("\n".join(lines), encoding="utf-8")
lines.append(f"\nTotal {time.time() - t0:.0f}s.")
(out / "report.md").write_text("\n".join(lines), encoding="utf-8")
