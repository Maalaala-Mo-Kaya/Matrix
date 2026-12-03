"""Generate the Sched Matrix ERD (.drawio) from BACKEND_PLAN.md section 2."""
import sys
from xml.sax.saxutils import escape

# area -> (fill, stroke, tables); table: (name, [(key, col, type)], [notes], planned)
# key: PK, FK, PK/FK, UQ, '' ; FK target given as "col->table" in col field via '>'
AREAS = [
    ("Auth & app state", "#f5f5f5", "#666666", [
        ("users", [("PK", "id", "uuid"), ("UQ", "username", "text (case-insens.)"), ("", "display_name", "text"),
                   ("FK", "role_id>roles", "uuid"), ("", "password_hash", "text"), ("", "theme", "text NULL"),
                   ("", "recovery_attempts", "smallint"), ("", "recovery_locked_until", "timestamptz NULL"),
                   ("", "login_failures", "smallint"), ("", "login_blocked_until", "timestamptz NULL"),
                   ("", "password_changed_at", "timestamptz"), ("", "is_active", "bool"),
                   ("", "is_hidden", "bool")], ["replaces admin_account; argon2id hash", "is_hidden: not listed in any screen"]),
        ("roles", [("PK", "id", "uuid"), ("UQ", "name", "text"), ("", "description", "text"),
                   ("", "is_system", "bool"), ("", "is_active", "bool")],
         ["seed: SuperAdmin, Admin, Scheduler, Viewer", "configuration data"]),
        ("permissions", [("PK", "id", "uuid"), ("UQ", "code", "text 'area.action'"), ("", "description", "text")],
         ["seed list, e.g. config.write, schedule.generate"]),
        ("role_permissions", [("PK/FK", "role_id>roles", "uuid"), ("PK/FK", "permission_id>permissions", "uuid")],
         ["what each role may do"]),
        ("security_questions", [("PK", "id", "uuid"), ("FK", "user_id>users", "uuid"), ("", "position", "smallint"),
                                ("", "text", "text"), ("", "answer_hash", "text")], ["1-5 rows per user; answers hashed"]),
        ("sessions", [("PK", "token_hash", "text"), ("FK", "user_id>users", "uuid"), ("", "created_at", "timestamptz"),
                      ("", "last_seen_at", "timestamptz"), ("", "expires_at", "timestamptz")], ["sha256 of cookie token"]),
        ("reset_tokens", [("PK", "token_hash", "text"), ("FK", "user_id>users", "uuid"), ("", "created_at", "timestamptz"),
                          ("", "expires_at", "timestamptz")], ["single use, 10 min"]),
        ("app_state", [("PK", "id", "smallint (=1)"), ("FK", "workspace_term_id>academic_terms?", "uuid NULL")],
         ["global term bar selection"]),
    ]),
    ("Logs (built in B8)", "#fff2cc", "#d6b656", [
        ("api_request_logs", [("PK", "id", "bigint identity"), ("UQ", "request_id", "uuid"),
                              ("", "occurred_at", "timestamptz"), ("", "method", "text"), ("", "path", "text"),
                              ("", "route", "text NULL"), ("", "status", "smallint"), ("", "duration_ms", "int"),
                              ("", "authenticated", "bool"), ("", "client_ip", "inet NULL"),
                              ("", "user_agent", "text NULL"), ("", "error_code", "text NULL")],
         ["one row per API request", "no bodies / secrets"], True),
        ("data_change_logs", [("PK", "id", "bigint identity"), ("FK", "request_id>api_request_logs?", "uuid NULL"),
                              ("", "occurred_at", "timestamptz"), ("", "action", "text CHECK"),
                              ("", "table_name", "text"), ("", "record_id", "text NULL"),
                              ("FK", "term_id>academic_terms?", "uuid NULL"), ("", "before", "jsonb NULL"),
                              ("", "after", "jsonb NULL"), ("", "summary", "text")],
         ["create/update/delete/generate/...", "append-only"], True),
    ]),
    ("Reference data", "#dae8fc", "#6c8ebf", [
        ("semester_types", [("PK", "id", "uuid"), ("UQ", "name", "text"), ("UQ", "code", "text (<=3)"),
                            ("", "sort_order", "smallint 1..99"), ("", "aliases", "text"), ("", "is_active", "bool")],
         ["seed: 1st (1), 2nd (2), Summer (S)"]),
        ("academic_terms", [("PK", "id", "uuid"), ("", "academic_year", "text 'YYYY-YYYY'"),
                            ("FK", "semester_type_id>semester_types", "uuid"), ("", "is_archived", "bool"),
                            ("", "finalized_at", "timestamptz NULL"), ("", "created_at", "timestamptz")],
         ["UQ (academic_year, semester_type_id)"]),
        ("programs", [("PK", "id", "uuid"), ("UQ", "name", "text"), ("", "min_year", "smallint"),
                      ("", "max_year", "smallint")], ["seed: SHS 11-12, College 1-4, TESDA 1-3", "CHECK min <= max"]),
        ("departments", [("PK", "id", "uuid"), ("UQ", "name", "text"), ("", "is_active", "bool")], []),
        ("buildings", [("PK", "id", "uuid"), ("UQ", "name", "text")], []),
        ("room_types", [("PK", "id", "uuid"), ("UQ", "name", "text")], []),
        ("time_shifts", [("PK", "id", "uuid"), ("UQ", "name", "text"), ("", "start_time", "time"),
                         ("", "end_time", "time")], ["CHECK end_time > start_time"]),
        ("employment_types", [("PK", "id", "uuid"), ("UQ", "name", "text"), ("", "min_units", "smallint"),
                              ("", "max_units", "smallint")], ["CHECK 0 <= min <= max"]),
        ("unit_rules", [("PK", "unit_type", "text (lecture|lab)"), ("", "hours_per_unit", "numeric(4,2)")],
         ["seed: lecture 1, lab 3"]),
    ]),
    ("Academic structure", "#d5e8d4", "#82b366", [
        ("courses", [("PK", "id", "uuid"), ("UQ", "code", "text"), ("", "name", "text"),
                     ("FK", "department_id>departments", "uuid"), ("FK", "program_id>programs", "uuid"),
                     ("", "is_active", "bool")], ["UQ (department_id, name)"]),
        ("blocks", [("PK", "id", "uuid"), ("FK", "course_id>courses", "uuid"), ("", "year_level", "smallint"),
                    ("FK", "semester_type_id>semester_types", "uuid"), ("", "letter", "text A..ZZ"),
                    ("", "name", "text"), ("", "headcount", "int NULL"), ("", "merge_eligible", "bool"),
                    ("FK", "time_shift_id>time_shifts?", "uuid NULL"), ("", "custom_start", "time NULL"),
                    ("", "custom_end", "time NULL"), ("", "is_active", "bool")],
         ["UQ (course, year, semester, letter)", "shift XOR custom times"]),
        ("subjects", [("PK", "id", "uuid"), ("UQ", "code", "text"), ("UQ", "title", "text"),
                      ("", "lecture_units", "smallint"), ("", "lab_units", "smallint"),
                      ("", "all_semesters", "bool"), ("FK", "lecture_room_type_id>room_types?", "uuid NULL"),
                      ("FK", "lab_room_type_id>room_types?", "uuid NULL"), ("", "lecture_sessions", "smallint NULL"),
                      ("", "lab_sessions", "smallint NULL"), ("FK", "department_id>departments?", "uuid NULL"),
                      ("", "is_active", "bool")], ["CHECK units 0..30, not both 0"]),
        ("subject_semesters", [("PK/FK", "subject_id>subjects", "uuid"),
                               ("PK/FK", "semester_type_id>semester_types", "uuid")], ["empty when all_semesters"]),
        ("curriculum_versions", [("PK", "id", "uuid"), ("FK", "course_id>courses", "uuid"),
                                 ("", "effective_year", "smallint")], ["UQ (course_id, effective_year)"]),
        ("curriculum", [("PK", "id", "uuid"), ("FK", "version_id>curriculum_versions", "uuid"),
                        ("FK", "subject_id>subjects", "uuid"), ("", "year_level", "smallint"),
                        ("FK", "semester_type_id>semester_types", "uuid")],
         ["UQ (version, subject, year, semester)"]),
        ("tesda_batches", [("PK", "id", "uuid"), ("FK", "term_id>academic_terms", "uuid"),
                           ("FK", "course_id>courses", "uuid"), ("", "year_level", "smallint"),
                           ("", "start_date", "date NULL"), ("", "end_date", "date NULL")],
         ["UQ (term, course, year)", "dates both set or both null"]),
    ]),
    ("Faculty & rooms", "#e1d5e7", "#9673a6", [
        ("faculties", [("PK", "id", "uuid"), ("", "name", "text"), ("FK", "department_id>departments?", "uuid NULL"),
                       ("FK", "employment_type_id>employment_types?", "uuid NULL"),
                       ("", "teaches_all_levels", "bool"), ("", "can_teach_all", "bool"), ("", "is_active", "bool")],
         ["UQ (department_id, name)"]),
        ("faculty_levels", [("PK/FK", "faculty_id>faculties", "uuid"), ("PK/FK", "program_id>programs", "uuid")],
         ["empty when teaches_all_levels"]),
        ("faculty_subjects", [("PK/FK", "faculty_id>faculties", "uuid"), ("PK/FK", "subject_id>subjects", "uuid")],
         ["qualified subjects"]),
        ("faculty_time_windows", [("PK", "id", "uuid"), ("FK", "faculty_id>faculties", "uuid"),
                                  ("", "day", "text Mon..Sat"), ("", "start_time", "time"), ("", "end_time", "time")],
         ["no overlap per day (service)"]),
        ("subject_teacher_priority", [("PK/FK", "subject_id>subjects", "uuid"),
                                      ("PK/FK", "faculty_id>faculties", "uuid"), ("", "rank", "smallint")],
         ["UQ (subject_id, rank)"]),
        ("rooms", [("PK", "id", "uuid"), ("FK", "building_id>buildings", "uuid"), ("", "name", "text"),
                   ("FK", "room_type_id>room_types", "uuid"), ("", "capacity", "int 1..2000"),
                   ("", "is_active", "bool")], ["UQ (building_id, name)"]),
        ("room_priority_rules", [("PK", "id", "uuid"), ("FK", "room_id>rooms", "uuid"),
                                 ("FK", "department_id>departments", "uuid"), ("", "day", "text"),
                                 ("", "start_time", "time"), ("", "end_time", "time")], ["no overlap per room/day"]),
    ]),
    ("Schedule", "#f8cecc", "#b85450", [
        ("schedule_entries", [("PK", "id", "uuid"), ("FK", "term_id>academic_terms", "uuid"),
                              ("FK", "subject_id>subjects", "uuid"), ("FK", "block_id>blocks", "uuid"),
                              ("FK", "room_id>rooms?", "uuid NULL"), ("FK", "faculty_id>faculties?", "uuid NULL"),
                              ("", "session_type", "text lecture|lab"), ("", "day", "text"),
                              ("", "start_time", "time"), ("", "end_time", "time"),
                              ("", "merged_group_id", "uuid NULL"), ("", "is_borrowed", "bool"),
                              ("FK", "standby_room_id>rooms?", "uuid NULL"), ("", "is_manual_override", "bool"),
                              ("FK", "batch_id>tesda_batches?", "uuid NULL (cascade)"),
                              ("", "created_at", "timestamptz")],
         ["is_borrowed = (standby_room_id set)", "no exclusion constraint (overrides)"]),
        ("schedule_exceptions", [("PK", "id", "uuid"), ("FK", "term_id>academic_terms", "uuid"),
                                 ("", "status", "text Open|Resolved"), ("", "reason", "text (6 reasons)"),
                                 ("FK", "subject_id>subjects?", "uuid NULL"), ("FK", "block_id>blocks?", "uuid NULL"),
                                 ("", "session_type", "text NULL"), ("", "detail", "text"),
                                 ("FK", "entry_id>schedule_entries?", "uuid NULL (set null)"),
                                 ("", "created_at", "timestamptz"), ("", "resolved_at", "timestamptz NULL")],
         ["Resolved <=> resolved_at set"]),
    ]),
]


# --- ADR-M07: archive instead of delete -------------------------------------------------
LINK = {"role_permissions", "subject_semesters", "faculty_levels", "faculty_subjects", "subject_teacher_priority"}
SPECIAL = {
    "sessions": [("", "revoked_at", "timestamptz NULL")],
    "reset_tokens": [("", "used_at", "timestamptz NULL"), ("", "revoked_at", "timestamptz NULL")],
    "app_state": [],
}
ARCH = [("", "archived_at", "timestamptz NULL"), ("", "archived_request_id", "uuid NULL")]
for _a, _f, _s, _tables in AREAS:
    for _i, _t in enumerate(_tables):
        name, rows, notes = _t[0], list(_t[1]), [n.replace("UQ (", "UQ live (") for n in _t[2]]
        if len(_t) > 3:  # logs: append-only
            continue
        if name in LINK:
            rows = [("PK", "id", "uuid")] + [("FK" if k == "PK/FK" else k, c, ty) for k, c, ty in rows]
            notes = ["UQ live (pair); old sets archived"] + notes
        if name == "faculty_time_windows":
            notes = notes + ["replaced sets are archived"]
        rows = [(k, c, ty.replace(" (cascade)", "").replace(" (set null)", "")) for k, c, ty in rows]
        rows += SPECIAL.get(name, ARCH)
        _tables[_i] = (name, rows, notes)

W, ROW, HEAD, GAP, MAXH, AREA_PAD = 300, 22, 28, 30, 1500, 30
cells, edges, pos = [], [], {}
x = 40
for area, fill, stroke, tables in AREAS:
    # lay tables out in sub-columns
    cols, cur, h = [[]], 0, 0
    for t in tables:
        th = HEAD + ROW * (len(t[1]) + len(t[2]))
        if h and h + th > MAXH:
            cols.append([]); h = 0
        cols[-1].append((t, th)); h += th + GAP
    area_w = len(cols) * (W + GAP) - GAP + 2 * AREA_PAD
    area_h = max(sum(th + GAP for _, th in c) for c in cols) - GAP + 2 * AREA_PAD + 30
    aid = f"area_{len(cells)}"
    cells.append(f'<mxCell id="{aid}" value="{escape(area)}" style="rounded=1;arcSize=2;whiteSpace=wrap;html=1;'
                 f'fillColor={fill};strokeColor={stroke};opacity=35;verticalAlign=top;align=left;spacingLeft=12;'
                 f'spacingTop=6;fontSize=16;fontStyle=1;" vertex="1" parent="1">'
                 f'<mxGeometry x="{x}" y="40" width="{area_w}" height="{area_h}" as="geometry"/></mxCell>')
    for ci, col in enumerate(cols):
        y = 40 + AREA_PAD + 30
        tx = x + AREA_PAD + ci * (W + GAP)
        for t, th in col:
            name, rows, notes = t[0], t[1], t[2]
            planned = len(t) > 3 and t[3]
            tid = f"t_{name}"
            pos[name] = tid
            dash = "dashed=1;" if planned else ""
            cells.append(f'<mxCell id="{tid}" value="{name}" style="swimlane;fontStyle=1;childLayout=stackLayout;'
                         f'horizontal=1;startSize={HEAD};horizontalStack=0;resizeParent=1;resizeParentMax=0;'
                         f'resizeLast=0;collapsible=1;marginBottom=0;html=1;fillColor={fill};strokeColor={stroke};'
                         f'swimlaneFillColor=#ffffff;{dash}" vertex="1" parent="1">'
                         f'<mxGeometry x="{tx}" y="{y}" width="{W}" height="{th}" as="geometry"/></mxCell>')
            ry = HEAD
            for i, (key, col_, typ) in enumerate(rows):
                colname = col_.split(">")[0]
                label = f"{key:<6}{colname} : {typ}"
                bold = "fontStyle=1;" if "PK" in key else ""
                cells.append(f'<mxCell id="{tid}_r{i}" value="{escape(label)}" style="text;strokeColor=none;'
                             f'fillColor=none;align=left;verticalAlign=middle;spacingLeft=6;overflow=hidden;'
                             f'rotatable=0;whiteSpace=nowrap;html=0;fontFamily=Courier New;fontSize=11;{bold}" '
                             f'vertex="1" parent="{tid}"><mxGeometry y="{ry}" width="{W}" height="{ROW}" '
                             f'as="geometry"/></mxCell>')
                ry += ROW
                if ">" in col_:
                    target = col_.split(">")[1]
                    optional = target.endswith("?")
                    edges.append((name, target.rstrip("?"), optional, colname))
            for j, n in enumerate(notes):
                cells.append(f'<mxCell id="{tid}_n{j}" value="{escape(n)}" style="text;strokeColor=none;'
                             f'fillColor=none;align=left;verticalAlign=middle;spacingLeft=6;overflow=hidden;'
                             f'whiteSpace=nowrap;html=0;fontSize=10;fontStyle=2;fontColor=#666666;" vertex="1" '
                             f'parent="{tid}"><mxGeometry y="{ry}" width="{W}" height="{ROW}" as="geometry"/></mxCell>')
                ry += ROW
            y += th + GAP
    x += area_w + 40

for k, (src, dst, optional, col) in enumerate(edges):
    end = "ERzeroToOne" if optional else "ERmandOne"
    cells.append(f'<mxCell id="e{k}" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;'
                 f'startArrow=ERmany;startFill=0;endArrow={end};endFill=0;strokeColor=#888888;opacity=70;" '
                 f'edge="1" parent="1" source="{pos[src]}" target="{pos[dst]}"><mxGeometry relative="1" '
                 f'as="geometry"/></mxCell>')

legend = ("Legend: PK primary key, FK foreign key, UQ unique. Crow's foot = many side; | one (required), "
          "o| zero-or-one (nullable FK). Dashed tables are designed now and built in slice B8. "
          "No row is ever deleted in production: deletes set archived_at (ADR-M07); UQ applies to live (non-archived) rows. Logs are append-only. Source: .plans/BACKEND_PLAN.md section 2.")
cells.append(f'<mxCell id="legend" value="{escape(legend)}" style="text;html=1;whiteSpace=wrap;align=left;'
             f'fontSize=12;fillColor=#ffffff;strokeColor=#999999;spacing=8;" vertex="1" parent="1">'
             f'<mxGeometry x="40" y="1700" width="1000" height="80" as="geometry"/></mxCell>')

xml = ('<mxfile host="app.diagrams.net"><diagram id="erd" name="Sched Matrix ERD">'
       '<mxGraphModel dx="1600" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" '
       'fold="1" page="0" pageScale="1" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
       + "".join(cells) + "</root></mxGraphModel></diagram></mxfile>\n")
open(sys.argv[1], "w", encoding="utf-8").write(xml)
print(f"{sum(len(a[3]) for a in AREAS)} tables, {len(edges)} relationships")
