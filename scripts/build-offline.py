#!/usr/bin/env python3
"""Uppdatera CSP och service workerns offlinecache. Kör efter ändringar i webbfilerna."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
META = re.compile(r'[ \t]*<meta http-equiv="Content-Security-Policy" content="[^"]*"\s*/?>\n?', re.I)
SCRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script\s*>", re.I | re.S)
PUBLIC_SUFFIXES = {".html", ".js", ".css", ".svg", ".png", ".webmanifest", ".txt"}


def public_files():
    files = []
    for p in ROOT.iterdir():
        if p.is_file() and p.suffix in PUBLIC_SUFFIXES and p.name != "sw.js":
            files.append(p)
    files.extend(p for p in (ROOT / "wiki").rglob("*") if p.is_file() and p.suffix in PUBLIC_SUFFIXES)
    return sorted(files, key=lambda p: p.relative_to(ROOT).as_posix())


def digest(data: bytes) -> str:
    return base64.b64encode(hashlib.sha256(data).digest()).decode()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="Kontrollera utan att skriva")
    args = ap.parse_args()
    files = public_files()
    pending = {}
    hashes = set()
    pages = [p for p in files if p.suffix == ".html"]

    for p in pages:
        text = p.read_text(encoding="utf-8")
        for attrs, body in SCRIPT.findall(text):
            if re.search(r"\bsrc\s*=", attrs, re.I):
                continue
            typ = re.search(r"\btype\s*=\s*[\"']([^\"']+)", attrs, re.I)
            if typ and typ.group(1).lower() not in ("text/javascript", "application/javascript", "module"):
                continue
            hashes.add("'sha256-" + digest(body.encode("utf-8")) + "'")

    directives = [
        "default-src 'none'",
        " ".join(["script-src 'self'"] + sorted(hashes)),
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
    ]
    policy = "; ".join(directives)
    for p in pages:
        text = p.read_text(encoding="utf-8")
        meta = f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n'
        if META.search(text):
            text = META.sub(lambda m: meta, text, count=1)
        else:
            text, n = re.subn(r'(<meta charset="utf-8"\s*/?>\n)', lambda m: m.group(1) + meta, text, count=1, flags=re.I)
            if n != 1:
                raise SystemExit(f"{p}: kunde inte hitta charset")
        pending[p] = text

    ht = ROOT / ".htaccess"
    text = ht.read_text(encoding="utf-8")
    start = "# BEGIN säkerhet och offlinecache"
    end = "# END säkerhet och offlinecache"
    block = (
        f"{start}\n"
        "<IfModule mod_headers.c>\n"
        f'  Header always set Content-Security-Policy "{policy}; frame-ancestors \'none\'"\n'
        '  <FilesMatch "^(sw\\.js|register-sw\\.js)$">\n'
        '    Header set Cache-Control "no-cache"\n'
        "  </FilesMatch>\n"
        "</IfModule>\n"
        f"{end}\n"
    )
    if start in text:
        text = text[:text.index(start)] + block + text[text.index(end) + len(end):].lstrip("\n")
    else:
        text = text.rstrip() + "\n\n" + block
    pending[ht] = text

    sw = ROOT / "sw.js"
    template = sw.read_text(encoding="utf-8")
    template = re.sub(r'^const VERSION = .*?;$', 'const VERSION = "";', template, count=1, flags=re.M)
    template = re.sub(r'^const FILES = .*?^\];$|^const FILES = \[\];$', 'const FILES = [];', template, count=1, flags=re.M | re.S)
    rels = [p.relative_to(ROOT).as_posix() for p in files]
    h = hashlib.sha256()
    h.update(template.encode())
    for p, rel in zip(files, rels):
        data = pending[p].encode("utf-8") if p in pending else p.read_bytes()
        h.update(rel.encode() + b"\0" + hashlib.sha256(data).digest())
    h.update(text.encode())
    generated = template.replace('const VERSION = "";', "const VERSION = " + json.dumps("v7-" + h.hexdigest()[:16]) + ";", 1)
    generated = generated.replace("const FILES = [];", "const FILES = [\n" + "".join("  " + json.dumps(r) + ",\n" for r in rels) + "];", 1)
    pending[sw] = generated

    changed = [p for p, value in pending.items() if p.read_text(encoding="utf-8") != value]
    if args.check:
        for p in changed:
            print("Behöver uppdateras:", p.relative_to(ROOT))
        if changed:
            return 1
    else:
        for p in changed:
            p.write_text(pending[p], encoding="utf-8")
    print(f"OK: {len(pages)} sidor, {len(files)} offlinefiler, {len(hashes)} skripthashar")
    return 0


if __name__ == "__main__":
    sys.exit(main())
