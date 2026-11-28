# Portfolio — Mohd Shariq Ansari

A static portfolio for GitHub Pages: work index, research index, books, and an
about page. No framework, no build step, no dependencies. The repository root is
the site.

```
index.html                     home
works.html                     full work index with track filters
research.html                  community discovery index (Qwen + DeepSeek)
books.html                     the books shelf
visionatlas.html               the vision atlas ladder
about.html                     position and contact
archive.html                   additional bundled sites
404.html                       custom not-found page
assets/
  css/style.css                design system: tokens, layout, article type
  js/data.js       <-- EDIT THIS   profile, works, books
  js/site.js                    renders cards, rows, filters, active nav
projects/                      bundled project sites, served in place
  visionatlas-rung1/           complete rung-1 site: report + data + stimuli
  visionatlas-vgg16/           VGG-16 atlas
  visionatlas-resnet50/        ResNet-50 atlas
  visionatlas-dino/            DINOv2 atlas
  neuron-scientist/            neuron lab
  karpathy-reader/             annotated course reader
  doomrl/                      DOOM//RL lab
  pacman-rl-lab/               PAC//LAB dashboard + bundled demo run
  geb/                         GEB annotated companion
  master-and-margarita/        reading companion + cover
  ...                          eighteen curated sites + eight archive sites
  downloads/                   seven PDFs (the book builds)
.github/workflows/pages.yml    deploy on push to main
.nojekyll                      serve files as-is (no Jekyll processing)
```

The whole site is about 282 MB. The VisionAtlas ladder dominates: rung 1 is
102 MB (its 53 MB data payload plus 45 MB of stimuli), DINOv2 is 51 MB, VGG-16
21 MB and ResNet-50 19 MB. Understanding Machine is 26 MB and the archive sites
account for about 18 MB. No single file is over 40 MB, so the repository is well
inside GitHub's 100 MB per-file limit and its 1 GB Pages limit.


| Directory | What it is | Size |
|---|---|---|
| `visionatlas-rung1/` | complete rung-1 site: report, 53 MB data, 45 MB stimuli | 102 MB |
| `visionatlas-vgg16/` | VGG-16 atlas: figures, layer maps, data | 21 MB |
| `visionatlas-resnet50/` | ResNet-50 atlas: figures, maximisation, data | 19 MB |
| `visionatlas-dino/` | DINOv2 atlas: units, maximisation, figures | 51 MB |
| `neuron-scientist/` | neuron lab: kernel pipeline, Pythia units | 10 MB |
| `karpathy-reader/` | annotated course reader, line by line | 964 KB |
| `doomrl/` | DOOM//RL live lab | 108 KB |
| `pacman-rl-lab/` | PAC//LAB dashboard + bundled demo run | 2.2 MB |
| `neuron-cartography/` | neuron cartography atlas | 1.4 MB |
| `deepseek-cartography/` | DeepSeek cartography atlas | 576 KB |
| `understanding-machine/` | The Understanding Machine (pages, figures, data) | 26 MB |
| `a-neuron-is-a-distinction/` | A Neuron Is a Distinction | 13 MB |
| `many-as-one/` | Many as One | 1.4 MB |
| `pixels-and-gradients/` | Pixels and Gradients course | 2.0 MB |
| `decipherment-atlas/` | Decipherment Atlas | 704 KB |
| `mental-imagery-atlas/` | Mental Imagery Atlas | 3.1 MB |
| `geb/` | annotated GEB companion + EPUB | 8.1 MB |
| `master-and-margarita/` | The Master and Margarita reading companion + cover | 248 KB |
| `qwen-neuron-discovery/` | Qwen neuron discovery | 4.2 MB |
| `abliteration-atlas/` | Abliteration Atlas | 2.3 MB |
| `rsi-atlas/` | RSI Atlas | 1.7 MB |
| `mi-inside/` | MI Inside | 4.9 MB |
| `style-vectors/` | Style Vectors | 2.1 MB |
| `harness-zero-course/` | Harness Zero course | 816 KB |
| `monosemantic-course/` | Monosemantic course | 868 KB |
| `eval-harness-course/` | Eval harness course | 612 KB |

The card and cover images in `assets/img/topics/` are figures pulled from the
projects' own experiment pages, plus the PDF covers for the books and the Bach
portrait used by the GEB companion. Every work card and every book cover uses
one; the drawn specimen remains as a fallback if an image is removed. Nothing
loads from another domain.

Not bundled, deliberately:

- **VisionAtlas rung 6** — `visionatlas-vit/web/data/` is empty; the site would
  render without its measurements.
- Model weights, Kaggle datasets and course checkpoints (several GB) are never
  copied. The PDFs in `projects/downloads/` are the book builds, not the sources.

To refresh a bundled site after changing the project, re-copy the build:

```bash
rsync -a --exclude .git --exclude .DS_Store ../neuron-cartography/site/ \
  projects/neuron-cartography/
```

Keep the copies one-way: edit the original project, then re-copy. Do not edit
files inside `projects/`, or the next refresh will overwrite the change.

## Notes

- **No build step.** GitHub Pages serves the files as committed.
- **Relative paths only.** That is what makes a project page work without a
  `base` setting.
- **`.nojekyll`** keeps Pages from running Jekyll over the files.
- **Private data.** `data.js` and everything under `projects/` are public: do
  not put anything there that you would not publish. No `.env` files, keys or
  model weights are copied.
- **Making a single archive.** From inside `portfolio/`:
  `zip -r ../portfolio-github-pages.zip .` (GitHub does not accept a ZIP as a
  push; unzip it and push the folder, or drag the unzipped folder into GitHub's
  web uploader).
- The Writing page and its two essays are currently unpublished and kept
  outside the site in `../unpublished-writing/`.
