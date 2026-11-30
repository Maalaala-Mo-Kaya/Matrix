"""Smoke checks for backend B1. Usage: python smoke_b1.py [phase]  (phase: public | admin)
Never prints secrets. The admin phase asks for the password (hidden) unless MATRIX_PW is set."""
import json
import os
import sys
import urllib.request
from http.cookiejar import CookieJar

B = "http://127.0.0.1:8002"
ORIGIN = "http://localhost:5173"
jar = CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
results = []


def call(method, path, body=None, raw=None, origin=ORIGIN):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(B + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if origin:
        req.add_header("Origin", origin)
    try:
        r = opener.open(req, timeout=15)
        status, headers, text = r.status, r.headers, r.read().decode()
    except urllib.error.HTTPError as e:
        status, headers, text = e.code, e.headers, e.read().decode()
    try:
        js = json.loads(text) if text else None
    except ValueError:
        js = text
    return status, headers, js


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  -> {detail}" if not cond else ""))


def public():
    s, h, j = call("GET", "/api/health")
    check("health 200 + db connected", s == 200 and j == {"status": "ok", "db": "connected"}, j)
    check("X-Request-ID + no-store headers", h.get("x-request-id") and h.get("cache-control") == "no-store")
    s, _, j = call("GET", "/api/auth/session")
    check("session signed-out", s == 200 and j.get("authenticated") is False and "theme" in j, j)
    for p in ("/api/terms", "/api/dashboard/summary"):
        s, _, j = call("GET", p)
        check(f"{p} 401 envelope", s == 401 and j == {"ok": False, "message": "Not authenticated"}, (s, j))
    s, _, j = call("PUT", "/api/preferences/theme", {"theme": "dark"})
    check("theme needs session (401)", s == 401, (s, j))
    s, _, j = call("GET", "/api/auth/recovery/questions")
    check("recovery questions shape", s == 200 and j.get("questions") == [] and "lockedUntil" in j, j)
    s, _, j = call("POST", "/api/auth/login", {"password": "not-the-password"})
    check("login with no admin -> 401 E1.1", s == 401 and j.get("code") == "E1.1" and j.get("ok") is False, (s, j))
    s, _, j = call("POST", "/api/auth/login", {})
    check("login missing field -> 400 field=password", s == 400 and j.get("field") == "password", (s, j))
    s, _, j = call("POST", "/api/auth/login", raw=b"{bad")
    check("bad JSON -> 400 envelope", s == 400 and j.get("ok") is False, (s, j))
    s, _, j = call("POST", "/api/auth/login", {"password": "x"}, origin="http://evil.example")
    check("foreign Origin -> 403", s == 403 and j.get("ok") is False, (s, j))
    s, _, j = call("GET", "/api/nope")
    check("unknown route -> 404 envelope", s == 404 and j.get("ok") is False, (s, j))
    s, _, j = call("DELETE", "/api/auth/session")
    check("wrong method -> 405 envelope", s == 405 and j.get("ok") is False, (s, j))
    s, _, j = call("POST", "/api/auth/login", raw=json.dumps({"password": "a" * 70000}).encode())
    check("64 KB body limit -> 413", s == 413 and j.get("ok") is False, (s, j))
    s, _, j = call("POST", "/api/auth/recovery/verify", {"answers": [{"id": "x", "answer": "y"}]})
    check("verify with no questions -> 401 attemptsLeft", s == 401 and "attemptsLeft" in j, (s, j))


def admin():
    pw = os.environ.get("MATRIX_PW") or __import__("getpass").getpass("Sched Matrix admin password: ")
    s, h, j = call("POST", "/api/auth/login", {"password": pw})
    cookie = h.get("set-cookie", "")
    check("login ok", s == 200 and j == {"ok": True}, (s, j))
    check("cookie HttpOnly + SameSite=Strict", "HttpOnly" in cookie and "SameSite=strict" in cookie.replace("Strict", "strict"), "flags")
    s, _, j = call("GET", "/api/auth/session")
    check("session authenticated", j.get("authenticated") is True, j)
    s, _, j = call("PUT", "/api/preferences/theme", {"theme": "dark"})
    check("theme saved 204", s == 204, (s, j))
    s, _, j = call("PUT", "/api/preferences/theme", {"theme": "neon"})
    check("bad theme 400", s == 400, (s, j))
    s, _, j = call("GET", "/api/terms")
    check("terms list", s == 200 and "terms" in j and "workspaceTermId" in j, j)
    s, _, j = call("GET", "/api/dashboard/summary")
    ok = s == 200 and {"counts", "activeCounts", "blocksPerCourse", "setup", "schedule"} <= set(j or {})
    check("dashboard summary keys", ok, j)
    if ok:
        check("8 setup checks", len(j["setup"]) == 8, len(j["setup"]))
        print("   counts:", j["counts"])
    s, _, j = call("PUT", "/api/workspace/term", {"termId": "00000000-0000-0000-0000-000000000000"})
    check("unknown workspace term 404", s == 404, (s, j))
    s, _, j = call("POST", "/api/auth/logout")
    check("logout 204", s == 204, (s, j))
    s, _, j = call("GET", "/api/terms")
    check("after logout 401", s == 401, (s, j))


{"public": public, "admin": admin}[sys.argv[1] if len(sys.argv) > 1 else "public"]()
print(f"\n{sum(ok for _, ok in results)}/{len(results)} passed")
