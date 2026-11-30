"""Independent checker of the hard constraints: a port of validateSchedule in schedule.ts.

It shares no placement code with the engine, only the time parser and the
teacher-completeness rule. Messages match the TypeScript version.
"""

from collections.abc import Callable

from app.engine.rules import fmt_num, is_complete_teacher, to_minutes
from app.engine.types import ScheduleEntryRow, SchoolData


def validate_schedule(db: SchoolData, term_id: str | None) -> list[str]:
    """Return the violations of the term's slots (an empty list means the schedule is valid)."""
    if term_id is None or not any(t["id"] == term_id for t in db["academic_terms"]):
        return []
    slots = [s for s in db["schedule_entries"] if s["term_id"] == term_id]
    violations: list[str] = []

    def clash(key: Callable[[ScheduleEntryRow], list[str | None]], what: str) -> None:
        for i in range(len(slots)):
            for j in range(i + 1, len(slots)):
                a, b = slots[i], slots[j]
                if a["day"] != b["day"] or not (
                    to_minutes(a["start_time"]) < to_minutes(b["end_time"])
                    and to_minutes(b["start_time"]) < to_minutes(a["end_time"])
                ):
                    continue
                if a["merged_group_id"] and a["merged_group_id"] == b["merged_group_id"]:
                    continue
                keys_b = key(b)
                shared = [k for k in key(a) if k is not None and k in keys_b]
                if shared:
                    violations.append(
                        f"{what} {shared[0]} is double-booked on {a['day']} {a['start_time']}"
                        f" ({a['id']}, {b['id']})."
                    )

    clash(lambda s: [s["faculty_id"]], "Teacher")
    clash(lambda s: [s["room_id"], s["standby_room_id"]], "Room")
    clash(lambda s: [s["block_id"]], "Block")

    loads: dict[str, set[str]] = {}
    for s in slots:
        subject = next((x for x in db["subjects"] if x["id"] == s["subject_id"]), None)
        room = next((r for r in db["rooms"] if r["id"] == s["room_id"]), None)
        block = next((b for b in db["blocks"] if b["id"] == s["block_id"]), None)
        if s["merged_group_id"]:
            headcount = 0
            for o in slots:
                if o["merged_group_id"] == s["merged_group_id"] and o["day"] == s["day"]:
                    ob = next((b for b in db["blocks"] if b["id"] == o["block_id"]), None)
                    headcount += (ob["headcount"] or 0) if ob else 0
        else:
            headcount = (block["headcount"] or 0) if block else 0
        if room and room["capacity"] < headcount:
            violations.append(
                f"Room {room['name']} holds {fmt_num(room['capacity'])} but {s['id']} has"
                f" {headcount} students."
            )
        if subject:
            wanted = (
                subject["lecture_room_type_id"]
                if s["session_type"] == "lecture"
                else subject["lab_room_type_id"]
            )
        else:
            wanted = None
        if room and wanted and room["room_type_id"] != wanted:
            violations.append(f"Slot {s['id']} is in a room of the wrong type.")
        if s["is_borrowed"] and not s["standby_room_id"]:
            violations.append(f"Borrowed slot {s['id']} has no standby room.")
        faculty_id = s["faculty_id"]
        if faculty_id:
            f = next((x for x in db["faculties"] if x["id"] == faculty_id), None)
            if f is None or not is_complete_teacher(f):
                violations.append(f"Slot {s['id']} has an inactive or incomplete teacher.")
            elif not f["can_teach_all"] and s["subject_id"] not in f["subject_ids"]:
                violations.append(f"{f['name']} is not qualified for slot {s['id']}.")
            group = s["merged_group_id"] if s["merged_group_id"] is not None else s["block_id"]
            loads.setdefault(faculty_id, set()).add(
                f"{s['subject_id']}|{s['session_type']}|{group}"
            )

    for faculty_id, classes in loads.items():
        f = next((x for x in db["faculties"] if x["id"] == faculty_id), None)
        emp = (
            next((e for e in db["employment_types"] if e["id"] == f["employment_type_id"]), None)
            if f
            else None
        )
        max_units = emp["max_units"] if emp else 0
        units: float = 0
        for key in classes:
            subject_id, type_ = key.split("|")[:2]
            subject = next((x for x in db["subjects"] if x["id"] == subject_id), None)
            if subject:
                units += subject["lecture_units"] if type_ == "lecture" else subject["lab_units"]
        if units > max_units:
            name = f["name"] if f else faculty_id
            violations.append(
                f"{name} has {fmt_num(units)} units, over the maximum of {fmt_num(max_units)}."
            )
    return violations
