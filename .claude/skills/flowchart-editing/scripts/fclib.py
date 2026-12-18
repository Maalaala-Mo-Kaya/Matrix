"""Shared helpers for the Sched Matrix flowchart tools.

Nothing in here reads or writes a file at import time.
"""
import os
import re
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

MASTER_REL = ".plans/Sched_Matrix_Process_Flowcharts.drawio"
DOCS_REL = ".docs/Flowchart/Sched_Matrix_Process_Flowcharts.drawio"

DIAGRAM = re.compile(r"<diagram\b([^>]*)>(.*?)</diagram>", re.S)
CELL = re.compile(r'<mxCell id="([^"]*)"[^>]*?(?:/>|>.*?</mxCell>)', re.S)
GEOM = re.compile(r"<mxGeometry\b[^>]*?/?>")
POINT = re.compile(r"<mxPoint\b[^>]*?/?>")


def repo_root():
    """Walk up from this file until a folder that holds .plans is found."""
    here = os.path.dirname(os.path.abspath(__file__))
    while True:
        if os.path.isdir(os.path.join(here, ".plans")) and os.path.isdir(os.path.join(here, ".git")):
            return here
        parent = os.path.dirname(here)
        if parent == here:
            sys.exit("Cannot find the repo root (a folder with .plans and .git).")
        here = parent


def read_text(path):
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def attr(tag, name, default=None):
    m = re.search(r'(?<![\w-])%s="([^"]*)"' % re.escape(name), tag)
    return m.group(1) if m else default


def set_attr(tag, name, value):
    m = re.search(r'(?<![\w-])%s="[^"]*"' % re.escape(name), tag)
    if m:
        return tag[: m.start()] + '%s="%s"' % (name, value) + tag[m.end():]
    cut = len(tag) - (2 if tag.endswith("/>") else 1)
    return tag[:cut].rstrip() + ' %s="%s"' % (name, value) + tag[cut:]


def fmt(n):
    return ("%g" % n)


def pages(text):
    """List of dicts: open tag attrs, id, name, body, span in text. File order."""
    out = []
    for m in DIAGRAM.finditer(text):
        a = m.group(1)
        out.append(dict(id=attr(a, "id"), name=attr(a, "name"), body=m.group(2), attrs=a, span=m.span()))
    return out


def map_pages(text, fn, only=None):
    """Rebuild the file, replacing each page body with fn(page_id, body).
    Open tags are kept as they were. `only` limits which page ids are touched."""
    def sub(m):
        pid = attr(m.group(1), "id")
        if only and pid not in only:
            return m.group(0)
        return "<diagram%s>%s</diagram>" % (m.group(1), fn(pid, m.group(2)))
    return DIAGRAM.sub(sub, text)


def cells(body):
    return {m.group(1): m.group(0) for m in CELL.finditer(body)}


def geo(cell):
    """(x, y, w, h) of a vertex. draw.io leaves x or y out when they are 0."""
    g = GEOM.search(cell)
    if not g:
        return None
    t = g.group(0)
    w, h = attr(t, "width"), attr(t, "height")
    if w is None or h is None:
        return None
    return (float(attr(t, "x", 0)), float(attr(t, "y", 0)), float(w), float(h))


def is_vertex(cell):
    return ' vertex="1"' in cell.split(">", 1)[0] + ">"


def is_edge(cell):
    return ' edge="1"' in cell.split(">", 1)[0] + ">"


def safe_write(path, new_text, old_text):
    """Write only if the result still looks like the same file.
    Builds everything in memory first, then replaces the file atomically,
    so a crash can never leave an empty master (this happened once)."""
    if not new_text or len(new_text) < 0.5 * len(old_text):
        sys.exit("REFUSED: new file is empty or less than half the old size.")
    if new_text.count("<diagram") != old_text.count("<diagram"):
        sys.exit("REFUSED: page count changed.")
    try:
        ET.fromstring(new_text)
    except ET.ParseError as e:
        sys.exit("REFUSED: result is not well-formed XML: %s" % e)
    backup = backup_file(path)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        f.write(new_text)
    os.replace(tmp, path)
    print("written %s (backup: %s)" % (path, backup))


def backup_file(path):
    d = os.path.join(tempfile.gettempdir(), "flowchart-backups")
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, time.strftime("%Y%m%d-%H%M%S") + "-" + os.path.basename(path))
    with open(path, "rb") as s, open(dst, "wb") as t:
        t.write(s.read())
    return dst


def git_show(root, ref, rel):
    try:
        r = subprocess.run(["git", "show", "%s:%s" % (ref, rel)], cwd=root, capture_output=True, check=True)
        return r.stdout.decode("utf-8")
    except Exception:
        return None
