"""Post each sample prospectus photo to the running API and write docs/ocr/api/report.md.

Usage (via scripts\\ocr_api_check.bat): python api_check.py <samples_dir> <reference_dir> <out_dir>
Signs in as MATRIX_USER (default admin) with the password from backend/seed/dev_admin.local.json;
the password is never printed. Nothing is saved: the endpoint only reads the photo.
"""

import csv
import http.cookiejar
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

API = "http://127.0.0.1:8002/api"
samples, refs, out = (Path(a) for a in sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)
creds = Path(__file__).resolve().parents[2] / "backend" / "seed" / "dev_admin.local.json"
password = json.loads(creds.read_text(encoding="utf-8"))["password"]
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def call(method: str, path: str, body: bytes | None = None, ctype: str = "application/json"):
    req = urllib.request.Request(f"{API}/{path}", data=body, method=method, headers={"Content-Type": ctype})
    try:
        with opener.open(req, timeout=120) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


status, _ = call("POST", "auth/login", json.dumps({"username": os.environ.get("MATRIX_USER", "admin"), "password": password}).encode())
if status != 200:
    sys.exit(f"Sign-in failed (HTTP {status}).")
_, lookups = call("GET", "config/lookups")
courses = lookups["courses"]


def squash(s: str) -> str:
    return "".join(ch for ch in s.upper() if ch.isalnum())


lines = ["# Prospectus photo API check", "", f"Run {time.strftime('%Y-%m-%d %H:%M')}", "",
         "| photo | course sent | HTTP | server s | round trip s | rows | header course | matches | SY | reference |",
         "|---|---|---|---|---|---|---|---|---|---|"]
for photo in sorted(samples.glob("*.jpg")):
    course = next((c for c in courses if squash(c["code"]) == squash(photo.stem)), courses[0])
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="course_id"\r\n\r\n{course["id"]}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{photo.name}"\r\n'
        "Content-Type: image/jpeg\r\n\r\n"
    ).encode() + photo.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    start = time.perf_counter()
    status, data = call("POST", "config/bulk/curriculum/ocr", body, f"multipart/form-data; boundary={boundary}")
    trip = time.perf_counter() - start
    if status != 200:
        lines.append(f"| {photo.name} | {course['code']} | {status} | | {trip:.1f} | | {data} | | | |")
        continue
    score = ""
    ref_file = refs / f"{photo.stem}.csv"
    if ref_file.is_file():
        ref = {r["code"]: (r["lec"], r["lab"]) for r in csv.DictReader(ref_file.open(encoding="utf-8"))}
        exact = sum(1 for r in data["rows"] if ref.get(r["code"]) == (r["lecture_units"], r["lab_units"]))
        score = f"{exact}/{len(ref)} exact"
    h = data["header"]
    lines.append(f"| {photo.name} | {course['code']} | 200 | {data['seconds']} | {trip:.1f} | {len(data['rows'])} | "
                 f"{h['course_text']} | {h['course_matches']} | {h['effective_year']} | {score} |")
    (out / f"{photo.stem}.json").write_text(json.dumps(data, indent=1), encoding="utf-8")

(out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
