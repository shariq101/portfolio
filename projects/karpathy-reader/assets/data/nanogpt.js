/* Module 4 — nanoGPT. The same GPT, engineered to actually train. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "nanogpt",
  n: 4,
  title: "nanoGPT",
  repo: "karpathy/nanoGPT",
  repoUrl: "https://github.com/karpathy/nanoGPT",
  blurb: "Two files and a config. Memory-mapped tokens, flash attention, fused AdamW, bf16 autocast, gradient accumulation, a cosine schedule, and checkpoints.",
  lessons: [
    {
      id: "data-pipeline",
      title: "The data pipeline: tokens on disk",
      sub: "prepare.py, BPE ids, uint16 shards, and np.memmap. Why the dataset is two flat files and why the loader recreates the map every batch.",
      minutes: 20,
      level: "core",
      file: "nanoGPT/data/prepare.py",
      blocks: [
        { t: "lead", h: "nanoGPT's dataset is not a folder of text files. It is two binary arrays of 16-bit integers, plus a small pickle that tells the model what those integers mean. Training reads random windows out of those arrays with almost no overhead." },
        { t: "h2", x: "Text to ids, once" },
        { t: "p", h: "Tokenization is expensive relative to a training step, so it is done once and cached. <code>prepare.py</code> reads the corpus, encodes it with GPT-2's BPE, concatenates every document into one long stream, splits 90/10, and writes the integers to disk as <code>uint16</code>." },
        { t: "code", file: "nanoGPT/data/prepare.py", lang: "python", start: 1, lines: [
          ["import os, pickle, numpy as np, tiktoken", "Four dependencies: paths, the metadata pickle, the binary format, and the tokenizer."],
          ["", ""],
          ["enc = tiktoken.get_encoding('gpt2')", "The vocabulary has 50,257 entries. Every id fits in 16 bits, which is why uint16 is enough."],
          ["", ""],
          ["with open('input.txt', 'r', encoding='utf-8') as f:", "One large text file. The corpus is already a single stream."],
          ["    data = f.read()", "The whole corpus in memory. Fine at this scale."],
          ["ids = enc.encode_ordinary(data)", "Encode. <code>encode_ordinary</code> treats special tokens as ordinary text, which matters for a raw corpus that might contain them."],
          ["", ""],
          ["n = len(ids)", "The number of tokens, not characters. Typically 3–4× fewer."],
          ["train_ids = ids[:int(n * 0.9)]", "A prefix split, not a random one. Adjacent tokens stay adjacent; documents are not shuffled."],
          ["val_ids = ids[int(n * 0.9):]", "The tail. If the corpus is ordered (e.g. by source), this is a distribution shift — worth knowing."],
          ["", ""],
          ["np.array(train_ids, dtype=np.uint16).tofile('train.bin')", "Raw binary, no header. 2 bytes per token."],
          ["np.array(val_ids, dtype=np.uint16).tofile('val.bin')", ""],
          ["", ""],
          ["meta = {'vocab_size': enc.n_vocab, 'stoi': ..., 'itos': ...}", "Enough information for <code>sample.py</code> to decode without tiktoken."],
          ["with open('meta.pkl', 'wb') as f: pickle.dump(meta, f)", ""]
        ], deep: {
          2: { why: "50,257 < 65,536, so uint16 is the smallest standard integer type that holds every id. The dataset is half the size of an int32 file, which matters when it is hundreds of gigabytes.", del: "Using int64 would quadruple the disk footprint and the memory traffic. At 10B tokens, that is 80 GB instead of 20 GB, for no benefit.", py: "np.array(ids, dtype=np.uint16)" },
          11: { why: "The prefix split keeps the token stream contiguous. A random split would break the sequence at every boundary, so the model would see fragments with no long-range continuity.", del: "If you shuffled tokens before splitting, the training and validation sets would contain pieces of the same documents, and the val loss would be optimistic. For a single-stream corpus, the prefix split is the honest one.", py: "train_ids = ids[:n_train]; val_ids = ids[n_train:]" }
        } },
        { t: "h2", x: "Reading it back without loading it" },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 123, lines: [
          ["def get_batch(split):", "Called once per micro-step. It must be cheap."],
          ["    if split == 'train':", ""],
          ["        data = np.memmap(os.path.join(data_dir, 'train.bin'), dtype=np.uint16, mode='r')", "A memory map: the file looks like an array, but pages are read on demand. The OS page cache does the caching."],
          ["    else:", ""],
          ["        data = np.memmap(os.path.join(data_dir, 'val.bin'), dtype=np.uint16, mode='r')", ""],
          ["    ix = torch.randint(len(data) - block_size, (batch_size,))", "Random start positions. Each is a window of <code>block_size</code> tokens."],
          ["    x = torch.stack([torch.from_numpy((data[i:i+block_size]).astype(np.int64)) for i in ix])", "Inputs. <code>astype</code> converts uint16 to int64, which is what <code>nn.Embedding</code> expects."],
          ["    y = torch.stack([torch.from_numpy((data[i+1:i+1+block_size]).astype(np.int64)) for i in ix])", "Targets: the same window shifted by one. The loader does not store labels; it derives them."],
          ["    if device_type == 'cuda':", ""],
          ["        x, y = x.pin_memory().to(device, non_blocking=True), y.pin_memory().to(device, non_blocking=True)", "Pinned memory enables asynchronous host-to-device copies, overlapping the transfer with the previous step's compute."],
          ["    else:", ""],
          ["        x, y = x.to(device), y.to(device)", ""],
          ["    return x, y", ""]
        ], deep: {
          2: { why: "Recreating the memmap every call avoids a known memory leak: a long-lived memmap can keep pages referenced after they are no longer needed. The reopen is cheap; the page cache survives.", del: "A single global memmap is the obvious optimization and the source of slowly growing RSS in long runs. The comment in the file links to the exact StackOverflow discussion.", py: "data = np.memmap(path, dtype=np.uint16, mode='r')" },
          6: { why: "<code>i+1 : i+1+block_size</code> is the shift-by-one trick at the data-loader level. The label for token i is token i+1. No separate target file exists.", del: "If x and y were identical, the model would learn the identity function and the loss would go to zero. The shift is the entire training signal.", py: "x = data[i:i+T]; y = data[i+1:i+1+T]" }
        } },
        { t: "note", k: "warn", title: "A prefix split is not always a random split", h: "For one concatenated corpus, the prefix split is standard and usually fine. But if the file is ordered by source — Wikipedia first, code last — the validation set is a different distribution. Check the first and last few documents before trusting the val loss. This is a data problem, not a model problem, and no amount of training fixes it." },
        { t: "h2", x: "Why this design" },
        { t: "table", head: ["decision", "alternative", "why nanoGPT chooses this"], rows: [
          ["one flat token stream", "per-document batches", "maximizes context reuse; no padding"],
          ["uint16", "int32 / int64", "half/quarter the disk and memory traffic"],
          ["memmap", "load all into RAM", "works when the corpus is larger than RAM"],
          ["recreate per batch", "global handle", "avoids a real memmap leak"],
          ["prefix split", "random split", "keeps sequences contiguous"],
          ["shift by one at load", "store labels", "no duplicate data"]
        ] },
        { t: "quiz", q: "Why does <code>get_batch</code> convert <code>uint16</code> arrays to <code>int64</code>?", opts: [
          "Because uint16 cannot hold token ids above 255",
          "Because <code>nn.Embedding</code> requires a 64-bit integer index",
          "To save memory",
          "Because numpy does not support uint16"
        ], a: 1, why: "PyTorch's embedding and cross-entropy index types are int64 (<code>torch.long</code>). The uint16 form is only for compact storage on disk and in the memmap; the moment the window becomes a tensor that indexes a table, it must be int64. The conversion allocates a new array per batch — small, but real." },
        { t: "take", items: [
          "Tokenize once; store ids as uint16 shards plus a meta pickle.",
          "memmap gives array-like random access without loading the corpus.",
          "Inputs and targets are the same stream, offset by one.",
          "Pinned memory overlaps the host-to-device copy with compute."
        ] }
      ]
    },
    {
      id: "model-differences",
      title: "nanoGPT's model: what changed from minGPT",
      sub: "Flash attention, fused cross-entropy, bias=False, weight tying, and the inference-time shortcut. Same architecture, different engineering.",
      minutes: 22,
      level: "core",
      file: "nanoGPT/model.py",
      blocks: [
        { t: "lead", h: "The transformer is the same. nanoGPT changes the parts that decide whether a training run finishes: how attention is executed, how the loss is computed, and which parameters exist at all." },
        { t: "h2", x: "Flash attention, with a fallback" },
        { t: "code", file: "nanoGPT/model.py", lang: "python", start: 40, lines: [
          ["self.flash = hasattr(torch.nn.functional, 'scaled_dot_product_attention')", "PyTorch 2.0+ ships a fused, memory-efficient attention kernel. The check is a capability probe, not a version string."],
          ["if not self.flash:", "Older PyTorch: fall back to the explicit implementation."],
          ["    print(\"WARNING: using slow attention. Flash Attention requires PyTorch >= 2.0\")", "Loud, because the slowdown is large."],
          ["    self.register_buffer(\"bias\", torch.tril(torch.ones(config.block_size, config.block_size)).view(1, 1, config.block_size, config.block_size))", "The mask is only needed in the fallback; flash attention takes <code>is_causal=True</code> instead."],
          ["", ""],
          ["if self.flash:", "The fast path."],
          ["    y = torch.nn.functional.scaled_dot_product_attention(q, k, v, attn_mask=None, dropout_p=self.dropout if self.training else 0, is_causal=True)", "One call. The kernel tiles the computation and never materializes the T×T matrix."],
          ["else:", "The explicit path, identical to minGPT."],
          ["    att = (q @ k.transpose(-2, -1)) * (1.0 / math.sqrt(k.size(-1)))", ""],
          ["    att = att.masked_fill(self.bias[:,:,:T,:T] == 0, float('-inf'))", ""],
          ["    att = F.softmax(att, dim=-1)", ""],
          ["    y = att @ v", ""]
        ], deep: {
          6: { why: "Flash attention computes softmax(qkᵀ)v in tiles, keeping the intermediate scores in SRAM instead of global memory. The result is numerically identical (up to fp rounding) but uses O(T) memory instead of O(T²).", del: "The fallback is correct, just slower and memory-hungry. At T=1024 the matrix is 1M entries per head; at T=8192 it is 67M, and the fallback becomes impractical.", py: "F.scaled_dot_product_attention(q, k, v, is_causal=True)" }
        } },
        { t: "h2", x: "Bias-free by default, and why" },
        { t: "p", h: "nanoGPT sets <code>bias=False</code> in the training config. Linear layers and LayerNorms lose their bias terms. The model is slightly smaller and slightly faster, and the paper's ablations found it no worse. GPT-2's released weights have biases, so <code>from_pretrained</code> forces <code>bias=True</code> when loading them. This is a config that must match the checkpoint, not a universal improvement." },
        { t: "code", file: "nanoGPT/model.py", lang: "python", start: 15, lines: [
          ["class LayerNorm(nn.Module):", "A custom LayerNorm because PyTorch's does not support <code>bias=False</code>."],
          ["    def __init__(self, ndim, bias):", ""],
          ["        super().__init__()", ""],
          ["        self.weight = nn.Parameter(torch.ones(ndim))", "The gain is always present."],
          ["        self.bias = nn.Parameter(torch.zeros(ndim)) if bias else None", "The shift is optional."],
          ["    def forward(self, input):", ""],
          ["        return F.layer_norm(input, self.weight.shape, self.weight, self.bias, 1e-5)", "The functional form takes the bias as an argument and accepts None."]
        ], deep: {
          4: { why: "Making the bias <code>None</code> instead of zeros removes it from the parameter count and from the optimizer's work. At 124M parameters the saving is small; at 70B it is measurable.", del: "If the config says <code>bias=False</code> but the checkpoint has biases, loading fails with unexpected keys. This is why <code>from_pretrained</code> overrides the flag.", py: "F.layer_norm(x, (C,), weight, bias, 1e-5)" }
        } },
        { t: "h2", x: "Weight tying, for real" },
        { t: "code", file: "nanoGPT/model.py", lang: "python", start: 94, lines: [
          ["self.transformer = nn.ModuleDict(dict(", "Same trunk as minGPT."],
          ["    wte = nn.Embedding(config.vocab_size, config.n_embd),", ""],
          ["    wpe = nn.Embedding(config.block_size, config.n_embd),", ""],
          ["    drop = nn.Dropout(config.dropout),", ""],
          ["    h = nn.ModuleList([Block(config) for _ in range(config.n_layer)]),", ""],
          ["    ln_f = LayerNorm(config.n_embd, bias=config.bias),", ""],
          ["))", ""],
          ["self.lm_head = nn.Linear(config.n_embd, config.vocab_size, bias=False)", ""],
          ["self.transformer.wte.weight = self.lm_head.weight", "The tie. One storage, two module names. The gradient from the input lookup and the output projection accumulate into the same tensor."]
        ], deep: {
          8: { why: "Tying halves the embedding parameter count and forces the input and output geometries to agree. For a 50k vocabulary and 768 channels, that is 38.6M parameters saved.", del: "Two independent matrices. The model can still learn, but it has more parameters and the checkpoint no longer matches GPT-2's convention. <code>get_num_params</code> would also need to change.", py: "self.lm_head.weight = self.transformer.wte.weight" }
        } },
        { t: "h2", x: "The forward pass, with an inference shortcut" },
        { t: "code", file: "nanoGPT/model.py", lang: "python", start: 197, lines: [
          ["if targets is not None:", "Training: compute logits for every position."],
          ["    logits = self.lm_head(x)", "(b, t, V)."],
          ["    loss = F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1), ignore_index=-1)", "The same flattening as minGPT."],
          ["else:", "Inference: only the last position is needed."],
          ["    logits = self.lm_head(x[:, [-1], :])", "The list index <code>[-1]</code> keeps the time dimension: (b, 1, V) instead of (b, V)."],
          ["    loss = None", ""]
        ], deep: {
          4: { why: "Generation only samples from the final position. Projecting all T positions to 50k logits and discarding all but one wastes a (T × 50k) matmul per token.", del: "The output is identical, just slower. This is a pure inference optimization, and it is why the returned logits have shape (b,1,V) during generation.", py: "logits = self.lm_head(x[:, [-1], :])" }
        } },
        { t: "table", head: ["change", "minGPT", "nanoGPT", "why it matters"], rows: [
          ["attention", "explicit qkᵀ + mask", "flash attention with fallback", "O(T) memory instead of O(T²)"],
          ["LayerNorm", "nn.LayerNorm", "custom, bias optional", "smaller, configurable"],
          ["bias", "always on", "config, default off", "fewer params, faster"],
          ["head", "separate", "tied to wte", "38.6M fewer params"],
          ["inference head", "all positions", "last position only", "much faster sampling"],
          ["loss", "F.cross_entropy", "same call", "but logits are flattened the same way"],
          ["GELU", "NewGELU (tanh)", "nn.GELU()", "PyTorch's exact/nonexact choice"]
        ] },
        { t: "note", k: "insight", title: "The architecture did not change", h: "Every difference in this lesson is about cost, not expressiveness (weight tying is the one exception, and it is a regularization choice). This is the pattern for the rest of the course: minGPT is the readable specification; nanoGPT is the same specification with the expensive parts replaced. When you read a production model, assume the same division." },
        { t: "quiz", q: "Why does <code>from_pretrained</code> force <code>bias=True</code> when loading GPT-2 weights?", opts: [
          "Because GPT-2's biases are large and important",
          "Because the released checkpoint contains bias tensors, and the parameter shapes must match",
          "Because PyTorch cannot load a model without biases",
          "Because flash attention requires biases"
        ], a: 1, why: "The config controls which Parameters exist. If <code>bias=False</code>, there is no <code>ln_1.bias</code> tensor to load into; <code>load_state_dict</code> reports unexpected keys or fails. GPT-2's checkpoint was trained with biases, so the loader overrides the flag to match. This is a checkpoint compatibility constraint, not a claim that biases help." },
        { t: "take", items: [
          "Flash attention is a fused kernel; the fallback is the same math, slower.",
          "bias=False is a config choice that must match the checkpoint.",
          "nanoGPT ties <code>lm_head</code> to <code>wte</code>, saving 38.6M parameters.",
          "During generation, only the last position is projected to logits."
        ] }
      ]
    },
    {
      id: "train-loop",
      title: "train.py: the loop that actually trains",
      sub: "Autocast, GradScaler, gradient accumulation, DDP, clipping, and the order in which they must happen.",
      minutes: 30,
      level: "advanced",
      file: "nanoGPT/train.py",
      blocks: [
        { t: "lead", h: "This is the longest file in the course, and almost all of it is the difference between 'the model works' and 'the model trains on 8 GPUs for three days without diverging'. The mathematical step is still five lines; the rest is precision, memory and synchronization." },
        { t: "h2", x: "Precision, in one context manager" },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 100, lines: [
          ["dtype = 'bfloat16' if torch.cuda.is_available() and torch.cuda.is_bf16_supported() else 'float16'", "bf16 has the same exponent range as fp32, so it rarely needs loss scaling. fp16 has more mantissa but a narrow range, so it does."],
          ["ptdtype = {'float32': torch.float32, 'bfloat16': torch.bfloat16, 'float16': torch.float16}[dtype]", "Config string to torch dtype."],
          ["ctx = nullcontext() if device_type == 'cpu' else torch.amp.autocast(device_type=device_type, dtype=ptdtype)", "On CPU, autocast is a no-op; on GPU it selectively runs ops in the chosen precision."],
          ["", ""],
          ["scaler = torch.cuda.amp.GradScaler(enabled=(dtype == 'float16'))", "A no-op unless fp16. For bf16 it is disabled, because bf16 needs no scaling."],
          ["", ""],
          ["with ctx:", "Every forward pass runs inside autocast."],
          ["    logits, loss = model(X, Y)", "The matmuls run in bf16; the loss and the optimizer state stay fp32."],
          ["    loss = loss / gradient_accumulation_steps", "Scale down so that accumulating N micro-batches produces the mean, not N times the sum."],
          ["scaler.scale(loss).backward()", "For fp16, multiply the loss by a dynamic factor before backward so small gradients do not underflow. For bf16, this is a pass-through."]
        ], deep: {
          0: { why: "bf16 trades mantissa bits for exponent range. That is the right trade for deep learning, where the dynamic range of activations matters more than the last few digits of precision.", del: "Forcing fp16 on hardware that prefers bf16 works, but you inherit loss scaling, overflow checks, and occasional NaN steps. Forcing fp32 triples memory and halves throughput.", py: "with torch.amp.autocast('cuda', dtype=torch.bfloat16): ..." },
          9: { why: "Gradient accumulation simulates a larger batch by summing gradients over several micro-batches before stepping. Dividing the loss is what makes the result a mean over the effective batch, not a sum.", del: "Without the division, the gradient grows with <code>gradient_accumulation_steps</code>. The optimizer step becomes too large and training diverges — and the bug only appears when you change the accumulation setting.", py: "loss = loss / gradient_accumulation_steps" }
        } },
        { t: "h2", x: "The inner step, in order" },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 263, lines: [
          ["for micro_step in range(gradient_accumulation_steps):", "Several forward/backward passes per optimizer step."],
          ["    if ddp:", "In distributed training, gradients are all-reduced after every backward by default."],
          ["        model.require_backward_grad_sync = (micro_step == gradient_accumulation_steps - 1)", "Only synchronize on the last micro-step. The official way is <code>model.no_sync()</code>; this flag is the same thing with less nesting."],
          ["    with ctx:", "Autocast."],
          ["        logits, loss = model(X, Y)", ""],
          ["        loss = loss / gradient_accumulation_steps", ""],
          ["    X, Y = get_batch('train')", "Prefetch the next batch while the GPU is busy. The loader is cheap, but the transfer is not free."],
          ["    scaler.scale(loss).backward()", "Accumulate into <code>.grad</code>. Note: no zeroing inside the loop."],
          ["", ""],
          ["if grad_clip != 0.0:", "Clipping is applied once, after all micro-steps."],
          ["    scaler.unscale_(optimizer)", "Undo the loss scaling before clipping; otherwise the norm is scaled too."],
          ["    torch.nn.utils.clip_grad_norm_(model.parameters(), grad_clip)", "Rescale the global norm to at most 1.0. This prevents a single bad batch from destroying the run."],
          ["scaler.step(optimizer)", "Step, but skip if any gradient is inf/NaN (fp16 only)."],
          ["scaler.update()", "Adjust the scale factor for the next iteration."],
          ["optimizer.zero_grad(set_to_none=True)", "Free the gradient buffers. <code>set_to_none</code> is faster than filling them with zeros."]
        ], deep: {
          2: { why: "DDP's all-reduce is a network operation. Doing it after every micro-step would synchronize <code>accumulation_steps</code> times more often than necessary, and the extra communication can dominate.", del: "Correctness is unaffected — the gradients are the same — but throughput drops sharply on multi-GPU runs. On a single GPU the flag does nothing.", py: "with model.no_sync(): ...  # the official alternative" },
          11: { why: "Clipping after unscaling ensures the norm is in the same units as the real gradients. With bf16 the scaler is a no-op, but the order still matters if you ever switch to fp16.", del: "Clipping scaled gradients would compute a norm that is <code>scale</code> times too large, so almost nothing would be clipped — or everything would be, depending on the scale. The run becomes silently unstable.", py: "torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)" }
        } },
        { t: "note", k: "warn", title: "The order is not stylistic", h: "Zero after step, not before backward. Unscale before clip. Clip before step. Synchronize only on the last micro-step. Each of these is a correctness or performance requirement, and each has a subtle failure mode when reversed. If you change one, change it deliberately and re-read this list." },
        { t: "h2", x: "What DDP actually does" },
        { t: "p", h: "Each process has a full copy of the model and a different slice of the data. The forward and backward passes are local. At the end of backward, DDP all-reduces the gradients across processes so every replica has the same average gradient, then each optimizer steps identically. The models stay in sync because they started identical and saw identical gradients. The data loader must be sharded; nanoGPT relies on the random sampling and the seed offset to avoid exact overlap." },
        { t: "table", head: ["mechanism", "what it buys", "what it costs"], rows: [
          ["autocast bf16", "~2× throughput, half activation memory", "slightly different numerics"],
          ["grad accumulation", "larger effective batch on small GPUs", "more steps per optimizer update"],
          ["DDP", "linear scaling across GPUs", "all-reduce communication"],
          ["grad clip", "stability against outliers", "one extra pass over the gradients"],
          ["fused AdamW", "fewer kernel launches", "CUDA-only"],
          ["torch.compile", "fused kernels, less Python overhead", "minutes of compile time"]
        ] },
        { t: "quiz", q: "Why is the loss divided by <code>gradient_accumulation_steps</code> before backward?", opts: [
          "To make the gradients smaller and prevent overflow",
          "So that accumulating N micro-batches yields the mean loss over the effective batch",
          "Because cross-entropy expects normalized inputs",
          "To make the learning rate effectively larger"
        ], a: 1, why: "Gradients add. N micro-batches produce N times the gradient of one batch. Dividing each loss by N makes the accumulated gradient the average over the effective batch, which is what a single large batch would have produced. Without it, changing the accumulation setting silently changes the effective learning rate — a classic bug when scaling a training run." },
        { t: "take", items: [
          "bf16 needs no loss scaling; fp16 does.",
          "Divide the loss by the accumulation steps so gradients average, not sum.",
          "Unscale, clip, step, update, zero — in that order.",
          "DDP all-reduces gradients; synchronize only on the last micro-step."
        ] }
      ]
    },
    {
      id: "adamw",
      title: "AdamW: decay the weights, not the biases",
      sub: "Two parameter groups, bias correction, and why the fused kernel exists. The optimizer that trains almost every LLM.",
      minutes: 22,
      level: "core",
      file: "nanoGPT/model.py",
      blocks: [
        { t: "lead", h: "AdamW is Adam with decoupled weight decay. The important engineering detail in nanoGPT is not the update formula — it is which parameters are allowed to decay. Matrices decay; biases and LayerNorm gains do not." },
        { t: "h2", x: "The two groups" },
        { t: "code", file: "nanoGPT/model.py", lang: "python", start: 299, lines: [
          ["def configure_optimizers(self, weight_decay, learning_rate, betas, device_type):", "Called once, after the model is built and moved to the device."],
          ["    param_dict = {pn: p for pn, p in self.named_parameters()}", "Every named parameter in the tree."],
          ["    param_dict = {pn: p for pn, p in param_dict.items() if p.requires_grad}", "Frozen parameters are excluded."],
          ["    decay_params = [p for n, p in param_dict.items() if p.dim() >= 2]", "Matrices and embeddings: 2D or more."],
          ["    nodecay_params = [p for n, p in param_dict.items() if p.dim() < 2]", "Biases and LayerNorm gains: 1D."],
          ["    optim_groups = [", ""],
          ["        {'params': decay_params, 'weight_decay': weight_decay},", "Decay applies here."],
          ["        {'params': nodecay_params, 'weight_decay': 0.0},", "No decay here."],
          ["    ]", ""],
          ["    num_decay_params = sum(p.numel() for p in decay_params)", "Logged so you can see the split."],
          ["    num_nodecay_params = sum(p.numel() for p in nodecay_params)", ""],
          ["    fused_available = 'fused' in inspect.signature(torch.optim.AdamW).parameters", "A capability probe, not a version check."],
          ["    use_fused = fused_available and device_type == 'cuda'", "The fused kernel is CUDA-only."],
          ["    optimizer = torch.optim.AdamW(optim_groups, lr=learning_rate, betas=betas, **extra_args)", "One optimizer, two groups."],
          ["    return optimizer", ""]
        ], deep: {
          3: { why: "Weight decay is L2 regularization. Applying it to a bias pulls the bias toward zero, which is rarely desirable: a bias is a single number per feature and decaying it mostly removes the model's ability to shift. LayerNorm gains are similarly a scale, not a direction.", del: "Decaying biases and gains still trains, but it fights the normalization and slightly hurts the final loss. The effect is small at 124M and larger at scale, which is why the convention is universal.", py: "decay = [p for p in model.parameters() if p.dim() >= 2]" },
          12: { why: "The fused AdamW kernel updates all parameters in one CUDA launch instead of one launch per tensor. For a model with hundreds of tensors, the launch overhead is significant.", del: "The math is identical. The unfused version is correct and slower; it is the right choice on CPU or when debugging.", py: "torch.optim.AdamW(groups, lr=lr, betas=(0.9, 0.95), fused=True)" }
        } },
        { t: "p", h: "The threshold is <code>dim() >= 2</code>, not a name-based whitelist (minGPT's approach). Every weight matrix in a matmul is at least 2D; every bias and norm parameter is 1D. It is a simpler rule and it generalizes to new architectures without maintaining a list of module names." },
        { t: "h2", x: "The update, in one line" },
        { t: "math", h: "m<span class='sub'>t</span> <span class='op'>=</span> β₁m<span class='sub'>t−1</span> + (1−β₁)g<span class='sub'>t</span> &nbsp;;&nbsp; v<span class='sub'>t</span> <span class='op'>=</span> β₂v<span class='sub'>t−1</span> + (1−β₂)g<span class='sub'>t</span>²" },
        { t: "math", h: "θ<span class='sub'>t</span> <span class='op'>=</span> θ<span class='sub'>t−1</span> − lr <span class='op'>·</span> [ m̂<span class='sub'>t</span> / (√v̂<span class='sub'>t</span> + ε) + λθ<span class='sub'>t−1</span> ]" },
        { t: "p", h: "The hat means bias-corrected: <code>m̂ = m/(1−β₁ᵗ)</code>, <code>v̂ = v/(1−β₂ᵗ)</code>. Without the correction, the first few steps are tiny because m and v start at zero. With it, the first step is approximately <code>lr · sign(g)</code> — a full-size step in the gradient's direction, which is why warmup exists." },
        { t: "widget", id: "adam", title: "AdamW arithmetic", desc: "Step a single parameter and inspect m, v, m̂, v̂, the update, and the decay term separately. Turn the gradient off and watch weight decay keep shrinking w.", cfg: {} },
        { t: "note", k: "math-note", title: "AdamW vs Adam + L2", h: "In classic Adam with L2, the decay is added to the gradient before the second-moment estimate, so it gets scaled by <code>1/√v̂</code> and interacts with the adaptive rate. AdamW decouples it: the decay is a separate term multiplied by the learning rate. That is why <code>weight_decay=0.1</code> means something consistent across parameters with very different gradient scales." },
        { t: "table", head: ["hyperparameter", "nanoGPT value", "why"], rows: [
          ["learning_rate", "6e-4", "max lr for GPT-2 124M on OpenWebText"],
          ["weight_decay", "0.1", "applied only to 2D params"],
          ["beta1", "0.9", "standard momentum"],
          ["beta2", "0.95", "lower than 0.999 — LLMs prefer a shorter second-moment window"],
          ["grad_clip", "1.0", "global norm clipping"],
          ["min_lr", "6e-5", "10% of max, per Chinchilla"]
        ] },
        { t: "quiz", q: "Why does nanoGPT use <code>beta2 = 0.95</code> instead of Adam's default 0.999?", opts: [
          "Because 0.999 overflows in bf16",
          "Because a shorter second-moment window adapts faster to the changing gradient scale during LLM training",
          "Because 0.95 is required by the cosine schedule",
          "Because biases need a different beta"
        ], a: 1, why: "β₂ controls how long the estimate of the gradient's variance remembers. At 0.999, the effective window is ~1,000 steps; at 0.95 it is ~20. LLM training has a non-stationary gradient distribution — the loss landscape changes as the model learns — so a shorter window tracks it better. This is an empirical convention from GPT-3 and is used in most LLM recipes." },
        { t: "take", items: [
          "Two groups: 2D parameters decay; 1D biases and norms do not.",
          "Bias correction makes the first step full-size; warmup compensates.",
          "AdamW decouples decay from the adaptive denominator.",
          "nanoGPT uses β₂ = 0.95 and fused AdamW on CUDA."
        ] }
      ]
    },
    {
      id: "lr-schedule",
      title: "The learning-rate schedule, line by line",
      sub: "Linear warmup, half-cosine decay, a floor. Twenty lines that decide whether the run converges or wastes a GPU-day.",
      minutes: 20,
      level: "core",
      file: "nanoGPT/train.py",
      blocks: [
        { t: "lead", h: "A constant learning rate is a compromise: large enough to make progress early, small enough not to bounce at the end. A schedule removes the compromise. nanoGPT's is the standard LLM shape: warm up, cosine down, floor at 10%." },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 232, lines: [
          ["def get_lr(it):", "Called once per optimizer step. <code>it</code> is the global iteration count."],
          ["    if it < warmup_iters:", "Phase 1: warmup."],
          ["        return learning_rate * (it + 1) / (warmup_iters + 1)", "Linear from ~0 to max. The +1 avoids a zero learning rate at step 0."],
          ["    if it > lr_decay_iters:", "Phase 3: past the decay horizon."],
          ["        return min_lr", "Flat floor. Training often stops before this, but the function is total."],
          ["    decay_ratio = (it - warmup_iters) / (lr_decay_iters - warmup_iters)", "Phase 2: 0 at the end of warmup, 1 at the horizon."],
          ["    assert 0 <= decay_ratio <= 1", "A cheap invariant. If it fires, the phase conditions are wrong."],
          ["    coeff = 0.5 * (1.0 + math.cos(math.pi * decay_ratio))", "Cosine from 1 to 0. At ratio 0, coeff = 1; at 1, coeff = 0."],
          ["    return min_lr + coeff * (learning_rate - min_lr)", "Interpolate between the floor and max. At the start of phase 2 this is exactly max; at the end, exactly min."]
        ], deep: {
          2: { why: "At step 0, Adam's second moment is estimated from one gradient, so the normalized update is roughly <code>sign(g)</code> — a full-size step in a direction that may be noise. Warmup gives the estimate time to average before the step size reaches maximum.", del: "Without warmup, large models frequently diverge in the first few hundred steps. Small models often survive, which is why the bug is easy to miss until you scale up.", py: "lr = max_lr * (it + 1) / (warmup_iters + 1)" },
          7: { why: "The half-cosine is a smooth interpolation from max to min with zero derivative at both ends. The zero slope at the end means the learning rate stops changing abruptly, which helps the final phase settle.", del: "A linear decay works but spends more time at high learning rates near the end. A step decay is harsher and can leave the model bouncing. The cosine is a default because it is smooth and has no hyperparameters beyond the endpoints.", py: "coeff = 0.5 * (1.0 + math.cos(math.pi * decay_ratio))" }
        } },
        { t: "h2", x: "Where it is applied" },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 269, lines: [
          ["lr = get_lr(iter_num) if decay_lr else learning_rate", "One scalar for the whole step."],
          ["for param_group in optimizer.param_groups:", "The optimizer may have two groups (decay and no-decay)."],
          ["    param_group['lr'] = lr", "Both groups share the same schedule; only weight decay differs."]
        ], deep: {
          2: { why: "Setting the lr on <code>param_groups</code> is how PyTorch schedules work. The optimizer reads the group's lr at step time, so no scheduler object is needed.", del: "If you only set the optimizer's global lr, groups that have their own lr keep the old value. This is a common source of 'the schedule does nothing' bugs.", py: "for g in opt.param_groups: g['lr'] = lr" }
        } },
        { t: "widget", id: "schedule", title: "Cosine with warmup", desc: "Drag the current step and watch the exact rate nanoGPT would use. The dashed violet line is the end of warmup; the floor is min_lr.", cfg: {} },
        { t: "h2", x: "Choosing the numbers" },
        { t: "table", head: ["setting", "rule of thumb", "nanoGPT default"], rows: [
          ["max lr", "largest that does not diverge; scale down with width", "6e-4"],
          ["min lr", "≈ max/10", "6e-5"],
          ["warmup", "0.1–1% of total steps", "2,000 / 600,000"],
          ["decay horizon", "≈ max_iters (Chinchilla)", "600,000"],
          ["schedule", "cosine is the default; WSD is an alternative", "cosine"]
        ] },
        { t: "note", k: "insight", title: "The schedule is part of the model", h: "A checkpoint trained with a cosine schedule to step 600k does not know how to continue at step 600k if you extend the run — the learning rate has already fallen to the floor. This is why 'just train longer' is not free: either you restart with a new schedule or you use a schedule that is designed to be extended (warmup-stable-decay). The optimizer state and the schedule are as much a part of the run as the weights." },
        { t: "quiz", q: "At <code>it = warmup_iters</code>, what does <code>get_lr</code> return?", opts: [
          "0, because warmup has just ended",
          "Exactly <code>learning_rate</code>, because decay_ratio = 0 and coeff = 1",
          "min_lr, because the cosine has started",
          "A value between max and min, depending on the cosine"
        ], a: 1, why: "The warmup branch is only taken for <code>it &lt; warmup_iters</code>, so at exactly <code>warmup_iters</code> the code falls through to the cosine. <code>decay_ratio = (it − warmup)/(lr_decay − warmup) = 0</code>, <code>cos(0) = 1</code>, <code>coeff = 1</code>, and the result is <code>min + 1·(max − min) = max</code>. The two phases meet exactly at the maximum, with no discontinuity." },
        { t: "take", items: [
          "Warmup is linear; decay is a half-cosine; the floor is min_lr.",
          "The phases meet exactly at max_lr, with no jump.",
          "Apply the lr to every param group, not just the optimizer.",
          "The schedule is part of the run's identity; resuming needs matching state."
        ] }
      ]
    },
    {
      id: "evaluation",
      title: "Evaluation, checkpoints, and MFU",
      sub: "estimate_loss, best_val_loss, resumable checkpoints, and the number that tells you whether the GPU is actually busy.",
      minutes: 22,
      level: "core",
      file: "nanoGPT/train.py",
      blocks: [
        { t: "lead", h: "Training loss is a noisy single-batch estimate. Validation loss is an average over many batches, computed without gradients and with dropout off. Everything else in this lesson is about not losing the run." },
        { t: "h2", x: "A stable estimate" },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 201, lines: [
          ["@torch.no_grad()", "No graph, no backward, much less memory."],
          ["def estimate_loss():", "Called every <code>eval_interval</code> steps."],
          ["    out = {}", "A dict with 'train' and 'val' keys."],
          ["    model.eval()", "Switch dropout off and BatchNorm to running stats. Without this, the estimate is noisy and pessimistic."],
          ["    for split in ['train', 'val']:", "Evaluate both splits the same way."],
          ["        losses = torch.zeros(eval_iters)", "Two hundred batches."],
          ["        for k in range(eval_iters):", ""],
          ["            X, Y = get_batch(split)", "Fresh random windows. The estimate is a Monte Carlo average over the data."],
          ["            with ctx:", "Autocast, same as training."],
          ["                logits, loss = model(X, Y)", ""],
          ["            losses[k] = loss.item()", "Copy to host. This is a synchronization point."],
          ["        out[split] = losses.mean()", "Average over the 200 batches."],
          ["    model.train()", "Restore training mode. Forgetting this is a classic bug: dropout stays off and the model overfits silently."],
          ["    return out", ""]
        ], deep: {
          5: { why: "200 batches of 12×1024 tokens is about 2.4M tokens — enough to reduce the standard error to a few thousandths of a nat. Fewer batches and the curve is too noisy to compare checkpoints.", del: "With one batch, the difference between two checkpoints can be entirely sampling noise. You end up selecting on luck.", py: "@torch.no_grad() + model.eval()" },
          12: { why: "<code>model.train()</code> restores dropout and batch-norm training behavior. It is easy to forget because the loss looks fine immediately after.", del: "If you forget, the model runs with dropout disabled for the rest of training. It fits the training set better and generalizes worse, and nothing in the loss curve tells you why.", py: "model.train()" }
        } },
        { t: "h2", x: "Checkpoints that can be resumed" },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 245, lines: [
          ["if losses['val'] < best_val_loss or always_save_checkpoint:", "Save on improvement, or always if configured."],
          ["    best_val_loss = losses['val']", "Only updated on improvement — but note the branch also runs when always_save_checkpoint is true."],
          ["    if iter_num > 0:", "Skip the uninitialized step 0."],
          ["        checkpoint = {", ""],
          ["            'model': raw_model.state_dict(),", "The weights."],
          ["            'optimizer': optimizer.state_dict(),", "Adam's m and v buffers, plus the step count. Without these, resuming restarts the optimizer cold."],
          ["            'model_args': model_args,", "The architecture, so the model can be rebuilt before loading."],
          ["            'iter_num': iter_num,", "Where the schedule is."],
          ["            'best_val_loss': best_val_loss,", ""],
          ["            'config': config,", "The full training config, for reproducibility."],
          ["        }", ""],
          ["        torch.save(checkpoint, os.path.join(out_dir, 'ckpt.pt'))", "One file. Overwrites the previous one."]
        ], deep: {
          5: { why: "The optimizer state is not optional. Adam's m and v encode the history of the gradients; restarting them at zero causes a visible loss spike when training resumes.", del: "The model weights load fine and the loss jumps for a few hundred steps while Adam re-estimates. On a long run, that is hours of wasted compute and a discontinuity in the curve.", py: "checkpoint = {'model': model.state_dict(), 'optimizer': opt.state_dict(), ...}" }
        } },
        { t: "h2", x: "The resume path" },
        { t: "p", h: "Resuming rebuilds the model from <code>model_args</code> stored in the checkpoint, strips the <code>_orig_mod.</code> prefix that <code>torch.compile</code> adds to every key, loads the weights and optimizer state, and restores <code>iter_num</code>. The prefix bug is worth knowing: compile wraps the model in a module whose parameter names are prefixed, so a checkpoint saved after compilation has keys that do not match an uncompiled model." },
        { t: "code", file: "nanoGPT/train.py", lang: "python", start: 175, lines: [
          ["unwanted_prefix = '_orig_mod.'", "The wrapper added by torch.compile."],
          ["for k, v in list(state_dict.items()):", "Iterate over a copy because the dict is mutated."],
          ["    if k.startswith(unwanted_prefix):", ""],
          ["        state_dict[k[len(unwanted_prefix):]] = state_dict.pop(k)", "Strip the prefix in place."],
          ["model.load_state_dict(state_dict)", "Strict by default: a missing or extra key is an error, which is what you want."]
        ], deep: {
          3: { why: "The rename keeps the underlying tensor and moves it to the unprefixed key. This makes checkpoints portable between compiled and uncompiled runs.", del: "Loading fails with hundreds of missing keys. The alternative — loading with <code>strict=False</code> — silently leaves the model randomly initialized, which is far worse.", py: "state_dict = {k.replace('_orig_mod.', ''): v for k, v in sd.items()}" }
        } },
        { t: "h2", x: "MFU: is the GPU actually busy?" },
        { t: "p", h: "Model FLOPs Utilization compares the arithmetic the model should perform to the hardware's peak. nanoGPT computes <code>6N + 12·L·H·Q·T</code> FLOPs per token, multiplies by tokens per iteration, divides by elapsed time, and divides by 312 TFLOP/s (A100 bf16 peak). A well-tuned GPT training run reaches roughly 40–60% MFU. If yours is 5%, the bottleneck is data loading, Python overhead, or a bad batch size — not the model." },
        { t: "table", head: ["step", "train loss", "val loss", "action"], rows: [
          ["0", "≈ 10.9", "≈ 10.9", "random logits over 50k tokens — ln(50304) ≈ 10.8"],
          ["100", "≈ 6.5", "≈ 6.6", "learning token frequencies"],
          ["1,000", "≈ 4.4", "≈ 4.5", "local syntax"],
          ["10,000", "≈ 3.3", "≈ 3.4", "words and short phrases"],
          ["100,000", "≈ 2.9", "≈ 3.0", "the curve is flattening; check MFU and the schedule"]
        ], caption: "Approximate OpenWebText numbers for the 124M config. The absolute values depend on the tokenizer and the data mixture." },
        { t: "note", k: "warn", title: "Never evaluate on the training split and call it progress", h: "The gap between train and val is the only honest signal of generalization. A model that reaches train loss 2.5 and val loss 4.0 has memorized; a model at 3.1/3.2 has learned something that transfers. The numbers in between are where all the decisions live." },
        { t: "quiz", q: "Why is the optimizer state saved in the checkpoint?", opts: [
          "To make the file larger and safer",
          "Because Adam's moment estimates and step count are part of the training state; without them, resuming restarts the optimizer cold",
          "Because the model weights are not enough to define the architecture",
          "Because torch.save requires two dictionaries"
        ], a: 1, why: "Adam is a stateful optimizer: <code>m</code>, <code>v</code>, and the step count determine the next update. Restarting them at zero produces a visible loss spike and a different trajectory. The architecture is stored separately in <code>model_args</code>; that is a different requirement." },
        { t: "take", items: [
          "Validation loss is a no-grad, eval-mode average over many batches.",
          "Restore <code>model.train()</code> after evaluation.",
          "Checkpoints include weights, optimizer state, iteration, and config.",
          "torch.compile prefixes keys with <code>_orig_mod.</code>; strip it before loading.",
          "MFU tells you whether the bottleneck is the model or the pipeline."
        ] }
      ]
    },
    {
      id: "sample",
      title: "sample.py: from checkpoint to text",
      sub: "Rebuild the config, choose the tokenizer, encode the prompt, generate, decode. The inference path in eighty lines.",
      minutes: 18,
      level: "core",
      file: "nanoGPT/sample.py",
      blocks: [
        { t: "lead", h: "Training produces a checkpoint. Sampling turns it back into text. The interesting parts are the tokenizer choice and the generation parameters; the model call is the same one you have already read." },
        { t: "code", file: "nanoGPT/sample.py", lang: "python", start: 22, lines: [
          ["init_from = 'resume'", "Either resume from <code>out/ckpt.pt</code> or a GPT-2 variant."],
          ["out_dir = 'out'", "Where the checkpoint lives."],
          ["start = \"\\n\"", "The prompt. A newline is the canonical 'begin a document' token for this corpus."],
          ["num_samples = 10", "How many independent completions."],
          ["max_new_tokens = 500", "Length per sample."],
          ["temperature = 0.8", "Slightly sharper than the model's raw distribution."],
          ["top_k = 200", "Keep the 200 most likely tokens; the long tail is almost always noise."],
          ["seed = 1337", "Reproducibility."],
          ["dtype = 'bfloat16' if ... else 'float16'", "Inference precision. fp32 is also fine; bf16 is faster and close enough."],
          ["compile = False", "Compiling for a one-off sample is usually not worth the minute."]
        ], deep: {
          7: { why: "Top-k 200 of 50,257 keeps 0.4% of the vocabulary. For natural text, the probability mass beyond the top few hundred tokens is negligible, and removing it prevents the occasional absurd token that derails a long sample.", del: "Without top-k, a single low-probability token can send the rest of the generation into a region the model has never seen. The output becomes incoherent and never recovers.", py: "top_k = 200" }
        } },
        { t: "h2", x: "Choosing the tokenizer" },
        { t: "code", file: "nanoGPT/sample.py", lang: "python", start: 60, lines: [
          ["load_meta = False", "The training script may have written <code>meta.pkl</code> with a custom vocabulary."],
          ["if init_from == 'resume' and 'config' in checkpoint and 'dataset' in checkpoint['config']:", "Only if the checkpoint remembers its dataset."],
          ["    meta_path = os.path.join('data', checkpoint['config']['dataset'], 'meta.pkl')", "The conventional location."],
          ["    load_meta = os.path.exists(meta_path)", ""],
          ["if load_meta:", "Use the dataset's own mapping."],
          ["    stoi, itos = meta['stoi'], meta['itos']", "Character-level or custom BPE."],
          ["    encode = lambda s: [stoi[c] for c in s]", "One character, one id."],
          ["    decode = lambda l: ''.join([itos[i] for i in l])", ""],
          ["else:", "Default to GPT-2's BPE."],
          ["    enc = tiktoken.get_encoding('gpt2')", "The same vocabulary used to prepare the tokens."],
          ["    encode = lambda s: enc.encode(s, allowed_special={'<|endoftext|>'})", "Special tokens allowed explicitly."],
          ["    decode = lambda l: enc.decode(l)", ""]
        ], deep: {
          10: { why: "The tokenizer must match the one used during preparation. A different vocabulary means the same integer refers to a different piece of text, and the model's output is garbage even though every shape is correct.", del: "Using GPT-2's BPE on a character-level checkpoint produces plausible-looking ids and meaningless text. This is one of the hardest bugs to see, because nothing crashes.", py: "enc = tiktoken.get_encoding('gpt2')" }
        } },
        { t: "h2", x: "The generation call" },
        { t: "code", file: "nanoGPT/sample.py", lang: "python", start: 80, lines: [
          ["start_ids = encode(start)", "The prompt as integers."],
          ["x = (torch.tensor(start_ids, dtype=torch.long, device=device)[None, ...])", "Add a batch dimension: (1, T)."],
          ["", ""],
          ["with torch.no_grad():", "No graph."],
          ["    with ctx:", "Autocast."],
          ["        for k in range(num_samples):", "Independent draws; the model state does not change."],
          ["            y = model.generate(x, max_new_tokens, temperature=temperature, top_k=top_k)", "The loop from the minGPT lesson, now on a real checkpoint."],
          ["            print(decode(y[0].tolist()))", "Drop the batch axis and decode."],
          ["            print('---------------')", "Separator."]
        ], deep: {
          6: { why: "Each sample starts from the same prompt. Without resetting <code>x</code>, the second sample would continue the first — which is sometimes what you want, but it is a different experiment.", del: "You get one very long continuation split across ten print statements, not ten independent samples.", py: "for _ in range(num_samples): y = model.generate(x, ...)" }
        } },
        { t: "h2", x: "What to look for in a sample" },
        { t: "ul", items: [
          "<b>Local fluency</b> — words and punctuation look like the corpus. A model can have this at loss 3.5.",
          "<b>Long-range coherence</b> — the sample stays on a topic for more than a sentence. This is where loss 2.9 and loss 3.3 separate.",
          "<b>Repetition</b> — greedy decoding loops; sampling with top-k usually escapes. Repetition at high temperature is a different problem (the model is confused, not stuck).",
          "<b>Mode collapse</b> — every sample starts the same way. The prompt may be too strong, or the model is undertrained."
        ] },
        { t: "note", k: "insight", title: "Sampling is an instrument, not a metric", h: "A single sample can make a model look brilliant or broken. Read ten, at two temperatures, and compare them with the validation loss. The loss is the measurement; the samples are the inspection. This is exactly the distinction between a training curve and a demo that the rest of the course keeps returning to." },
        { t: "quiz", q: "You load a checkpoint trained on a custom 65-token vocabulary, but <code>meta.pkl</code> is missing. What happens?", opts: [
          "It falls back to GPT-2's 50,257-token vocabulary and produces meaningless text",
          "It raises an error immediately",
          "It trains a new tokenizer automatically",
          "It works because the model stores the vocabulary in its weights"
        ], a: 0, why: "The code checks for <code>meta.pkl</code>; if it is absent it assumes GPT-2 encodings. The model will still run — its embedding table has 65 rows, but the tokenizer produces ids up to 50,256, which index out of range. Depending on the path, you get an index error or, if the ids happen to be small, plausible-looking garbage. The vocabulary is not stored in the weights; it is external metadata and must travel with the checkpoint." },
        { t: "take", items: [
          "Rebuild the config from the checkpoint before loading weights.",
          "Use the exact tokenizer the data was prepared with.",
          "Temperature 0.8 and top-k 200 are safe defaults for natural text.",
          "Sampling inspects the model; validation loss measures it."
        ] }
      ]
    },
    {
      id: "scaling",
      title: "Scaling: parameters, tokens, and the Chinchilla budget",
      sub: "Compute is 6ND. For a fixed budget, how should you split it? The answer changed the field twice.",
      minutes: 24,
      level: "advanced",
      file: "nanoGPT/README.md",
      blocks: [
        { t: "lead", h: "A training run is bounded by compute. That compute buys two things: parameters and tokens. For a decade the field spent it almost entirely on parameters; Chinchilla showed that was wrong, and the industry overcorrected toward tokens. This lesson is the arithmetic behind both." },
        { t: "h2", x: "The budget equation" },
        { t: "p", h: "A forward pass through a transformer costs about <code>2N</code> FLOPs per token, where N is the number of parameters. Training adds a backward pass at roughly twice the forward cost, so training is <code>6N</code> FLOPs per token. Multiply by D tokens and you have the total." },
        { t: "math", h: "C <span class='op'>≈</span> 6 <span class='op'>·</span> N <span class='op'>·</span> D" },
        { t: "p", h: "The loss falls as a power law in both N and D, with diminishing returns. The Chinchilla fit is <code>L = E + A/N^0.34 + B/D^0.28</code>. Minimizing L subject to <code>6ND = C</code> gives <code>N ∝ C^0.5</code> and <code>D ∝ C^0.5</code>, with <code>D/N ≈ 20</code>. That is the compute-optimal ratio: 20 tokens per parameter." },
        { t: "widget", id: "scaling", title: "The Chinchilla budget", desc: "Pick a compute budget. The fit gives the optimal N, the implied D, and the predicted loss. Compare with the ratios real models actually used.", cfg: {} },
        { t: "h2", x: "What the field did with it" },
        { t: "table", head: ["model", "params", "tokens", "tokens/param", "note"], rows: [
          ["GPT-2 124M", "124M", "~40B (est.)", "~320", "WebText; not compute-optimal by Chinchilla's rule"],
          ["GPT-3 175B", "175B", "300B", "1.7", "the canonical under-trained giant"],
          ["Chinchilla 70B", "70B", "1.4T", "20", "compute-optimal; beat GPT-3 at 1/2.5 the params"],
          ["LLaMA-2 7B", "7B", "2T", "286", "deliberately overtrained for cheap inference"],
          ["Llama-3 8B", "8B", "15T", "1,875", "extreme overtraining; inference dominates the lifetime cost"]
        ], caption: "Token counts are approximate and depend on the source. The ratios are the point." },
        { t: "p", h: "The reversal is economic, not mathematical. Chinchilla minimizes training FLOPs for a given loss. But a model is trained once and served millions of times. Inference costs about <code>2N</code> FLOPs per token, so a smaller model with more training tokens is cheaper for the rest of its life. LLaMA and Llama-3 are spending training compute to buy inference efficiency. That is a rational choice for a deployed product and a strange one for a research paper." },
        { t: "note", k: "insight", title: "The two budgets", h: "Training compute: <code>6ND</code>. Inference compute over a lifetime: <code>2N × tokens_served</code>. The second term is why the optimal N for a deployed model is smaller than the optimal N for a paper. Chinchilla is not wrong; it answers a narrower question than the one a product asks." },
        { t: "h2", x: "What this means for nanoGPT" },
        { t: "p", h: "The default nanoGPT config is 124M parameters and trains on OpenWebText, roughly 9B tokens — about 72 tokens per parameter, well past the compute-optimal point. That is deliberate: the model is small enough that a single GPU can finish, and the extra tokens buy a better model at the same inference cost. If you scale the config up, the Chinchilla ratio is the first estimate of how many tokens you need; it is not a law, but it is within a factor of two for most budgets." },
        { t: "table", head: ["budget", "N* (Chinchilla)", "D*", "training time (A100, 40% MFU)"], rows: [
          ["1e19 FLOPs", "≈ 290M", "≈ 5.8B", "≈ 1.2 GPU-hours"],
          ["1e20", "≈ 910M", "≈ 18B", "≈ 12 GPU-hours"],
          ["1e21", "≈ 2.9B", "≈ 58B", "≈ 5 GPU-days"],
          ["1e22", "≈ 9.1B", "≈ 182B", "≈ 5 GPU-months"],
          ["1e23", "≈ 29B", "≈ 580B", "≈ 4 GPU-years"]
        ], caption: "N* = sqrt(C/120), D* = 20N; time estimate = C / (0.4 × 312e12) seconds." },
        { t: "quiz", q: "You have 10× more compute. Under Chinchilla, how should you split it between parameters and tokens?", opts: [
          "10× parameters, same tokens",
          "10× tokens, same parameters",
          "√10 × parameters and √10 × tokens",
          "5× parameters and 2× tokens"
        ], a: 2, why: "The optimum has N ∝ C^0.5 and D ∝ C^0.5, so a 10× budget multiplies each by √10 ≈ 3.16. The ratio stays at 20 tokens per parameter. This is the counterintuitive part: compute-optimal scaling grows depth/width and data at the same rate, not parameters first." },
        { t: "take", items: [
          "Training compute ≈ 6ND; inference ≈ 2N per token.",
          "Chinchilla: N ∝ C^0.5, D ∝ C^0.5, D/N ≈ 20.",
          "GPT-3 was heavily under-trained by this rule; Chinchilla 70B matched it with 2.5× fewer parameters.",
          "Deployed models are deliberately overtrained to reduce inference cost.",
          "Scaling laws are a planning tool, not a guarantee — data quality and architecture move the constants."
        ] }
      ]
    }
  ]
});
