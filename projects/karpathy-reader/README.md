# The Source, Read Closely

A 45-lesson, interactive, line-by-line course on six repositories by Andrej Karpathy:

| Module | Repository | Lessons |
|---|---|---|
| 0. Foundations | — | 4 |
| 1. micrograd | [karpathy/micrograd](https://github.com/karpathy/micrograd) | 7 |
| 2. makemore | [karpathy/makemore](https://github.com/karpathy/makemore) | 8 |
| 3. minGPT | [karpathy/minGPT](https://github.com/karpathy/minGPT) | 6 |
| 4. nanoGPT | [karpathy/nanoGPT](https://github.com/karpathy/nanoGPT) | 8 |
| 5. Tokenizers / BPE | [karpathy/minbpe](https://github.com/karpathy/minbpe) | 6 |
| 6. llm.c | [karpathy/llm.c](https://github.com/karpathy/llm.c) | 6 |

Every code block is a real excerpt from the current upstream file, annotated line by line. Select a line set in brass to open its note; use **Expand** for the full explanation, the consequence of deleting it, and the PyTorch equivalent. The code is not pseudo-code and the numbers are not illustrative: the bigram matrix is counted from all 32,033 names, and the widget gradients are computed, not drawn.

## Run it

No build step, no dependencies, no network calls at runtime.

```bash
cd karpathy-course
python3 -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000/
```

Any static file server works. Opening `index.html` directly from disk also works, but a server is recommended so relative paths and the hash router behave consistently.

## Structure

```
index.html                 repo-style landing page (README, curriculum, live demos)
course.html                the reader: sidebar tree, lesson, rail, search
assets/style.css           GitHub-dark palette + light theme, print styles
assets/core.js             hash router, renderer, highlighter, TOC, search, progress
assets/mount.js            widget registry
assets/widgets.js          autograd, derivatives, NLL, softmax, bigram, SGD, context, embedding
assets/widgets2.js         BatchNorm, attention, parameter budget, sampling, LR, BPE
assets/widgets3.js         UTF-8, checkpoint layout, tiling, AdamW, scaling, shapes
assets/data/*.js           the lessons, one file per module
data/names.txt             the makemore dataset (32,033 names)
tools/make_names.py        regenerates names-data.js from names.txt
.ref/                      exact upstream sources used for quoting (not loaded by the site)
```

## The visual expander

Twenty instruments, each running the computation rather than depicting it:

- **Autograd** — build an expression, run the topological backward pass, watch grads accumulate.
- **Derivative lab** — compare a numerical derivative with the analytic one for several functions.
- **Bigram heatmap** — 27×27 real counts; click a row, sample a name.
- **Bigram SGD** — train the 27×27 logits live and watch the loss fall.
- **BPE stepper** — merge the most frequent pair in your own string, then encode with the learned merges.
- **Attention** — a causal mask you can toggle; see exactly which positions contribute.
- **AdamW inspector** — the bias-corrected update, parameter by parameter.
- **Checkpoint layout** — the 1,024-byte header and the 16 tensors at their real offsets.
- **Tiled matmul** — the shared-memory tile that one CUDA block would load.

…and ten more, all reachable from **Instruments** in the course header.

## Accuracy notes

The lessons follow the current source, and they say so where the videos differ:

- **minGPT** does not tie token embeddings to the output projection; **nanoGPT** does. Both are shown as written.
- **llm.c** checkpoints begin with a **256-int header** (1,024 bytes), version **3**, followed by **16 parameter tensors**. The "16" in the brief refers to the tensor count, not the header size.
- **llm.c**'s `train_gpt2.c` is an fp32 reference: no gradient clipping, constant learning rate, and a hand-written backward pass. The CUDA stages add speed, not different math.
- Tokenizer lessons use **minbpe**'s `BasicTokenizer` and `RegexTokenizer`, plus the GPT-2 and GPT-4 split patterns as they appear in `minbpe/regex.py`.

## Progress and privacy

Progress is stored in `localStorage` under a single key. There is no analytics, no cookie, no request to any third party. The only generated asset is `assets/data/names-data.js`, produced once by `tools/make_names.py`.

## Attribution

All source code quoted here is MIT-licensed work by Andrej Karpathy, from the repositories listed above. This course is an independent study companion: it explains the code, and the code remains the authority.
