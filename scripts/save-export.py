#!/usr/bin/env python3
"""Save exported webm from agent-browser eval base64 output."""
import base64
import re
import subprocess
import sys
from pathlib import Path

cmd = [
    "agent-browser", "eval",
    "(async function(){var r=await fetch(document.querySelector('a[download]').href);"
    " var b=await r.blob(); var fr=new FileReader();"
    " return new Promise(res=>{fr.onload=()=>res(fr.result.slice(fr.result.indexOf(',')+1));"
    " fr.readAsDataURL(b);});})()",
    "--json",
]
result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
data = result.stdout
# Find the result field. agent-browser JSON wraps it.
m = re.search(r'"result"\s*:\s*"([^"]+)"', data, re.DOTALL)
if not m:
    print("Raw output sample:", data[:500], file=sys.stderr)
    sys.exit(1)
b64 = m.group(1)
out = Path("/home/z/my-project/download/exported-test.webm")
out.write_bytes(base64.b64decode(b64))
print(f"Saved {out} ({out.stat().st_size} bytes)")
