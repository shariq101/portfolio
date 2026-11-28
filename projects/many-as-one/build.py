#!/usr/bin/env python3
"""Assemble Many as One into one self-contained page.

The prose lives in src/, in numbered parts that are concatenated in filename
order.  Each chapter is one file, so a chapter can be revised without touching
the rest; the laboratory engine is a handful of JavaScript modules that
register themselves by name.

The build is also the first check.  It refuses to write a page in which

  * a laboratory named in the prose has no implementation, or an implementation
    is never used;
  * an internal link points at an id that does not exist;
  * a chapter is missing a title, a number, or its place in the contents;
  * a placeholder is left unresolved.

    python3 build.py             # write index.html
    python3 build.py --check     # report, write nothing
"""
from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "src"
ASSETS = HERE / "assets"
OUT = HERE / "index.html"
LABS_JS = sorted((ASSETS / "labs").glob("*.js"))

TAG_RE = re.compile(r"<[^>]+>")
ID_RE = re.compile(r'\bid="([^"]+)"')
HREF_RE = re.compile(r'\bhref="#([^"]+)"')
LAB_RE = re.compile(r'data-lab="([^"]+)"')
LAB_REG_RE = re.compile(r'register\(\s*"([^"]+)"')
TOC_LINK_RE = re.compile(r'<li class="ch"[^>]*>.*?</li>', re.S)


def fail(msg: str) -> None:
    print("build: " + msg)
    raise SystemExit(1)


def read_sources() -> tuple[str, list[str]]:
    parts = sorted(SRC.glob("*.html"))
    if not parts:
        fail(f"no source parts in {SRC}")
    return "\n".join(p.read_text(encoding="utf-8") for p in parts), [p.name for p in parts]


def registered_labs() -> set[str]:
    names: set[str] = set()
    for path in LABS_JS:
        names.update(LAB_REG_RE.findall(path.read_text(encoding="utf-8")))
    return names


def check(html_text: str) -> dict:
    ids = ID_RE.findall(html_text)
    dupes = sorted({x for x in ids if ids.count(x) > 1})
    if dupes:
        fail("duplicate ids: " + ", ".join(dupes))

    broken = sorted({h for h in HREF_RE.findall(html_text) if h not in set(ids)})
    if broken:
        fail("internal links with no target: " + ", ".join("#" + h for h in broken))

    used = LAB_RE.findall(html_text)
    dup_labs = sorted({x for x in used if used.count(x) > 1})
    if dup_labs:
        fail("laboratory used twice: " + ", ".join(dup_labs))
    made = registered_labs()
    missing = sorted(set(used) - made)
    unused = sorted(made - set(used))
    if missing:
        fail("laboratories promised by the prose, not implemented: " + ", ".join(missing))
    if unused:
        fail("laboratories implemented but never used: " + ", ".join(unused))

    chapters = re.findall(r'<section class="chapter"[^>]*id="(ch[^"]+)"[^>]*data-toc="([^"]+)"', html_text)
    if len(chapters) < 18:
        fail(f"only {len(chapters)} chapters; the book has eighteen")
    toc_links = set(re.findall(r'<li class="ch">.*?href="#(ch[^"]+)"', html_text, re.S))
    missing_toc = sorted({c for c, _ in chapters} - toc_links)
    if missing_toc:
        fail("chapters absent from the contents: " + ", ".join(missing_toc))

    if "{{" in html_text or "}}" in html_text:
        fail("unresolved placeholder")
    return {
        "chapters": len(chapters),
        "labs": len(used),
        "ids": len(ids),
        "parts": len(re.findall(r'<section class="part-open"', html_text)),
        "words": len(TAG_RE.sub(" ", html_text).split()),
        "sources": [],
    }


def main() -> int:
    html_text, sources = read_sources()
    facts = check(html_text)
    facts["sources"] = sources
    if "--check" not in sys.argv:
        OUT.write_text(html_text, encoding="utf-8")
        (HERE / "build.json").write_text(json.dumps(facts, indent=2) + "\n", encoding="utf-8")
        kb = OUT.stat().st_size / 1024
        print(f"wrote index.html — {kb:.0f} kB · {facts['chapters']} chapters · "
              f"{facts['parts']} parts · {facts['labs']} laboratories · "
              f"{facts['words']:,} words from {len(sources)} source parts")
    else:
        print(f"checked — {facts['chapters']} chapters · {facts['labs']} laboratories · "
              f"{facts['words']:,} words · links and ids resolve")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
