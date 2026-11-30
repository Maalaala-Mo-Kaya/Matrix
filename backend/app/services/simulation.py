"""DEV ONLY: a large, reproducible, fictional campus in the mock `SchoolData` shape (schema v3).

Pure (no database). The CLI feeds the result through `snapshot.map_seed`, so there is no second
mapper. Reference rows (semester types, programs, unit rules) mirror migration 0002.
Modelled on a Philippine private college campus; every name is invented.
"""

import math
import random
from collections import defaultdict
from dataclasses import dataclass
from typing import Any

Seed = dict[str, Any]

SEMESTERS = [
    {"id": "st-1", "name": "1st Semester", "code": "1", "sort_order": 1, "is_active": True},
    {"id": "st-2", "name": "2nd Semester", "code": "2", "sort_order": 2, "is_active": True},
    {"id": "st-s", "name": "Summer", "code": "S", "sort_order": 3, "is_active": True},
]
PROGRAMS = [
    {"id": "p-shs", "name": "SHS", "min_year": 11, "max_year": 12},
    {"id": "p-college", "name": "College", "min_year": 1, "max_year": 4},
    {"id": "p-tesda", "name": "TESDA", "min_year": 1, "max_year": 3},
]
UNIT_RULES = [
    {"unit_type": "lecture", "hours_per_unit": 1},
    {"unit_type": "lab", "hours_per_unit": 3},
]
DEPARTMENTS = {
    "d-ccs": "College of Computer Studies",
    "d-cba": "College of Business and Accountancy",
    "d-cht": "College of Hospitality and Tourism",
    "d-ge": "General Education Department",
    "d-shs": "Senior High School",
    "d-tesda": "TESDA Programs",
}
TIME_SHIFTS = [
    {"id": "sh-am", "name": "Morning", "start_time": "07:30", "end_time": "12:00"},
    {"id": "sh-pm", "name": "Afternoon", "start_time": "13:00", "end_time": "17:30"},
    {"id": "sh-eve", "name": "Evening", "start_time": "17:30", "end_time": "21:00"},
]
SHIFT_HOURS = {"sh-am": 4.5, "sh-pm": 4.5, "sh-eve": 3.5}
ROOM_TYPES = [
    {"id": "rt-lecture", "name": "Lecture"},
    {"id": "rt-complab", "name": "Computer Lab"},
    {"id": "rt-workshop", "name": "Workshop"},
    {"id": "rt-gym", "name": "Gymnasium"},
]
EMPLOYMENT = [
    {"id": "e-full", "name": "Regular / Full-Time", "min_units": 18, "max_units": 24},
    {"id": "e-part", "name": "Part-Time", "min_units": 0, "max_units": 12},
]
DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
SEM_CODES = ("1", "2")
# Planning assumption for the capacity summary: Mon-Sat 07:30-21:00, 75 % usable.
ROOM_HOURS_PER_WEEK = 6 * 13.5 * 0.75
CURRENT_TERM = "t-2026-1"
PREVIOUS_TERM = "t-2025-2"


@dataclass(frozen=True)
class CourseDef:
    code: str
    name: str
    dept: str
    program: str
    levels: tuple[int, ...]
    weight: float  # share of all students
    year_weights: tuple[float, ...]
    lab_room: str
    lab_share: float
    topics: tuple[str, ...]


_COLLEGE_YEARS = (0.34, 0.28, 0.22, 0.16)
_TWO_YEARS = (0.55, 0.45)
# fmt: off
COURSES = (
    CourseDef("BSIT", "BS Information Technology", "d-ccs", "p-college", (1, 2, 3, 4), 22,
              _COLLEGE_YEARS, "rt-complab", 0.45,
              ("Programming", "Data Structures", "Database Systems", "Web Development",
               "Networking", "Systems Analysis and Design", "Mobile Development",
               "Information Assurance", "Operating Systems", "Human-Computer Interaction",
               "Cloud Computing", "Capstone Project")),
    CourseDef("BSCS", "BS Computer Science", "d-ccs", "p-college", (1, 2, 3, 4), 7,
              _COLLEGE_YEARS, "rt-complab", 0.4,
              ("Discrete Structures", "Algorithms", "Automata Theory", "Computer Architecture",
               "Software Engineering", "Artificial Intelligence", "Programming Languages",
               "Numerical Methods", "Visual Computing", "Parallel Computing", "Thesis")),
    CourseDef("BSIS", "BS Information Systems", "d-ccs", "p-college", (1, 2, 3, 4), 6,
              _COLLEGE_YEARS, "rt-complab", 0.3,
              ("Enterprise Systems", "Business Process Analysis", "IT Governance",
               "ERP Systems", "Data Analytics", "Information Systems Strategy",
               "IT Project Management", "Systems Integration", "E-Commerce Systems")),
    CourseDef("BSBA", "BS Business Administration", "d-cba", "p-college", (1, 2, 3, 4), 14,
              _COLLEGE_YEARS, "rt-complab", 0.0,
              ("Marketing Management", "Financial Management", "Human Resource Management",
               "Operations Management", "Business Law", "Entrepreneurship",
               "Business Statistics", "Organizational Behavior", "Strategic Management",
               "International Business", "Microeconomics", "Business Research")),
    CourseDef("BSHM", "BS Hospitality Management", "d-cht", "p-college", (1, 2, 3, 4), 10,
              _COLLEGE_YEARS, "rt-workshop", 0.5,
              ("Kitchen Essentials", "Food and Beverage Service", "Housekeeping Operations",
               "Front Office Operations", "Culinary Arts", "Bar and Beverage Management",
               "Events Management", "Hospitality Marketing", "Banquet Operations",
               "Hotel Accounting", "Food Safety and Sanitation", "Hospitality Practicum")),
    CourseDef("ACT", "Associate in Computer Technology", "d-ccs", "p-college", (1, 2), 6,
              _TWO_YEARS, "rt-complab", 0.45,
              ("Computer Fundamentals", "Programming Logic", "Web Basics", "Office Productivity",
               "Database Basics", "Computer Hardware Servicing", "Networking Basics",
               "Multimedia Design")),
    CourseDef("ICT", "SHS Information and Communications Technology", "d-shs", "p-shs", (11, 12),
              9, _TWO_YEARS, "rt-complab", 0.5,
              ("Computer Programming", "Animation", "Web Design", "Computer Systems Servicing",
               "Technical Drafting", "Multimedia Production", "Cybersecurity Basics")),
    CourseDef("ABM", "SHS Accountancy, Business and Management", "d-shs", "p-shs", (11, 12),
              9, _TWO_YEARS, "rt-complab", 0.0,
              ("Business Mathematics", "Fundamentals of Accountancy",
               "Organization and Management", "Business Ethics", "Applied Economics",
               "Principles of Marketing", "Business Finance", "Business Simulation")),
    CourseDef("HUMSS", "SHS Humanities and Social Sciences", "d-shs", "p-shs", (11, 12), 8,
              _TWO_YEARS, "rt-complab", 0.0,
              ("Creative Writing", "World Religions", "Philippine Politics",
               "Community Engagement", "Disciplines in Social Sciences", "Creative Nonfiction",
               "Trends and Issues", "Applied Social Sciences")),
    CourseDef("STEM", "SHS Science, Technology, Engineering and Mathematics", "d-shs", "p-shs",
              (11, 12), 5, _TWO_YEARS, "rt-workshop", 0.35,
              ("Pre-Calculus", "Basic Calculus", "General Biology", "General Chemistry",
               "General Physics", "Research in Daily Life", "Laboratory Techniques",
               "Engineering Concepts")),
    CourseDef("CSS", "Computer Systems Servicing NC II", "d-tesda", "p-tesda", (1,), 2.5,
              (1.0,), "rt-workshop", 0.6,
              ("Installing Computer Systems", "Configuring Networks",
               "Maintaining Computer Systems", "Diagnosing Faults", "Setting Up Servers",
               "Safety Practices")),
    CourseDef("BKP", "Bookkeeping NC III", "d-tesda", "p-tesda", (1,), 1.5, (1.0,),
              "rt-complab", 0.3,
              ("Journalizing Transactions", "Posting to Ledgers",
               "Preparing Financial Statements", "Payroll Processing", "Tax Compliance",
               "Bookkeeping Software")),
)

# General-education subjects: (title, lecture units) per (year, semester).
COLLEGE_GE: dict[tuple[int, str], list[tuple[str, int]]] = {
    (1, "1"): [("Understanding the Self", 3), ("Mathematics in the Modern World", 3),
               ("Physical Education 1", 2)],
    (1, "2"): [("Readings in Philippine History", 3), ("Purposive Communication", 3),
               ("Physical Education 2", 2)],
    (2, "1"): [("The Contemporary World", 3), ("Art Appreciation", 3),
               ("Physical Education 3", 2)],
    (2, "2"): [("Science, Technology and Society", 3), ("Ethics", 3),
               ("Physical Education 4", 2)],
    (3, "1"): [("Life and Works of Rizal", 3)],
    (3, "2"): [("Filipino sa Piling Larang", 3)],
}
SHS_CORE: dict[tuple[int, str], list[tuple[str, int]]] = {
    (11, "1"): [("Oral Communication", 3), ("General Mathematics", 3),
                ("Earth and Life Science", 3)],
    (11, "2"): [("Reading and Writing Skills", 3), ("Statistics and Probability", 3),
                ("Physical Science", 3)],
    (12, "1"): [("Media and Information Literacy", 3), ("Personal Development", 2),
                ("Physical Education and Health 1", 2)],
    (12, "2"): [("Pagbasa at Pagsusuri", 3), ("Contemporary Philippine Arts", 3),
                ("Physical Education and Health 2", 2)],
}
# fmt: on

FIRST_NAMES = (
    "Maria Jose Ana Carlo Liza Ramon Grace Mark Joy Ben Kristine Paolo Elena Victor Rhea Jun "
    "Cecilia Dennis Marites Rolando Jocelyn Alvin Teresita Noel Corazon Erwin Beatriz Rey "
    "Lourdes Gilbert Mary-Ann Arnel Divina Felix Imelda Joel Luzviminda Nestor Pilar Randy "
    "Shiela Tomas Vilma Wilfredo Aileen Bryan Camille Dino Estela Francis Glenda Harold "
    "Irene Jayson Karen Leandro Mylene Norman Olivia Patrick Queenie Rosario Sherwin Trisha"
).split()
LAST_NAMES = (
    "Santos Reyes Cruz Bautista Ocampo Garcia Mendoza Torres Tomas Andrada Castillo Flores "
    "Villanueva Ramos Aquino Navarro Lim Uy Tan Dizon Enriquez Fernandez Gonzales Hernandez "
    "Ignacio Javier Lacson Magalona Nepomuceno Ortega Pascual Quizon Rivera Salazar Tolentino "
    "Urbano Valdez Yap Zamora Abad Bacalso Cabahug Dela-Cruz Echavez Fuentes Gabuya Hontiveros "
    "Ibarra Jumao-as Kintanar Labrador Maglasang Nunez Ouano Pacana Quijano Rosales Sepulveda "
    "Tumulak Uytiepo Vergara Wenceslao Yu"
).split()


def hours_of(subject: Seed, rules: dict[str, float] | None = None) -> tuple[float, float]:
    """(lecture hours, lab hours) per week for one class of this subject."""
    per = rules or {r["unit_type"]: r["hours_per_unit"] for r in UNIT_RULES}
    return subject["lecture_units"] * per["lecture"], subject["lab_units"] * per["lab"]


def _largest_remainder(total: int, shares: list[float], minimum: int = 0) -> list[int]:
    weight = sum(shares) or 1.0
    raw = [total * s / weight for s in shares]
    out = [max(minimum, math.floor(r)) for r in raw]
    order = sorted(range(len(raw)), key=lambda i: raw[i] - math.floor(raw[i]), reverse=True)
    i = 0
    while sum(out) < total:
        out[order[i % len(order)]] += 1
        i += 1
    while sum(out) > total:
        j = max(range(len(out)), key=lambda k: out[k])
        out[j] -= 1
    return out


Plan = dict[tuple[str, int, str], list[str]]  # (course code, year, semester code) -> subject ids


class _Subjects:
    def __init__(self) -> None:
        self.rows: dict[str, Seed] = {}
        self.semesters: dict[str, set[str]] = defaultdict(set)
        self.titles: set[str] = set()
        self.shared_ids: dict[str, str] = {}

    def add(
        self, code: str, title: str, dept: str, lecture: int, lab: int, lab_room: str | None
    ) -> str:
        sid = "s-" + code.lower()
        if title.lower() in self.titles:
            title = f"{title} ({code})"
        self.titles.add(title.lower())
        self.rows[sid] = {
            "id": sid,
            "code": code,
            "title": title,
            "is_active": True,
            "lecture_units": lecture,
            "lab_units": lab,
            "all_semesters": False,
            "semester_type_ids": [],
            "lecture_room_type_id": "rt-lecture",
            "lab_room_type_id": lab_room if lab else None,
            "lecture_sessions": None,
            "lab_sessions": None,
            "department_id": dept,
        }
        return sid

    def shared(self, prefix: str, title: str, units: int, dept: str) -> str:
        """A subject shared by many courses (general education / SHS core), created once."""
        if title not in self.shared_ids:
            code = f"{prefix}{len(self.shared_ids) + 1:03d}"
            self.shared_ids[title] = self.add(code, title, dept, units, 0, None)
        return self.shared_ids[title]

    def finish(self) -> list[Seed]:
        for sid, sems in self.semesters.items():
            self.rows[sid]["semester_type_ids"] = [f"st-{s}" for s in sorted(sems)]
        return list(self.rows.values())


def _major_count(rng: random.Random, program: str, year: int) -> int:
    if program == "p-shs":
        return 3
    if program == "p-tesda":
        return rng.choice([5, 6])
    if year <= 2:
        return rng.choice([3, 4])
    return rng.choice([5, 6]) if year == 3 else rng.choice([6, 7])


def _curriculum(rng: random.Random) -> tuple[_Subjects, list[Seed], list[Seed], Plan]:
    subjects = _Subjects()
    versions: list[Seed] = []
    rows: list[Seed] = []
    plan: Plan = {}
    for c in COURSES:
        cid = f"c-{c.code.lower()}"
        version = f"cv-{c.code.lower()}-2024"
        versions.append({"id": version, "course_id": cid, "effective_year": 2024})
        counter = 0
        for year in c.levels:
            for sem in SEM_CODES:
                ids: list[str] = []
                if c.program == "p-college":
                    for title, units in COLLEGE_GE.get((year, sem), []):
                        ids.append(subjects.shared("GE", title, units, "d-ge"))
                elif c.program == "p-shs":
                    for title, units in SHS_CORE[(year, sem)]:
                        ids.append(subjects.shared("CORE", title, units, "d-shs"))
                for _ in range(_major_count(rng, c.program, year)):
                    topic = c.topics[counter % len(c.topics)]
                    level = counter // len(c.topics) + 1
                    counter += 1
                    lab = rng.random() < c.lab_share
                    code = f"{c.code}-{year}{sem}{len(ids) + 1}"
                    ids.append(
                        subjects.add(
                            code, f"{topic} {level}", c.dept, 2 if lab else 3, int(lab), c.lab_room
                        )
                    )
                _trim_labs(subjects.rows, ids)
                plan[(c.code, year, sem)] = ids
                for sid in ids:
                    subjects.semesters[sid].add(sem)
                    rows.append(
                        {
                            "id": f"cur-{len(rows) + 1}",
                            "course_id": cid,
                            "subject_id": sid,
                            "version_id": version,
                            "year_level": year,
                            "semester_type_id": f"st-{sem}",
                        }
                    )
    return subjects, versions, rows, plan


def _trim_labs(rows: dict[str, Seed], ids: list[str]) -> None:
    """Keep one block's weekly hours inside the longest shift (6 days x 4.5 h)."""
    for sid in reversed(ids):
        if sum(sum(hours_of(rows[i])) for i in ids) <= 6 * 4.5 - 1:
            return
        if rows[sid]["lab_units"]:
            rows[sid].update(lecture_units=3, lab_units=0, lab_room_type_id=None)


def _pick_shift(rng: random.Random, course: CourseDef, year: int, hours: float) -> str:
    fits = [s for s in SHIFT_HOURS if hours <= 6 * SHIFT_HOURS[s]]
    if not fits:  # too heavy for any shift: longest one, flagged by capacity()
        return "sh-am"
    if course.program == "p-college" and year >= 2 and "sh-eve" in fits:
        return rng.choices(fits, [0.45, 0.4, 0.15][: len(fits)])[0]
    day = [s for s in fits if s != "sh-eve"] or fits[:1]
    return rng.choices(day, [0.55, 0.45][: len(day)])[0]


def _blocks(rng: random.Random, students: int, plan: Plan, subjects: dict[str, Seed]) -> list[Seed]:
    per_course = _largest_remainder(students, [c.weight for c in COURSES])
    out: list[Seed] = []
    for c, total in zip(COURSES, per_course, strict=True):
        per_year = _largest_remainder(total, list(c.year_weights))
        for year, n in zip(c.levels, per_year, strict=True):
            if n <= 0:
                continue
            count = max(1, math.ceil(n / 40))
            hours = sum(sum(hours_of(subjects[s])) for s in plan[(c.code, year, "1")])
            for i in range(count):
                letter = chr(65 + i)
                out.append(
                    {
                        "id": f"b-{c.code.lower()}{year}1{letter.lower()}",
                        "course_id": f"c-{c.code.lower()}",
                        "year_level": year,
                        "semester_type_id": "st-1",
                        "letter": letter,
                        "name": f"{c.code}{year}1{letter}",
                        "headcount": min(45, max(30, round(n / count) + rng.randint(-3, 3))),
                        "merge_eligible": c.program != "p-tesda"
                        and year in (1, 11)
                        and rng.random() < 0.3,
                        "is_active": True,
                        "time_shift_id": _pick_shift(rng, c, year, hours),
                        "custom_start": None,
                        "custom_end": None,
                    }
                )
    return out


def _room(n: int, building: str, name: str, cap: int, rtype: str, active: bool = True) -> Seed:
    return {
        "id": f"r-{n}",
        "building_id": building,
        "name": name,
        "capacity": cap,
        "is_active": active,
        "room_type_id": rtype,
    }


def _rooms(rng: random.Random, total: int) -> tuple[list[Seed], list[Seed], list[Seed]]:
    buildings = [
        {"id": "bld-main", "name": "Main Building"},
        {"id": "bld-annex", "name": "Annex Building"},
        {"id": "bld-tech", "name": "Technology Building"},
        {"id": "bld-ws", "name": "TESDA Workshop"},
    ]
    special = 2 if total >= 20 else 0  # AVR + gym
    workshops = max(2, round(total * 0.07))
    labs = round(total * 0.18)
    lectures = max(1, total - special - workshops - labs)
    layout: list[tuple[str, str, str, int]] = []  # building, name prefix, room type, capacity
    for i in range(lectures):
        building, prefix = ("bld-main", "M") if i % 2 == 0 else ("bld-annex", "A")
        layout.append((building, prefix, "rt-lecture", rng.choice([40, 45, 45, 50])))
    layout += [("bld-tech", "T", "rt-complab", rng.choice([30, 35, 40])) for _ in range(labs)]
    layout += [("bld-ws", "W", "rt-workshop", 30) for _ in range(workshops)]
    seen: dict[str, int] = defaultdict(int)
    rooms: list[Seed] = []
    for building, prefix, rtype, cap in layout[: total - special]:
        seen[prefix] += 1
        n = seen[prefix] - 1
        name = f"{prefix}{n // 10 + 1}{n % 10 + 1:02d}"
        rooms.append(_room(len(rooms) + 1, building, name, cap, rtype, rng.random() > 0.05))
    if special:
        rooms.append(_room(len(rooms) + 1, "bld-main", "AVR1", 80, "rt-lecture"))
        rooms.append(_room(len(rooms) + 1, "bld-main", "GYM", 120, "rt-gym"))
    priority: list[Seed] = []
    shops = [r for r in rooms if r["room_type_id"] == "rt-workshop" and r["is_active"]][:2]
    for room in shops:
        for day in DAYS[:5]:
            priority.append(
                {
                    "id": f"rp-{len(priority) + 1}",
                    "room_id": room["id"],
                    "department_id": "d-tesda",
                    "day": day,
                    "start_time": "08:00",
                    "end_time": "17:00",
                }
            )
    return buildings, rooms, priority


def _demand(blocks: list[Seed], plan: Plan, subjects: dict[str, Seed]) -> dict[str, float]:
    """Class hours per subject per week over both semesters (teachers cover either term)."""
    demand: dict[str, float] = defaultdict(float)
    code_of = {f"c-{c.code.lower()}": c.code for c in COURSES}
    for b in blocks:
        for sem in SEM_CODES:
            for sid in plan[(code_of[b["course_id"]], b["year_level"], sem)]:
                demand[sid] += sum(hours_of(subjects[sid]))
    return demand


def _windows(rng: random.Random, emp: str) -> list[Seed]:
    if emp == "e-full":
        if rng.random() > 0.25:
            return []
        return [{"day": d, "start": "07:30", "end": "17:30"} for d in DAYS[:5]]
    days = rng.choice([("Mon", "Wed", "Fri"), ("Tue", "Thu", "Sat"), ("Mon", "Tue", "Wed")])
    start, end = rng.choice([("07:30", "12:00"), ("13:00", "17:30"), ("17:30", "21:00")])
    return [{"day": d, "start": start, "end": end} for d in days]


def _faculty(
    rng: random.Random,
    total: int,
    subjects: dict[str, Seed],
    demand: dict[str, float],
    program_of: dict[str, set[str]],
) -> tuple[list[Seed], list[Seed]]:
    depts = list(DEPARTMENTS)
    need = [sum(h for s, h in demand.items() if subjects[s]["department_id"] == d) for d in depts]
    counts = _largest_remainder(total, need, minimum=2)
    cap_of = {e["id"]: e["max_units"] for e in EMPLOYMENT}
    names: set[str] = set()
    people: list[Seed] = []
    loads: dict[str, float] = {}
    for dept, count in zip(depts, counts, strict=True):
        full = round(count * 0.7)
        for i in range(count):
            while True:
                name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
                if name not in names:
                    names.add(name)
                    break
            program = {"d-shs": "p-shs", "d-tesda": "p-tesda"}.get(dept, "p-college")
            emp = "e-full" if i < full else "e-part"
            fid = f"f-{len(people) + 1:03d}"
            loads[fid] = 0.0
            people.append(
                {
                    "id": fid,
                    "name": name,
                    "department_id": dept,
                    "employment_type_id": emp,
                    "is_active": True,
                    "levels_taught": ["all"]
                    if dept == "d-ccs" and rng.random() < 0.1
                    else [program],
                    "can_teach_all": False,
                    "subject_ids": [],
                    "time_windows": _windows(rng, emp),
                }
            )

    def eligible(person: Seed, sid: str) -> bool:
        levels = person["levels_taught"]
        return "all" in levels or bool(program_of[sid] & set(levels))

    def ratio(person: Seed) -> float:
        return loads[person["id"]] / cap_of[person["employment_type_id"]]

    for sid in sorted(demand, key=lambda s: -demand[s]):
        pool = [
            p
            for p in people
            if p["department_id"] == subjects[sid]["department_id"] and eligible(p, sid)
        ]
        if len(pool) < 3:  # borrow from other departments
            pool += [p for p in people if p not in pool and eligible(p, sid)][: 3 - len(pool)]
        want = 3 if demand[sid] > 6 else 2
        pool.sort(key=ratio)
        for person in pool[:want]:
            person["subject_ids"].append(sid)
            loads[person["id"]] += demand[sid] / want
    for person in people:  # a few extra qualifications; not counted against load
        same = [
            s
            for s in demand
            if subjects[s]["department_id"] == person["department_id"]
            and eligible(person, s)
            and s not in person["subject_ids"]
        ]
        person["subject_ids"] += rng.sample(same, min(len(same), rng.randint(0, 2)))
    priority: list[Seed] = []
    for sid in sorted(demand):
        quals = [p["id"] for p in people if sid in p["subject_ids"]]
        if len(quals) >= 2 and rng.random() < 0.25:
            for rank, fid in enumerate(rng.sample(quals, 2), start=1):
                priority.append({"subject_id": sid, "faculty_id": fid, "rank": rank})
    return people, priority


def generate(rooms: int = 60, faculty: int = 120, students: int = 3200, seed: int = 2026) -> Seed:
    rng = random.Random(seed)
    subjects, versions, curriculum, plan = _curriculum(rng)
    subject_rows = subjects.finish()
    by_id = {s["id"]: s for s in subject_rows}
    blocks = _blocks(rng, students, plan, by_id)
    buildings, room_rows, priority = _rooms(rng, rooms)
    demand = _demand(blocks, plan, by_id)
    program_of: dict[str, set[str]] = defaultdict(set)
    program_by_code = {c.code: c.program for c in COURSES}
    for (code, _year, _sem), ids in plan.items():
        for sid in ids:
            program_of[sid].add(program_by_code[code])
    people, teacher_priority = _faculty(rng, faculty, by_id, demand, program_of)
    courses = [
        {
            "id": f"c-{c.code.lower()}",
            "code": c.code,
            "name": c.name,
            "department_id": c.dept,
            "program_id": c.program,
            "is_active": True,
        }
        for c in COURSES
    ]
    batches = [
        {
            "id": f"tb-{b['course_id'][2:]}-1",
            "term_id": CURRENT_TERM,
            "course_id": b["course_id"],
            "year_level": 1,
            "start_date": "2026-08-10",
            "end_date": "2026-12-18",
        }
        for b in blocks
        if b["course_id"] in ("c-css", "c-bkp") and b["letter"] == "A"
    ]
    return {
        "schema_version": 3,
        "semester_types": SEMESTERS,
        "programs": PROGRAMS,
        "unit_rules": UNIT_RULES,
        "departments": [{"id": k, "name": v, "is_active": True} for k, v in DEPARTMENTS.items()],
        "buildings": buildings,
        "room_types": ROOM_TYPES,
        "time_shifts": TIME_SHIFTS,
        "employment_types": EMPLOYMENT,
        "academic_terms": [
            {
                "id": PREVIOUS_TERM,
                "academic_year": "2025-2026",
                "semester_type_id": "st-2",
                "is_archived": True,
                "finalized_at": "2026-06-05T08:00:00Z",
            },
            {
                "id": CURRENT_TERM,
                "academic_year": "2026-2027",
                "semester_type_id": "st-1",
                "is_archived": False,
            },
        ],
        "workspace": {"term_id": CURRENT_TERM},
        "courses": courses,
        "rooms": room_rows,
        "room_priority_rules": priority,
        "blocks": blocks,
        "subjects": subject_rows,
        "curriculum_versions": versions,
        "curriculum": curriculum,
        "faculties": people,
        "subject_teacher_priority": teacher_priority,
        "tesda_batches": batches,
        "schedule_entries": [],
        "schedule_exceptions": [],
    }


def counts(data: Seed) -> list[str]:
    keys = (
        "departments",
        "courses",
        "blocks",
        "buildings",
        "rooms",
        "subjects",
        "curriculum",
        "curriculum_versions",
        "faculties",
        "tesda_batches",
        "room_priority_rules",
    )
    lines = [f"  {k:<26}{len(data[k]):>6}" for k in keys]
    students = sum(b["headcount"] or 0 for b in data["blocks"])
    return [*lines[:3], f"  {'students (sum of blocks)':<26}{students:>6}", *lines[3:]]


def capacity(data: Seed) -> list[str]:
    """Weekly demand (current term) against room-hours and teacher-hours."""
    subjects = {s["id"]: s for s in data["subjects"]}
    rules = {r["unit_type"]: r["hours_per_unit"] for r in data["unit_rules"]}
    by_class: dict[tuple[str, int, str], list[str]] = defaultdict(list)
    for row in data["curriculum"]:
        key = (row["course_id"], row["year_level"], row["semester_type_id"])
        by_class[key].append(row["subject_id"])
    room_need: dict[str, float] = defaultdict(float)
    dept_need: dict[str, float] = defaultdict(float)
    over = 0
    for b in data["blocks"]:
        block_hours = 0.0
        for sid in by_class[(b["course_id"], b["year_level"], b["semester_type_id"])]:
            s = subjects[sid]
            lecture, lab = hours_of(s, rules)
            room_need[s["lecture_room_type_id"]] += lecture
            if lab:
                room_need[s["lab_room_type_id"]] += lab
            dept_need[s["department_id"]] += lecture + lab
            block_hours += lecture + lab
        if block_hours > 6 * SHIFT_HOURS.get(b["time_shift_id"], 99):
            over += 1
    names = {r["id"]: r["name"] for r in data["room_types"]}
    active = [r for r in data["rooms"] if r["is_active"]]
    out = [f"  class-hours/week needed (all blocks): {sum(dept_need.values()):.0f}"]
    out.append(
        f"  room-hours/week (Mon-Sat 07:30-21:00 at 75% = {ROOM_HOURS_PER_WEEK:.1f} per room):"
    )
    for rt in data["room_types"]:
        have = sum(1 for r in active if r["room_type_id"] == rt["id"]) * ROOM_HOURS_PER_WEEK
        need = room_need.get(rt["id"], 0.0)
        use = f"{need / have:.0%}" if have else "n/a"
        out.append(f"    {names[rt['id']]:<14} need {need:>6.0f}  have {have:>6.0f}  use {use}")
    cap = {e["id"]: e["max_units"] for e in data["employment_types"]}
    out.append("  teacher-hours/week (full-time 24h, part-time 12h):")
    total_have = 0.0
    for dept in data["departments"]:
        have = sum(
            cap.get(f["employment_type_id"], 0)
            for f in data["faculties"]
            if f["department_id"] == dept["id"]
        )
        need = dept_need.get(dept["id"], 0.0)
        total_have += have
        use = f"{need / have:.0%}" if have else "n/a"
        out.append(f"    {dept['name']:<38} need {need:>5.0f}  have {have:>4.0f}  use {use}")
    out.append(f"    total: need {sum(dept_need.values()):.0f}, have {total_have:.0f}")
    out.append(f"  blocks whose weekly hours exceed their shift (6 days): {over}")
    thin = [
        s["code"]
        for s in data["subjects"]
        if sum(1 for f in data["faculties"] if s["id"] in f["subject_ids"]) < 2
    ]
    out.append(f"  subjects with fewer than 2 qualified teachers: {len(thin)}")
    return out
