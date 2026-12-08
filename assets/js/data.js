/* ==========================================================================
   Content configuration — edit this file to update the site.
   --------------------------------------------------------------------------
   profile   your name, links, positioning
   works     every project in the index; `ladder` marks a VisionAtlas rung
   books     the covers on the Books page and the home page
   writing   essays, kept for a future Writing page (currently unpublished)
   archive   further complete sites, listed on archive.html
   ========================================================================== */

window.PORTFOLIO = {
  profile: {
    name: "Mohd Shariq Ansari",
    // Change this if your GitHub handle differs — it is the base of every
    // repository link. Leave it empty to hide source links entirely.
    github: "https://github.com/shariq101",
    email: "mohdshariq.ansari@studio.unibo.it",
    role: "Research engineering · mechanistic interpretability",
    sidebarRole: "MSc in Artificial Intelligence",
    sidebarAffiliation: "University of Bologna",
    tagline: "Measure the model. Then draw the map.",
    blurb:
      "I build neuron-level atlases of language and vision models, and first-principles books, courses and companions that make the methods teachable. Every figure on these pages is read from a run, not a sketch — and every site ships inside this repository.",
    stats: [
      {
        value: "137,616",
        label: "Units across the vision ladder",
        note: "Four measured rungs, AlexNet to DINOv2.",
      },
      {
        value: "933,504",
        label: "Neurons on the record",
        note: "AlexNet, DeepSeek-V2-Lite and Pythia, claim by claim.",
      },
      {
        value: "28",
        label: "Complete sites bundled",
        note: "Static, self-contained, no build step, no CDN.",
      },
    ],
  },

  /* Figures pulled from each project's own experiment pages. Cards without an
     entry fall back to the drawn specimen. */
  images: {
    "prw-video": "projects/prw-video/cover.jpg",
    "neuron-scientist": "projects/neuron-scientist/public/media/kernel-pipeline.gif?v=3",
    "karpathy-reader": "assets/img/topics/karpathy-reader.png?v=2",
    "pacman-rl-lab": "assets/img/topics/pacman-rl-lab.webp",
    "visionatlas-rung1": "assets/img/topics/visionatlas-rung1.png",
    "visionatlas-vgg16": "assets/img/topics/visionatlas-vgg16.png",
    "visionatlas-resnet50": "assets/img/topics/visionatlas-resnet50.jpg",
    "visionatlas-dino": "assets/img/topics/visionatlas-dino.jpg",
    "neuron-cartography": "assets/img/topics/nc.jpg",
    "deepseek-cartography": "assets/img/topics/ds.jpg",
    "decipherment-atlas": "assets/img/topics/da.jpg",
    "understanding-machine": "assets/img/topics/understanding-machine.png",
    "a-neuron-is-a-distinction": "projects/a-neuron-is-a-distinction/media/overview.png",
    "geb-companion": "assets/img/topics/geb.jpg",
    "master-and-margarita": "projects/master-and-margarita/cover.jpg",
    "many-as-one": "assets/img/topics/many-as-one.png",
    "unknown-language": "assets/img/topics/unknown-language.png",
    "transformer-from-scratch": "assets/img/topics/transformer-from-scratch.png",
  },

  bookImages: {
    "The Understanding Machine": "assets/img/topics/understanding-machine.png",
    "Gödel, Escher, Bach": "assets/img/topics/geb.jpg",
    "The Master and Margarita": "projects/master-and-margarita/cover.jpg",
    "Many as One": "assets/img/topics/many-as-one.png",
    "Deciphering an Unknown Language": "assets/img/topics/unknown-language.png",
    "Foundations of Research Engineering": "assets/img/topics/research-engineering.png",
  },

  works: [
    {
      id: "prw-video",
      title: "PRW Video · Person Search",
      kind: "Video",
      track: "Vision",
      year: "2026",
      featured: true,
      status: "Measured",
      motif: "trace",
      tone: "blue",
      claim:
        "The PRW test segment c6s2, searched frame by frame: a fine-tuned YOLO11m detector finds the people, an OSNet + ArcFace checkpoint embeds each crop, and the page re-ranks the gallery by appearance — every box and score read from the run, not drawn by hand.",
      metrics: [
        { label: "Frames", value: "34" },
        { label: "Detections", value: "219" },
        { label: "Rate", value: "4 fps" },
      ],
      video: "projects/prw-video/clip.mp4",
      // ?v= bumps the cached copy of the exhibit's HTML; raise it when the
      // bundled site changes, or browsers keep serving the old index.html.
      site: "projects/prw-video/?v=26",
    },
    {
      id: "overcooked",
      title: "Overcooked: Adaptive Systems",
      kind: "Lab",
      track: "RL",
      year: "2026",
      featured: true,
      status: "Open source",
      motif: "trace",
      tone: "green",
      claim:
        "A cooperative multi-agent testbed on the Overcooked-AI benchmark: actor-critic, PPO and MAPPO agents trained against population-based training, with every layout, run and comparison kept in a fork of the original environment.",
      metrics: [
        { label: "Algorithms", value: "4" },
        { label: "Environment", value: "Overcooked-AI" },
        { label: "Agents", value: "Cooperative" },
      ],
      repo: "overcooked_ai",
    },
    {
      id: "moral-alignment",
      title: "Moral Alignment of LLMs",
      kind: "Experiment",
      track: "Alignment",
      year: "2026",
      featured: true,
      status: "Open source",
      motif: "orbits",
      tone: "red",
      claim:
        "Quantised Gemma and Mistral 7B fine-tuned with PPO and LoRA to play iterated matrix games against fixed strategies, measuring whether the model acts under a stated moral framework or the one that simply maximises payoff.",
      metrics: [
        { label: "Models", value: "2" },
        { label: "Method", value: "PPO + LoRA" },
        { label: "Games", value: "Iterated" },
      ],
      repo: "https://github.com/cico-rial/llm-moral-alignment",
    },
    {
      id: "qwen-visualiser",
      title: "Depth Atlas · Qwen Visualiser",
      kind: "Atlas",
      track: "Interpretability",
      year: "2026",
      status: "Measured",
      motif: "mesh",
      tone: "blue",
      claim:
        "Fifteen interactive, data-backed views of what every layer of Qwen2.5-3B-Instruct computes — logit lens, per-head attention, direct logit attribution, MLP maxima — read from a committed run, with no illustrative values anywhere.",
      metrics: [
        { label: "Views", value: "15" },
        { label: "Blocks", value: "36" },
        { label: "Model", value: "Qwen2.5-3B" },
      ],
      repo: "Qwen-Visualiser",
      site: "https://shariq101.github.io/Qwen-Visualiser/",
    },
    {
      id: "distill-lab",
      title: "Distillation Lab",
      kind: "Lab",
      track: "Vision",
      year: "2026",
      status: "Measured",
      motif: "bars",
      tone: "gold",
      claim:
        "A 1.18-million-parameter student distilled twice — once from ResNet-50 and once from ViT-L/16 — and shown side by side: per-class accuracy, distribution divergence, generated digits and Grad-CAM, all read from four run files.",
      metrics: [
        { label: "Parameters", value: "1.18M" },
        { label: "Teachers", value: "2" },
        { label: "Pages", value: "5" },
      ],
      repo: "distillLab",
      site: "https://shariq101.github.io/distillLab/",
    },
    {
      id: "neuron-scientist",
      title: "Neuron Scientist",
      kind: "Atlas",
      track: "Interpretability",
      year: "2026",
      featured: true,
      status: "Measured",
      motif: "atlas",
      tone: "red",
      claim:
        "A falsifiable unit-by-unit audit: 1,152 AlexNet channels under six tests each, then 929,280 DeepSeek-V2-Lite MoE neurons across layers 1–10 — every accepted, rejected and inconclusive verdict kept in the record.",
      metrics: [
        { label: "Hypotheses", value: "5.5M" },
        { label: "DeepSeek neurons", value: "929,280" },
        { label: "Coverage", value: "100%" },
      ],
      site: "projects/neuron-scientist/",
    },
    {
      id: "karpathy-reader",
      title: "The Karpathy Reader",
      kind: "Course",
      track: "Courses",
      year: "2026",
      featured: true,
      status: "Published",
      motif: "pages",
      tone: "gold",
      claim:
        "A 45-lesson, line-by-line reading of six repositories by Andrej Karpathy — micrograd, makemore, minGPT, nanoGPT, minbpe and llm.c. Every code block is a real excerpt; every annotation is attached to the line it changes.",
      metrics: [
        { label: "Lessons", value: "45" },
        { label: "Repositories", value: "6" },
        { label: "Names counted", value: "32,033" },
      ],
      site: "projects/karpathy-reader/",
    },
    {
      id: "pacman-rl-lab",
      title: "PAC//LAB",
      kind: "Lab",
      track: "RL",
      year: "2026",
      featured: true,
      status: "Measured",
      motif: "trace",
      tone: "blue",
      claim:
        "An independent 1980 arcade-rules Pac-Man simulator and RL observatory: tabular Q through Rainbow and BBF, with reward curves, Q/V maps, credit traces and a replay, all read from a bundled run. No ROM, no emulator, no clone code.",
      metrics: [
        { label: "Board", value: "28×31" },
        { label: "Agent", value: "Tabular Q" },
        { label: "Demo run", value: "15,000" },
      ],
      site: "projects/pacman-rl-lab/",
    },
    {
      id: "rl-dungeon",
      title: "Dungeon/RL",
      kind: "Lab",
      track: "RL",
      year: "2026",
      status: "Tested",
      motif: "trace",
      tone: "gold",
      claim:
        "Seven learners in one 33×23 dungeon — TD(0), SARSA, Q-learning, actor-critic, PPO, GRPO and population-based training — each with a live explored map, value surface, policy and reward curves, plus an AlphaZero-style PUCT planner that distils its search into a policy. And a playable Freedoom level: the real IWAD rendered in first person, with the agent’s POV and a take-control mode. Nothing is pre-baked.",
      metrics: [
        { label: "Algorithms", value: "7" },
        { label: "Live game", value: "Freedoom" },
        { label: "Install", value: "None" },
      ],
      site: "projects/rl-dungeon/",
    },
    {
      id: "visionatlas-rung1",
      title: "VisionAtlas · Rung 1",
      kind: "Atlas",
      track: "Vision",
      year: "2026",
      status: "Measured",
      motif: "atlas",
      tone: "gold",
      ladder: { rung: 1, model: "AlexNet", family: "torchvision", units: "10,344 units" },
      claim:
        "Every one of 10,344 unit-like objects in a deployed AlexNet, measured on one corpus: activation statistics, top stimuli, concept selectivity, causal ablation, held-out explanations and a numeric grade.",
      metrics: [
        { label: "Units", value: "10,344" },
        { label: "Conv maps", value: "1,152" },
        { label: "Hidden FC", value: "8,192" },
      ],
      site: "projects/visionatlas-rung1/",
      pages: [
        { label: "Census", href: "projects/visionatlas-rung1/census.html" },
        { label: "Atlas", href: "projects/visionatlas-rung1/atlas.html" },
        { label: "Visuals", href: "projects/visionatlas-rung1/visuals.html" },
        { label: "Neurons", href: "projects/visionatlas-rung1/neurons.html" },
        { label: "Methods", href: "projects/visionatlas-rung1/methods.html" },
      ],
    },
    {
      id: "visionatlas-vgg16",
      title: "VisionAtlas · VGG-16",
      kind: "Atlas",
      track: "Vision",
      year: "2026",
      status: "Measured",
      motif: "ladder",
      tone: "gold",
      ladder: { rung: 2, model: "VGG-16", family: "completion pass", units: "12,416 units" },
      claim:
        "The full VGG-16 population rather than the week-5 sample: 4,224 conv maps and 8,192 FC units, an exhaustive ablation, per-unit receptive fields, a transformed activation-maximisation gallery and the depth curve against AlexNet.",
      metrics: [
        { label: "Units", value: "12,416" },
        { label: "Conv maps", value: "4,224" },
        { label: "Layers", value: "13" },
      ],
      site: "projects/visionatlas-vgg16/",
      pages: [
        { label: "Units", href: "projects/visionatlas-vgg16/units.html" },
        { label: "Experiments", href: "projects/visionatlas-vgg16/experiments.html" },
        { label: "Methods", href: "projects/visionatlas-vgg16/methods.html" },
      ],
    },
    {
      id: "visionatlas-resnet50",
      title: "VisionAtlas · Rung 5",
      kind: "Atlas",
      track: "Vision",
      year: "2026",
      status: "Measured",
      motif: "mesh",
      tone: "gold",
      ladder: { rung: 5, model: "ResNet-50", family: "ImageNet-1k V2", units: "16,168 units" },
      claim:
        "The ResNet-50 protocol on real images: 16,168 primary units, a 5,220-image corpus frozen by hash, 14 experiments and 25 pre-registered hypotheses — with every number read from a file the run wrote.",
      metrics: [
        { label: "Units", value: "16,168" },
        { label: "Experiments", value: "14" },
        { label: "Hypotheses", value: "25" },
      ],
      site: "projects/visionatlas-resnet50/",
      pages: [
        { label: "Units", href: "projects/visionatlas-resnet50/units.html" },
        { label: "Families", href: "projects/visionatlas-resnet50/families.html" },
        { label: "Causal", href: "projects/visionatlas-resnet50/causal.html" },
        { label: "Methods", href: "projects/visionatlas-resnet50/methods.html" },
      ],
    },
    {
      id: "visionatlas-dino",
      title: "VisionAtlas · Rung 7",
      kind: "Atlas",
      track: "Vision",
      year: "2026",
      status: "Measured",
      motif: "orbits",
      tone: "gold",
      ladder: { rung: 7, model: "DINOv2 ViT-L/14", family: "base + reg4", units: "98,688 units" },
      claim:
        "An exhaustive census of DINOv2 ViT-L/14 run twice, with and without four register tokens: 98,688 attention heads and MLP neurons, tested for registers, cross-rung roles, correspondence, copying and every ablation.",
      metrics: [
        { label: "Units", value: "98,688" },
        { label: "Blocks", value: "24" },
        { label: "Checkpoints", value: "2" },
      ],
      site: "projects/visionatlas-dino/",
      pages: [
        { label: "Census", href: "projects/visionatlas-dino/census.html" },
        { label: "Heads", href: "projects/visionatlas-dino/heads.html" },
        { label: "Tokens", href: "projects/visionatlas-dino/tokens.html" },
        { label: "Cross-rung", href: "projects/visionatlas-dino/crossrung.html" },
        { label: "Methods", href: "projects/visionatlas-dino/methods.html" },
      ],
    },
    {
      id: "neuron-cartography",
      title: "Neuron Cartography",
      kind: "Atlas",
      track: "Interpretability",
      year: "2026",
      featured: true,
      status: "Measured",
      motif: "atlas",
      tone: "green",
      claim:
        "An exhaustive map of every MLP neuron in Qwen2.5-0.5B: which prompts recruit it, what it clusters with, whether removing it changes the answer, and whether a silent neuron can be made to fire.",
      metrics: [
        { label: "Neurons", value: "116,736" },
        { label: "Layers", value: "24" },
        { label: "Unit", value: "SwiGLU" },
      ],
      site: "projects/neuron-cartography/",
    },
    {
      id: "deepseek-cartography",
      title: "DeepSeek Cartography",
      kind: "Atlas",
      track: "Interpretability",
      year: "2026",
      status: "Measured",
      motif: "mesh",
      tone: "green",
      claim:
        "A routing-aware map of DeepSeek-V2-Lite, re-derived for a mixture of experts. The instrument and statistics were measured against planted structure; the checkpoint tranche is designed, not claimed.",
      metrics: [
        { label: "Neurons", value: "2.4M" },
        { label: "Experts", value: "1,664" },
        { label: "MoE layers", value: "26" },
      ],
      site: "projects/deepseek-cartography/",
    },
    {
      id: "understanding-machine",
      title: "The Understanding Machine",
      kind: "Book",
      track: "Books",
      year: "2026",
      featured: true,
      status: "Published",
      motif: "pages",
      tone: "ink",
      claim:
        "A graduate course, interactive textbook and laboratory that reverse-engineers how transformers turn tokens and pixels into understanding — from a single perceptron to the interpretability of a tiny vision-language model.",
      metrics: [
        { label: "Chapters", value: "120" },
        { label: "Labs", value: "24" },
        { label: "Pages", value: "749" },
      ],
      site: "projects/understanding-machine/",
    },
    {
      id: "a-neuron-is-a-distinction",
      title: "A Neuron Is a Distinction",
      kind: "Essay-site",
      track: "Interpretability",
      year: "2026",
      status: "Measured",
      motif: "orbits",
      tone: "red",
      claim:
        "One unit in a fine-tuned ResNet-18 comes to fire for the side profile itself, across every animal family. The site follows it from its strongest inputs through its neighbours and readers.",
      metrics: [
        { label: "Families", value: "4" },
        { label: "Directions", value: "2" },
        { label: "Pages", value: "7" },
      ],
      site: "projects/a-neuron-is-a-distinction/",
    },
    {
      id: "geb-companion",
      title: "Gödel, Escher, Bach",
      kind: "Annotated edition",
      track: "Books",
      year: "2026",
      status: "Published",
      motif: "pages",
      tone: "red",
      claim:
        "A paragraph-by-paragraph companion to Hofstadter's GEB: every source paragraph set beside a long commentary, the MIU-system executed, every count computed by the project's own engines and every quotation held against the scan.",
      metrics: [
        { label: "Chapters", value: "I–VI" },
        { label: "System", value: "MIU" },
        { label: "Source", value: "1979" },
      ],
      site: "projects/geb/",
      files: [{ label: "EPUB", href: "projects/geb/companion.epub" }],
    },
    {
      id: "master-and-margarita",
      title: "The Master and Margarita",
      kind: "Companion",
      track: "Books",
      year: "2026",
      status: "Published",
      motif: "pages",
      tone: "red",
      claim:
        "A reading companion to Bulgakov's novel in three worlds: Moscow under surveillance, Yershalaim under empire, and the fantastic that connects them. A chapter map, six turning points, and the argument about cowardice and mercy.",
      metrics: [
        { label: "Chapters", value: "32" },
        { label: "Worlds", value: "3" },
        { label: "Epilogue", value: "1" },
      ],
      site: "projects/master-and-margarita/",
    },
    {
      id: "many-as-one",
      title: "Many as One",
      kind: "Book",
      track: "Books",
      year: "2026",
      status: "Published",
      motif: "mesh",
      tone: "sand",
      claim:
        "A first-principles book and interactive laboratory on swarms, selves and cooperative multi-agent reinforcement learning, built from one agent in a dark room to a scaling paper.",
      metrics: [
        { label: "Chapters", value: "18" },
        { label: "Laboratories", value: "18" },
        { label: "Words", value: "42,000" },
      ],
      site: "projects/many-as-one/",
      files: [{ label: "PDF", href: "projects/downloads/many-as-one.pdf" }],
    },
    {
      id: "unknown-language",
      title: "Deciphering an Unknown Language",
      kind: "Book",
      track: "Books",
      year: "2026",
      status: "Published",
      motif: "tokens",
      tone: "green",
      claim:
        "An 18-chapter textbook on reading scripts no one can read — and a 70-minute episode with 65 typeset slides, word-timed captions and 6 ms of drift across the hour.",
      metrics: [
        { label: "Chapters", value: "18" },
        { label: "Pages", value: "122" },
        { label: "Audio drift", value: "6 ms" },
      ],
      files: [
        { label: "PDF", href: "projects/downloads/deciphering-an-unknown-language.pdf" },
      ],
    },
    {
      id: "decipherment-atlas",
      title: "The Decipherment Atlas",
      kind: "Course",
      track: "Courses",
      year: "2026",
      status: "Published",
      motif: "tokens",
      tone: "gold",
      claim:
        "32 techniques across six eras, each recording what it assumes, the failure it removed and the residual it left — with ten browser labs that implement the algorithms themselves.",
      metrics: [
        { label: "Techniques", value: "32" },
        { label: "Chapters", value: "11" },
        { label: "Labs", value: "10" },
      ],
      site: "projects/decipherment-atlas/",
    },
    {
      id: "transformer-from-scratch",
      title: "Transformer From Scratch",
      kind: "Tool",
      track: "Tools",
      year: "2026",
      status: "Tested",
      motif: "blocks",
      tone: "green",
      claim:
        "A decoder-only GPT in pure Python and NumPy: every forward pass hand-written, every backward pass hand-derived and verified by numerical gradient checking, with two companion volumes.",
      metrics: [
        { label: "Runtime", value: "NumPy" },
        { label: "Backward", value: "Derived" },
        { label: "Checks", value: "Grad" },
      ],
      files: [
        { label: "PDF · theory", href: "projects/downloads/transformer-from-scratch-theory.pdf" },
        { label: "PDF · code", href: "projects/downloads/transformer-from-scratch-code.pdf" },
      ],
    },
  ],

  books: [
    {
      title: "The Understanding Machine",
      subtitle: "From a perceptron to a vision-language model",
      kind: "Textbook & laboratory",
      year: "2026",
      theme: "ink",
      meta: "120 chapters · 24 labs",
      blurb:
        "A graduate course and interactive textbook that reverse-engineers how transformers turn tokens and pixels into understanding.",
      href: "projects/understanding-machine/",
      linkLabel: "Open the book",
    },
    {
      title: "Gödel, Escher, Bach",
      subtitle: "An annotated companion",
      kind: "Annotated edition",
      year: "2026",
      theme: "red",
      meta: "Chapters I–VI · MIU lab",
      blurb:
        "Every source paragraph beside a long commentary, with the MIU-system executed and every count computed by the project's own engines.",
      href: "projects/geb/",
      linkLabel: "Open the companion",
      extra: [
        { label: "Course", href: "projects/geb/course/" },
        { label: "EPUB", href: "projects/geb/companion.epub" },
      ],
    },
    {
      title: "The Master and Margarita",
      subtitle: "Bulgakov's novel in three worlds",
      kind: "Reading companion",
      year: "2026",
      theme: "red",
      meta: "32 chapters · 3 worlds",
      blurb:
        "A structural and thematic companion to Bulgakov: the Moscow satire, the Yershalaim novel, and the fantastic, mapped chapter by chapter without reproducing a translation.",
      href: "projects/master-and-margarita/",
      linkLabel: "Enter the companion",
    },
  ],

  writing: [
    {
      title: "Fit is not identification",
      year: "2026",
      kind: "Essay",
      excerpt:
        "A fluent output is not a solved language. Why decipherment has to keep observation separate from interpretation, and fit separate from identification.",
      href: "writing/fit-is-not-identification.html",
      source: "Adapted from the project notes for Deciphering an Unknown Language",
    },
    {
      title: "Measured, then drawn",
      year: "2026",
      kind: "Essay",
      excerpt:
        "The rule behind every atlas on this site: a number on the page has a provenance, and a figure that cannot point at a file does not get drawn.",
      href: "writing/measured-then-drawn.html",
      source: "Adapted from the method notes for the VisionAtlas and neuron-map projects",
    },
  ],

  /* Additional complete sites, listed on archive.html and served from projects/. */
  archive: [
    {
      title: "Neuron Function Atlas",
      kind: "Atlas",
      year: "2026",
      excerpt:
        "A preregistered discovery cascade for all 396,288 MLP neurons of Qwen2.5-3B: unit cards, selectivity, causal attribution, dictionaries, descriptions and verification.",
      site: "projects/qwen-neuron-discovery/",
    },
    {
      title: "The Abliteration Atlas",
      kind: "Atlas",
      year: "2026",
      excerpt:
        "A measured, layer-by-layer report on refusal-direction ablation in DeepSeek-R1-Distill-Llama-8B: four deletion steps, capability cost, controls, and every generation.",
      site: "projects/abliteration-atlas/",
    },
    {
      title: "The Recursive Self-Improvement Atlas",
      kind: "Atlas",
      year: "2026",
      excerpt:
        "Ninety papers, essays and systems, from the 1847 anticipation of machines that remedy their own defects to the 2026 frontier — with the evidence behind each step.",
      site: "projects/rsi-atlas/",
    },
    {
      title: "Understanding AI from the Inside",
      kind: "Annotated edition",
      year: "2026",
      excerpt:
        "A paragraph-by-paragraph annotated edition of the 2026 mechanistic-interpretability survey, with first-principles annotations and runnable experiments.",
      site: "projects/mi-inside/",
    },
    {
      title: "Style Is a Direction",
      kind: "Replication",
      year: "2026",
      excerpt:
        "A from-scratch replication of the style-vector method on 197 real chess players, with an explorable essay whose every figure comes from the run.",
      site: "projects/style-vectors/",
    },
    {
      title: "Harness-Zero",
      kind: "Course",
      year: "2026",
      excerpt:
        "Fourteen weeks on agent harnesses, harness optimisation, supervised fine-tuning and harness distillation, built around Harness-Zero (arXiv:2609.24974).",
      site: "projects/harness-zero-course/",
    },
    {
      title: "The Dictionary Inside",
      kind: "Course",
      year: "2026",
      excerpt:
        "Fourteen weeks on sparse dictionary learning and the science of language-model features, from a 512-neuron MLP to the frontier.",
      site: "projects/monosemantic-course/",
    },
    {
      title: "The Measurement Engine",
      kind: "Course",
      year: "2026",
      excerpt:
        "A sixteen-week graduate course on language-model evaluation: measurement theory, tokenisation, scoring, harness architecture, statistics and reproducibility.",
      site: "projects/eval-harness-course/",
    },
  ],
};
