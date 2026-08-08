#!/usr/bin/env bash
# PowerShell 5.1's Compress-Archive writes backslash separators, which is not
# what the ZIP spec says and not what an unzipper on a server expects. Python
# writes forward slashes, so build it here instead.
cd ~/projects/tax/taxflow/frontend/dist || exit 1

python3 - <<'PY'
import os, zipfile

out = "/mnt/c/Users/boorl/Downloads/taxflow-site.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk("."):
        for f in files:
            full = os.path.join(root, f)
            arc = os.path.relpath(full, ".").replace(os.sep, "/")
            z.write(full, arc)

with zipfile.ZipFile(out) as z:
    print(f"{os.path.getsize(out)} bytes")
    for n in z.namelist():
        flag = "  <-- BACKSLASH" if "\\" in n else ""
        print(f"  {n}{flag}")
PY

cp /mnt/c/Users/boorl/Downloads/taxflow-site.zip \
   /mnt/c/Users/boorl/OneDrive/Desktop/taxflow-site.zip
echo
echo "copied to Downloads and Desktop"
