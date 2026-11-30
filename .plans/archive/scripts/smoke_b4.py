"""Smoke checks for backend B4 (schedule), B5 (problem reports), B6 (TESDA + departure).

Run against the THROWAWAY sample database only (matrix_sample, API on 8004):
    MATRIX_PW=... python .plans/archive/scripts/smoke_b4.py <phase>     phase: schedule | problems | tesda
Never prints secrets.
"""

import getpass
import json
import os
import sys
import urllib.error
import urllib.request
from http.cookiejar import CookieJar

B = os.environ.get("MATRIX_API", "http://127.0.0.1:8004") + "/api"
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
results: list[tuple[str, bool]] = []


def call(method, path, body=None):
    headers = {"Origin": "http://localhost:5173"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(B + path, method=method, headers=headers,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        r = opener.open(req, timeout=120)
        status, text = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        status, text = e.code, e.read().decode()
    try:
        return status, (json.loads(text) if text else None)
    except ValueError:
        return status, text


def check(name, cond, detail=None):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(detail)[:600]}"))
    return bool(cond)


def login():
    pw = os.environ.get("MATRIX_PW") or getpass.getpass("Admin password: ")
    s, j = call("POST", "/auth/login", {"password": pw})
    if not check("login", s == 200, (s, j)):
        sys.exit(1)


def schedule():
    s, j = call("GET", "/schedule")
    check("view before generate", s == 200 and j["slots"] == [] and j["generatedAt"] is None, (s, j))
    s, j = call("GET", "/schedule/prerequisites")
    check("prerequisites none missing", s == 200 and j["missing"] == [], (s, j))
    s, j = call("POST", "/schedule/generate", {"confirm_overwrite": False})
    ok = check("generate", s == 200 and j.get("ok") is True, (s, j))
    if ok:
        sm = j["summary"]
        print("   summary:", sm)
        check("59 slots placed", sm["slotCount"] == 59, sm)
        check("3 open exceptions", sm["openExceptions"] == 3, sm)
    s, j = call("POST", "/schedule/generate", {"confirm_overwrite": False})
    check("re-generate without confirm -> 409 SCHEDULE_EXISTS", s == 409 and j.get("code") == "SCHEDULE_EXISTS" and j.get("slotCount") == 59, (s, j))
    s, v = call("GET", "/schedule")
    ok = check("view after generate", s == 200 and len(v["slots"]) == 59 and v["generatedAt"], (s, v))
    if ok:
        slot = v["slots"][0]
        need = {"id", "subjectCode", "blockName", "roomName", "facultyName", "day", "start", "end", "mergedWith", "isLocked", "units"}
        check("slot DTO keys", need <= set(slot), sorted(slot))
        check("exceptionsByReason", v["exceptionsByReason"] == [{"reason": "No Room Available", "count": 3}], v["exceptionsByReason"])
        merged = [x for x in v["slots"] if x["mergedWith"]]
        print(f"   merged slots: {len(merged)}")
    s, j = call("GET", "/schedule/validate")
    check("validate ok, 0 violations", s == 200 and j == {"ok": True, "violations": []}, (s, j))
    s, j = call("POST", "/schedule/generate", {"confirm_overwrite": True})
    check("re-generate with confirm", s == 200 and j["summary"]["slotCount"] == 59, (s, j))
    s, j = call("GET", "/schedule/terms")
    ok = s == 200 and any(t["slotCount"] == 59 for t in j["terms"])
    check("terms summary", ok, (s, j))
    s, j = call("POST", "/schedule/generate", "not-an-object")
    check("bad generate body -> 400", s == 400, (s, j))


def problems():
    s, j = call("GET", "/schedule/problems")
    ok = check("problems view", s == 200 and j["hasSchedule"] and len(j["items"]) == 3, (s, j))
    if not ok:
        return
    item = j["items"][0]
    print("   first item:", item["reason"], item["subjectCode"], item["blockName"], "fix:", item["fix"])
    s, opt = call("GET", f"/schedule/problems/options/exception/{item['id']}")
    ok = check("resolve options", s == 200 and {"defaults", "teachers", "rooms", "joinable"} <= set(opt), (s, opt))
    s, j = call("GET", "/schedule/problems/options/exception/00000000-0000-0000-0000-000000000000")
    check("options unknown -> 404", s == 404, (s, j))
    if ok:
        d = opt["defaults"]
        print("   defaults:", d)
        body = {"exception_id": item["id"], "mode": "place", "days": d["days"], "start": d["start"], "end": d["end"],
                "room_id": d["roomId"], "faculty_id": d["facultyId"]}
        s, j = call("POST", "/schedule/problems/assign", body)
        if s == 409 and j.get("code") == "OVERRIDE_WARNINGS":
            print("   warnings:", [w["kind"] for w in j["warnings"]])
            s, j = call("POST", "/schedule/problems/assign", body | {"confirm_override": True})
        check("assign place resolves", s == 200 and j.get("ok") is True, (s, j))
    s, j = call("GET", "/schedule/problems")
    check("one fewer open problem", s == 200 and len(j["items"]) == 2, (s, [i["reason"] for i in j.get("items", [])]))

    # move an existing slot onto another class's time -> clash warning, then confirm
    s, v = call("GET", "/schedule")
    a, b = v["slots"][0], next(x for x in v["slots"] if x["blockId"] != v["slots"][0]["blockId"] and x["facultyId"])
    body = {"entry_id": a["id"], "mode": "place", "days": [b["day"]], "start": b["start"], "end": b["end"],
            "room_id": b["roomId"], "faculty_id": b["facultyId"]}
    s, j = call("POST", "/schedule/problems/assign", body)
    check("move onto busy room/teacher -> 409 OVERRIDE_WARNINGS", s == 409 and j.get("code") == "OVERRIDE_WARNINGS", (s, j))
    if s == 409:
        print("   warning kinds:", sorted({w["kind"] for w in j["warnings"]}))
    s, j = call("POST", "/schedule/problems/assign", body | {"days": []})
    check("assign no days -> 400 days", s == 400 and j.get("field") == "days", (s, j))
    s, j = call("POST", "/schedule/problems/assign", body | {"confirm_override": True})
    check("confirmed override", s == 200 and j.get("overridden") is True, (s, j))
    s, j = call("GET", "/schedule/validate")
    check("validate now reports the override", s == 200 and j["ok"] is False and j["violations"], (s, j))
    s, v2 = call("GET", "/schedule")
    moved = [x for x in v2["slots"] if x["isLocked"]]
    check("moved slot is locked, old id gone", moved and all(x["id"] != a["id"] for x in v2["slots"]), len(moved))

    s, j = call("POST", "/schedule/problems/auto-fill")
    check("auto-fill", s == 200 and "filledSlots" in j, (s, j))
    s, j = call("POST", "/schedule/problems/finalize", {"confirm_open": False})
    check("finalize with open problems -> 409 OPEN_PROBLEMS", s == 409 and j.get("code") == "OPEN_PROBLEMS", (s, j))
    s, j = call("POST", "/schedule/problems/finalize", {"confirm_open": True})
    check("finalize confirmed", s == 200 and j.get("finalizedAt"), (s, j))
    s, v = call("GET", "/schedule")
    check("view shows finalizedAt", v.get("finalizedAt"), v.get("finalizedAt"))
    s, j = call("POST", "/schedule/generate", {"confirm_overwrite": True})
    check("re-generate keeps locked slots", s == 200 and j["summary"]["lockedKept"] >= 2, (s, j))
    s, v = call("GET", "/schedule")
    check("re-generate cleared finalizedAt", v.get("finalizedAt") is None, v.get("finalizedAt"))


def tesda():
    s, lk = call("GET", "/config/lookups")
    s, batches = call("GET", "/config/tesda-batches")
    rows = batches.get("rows", [])
    if not check("tesda batches listed", s == 200 and rows, (s, batches)):
        return
    b = rows[0]
    print("   batch:", {k: b[k] for k in ("year_level", "start_date", "end_date")})
    body = {k: b[k] for k in ("course_id", "year_level", "term_id") if k in b}
    s, j = call("PUT", f"/config/tesda-batches/{b['id']}", body | {"start_date": None, "end_date": None})
    p = (j or {}).get("placement") or []
    check("clear dates -> released", s == 200 and p and p[0]["status"] == "released", (s, j))
    s, j = call("PUT", f"/config/tesda-batches/{b['id']}", body | {"start_date": "2025-08-04", "end_date": "2025-12-12"})
    p = (j or {}).get("placement") or []
    check("set dates -> placed", s == 200 and p and p[0]["status"] == "placed", (s, j))
    if p:
        print("   placement:", p[0])
    s, j = call("GET", "/schedule/validate")
    check("validate after placement", s == 200, (s, j))
    print("   violations:", len(j.get("violations", [])))

    s, fac = call("GET", "/config/faculties")
    s, v = call("GET", "/schedule")
    busy = {}
    for x in v["slots"]:
        if x["facultyId"]:
            busy[x["facultyId"]] = busy.get(x["facultyId"], 0) + 1
    fid = max(busy, key=busy.get)
    s, j = call("POST", f"/config/faculties/{fid}/active", {"active": False})
    check("deactivate busy teacher -> 409 FACULTY_HAS_SLOTS", s == 409 and j.get("code") == "FACULTY_HAS_SLOTS", (s, j))
    s, j = call("POST", f"/config/faculties/{fid}/depart", {"option": "C"})
    check("depart bad option -> 400", s == 400, (s, j))
    s, j = call("POST", f"/config/faculties/{fid}/depart", {"option": "A"})
    check("depart option A", s == 200 and j.get("vacated") == busy[fid] and j.get("regenerate") is False, (s, j, busy[fid]))
    s, pr = call("GET", "/schedule/problems")
    fd = [i for i in pr.get("items", []) if i["reason"] == "Faculty Departure"]
    check("Faculty Departure problems logged", len(fd) == busy[fid], len(fd))
    s, j = call("POST", "/schedule/generate", {"confirm_overwrite": True})
    check("re-generate after departure", s == 200, (s, j))
    s, pr = call("GET", "/schedule/problems")
    fd2 = [i for i in pr.get("items", []) if i["reason"] == "Faculty Departure"]
    check("Faculty Departure problems survive re-generate", len(fd2) == len(fd), len(fd2))
    s, j = call("GET", "/schedule/validate")
    print("   violations after regenerate:", j.get("violations"))


login()
{"schedule": schedule, "problems": problems, "tesda": tesda}[sys.argv[1]]()
print(f"\n{sum(ok for _, ok in results)}/{len(results)} passed")
