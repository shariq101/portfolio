# A Neuron Is a Distinction

**A unit's job is the distinction it draws, not the noun it detects.**

A small, reproducible model organism for mechanistic interpretability. A ResNet-18 is fine-tuned on real AP-10K animal photographs to separate four families and two facing directions. One unit in the 32-unit layer comes to fire for the side profile itself, across every family. The site follows that unit from its strongest inputs through its measured neighbours and readers, into its development and the wider unit atlas.

Every photograph shown is a real held-out crop. Every activation, correlation and reader weight is read from the exported experiment bundle. The hero canvas is the only non-data artwork, and it is labelled as such.

[![The overview of A Neuron Is a Distinction](media/overview.png)](index.html)

## The site

The essay is split into seven focused pages, all sharing one visual system, a sticky chapter header and a reading-progress line. Hover previews, click-to-pin lightboxes, keyboard-focus states and the measured circuit map are available throughout.

[![A real scroll-through of the site](media/scroll.gif)](index.html)

*Recorded from the live site: the sticky masthead, reading-progress line and chapter sections as they scroll.*

| Page | What it covers |
| --- | --- |
| **[Overview](index.html)** | The thesis, the four claims, and the animated hero. |
| **[The experiment](experiment.html)** | AP-10K, the facing-direction labels, the eight classes and the training run. |
| **[One neuron](neuron.html)** | The featured unit's poles, per-family examples, measured means and attribution heatmaps. |
| **[The circuit](circuit.html)** | The complete exported unit and reader layers, live class playback and the measured edge ledger. |
| **[Development](development.html)** | Five training checkpoints and the 6 / 32 / 96-unit capacity comparison. |
| **[The atlas](atlas.html)** | All 32 medium-model units projected by their family × direction response. |
| **[Scope and methods](methods.html#methods)** | What the evidence supports, what it does not, and how to rebuild it. |

## The argument

The familiar story says neurons are polysemantic bundles: the same unit fires for cat faces and car fronts because the network has run out of room. This project asks what happens when the vocabulary changes from nouns to relations.

The featured unit fires for the **right-facing profile** across felines, canines, equids and bovids. Under a species list, its strongest examples look arbitrary. Under the shared body-axis distinction, the same responses become coherent: one pole is the preferred direction, the other is its complement.

That does not settle how frontier networks represent the world. It makes a narrower claim testable: the description "polysemantic" is a relation between a unit and the vocabulary used to describe it. Change the vocabulary, and the line the unit draws can become legible.

The essay develops the claim in four steps:

1. A unit's job is a distinction: it separates what it fires on from what it suppresses.
2. Grouping is a clue, not a defect. When unrelated nouns share a unit, ask what makes them similar to the network.
3. Understanding compounds. A proposed distinction can be checked against neighbours, readers and training snapshots.
4. "Clean" is an achievement, not a default.

## The experiment in numbers

| | |
| --- | --- |
| Training photographs | **2,030** from four animal families |
| Held-out photographs | **513** from the official AP-10K test split |
| Classes | **8** — four families × two facing directions |
| Model | ImageNet-pretrained **ResNet-18** → 512-d pooled feature → 32 ReLU units → 32 ReLU readers → 8 logits |
| Parameters | **11,194,314** |
| Held-out accuracy | **94.54%** (balanced **94.0%**) |
| Featured unit | **14**, right-facing, side AUC **0.991**, family AUC **0.55** |
| Side units by width | **1 / 6** narrow, **7 / 32** medium, **23 / 96** wide |
| No-aux control | best unit side AUC **0.998**; **4 / 32** units met the side rubric |

The direction head is a designed training pressure, not a label on a particular unit. The featured unit is chosen by side AUC and family coverage. Side AUC separates left- from right-facing inputs; family AUC is the best one-vs-rest separation of the four families. Both are descriptive scores, not mechanistic proof.

## The measured circuit

The circuit figure is a live map of the complete exported bottleneck, not a curated sketch:

- **Left:** eight real held-out exemplars, one from every family × direction class.
- **Centre:** all 32 ReLU units around the focused unit, with its five strongest held-out neighbours highlighted.
- **Right:** all 32 readers, with the focused unit's four largest positive weights highlighted.
- **Between them:** all 160 exported neighbour correlations and 128 unit-to-reader weights; the ledger lists every recorded row.

The map plays through the eight held-out classes on a three-second loop. Selecting a unit recomputes the neighbourhood, reader weights and measured class profile; selecting a reader isolates every exported edge that reaches it. Pausing freezes the frame without disabling inspection. The address bar stores `unit`, 1-based `class`, optional `reader`, `mesh` (1/0) and `lightbox` (1 when open) parameters, so a copied URL reopens the same measured view paused, including the mesh and the inspected exemplar. Explicit unit, class, reader, mesh and lightbox changes are browser-history steps; the playback cycle replaces its current step instead of flooding history. The **Copy link** control beside playback copies the current shareable view.

[![The full measured circuit](media/circuit.png)](circuit.html#circuit-figure)

Every node is a measured unit, reader or held-out input; every visible edge is in the exported bundle. Click a node to inspect its image or correlation in the lightbox, or download the complete 288-row edge ledger as CSV. Correlation is not causation, and a positive reader weight is not proof that the reader uses the distinction. This model has one 32-unit bottleneck, so the figure is not a layer-by-layer residual-stream trace.

[![Circuit interactions](media/circuit.gif)](circuit.html#circuit-figure)

*Recorded from the live site: changing held-out classes, focusing a different unit, selecting a reader and isolating its incoming measured edges.*

## The hero animation

The canvas animation is the project's one deliberately non-data image. It starts as a knot of points described by separate nouns, then resolves into a field of distinctions arranged by what they separate. It can be paused and resumed.

<p align="center"><a href="index.html"><img src="media/hero.gif" alt="The hero animation" width="760"></a></p>

## Interactions on the site

- **Roadmap** — six chapter cards with real example images.
- **Dataset gallery** — four held-out photographs per class, each opening a larger inspection view.
- **Feature poles** — switch between one-per-family and unrestricted top activations.
- **Attribution** — six measured input-gradient heatmaps; hover reads the local region, and the lightbox carries the full grid.
- **Measured circuit** — play or pause the eight-class cycle, focus any of the 32 units, select any of the 32 readers, toggle the measured mesh, open the lightbox, download the 288-row ledger, copy a link that restores the current mesh and lightbox state, and replay each explicit change with browser Back/Forward.
- **Development** — five checkpoint tabs, a tracked-unit accuracy/correlation chart, and three model-width panels.
- **Atlas** — hover previews, click pins a unit, and the job filters update the projection and the detail panel.
- **Reading progress** — the header line follows the current page as it scrolls.

## Run it locally

The site is static. There is no build step, no bundler, and no external JavaScript dependency.

```bash
python3 -m http.server 4173
```

Open <http://localhost:4173>. If you open `index.html` directly with `file://`, the browser may block the JSON fetch; serve the folder instead.

## Publish with GitHub Pages

1. Push the contents of this folder to a GitHub repository.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the branch and the repository root (`/`), then save.

The included `.nojekyll` file keeps the static files untouched. All page links and media paths are relative, so the site works from a repository subpath as well as a user site.

## Reproduce the training

The published run used a Kaggle Tesla T4 runtime and the Kaggle mirror `imllti/ap-10k`.

The trainer expects the dataset under:

```text
/kaggle/input/datasets/imllti/ap-10k/ap-10k/
  data/
  annotations/
```

Keep four families (feline, canine, equid, bovid) and label each animal left or right from the nose position relative to the mean of its visible shoulder and hip keypoints. Remove frontal or ambiguous animals and animals with missing keypoints. The result is 2,030 training photographs from the official train and validation splits and 513 held-out photographs from the official test split.

Inside the Kaggle notebook:

```bash
cd /kaggle/working
python3 train_ap10k.py --models narrow,medium,wide \
  --epochs 12 --pose-aux 1.0
```

The trainer writes:

```text
/kaggle/working/out/experiment.json
/kaggle/working/out/assets/instances/*.webp
```

Copy those into this folder as `data/experiment.json` and `assets/instances/`.

The no-aux control is a separate single-seed run with the same data, backbone and 12-epoch schedule, a 32-unit head, and `--pose-aux 0.0`. It is evidence about one control run, not a causal ablation.

## Repository map

```text
index.html                  overview and essay opening
experiment.html             data, labels and training setup
neuron.html                 the featured unit
circuit.html                full measured circuit microscope
development.html            checkpoints and capacity
atlas.html                  all medium-model units
methods.html                scope, files, reproduction
styles.css                  editorial design system
chapter.css                 chapter shell and shared stream/lightbox styles
circuit.css                 circuit microscope visual system
circuit.js                  live measured circuit renderer
app.js                      canvas hero + data-driven figures
data/experiment.json        measured bundle used by every figure
assets/instances/           real held-out AP-10K crops as WebP
media/                      README captures
experiment/kaggle/real-run/ AP-10K trainer, control and Kaggle metadata
```

## Data and attribution

Animal photographs are from **AP-10K**:

> Yu, H., Xu, Y., Zhang, J., Zhao, L., Jia, Z. and Wang, Y. “AP-10K: A Benchmark for Animal Pose Estimation in the Wild.” NeurIPS Datasets and Benchmarks, 2021. <https://arxiv.org/abs/2108.12617>

The AP-10K project releases its annotations and images under CC BY 4.0; the Kaggle mirror used for this run lists CC BY-SA 4.0. The crops and overlays in this folder are derived from those photographs and remain subject to the source licence. The model, measurements, essay and site code are this project's own work.

The design is informed by the figure grammar of Nick Cammarata's *Neural Networks Are Already Clean*. This is independent work, not a replication or an official companion.

## Scope and limits

This is one small model, one dataset and one training run. It shows that a unit can be described by a measurable relation across noun categories; it does not show that every unit is clean, that directions are the right universal vocabulary, or that the featured unit causes the classifier's behaviour. The circuit map reports measured correlations and weights, not a causal circuit.

The strongest evidence is the conjunction: held-out activations, the negative pole, per-family examples, attribution maps, neighbour correlations, reader weights, checkpoint development and the wider atlas all point in the same direction. The essay is written to make that evidence inspectable, including the places where it stops.
