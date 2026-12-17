"""Capacity check before Generate (flowchart 18, D3.3a).

Answers, without placing anything: can the teachers cover the classes, and do the blocks' hours
hold their classes? A shortage here is the usual reason classes end up in Problem Reports, so the
administrator sees it first. Pure, like the engine; it reads the same class list the engine builds.
"""

from collections import deque
from typing import Literal, TypedDict

from app.engine.engine import WorkItem, block_window, build_work_items, sort_work_items
from app.engine.rules import is_complete_teacher, teacher_loads, to_minutes, to_time
from app.engine.types import DAYS, ScheduleEntryRow, SchoolData, TermRow

# A block whose classes fill this share of its week is flagged: whole sessions rarely pack tighter.
FULL_SHARE = 0.95
EPS = 1e-9

BlockLevel = Literal["over", "full"]


class DepartmentShortage(TypedDict):
    department: str
    units: float


class SubjectWithoutTeacher(TypedDict):
    code: str
    title: str
    classes: int
    units: float


class BlockHours(TypedDict):
    block: str
    class_hours: float
    window_hours: float
    window: str
    level: BlockLevel


class CapacityReport(TypedDict):
    demand_units: float
    capacity_units: float
    coverable_units: float
    short_units: float
    departments: list[DepartmentShortage]
    no_teacher: list[SubjectWithoutTeacher]
    blocks: list[BlockHours]


def _max_flow(supply: list[float], links: list[list[int]], spare: list[float]) -> list[float]:
    """Units of each class (supply) that teachers (spare units each) can take; links[i] = teachers.

    Augmenting paths on source -> class -> teacher -> sink. Returns the flow per class.
    """
    n, m = len(supply), len(spare)
    source, sink = 0, n + m + 1
    cap: dict[tuple[int, int], float] = {}
    adj: list[list[int]] = [[] for _ in range(n + m + 2)]

    def add(u: int, v: int, c: float) -> None:
        cap[(u, v)] = cap.get((u, v), 0.0) + c
        cap.setdefault((v, u), 0.0)
        adj[u].append(v)
        adj[v].append(u)

    for i, units in enumerate(supply):
        for t in links[i]:
            add(1 + i, 1 + n + t, units)
    for t, units in enumerate(spare):
        add(1 + n + t, sink, units)

    for i, units in enumerate(supply):
        # One class at a time, in the given order: augmenting never takes units back from a
        # class that joined earlier, so a shortage falls on the last classes.
        add(source, 1 + i, units)
        _augment(cap, adj, source, sink)

    return [cap[(1 + i, source)] for i in range(n)]


def _augment(
    cap: dict[tuple[int, int], float], adj: list[list[int]], source: int, sink: int
) -> None:
    while True:
        parent: dict[int, int] = {source: source}
        queue = deque([source])
        while queue and sink not in parent:
            u = queue.popleft()
            for v in adj[u]:
                if v not in parent and cap[(u, v)] > EPS:
                    parent[v] = u
                    queue.append(v)
        if sink not in parent:
            break
        path: list[tuple[int, int]] = []
        v = sink
        while v != source:
            path.append((parent[v], v))
            v = parent[v]
        push = min(cap[e] for e in path)
        for u, v in path:
            cap[(u, v)] -= push
            cap[(v, u)] += push


def _block_hours(
    db: SchoolData, items: list[WorkItem], existing: list[ScheduleEntryRow]
) -> list[BlockHours]:
    # Locked slots already hold their time in the week; the classes still to place come on top.
    minutes: dict[str, float] = {}
    for s in existing:
        minutes[s["block_id"]] = minutes.get(s["block_id"], 0.0) + (
            to_minutes(s["end_time"]) - to_minutes(s["start_time"])
        )
    for item in items:
        for b in item.blocks:
            minutes[b["id"]] = minutes.get(b["id"], 0.0) + item.length * item.sessions
    out: list[BlockHours] = []
    for b in db["blocks"]:
        if b["id"] not in minutes:
            continue
        start, end = block_window(db, b)
        week = (end - start) * len(DAYS)
        if week <= 0:
            continue
        share = minutes[b["id"]] / week
        if share < FULL_SHARE:
            continue
        out.append(
            {
                "block": b["name"],
                "class_hours": round(minutes[b["id"]] / 60, 1),
                "window_hours": round(week / 60, 1),
                "window": f"{to_time(start)} to {to_time(end)}",
                "level": "over" if share > 1 + EPS else "full",
            }
        )
    out.sort(key=lambda r: (r["level"] != "over", -(r["class_hours"] / r["window_hours"])))
    return out


def capacity_report(db: SchoolData, term: TermRow) -> CapacityReport:
    """Teacher units and block hours against the classes of the term.

    Pass the data the way Generate does: only the locked slots in `schedule_entries`, so the
    units they already use are taken off and the classes they cover are left out.
    """
    existing = [s for s in db["schedule_entries"] if s["term_id"] == term["id"]]
    items = build_work_items(db, term, existing)
    # The engine's own order, so a shortage falls on the classes the engine would fail.
    sort_work_items(db, items)
    employment = {e["id"]: e["max_units"] for e in db["employment_types"]}
    load = teacher_loads(db, term["id"])
    teachers = [f for f in db["faculties"] if is_complete_teacher(f)]
    index = {f["id"]: i for i, f in enumerate(teachers)}
    spare = [
        max(0.0, employment.get(f["employment_type_id"] or "", 0.0) - load.get(f["id"], 0.0))
        for f in teachers
    ]
    flow = _max_flow(
        [i.units for i in items], [[index[f["id"]] for f in i.eligible] for i in items], spare
    )

    names = {d["id"]: d["name"] for d in db.get("departments", [])}
    short_by_dept: dict[str, float] = {}
    by_subject: dict[str, SubjectWithoutTeacher] = {}
    for item, covered in zip(items, flow, strict=True):
        short = item.units - covered
        if short > EPS:
            dept = names.get(item.department_id or "", "No department")
            short_by_dept[dept] = short_by_dept.get(dept, 0.0) + short
        if not item.eligible:
            row = by_subject.setdefault(
                item.subject["id"],
                {
                    "code": item.subject["code"],
                    "title": item.subject["title"],
                    "classes": 0,
                    "units": 0.0,
                },
            )
            row["classes"] += 1
            row["units"] += item.units

    demand = sum(i.units for i in items)
    coverable = sum(flow)
    return {
        "demand_units": round(demand, 2),
        "capacity_units": round(sum(spare), 2),
        "coverable_units": round(coverable, 2),
        "short_units": round(max(0.0, demand - coverable), 2),
        "departments": [
            {"department": d, "units": round(u, 2)}
            for d, u in sorted(short_by_dept.items(), key=lambda kv: -kv[1])
        ],
        "no_teacher": sorted(by_subject.values(), key=lambda r: r["code"]),
        "blocks": _block_hours(db, items, existing),
    }
