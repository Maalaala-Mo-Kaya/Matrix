"""Recognition cost vs batching: unsorted, sorted by width, and table-area only. Usage: python rec_batching.py <image>"""
import sys, time
import numpy as np
from PIL import Image
from paddleocr import TextDetection, TextRecognition

img = np.array(Image.open(sys.argv[1]).convert("RGB"))[:, :, ::-1]
H = img.shape[0]
det = TextDetection(model_name="PP-OCRv5_mobile_det", device="cpu", cpu_threads=8)
polys = list(det.predict(img))[0]["dt_polys"]
crops = []
for p in polys:
    xs, ys = p[:, 0], p[:, 1]
    c = img[max(0, int(ys.min())):int(ys.max()) + 1, max(0, int(xs.min())):int(xs.max()) + 1]
    if c.size:
        crops.append((c, float(ys.mean())))
rec = TextRecognition(model_name="PP-OCRv5_mobile_rec", device="cpu", cpu_threads=8)
list(rec.predict([c for c, _ in crops[:8]], batch_size=8))

def run(name, items, bs):
    s = time.time(); list(rec.predict(items, batch_size=bs)); print(f"{name}: {time.time() - s:.1f}s for {len(items)} crops (batch {bs})", flush=True)

ar = lambda c: c.shape[1] / max(1, c.shape[0])
all_c = [c for c, _ in crops]
srt = sorted(all_c, key=ar)
run("unsorted", all_c, 32)
run("sorted by width", srt, 32)
run("sorted by width", srt, 8)
run("sorted by width", srt, 1)
table = sorted([c for c, y in crops if 0.24 * H < y < 0.85 * H], key=ar)
run("table area only, sorted", table, 8)
