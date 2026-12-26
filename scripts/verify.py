#!/usr/bin/env python3
"""Zero-dependency checks for the offline survival wiki."""

from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
HTML_FILES = sorted(ROOT.glob("*.html"))
ASSET_FILES = [
    ROOT / "assets" / "wiki.css",
    ROOT / "assets" / "wiki.js",
    ROOT / "assets" / "sources.js",
    ROOT / "assets" / "search-index.js",
]
CSP_RE = re.compile(
    r'<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]+"\s*/?>',
    re.I,
)
ID_RE = re.compile(r"""\sid\s*=\s*["']([^"']+)["']""", re.I)
HREF_RE = re.compile(r"""\shref\s*=\s*["']([^"']+)["']""", re.I)
SRC_RE = re.compile(r"""\ssrc\s*=\s*["']([^"']+)["']""", re.I)
FN_RE = re.compile(
    r'<sup class="fn-ref"><a href="([^"]+)" data-ref-tag="([^"]+)"',
)


class IdCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []
        self.errors: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name.lower() == "id" and value:
                self.ids.append(value)

    def error(self, message: str) -> None:  # pragma: no cover - HTMLParser API
        self.errors.append(message)


def load_js_assignment(path: Path, global_name: str):
    text = path.read_text(encoding="utf-8")
    prefix = f"window.{global_name} = "
    if not text.startswith(prefix):
        raise ValueError(f"{path.name} does not start with {prefix!r}")
    payload = text[len(prefix) :].strip()
    if payload.endswith(";"):
        payload = payload[:-1]
    return json.loads(payload)


def is_external(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme in {"http", "https", "mailto", "tel"}


def split_href(url: str) -> tuple[str, str]:
    if "#" in url:
        file_part, anchor = url.split("#", 1)
        return file_part, unquote(anchor)
    return url, ""


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    if not HTML_FILES:
        errors.append("no HTML files found in repository root")

    for asset in ASSET_FILES:
        if not asset.is_file():
            errors.append(f"missing asset: {asset.relative_to(ROOT)}")

    ids_by_file: dict[str, set[str]] = {}
    html_by_file: dict[str, str] = {}

    for path in HTML_FILES:
        text = path.read_text(encoding="utf-8")
        html_by_file[path.name] = text
        if not text.lstrip().lower().startswith("<!doctype html>"):
            errors.append(f"{path.name}: missing <!DOCTYPE html>")
        if "<html" not in text.lower() or "<head>" not in text.lower() or "<body>" not in text.lower():
            errors.append(f"{path.name}: missing html/head/body structure")
        if not CSP_RE.search(text):
            errors.append(f"{path.name}: missing Content-Security-Policy meta tag")

        parser = IdCollector()
        try:
            parser.feed(text)
            parser.close()
        except Exception as exc:  # noqa: BLE001 - report parser failures as verify errors
            errors.append(f"{path.name}: HTML parse failed: {exc}")
        if parser.errors:
            errors.append(f"{path.name}: HTML parser errors: {parser.errors}")

        ids = parser.ids or ID_RE.findall(text)
        dupes = sorted({i for i in ids if ids.count(i) > 1})
        if dupes:
            errors.append(f"{path.name}: duplicate ids: {', '.join(dupes[:12])}")
        ids_by_file[path.name] = set(ids)

        for attr_re, kind in ((HREF_RE, "href"), (SRC_RE, "src")):
            for raw in attr_re.findall(text):
                url = raw.strip()
                if not url or url.startswith("javascript:"):
                    errors.append(f"{path.name}: unsafe {kind} {url!r}")
                    continue
                if is_external(url):
                    continue
                file_part, anchor = split_href(url)
                if file_part.startswith("assets/"):
                    target = ROOT / file_part
                    if not target.is_file():
                        errors.append(f"{path.name}: broken {kind} {url}")
                    continue
                target_name = path.name if file_part == "" else file_part
                target_path = ROOT / target_name
                if file_part and not target_path.is_file():
                    errors.append(f"{path.name}: broken {kind} {url}")
                    continue
                if anchor:
                    target_ids = ids_by_file.get(target_name)
                    if target_ids is None and target_path.is_file() and target_name.endswith(".html"):
                        target_ids = set(ID_RE.findall(target_path.read_text(encoding="utf-8")))
                        ids_by_file[target_name] = target_ids
                    if target_ids is None or anchor not in target_ids:
                        errors.append(f"{path.name}: missing anchor {url}")

    try:
        refs = load_js_assignment(ROOT / "assets" / "sources.js", "WIKI_REFS")
    except Exception as exc:  # noqa: BLE001
        errors.append(f"sources.js: {exc}")
        refs = {}
    if not isinstance(refs, dict):
        errors.append("sources.js: WIKI_REFS is not an object")
        refs = {}

    kallor_ids = ids_by_file.get("19-kallor.html", set())
    footnote_count = 0
    footnote_tags: set[str] = set()
    for path in HTML_FILES:
        text = html_by_file[path.name]
        for href, tag in FN_RE.findall(text):
            footnote_count += 1
            footnote_tags.add(tag)
            if tag not in refs:
                errors.append(f"{path.name}: footnote tag {tag!r} missing from WIKI_REFS")
            file_part, anchor = split_href(href)
            if file_part != "19-kallor.html" or not anchor:
                errors.append(f"{path.name}: footnote href {href!r} is not a 19-kallor.html anchor")
            elif anchor not in kallor_ids:
                errors.append(f"{path.name}: footnote target #{anchor} missing in 19-kallor.html")

    unused_refs = sorted(set(refs) - footnote_tags)
    if unused_refs:
        warnings.append(f"{len(unused_refs)} WIKI_REFS tags are unused in footnotes")

    if not any(i.startswith("src-") for i in kallor_ids):
        errors.append("19-kallor.html has no src-* bibliography ids")
    for tag, info in refs.items():
        if not isinstance(info, dict):
            errors.append(f"WIKI_REFS[{tag!r}] is not an object")
            continue
        for field in ("num", "text"):
            if field not in info:
                errors.append(f"WIKI_REFS[{tag!r}] missing {field}")

    try:
        index = load_js_assignment(ROOT / "assets" / "search-index.js", "WIKI_SEARCH_INDEX")
    except Exception as exc:  # noqa: BLE001
        errors.append(f"search-index.js: {exc}")
        index = []
    if not isinstance(index, list) or not index:
        errors.append("search-index.js: WIKI_SEARCH_INDEX must be a non-empty array")
        index = []

    indexed_files: set[str] = set()
    for i, item in enumerate(index):
        if not isinstance(item, dict):
            errors.append(f"search index[{i}] is not an object")
            continue
        for key in ("file", "anchor", "chapter", "title", "text"):
            if key not in item:
                errors.append(f"search index[{i}] missing {key}")
        file_name = str(item.get("file") or "")
        indexed_files.add(file_name)
        if file_name not in ids_by_file:
            errors.append(f"search index[{i}] points to missing file {file_name}")
            continue
        anchor = str(item.get("anchor") or "")
        if anchor and anchor not in ids_by_file[file_name]:
            errors.append(f"search index[{i}] missing anchor {file_name}#{anchor}")
        if not str(item.get("title") or "").strip():
            errors.append(f"search index[{i}] has empty title")
        if not str(item.get("text") or "").strip():
            errors.append(f"search index[{i}] has empty text")

    html_names = {p.name for p in HTML_FILES}
    missing_from_index = sorted(html_names - indexed_files)
    if missing_from_index:
        errors.append("search index missing files: " + ", ".join(missing_from_index))

    wiki_js = (ROOT / "assets" / "wiki.js").read_text(encoding="utf-8")
    if "function storageGet" not in wiki_js or "function storageSet" not in wiki_js:
        errors.append("assets/wiki.js is missing the localStorage try/catch wrapper")
    if wiki_js.count("localStorage.getItem") != 1 or wiki_js.count("localStorage.setItem") != 1:
        errors.append("assets/wiki.js should call localStorage only inside the wrapper")
    if "tooltip.innerHTML" in wiki_js:
        errors.append("assets/wiki.js still assigns tooltip.innerHTML")
    if "titleLower" not in wiki_js or "textLower" not in wiki_js:
        errors.append("assets/wiki.js does not precompute lowercase search fields")
    if "btnGoat.disabled = (n >= 7)" not in wiki_js:
        errors.append("assets/wiki.js does not disable the goat button when n >= 7")
    if "isPlainObject(parsedChecks)" not in wiki_js:
        errors.append("assets/wiki.js does not validate checklist JSON as a plain object")

    bob = html_by_file.get("20-bugout-bag.html", "")
    if "function storageGet" not in bob or "function storageSet" not in bob:
        errors.append("20-bugout-bag.html is missing the localStorage try/catch wrapper")
    if bob.count("localStorage.getItem") != 1 or bob.count("localStorage.setItem") != 1:
        errors.append("20-bugout-bag.html should call localStorage only inside the wrapper")
    if "lists.innerHTML" in bob:
        errors.append("20-bugout-bag.html still assigns lists.innerHTML")
    if "grams > MAX_CUSTOM_GRAMS" not in bob:
        errors.append("20-bugout-bag.html does not enforce max custom grams in JS")
    if "state.custom = []" not in bob:
        errors.append("20-bugout-bag.html reset does not clear state.custom")
    if "applySavedState" not in bob or "isPlainObject(saved)" not in bob:
        errors.append("20-bugout-bag.html does not validate saved JSON before merging state")

    print(f"HTML pages: {len(HTML_FILES)}")
    print(f"Footnote references: {footnote_count}")
    print(f"Bibliography tags: {len(refs)}")
    print(f"Search index entries: {len(index)}")
    print(f"Broken/invalid findings: {len(errors)}")
    if warnings:
        print("Warnings:")
        for w in warnings:
            print(f"  - {w}")
    if errors:
        print("Errors:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print("OK: internal links, anchors, footnotes, search index, CSP, and audit guards")
    return 0


if __name__ == "__main__":
    sys.exit(main())
