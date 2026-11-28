/* Module 6 — llm.c. GPT-2 in C, without PyTorch. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "llmc",
  n: 6,
  title: "llm.c",
  repo: "karpathy/llm.c",
  repoUrl: "https://github.com/karpathy/llm.c",
  blurb: "One C file, no dependencies, GPT-2 forward and backward written as loops over float pointers. Then the same code as CUDA kernels.",
  lessons: [
    {
      id: "why-c",
      title: "Why C, and the five-stage plan",
      sub: "What PyTorch hides, what the reference implementation looks like, and the order in which it gets fast.",
      minutes: 18,
      level: "core",
      file: "llm.c/train_gpt2.c",
      blocks: [
        { t: "lead", h: "A GPT-2 forward pass is a few million floating-point additions and multiplications arranged in a particular order. PyTorch hides the arrangement behind tensor objects and dispatches the arithmetic to kernels. llm.c removes the objects and writes the loops." },
        { t: "h2", x: "What is actually in the file" },
        { t: "ul", items: [
          "<b>16 tensor pointers</b> for parameters, each with a size computed from the config.",
          "<b>20+ activation buffers</b>, allocated once and reused for every batch.",
          "<b>Eleven forward functions</b>: encoder, layernorm, matmul, attention, gelu, residual, softmax, cross-entropy.",
          "<b>Their backward counterparts</b>, each writing into a gradient buffer.",
          "<b>AdamW</b>, a dataloader, a BPE tokenizer, and a sampler.",
          "<b>No dynamic dispatch, no autograd, no garbage collector.</b>"
        ] },
        { t: "p", h: "The reference file is about 1,100 lines. It is intentionally not fast: the matmul has a modest loop-unroll optimization, and everything else is the obvious loop. The point is to be readable and correct, so that the CUDA versions can be checked against it." },
        { t: "h2", x: "The five stages" },
        { t: "table", head: ["stage", "file", "what changes", "why"], rows: [
          ["1. fp32 reference", "train_gpt2.c", "plain C loops, OpenMP", "correctness, portability"],
          ["2. mixed precision", "train_gpt2_fp32.cu", "fp32 compute, some bf16 storage", "fit larger batches"],
          ["3. bf16", "train_gpt2_bf16.cu", "activations and matmuls in bf16", "Tensor Core throughput"],
          ["4. fused kernels", "train_gpt2.cu", "layernorm, gelu, residual fused", "less memory traffic"],
          ["5. custom kernels", "llmc/ kernels", "tiled matmul, flash attention", "approach peak FLOPS"]
        ], caption: "The stages exist so each optimization can be tested against the previous one. Never optimize two things at once." },
        { t: "note", k: "insight", title: "The reference is the specification", h: "Every CUDA kernel in the repository is validated against <code>train_gpt2.c</code>. If the optimized version disagrees, the optimized version is wrong. This is the same principle as the numeric gradient check in micrograd, applied at the scale of a whole model: keep a slow, obvious implementation that you trust." },
        { t: "h2", x: "Compiling it" },
        { t: "code", file: "llm.c/Makefile", lang: "c", start: 1, lines: [
          ["gcc -O3 -Ofast -march=native train_gpt2.c -o train_gpt2 -lm", "One command. <code>-Ofast</code> enables aggressive floating-point optimizations; <code>-march=native</code> uses the local CPU's instruction set."],
          ["", ""],
          ["# OpenMP is used for the outer loops", "Add <code>-fopenmp</code> to parallelize across batch/time."],
          ["gcc -O3 -Ofast -fopenmp -march=native train_gpt2.c -o train_gpt2 -lm", "The practical build for a multi-core machine."]
        ], deep: {
          0: { why: "<code>-Ofast</code> relaxes IEEE floating-point semantics, allowing reassociation and vectorization. For training, that is usually acceptable; for the gradient check against PyTorch, it can hide small differences.", del: "Without <code>-O3</code>, the reference is 10–50× slower — still correct, but too slow to iterate on. Without <code>-lm</code>, the linker cannot find <code>sqrtf</code>, <code>expf</code>, <code>tanhf</code>.", py: "# the Python equivalent is just: import torch" }
        } },
        { t: "h2", x: "The memory plan" },
        { t: "p", h: "The model allocates six big blocks: parameters, parameter gradients, activations, activation gradients, Adam's first moment, and Adam's second moment. Each block is a single <code>malloc</code>; individual tensors are pointers into it. This is why the code can be so compact — there is no allocator per tensor, and no lifetime analysis. The activation buffers are reused across batches because the shapes are fixed." },
        { t: "table", head: ["block", "size (GPT-2 124M, B=4, T=64)", "lifetime"], rows: [
          ["params", "124.4M floats ≈ 498 MB", "whole run"],
          ["grads", "same", "whole run"],
          ["activations", "≈ B·T·C × (20 + 2L) floats", "reused per batch"],
          ["grads_acts", "same", "reused per batch"],
          ["m, v", "2 × params ≈ 996 MB", "allocated lazily on first update"]
        ], caption: "The optimizer state is twice the model size — the fact that makes Adam expensive and motivates 8-bit optimizers." },
        { t: "quiz", q: "Why does the project keep an unoptimized fp32 implementation?", opts: [
          "Because GPUs cannot run fp32",
          "Because every optimized kernel must be validated against a slow, obvious reference",
          "Because the reference is faster on small batches",
          "Because the CUDA version cannot compute gradients"
        ], a: 1, why: "Optimization changes numerical behavior: fusion reorders operations, bf16 rounds differently, tiling changes accumulation order. Without a trusted reference, a small discrepancy is indistinguishable from a bug. The reference is the oracle; the optimized versions are suspects until they match it." },
        { t: "take", items: [
          "llm.c is ~1,100 lines of C with no dependencies.",
          "Parameters, gradients and activations are six flat malloc blocks.",
          "The five stages go from obvious fp32 to fused custom kernels.",
          "Every optimized version is tested against the reference."
        ] }
      ]
    },
    {
      id: "gpt2-weights",
      title: "GPT-2 weights and the binary layout",
      sub: "The 1,024-byte header, the magic number, and the sixteen tensors in fixed order. A checkpoint with no names.",
      minutes: 24,
      level: "core",
      file: "llm.c/train_gpt2.c",
      blocks: [
        { t: "lead", h: "PyTorch checkpoints are dictionaries with names. llm.c's checkpoint is a header and a flat sequence of floats. The order is the schema, and getting it wrong produces a model that loads without error and generates nonsense." },
        { t: "h2", x: "The header" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 705, lines: [
          ["int model_header[256];", "256 ints = 1,024 bytes. Not 16 — this is the most common misconception about the format."],
          ["freadCheck(model_header, sizeof(int), 256, model_file);", "Read the whole header in one call."],
          ["if (model_header[0] != 20240326) { printf(\"Bad magic model file\"); exit(1); }", "The magic number identifies the format. It is a date: 2024-03-26."],
          ["if (model_header[1] != 3) {", "Version 3 of the format. The error message tells you to re-run the export script."],
          ["    printf(\"---> HINT: try to re-run `python train_gpt2.py`\");", ""],
          ["}", ""],
          ["model->config.max_seq_len = maxT = model_header[2];", "1024."],
          ["model->config.vocab_size = V = model_header[3];", "50,257."],
          ["model->config.num_layers = L = model_header[4];", "12."],
          ["model->config.num_heads = NH = model_header[5];", "12."],
          ["model->config.channels = C = model_header[6];", "768."],
          ["model->config.padded_vocab_size = Vp = model_header[7];", "50,304, rounded up to a multiple of 128."]
        ], deep: {
          0: { why: "A fixed-size header means the reader can parse the file without knowing anything in advance. The format is self-describing in exactly seven integers; the remaining 249 are reserved for future fields.", del: "Without a version field, a format change would silently misparse. Without the magic, any binary file would be accepted and the failure would appear later as a shape error or a NaN.", py: "# the Python export writes np.array(header, dtype=np.int32).tofile(f)" },
          6: { why: "The padded vocabulary is 50,304 rather than 50,257 so the matmul dimensions are a multiple of 128. The extra 47 rows are never used as targets, but they keep the tiles full and the kernels simpler.", del: "With an unpadded 50,257, the last tile is 47/128 full. The math is still correct, but the kernel wastes cycles on the edge, and some optimized kernels assume alignment.", py: "Vp = 50304  # 50257 rounded up to a multiple of 128" }
        } },
        { t: "h2", x: "The sixteen tensors" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 556, lines: [
          ["#define NUM_PARAMETER_TENSORS 16", "The schema. Every checkpoint has exactly these 16, in this order."],
          ["typedef struct {", ""],
          ["    float* wte;       // (V, C)", "Token embeddings. Note Vp is used for the allocation, not V."],
          ["    float* wpe;       // (maxT, C)", "Position embeddings."],
          ["    float* ln1w;      // (L, C)", "LayerNorm gain before attention, one row per layer."],
          ["    float* ln1b;      // (L, C)", "LayerNorm shift before attention."],
          ["    float* qkvw;      // (L, 3*C, C)", "Fused q, k, v projection."],
          ["    float* qkvb;      // (L, 3*C)", "Fused qkv bias."],
          ["    float* attprojw;  // (L, C, C)", "Attention output projection."],
          ["    float* attprojb;  // (L, C)", "Attention output bias."],
          ["    float* ln2w;      // (L, C)", "LayerNorm gain before MLP."],
          ["    float* ln2b;      // (L, C)", "LayerNorm shift before MLP."],
          ["    float* fcw;       // (L, 4*C, C)", "MLP expansion."],
          ["    float* fcb;       // (L, 4*C)", "MLP expansion bias."],
          ["    float* fcprojw;   // (L, C, 4*C)", "MLP contraction."],
          ["    float* fcprojb;   // (L, C)", "MLP contraction bias."],
          ["    float* lnfw;      // (C)", "Final LayerNorm gain."],
          ["    float* lnfb;      // (C)", "Final LayerNorm shift."],
          ["} ParameterTensors;", "No lm_head: it is tied to wte and not stored twice."]
        ], deep: {
          4: { why: "The fused qkv weight is one contiguous (3C, C) block. Attention slices it by adding 0, C, or 2C to the pointer — no copy, no separate allocation.", del: "Three separate tensors would also work, but the checkpoint layout and the kernel loop would need three base pointers and three sizes. One block is simpler and matches GPT-2's <code>c_attn</code>.", py: "qkvw = torch.cat([Wq, Wk, Wv], dim=0)" }
        } },
        { t: "h2", x: "Offsets, not names" },
        { t: "p", h: "The loader computes <code>param_sizes</code> from the config, allocates one block, points the 16 struct fields at successive offsets, and reads the entire float array in one call. There is no per-tensor header, no name, no shape — the shape is derived from the config and the position in the list." },
        { t: "widget", id: "layout", title: "The GPT-2 checkpoint, byte by byte", desc: "Click a tensor to see its offset and size. The header is 1,024 bytes; the file is about 498 MB at fp32. Switch precision to see the same layout at bf16.", cfg: {} },
        { t: "note", k: "warn", title: "No names means no forgiveness", h: "A <code>state_dict</code> with a typo raises <code>unexpected key</code>. A binary with a swapped tensor is a valid file of the right size. The model loads, runs, produces numbers, and they are wrong. This is why the export script and the C loader must be read together, and why the order in <code>ParameterTensors</code> is load-bearing." },
        { t: "table", head: ["file", "purpose", "size (fp32)"], rows: [
          ["<code>gpt2_124M.bin</code>", "fp32 checkpoint", "≈ 498 MB"],
          ["<code>gpt2_124M_bf16.bin</code>", "bf16 weights, fp32 master copy kept separately", "≈ 249 MB"],
          ["<code>gpt2_tokenizer.bin</code>", "the BPE vocabulary and merges", "a few MB"],
          ["<code>train.bin</code>", "tokenized training tokens (uint16)", "2 bytes/token"]
        ] },
        { t: "quiz", q: "How large is the header of an llm.c GPT-2 checkpoint?", opts: ["16 bytes", "64 bytes", "1,024 bytes", "4,096 bytes"], a: 2, why: "It is an array of 256 <code>int</code>s, so 256 × 4 = 1,024 bytes. The first int is the magic <code>20240326</code>, the second is the version (3), and the next six are maxT, V, L, NH, C, Vp. The remaining 249 ints are reserved. The '16' that people remember is the number of <i>parameter tensors</i>, not the header size." },
        { t: "take", items: [
          "The header is 256 ints (1,024 bytes): magic, version, then seven config integers.",
          "Sixteen parameter tensors follow in a fixed order; there are no names.",
          "The vocabulary is padded to 50,304 for alignment; lm_head is tied to wte.",
          "A layout error loads without complaint and produces wrong numbers."
        ] }
      ]
    },
    {
      id: "forward-pass",
      title: "The forward pass in C",
      sub: "Pointer arithmetic, OpenMP, and line-by-line layernorm, matmul and attention. The same math as PyTorch, without the tensor object.",
      minutes: 30,
      level: "advanced",
      file: "llm.c/train_gpt2.c",
      blocks: [
        { t: "lead", h: "There is no tensor class in llm.c. A tensor is a <code>float*</code>, and its shape is a convention the programmer must remember. Indexing <code>x[b, t, i]</code> becomes <code>x[b*T*C + t*C + i]</code>. Everything else is the same arithmetic you read in minGPT." },
        { t: "h2", x: "Encoding: two lookups and an add" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 35, lines: [
          ["void encoder_forward(float* out, int* inp, float* wte, float* wpe, int B, int T, int C) {", "out is (B,T,C); inp is (B,T) of token ids."],
          ["    for (int b = 0; b < B; b++) {", "Batch."],
          ["        for (int t = 0; t < T; t++) {", "Time."],
          ["            float* out_bt = out + b * T * C + t * C;", "The destination row. Pointer arithmetic instead of an index expression."],
          ["            int ix = inp[b * T + t];", "The token id. This is the only integer lookup in the whole forward pass."],
          ["            float* wte_ix = wte + ix * C;", "Row <code>ix</code> of the embedding table."],
          ["            float* wpe_t = wpe + t * C;", "Row <code>t</code> of the position table."],
          ["            for (int i = 0; i < C; i++) {", "Channels."],
          ["                out_bt[i] = wte_ix[i] + wpe_t[i];", "The same addition as <code>tok_emb + pos_emb</code> in minGPT."],
          ["            }", ""],
          ["        }", ""],
          ["    }", ""],
          ["}", ""]
        ], deep: {
          4: { why: "The flat index is <code>(b*T + t)*C + i</code> expanded. Every tensor in the file uses this ordering: batch, then time, then channels. Getting the order wrong is the C equivalent of a transposed tensor.", del: "If you wrote <code>b*C + t</code>, the rows would overlap across batch items and the model would train on corrupted data. The compiler cannot catch it; the shape is just integers.", py: "out[b,t,:] = wte[inp[b,t]] + wpe[t]" }
        } },
        { t: "h2", x: "LayerNorm: the whole function" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 78, lines: [
          ["void layernorm_forward(float* out, float* mean, float* rstd, float* inp, float* weight, float* bias, int B, int T, int C) {", "One call per layer, over the whole batch."],
          ["    float eps = 1e-5f;", ""],
          ["    for (int b = 0; b < B; b++) {", "Each (b,t) position is normalized independently over C."],
          ["        for (int t = 0; t < T; t++) {", ""],
          ["            float* x = inp + b * T * C + t * C;", "The C-vector to normalize."],
          ["            float m = 0.0f;", "Mean."],
          ["            for (int i = 0; i < C; i++) { m += x[i]; }", "First pass: sum."],
          ["            m = m/C;", ""],
          ["            float v = 0.0f;", "Variance, biased (divide by C)."],
          ["            for (int i = 0; i < C; i++) { float xshift = x[i] - m; v += xshift * xshift; }", "Second pass: squared deviations. A second pass is required because the mean must be known first."],
          ["            v = v/C;", ""],
          ["            float s = 1.0f / sqrtf(v + eps);", "Reciprocal standard deviation. Cached for the backward pass."],
          ["            float* out_bt = out + b * T * C + t * C;", ""],
          ["            for (int i = 0; i < C; i++) {", ""],
          ["                float n = (s * (x[i] - m));", "Normalize."],
          ["                float o = n * weight[i] + bias[i];", "Scale and shift, with per-channel parameters."],
          ["                out_bt[i] = o;", ""],
          ["            }", ""],
          ["            mean[b * T + t] = m;", "Cache for backward. This is why the signature has mean and rstd outputs."],
          ["            rstd[b * T + t] = s;", ""],
          ["        }", ""],
          ["    }", ""],
          ["}", ""]
        ], deep: {
          11: { why: "Caching <code>mean</code> and <code>rstd</code> turns the backward pass from a recomputation into a lookup. The forward pass pays 2C FLOPs extra; the backward saves much more.", del: "Without the cache, the backward pass would recompute the mean and variance, roughly doubling its cost and requiring another pass over the input.", py: "mean = x.mean(-1, keepdim=True); rstd = 1/torch.sqrt(x.var(-1, unbiased=False, keepdim=True)+eps)" },
          15: { why: "The gain and bias are per-channel (C values), not per-position. The same 768 numbers are reused at every (b,t). This is why LayerNorm has only 2C parameters per layer.", del: "If weight and bias were indexed by (b,t), the parameter count would scale with the batch and sequence length, and the layer would memorize positions instead of normalizing features.", py: "y = (x - mean) * rstd * weight + bias" }
        } },
        { t: "h2", x: "Matmul: the hot loop" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 163, lines: [
          ["void matmul_forward_naive(float* out, const float* inp, const float* weight, const float* bias, int B, int T, int C, int OC) {", "inp is (B,T,C), weight is (OC,C), out is (B,T,OC)."],
          ["    #pragma omp parallel for collapse(2)", "Parallelize over batch and time. The outer loops are independent."],
          ["    for (int b = 0; b < B; b++) {", ""],
          ["        for (int t = 0; t < T; t++) {", ""],
          ["            int bt = b * T + t;", "Flatten batch and time into one row index."],
          ["            for (int o = 0; o < OC; o++) {", "Each output channel."],
          ["                float val = (bias != NULL) ? bias[o] : 0.0f;", "Bias starts the accumulator. A null bias is legal."],
          ["                for (int i = 0; i < C; i++) {", "The reduction dimension."],
          ["                    val += inp[bt * C + i] * weight[o*C + i];", "Dot product of one input row with one weight row."],
          ["                }", ""],
          ["                out[bt * OC + o] = val;", "Write one output."],
          ["            }", ""],
          ["        }", ""],
          ["    }", ""],
          ["}", ""]
        ], deep: {
          2: { why: "The two outer loops are independent for every (b,t), so OpenMP can distribute them across cores without synchronization. The reduction is entirely inside the innermost loop.", del: "Parallelizing over <code>o</code> instead would still be correct, but the output writes would be strided and cache-unfriendly. The layout is (B,T,OC), so consecutive <code>o</code> is contiguous — the naive loop already has decent locality.", py: "out = inp @ weight.T + bias" },
          8: { why: "This is a dot product of length C, repeated B·T·OC times. Every FLOP in the model is a variant of this loop. The optimized version unrolls eight <code>bt</code> values so each weight load is reused eight times.", del: "Without the unroll, the weight array is read from memory for every output element. At C=768 and OC=3072, that is millions of redundant loads.", py: "# the entire matmul is one cuBLAS call in PyTorch" }
        } },
        { t: "h2", x: "Attention: three passes and a mask" },
        { t: "p", h: "llm.c's <code>attention_forward</code> computes the attention for one (b, t, head) at a time. It makes three passes over the keys: one to compute the dot products and the max, one to exponentiate and sum, one to normalize and accumulate the values. The causal mask is enforced by looping <code>t2 &lt;= t</code> instead of writing −∞ into a matrix." },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 271, lines: [
          ["float* query_t = inp + b * T * C3 + t * C3 + h * hs;", "The query is the first C channels of the 3C block."],
          ["float* key_t2 = inp + b * T * C3 + t2 * C3 + h * hs + C;", "The key starts at +C."],
          ["float* value_t2 = inp + b * T * C3 + t2 * C3 + h * hs + C*2;", "The value starts at +2C."],
          ["", ""],
          ["for (int t2 = 0; t2 <= t; t2++) {", "The causal loop bound. No mask array; the future is simply not visited."],
          ["    float val = 0.0f;", ""],
          ["    for (int i = 0; i < hs; i++) { val += query_t[i] * key_t2[i]; }", "Dot product over the head dimension."],
          ["    val *= scale;", "1/√hs."],
          ["    if (val > maxval) maxval = val;", "Track the max for numerical stability."],
          ["    preatt_bth[t2] = val;", "Store the pre-softmax score for backward."],
          ["}", ""],
          ["// pass 2: exp and sum", ""],
          ["float expv = expf(preatt_bth[t2] - maxval);", "Stable exponentiation."],
          ["// pass 3: normalize", ""],
          ["att_bth[t2] *= expsum_inv;", ""],
          ["// pass 4: accumulate values", ""],
          ["out_bth[i] += att_btht2 * value_t2[i];", "The weighted sum that produces the layer's output."]
        ], deep: {
          4: { why: "The loop bound <code>t2 &lt;= t</code> is the causal mask. Positions after t are never read, so they never contribute. This is faster than computing the scores and masking them, and it uses less memory.", del: "If the bound were <code>t2 &lt; T</code>, the model would attend to the future. The training loss would collapse and generation would be nonsense — the same failure as a missing mask in PyTorch.", py: "for t2 in range(t+1): ...  # the same bound" },
          12: { why: "The max subtraction is not optional. Without it, <code>expf</code> overflows to infinity for large logits and the normalization becomes 0/0.", del: "In fp32, logits above ~88 overflow. A trained attention logit can reach that when the model is confident, so this is a real failure, not a theoretical one.", py: "att = F.softmax(scores, dim=-1)" }
        } },
        { t: "note", k: "insight", title: "The shape is the contract", h: "Every function takes <code>B, T, C</code> and trusts the caller to pass buffers of the right size. There are no checks in the hot loops. This is the price of the performance and the reason the reference implementation is carefully tested against PyTorch: the compiler can verify types, but it cannot verify that <code>l_ln1</code> actually points at <code>B*T*C</code> floats." },
        { t: "quiz", q: "In <code>encoder_forward</code>, why is the index <code>b*T*C + t*C</code>?", opts: [
          "Because the tensor is stored batch-major, then time, then channels",
          "Because C is always 768",
          "Because the batch dimension is optional",
          "Because the weights are transposed"
        ], a: 0, why: "The flat layout is (B, T, C) in row-major order: the slowest axis is batch, then time, then channel. To reach element (b,t,0), you skip b full (T,C) planes and t full C-vectors. The same convention is used by every activation buffer in the file; mixing it up is the C equivalent of indexing the wrong axis in PyTorch." },
        { t: "take", items: [
          "A tensor is a float* plus a shape convention; indexing is manual.",
          "LayerNorm caches mean and rstd for the backward pass.",
          "Matmul is a triple loop; the optimized version unrolls eight rows.",
          "Attention enforces causality with the loop bound, not a mask array.",
          "The compiler cannot check buffer sizes; the tests must."
        ] }
      ]
    },
    {
      id: "backward-pass",
      title: "The backward pass in C",
      sub: "Layernorm's three terms, matmul's two transposes, softmax's Jacobian, and why every gradient is a +=.",
      minutes: 30,
      level: "advanced",
      file: "llm.c/train_gpt2.c",
      blocks: [
        { t: "lead", h: "The backward pass is the forward pass in reverse, with one local derivative per operation and an accumulation into every buffer. There is no engine to schedule it; the order is written by hand, and the correctness argument is the same topological one from micrograd." },
        { t: "h2", x: "LayerNorm backward: the hardest small derivative" },
        { t: "p", h: "Normalization couples every channel: changing one input changes the mean and the variance, which changes every output. The gradient therefore has three terms — the direct path, the mean path, and the variance path — plus the final scale." },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 120, lines: [
          ["float dnorm_mean = 0.0f;", "Sum of the direct gradients."],
          ["float dnorm_norm_mean = 0.0f;", "Sum of direct gradient times normalized input."],
          ["for (int i = 0; i < C; i++) {", "First reduction pass."],
          ["    float norm_bti = (inp_bt[i] - mean_bt) * rstd_bt;", "The normalized input, recomputed from the cache."],
          ["    float dnorm_i = weight[i] * dout_bt[i];", "Back through the scale."],
          ["    dnorm_mean += dnorm_i;", ""],
          ["    dnorm_norm_mean += dnorm_i * norm_bti;", ""],
          ["}", ""],
          ["dnorm_mean = dnorm_mean / C;", ""],
          ["dnorm_norm_mean = dnorm_norm_mean / C;", ""],
          ["", ""],
          ["for (int i = 0; i < C; i++) {", "Second pass: write the gradients."],
          ["    dbias[i] += dout_bt[i];", "Bias gradient: sum over the batch and time."],
          ["    dweight[i] += norm_bti * dout_bt[i];", "Weight gradient: normalized input times output gradient."],
          ["    float dval = 0.0f;", ""],
          ["    dval += dnorm_i;", "Term 1: direct."],
          ["    dval -= dnorm_mean;", "Term 2: through the mean."],
          ["    dval -= norm_bti * dnorm_norm_mean;", "Term 3: through the variance."],
          ["    dval *= rstd_bt;", "Final scale."],
          ["    dinp_bt[i] += dval;", "Accumulate, because this input may be used by several consumers."]
        ], deep: {
          15: { why: "The mean is a function of every input, so its derivative distributes uniformly: each input gets <code>−1/C</code> of the total upstream gradient. That is term 2.", del: "Drop it and the gradient is correct only for inputs whose mean happens to be zero. Training still runs, but the layer is no longer differentiating the function it computed — the classic silent autograd bug.", py: "dinp = (dval - dnorm_mean - norm * dnorm_norm_mean) * rstd" },
          17: { why: "The variance depends on the square of each deviation, so its derivative is proportional to the normalized input. Term 3 captures that coupling.", del: "Without it, the layer treats the variance as a constant and the gradient is wrong for any input whose variance is not 1.", py: "# PyTorch's native_layer_norm_backward implements exactly these three terms" }
        } },
        { t: "h2", x: "Matmul backward: two transposes" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 231, lines: [
          ["// backward into inp first, parallelize over B,T", "One loop nest per gradient."],
          ["for (int b = 0; b < B; b++) for (int t = 0; t < T; t++) {", ""],
          ["    const float* dout_bt = dout + b * T * OC + t * OC;", "The output gradient row."],
          ["    float* dinp_bt = dinp + b * T * C + t * C;", ""],
          ["    for (int o = 0; o < OC; o++) {", ""],
          ["        const float* wrow = weight + o*C;", "One row of W."],
          ["        float d = dout_bt[o];", ""],
          ["        for (int i = 0; i < C; i++) { dinp_bt[i] += wrow[i] * d; }", "dinp = dout @ W."],
          ["    }", ""],
          ["}", ""],
          ["", ""],
          ["// backward into weight/bias, parallelize over OC", ""],
          ["for (int o = 0; o < OC; o++) {", ""],
          ["    for (int b = 0; b < B; b++) for (int t = 0; t < T; t++) {", ""],
          ["        float d = dout_bt[o];", ""],
          ["        if (dbias != NULL) { dbias[o] += d; }", "Bias sums over batch and time."],
          ["        for (int i = 0; i < C; i++) { dwrow[i] += inp_bt[i] * d; }", "dW = inp^T @ dout."],
          ["    }", ""],
          ["}", ""]
        ], deep: {
          7: { why: "The forward computes <code>out = inp @ Wᵀ</code>. The backward for the input is <code>dout @ W</code> — no transpose in code because the weight is stored as (OC, C) and the loop reads rows. This is the same formula as <code>dh = dlogits @ W2.T</code> in the Python lesson, just with the transpose folded into the iteration order.", del: "If you swap the indices, the shapes often still work (C and OC can be equal), and the gradient is silently wrong. This is the square-matrix trap again.", py: "dinp = dout @ weight" },
          17: { why: "The weight gradient sums over every (b,t) position: each position contributed to the same weight. The bias does the same. Both are accumulations, hence <code>+=</code>.", del: "Assignment would keep only the last position's contribution, and the weights would barely train. The loss would fall for the bias first, which is a misleading clue.", py: "dW = inp.T @ dout; db = dout.sum(dim=(0,1))" }
        } },
        { t: "h2", x: "Attention backward: the softmax Jacobian" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 390, lines: [
          ["// backward pass 4, through the value accumulation", ""],
          ["datt_bth[t2] += value_t2[i] * dout_bth[i];", "The attention weight's gradient is the value it selected."],
          ["dvalue_t2[i] += att_bth[t2] * dout_bth[i];", "The value's gradient is the weight that selected it."],
          ["", ""],
          ["// backward pass 2 & 3, the softmax", ""],
          ["for (int t2 = 0; t2 <= t; t2++) {", "For each output of the softmax..."],
          ["    for (int t3 = 0; t3 <= t; t3++) {", "...and each input."],
          ["        float indicator = t2 == t3 ? 1.0f : 0.0f;", "The Kronecker delta."],
          ["        float local_derivative = att_bth[t2] * (indicator - att_bth[t3]);", "∂p_t2/∂z_t3. The full Jacobian, not just the diagonal."],
          ["        dpreatt_bth[t3] += local_derivative * datt_bth[t2];", "Chain through the score."],
          ["    }", ""],
          ["}", ""],
          ["", ""],
          ["dquery_t[i] += key_t2[i] * dpreatt_bth[t2] * scale;", "The q gradient is the key times the score gradient."],
          ["dkey_t2[i] += query_t[i] * dpreatt_bth[t2] * scale;", "Symmetric."]
        ], deep: {
          8: { why: "Softmax is not elementwise: every output depends on every input through the denominator. The Jacobian is <code>diag(p) − p pᵀ</code>, which expands to <code>p_i(δ_ij − p_j)</code>. That double loop is the honest implementation.", del: "If you only multiply by <code>p(1−p)</code> (the diagonal), you miss the cross-terms. The gradient is wrong, and the error grows as the distribution becomes less peaked.", py: "softmax_backward: dx = p * (dy - (dy * p).sum(-1, keepdim=True))" },
          13: { why: "The scale is applied to the logits before softmax, so it multiplies the gradient on the way back. It is the same 1/√hs from the forward pass.", del: "Omitting it makes the q/k gradients √hs times too large — a silent learning-rate change that only affects attention.", py: "dq = dk = ... * scale" }
        } },
        { t: "note", k: "warn", title: "Every gradient buffer must be zeroed first", h: "<code>gpt2_zero_grad</code> memsets the parameter gradients and the activation gradients before each backward. Because every backward function uses <code>+=</code>, a stale buffer doubles the gradient. This is the micrograd <code>zero_grad</code> lesson at 124M parameters, and it is just as easy to forget." },
        { t: "table", head: ["op", "forward", "backward", "cost"], rows: [
          ["matmul", "out = inp @ Wᵀ", "dinp = dout @ W; dW = inpᵀ @ dout", "2× forward"],
          ["layernorm", "y = (x−μ)σ⁻¹γ + β", "3 terms + scale", "~3× forward"],
          ["softmax", "p = eᶻ / Σeᶻ", "dz = p ⊙ (dy − Σ dy·p)", "O(T²) per row"],
          ["attention", "softmax(qkᵀ)v", "3 matmuls + softmax Jacobian", "~2× forward"],
          ["gelu", "0.5x(1+tanh(…))", "local derivative × dout", "cheap"],
          ["residual", "out = a + b", "da += dout; db += dout", "free"]
        ] },
        { t: "quiz", q: "Why does the LayerNorm backward have a term proportional to the normalized input?", opts: [
          "Because the input is always positive",
          "Because the variance depends on the square of each deviation, coupling every input to every output",
          "Because the gain is learned",
          "Because the mean is zero"
        ], a: 1, why: "Each output depends on the input through <code>(x_i − μ)/σ</code>. The variance σ² is the average squared deviation over all channels, so changing one input changes σ and therefore every output. The term <code>−x̂ · mean(dnorm · x̂)</code> is that coupling. Dropping it gives a gradient that is only correct when the variance is constant — which it never is." },
        { t: "take", items: [
          "LayerNorm backward: direct, mean, and variance terms, then scale.",
          "Matmul backward is two loops: one for the input, one for the weight and bias.",
          "Softmax backward needs the full Jacobian, not the diagonal.",
          "All gradients accumulate; zero them before every backward."
        ] }
      ]
    },
    {
      id: "training-loop",
      title: "AdamW in C, the dataloader, and the tokenizer",
      sub: "One flat array of parameters, two moment buffers, a step counter, and a random window of tokens.",
      minutes: 24,
      level: "advanced",
      file: "llm.c/train_gpt2.c",
      blocks: [
        { t: "lead", h: "There is no optimizer object. AdamW is a loop over <code>num_parameters</code> floats, reading three arrays and writing two. The dataloader is a random offset into a binary file. The tokenizer is a BPE table loaded from disk." },
        { t: "h2", x: "The update" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 940, lines: [
          ["for (size_t i = 0; i < model->num_parameters; i++) {", "Every parameter, in the flat order of the checkpoint."],
          ["    float param = model->params_memory[i];", "The current value."],
          ["    float grad = model->grads_memory[i];", "The accumulated gradient."],
          ["", ""],
          ["    float m = beta1 * model->m_memory[i] + (1.0f - beta1) * grad;", "First moment: an exponential moving average of the gradient."],
          ["    float v = beta2 * model->v_memory[i] + (1.0f - beta2) * grad * grad;", "Second moment: an EMA of the squared gradient."],
          ["    float m_hat = m / (1.0f - powf(beta1, t));", "Bias correction. <code>t</code> starts at 1."],
          ["    float v_hat = v / (1.0f - powf(beta2, t));", ""],
          ["", ""],
          ["    model->m_memory[i] = m;", "Store the uncorrected moments."],
          ["    model->v_memory[i] = v;", ""],
          ["    model->params_memory[i] -= learning_rate * (m_hat / (sqrtf(v_hat) + eps) + weight_decay * param);", "The update. Decay is inside the parentheses, decoupled from the adaptive denominator."],
          ["}", ""]
        ], deep: {
          6: { why: "<code>powf(beta1, t)</code> is recomputed for every parameter — wasteful but simple. In a fused implementation it is hoisted out of the loop. The value depends only on the step, not on i.", del: "Without the correction, the first step is <code>(1−β₁)</code> times too small and the second is still biased. Training starts slowly and the schedule is effectively wrong for the first few hundred steps.", py: "m_hat = m / (1 - beta1**t); v_hat = v / (1 - beta2**t)" },
          11: { why: "The decay term is added to the normalized gradient, both scaled by the learning rate. It is a separate force pulling the parameter toward zero, not an L2 penalty inside the gradient.", del: "If you add <code>weight_decay * param</code> to <code>grad</code> before the moment update, you get Adam with L2, which behaves differently: the decay is scaled by the adaptive denominator and interacts with v.", py: "p -= lr * (m_hat/(sqrt(v_hat)+eps) + wd*p)" }
        } },
        { t: "h2", x: "The loop" },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 1130, lines: [
          ["dataloader_next_batch(&train_loader);", "Fill inputs and targets with a random window."],
          ["gpt2_forward(&model, train_loader.inputs, train_loader.targets, B, T);", "Forward. The mean loss is stored on the model."],
          ["gpt2_zero_grad(&model);", "Clear every gradient buffer before the backward."],
          ["gpt2_backward(&model);", "The hand-written reverse pass."],
          ["gpt2_update(&model, 1e-4f, 0.9f, 0.999f, 1e-8f, 0.0f, step+1);", "lr, β₁, β₂, ε, weight decay, step. <b>No gradient clipping</b> in the reference."],
          ["", ""],
          ["printf(\"step %d: train loss %f\", step, model.mean_loss);", "The only diagnostic."]
        ], deep: {
          4: { why: "The reference uses a tiny learning rate (1e-4) and no clipping because it runs for a few steps on a tiny batch. A real training run needs warmup, clipping, and a schedule, as in nanoGPT.", del: "Raising the lr without clipping on this reference will produce NaN within a few steps. The reference is a correctness demo, not a recipe.", py: "opt.step(); opt.zero_grad()" }
        } },
        { t: "h2", x: "The dataloader" },
        { t: "p", h: "llm.c's <code>DataLoader</code> holds a memory-mapped token file, a batch size, a sequence length, and a position. <code>dataloader_next_batch</code> picks a random offset, copies <code>B*T</code> tokens into <code>inputs</code> and the shifted window into <code>targets</code>. There is no shuffling, no epoch, no sampler — just random access into a flat array." },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 1080, lines: [
          ["dataloader_init(&train_loader, train_tokens, B, T, 0, 1, 1);", "Path, batch, time, process rank, num processes, split flag."],
          ["dataloader_init(&val_loader, val_tokens, B, T, 0, 1, 0);", "The validation split."],
          ["printf(\"train dataset num_batches: %zu\", train_loader.num_tokens / (B*T));", "How many non-overlapping batches fit."],
          ["", ""],
          ["// inside the loop", ""],
          ["dataloader_next_batch(&train_loader);", "Advance the cursor; wrap at the end."]
        ], deep: {
          0: { why: "The loader takes the process rank and world size so a multi-GPU run can each read a different slice of the file. The reference passes 0 and 1 — a single process.", del: "Without rank-aware slicing, every process would train on the same tokens. The gradient would be identical and the extra GPUs would add nothing.", py: "DataLoaderLite(B, T, process_rank, num_processes)" }
        } },
        { t: "h2", x: "The tokenizer in C" },
        { t: "p", h: "The reference loads <code>gpt2_tokenizer.bin</code>, a serialized BPE table, and uses it only to decode sampled tokens for the sanity-check printout. Training never tokenizes: the data is already integers. This is the same division as nanoGPT — tokenize once, train on ids." },
        { t: "code", file: "llm.c/train_gpt2.c", lang: "c", start: 1100, lines: [
          ["Tokenizer tokenizer;", "A struct holding the vocabulary and merge table."],
          ["tokenizer_init(&tokenizer, \"gpt2_tokenizer.bin\");", "Load from disk. If it fails, the code falls back to printing ids."],
          ["const char* token_str = tokenizer_decode(&tokenizer, next_token);", "Bytes for one id."],
          ["safe_printf(token_str);", "A printf that cannot be tricked by format specifiers in model output."],
          ["", ""],
          ["// sampling", ""],
          ["float coin = random_f32(&rng_state);", "One uniform draw."],
          ["int next_token = sample_mult(probs, model.config.vocab_size, coin);", "Inverse-CDF sampling from the probability vector."]
        ], deep: {
          3: { why: "Sampled text can contain <code>%s</code> or <code>%n</code>. Passing it directly to <code>printf</code> is a format-string vulnerability. <code>safe_printf</code> writes characters, not formats.", del: "A model that outputs a format specifier could crash the process or, in the worst case, write to memory. This is a real security issue when the output is untrusted.", py: "print(decode(ids))  # Python's print has no format-string surface" }
        } },
        { t: "table", head: ["component", "llm.c", "nanoGPT", "difference"], rows: [
          ["optimizer", "manual loop over floats", "torch.optim.AdamW", "same math, no autograd"],
          ["precision", "fp32 reference", "bf16 autocast", "CUDA stages add bf16"],
          ["clipping", "none", "global norm 1.0", "reference is a demo"],
          ["schedule", "constant 1e-4", "cosine + warmup", "reference is a demo"],
          ["dataloader", "random window", "memmap + random window", "same idea"],
          ["tokenizer", "serialized BPE table", "tiktoken / meta.pkl", "same ids"]
        ] },
        { t: "widget", id: "adam", title: "The update, one parameter at a time", desc: "The exact arithmetic from <code>gpt2_update</code>. Set weight decay to zero and constant gradient to see the bias-corrected step settle at lr.", cfg: {} },
        { t: "quiz", q: "Why is <code>step+1</code> passed to <code>gpt2_update</code> rather than <code>step</code>?", opts: [
          "Because C arrays are zero-indexed",
          "Because the bias correction divides by <code>1 − β^t</code>, which must be zero-free at the first step",
          "Because the learning rate is scheduled",
          "Because AdamW counts from one in the paper"
        ], a: 1, why: "At t=0, <code>1−β^0 = 0</code> and the correction divides by zero. The first update must use t=1. The loop's <code>step</code> variable starts at 0 (for logging), so the optimizer is given <code>step+1</code>. This is a one-line detail that produces NaN if missed — and it is exactly the kind of thing the reference implementation exists to get right." },
        { t: "take", items: [
          "AdamW is a loop over a flat parameter array with two moment buffers.",
          "Bias correction needs t starting at 1.",
          "The dataloader is random access into a token file; no epochs.",
          "The C tokenizer only decodes samples; training uses pre-tokenized ids.",
          "The reference omits clipping and schedules; it is a correctness demo."
        ] }
      ]
    },
    {
      id: "cuda-kernels",
      title: "The CUDA path: blocks, threads, and tiling",
      sub: "How the same matmul becomes a grid of thread blocks, why shared memory matters, and what the five stages actually optimize.",
      minutes: 26,
      level: "advanced",
      file: "llm.c/train_gpt2.cu",
      blocks: [
        { t: "lead", h: "A CPU matmul loops over rows and columns one at a time. A GPU runs thousands of threads that each compute one output element, and the art is arranging them so that memory traffic does not dwarf the arithmetic. llm.c's CUDA path is that arrangement, validated against the C reference." },
        { t: "h2", x: "The launch" },
        { t: "code", file: "llm.c/train_gpt2.cu", lang: "c", start: 1, lines: [
          ["// schematic of the kernel structure; see llm.c for the exact code", ""],
          ["matmul_forward_kernel<<<grid, block>>>(out, inp, weight, bias, B, T, C, OC);", "A launch: <code>grid</code> blocks, <code>block</code> threads each. The triple chevrons are CUDA's launch syntax."],
          ["", ""],
          ["// grid: one block per tile of the output", ""],
          ["dim3 block(TILE_SIZE, TILE_SIZE);", "A 2D block: 16×16 = 256 threads is a common choice."],
          ["dim3 grid((OC + TILE_SIZE - 1) / TILE_SIZE, (B*T + TILE_SIZE - 1) / TILE_SIZE);", "One block per output tile, rounded up."],
          ["", ""],
          ["__global__ void matmul_forward_kernel(...) {", "Runs on the GPU, one instance per block."],
          ["    __shared__ float tileA[TILE_SIZE][TILE_SIZE];", "Shared memory: visible to every thread in the block."],
          ["    __shared__ float tileB[TILE_SIZE][TILE_SIZE];", "The two tiles needed for this output block."],
          ["    int row = blockIdx.y * TILE_SIZE + threadIdx.y;", "This thread's output row."],
          ["    int col = blockIdx.x * TILE_SIZE + threadIdx.x;", "This thread's output column."],
          ["    float acc = 0.0f;", "The accumulator lives in a register."],
          ["    for (int k0 = 0; k0 < C; k0 += TILE_SIZE) {", "Walk the reduction dimension one tile at a time."],
          ["        tileA[threadIdx.y][threadIdx.x] = inp[row * C + k0 + threadIdx.x];", "Cooperative load: each thread loads one element."],
          ["        tileB[threadIdx.y][threadIdx.x] = weight[col * C + k0 + threadIdx.y];", ""],
          ["        __syncthreads();", "Every thread must see the full tiles before multiplying."],
          ["        for (int k = 0; k < TILE_SIZE; k++) acc += tileA[threadIdx.y][k] * tileB[k][threadIdx.x];", "The inner tile matmul."],
          ["        __syncthreads();", "Before overwriting the tiles for the next k0."],
          ["    }", ""],
          ["    out[row * OC + col] = acc + (bias ? bias[col] : 0.0f);", "One write per thread."],
          ["}", ""]
        ], deep: {
          8: { why: "Each element of A is reused TILE_SIZE times within the block. Loading it once into shared memory instead of once per thread cuts global memory traffic by a factor of TILE_SIZE.", del: "Without shared memory, each thread reads its own row and column from global memory. The arithmetic is the same, but the kernel becomes memory-bound and runs several times slower.", py: "# PyTorch calls cuBLAS, which uses the same tiling strategy" },
          14: { why: "<code>__syncthreads()</code> is a barrier: no thread proceeds until all have finished loading. Without it, some threads would multiply against a half-written tile.", del: "A missing barrier produces wrong results only sometimes — a race that depends on scheduling. It is the hardest class of GPU bug to reproduce.", py: "# no Python equivalent; this is the hardware model" }
        } },
        { t: "h2", x: "Why the five stages exist" },
        { t: "p", h: "The first CUDA version is a direct translation of the C loops: one thread per output element, no tiling, fp32. It is already faster than the CPU because of parallelism, and it is the correctness baseline. Each subsequent stage removes a bottleneck: bf16 doubles the arithmetic throughput on Tensor Cores; fusing layernorm/gelu/residual removes memory round-trips; flash attention removes the T² materialization. Only after all of that does a custom matmul with shared memory make sense." },
        { t: "table", head: ["stage", "bottleneck removed", "expected gain", "risk"], rows: [
          ["naive CUDA", "serial CPU execution", "10–50×", "none — same math"],
          ["bf16", "fp32 throughput", "~2× on Tensor Cores", "precision loss"],
          ["fused elementwise", "memory round-trips", "10–30%", "reordering changes rounding"],
          ["flash attention", "T² memory", "2–4× at long T", "complex indexing"],
          ["tiled matmul", "global memory traffic", "2–5× on large shapes", "shared-memory bugs"]
        ] },
        { t: "widget", id: "tile", title: "Tiled matmul", desc: "Pick a tile of C. The highlighted row-block of A and column-block of B are exactly what one block loads into shared memory. The reuse ratio is why the tile exists.", cfg: {} },
        { t: "h2", x: "What to measure" },
        { t: "p", h: "FLOPs utilization, not wall-clock alone. A kernel that runs in 10 ms on a shape that should take 1 ms is 10% efficient, and a faster GPU will not fix it. llm.c's README reports MFU for each stage; the reference fp32 is a few percent, and the tuned kernels approach 50% on an A100. If your kernel is at 5%, the bottleneck is memory or launch overhead, not arithmetic." },
        { t: "note", k: "warn", title: "Correctness before speed, every time", h: "Run the CUDA kernel on a small case and compare every output against the C reference. Then compare gradients. A kernel that is 20% faster and 1e-3 wrong will train a model that looks fine for a thousand steps and then diverges. The reference exists so that 'wrong' is detectable at all." },
        { t: "quiz", q: "Why does a tiled matmul load A and B into shared memory instead of reading them directly?", opts: [
          "Because shared memory is larger than global memory",
          "Because each tile element is reused many times, and shared memory is orders of magnitude faster than global memory",
          "Because CUDA requires it",
          "Because it reduces the FLOP count"
        ], a: 1, why: "Tiling does not reduce the arithmetic; it reduces the <i>memory traffic per FLOP</i>. A tile of A is used by every thread in the block, so loading it once into shared memory replaces many global loads. Shared memory bandwidth is roughly 10–100× higher, which is why a memory-bound naive kernel becomes compute-bound after tiling." },
        { t: "take", items: [
          "A kernel launch is a grid of blocks, each with a block of threads.",
          "Shared memory holds the tiles; <code>__syncthreads()</code> makes them safe to read.",
          "Each stage removes a different bottleneck; keep a reference to check against.",
          "Measure MFU, not just milliseconds.",
          "Tiling reduces memory traffic, not FLOPs."
        ] }
      ]
    }
  ]
});
