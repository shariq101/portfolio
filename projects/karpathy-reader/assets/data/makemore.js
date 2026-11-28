/* Module 2 — makemore. Character-level language models, from counts to WaveNet. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "makemore",
  n: 2,
  title: "makemore",
  repo: "karpathy/makemore",
  repoUrl: "https://github.com/karpathy/makemore",
  blurb: "Model the next character of a name. The bigram by counting, then the same thing as gradient descent, then an MLP, BatchNorm, and a hierarchical WaveNet.",
  lessons: [
    {
      id: "data-and-bigrams",
      title: "The dataset: 32,033 names and 27 symbols",
      sub: "Turning a text file into integers, wrapping every name in a boundary token, and counting what follows what.",
      minutes: 16,
      level: "core",
      file: "makemore/names.txt",
      blocks: [
        { t: "lead", h: "Before the model, the alphabet. makemore's entire dataset is a list of names and a 27-character vocabulary. Almost every design decision in the next seven lessons is visible in how those 27 symbols are indexed." },
        { t: "p", h: "<code>names.txt</code> contains 32,033 lowercase names, one per line. There is no punctuation, no uppercase, no spaces. That is not a limitation to work around; it is the reason the next lessons can spend their attention on modeling rather than preprocessing." },
        { t: "code", file: "makemore/names.txt", lang: "python", start: 1, lines: [
          ["words = open('names.txt', 'r').read().splitlines()", "One string per line. 32,033 of them."],
          ["print(len(words), words[:8])", "A quick sanity check before any tensor exists. Always look at raw data first."],
          ["", ""],
          ["chars = sorted(list(set(''.join(words))))", "The unique characters, sorted. Sorting is arbitrary but deterministic, which matters for reproducibility."],
          ["stoi = {s: i+1 for i, s in enumerate(chars)}", "Reserve index 0. Every real character gets 1…26."],
          ["stoi['.'] = 0", "The boundary token. It means both 'start of name' and 'end of name', which is why every name is wrapped as <code>.emma.</code>."],
          ["itos = {i: s for s, i in stoi.items()}", "The inverse map, for decoding samples back to text."],
          ["", ""],
          ["print(''.join(itos[i] for i in range(27)))", "a b c … z . — the model's entire universe."]
        ], deep: {
          5: { why: "A single boundary symbol for both ends halves the vocabulary and makes the bigram matrix square. The cost is ambiguity: the model cannot distinguish 'start' from 'stop' except by position. For a character model, position is enough.", del: "Without a boundary token there is no way to ask for the first character, and no way to know when to stop generating. You would need a separate start vector and an end classifier.", py: "stoi = {ch: i for i, ch in enumerate(sorted(set(''.join(words))))}; stoi['.'] = len(stoi)" }
        } },
        { t: "h2", x: "Every name becomes a sequence of pairs" },
        { t: "p", h: "The bigram model's training set is not the names. It is every adjacent pair of characters in every wrapped name. The string <code>.emma.</code> contributes <code>(.,e), (e,m), (m,m), (m,a), (a,.)</code> — five examples, each one a context and a target." },
        { t: "code", file: "makemore/bigram.py", lang: "python", start: 1, lines: [
          ["import torch", "Only torch. No nn, no F — the counting model needs a tensor and nothing else."],
          ["", ""],
          ["N = torch.zeros((27, 27), dtype=torch.int32)", "The count matrix. Rows are the current character, columns are the next. 27×27 = 729 cells, of which only 627 are ever non-zero in this dataset."],
          ["", ""],
          ["for w in words:", "One name at a time. 32,033 iterations of pure Python — slow, and perfectly fine for a dataset this size."],
          ["    chs = ['.'] + list(w) + ['.']", "Wrap. The leading dot creates the first-letter counts; the trailing dot creates the end-of-name counts."],
          ["    for ch1, ch2 in zip(chs, chs[1:]):", "Adjacent pairs. <code>zip(chs, chs[1:])</code> is the idiomatic sliding window."],
          ["        ix1 = stoi[ch1]", "Map to integers. No one-hot yet; these are indices into the count matrix."],
          ["        ix2 = stoi[ch2]", ""],
          ["        N[ix1, ix2] += 1", "Count. After this loop, N[i,j] is exactly how many times character j followed character i."]
        ], deep: {
          6: { why: "The offset-by-one slice is the entire dataset construction. The same trick appears in every language model in this course: inputs and targets are the same sequence, shifted by one token.", del: "You would count only (current, current), or nothing at all. The model would have no notion of succession.", py: "pairs = list(zip(chs, chs[1:]))" }
        } },
        { t: "h2", x: "What the data looks like" },
        { t: "p", h: "The counts are extremely skewed. The most common transition is <code>n → .</code> (6,763), because many names end in n; then <code>a → .</code> (6,640) and <code>a → n</code> (5,438). The rarest transitions occur once. This skew is the whole modeling problem: a good model must not waste probability on pairs that never happen." },
        { t: "table", head: ["quantity", "value", "why it matters"], rows: [
          ["names", "32,033", "small enough to iterate in Python"],
          ["characters", "26 + '.'", "the entire vocabulary"],
          ["bigram examples", "228,146", "pairs, not names"],
          ["non-zero cells", "627 / 729", "the matrix is dense-ish, with a long tail"],
          ["most common pair", "n → . (6,763)", "endings dominate"],
          ["rarest pair", "1", "smoothing will matter"]
        ], caption: "Counts from the real names.txt shipped with this course." },
        { t: "note", k: "insight", title: "The dataset is a distribution, not a list", h: "Once you count pairs, the order of the names stops mattering. The model sees 228,146 examples, but the sufficient statistic is 729 integers. This is why the bigram can be solved exactly by counting — and why the neural version is a lesson in equivalence rather than performance." },
        { t: "quiz", q: "Why does <code>stoi['.'] = 0</code> rather than giving the dot the next available index?", opts: [
          "Because dot sorts before the letters",
          "So that zero can double as the start token in the context window",
          "Because PyTorch requires zero-indexed classes",
          "To make the matrix 27×27 instead of 26×26"
        ], a: 1, why: "Index 0 is the boundary. In the MLP lessons, the context window is initialized as <code>[0, 0, 0]</code> before any characters have been seen, so zero must mean 'nothing yet' / start. The same index is also the target that means 'end the name'. It is a deliberate pun that saves a separate start symbol." },
        { t: "take", items: [
          "The vocabulary is 27 symbols: a–z plus a shared boundary token at index 0.",
          "Wrapping a name in dots turns the boundary into an ordinary character.",
          "The bigram dataset is every adjacent pair; 228,146 of them.",
          "The counts are the sufficient statistic — order of names is irrelevant."
        ] }
      ]
    },
    {
      id: "counting-bigrams",
      title: "The bigram by counting",
      sub: "Normalize rows into probabilities, smooth the zeros, and sample from the matrix with torch.multinomial. The exact solution, before any learning.",
      minutes: 20,
      level: "core",
      file: "makemore/bigram.py",
      blocks: [
        { t: "lead", h: "A bigram model is a lookup table of next-character probabilities. You can build it with two loops and a division. The point of doing so is to have an exact answer to compare every later model against." },
        { t: "h2", x: "Rows to distributions" },
        { t: "p", h: "Row <code>i</code> of the count matrix says how often each character followed <code>i</code>. Divide by the row sum and it becomes a conditional distribution. The row sums are the number of times character <code>i</code> appeared in any position except the last." },
        { t: "code", file: "makemore/bigram.py", lang: "python", start: 12, lines: [
          ["P = (N + 1).float()", "Add-one smoothing. Every cell gets a fake count, so no transition is impossible. Without it, a name containing an unseen pair would receive probability zero and its log-loss would be infinite."],
          ["P /= P.sum(1, keepdim=True)", "Normalize each row. <code>keepdim=True</code> keeps the shape (27,1) so broadcasting divides every column by its row's total."],
          ["", ""],
          ["# sample a name", "Generation is a walk on the matrix."],
          ["g = torch.Generator().manual_seed(2147483647)", "A fixed seed makes the demo reproducible. Sampling without one is fine for training, miserable for teaching."],
          ["ix = 0", "Start at the boundary token."],
          ["out = []", "Collect characters."],
          ["while True:", "No fixed length: the model decides when to stop by sampling the dot."],
          ["    p = P[ix]", "The 27 probabilities for the next character."],
          ["    ix = torch.multinomial(p, num_samples=1, replacement=True, generator=g).item()", "Draw one index with probability p. <code>replacement</code> is irrelevant for one draw but required by the API. This is the only stochastic operation in the model."],
          ["    out.append(itos[ix])", "Decode."],
          ["    if ix == 0:", "The dot means end of name."],
          ["        break", ""],
          ["print(''.join(out))", "A sample such as <code>mor.</code> or <code>kayla.</code> — sometimes plausible, often not."]
        ], deep: {
          0: { why: "Smoothing is not cosmetic. The maximum-likelihood estimate assigns zero to any pair absent from the training set; a log-loss treats that as infinite. One pseudo-count per cell is the smallest fix that keeps every probability positive.", del: "A validation name with an unseen bigram produces <code>-log(0) = inf</code>. One such example destroys the mean loss of the entire split.", py: "P = (N + 1).float(); P /= P.sum(1, keepdim=True)" },
          9: { why: "<code>multinomial</code> samples from unnormalized weights or probabilities, and it is the primitive behind every sampling loop in this course — including <code>generate()</code> in minGPT.", del: "Taking <code>argmax</code> is a different model: greedy decoding. It produces the single most likely next character every time, which quickly collapses into a repeated loop.", py: "ix = torch.multinomial(P[ix], 1, generator=g).item()" }
        } },
        { t: "h2", x: "What the samples tell you" },
        { t: "p", h: "A bigram model learns letter frequencies and a little local structure. It knows that <code>q</code> is almost always followed by <code>u</code>, and that names rarely end after <code>z</code>. It does not know that a name is a word with a shape. Samples are short, vowel-heavy, and occasionally close to real names by accident." },
        { t: "widget", id: "bigram", title: "The real count matrix", desc: "Every cell is a count from 32,033 names. Click a row to see its next-character distribution; press Sample to walk the matrix. The dot column is where names end.", cfg: {} },
        { t: "note", k: "warn", title: "Smoothing changes the model, not just the loss", h: "Adding 1 to every cell gives unseen transitions a small but real probability. That is usually what you want, but it also flattens the distribution: with 27 cells, the smoothing mass is 27 out of every row total. For rows with thousands of observations the effect is negligible; for rare rows it is dominant. This is the first place where a numerical convenience has a modeling consequence." },
        { t: "h2", x: "Evaluating the counting model" },
        { t: "p", h: "The average negative log-likelihood on the training data is about 2.45 nats per character — better than uniform (3.30), worse than a good MLP (≈2.1). On held-out names it is slightly worse: about 2.50. That gap is small because the model has only 729 parameters and cannot overfit much. The comparison is the useful part: every later model in this module is judged against these two numbers." },
        { t: "table", head: ["model", "train NLL", "val NLL", "params"], rows: [
          ["uniform (1/27)", "3.296", "3.296", "0"],
          ["bigram counts", "≈ 2.45", "≈ 2.50", "729"],
          ["bigram as NN", "≈ 2.46", "≈ 2.51", "729"],
          ["MLP (3 chars, 100 hidden)", "≈ 2.15", "≈ 2.17", "≈ 3.5k"],
          ["MLP + BatchNorm", "≈ 2.05", "≈ 2.10", "≈ 4.6k"],
          ["WaveNet (8 chars)", "≈ 1.95", "≈ 2.05", "≈ 23k"]
        ], caption: "Approximate values from the lecture runs; exact numbers depend on seed and split. The ordering is stable." },
        { t: "quiz", q: "Why add 1 to every count instead of 0.01?", opts: [
          "1 is the only value that keeps the matrix integer",
          "Any positive value works; 1 is the smallest that guarantees every transition stays possible under integer counting",
          "0.01 would make the row sums wrong",
          "Because torch.multinomial rejects small probabilities"
        ], a: 1, why: "Smoothing adds pseudo-counts; the scale is a modeling choice. Adding 1 is the smallest integer pseudo-count and is the classical Laplace rule. It is equivalent to a symmetric Dirichlet prior with concentration 1. A smaller value (0.01) is also valid and would flatten the distribution less, but it is no longer 'add-one'. The important property is <b>positive</b>: no transition may have probability zero." },
        { t: "take", items: [
          "Normalize rows to get P(next | current); this is the exact MLE for a bigram.",
          "Smooth before taking logs; zero probabilities produce infinite loss.",
          "Sampling is a loop: start at 0, draw from the current row, stop when you draw 0.",
          "The counting model is the baseline every neural model in this module must beat."
        ] }
      ]
    },
    {
      id: "bigram-as-nn",
      title: "The bigram as a neural network",
      sub: "One-hot in, softmax out, cross-entropy loss, gradient descent. It converges to the log-count matrix — the first proof that counting and training are the same thing.",
      minutes: 24,
      level: "core",
      file: "makemore/bigram_nn.py",
      blocks: [
        { t: "lead", h: "The counting model has no gradients and no parameters in the neural sense. Rewrite it as a single linear layer and train it with SGD: the loss starts at ln 27, falls to the bigram entropy, and the weight matrix becomes the log of the counts. Nothing about the model changed except the route to the answer." },
        { t: "h2", x: "One-hot times W is a row lookup" },
        { t: "p", h: "Let <code>x</code> be a 27-dimensional one-hot vector for the current character. Then <code>x @ W</code> selects row <code>i</code> of a 27×27 matrix <code>W</code>. Those 27 numbers are logits: one score for every possible next character. Softmax turns them into probabilities; cross-entropy scores the true next character." },
        { t: "math", h: "logits <span class='op'>=</span> onehot(x) <span class='op'>·</span> W &nbsp;&nbsp;→&nbsp;&nbsp; p <span class='op'>=</span> softmax(logits) &nbsp;&nbsp;→&nbsp;&nbsp; L <span class='op'>=</span> −ln p<span class='sub'>y</span>" },
        { t: "p", h: "There are exactly as many parameters as count cells: 729. The model is not more expressive than counting. It is the same model, written in the language that scales." },
        { t: "code", file: "makemore/bigram_nn.py", lang: "python", start: 1, lines: [
          ["xs, ys = [], []", "The dataset as flat lists of indices. One entry per adjacent pair, not per name."],
          ["for w in words:", "Same wrapping as before."],
          ["    chs = ['.'] + list(w) + ['.']", ""],
          ["    for ch1, ch2 in zip(chs, chs[1:]):", ""],
          ["        xs.append(stoi[ch1])", "The context. A bigram's context is one character."],
          ["        ys.append(stoi[ch2])", "The target."],
          ["xs = torch.tensor(xs); ys = torch.tensor(ys)", "228,146 integers each."],
          ["", ""],
          ["g = torch.Generator().manual_seed(2147483647)", "Reproducible initialization."],
          ["W = torch.randn((27, 27), generator=g, requires_grad=True)", "The only parameter tensor. Random normal is a deliberate choice: it breaks symmetry and gives the optimizer something to fix."],
          ["", ""],
          ["import torch.nn.functional as F", "Where one_hot, softmax and cross_entropy live."],
          ["xenc = F.one_hot(xs, num_classes=27).float()", "The design matrix: 228,146 × 27, almost entirely zeros. In the MLP lesson this materializes a much larger tensor, which is why embeddings exist."],
          ["logits = xenc @ W", "One matmul for the whole dataset."],
          ["counts = logits.exp()", "The unnormalized positive scores. Named counts because that is what they become at convergence."],
          ["probs = counts / counts.sum(1, keepdims=True)", "Row-normalize. <code>keepdims</code> is the NumPy spelling; torch uses <code>keepdim</code>."],
          ["loss = -probs[torch.arange(num), ys].log().mean()", "Gather the probability assigned to each true target, take logs, average, negate. This is cross-entropy written out longhand."],
          ["loss.backward()", "Fill W.grad with the 729 partial derivatives."],
          ["W.data += -50 * W.grad", "Gradient descent. The learning rate 50 is large because the gradients are averaged over 228k examples."]
        ], deep: {
          12: { why: "A one-hot matrix is the most explicit possible representation of 'the input is an index'. It also wastes 26/27 of its entries, which is precisely the inefficiency that <code>nn.Embedding</code> removes.", del: "You would need a gather or an index_select instead. The math is identical; only the memory layout changes.", py: "logits = W[xs]  # equivalent, no one-hot materialized" },
          16: { why: "Writing the loss longhand makes the gradient obvious: for each row, <code>dL/dlogits = p − one_hot(y)</code>. That is exactly what <code>F.cross_entropy</code> fuses into one stable kernel.", del: "If you used <code>.log()</code> on a probability that underflowed to zero, the loss becomes inf and the gradient NaN. The fused version avoids the intermediate.", py: "loss = F.cross_entropy(logits, ys)" }
        } },
        { t: "h2", x: "Watch it become counting" },
        { t: "widget", id: "bigram-nn", title: "Counting as gradient descent", desc: "27×27 weights, zero-initialized, trained with minibatch SGD on the real pairs. Start at ln 27 = 3.296 and watch the matrix acquire structure. After enough steps, each row is the log of that row's counts, up to a constant.", cfg: {} },
        { t: "p", h: "At initialization all logits are zero, so every row is uniform and the loss is <code>ln 27 = 3.296</code>. As training proceeds, frequent transitions get larger logits and the loss approaches the entropy of the bigram distribution. The optimum is not the counts themselves but their logs: softmax is invariant to adding a constant to a row, so only differences matter." },
        { t: "math", h: "W<span class='sub'>i,j</span> <span class='op'>→</span> ln N<span class='sub'>i,j</span> + const<span class='sub'>i</span>" },
        { t: "note", k: "insight", title: "Why this equivalence matters", h: "The bigram is the one model in this course you can solve in closed form. Training it with SGD and landing on the same answer is proof that the optimizer, the loss, and the gradient are doing what they claim. Every later model is the same machinery with a function approximator where the lookup table used to be." },
        { t: "h2", x: "Regularization, and the first step beyond counting" },
        { t: "p", h: "The lecture adds <code>0.01 * (W**2).mean()</code> to the loss. This is L2 regularization: it pulls weights toward zero, which flattens the distribution slightly and prevents any single transition from becoming overconfident. On 228k examples it barely changes the loss; it is there to introduce the knob that appears again in AdamW as <code>weight_decay</code>." },
        { t: "code", file: "makemore/bigram_nn.py", lang: "python", start: 24, lines: [
          ["loss = -probs[torch.arange(num), ys].log().mean() + 0.01 * (W**2).mean()", "Data loss plus regularization. The coefficient is a hyperparameter, not a law."],
          ["W.grad = None", "Clear the accumulator. PyTorch sets it to None rather than zero; the next backward allocates fresh buffers."],
          ["loss.backward()", ""],
          ["W.data += -50 * W.grad", "The update. <code>.data</code> bypasses autograd; this is the ancestor of <code>optimizer.step()</code>."],
          ["", ""],
          ["# after ~100 steps", "The loss is near 2.47 and the samples sound like names again."],
          ["for i in range(5):", "Five samples."],
          ["    ix = 0; out = []", "Start at the boundary."],
          ["    while True:", ""],
          ["        p = probs[ix]", "The row for the current character."],
          ["        ix = torch.multinomial(p, 1, replacement=True, generator=g).item()", ""],
          ["        out.append(itos[ix])", ""],
          ["        if ix == 0: break", ""]
        ] },
        { t: "quiz", q: "After training the bigram NN to convergence, what is row i of W approximately?", opts: [
          "The raw counts N[i, :]",
          "The log of the counts, up to an additive constant per row",
          "A one-hot vector for the most likely next character",
          "The probabilities P[i, :] directly"
        ], a: 1, why: "Softmax is invariant to adding a constant to an entire row, so the loss only constrains differences between logits. At the optimum, <code>logit(i,j) − logit(i,k) = ln(N[i,j]/N[i,k])</code>, which means <code>W[i,j] = ln N[i,j] + c_i</code>. The constant is unconstrained. This is also why weight decay can shrink W without changing the probabilities much — it moves the constant, not the differences." },
        { t: "take", items: [
          "One-hot @ W is a row lookup; softmax over the row gives P(next | current).",
          "The bigram NN has 729 parameters — exactly one per count cell.",
          "Its optimum is log counts up to a per-row constant.",
          "L2 regularization is the first appearance of the weight-decay knob."
        ] }
      ]
    },
    {
      id: "mlp-dataset",
      title: "The MLP dataset: context windows",
      sub: "block_size characters in, the next character out. build_dataset, the 80/10/10 split, and why the X/Y shift is the whole language-modeling trick.",
      minutes: 18,
      level: "core",
      file: "makemore/mlp.py",
      blocks: [
        { t: "lead", h: "A bigram sees one character. To see more, slide a fixed-width window across the name and use the window as the input. That is the entire architectural change from Module 2's second lesson to its fifth — and it is enough to beat counting." },
        { t: "h2", x: "One string, many examples" },
        { t: "p", h: "For <code>block_size = 3</code>, the name <code>.emma.</code> yields: context <code>[0,0,0] → e</code>, <code>[0,0,e] → m</code>, <code>[0,e,m] → m</code>, <code>[e,m,m] → a</code>, <code>[m,m,a] → .</code>. The context starts as padding and fills up as the name is read. The target is always the next character." },
        { t: "code", file: "makemore/mlp.py", lang: "python", start: 1, lines: [
          ["block_size = 3", "The context width. Three characters is enough to beat a bigram; eight is enough for a small WaveNet."],
          ["", ""],
          ["def build_dataset(words):", "A function so the same code can build train, dev and test splits."],
          ["    X, Y = [], []", "Flat lists of examples. Every position in every name becomes one row."],
          ["    for w in words:", "One name at a time."],
          ["        context = [0] * block_size", "Start with the boundary token repeated. This is why index 0 had to be the dot."],
          ["        for ch in w + '.':", "Append the terminator so the final target can be the dot."],
          ["            ix = stoi[ch]", "Current character as an integer."],
          ["            X.append(context)", "The window before this character."],
          ["            Y.append(ix)", "The character itself is the target."],
          ["            context = context[1:] + [ix]", "Slide: drop the oldest, append the current. Python list concatenation; O(block_size), irrelevant here."],
          ["    X = torch.tensor(X); Y = torch.tensor(Y)", "Two integer tensors: (N, block_size) and (N,)."],
          ["    return X, Y", ""],
          ["", ""],
          ["import random", "For the split."],
          ["random.seed(42)", "Reproducible."],
          ["random.shuffle(words)", "Shuffle names <b>before</b> splitting, so the splits are not alphabetically biased."],
          ["n1 = int(0.8 * len(words)); n2 = int(0.9 * len(words))", "80 / 10 / 10."],
          ["Xtr, Ytr = build_dataset(words[:n1])", "Training: fit here."],
          ["Xdev, Ydev = build_dataset(words[n1:n2])", "Dev: choose hyperparameters here."],
          ["Xte, Yte = build_dataset(words[n2:])", "Test: touch once, at the end."]
        ], deep: {
          6: { why: "Padding with zeros makes every name the same length as far as the model is concerned. Without it, the first character's context would have fewer than block_size entries and the tensor would be ragged.", del: "You could start at the first real character and only train on full windows, losing the first block_size−1 predictions per name — a small loss here, but conceptually messy. Padding is the standard solution.", py: "context = [0] * block_size  # torch: F.pad or a zeros row" },
          10: { why: "The slide is the shift-by-one trick in its most literal form. The input at position t and the target at position t are the same stream; the target is simply one step ahead.", del: "If you appended the current character before recording the context, the model would be asked to predict a character it can already see. The loss would go to zero and the model would learn nothing.", py: "X, Y = data[:, :-1], data[:, 1:]  # the same idea, vectorized" }
        } },
        { t: "h2", x: "The shapes" },
        { t: "p", h: "For block_size = 3 and 32,033 names, the training split has 25,625 names. The number of examples is the total number of characters plus one per name — roughly 228k for the full dataset, about 182k for the training split. Every example is a 3-integer context and a 1-integer target." },
        { t: "table", head: ["tensor", "shape", "dtype", "meaning"], rows: [
          ["<code>Xtr</code>", "(182k, 3)", "int64", "three character ids per row"],
          ["<code>Ytr</code>", "(182k,)", "int64", "the next character id"],
          ["<code>Xdev</code>", "(23k, 3)", "int64", "held-out contexts"],
          ["<code>Ydev</code>", "(23k,)", "int64", "held-out targets"],
          ["split sizes", "80 / 10 / 10", "names", "25,625 / 3,204 / 3,204"]
        ] },
        { t: "widget", id: "window", title: "Context window", desc: "Slide the window across a real name. X is the context; Y is the same string shifted by one. Every position is a training example, including the padded start.", cfg: {} },
        { t: "note", k: "warn", title: "Shuffle before you split", h: "names.txt is roughly grouped by origin and alphabetization. Splitting the raw file would put entire phonological families in one split and inflate or deflate your validation loss. Shuffling at the name level, with a fixed seed, is the minimum correct thing." },
        { t: "quiz", q: "With block_size = 3, what is the very first training example for the name <code>emma</code>?", opts: [
          "[e, m, m] → a",
          "[0, 0, 0] → e",
          "[., e, m] → m",
          "[0, 0, e] → m"
        ], a: 1, why: "The context starts as three zeros — three boundary tokens — and the first real character is the target. The second example is <code>[0, 0, e] → m</code>, the third <code>[0, e, m] → m</code>. The padding is not a special case in the model; it is just index 0, the same as the end token." },
        { t: "take", items: [
          "A context window turns one name into block_size + 1 training examples.",
          "X is the window; Y is the same stream shifted one step.",
          "Pad with index 0 so every row has the same width.",
          "Shuffle names before splitting into train/dev/test."
        ] }
      ]
    },
    {
      id: "mlp-forward",
      title: "The MLP forward pass: embeddings and tanh",
      sub: "C[X] instead of one-hot, a concatenated window, one hidden layer, and logits. Why an embedding is not a different operation, only a cheaper one.",
      minutes: 24,
      level: "core",
      file: "makemore/mlp.py",
      blocks: [
        { t: "lead", h: "The model has three learned tensors: an embedding table, a hidden weight matrix, and an output matrix. The forward pass is four lines. The interesting decisions are the width of the embedding, the width of the hidden layer, and the fact that the last layer has no non-linearity." },
        { t: "h2", x: "From one-hot to embedding" },
        { t: "p", h: "A one-hot row times a 27×d matrix selects one row. An embedding table <code>C</code> of shape (27, d) does the same selection with an integer index. The math is identical; the difference is that the embedding never materializes the 26 zeros. For a 3-character window and d = 10, the one-hot approach builds a 182k × 27 matrix per batch; the embedding builds a 182k × 3 × 10 tensor and never multiplies by zero." },
        { t: "code", file: "makemore/mlp.py", lang: "python", start: 30, lines: [
          ["g = torch.Generator().manual_seed(2147483647)", "One generator for every parameter, so the run is reproducible."],
          ["C = torch.randn((27, 2), generator=g)", "The embedding table: 27 symbols, 2 dimensions. The lecture uses 2 so it can be plotted; 10 is better for the model."],
          ["W1 = torch.randn((block_size * 2, 100), generator=g)", "Hidden weights: 6 inputs (3 chars × 2 dims) to 100 hidden units."],
          ["b1 = torch.randn(100, generator=g)", "Hidden bias."],
          ["W2 = torch.randn((100, 27), generator=g)", "Output weights: 100 hidden to 27 logits."],
          ["b2 = torch.randn(27, generator=g)", "Output bias. Initial logits are not zero, so the initial loss is above ln 27."],
          ["parameters = [C, W1, b1, W2, b2]", "A flat list. Each tensor must have <code>requires_grad=True</code> for the update to work."],
          ["", ""],
          ["emb = C[X]", "Gather. Shape (N, 3, 2): one 2-vector per character."],
          ["h = torch.tanh(emb.view(-1, 6) @ W1 + b1)", "Flatten the window and the embedding into 6 features, multiply, add bias, squash. <code>-1</code> lets torch infer the batch size."],
          ["logits = h @ W2 + b2", "No non-linearity on the output: logits must be able to go negative and unbounded."],
          ["loss = F.cross_entropy(logits, Y)", "The fused softmax + NLL. This is the number to watch."],
          ["", ""],
          ["print(logits.shape)   # (N, 27)", "One score per vocabulary entry, per example."]
        ], deep: {
          8: { why: "<code>C[X]</code> is a gather, not a matmul. It is the same function as <code>one_hot(X) @ C</code> but touches only the rows it needs, which is why embeddings are the standard first layer of every language model.", del: "With one-hot you get the same result and a much larger intermediate tensor. On a 50k vocabulary and a 1024-token context, the difference is hundreds of megabytes per batch.", py: "emb = C[X]  # nn.Embedding(27, d)" },
          10: { why: "<code>view(-1, 6)</code> concatenates the three 2-vectors into one 6-vector per example. The ordering matters: character 0's dims, then character 1's, then character 2's. A different order is a different model.", del: "If you forget the view, the matmul fails on a shape mismatch. If you flatten in the wrong order, it trains but learns a scrambled context — the loss is a little worse and nothing else tells you.", py: "h = torch.tanh(emb.view(B, -1) @ W1 + b1)" }
        } },
        { t: "h2", x: "Embeddings are not magic" },
        { t: "widget", id: "embed", title: "One-hot vs embedding", desc: "The same lookup, two representations. The table is randomly initialized; the lesson is the indexing and the parameter count, not the values.", cfg: {} },
        { t: "p", h: "At initialization, the 2-dimensional embedding of each character is random, which means the plot of 27 points is noise. Training moves them. Characters that behave similarly — vowels, or letters that end names — tend to end up near each other, because the hidden layer can only use what the embedding gives it. This is the first learned representation in the course, and it is learned for the same reason as everything else: it reduces the loss." },
        { t: "h2", x: "Counting the parameters" },
        { t: "p", h: "For d = 2 and 100 hidden units: <code>C</code> has 54, <code>W1</code> has 6×100 = 600 plus 100 bias, <code>W2</code> has 100×27 = 2,700 plus 27 bias. Total 3,481. For d = 10 and 200 hidden: 270 + 2,000 + 200 + 5,400 + 27 = 7,897. Compare that with the bigram's 729 — the MLP is ten times larger and still tiny." },
        { t: "table", head: ["tensor", "shape", "params (d=2, h=100)", "role"], rows: [
          ["<code>C</code>", "(27, 2)", "54", "embedding table"],
          ["<code>W1</code>", "(6, 100)", "600", "window → hidden"],
          ["<code>b1</code>", "(100,)", "100", "hidden bias"],
          ["<code>W2</code>", "(100, 27)", "2,700", "hidden → logits"],
          ["<code>b2</code>", "(27,)", "27", "output bias"],
          ["<b>total</b>", "", "<b>3,481</b>", ""]
        ] },
        { t: "note", k: "insight", title: "The first real architecture", h: "Everything before this was a lookup table. The MLP is the first model in the course whose capacity can be increased by adding parameters rather than by adding data. That is the transition from statistics to machine learning, and it happens in four lines of torch." },
        { t: "quiz", q: "Why is the last layer <code>h @ W2 + b2</code> without a tanh?", opts: [
          "tanh would make training slower",
          "Logits must be unbounded reals; a squashed output cannot represent confident predictions",
          "PyTorch requires the last layer to be linear",
          "The loss applies tanh internally"
        ], a: 1, why: "Cross-entropy expects unnormalized log scores. tanh caps them in (−1, 1), so the best possible ratio between two logits is bounded and the model can never become confident. The softmax already handles normalization; the output layer should not pre-normalize. This is the same reason micrograd's final layer had <code>nonlin=False</code>." },
        { t: "take", items: [
          "An embedding is a one-hot matmul without the zeros — a gather.",
          "Flatten the window + embedding into one feature vector before the hidden layer.",
          "The hidden layer uses tanh; the output layer is linear logits.",
          "3.5k parameters at d=2/h=100; 7.9k at d=10/h=200."
        ] }
      ]
    },
    {
      id: "cross-entropy-and-training",
      title: "Cross-entropy and the training loop",
      sub: "Minibatches, the loss curve, the train/dev gap, and the two knobs that actually matter: learning rate and its decay.",
      minutes: 22,
      level: "core",
      file: "makemore/mlp.py",
      blocks: [
        { t: "lead", h: "The loop is the same five lines from micrograd, now with minibatches and a fused loss. What changes is the diagnosis: the gap between train and dev loss tells you whether to add capacity or add regularization, and the shape of the curve tells you whether the learning rate is wrong." },
        { t: "code", file: "makemore/mlp.py", lang: "python", start: 50, lines: [
          ["for p in parameters:", "The five tensors from the previous lesson."],
          ["    p.requires_grad = True", "Without this, <code>backward()</code> raises an error rather than silently doing nothing."],
          ["", ""],
          ["for i in range(20000):", "Twenty thousand steps. At batch 32, that is 640k examples seen — a few epochs."],
          ["    ix = torch.randint(0, Xtr.shape[0], (32,))", "A random minibatch of indices. Sampling with replacement is fine; the dataset is large."],
          ["    logits = model(Xtr[ix])", "Forward on 32 examples. The graph is rebuilt every step."],
          ["    loss = F.cross_entropy(logits, Ytr[ix])", "The fused loss. Its gradient is <code>softmax(logits) − one_hot(Y)</code>, scaled by 1/32."],
          ["", ""],
          ["    for p in parameters:", "Clear before backward."],
          ["        p.grad = None", "None, not zero: the next backward allocates a fresh gradient buffer."],
          ["    loss.backward()", "One pass through the 3.5k-parameter graph."],
          ["", ""],
          ["    lr = 0.1 if i < 10000 else 0.01", "Step decay. The first half explores; the second half refines. A constant 0.1 would bounce around the minimum."],
          ["    for p in parameters:", "The update."],
          ["        p.data += -lr * p.grad", "Plain SGD. No momentum, no Adam — and it is enough for this model."]
        ], deep: {
          4: { why: "A minibatch gradient is a noisy estimate of the full gradient. The noise is not a bug: it is cheaper, and it helps escape sharp minima. Batch size trades variance for throughput.", del: "Full-batch training on 182k examples would make each step 5,000× more expensive and converge in far fewer steps. For a model this small, minibatches are simply the practical choice.", py: "ix = torch.randint(0, Xtr.shape[0], (32,))" },
          11: { why: "Halving the learning rate partway through is the crudest schedule that works. It lets the model take large steps while the loss is high and small steps once it is close to a minimum.", del: "At a constant 0.1, the final loss is noticeably worse: the iterates keep jumping across the valley instead of settling into it. This is the motivation for the cosine schedule in Module 4.", py: "lr = 0.1 if i < 10000 else 0.01" },
          14: { why: "<code>p.data += -lr * p.grad</code> mutates the tensor in place, preserving the object the optimizer and the model share. <code>p -= ...</code> would rebind the name and leave the model untouched — the micrograd bug, in tensor form.", del: "The model never changes. The loss is flat at its initial value, which looks like a broken gradient rather than a broken update.", py: "with torch.no_grad(): p -= lr * p.grad" }
        } },
        { t: "h2", x: "Reading the curve" },
        { t: "p", h: "The initial loss is above <code>ln 27</code> because the output bias is random. Within a few hundred steps it drops below 3, then settles around 2.1–2.2. Train and dev should fall together for most of the run; a widening gap means the model is memorizing names rather than learning phonotactics." },
        { t: "table", head: ["step", "train loss", "dev loss", "diagnosis"], rows: [
          ["0", "≈ 3.4", "≈ 3.4", "random logits, above uniform"],
          ["200", "≈ 2.6", "≈ 2.6", "learning letter frequencies"],
          ["2,000", "≈ 2.25", "≈ 2.28", "local structure"],
          ["10,000", "≈ 2.12", "≈ 2.16", "diminishing returns"],
          ["20,000", "≈ 2.08", "≈ 2.18", "gap opening — capacity vs data"]
        ], caption: "Illustrative. The exact numbers depend on the split, the seed, and the embedding width." },
        { t: "h2", x: "The split, and what each part is for" },
        { t: "ul", items: [
          "<b>Train</b> — fit the parameters. You may look at this loss as often as you like.",
          "<b>Dev</b> — choose hyperparameters: embedding size, hidden width, learning rate, regularization. Every peek costs a little statistical validity.",
          "<b>Test</b> — touch once. If you tune on test, it stops being an estimate of generalization and becomes a training set you paid for with self-deception."
        ] },
        { t: "widget", id: "softmax", title: "The loss, and its stable form", desc: "Cross-entropy never sees raw probabilities: the fused implementation computes log-sum-exp internally. This is why <code>F.cross_entropy(logits, Y)</code> is preferred to <code>-log(softmax(logits)[Y])</code>.", cfg: {} },
        { t: "note", k: "warn", title: "A loss below ln 27 is not automatically good", h: "The model can lower the training loss by memorizing specific names. That is why the dev split exists. When the train curve keeps falling and the dev curve flattens or rises, the correct response is more data or more regularization — not a longer run. This is the first place in the course where the number you optimize and the number you care about are different." },
        { t: "quiz", q: "Your train loss is 1.9 and your dev loss is 2.4. What is the most likely diagnosis?", opts: [
          "The learning rate is too small",
          "The model is overfitting; it has memorized the training names",
          "The embedding dimension is too small",
          "The loss function is implemented incorrectly"
        ], a: 1, why: "A 0.5-nat gap with a small model and 25k names means the model has enough capacity to memorize the training split. Options: collect more data, reduce capacity, add weight decay or dropout, or stop earlier. Increasing capacity or training longer would widen the gap. A loss implementation bug would usually affect both splits equally." },
        { t: "take", items: [
          "Minibatch SGD: sample indices, forward, zero gradients, backward, step.",
          "Use <code>F.cross_entropy</code> on logits; it is stable and its gradient is exact.",
          "Decay the learning rate when the loss plateaus.",
          "Train/dev/test exist to separate fitting, tuning and honest evaluation."
        ] }
      ]
    },
    {
      id: "activations-and-batchnorm",
      title: "Activations, initialization, and BatchNorm",
      sub: "Why tanh saturates, why ReLU dies, how gain and initialization set the scale, and what BatchNorm actually normalizes.",
      minutes: 28,
      level: "advanced",
      file: "makemore/batchnorm.py",
      blocks: [
        { t: "lead", h: "This is the lesson where makemore stops being a toy. A deep MLP with the wrong scale produces tiny or huge activations, and the loss curve is the only symptom. BatchNorm is the fix that made deep networks trainable — and it is twenty lines." },
        { t: "h2", x: "Saturation and dead units" },
        { t: "p", h: "If the pre-activation of a tanh unit is large, the output is ±1 and the local derivative <code>1 − tanh²</code> is near zero. That unit receives almost no gradient and stops changing. With ReLU the failure is sharper: if the pre-activation is negative for every example in the batch, the gradient is exactly zero forever. The unit is dead, not merely slow." },
        { t: "p", h: "Both problems are about <i>scale</i>. If the weights are too large, activations saturate. If they are too small, the signal shrinks layer by layer. The fix is to control the variance of the pre-activations at initialization, and then to keep it controlled during training." },
        { t: "code", file: "makemore/batchnorm.py", lang: "python", start: 1, lines: [
          ["W1 = torch.randn((6, 100)) * 0.2", "A hand-tuned scale. Too large → saturation; too small → vanishing signal. The 0.2 is a guess that happens to work for this width."],
          ["b1 = torch.randn(100) * 0.01", "Small bias. Large biases push every unit to one side of the non-linearity before training even starts."],
          ["", ""],
          ["# the diagnostic that matters", "Look at the histogram of pre-activations, not just the loss."],
          ["print(hpre.mean(), hpre.std())", "A healthy hidden layer has roughly zero mean and unit standard deviation. If std collapses toward 0.1 or explodes past 3, the initialization or the depth is wrong."]
        ], deep: {
          0: { why: "Multiplying by a constant is the crudest form of variance calibration: it sets the standard deviation of the weights so that a 6-input dot product has a pre-activation of order 1.", del: "With <code>randn</code> unscaled, the pre-activations have std ≈ √6 ≈ 2.4. tanh at 2.4 is saturated; the gradients are tiny and the first layers barely move.", py: "torch.nn.init.kaiming_normal_(W1, nonlinearity='relu')" }
        } },
        { t: "h2", x: "The gain trick" },
        { t: "p", h: "Even with a good initialization, the variance shrinks slightly at every layer because tanh compresses its input. The lecture compensates with a single number: multiply every parameter by 1.15 after initialization. This is not a law; it is a calibration. The deeper lesson is that <i>you can measure</i> the scale of activations and correct it directly." },
        { t: "code", file: "makemore/batchnorm.py", lang: "python", start: 10, lines: [
          ["with torch.no_grad():", "An initialization edit is not part of the graph. Wrapping it prevents autograd from tracking the multiplication."],
          ["    for p in model.parameters():", "Every weight and bias."],
          ["        p *= 1.15", "A 15% gain. It offsets the contraction introduced by tanh and keeps the pre-activation std near 1 through the stack."]
        ], deep: {
          2: { why: "The gain is applied once, before training. It is a property of the initialization, not a learned parameter. BatchNorm later makes this kind of manual tuning unnecessary — which is exactly why the lecture introduces it next.", del: "The network still trains, but the later layers see progressively smaller activations and the effective learning rate differs by depth. The loss curve is slower and noisier, with no obvious error to point at.", py: "for p in model.parameters(): p.data *= 1.15" }
        } },
        { t: "h2", x: "BatchNorm, line by line" },
        { t: "p", h: "BatchNorm normalizes each feature across the batch: subtract the batch mean, divide by the batch standard deviation, then apply a learned scale γ and shift β. The normalization removes the scale problem; γ and β give the network the freedom to undo it if a different scale is better." },
        { t: "code", file: "makemore/batchnorm.py", lang: "python", start: 20, lines: [
          ["class BatchNorm1d:", "A plain class, not an nn.Module. It has parameters, a forward call, and a training flag."],
          ["    def __init__(self, dim, eps=1e-5, momentum=0.1):", "<code>dim</code> is the number of features. <code>eps</code> keeps the denominator positive; <code>momentum</code> controls the running-average update."],
          ["        self.eps = eps", ""],
          ["        self.momentum = momentum", ""],
          ["        self.training = True", "A manual switch. At eval time the batch statistics are replaced by running estimates."],
          ["        self.gamma = torch.ones(dim)", "Initial scale 1: start by normalizing, then let training decide how much to rescale."],
          ["        self.beta = torch.zeros(dim)", "Initial shift 0."],
          ["        self.running_mean = torch.zeros(dim)", "Inference-time mean, updated with an exponential moving average."],
          ["        self.running_var = torch.ones(dim)", "Inference-time variance. Starts at 1, not 0, so the first eval division is sane."],
          ["", ""],
          ["    def __call__(self, x):", "Forward. <code>x</code> is (batch, dim)."],
          ["        if self.training:", "During training, use the current batch."],
          ["            xmean = x.mean(0, keepdim=True)", "Average over the batch axis, one mean per feature. Shape (1, dim)."],
          ["            xvar = x.var(0, unbiased=False, keepdim=True)", "Biased variance (divide by N, not N−1). For a normalization layer the distinction is irrelevant; for the running estimate it matters slightly."],
          ["        else:", "At eval time, use the stored estimates."],
          ["            xmean = self.running_mean", ""],
          ["            xvar = self.running_var", ""],
          ["        xhat = (x - xmean) / torch.sqrt(xvar + self.eps)", "Normalize. The eps is inside the sqrt, which is the standard formulation and keeps the gradient finite when variance is zero."],
          ["        self.out = self.gamma * xhat + self.beta", "Scale and shift. These two are learned; they are the only parameters."],
          ["        if self.training:", "Update the running estimates only while training."],
          ["            with torch.no_grad():", "The update is bookkeeping, not part of the loss."],
          ["                self.running_mean = (1 - self.momentum) * self.running_mean + self.momentum * xmean", "Exponential moving average. Momentum 0.1 means the new batch gets 10% weight."],
          ["                self.running_var = (1 - self.momentum) * self.running_var + self.momentum * xvar", ""],
          ["        return self.out", ""],
          ["", ""],
          ["    def parameters(self):", "The optimizer needs these two."],
          ["        return [self.gamma, self.beta]", "The running statistics are buffers, not parameters — no gradients, no weight decay."]
        ], deep: {
          12: { why: "The mean and variance are computed over the batch for <b>each feature independently</b>. A (32, 100) activation produces 100 means and 100 variances, each over 32 examples. This is why BatchNorm depends on batch size and behaves badly with batch size 1.", del: "If you normalized the whole tensor with one scalar mean, you would erase the differences between features — the opposite of what the layer is for.", py: "xmean = x.mean(dim=0, keepdim=True); xvar = x.var(dim=0, unbiased=False, keepdim=True)" },
          18: { why: "γ and β restore representational power. Without them, every layer's output is forced to mean 0 and variance 1, which can be too restrictive — the network may need a feature to be large or biased.", del: "The model can still train, but it loses the ability to represent scale. In practice this costs accuracy, and it makes the layer harder to compose with residuals.", py: "self.gamma * xhat + self.beta  # nn.BatchNorm1d has these as Parameters" },
          22: { why: "The running statistics are what make train and eval agree. At inference there may be no batch to compute statistics from — a single token, or a batch of one — so the layer must have memorized the distribution it saw during training.", del: "If eval used batch statistics, the model's output would depend on the other examples in the batch. A sentence's prediction would change when batched with a different sentence. That is both wrong and non-reproducible.", py: "running_mean = (1 - momentum) * running_mean + momentum * batch_mean" }
        } },
        { t: "widget", id: "bn", title: "What normalization does", desc: "Raw activations with mean 1.7 and std 2.4, then normalized, then rescaled. Change γ and β to see the original distribution come back.", cfg: {} },
        { t: "note", k: "insight", title: "BatchNorm is a reparameterization, not a regularizer", h: "The layer does not change what the network can represent — γ and β can undo the normalization exactly. It changes the <i>optimization landscape</i>: the gradients with respect to the weights no longer depend on the scale of the previous layer. That is why it lets you use a larger learning rate and a less careful initialization. The regularization effect people observe is a side effect of the batch noise, not the purpose." },
        { t: "h2", x: "Where the layer goes" },
        { t: "p", h: "In the makemore MLP, BatchNorm is applied to the pre-activation, before tanh: <code>h = tanh(bn(x @ W1 + b1))</code>. The bias <code>b1</code> becomes redundant — the normalization subtracts the mean anyway — so the lecture often omits it. This is the same pre-norm placement you will see in minGPT and nanoGPT, with LayerNorm instead of BatchNorm because sequences have a batch dimension that is expensive to reduce over." },
        { t: "table", head: ["choice", "effect", "cost"], rows: [
          ["no norm", "scale drifts with depth; lr must be small", "cheap, fragile"],
          ["BatchNorm", "per-feature batch stats; strong stabilization", "depends on batch size; train/eval mismatch"],
          ["LayerNorm", "per-example stats over features", "no batch dependence; standard in transformers"],
          ["RMSNorm", "like LayerNorm without the mean subtraction", "cheaper; used in LLaMA"],
          ["gain 1.15", "manual scale calibration", "free, but brittle"]
        ] },
        { t: "quiz", q: "Why does BatchNorm use running statistics at eval time instead of the current batch's mean and variance?", opts: [
          "Because the batch may be too small to compute a variance",
          "Because predictions must not depend on which other examples happen to be in the batch",
          "Because running statistics are more accurate",
          "Because gradients are disabled at eval time"
        ], a: 1, why: "Batch statistics make an example's output depend on its batch-mates. That is acceptable during training (and even acts as a noise source), but it is unacceptable at inference: the same input would produce different predictions depending on pack size. Running estimates freeze the distribution the model saw during training. The small-batch issue is real too, but it is a symptom of the same design." },
        { t: "take", items: [
          "Saturated tanh and dead ReLU both produce zero gradient; both are scale problems.",
          "Initialize so pre-activations have roughly unit variance; the 1.15 gain is manual calibration.",
          "BatchNorm normalizes each feature over the batch, then learns a scale γ and shift β.",
          "Running statistics make eval independent of the batch; train and eval must differ."
        ] }
      ]
    },
    {
      id: "backprop-ninja",
      title: "Backprop ninja, and the road to WaveNet",
      sub: "Derive every gradient in the MLP by hand, compare with autograd, then replace the flat window with a hierarchy of merged pairs.",
      minutes: 30,
      level: "advanced",
      file: "makemore/wavenet.py",
      blocks: [
        { t: "lead", h: "Autograd is a convenience, not a requirement. Writing the backward pass by hand once is the fastest way to understand what the engine is doing — and the only way to debug a custom kernel later. Then WaveNet shows what a better architecture looks like when the window is deep." },
        { t: "h2", x: "The backward pass, one line at a time" },
        { t: "p", h: "Start from the loss. The fused cross-entropy has already given you <code>dlogits</code>: for each example, the softmax probabilities with 1 subtracted at the true class, divided by the batch size. Everything after that is the chain rule through the forward pass, in reverse." },
        { t: "code", file: "makemore/backprop_ninja.py", lang: "python", start: 1, lines: [
          ["dlogits = F.softmax(logits, 1)", "The gradient of cross-entropy with respect to logits is p − one_hot(y). Start with p."],
          ["dlogits[range(n), Y] -= 1", "Subtract 1 at the true class. <code>range(n)</code> pairs with <code>Y</code> to index the correct column of every row."],
          ["dlogits /= n", "Because the loss is a mean, not a sum. Forgetting this scales every gradient by the batch size."],
          ["", ""],
          ["dh = dlogits @ W2.T", "Back through the output matmul: the gradient on h is dlogits times the transpose of the weight."],
          ["dW2 = h.T @ dlogits", "The gradient on W2 is the input times the output gradient. Shapes: (100,N) @ (N,27) = (100,27)."],
          ["db2 = dlogits.sum(0)", "The bias broadcasts over the batch, so its gradient sums over the batch."],
          ["", ""],
          ["dhpre = dh * (1 - h**2)", "Back through tanh: multiply by 1 − tanh². <code>h</code> is the output, so this is free."],
          ["db1 = dhpre.sum(0)", "Same broadcast reduction."],
          ["dW1 = embcat.T @ dhpre", "embcat is (N,6); dhpre is (N,100); the product is (6,100)."],
          ["demb = dhpre @ W1.T", "Back into the concatenated embedding: (N,100) @ (100,6) = (N,6)."],
          ["", ""],
          ["dC = torch.zeros_like(C)", "The embedding table receives a gradient per row."],
          ["for k in range(block_size):", "One slice of the 6-vector per character position."],
          ["    dC[X[:, k]] += demb.view(-1, block_size, 2)[:, k, :]", "Scatter-add. <code>index_add_</code> does this without the Python loop. The <code>+=</code> is essential: the same character can appear in several positions and rows."]
        ], deep: {
          4: { why: "The matmul backward is the most reused formula in the course: <code>dA = dOut @ B.T</code> and <code>dB = A.T @ dOut</code>. Every linear layer, every attention projection, every C kernel uses it.", del: "If you use <code>W2</code> instead of <code>W2.T</code>, the shapes usually fail — unless the matrix is square, in which case you get a plausible but wrong gradient. This is why square weight matrices are dangerous to debug.", py: "dh = dlogits @ W2.T; dW2 = h.T @ dlogits" },
          15: { why: "The embedding is shared across positions. The same row of C can be indexed several times in one window, so its gradient must accumulate all of those contributions. <code>index_add_</code> is the vectorized version of this loop.", del: "Using <code>=</code> instead of <code>+=</code> keeps only the last occurrence. Frequent characters get weaker gradients than rare ones, and the embedding learns a distorted geometry.", py: "dC.index_add_(0, X.view(-1), demb.view(-1, 2))" }
        } },
        { t: "p", h: "Compare every line with autograd at the end of the training loop. They should agree to floating-point tolerance. If they do not, the hand-written pass is wrong — the engine is not." },
        { t: "note", k: "warn", title: "The sign of dlogits", h: "It is easy to write <code>one_hot − p</code> instead of <code>p − one_hot</code>. The first is the gradient of the <i>negative</i> loss; using it makes gradient descent climb. If your hand-written backward pass increases the loss while the autograd one decreases it, check this line first." },
        { t: "h2", x: "Why a flat window is wasteful" },
        { t: "p", h: "The MLP concatenates the entire window into one vector and multiplies by a 6×100 matrix. That works for three characters. For eight characters and a 24-dimensional embedding, the first layer is 192×128 — and every position gets a separate weight, so the model cannot share what it learns about adjacent pairs. WaveNet's insight is to merge the window hierarchically: combine neighbors in pairs, then pairs of pairs, reusing the same small linear layer at each scale." },
        { t: "code", file: "makemore/wavenet.py", lang: "python", start: 1, lines: [
          ["class FlattenConsecutive:", "The architectural primitive. It merges <code>n</code> adjacent time steps into one, concatenating their features."],
          ["    def __init__(self, n): self.n = n", "How many positions to merge. 2 gives a binary tree over the context."],
          ["    def __call__(self, x):", "x is (B, T, C)."],
          ["        B, T, C = x.shape", "Batch, time, channels."],
          ["        x = x.view(B, T // self.n, C * self.n)", "Merge n positions into the feature axis. This is the same concatenation as before, but applied locally."],
          ["        if x.shape[1] == 1:", "At the top of the tree there is one position left."],
          ["            x = x.squeeze(1)", "Drop the time axis so the final linear layer sees (B, C)."],
          ["        return x", ""],
          ["", ""],
          ["model = Sequential([", "A list of layers with a forward method, like micrograd's MLP."],
          ["    Embedding(27, 24),", "24-dimensional character embeddings."],
          ["    FlattenConsecutive(2), Linear(24*2, 128, bias=False), BatchNorm1d(128), Tanh(),", "Merge 8 chars into 4 pairs; each pair is 48 features → 128 hidden."],
          ["    FlattenConsecutive(2), Linear(128*2, 128, bias=False), BatchNorm1d(128), Tanh(),", "Merge pairs into 2 groups of four; 256 → 128."],
          ["    FlattenConsecutive(2), Linear(128*2, 128, bias=False), BatchNorm1d(128), Tanh(),", "Merge into one group of eight; 256 → 128."],
          ["    Linear(128, 27),", "Logits. No non-linearity, as always."],
          ["])", ""],
          ["", ""],
          ["# the same init trick", "Before training."],
          ["with torch.no_grad():", ""],
          ["    for p in model.parameters(): p *= 1.15", "Compensate for the variance lost in the tanh stack."]
        ], deep: {
          4: { why: "The view is the merge. For a context of 8 and 24 features, (B,8,24) → (B,4,48) → (B,2,96) → (B,1,192). Each step halves the time axis and doubles the feature axis, so the total information is preserved.", del: "Without the merge, every layer would see the whole flat window and the parameter count would grow with the window. The hierarchy is what makes a large context affordable.", py: "x.view(B, T//n, C*n)  # the same reshape as FlattenConsecutive" }
        } },
        { t: "h2", x: "What the hierarchy buys" },
        { t: "p", h: "At the first level, the model learns a function of two adjacent characters. At the second, it composes two such functions; at the third, four. This is a convolutional tree, and it shares weights across positions — the same <code>Linear</code> is applied at every merge, so the model learns <i>how</i> to combine neighbors rather than memorizing every combination. The receptive field grows exponentially with depth while the parameter count grows linearly." },
        { t: "table", head: ["architecture", "context", "first layer", "params", "val NLL"], rows: [
          ["bigram", "1", "27×27", "729", "≈ 2.50"],
          ["MLP", "3", "6×100", "≈ 3.5k", "≈ 2.17"],
          ["MLP + BN", "3", "6×100", "≈ 3.5k", "≈ 2.10"],
          ["WaveNet", "8", "48×128, then 256×128", "≈ 23k", "≈ 2.05"],
          ["WaveNet + more", "16+", "hierarchical", "≈ 50k+", "≈ 1.95"]
        ], caption: "Indicative numbers from the lecture series. The lesson is the direction, not the third decimal." },
        { t: "note", k: "insight", title: "This is the road to the transformer", h: "WaveNet merges a fixed neighborhood hierarchically. Attention generalizes the idea: instead of a fixed tree, every position learns <i>which</i> other positions to read, with weights computed from the content. That is the next module. If you understand why the hierarchy beats the flat window, you already understand why attention beats both." },
        { t: "h2", x: "Exercises" },
        { t: "ol", items: [
          "<b>Verify the hand backward pass.</b> Compare <code>dW1</code>, <code>dW2</code>, <code>dC</code> against <code>autograd</code> for a batch of 32. Max absolute difference should be below 1e-6.",
          "<b>Break the embedding scatter.</b> Change <code>+=</code> to <code>=</code> in the <code>dC</code> loop and train for 1,000 steps. Explain the difference in the loss curve.",
          "<b>Remove BatchNorm.</b> Train the same WaveNet without it and with the 1.15 gain. Compare the first 1,000 steps. Which layer's gradients vanish first?",
          "<b>Change the merge order.</b> Merge four characters at a time instead of two. Does the parameter count go up or down? Does the loss improve?",
          "<b>Add a skip connection.</b> Concatenate the input of a block with its output before the next linear layer. This is the residual idea, one module early."
        ] },
        { t: "quiz", q: "Why does WaveNet merge characters in pairs instead of concatenating the whole context at once?", opts: [
          "Because PyTorch cannot concatenate more than two tensors",
          "To share weights across positions and grow the receptive field without growing the parameter count proportionally",
          "Because pairwise merges are mathematically more expressive than a flat window",
          "To make the embedding smaller"
        ], a: 1, why: "A flat window gives every position its own weights, so the first layer's parameter count is O(context × embedding × hidden). The hierarchy applies the same small linear map at every merge, so it learns a position-independent rule for combining neighbors and composes it. The receptive field grows exponentially with depth; the parameters grow linearly. Expressiveness is not inherently greater — the flat window can represent more functions — but the hierarchical model generalizes far better on this much data." },
        { t: "take", items: [
          "The backward pass is the forward pass in reverse, with one local derivative per operation.",
          "Matmul backward: dA = dOut @ Bᵀ, dB = Aᵀ @ dOut.",
          "Embedding gradients must scatter-add, because a row can be used many times.",
          "WaveNet merges neighbors hierarchically to share weights and grow the receptive field.",
          "Attention is the next step: learned, content-based merging instead of a fixed tree."
        ] }
      ]
    }
  ]
});
