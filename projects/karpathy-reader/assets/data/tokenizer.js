/* Module 5 — tokenizers. Text to integers, byte by byte. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "tokenizer",
  n: 5,
  title: "Tokenizers / BPE",
  repo: "karpathy/minbpe",
  repoUrl: "https://github.com/karpathy/minbpe",
  blurb: "The model eats integers. Byte-level BPE decides which integers — and the decision constrains everything downstream.",
  lessons: [
    {
      id: "why-tokenizers",
      title: "Why tokenizers exist",
      sub: "Text and integers, vocabulary size, and the three-way trade between sequence length, vocabulary, and generalization.",
      minutes: 18,
      level: "core",
      file: "minbpe/README.md",
      blocks: [
        { t: "lead", h: "A neural network cannot eat a string. It eats integers, and the mapping from text to integers is not neutral: it decides how long the sequence is, how large the embedding table is, and what the model can see in one step." },
        { t: "h2", x: "The three-way trade" },
        { t: "p", h: "Suppose you want to represent English text as integers. At one extreme, one integer per character: a 26-ish symbol vocabulary, but a 1,000-word document becomes ~5,000 tokens. At the other, one integer per word: a 50,000+ vocabulary, but any typo, name, or new word is out of vocabulary. BPE is the compromise: frequent strings get their own ids, rare strings fall back to smaller pieces, and the vocabulary is a fixed size you choose." },
        { t: "table", head: ["scheme", "vocab", "tokens for 'tokenization'", "unknown words"], rows: [
          ["characters", "~70", "14 tokens", "none — every char is known"],
          ["words", "100k+", "1 token", "every unseen word is UNK"],
          ["bytes", "256", "19 tokens (UTF-8)", "none"],
          ["byte-level BPE", "50,257 (GPT-2)", "2 tokens", "none — falls back to bytes"]
        ] },
        { t: "p", h: "The sequence length is the cost that compounds. Attention is O(T²); a 4× longer sequence is 16× more attention compute. So a larger vocabulary buys shorter sequences, up to the point where the embedding table and the output softmax dominate the parameter budget. GPT-2's 50,257 is a compromise, not an optimum." },
        { t: "note", k: "insight", title: "The tokenizer is part of the model", h: "Change the vocabulary and every token id changes. You cannot load GPT-2 weights into a model with a different tokenizer, even if the architecture is identical. The tokenizer ships with the checkpoint; it is not preprocessing you can swap at will." },
        { t: "h2", x: "What a token actually represents" },
        { t: "p", h: "In GPT-2's vocabulary, <code> the</code> (with a leading space) is one token; <code>token</code>, <code>ization</code> are two. The leading space matters: the tokenizer is sensitive to whitespace because whitespace is part of the byte stream. A model can learn that a word at the start of a sentence and the same word after a space are different tokens, which is both a bug and a feature." },
        { t: "code", file: "minbpe/gpt2.py", lang: "python", start: 1, lines: [
          ["import tiktoken", "OpenAI's tokenizer library, which implements GPT-2's BPE in Rust."],
          ["enc = tiktoken.get_encoding('gpt2')", "The 50,257-token vocabulary used by GPT-2 and nanoGPT."],
          ["ids = enc.encode('hello world')", "[31373, 995] — two tokens, not eleven characters."],
          ["print(enc.decode(ids))", "'hello world'. Decoding is exact for valid ids."],
          ["print(len(enc.encode('hello world')))", "2. The leading space is folded into the second token."]
        ], deep: {
          2: { why: "The GPT-2 vocabulary is a byte-level BPE model trained once and frozen. Every downstream model that uses it inherits its segmentation — including its biases about what counts as a word.", del: "You could train your own BPE, but then every pretrained checkpoint becomes incompatible. The vocabulary is the interface.", py: "enc = tiktoken.get_encoding('gpt2')" }
        } },
        { t: "h2", x: "The failure modes" },
        { t: "ul", items: [
          "<b>Arithmetic.</b> '1234 + 5678' may be split into pieces that do not align with digits, making column arithmetic harder to learn.",
          "<b>Unicode.</b> An emoji may be 4 bytes and several tokens; a rare script may be almost entirely byte fallbacks.",
          "<b>Whitespace.</b> 'hello' and ' hello' are different tokens; trailing spaces are their own tokens.",
          "<b>Languages.</b> A vocabulary trained mostly on English is inefficient on other languages: more tokens per word, more compute, worse performance at the same context length.",
          "<b>Glitch tokens.</b> Some ids are nearly never used in training; prompting with them produces bizarre behavior."
        ] },
        { t: "p", h: "None of these are bugs in BPE. They are consequences of optimizing a fixed vocabulary for the average case of a particular corpus. The rest of this module shows exactly how that optimization works, so the consequences stop being mysterious." },
        { t: "quiz", q: "Why not use a vocabulary of every possible word?", opts: [
          "Because PyTorch limits vocabularies to 50,257",
          "Because the vocabulary would be huge, sparse, and unable to represent unseen words",
          "Because word tokenizers cannot handle punctuation",
          "Because attention requires a power-of-two vocabulary"
        ], a: 1, why: "A word-level vocabulary over English might need hundreds of thousands of entries, most occurring a handful of times. The embedding table and output softmax scale with vocabulary size, and rare rows receive almost no gradient. Any typo, name, or new word is out of vocabulary. Byte-level BPE avoids all three problems by making the vocabulary finite and the fallback universal." },
        { t: "take", items: [
          "The tokenizer maps text to integers and is part of the checkpoint, not preprocessing.",
          "Larger vocabularies shorten sequences but grow the embedding and softmax.",
          "Byte-level BPE has no unknown tokens: everything falls back to bytes.",
          "Whitespace, Unicode and language coverage are modeling consequences, not bugs."
        ] }
      ]
    },
    {
      id: "utf8-bytes",
      title: "UTF-8: text is bytes",
      sub: "Code points, encodings, and why a byte-level tokenizer can never fail on unseen text.",
      minutes: 16,
      level: "core",
      file: "minbpe/base.py",
      blocks: [
        { t: "lead", h: "A Python string is a sequence of code points. A file is a sequence of bytes. UTF-8 is the mapping between them, and it is the reason a tokenizer can be both universal and finite." },
        { t: "h2", x: "Code points are not bytes" },
        { t: "p", h: "The character <code>é</code> is code point U+00E9. In UTF-8 it is two bytes: <code>0xC3 0xA9</code>. The emoji <code>🌍</code> is U+1F30D, four bytes: <code>0xF0 0x9F 0x8C 0x8D</code>. ASCII is the happy case where one code point is one byte, and it is the only case where slicing a string at an arbitrary index is safe." },
        { t: "widget", id: "utf8", title: "Text is bytes", desc: "Type anything and see the code points, the UTF-8 bytes, and where they diverge. The byte strip at the top is what a byte-level tokenizer actually sees.", cfg: {} },
        { t: "code", file: "minbpe/base.py", lang: "python", start: 1, lines: [
          ["text = 'héllo 🌍'", "Seven code points (the emoji is one), but not seven bytes."],
          ["b = text.encode('utf-8')", "The canonical byte representation."],
          ["print(list(b))", "[104, 195, 169, 108, 108, 111, 32, 240, 159, 140, 141] — 11 integers in [0,255]."],
          ["print(len(text), len(b))", "7 and 11. The two lengths are different, and that difference is the whole point."],
          ["print(b.decode('utf-8'))", "'héllo 🌍'. Round-trip is exact for valid UTF-8."]
        ], deep: {
          2: { why: "Every byte is in [0, 255]. A vocabulary of 256 byte tokens is therefore complete: any Unicode string, any binary file, any language can be represented without a fallback symbol.", del: "If you tokenized code points instead of bytes, you would need a vocabulary of 1.1 million entries to cover Unicode, and unseen code points would still be out of vocabulary.", py: "b = text.encode('utf-8')" }
        } },
        { t: "h2", x: "Why byte-level BPE never says UNK" },
        { t: "p", h: "BPE training starts from the 256 byte values and repeatedly merges the most frequent adjacent pair into a new token. Every possible input is already representable at step zero. Training only decides which pairs get their own ids; it can never remove the byte fallback. This is the property that makes GPT-2's tokenizer safe on arbitrary text — code, emoji, obscure scripts — and it is why minbpe's <code>BasicTokenizer.train</code> asserts <code>vocab_size &gt;= 256</code>." },
        { t: "table", head: ["character", "code point", "UTF-8 bytes", "tokens in GPT-2 (before merges)"], rows: [
          ["a", "U+0061", "1", "1"],
          ["é", "U+00E9", "2", "2"],
          ["日", "U+65E5", "3", "3"],
          ["🌍", "U+1F30D", "4", "4"],
          ["👩‍💻", "U+1F469 U+200D U+1F4BB", "11", "11"]
        ], caption: "The ZWJ sequence is three code points and eleven bytes; it may be one visible glyph." },
        { t: "note", k: "warn", title: "A token boundary can split a character", h: "Because merges operate on bytes, a token can end in the middle of a multi-byte character. Decoding the byte stream as a whole is still correct; decoding each token independently is not. This is why <code>decode</code> joins bytes first and calls <code>.decode('utf-8')</code> once, and why <code>errors='replace'</code> is used as a safety net." },
        { t: "quiz", q: "How many byte tokens does a byte-level BPE tokenizer start with?", opts: ["26", "256", "1,114,112", "50,257"], a: 1, why: "One token for each possible byte value, 0–255. That is the complete alphabet from which every UTF-8 string is built. The trained vocabulary adds merges on top; the base 256 are always present, which is why there is no unknown-token case." },
        { t: "take", items: [
          "Code points and bytes are different; UTF-8 is the mapping.",
          "ASCII is one byte per character; everything else is 2–4 bytes.",
          "Byte-level BPE starts from 256 symbols and can represent any string.",
          "Decode the whole byte stream, not individual tokens."
        ] }
      ]
    },
    {
      id: "bpe-training",
      title: "BPE training, line by line",
      sub: "Count pairs, merge the most frequent, mint a new id, replace. Seventy lines of Python that produce a vocabulary.",
      minutes: 26,
      level: "core",
      file: "minbpe/basic.py",
      blocks: [
        { t: "lead", h: "BPE is a compression algorithm repurposed as a tokenizer. It has no notion of words or grammar. It repeatedly replaces the most common adjacent pair of symbols with a new symbol, and the sequence of merges becomes the vocabulary." },
        { t: "code", file: "minbpe/basic.py", lang: "python", start: 16, lines: [
          ["def train(self, text, vocab_size, verbose=False):", "Train on a corpus, target a vocabulary size."],
          ["    assert vocab_size >= 256", "The 256 byte tokens are the floor; below that there is no complete representation."],
          ["    num_merges = vocab_size - 256", "Every merge adds exactly one token."],
          ["", ""],
          ["    text_bytes = text.encode('utf-8')", "The corpus as bytes."],
          ["    ids = list(text_bytes)", "A list of integers in [0,255]. Note: one flat list, not a list of words."],
          ["", ""],
          ["    merges = {}", "The learned rules: (left, right) → new_id. This is what encode uses."],
          ["    vocab = {idx: bytes([idx]) for idx in range(256)}", "The inverse: id → the bytes it represents. This is what decode uses."],
          ["", ""],
          ["    for i in range(num_merges):", "One merge per iteration."],
          ["        stats = get_stats(ids)", "Count every adjacent pair in the entire corpus."],
          ["        pair = max(stats, key=stats.get)", "The most frequent pair. Ties are broken by dict order, which is insertion order — deterministic for a given corpus."],
          ["        idx = 256 + i", "The new token id. 256 for the first merge, 257 for the next, and so on."],
          ["        ids = merge(ids, pair, idx)", "Replace every non-overlapping occurrence of the pair with the new id."],
          ["        merges[pair] = idx", "Record the rule, in the order learned."],
          ["        vocab[idx] = vocab[pair[0]] + vocab[pair[1]]", "The new token's bytes are the concatenation of its parts."],
          ["        if verbose:", "Print the merge for inspection."],
          ["            print(f'merge {i+1}/{num_merges}: {pair} -> {idx} ({vocab[idx]}) had {stats[pair]} occurrences')", "The count is the number of occurrences <b>before</b> this merge."]
        ], deep: {
          11: { why: "The most frequent pair is the one that saves the most symbols. If a pair occurs 5,000 times, merging it shortens the corpus by 5,000 symbols in one step. Greedy is not globally optimal, but it is fast and works well.", del: "Merging a rare pair wastes a vocabulary slot on something the model will rarely see. The tokenizer would spend its capacity on noise.", py: "# tiktoken's trainer is a highly optimized C/Rust implementation of the same loop" },
          14: { why: "The new id is always <code>256 + i</code>, so the merge order is encoded in the id itself. Encoding can then compare merge indices numerically: a lower id means an earlier merge, which must be applied first.", del: "If ids were assigned arbitrarily, encode would need a separate ordering table. The arithmetic identity is what makes the 'lowest merge index' rule possible.", py: "idx = 256 + i" },
          16: { why: "It is a concatenation, not a hash. This is why decode can be a simple join: every token's bytes are defined recursively down to the original bytes.", del: "Without the bytes mapping, decode would have to re-run the merges or store a separate table. Concatenation makes decoding O(n).", py: "vocab[idx] = vocab[pair[0]] + vocab[pair[1]]" }
        } },
        { t: "h2", x: "The two helpers" },
        { t: "code", file: "minbpe/base.py", lang: "python", start: 1, lines: [
          ["def get_stats(ids, counts=None):", "Count adjacent pairs. The optional <code>counts</code> argument lets callers accumulate across sequences."],
          ["    counts = {} if counts is None else counts", "A dict keyed by <code>(int, int)</code>."],
          ["    for pair in zip(ids, ids[1:]):", "The sliding window again. No padding, no tokens; just adjacent pairs."],
          ["        counts[pair] = counts.get(pair, 0) + 1", ""],
          ["    return counts", ""],
          ["", ""],
          ["def merge(ids, pair, idx):", "Replace a pair with a new id, left to right, non-overlapping."],
          ["    newids = []", ""],
          ["    i = 0", "Manual index because the step can be 2."],
          ["    while i < len(ids):", ""],
          ["        if ids[i] == pair[0] and i < len(ids) - 1 and ids[i+1] == pair[1]:", "Both bounds checked. The <code>i &lt; len-1</code> guard is easy to forget."],
          ["            newids.append(idx)", "Emit the merged token."],
          ["            i += 2", "Skip both inputs."],
          ["        else:", ""],
          ["            newids.append(ids[i])", "Emit unchanged."],
          ["            i += 1", "Advance one."],
          ["    return newids", ""]
        ], deep: {
          9: { why: "The loop must not merge overlapping occurrences. In 'aaa' with pair (a,a), the correct merge produces [aa, a], not [aa, aa] (which would consume three a's twice). The <code>i += 2</code> enforces non-overlap.", del: "With <code>i += 1</code>, the output would double-count and the token stream would no longer be a lossless encoding of the input.", py: "while i < len(ids): ..." }
        } },
        { t: "h2", x: "Watch it happen" },
        { t: "widget", id: "bpe", title: "Train BPE on your own string", desc: "Type a corpus, merge the most frequent pair, watch the ids collapse. The probe at the bottom encodes with the merges learned so far — in merge order, which is the subtle part.", cfg: {} },
        { t: "p", h: "For the classic example <code>aaabdaaabac</code>, the first merge is <code>(97,97) → 256</code> ('aa'), because that pair occurs four times. The sequence becomes <code>[256, 97, 98, 100, 256, 97, 98, 97, 99]</code>. The next most frequent pair involves the new token, which is how BPE builds longer and longer units. After a few merges, the corpus is a handful of ids — a compression ratio, achieved by spending vocabulary." },
        { t: "note", k: "insight", title: "The vocabulary is a compression codebook", h: "BPE is not learning morphology or grammar. It is minimizing description length on the training corpus, greedily. The fact that the resulting tokens often look like morphemes ('ing', 'tion') is a side effect of those strings being frequent, not evidence that the algorithm understands language." },
        { t: "quiz", q: "Why does <code>train</code> assert <code>vocab_size &gt;= 256</code>?", opts: [
          "Because byte values are 0–255 and every one must be representable",
          "Because GPT-2 uses 256 as a minimum",
          "Because the merge loop needs at least 256 iterations to converge",
          "Because Python cannot store fewer than 256 dictionary keys"
        ], a: 0, why: "The base vocabulary is the 256 possible byte values. If the target vocabulary is below 256, some bytes have no id and the tokenizer cannot represent arbitrary text losslessly. The 256 is not a convention or a hyperparameter; it is the size of the alphabet." },
        { t: "take", items: [
          "BPE starts from 256 bytes and performs <code>vocab_size − 256</code> merges.",
          "Each merge replaces the most frequent adjacent pair with a new id.",
          "Ids are assigned in merge order, which encode later relies on.",
          "The vocabulary is built by concatenating the bytes of the merged pair.",
          "Greedy compression, not linguistic understanding."
        ] }
      ]
    },
    {
      id: "encode-decode",
      title: "Encode and decode, line by line",
      sub: "The lowest-merge-index rule, the recursive application, and the round-trip that must hold for every string.",
      minutes: 22,
      level: "core",
      file: "minbpe/basic.py",
      blocks: [
        { t: "lead", h: "Training learns a set of merges. Encoding has to apply them in the right order to new text. The rule is not 'merge the most frequent pair' — the frequencies of the new text are irrelevant. It is 'apply the earliest-learned merge that is still present', repeatedly." },
        { t: "code", file: "minbpe/basic.py", lang: "python", start: 52, lines: [
          ["def encode(self, text):", "Text in, ids out."],
          ["    text_bytes = text.encode('utf-8')", "Bytes, exactly as in training."],
          ["    ids = list(text_bytes)", "Start from the byte sequence."],
          ["    while len(ids) >= 2:", "Stop when there is nothing left to merge."],
          ["        stats = get_stats(ids)", "Count pairs <b>in this text</b>. These counts are only used to enumerate candidates, not to rank them."],
          ["        pair = min(stats, key=lambda p: self.merges.get(p, float('inf')))", "The pair with the smallest merge index. Unseen pairs map to infinity and are never chosen."],
          ["        if pair not in self.merges:", "The chosen pair is not in the merge table."],
          ["            break", "Nothing else can be merged. This is the termination condition."],
          ["        idx = self.merges[pair]", "The token id for that pair."],
          ["        ids = merge(ids, pair, idx)", "Replace all non-overlapping occurrences."],
          ["    return ids", ""]
        ], deep: {
          5: { why: "The merge table is ordered by when each rule was learned. Applying an earlier rule first is necessary because later rules may depend on tokens created by earlier ones. Ranking by frequency in the new text would apply rules out of order and produce a different, invalid segmentation.", del: "If you merged the most frequent pair in the input instead, the same text would tokenize differently depending on its content, and the model's learned token statistics would not match. Decoding might still work, but the model would see OOD ids.", py: "pair = min(stats, key=lambda p: self.merges.get(p, float('inf')))" },
          7: { why: "The break is the only way out of the loop other than exhausting pairs. When every remaining pair is unseen, <code>min</code> returns an arbitrary first pair (all keys compare equal at infinity), so the explicit membership check is required.", del: "Without the break, the loop would merge an unseen pair with a <code>None</code> id or raise a KeyError. The comment in the source calls this out explicitly.", py: "if pair not in merges: break" }
        } },
        { t: "code", file: "minbpe/basic.py", lang: "python", start: 62, lines: [
          ["def decode(self, ids):", "Ids in, text out."],
          ["    text_bytes = b''.join(self.vocab[idx] for idx in ids)", "Concatenate the byte strings. Every id, including merged ones, maps to a byte sequence."],
          ["    text = text_bytes.decode('utf-8', errors='replace')", "Decode once, at the end. <code>replace</code> is a safety net for invalid sequences."],
          ["    return text", ""]
        ], deep: {
          1: { why: "Decoding is a join, not an inverse merge. The vocabulary already stores the bytes, so there is nothing to search. This is why BPE decoding is fast and why it can be exact.", del: "If you tried to invert the merges, you would need to know which occurrences were merged, which the ids no longer record. The byte table is the only reliable inverse.", py: "b''.join(vocab[i] for i in ids).decode('utf-8')" },
          2: { why: "The <code>errors='replace'</code> is for robustness, not correctness: a valid token stream decodes exactly. It prevents a crash if a caller passes ids that do not form valid UTF-8, e.g. a truncated sequence.", del: "Strict decoding would raise on a single bad byte. In a sampling loop, one malformed token would crash the whole generation instead of showing a replacement character.", py: "text_bytes.decode('utf-8', errors='replace')" }
        } },
        { t: "h2", x: "The round-trip invariant" },
        { t: "p", h: "For every string s, <code>decode(encode(s)) == s</code>. This is the tokenizer's only hard requirement. It must hold for ASCII, emoji, invalid-looking byte sequences, and the empty string. A tokenizer that fails it is not a tokenizer; it is a lossy transform, and the model's training data no longer matches its inputs." },
        { t: "code", file: "minbpe/tests.py", lang: "python", start: 1, lines: [
          ["for text in ['', 'a', 'hello world', 'héllo 🌍', '日本語', '👩‍💻', '\\x00\\x01']:", "Cover the edge cases: empty, ASCII, multi-byte, ZWJ, control bytes."],
          ["    ids = enc.encode(text)", "Encode."],
          ["    assert enc.decode(ids) == text, (text, ids)", "The invariant. If it fails, the merge table and the vocab disagree."],
          ["print('ok')", "A tokenizer is correct before it is good."]
        ], deep: {
          2: { why: "The round-trip test catches the two classic bugs: a merge table that references ids not in the vocab, and a decode that concatenates in the wrong order. Both can pass a casual eyeball test on 'hello world'.", del: "Without this test, you discover the bug when the model generates a replacement character in the middle of a sentence and you cannot tell whether it is the model or the tokenizer.", py: "assert decode(encode(s)) == s" }
        } },
        { t: "note", k: "warn", title: "Encoding is not recursively re-tokenizing", h: "A common misconception is that encode applies merges recursively to the original string. It applies them iteratively to the <i>current</i> id list: each merge can create tokens that enable a later merge. The loop is the recursion, flattened. The <code>while</code> is not an optimization; it is the algorithm." },
        { t: "quiz", q: "Why does encode choose the pair with the lowest merge index rather than the most frequent pair in the input?", opts: [
          "Because it is faster",
          "Because merges must be applied in the order they were learned; later merges may depend on tokens created by earlier ones",
          "Because the most frequent pair is always unseen",
          "Because Python's min is faster than max"
        ], a: 1, why: "The merge table is a sequence of rules, not a set of independent substitutions. Rule 3 may operate on a token created by rule 1. Applying rule 3 first would leave rule 1 with nothing to merge, and the resulting segmentation would never appear in training. Ranking by the input's frequencies would also make the same string tokenize differently depending on context — the model would see ids it was never trained on." },
        { t: "take", items: [
          "Encode repeatedly applies the earliest merge present in the current ids.",
          "Unseen pairs are never merged; the membership check terminates the loop.",
          "Decode is a join of byte strings, then one UTF-8 decode.",
          "Round-trip equality is the hard requirement, including empty and non-ASCII inputs."
        ] }
      ]
    },
    {
      id: "regex-chunking",
      title: "Regex chunking: the pattern before BPE",
      sub: "GPT-2's split rule, contractions, whitespace, and why BPE is applied to chunks rather than the whole string.",
      minutes: 24,
      level: "advanced",
      file: "minbpe/regex.py",
      blocks: [
        { t: "lead", h: "Basic BPE sees a flat byte stream. GPT-2 does not: it first splits text with a regular expression, then applies BPE within each chunk. The split is a prior about what should never be merged across — and it fixes real pathologies." },
        { t: "h2", x: "The problem with a flat stream" },
        { t: "p", h: "If BPE sees the whole string, it can learn a merge that spans a word boundary. 'the cat' might become one token if it appears often enough, and then 'the dog' is two tokens with a different segmentation of 'the'. Worse, whitespace merges make tokenization depend on arbitrary line breaks. The regex split makes the chunk boundaries explicit: letters, numbers, punctuation, and whitespace are handled separately." },
        { t: "code", file: "minbpe/regex.py", lang: "python", start: 7, lines: [
          ["GPT2_SPLIT_PATTERN = r\"\"\"'s|'t|'re|'ve|'m|'ll|'d| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+\"\"\"", "The GPT-2 pattern, with Unicode properties."],
          ["", ""],
          ["# pieces, in order:", ""],
          ["#   's 't 're 've 'm 'll 'd   → contractions stay attached", "The apostrophe forms are split as units, so 'we'll' becomes 'we' + \"'ll\" rather than 'we' + \"'\" + 'll'."],
          ["#    ?\\p{L}+                  → an optional leading space + letters", "A word and its preceding space are one chunk; a word at the start of a line has no space."],
          ["#    ?\\p{N}+                  → an optional leading space + digits", "Numbers are chunked separately, so BPE does not merge a digit into a word."],
          ["#    ?[^\\s\\p{L}\\p{N}]+        → optional space + punctuation", "Runs of punctuation, including emoji, are their own chunk."],
          ["#   \\s+(?!\\S)                 → whitespace not followed by non-space", "Trailing whitespace is its own chunk."],
          ["#   \\s+                       → any remaining whitespace", "A fallback for runs of spaces."]
        ], deep: {
          0: { why: "The pattern is applied before BPE, so merges can never cross a chunk boundary. This is a hard constraint that prevents 'the' from being tokenized differently depending on the following word.", del: "Without the split, the vocabulary learns cross-word merges. Tokenization becomes context-dependent, the same word gets different ids in different sentences, and the model's effective vocabulary fragments.", py: "re.findall(GPT2_SPLIT_PATTERN, text)" }
        } },
        { t: "code", file: "minbpe/regex.py", lang: "python", start: 22, lines: [
          ["class RegexTokenizer(Tokenizer):", "A tokenizer that owns both the pattern and the BPE merges."],
          ["    def __init__(self, pattern=None):", "The pattern can be swapped for GPT-4's."],
          ["        super().__init__()", ""],
          ["        self.pattern = GPT2_SPLIT_PATTERN if pattern is None else pattern", "Defaults to GPT-2 for compatibility."],
          ["        self.compiled_pattern = re.compile(self.pattern)", "Compile once; the tokenizer is called on every document."],
          ["        self.special_tokens = {}", "Special tokens are handled separately, before the split."],
          ["", ""],
          ["    def train(self, text, vocab_size, verbose=False):", "Same as BasicTokenizer, but on chunks."],
          ["        chunks = self.compiled_pattern.findall(text)", "Split first."],
          ["        ids = [list(ch.encode('utf-8')) for ch in chunks]", "One byte list per chunk. They are <b>not</b> concatenated."],
          ["        # ... the same get_stats / merge loop, but stats are accumulated across chunks", "A pair at the end of one chunk and the start of the next is never counted. That is the point."],
          ["", ""],
          ["    def encode(self, text):", "Split, then BPE each chunk independently."],
          ["        chunks = self.compiled_pattern.findall(text)", "The same split."],
          ["        ids = []", "The output is the concatenation of the per-chunk ids."],
          ["        for ch in chunks:", "Each chunk is encoded on its own."],
          ["            ids.extend(self._encode_chunk(ch))", "No merge can cross the boundary."],
          ["        return ids", ""]
        ], deep: {
          9: { why: "Keeping chunks separate during training is essential. If you concatenated the byte lists, the trainer would count a pair spanning the boundary and learn a merge that encode can never apply, because encode also chunks.", del: "The merge table would contain rules that are unreachable during encoding. The vocabulary would be smaller in practice than it appears, and some ids would never be produced.", py: "ids = [list(ch.encode('utf-8')) for ch in chunks]" }
        } },
        { t: "h2", x: "The GPT-4 pattern" },
        { t: "code", file: "minbpe/regex.py", lang: "python", start: 40, lines: [
          ["GPT4_SPLIT_PATTERN = r\"\"\"'(?i:[sdmt]|ll|ve|re)|[^\\r\\n\\p{L}\\p{N}]?+\\p{L}+|\\p{N}{1,3}| ?[^\\s\\p{L}\\p{N}]++[\\r\\n]*|\\s*[\\r\\n]|\\s+(?!\\S)|\\s+\"\"\"", "The pattern used by cl100k_base and o200k_base."],
          ["", ""],
          ["# key differences from GPT-2:", ""],
          ["#   (?i:...)          → case-insensitive contractions: 'S, 'LL, 'Ve", "GPT-2 only matched lowercase contractions."],
          ["#   \\p{N}{1,3}       → numbers in groups of at most 3 digits", "This keeps digit groups small, which helps arithmetic and avoids one token per long number."],
          ["#   [^\\r\\n\\p{L}\\p{N}]?+ → possessive quantifier: optional leading punctuation", "Punctuation attaches to the following word only in specific cases; the possessive avoids backtracking."],
          ["#   \\s*[\\r\\n]        → newlines are their own chunk", "Line structure is preserved."]
        ], deep: {
          2: { why: "Splitting numbers into at most three digits means a long number is a small number of tokens with a consistent decimal structure, rather than one arbitrary token per magnitude. It is a prior that helps arithmetic.", del: "Without digit grouping, '123456' might be one token, '123457' three tokens, and the model sees no consistent structure. Arithmetic becomes much harder to learn.", py: "re.compile(GPT4_SPLIT_PATTERN)" }
        } },
        { t: "note", k: "warn", title: "Chunking is a modeling decision disguised as preprocessing", h: "The pattern determines which strings can ever share a token. GPT-2's choice — words keep their leading space, numbers split from letters — is not the only valid one, and it is one reason the tokenizer behaves poorly on some languages and code. GPT-4's pattern is a patch, not a solution. If you train a tokenizer for a new domain, the split rule is the first thing to reconsider." },
        { t: "quiz", q: "Why must training and encoding use the same regex pattern?", opts: [
          "Because the pattern is stored in the vocabulary",
          "Because merges are learned within chunks; a different split makes some merges unreachable and changes the segmentation",
          "Because Python caches compiled regexes",
          "Because the pattern determines the vocabulary size"
        ], a: 1, why: "The merge table is only meaningful relative to the chunk boundaries it was trained on. A different pattern can expose a pair that was never counted (so it has no merge) or hide a pair that was counted (so the merge exists but is never applied). The result is a valid byte sequence with a segmentation the model was not trained on — usually still decodable, but OOD for the model." },
        { t: "take", items: [
          "GPT-2 splits text with a regex before applying BPE.",
          "The split prevents merges across word, number and punctuation boundaries.",
          "Contractions are kept as units; leading spaces belong to the following word.",
          "GPT-4's pattern splits numbers into groups of ≤3 and handles newlines.",
          "The split rule is a prior about language, not a neutral preprocessing step."
        ] }
      ]
    },
    {
      id: "special-tokens",
      title: "Special tokens, vocabulary extension, and tiktoken",
      sub: "The tokens that are not text, how to add one without breaking the model, and a round-trip exercise you can run.",
      minutes: 20,
      level: "advanced",
      file: "minbpe/gpt2.py",
      blocks: [
        { t: "lead", h: "Every chat model has tokens that do not correspond to any string: end-of-text, begin-of-sequence, role markers. They are ordinary integers with special handling in the tokenizer and, often, in the loss." },
        { t: "h2", x: "What makes a token special" },
        { t: "p", h: "A special token is a string like <code>&lt;|endoftext|&gt;</code> that is mapped to a fixed id and is never split by BPE. In GPT-2 the id is 50,256, the last row of the vocabulary. During training, documents are concatenated and separated by this token; during sampling, it can be used as a prompt or a stop condition. The model learns whatever statistics surround it." },
        { t: "code", file: "minbpe/gpt2.py", lang: "python", start: 30, lines: [
          ["# tiktoken handles special tokens via allowed_special / disallowed_special", ""],
          ["ids = enc.encode('hello <|endoftext|>', allowed_special={'<|endoftext|>'})", "The special string becomes one id, not a sequence of characters."],
          ["print(ids)   # [31373, 220, 50256]", "50256 is the end-of-text token."],
          ["print(enc.decode(ids))", "'hello <|endoftext|>' — decoding restores the literal string."],
          ["", ""],
          ["ids = enc.encode('hello <|endoftext|>', disallowed_special=())", "If you want it treated as ordinary text, disable the special handling."],
          ["print(ids)   # many tokens; the literal characters are encoded normally", ""]
        ], deep: {
          1: { why: "Special tokens are matched <b>before</b> BPE. They are a fixed-string substitution, and the resulting id is never merged with its neighbors.", del: "Without the pre-pass, the string would be split into ordinary characters and the model would never see the single id it was trained to recognize as a document boundary.", py: "enc.encode(text, allowed_special={'<|endoftext|>'})" }
        } },
        { t: "h2", x: "Adding a token to an existing vocabulary" },
        { t: "p", h: "You can append a new token at the end of the vocabulary and resize the embedding table. The old rows keep their meaning; the new row starts random. The model must then be trained on data containing the new token, or the row stays noise. This is standard practice for chat templates, tool-call markers, and domain-specific control symbols." },
        { t: "code", file: "extend_vocab.py", lang: "python", start: 1, lines: [
          ["old_vocab = 50257", "GPT-2's size."],
          ["model.resize_token_embeddings(old_vocab + 1)", "Adds one row to wte and one column to lm_head. The old rows are preserved; the new row is initialized from the mean of the old embeddings (a HuggingFace convention)."],
          ["tokenizer.add_special_tokens({'additional_special_tokens': ['<|tool|>']})", "The tokenizer and the model must agree on the id."],
          ["", ""],
          ["# the new row has no gradient until it appears in training data", ""],
          ["# freeze the old embeddings for a few steps if the new token is rare", "Otherwise the new row's large initial gradient can disturb the shared geometry."]
        ], deep: {
          1: { why: "Resizing preserves the old parameters. The new row has no learned meaning; it is a fresh parameter that will be shaped by whatever context it appears in.", del: "If the tokenizer adds the token but the model is not resized, the id is out of range and the forward pass crashes. If the model is resized but the tokenizer is not, the token is never produced.", py: "model.resize_token_embeddings(len(tokenizer))" }
        } },
        { t: "h2", x: "The round-trip exercise" },
        { t: "p", h: "A tokenizer is trustworthy when it round-trips arbitrary input. Try this with tiktoken, then with minbpe, then with a tokenizer you trained yourself:" },
        { t: "code", file: "roundtrip.py", lang: "python", start: 1, lines: [
          ["import tiktoken", ""],
          ["enc = tiktoken.get_encoding('gpt2')", ""],
          ["texts = ['', 'a', 'hello world', 'héllo 🌍', '日本語', '👩‍💻', '1234 + 5678', '  leading spaces  ']", "Include the empty string, multi-byte characters, a ZWJ emoji, and whitespace."],
          ["for t in texts:", ""],
          ["    ids = enc.encode(t)", ""],
          ["    back = enc.decode(ids)", ""],
          ["    assert back == t, (t, ids, back)", "The invariant."],
          ["    print(len(t), 'chars →', len(ids), 'tokens:', ids)", "Look at the ratio. Non-English text is much less efficient."],
          ["", ""],
          ["# now the same loop with your own BasicTokenizer", "# train it on a corpus first", ""]
        ], deep: {
          6: { why: "Round-trip is necessary but not sufficient. It says the encoding is lossless; it says nothing about whether the segmentation is good for the model. A tokenizer can round-trip perfectly and still be terrible for arithmetic.", del: "If it fails, nothing else matters. Fix the merge table before measuring anything downstream.", py: "assert enc.decode(enc.encode(t)) == t" }
        } },
        { t: "note", k: "insight", title: "The tokenizer is the model's interface to the world", h: "Every capability the model has is mediated by this mapping. A model that seems bad at counting may be seeing '1234' as an arbitrary pair of tokens; a model that seems bad at a language may be spending 3× the tokens per word. When a model fails in a way that looks cognitive, check the tokenization first. It is the cheapest hypothesis to test and often the right one." },
        { t: "quiz", q: "You add a new special token and resize the embeddings, but never train on text containing it. What is the new row?", opts: [
          "A copy of the most similar token",
          "Random (or mean-initialized) and essentially meaningless; its gradient is zero",
          "Zero, which is a valid neutral token",
          "Automatically set to the end-of-text embedding"
        ], a: 1, why: "The row is initialized (often to the mean of the existing embeddings) but never receives a gradient, because the token never appears in the training data. At inference it produces an essentially arbitrary hidden state. This is why vocabulary extension must be followed by fine-tuning on data that actually uses the new token." },
        { t: "take", items: [
          "Special tokens are fixed ids matched before BPE, never split.",
          "GPT-2's end-of-text token is 50,256.",
          "Extending a vocabulary resizes the embeddings; the new row needs training data.",
          "Round-trip tests are necessary but do not measure segmentation quality.",
          "When a model fails oddly, inspect the tokenization first."
        ] }
      ]
    }
  ]
});
