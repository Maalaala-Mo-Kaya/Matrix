"""Copy the master (.plans) to the docs copy (.docs), byte for byte.
The master is always .plans/. Never edit the .docs copy by hand."""
import os
import shutil
import xml.etree.ElementTree as ET

import fclib as L

root = L.repo_root()
src = os.path.join(root, L.MASTER_REL)
dst = os.path.join(root, L.DOCS_REL)
text = L.read_text(src)
ET.fromstring(text)  # refuse to copy a broken file
if not text or "<diagram" not in text:
    raise SystemExit("master looks empty; not copying")
shutil.copyfile(src, dst)
assert L.read_text(dst) == text
print("copied master -> .docs (identical)")
