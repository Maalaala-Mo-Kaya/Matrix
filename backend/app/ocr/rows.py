"""Rebuild prospectus table rows from OCR text lines (no OCR here, pure functions).

A prospectus page holds eight semester tables in two page columns. Every course row starts
with a code (GE6101); the numbers to its right on the same, possibly skewed, baseline are
lec, lab and units. Year and semester come from the nearest heading above in the same column.
Tuned on five ACLC photos (see .plans/PROSPECTUS_OCR_PLAN.md).
"""

import re
import statistics
from dataclasses import dataclass

CODE = re.compile(r"^[A-Z]{2,6}\s?-?\d{3,4}[A-Z]?$")
PREFIX = re.compile(r"^[A-Z]{2,6}$")
DIGITS = re.compile(r"^\d{3,4}$")
NUM = re.compile(r"^\(?\d{1,2}\)?$")
SCHOOL_YEAR = re.compile(r"SY\s*(\d{4})\s*-\s*(\d{4})")
YEARS = ["FIRST", "SECOND", "THIRD", "FOURTH"]
SEMESTERS = ["FIRST", "SECOND"]
LOOKALIKE = str.maketrans({"B": "8", "O": "0", "D": "0", "I": "1", "L": "1", "S": "5", "Z": "2"})
SUFFIX = {"8": "B", "0": "D", "4": "A"}


@dataclass
class Line:
    text: str
    score: float
    x0: float
    x1: float
    cx: float
    cy: float
    h: float
    w: float
    slope: float


@dataclass
class Row:
    year_level: str
    semester: str
    code: str
    title: str
    lecture_units: str
    lab_units: str


@dataclass
class Header:
    course_text: str
    effective_year: int | None


def fix_code(text: str) -> str:
    """Repair lookalike characters in a course code; other text is returned unchanged.

    After the letter prefix, letters that look like digits become digits (COMP610B -> COMP6108).
    Codes have 4 digits, so a 5-digit run means one letter was read as a digit: a leading 5 is
    the S of the prefix (ETHN56101 -> ETHNS6101), a trailing 8/0/4 is the suffix letter
    (THC61438 -> THC6143B). A one-letter prefix followed by 1 is I (A16260 -> AI6260).
    """
    t = text.strip().upper().replace(" ", "")
    m = re.match(r"^([A-Z]{1,6})(\d[0-9A-Z]{2,4})$", t)
    if not m:
        return text
    pre, rest = m[1], m[2][0] + m[2][1:].translate(LOOKALIKE)
    if len(pre) == 1:
        if not rest.startswith("1") or len(rest) != 5:
            return text
        pre, rest = pre + "I", rest[1:]
    if len(rest) == 5 and rest.isdigit():
        if rest[0] == "5":
            pre, rest = pre + "S", rest[1:]
        elif rest[-1] in SUFFIX:
            rest = rest[:4] + SUFFIX[rest[-1]]
    fixed = pre + rest
    return fixed if CODE.match(fixed) else text


def make_line(text: str, poly: list[list[float]], score: float) -> Line:
    """A text line from its detection box (4 corner points, top edge first)."""
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    (x0, y0), (x1, y1) = poly[0][:2], poly[1][:2]
    return Line(
        text=fix_code(text).strip(),
        score=score,
        x0=min(xs),
        x1=max(xs),
        cx=sum(xs) / len(xs),
        cy=sum(ys) / len(ys),
        h=max(ys) - min(ys),
        w=max(xs) - min(xs),
        slope=(y1 - y0) / (x1 - x0) if x1 != x0 else 0.0,
    )


def _keyword(text: str, words: list[str]) -> str:
    """The first of `words` in a heading (FIRST YEAR -> FIRST), or the heading as read."""
    upper = text.upper()
    return next((w for w in words if w in upper), text)


def rebuild(lines: list[Line], page_w: float) -> list[Row]:
    """One row per course code; a code with no numbers after it (a prerequisite) is skipped."""
    span = 0.45 * page_w  # each semester table is about half the page wide
    half = 0.5 * page_w

    def col(m: Line) -> int:
        return int(m.cx > half)

    lines = list(lines)
    used: set[int] = set()
    anchors: list[tuple[int, str]] = []
    for i, ln in enumerate(lines):
        t = ln.text.upper().replace(" ", "")
        if CODE.match(ln.text.upper()) or CODE.match(t):
            anchors.append((i, re.sub(r"[\s-]", "", t)))
        elif PREFIX.match(t):  # code split over two lines: "MATH" above "6200"
            below = [
                j
                for j, m in enumerate(lines)
                if DIGITS.match(m.text)
                and 0 < m.cy - ln.cy < 2.2 * ln.h
                and abs(m.cx - ln.cx) < 3 * ln.h
            ]
            if below:
                j = below[0]
                used.add(j)
                merged = Line(**{**ln.__dict__, "cy": (ln.cy + lines[j].cy) / 2, "h": ln.h * 2})
                lines[i] = merged
                anchors.append((i, t + lines[j].text))

    def heading(a: Line, words: list[str]) -> str:
        best: Line | None = None
        for m in lines:
            u = m.text.upper()
            if (
                any(w in u for w in words)
                and m.cy < a.cy
                and col(m) == col(a)
                and (best is None or m.cy > best.cy)
            ):
                best = m
        return best.text if best else ""

    placed: list[tuple[tuple[int, int, float], Row]] = []
    for i, code in anchors:
        a = lines[i]
        near = [
            m.slope
            for m in lines
            if m.w > 150 and abs(m.cy - a.cy) < 200 and 0 < m.cx - a.cx < span
        ]
        slope = statistics.median(near) if near else 0.0
        same: list[Line] = []
        for j, m in enumerate(lines):
            if j == i or j in used or col(m) != col(a) or not (a.x1 < m.cx < a.x0 + span):
                continue
            expect = a.cy + slope * (m.cx - a.cx)
            if abs(m.cy - expect) < 0.6 * max(a.h, m.h, 12):
                same.append(m)
        same.sort(key=lambda m: m.cx)
        nums = [m.text.replace(" ", "") for m in same if NUM.match(m.text.replace(" ", ""))][:3]
        if not nums:
            continue  # a prerequisite, or an LLP row with no units printed
        if len(nums) == 1:
            nums = ["", "", nums[0]]  # only the units column was read
        nums += [""] * (3 - len(nums))
        title = " ".join(
            m.text for m in same if not NUM.match(m.text.replace(" ", "")) and m.w > 60
        )[:120]
        year = _keyword(heading(a, [f"{y} YEAR" for y in YEARS]), YEARS)
        semester = _keyword(heading(a, ["SEMEST"]), SEMESTERS)  # the page edge may cut it
        order = (
            YEARS.index(year) if year in YEARS else len(YEARS),
            SEMESTERS.index(semester) if semester in SEMESTERS else len(SEMESTERS),
            a.cy,  # top to bottom inside the semester table
        )
        placed.append(
            (
                order,
                Row(
                    year_level=str(YEARS.index(year) + 1) if year in YEARS else year,
                    semester=semester,
                    code=code,
                    title=title.strip(),
                    lecture_units=nums[0],
                    lab_units=nums[1],
                ),
            )
        )
    # Detection order follows the page, not the curriculum: list rows by year, then semester.
    placed.sort(key=lambda item: item[0])
    return [row for _, row in placed]


def read_header(lines: list[Line], page_h: float) -> Header:
    """Course name (the large line under "BACHELOR OF ...") and the effective school year."""
    top = [m for m in lines if m.cy < 0.15 * page_h]
    year: int | None = None
    for m in top:
        found = SCHOOL_YEAR.search(m.text.upper().replace(" ", ""))
        if found and int(found[2]) == int(found[1]) + 1:
            year = int(found[1])
            break
    lead = next((m for m in top if "BACHELOR" in m.text.upper()), None)
    course = ""
    if lead is not None:
        below = [
            m
            for m in top
            if 0 < m.cy - lead.cy < 6 * lead.h and m.h >= lead.h and abs(m.cx - lead.cx) < lead.w
        ]
        if below:
            course = " ".join(m.text for m in sorted(below, key=lambda m: m.cy))
    return Header(course_text=course, effective_year=year)
