"""Time PP-OCRv5 detection and recognition separately, with CPU settings varied. Usage: python stage_timing.py <image>"""
import sys, time
import numpy as np
from PIL import Image
from paddleocr import TextDetection, TextRecognition

img = np.array(Image.open(sys.argv[1]).convert("RGB"))[:, :, ::-1]
for threads in (8, 12):
    for mkl in (True, False):
        det = TextDetection(model_name="PP-OCRv5_mobile_det", device="cpu", enable_mkldnn=mkl, cpu_threads=threads)
        list(det.predict(img))
        s = time.time(); r = list(det.predict(img))[0]; d = time.time() - s
        polys = r["dt_polys"]
        crops = []
        for p in polys:
            xs, ys = p[:, 0], p[:, 1]
            c = img[max(0, int(ys.min())):int(ys.max()) + 1, max(0, int(xs.min())):int(xs.max()) + 1]
            if c.size:
                crops.append(c)
        rec = TextRecognition(model_name="PP-OCRv5_mobile_rec", device="cpu", enable_mkldnn=mkl, cpu_threads=threads)
        list(rec.predict(crops[:8], batch_size=8))
        s = time.time(); list(rec.predict(crops, batch_size=32)); rt = time.time() - s
        print(f"threads={threads} mkldnn={mkl}: det {d:.1f}s ({len(polys)} boxes), rec {rt:.1f}s ({len(crops)} crops)", flush=True)
