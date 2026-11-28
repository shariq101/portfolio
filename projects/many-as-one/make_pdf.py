#!/usr/bin/env python3
"""Render Many as One to an A5 PDF with ReportLab.

The HTML remains the source of truth.  This renderer understands the small,
deliberate vocabulary of the book's markup: chapters, part openers, dialogues,
boxes, exercises, glossaries, and the paper protocols that replace the
laboratories in print.  It does not try to be a browser; it is a typesetter
that has read this book.

    python3 build.py
    python3 make_pdf.py                 # writes many-as-one.pdf

ReportLab is already present in the environment.  No system libraries, no
network, and no browser are required.
"""
from __future__ import annotations

import argparse
import html
import importlib.util
import os
import random
import re
import shutil
import sys
from html.parser import HTMLParser
from pathlib import Path

# ReportLab is installed for the project's Python 3.14.  If the caller's
# `python3` is a different interpreter, re-exec with the one that has it rather
# than failing with a bare import error.
if importlib.util.find_spec("reportlab") is None:
    alt = shutil.which("python3.14")
    if alt and os.path.realpath(alt) != os.path.realpath(sys.executable):
        os.execv(alt, [alt, *sys.argv])
    print("make_pdf: ReportLab is not installed for this Python; use python3.14",
          file=sys.stderr)
    raise SystemExit(1)

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.pagesizes import A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate,
    CondPageBreak,
    Flowable,
    Frame,
    HRFlowable,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "index.html"

# ---------------------------------------------------------------------------
# palette and page geometry
# ---------------------------------------------------------------------------
INK = colors.HexColor("#191510")
SOFT = colors.HexColor("#4c4438")
MUTED = colors.HexColor("#7d715f")
INDIGO = colors.HexColor("#2b3d6b")
INDIGO_LIGHT = colors.HexColor("#6d87c6")
TEAL = colors.HexColor("#23625a")
VERMILION = colors.HexColor("#a8432c")
GOLD = colors.HexColor("#9c7628")
PAPER = colors.HexColor("#fbf8f0")
CREAM = colors.HexColor("#f7f3e8")
RULE = colors.HexColor("#cfc5b1")
NAVY = colors.HexColor("#111a33")

PAGE_W, PAGE_H = A5
ML, MR, MT, MB = 44, 42, 48, 46
CONTENT_W = PAGE_W - ML - MR
CONTENT_H = PAGE_H - MT - MB

# ---------------------------------------------------------------------------
# styles
# ---------------------------------------------------------------------------
def S(name: str, **kw) -> ParagraphStyle:
    base = dict(fontName="Times-Roman", fontSize=9.6, leading=13.5, textColor=INK)
    base.update(kw)
    return ParagraphStyle(name, **base)


BODY = S("body", alignment=TA_JUSTIFY, spaceAfter=5.5)
FIRST = S("first", parent=BODY)
LEDE = S("lede", fontName="Times-Italic", fontSize=11.2, leading=15.4, textColor=INDIGO, spaceAfter=9)
SMALL = S("small", fontName="Helvetica", fontSize=7.2, leading=10.4, textColor=MUTED)
KICKER = S("kicker", fontName="Helvetica-Bold", fontSize=6.8, leading=9,
           textColor=VERMILION, spaceAfter=3)
H1 = S("h1", fontName="Times-Roman", fontSize=23, leading=26, textColor=INDIGO, spaceAfter=6)
H1_SMALL = S("h1s", fontName="Times-Roman", fontSize=19, leading=22, textColor=INDIGO, spaceAfter=5)
H2 = S("h2", fontName="Times-Roman", fontSize=14, leading=17, textColor=INDIGO,
       spaceBefore=14, spaceAfter=5, keepWithNext=1)
H3 = S("h3", fontName="Helvetica-Bold", fontSize=8.2, leading=11, textColor=TEAL,
       spaceBefore=10, spaceAfter=3, keepWithNext=1)
DEK = S("dek", fontName="Times-Italic", fontSize=10.2, leading=14, textColor=SOFT, spaceAfter=7)
META = S("meta", fontName="Helvetica", fontSize=6.9, leading=9.6, textColor=MUTED, spaceAfter=6)
CHNUM = S("chnum", fontName="Helvetica-Bold", fontSize=30, leading=30,
          textColor=VERMILION, spaceAfter=2)
ROMAN = S("roman", fontName="Times-Roman", fontSize=60, leading=62, textColor=INDIGO_LIGHT,
          spaceBefore=28, spaceAfter=8)
PART_TITLE = S("part", fontName="Times-Roman", fontSize=30, leading=33, textColor=INDIGO,
               spaceAfter=8)
QUOTE = S("quote", fontName="Times-Italic", fontSize=10.4, leading=14.5, textColor=INDIGO,
          leftIndent=14, borderPadding=5, borderWidth=0, spaceBefore=6, spaceAfter=8)
EPI = S("epi", parent=QUOTE, fontSize=9.8, textColor=SOFT)
DIALOG = S("dialog", fontSize=9.3, leading=13.1, leftIndent=10, spaceAfter=2.5, textColor=INK)
DIALOG_LAST = S("dialoglast", parent=DIALOG, spaceAfter=8)
BOX = S("box", fontSize=8.7, leading=12.2, alignment=TA_JUSTIFY, spaceAfter=4)
BOX_LAST = S("boxlast", parent=BOX, spaceAfter=0)
BULLET = S("bullet", fontSize=9.4, leading=13.0, leftIndent=15, bulletIndent=0, spaceAfter=3)
EX = S("ex", fontSize=9.2, leading=12.8, leftIndent=18, bulletIndent=0, spaceAfter=2)
ANS = S("ans", fontName="Times-Italic", fontSize=8.3, leading=11.0, textColor=MUTED,
        leftIndent=18, spaceAfter=5)
TOC0 = S("toc0", fontName="Helvetica-Bold", fontSize=7.8, leading=11, textColor=INDIGO,
         spaceBefore=7, spaceAfter=1)
TOC1 = S("toc1", fontSize=9.2, leading=12.2, leftIndent=13, firstLineIndent=-13,
         spaceAfter=0.6)
TOCP = S("tocp", fontName="Helvetica", fontSize=8, leading=12, textColor=MUTED,
         alignment=2)
COVER_TITLE = S("ct", fontName="Times-Roman", fontSize=44, leading=45, textColor=colors.HexColor("#f7f0df"))
COVER_SUB = S("cs", fontName="Times-Roman", fontSize=12.2, leading=17, textColor=colors.HexColor("#ded4c0"))
COVER_KICK = S("ck", fontName="Helvetica-Bold", fontSize=6.6, leading=9,
               textColor=colors.HexColor("#c9a45c"))
COVER_CREDIT = S("cc", fontName="Helvetica", fontSize=6.4, leading=9,
                 textColor=colors.HexColor("#b8ae99"))


# ---------------------------------------------------------------------------
# tiny DOM
# ---------------------------------------------------------------------------
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
        "meta", "param", "source", "track", "wbr"}


class Node:
    __slots__ = ("tag", "attrs", "children", "parent")

    def __init__(self, tag: str, attrs=None, parent=None):
        self.tag = tag
        self.attrs = dict(attrs or [])
        self.children: list = []
        self.parent = parent

    def __repr__(self):
        return f"<{self.tag}>"


class Builder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        node = Node(tag, attrs, self.stack[-1])
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        tag = tag.lower()
        node = Node(tag, attrs, self.stack[-1])
        self.stack[-1].children.append(node)

    def handle_endtag(self, tag):
        tag = tag.lower()
        while len(self.stack) > 1:
            if self.stack[-1].tag == tag:
                self.stack.pop()
                return
            self.stack.pop()

    def handle_data(self, data):
        if data:
            self.stack[-1].children.append(data)


def classes(node: Node) -> set[str]:
    return set((node.attrs.get("class") or "").split())


def walk(node: Node):
    for child in node.children:
        if isinstance(child, Node):
            yield child
            yield from walk(child)


def find_all(node: Node, tag: str | None = None, cls: str | None = None) -> list[Node]:
    out = []
    for child in walk(node):
        if tag is not None and child.tag != tag:
            continue
        if cls is not None and cls not in classes(child):
            continue
        out.append(child)
    return out


def find_first(node: Node, tag: str | None = None, cls: str | None = None) -> Node | None:
    for child in walk(node):
        if tag is not None and child.tag != tag:
            continue
        if cls is not None and cls not in classes(child):
            continue
        return child
    return None


def plain(node: Node | str) -> str:
    if isinstance(node, str):
        return node
    return "".join(plain(c) for c in node.children)


SYMBOLS = {
    "\u2192": "->", "\u2190": "<-", "\u2265": ">=", "\u2264": "<=", "\u2248": "~",
    "\u00d7": "x", "\u2212": "-", "\u2211": "sum", "\u221a": "sqrt", "\u221e": "inf",
    "\u2208": " in ", "\u03bb": "lambda", "\u03b8": "theta", "\u03c4": "tau",
    "\u03c0": "pi", "\u03bc": "mu", "\u03c3": "sigma", "\u03b1": "alpha",
    "\u03b2": "beta", "\u03b3": "gamma", "\u03b4": "delta", "\u03b5": "epsilon",
    "\u0394": "Delta", "\u03a3": "Sigma", "\U0001d53c": "E", "\u221d": "prop",
    "\u2026": "...", "\u00a0": " ",
}
SUB = str.maketrans("0123456789", "0123456789")
SUP = str.maketrans("0123456789", "0123456789")


def normalize(s: str) -> str:
    for a, b in SYMBOLS.items():
        s = s.replace(a, b)
    s = re.sub(r"[ \t\r\n]+", " ", s)
    return s.strip()


def esc(s: str) -> str:
    return html.escape(s, quote=False)


def inline(node: Node) -> str:
    parts: list[str] = []
    for child in node.children:
        if isinstance(child, str):
            parts.append(esc(normalize(child)))
            continue
        tag = child.tag
        inner = inline(child)
        if tag in ("i", "em"):
            parts.append(f"<i>{inner}</i>")
        elif tag in ("b", "strong"):
            parts.append(f"<b>{inner}</b>")
        elif tag == "code":
            parts.append(f'<font face="Courier">{inner}</font>')
        elif tag == "sub":
            parts.append(f"<sub>{inner}</sub>")
        elif tag == "sup":
            parts.append(f"<super>{inner}</super>")
        elif tag == "br":
            parts.append("<br/>")
        elif tag == "a":
            parts.append(inner)
        else:
            parts.append(inner)
    return normalize("".join(parts))


def inline_without(node: Node, skip_cls: str) -> str:
    parts: list[str] = []
    for child in node.children:
        if isinstance(child, str):
            parts.append(esc(normalize(child)))
            continue
        if skip_cls in classes(child):
            continue
        parts.append(inline(child))
    return normalize("".join(parts))


def P(node_or_text, style) -> Paragraph:
    if isinstance(node_or_text, Node):
        txt = inline(node_or_text)
    else:
        txt = esc(normalize(str(node_or_text)))
    return Paragraph(txt or " ", style)


# ---------------------------------------------------------------------------
# custom flowables
# ---------------------------------------------------------------------------
class RuledLines(Flowable):
    def __init__(self, width: float, rows: int = 4, gap: float = 13):
        self.width = width
        self.rows = rows
        self.gap = gap
        self.height = rows * gap

    def wrap(self, availWidth, availHeight):
        self.width = availWidth
        return availWidth, self.height

    def draw(self):
        c = self.canv
        c.saveState()
        c.setStrokeColor(RULE)
        c.setLineWidth(0.5)
        for i in range(1, self.rows + 1):
            y = self.height - i * self.gap
            c.line(0, y, self.width, y)
        c.restoreState()


PAGES: dict[str, int] = {}


class PageMarker(Flowable):
    """Record the physical page on which a section's heading is drawn."""

    def __init__(self, key: str):
        self.key = key
        self.width = 0
        self.height = 0

    def wrap(self, aw, ah):
        return 0, 0

    def draw(self):
        PAGES[self.key] = self.canv.getPageNumber()


class Mark(Flowable):
    """A zero-height flowable that records the current chapter for the header."""

    def __init__(self, text: str):
        self.text = text
        self.width = 0
        self.height = 0

    def wrap(self, aw, ah):
        return 0, 0

    def draw(self):
        self.canv._book_chapter = self.text


# ---------------------------------------------------------------------------
# render helpers
# ---------------------------------------------------------------------------
def box(flowables: list, accent=GOLD) -> Table:
    t = Table([[flowables]], colWidths=[CONTENT_W])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PAPER),
        ("BOX", (0, 0), (-1, -1), 0.35, RULE),
        ("LINEBEFORE", (0, 0), (0, -1), 2.0, accent),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    return t


def hr(width=CONTENT_W, color=RULE, thickness=0.5, space=4) -> HRFlowable:
    return HRFlowable(width=width, thickness=thickness, color=color,
                      spaceBefore=space, spaceAfter=space)


def render_dialogue(node: Node, story: list):
    for p in find_all(node, "p"):
        who = find_first(p, cls="who")
        say = find_first(p, cls="say")
        if who is None or say is None:
            continue
        name = plain(who).strip().upper()
        color = "#6d87c6"
        if name.lower() == "echo":
            color = "#a8432c"
        elif name.lower() == "keeper":
            color = "#9c7628"
        txt = (f'<font name="Helvetica-Bold" size="6.8" color="{color}">{esc(name)}</font>'
               f'<br/>{inline(say)}')
        story.append(Paragraph(txt, DIALOG))
    story.append(Spacer(1, 4))


def render_glossary(node: Node, story: list):
    rows = []
    for row in find_all(node, "div"):
        dt = find_first(row, "dt")
        dd = find_first(row, "dd")
        if dt is not None and dd is not None:
            rows.append([P(dt, S("dt", fontName="Helvetica-Bold", fontSize=7.8, leading=10.6,
                                 textColor=INDIGO)),
                         P(dd, S("dd", fontSize=8.4, leading=11.6, textColor=SOFT))])
    if not rows:
        return
    t = Table(rows, colWidths=[88, CONTENT_W - 88], repeatRows=0)
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -2), 0.25, RULE),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    story.append(t)


def render_cast(node: Node, story: list):
    for card in find_all(node, "div"):
        if card is node:
            continue
        role = find_first(card, cls="role")
        h4 = find_first(card, "h4")
        p = find_first(card, "p")
        if h4 is None:
            continue
        if role is not None:
            story.append(P(plain(role).upper(), S("role", fontName="Helvetica-Bold",
                                                  fontSize=6.4, leading=9, textColor=VERMILION)))
        story.append(P(h4, S("castname", fontName="Times-Roman", fontSize=13, leading=15,
                              textColor=INDIGO, spaceAfter=2)))
        if p is not None:
            story.append(P(p, BODY))
    story.append(Spacer(1, 4))


def render_list(node: Node, story: list, exercises=False):
    items = [c for c in node.children if isinstance(c, Node) and c.tag == "li"]
    for i, li in enumerate(items, 1):
        if exercises:
            grade = "C" if "c" in classes(li) else "J" if "j" in classes(li) else "D"
            txt = inline_without(li, "ans")
            story.append(Paragraph(txt, EX, bulletText=f"{grade}{i}"))
            ans = find_first(li, cls="ans")
            if ans is not None:
                story.append(P(ans, ANS))
        else:
            story.append(Paragraph(inline(li), BULLET, bulletText="•"))


def render_lab(node: Node, story: list):
    block: list = []
    lab_no = find_first(node, cls="lab-no")
    h3 = find_first(node, "h3")
    sub = find_first(node, cls="lab-sub")
    block.append(hr(color=RULE, space=8))
    if lab_no is not None:
        block.append(P(plain(lab_no), KICKER))
    if h3 is not None:
        block.append(P(h3, S("labtitle", fontName="Times-Roman", fontSize=13.2, leading=16,
                              textColor=VERMILION, spaceAfter=2)))
    if sub is not None:
        block.append(P(sub, S("labsub", fontName="Times-Italic", fontSize=8.6, leading=11.8,
                               textColor=SOFT, spaceAfter=6)))
    print_box = find_first(node, cls="lab-print")
    if print_box is not None:
        for child in print_box.children:
            if not isinstance(child, Node):
                continue
            if child.tag == "p":
                if "lp-head" in classes(child):
                    block.append(P(child, KICKER))
                else:
                    block.append(P(child, S("labp", fontSize=8.6, leading=12.2, spaceAfter=4)))
            elif child.tag == "div" and "lines" in classes(child):
                block.append(RuledLines(CONTENT_W))
    block.append(Spacer(1, 6))
    if block:
        story.append(KeepTogether(block))


def render_blocks(node: Node, story: list, ctx: dict):
    for child in node.children:
        if isinstance(child, str):
            if child.strip():
                story.append(P(child, BODY))
            continue
        tag = child.tag
        cls = classes(child)
        if tag == "p":
            if "lede" in cls:
                story.append(P(child, LEDE))
            elif "meta" in cls:
                story.append(P(child, META))
            elif "epi" in cls:
                story.append(P(child, EPI))
            elif "smalldots" in cls:
                story.append(P(child, SMALL))
            else:
                story.append(P(child, BODY))
        elif tag == "h1":
            story.append(P(child, H1_SMALL))
        elif tag == "h2":
            story.append(P(child, H2))
        elif tag == "h3":
            story.append(P(child, H3))
        elif tag == "blockquote":
            story.append(hr(color=GOLD, thickness=0.8, space=5))
            story.append(P(child, QUOTE))
        elif tag == "ol":
            render_list(child, story, exercises=("exlist" in cls))
        elif tag == "ul":
            render_list(child, story)
        elif tag == "div":
            if "dialogue" in cls:
                render_dialogue(child, story)
            elif "glossary" in cls:
                render_glossary(child, story)
            elif "cast" in cls:
                render_cast(child, story)
            elif cls & {"mathbox", "paperbox", "aside-box"}:
                inner: list = []
                render_blocks(child, inner, ctx)
                accent = TEAL if "mathbox" in cls else VERMILION if "paperbox" in cls else GOLD
                if inner:
                    story.append(box(inner, accent))
                    story.append(Spacer(1, 4))
            elif "two" in cls or "cols" in cls:
                for sub in child.children:
                    if isinstance(sub, Node):
                        render_blocks(sub, story, ctx)
            elif "inside" in cls:
                continue
            elif "lab" in cls:
                render_lab(child, story)
            elif "lab-head" in cls or "lab-stage" in cls or "lab-body" in cls or "lab-note" in cls:
                continue
            else:
                render_blocks(child, story, ctx)
        elif tag == "span":
            if "label" in cls:
                story.append(P(plain(child).upper(), KICKER))
            else:
                story.append(P(child, BODY))
        elif tag == "hr":
            story.append(hr())
        elif tag == "table":
            continue


def chapter_title(node: Node) -> tuple[str, str]:
    num = find_first(node, cls="chnum")
    h1 = find_first(node, "h1")
    return (plain(num).strip() if num else "",
            plain(h1).strip() if h1 else "Untitled")


def render_part(node: Node, story: list):
    story.append(CondPageBreak(CONTENT_H - 6))
    story.append(PageMarker(node.attrs.get("id", "")))
    kicker = find_first(node, cls="kicker")
    roman = find_first(node, cls="roman")
    title = find_first(node, "h2")
    epi = find_first(node, "p", cls="epi")
    if kicker is not None:
        story.append(P(plain(kicker).upper(), KICKER))
    if roman is not None:
        story.append(P(roman, ROMAN))
    if title is not None:
        tp = P(title, PART_TITLE)
        part_name = plain(kicker).strip() if kicker else "Part"
        tp.toc_entry = (0, f"{part_name} · {plain(title).strip()}")
        story.append(tp)
    if epi is not None:
        story.append(P(epi, EPI))
    intro = None
    for p in find_all(node, "p"):
        if "epi" not in classes(p) and p.parent is node:
            intro = p
            break
    if intro is not None:
        story.append(P(intro, BODY))


def render_chapter(node: Node, story: list):
    story.append(CondPageBreak(CONTENT_H - 6))
    story.append(PageMarker(node.attrs.get("id", "")))
    num, title = chapter_title(node)
    kicker = find_first(node, cls="kicker")
    dek = find_first(node, cls="dek")
    meta = find_first(node, cls="meta")
    story.append(Mark(title))
    if num:
        story.append(P(num, CHNUM))
    if kicker is not None:
        story.append(P(plain(kicker).upper(), KICKER))
    hp = P(title, H1)
    hp.toc_entry = (1, f"{num} · {title}" if num else title)
    story.append(hp)
    if dek is not None:
        story.append(P(dek, DEK))
    if meta is not None:
        story.append(P(meta, META))
    story.append(hr(color=RULE, space=2))
    prose = find_first(node, cls="prose")
    if prose is not None:
        render_blocks(prose, story, {"kind": "chapter"})
    for lab in find_all(node, cls="lab"):
        render_lab(lab, story)


def render_appendix(node: Node, story: list):
    story.append(CondPageBreak(CONTENT_H - 6))
    story.append(PageMarker(node.attrs.get("id", "")))
    kicker = find_first(node, cls="kicker")
    h1 = find_first(node, "h1")
    lede = find_first(node, cls="lede")
    if kicker is not None:
        story.append(P(plain(kicker).upper(), KICKER))
    title = plain(h1).strip() if h1 else "Appendix"
    hp = P(title, H1)
    letter = plain(kicker).replace("Appendix", "").strip() if kicker else ""
    hp.toc_entry = (1, f"{letter} · {title}" if letter else title)
    story.append(hp)
    if lede is not None:
        story.append(P(lede, LEDE))
    story.append(hr(color=RULE, space=2))
    prose = find_first(node, cls="prose")
    if prose is not None:
        render_blocks(prose, story, {"kind": "appendix"})


def render_front(node: Node, story: list, ctx: dict):
    h2 = find_first(node, "h2")
    if h2 is not None:
        story.append(CondPageBreak(CONTENT_H - 6))
        story.append(P(h2, H1_SMALL))
        story.append(hr(color=RULE, space=2))
    # the table of contents is generated, not parsed from the web page
    if "contents" in classes(node) or node.attrs.get("id") == "contents":
        return
    for child in node.children:
        if isinstance(child, Node):
            render_blocks(child, story, ctx)


def front_half_title(story: list):
    story.append(Spacer(1, 46))
    story.append(Paragraph("Many as One", S("halftitle", fontName="Times-Roman", fontSize=32,
                                             leading=34, textColor=INDIGO, alignment=TA_CENTER)))
    story.append(Spacer(1, 8))
    story.append(Paragraph("swarms, selves, and the small miracle of working together",
                           S("halfsub", fontName="Times-Italic", fontSize=12, leading=16,
                             textColor=SOFT, alignment=TA_CENTER)))
    story.append(Spacer(1, 28))
    story.append(hr(width=110, color=VERMILION, thickness=1.2))
    story.append(Spacer(1, 18))
    story.append(Paragraph("A first-principles book &amp; laboratory",
                           S("halfkick", fontName="Helvetica-Bold", fontSize=7.2, leading=10,
                             textColor=VERMILION, alignment=TA_CENTER)))
    story.append(Spacer(1, 60))
    story.append(Paragraph("after Jha, Faria, Li, Geng, Brahman, Smith, Tsvetkov,<br/>"
                           "Kleiman-Weiner &amp; Jaques",
                           S("halfcredit", fontName="Helvetica", fontSize=7, leading=10,
                             textColor=MUTED, alignment=TA_CENTER)))


def front_lab_index(node: Node, story: list):
    h2 = find_first(node, "h2")
    if h2 is not None:
        story.append(P(h2, H1_SMALL))
    lede = find_first(node, cls="lede")
    if lede is not None:
        story.append(P(lede, LEDE))
    gl = find_first(node, cls="glossary")
    if gl is not None:
        for row in find_all(gl, "div"):
            dt = find_first(row, "dt")
            dd = find_first(row, "dd")
            if dt is None:
                continue
            story.append(Paragraph(f"<b>{inline(dt)}</b> &nbsp; {inline(dd) if dd else ''}",
                                   S("labindex", fontSize=8.8, leading=12.2, spaceAfter=2.5)))


def toc_entries(root: Node) -> list[tuple[int, str, str]]:
    """Collect part, chapter, and appendix headings in document order."""
    out: list[tuple[int, str, str]] = []
    for section in find_all(root, "section"):
        cls = classes(section)
        key = section.attrs.get("id", "")
        if "part-open" in cls:
            kicker = find_first(section, cls="kicker")
            title = find_first(section, "h2")
            if title is not None:
                name = plain(kicker).strip() if kicker else "Part"
                out.append((0, key, f"{name} · {plain(title).strip()}"))
        elif "chapter" in cls:
            num, title = chapter_title(section)
            out.append((1, key, f"{num} · {title}" if num else title))
        elif "appendix" in cls:
            kicker = find_first(section, cls="kicker")
            h1 = find_first(section, "h1")
            if h1 is not None:
                letter = plain(kicker).replace("Appendix", "").strip() if kicker else ""
                out.append((1, key, f"{letter} · {plain(h1).strip()}" if letter else plain(h1).strip()))
    return out


def toc_table(entries: list[tuple[int, str, str]], pages: dict[str, int]) -> Table:
    rows = []
    for level, key, title in entries:
        style = TOC0 if level == 0 else TOC1
        rows.append([
            Paragraph(esc(title), style),
            Paragraph(str(pages.get(key, "—")), TOCP),
        ])
    t = Table(rows, colWidths=[CONTENT_W - 30, 30], repeatRows=0)
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.25, RULE),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 1.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
    ]))
    return t


# ---------------------------------------------------------------------------
# document
# ---------------------------------------------------------------------------
class BookDoc(BaseDocTemplate):
    def __init__(self, filename: str, **kw):
        super().__init__(filename, pagesize=A5, title="Many as One",
                         author="Many as One", subject="Swarms, selves, and s³", **kw)
        cover = PageTemplate(id="cover", frames=[Frame(0, 0, PAGE_W, PAGE_H, id="coverframe")],
                             onPage=self.cover_page)
        body = PageTemplate(id="body",
                            frames=[Frame(ML, MB, CONTENT_W, CONTENT_H, id="bodyframe")],
                            onPage=self.body_page)
        self.addPageTemplates([cover, body])

    def cover_page(self, canv, doc):
        canv.saveState()
        canv.setFillColor(NAVY)
        canv.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
        rnd = random.Random(7)
        pts = [(rnd.uniform(18, PAGE_W - 18), rnd.uniform(40, PAGE_H - 40)) for _ in range(70)]
        canv.setStrokeColor(colors.Color(0.78, 0.64, 0.36, alpha=0.16))
        canv.setLineWidth(0.35)
        for i, (x, y) in enumerate(pts):
            for j in range(i + 1, min(i + 4, len(pts))):
                x2, y2 = pts[j]
                if (x - x2) ** 2 + (y - y2) ** 2 < 90 ** 2:
                    canv.line(x, y, x2, y2)
        for x, y in pts:
            canv.setFillColor(colors.Color(0.86, 0.72, 0.45, alpha=rnd.uniform(0.18, 0.65)))
            canv.circle(x, y, rnd.uniform(0.7, 2.0), fill=1, stroke=0)
        canv.setFillColor(colors.HexColor("#f7f0df"))
        canv.setFont("Times-Roman", 46)
        canv.drawString(42, PAGE_H - 158, "Many")
        canv.drawString(42, PAGE_H - 206, "as One")
        canv.setStrokeColor(colors.HexColor("#c4654e"))
        canv.setLineWidth(1.4)
        canv.line(44, PAGE_H - 232, 150, PAGE_H - 232)
        canv.setFillColor(colors.HexColor("#ded4c0"))
        canv.setFont("Times-Roman", 13)
        canv.drawString(44, PAGE_H - 258, "swarms, selves, and the small miracle")
        canv.drawString(44, PAGE_H - 276, "of working together")
        canv.setFillColor(colors.HexColor("#c9a45c"))
        canv.setFont("Helvetica-Bold", 6.8)
        canv.drawString(44, PAGE_H - 320, "A FIRST-PRINCIPLES BOOK & LABORATORY")
        canv.setFillColor(colors.HexColor("#b8ae99"))
        canv.setFont("Helvetica", 6.6)
        canv.drawString(44, 42, "after Jha, Faria, Li, Geng, Brahman, Smith, Tsvetkov,")
        canv.drawString(44, 32, "Kleiman-Weiner & Jaques  ·  s³  ·  arXiv:2611.08615")
        canv.restoreState()

    def body_page(self, canv, doc):
        canv.saveState()
        canv.setStrokeColor(RULE)
        canv.setLineWidth(0.35)
        canv.line(ML, PAGE_H - 31, PAGE_W - MR, PAGE_H - 31)
        canv.setFont("Helvetica", 6.4)
        canv.setFillColor(MUTED)
        canv.drawString(ML, PAGE_H - 26, "MANY AS ONE")
        canv.drawRightString(PAGE_W - MR, PAGE_H - 26, "SWARMS · SELVES · s³")
        canv.setFont("Helvetica", 7.8)
        canv.setFillColor(SOFT)
        canv.drawCentredString(PAGE_W / 2, 22, str(doc.page))
        canv.restoreState()


def build_story(root: Node, pages: dict[str, int]) -> list:
    story: list = [Spacer(1, 1), NextPageTemplate("body"), PageBreak()]
    front_half_title(story)

    how = next((n for n in find_all(root, "section") if n.attrs.get("id") == "how"), None)
    if how is not None:
        render_front(how, story, {"kind": "front"})
    cast = next((n for n in find_all(root, "section") if n.attrs.get("id") == "cast"), None)
    if cast is not None:
        render_front(cast, story, {"kind": "front"})

    # contents
    story.append(CondPageBreak(CONTENT_H - 6))
    story.append(Paragraph("Contents", H1_SMALL))
    story.append(hr(color=RULE, space=2))
    story.append(toc_table(toc_entries(root), pages))
    story.append(CondPageBreak(CONTENT_H - 6))

    lab_index = next((n for n in find_all(root, "section") if n.attrs.get("id") == "lab-index"), None)
    if lab_index is not None:
        front_lab_index(lab_index, story)

    for section in find_all(root, "section"):
        cls = classes(section)
        if "part-open" in cls:
            render_part(section, story)
        elif "chapter" in cls:
            render_chapter(section, story)
        elif "appendix" in cls:
            render_appendix(section, story)

    for footer in find_all(root, "footer"):
        if "colophon" in classes(footer):
            story.append(CondPageBreak(CONTENT_H - 6))
            for child in footer.children:
                if isinstance(child, Node):
                    if child.tag == "h3":
                        story.append(P(child, H3))
                    elif child.tag == "p":
                        story.append(P(child, S("colo", fontSize=8.2, leading=12, textColor=SOFT)))
                    elif child.tag == "div":
                        render_blocks(child, story, {"kind": "colophon"})
    return story


def main() -> int:
    ap = argparse.ArgumentParser(description="Render Many as One to A5 PDF with ReportLab.")
    ap.add_argument("--out", default=str(HERE / "many-as-one.pdf"))
    ap.add_argument("--min-pages", type=int, default=60)
    args = ap.parse_args()

    if not SOURCE.exists():
        print("make_pdf: index.html is missing; run python3 build.py first", file=sys.stderr)
        return 1
    parser = Builder()
    parser.feed(SOURCE.read_text(encoding="utf-8"))
    root = parser.root
    out = Path(args.out)
    layout = out.with_name(".many-as-one.layout.pdf")
    pages: dict[str, int] = {}
    pages_used = 0
    try:
        for attempt in range(4):
            PAGES.clear()
            doc = BookDoc(str(layout))
            doc.build(build_story(root, pages))
            got = dict(PAGES)
            pages_used = doc.page
            if got == pages:
                break
            pages = got
        PAGES.clear()
        doc = BookDoc(str(out))
        doc.build(build_story(root, pages))
        pages_used = doc.page
    except Exception as exc:
        print("make_pdf: rendering failed: " + str(exc), file=sys.stderr)
        return 1
    finally:
        if layout.exists():
            layout.unlink()
    pages = pages_used
    if pages < args.min_pages:
        print(f"make_pdf: only {pages} pages rendered; expected at least {args.min_pages}",
              file=sys.stderr)
        return 1
    if not out.exists() or out.stat().st_size < 100_000:
        print("make_pdf: output is missing or implausibly small", file=sys.stderr)
        return 1
    print(f"wrote {out.name} — {pages} pages · {out.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
