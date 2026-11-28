#!/usr/bin/env python3
"""Generate the RSI textbook (LaTeX) from the canonical dataset, then compile.

    cd rsi-atlas && python3 book/build_book.py

Produces book/main.tex + book/chapters/*.tex and compiles to book/rsi-textbook.pdf.
Same dataset as the webpage (data/*.json + data/extras.json) — edit the JSON, not this file.
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, "data")

PARTS = ["papers-early.json", "papers-mid.json", "papers-fun.json", "papers-llm.json",
         "papers-frontier.json", "frontier2.json", "frontier3.json", "frontier4.json"]

# ---------------------------------------------------------------- load
papers = []
for p in PARTS:
    with open(os.path.join(DATA, p)) as f:
        papers.extend(json.load(f)["papers"])
with open(os.path.join(DATA, "extras.json")) as f:
    extras = json.load(f)
by_id = {p["id"]: p for p in papers}
papers.sort(key=lambda p: (p["year"], p["id"]))
eras = {e["id"]: e for e in extras["eras"]}

# ---------------------------------------------------------------- escaping
GREEK = {"\u03b1": "alpha", "\u03b2": "beta", "\u03b3": "gamma", "\u03b4": "delta",
         "\u03b5": "varepsilon", "\u03b6": "zeta", "\u03b7": "eta", "\u03b8": "theta",
         "\u03b9": "iota", "\u03ba": "kappa", "\u03bb": "lambda", "\u03bc": "mu",
         "\u03bd": "nu", "\u03be": "xi", "\u03bf": "o", "\u03c0": "pi",
         "\u03c1": "rho", "\u03c3": "sigma", "\u03c4": "tau", "\u03c5": "upsilon",
         "\u03c6": "varphi", "\u03c7": "chi", "\u03c8": "psi", "\u03c9": "omega"}
GREEK_UPPER = {"\u0393": "Gamma", "\u0394": "Delta", "\u0398": "Theta", "\u039b": "Lambda",
               "\u039e": "Xi", "\u03a0": "Pi", "\u03a3": "Sigma", "\u03a6": "Phi",
               "\u03a8": "Psi", "\u03a9": "Omega"}
SUPER = {c: d for c, d in zip("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")}

def tex_escape(s: str) -> str:
    if s is None:
        return ""
    s = str(s)
    out = []
    for ch in s:
        if ch == "\\": out.append(r"\textbackslash{}")
        elif ch in "&%$#_{}": out.append("\\" + ch)
        elif ch == "~": out.append(r"\textasciitilde{}")
        elif ch == "^": out.append(r"\textasciicircum{}")
        else: out.append(ch)
    s = "".join(out)
    # unicode → latex
    rep = {
        "\u201c": "``", "\u201d": "''", "\u2018": "`", "\u2019": "'",
        "\u2014": "---", "\u2013": "--", "\u2026": "\\ldots{}",
        "\u00d7": "$\\times$", "\u2212": "$-$", "\u2022": "\\textbullet{}",
        "\u2192": "$\\rightarrow$", "\u2190": "$\\leftarrow$", "\u21d4": "$\\Leftrightarrow$",
        "\u2265": "$\\geq$", "\u2264": "$\\leq$", "\u2260": "$\\neq$", "\u2248": "$\\approx$",
        "\u2032": "'", "\u02c6": "\\^{}", "\u00a0": "~", "\u2011": "-",
        "\u2261": "$\\equiv$", "\u2265": "$\\geq$", "\u00b7": "$\\cdot$",
        "\u25b6": "$\\blacktriangleright$", "\u2713": "$\\checkmark$",
        "\u221d": "$\\propto$", "\u2191": "$\\uparrow$", "\u2193": "$\\downarrow$",
        "\u21d2": "$\\Rightarrow$", "\u27f9": "$\\Longrightarrow$",
        "\u0226": "\\.A", "\u2099": "\\textsubscript{n}",
    }
    for k, v in rep.items():
        s = s.replace(k, v)
    for c, n in GREEK.items():
        s = s.replace(c, "$\\" + n + "$")
    for c, n in GREEK_UPPER.items():
        s = s.replace(c, "$\\" + n + "$")
    # superscript runs
    s = re.sub(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]+", lambda m: "\\textsuperscript{" + "".join(SUPER[c] for c in m.group(0)) + "}", s)
    # generic fallback: for exotic ranges (beyond Latin Extended-B, which utf8+T1
    # handles natively), strip combining marks so pdflatex never sees a bare symbol
    import unicodedata
    out2 = []
    for ch in s:
        if ord(ch) < 0x250:
            out2.append(ch)
        else:
            d = unicodedata.normalize("NFD", ch)
            out2.append("".join(c for c in d if ord(c) < 0x300 and not unicodedata.combining(c)))
    return "".join(out2)

def tex_url(u: str) -> str:
    return u.replace("\\", "").replace(" ", "%20")

def lineage_str(ids):
    names = []
    for i in ids:
        q = by_id.get(i)
        names.append(f"{tex_escape(q['title'])} ({q['year']})" if q else i)
    return "; ".join(names)

def sig_tag(sig):
    return {3: "Landmark", 2: "Core", 1: "Context"}.get(sig, "Context")

# ---------------------------------------------------------------- chapter writers
def paper_block(p):
    L = []
    L.append(f"\\subsection{{{tex_escape(p['title'])} ({p['year']})}}")
    L.append("\\begin{paperbox}")
    L.append(f"\\noindent\\textbf{{Authors:}} {tex_escape(p['authors'])}\\\\")
    L.append(f"\\textbf{{Venue:}} {tex_escape(p['venue'])}\\\\")
    L.append(f"\\textbf{{Form:}} {tex_escape(p['kind'])} \\quad$\\cdot$\\quad "
             f"\\textbf{{Weight:}} {sig_tag(p.get('sig', 1))} \\quad$\\cdot$\\quad "
             f"\\textbf{{Tags:}} {tex_escape(', '.join(p.get('tags', [])))}")
    L.append("\\end{paperbox}")
    if p.get("quote"):
        L.append("\\begin{quotebox}[In their words]\n" + tex_escape(p["quote"]) + "\n\\end{quotebox}")
    L.append("\\paragraph{Central idea.} " + tex_escape(p["central"]))
    if p.get("mechanism"):
        L.append("\\paragraph{How it works.}\\begin{itemize}[leftmargin=1.6em, itemsep=1pt, topsep=2pt]")
        for m in p["mechanism"]:
            L.append("  \\item " + tex_escape(m))
        L.append("\\end{itemize}")
    L.append("\\paragraph{Contribution to the arc.} " + tex_escape(p["contribution"]))
    if p.get("limitation"):
        L.append("\\paragraph{Limitation.} " + tex_escape(p["limitation"]))
    if p.get("metrics"):
        rows = " & ".join
        L.append("\\paragraph{Measured results.}\\begin{itemize}[leftmargin=1.6em, itemsep=1pt, topsep=2pt]")
        for m in p["metrics"]:
            k, v = m.get("k", ""), m.get("v", "")
            L.append(f"  \\item \\textbf{{{tex_escape(k)}}}: {tex_escape(v)}" if k else "  \\item " + tex_escape(v))
        L.append("\\end{itemize}")
    if p.get("lineage"):
        L.append("\\paragraph{Lineage.} Builds on " + lineage_str(p["lineage"]) + ".")
    links = []
    if p.get("link"):
        links.append(f"\\href{{{tex_url(p['link']['url'])}}}{{{tex_escape(p['link']['label'])}}}")
    for el in p.get("extraLinks") or []:
        links.append(f"\\href{{{tex_url(el['url'])}}}{{{tex_escape(el['label'])}}}")
    v = p.get("video")
    if v:
        links.append(f"video: \\href{{{tex_url('https://youtu.be/' + v['id'])}}}{{{tex_escape(v['title'])}}}")
    if links:
        L.append("\\paragraph{Resources.} " + " \\quad$\\cdot$\\quad ".join(links) + ".")
    return "\n".join(L)

def era_chapter(eid, eras, papers):
    e = eras[eid]
    eps = [p for p in papers if p["era"] == eid]
    L = [f"\\chapter{{{tex_escape(e['name'])}}}",
         f"\\chapterprecis{{{tex_escape(e['range'])} \\quad---\\quad {tex_escape(e['tagline'])}}}",
         tex_escape(e["desc"]), ""]
    L.append("\\begin{plainbox}[In this chapter]")
    L.append("\\begin{itemize}[leftmargin=1.6em, itemsep=1pt, topsep=2pt]")
    for p in eps:
        L.append(f"  \\item \\emph{{{tex_escape(p['title'])}}} ({p['year']}) --- "
                 + tex_escape(p["central"][:140]) + "\\ldots")
    L.append("\\end{itemize}\\end{plainbox}")
    for p in eps:
        L.append(paper_block(p))
    return "\n".join(L)

# ---------------------------------------------------------------- generate files
os.makedirs(os.path.join(HERE, "chapters"), exist_ok=True)

MAIN = r"""% ============================================================
%  RECURSIVE SELF-IMPROVEMENT: FROM GOOD'S INTELLIGENCE
%  EXPLOSION TO THE MEASURED FRONTIER — the atlas, typeset.
%  AUTO-GENERATED by book/build_book.py — edit data/*.json.
% ============================================================
\documentclass[11pt,a4paper,oneside]{book}
\usepackage[a4paper, top=1.05in, bottom=1.1in, inner=0.95in, outer=1.05in]{geometry}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{amsmath, amssymb, mathtools}
\usepackage{graphicx, booktabs, array, xcolor}
\usepackage{tcolorbox}
\tcbuselibrary{skins, breakable}
\usepackage{enumitem}
\usepackage{hyperref}
\hypersetup{colorlinks=true, linkcolor=blue!50!black, urlcolor=blue!55!black, citecolor=blue!50!black,
  pdftitle={Recursive Self-Improvement: From Good's Intelligence Explosion to the Measured Frontier},
  pdfauthor={The RSI Atlas}}

\definecolor{inkblue}{HTML}{1F4E79}
\definecolor{inkgreen}{HTML}{2E7D32}
\definecolor{inkred}{HTML}{B03A2E}
\definecolor{inkamber}{HTML}{B9770E}
\definecolor{papercream}{HTML}{FBF7EE}
\definecolor{paperblue}{HTML}{EEF3F8}
\definecolor{paperred}{HTML}{FDF0EE}
\definecolor{paperamber}{HTML}{FEF6E7}
\definecolor{papergreen}{HTML}{EDF6EE}

\newtcolorbox{paperbox}{breakable, enhanced, colback=black!3, colframe=black!35,
  boxrule=0.5pt, arc=2pt, left=6pt, right=6pt, top=3pt, bottom=3pt}
\newtcolorbox{quotebox}[1][In their words]{breakable, enhanced, colback=paperamber, colframe=inkamber,
  title={\sffamily\bfseries #1}, fonttitle=\small, boxrule=0.8pt, arc=2pt, left=6pt, right=6pt}
\newtcolorbox{plainbox}[1][Note]{breakable, enhanced, colback=paperblue, colframe=inkblue!60,
  title={\sffamily\bfseries #1}, fonttitle=\small, boxrule=0.7pt, arc=2pt, left=6pt, right=6pt}
\newtcolorbox{corebox}[1][Thesis]{breakable, enhanced, colback=papercream, colframe=inkblue,
  title={\sffamily\bfseries #1}, fonttitle=\small, boxrule=0.9pt, arc=2pt, left=6pt, right=6pt}
\newtcolorbox{falsify}[1][What would decide it]{breakable, enhanced, colback=papergreen, colframe=inkgreen,
  title={\sffamily\bfseries #1}, fonttitle=\small, boxrule=0.9pt, arc=2pt, left=6pt, right=6pt}

\newcommand{\chapterprecis}[1]{%
  \noindent{\large\sffamily\bfseries\color{inkblue}#1\par}\medskip}

\setlength{\parskip}{3pt}
\title{\Huge\bfseries Recursive Self-Improvement\\[8pt]
\Large From Good's Intelligence Explosion to the Measured Frontier\\[10pt]
\normalsize\mdseries A research atlas of ninety verified works, 1847--2026,\\
typeset from the same dataset as the web atlas}
\author{Companion volume to \emph{The RSI Atlas} (rsi-atlas)}
\date{October 2026}

\begin{document}
\frontmatter
\maketitle
\input{chapters/front}
\tableofcontents
\mainmatter
\part{The Canon: Seven Eras of Recursive Self-Improvement}
INPUT_ERAS
\part{How to Talk About It}
\input{chapters/ladder}
\part{Where the Field Goes Next}
\input{chapters/directions}
\backmatter
\input{chapters/backmatter}
\end{document}
"""

# front matter
front = [
    r"\chapter*{Preface}",
    r"\addcontentsline{toc}{chapter}{Preface}",
    "This book is the print edition of the RSI Atlas. Every claim, date, quotation, and result in it comes from the same canonical dataset as the web atlas: "
    f"{len(papers)} works, {papers[0]['year']}--{papers[-1]['year']}, each verified against a primary source (arXiv record, DOI, publisher page, or original text) before inclusion.",
    "",
    "The organizing idea is evolutionary. The field did not accumulate papers; it accumulated a single argument --- that intelligence can improve intelligence --- "
    "whose weak points were attacked, formalized, measured, and (most recently) partially demonstrated. Each work here is therefore presented three ways: "
    "what it says (central idea and mechanism), what it changed (contribution to the arc), and where it stops (limitation). The lineage links make the "
    "inheritance explicit: which argument each work inherits, and which later works sharpen it.",
    "",
    "Part~I is the canon, in seven eras from Butler's 1863 anticipation of Darwinian machines to the 2026 measured frontier. Part~II is the RSI ladder "
    "(L0--L3), the field's claims-discipline device. Part~III is where the book stops describing and starts prescribing: six open research directions, "
    "each with a thesis, concrete gaps, an experimental protocol, and the result that would falsify it --- closed by a verdict on the single most valuable next experiment.",
    "",
    "\\begin{corebox}[How to verify anything here]\nEvery paper section ends with a Resources line carrying the verified link (arXiv, DOI, or original text). "
    "Nothing in this book is cited from memory alone; if a claim cannot be traced, it is not in the dataset, and if it is in the dataset, it is in the web atlas too.\n\\end{corebox}",
]

# era chapters
era_ids = ["era0", "era1", "era2", "era3", "era4", "era5", "era6"]
era_inputs, era_files = [], []
for i, eid in enumerate(era_ids):
    fn = f"era{i}"
    with open(os.path.join(HERE, "chapters", fn + ".tex"), "w") as f:
        f.write(era_chapter(eid, eras, papers) + "\n")
    era_inputs.append(f"\\input{{chapters/{fn}}}")

# ladder chapter
lad = [r"\chapter{The RSI Ladder: Grading Self-Improvement Claims}",
       "Before prescribing the future, pin the present. The ladder below is the field's claims-discipline device: when a system is described as self-improving, "
       "the honest question is not ``is it?'' but ``which level, under which tests?''", ""]
for l in extras["ladder"]:
    lad.append(f"\\section{{{tex_escape(l['level'])} --- {tex_escape(l['name'])}}}")
    lad.append("\\begin{corebox}[" + tex_escape(l["level"] + " · " + l["name"]) + "]\n" + tex_escape(l["desc"]) + "\n\\end{corebox}")
    lad.append("\\paragraph{Tests.}\\begin{itemize}[leftmargin=1.6em, itemsep=1pt]")
    for t in l["tests"]:
        lad.append("  \\item " + tex_escape(t))
    lad.append("\\end{itemize}")
    lad.append("\\paragraph{Exemplars.} " + tex_escape("; ".join(l["exemplars"])) + ".\n")
with open(os.path.join(HERE, "chapters", "ladder.tex"), "w") as f:
    f.write("\n".join(lad) + "\n")

# directions chapters
dr = [r"\chapter{Six Open Directions}",
      "The canon shows where the field has been; this part is the scientific ask of the atlas: what should be measured next. Each direction below names a gap "
      "no published work fills, proposes a protocol that fills it, and states the result that would falsify its motivating hypothesis. Directions are ordered "
      "by the verdict at the end of this part.", ""]
for d in extras["directions"]:
    num, title = d["id"], d["title"]
    dr.append(f"\\section{{{num}: {tex_escape(title)}}}")
    dr.append("\\begin{corebox}[Thesis]\n" + tex_escape(d["thesis"]) + "\n\\end{corebox}")
    dr.append("\\paragraph{Gaps.}\\begin{itemize}[leftmargin=1.6em, itemsep=1pt]")
    for g in d["gaps"]:
        dr.append("  \\item " + tex_escape(g))
    dr.append("\\end{itemize}")
    dr.append("\\paragraph{Protocol.} " + tex_escape(d["protocol"]))
    dr.append("\\begin{falsify}\n" + tex_escape(d["falsifiable"]) + "\n\\end{falsify}\n")
dr.append(r"\chapter{The Verdict: The Single Best Next Step}")
v = extras["verdict"]
dr.append("\\begin{corebox}[The claim]\n" + tex_escape(v["claim"]) + "\n\\end{corebox}")
dr.append("\\paragraph{Priority order.} " + " \\quad$\\rightarrow$\\quad ".join(v["order"]) + ".\n")
with open(os.path.join(HERE, "chapters", "directions.tex"), "w") as f:
    f.write("\n".join(dr) + "\n")

# back matter: timeline, glossary, index of works, video index
bm = [r"\chapter{Timeline: The Argument in Twenty-One Dates}"]
for t in extras["timelineNotes"]:
    bm.append(f"\\noindent\\textbf{{{t['year']}}} --- {tex_escape(t['text'])}\\par\\smallskip")
bm.append(r"\chapter{Glossary}")
for g in extras["glossary"]:
    bm.append(f"\\noindent\\textbf{{{tex_escape(g['term'])}.}} {tex_escape(g['def'])}\\par\\medskip")
bm.append(r"\chapter{Index of Works}")
bm.append(f"All {len(papers)} works in the atlas, grouped by year. Links resolve to verified sources.")
cur_year = None
for p in papers:
    if p["year"] != cur_year:
        cur_year = p["year"]
        bm.append(f"\\section*{{{cur_year}}}")
        bm.append("\\addcontentsline{toc}{section}{" + str(cur_year) + "}")
    link = f"\\href{{{tex_url(p['link']['url'])}}}{{{tex_escape(p['link']['label'])}}}" if p.get("link") else "---"
    bm.append(f"\\noindent\\textbf{{{tex_escape(p['title'])}}}\\\\ {tex_escape(p['authors'])} \\quad$\\cdot$\\quad {tex_escape(p['venue'])} \\quad$\\cdot$\\quad {link}\\par\\smallskip")
bm.append(r"\chapter{Video Index}")
for vid in extras["videos"]:
    era = eras.get(vid["era"], {})
    bm.append(f"\\noindent\\textbf{{{tex_escape(vid['title'])}}}\\\\ \\href{{{tex_url('https://youtu.be/' + vid['id'])}}}{'{'}{tex_escape('youtu.be/' + vid['id'])}{'}'} "
              f"\\quad$\\cdot$\\quad era: {tex_escape(era.get('name', vid['era']))}\\\\ \\emph{{Why it matters:}} {tex_escape(vid['why'])}\\par\\medskip")
with open(os.path.join(HERE, "chapters", "backmatter.tex"), "w") as f:
    f.write("\n".join(bm) + "\n")

# main.tex
main = MAIN.replace("INPUT_ERAS", "\n".join(era_inputs))
with open(os.path.join(HERE, "main.tex"), "w") as f:
    f.write(main)
with open(os.path.join(HERE, "chapters", "front.tex"), "w") as f:
    f.write("\n".join(front) + "\n")

print(f"generated: {len(papers)} papers -> {len(era_ids)} era chapters + ladder + directions + backmatter")

# ---------------------------------------------------------------- compile
if "--no-compile" in sys.argv:
    sys.exit(0)
print("compiling with latexmk ...")
def run_latexmk():
    return subprocess.run(["latexmk", "-pdf", "-interaction=nonstopmode", "main.tex"],
                          cwd=HERE, capture_output=True, text=True, timeout=600,
                          encoding="utf-8", errors="replace")
r = run_latexmk()
main_pdf = os.path.join(HERE, "main.pdf")
if r.returncode != 0 or not os.path.exists(main_pdf):
    # first pass can fail on the not-yet-existing .toc; a second pass settles it
    r = run_latexmk()
    tail = "\n".join((r.stdout + r.stderr).splitlines()[-12:])
    print(tail)
if r.returncode != 0 or not os.path.exists(main_pdf):
    print("COMPILE FAILED"); sys.exit(1)
import shutil
pdf = os.path.join(HERE, "rsi-textbook.pdf")
shutil.copyfile(main_pdf, pdf)
try:
    from pypdf import PdfReader
    n = len(PdfReader(pdf).pages)
except Exception:
    m = re.search(r"Output written on .*?\((\d+) pages", r.stdout + r.stderr)
    n = m.group(1) if m else "?"
print(f"OK: {pdf} ({n} pages, {os.path.getsize(pdf)//1024} KB)")
