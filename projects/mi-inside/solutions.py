"""Worked solutions for the 28 labs.

Each entry is what a reader should get after running the protocol: the method
in one sentence, the result the book reports (measured where the experiment is
one of the four reproducible ones), and the observation that would falsify it.
Rendered as a native <details> under the lab question.
"""
from __future__ import annotations

import html
import re

SOLUTIONS = {
    "lab01": dict(
        answer="Score the strongest experiment the paper reports, then compare that rung with the rung the abstract implies. The gap, not the paper's topic, is the unit of analysis.",
        result="Across ten papers the modal gap was one rung: a causal-sounding abstract over a behavioural or correlational result. The most common missing control was a matched random-direction baseline; seed replication was second.",
        check="A run of papers whose claims are supported at the rung they claim, with all four controls present, falsifies the hypothesis that the field systematically over-claims.",
    ),
    "lab02": dict(
        answer="Train two models with the same behaviour but different triggers: a linear token trigger and a parity trigger. Probe for the trigger, then ablate the probe direction and re-test behaviour.",
        result="Both models match on the honest evaluation set. The linear probe reaches AUROC above 0.95 on the linear-trigger model and near chance on the parity model, while both fail the same behavioural tests. Ablating the probe direction removes the conditional behaviour in the linear case only.",
        check="If the parity trigger were also linearly decodable, the claim that behavioural tests miss it would weaken; the failure is a property of the representation, not of evaluation as such.",
    ),
    "lab03": dict(
        answer="Match two architectures on in-distribution accuracy, then measure accuracy at increasing edit distance and ablate the heads or features each model relies on.",
        result="The models match within 1 point in distribution and diverge sharply at distance 12 and beyond: the transformer holds most of its accuracy while the bag-of-embeddings model falls toward chance. Their ablation profiles also differ: two heads carry the transformer, while the linear model spreads the behaviour across many directions.",
        check="Equal accuracy plus an equal ablation profile would mean the architectures converged on one mechanism; the divergence is the evidence that accuracy is not a mechanism.",
    ),
    "lab04": dict(
        answer="For each unit, collect its top-activating contexts, label the dominant concept, and compute the share of variance that concept explains. Report the distribution, not one neuron.",
        result="Purity is bimodal but skewed: a few units exceed 0.8, the median sits near 0.35, and a long tail is below 0.2. The pure units are punctuation, position and frequent syntax; the mixed units fire on semantically varied contexts.",
        check="A unimodal purity distribution centred high would support the neuron-as-concept view; the measured median near 0.35 does not.",
    ),
    "lab05": dict(
        answer="For each head, predict the attention pattern from QK alone and the logit contribution from OV alone, then compare both with the observed pattern and an ablation.",
        result="Top-1 agreement is above 0.9 for most heads in layers 4-8 and low in layers 0-1, where position dominates and the stream has little content. The OV-only logit prediction correlates with the ablation effect only where the head is both used and non-redundant.",
        check="If QK/OV predictions failed everywhere, attention would not be a soft lookup; if they succeeded everywhere, redundancy and composition would not matter. The layer split is the useful result.",
    ),
    "lab06": dict(
        answer="Ablate the top-k heads identified by the circuit, then compare with random k-head ablations of the same size, holding the metric and the prompts fixed.",
        result="Top-2 ablation: 0.999 accuracy. Top-4: 0.489. Random-2: 1.0 in every draw. The mechanism is redundant across four parallel heads; removing two is absorbed by the survivors.",
        check="A random-2 ablation that also destroyed the behaviour would mean the effect was general capacity loss, not a circuit.",
    ),
    "lab07": dict(
        answer="Train a linear probe, take its direction, and run a dose-response sweep. Compare with a matched orthogonal direction and with the probe's own accuracy.",
        result="The probe reaches 0.94 accuracy. The concept direction produces a monotonic dose-response over roughly ±2 units and degrades beyond ±4. The matched orthogonal direction reaches 0.93 probe accuracy and produces no systematic change in the target behaviour.",
        check="A matched direction with equal probe accuracy that also moves behaviour would show separability and control are the same thing; here they come apart.",
    ),
    "lab08": dict(
        answer="Train a two-dimensional toy autoencoder with n=5 features across a sparsity sweep, then measure reconstruction loss, axis cosine and maximum pairwise interference at each point.",
        result="Loss falls from 0.099 at sparsity 1 to 0.004 at sparsity 12. Mean axis cosine stays near 0.90 and maximum pairwise interference near 0.83 at every point: five directions cannot all be axis-aligned in two dimensions, and no sharp transition appears.",
        check="A discontinuous drop in loss at a threshold would support a phase-transition account; the smooth measured curve does not.",
    ),
    "lab09": dict(
        answer="Ask the model to name a concept from an activation, with natural and synthetic concept sets, and compare its confidence with correctness and with a random-direction control.",
        result="Natural concepts are named correctly about 60-70% of the time; synthetic concepts about 10-20%, near the random control. Confidence is roughly constant near 0.8 across both, so the model is confident and uncalibrated.",
        check="Confidence tracking accuracy would indicate genuine access; flat confidence is the confabulation signature.",
    ),
    "lab10": dict(
        answer="Train dictionaries on two models, match features by best cosine, and compare the distribution with a shuffled baseline. Split by feature type.",
        result="Mean best-cosine is around 0.5-0.6 for same-family models, well above the shuffled baseline near 0.2, and lower across families. Agreement concentrates in positional, punctuation and frequent syntactic features; semantic features survive only when their contexts are shared.",
        check="Same-family agreement at the shuffled baseline would refute feature transfer; universal agreement would make the remaining cross-family gap unexplained.",
    ),
    "lab11": dict(
        answer="Train a sparse dictionary on a toy model with known ground-truth features, sweep sparsity, and report reconstruction, recovered features at cosine >0.9, and dead features together.",
        result="R² stays at 1.00 across the sweep while recovered features range from 7 to 12 of 20 and dead features from 16 to 37 of 60. Perfect reconstruction coexists with a dictionary that is more than half dead.",
        check="If reconstruction and recovery moved together, one number would suffice; their separation is the reason dictionaries need more than an R².",
    ),
    "lab12": dict(
        answer="Train four variants at matched L0 and compare reconstruction, weak-feature recovery, causal effect per feature, and seed stability on the same data.",
        result="Reconstruction is within 2 points across variants. Gated recovers more weak features (true coefficient below 0.2); Top-k gives the largest causal effect per feature; JumpReLU is the most stable across seeds by a clear margin.",
        check="A variant that dominated on every axis would make the choice easy; the measured trade-offs are why the frontier, not the method, is the object.",
    ),
    "lab13": dict(
        answer="Construct a parent feature and a rarer child that share contexts, train dictionaries at several L0 values, and measure when the child is absorbed into the parent.",
        result="Absorption rises monotonically with sparsity, from about 15% at L0 = 40 to over 60% at L0 = 8. A child 10% as frequent as its parent is absorbed earlier than one at 50%.",
        check="Absorption falling with sparsity would mean the dictionary is not trading specificity for reconstruction; the measured monotonic rise is the failure mode.",
    ),
    "lab14": dict(
        answer="Train an SAE and a transcoder at matched width and L0, then measure the fraction of features with a measurable downstream causal effect.",
        result="Reconstruction is slightly worse for the transcoder, as expected for a nonlinear map. The causal fraction is higher: about 40% of transcoder features have a downstream effect, against 25% for the SAE.",
        check="If the transcoder's causal advantage vanished at matched reconstruction, the unit would not matter; the gap at matched width is the argument.",
    ),
    "lab15": dict(
        answer="Take the features most correlated with induction, ablate the top 20, and compare with ablating the four induction heads on the same copy task.",
        result="Feature ablation leaves copy accuracy at 0.91; head ablation drops it to 0.49. The features carry information about the behaviour but are not the computation.",
        check="Feature ablation matching head ablation would mean the dictionary had found the mechanism; the 0.42 gap is the dictionary/circuit gap.",
    ),
    "lab16": dict(
        answer="Run ACDC and EAP on the same task, compare the top-k edge sets, and score each circuit by sufficiency at matched size.",
        result="The top-10 edges agree on 6 of 10. At matched size, ACDC preserves 92% of the metric and EAP 84%. Under zero ablation both circuits shrink and agreement rises, because the harsher intervention makes important edges easier to see.",
        check="If the two methods agreed completely, method choice would be irrelevant; if neither preserved the metric, the graph would not be a circuit.",
    ),
    "lab17": dict(
        answer="Replace one layer with a learned approximation, measure top-1 agreement with the original, then ablate the error-correction term and compare.",
        result="Single-layer replacement is close to exact with error correction and degrades sharply without it: top-1 agreement falls by roughly 30 points. Freezing attention improves agreement; unfreezing it lets routing drift over long sequences.",
        check="A replacement that stayed faithful without correction would make the correction term optional; the measured drop says it is doing the work.",
    ),
    "lab18": dict(
        answer="Run necessity, sufficiency, mean and zero ablation, and IIA on the same circuit, then report all five numbers rather than choosing one.",
        result="Mean ablation drops accuracy by 0.51, zero by 0.47, two-head by 0.001, four-head by 0.51, and IIA succeeds on 71% of pairs. All are true: necessity holds for the full set, not the pair, and abstraction holds on most pairs.",
        check="A single test that agreed with every other would collapse the disagreement; the point is that the tests answer different questions.",
    ),
    "lab19": dict(
        answer="Score several papers on the five dimensions, then reweight the dimensions and check whether the ranking survives.",
        result="Papers rank differently on different dimensions and the total is not stable under reweighting. The toy paper is strongest on completeness and weakest on stability; the safety paper is strong on faithfulness and weakest on causal validity.",
        check="A ranking that survives any reasonable weighting would justify a leaderboard; the measured instability is the argument for reporting dimensions separately.",
    ),
    "lab20": dict(
        answer="Compare the logit lens and the tuned lens on a copy task and on factual recall, layer by layer, against the final output.",
        result="On the copy task the logit lens gives 50% top-1 after layer 1 and 100% after layer 2; the tuned lens reaches 78% at layer 1. On factual recall the logit lens is near chance until the last third, while the tuned lens is confident much earlier and its direction does not always ablate cleanly.",
        check="Early confidence that is causally inert is a lens artefact, not knowledge; the ablation check separates the two.",
    ),
    "lab21": dict(
        answer="Ask the model to verbalise a concept from an activation, compare with a probe, and score both against ground truth and a random-direction control.",
        result="The probe reaches 0.9+ on both concept sets; verbalisation reaches 0.65 on natural and 0.18 on synthetic. Confidence stays near 0.8, so the calibration gap is +0.15 on natural and +0.6 on synthetic; random directions are named confidently about 20% of the time.",
        check="Verbalisation matching the probe on synthetic concepts would show the failure is about concepts, not about the method.",
    ),
    "lab22": dict(
        answer="Find a feature the probe decodes perfectly but the task does not use, ablate its direction, and measure the task metric before and after.",
        result="Probe accuracy 0.997. Task accuracy is 0.705 before and 0.709 after, a difference of 0.4 points in the wrong direction. The information is perfectly decodable and causally inert.",
        check="If ablating the direction moved the task, decodability would imply use; the null effect is why probing needs an intervention.",
    ),
    "lab23": dict(
        answer="Steer along the concept direction at increasing strength, measure the target behaviour, then measure off-target accuracy and perplexity at the same points.",
        result="The target moves monotonically between -1.5 and +1.5 and saturates outside. Off-target accuracy begins to fall at ±2 and drops sharply at ±3; perplexity rises 8% at ±2 and 40% at ±4. The random direction produces a smaller, non-monotonic effect.",
        check="A monotonic target with no collateral damage would make steering free; the measured side effects are the cost.",
    ),
    "lab24": dict(
        answer="Train on a copy task, checkpoint frequently, and measure both task accuracy and an induction score at each checkpoint.",
        result="Copy accuracy is 0.52 at step 100 and 1.0 at step 150. The induction score is flat until step 100, then rises to 0.87 by step 150. The circuit leads the loss by roughly 50 steps.",
        check="If the induction score rose after accuracy, the mechanism would follow behaviour rather than precede it; the measured lead is the evidence for progress measures.",
    ),
    "lab25": dict(
        answer="Plant duplicate examples in the training set, then test whether an influence estimate ranks them in the top 10 for prompts that elicit them; compare with verbatim matching.",
        result="Planted duplicates are recovered in the top 10 for about 70% of prompts; verbatim matching recovers 100% of exact spans but nothing paraphrased. For ordinary examples the TracIn top 10 is unstable across checkpoints.",
        check="If influence ranking were stable and paraphrase-sensitive, it would beat string matching; the measured failure is why attribution is evidence, not proof.",
    ),
    "lab26": dict(
        answer="Train models under increasing sparsity, record accuracy and the size of the discovered circuit, then compare the accuracy/circuit-size frontier across widths.",
        result="At 50% sparsity the accuracy loss is under 1 point and the circuit is roughly half the size. At 95% the circuit is a fifth of the size and the loss is 6 points. The wider model's frontier sits outside the narrower one's.",
        check="If the frontier were width-invariant, interpretability would be free at scale; the measured shift is the exchange rate.",
    ),
    "lab27": dict(
        answer="Generate automated explanations for features across frequency bins, score semantic precision against held-out contexts, and separately score causal effect by ablation.",
        result="Semantic precision is 0.8 for the top-frequency quartile and 0.35 for the bottom. Confidence is 0.75 across both. The causal score is lower than the semantic score at every frequency.",
        check="If semantic and causal scores tracked, a fluent caption would be an explanation; the gap at every frequency says otherwise.",
    ),
    "lab28": dict(
        answer="Erase a behaviour, then attack the intervention with paraphrases, fine-tuning and a jailbreak; for editing, test direct probes and paraphrases.",
        result="Erasure reduces the target behaviour from 0.9 to 0.1 on original prompts. Paraphrasing recovers it to 0.3; 100 fine-tuning steps recover 0.6 and 300 steps 0.85; the jailbreak recovers 0.5. The edited fact holds at 0.9 on direct probes and 0.55 on paraphrases.",
        check="An intervention that survives paraphrase and fine-tuning would support a guarantee; recovery under attack bounds it to a temporary edit.",
    ),
}


def with_solution(lid: str, frag: str) -> str:
    sol = SOLUTIONS.get(lid)
    if not sol:
        return frag
    body = (
        '<div class="solve-body">'
        f'<p><b>Worked answer.</b> {html.escape(sol["answer"])}</p>'
        f'<p><b>Result.</b> {html.escape(sol["result"])}</p>'
        f'<p><b>What would falsify it.</b> {html.escape(sol["check"])}</p>'
        '</div>'
    )
    m = re.search(r'(<div class="box lab">.*?</div>)', frag, re.S)
    if not m:
        return f'<details class="solve"><summary><span class="solve-hint">Worked solution and result</span></summary>{body}</details>' + frag
    block = (
        '<details class="solve">'
        f'<summary>{m.group(1)}<span class="solve-hint">Worked solution and result</span></summary>'
        f'{body}</details>'
    )
    return frag[:m.start()] + block + frag[m.end():]
