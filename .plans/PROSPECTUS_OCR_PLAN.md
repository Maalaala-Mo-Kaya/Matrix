# Prospectus OCR import (flowchart 14, image input)

Requested 2026-12-04. Source files: five client prospectus photos (BS Hospitality Management, BS Information Technology, BS Accountancy, BS Business Administration (HRM), BS Computer Science; SY 2024-2025; TESDA and SHS excluded). Engine proposed by the user: PaddleOCR-VL-1.6 (local, open weights).

## What the import must produce
The existing curriculum staging table (`CURRICULUM_COLUMNS_LIST`): year level, semester, code, title, lecture units, lab units, one course and effective year per upload. Everything flows through the existing `check_curriculum` / `import_curriculum` and the same flags; OCR only replaces "save the table as CSV". Per flowchart 14 also read the header: course name (must match the selected course, else "Prospectus is for another course") and the effective school year (confirm or type; YYYY-YYYY, second = first + 1).
Prerequisites and the per-semester unit totals printed on the page are not stored (no column); totals are useful as a cross-check (see below).

## What the photos look like (affects the design)
- Eight tables per page: Year 1-4 x two semesters, laid out in two columns, each with the semester name and a unit total under it, e.g. "18(6)" (units, with NSTP/PATHFit units in brackets).
- Photographed or photocopied at an angle, some cut off on the right edge (Computer Science), some blurred (Accountancy).
- Quirks the parser must tolerate: codes with or without a space ("ITE 6102" / "ITE6102"), a duplicated code in the same table (CS first year shows ITE 6102 twice), bracketed units "(3)", blank lec/lab on the 3LP/LLP row, merged "Major Elective" rows with no code, prerequisites wrapped over two lines.

## Engine facts (checked 2026-12-04)
- PaddleOCR-VL-1.6 exists (Hugging Face `PaddlePaddle/PaddleOCR-VL-1.6`, GGUF builds too). It has a table recognition mode and needs PaddleOCR >= 3.6.0 (`doc_parser` extra) plus PaddlePaddle (GPU build documented for CUDA 12.6) or a llama.cpp server with the GGUF.
- This machine: Windows 11, AMD integrated GPU (no NVIDIA/CUDA), about 14.8 GB RAM. So it runs on CPU: expect slow pages (not measured; no per-page CPU numbers found).
- Backend is Python 3.14; PaddlePaddle wheel support for 3.14 was not confirmed. Plan on a separate venv with an older Python (3.12) as a sidecar the API calls, not as a backend dependency.

## Plan
1. Spike (no app changes): a `scripts\ocr_spike.bat` that creates a separate venv, installs PaddleOCR doc-parser, runs the five photos on CPU, and writes `docs\ocr\report.md` + per-image JSON/Markdown tables with timing. Read the report, measure accuracy against the photos (codes, lec/lab, rows per table, semester/year assignment) and decide go or no-go.
2. If go: OCR sidecar (small local HTTP service or CLI called by the backend), endpoint `POST /api/config/curriculum/ocr` taking an image and returning staged rows + header (course name, school year); parser from table output to rows (year/semester from the table heading, units from the "3 0 3" columns, bracket handling, code normalisation).
3. Frontend: CurriculumUploadView accepts JPG/PNG/PDF beside CSV/Excel, shows "Reading the prospectus..." (progress, cancel), fills the staging table; low-confidence cells flagged "Needs input"; totals per semester compared with the printed totals as an extra flag.
4. Flowchart 14 and ERD stay as they are (staging is browser-side, see FLOWCHART_UPDATES_TODO item 6).

## Fallbacks if CPU accuracy or speed is not good enough
- Smaller crop per table (split the page into the eight tables first) before OCR.
- Claude vision API (needs a key in backend/.env, sends images out) as an optional second engine.
- Keep CSV/Excel as the main path; OCR stays a convenience.

## Open points
- Should OCR run on the school's server or each admin's PC? (the sidecar must live where the API lives)
- Keep the sample photos in the repo? Proposed: no, local `docs\ocr\samples\` (gitignored), school documents.

## Spike results (2026-12-04)
- PaddleOCR-VL-1.6 on CPU: installed (separate Python 3.12 venv) and loaded the model, but the process exited during the first photo with no report and no error; the second run was stopped by me. Inconclusive. Not retried.
- Tesseract (tesseract.js, `scripts\ocr_tess.bat`, report `docs\ocr\tess\report.md`): not usable on these photos.
  - Whole page, sparse-text mode: about 100 table rows found out of roughly 290 (about 60 codes per page), almost none with lec/lab/units read, 1 of 33 tables reconciled with its printed unit total; 11-13 s per page.
  - With 3x upscale, grey, contrast, each half of the page read separately: no better (0 of 28 tables reconciled); raw text has only 4 (BS Accountancy) to 25 (BS IT) readable course codes per page; BS IT is the cleanest photo and still misses more than half.
  - Cause: small text, skew, blur and table borders; Tesseract's layout model is not built for tables. Tuning it (deskew, table-line removal, per-cell crops) is possible but is a project of its own.
- Options now: Claude vision (accurate, needs API key, images leave the machine); retry PaddleOCR-VL with the crash diagnosed (possibly memory); or keep CSV/Excel only and re-scan the prospectuses flat and cropped.

## PaddleOCR-VL retry (2026-12-04, later)
- The earlier PaddleOCR "crash" was a slow run that was stopped: llama-server was answering requests. The retry also exposed a script bug: `timeout /t 2` exits without a console, so the health-check loop in `scripts\ocr_paddle_fast.bat` gave up at once. It now uses `ping -n 3 127.0.0.1 >nul`.
- BS IT (`OCR_ONLY=bsit`, CPU, llama.cpp GGUF, photo resized to 2000 px): pipeline load 108 s, photo 163 s. Output `docs\ocr\out\bsit\bsit.small.md`.
- Accuracy against the photo:
  - all 8 semester tables found, each with its "FIRST YEAR | FIRST SEMESTER" heading row;
  - all 62 course rows plus the 3LP row;
  - lec/lab/units correct on every row, with bracketed units kept ("(3)");
  - codes: 61 of 62 right (GE6108 read as GE5108);
  - titles: 2 small slips (PATHFIT1 read as PATHFIT2, 486 HOURS read as 485);
  - header: course name and "Effective SY 2024-2025" read correctly.
- Not reliable: the printed per-semester totals come out as loose text in reading order, so they cannot be tied to their table. Compute totals from the rows instead. Prerequisites are noisy ("3rd yr standing"), but they are not stored.
- Verdict: go for BS IT. The other four photos (blurred, cut off) are still to run, about 3 min each after the 2 min load.


## Why one photo takes about 3 minutes (analysis 2026-12-05, from docs\ocr\llama.log)
- Hardware: AMD Ryzen 5 PRO 5675U (6 cores / 12 threads, 15 W laptop chip, 2.3 GHz base), Radeon integrated graphics, 14.8 GB RAM. llama.cpp is the CPU build; the GPU is not used.
- The 108 s "pipeline load" is a one-time start-up (layout model plus connecting to the server). A sidecar that stays running pays it once, not per photo.
- The 163 s per photo is almost all the vision-language model writing text. The layout model splits the page into 40 blocks: 10 tables, 17 text, 6 footnotes, plus headers, titles and images. Each block becomes one request to llama-server (38 requests, 4 at a time).
  - Reading the image crops: 6,620 tokens at about 50 tokens/s.
  - Writing the answers: 2,529 tokens at 1-22 tokens/s per request, about 16 tokens/s overall. This part is the bottleneck: the model writes one token at a time, and on this CPU that is memory-bound.
  - The 8 semester tables alone are about 2,000 of those tokens (about 250-310 each), so even a table-only run is roughly 2 minutes on this machine.
- Under 10 s would need about 200+ tokens/s: 10-15 times this CPU. A generative OCR model cannot reach that here.

## Options toward under 10 s
1. Classic PaddleOCR, not the VL model: PP-OCRv5 text detection and recognition plus PP-StructureV3 table structure. These models read each line in one pass instead of token by token, so on CPU they typically take seconds per page. Accuracy on these photos is unknown, so it needs a spike (`scripts\ocr_structure.bat`).
2. Keep PaddleOCR-VL but send only the 8 table crops and skip text and footnote blocks. That saves about a third, so still about 2 minutes. It does not reach the target.
3. Use the Radeon iGPU through the Vulkan build of llama.cpp. Perhaps 2-3 times faster, so still well over 10 s.
4. Claude vision through the API: one request per photo, typically 10-30 s. It needs an API key, and the photos leave the machine.
5. Product angle: the import runs about once per course per school year. A background job with a progress bar ("Reading the prospectus... 2 of 8 tables") makes 2-3 minutes acceptable, with VL accuracy.

## Classic PaddleOCR spike (2026-12-05, `scripts\ocr_structure.bat`)
- Mobile variant (PP-OCRv5 mobile det/rec + PP-StructureV3 tables, CPU): pipeline load 122 s, BS IT photo 119 s (cold) and 123 s (warm). Not faster than PaddleOCR-VL.
- Accuracy against the 62-row reference: 59 rows read, 51 codes found, 45 rows exact (code + lec + lab + units). Misses are mostly shifted or blank unit cells and lost codes. Worse than VL (61 of 62).
- The server variant was stopped by the user before it ran; its models are downloaded.
- Likely cost: the table models (PP-LCNet table classifier, SLANeXt_wired / SLANet_plus structure, wired/wireless cell detection), run once per table, plus the large layout model (PP-DocLayout_plus-L). Plain line OCR (det + rec) is normally only seconds. Not measured separately yet.
- Next idea toward under 10 s: drop PP-StructureV3 and run only PP-OCRv5 detection + recognition (text lines with positions). Rebuild the rows in our own code from line positions: one row per code, with the numbers to its right in the LEC / LAB / UNITS column positions taken from the header line.

## Line OCR spike (2026-12-05, `scripts\ocr_lines.bat`)
- PP-OCRv5 mobile detection + recognition only, with rows rebuilt from line positions in `scripts\ocr\lines.py`. Model load 25 s; BS IT photo 47 s cold, 39 s warm; the row rebuild itself takes 0.2 s. Accuracy: 55 of 62 codes found, 49 of 62 rows exact. That is better than PP-StructureV3 (45), but below VL (61).
- Stage timing (`scripts\ocr\stage_timing.py`, `rec_batching.py`):
  - Detection: 0.3 s for the whole page, which is fine.
  - Recognition, Paddle on this CPU: about 60 ms per text line, so 428 lines take 25-39 s.
  - Sorting crops by width helps (39 s to 27.5 s). Restricting to the table area does little (389 of the 428 lines are in the tables).
  - oneDNN is required: without it recognition takes about 200 s. 8 threads beat 12.
- Conclusion: the slow part is Paddle's own CPU inference for the recognition model on this Ryzen 5675U, not the approach. The same PP-OCRv5 models in ONNX format under ONNX Runtime (for example the RapidOCR package) are usually several times faster on CPU. That is the next thing to measure. Not installed yet, because it needs a download.

## RapidOCR / ONNX Runtime (2026-12-05): under 10 s
- Installed into `scripts\ocr\.venv`: `rapidocr` 3.10.0 and `onnxruntime` 1.32.0, plus `opencv-python-headless`, `omegaconf` and `flatbuffers`. The ONNX models download on first use.
- BS IT results (`scripts\ocr_lines.bat`, `OCR_VARIANTS=...`; warm run; rows exact against the 62-row reference):

| Variant | Seconds | Exact |
|---|---|---|
| rapid-v5 (PP-OCRv5 mobile) | 24.2 | 48 |
| rapid-v6 (PP-OCRv6 small) | 15.6 | 61 |
| rapid-v6-tiny | 5.4 | 50 |
| **rapid-hybrid**: v6 tiny reads every line, then v6 small re-reads the 156 code-like or low-confidence lines | **8.0** (8.9 cold, 3.5 s model load) | **61** |

- Findings:
  - Recognition cost is per line (about 25 ms per line for small on this CPU), not per pixel width. Skipping long prose lines saved nothing, because the detector already cuts them into short pieces.
  - Thread count (4, 6 or all) and batch size made little difference; 4 threads were slightly best.
- Row rebuild fixes in `scripts\ocr\lines.py`:
  - Letters that look like digits inside a code are mapped to digits ("COMP610B" becomes "COMP6108").
  - A code with fewer than two numbers after it is a prerequisite, not a row.
  - Rows and year/semester headings stay in their own half of the page, because the prospectus has two columns of tables.
- Result: exactly 62 rows, with every semester's row count matching the photo. The only error is GE6301 read as GE5301. The import's unknown-code check would flag that row "Needs input". PaddleOCR-VL made the same kind of 6-to-5 slip.
- `scripts\ocr\rebuild_check.py` re-runs only the rebuild on saved lines, for tuning without OCR.
- Caveats:
  - The two-column split at half the page width is tuned on BS IT. The cut-off BS CS photo may need the split taken from the heading positions.
  - The other four photos are not run yet. Titles are read too, but they are not scored.

## All five photos with the RapidOCR hybrid (2026-12-05)

Run: `set OCR_VARIANTS=rapid-hybrid` then `scripts\ocr_lines.bat`. Warm time per photo, then rows checked by eye against each photo.

| photo | warm s | coded rows on photo | rows read | notes |
|---|---|---|---|---|
| BS IT | 8.0 | 62 | 62 | 61 exact; GE6301 read as GE5301 |
| BS HM | 6.8 | 52 | 52 | all codes right after the suffix-letter fix; some titles have words out of order |
| BS BA-HRM | 6.9 | 52 | 52 | AI6260 found after the one-letter-prefix fix |
| BS CS | 7.6 | 58 | 58 | all codes right; "MAJOR ELECTIVE n" rows have no code |
| BS A | 8.3 | 65 | 62 | faded print: several 6 read as 5 (GE5103, ACTG5146, TAX5253...), CS6264 and MGT6267 missing, MGT6376 units read as 3 3 0 |

Rebuild fixes made in `scripts/ocr/lines.py`:
- A code with 5 digits had one letter read as a digit: a leading 5 is the S of the prefix (ETHN56101 -> ETHNS6101), a trailing 8/0/4 is the suffix letter B/D/A (THC61438 -> THC6143B).
- One-letter prefix followed by 1 is I (A16260 -> AI6260).
- A row needs only one number after the code; a single number goes to units (ACTG6431 "(3)").
- Semester headings match "SEMEST", because the page edge can cut the word.

Still for the import step (not OCR): normalise heading text by keyword (FIRST/SECOND), and suggest the closest existing subject code when a code is unknown, which catches the 6->5 misreads on faded print. LLP rows have no numbers and are skipped.

## Build plan: prospectus photo import (2026-12-05)

Goal: on the Curriculum bulk upload page, the admin picks a prospectus photo and the staging table fills in under 10 s. After that the flow is the same as CSV: the same check, flags and Confirm & Save. Nothing is written to the database until Save.

### Decisions
- **Runs inside the API (no sidecar).** rapidocr 3.10 and onnxruntime 1.32 have wheels for Python 3.14 on Windows. The earlier Python 3.12 sidecar idea was only needed for PaddlePaddle.
- **Optional dependency group `ocr`.** `setup.bat` installs it. If it is missing, the endpoint answers 503 "Reading photos is not installed on this server", and CSV/Excel still work.
- **Model files.** PP-OCRv6 det, rec tiny and rec small are fetched once by `scripts\ocr_models.bat` into `backend\ocr_models\` (gitignored), not at the first request. The first photo after an API start pays the 3.5 s load; a lock lets one photo run at a time (CPU-bound).
- **Photos are not stored.** They are read in memory and dropped. Sample photos stay out of git.

### Backend
1. `app/ocr/rows.py` (pure functions, pyright strict): the rebuild from `scripts/ocr/lines.py`. That covers fix_code, the skew-aware same-row test, page columns and headings. Output is normalised to the upload columns:
   - year "FIRST YEAR" becomes 1;
   - semester comes from the keyword, giving FIRST or SECOND, which matches the semester types' words, so a cut-off "SEMESTEI" is fine;
   - units are kept as read, e.g. "(3)", because `_units` already accepts them.
2. `app/ocr/reader.py`: the engine singleton (tiny model for every line, small model for code-like or unsure lines). The image is decoded with `cv2.imdecode`, scaled to 2000 px on its long side, and run in a worker thread.
3. `app/ocr/header.py`: reads the course name and "Effective SY yyyy-yyyy" from the top of the page.
4. `POST /api/config/bulk/curriculum/ocr` (multipart `file`, JPG/PNG, at most 15 MB, admin only):
   - It returns `{rows, header: {course_text, effective_year, course_matches}, seconds}`.
   - It uses the flat error envelope: 400 for a file that is not an image, 422 for no course rows found, 503 when OCR is not installed.
5. `_check_curriculum` gains one review flag: **Similar Code Found**. For an unknown code, it names an existing subject code that differs by one character or digit (GE5103 vs GE6103). This catches the 6-to-5 misreads on faded print. CSV uploads get it too.

### Frontend
6. `BulkUploadPanel` gets an optional `photoImport` slot, used only by `CurriculumUploadView`:
   - It is a "Read a photo" button beside Import, with a JPG/PNG picker.
   - While the photo is read, the page shows "Reading the prospectus…" and a Cancel button (AbortController).
   - The rows then load into staging through the same path as CSV.
7. After a photo read, two banners can appear:
   - always "Read from a photo: check each row against the prospectus";
   - when the header shows another course, a warning that the prospectus is for another course (flowchart 14).

   If the effective year field is empty, it is filled from the header. The fileNote text drops "OCR is planned".
8. `entities`/`shared` API client: `configApi.readProspectus(file, signal)`.
9. MANUAL.md: one short section with a screenshot.

### Checks
- ruff, pyright, `npm run lint` and `npm run build` (always).
- `scripts\ocr_api_check.bat` (needs run.bat running) posts the five sample photos and scores BS IT against `docs/ocr/reference/bsit.csv`; the target is ≥ 61/62 and < 10 s. It runs only when you ask for it.
- Mobile 390 and 1440 px for the new button, banners and progress state.

### Out of scope (later)
PDF input, multi-page prospectuses, a photo preview beside the staging table, LLP rows (no units printed), and the "MAJOR ELECTIVE n" rows that have no code.

### Built (2026-12-05)
- Backend: `app/ocr/rows.py` (rebuild + header), `app/ocr/reader.py` (engine, `available()`), `app/services/prospectus.py`, `POST /api/config/bulk/curriculum/ocr`. In-process run on the five samples: 4.1-5.7 s per photo, BS IT 61/62; course name read on 4 of 5 (the BS A title is not detected).
- "Similar Code Found" review flag in `_check_curriculum` (one character apart).
- `ocr` dependency group (default in `uv sync`), `scripts\ocr_models.bat`, models in `backend\ocr_models\` (gitignored); setup.ps1 fetches them.
- Frontend: "Read a photo" button with a reading state and Cancel, a notice and course/year warnings above the staging table. Deviation from the plan: the effective year is not filled from the photo, because it must be entered before a file or photo can be read; a mismatch warning shows instead.
- Not run (ask first): `scripts\ocr_api_check.bat` (API round trip, report in `docs\ocr\api\report.md`), browser QA at 390/1440 px, manual screenshot.

### Checked (2026-12-05)
- `scripts\ocr_api_check.bat` (API running, signed in): all five photos HTTP 200, 7.0-9.6 s round trip (9.4 s for BS A, under 10 s); BS IT 61/62 exact. BS BA-HRM sent with course BSIT gave course_matches = false, as it should. The first try failed with 413 because the script posted to `/api/bulk/...` instead of `/api/config/bulk/...`; the script is fixed.
- Browser at 1440 and 390 px: the reading state with Cancel, 62 rows staged, the notice and the year-mismatch warning show; no horizontal overflow; no console errors. "Similar Code Found" fires (GX001 next to GE001). GE5301 got no flag, because the simulated database has no GE6301.
- Open: the shared Button is 40 px tall app-wide (Import, Read a photo, Template), under the 44 px touch rule. That is pre-existing and not changed here. No manual screenshot yet.
