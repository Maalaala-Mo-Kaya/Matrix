"""RapidOCR (PP-OCRv6 small, ONNX Runtime) timing by stage under different thread and batch settings.
Usage: python rapid_tuning.py <image>"""
import sys, time
from rapidocr import ModelType, OCRVersion, RapidOCR

img = sys.argv[1]
for threads in (-1, 6, 4):
    for batch in (6, 16, 32):
        eng = RapidOCR(params={"Global.use_cls": False, "Global.log_level": "warning",
                               "Det.ocr_version": OCRVersion.PPOCRV6, "Det.model_type": ModelType.SMALL,
                               "Rec.ocr_version": OCRVersion.PPOCRV6, "Rec.model_type": ModelType.SMALL,
                               "Rec.rec_batch_num": batch,
                               "EngineConfig.onnxruntime.intra_op_num_threads": threads})
        eng(img)
        s = time.time(); r = eng(img); t = time.time() - s
        el = r.elapse_list if hasattr(r, "elapse_list") else r.elapse
        print(f"threads={threads} batch={batch}: total {t:.1f}s, stages {el}", flush=True)
