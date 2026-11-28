/* Module 0 — Foundations. The four ideas the other six modules assume. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "foundations",
  n: 0,
  title: "Foundations",
  repo: "the four ideas",
  repoUrl: "https://github.com/karpathy/micrograd",
  blurb: "The graph, the derivative, the loss, the shape. Four primitives that every later line is built from.",
  lessons: [
    {
      id: "the-map",
      title: "The map: from a scalar to GPT",
      sub: "Six repositories, one dependency chain. What each one adds, why the order is forced, and how to read a lesson in this course.",
      minutes: 14,
      level: "start here",
      file: "README",
      blocks: [
        { t: "lead", h: "A transformer is a scalar with a gradient, repeated a few billion times. Before the repetition, there is one number that knows how it should change. This course starts there and never skips a step." },
        { t: "p", h: "The six repositories are not six topics. They are one argument, told at six levels of abstraction. <code>micrograd</code> builds the engine. <code>makemore</code> points it at sequences. <code>minGPT</code> assembles the architecture. <code>nanoGPT</code> makes it fast enough to train. <code>minbpe</code> builds the thing that turns text into the integers the model eats. <code>llm.c</code> removes PyTorch and shows you the loops underneath." },
        { t: "flow", title: "the dependency chain", nodes: [
          { id: "v", label: "Value", sub: "1 scalar + grad", detail: "The atom. A number, its gradient, and a closure that knows how to push a gradient to its inputs." },
          { id: "g", label: "Graph", sub: "reverse-mode", detail: "Every operation records its children. One backward pass gives every leaf its gradient — the cost is independent of how many leaves there are." },
          { id: "m", label: "MLP", sub: "neurons → layers", detail: "Values arranged into weighted sums and non-linearities. Still the same engine; only the wiring changes." },
          { id: "s", label: "Sequence model", sub: "context → next char", detail: "makemore turns a name into a training set: a window of characters in, the next character out." },
          { id: "t", label: "Transformer", sub: "attention + blocks", detail: "minGPT swaps the MLP's fixed window for attention, which lets every position choose what to read." },
          { id: "tr", label: "Training", sub: "AdamW + schedule", detail: "nanoGPT is the engineering: bf16, fused AdamW, gradient accumulation, a cosine schedule, checkpoints." },
          { id: "c", label: "C / CUDA", sub: "no PyTorch", detail: "llm.c writes the same forward and backward as flat loops over float pointers, then tiles the matmul for the GPU." }
        ], edges: [["v", "g"], ["g", "m"], ["m", "s"], ["s", "t"], ["t", "tr"], ["tr", "c"]] },
        { t: "h2", x: "What each repository is actually for" },
        { t: "table", head: ["Repository", "Lines (core)", "Question it answers", "Prerequisite"], rows: [
          ["<code>micrograd</code>", "94", "What <i>is</i> a gradient, mechanically?", "derivative, chain rule"],
          ["<code>makemore</code>", "~400", "How does a model learn a distribution over sequences?", "micrograd"],
          ["<code>minGPT</code>", "310", "How is a transformer assembled from linear layers?", "makemore"],
          ["<code>nanoGPT</code>", "330 + 336", "How do you train one without it taking a year?", "minGPT"],
          ["<code>minbpe</code>", "74 + 130", "What are the integers the model eats?", "UTF-8, a little patience"],
          ["<code>llm.c</code>", "1182", "What does PyTorch do for you, exactly?", "C, pointers"]
        ], caption: "Line counts are the current upstream files, not the videos." },
        { t: "note", k: "insight", title: "The order is not a suggestion", h: "Each module uses the previous one as a vocabulary. If you read minGPT before micrograd, <code>loss.backward()</code> is a spell. After micrograd, it is a loop over closures you could have written yourself. That difference is the entire course." },
        { t: "h2", x: "How to read a lesson" },
        { t: "ol", items: [
          "Read the prose once, without touching the code. Get the shape of the argument.",
          "Read the code block top to bottom. Dotted line numbers are clickable: the note appears directly underneath.",
          "Click <b>Expand line ⤢</b> on the lines that still feel like magic. You get the reason, what breaks if it is deleted, and the PyTorch equivalent.",
          "Break the instrument. Change the inputs until the output surprises you; that surprise is the lesson.",
          "Answer the check-yourself question before moving on. If you cannot, the next lesson will assume you can."
        ] },
        { t: "note", k: "warn", title: "Do not skim the shapes", h: "Almost every bug in the second half of this course is a shape bug wearing a math costume. When a line says <code>(B, T, C)</code>, stop and say out loud what each letter counts. It takes four seconds and saves an hour." },
        { t: "h3", x: "A note on versions" },
        { t: "p", h: "The code in this course is the current upstream source as of late 2026, not the code in the original videos. Where they diverge — minGPT's <code>NewGELU</code> and separate <code>mlpf</code>, nanoGPT's fused cross-entropy, llm.c's 256-int checkpoint header — the lesson follows the file and points out the change. Video transcripts are a map; the repository is the territory." },
        { t: "quiz", q: "You want to understand why a transformer can be trained at all. Which pair of modules actually answers that?", opts: [
          "minGPT and llm.c — attention and kernels",
          "micrograd and nanoGPT — where gradients come from, and how the loop uses them",
          "minbpe and makemore — tokens and data",
          "minGPT and minbpe — architecture and vocabulary"
        ], a: 1, why: "<b>micrograd</b> is where <code>backward()</code> stops being a spell: every gradient in the transformer is produced by the same closure mechanism. <b>nanoGPT</b> is where the loop that consumes those gradients is written out in full: accumulation, clipping, AdamW, schedule, checkpoint. Attention without either is just a diagram." },
        { t: "take", items: [
          "The six repositories form a chain: value → graph → model → sequence → transformer → systems.",
          "Every later abstraction is a rearrangement of the same three pieces: a weighted sum, a non-linearity, and a gradient.",
          "This course reads source, not slides. Versions matter, and the file wins."
        ] }
      ]
    },
    {
      id: "calculus",
      title: "The derivative, and the chain rule",
      sub: "A derivative is a sensitivity. A gradient is a vector of sensitivities. Backpropagation is the chain rule applied in the only order that is cheap.",
      minutes: 18,
      level: "core",
      file: "primer/calculus",
      blocks: [
        { t: "lead", h: "If you change a parameter by a tiny amount, how much does the loss change? That ratio is the derivative, and every training step in this course is built from it." },
        { t: "h2", x: "One variable: the sensitivity" },
        { t: "p", h: "For a function <code>f(x)</code>, the derivative at a point is the slope of the tangent line there. It answers a counterfactual: <i>if x moved by ε, f would move by about f′(x)·ε</i>. That is all a gradient ever means. It is local, linear, and only valid for small ε." },
        { t: "math", h: "f′(x) <span class='op'>=</span> lim<span class='sub'>h→0</span> <span class='op'>[</span> f(x+h) − f(x) <span class='op'>]</span> / h" },
        { t: "p", h: "The numeric version of that limit, with a small but finite h, is how you will <i>check</i> every analytic gradient in this course. It is slow and slightly wrong, which is exactly why it is useful as a referee." },
        { t: "widget", id: "function", title: "Derivative lab", desc: "Drag x and watch the tangent. The green dashed curve is f′. Where it touches zero, the function is flat; where it goes negative, increasing x <i>decreases</i> f.", cfg: { fn: "tanh" } },
        { t: "h2", x: "Several variables: the gradient" },
        { t: "p", h: "A scalar function of many inputs has one partial derivative per input. Stack them into a vector and you have the gradient. It points in the direction of steepest increase; its negative points downhill. Gradient descent takes a step along the negative." },
        { t: "math", h: "∇<span class='var'>L</span> <span class='op'>=</span> <span class='op'>[</span> ∂L/∂w<span class='sub'>1</span>, ∂L/∂w<span class='sub'>2</span>, …, ∂L/∂w<span class='sub'>n</span> <span class='op'>]</span>" },
        { t: "note", k: "warn", title: "The gradient is not the function", h: "It is one linear approximation at one point, and it is only meaningful for an infinitesimal step. Take too large a step and the approximation is worthless — which is why learning rate is a real hyperparameter and not a formality. The whole of optimization is the negotiation between a gradient that is only locally true and a step that wants to be large." },
        { t: "h2", x: "The chain rule" },
        { t: "p", h: "Composition multiplies sensitivities. If <code>y = g(x)</code> and <code>z = f(y)</code>, then a nudge in x becomes a nudge in y, which becomes a nudge in z. The two ratios multiply." },
        { t: "math", h: "dz/dx <span class='op'>=</span> dz/dy <span class='op'>·</span> dy/dx" },
        { t: "p", h: "That is the entire mathematical content of backpropagation. The engineering question is only: in what order do you evaluate the multiplications so that you never compute the same thing twice? For a scalar output — a loss — the answer is reverse topological order, and the cost is one extra pass." },
        { t: "h3", x: "Checking a gradient numerically" },
        { t: "code", file: "primer/gradcheck.py", lang: "python", start: 1, lines: [
          ["def numeric_grad(f, x, h=1e-6):", "A referee that knows no calculus: evaluate the function on both sides of x and divide by the gap."],
          ["    return (f(x + h) - f(x - h)) / (2 * h)", "Central difference: second-order accurate, so h can be tiny without catastrophic cancellation. The two-sided form is worth the extra evaluation."],
          ["", ""],
          ["f = lambda x: (x * x + 3 * x) ** 2", "Any composition. The analytic gradient is 2(x²+3x)(2x+3)."],
          ["print(numeric_grad(f, 1.5))   # 2 * (6.75) * 6.0 = 81.0", "At x=1.5: x²+3x = 6.75, 2x+3 = 6. The numeric answer should land within ~1e-6 of 81."],
          ["print(2 * (1.5**2 + 3*1.5) * (2*1.5 + 3))", "The analytic value. If these disagree beyond rounding, the analytic gradient is wrong — never the other way around."]
        ], deep: {
          1: { why: "The two-sided difference cancels the first-order error term, leaving an error of order h². With h = 1e-6 the result is good to roughly ten digits for well-scaled functions.", del: "With a one-sided difference you get O(h) error, and you need a larger h — which makes the check less sensitive to real bugs.", py: "torch.autograd.gradcheck(fn, inputs, eps=1e-6, atol=1e-4)" }
        } },
        { t: "h3", x: "The derivatives you will actually meet" },
        { t: "table", head: ["f(x)", "f′(x)", "Where it bites"], rows: [
          ["tanh(x)", "1 − tanh²(x)", "saturates past |x| ≈ 2; derivative < 0.08"],
          ["eˣ", "eˣ", "value and gradient grow together; shift before exp"],
          ["ReLU(x)", "1 if x > 0 else 0", "a dead unit gets exactly zero gradient, forever"],
          ["sigmoid(x)", "σ(x)(1 − σ(x))", "peaks at 0.25; ten stacked layers ≈ 1e-6"],
          ["xⁿ", "n·xⁿ⁻¹", "the power rule behind <code>__pow__</code>"],
          ["ln x", "1/x", "the gradient of cross-entropy before softmax"]
        ] },
        { t: "quiz", q: "f(x) = tanh(3x). At x = 0.5, roughly what is f′(0.5)?", opts: [
          "0.542 — 3·(1 − tanh²(1.5))",
          "0.181 — 1 − tanh²(1.5)",
          "0.905 — tanh(1.5)",
          "1.500 — the inner slope alone"
        ], a: 0, why: "Chain rule: the inner function multiplies. tanh(1.5) ≈ 0.9051, so 1 − 0.9051² ≈ 0.1808, and 3 × 0.1808 ≈ <b>0.542</b>. The second option is the derivative of tanh evaluated at the inner value — the most common slip, because it forgets the factor of 3." },
        { t: "note", k: "insight", title: "Why this matters for the next 40 lessons", h: "Every <code>_backward</code> closure in micrograd is one line of this table, multiplied by the incoming gradient. Nothing else. If you can differentiate these six functions and multiply, you can read every backward pass in this course — including the CUDA ones." },
        { t: "take", items: [
          "A derivative is a local sensitivity; a gradient is the vector of all of them.",
          "The chain rule multiplies sensitivities along a composition.",
          "Reverse-mode autodiff is the chain rule evaluated from the output backward, so one pass covers every input.",
          "Always keep a numeric gradient checker. It catches sign errors that look like learning-rate problems."
        ] }
      ]
    },
    {
      id: "probability-loss",
      title: "Scores, softmax, and cross-entropy",
      sub: "A model outputs arbitrary real numbers. Turning them into a distribution, and scoring that distribution, is the whole of the loss function.",
      minutes: 20,
      level: "core",
      file: "primer/loss",
      blocks: [
        { t: "lead", h: "The network's last layer produces logits: unbounded real numbers, one per possible next token. Nothing about them is a probability. Softmax turns them into one; cross-entropy scores how much probability the model gave to what actually happened." },
        { t: "h2", x: "Softmax: a differentiable argmax" },
        { t: "p", h: "Exponentiate every logit to make it positive, then divide by the sum to make the whole vector sum to one. Differences in logits become ratios in probability. A lead of 1.0 becomes a factor of <code>e ≈ 2.718</code>." },
        { t: "math", h: "p<span class='sub'>i</span> <span class='op'>=</span> e<span class='sup'>z<span class='sub'>i</span></span> / Σ<span class='sub'>j</span> e<span class='sup'>z<span class='sub'>j</span></span>" },
        { t: "widget", id: "softmax", title: "Softmax, with and without the max", desc: "Add 1000 to every logit: the probabilities are identical. Switch to naive exp: they become Infinity and then NaN. The subtraction is not a mathematical nicety, it is the difference between a working model and a silent one.", cfg: {} },
        { t: "h2", x: "Likelihood, and why we take the log" },
        { t: "p", h: "For a sequence of tokens, the model assigns a probability to each next token given the past. The probability of the whole sequence is the product of those conditionals. Products of thousands of numbers in (0,1) underflow to zero immediately, so we work with sums of logs instead. Maximizing log-likelihood is the same as minimizing negative log-likelihood." },
        { t: "math", h: "L <span class='op'>=</span> −(1/N) Σ<span class='sub'>t</span> ln p<span class='sub'>θ</span>(x<span class='sub'>t+1</span> | x<span class='sub'>≤t</span>)" },
        { t: "p", h: "If the correct token was assigned probability 1, the loss is 0. If it was assigned 1/27 — uniform over 27 characters — the loss is <code>ln 27 ≈ 3.296</code>. That number is the starting point of every character model in Module 2, and seeing it in the first log line is how you know the initialization is sane." },
        { t: "widget", id: "nll", title: "Loss from probability", desc: "−ln p is steep exactly where the model is confidently wrong. The gradient −1/p is the reason one bad prediction can dominate a batch.", cfg: {} },
        { t: "h2", x: "The same thing, written three ways" },
        { t: "code", file: "primer/ce.py", lang: "python", start: 1, lines: [
          ["logits = torch.tensor([2.0, 1.0, 0.1])", "Raw scores from the last linear layer. They do not sum to anything and can be negative."],
          ["probs = torch.softmax(logits, dim=-1)", "Normalize. dim=-1 means the vocabulary axis; forgetting it softmaxes across the batch, which is a very quiet bug."],
          ["target = torch.tensor(2)", "The correct class index. Not a one-hot vector — PyTorch's cross-entropy takes indices."],
          ["loss_a = -torch.log(probs[target])", "Definition: negative log of the probability assigned to the truth."],
          ["loss_b = F.cross_entropy(logits.unsqueeze(0), target.unsqueeze(0))", "The fused form. Numerically stable, and it never materializes the intermediate softmax in the backward pass."],
          ["loss_c = -(logits[target] - torch.logsumexp(logits, dim=-1))", "The log-sum-exp form. Algebraically identical; this is what a careful implementation computes."],
          ["assert torch.allclose(loss_a, loss_b) and torch.allclose(loss_b, loss_c)", "Three routes, one number. If they disagree, one of the three is not doing what its name says."]
        ], deep: {
          4: { why: "The fused version avoids computing <code>log(softmax(x))</code> explicitly: it uses the log-sum-exp trick inside, so the gradient is simply <code>softmax(x) − one_hot(target)</code>. That is the single cleanest backward pass in the whole course.", del: "You can train with the manual version, but it is less stable with large logits and slower, because it materializes a full softmax and then differentiates through it.", py: "F.cross_entropy(logits, targets)  # fused softmax + NLL" }
        } },
        { t: "note", k: "math-note", title: "The gradient you will see again", h: "For a single example, ∂L/∂z<sub>i</sub> = p<sub>i</sub> − 1[i = target]. The softmax and the log cancel, leaving the predicted distribution minus a one-hot. It is the reason the backward pass of every language model ends with a subtraction." },
        { t: "h2", x: "Perplexity is just the loss, exponentiated" },
        { t: "p", h: "Perplexity is <code>e<sup>L</sup></code>. It has a clean reading: the effective number of equally likely options the model is choosing among. Uniform over 27 characters gives perplexity 27. A good character model on names reaches roughly 1.9 nats, or perplexity ≈ 6.7 — as if it had narrowed the alphabet to about seven plausible next letters." },
        { t: "table", head: ["Loss (nats)", "Perplexity", "What it means"], rows: [
          ["3.296", "27.0", "uniform over the 27-symbol alphabet"],
          ["2.50", "12.2", "has learned letter frequencies, nothing else"],
          ["1.90", "6.7", "a decent bigram/MLP character model"],
          ["1.10", "3.0", "strong character model, or a very constrained dataset"],
          ["0.00", "1.0", "memorized the data — check the validation split"]
        ] },
        { t: "quiz", q: "A model assigns probability 0.001 to the correct token. What is the loss, and which direction does the gradient push the corresponding logit?", opts: [
          "0.001 nats; the logit decreases",
          "6.908 nats; the logit increases",
          "6.908 nats; the logit decreases",
          "3.0 nats; no gradient, because p is too small"
        ], a: 1, why: "−ln(0.001) = 6.908. The gradient of the loss with respect to that logit is <code>p − 1 ≈ −0.999</code>; gradient descent subtracts the gradient, so the logit <b>increases</b>. This is the mechanism by which a wrong answer gets corrected: the truth is pushed up, and every other token is pushed down by its own probability." },
        { t: "take", items: [
          "Logits are scores; softmax is the differentiable normalization; cross-entropy is −ln of the truth's probability.",
          "Always subtract the max before exponentiating; the math is unchanged and the numerics are saved.",
          "The gradient of softmax+cross-entropy is p − one_hot(target).",
          "Perplexity = e^loss = the effective number of choices."
        ] }
      ]
    },
    {
      id: "tensors-and-shapes",
      title: "Tensors, shapes, and broadcasting",
      sub: "The type system of deep learning is the shape. Learn to read (B, T, C) and most of the code stops being opaque.",
      minutes: 16,
      level: "core",
      file: "primer/shapes",
      blocks: [
        { t: "lead", h: "A tensor is an array with a shape. Every bug you will meet in minGPT and nanoGPT is either a shape mismatch or a silent broadcast that should have been a mismatch. This lesson is the vaccination." },
        { t: "h2", x: "Matrix multiplication: the inner dimensions must agree" },
        { t: "p", h: "(m, k) @ (k, n) → (m, n). The k disappears because it is summed over. Everything else survives. A batch dimension is just another outer dimension: (B, m, k) @ (B, k, n) → (B, m, n), and PyTorch will happily broadcast a missing leading dimension for you." },
        { t: "widget", id: "shapes", title: "Shape checker", desc: "Change m, k and n. The inner k must match; the outer m and n become the result. The bias broadcast at the bottom is the most common silent shape operation in the course.", cfg: {} },
        { t: "h2", x: "The shapes of a GPT" },
        { t: "p", h: "These six shapes appear in almost every line of minGPT. If you can name what each axis means without looking, the model source becomes readable prose." },
        { t: "table", head: ["Shape", "Name", "What each axis is"], rows: [
          ["<code>(B, T)</code>", "tokens", "batch, time — integers into <code>wte</code>"],
          ["<code>(B, T, C)</code>", "activations", "batch, time, embedding channels"],
          ["<code>(B, nh, T, hs)</code>", "per-head q/k/v", "<code>nh · hs = C</code>; heads are a view, not a copy"],
          ["<code>(B, nh, T, T)</code>", "attention", "for each head: who reads whom"],
          ["<code>(B, T, V)</code>", "logits", "one score per vocabulary entry, per position"],
          ["<code>(V, C)</code>", "embedding table", "one learned vector per token"]
        ], caption: "B = batch, T = sequence length, C = n_embd, nh = n_head, hs = head size = C/nh, V = vocab." },
        { t: "h2", x: "Broadcasting, and the bug it hides" },
        { t: "code", file: "primer/broadcast.py", lang: "python", start: 1, lines: [
          ["x = torch.randn(4, 3)        # (B, C)", "Four examples, three features each."],
          ["b = torch.randn(3)           # (C,)", "A bias per feature. It has no batch dimension at all."],
          ["y = x + b                    # (4, 3)", "Broadcast: b is stretched across the four rows. This is intentional and correct."],
          ["", ""],
          ["z = torch.randn(4)           # (B,)", "One number per example — a per-example scale, perhaps."],
          ["w = x + z                    # ERROR", "PyTorch refuses: (4,3) and (4,) line up on the wrong axis (3 vs 4)."],
          ["w = x + z[:, None]           # (4, 3)", "Make the batch axis explicit. <code>None</code> inserts a size-1 dimension; now the (4,1) broadcasts across columns."]
        ], deep: {
          6: { why: "Broadcasting aligns shapes from the <b>right</b>. (4,3) and (4,) compare 3 with 4 and fail. The fix is not a reshape for its own sake: it is a statement that the four values belong to the four rows.", del: "Without the explicit axis, a broadcast in the other direction can silently produce a (4,4) tensor and the model keeps running with the wrong math.", py: "x + z.unsqueeze(1)  # identical to z[:, None]" }
        } },
        { t: "note", k: "warn", title: "The most expensive shape bug is the one that runs", h: "A crash is a gift. The dangerous case is a broadcast that succeeds with the wrong semantics — a <code>(T,)</code> position vector accidentally added to <code>(B, T)</code> rows, or an attention mask aligned to the wrong axis. It trains, it produces a loss, and it learns nothing. When a model will not learn, print the shape of every tensor in the forward pass before you touch the learning rate." },
        { t: "h2", x: "Views, transposes, and contiguity" },
        { t: "p", h: "<code>view</code> reinterprets the same memory and therefore needs compatible strides. <code>transpose</code> only swaps two stride values; it does not move data. That is why minGPT calls <code>.contiguous()</code> before <code>.view(B, T, C)</code> after attention: the head axis was transposed, so the memory is no longer in the order a flat reshape would assume. Forgetting it is not a math error — it is a quiet reordering of features." },
        { t: "quiz", q: "x has shape (B, nh, T, hs). You want (B, T, C) where C = nh·hs. Which is correct?", opts: [
          "x.view(B, T, C) directly",
          "x.transpose(1, 2).contiguous().view(B, T, C)",
          "x.reshape(B, T, C) always works",
          "x.mean(dim=1)"
        ], a: 1, why: "<code>transpose(1,2)</code> swaps the head and time axes to get <code>(B, T, nh, hs)</code>, then <code>contiguous()</code> makes the memory layout match that logical order, and only then can <code>view</code> flatten the last two axes into C. This is exactly the line at the end of <code>CausalSelfAttention.forward</code>. <code>reshape</code> would silently copy, which works but hides the cost; a direct <code>view</code> would either error or, worse, produce the wrong interleaving." },
        { t: "take", items: [
          "Matrix multiply sums the inner axis; batches are outer axes.",
          "Broadcasting aligns from the right and will happily succeed with the wrong meaning.",
          "In a transformer: (B,T,C) activations, (B,nh,T,hs) per head, (B,nh,T,T) attention.",
          "Transpose changes strides; contiguous fixes them; view requires them to be compatible."
        ] }
      ]
    }
  ]
});
