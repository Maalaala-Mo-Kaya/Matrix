"""Smoke checks for backend B2 (configuration) + B3 (bulk uploads).

Run against a THROWAWAY database only (it creates and archives rows):
    MATRIX_PW=... python .plans/archive/scripts/smoke_b2.py [base-url]   (default http://127.0.0.1:8003)
Never prints secrets.
"""
import getpass
import json
import os
import sys
import urllib.error
import urllib.request
from http.cookiejar import CookieJar

B = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8003"
ORIGIN = "http://localhost:5173"
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
results: list[tuple[str, bool]] = []


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(B + "/api" + path, data=data, method=method)
    req.add_header("Origin", ORIGIN)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        r = opener.open(req, timeout=30)
        status, text = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        status, text = e.code, e.read().decode()
    try:
        return status, (json.loads(text) if text else None)
    except ValueError:
        return status, text


def check(name, cond, detail=None):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {detail}"))
    return bool(cond)


def create(res, body, name=None):
    s, j = call("POST", f"/config/{res}", body)
    ok = check(name or f"create {res}", s == 201 and isinstance(j, dict) and "row" in j, (s, j))
    return j["row"] if ok else None


pw = os.environ.get("MATRIX_PW") or getpass.getpass("Admin password: ")
s, j = call("POST", "/auth/login", {"password": pw})
if not check("login", s == 200, (s, j)):
    sys.exit(1)

# ---- lookups / reference ----
s, lk = call("GET", "/config/lookups")
check("lookups shape", s == 200 and {"semester_types", "programs", "unit_rules"} <= set(lk), (s, lk))
sem = {t["code"]: t["id"] for t in lk["semester_types"]}
prog = {p["name"]: p["id"] for p in lk["programs"]}

s, j = call("GET", "/config/unit-rules")
check("unit rules are JSON numbers", s == 200 and all(isinstance(r["hours_per_unit"], (int, float)) for r in j["rows"]), j)
s, j = call("PUT", "/config/unit-rules", {"lecture": 1, "lab": 11})
check("unit rules out of range -> 400 lab", s == 400 and j.get("field") == "lab", (s, j))

st = create("semester-types", {"name": "Smoke Term", "code": "x", "sort_order": 9, "aliases": ""})
s, j = call("POST", "/config/semester-types", {"name": " smoke  TERM ", "code": "Y", "sort_order": 8, "aliases": ""})
check("duplicate name (norm) -> 400 name", s == 400 and j.get("field") == "name", (s, j))
if st:
    check("code stored uppercase", st["code"] == "X", st)
    s, j = call("DELETE", f"/config/semester-types/{st['id']}")
    check("delete unused semester type -> 204", s == 204, (s, j))
    s, j = call("GET", "/config/semester-types")
    check("archived row hidden from list", all(r["id"] != st["id"] for r in j["rows"]), j)
    create("semester-types", {"name": "Smoke Term", "code": "X", "sort_order": 9, "aliases": ""},
           "re-create archived name (live-only unique)")

term = create("terms", {"academic_year": "2025-2026", "semester_type_id": sem["1"]})
s, j = call("POST", "/config/terms", {"academic_year": "2025-2027", "semester_type_id": sem["1"]})
check("non-consecutive year -> 400 academic_year", s == 400 and j.get("field") == "academic_year", (s, j))
s, j = call("POST", "/config/terms", {"academic_year": "2025-2026", "semester_type_id": sem["1"]})
check("duplicate term -> 400", s == 400, (s, j))

bld = create("buildings", {"name": "Main Building"})
s, j = call("POST", "/config/room-types", {"name": "Lecture Room"})
rt_lec = j["row"]["id"] if check("create room type", s == 201, (s, j)) else None
s, j = call("POST", "/config/room-types", {"name": "Computer Lab"})
rt_lab = j["row"]["id"] if s == 201 else None
dept = create("departments", {"name": "Computing"})
shift = create("time-shifts", {"name": "Morning", "start_time": "07:00", "end_time": "12:00"})
s, j = call("POST", "/config/time-shifts", {"name": "Bad", "start_time": "12:00", "end_time": "07:00"})
check("end before start -> 400 end_time", s == 400 and j.get("field") == "end_time", (s, j))
emp = create("employment-types", {"name": "Full-time", "min_units": 0, "max_units": 24})
s, j = call("POST", "/config/employment-types", {"name": "Bad", "min_units": 10, "max_units": 5})
check("max < min -> 400", s == 400, (s, j))

# ---- academic ----
course = create("courses", {"code": "BSCS", "name": "Computer Science", "department_id": dept["id"], "program_id": prog["College"]})
tcourse = create("courses", {"code": "CSS", "name": "Computer Systems Servicing", "department_id": dept["id"], "program_id": prog["TESDA"]}, "create TESDA course")
s, j = call("POST", "/config/blocks/bulk", {"course_id": course["id"], "year_level": 1, "semester_type_id": sem["1"], "count": 3})
blocks = j.get("rows", []) if isinstance(j, dict) else []
check("bulk blocks x3", s == 201 and len(blocks) == 3, (s, j))
s, j = call("POST", "/config/blocks/bulk", {"course_id": course["id"], "year_level": 7, "semester_type_id": sem["1"], "count": 1})
check("year outside program range -> 400", s == 400, (s, j))

subj = create("subjects", {"code": "CS 101", "title": "Intro to Computing", "lecture_units": 2, "lab_units": 1,
                           "all_semesters": True, "semester_type_ids": [], "department_id": dept["id"],
                           "lecture_room_type_id": rt_lec, "lab_room_type_id": rt_lab,
                           "lecture_sessions": None, "lab_sessions": None})
subj2 = create("subjects", {"code": "CS102", "title": "Programming 1", "lecture_units": 3, "lab_units": 0,
                            "all_semesters": False, "semester_type_ids": [sem["1"]], "department_id": dept["id"],
                            "lecture_room_type_id": rt_lec, "lab_room_type_id": None,
                            "lecture_sessions": None, "lab_sessions": None}, "create subject (1st sem only)")
s, j = call("POST", "/config/subjects", {"code": "cs101", "title": "Other", "lecture_units": 1, "lab_units": 0,
                                         "all_semesters": True, "semester_type_ids": []})
check("duplicate subject code (spaces/case ignored) -> 400 code", s == 400 and j.get("field") == "code", (s, j))
s, j = call("POST", "/config/subjects", {"code": "ZZ1", "title": "Zero", "lecture_units": 0, "lab_units": 0,
                                         "all_semesters": True, "semester_type_ids": []})
check("both units 0 -> 400", s == 400, (s, j))

# ---- faculty / rooms ----
fac = create("faculties", {"name": "Ana Cruz", "department_id": dept["id"], "employment_type_id": emp["id"],
                           "levels_taught": ["all"], "can_teach_all": False, "subject_ids": [subj["id"]] if subj else [],
                           "time_windows": [{"day": "Mon", "start": "08:00", "end": "12:00"}]})
if fac and subj and subj2:
    check("faculty levels_taught ['all']", fac.get("levels_taught") == ["all"], fac)
    body = {k: fac[k] for k in ("name", "department_id", "employment_type_id", "can_teach_all")}
    body |= {"levels_taught": [prog["College"]], "subject_ids": [subj2["id"]],
             "time_windows": [{"day": "Tue", "start": "13:00", "end": "17:00"}]}
    s, j = call("PUT", f"/config/faculties/{fac['id']}", body)
    ok = s == 200 and j["row"]["subject_ids"] == [subj2["id"]] and j["row"]["levels_taught"] == [prog["College"]]
    check("faculty update replaces link sets", ok, (s, j))
    s, j = call("POST", "/config/faculties", {**body, "name": "Ben Reyes",
                "time_windows": [{"day": "Mon", "start": "08:00", "end": "10:00"}, {"day": "Mon", "start": "09:00", "end": "11:00"}]})
    check("overlapping windows -> 400", s == 400, (s, j))

room = create("rooms", {"building_id": bld["id"], "name": "Room 101", "room_type_id": rt_lec, "capacity": 40})
s, j = call("POST", "/config/rooms", {"building_id": bld["id"], "name": "room  101", "room_type_id": rt_lec, "capacity": 40})
check("duplicate room in building -> 400", s == 400, (s, j))
if room:
    s, j = call("POST", "/config/room-priority-rules/bulk", {"room_id": room["id"], "department_id": dept["id"],
                "days": ["Mon", "Wed"], "start_time": "08:00", "end_time": "12:00"})
    check("priority rules bulk x2", s == 201 and len(j.get("rows", [])) == 2, (s, j))
    s, j = call("POST", "/config/room-priority-rules/bulk", {"room_id": room["id"], "department_id": dept["id"],
                "days": ["Mon"], "start_time": "10:00", "end_time": "13:00"})
    check("overlapping priority rule -> 400", s == 400, (s, j))

if subj and fac:
    s, j = call("PUT", f"/config/subjects/{subj['id']}/priority", {"faculty_ids": [fac["id"]]})
    check("set teacher priority", s == 200 and j["rows"][0]["rank"] == 1, (s, j))

# ---- usage / delete / deactivate ----
s, j = call("GET", f"/config/departments/{dept['id']}/usage")
check("department usage counts", s == 200 and sum(j["usage"].values()) > 0, (s, j))
s, j = call("DELETE", f"/config/departments/{dept['id']}")
check("delete used department -> 409", s == 409 and "Cannot delete" in j.get("message", ""), (s, j))
s, j = call("DELETE", f"/config/courses/{course['id']}")
check("courses are never deleted -> 409", s == 409, (s, j))
if fac:
    s, j = call("POST", f"/config/faculties/{fac['id']}/active", {"active": False})
    check("deactivate teacher", s == 200 and j["row"]["is_active"] is False, (s, j))

batch = create("tesda-batches", {"course_id": tcourse["id"], "year_level": 1, "start_date": None, "end_date": None}) if tcourse else None
s, j = call("POST", "/config/tesda-batches", {"course_id": course["id"], "year_level": 1})
check("non-TESDA course batch -> 400", s == 400, (s, j))
if batch:
    s, j = call("DELETE", f"/config/tesda-batches/{batch['id']}")
    check("delete (archive) TESDA batch", s == 204, (s, j))

s, j = call("GET", f"/config/courses/{course['id']}/curriculum")
check("course curriculum view", s == 200 and "versions" in j and "rows" in j, (s, j))

# ---- bulk curriculum ----
rows = [
    {"row_id": "r1", "values": {"year_level": "1", "semester": "1st Semester", "code": "CS102", "title": "Programming 1",
                                "lecture_units": "3", "lab_units": "0"}, "reviewed": True, "use_existing": True},
    {"row_id": "r2", "values": {"year_level": "1", "semester": "1st Semester", "code": "MATH1", "title": "College Algebra",
                                "lecture_units": "3", "lab_units": "0"}, "reviewed": False, "use_existing": False},
    {"row_id": "r3", "values": {"year_level": "1", "semester": "Fall", "code": "BAD", "title": "Bad Row",
                                "lecture_units": "x", "lab_units": "0"}, "reviewed": False, "use_existing": False},
]
cur = {"course_id": course["id"], "effective_year": 2024, "rows": rows}
s, j = call("POST", "/config/bulk/curriculum/check", cur)
ok = s == 200 and len(j["rows"]) == 3
check("curriculum check", ok, (s, j))
if ok:
    flags3 = [f["badge"] for f in j["rows"][2]["flags"]]
    check("bad row flagged Incorrect Data", "Incorrect Data" in flags3 and j["can_save"] is False, flags3)
s, j = call("POST", "/config/bulk/curriculum/import", cur)
check("import with a blocked row -> 409", s == 409, (s, j))
cur["rows"] = rows[:2]
s, j = call("POST", "/config/bulk/curriculum/import", cur)
check("curriculum import", s == 200 and j.get("summary", {}).get("curriculum_rows") == 2, (s, j))
s, j = call("POST", "/config/bulk/curriculum/check", cur)
badges = [f["badge"] for r in j.get("rows", []) for f in r["flags"]]
check("re-check flags Curriculum Row Exists", s == 200 and badges.count("Curriculum Row Exists") == 2, badges)
s, j = call("POST", "/config/bulk/curriculum/import", cur)
check("blind re-import cannot save twice", s == 409 or (s == 200 and j["summary"]["curriculum_rows"] == 0), (s, j))

# ---- bulk faculty ----
frows = [{"row_id": "f1", "values": {"name": "Carla Diaz", "department": "Computing", "employment_type": "Full-time",
                                     "levels": "College", "subjects": "CS102", "windows": "Mon 08:00-12:00; Wed 13:00-17:00"},
          "reviewed": False}]
s, j = call("POST", "/config/bulk/faculty/check", {"rows": frows})
check("faculty check ready", s == 200 and j.get("can_save") is True, (s, j))
s, j = call("POST", "/config/bulk/faculty/import", {"rows": frows})
check("faculty import", s == 200 and j.get("summary", {}).get("teachers") == 1, (s, j))
s, j = call("POST", "/config/bulk/faculty/check", {"rows": frows})
badges = [f["badge"] for r in j.get("rows", []) for f in r["flags"]]
check("re-check flags Duplicate Teacher", "Duplicate Teacher" in badges, badges)

s, j = call("GET", "/dashboard/summary")
check("dashboard after setup", s == 200, (s, j))
if s == 200:
    print("   counts:", j["counts"])
print(f"\n{sum(ok for _, ok in results)}/{len(results)} passed")
