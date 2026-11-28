"""Build the multi-page annotated edition.

Sources live in src/. Every page is wrapped in one shell so navigation,
search, theme and annotation controls behave identically everywhere.

    python3 build.py            # build everything that has a source
    python3 build.py --stats    # print measured word counts and page estimates
"""
from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

import book
import figures
import interactives
import solutions
import plates

ROOT = Path(__file__).parent
ASSET_V = str(int(max((ROOT / "assets" / "style.css").stat().st_mtime, (ROOT / "assets" / "book.js").stat().st_mtime, (ROOT / "assets" / "labs.js").stat().st_mtime)))
SRC = ROOT / "src"
TEMPLATES = ROOT / "templates"
WORDS_PER_PAGE = 300

TITLE = "Understanding AI from the Inside"
SUBTITLE = "An annotated edition of the mechanistic interpretability survey"
AUTHOR = "Barez, Wu, Batra, Dominici, Draye, Elazar and 20 co-authors"


def strip_tags(s: str) -> str:
    s = re.sub(r"<svg.*?</svg>", " ", s, flags=re.S)
    s = re.sub(r"<script.*?</script>", " ", s, flags=re.S)
    s = re.sub(r"<style.*?</style>", " ", s, flags=re.S)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def word_count(fragment: str) -> int:
    return len(strip_tags(fragment).split())


def read(cid: str) -> str | None:
    p = SRC / f"{cid}.html"
    if not p.exists():
        return None
    return p.read_text().strip()


def base(prefix: str, extra: str = "") -> str:
    return f"""<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{extra}{TITLE}</title>
<meta name="description" content="{SUBTITLE}: a paragraph-by-paragraph expansion of the 2026 survey of mechanistic interpretability for AI safety, with first-principles annotations and runnable experiments.">
<link rel="stylesheet" href="{prefix}assets/style.css?v={ASSET_V}">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' fill='%23121316'/><path d='M8 22V10h2v5h12v-5h2v12h-2v-5H10v5z' fill='%23f4f1ea'/></svg>">
</head>
<body>
<div class="progress" id="progress"></div>
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <div class="bar">
    <a class="brand" href="{prefix}index.html"><span class="mark" aria-hidden="true"></span>{TITLE}</a>
    <nav class="mainnav" aria-label="Primary">
      <a href="{prefix}book/index.html">Book</a>
      <a href="{prefix}labs/index.html">Labs</a>
      <a href="{prefix}figures/index.html">Figures</a>
      <a href="{prefix}interactive/index.html">Interactive</a>
      <a href="{prefix}atlas/index.html">Atlas</a>
      <a href="{prefix}limits/index.html">Limits</a>
      <a href="{prefix}research/index.html">Research</a>
    </nav>
    <div class="tools">
      <button id="searchbtn" aria-expanded="false" aria-controls="searchbox">Search <kbd>/</kbd></button>
      <button id="annbtn" title="Toggle the annotations (a)" aria-pressed="true">Annotate</button>
      <button id="themebtn" title="Toggle light and dark (t)">◐</button>
      <button id="menubtn" class="only-mobile" aria-expanded="false">Contents</button>
    </div>
  </div>
  <div id="searchbox" role="search" hidden>      <input id="q" type="search" placeholder="Search the chapters, labs and figures…" autocomplete="off" spellcheck="false">
    <div id="results"><p class="hint">Type to search. <kbd>Esc</kbd> closes.</p></div>
  </div>
"""


def sidebar(prefix: str, current: str) -> str:
    out = ['<aside class="sidebar" id="sidebar"><div class="side-in">']
    out.append('<p class="side-label">Contents</p>')
    out.append(f'<a class="side-home" href="{prefix}book/index.html">All parts</a>')
    for part in book.PARTS:
        chs = [c for c in book.CHAPTERS if c["part"] == part["id"]]
        active = any(c["id"] == current for c in chs)
        out.append(f'<details class="side-part"{" open" if active else ""}>')
        out.append(f'<summary><span class="rn">{part["numeral"]}</span>{html.escape(part["title"])}</summary>')
        out.append("<ul>")
        for c in chs:
            cls = ' class="on"' if c["id"] == current else ""
            out.append(f'<li><a href="{prefix}book/{c["id"]}.html"{cls}><span>{c["n"]:02d}</span>{html.escape(c["title"])}</a></li>')
        out.append("</ul></details>")
    out.append("</div></aside>")
    return "\n".join(out)


def footer(prefix: str) -> str:
    return f"""
<footer class="foot">
  <div class="foot-in">
    <div>
      <p class="foot-brand">{TITLE}</p>
      <p class="small">An annotated, multi-page edition of <i>Understanding AI from the Inside: The State of Mechanistic Interpretability for AI Safety</i> (Barez, Wu, et al., arXiv:2611.08438, November 2026). Paragraphs from the paper are quoted or closely paraphrased and set on the left; the annotations are ours.</p>
    </div>
    <div class="foot-cols">
      <div><p class="side-label">Read</p>
        <a href="{prefix}book/index.html">Contents</a>
        <a href="{prefix}book/ch01.html">Chapter 1</a>
        <a href="{prefix}book/ch37.html">What it cannot prove</a>
      </div>
      <div><p class="side-label">Do</p>
        <a href="{prefix}labs/index.html">All labs</a>
        <a href="{prefix}labs/lab01.html">Lab 1</a>
        <a href="{prefix}interactive/index.html">Interactive plates</a>
        <a href="{prefix}assets/metrics.json">Measured stats</a>
      </div>
      <div><p class="side-label">Extend</p>
        <a href="{prefix}limits/index.html">Limitations</a>
        <a href="{prefix}research/index.html">Research programme</a>
        <a href="{prefix}appendix/app-notation.html">Notation</a>
      </div>
    </div>
  </div>
  <p class="colophon small">Set in Iowan Old Style and Inter. Built as static HTML; no tracking, no framework, no build step required to read it. {metrics_line()}</p>
</footer>
"""


_METRICS: dict = {}


def metrics_line() -> str:
    if not _METRICS:
        return ""
    return (f'<span class="mono">{_METRICS["words"]:,} words · '
            f'{_METRICS["pages"]:,} book pages · {_METRICS["chapters"]} chapters · '
            f'{_METRICS["labs"]} labs</span>')


def page(prefix: str, title: str, body: str, *, current: str = "", body_class: str = "",
         sidebar_on: bool = True, extra_head: str = "") -> str:
    side = sidebar(prefix, current) if sidebar_on else ""
    return (base(prefix, f"{html.escape(title)} · ")
            + extra_head
            + f'</header>\n<div class="shell{" noside" if not sidebar_on else ""}">'
            + side
            + f'<main class="sheet {body_class}" id="main">'
            + body
            + "</main></div>"
            + footer(prefix)
            + f'<script src="{prefix}assets/search-index.js"></script>'
            + f'<script src="{prefix}assets/book.js?v={ASSET_V}"></script>'
            + f'<script src="{prefix}assets/labs.js?v={ASSET_V}"></script>'
            + "</body></html>")


# ---------------------------------------------------------------- chapter page

PARA_RE = re.compile(r'<div class="para"', re.I)


def figure_block(name: str, n: int) -> str:
    if name.startswith("p:"):
        title, note, svg = plates.render(name)
    else:
        title, note = figures.caption(name)
        svg = figures.render(name)
    tag = (' <span class="fig-tag">hover to trace</span>'
           if name in {"circuit", "attribution", "induction"} else "")
    return (
        f'<figure class="fig" data-fig="{name}">'
        f'<div class="fig-head"><span class="fig-num">Fig. {n}</span>'
        f'<h4>{html.escape(title)}{tag}</h4>'
        f'<button class="fig-expand" type="button" aria-label="Expand figure" title="Expand">⤢</button></div>'
        f'<div class="fig-body">{svg}</div>'
        f'<figcaption>{html.escape(note)}</figcaption></figure>'
    )


def inject_secondary(src: str, name: str, n: int) -> str:
    block = figure_block(name, n)
    i = src.find("<h2")
    if i < 0:
        idx = -1
        for _ in range(3):
            idx = src.find('<div class="para"', idx + 1)
            if idx < 0:
                break
        i = idx
    if i > 0:
        return src[:i] + "</div>" + block + '<div class="ch-body">' + src[i:]
    return src + block


def chapter_body(cid: str, src: str) -> str:
    c = book.by_id(cid)
    chs = book.CHAPTERS
    i = [x["id"] for x in chs].index(cid)
    prev_c = chs[i - 1] if i > 0 else None
    next_c = chs[i + 1] if i + 1 < len(chs) else None
    lab = book.lab_by_id(c["lab"]) if c.get("lab") else None
    nparas = len(PARA_RE.findall(src))
    words = word_count(src)
    pages = max(1, round(words / WORDS_PER_PAGE))
    part = book.part_of(c["part"])
    out = []
    out.append(f"""
<article class="chapter" id="{cid}">
  <header class="ch-head">
    <p class="eyebrow"><a href="../book/part-{part['id']}.html">Part {part['numeral']} · {html.escape(part['title'])}</a></p>
    <p class="ch-num" aria-hidden="true">{c['n']:02d}</p>
    <h1>{html.escape(c['title'])}</h1>
    <p class="lede">{html.escape(c['lede'])}</p>
    <p class="ch-meta">
      <span>{words:,} words</span><span>≈{pages} pages</span><span>{nparas} annotated paragraphs</span>
      {f'<span><a href="../labs/{lab["id"]}.html">Lab {lab["n"]}</a></span>' if lab else ''}
    </p>
  </header>
  <div class="ch-tools">
    <div class="seg" role="group" aria-label="Layout">
      <button data-view="both" class="on">Paper + notes</button>
      <button data-view="source">Paper only</button>
      <button data-view="notes">Notes only</button>
    </div>
    <p class="small tip">Each block below is one paragraph of the survey (left) and its expansion (right): first principles, context, and what the paragraph does not establish.</p>
  </div>
""")
    base = figures.OVERRIDES.get(cid, figures.PART_FIGURES.get(c["part"], ("transformer", "ladder")))
    prim = plates.name(cid) or base[0]
    sec = base[1]
    if sec and sec != prim:
        src = inject_secondary(src, sec, 2)
    out.append(figure_block(prim, 1))
    if cid in interactives.BY_CHAPTER:
        out.append(interactives.block(interactives.BY_CHAPTER[cid]))
    out.append(src)
    out.append('<nav class="pager" aria-label="Chapter navigation">')
    if prev_c:
        out.append(f'<a class="prev" href="{prev_c["id"]}.html"><span>Previous</span><b>{prev_c["n"]:02d} · {html.escape(prev_c["title"])}</b></a>')
    else:
        out.append(f'<a class="prev" href="part-{part["id"]}.html"><span>Up</span><b>Part {part["numeral"]} · {html.escape(part["title"])}</b></a>')
    if next_c:
        out.append(f'<a class="next" href="{next_c["id"]}.html"><span>Next</span><b>{next_c["n"]:02d} · {html.escape(next_c["title"])}</b></a>')
    out.append("</nav></article>")
    return "".join(out)


# ---------------------------------------------------------------- part pages

def part_body(pid: str) -> str:
    p = book.part_of(pid)
    chs = book.chapters_in(pid)
    chips = "".join(
        f'<li><a href="{c["id"]}.html"><span class="n">{c["n"]:02d}</span>'
        f'<span class="t">{html.escape(c["title"])}</span>'
        f'<span class="d">{html.escape(c["lede"])}</span></a></li>'
        for c in chs
    )
    return f"""
<header class="part-head">
  <p class="eyebrow">Part {p['numeral']}</p>
  <p class="ch-num" aria-hidden="true">{p['numeral']}</p>
  <h1>{html.escape(p['title'])}</h1>
  <p class="lede">{html.escape(p['sub'])}</p>
  <p class="part-blurb">{html.escape(p['blurb'])}</p>
</header>
<ul class="chapter-list">{chips}</ul>
"""


# ---------------------------------------------------------------- contents

def contents_body() -> str:
    out = ['<header class="contents-head"><p class="eyebrow">The book</p><h1>Contents</h1>'            f'<p class="lede">{len(book.CHAPTERS)} chapters in {len(book.PARTS)} parts, plus '
            f'{len(book.LABS)} labs and {len(book.APPENDICES)} appendices. '
            'Every chapter is one page; every paragraph of the survey is annotated in place.</p></header>']
    for p in book.PARTS:
        chs = book.chapters_in(p["id"])
        out.append(f'<section class="toc-part"><div class="toc-head"><p class="eyebrow">Part {p["numeral"]}</p>'
                   f'<h2><a href="part-{p["id"]}.html">{html.escape(p["title"])}</a></h2>'
                   f'<p>{html.escape(p["sub"])}</p></div><ol class="toc-list">')
        for c in chs:
            lab = book.lab_by_id(c["lab"]) if c.get("lab") else None
            out.append(f'<li><a href="{c["id"]}.html"><span class="n">{c["n"]:02d}</span>'
                       f'<span class="t">{html.escape(c["title"])}</span>'
                       f'<span class="g">{html.escape(c["kicker"])}</span>'
                       f'{f"<span class=lab>Lab {lab["n"]}</span>" if lab else ""}</a></li>')
        out.append("</ol></section>")
    out.append('<section class="toc-part"><div class="toc-head"><p class="eyebrow">Apparatus</p><h2>Labs and appendices</h2>'
               '<p>Twenty-eight runnable experiments and the reference material needed to read the claims.</p></div><ol class="toc-list">')
    for l in book.LABS:
        out.append(f'<li><a href="../labs/{l["id"]}.html"><span class="n">L{l["n"]:02d}</span>'
                   f'<span class="t">{html.escape(l["title"])}</span>'
                   f'<span class="g">{html.escape(l["question"])}</span></a></li>')
    for a in book.APPENDICES:
        out.append(f'<li><a href="../appendix/{a["id"]}.html"><span class="n">¶</span>'
                   f'<span class="t">{html.escape(a["title"])}</span>'
                   f'<span class="g">{html.escape(a["kicker"])}</span></a></li>')
    out.append("</ol></section>")
    return "".join(out)


# ---------------------------------------------------------------- search index

def search_entries() -> list[dict]:
    out = []
    for c in book.CHAPTERS:
        frag = read(c["id"])
        if not frag:
            continue
        out.append({
            "t": f'{c["n"]:02d} · {c["title"]}',
            "u": f'book/{c["id"]}.html',
            "k": f'Part {book.part_of(c["part"])["numeral"]} · {c["kicker"]}',
            "s": strip_tags(frag)[:1200],
            "w": [" ".join(c.get("tags", []))],
        })
    for l in book.LABS:
        frag = read(l["id"])
        if not frag:
            continue
        out.append({
            "t": f'Lab {l["n"]} · {l["title"]}',
            "u": f'labs/{l["id"]}.html',
            "k": "Lab · " + l["question"],
            "s": strip_tags(frag)[:1200],
            "w": [l["question"]],
        })
    for a in book.APPENDICES:
        frag = read(a["id"])
        if frag:
            out.append({"t": a["title"], "u": f'appendix/{a["id"]}.html',
                        "k": a["kicker"], "s": strip_tags(frag)[:1200], "w": []})
    return out


# ---------------------------------------------------------------- main build

def build() -> dict:
    for d in ("book", "labs", "appendix", "limits", "research", "atlas", "figures", "assets"):
        (ROOT / d).mkdir(exist_ok=True)

    chapter_words = {}
    built = []
    for c in book.CHAPTERS:
        frag = read(c["id"])
        if not frag:
            continue
        chapter_words[c["id"]] = word_count(frag)
        built.append(c)
        (ROOT / "book" / f'{c["id"]}.html').write_text(
            page("../", c["title"], chapter_body(c["id"], frag), current=c["id"],
                 body_class="chapter-page"))
        chs = [x for x in book.CHAPTERS if x["part"] == c["part"]]
        p = book.part_of(c["part"])
        if c["id"] == chs[0]["id"]:
            (ROOT / "book" / f'part-{p["id"]}.html').write_text(
                page("../", f'Part {p["numeral"]} · {p["title"]}', part_body(p["id"]),
                     current=c["id"], body_class="part-page"))

    (ROOT / "book" / "index.html").write_text(
        page("../", "Contents", contents_body(), current="", body_class="contents-page"))

    lab_words = {}
    for l in book.LABS:
        frag = read(l["id"])
        if not frag:
            continue
        lab_words[l["id"]] = word_count(frag)
        (ROOT / "labs" / f'{l["id"]}.html').write_text(
            page("../", f'Lab {l["n"]} · {l["title"]}', lab_page(l, frag),
                 current="", body_class="lab-page"))

    for a in book.APPENDICES:
        frag = read(a["id"])
        if frag:
            (ROOT / "appendix" / f'{a["id"]}.html').write_text(
                page("../", a["title"], appendix_page(a, frag), current="", body_class="appendix-page"))

    total_ch = sum(chapter_words.values())
    total_lab = sum(lab_words.values())
    extra = 0
    for slug in ("limits", "research", "atlas"):
        frag = read(slug)
        if frag:
            extra += word_count(frag)
    for a in book.APPENDICES:
        frag = read(a["id"])
        if frag:
            extra += word_count(frag)
    metrics = {
        "chapters": len(built),
        "labs": len(lab_words),
        "chapter_words": total_ch,
        "lab_words": total_lab,
        "extra_words": extra,
        "words": total_ch + total_lab + extra,
        "pages": round((total_ch + total_lab + extra) / WORDS_PER_PAGE),
        "per_chapter": chapter_words,
    }
    _METRICS.update(metrics)
    (ROOT / "assets" / "metrics.json").write_text(json.dumps(metrics, indent=2))
    (ROOT / "assets" / "search-index.js").write_text(
        "window.MI_SEARCH=" + json.dumps(search_entries(), ensure_ascii=False) + ";\n")

    if (ROOT / "labs").joinpath("index.html").exists():
        pass
    render_landing(metrics)
    render_labs_index()
    render_section_pages()
    render_figures_index()
    render_interactive_index()
    return metrics


def lab_page(l: dict, frag: str) -> str:
    frag = solutions.with_solution(l["id"], frag)
    lab = book.LABS
    i = [x["id"] for x in lab].index(l["id"])
    prev_l = lab[i - 1] if i > 0 else None
    next_l = lab[i + 1] if i + 1 < len(lab) else None
    words = word_count(frag)
    out = [f"""
<article class="lab">
  <header class="ch-head">
    <p class="eyebrow">Lab {l['n']:02d} · {html.escape(l['question'])}</p>
    <p class="ch-num" aria-hidden="true">L{l['n']:02d}</p>
    <h1>{html.escape(l['title'])}</h1>
    <p class="lede">{html.escape(l['lede'])}</p>
    <p class="ch-meta"><span>{words:,} words</span><span>≈{max(1, round(words / WORDS_PER_PAGE))} pages</span><span>runnable on Kaggle, Colab or one GPU</span></p>
  </header>
  <div class="ch-body">{frag}</div>
  <nav class="pager">"""]
    if prev_l:
        out.append(f'<a class="prev" href="{prev_l["id"]}.html"><span>Previous lab</span><b>{prev_l["n"]:02d} · {html.escape(prev_l["title"])}</b></a>')
    out.append('<a class="up" href="index.html"><span>All labs</span><b>Lab index</b></a>')
    if next_l:
        out.append(f'<a class="next" href="{next_l["id"]}.html"><span>Next lab</span><b>{next_l["n"]:02d} · {html.escape(next_l["title"])}</b></a>')
    out.append("</nav></article>")
    return "".join(out)


def appendix_page(a: dict, frag: str) -> str:
    return (f'<article class="appendix"><header class="ch-head"><p class="eyebrow">{html.escape(a["kicker"])}</p>'
            f'<h1>{html.escape(a["title"])}</h1></header><div class="ch-body">{frag}</div>'
            f'<nav class="pager"><a class="up" href="../book/index.html"><span>Up</span><b>Contents</b></a></nav></article>')


def landing_parts() -> str:
    out = ['<div class="partgrid">']
    for p in book.PARTS:
        chs = book.chapters_in(p["id"])
        items = "".join(f'<li><span>{c["n"]:02d}</span>{html.escape(c["title"])}</li>' for c in chs[:4])
        more = f'<li><span>+</span>{len(chs) - 4} more</li>' if len(chs) > 4 else ""
        out.append(f'<a class="partcard" href="book/part-{p["id"]}.html"><span class="rn">Part {p["numeral"]}</span>'
                   f'<h3>{html.escape(p["title"])}</h3><p>{html.escape(p["sub"])}</p>'
                   f'<ul>{items}{more}</ul></a>')
    out.append("</div>")
    return "".join(out)


def render_landing(metrics: dict) -> None:
    tpl = (TEMPLATES / "index.html").read_text()
    # counts that the template can cite; all measured
    tpl = tpl.replace("{{PAGES}}", f'{metrics["pages"]:,}')
    tpl = tpl.replace("{{WORDS}}", f'{metrics["words"]:,}')
    tpl = tpl.replace("{{CHAPTERS}}", str(metrics["chapters"]))
    tpl = tpl.replace("{{LABS}}", str(metrics["labs"]))
    tpl = tpl.replace("{{PARTS}}", landing_parts())
    tpl = tpl.replace("{{HERO}}", figure_block("hero", 1))
    strip = []
    for name, cid in (("induction", "ch49"), ("ablation", "ch49"), ("monitor", "ch70")):
        c = book.by_id(cid)
        title, note = figures.caption(name)
        strip.append(
            f'<li class="plate-card"><a href="book/{cid}.html"><div class="plate-body">{figures.render(name)}</div>'
            f'<div class="plate-meta"><h3>{html.escape(title)}</h3><p>{html.escape(note)}</p>'
            f'<span class="small">Chapter {c["n"]} · {html.escape(c["title"])}</span></div></a></li>')
    tpl = tpl.replace("{{PLATES}}", "".join(strip))
    (ROOT / "index.html").write_text(
        base("")
        + "</header>\n"
        + tpl
        + '<script src="assets/search-index.js"></script><script src="assets/book.js"></script></body></html>')


def render_labs_index() -> None:
    rows = []
    for l in book.LABS:
        built = (ROOT / "labs" / f'{l["id"]}.html').exists()
        rows.append(
            f'<li class="lab-card{" todo" if not built else ""}"><a href="{l["id"]}.html">'
            f'<p class="eyebrow">Lab {l["n"]:02d}</p><h3>{html.escape(l["title"])}</h3>'
            f'<p class="q">{html.escape(l["question"])}</p><p class="small">{html.escape(l["lede"])}</p>'
            f'<p class="lab-meta">{"Runnable" if built else "In preparation"} · Python · PyTorch</p></a></li>')
    body = f"""
<header class="part-head"><p class="eyebrow">The apparatus</p><h1>Labs</h1>
<p class="lede">Twenty-eight experiments that produce the numbers this book cites. Each lab states a question, a hypothesis, the apparatus, the protocol, the result, and the condition under which the result would be wrong.</p>
<p class="part-blurb">Everything runs on a free Kaggle notebook (two CPU cores, 16 GB RAM, 30 GPU-hours a week) or a single consumer GPU. Where a public dataset is needed, the lab gives the Kaggle search and the exact columns; where the phenomenon is synthetic, the lab generates its data so the result is reproducible without a download.</p></header>
<ul class="lab-grid">{''.join(rows)}</ul>
"""
    (ROOT / "labs" / "index.html").write_text(
        page("../", "Labs", body, body_class="labs-page"))


def render_figures_index() -> None:
    cards = []
    for name, (title, note, _) in figures.FIGURES.items():
        c = figures.chapter_for(name)
        href = f'../book/{c["id"]}.html' if c else "../book/index.html"
        where = f'Chapter {c["n"]:02d} · {html.escape(c["title"])}' if c else "The book"
        cards.append(
            f'<li class="plate-card"><a href="{href}">'
            f'<div class="plate-body">{figures.render(name)}</div>'
            f'<div class="plate-meta"><h3>{html.escape(title)}</h3>'
            f'<p>{html.escape(note)}</p><span class="small">{where}</span></div></a></li>'
        )
    for cid in plates.PLATES:
        key = "p:" + cid
        title, note, svg = plates.render(key)
        c = plates.chapter_for(key)
        href = f'../book/{c["id"]}.html' if c else "../book/index.html"
        where = f'Chapter {c["n"]:02d} · {html.escape(c["title"])}' if c else "The book"
        cards.append(
            f'<li class="plate-card"><a href="{href}">'
            f'<div class="plate-body">{svg}</div>'
            f'<div class="plate-meta"><h3>{html.escape(title)}</h3>'
            f'<p>{html.escape(note)}</p><span class="small">{where}</span></div></a></li>'
        )
    body = f"""
<header class="part-head"><p class="eyebrow">The plates</p><h1>Figures</h1>
<p class="lede">{len(figures.FIGURES) + len(plates.PLATES)} diagrams drawn from the argument rather than beside it: every plate is generated from the same numbers and definitions the chapters use, and it inherits the palette in light and dark mode.</p>
<p class="part-blurb">Each chapter opens with one plate and carries a second where the argument turns. Click a plate to read the chapter it belongs to; use the expand control on any figure to see it full screen.</p></header>
<ul class="plate-grid">{''.join(cards)}</ul>
"""
    (ROOT / "figures" / "index.html").write_text(
        page("../", "Figures", body, body_class="figures-page"))


def render_interactive_index() -> None:
    body = (f'<article class="section-page"><header class="ch-head">'
            f'<p class="eyebrow">The interactive plates</p><h1>Move the mechanism</h1>'
            f'<p class="lede">Five diagrams you can drive: a head-by-head attention grid, the measured '
            f'superposition sweep, a dictionary threshold, a circuit you can ablate, and a lens you can '
            f'push through the layers. Measured plates use the same numbers as the chapters; illustrative '
            f'ones are additive toys and say so.</p></header><div class="ch-body">'
            + "".join(interactives.block(d) for d in interactives.DEMOS)
            + '</div></article>')
    (ROOT / "interactive").mkdir(exist_ok=True)
    (ROOT / "interactive" / "index.html").write_text(
        page("../", "Interactive", body, body_class="section-page"))


def render_section_pages() -> None:
    """Limitations and research are built from src when present; otherwise a stub."""
    for slug, title, eyebrow, lede in [
        ("atlas", "Atlas of methods", "The map, filterable",
         "Every method family in the survey, what claim it can carry, what it costs, and how it fails — in one table you can filter by question."),
        ("limits", "What this cannot prove", "Part X · The edge of the map",
         "The negative space of mechanistic interpretability: underdetermination, proxy fidelity, ontology, scale, adversarial robustness, and the missing completeness theorem."),
        ("research", "A research programme", "Part XI · Ten experiments",
         "Ten open problems converted into proposals, each with an apparatus, a falsification condition and — where one machine could produce it — a measured result."),
    ]:
        frag = read(slug)
        if frag:
            body = f'<article class="section-page"><header class="ch-head"><p class="eyebrow">{eyebrow}</p><h1>{title}</h1><p class="lede">{lede}</p></header><div class="ch-body">{frag}</div></article>'
        else:
            body = f'<article class="section-page"><header class="ch-head"><p class="eyebrow">{eyebrow}</p><h1>{title}</h1><p class="lede">{lede}</p></header><div class="ch-body"><p class="pending">This section is written after the book is built and verified.</p></div></article>'
        (ROOT / slug / "index.html").write_text(page("../", title, body, body_class="section-page"))


if __name__ == "__main__":
    m = build()
    if "--stats" in sys.argv:
        for cid, w in m["per_chapter"].items():
            print(f"{cid}  {w:>6,} words  {round(w / WORDS_PER_PAGE):>4} pp")
        print(f"\n{m['chapters']} chapters · {m['labs']} labs · "
              f"{m['words']:,} words · ~{m['pages']:,} pages")
