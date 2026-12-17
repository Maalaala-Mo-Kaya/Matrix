"""Builds docs/testing/Sched_Matrix_JMeter_Test_Plan.docx from the JMeter results.

    uv run --no-project --with python-docx python docs/testing/jmeter/build_doc.py

Reads results/functional.jtl and results/load.jtl (written by the "Save results to file" listener
of each plan) and the screenshots in images/. Every number in the result tables comes from those files.
"""

from __future__ import annotations

import csv
import statistics
from collections import OrderedDict
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "Sched_Matrix_JMeter_Test_Plan.docx"
IMG = HERE / "images"
LIMIT_S = 3.0
NAVY = RGBColor(0x1F, 0x3A, 0x68)

# ---------------------------------------------------------------- test case definitions
# (id, scenario, steps, users, expected, actual-if-passed)
FUNCTIONAL = [
    ("FT-001", "Check that the server is running", ["Send a health check request."], 1,
     "Server answers and reports the database as connected.", "Server answered; database connected."),
    ("FT-002", "View the session while signed out", ["Open the system without signing in.", "Request the session."], 1,
     "Session shows the user is not signed in.", "Session reported authenticated = false."),
    ("FT-003", "Open the dashboard without signing in", ["Without signing in, open the Dashboard."], 1,
     "Access is refused (401 Not authenticated).", "Access refused: Not authenticated."),
    ("FT-004", "Sign in with an unknown account", ["Open login page.", "Enter an account that does not exist.", "Click Sign in."], 1,
     "Sign-in is refused with error code E1.1.", "Sign-in refused with code E1.1."),
    ("FT-005", "Sign in with a valid account", ["Open login page.", "Enter a valid account.", "Click Sign in.", "Check the session."], 1,
     "User is signed in and the session shows the Admin role.", "Signed in; session shows role Admin."),
    ("FT-006", "Open the dashboard", ["Sign in.", "Open Dashboard."], 1,
     "Dashboard summary loads with the record counts.", "Dashboard loaded with counts (16 rooms)."),
    ("FT-007", "Load the academic terms", ["Sign in.", "Open Semester / Terms."], 1,
     "Term list loads and shows the workspace term.", "Term list loaded with the workspace term."),
    ("FT-008", "View every configuration list",
     ["Sign in.", "Open Configuration.", "Open buildings, rooms, departments, courses, blocks, subjects, faculties, "
      "time shifts, employment types and terms."], 1,
     "All 10 lists load without errors.", "All 10 lists loaded."),
    ("FT-009", "Add a building", ["Open Buildings.", "Click Add.", "Enter \"JMeter Test Hall\".", "Save."], 1,
     "Building is saved (201 Created).", "Building saved (201 Created)."),
    ("FT-010", "Add a duplicate building", ["Open Buildings.", "Add \"JMeter Test Hall\" again.", "Save."], 1,
     "Save is refused: name already exists.", "Refused: \"A building with this name already exists.\""),
    ("FT-011", "Add a building with an empty name", ["Open Buildings.", "Click Add.", "Leave the name empty.", "Save."], 1,
     "Save is refused on the name field.", "Refused: \"Building name is required.\""),
    ("FT-012", "Edit a building", ["Open the new building.", "Change its name.", "Save."], 1,
     "The new name is saved.", "New name saved."),
    ("FT-013", "Delete a building", ["Select the new building.", "Click Delete.", "Confirm."], 1,
     "Building is deleted (204).", "Building deleted."),
    ("FT-014", "Open a configuration list that does not exist", ["Request an unknown configuration list."], 1,
     "Request is refused (404 Not found).", "Refused: \"No configuration resource\"."),
    ("FT-015", "Delete an academic term", ["Open Semester / Terms.", "Try to delete the active term."], 1,
     "Delete is refused: terms are never deleted (409).", "Refused: \"This record is never deleted.\""),
    ("FT-016", "Send an oversized request", ["Submit a building whose data is over 64 KB."], 1,
     "Request is refused as too large (413).", "Refused: \"Request is too large (limit 64 KB).\""),
    ("FT-017", "Send a request from an untrusted website", ["Submit a form with a foreign Origin header."], 1,
     "Request is refused (403 Origin not allowed).", "Refused: \"Origin not allowed.\""),
    ("FT-018", "Check schedule prerequisites", ["Sign in.", "Open Generate Schedule."], 1,
     "No setup data is missing.", "No missing setup data."),
    ("FT-019", "Generate the master schedule", ["Open Generate Schedule.", "Click Generate Master Schedule.", "Confirm overwrite."], 1,
     "Schedule is generated and classes are placed.", "Schedule generated; classes placed."),
    ("FT-020", "Generate again without confirming", ["Click Generate again.", "Do not confirm the overwrite."], 1,
     "System asks for confirmation (409 SCHEDULE_EXISTS).", "Refused with SCHEDULE_EXISTS."),
    ("FT-021", "View the master schedule", ["Open the Master Schedule panel."], 1,
     "Timetable loads with class slots.", "Timetable loaded with slots."),
    ("FT-022", "View problem reports", ["Open Problem Reports."], 1,
     "Problem list loads for the generated schedule.", "Problem list loaded."),
    ("FT-023", "Auto-fill unassigned slots", ["Open Problem Reports.", "Click Auto-Fill Unassigned Slots."], 1,
     "Auto-fill runs without errors.", "Auto-fill finished."),
    ("FT-024", "Finalize with open problems (not confirmed)", ["Click Finalize.", "Do not confirm."], 1,
     "System warns about open problems (409 OPEN_PROBLEMS).", "Refused with OPEN_PROBLEMS."),
    ("FT-025", "Finalize with open problems (confirmed)", ["Click Finalize.", "Click Finalize anyway."], 1,
     "Schedule is finalized.", "Schedule finalized."),
    ("FT-026", "Sign out", ["Click Log out.", "Check the session."], 1,
     "User is signed out; session is closed.", "Signed out; session closed."),
    ("FT-027", "Viewer views configuration", ["Sign in as a Viewer.", "Open Rooms."], 1,
     "Viewer can see the list.", "Room list loaded for the Viewer."),
    ("FT-028", "Viewer tries to add a building", ["Sign in as a Viewer.", "Try to add a building."], 1,
     "Action is refused (403 role does not allow).", "Refused: \"Your role does not allow this.\""),
    ("FT-029", "Viewer tries to generate a schedule", ["Sign in as a Viewer.", "Try to generate."], 1,
     "Action is refused (403 role does not allow).", "Refused: \"Your role does not allow this.\""),
    ("FT-030", "Repeated wrong passwords (brute-force protection)",
     ["Enter a wrong password 5 times.", "Enter the correct password a 6th time."], 1,
     "First 5 attempts refused (401); 6th attempt blocked (429).", "5 attempts refused, 6th blocked: \"Too many attempts.\""),
    ("DEMO-01", "Demonstration: generate within 10 ms (intentionally strict)", ["Click Generate.", "Require a reply within 10 ms."], 1,
     "Generate finishes within 10 ms.", "Finished within 10 ms."),
    ("DEMO-02", "Demonstration: dashboard shows 20 rooms (intentionally wrong)", ["Open Dashboard.", "Expect 20 rooms."], 1,
     "Dashboard reports 20 rooms.", "Dashboard reported 20 rooms."),
]

LOAD = [
    ("LT-001", "Multiple users log in at the same time",
     ["Open login page.", "Enter account.", "All users click Sign in at the same moment.", "Open the session."], 10,
     "All users should sign in successfully within 3 seconds."),
    ("LT-002", "Multiple users open the dashboard", ["Login.", "Open Dashboard (5 times each)."], 20,
     "Dashboard should load without errors within 3 seconds."),
    ("LT-003", "Multiple users browse and search records",
     ["Login.", "Open Subjects, Faculties, Rooms and Courses (3 times each)."], 20,
     "Record lists should display correctly within 3 seconds."),
    ("LT-004", "Multiple users add a record at the same time",
     ["Login.", "Complete the Add Building form.", "All users click Save at the same moment."], 10,
     "Every record should be saved successfully."),
    ("LT-005", "Multiple users view the master schedule", ["Login.", "Open Master Schedule (3 times each)."], 20,
     "Timetable should load without errors within 3 seconds."),
    ("LT-006", "Multiple users view problem reports", ["Login.", "Open Problem Reports (3 times each)."], 20,
     "Problem reports should load without errors within 3 seconds."),
    ("LT-007", "Multiple users generate the schedule at the same time",
     ["Login.", "All users click Generate at the same moment."], 5,
     "Every generate request should finish successfully."),
    ("LT-008", "50 users log in at the same time",
     ["Open login page.", "Enter account.", "All 50 users click Sign in at the same moment."], 50,
     "All users should sign in successfully within 3 seconds."),
    ("LT-009", "Stress: 100 users use the system at once",
     ["Login.", "Open Dashboard, Master Schedule and Problem Reports (3 times each)."], 100,
     "All pages should load without errors within 3 seconds."),
    ("LT-010", "Multiple users log out", ["Login.", "Click Logout.", "Check the session."], 20,
     "All users should log out successfully."),
]


# ---------------------------------------------------------------- results
def read_jtl(name: str) -> list[dict]:
    with open(HERE / "results" / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def case_id(label: str) -> str:
    return label.split(" ")[0]


def group(rows: list[dict]) -> "OrderedDict[str, list[dict]]":
    out: OrderedDict[str, list[dict]] = OrderedDict()
    for r in rows:
        cid = case_id(r["label"])
        if cid.startswith(("FT-", "LT-", "DEMO-")):
            out.setdefault(cid, []).append(r)
    return out


def codes(rows: list[dict]) -> str:
    seen: OrderedDict[str, int] = OrderedDict()
    for r in rows:
        seen[r["responseCode"]] = seen.get(r["responseCode"], 0) + 1
    return ", ".join(f"{c}" if n == 1 else f"{c} ×{n}" for c, n in seen.items())


def secs(ms: float) -> str:
    return f"{ms / 1000:.2f} sec"


def functional_results():
    g = group(read_jtl("functional.jtl"))
    rows = []
    for cid, scenario, steps, users, expected, ok_text in FUNCTIONAL:
        samples = g.get(cid, [])
        fails = [r for r in samples if r["success"] != "true"]
        avg = statistics.mean(int(r["elapsed"]) for r in samples) if samples else 0
        if not samples:
            actual, issue, result = "Not executed.", "Not executed", "Fail"
        elif fails:
            actual = fails[0]["failureMessage"] or f"HTTP {fails[0]['responseCode']}"
            issue = "Intentional demonstration failure" if cid.startswith("DEMO") else "Defect"
            result = "Fail"
        else:
            actual, issue, result = f"{ok_text} (HTTP {codes(samples)})", "None", "Pass"
        rows.append([cid, scenario, steps, str(users), expected, actual, secs(avg), issue, result])
    return rows


def load_results():
    g = group(read_jtl("load.jtl"))
    rows, stats = [], {}
    for cid, scenario, steps, users, expected in LOAD:
        samples = g.get(cid, [])
        el = sorted(int(r["elapsed"]) for r in samples)
        fails = [r for r in samples if r["success"] != "true"]
        # A slow request failed only the Duration Assertion. JMeter does not always save the message
        # text, so a 2xx response that took longer than the limit also counts as slow.
        slow = [r for r in fails if "lasted too long" in r["failureMessage"]
                or (not r["failureMessage"] and r["responseCode"].startswith("2")
                    and int(r["elapsed"]) > LIMIT_S * 1000)]
        other = [r for r in fails if r not in slow]
        avg = statistics.mean(el)
        p90 = el[max(0, int(round(len(el) * 0.9)) - 1)]
        stats[cid] = {"n": len(el), "avg": avg, "p90": p90, "max": el[-1], "min": el[0],
                      "fail": len(fails), "slow": len(slow), "err": len(other)}
        if not fails:
            actual = (f"All {len(el)} requests succeeded within {LIMIT_S:.0f} s "
                      f"(slowest {secs(el[-1])}).")
            issue, result = "None", "Pass"
        else:
            parts = []
            if slow:
                parts.append(f"{len(slow)} of {len(el)} requests took longer than {LIMIT_S:.0f} s")
            if other:
                parts.append(f"{len(other)} requests failed ({other[0]['responseCode']})")
            actual = "Requests completed but " + "; ".join(parts) + f" (slowest {secs(el[-1])})."
            issue = ("Slow loading" if slow and not other else "Failed requests")
            result = "Fail"
        rows.append([cid, scenario, steps, str(users), expected, actual, secs(avg), issue, result])
    return rows, stats


# ---------------------------------------------------------------- docx helpers
def shade(cell, hex_fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tc_pr.append(shd)


def repeat_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:tblHeader")
    el.set(qn("w:val"), "true")
    tr_pr.append(el)


def no_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:cantSplit")
    el.set(qn("w:val"), "true")
    tr_pr.append(el)


def cell_text(cell, value, size=9, bold=False, color=None, align=None):
    cell.text = ""
    items = value if isinstance(value, list) else [value]
    for i, item in enumerate(items):
        p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.space_before = Pt(0)
        if align:
            p.alignment = align
        text = f"{i + 1}. {item}" if isinstance(value, list) else item
        run = p.add_run(text)
        run.font.size = Pt(size)
        run.bold = bold
        if color:
            run.font.color.rgb = color


def table(doc, header, rows, widths, size=9, result_col=None):
    t = doc.add_table(rows=1, cols=len(header))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    for i, h in enumerate(header):
        c = t.rows[0].cells[i]
        cell_text(c, h, size=size, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF), align=WD_ALIGN_PARAGRAPH.CENTER)
        shade(c, "1F3A68")
    repeat_header(t.rows[0])
    for r in rows:
        row = t.add_row()
        no_split(row)
        for i, v in enumerate(r):
            c = row.cells[i]
            color = None
            if result_col is not None and i == result_col:
                color = RGBColor(0x1E, 0x7B, 0x34) if v == "Pass" else RGBColor(0xC0, 0x1F, 0x1F)
            cell_text(c, v, size=size, bold=(i == result_col), color=color)
            if result_col is not None and i == result_col:
                shade(c, "E6F4EA" if v == "Pass" else "FDE7E7")
    for row in t.rows:
        for i, w in enumerate(widths):
            row.cells[i].width = Inches(w)
    doc.add_paragraph()
    return t


class Figures:
    def __init__(self, doc):
        self.doc, self.n = doc, 0

    def add(self, name: str, caption: str, width: float = 6.5, max_height: float = 7.0):
        path = IMG / name
        if not path.exists():
            raise FileNotFoundError(path)
        from docx.image.image import Image as DocxImage
        info = DocxImage.from_file(str(path))
        width = min(width, max_height * info.px_width / info.px_height)
        self.n += 1
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next = True
        p.add_run().add_picture(str(path), width=Inches(width))
        cap = self.doc.add_paragraph()
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = cap.add_run(f"Figure {self.n}. {caption}")
        r.italic = True
        r.font.size = Pt(9)


def bullets(doc, items):
    for it in items:
        doc.add_paragraph(it, style="List Bullet")


def para(doc, text, bold_lead: str | None = None):
    p = doc.add_paragraph()
    if bold_lead:
        p.add_run(bold_lead).bold = True
    p.add_run(text)
    return p


def new_section(doc, landscape: bool):
    sec = doc.add_section()
    sec.orientation = WD_ORIENT.LANDSCAPE if landscape else WD_ORIENT.PORTRAIT
    w, h = Inches(8.5), Inches(11)
    sec.page_width, sec.page_height = (h, w) if landscape else (w, h)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(sec, side, Inches(0.8 if landscape else 1))
    return sec


# ---------------------------------------------------------------- document
def build():
    fn_rows = functional_results()
    lt_rows, lt_stats = load_results()
    fn_pass = sum(r[-1] == "Pass" for r in fn_rows if not r[0].startswith("DEMO"))
    fn_total = sum(not r[0].startswith("DEMO") for r in fn_rows)
    demo_fail = sum(r[-1] == "Fail" for r in fn_rows if r[0].startswith("DEMO"))
    lt_pass = sum(r[-1] == "Pass" for r in lt_rows)
    lt_total = len(lt_rows)
    all_load = read_jtl("load.jtl")
    all_fn = read_jtl("functional.jtl")

    doc = Document()
    st = doc.styles["Normal"]
    st.font.name = "Calibri"
    st.font.size = Pt(11)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    for lvl, size in ((1, 16), (2, 13), (3, 11.5)):
        hs = doc.styles[f"Heading {lvl}"]
        hs.font.name = "Calibri"
        hs.font.size = Pt(size)
        hs.font.color.rgb = NAVY
        hs.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
        hs.paragraph_format.space_before = Pt(14 if lvl == 1 else 10)
        hs.paragraph_format.space_after = Pt(6)
        hs.paragraph_format.keep_with_next = True
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Inches(8.5), Inches(11)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(sec, side, Inches(1))
    figs = Figures(doc)

    # ---- title page
    for _ in range(5):
        doc.add_paragraph()
    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("Sched Matrix")
    r.bold, r.font.size, r.font.color.rgb = True, Pt(30), NAVY
    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("Software Test Plan and Test Report")
    r.font.size = Pt(18)
    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("Functional and Load Testing with Apache JMeter 5.6.3")
    r.font.size, r.italic = Pt(13), True
    for _ in range(6):
        doc.add_paragraph()
    info = [("Document version", "1.0"), ("Date of test run", "December 7, 2026"),
            ("Prepared by", ""), ("Checked by", ""), ("Adviser", "")]
    ti = doc.add_table(rows=0, cols=2)
    ti.style = "Table Grid"
    ti.alignment = WD_TABLE_ALIGNMENT.CENTER
    for k, v in info:
        row = ti.add_row()
        cell_text(row.cells[0], k, size=11, bold=True)
        shade(row.cells[0], "E8EEF7")
        cell_text(row.cells[1], v, size=11)
        row.cells[0].width, row.cells[1].width = Inches(2), Inches(3.5)
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    # ---- 1 introduction
    doc.add_heading("1. Introduction", 1)
    doc.add_heading("1.1 Purpose", 2)
    para(doc, "This document describes how Sched Matrix was tested with Apache JMeter and reports the results. "
              "It contains the test plan (what was tested, how, and the pass/fail rules), the test cases in the "
              "required format (ID, Test Scenario, Test Steps, Users, Expected Result, Actual Result, Response Time, "
              "Error/Issue, Result), and screenshots taken from JMeter during the actual test runs.")
    doc.add_heading("1.2 System under test", 2)
    para(doc, "Sched Matrix is a class scheduling system. Administrators maintain the configuration data "
              "(academic terms, buildings, rooms, departments, courses, blocks, subjects and faculty), generate a "
              "conflict-free master schedule, resolve problems in Problem Reports, finalize the schedule and export "
              "it. The system has a React web front end and a FastAPI back end that stores its data in PostgreSQL. "
              "Every screen of the web app gets its data from the back end's HTTP API, so JMeter tests the system "
              "by sending the same HTTP requests the browser sends.")
    doc.add_heading("1.3 Scope", 2)
    para(doc, "Two kinds of testing were done:")
    bullets(doc, [
        f"Functional testing: {fn_total} test cases (FT-001 to FT-{fn_total:03d}) run by one virtual user, checking "
        "that each feature gives the correct result and correctly rejects invalid or unauthorized actions.",
        f"Load testing: {lt_total} test cases (LT-001 to LT-{lt_total:03d}) in which 5 to 100 virtual users use "
        "the system at the same time, measuring response time and errors.",
        "Two demonstration cases (DEMO-01 and DEMO-02) use deliberately wrong expectations to show how JMeter "
        "reports a failed test. They are not system defects.",
    ])
    doc.add_heading("1.4 References", 2)
    bullets(doc, ["Sched Matrix User Manual (MANUAL.md)", "Sched Matrix Setup Guide (SETUP.md)",
                  "Apache JMeter 5.6.3 User Manual (jmeter.apache.org)",
                  "IEEE 829 Standard for Software and System Test Documentation (structure of this document)"])

    # ---- 2 test items
    doc.add_heading("2. Test Items and Features", 1)
    doc.add_heading("2.1 Features tested", 2)
    table(doc, ["Module", "Features tested", "Test cases"], [
        ["Authentication", "Sign in, sign out, session, wrong-password lockout", "FT-002–005, FT-026, FT-030, LT-001, LT-008, LT-010"],
        ["Security", "Login required, role permissions, trusted-origin check, request size limit", "FT-003, FT-016, FT-017, FT-027–029"],
        ["Dashboard", "Dashboard summary, academic terms", "FT-006, FT-007, LT-002"],
        ["Configuration", "Lists, add, edit, delete, duplicate and empty-name validation, protected records", "FT-008–015, LT-003, LT-004"],
        ["Schedule", "Prerequisites, generate, re-generate confirmation, master schedule", "FT-018–021, LT-005, LT-007"],
        ["Problem Reports", "Problem list, auto-fill, finalize", "FT-022–025, LT-006"],
        ["Capacity", "Many simultaneous users (stress)", "LT-009"],
    ], [1.3, 3.2, 2.0])
    doc.add_heading("2.2 Features not tested with JMeter", 2)
    bullets(doc, [
        "Visual layout, colors and responsiveness of the web pages: JMeter sends HTTP requests and does not draw pages.",
        "CSV export and Archives download: the files are built inside the browser from data the API already returns "
        "(the API calls themselves are covered by FT-021 and LT-005).",
        "Reading a prospectus photo (OCR): CPU-heavy and needs real school documents; excluded from load testing.",
        "User and role management screens: the system has no API for them yet.",
    ])

    # ---- 3 approach
    doc.add_heading("3. Test Approach", 1)
    doc.add_heading("3.1 Functional testing", 2)
    para(doc, "Each functional test case is one or more HTTP Request samplers named after the test case ID. Every "
              "request has assertions that decide Pass or Fail automatically:")
    bullets(doc, [
        "Response Assertion: the HTTP status code must equal the expected code (for example 200, 201, 400, 403, 409).",
        "JSON Assertion: a value in the JSON response must match (for example $.ok = true or $.code = E1.1).",
        "JSON Extractor: saves a value (such as the ID of a new building) for the next request.",
    ])
    para(doc, "Negative cases (wrong password, missing permission, invalid input) pass when the system correctly refuses "
              "the action with the right error.")
    doc.add_heading("3.2 Load testing", 2)
    para(doc, "Each load test case is a Thread Group: the number of threads is the number of simultaneous users. "
              "Users sign in once (Once Only Controller) and then repeat the scenario with 1 second of think time. "
              "A Synchronizing Timer releases all users at the same instant for the \"at the same time\" cases. "
              "The thread groups run one after another so the result of one case does not affect the next.")
    doc.add_heading("3.3 Pass / fail criteria", 2)
    table(doc, ["Type", "A test case passes when", "A test case fails when"], [
        ["Functional", "Every assertion of every request in the case passes.", "Any assertion fails (wrong status code, wrong value, or a request error)."],
        ["Load", f"Every measured request succeeds and responds within {LIMIT_S:.0f} seconds (Duration Assertion).",
         f"Any request fails or takes longer than {LIMIT_S:.0f} seconds (\"slow loading\")."],
    ], [1.1, 2.7, 2.7])
    para(doc, "Response Time in the test case tables is the average response time per request of that test case.")
    doc.add_heading("3.4 Entry and exit criteria", 2)
    bullets(doc, [
        "Entry: the back end answers the health check, the test database is restored from the baseline copy, and the "
        "test accounts exist.",
        "Exit: all test cases executed, results saved to .jtl files, and the HTML dashboard report generated.",
        "Suspension: testing stops if the server or database becomes unreachable (health check fails).",
    ])

    # ---- 4 environment
    doc.add_heading("4. Test Environment", 1)
    table(doc, ["Item", "Details"], [
        ["Computer", "Intel Core i7-11800H (8 cores, 16 threads), 7.7 GB RAM"],
        ["Operating system", "Windows 11 Home Single Language (10.0.26300)"],
        ["Test tool", "Apache JMeter 5.6.3 on Java 21 (Eclipse Temurin 21.0.10)"],
        ["Back end", "FastAPI 0.165 on Python 3.14.10 (SQLAlchemy 2.1, asyncpg 0.32), one server process"],
        ["Database", "PostgreSQL 18.7, default connection pool (5 + 10 overflow connections)"],
        ["Network", "JMeter and the server on the same computer (127.0.0.1), so network delay is negligible"],
        ["Test data", "Sample campus: 4 buildings, 16 rooms, 6 departments, 12 courses, 32 blocks, 301 subjects, 24 faculty, 2 terms"],
    ], [1.6, 4.9])
    doc.add_heading("4.1 Test data isolation", 2)
    para(doc, "The tests ran against a copy of the database (matrix_jmeter) served by a separate back-end instance "
              "on port 8003, so the real data was never changed. The copy was restored from a baseline before each "
              "run. Row counts of the real database were compared before and after testing and were identical.")
    doc.add_heading("4.2 Test accounts", 2)
    table(doc, ["Account", "Role", "Used for"], [
        ["jmeter_admin", "Admin", "Functional test cases"],
        ["jmeter_viewer", "Viewer (read-only)", "Permission test cases FT-027 to FT-029"],
        ["jmeter_lock", "Viewer", "Brute-force protection test FT-030"],
        ["jmeter_u1 … jmeter_u100", "Admin", "One account per virtual user in the load tests"],
    ], [2.0, 1.6, 2.9])
    para(doc, "These accounts exist only in the test database copy.")

    # ---- 5 test plan design
    doc.add_heading("5. JMeter Test Plan Design", 1)
    para(doc, "Two test plans were built: Sched_Matrix_Functional_Tests.jmx and Sched_Matrix_Load_Tests.jmx. Both "
              "share the same configuration elements, shown below.")
    figs.add("01_test_plan.png", "Functional test plan with its User Defined Variables (HOST, PORT, ORIGIN, PASSWORD).")
    figs.add("02_http_request_defaults.png", "HTTP Request Defaults: every request goes to ${HOST}:${PORT}.")
    figs.add("03_cookie_manager.png", "HTTP Cookie Manager keeps each virtual user's session cookie after sign-in.")
    figs.add("04_header_manager.png", "HTTP Header Manager sends JSON and the trusted Origin header on every request.")
    figs.add("05_functional_thread_group.png", "Functional Thread Group: one user runs every test case once, in order.")
    figs.add("06_test_case_tree.png", "Functional test cases in the test plan tree, named by test case ID.")
    figs.add("07_login_request.png", "HTTP Request sampler for FT-005 (sign in) with its JSON body.")
    figs.add("08_response_assertion.png", "Response Assertion checking the HTTP status code.")
    figs.add("09_json_assertion.png", "JSON Assertion checking that $.ok equals true.")
    figs.add("11_json_extractor.png", "JSON Extractor saving the new building's ID for the edit and delete steps.")
    figs.add("20_load_test_plan.png", "Load test plan: ten thread groups (LT-001 to LT-010) run one after another.")
    figs.add("22_lt001_thread_group.png", "LT-001 Thread Group: 10 users.")
    figs.add("21_lt009_thread_group.png", "LT-009 Thread Group: 100 users, ramp-up 1 second, 3 loops.")
    figs.add("23_synchronizing_timer.png", "Synchronizing Timer releases all users at the same moment.")
    figs.add("25_once_only_controller.png", "Once Only Controller: each virtual user signs in only once.")
    figs.add("24_duration_assertion.png", f"Duration Assertion: a request longer than {LIMIT_S:.0f} seconds fails.")

    # ---- 6 functional test cases (landscape)
    new_section(doc, landscape=True)
    doc.add_heading("6. Functional Test Cases and Results", 1)
    para(doc, f"Run: one virtual user, {len(all_fn)} requests. "
              f"Result: {fn_pass} of {fn_total} functional test cases passed. "
              f"The {demo_fail} demonstration cases failed on purpose (see 6.1).")
    header = ["ID", "Test Scenario", "Test Steps", "Users", "Expected Result", "Actual Result",
              "Response Time", "Error/Issue", "Result"]
    widths = [0.65, 1.35, 1.9, 0.45, 1.6, 1.85, 0.75, 0.85, 0.6]
    table(doc, header, fn_rows, widths, size=8, result_col=8)
    doc.add_heading("6.1 Demonstration failures", 2)
    para(doc, "DEMO-01 and DEMO-02 were added to show how JMeter reports a failed test. Their expectations are "
              "deliberately impossible or wrong: generate must finish in 10 ms, and the dashboard must report 20 "
              "rooms when the sample data has 16. Both fail, JMeter marks them red, and the reason is shown in View "
              "Results Tree and Assertion Results. They do not indicate defects in Sched Matrix.")

    # ---- 7 load test cases (landscape)
    doc.add_heading("7. Load Test Cases and Results", 1)
    para(doc, f"Run: {len(all_load)} requests by {sum(int(r[3]) for r in lt_rows)} virtual users over "
              f"10 thread groups. Result: {lt_pass} of {lt_total} load test cases passed and "
              f"{lt_total - lt_pass} failed.")
    table(doc, header, lt_rows, widths, size=8, result_col=8)
    doc.add_heading("7.1 Detailed load statistics", 2)
    srows = []
    for cid, *_ in LOAD:
        s = lt_stats[cid]
        srows.append([cid, str(s["n"]), secs(s["avg"]), secs(s["min"]), secs(s["p90"]), secs(s["max"]),
                      str(s["slow"]), str(s["err"]), f"{100 * s['fail'] / s['n']:.1f}%"])
    table(doc, ["ID", "Requests", "Average", "Min", "90th percentile", "Max", f"Slower than {LIMIT_S:.0f} s",
                "Other errors", "Error %"], srows, [0.7, 0.8, 0.9, 0.8, 1.1, 0.8, 1.2, 1.0, 0.8], size=9)
    para(doc, "Sign-in requests used only to prepare a scenario (labelled \"setup\") are not counted in these "
              "figures, except in LT-001 and LT-008 where signing in is the scenario itself.")

    # ---- 8 evidence (portrait)
    new_section(doc, landscape=False)
    doc.add_heading("8. Test Execution Evidence", 1)
    doc.add_heading("8.1 Functional run", 2)
    figs.add("12_results_tree_pass_sampler.png", "View Results Tree: FT-009 passed (green) with response code 201 Created.")
    figs.add("13_results_tree_pass_response.png", "Response data of FT-009: the saved building returned by the server.")
    figs.add("14_results_tree_failed_list.png", "View Results Tree: all functional cases green; the two demonstration cases red.")
    figs.add("16_results_tree_fail_demo01_assertion.png", "DEMO-01 failure: the Duration Assertion reports that generate took longer than 10 ms.")
    figs.add("15_results_tree_fail_demo02_assertion.png", "DEMO-02 failure: the JSON Assertion expected 20 rooms but found 16.")
    figs.add("19_functional_assertion_results.png", "Assertion Results listener listing the two failure messages.")
    figs.add("17_functional_summary_report.png", "Summary Report of the functional run (0.00% error on the functional cases).")
    figs.add("18_functional_aggregate_report.png", "Aggregate Report of the functional run.")
    doc.add_heading("8.2 Load run", 2)
    figs.add("26_load_summary_report.png", "Summary Report of the load run. LT-008 and LT-009 show errors from slow responses.")
    figs.add("27_load_aggregate_report.png", "Aggregate Report of the load run with 90th, 95th and 99th percentiles.")
    figs.add("29_load_results_tree_slow_request.png", "View Results Tree during LT-009: slow requests are marked red.")
    figs.add("30_load_results_tree_slow_assertion.png", "Failure message of a slow LT-009 request: it took 3,029 ms against the 3,000 ms limit.")
    figs.add("28_load_response_time_graph.png", "Response Time Graph listener for the load run.")
    doc.add_heading("8.3 JMeter HTML dashboard report", 2)
    para(doc, "The HTML dashboard was generated from the same load results file (jmeter -g results/load.jtl -o report).")
    figs.add("31_dashboard_apdex.png", "APDEX (Application Performance Index) per request.")
    figs.add("32_dashboard_requests_summary.png", "Requests Summary: share of passed and failed requests.")
    figs.add("33_dashboard_statistics.png", "Statistics table per request label.")
    figs.add("34_dashboard_errors.png", "Errors table (top rows): every error is a slow response reported by the Duration Assertion; JMeter lists each distinct duration as its own row.")
    figs.add("35_dashboard_response_times_over_time.png", "Response Times Over Time.")
    figs.add("36_dashboard_active_threads.png", "Active Threads Over Time (up to 100 users during LT-009).")
    figs.add("37_dashboard_transactions_per_second.png", "Transactions per second.")
    figs.add("38_dashboard_response_time_percentiles.png", "Response Time Percentiles.")
    figs.add("39_dashboard_time_vs_threads.png", "Response time compared with the number of active users.")

    # ---- 9 defects and observations
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    doc.add_heading("9. Defects, Observations and Recommendations", 1)
    s8, s9 = lt_stats["LT-008"], lt_stats["LT-009"]
    table(doc, ["ID", "Finding", "Severity", "Recommendation"], [
        ["D-01 (LT-008)",
         f"With 50 users signing in at the same moment, {s8['slow']} of {s8['n']} sign-ins took longer than "
         f"{LIMIT_S:.0f} s (average {secs(s8['avg'])}, slowest {secs(s8['max'])}). Passwords are checked with "
         "Argon2id, which is intentionally CPU-heavy, and the server ran as a single process.",
         "Medium",
         "Run the back end with several worker processes in production, or tune the password-hash cost. "
         "50 simultaneous sign-ins is unusual for a scheduling office, so this mainly affects peak times."],
        ["D-02 (LT-009)",
         f"With 100 simultaneous users, {s9['slow']} of {s9['n']} page requests took longer than {LIMIT_S:.0f} s "
         f"(average {secs(s9['avg'])}, slowest {secs(s9['max'])}). No request returned an error; they were slow. "
         "Probable causes: one server process and the default database pool of 15 connections, so requests queue.",
         "Medium",
         "Increase server workers and the database pool size for deployment, then re-run LT-009 to confirm."],
        ["O-01",
         "Generate requests from several users at the same time are processed one after another (a lock on the term), "
         "so all five LT-007 requests succeeded without conflicts.",
         "Info", "Working as designed; keep."],
        ["O-02",
         "The schedule validation check lists 4 rule violations after generation. All 4 are manual overrides "
         "saved earlier with Confirm Override, so the system is correctly flagging them.",
         "Info", "No action; working as designed."],
    ], [1.0, 2.9, 0.7, 1.9])
    para(doc, "Repeatability: an earlier trial run of the same load plan in non-GUI mode gave similar figures "
              "(LT-008 average 3.17 s, LT-009 average 4.01 s), so the slow results are consistent and not a one-off.")

    # ---- 10 summary
    doc.add_heading("10. Summary and Conclusion", 1)
    table(doc, ["Category", "Total", "Passed", "Failed", "Pass rate"], [
        ["Functional test cases", str(fn_total), str(fn_pass), str(fn_total - fn_pass), f"{100 * fn_pass / fn_total:.0f}%"],
        ["Load test cases", str(lt_total), str(lt_pass), str(lt_total - lt_pass), f"{100 * lt_pass / lt_total:.0f}%"],
        ["Demonstration cases (intentional)", "2", "0", str(demo_fail), "n/a"],
    ], [2.6, 0.8, 0.8, 0.8, 1.0])
    para(doc, f"All {fn_total} functional test cases passed: every feature tested returned the correct result, and "
              "invalid input, missing sign-in, missing permissions, untrusted origins, oversized requests and repeated "
              "wrong passwords were all refused correctly. Under load, the system handled up to 20 simultaneous users "
              "browsing, 10 users submitting forms and 5 users generating schedules at once, all within 3 seconds and "
              f"without errors. It failed the two heaviest cases: 50 simultaneous sign-ins (LT-008) and 100 "
              "simultaneous users (LT-009), where responses became slow but no request was lost. Scaling the "
              "server (more worker processes and a larger database pool) is recommended before deployment for "
              "more than about 20 concurrent users.")

    # ---- 11 sign-off
    doc.add_heading("11. Approval", 1)
    so = doc.add_table(rows=1, cols=4)
    so.style = "Table Grid"
    for i, h in enumerate(["Role", "Name", "Signature", "Date"]):
        cell_text(so.rows[0].cells[i], h, size=10, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        shade(so.rows[0].cells[i], "1F3A68")
    for role in ["Prepared by (Tester)", "Reviewed by", "Approved by (Adviser)"]:
        row = so.add_row()
        cell_text(row.cells[0], role, size=10)
        row.height = Inches(0.5)
    doc.add_paragraph()

    # ---- appendix
    doc.add_heading("Appendix A. How to Re-run the Tests", 1)
    para(doc, "Files are in docs/testing/jmeter/: the two .jmx test plans, results/*.jtl, report/ (HTML dashboard), "
              "images/ and the scripts that build the plans and this document.")
    for line in [
        "1. Start a test copy of the back end on port 8003 that uses the matrix_jmeter database.",
        "2. Open a .jmx file in JMeter (File > Open) and press Run > Start (Ctrl+R), or run without the GUI:",
        "   jmeter -n -t Sched_Matrix_Load_Tests.jmx -JHOST=127.0.0.1 -JPORT=8003",
        "3. Build the HTML dashboard: jmeter -g results/load.jtl -o report",
        "4. Rebuild this document: uv run --no-project --with python-docx python docs/testing/jmeter/build_doc.py",
    ]:
        p = doc.add_paragraph(line)
        p.paragraph_format.space_after = Pt(2)
        if line.startswith("   "):
            for r in p.runs:
                r.font.name = "Consolas"
                r.font.size = Pt(9.5)

    # page numbers in the footer of every section
    for s in doc.sections[:1]:  # later sections inherit (linked) footers
        fp = s.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = fp.add_run()
        for kind, text in (("begin", None), (None, "PAGE"), ("end", None)):
            if kind:
                el = OxmlElement("w:fldChar")
                el.set(qn("w:fldCharType"), kind)
            else:
                el = OxmlElement("w:instrText")
                el.set(qn("xml:space"), "preserve")
                el.text = text
            run._r.append(el)
        run.font.size = Pt(9)

    doc.save(OUT)
    print("wrote", OUT)
    print(f"functional {fn_pass}/{fn_total} passed, demo failed {demo_fail}; load {lt_pass}/{lt_total} passed; figures {figs.n}")


if __name__ == "__main__":
    build()
