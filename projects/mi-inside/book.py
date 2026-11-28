"""The spine of the book: parts, chapters, labs, appendices.

This module is the single source of truth. The builder derives navigation,
table of contents, previous/next links, part pages, the search index and the
measured statistics from these records. Adding a chapter means adding a record
here and a source fragment in src/.
"""

PARTS = [
    dict(
        id="p1", numeral="I", title="The wager",
        sub="Why interpretability, and what would count as an answer",
        blurb="A safety case is only as strong as the evidence behind it. This part "
              "sets up the question the whole survey turns on — does understanding how "
              "a model works actually make it safer? — and shows why behaviour alone "
              "cannot answer it. Then it draws the map of interpretability methods and "
              "fixes the vocabulary used for the remaining thirty-odd chapters.",
    ),
    dict(
        id="p2", numeral="II", title="Foundations",
        sub="The objects, and the words we use for them",
        blurb="Mechanistic interpretability is a claim about computation, not a "
              "metaphor about brains. Here we write the transformer down explicitly — "
              "residual stream, attention as a bilinear routing operation, MLP as a "
              "key-value memory — and define what a feature, a circuit and an "
              "intervention are, so that later claims can be false.",
    ),
    dict(
        id="p3", numeral="III", title="Four hypotheses",
        sub="The assumptions the whole programme stands on",
        blurb="Almost every method in this survey inherits four empirical bets: that "
              "representations are linear, that features outnumber dimensions, that a "
              "model has privileged access to its own states, and that mechanisms "
              "recur across models. Each bet is stated precisely, tested where it has "
              "been tested, and marked where it has not.",
    ),
    dict(
        id="p4", numeral="IV", title="Dictionaries",
        sub="The vocabulary a network actually uses",
        blurb="If a neuron is not a concept, what is? Sparse dictionary learning "
              "answers with a different unit: a direction in activation space that "
              "fires rarely and means something. This part covers the sparse coding "
              "problem, the anatomy of a sparse autoencoder, its variants, and the "
              "failure modes that decide whether a dictionary is an instrument or a "
              "Rorschach test.",
    ),
    dict(
        id="p5", numeral="V", title="Circuits",
        sub="How units compose into a mechanism",
        blurb="Features are nouns; circuits are sentences. This part covers discovery "
              "on the model's own computational graph, discovery inside replacement "
              "models, and the causal verification that separates a plausible wiring "
              "diagram from a mechanism. It closes with the five-dimension evaluation "
              "framework the survey proposes.",
    ),
    dict(
        id="p6", numeral="VI", title="Reading a representation",
        sub="Decoding, verbalising, and the limits of both",
        blurb="A vector is not a sentence. Lenses decode it into the output "
              "vocabulary, Jacobian methods ask what it is disposed to influence, "
              "Patchscopes and LatentQA ask the model to say what it contains, and "
              "probes ask whether a property is linearly decodable. Each answers a "
              "different question; conflating them is the field's most common error.",
    ),
    dict(
        id="p7", numeral="VII", title="Time and data",
        sub="Where mechanisms come from, and what put them there",
        blurb="A mechanism has a history. This part treats training as an object of "
              "explanation — formation, consolidation, phase transitions — and then "
              "traces behaviour back to training data, from verbatim memorisation to "
              "gradient influence. It ends with models built to be interpretable on "
              "purpose, and the capability price they pay.",
    ),
    dict(
        id="p8", numeral="VIII", title="Orientations",
        sub="Six ways to do this work, and how to choose",
        blurb="Pragmatic, ambitious, developmental, causal-historical, introspective, "
              "automated. These are not rival theories but different contracts about "
              "what an explanation owes you. The survey's decision framework is "
              "reconstructed here as a practical instrument, with the trade-offs made "
              "explicit.",
    ),
    dict(
        id="p9", numeral="IX", title="Safety",
        sub="From understanding to intervention, and the risks of the attempt",
        blurb="Erasure, editing, steering, monitoring, agents. What has actually been "
              "demonstrated, on what scale, with what controls — and what interpretability "
              "itself can break. The honest answer includes false confidence, "
              "deployment failure, adversarial exploitation and opportunity cost.",
    ),
    dict(
        id="p10", numeral="X", title="The edge of the map",
        sub="What these techniques cannot prove, and where the work goes next",
        blurb="A survey that only lists successes is a brochure. This part states the "
              "limitations as theorems where possible and as honest failure modes where "
              "not: underdetermination, proxy fidelity, ontology, scale, adversarial "
              "robustness, and the gap between a mechanism and a safety guarantee.",
    ),
    dict(
        id="p11", numeral="XI", title="A research programme",
        sub="Ten experiments, designed to be run",
        blurb="The last part converts the open problems into a funded-looking research "
              "plan: ten questions, each with a hypothesis, an apparatus, a dataset, a "
              "falsification condition, a compute budget, and a result. Where a result "
              "could be produced on one machine, it was.",
    ),
    dict(
        id="p12", numeral="XII", title="Extensions",
        sub="Where the survey stops, and what lies just past it",
        blurb="Four extensions the survey flags but does not develop: images and multimodal "
               "models, reasoning traces, agents acting over long horizons, and architectures "
               "that are not transformers. Each is a place where the instruments of Parts IV–VI "
               "meet a substrate they were not designed for.",
    ),    dict(
        id="p13", numeral="XIII", title="Case studies",
        sub="Mechanisms, taken apart",
        blurb="Twenty-five worked cases, each one mechanism followed from the behaviour to the weights and "
              "back again: induction, indirect object identification, grokking, refusal, backdoors, "
              "steering, superposition, dictionary scaling, model diffing and reasoning traces. "
              "Where this edition measured the numbers, they are given.",
    ),

]

CHAPTERS = [
    # ---------------- Part I ----------------
    dict(id="ch01", part="p1", n=1, title="The safety question",
         kicker="The wager",
         lede="A survey of mechanistic interpretability for AI safety has to answer a "
              "prior question: what would it mean for an internal explanation to make a "
              "system safer? The paper's answer is a chain of evidence, not a definition.",
         lab="lab01", tags=["safety case", "evidence", "interpretability", "survey scope"]),
    dict(id="ch02", part="p1", n=2, title="What behaviour cannot tell you",
         kicker="The limits of evaluation",
         lede="Benchmarks measure what a model does on inputs someone thought of. "
              "Deception, sandbagging and hidden objectives are defined by what happens "
              "on inputs nobody thought of — which is exactly where behavioural "
              "evaluation goes blind.",
         lab="lab02", tags=["behavioural evaluation", "deception", "backdoor", "sandbagging", "distribution shift"]),
    dict(id="ch03", part="p1", n=3, title="The interpretability landscape",
         kicker="A map, not a hierarchy",
         lede="Five families of method claim the word interpretability. They answer "
              "different questions and licence different claims. Drawing the map first "
              "prevents the field's characteristic mistake: using a method from one "
              "family to answer a question that belongs to another.",
         lab=None, tags=["taxonomy", "concept-based", "attribution", "saliency", "probing", "mechanistic"]),

    # ---------------- Part II ----------------
    dict(id="ch04", part="p2", n=4, title="Behavioural versus mechanistic understanding",
         kicker="Two kinds of claim",
         lede="'The model learned the rule' and 'the model implements the rule with this "
              "circuit' are different claims with different evidence. Keeping them "
              "apart is the discipline that makes the rest of the book usable.",
         lab="lab03", tags=["Marr", "levels of analysis", "mechanism", "evidence ladder", "falsification"]),
    dict(id="ch05", part="p2", n=5, title="Neurons are not concepts",
         kicker="Polysemanticity",
         lede="The first thing anyone does with a network is look at a neuron. The "
              "second thing is notice it fires for cat faces, car grills and the word "
              "'however'. Polysemanticity is not noise; it is a consequence of "
              "representing more properties than you have dimensions.",
         lab="lab04", tags=["polysemanticity", "neurons", "features", "superposition", "unit of analysis"]),
    dict(id="ch06", part="p2", n=6, title="The transformer, written out",
         kicker="Computation",
         lede="Attention is a soft lookup. An MLP is a key-value memory. The residual "
              "stream is a shared bus that every layer reads and writes. These three "
              "sentences, written as equations, are the entire mechanical substrate of "
              "everything that follows.",
         lab="lab05", tags=["residual stream", "attention", "QK", "OV", "MLP", "layer norm", "computation"]),
    dict(id="ch07", part="p2", n=7, title="Circuits",
         kicker="Mechanism",
         lede="A circuit is a subgraph whose removal changes a behaviour and whose "
              "reinstatement restores it. That definition is deliberately operational: "
              "it makes 'circuit' a testable claim rather than a diagram.",
         lab="lab06", tags=["circuits", "paths", "composition", "ablation", "faithfulness"]),

    # ---------------- Part III ----------------
    dict(id="ch08", part="p3", n=8, title="The linear representation hypothesis",
         kicker="Hypothesis one",
         lede="If meaning is a direction, then arithmetic on meanings is arithmetic on "
              "vectors, and interventions are projections. This is the load-bearing "
              "assumption behind steering vectors, concept erasure and half the "
              "dictionary literature.",
         lab="lab07", tags=["linear representation", "directions", "probing", "steering", "concept erasure"]),
    dict(id="ch09", part="p3", n=9, title="Superposition",
         kicker="Hypothesis two",
         lede="A layer has d dimensions and the world has more than d properties. "
              "Compressed sensing says you can still recover them — if they are sparse. "
              "Superposition is the reason neurons are polysemantic and the reason "
              "dictionaries are necessary.",
         lab="lab08", tags=["superposition", "compressed sensing", "sparsity", "interference", "toy models"]),
    dict(id="ch10", part="p3", n=10, title="Privileged access",
         kicker="Hypothesis three",
         lede="Can a model tell you what it is representing? Introspection would be the "
              "cheapest interpretability method ever built. The evidence says it is "
              "possible under favourable conditions and unreliable outside them.",
         lab="lab09", tags=["introspection", "privileged access", "self-report", "LatentQA", "calibration"]),
    dict(id="ch11", part="p3", n=11, title="Universality and the platonic hypothesis",
         kicker="Hypothesis four",
         lede="If the same feature appears in every model that has seen enough of the "
              "world, then a mechanism found once is a mechanism found everywhere. That "
              "would make interpretability cumulative. The evidence is suggestive, "
              "partial, and often confounded by the data.",
         lab="lab10", tags=["universality", "platonic representation", "transfer", "model diffing", "convergence"]),

    # ---------------- Part IV ----------------
    dict(id="ch12", part="p4", n=12, title="The sparse coding problem",
         kicker="Why dictionaries",
         lede="You cannot look up a concept in a weight matrix. Dictionary learning "
              "poses the lookup as an optimisation: find an overcomplete set of "
              "directions such that each activation is a sparse non-negative "
              "combination of them.",
         lab="lab11", tags=["sparse coding", "dictionary learning", "overcomplete", "L1", "reconstruction"]),
    dict(id="ch13", part="p4", n=13, title="Anatomy of a sparse autoencoder",
         kicker="The instrument",
         lede="Encoder, ReLU, decoder, unit-norm columns, an L1 penalty and a "
              "reconstruction loss. Every design choice in that sentence is a "
              "bargain, and the bargains explain most of the reported failures.",
         lab="lab11", tags=["SAE", "encoder", "decoder", "L1", "sparsity", "reconstruction", "dead features"]),
    dict(id="ch14", part="p4", n=14, title="Variants and the shrinkage wars",
         kicker="Better dictionaries",
         lede="Gated SAEs separate detection from magnitude. Top-k fixes the number of "
              "active features. JumpReLU learns a threshold. Each fixes a known defect "
              "and introduces a new comparison problem: the baseline moved.",
         lab="lab12", tags=["Gated SAE", "TopK", "JumpReLU", "Matryoshka", "shrinkage", "evaluation"]),
    dict(id="ch15", part="p4", n=15, title="How dictionaries fail",
         kicker="Failure modes",
         lede="Dead features, duplicated features, absorption, splitting, seed "
              "instability, and a deeper identifiability problem: many dictionaries "
              "reconstruct equally well and mean different things. A dictionary without "
              "a stability report is a hypothesis, not a measurement.",
         lab="lab13", tags=["dead features", "feature duplication", "absorption", "instability", "identifiability"]),
    dict(id="ch16", part="p4", n=16, title="Transcoders, crosscoders, cross-layers",
         kicker="Beyond one layer",
         lede="An SAE explains a layer's output. A transcoder explains a computation. A "
              "crosscoder compares two models. Choosing among them is choosing what "
              "question you want answered, not which tool is newest.",
         lab="lab14", tags=["transcoder", "crosscoder", "CLT", "cross-layer", "replacement model"]),
    dict(id="ch17", part="p4", n=17, title="Case study: induction heads in a dictionary",
         kicker="Worked example",
         lede="Induction is the cleanest known mechanism in a transformer: a previous-"
              "token head writes a pointer, a matching head reads it. Watching a "
              "dictionary recover that story — and fail to — is the best calibration "
              "available for what SAE features do and do not capture.",
         lab="lab15", tags=["induction heads", "in-context learning", "case study", "SAE", "circuits"]),
    dict(id="ch18", part="p4", n=18, title="What a dictionary owes you",
         kicker="Alternatives",
         lede="PCA, ICA, NMF, supervised decomposition, and plain clustering all "
              "produce units. The question is which unit supports which inference. This "
              "chapter sets the comparison criteria the survey uses and shows why "
              "'our features look interpretable' is not one of them.",
         lab=None, tags=["PCA", "ICA", "NMF", "dictionary baselines", "evaluation"]),

    # ---------------- Part V ----------------
    dict(id="ch19", part="p5", n=19, title="Discovery on the computational graph",
         kicker="Circuits I",
         lede="ACDC asks which edges can be removed without changing the answer. EAP "
              "asks the same question with gradients instead of forward passes. Both "
              "produce a subgraph; neither produces a mechanism until you check it.",
         lab="lab16", tags=["ACDC", "EAP", "attribution patching", "edge pruning", "circuit discovery"]),
    dict(id="ch20", part="p5", n=20, title="Replacement models and attribution graphs",
         kicker="Circuits II",
         lede="Instead of pruning the real model, build a smaller interpretable model "
              "that reproduces it, then read the small model. Circuit tracing on "
              "cross-layer transcoders is the most ambitious version of this idea, and "
              "the one with the most informative failure rate.",
         lab="lab17", tags=["CLT", "attribution graph", "circuit tracing", "replacement model", "fidelity"]),
    dict(id="ch21", part="p5", n=21, title="Causal verification",
         kicker="Circuits III",
         lede="Ablate, patch, swap, and intervene on the abstraction itself. Necessity, "
              "sufficiency, interchange-intervention accuracy and causal abstraction "
              "are four different tests; a circuit that passes one can fail the others.",
         lab="lab18", tags=["ablation", "activation patching", "IIA", "causal abstraction", "necessity", "sufficiency"]),
    dict(id="ch22", part="p5", n=22, title="A framework for evaluating mechanistic claims",
         kicker="The five dimensions",
         lede="Faithfulness, completeness, stability, causal validity, human "
              "interpretability. The survey's contribution is not the list but the "
              "protocol: what to measure, in what order, and what counts as a pass.",
         lab="lab19", tags=["evaluation", "faithfulness", "completeness", "stability", "causal validity", "protocol"]),

    # ---------------- Part VI ----------------
    dict(id="ch23", part="p6", n=23, title="Logit lens and tuned lens",
         kicker="Decoding I",
         lede="Apply the unembedding to an intermediate layer and you get the model's "
              "current guess. It works surprisingly often, fails predictably, and "
              "measures a disposition rather than a content.",
         lab="lab20", tags=["logit lens", "tuned lens", "intermediate decoding", "residual stream"]),
    dict(id="ch24", part="p6", n=24, title="The Jacobian lens",
         kicker="Decoding II",
         lede="A representation's meaning is not only what it decodes to now, but what "
              "it would do downstream. The Jacobian lens answers the counterfactual "
              "question — and makes explicit that 'meaning' has a causal definition.",
         lab=None, tags=["Jacobian", "disposition", "causal effect", "attribution"]),
    dict(id="ch25", part="p6", n=25, title="Verbalisation: Patchscopes and LatentQA",
         kicker="Decoding III",
         lede="Put the activation into a prompt and ask the model about it. "
              "Verbalisation is powerful, cheap, and easy to fool — the model can "
              "confabulate fluently, and fluency is not evidence.",
         lab="lab21", tags=["Patchscopes", "LatentQA", "verbalisation", "confabulation", "self-report"]),
    dict(id="ch26", part="p6", n=26, title="Probing and its discontents",
         kicker="Readability is not use",
         lede="A probe can decode a property the model never uses. That single fact "
              "invalidates most causal language in the probing literature — and makes "
              "probing indispensable for detection, where use is not the question.",
         lab="lab22", tags=["probing", "selectivity", "amnesic probing", "MDL", "causality"]),
    dict(id="ch27", part="p6", n=27, title="Diffing, localisation, and steering",
         kicker="Compare, find, push",
         lede="Compare two models to find what fine-tuning changed; localise a fact to "
              "an MLP block; add a direction to change a behaviour. These are the three "
              "operations safety work actually uses, and each has a characteristic "
              "failure.",
         lab="lab23", tags=["model diffing", "knowledge localisation", "ROME", "steering vectors", "representation engineering"]),

    # ---------------- Part VII ----------------
    dict(id="ch28", part="p7", n=28, title="Learning dynamics",
         kicker="Mechanisms have histories",
         lede="Induction heads appear in a bump, grokking happens after memorisation, "
              "and features consolidate before they specialise. Watching training is "
              "both an explanation of a mechanism and a tool for finding one.",
         lab="lab24", tags=["learning dynamics", "grokking", "phase transition", "developmental interpretability", "emergence"]),
    dict(id="ch29", part="p7", n=29, title="Training data attribution",
         kicker="Which examples did this?",
         lede="Verbatim matching finds memorised spans. Influence functions estimate "
              "the derivative of a prediction with respect to a training example. Both "
              "are answers to 'why this output?', at very different cost and precision.",
         lab="lab25", tags=["data attribution", "influence functions", "TRAK", "TracIn", "memorisation"]),
    dict(id="ch30", part="p7", n=30, title="Interpretability by design",
         kicker="Build it readable",
         lede="Sparse weights, sparse activations, sparse attention, KANs, MOLT. If "
              "interpretability can be trained in, the post-hoc problem disappears — at "
              "a price measured on a Pareto frontier the survey plots.",
         lab="lab26", tags=["weight sparsity", "feature sparsity", "KAN", "MOLT", "Pareto frontier"]),

    # ---------------- Part VIII ----------------
    dict(id="ch31", part="p8", n=31, title="Six orientations",
         kicker="Contracts, not tribes",
         lede="Pragmatic, ambitious, developmental, causal-historical, introspective, "
              "automated. Each buys a different kind of answer with a different kind of "
              "assumption. Naming the contract is how you decide whether a paper "
              "delivered.",
         lab=None, tags=["research orientations", "pragmatic", "ambitious", "developmental", "introspective", "automated"]),
    dict(id="ch32", part="p8", n=32, title="Automated interpretability and agents",
         kicker="Scaling the instrument",
         lede="An agent can propose hypotheses, run interventions and write reports "
              "faster than a human. It can also produce confident, well-formatted "
              "nonsense at scale. The guardrails are an interpretability problem in "
              "their own right.",
         lab="lab27", tags=["automation", "agents", "explanation generation", "governance", "evaluation"]),
    dict(id="ch33", part="p8", n=33, title="Choosing an orientation",
         kicker="The decision framework",
         lede="Given a safety question, a model, a budget and a deadline, which method "
              "family do you hire? The survey's framework is reconstructed as a "
              "decision procedure with explicit cost, latency and evidence columns.",
         lab=None, tags=["decision framework", "cost", "latency", "safety case", "method selection"]),

    # ---------------- Part IX ----------------
    dict(id="ch34", part="p9", n=34, title="Why internals, for safety",
         kicker="The case for intervention",
         lede="Black-box monitoring sees inputs and outputs. It cannot see a plan that "
              "was never verbalised, a capability that is being withheld, or a backdoor "
              "waiting for a trigger. Internals can — in principle. This chapter is "
              "about the distance between principle and practice.",
         lab=None, tags=["safety", "black-box", "monitoring", "jailbreak", "capability evaluation"]),
    dict(id="ch35", part="p9", n=35, title="Erasure, editing, steering, monitoring",
         kicker="Interventions",
         lede="PISCES removes a concept without retraining. ROME rewrites a fact in a "
              "weight matrix. Steering vectors add a mood. Monitors watch features dur-"
              "ing generation. Each has been demonstrated; none has been demonstrated "
              "to be robust against an adversary who knows it is there.",
         lab="lab28", tags=["concept erasure", "PISCES", "knowledge editing", "ROME", "steering", "monitoring"]),
    dict(id="ch36", part="p9", n=36, title="The risks of interpretability",
         kicker="When the instrument lies",
         lede="False confidence, operational failure, adversarial exploitation, "
              "opportunity cost. Interpretability is not a free good, and a safety "
              "argument that rests on an unverified mechanism is worse than no argument "
              "at all, because it feels like one.",
         lab=None, tags=["epistemic risk", "adversarial", "opportunity cost", "false confidence", "deployment"]),

    # ---------------- Part X ----------------
    dict(id="ch37", part="p10", n=37, title="What these techniques cannot prove",
         kicker="The negative space",
         lede="Underdetermination, proxy fidelity, ontology, scale, distribution shift, "
              "adversarial robustness, and the absence of a completeness theorem. Some "
              "of these are engineering problems. Some are mathematical. At least one "
              "may be a reason the programme cannot deliver what safety wants.",
         lab=None, tags=["limitations", "underdetermination", "proxy fidelity", "ontology", "completeness"]),
    dict(id="ch38", part="p10", n=38, title="The future of the work",
         kicker="Where it goes",
         lede="Standardised benchmarks with hidden ground truth, causal abstraction as "
              "a default, dictionaries that are stable by construction, monitors that "
              "run at inference time, and a theory of when a mechanism is enough. The "
              "survey's open problems, ordered by how much they block.",
         lab=None, tags=["open problems", "benchmarks", "causal abstraction", "inference-time", "theory"]),
    dict(id="ch39", part="p11", n=39, title="Ten experiments",
         kicker="The research programme",
         lede="Each open problem becomes a proposal: a question, a hypothesis, an "
              "apparatus, a dataset, a falsification condition, a budget, and — where "
              "one machine could produce it — a result. These are written to be run, "
              "not admired.",
         lab=None, tags=["research proposals", "experiments", "protocols", "results"]),

    # ---------------- Part XII ----------------
    dict(id="ch40", part="p12", n=40, title="When the input is an image",
         kicker="Multimodal interpretability",
         lede="A vision transformer turns a picture into a grid of patches. The vocabulary "
              "changes; the logic does not. But the units, the circuits and the failure modes "
              "are different enough that the instruments need re-derivation.",
         lab=None, tags=["vision transformer", "patches", "multimodal", "cross-modal", "attention"]),
    dict(id="ch41", part="p12", n=41, title="Reasoning traces and their faithfulness",
         kicker="Chain-of-thought",
         lede="A chain-of-thought is a behaviour, not a mechanism. The trace can be unfaithful "
              "in ways that are invisible from the output — which makes the reasoning model "
              "the hardest case for behavioural evaluation and the most interesting case for "
              "internals.",
         lab=None, tags=["chain-of-thought", "faithfulness", "reasoning", "monitoring", "unfaithful"]),
    dict(id="ch42", part="p12", n=42, title="Agents, tools, and long horizons",
         kicker="Beyond one token",
         lede="Circuit discovery explains one forward pass. An agent's behaviour unfolds over "
              "thousands of them. The gap is not a detail: it is where most safety-relevant "
              "behaviour actually lives.",
         lab=None, tags=["agents", "tool use", "long horizon", "trajectory", "planning"]),
    dict(id="ch44", part="p12", n=44, title="Embeddings, retrieval and memory",
         kicker="The context interface",
         lede="A retrieval system is a mechanism the model did not write, wired into a computation "
              "it did. Retrieved text is indistinguishable from instructions, and that is an "
              "architectural fact, not a prompt-engineering bug.",
         lab=None, tags=["embeddings", "retrieval", "RAG", "memory", "injection"]),
    dict(id="ch45", part="p12", n=45, title="Fine-tuning and model diffing",
         kicker="Comparative interpretability",
         lede="The questions that matter in deployment are comparative: what did this fine-tune "
              "change, what did this backdoor add, what did this unlearning remove? Crosscoders "
              "were invented to answer them.",
         lab=None, tags=["crosscoder", "fine-tuning", "diffing", "backdoor", "audit"]),
    dict(id="ch46", part="p12", n=46, title="Editing, unlearning and control",
         kicker="Interventions",
         lede="Editing a model is easy. Editing it without leaving the old capability somewhere is "
              "not. The restoration test is the measurement that separates the two.",
         lab=None, tags=["steering", "editing", "unlearning", "erasure", "restoration"]),
    dict(id="ch47", part="p12", n=47, title="Evaluation infrastructure",
         kicker="How the field checks itself",
         lede="The field's bottleneck is not methods but measurement: no shared hidden ground truth, "
              "no standard controls, no replication norm. This chapter specifies the infrastructure "
              "a serious programme would need.",
         lab=None, tags=["benchmarks", "ground truth", "replication", "tooling", "metrics"]),
    dict(id="ch49", part="p13", n=49, title="Induction, end to end",
         kicker="Case study 1",
         lede="The smallest complete circuit in the literature, followed from the behavioural "
              "signature to the two matrices that produce it — with the numbers this edition "
              "measured on a two-layer model.",
         lab=None, tags=["induction", "copy task", "logit lens", "ablation", "case study"]),
    dict(id="ch50", part="p13", n=50, title="Indirect object identification",
         kicker="Case study 2",
         lede="A circuit in a real language model: name movers, duplicate-token heads, negative "
              "name movers and the backup behaviour that makes ablation lie.",
         lab=None, tags=["IOI", "GPT-2", "name movers", "backup", "case study"]),
    dict(id="ch51", part="p13", n=51, title="Grokking and progress measures",
         kicker="Case study 3",
         lede="A capability appears long after the loss plateaus. Progress measures show the "
              "circuit forming underneath, and they predict the jump.",
         lab=None, tags=["grokking", "modular addition", "progress measures", "training dynamics"]),
    dict(id="ch52", part="p13", n=52, title="Refusal is a direction",
         kicker="Case study 4",
         lede="A safety behaviour turns out to be mediated by a single direction that can be "
              "removed — and the removal is not the same as making the model safe.",
         lab=None, tags=["refusal", "steering", "safety", "direction", "case study"]),
    dict(id="ch54", part="p13", n=54, title="Steering, and what it does not show",
         kicker="Case study 6",
         lede="A direction that works is not a representation that explains. Three ways to build a "
              "steering vector, one matrix that measures specificity, and the claim that does not "
              "follow.",
         lab=None, tags=["steering", "activation addition", "specificity", "case study"]),
    dict(id="ch55", part="p13", n=55, title="Superposition in a toy model",
         kicker="Case study 7",
         lede="Five features in two dimensions, and a measured result that refuses the expected "
              "story: no sharp transition at this ratio, which is itself the finding.",
         lab=None, tags=["superposition", "toy model", "phase transition", "case study"]),
    dict(id="ch56", part="p13", n=56, title="Dictionaries at scale",
         kicker="Case study 8",
         lede="Tens of millions of features, a public catalogue, and a fidelity number that "
              "decides what the catalogue can be used for.",
         lab=None, tags=["SAE", "Gemma Scope", "transcoder", "scaling", "case study"]),
    dict(id="ch57", part="p13", n=57, title="What a fine-tune changes",
         kicker="Case study 9",
         lede="Crosscoders applied to three fine-tunes: a narrow skill, a backdoor, and an "
              "unlearning run. What appears as a diff, and what hides in the geometry.",
         lab=None, tags=["crosscoder", "diffing", "fine-tuning", "case study"]),
    dict(id="ch58", part="p13", n=58, title="Reading a reasoning trace",
         kicker="Case study 10",
         lede="Probing for the answer at each step of a chain of thought: when the model commits, "
              "and whether the written steps are the steps taken.",
         lab=None, tags=["chain-of-thought", "faithfulness", "probing", "case study"]),
    dict(id="ch60", part="p13", n=60, title="Logit lens and tuned lens",
         kicker="Case study 12",
         lede="Reading a state is not reading a computation. Two lenses, one of which is trained to "
              "be honest about the basis mismatch the other ignores.",
         lab=None, tags=["logit lens", "tuned lens", "decoding", "disposition", "case study"]),
    dict(id="ch61", part="p13", n=61, title="Feature absorption",
         kicker="Case study 13",
         lede="A dictionary learns a general feature and a specific one, and the specific one stops "
              "firing on its own cases. Absorption is the quiet failure that makes a dictionary look "
              "cleaner than it is.",
         lab=None, tags=["absorption", "SAE", "hierarchy", "case study"]),
    dict(id="ch62", part="p13", n=62, title="Q and K composition",
         kicker="Case study 14",
         lede="Two heads can compose through queries and keys rather than through values. The "
              "distinction changes what a circuit diagram means.",
         lab=None, tags=["composition", "QK", "OV", "circuit", "case study"]),
    dict(id="ch64", part="p13", n=64, title="The MLP as a key-value memory",
         kicker="Case study 16",
         lede="A fact is stored as a key that matches a subject and a value that promotes an object. "
              "It is the cleanest example of interpretable structure in a real model, and the "
              "cleanest example of why locality is not enough.",
         lab=None, tags=["MLP", "facts", "key-value", "ROME", "case study"]),
    dict(id="ch65", part="p13", n=65, title="Copy suppression",
         kicker="Case study 17",
         lede="A head that looks like an induction head but does the opposite: it suppresses the "
              "prediction it appears to make. A lesson in reading a head's function from its "
              "matrix rather than its attention pattern.",
         lab=None, tags=["copy suppression", "heads", "function", "case study"]),
    dict(id="ch66", part="p13", n=66, title="Bias, located",
         kicker="Case study 18",
         lede="Gender bias in pronoun resolution has a circuit. Finding it tells you where the "
              "behaviour comes from; it does not tell you what to do about it.",
         lab=None, tags=["bias", "pronouns", "fairness", "circuit", "case study"]),
    dict(id="ch68", part="p13", n=68, title="Heads or features: two accounts of one behaviour",
         kicker="Case study 20",
         lede="The same behaviour admits a head-level and a feature-level account. They are not "
              "rival theories; they are different granularities, and confusing them is the most "
              "common source of apparent contradiction in the literature.",
         lab=None, tags=["granularity", "heads", "features", "explanation", "case study"]),
    dict(id="ch69", part="p13", n=69, title="A replication that failed",
         kicker="Case study 21",
         lede="A published circuit, reproduced on a different model, does not appear. What the "
              "failure establishes, what it does not, and why it should have been published.",
         lab=None, tags=["replication", "negative result", "circuit", "case study"]),
    dict(id="ch71", part="p13", n=71, title="Agents that do the interpreting",
         kicker="Case study 23",
         lede="Automated interpretability uses a language model to label features and audit circuits. "
              "It scales the throughput and imports every failure of the labeller, including the "
              "ones it cannot see.",
         lab=None, tags=["automation", "agents", "labelling", "audit", "case study"]),
    dict(id="ch72", part="p13", n=72, title="A classifier that is not a language model",
         kicker="Case study 24",
         lede="The instruments of this book applied to a tabular model and a small image classifier: "
              "what transfers when there is no residual stream and no attention.",
         lab=None, tags=["classifier", "tabular", "saliency", "transfer", "case study"]),
    dict(id="ch73", part="p13", n=73, title="The state of the field, read honestly",
         kicker="Case study 25",
         lede="What has been established, what has been demonstrated once, and what is still a "
              "proposal — sorted by the evidence rather than by the press release.",
         lab=None, tags=["state of the field", "evidence", "summary", "case study"]),
    dict(id="ch70", part="p13", n=70, title="A monitor, costed",
         kicker="Case study 22",
         lede="What it takes to put an interpretability monitor into a deployment: latency, base "
              "rate, calibration, adversarial survival, and the decision it changes.",
         lab=None, tags=["monitoring", "deployment", "calibration", "cost", "case study"]),
    dict(id="ch67", part="p13", n=67, title="A vision circuit, replicated",
         kicker="Case study 19",
         lede="Binding colour and shape in a small vision transformer: the language-model "
              "instruments, applied to a substrate they were not designed for.",
         lab=None, tags=["vision", "binding", "ViT", "replication", "case study"]),
    dict(id="ch63", part="p13", n=63, title="Retrieval heads in long context",
         kicker="Case study 15",
         lede="A handful of heads do the retrieval in a long-context model, and ablating them "
              "breaks needle-in-a-haystack without breaking fluency. A clean case of localised "
              "capability.",
         lab=None, tags=["retrieval heads", "long context", "ablation", "case study"]),
    dict(id="ch59", part="p13", n=59, title="The paraphrase gap",
         kicker="Case study 11",
         lede="Every circuit is a circuit for a distribution. Measuring the gap between the "
              "template and its paraphrases is the cheapest honesty test in the field.",
         lab=None, tags=["IOI", "paraphrase", "generalisation", "case study"]),
    dict(id="ch53", part="p13", n=53, title="Backdoors, triggers and probes",
         kicker="Case study 5",
         lede="A model that behaves identically on every benign input still carries a feature "
              "that fires on the trigger. Probes find it; fine-tuning moves it; adversaries "
              "hide it again.",
         lab=None, tags=["backdoor", "sleeper agent", "probe", "trigger", "case study"]),
    dict(id="ch48", part="p12", n=48, title="A field guide",
         kicker="Starting work",
         lede="A twelve-week plan for a first serious project, the four mistakes that waste the "
              "most time, and the reading order that makes the rest of this book usable.",
         lab=None, tags=["field guide", "projects", "reading", "pitfalls", "plan"]),
    dict(id="ch43", part="p12", n=43, title="Beyond the transformer",
         kicker="Architecture transfer",
         lede="State-space models, mixture-of-experts, and hybrid stacks change what a node is. "
              "The survey's methods are architecture-agnostic in aim and transformer-specific in "
              "practice. What survives, and what has to be rebuilt?",
         lab=None, tags=["state space", "Mamba", "mixture of experts", "architecture", "transfer"]),
]

CHAPTERS.sort(key=lambda c: c["n"])

LABS = [
    dict(id="lab01", n=1, part="p1", title="The safety case audit",
         question="What evidence does a safety claim actually rest on?",
         lede="Take a published safety claim, decompose it into behavioural and "
              "mechanistic evidence, and score each link in the chain. You will "
              "discover that most claims are single-instrument."),
    dict(id="lab02", n=2, part="p1", title="A backdoor you can see, and one you cannot",
         question="When does behavioural evaluation fail to detect a hidden objective?",
         lede="Train two conditionally-behaving classifiers on the same data: one "
              "triggered by a feature you can inspect, one by a feature that is only "
              "visible in the weights. Compare what black-box probes find."),
    dict(id="lab03", n=3, part="p2", title="Two models, one behaviour",
         question="Can identical accuracy hide different mechanisms?",
         lede="Train a small transformer and a bag-of-embeddings model to equal "
              "accuracy on a synthetic grammar. Then ablate, patch and shift the "
              "distribution until the difference in mechanism becomes visible."),
    dict(id="lab04", n=4, part="p2", title="The polysemantic neuron",
         question="How much of a neuron's variance is one concept?",
         lede="Collect neuron activations from a small LM on a labelled corpus, fit a "
              "mixture, and measure how many distinct inputs drive each unit. Report "
              "the distribution, not a cherry-picked example."),
    dict(id="lab05", n=5, part="p2", title="Attention as a lookup table",
         question="How close is a real head to its QK/OV description?",
         lede="Extract QK and OV for every head, predict attention from the bilinear "
              "form, and measure the residual. Then predict the head's effect on the "
              "logits from OV alone."),
    dict(id="lab06", n=6, part="p2", title="A circuit you can break",
         question="Does removing a subgraph remove the behaviour?",
         lede="Find the two heads that implement induction in a one-layer attention-"
              "only model, ablate them, and measure the drop against a random-head "
              "control of the same size."),
    dict(id="lab07", part="p3", n=7, title="Directions that mean something",
         question="Is a concept linearly separable, and is the direction causal?",
         lede="Fit a probe for a binary concept, extract its normal vector, add it to "
              "activations, and measure both classification and generation. Then test "
              "whether an orthogonal direction with the same probe accuracy has the "
              "same effect."),
    dict(id="lab08", part="p3", n=8, title="Superposition in 2D",
         question="When does a toy model pack more features than dimensions?",
         lede="Reproduce the toy model of superposition: d=2 or 5, n=5 to 50 features, "
              "sweep sparsity, and plot the geometry. Count how many features the model "
              "represents at each level of sparsity."),
    dict(id="lab09", part="p3", n=9, title="Can it tell you what it knows?",
         question="How calibrated is a model's self-report about its own activations?",
         lede="Inject a known concept into a residual stream, ask the model to name it, "
              "and compare confidence with accuracy. Include a control injection that "
              "is present but not decodable."),
    dict(id="lab10", part="p3", n=10, title="Do features transfer?",
         question="How much of a feature found in one model exists in another?",
         lede="Train the same architecture on two corpora, find a feature in each, and "
              "measure cross-model correlation. Separate convergence due to data from "
              "convergence due to architecture."),
    dict(id="lab11", part="p4", n=11, title="Train a dictionary",
         question="What does an SAE recover, and at what cost?",
         lede="Train SAEs at several widths and sparsities on one layer of a small LM. "
              "Plot reconstruction against L0, count dead features, and inspect the "
              "features that survive every seed."),
    dict(id="lab12", part="p4", n=12, title="The baseline moved",
         question="Do SAE variants improve dictionaries, or improve metrics?",
         lede="Train ReLU, Gated, Top-k and JumpReLU dictionaries at matched L0. "
              "Evaluate each on reconstruction, downstream probe transfer and seed "
              "stability. Report where the ranking changes with the metric."),
    dict(id="lab13", part="p4", n=13, title="Absorption, by hand",
         question="How often does a specific feature hide inside a general one?",
         lede="Construct a corpus with a known hierarchical feature, train dictionaries "
              "at several sparsities, and measure when the specific feature stops "
              "firing on its own."),
    dict(id="lab14", part="p4", n=14, title="Transcoders versus SAEs",
         question="Which unit is better for circuit work?",
         lede="Train an SAE and a transcoder on the same MLP. Compare reconstruction, "
              "feature interpretability and the fraction of the computation a "
              "downstream circuit can explain."),
    dict(id="lab15", part="p4", n=15, title="Induction, through a dictionary",
         question="Does a dictionary find the induction mechanism?",
         lede="Train a two-layer model on a copy task, find induction heads by "
              "behaviour, then ask whether SAE features and transcoder features "
              "recover the same story."),
    dict(id="lab16", part="p5", n=16, title="Prune the graph",
         question="How small a subgraph preserves the behaviour?",
         lede="Implement ACDC and EAP on a small transformer for a synthetic task. "
              "Compare the circuits they find and score both by sufficiency and "
              "comprehensiveness."),
    dict(id="lab17", part="p5", n=17, title="Rebuild the model, then read it",
         question="How faithful is a replacement model?",
         lede="Train a cross-layer transcoder on a small model, replace the MLPs, and "
              "measure top-1 agreement, KL divergence and attention fidelity across "
              "layers. Then trace one prompt."),
    dict(id="lab18", part="p5", n=18, title="Four ways to verify a circuit",
         question="Do necessity, sufficiency and abstraction agree?",
         lede="Take one circuit and run four verifications: mean ablation, zero "
              "ablation, activation patching and interchange-intervention accuracy. "
              "Report the disagreements."),
    dict(id="lab19", part="p5", n=19, title="Score a claim",
         question="Can the five-dimension protocol separate good claims from bad?",
         lede="Apply the survey's evaluation protocol to three published circuit "
              "claims. Score each dimension, including the ones the paper does not "
              "report, and see whether the ranking matches your intuition."),
    dict(id="lab20", part="p6", n=20, title="The lens that lies early",
         question="Where does the logit lens become trustworthy?",
         lede="Track top-1 agreement between each layer's decoded guess and the final "
              "output across depth and task. Fit a tuned lens and compare where the two "
              "disagree."),
    dict(id="lab21", part="p6", n=21, title="Ask the model about its own state",
         question="When does verbalisation beat a probe, and when does it confabulate?",
         lede="Run Patchscopes and a linear probe on the same activations. Include "
              "randomised-label controls and measure hallucination rate."),
    dict(id="lab22", part="p6", n=22, title="The probe that reads nothing useful",
         question="How often is decodable information unused?",
         lede="Construct a task where a feature is present but irrelevant. Measure probe "
              "accuracy, then ablate the feature direction and measure task accuracy. "
              "The gap is the lesson."),
    dict(id="lab23", part="p6", n=23, title="Steer, and check the side effects",
         question="What else changes when you push a direction?",
         lede="Add a steering vector for a concept at several strengths. Measure the "
              "target behaviour, the off-target behaviours, and perplexity. Plot the "
              "dose-response curve."),
    dict(id="lab24", part="p7", n=24, title="Watch a mechanism appear",
         question="Can you see induction form before it works?",
         lede="Save checkpoints through training, measure the induction score, "
              "previous-token score and loss, and locate the phase transition. Then "
              "interpolate between checkpoints."),
    dict(id="lab25", part="p7", n=25, title="Which example did this?",
         question="How faithful is an influence estimate?",
         lede="Train on a corpus with planted duplicates, compute TracIn and TRAK "
              "scores, and check whether the planted examples are recovered. Compare "
              "cost and precision."),
    dict(id="lab26", part="p7", n=26, title="Buy interpretability with accuracy",
         question="What is the exchange rate?",
         lede="Train matched models at several weight-sparsity levels. Plot capability "
              "against circuit size and see whether the Pareto frontier moves with "
              "model width, as the survey reports."),
    dict(id="lab27", part="p8", n=27, title="An agent that explains features",
         question="How often is an automated explanation right?",
         lede="Build a small explanation agent, score it against held-out ground truth "
              "from a synthetic feature model, and measure precision, recall and "
              "confidence calibration."),
    dict(id="lab28", part="p9", n=28, title="Erase, edit, and break it",
         question="Does an intervention survive an adversary?",
         lede="Apply concept erasure and knowledge editing to a small model, then at-"
              "tempt three attacks: paraphrasing, fine-tuning and prompt-level "
              "jailbreaks. Report what survives."),
]

APPENDICES = [
    dict(id="app-notation", title="Notation and symbols", kicker="Appendix A"),
    dict(id="app-evidence", title="The evidence ladder", kicker="Appendix B"),
    dict(id="app-glossary", title="Glossary", kicker="Appendix C"),
    dict(id="app-repro", title="Reproduction and compute", kicker="Appendix D"),
    dict(id="app-math", title="The mathematics, written out", kicker="Appendix F"),
    dict(id="app-worked", title="Twelve worked analyses", kicker="Appendix G"),
    dict(id="app-kaggle", title="The Kaggle field guide", kicker="Appendix H"),
    dict(id="app-data", title="Datasets, models and tools", kicker="Appendix I"),
    dict(id="app-questions", title="Forty questions for a mechanistic claim", kicker="Appendix J"),
    dict(id="app-method", title="How this edition was made", kicker="Appendix K"),
    dict(id="app-labs", title="The twenty-eight labs, at a glance", kicker="Appendix L"),
    dict(id="app-history", title="A short history", kicker="Appendix M"),
    dict(id="app-objections", title="Fifteen objections, answered", kicker="Appendix N"),
    dict(id="app-course", title="A twelve-week course", kicker="Appendix O"),
    dict(id="app-map", title="The survey, mapped to this book", kicker="Appendix P"),
    dict(id="app-writing", title="Writing it up", kicker="Appendix Q"),
    dict(id="app-summary", title="The book on one page", kicker="Appendix R"),
    dict(id="app-refs", title="References", kicker="Appendix E"),
]


def by_id(cid):
    for c in CHAPTERS:
        if c["id"] == cid:
            return c
    raise KeyError(cid)


def part_of(pid):
    for p in PARTS:
        if p["id"] == pid:
            return p
    raise KeyError(pid)


def chapters_in(pid):
    return [c for c in CHAPTERS if c["part"] == pid]


def lab_by_id(lid):
    for l in LABS:
        if l["id"] == lid:
            return l
    return None
