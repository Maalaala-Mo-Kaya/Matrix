"""Prospectus photo reader: RapidOCR (PP-OCRv6 on ONNX Runtime) plus the row rebuild.

The `ocr` dependency group and the model files are optional. Without them `available()`
says why and the API answers 503; CSV/Excel import keeps working. Models live in
backend/ocr_models (fetched by scripts\\ocr_models.bat, or `python -m app.ocr.reader`).
The tiny recognition model reads every line; the small one re-reads code-like or unsure
lines. About 7-8 s per photo on a 15 W laptop CPU, plus 3.5 s to load the models once.
"""

import re
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.ocr.rows import Header, Row, make_line, read_header, rebuild

MODEL_DIR = Path(__file__).resolve().parents[2] / "ocr_models"
MODEL_FILES = ("PP-OCRv6_det_small.onnx", "PP-OCRv6_rec_small.onnx", "PP-OCRv6_rec_tiny.onnx")
LONG_SIDE = 2000  # photos are scaled to this; the tuning above used it
MAX_LINE_W = 0.45  # wider lines are prose (skipped below the page header)
HEADER_H = 0.15  # the top of the page keeps wide lines: the course name, the school year
REDO_SCORE = 0.85
THREADS = 4


@dataclass
class Result:
    rows: list[Row]
    header: Header
    seconds: float


def available() -> str | None:
    """None when photos can be read, else the reason they cannot."""
    try:
        import onnxruntime  # noqa: F401  # pyright: ignore[reportUnusedImport]
        import rapidocr  # noqa: F401  # pyright: ignore[reportUnusedImport]
    except ImportError:
        return "Reading photos is not installed on this server (uv sync --group ocr)."
    missing = [f for f in MODEL_FILES if not (MODEL_DIR / f).is_file()]
    if missing:
        return "The photo reader's model files are missing. Run scripts\\ocr_models.bat."
    return None


class _Engine:
    def __init__(self) -> None:
        from rapidocr import ModelType, OCRVersion, RapidOCR

        def models(rec: Any) -> Any:
            return RapidOCR(
                params={
                    "Global.use_cls": False,
                    "Global.log_level": "warning",
                    "Global.model_root_dir": str(MODEL_DIR),
                    "Det.ocr_version": OCRVersion.PPOCRV6,
                    "Det.model_type": ModelType.SMALL,
                    "Rec.ocr_version": OCRVersion.PPOCRV6,
                    "Rec.model_type": rec,
                    "EngineConfig.onnxruntime.intra_op_num_threads": THREADS,
                }
            )

        small = models(ModelType.SMALL)
        self.det = small._load_det_model()
        self.sure = small._load_rec_model()
        self.fast = models(ModelType.TINY)._load_rec_model()

    def lines(self, img: Any) -> list[tuple[str, list[list[float]], float]]:
        import numpy as np
        from rapidocr.ch_ppocr_rec.typings import TextRecInput
        from rapidocr.utils.process_img import get_rotate_crop_image

        page_h, page_w = img.shape[:2]
        found = self.det(img).boxes
        boxes = [
            b
            for b in ([] if found is None else found)
            if b[:, 0].max() - b[:, 0].min() < MAX_LINE_W * page_w
            or b[:, 1].mean() < HEADER_H * page_h
        ]
        if not boxes:
            return []
        crops = [get_rotate_crop_image(img, np.asarray(b, dtype=np.float32)) for b in boxes]
        rec = self.fast(TextRecInput(img=crops))
        texts: list[str] = list(rec.txts)
        scores: list[float] = [float(s) for s in rec.scores]
        redo = [k for k, (t, s) in enumerate(zip(texts, scores, strict=True)) if _unsure(t, s)]
        if redo:
            again = self.sure(TextRecInput(img=[crops[k] for k in redo]))
            for k, t, s in zip(redo, again.txts, again.scores, strict=True):
                texts[k], scores[k] = t, float(s)
        return [(t, b.tolist(), s) for t, b, s in zip(texts, boxes, scores, strict=True)]


def _unsure(text: str, score: float) -> bool:
    """Codes and unit numbers matter most: the small model reads them again."""
    t = text.strip()
    digits = sum(ch.isdigit() for ch in t)
    code_like = len(t) <= 12 and (digits >= 3 or (digits > 0 and re.search(r"[A-Za-z]", t)))
    return bool(code_like) or score < REDO_SCORE


_engine: _Engine | None = None
_lock = threading.Lock()  # one photo at a time: each run already uses the CPU cores


def read(data: bytes) -> Result | None:
    """Rows and header from a photo's bytes; None when the bytes are not an image.

    Blocking (seconds): call it from a worker thread.
    """
    import cv2
    import numpy as np

    img = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return None
    scale = LONG_SIDE / max(img.shape[:2])
    if scale < 1:
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    global _engine
    with _lock:
        start = time.perf_counter()
        if _engine is None:
            _engine = _Engine()
        found = _engine.lines(img)
        seconds = time.perf_counter() - start
    lines = [make_line(t, p, s) for t, p, s in found]
    page_h, page_w = img.shape[:2]
    return Result(rebuild(lines, page_w), read_header(lines, page_h), round(seconds, 1))


if __name__ == "__main__":
    # Fetch the model files into backend/ocr_models (one time, about 36 MB), then load them.
    MODEL_DIR.mkdir(exist_ok=True)
    _Engine()
    print("missing:", [f for f in MODEL_FILES if not (MODEL_DIR / f).is_file()] or "none")
    print(f"OCR models ready in {MODEL_DIR}")
