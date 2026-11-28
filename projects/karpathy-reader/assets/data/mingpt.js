/* Module 3 — minGPT. A readable GPT in one file. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "mingpt",
  n: 3,
  title: "minGPT",
  repo: "karpathy/minGPT",
  repoUrl: "https://github.com/karpathy/minGPT",
  blurb: "The transformer, assembled from linear layers you already understand: embeddings, causal attention, residual blocks, and a sampling loop.",
  lessons: [
    {
      id: "config",
      title: "Tokens, context, and the GPT config",
      sub: "What the model sees: integers, a maximum context, and four numbers that determine its entire shape.",
      minutes: 18,
      level: "core",
      file: "mingpt/model.py",
      blocks: [
        { t: "lead", h: "A language model does not see text. It sees a sequence of integers, each in [0, vocab_size). Everything else — meaning, syntax, arithmetic — has to be learned from how those integers co-occur. The config fixes the playing field before a single weight is initialized." },
        { t: "h2", x: "The four numbers" },
        { t: "table", head: ["name", "GPT-2 124M", "what it controls", "failure mode if wrong"], rows: [
          ["<code>vocab_size</code>", "50,257", "rows in the embedding table; width of the logits", "token id out of range; padding rows never trained"],
          ["<code>block_size</code>", "1,024", "maximum context; rows in the position table", "cannot forward a longer sequence; position embeddings missing"],
          ["<code>n_layer</code>", "12", "depth: number of residual blocks", "capacity and compute scale linearly"],
          ["<code>n_head</code>", "12", "parallel attention heads", "<code>n_embd % n_head</code> must be 0"],
          ["<code>n_embd</code>", "768", "width: channels through the whole model", "head size <code>n_embd/n_head</code> must be an integer"]
        ] },
        { t: "p", h: "The constraint <code>n_embd % n_head == 0</code> is asserted at construction. It is not a mathematical law; it is a design choice that every head has the same width. GPT-2 uses 768/12 = 64 channels per head." },
        { t: "widget", id: "params", title: "Where the parameters go", desc: "Move the config and watch the budget. The default is GPT-2: 12 layers, 12 heads, 768 channels, 1,024 context, 50,257 vocabulary. Set lm_head to untied to see what minGPT actually allocates.", cfg: { n_layer: 12, n_head: 12, n_embd: 768, block_size: 1024, vocab: 50257 } },
        { t: "h2", x: "Presets instead of magic numbers" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 86, lines: [
          ["@staticmethod", "The config is built by a static method on GPT, so a model and its config cannot drift apart."],
          ["def get_default_config():", "Returns a CfgNode — a dict with attribute access."],
          ["    C = CN()", "Fresh config; every field is explicit."],
          ["    C.model_type = 'gpt'", "Either a preset name or explicit (n_layer, n_head, n_embd). Never both."],
          ["    C.n_layer = None", "Left as None; the preset fills them, or the caller does."],
          ["    C.n_head = None", ""],
          ["    C.n_embd = None", ""],
          ["    C.vocab_size = None", "Must be supplied externally: the model cannot infer your tokenizer."],
          ["    C.block_size = None", "Must be supplied externally: 1,024 for GPT-2 checkpoints."],
          ["    C.embd_pdrop = 0.1", "Dropout on the embedding sum."],
          ["    C.resid_pdrop = 0.1", "Dropout at the end of each residual branch."],
          ["    C.attn_pdrop = 0.1", "Dropout on the attention matrix after softmax."],
          ["    return C", ""]
        ], deep: {
          7: { why: "The model has no way to know your vocabulary. A GPT trained on a 50,257-token BPE vocabulary and one trained on 256 bytes have different embedding shapes; the checkpoint must carry the number.", del: "If you default to 50,257 but your dataset uses 65 tokens, you allocate 38 million embedding parameters for rows that never receive a gradient, and the logits have 50k columns of pure noise. The model still runs.", py: "GPTConfig(vocab_size=50304, block_size=1024, n_layer=12, n_head=12, n_embd=768)" }
        } },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 113, lines: [
          ["type_given = config.model_type is not None", "Two ways to specify the architecture."],
          ["params_given = all([config.n_layer is not None, config.n_head is not None, config.n_embd is not None])", "Explicit triple."],
          ["assert type_given ^ params_given", "Exactly one. XOR, not OR: supplying both is ambiguous and is rejected."],
          ["if type_given:", "Translate a preset name into the triple."],
          ["    config.merge_from_dict({", "A dict of dicts."],
          ["        'gpt2':        dict(n_layer=12, n_head=12, n_embd=768),   # 124M", ""],
          ["        'gpt2-medium': dict(n_layer=24, n_head=16, n_embd=1024),  # 350M", ""],
          ["        'gpt2-large':  dict(n_layer=36, n_head=20, n_embd=1280),  # 774M", ""],
          ["        'gpt2-xl':     dict(n_layer=48, n_head=25, n_embd=1600),  # 1558M", ""],
          ["        'gpt-nano':    dict(n_layer=3,  n_head=3,  n_embd=48),", "The tiny models used in tests and tutorials."],
          ["    }[config.model_type])", "A KeyError here is the correct behavior for an unknown preset."]
        ] },
        { t: "h2", x: "What a token is" },
        { t: "p", h: "A token is an integer that stands for a chunk of bytes. In GPT-2's vocabulary, 50,257 integers cover common words, word fragments, punctuation and raw bytes. The word <code> tokenization</code> might be one token; a rare Unicode character might be four. Module 5 builds this vocabulary from scratch. For now, the only thing that matters is that the model's input is a <code>(B, T)</code> integer tensor, and every value must be a valid row of the embedding table." },
        { t: "note", k: "warn", title: "Block size is a hard wall, not a suggestion", h: "There are exactly <code>block_size</code> rows in the position embedding table. Forwarding a sequence of length <code>block_size + 1</code> is an index error, which is why <code>generate()</code> crops the context and why nanoGPT's <code>crop_block_size()</code> exists. You can train on shorter sequences than the maximum; you cannot train on longer ones without changing the table." },
        { t: "quiz", q: "A config has <code>n_embd = 768</code> and <code>n_head = 10</code>. What happens?", opts: [
          "It runs with head size 76.8, rounded to 76",
          "The assert <code>n_embd % n_head == 0</code> fails at construction",
          "PyTorch silently pads to 770",
          "It runs, but attention is slower"
        ], a: 1, why: "Each head is a slice of the channel dimension. Slicing 768 channels into 10 equal parts is impossible, and the code explicitly refuses rather than silently dropping 8 channels. Choose a head count that divides <code>n_embd</code> — 12, 16, 24 — or change the width. This is one of the few places where an assert protects you from a very confusing shape bug." },
        { t: "take", items: [
          "Inputs are integers; the embedding table maps them to vectors.",
          "<code>block_size</code> is the maximum context, enforced by the position table.",
          "Four numbers define the architecture: depth, width, heads, context.",
          "minGPT accepts a preset name or an explicit triple, never both."
        ] }
      ]
    },
    {
      id: "embeddings",
      title: "Token and position embeddings",
      sub: "Two lookup tables, one addition, and a dropout. Why positions are learned, how they broadcast, and the weight-tying question minGPT deliberately avoids.",
      minutes: 20,
      level: "core",
      file: "mingpt/model.py",
      blocks: [
        { t: "lead", h: "Attention is permutation-invariant. Without positional information, 'the cat sat' and 'sat cat the' would be the same input. GPT-2 solves this with a second embedding table, one row per position, added to the token embedding." },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 160, lines: [
          ["self.transformer = nn.ModuleDict(dict(", "A named container. The names become the checkpoint keys: <code>transformer.wte.weight</code>, and so on."],
          ["    wte = nn.Embedding(config.vocab_size, config.n_embd),", "Word/token embedding: 50,257 × 768. One learned vector per token."],
          ["    wpe = nn.Embedding(config.block_size, config.n_embd),", "Position embedding: 1,024 × 768. One learned vector per <i>slot</i>, not per token."],
          ["    drop = nn.Dropout(config.embd_pdrop),", "Dropout on the sum. Regularization, and a way to prevent the model from over-relying on a single dimension."],
          ["    h = nn.ModuleList([Block(config) for _ in range(config.n_layer)]),", "The stack. A list, not a dict: order matters and there are no names to preserve."],
          ["    ln_f = nn.LayerNorm(config.n_embd),", "Final normalization before the output head."],
          ["))", ""],
          ["self.lm_head = nn.Linear(config.n_embd, config.vocab_size, bias=False)", "Projection back to vocabulary space. No bias: a per-token bias would be redundant with the embedding and is conventionally omitted."]
        ], deep: {
          2: { why: "<code>wte</code> is indexed by token id, <code>wpe</code> by position. Two separate tables because the two kinds of information are different: which token, and where it is.", del: "Without <code>wpe</code>, the model is a bag of tokens. It can learn grammar that depends on adjacency only through attention's order-sensitive masking — but it has no way to distinguish position 1 from position 2 in the input itself.", py: "tok_emb = wte(idx)  # (B,T,C); pos_emb = wpe(torch.arange(T))  # (T,C)" },
          7: { why: "The output projection is not tied to <code>wte</code> in minGPT. GPT-2's original weights are tied, but minGPT allocates a separate matrix and copies the values at load time.", del: "If you assume tying and share the tensor, minGPT's checkpoint keys will not match and <code>load_state_dict</code> will report unexpected/missing keys. nanoGPT does tie them, explicitly, in one line.", py: "# minGPT: separate; nanoGPT: self.transformer.wte.weight = self.lm_head.weight" }
        } },
        { t: "h2", x: "The addition, and the broadcast" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 253, lines: [
          ["device = idx.device", "Everything must live on the same device; the config does not know about CUDA."],
          ["b, t = idx.size()", "Batch and time. The model is shape-polymorphic in both, up to <code>block_size</code>."],
          ["assert t <= self.block_size, f\"Cannot forward sequence of length {t}, block size is only {self.block_size}\"", "A clear error instead of an index-out-of-range deep inside the embedding."],
          ["pos = torch.arange(0, t, dtype=torch.long, device=device).unsqueeze(0)", "Shape (1, t). The leading 1 is a batch axis that will broadcast across B."],
          ["", ""],
          ["tok_emb = self.transformer.wte(idx)", "Shape (b, t, C). One vector per token occurrence."],
          ["pos_emb = self.transformer.wpe(pos)", "Shape (1, t, C). The same position vectors for every example in the batch."],
          ["x = self.transformer.drop(tok_emb + pos_emb)", "Broadcast add: (b,t,C) + (1,t,C) → (b,t,C). Then dropout."],
          ["", ""],
          ["for block in self.transformer.h:", "Twelve blocks, applied in sequence. Each preserves shape."],
          ["    x = block(x)", ""],
          ["x = self.transformer.ln_f(x)", "Normalize before the head. The residual stream can drift in scale; this fixes it once at the end."],
          ["logits = self.lm_head(x)", "Shape (b, t, vocab). One score per token, per position."]
        ], deep: {
          3: { why: "<code>unsqueeze(0)</code> is the entire reason the same position table works for any batch size. Without it, <code>pos_emb</code> would be (t, C) and the addition would align t against b, which is wrong or an error.", del: "A (t, C) tensor added to (b, t, C) aligns from the right: (t,C) broadcasts across the last two axes only if t == b or one of them is 1. For b ≠ t it errors; for b == t it silently adds positions to the batch axis. The unsqueeze removes the ambiguity.", py: "pos = torch.arange(t, device=idx.device)  # nanoGPT relies on right-alignment: (t,C) broadcasts" },
          7: { why: "Adding the embeddings, rather than concatenating them, keeps the width at C. The model must learn to disentangle token identity from position; the sum gives it a shared subspace to do that in.", del: "Concatenation would double the width and change every downstream shape. It is a valid design (some models do it), but not this one.", py: "x = drop(wte(idx) + wpe(pos))" }
        } },
        { t: "h2", x: "Position embeddings: learned vs fixed" },
        { t: "p", h: "GPT-2 uses a learned table. The original transformer used fixed sinusoidal encodings, which extrapolate to unseen lengths by construction but are less flexible. A learned table cannot extrapolate at all beyond <code>block_size</code> — row 1,025 does not exist. Modern long-context models use rotary embeddings (RoPE) or ALiBi, which are relative and can extend further; nanoGPT and minGPT deliberately keep the simple learned table because it is one line and it works." },
        { t: "table", head: ["scheme", "how", "extrapolation", "used by"], rows: [
          ["learned absolute", "table of (block_size, C)", "none beyond block_size", "GPT-2, minGPT, nanoGPT"],
          ["sinusoidal", "fixed sin/cos of position", "theoretically unbounded", "original Transformer"],
          ["RoPE", "rotate q/k by position", "relative, extendable with scaling", "LLaMA, Qwen, most modern LLMs"],
          ["ALiBi", "distance bias on attention", "relative, strong extrapolation", "BLOOM, some long-context models"]
        ] },
        { t: "h2", x: "Weight tying, and what minGPT actually does" },
        { t: "p", h: "The input embedding maps a token id to a vector; the output head maps a vector back to a score for every token. Both are (vocab, C) matrices. Tying them — using the same tensor for both — halves that parameter count and often improves small models, because the geometry that makes two tokens' inputs similar also makes their outputs similar. GPT-2's released weights are tied. <b>minGPT does not tie them</b>: it allocates a separate <code>lm_head</code> and copies the values from the HuggingFace checkpoint at load time. nanoGPT changes this with a single assignment." },
        { t: "code", file: "nanoGPT/model.py", lang: "python", start: 96, lines: [
          ["self.lm_head = nn.Linear(config.n_embd, config.vocab_size, bias=False)", "A separate Parameter by construction."],
          ["# with weight tying ... some warnings get generated", "The comment is about torch.compile and functional_call; it is a known wart, not a reason to avoid tying."],
          ["self.transformer.wte.weight = self.lm_head.weight", "The assignment does not copy: both names now point at the same Parameter. <code>state_dict</code> will contain both keys with identical storage."]
        ], deep: {
          2: { why: "Assigning a Parameter to another module's attribute is how PyTorch expresses tied weights. Both modules see the same storage; one gradient accumulates from both uses.", del: "You get two independent matrices. The model still trains, but it has 38.6M extra parameters, the checkpoint is larger, and the input/output geometries are free to disagree.", py: "self.lm_head.weight = self.transformer.wte.weight" }
        } },
        { t: "note", k: "insight", title: "The residual stream", h: "After the embedding sum, <code>x</code> is a (B, T, C) tensor that every block reads from and writes to. It is not replaced; each block adds its output back. This 'residual stream' is the best mental model for the rest of the module: attention and MLP are readers/writers attached to a shared memory, not a sequence of transformations that overwrite it." },
        { t: "quiz", q: "Why does <code>pos</code> have shape (1, t) instead of (t,)?", opts: [
          "Because <code>nn.Embedding</code> requires 2D input",
          "So the position embeddings broadcast across the batch dimension",
          "To make the addition faster",
          "Because block_size is 1,024"
        ], a: 1, why: "<code>wpe(pos)</code> returns (1, t, C). Adding it to <code>tok_emb</code> of shape (b, t, C) broadcasts the same position vectors across all b examples. If <code>pos</code> were (t,), the embedding would return (t, C), and the right-aligned broadcast would compare t with b — wrong for most batches and silently wrong when b == t. The leading axis is doing real work." },
        { t: "take", items: [
          "Token embeddings say which token; position embeddings say where.",
          "They are added, not concatenated, and the sum is dropped out.",
          "Position vectors broadcast across the batch via a leading size-1 axis.",
          "minGPT keeps a separate <code>lm_head</code>; nanoGPT ties it to <code>wte</code> with one assignment."
        ] }
      ]
    },
    {
      id: "causal-self-attention",
      title: "Causal self-attention, line by line",
      sub: "The only operation that mixes information across time. qkv, heads, the mask, the scale, and the re-assembly.",
      minutes: 30,
      level: "core",
      file: "mingpt/model.py",
      blocks: [
        { t: "lead", h: "Everything before attention is position-wise: each token is transformed independently. Attention is where token 5 gets to read tokens 1–5 and decide what matters. It is also the only place where the causal constraint — no looking right — has to be enforced." },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 20, lines: [
          ["class CausalSelfAttention(nn.Module):", "The whole layer. It is not a call to <code>nn.MultiheadAttention</code>; the explicit version is the point."],
          ["    def __init__(self, config):", ""],
          ["        super().__init__()", "Required before assigning submodules."],
          ["        assert config.n_embd % config.n_head == 0", "Every head gets an equal slice of the channels."],
          ["        self.c_attn = nn.Linear(config.n_embd, 3 * config.n_embd)", "One fused projection for q, k and v. One matmul instead of three."],
          ["        self.c_proj = nn.Linear(config.n_embd, config.n_embd)", "The output projection, after heads are concatenated."],
          ["        self.attn_dropout = nn.Dropout(config.attn_pdrop)", "Dropout on the attention weights."],
          ["        self.resid_dropout = nn.Dropout(config.resid_pdrop)", "Dropout on the block's output before the residual add."],
          ["        self.register_buffer(\"bias\", torch.tril(torch.ones(config.block_size, config.block_size)).view(1, 1, config.block_size, config.block_size))", "The causal mask. A buffer, not a parameter: it is saved with the model but never trained."],
          ["        self.n_head = config.n_head", ""],
          ["        self.n_embd = config.n_embd", ""]
        ], deep: {
          4: { why: "Three (C,C) matmuls can be fused into one (C,3C) matmul, then split. It is the same arithmetic with better hardware utilization, and it matches GPT-2's checkpoint layout exactly (one <code>c_attn</code> weight).", del: "Three separate Linear layers work and are easier to read. They produce three separate weight matrices, so a GPT-2 checkpoint would need to be sliced and loaded into three places.", py: "q, k, v = self.c_attn(x).split(self.n_embd, dim=2)" },
          8: { why: "The mask is <code>(1,1,T,T)</code> so it broadcasts over batch and heads. <code>tril</code> is lower-triangular: row i may attend to columns 0…i. Registering it as a buffer moves it with <code>.to(device)</code> without adding it to the optimizer.", del: "Without the mask, position 0 could attend to the future. Training loss would look fantastic — the model can see the answer — and generation would be nonsense. This is the single most important line in the file.", py: "self.register_buffer('bias', torch.tril(torch.ones(block_size, block_size)).view(1,1,block_size,block_size))" }
        } },
        { t: "h2", x: "The forward pass" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 38, lines: [
          ["def forward(self, x):", "x is (B, T, C)."],
          ["    B, T, C = x.size()", "Batch, time, channels. C is the model width, not the head width."],
          ["", ""],
          ["    q, k, v = self.c_attn(x).split(self.n_embd, dim=2)", "One (B,T,3C) projection, split into three (B,T,C) tensors along the last axis."],
          ["    k = k.view(B, T, self.n_head, C // self.n_head).transpose(1, 2)", "(B, T, nh, hs) → (B, nh, T, hs). Heads become a batch-like axis."],
          ["    q = q.view(B, T, self.n_head, C // self.n_head).transpose(1, 2)", "The same for queries."],
          ["    v = v.view(B, T, self.n_head, C // self.n_head).transpose(1, 2)", "And values. All three now have a head axis."],
          ["", ""],
          ["    att = (q @ k.transpose(-2, -1)) * (1.0 / math.sqrt(k.size(-1)))", "(B,nh,T,hs) @ (B,nh,hs,T) → (B,nh,T,T). Divide by √hs to keep the softmax from saturating."],
          ["    att = att.masked_fill(self.bias[:,:,:T,:T] == 0, float('-inf'))", "Anything strictly above the diagonal becomes −∞. The slice handles T shorter than block_size."],
          ["    att = F.softmax(att, dim=-1)", "Normalize each query's row. exp(−∞) = 0, so masked positions get exactly zero weight."],
          ["    att = self.attn_dropout(att)", "Dropout after softmax: entire attention edges are removed, not values."],
          ["    y = att @ v", "(B,nh,T,T) @ (B,nh,T,hs) → (B,nh,T,hs). Each query gets a weighted average of the values it may see."],
          ["    y = y.transpose(1, 2).contiguous().view(B, T, C)", "Heads back to the channel axis. <code>contiguous</code> is required before the reshape because transpose only changed strides."],
          ["    y = self.resid_dropout(self.c_proj(y))", "Mix across heads, then drop out."],
          ["    return y", ""]
        ], deep: {
          8: { why: "Dot products of hs-dimensional vectors have variance proportional to hs. Dividing by √hs keeps the logits at unit scale, so the softmax stays soft. Without it, large hs pushes the softmax into saturation and the gradient through it vanishes.", del: "Training still starts, but attention becomes nearly one-hot early and the layer learns much more slowly. The failure scales with head size, so it is invisible in tiny demos and fatal at 64+ channels.", py: "att = (q @ k.transpose(-2,-1)) * (1.0 / math.sqrt(k.size(-1)))" },
          9: { why: "The comparison is to 0, and <code>masked_fill</code> writes −∞ where the mask is zero. Softmax then gives those positions <code>e^{-∞} = 0</code>. The mask is applied <b>before</b> softmax, not after: zeroing probabilities after normalization would leave the row summing to less than 1.", del: "If you mask after softmax, the rows no longer sum to 1 and the output magnitude shrinks for early positions. If you forget to mask entirely, the model learns to copy the target.", py: "att = att.masked_fill(bias[:,:,:T,:T] == 0, float('-inf'))" }
        } },
        { t: "h2", x: "What the heads are doing" },
        { t: "widget", id: "attention", title: "Causal attention", desc: "Six tokens, real dot products, real masked softmax. Click a row to change the query; toggle the mask to watch the future leak in.", cfg: {} },
        { t: "p", h: "The attention matrix is (B, nh, T, T): for every head and every query position, a distribution over the positions it may read. In a trained model, different heads specialize — some attend to the previous token, some to matching brackets, some to the start of the sequence. The layer does not assign these roles; they emerge because they reduce the loss." },
        { t: "note", k: "insight", title: "Attention is a soft dictionary lookup", h: "Query = what am I looking for. Key = what do I contain. Value = what do I pass on if selected. The dot product scores query–key compatibility; softmax turns the scores into a weighted average of values. Everything else in the layer — heads, projections, dropout — is engineering around that one idea." },
        { t: "h2", x: "Cost, and why flash attention exists" },
        { t: "p", h: "The attention matrix has T² entries per head. For T = 1,024 and 12 heads, that is 12.6 million numbers per layer per batch item, and the softmax reads and writes all of them. Flash attention computes the same result without ever materializing the full matrix, by tiling the query and key blocks and fusing the softmax into the matmul. nanoGPT uses it through <code>F.scaled_dot_product_attention</code>; minGPT predates it." },
        { t: "quiz", q: "Why divide the attention logits by √head_size?", opts: [
          "To make the mask work",
          "To keep the softmax from saturating as the head dimension grows",
          "Because the values are not normalized",
          "To reduce the parameter count"
        ], a: 1, why: "A dot product of hs independent terms has variance ≈ hs. At hs = 64 the logits have standard deviation 8; softmax over differences of that size is nearly one-hot, and its Jacobian is nearly zero. Scaling by 1/√hs restores unit variance. The mask is unaffected; the parameter count is unaffected; only the temperature of the softmax changes." },
        { t: "take", items: [
          "One fused qkv projection, split into three; heads are a reshape, not a copy.",
          "Scores are q·kᵀ/√hs, masked above the diagonal, softmaxed, then applied to v.",
          "Mask before softmax, or the rows stop summing to 1.",
          "The output is transposed back and projected; <code>contiguous()</code> is required before the view.",
          "Attention is the only operation that mixes across time."
        ] }
      ]
    },
    {
      id: "block",
      title: "The MLP block and the residual Block",
      sub: "GELU, the 4× expansion, pre-norm residuals, and LayerNorm. The two-line forward pass that is repeated twelve times.",
      minutes: 24,
      level: "core",
      file: "mingpt/model.py",
      blocks: [
        { t: "lead", h: "A transformer block is two sublayers: attention, then a small MLP. Each is wrapped in a residual connection and preceded by normalization. That is the whole architecture; the rest of the course is engineering." },
        { t: "h2", x: "GELU: a smooth ReLU" },
        { t: "p", h: "GELU multiplies its input by the probability that a standard normal is below it. Unlike ReLU, it is smooth and can produce small negative outputs, which empirically trains slightly better in transformers. GPT-2 uses the tanh approximation, which is what minGPT's <code>NewGELU</code> implements." },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 12, lines: [
          ["class NewGELU(nn.Module):", "The BERT/GPT-2 variant, not the exact erf formulation."],
          ["    def forward(self, x):", "Elementwise."],
          ["        return 0.5 * x * (1.0 + torch.tanh(math.sqrt(2.0 / math.pi) * (x + 0.044715 * torch.pow(x, 3.0))))", "The cubic term approximates the Gaussian CDF. At x = 0 the output is 0; for large positive x it approaches x; for large negative x it approaches 0 from below."]
        ], deep: {
          2: { why: "GELU's derivative is non-zero for slightly negative inputs, unlike ReLU. That keeps units near zero from dying completely, which is one reason transformers prefer it.", del: "ReLU works in transformers, but the dead-unit problem is real at depth, and GPT-2's checkpoints were trained with GELU. Swapping the activation at load time is a quiet accuracy bug.", py: "nn.GELU(approximate='tanh')" }
        } },
        { t: "h2", x: "The MLP: expand, activate, contract" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 102, lines: [
          ["self.mlp = nn.ModuleDict(dict(", "A dict so the submodules are named and checkpoint keys are stable."],
          ["    c_fc    = nn.Linear(config.n_embd, 4 * config.n_embd),", "Expand 768 → 3,072. Four times is a convention inherited from the original transformer."],
          ["    c_proj  = nn.Linear(4 * config.n_embd, config.n_embd),", "Contract back to 768."],
          ["    act     = NewGELU(),", "Non-linearity between them."],
          ["    dropout = nn.Dropout(config.resid_pdrop),", "Dropout at the end of the branch."],
          ["))", ""],
          ["m = self.mlp", "A local alias so the lambda is readable."],
          ["self.mlpf = lambda x: m.dropout(m.c_proj(m.act(m.c_fc(x))))", "The forward pass as a one-liner. A lambda, not a method — this is a minGPT quirk."]
        ], deep: {
          1: { why: "The 4× expansion gives the MLP enough capacity to represent nonlinear functions of each position independently. Attention mixes positions; the MLP transforms each position. Both are needed.", del: "A 1× MLP would have the same parameter count as attention and much less capacity. The model would still train, but it would need more layers or more width to reach the same loss.", py: "self.c_fc = nn.Linear(n_embd, 4*n_embd); self.c_proj = nn.Linear(4*n_embd, n_embd)" }
        } },
        { t: "h2", x: "The block itself" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 92, lines: [
          ["class Block(nn.Module):", "\"an unassuming Transformer block\" — the docstring is accurate."],
          ["    def __init__(self, config):", ""],
          ["        super().__init__()", ""],
          ["        self.ln_1 = nn.LayerNorm(config.n_embd)", "Normalize before attention."],
          ["        self.attn = CausalSelfAttention(config)", ""],
          ["        self.ln_2 = nn.LayerNorm(config.n_embd)", "Normalize before the MLP."],
          ["        self.mlp = nn.ModuleDict(...)", "As above."],
          ["", ""],
          ["    def forward(self, x):", "Two residual additions."],
          ["        x = x + self.attn(self.ln_1(x))", "Pre-norm: normalize the input to attention, add the result to the <b>unnormalized</b> stream."],
          ["        x = x + self.mlpf(self.ln_2(x))", "The same pattern for the MLP."],
          ["        return x", ""]
        ], deep: {
          9: { why: "Pre-norm keeps the residual stream's scale free. The branch sees a normalized input, but the stream itself is just a running sum — which is exactly what makes gradients flow straight back through the additions.", del: "Post-norm (<code>ln(x + attn(x))</code>) was the original transformer design. It normalizes the stream at every block, which makes deep stacks harder to train and requires a warmup. GPT-2 and every modern LLM use pre-norm for this reason.", py: "x = x + attn(ln1(x)); x = x + mlp(ln2(x))" }
        } },
        { t: "h2", x: "Why residuals are not optional" },
        { t: "p", h: "The backward pass through <code>x = x + f(x)</code> contains an identity term: <code>dL/dx = dL/d(x+f) · (1 + f′(x))</code>. That 1 is a gradient highway from the loss directly to the embedding, bypassing every block. Without it, a 48-layer stack multiplies 48 Jacobians together, and the product either vanishes or explodes. With it, the gradient has a path of length 1, and depth becomes trainable." },
        { t: "note", k: "math-note", title: "The initialization that goes with residuals", h: "GPT-2 scales the <code>c_proj</code> weights — the last projection in each residual branch — by <code>0.02/√(2·n_layer)</code>. Each block contributes two residual branches, so the factor 2·n_layer estimates the total number of additions. Without the scaling, the stream's variance grows with depth and the final LayerNorm has to absorb a very unequal scale." },
        { t: "table", head: ["component", "shape", "params (C=768)", "share of block"], rows: [
          ["<code>ln_1</code>", "2 × 768", "1,536", "0.02%"],
          ["<code>c_attn</code>", "768 × 2304 (+2304)", "1,771,776", "25%"],
          ["<code>c_proj</code> (attn)", "768 × 768 (+768)", "590,592", "8.3%"],
          ["<code>ln_2</code>", "2 × 768", "1,536", "0.02%"],
          ["<code>c_fc</code>", "768 × 3072 (+3072)", "2,362,368", "33%"],
          ["<code>c_proj</code> (mlp)", "3072 × 768 (+768)", "2,360,064", "33%"],
          ["<b>total</b>", "", "<b>≈ 7.09M</b>", ""]
        ], caption: "Twelve blocks ≈ 85M parameters. The embeddings add 39.4M; the total is GPT-2's 124M." },
        { t: "quiz", q: "In pre-norm, what exactly does the residual addition add?", opts: [
          "The normalized input and the normalized output",
          "The unnormalized stream and the branch's output",
          "Two normalized branches",
          "The embedding and the logits"
        ], a: 1, why: "The stream <code>x</code> is never normalized in place. Each branch reads <code>ln(x)</code> and writes its output back into <code>x</code> via addition. The final <code>ln_f</code> normalizes once before the head. This is what keeps the residual path an identity — and the identity is what makes 48-layer gradients behave." },
        { t: "take", items: [
          "GELU is a smooth ReLU; GPT-2 uses the tanh approximation.",
          "The MLP expands 4×, applies GELU, and contracts.",
          "A block is two pre-norm residual branches: attention, then MLP.",
          "The residual stream stays unnormalized; only the branch inputs are normalized.",
          "Scaled init on residual projections keeps the stream's variance stable with depth."
        ] }
      ]
    },
    {
      id: "gpt-class",
      title: "The GPT class: head, init, and forward",
      sub: "Assembling the module tree, the initialization that makes depth work, and the cross-entropy that ties logits to targets.",
      minutes: 26,
      level: "core",
      file: "mingpt/model.py",
      blocks: [
        { t: "lead", h: "The GPT class is a container. It owns the embedding tables, the block stack, the final norm, and the head. Its two interesting methods are <code>_init_weights</code> and <code>forward</code>; everything else is bookkeeping or checkpoint compatibility." },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 158, lines: [
          ["self.transformer = nn.ModuleDict(dict(", "The trunk. Named submodules become checkpoint keys."],
          ["    wte = nn.Embedding(config.vocab_size, config.n_embd),", ""],
          ["    wpe = nn.Embedding(config.block_size, config.n_embd),", ""],
          ["    drop = nn.Dropout(config.embd_pdrop),", ""],
          ["    h = nn.ModuleList([Block(config) for _ in range(config.n_layer)]),", "Twelve blocks. ModuleList, because they have no names — index is the identity."],
          ["    ln_f = nn.LayerNorm(config.n_embd),", ""],
          ["))", ""],
          ["self.lm_head = nn.Linear(config.n_embd, config.vocab_size, bias=False)", "Separate from <code>wte</code> in minGPT."],
          ["", ""],
          ["self.apply(self._init_weights)", "Recursively initialize every module. <code>apply</code> calls the function on each child."],
          ["for pn, p in self.named_parameters():", "A second pass, because the residual scaling depends on the full depth."],
          ["    if pn.endswith('c_proj.weight'):", "Both the attention output projection and the MLP output projection."],
          ["        torch.nn.init.normal_(p, mean=0.0, std=0.02/math.sqrt(2 * config.n_layer))", "The GPT-2 residual scaling."],
          ["", ""],
          ["n_params = sum(p.numel() for p in self.transformer.parameters())", "Counts the trunk only."],
          ["print(\"number of parameters: %.2fM\" % (n_params/1e6,))", "≈ 124M for GPT-2. The separate <code>lm_head</code> adds 38.6M that this print does not include."]
        ], deep: {
          9: { why: "<code>apply</code> is a depth-first traversal of the module tree. It initializes every Linear, Embedding and LayerNorm without the GPT class knowing their names.", del: "PyTorch's default initialization is reasonable, but it is not GPT-2's. Loading a checkpoint overwrites it anyway; training from scratch would start from a different distribution.", py: "model.apply(model._init_weights)" },
          13: { why: "Every residual branch ends in a <code>c_proj</code>. Scaling those weights by 1/√(2·n_layer) compensates for the variance each addition contributes, so the residual stream does not grow with depth.", del: "At 12 layers the model still trains. At 48, the stream's scale drifts enough that the final norm sees a very different distribution, and training is less stable — the exact problem the GPT-2 paper fixed with this line.", py: "std = 0.02 / math.sqrt(2 * n_layer)" }
        } },
        { t: "h2", x: "The base initialization" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 178, lines: [
          ["def _init_weights(self, module):", "Called once per module by <code>apply</code>."],
          ["    if isinstance(module, nn.Linear):", "Every linear layer."],
          ["        torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)", "Small normal weights. The 0.02 is a GPT-2 constant, not a universal law."],
          ["        if module.bias is not None:", "The output head has no bias."],
          ["            torch.nn.init.zeros_(module.bias)", "Biases start at zero."],
          ["    elif isinstance(module, nn.Embedding):", "Both wte and wpe."],
          ["        torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)", "Same scale. Embeddings are not special at init."],
          ["    elif isinstance(module, nn.LayerNorm):", "LayerNorm has two parameters."],
          ["        torch.nn.init.zeros_(module.bias)", "Shift 0."],
          ["        torch.nn.init.ones_(module.weight)", "Gain 1 — start by doing nothing."]
        ], deep: {
          2: { why: "A standard deviation of 0.02 for a 768-wide layer produces pre-activations of order √768 × 0.02 ≈ 0.55, comfortably inside GELU's responsive range. It is a carefully chosen scale, not an arbitrary small number.", del: "With std 1.0, the first matmul produces activations with std ≈ 28. GELU saturates, attention logits explode, and the first few steps are wasted recovering. With std 1e-3, the signal vanishes.", py: "nn.init.normal_(m.weight, mean=0.0, std=0.02)" }
        } },
        { t: "h2", x: "Forward: the whole model in ten lines" },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 247, lines: [
          ["def forward(self, idx, targets=None):", "Targets are optional: generation passes None."],
          ["    device = idx.device", ""],
          ["    b, t = idx.size()", ""],
          ["    assert t <= self.block_size, ...", "A readable error before the position lookup."],
          ["    pos = torch.arange(0, t, dtype=torch.long, device=device).unsqueeze(0)", "(1, t)."],
          ["", ""],
          ["    tok_emb = self.transformer.wte(idx)", "(b, t, C)."],
          ["    pos_emb = self.transformer.wpe(pos)", "(1, t, C)."],
          ["    x = self.transformer.drop(tok_emb + pos_emb)", "(b, t, C)."],
          ["    for block in self.transformer.h:", "Twelve times."],
          ["        x = block(x)", ""],
          ["    x = self.transformer.ln_f(x)", "Normalize the final stream."],
          ["    logits = self.lm_head(x)", "(b, t, vocab)."],
          ["", ""],
          ["    loss = None", "Generation does not need a loss."],
          ["    if targets is not None:", ""],
          ["        loss = F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1), ignore_index=-1)", "Flatten batch and time into one axis of examples; the vocabulary stays the class axis."],
          ["    return logits, loss", ""]
        ], deep: {
          16: { why: "The view turns (b,t,V) logits and (b,t) targets into (b·t,V) and (b·t,). Cross-entropy always expects a 2D score matrix. <code>ignore_index=-1</code> lets padded targets contribute nothing.", del: "Without the flatten, cross-entropy treats the time axis as part of the batch and the shapes do not line up. Without <code>ignore_index</code>, padded positions with target −1 would index the last vocabulary row and add a constant, wrong loss.", py: "F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1), ignore_index=-1)" }
        } },
        { t: "note", k: "warn", title: "The parameter count is not the model's size", h: "minGPT prints the transformer's parameter count — about 124M for GPT-2 — and explicitly excludes <code>lm_head</code>. Because minGPT does not tie the head, the actual model has roughly 163M parameters. The 124M figure is the conventional count for GPT-2, which ties the weights. This is not a bug in the print; it is a bookkeeping convention that you should know before comparing models." },
        { t: "h2", x: "Loading GPT-2 weights, and the Conv1D transpose" },
        { t: "p", h: "OpenAI's GPT-2 checkpoints store the four big projections as <code>Conv1D</code> modules, whose weight layout is the transpose of <code>nn.Linear</code>. minGPT's <code>from_pretrained</code> copies each tensor and transposes exactly those four: <code>attn.c_attn.weight</code>, <code>attn.c_proj.weight</code>, <code>mlp.c_fc.weight</code>, <code>mlp.c_proj.weight</code>. Everything else copies directly. If the shapes do not match, the assert fires before any silent corruption." },
        { t: "widget", id: "params", title: "Budget check", desc: "Set the config to GPT-2 and compare tied vs untied. The difference is exactly the 38.6M-parameter head.", cfg: { n_layer: 12, n_head: 12, n_embd: 768, block_size: 1024, vocab: 50257 } },
        { t: "quiz", q: "Why does minGPT count only <code>self.transformer.parameters()</code> when printing the model size?", opts: [
          "Because lm_head has no parameters",
          "Because it follows the GPT-2 convention, where the tied head is not counted twice",
          "Because the head is frozen during training",
          "Because the head is not part of the graph"
        ], a: 1, why: "GPT-2's 124M count includes the 38.6M embedding matrix once, because the input and output matrices are tied. minGPT allocates a separate head but keeps the conventional count, so the printed number matches published GPT-2 sizes. The actual tensor count is higher. This is exactly the kind of bookkeeping difference that makes two '124M' models have different memory footprints." },
        { t: "take", items: [
          "The trunk is a ModuleDict: wte, wpe, drop, h, ln_f.",
          "Initialize Linear/Embedding with normal(0, 0.02), LayerNorm to identity.",
          "Rescale every c_proj by 1/√(2·n_layer) for depth stability.",
          "Forward is embeddings → blocks → ln_f → head, with a flattened cross-entropy.",
          "minGPT's printed parameter count excludes the untied head."
        ] }
      ]
    },
    {
      id: "generate",
      title: "generate(): autoregressive sampling",
      sub: "Crop the context, take the last logits, divide by temperature, cut to top-k, sample, append. The loop that turns a next-token model into text.",
      minutes: 22,
      level: "core",
      file: "mingpt/model.py",
      blocks: [
        { t: "lead", h: "The model is trained to predict one token given a prefix. Generation is that prediction in a loop: append the sample, feed the longer sequence back, repeat. Everything else — temperature, top-k — is a choice about which distribution to sample from." },
        { t: "code", file: "mingpt/model.py", lang: "python", start: 275, lines: [
          ["@torch.no_grad()", "No backward pass will be called. Disabling autograd saves memory and time."],
          ["def generate(self, idx, max_new_tokens, temperature=1.0, do_sample=False, top_k=None):", "idx is (b, t) of token ids; the return value is (b, t + max_new_tokens)."],
          ["    for _ in range(max_new_tokens):", "One token per iteration."],
          ["        idx_cond = idx if idx.size(1) <= self.block_size else idx[:, -self.block_size:]", "Crop from the left. The position table has no row beyond block_size."],
          ["        logits, _ = self(idx_cond)", "Forward the whole prefix. The loss is ignored."],
          ["        logits = logits[:, -1, :] / temperature", "Keep only the last position's scores: those are the next-token distribution. Divide before softmax."],
          ["        if top_k is not None:", "Optional truncation."],
          ["            v, _ = torch.topk(logits, top_k)", "The k largest logits, sorted."],
          ["            logits[logits < v[:, [-1]]] = -float('Inf')", "Anything below the k-th value becomes −∞, so its probability becomes exactly 0."],
          ["        probs = F.softmax(logits, dim=-1)", "Normalize the surviving tokens."],
          ["        if do_sample:", "Stochastic or greedy."],
          ["            idx_next = torch.multinomial(probs, num_samples=1)", "Draw one token per batch row."],
          ["        else:", "Greedy decoding."],
          ["            _, idx_next = torch.topk(probs, k=1, dim=-1)", "The argmax. Deterministic, and prone to loops."],
          ["        idx = torch.cat((idx, idx_next), dim=1)", "Append along the time axis. The sequence grows by one."],
          ["    return idx", ""]
        ], deep: {
          3: { why: "The context is a window, not a memory. Once the sequence exceeds block_size, the oldest tokens are dropped. The model has no state outside idx.", del: "Without the crop, the position embedding lookup raises an index error as soon as t > block_size. Some implementations silently wrap the indices, which is worse.", py: "idx_cond = idx[:, -self.block_size:]" },
          5: { why: "Temperature divides the logits <b>before</b> softmax. T < 1 sharpens (differences matter more); T > 1 flattens. It never changes the ranking of tokens, only the gaps between them.", del: "Dividing probabilities after softmax is not the same operation: it does not renormalize the same way and is not the distribution the model was trained to produce.", py: "logits = logits[:, -1, :] / temperature" },
          8: { why: "The comparison uses the k-th largest value, not a fixed threshold. That adapts to the scale of the logits and keeps exactly k candidates.", del: "If you zero the probabilities instead of the logits, the softmax renormalizes over the original support and the cut does not hold. Set logits to −∞, then softmax.", py: "v, _ = torch.topk(logits, top_k); logits[logits < v[:, [-1]]] = -float('Inf')" }
        } },
        { t: "h2", x: "Temperature and top-k are different knobs" },
        { t: "widget", id: "sampling", title: "Sampling, two ways", desc: "Temperature reshapes the distribution; top-k changes its support. Drop k to 1 and temperature stops mattering.", cfg: {} },
        { t: "p", h: "Temperature is a continuous reparameterization: every token keeps positive probability, and only the ratios change. Top-k is a hard cut: tokens outside the top k get exactly zero, no matter how plausible they were. In practice they are combined — a low temperature to sharpen, top-k to prevent the long tail from ever being sampled. The model was trained with the full softmax; both operations are inference-time approximations of a distribution the model never saw." },
        { t: "table", head: ["setting", "effect", "typical use"], rows: [
          ["T = 1.0, no top-k", "the model's actual distribution", "evaluation, perplexity"],
          ["T = 0.7–0.9, k = 200", "sharper, tail removed", "creative writing"],
          ["T = 0.2, k = 1", "almost deterministic", "code, structured output"],
          ["T = 1.3+", "flatter, more surprising, more errors", "brainstorming, poetry"],
          ["greedy (argmax)", "no randomness; loops likely", "baselines, tests"]
        ] },
        { t: "h2", x: "The quadratic cost, and the cache that fixes it" },
        { t: "p", h: "Every iteration forwards the entire prefix again. Attention costs O(T²) per token, so generating N tokens from a length-T prompt costs O((T+N)³) in the naive loop. A KV cache stores the keys and values of past tokens, so each new token only computes its own q, k, v and attends to the cached history. That turns generation into O(T² + N·T) instead of recomputing everything. minGPT and nanoGPT do not implement a cache — the code stays short — but every production inference stack does." },
        { t: "note", k: "warn", title: "Sampling is not evaluation", h: "A generated sample is one draw from a distribution. It can look fluent while the model has a terrible loss, and it can look broken while the loss is excellent. Use validation loss (or a task metric) to judge the model; use sampling to inspect it. Confusing the two is the most common way to fool yourself in this course." },
        { t: "quiz", q: "You set <code>top_k = 1</code>. What does temperature do?", opts: [
          "It still changes which token is chosen",
          "Nothing — softmax over a single surviving logit always gives probability 1",
          "It changes the loss",
          "It disables the mask"
        ], a: 1, why: "Top-k keeps one logit and sets the rest to −∞. Softmax over a single finite value is 1.0 regardless of how it is scaled, so temperature has no effect on the choice. This is a useful debugging check: if your top-k=1 output changes with temperature, the implementation is truncating after softmax or using a threshold, not a top-k." },
        { t: "take", items: [
          "Generation is a loop: crop, forward, take the last logits, sample, append.",
          "Temperature divides logits before softmax; it reshapes but never truncates.",
          "Top-k sets logits below the k-th largest to −∞, then renormalizes.",
          "Greedy decoding is top-k=1; it is deterministic and prone to repetition.",
          "The naive loop recomputes the whole prefix; a KV cache is the standard fix."
        ] }
      ]
    }
  ]
});
