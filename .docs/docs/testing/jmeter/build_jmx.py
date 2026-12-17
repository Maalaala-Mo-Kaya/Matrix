"""Builds the two JMeter 5.6 test plans for Sched Matrix.

    uv run --no-project python docs/testing/jmeter/build_jmx.py

Writes Sched_Matrix_Functional_Tests.jmx and Sched_Matrix_Load_Tests.jmx next to this file.
The plans target the test backend (default 127.0.0.1:8003, override with -JHOST / -JPORT) and the
test accounts that exist only in the matrix_jmeter test database.
"""

from __future__ import annotations

import json
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent


def esc(value: str) -> str:
    return escape(value, {'"': "&quot;"})


# ---------------------------------------------------------------- elements
# Each element is (xml_of_the_element, [children]); render() writes it with its hashTree.


def render(nodes: list[tuple[str, list]], depth: int = 2) -> str:
    out = []
    pad = "  " * depth
    for xml, children in nodes:
        out.append(pad + xml)
        if children:
            out.append(pad + "<hashTree>")
            out.append(render(children, depth + 1))
            out.append(pad + "</hashTree>")
        else:
            out.append(pad + "<hashTree/>")
    return "\n".join(out)


def http(name: str, method: str, path: str, body: dict | str | None = None,
         children: list | None = None, timeout_ms: int | None = None):
    args = ""
    if body is not None:
        raw = body if isinstance(body, str) else json.dumps(body)
        args = (
            '<boolProp name="HTTPSampler.postBodyRaw">true</boolProp>'
            '<elementProp name="HTTPsampler.Arguments" elementType="Arguments"><collectionProp name="Arguments.arguments">'
            '<elementProp name="" elementType="HTTPArgument"><boolProp name="HTTPArgument.always_encode">false</boolProp>'
            f'<stringProp name="Argument.value">{esc(raw)}</stringProp><stringProp name="Argument.metadata">=</stringProp>'
            "</elementProp></collectionProp></elementProp>"
        )
    else:
        args = (
            '<elementProp name="HTTPsampler.Arguments" elementType="Arguments" guiclass="HTTPArgumentsPanel" '
            'testclass="Arguments" testname="User Defined Variables"><collectionProp name="Arguments.arguments"/></elementProp>'
        )
    timeout = f'<stringProp name="HTTPSampler.response_timeout">{timeout_ms}</stringProp>' if timeout_ms else ""
    xml = (
        f'<HTTPSamplerProxy guiclass="HttpTestSampleGui" testclass="HTTPSamplerProxy" testname="{esc(name)}">'
        f'<stringProp name="HTTPSampler.path">{esc(path)}</stringProp>'
        f'<stringProp name="HTTPSampler.method">{method}</stringProp>'
        '<boolProp name="HTTPSampler.follow_redirects">true</boolProp>'
        '<boolProp name="HTTPSampler.use_keepalive">true</boolProp>'
        f"{timeout}{args}</HTTPSamplerProxy>"
    )
    return (xml, children or [])


def status(code: int):
    return (
        f'<ResponseAssertion guiclass="AssertionGui" testclass="ResponseAssertion" testname="Expect HTTP {code}">'
        f'<collectionProp name="Asserion.test_strings"><stringProp name="0">{code}</stringProp></collectionProp>'
        '<stringProp name="Assertion.custom_message"></stringProp>'
        '<stringProp name="Assertion.test_field">Assertion.response_code</stringProp>'
        '<boolProp name="Assertion.assume_success">true</boolProp>'
        '<intProp name="Assertion.test_type">8</intProp></ResponseAssertion>',
        [],
    )


def contains(text: str, label: str | None = None):
    return (
        f'<ResponseAssertion guiclass="AssertionGui" testclass="ResponseAssertion" testname="{esc(label or "Body contains " + text)}">'
        f'<collectionProp name="Asserion.test_strings"><stringProp name="0">{esc(text)}</stringProp></collectionProp>'
        '<stringProp name="Assertion.custom_message"></stringProp>'
        '<stringProp name="Assertion.test_field">Assertion.response_data</stringProp>'
        '<boolProp name="Assertion.assume_success">false</boolProp>'
        '<intProp name="Assertion.test_type">16</intProp></ResponseAssertion>',
        [],
    )


def jsonpath(path: str, expected: str | None = None, regex: bool = False, label: str | None = None):
    name = label or (f"JSON {path} = {expected}" if expected is not None else f"JSON {path} exists")
    return (
        f'<JSONPathAssertion guiclass="JSONPathAssertionGui" testclass="JSONPathAssertion" testname="{esc(name)}">'
        f'<stringProp name="JSON_PATH">{esc(path)}</stringProp>'
        f'<stringProp name="EXPECTED_VALUE">{esc(expected or "")}</stringProp>'
        f'<boolProp name="JSONVALIDATION">{"true" if expected is not None else "false"}</boolProp>'
        '<boolProp name="EXPECT_NULL">false</boolProp><boolProp name="INVERT">false</boolProp>'
        f'<boolProp name="ISREGEX">{"true" if regex else "false"}</boolProp></JSONPathAssertion>',
        [],
    )


def extract(var: str, path: str):
    return (
        f'<JSONPostProcessor guiclass="JSONPostProcessorGui" testclass="JSONPostProcessor" testname="Extract {var}">'
        f'<stringProp name="JSONPostProcessor.referenceNames">{var}</stringProp>'
        f'<stringProp name="JSONPostProcessor.jsonPathExprs">{esc(path)}</stringProp>'
        '<stringProp name="JSONPostProcessor.match_numbers">1</stringProp>'
        '<stringProp name="JSONPostProcessor.defaultValues">NOT_FOUND</stringProp></JSONPostProcessor>',
        [],
    )


def duration(ms: int):
    return (
        f'<DurationAssertion guiclass="DurationAssertionGui" testclass="DurationAssertion" testname="Response within {ms} ms">'
        f'<stringProp name="DurationAssertion.duration">{ms}</stringProp></DurationAssertion>',
        [],
    )


def headers(pairs: dict[str, str], name: str = "HTTP Header Manager"):
    items = "".join(
        f'<elementProp name="{esc(k)}" elementType="Header"><stringProp name="Header.name">{esc(k)}</stringProp>'
        f'<stringProp name="Header.value">{esc(v)}</stringProp></elementProp>'
        for k, v in pairs.items()
    )
    return (
        f'<HeaderManager guiclass="HeaderPanel" testclass="HeaderManager" testname="{esc(name)}">'
        f'<collectionProp name="HeaderManager.headers">{items}</collectionProp></HeaderManager>',
        [],
    )


def thread_group(name: str, users: int, ramp: int, loops: int, children: list, comment: str = ""):
    return (
        f'<ThreadGroup guiclass="ThreadGroupGui" testclass="ThreadGroup" testname="{esc(name)}">'
        f'<stringProp name="TestPlan.comments">{esc(comment)}</stringProp>'
        '<stringProp name="ThreadGroup.on_sample_error">continue</stringProp>'
        '<elementProp name="ThreadGroup.main_controller" elementType="LoopController" guiclass="LoopControlPanel" '
        f'testclass="LoopController" testname="Loop Controller"><stringProp name="LoopController.loops">{loops}</stringProp>'
        '<boolProp name="LoopController.continue_forever">false</boolProp></elementProp>'
        f'<stringProp name="ThreadGroup.num_threads">{users}</stringProp>'
        f'<stringProp name="ThreadGroup.ramp_time">{ramp}</stringProp>'
        '<boolProp name="ThreadGroup.scheduler">false</boolProp><stringProp name="ThreadGroup.duration"></stringProp>'
        '<stringProp name="ThreadGroup.delay"></stringProp>'
        '<boolProp name="ThreadGroup.same_user_on_next_iteration">true</boolProp></ThreadGroup>',
        children,
    )


def once_only(children: list, name: str = "Log in once per user"):
    return (f'<OnceOnlyController guiclass="OnceOnlyControllerGui" testclass="OnceOnlyController" testname="{esc(name)}"/>', children)


def loop(count: int, children: list, name: str):
    return (
        f'<LoopController guiclass="LoopControlPanel" testclass="LoopController" testname="{esc(name)}">'
        f'<stringProp name="LoopController.loops">{count}</stringProp><boolProp name="LoopController.continue_forever">true</boolProp>'
        "</LoopController>",
        children,
    )


def sync_timer(group_size: int):
    return (
        f'<SyncTimer guiclass="TestBeanGUI" testclass="SyncTimer" testname="Release all {group_size} users at once">'
        f'<intProp name="groupSize">{group_size}</intProp><longProp name="timeoutInMs">30000</longProp></SyncTimer>',
        [],
    )


def think(ms: int):
    return (
        f'<ConstantTimer guiclass="ConstantTimerGui" testclass="ConstantTimer" testname="Think time {ms} ms">'
        f'<stringProp name="ConstantTimer.delay">{ms}</stringProp></ConstantTimer>',
        [],
    )


SAVE_CONFIG = (
    "<objProp><name>saveConfig</name><value class=\"SampleSaveConfiguration\">"
    "<time>true</time><latency>true</latency><timestamp>true</timestamp><success>true</success><label>true</label>"
    "<code>true</code><message>true</message><threadName>true</threadName><dataType>true</dataType>"
    "<encoding>false</encoding><assertions>true</assertions><subresults>true</subresults><responseData>false</responseData>"
    "<samplerData>false</samplerData><xml>false</xml><fieldNames>true</fieldNames><responseHeaders>false</responseHeaders>"
    "<requestHeaders>false</requestHeaders><responseDataOnError>false</responseDataOnError>"
    "<saveAssertionResultsFailureMessage>true</saveAssertionResultsFailureMessage><assertionsResultsToSave>0</assertionsResultsToSave>"
    "<bytes>true</bytes><sentBytes>true</sentBytes><url>true</url><threadCounts>true</threadCounts><idleTime>true</idleTime>"
    "<connectTime>true</connectTime></value></objProp>"
)


def listener(gui: str, name: str, filename: str = "", errors_only: bool = False):
    return (
        f'<ResultCollector guiclass="{gui}" testclass="ResultCollector" testname="{esc(name)}">'
        f'<boolProp name="ResultCollector.error_logging">{"true" if errors_only else "false"}</boolProp>'
        f'{SAVE_CONFIG}<stringProp name="filename">{esc(filename)}</stringProp></ResultCollector>',
        [],
    )


def listeners(results_file: str):
    return [
        listener("ViewResultsFullVisualizer", "View Results Tree"),
        listener("SummaryReport", "Summary Report"),
        listener("StatVisualizer", "Aggregate Report"),
        listener("AssertionVisualizer", "Assertion Results"),
        listener("RespTimeGraphVisualizer", "Response Time Graph"),
        listener("SimpleDataWriter", "Save results to file", filename=results_file),
    ]


def shared_config():
    defaults = (
        '<ConfigTestElement guiclass="HttpDefaultsGui" testclass="ConfigTestElement" testname="HTTP Request Defaults">'
        '<elementProp name="HTTPsampler.Arguments" elementType="Arguments" guiclass="HTTPArgumentsPanel" testclass="Arguments" '
        'testname="User Defined Variables"><collectionProp name="Arguments.arguments"/></elementProp>'
        '<stringProp name="HTTPSampler.domain">${HOST}</stringProp><stringProp name="HTTPSampler.port">${PORT}</stringProp>'
        '<stringProp name="HTTPSampler.protocol">http</stringProp><stringProp name="HTTPSampler.contentEncoding">UTF-8</stringProp>'
        '<stringProp name="HTTPSampler.connect_timeout">10000</stringProp><stringProp name="HTTPSampler.response_timeout">60000</stringProp>'
        "</ConfigTestElement>",
        [],
    )
    cookies = (
        '<CookieManager guiclass="CookiePanel" testclass="CookieManager" testname="HTTP Cookie Manager">'
        '<collectionProp name="CookieManager.cookies"/><boolProp name="CookieManager.clearEachIteration">false</boolProp>'
        '<boolProp name="CookieManager.controlledByThreadGroup">false</boolProp></CookieManager>',
        [],
    )
    hdrs = headers({"Content-Type": "application/json", "Accept": "application/json",
                    "Accept-Encoding": "gzip", "Origin": "${ORIGIN}"})
    return [defaults, cookies, hdrs]


def test_plan(name: str, comment: str, consecutive: bool, children: list) -> str:
    variables = {
        "HOST": "${__P(HOST,127.0.0.1)}",
        "PORT": "${__P(PORT,8003)}",
        "ORIGIN": "${__P(ORIGIN,http://127.0.0.1:5173)}",
        "PASSWORD": "${__P(PASSWORD,password123)}",
    }
    var_xml = "".join(
        f'<elementProp name="{k}" elementType="Argument"><stringProp name="Argument.name">{k}</stringProp>'
        f'<stringProp name="Argument.value">{esc(v)}</stringProp><stringProp name="Argument.metadata">=</stringProp></elementProp>'
        for k, v in variables.items()
    )
    plan = (
        f'<TestPlan guiclass="TestPlanGui" testclass="TestPlan" testname="{esc(name)}">'
        f'<stringProp name="TestPlan.comments">{esc(comment)}</stringProp>'
        '<boolProp name="TestPlan.functional_mode">false</boolProp>'
        '<boolProp name="TestPlan.tearDown_on_shutdown">true</boolProp>'
        f'<boolProp name="TestPlan.serialize_threadgroups">{"true" if consecutive else "false"}</boolProp>'
        '<elementProp name="TestPlan.user_defined_variables" elementType="Arguments" guiclass="ArgumentsPanel" '
        f'testclass="Arguments" testname="User Defined Variables"><collectionProp name="Arguments.arguments">{var_xml}'
        "</collectionProp></elementProp></TestPlan>"
    )
    body = render([(plan, children)], depth=1)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<jmeterTestPlan version="1.2" properties="5.0" jmeter="5.6.3">\n'
        "  <hashTree>\n" + body + "\n  </hashTree>\n</jmeterTestPlan>\n"
    )


# ---------------------------------------------------------------- functional plan

def login(user: str, label: str, code: int = 200, extra: list | None = None):
    return http(label, "POST", "/api/auth/login", {"username": user, "password": "${PASSWORD}"},
                [status(code)] + (extra or []))


def functional_plan() -> str:
    big = "x" * 70_000
    steps = [
        http("FT-001 Health check", "GET", "/api/health",
             children=[status(200), jsonpath("$.db", "connected")]),
        http("FT-002 Session while signed out", "GET", "/api/auth/session",
             children=[status(200), jsonpath("$.authenticated", "false")]),
        http("FT-003 Open dashboard without signing in", "GET", "/api/dashboard/summary",
             children=[status(401), jsonpath("$.message", "Not authenticated")]),
        http("FT-004 Sign in with an unknown account", "POST", "/api/auth/login",
             {"username": "jmeter_nobody", "password": "wrong-password"},
             [status(401), jsonpath("$.code", "E1.1")]),
        login("jmeter_admin", "FT-005 Sign in with a valid account", 200, [jsonpath("$.ok", "true")]),
        http("FT-005 Check the signed-in session", "GET", "/api/auth/session",
             children=[status(200), jsonpath("$.authenticated", "true"), jsonpath("$.user.role", "Admin")]),
        http("FT-006 Load dashboard summary", "GET", "/api/dashboard/summary",
             children=[status(200), jsonpath("$.counts.rooms", "[1-9][0-9]*", regex=True, label="JSON $.counts.rooms > 0")]),
        http("FT-007 Load academic terms", "GET", "/api/terms",
             children=[status(200), jsonpath("$.workspaceTermId")]),
    ]
    for res in ["buildings", "rooms", "departments", "courses", "blocks", "subjects",
                "faculties", "time-shifts", "employment-types", "terms"]:
        steps.append(http(f"FT-008 List {res}", "GET", f"/api/config/{res}",
                          children=[status(200), jsonpath("$.rows")]))
    steps += [
        http("FT-009 Add a building", "POST", "/api/config/buildings", {"name": "JMeter Test Hall"},
             [status(201), jsonpath("$.row.name", "JMeter Test Hall"), extract("BUILDING_ID", "$.row.id")]),
        http("FT-010 Add a duplicate building", "POST", "/api/config/buildings", {"name": "JMeter Test Hall"},
             [status(400), contains("already exists")]),
        http("FT-011 Add a building with an empty name", "POST", "/api/config/buildings", {"name": ""},
             [status(400), jsonpath("$.field", "name")]),
        http("FT-012 Edit the building", "PUT", "/api/config/buildings/${BUILDING_ID}", {"name": "JMeter Test Hall B"},
             [status(200), jsonpath("$.row.name", "JMeter Test Hall B")]),
        http("FT-013 Delete the building", "DELETE", "/api/config/buildings/${BUILDING_ID}", children=[status(204)]),
        http("FT-014 Open an unknown configuration list", "GET", "/api/config/not-a-table",
             children=[status(404), contains("No configuration resource")]),
        http("FT-015 Delete an academic term", "DELETE", "/api/config/terms/${TERM_ID}",
             children=[status(409), contains("never deleted")]),
        http("FT-016 Send an oversized request", "POST", "/api/config/buildings", {"name": big},
             [status(413), contains("too large")]),
        http("FT-017 Send a request from an untrusted site", "POST", "/api/config/buildings", {"name": "Evil Hall"},
             [headers({"Origin": "http://evil.example"}, "Untrusted Origin header"), status(403),
              jsonpath("$.message", "Origin not allowed.")]),
        http("FT-018 Check schedule prerequisites", "GET", "/api/schedule/prerequisites",
             children=[status(200), contains('"missing":[]', "No setup data missing")]),
        http("FT-019 Generate the master schedule", "POST", "/api/schedule/generate", {"confirm_overwrite": True},
             [status(200), jsonpath("$.ok", "true"),
              jsonpath("$.summary.placedClasses", "[1-9][0-9]*", regex=True, label="JSON placedClasses > 0")],
             timeout_ms=120000),
        http("FT-020 Generate again without confirming", "POST", "/api/schedule/generate", {"confirm_overwrite": False},
             [status(409), jsonpath("$.code", "SCHEDULE_EXISTS")]),
        http("FT-021 View the master schedule", "GET", "/api/schedule",
             children=[status(200), jsonpath("$.slots[0].id", label="JSON at least one slot")]),
        http("FT-022 View problem reports", "GET", "/api/schedule/problems",
             children=[status(200), jsonpath("$.hasSchedule", "true")]),
        http("FT-023 Auto-fill unassigned slots", "POST", "/api/schedule/problems/auto-fill", "{}",
             [status(200), jsonpath("$.ok", "true")]),
        http("FT-024 Finalize with open problems, not confirmed", "POST", "/api/schedule/problems/finalize",
             {"confirm_open": False}, [status(409), jsonpath("$.code", "OPEN_PROBLEMS")]),
        http("FT-025 Finalize with open problems, confirmed", "POST", "/api/schedule/problems/finalize",
             {"confirm_open": True}, [status(200), jsonpath("$.finalizedAt")]),
        http("FT-026 Sign out", "POST", "/api/auth/logout", "{}", [status(204)]),
        http("FT-026 Session after signing out", "GET", "/api/auth/session",
             children=[status(200), jsonpath("$.authenticated", "false")]),
        login("jmeter_viewer", "FT-027 Viewer signs in and views configuration", 200),
        http("FT-027 Viewer lists rooms", "GET", "/api/config/rooms", children=[status(200), jsonpath("$.rows")]),
        http("FT-028 Viewer tries to add a building", "POST", "/api/config/buildings", {"name": "Viewer Hall"},
             [status(403), contains("does not allow")]),
        http("FT-029 Viewer tries to generate a schedule", "POST", "/api/schedule/generate", {"confirm_overwrite": True},
             [status(403), contains("does not allow")]),
        http("FT-029 Viewer signs out", "POST", "/api/auth/logout", "{}", [status(204)]),
        loop(5, [http("FT-030 Wrong password attempt (1-5)", "POST", "/api/auth/login",
                      {"username": "jmeter_lock", "password": "wrong-password"},
                      [status(401), jsonpath("$.code", "E1.1")])], "FT-030 Five wrong passwords"),
        http("FT-030 Sixth attempt is blocked", "POST", "/api/auth/login",
             {"username": "jmeter_lock", "password": "${PASSWORD}"},
             [status(429), contains("Too many attempts")]),
        # Intentional failures: they show how JMeter reports a FAIL. Not system defects.
        login("jmeter_admin", "DEMO setup: sign in again", 200),
        http("DEMO-01 Generate must finish within 10 ms (intentionally strict)", "POST", "/api/schedule/generate",
             {"confirm_overwrite": True}, [status(200), duration(10)], timeout_ms=120000),
        http("DEMO-02 Dashboard must report 20 rooms (seed has 16)", "GET", "/api/dashboard/summary",
             children=[status(200), jsonpath("$.counts.rooms", "20", label="JSON $.counts.rooms = 20")]),
    ]
    term = http("Setup: read the workspace term id", "GET", "/api/terms",
                children=[extract("TERM_ID", "$.workspaceTermId")])
    # FT-015 needs the term id, so the lookup runs just after login (inside the same flow).
    idx = next(i for i, s in enumerate(steps) if s[0].find("FT-005 Check") != -1) + 1
    steps.insert(idx, term)
    group = thread_group("Functional tests (1 user)", 1, 1, 1, steps,
                         "One virtual user runs every functional test case in order.")
    return test_plan(
        "Sched Matrix - Functional Tests",
        "Functional API tests for Sched Matrix. Target: the test backend on ${HOST}:${PORT} (matrix_jmeter database).",
        True,
        shared_config() + [group] + listeners("results/functional.jtl"),
    )


# ---------------------------------------------------------------- load plan

USER = "jmeter_u${__threadNum}"
LIMIT_MS = 3000  # acceptable response time per request


def load_login(sync: int | None = None, label: str = "Sign in"):
    kids = [status(200), jsonpath("$.ok", "true")]
    if sync:
        kids.insert(0, sync_timer(sync))
    return http(label, "POST", "/api/auth/login", {"username": USER, "password": "${PASSWORD}"}, kids)


def load_plan() -> str:
    groups = [
        thread_group("LT-001 Multiple users log in at the same time", 10, 1, 1, [
            load_login(10, "LT-001 Sign in"),
            http("LT-001 Open session", "GET", "/api/auth/session",
                 children=[status(200), jsonpath("$.authenticated", "true")]),
        ], "10 users press Sign in at the same moment (Synchronizing Timer)."),
        thread_group("LT-002 Multiple users open the dashboard", 20, 5, 5, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-002 Dashboard summary", "GET", "/api/dashboard/summary", children=[status(200), jsonpath("$.counts")]),
            http("LT-002 Term list", "GET", "/api/terms", children=[status(200)]),
            think(1000),
        ], "20 users each open the dashboard 5 times."),
        thread_group("LT-003 Multiple users browse and search records", 20, 5, 3, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-003 Subjects list", "GET", "/api/config/subjects", children=[status(200), jsonpath("$.rows")]),
            http("LT-003 Faculties list", "GET", "/api/config/faculties", children=[status(200), jsonpath("$.rows")]),
            http("LT-003 Rooms list", "GET", "/api/config/rooms", children=[status(200), jsonpath("$.rows")]),
            http("LT-003 Courses list", "GET", "/api/config/courses", children=[status(200), jsonpath("$.rows")]),
            think(1000),
        ], "20 users each load the subject, faculty, room and course lists 3 times."),
        thread_group("LT-004 Multiple users add a record at the same time", 10, 1, 1, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-004 Add building", "POST", "/api/config/buildings",
                 {"name": "Load Hall ${__threadNum}-${__time(,)}"},
                 [sync_timer(10), status(201), extract("NEW_ID", "$.row.id")]),
            http("setup Remove the added building", "DELETE", "/api/config/buildings/${NEW_ID}", children=[status(204)]),
        ], "10 users submit the Add Building form at the same moment."),
        thread_group("LT-005 Multiple users view the master schedule", 20, 5, 3, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-005 Master schedule", "GET", "/api/schedule", children=[status(200), jsonpath("$.slots")]),
            think(1000),
        ], "20 users each open the master schedule 3 times."),
        thread_group("LT-006 Multiple users view problem reports", 20, 5, 3, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-006 Problem reports", "GET", "/api/schedule/problems", children=[status(200), jsonpath("$.items")]),
            think(1000),
        ], "20 users each open Problem Reports 3 times."),
        thread_group("LT-007 Multiple users generate the schedule at the same time", 5, 1, 1, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-007 Generate master schedule", "POST", "/api/schedule/generate", {"confirm_overwrite": True},
                 [sync_timer(5), status(200), jsonpath("$.ok", "true")], timeout_ms=120000),
        ], "5 schedulers press Generate at the same moment."),
        thread_group("LT-008 50 users log in at the same time", 50, 1, 1, [
            load_login(50, "LT-008 Sign in"),
        ], "50 users press Sign in at the same moment."),
        thread_group("LT-009 Stress: 100 users use the system at once", 100, 1, 3, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-009 Dashboard summary", "GET", "/api/dashboard/summary", children=[status(200)]),
            http("LT-009 Master schedule", "GET", "/api/schedule", children=[status(200)]),
            http("LT-009 Problem reports", "GET", "/api/schedule/problems", children=[status(200)]),
        ], "100 users start within 1 second and open the dashboard, master schedule and problem reports 3 times."),
        thread_group("LT-010 Multiple users log out", 20, 2, 1, [
            once_only([load_login(label="setup Sign in")]),
            http("LT-010 Sign out", "POST", "/api/auth/logout", "{}", [status(204)]),
            http("LT-010 Session is closed", "GET", "/api/auth/session",
                 children=[status(200), jsonpath("$.authenticated", "false")]),
        ], "20 users sign out."),
    ]
    def add_time_limit(nodes: list) -> None:
        # Every measured request (label starts with LT-) must answer within LIMIT_MS.
        for xml, children in nodes:
            if xml.startswith("<HTTPSamplerProxy") and 'testname="LT-' in xml:
                children.append(duration(LIMIT_MS))
            add_time_limit(children)

    add_time_limit(groups)
    return test_plan(
        "Sched Matrix - Load Tests",
        "Load tests for Sched Matrix, run one thread group after another. Pass rule: every measured request "
        f"succeeds and answers within {LIMIT_MS // 1000} seconds (Duration Assertion).",
        True,
        shared_config() + groups + listeners("results/load.jtl"),
    )


if __name__ == "__main__":
    (HERE / "Sched_Matrix_Functional_Tests.jmx").write_text(functional_plan(), encoding="utf-8")
    (HERE / "Sched_Matrix_Load_Tests.jmx").write_text(load_plan(), encoding="utf-8")
    print("wrote", HERE / "Sched_Matrix_Functional_Tests.jmx")
    print("wrote", HERE / "Sched_Matrix_Load_Tests.jmx")
