/* Module 1 — micrograd. Reverse-mode autodiff from a scalar to an MLP. */
window.KC = window.KC || {};
(KC.modules = KC.modules || []).push({
  id: "micrograd",
  n: 1,
  title: "micrograd",
  repo: "karpathy/micrograd",
  repoUrl: "https://github.com/karpathy/micrograd",
  blurb: "94 lines that implement reverse-mode autodiff on scalars. Every neural network in the rest of the course is this engine wearing a different shape.",
  lessons: [
    {
      id: "why-autograd",
      title: "Autograd: what it is, and why reverse mode",
      sub: "A computational graph, a scalar loss, and one backward pass that yields every gradient at once. The economics of reverse mode, and the reason micrograd is scalar.",
      minutes: 22,
      level: "core",
      file: "micrograd/engine.py",
      blocks: [
        { t: "lead", h: "Training a network means answering one question repeatedly: for each of its parameters, if I nudge it up, does the loss go up or down, and by how much? Autograd is a mechanical way to answer that question for <i>all</i> parameters at the cost of roughly one extra forward pass." },
        { t: "h2", x: "The graph is the program" },
        { t: "p", h: "Every arithmetic operation on <code>Value</code> objects creates a node. The node stores its result, the operation, and its two inputs. Those records form a directed acyclic graph from the inputs to the output. Forward evaluation fills in the numbers; the graph itself is the record of <i>how</i> they were produced." },
        { t: "widget", id: "autograd", title: "Reverse-mode autodiff, live", desc: "L = (a·b + c)·f. Press Forward to reveal values, then Backward to reveal gradients. The table view shows the actual <code>Value</code> attributes; the topo view shows the order <code>backward()</code> uses.", cfg: {} },
        { t: "p", h: "The key observation is that each node only needs its <i>local</i> derivative: how its output changes with respect to each input, holding the rest fixed. The global derivative is the product of local derivatives along the path. With fan-out, there are several paths, so the contributions are summed." },
        { t: "math", h: "∂L/∂x <span class='op'>=</span> Σ<span class='sub'>paths x→L</span> Π<span class='sub'>edges on path</span> ∂(child)/∂(parent)" },
        { t: "note", k: "insight", title: "Why the sum is automatic", h: "The sum over paths never has to be written down. Each node adds its contribution into its input's <code>.grad</code> with <code>+=</code>. A value used twice is visited twice and the two contributions accumulate. Fan-out is handled by arithmetic, not by graph bookkeeping." },
        { t: "h2", x: "Three ways to get a derivative" },
        { t: "p", h: "It is worth being explicit about the alternatives, because reverse mode is a choice with a cost model." },
        { t: "table", head: ["method", "how", "cost for n params", "problem"], rows: [
          ["numeric", "f(x+h) − f(x−h) over 2h", "<b>2n</b> forward passes", "approximate; h is a compromise"],
          ["forward-mode", "carry a tangent vector through the graph", "<b>n</b> forward passes", "cheap per pass, hopeless when n is 10⁸"],
          ["reverse-mode", "one forward, one backward", "<b>≈ 2</b> passes total", "needs the graph in memory; scalar output only"]
        ] },
        { t: "p", h: "A GPT-2 has 124 million parameters and one scalar loss. Numeric gradients would need 248 million forward passes for a single step. Reverse mode needs two. That asymmetry — many inputs, one output — is the entire reason deep learning is computationally possible." },
        { t: "note", k: "math-note", title: "Why the output must be scalar", h: "Reverse mode computes the gradient of <b>one</b> scalar with respect to everything. If you had a vector output and wanted the full Jacobian, you would need one backward pass per output — at which point forward mode is the better deal. Training always reduces to a scalar (mean loss), so reverse mode wins." },
        { t: "h2", x: "Why micrograd uses scalars" },
        { t: "p", h: "A production autograd engine works on tensors, because a matmul is one node with millions of local derivatives packed into a matrix. micrograd deliberately refuses that optimization. One <code>Value</code> is one number. This makes the graph small enough to draw, the closures small enough to read, and the bugs visible. Every concept transfers to PyTorch unchanged; only the granularity changes." },
        { t: "p", h: "The cost is speed: a 4→4→1 MLP in micrograd builds dozens of nodes per forward pass, where PyTorch would launch three kernels. That is the right trade for a course and the wrong trade for a training run." },
        { t: "h3", x: "What the engine has to provide" },
        { t: "ul", items: [
          "<b>Values with data and grad</b> — a number, and a slot for its accumulated sensitivity.",
          "<b>Operator overloading</b> — <code>a * b</code> must return a <code>Value</code>, not a float.",
          "<b>A closure per operation</b> — code that can push the output's gradient into the inputs later.",
          "<b>A topological order</b> — so a node's gradient is complete before it is used.",
          "<b>A backward entry point</b> — seed the output with 1 and walk the order in reverse."
        ] },
        { t: "quiz", q: "A model has 1,000 parameters and produces one scalar loss. Roughly how many graph traversals does reverse-mode autodiff need per optimization step?", opts: [
          "1,000 forward passes and 1,000 backward passes",
          "One forward pass and one backward pass",
          "Two forward passes per parameter",
          "It depends on the depth of the network"
        ], a: 1, why: "The backward pass visits each node once and produces the derivative with respect to every input along the way. Its cost is a small constant multiple of the forward pass — independent of the number of parameters. This is the property that makes training large models feasible; numeric differentiation would scale linearly with parameter count." },
        { t: "take", items: [
          "Autograd records operations into a DAG; the graph is the program's provenance.",
          "Each node needs only its local derivative; the chain rule composes them.",
          "Reverse mode costs ~2 passes regardless of parameter count, because the output is scalar.",
          "micrograd keeps the graph at one node per scalar so the mechanism is visible."
        ] }
      ]
    },
    {
      id: "value-class",
      title: "The Value class, line by line",
      sub: "engine.py: the constructor, operator overloading, and the closures that make a number remember how to differentiate itself.",
      minutes: 26,
      level: "core",
      file: "micrograd/engine.py",
      blocks: [
        { t: "lead", h: "This is the whole trick, in about forty lines. A number stores its value, its gradient, its parents, and a function that knows how to pass a gradient backward. Everything else in the course is arrangement." },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 1, lines: [
          ["class Value:", "Everything is one class. There is no separate Node, Graph, or Op type. A leaf and an intermediate result are the same kind of object, which is why the code is so short."],
          ["    \"\"\" stores a single scalar value and its gradient \"\"\"", "The docstring is the API contract: one scalar, one gradient, nothing vectorized."],
          ["", ""],
          ["    def __init__(self, data, _children=(), _op=''):", "<code>_children</code> is a tuple of the Values this one was computed from. The leading underscore is a convention: users do not pass it; operators do."],
          ["        self.data = data", "The forward value. A plain Python float (or int). No dtype, no device, no shape."],
          ["        self.grad = 0", "The accumulated derivative of the final loss with respect to this value. It starts at zero because gradients add; the root is later set to exactly 1."],
          ["        # internal variables used for autograd graph construction", "The comment is the design: the graph is not a separate object you build. It is an emergent property of these three attributes."],
          ["        self._backward = lambda: None", "A no-op by default. Leaves never receive a gradient from below, so calling it is harmless. Every operator replaces this with a real closure."],
          ["        self._prev = set(_children)", "The parents, stored as a <b>set</b>: the graph needs unique edges for traversal. The closure — not this set — is responsible for adding a fan-out contribution twice."],
          ["        self._op = _op # the op that produced this node, for graphviz / debugging / etc", "Pure metadata. The engine never branches on it; it exists so a graph can be labelled and a human can debug."]
        ], deep: {
          4: { why: "The children are passed at construction time, before the operation returns. This is the only moment the operator knows both inputs and the output, and it is why the closure can capture all three.", del: "Without children the node is a leaf: it has a value and a gradient slot, but no way to receive a gradient and no edges for the topological sort. Every backward pass would stop one layer too early.", py: "torch.Tensor.__init__ doesn't take children; the autograd engine sets grad_fn after the op." },
          7: { why: "A closure is the cheapest possible representation of a backward function: it captures the three Values it needs and nothing else. No virtual dispatch table, no enum of ops, no switch statement.", del: "The node would receive a gradient and have nothing to do with it. Upstream parameters would stay at grad = 0 and training would silently do nothing.", py: "out.grad_fn  # a node in torch's C++ autograd graph" },
          8: { why: "<code>set</code> deduplicates and gives O(1) membership for the DFS. For <code>x * x</code>, both children are the same object, so there is one edge — but the closure still adds the contribution twice because it processes both operands.", del: "A list would also work for small graphs, but would revisit shared children and could blow up combinatorially in deep nets. The set is a performance choice, not a correctness one.", py: "out._prev is not exposed; grad_fn.next_functions is the analogue" }
        } },
        { t: "note", k: "warn", title: "The constructor is not the graph builder", h: "There is no <code>graph.add_edge()</code> anywhere in micrograd. The graph exists because every Value points at the Values it came from. This is why deleting a reference to an intermediate node would garbage-collect part of the graph — and why the closure holding <code>out</code>, <code>self</code>, and <code>other</code> keeps the whole path alive." },
        { t: "h2", x: "Addition: a gradient router" },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 13, lines: [
          ["    def __add__(self, other):", "Called for <code>a + b</code>. Python's operator protocol is the hook that makes the syntax work on a custom class."],
          ["        other = other if isinstance(other, Value) else Value(other)", "Coerce ints and floats. This is what lets you write <code>a + 1</code>; without it, <code>1 + a</code> would fall through to <code>__radd__</code> and the graph would lose an operand."],
          ["        out = Value(self.data + other.data, (self, other), '+')", "Compute forward and build the node in one expression. Both inputs become children; the op is recorded as a string."],
          ["", ""],
          ["        def _backward():", "The closure. It is defined inside <code>__add__</code> so it can capture <code>self</code>, <code>other</code>, and <code>out</code> by reference."],
          ["            self.grad += out.grad", "d(out)/d(self) = 1, so the incoming gradient passes through unchanged. Addition never scales a gradient; it only routes it."],
          ["            other.grad += out.grad", "Same for the other input. With <code>+=</code>, a value used twice accumulates both contributions instead of overwriting one."],
          ["        out._backward = _backward", "Attach the closure to the output. This is the only mutation of the new node after construction."],
          ["", ""],
          ["        return out", "The caller receives a Value, so the next operation can build on it and the graph grows to the left."]
        ], deep: {
          3: { why: "This single line is what makes Python's <code>+</code> polymorphic over graph nodes. <code>a + b</code> becomes <code>Value.__add__(a, b)</code>; the result is a Value whose <code>_prev</code> contains both.", del: "The expression returns a float. The graph is severed at that point: no node, no closure, no gradient to the parameters before it.", py: "class Tensor: def __add__(self, other): return torch.add(self, other)" },
          6: { why: "Local derivative of addition is 1 for each input, so the update is exactly <code>out.grad</code>. In a tensor engine this is a reduction along the broadcast axis, which is why broadcasting needs its own backward rule.", del: "One of the two inputs would never receive a gradient. In a network, an entire branch would freeze.", py: "add_backward: grad_input = grad_output (reduced over broadcast dims)" }
        } },
        { t: "note", k: "insight", title: "Addition is where people first see fan-out", h: "If the same Value is added to itself — <code>b = a + a</code> — the closure is called once, but it executes both lines. <code>a.grad</code> receives <code>out.grad</code> twice. The graph has one edge; the derivative is 2. Correctness comes from the closure, not from the topology." },
        { t: "h2", x: "Multiplication: the local derivative is the other input" },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 24, lines: [
          ["    def __mul__(self, other):", "Product rule, in code."],
          ["        other = other if isinstance(other, Value) else Value(other)", "The same coercion. Note that the coerced constant is a leaf with a gradient slot — harmless, and useful if you ever ask for it."],
          ["        out = Value(self.data * other.data, (self, other), '*')", "Forward value is the product; both operands are recorded."],
          ["", ""],
          ["        def _backward():", "The closure captures the operands' <b>data</b> and the output's <b>grad</b>."],
          ["            self.grad += other.data * out.grad", "d(self·other)/d(self) = other. The value of the <i>other</i> operand at forward time is the local slope."],
          ["            other.grad += self.data * out.grad", "Symmetric. This is why the forward values must be kept: the backward pass needs the numbers from the forward pass, not just the topology."],
          ["        out._backward = _backward", "Attach."],
          ["", ""],
          ["        return out", "A new node. If <code>self</code> and <code>other</code> are the same object, both lines run and the gradient doubles — exactly right for x²."]
        ], deep: {
          6: { why: "The product rule is asymmetric in the operands but symmetric in form. Each input's gradient is the other input's forward value times the incoming gradient. Keeping <code>data</code> alive on every node is what makes this possible after the fact.", del: "If you replace <code>other.data</code> with 1, the gradient becomes the incoming gradient — correct for addition, wrong for multiplication. A network trained this way still decreases its loss for a while, which is what makes the bug so expensive.", py: "mul_backward: grad_self = other * grad_out; grad_other = self * grad_out" }
        } },
        { t: "h2", x: "Power and ReLU: the two non-linearities micrograd needs" },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 35, lines: [
          ["    def __pow__(self, other):", "Only int/float exponents are supported. That is enough for <code>x**2</code> and, crucially, for <code>x**-1</code> — which is how division is implemented."],
          ["        assert isinstance(other, (int, float)), \"only supporting int/float powers for now\"", "An explicit refusal instead of a wrong answer. A Value exponent would need a log-derivative and is not used in the course."],
          ["        out = Value(self.data**other, (self,), f'**{other}')", "One child, not two: the exponent is a constant, not a differentiable input."],
          ["", ""],
          ["        def _backward():", "Power rule."],
          ["            self.grad += (other * self.data**(other-1)) * out.grad", "d(xⁿ)/dx = n·xⁿ⁻¹. For n = −1 this is −x⁻², which is exactly the derivative of 1/x."],
          ["        out._backward = _backward", "Attach."],
          ["", ""],
          ["        return out", ""],
          ["", ""],
          ["    def relu(self):", "The non-linearity used by the current nn.py. The original video used tanh; the engine supports either."],
          ["        out = Value(0 if self.data < 0 else self.data, (self,), 'ReLU')", "Forward: clamp at zero. The node records one child."],
          ["", ""],
          ["        def _backward():", "Subgradient at zero is chosen as 0 (because <code>out.data &gt; 0</code> is false at exactly 0)."],
          ["            self.grad += (out.data > 0) * out.grad", "Boolean times float. The gradient is either the incoming gradient or zero — a hard switch, no partial credit."],
          ["        out._backward = _backward", ""],
          ["", ""],
          ["        return out", ""]
        ], deep: {
          5: { why: "The power rule is the only place the engine needs calculus beyond + and ×. It also gives division for free: <code>a / b</code> is <code>a * b**-1</code>.", del: "Division would need its own quotient-rule closure. Keeping one primitive instead of two is a real reduction in surface area.", py: "pow_backward: grad_self = other * self**(other-1) * grad_out" },
          14: { why: "ReLU's derivative is 1 on the positive side and 0 elsewhere. Multiplying by a boolean is the cheapest possible branchless implementation.", del: "Without the mask, the gradient flows through negative inputs as if the function were linear, and the network's non-linearity is a lie. Training may still 'work' on easy data, which is the worst outcome.", py: "relu_backward: grad_input = (input > 0) * grad_output" }
        } },
        { t: "note", k: "warn", title: "ReLU vs tanh in the source", h: "The video's <code>nn.py</code> uses <code>tanh</code>; the current file uses <code>relu</code>. Both are correct, but they fail differently: tanh saturates and produces tiny gradients at the edges; ReLU produces exactly zero gradient for dead units. When you run the demo and the loss stalls, the activation is the first thing to inspect, not the learning rate." },
        { t: "quiz", q: "Why does every <code>_backward</code> use <code>+=</code> instead of <code>=</code>?", opts: [
          "Because Python requires it for closure variables",
          "Because a node can be used by several consumers, and each contributes a partial gradient that must accumulate",
          "Because the gradient is always positive",
          "Because <code>=</code> would overwrite the forward value"
        ], a: 1, why: "Fan-out is normal: <code>e</code> feeds <code>d</code> in the demo, and <code>x</code> is used by every neuron in a layer. Each consumer calls the closure with its own <code>out.grad</code>; the total derivative is the sum of those contributions. Assignment would keep only whichever consumer happened to run last — a silent, order-dependent bug." },
        { t: "take", items: [
          "One class holds data, grad, parents, op, and a backward closure.",
          "<code>_prev</code> as a set is for graph traversal; fan-out is handled by <code>+=</code> in the closure.",
          "Addition routes gradients; multiplication scales by the other operand's forward value.",
          "Power gives division; ReLU's derivative is a hard 0/1 mask.",
          "Leaves keep the no-op <code>_backward</code>; operators replace it."
        ] }
      ]
    },
    {
      id: "backward",
      title: "backward(): topological order",
      sub: "Why the graph must be sorted before it is walked, what the seed of 1 means, and the failure modes that a topological sort prevents.",
      minutes: 20,
      level: "core",
      file: "micrograd/engine.py",
      blocks: [
        { t: "lead", h: "The backward pass is one line per node, but only if every node runs after all of its consumers. The topological sort is the entire correctness argument." },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 54, lines: [
          ["    def backward(self):", "Called on the scalar output. No arguments: the output's gradient is defined to be 1."],
          ["", ""],
          ["        # topological order all of the children in the graph", "The comment says children; in this code <code>_prev</code> points toward the inputs. The sort must place inputs after the nodes that consume them, hence the reversal below."],
          ["        topo = []", "The post-order list. A node is appended only after all of its parents have been visited."],
          ["        visited = set()", "Guards against exponential revisits on a DAG with shared subgraphs."],
          ["        def build_topo(v):", "A depth-first search. Recursion depth equals graph depth — fine for micrograd, a real limitation for a 1000-layer net."],
          ["            if v not in visited:", "Each node enters the list exactly once."],
          ["                visited.add(v)", "Mark before recursing, not after: a cycle would otherwise loop forever. (The graph is a DAG by construction, but the guard is free.)"],
          ["                for child in v._prev:", "Visit every parent first. The iteration order over a set is arbitrary, but any valid topological order will do."],
          ["                    build_topo(child)", "Depth-first."],
          ["                topo.append(v)", "Post-order: all parents are already in the list when v is appended. So the list goes inputs → … → output."],
          ["        build_topo(self)", "Start from the loss; the DFS reaches every node that contributed to it."],
          ["", ""],
          ["        # go one variable at a time and apply the chain rule to get its gradient", "Now the list is a valid dependency order, just backwards."],
          ["        self.grad = 1", "Seed. ∂L/∂L = 1. This is an assignment, not an accumulation: the root may have a stale gradient from a previous pass."],
          ["        for v in reversed(topo):", "Output first, then its parents, then theirs. Every consumer has already contributed to <code>v.grad</code> before <code>v._backward()</code> runs."],
          ["            v._backward()", "One closure call per node. The chain rule is distributed across the list."]
        ], deep: {
          11: { why: "Appending in post-order is what makes the reversal work. If you appended on entry (pre-order), reversing would visit parents before consumers and every gradient would be partial.", del: "Without a sort, <code>reversed(topo)</code> is just an arbitrary order. Shared nodes receive contributions after they have already pushed a partial gradient downstream. The result is not obviously wrong — it is a plausible-looking gradient that trains badly.", py: "torch's engine uses a priority queue over sequence numbers to achieve the same guarantee" },
          16: { why: "The seed is 1 because the derivative of a quantity with respect to itself is 1, and the chain rule multiplies. Every other gradient is ultimately <code>1 × local derivatives</code>.", del: "If you seed 0, every gradient is 0. If you seed something else, every gradient is scaled by that constant — a global learning-rate change that is very hard to notice.", py: "loss.backward()  # implicitly seeds grad_output=1 for a scalar" }
        } },
        { t: "h2", x: "What goes wrong without the sort" },
        { t: "p", h: "Consider <code>d = e + c</code> and <code>L = d * f</code>. The closure for <code>e</code> needs the <i>total</i> gradient of <code>d</code>, which is only complete after <code>d</code>'s closure has run. If <code>e</code> ran first, it would read <code>d.grad = 0</code> — the seed has not propagated yet — and the entire left branch would receive zero. The loss would still be finite, the forward pass unchanged, and the model would learn nothing." },
        { t: "note", k: "insight", title: "The sort is a scheduling problem, not a math problem", h: "The math says: sum over all paths. The implementation says: call each closure once, after all its consumers. Topological order is the schedule that makes those two statements equivalent. Every autograd engine in existence is, at its core, a solution to this scheduling problem." },
        { t: "h2", x: "Calling backward twice" },
        { t: "p", h: "Because the root is assigned 1 but every other node accumulates, a second <code>backward()</code> without zeroing doubles every gradient. PyTorch behaves the same way — its documentation is explicit that gradients accumulate. In micrograd, <code>Module.zero_grad()</code> exists for exactly this reason; the training loop calls it before each backward." },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 66, lines: [
          ["def build_topo(v):", "The DFS, isolated for inspection."],
          ["    if v not in visited:", "The visited check is what turns a walk into a linear-time traversal."],
          ["        visited.add(v)", "Marking early prevents an infinite loop on a cyclic graph (which cannot occur here, but costs nothing)."],
          ["        for child in v._prev:", "Set iteration order is not insertion order. The algorithm does not care; the resulting topo list is one of several valid orders."],
          ["            build_topo(child)", "Recursive descent toward the leaves."],
          ["        topo.append(v)", "Post-order append. This single placement is what makes the reversal correct."]
        ], deep: {
          5: { why: "Post-order means 'after my dependencies'. Reverse post-order is therefore a valid topological order of the DAG from outputs to inputs — exactly the order the chain rule needs.", del: "Move the append above the loop and you have pre-order. Reversing it gives a valid order for the <i>opposite</i> graph, not this one.", py: "# torch does not expose the order; it is an implementation detail of the engine" }
        } },
        { t: "h2", x: "A numerical check you can run in your head" },
        { t: "p", h: "For <code>L = (a·b + c)·f</code> with a=2, b=−3, c=10, f=−2: the forward value is <code>(−6 + 10)·(−2) = −8</code>. The gradients are <code>∂L/∂a = f·b = 6</code>, <code>∂L/∂b = f·a = −4</code>, <code>∂L/∂c = f = −2</code>, <code>∂L/∂f = a·b + c = 4</code>. Every one of them is a product of forward values along a path, which is why the engine has to keep the forward numbers alive." },
        { t: "table", head: ["node", "value", "grad", "why"], rows: [
          ["<code>a</code>", "2", "6", "f · b"],
          ["<code>b</code>", "−3", "−4", "f · a"],
          ["<code>c</code>", "10", "−2", "f"],
          ["<code>f</code>", "−2", "4", "a·b + c"],
          ["<code>e = a·b</code>", "−6", "−2", "f"],
          ["<code>d = e + c</code>", "4", "−2", "f"],
          ["<code>L = d·f</code>", "−8", "1", "seed"]
        ], caption: "Same numbers the instrument computes. Try changing f to 3 and predict all six gradients before pressing Backward." },
        { t: "quiz", q: "A shared node x feeds two branches. Its <code>_backward</code> runs once and receives 0.3 from the first consumer, then 0.5 from the second. What should x.grad be?", opts: ["0.5 — last write wins", "0.3 — first write wins", "0.8 — the sum", "0.15 — the product"], a: 2, why: "The derivative of a sum of paths is the sum of the path derivatives. With <code>+=</code>, the two contributions accumulate to 0.8. This is also why gradient accumulation across micro-batches works: the graph is fresh, but the <code>.grad</code> buffers persist until zeroed." },
        { t: "take", items: [
          "Post-order DFS produces inputs → output; reversing it gives the valid backward schedule.",
          "Seed the root with 1 and let multiplication do the rest.",
          "Gradients accumulate by design; zero them before each backward.",
          "Without the sort, shared nodes receive partial gradients and training silently degrades."
        ] }
      ]
    },
    {
      id: "gradients-in-action",
      title: "Gradients in action: tanh, exp, and verification",
      sub: "Work the chain rule by hand, then check it numerically. Build the habit of distrusting a gradient you have not verified.",
      minutes: 20,
      level: "core",
      file: "micrograd/engine.py",
      blocks: [
        { t: "lead", h: "Reading a backward closure is not the same as believing it. This lesson computes several gradients by hand, compares them to the engine, and uses the numeric difference quotient as an independent referee." },
        { t: "h2", x: "The chain rule with a non-linearity" },
        { t: "p", h: "Take <code>L = tanh(a·b + c)</code>. The forward pass computes <code>d = a·b + c</code>, then <code>L = tanh(d)</code>. The backward pass starts with <code>∂L/∂L = 1</code>, multiplies by <code>tanh′(d) = 1 − tanh²(d)</code>, then routes that value through the addition (unchanged) and the multiplication (scaled by the other operand)." },
        { t: "math", h: "∂L/∂a <span class='op'>=</span> (1 − tanh²(a·b + c)) <span class='op'>·</span> b <span class='op'>,</span> &nbsp; ∂L/∂b <span class='op'>=</span> (1 − tanh²(a·b + c)) <span class='op'>·</span> a" },
        { t: "widget", id: "function", title: "Derivative lab", desc: "Set x near 2 and watch tanh′ collapse. The same collapse happens inside every tanh layer: the local gradient is largest at 0 and vanishes at the edges.", cfg: { fn: "tanh" } },
        { t: "code", file: "micrograd/engine.py", lang: "python", start: 45, lines: [
          ["    def tanh(self):", "Not in the trimmed engine above, but present in the released file: tanh is defined as a composition of exp and division, not as a primitive."],
          ["        x = self.data", "The forward scalar."],
          ["        t = (math.exp(2*x) - 1)/(math.exp(2*x) + 1)", "The stable formulation in terms of exp. For large x this overflows; the real implementation uses a numerically careful version."],
          ["        out = Value(t, (self,), 'tanh')", "One child. The op label is for debugging."],
          ["", ""],
          ["        def _backward():", "The local derivative, captured."],
          ["            self.grad += (1 - t**2) * out.grad", "d(tanh x)/dx = 1 − tanh²x. Note that it uses the <b>output</b> t, not the input: the derivative is cheap to compute once the forward value is known."],
          ["        out._backward = _backward", ""],
          ["        return out", ""]
        ], deep: {
          6: { why: "Using the output rather than recomputing tanh(x) saves an exp and keeps the closure small. It also makes the saturation visible: when t is near ±1, <code>1 − t²</code> is near 0.", del: "If you forget the <code>(1 − t²)</code> factor, tanh becomes a linear function to the gradient and the network loses its non-linearity in the backward pass while keeping it in the forward pass — a subtle and disastrous mismatch.", py: "torch.tanh(x).backward()  # grad = (1 - tanh(x)**2) * grad_out" }
        } },
        { t: "h2", x: "Hand-check a full backward pass" },
        { t: "p", h: "Let a = 2, b = −3, c = 10. Then <code>d = 4</code>, <code>t = tanh(4) ≈ 0.999329</code>, and <code>1 − t² ≈ 0.00134</code>. The gradient with respect to a is <code>0.00134 × b = −0.00402</code>; with respect to b it is <code>0.00134 × a = 0.00268</code>; with respect to c it is <code>0.00134</code>. All three are tiny — not because the arithmetic is wrong, but because tanh is saturated at 4." },
        { t: "table", head: ["quantity", "value", "interpretation"], rows: [
          ["d = a·b + c", "4.0", "far into tanh's saturation zone"],
          ["t = tanh(d)", "0.999329", "almost 1"],
          ["1 − t²", "0.001340", "the entire local gradient"],
          ["∂L/∂a", "−0.00402", "would need a large lr to move"],
          ["∂L/∂b", "0.00268", "same scale"],
          ["∂L/∂c", "0.00134", "the seed after one multiplication"]
        ], caption: "This is the vanishing-gradient problem in one table. Nothing is broken; the function is simply flat where you asked it to learn." },
        { t: "note", k: "warn", title: "The gradient is not small because the loss is small", h: "Here the loss is 0.999, which looks healthy. The gradients are 0.001. A loss curve alone cannot tell you this; you have to look at gradient magnitudes, or use an activation that does not saturate. This is why the next module spends a whole lesson on BatchNorm and initialization." },
        { t: "h2", x: "Numerical verification, properly" },
        { t: "code", file: "micrograd/check.py", lang: "python", start: 1, lines: [
          ["from micrograd.engine import Value", "The engine under test."],
          ["", ""],
          ["def f(a, b, c):", "The same expression, built fresh for each evaluation. Do not reuse a graph: its gradients are already dirty."],
          ["    return (a * b + c).tanh()", "One nonlinearity, two paths. Small enough to verify in your head."],
          ["", ""],
          ["a, b, c = Value(2.0), Value(-3.0), Value(10.0)", "Leaves. Their <code>.grad</code> starts at 0."],
          ["L = f(a, b, c)", "Forward only. No gradient yet."],
          ["L.backward()", "Seed 1 at L, walk the topo order, fill every <code>.grad</code>."],
          ["", ""],
          ["h = 1e-6", "Small enough for a good derivative, large enough to avoid float cancellation."],
          ["num_a = (f(Value(2+h), Value(-3), Value(10)).data - f(Value(2-h), Value(-3), Value(10)).data) / (2*h)", "Central difference. Each call rebuilds the graph, which is exactly what you want."],
          ["print(a.grad, num_a)   # -0.004020..., -0.004020...", "They should agree to about six decimal places. If they disagree, trust the numeric one and find the bug in the closure."]
        ], deep: {
          10: { why: "The two-sided difference has error O(h²), so 1e-6 gives roughly 1e-12 accuracy — far more than enough to catch a sign error or a missing factor.", del: "With h = 1e-2 the approximation error is large enough to hide a real bug; with h = 1e-12 float cancellation destroys the answer. There is a sweet spot around 1e-6 for float64.", py: "torch.autograd.gradcheck(lambda a,b,c: torch.tanh(a*b+c), (a,b,c))" }
        } },
        { t: "h2", x: "exp, and why logits are shifted" },
        { t: "p", h: "The derivative of <code>e<sup>x</sup></code> is <code>e<sup>x</sup></code>. This is convenient — you never compute a separate derivative — and dangerous, because the value and the gradient grow together. At x = 20 the value is 4.85e8; at x = 700 it is inf. This is why every softmax subtracts the maximum before exponentiating, and why the engine's tanh formulation uses <code>exp(2x)</code> only where x is bounded." },
        { t: "code", file: "primer/exp_check.py", lang: "python", start: 1, lines: [
          ["x = Value(2.0)", "A plain input."],
          ["y = x.exp()", "If exp is implemented as a primitive, its closure is <code>self.grad += out.data * out.grad</code>."],
          ["y.backward()", "d(eˣ)/dx = eˣ = out.data."],
          ["print(x.grad, math.exp(2.0))   # 7.389..., 7.389...", "The forward value is the derivative. That identity is used everywhere in the next module, from softmax to cross-entropy."]
        ] },
        { t: "quiz", q: "tanh(4) ≈ 0.9993. Roughly what is the local derivative 1 − tanh²(4)?", opts: ["≈ 0.999", "≈ 0.0013", "≈ 4.0", "≈ 0"], a: 1, why: "1 − 0.999329² ≈ 0.00134. The function is essentially flat there, so a small change in the input barely changes the output. Multiply that by the incoming gradient and you get the vanishing-gradient effect. Choosing tanh for a deep network without controlling the pre-activation scale is how training stalls." },
        { t: "take", items: [
          "Every backward pass is forward values multiplied by local derivatives, accumulated.",
          "tanh's derivative is 1 − t²; at |x| > 2 it is small enough to stall learning.",
          "exp is its own derivative, which is both convenient and an overflow hazard.",
          "Verify analytic gradients with a central difference at h ≈ 1e-6, rebuilding the graph each time."
        ] }
      ]
    },
    {
      id: "neural-nets",
      title: "nn.py: Neuron, Layer, MLP",
      sub: "Sixty lines that turn the engine into a model. Weight initialization, the weighted sum, ReLU, and why the last layer has no non-linearity.",
      minutes: 24,
      level: "core",
      file: "micrograd/nn.py",
      blocks: [
        { t: "lead", h: "The engine knows how to differentiate. It knows nothing about neurons. <code>nn.py</code> supplies the arrangement: a weighted sum, a bias, a non-linearity, and a container that can enumerate its parameters." },
        { t: "code", file: "micrograd/nn.py", lang: "python", start: 1, lines: [
          ["import random", "Only for initialization. The engine itself has no randomness."],
          ["from micrograd.engine import Value", "The same class from the previous lessons; nothing is specialized."],
          ["", ""],
          ["class Module:", "A tiny protocol, not a framework. It defines two methods and no forward pass."],
          ["", ""],
          ["    def zero_grad(self):", "Called before every backward. Gradients accumulate by design, so they must be cleared explicitly."],
          ["        for p in self.parameters():", "Every leaf in the subtree. This is why <code>parameters()</code> must recurse correctly."],
          ["            p.grad = 0", "Assign zero, not <code>-= p.grad</code>: exact reset, no float drift."],
          ["", ""],
          ["    def parameters(self):", "The base case. A bare Module owns nothing; subclasses override."],
          ["        return []", "This default is what lets <code>Neuron.parameters()</code> extend it with <code>self.w + [self.b]</code>."]
        ] },
        { t: "code", file: "micrograd/nn.py", lang: "python", start: 13, lines: [
          ["class Neuron(Module):", "One neuron: a weighted sum of its inputs, plus a bias, optionally passed through ReLU."],
          ["", ""],
          ["    def __init__(self, nin, nonlin=True):", "<code>nin</code> is the input width. The flag lets the output layer be linear."],
          ["        self.w = [Value(random.uniform(-1,1)) for _ in range(nin)]", "One <code>Value</code> per input. Random uniform in [−1, 1] — crude, but enough for a 3-input toy. Modern nets use scaled initializers, as Module 2 will show."],
          ["        self.b = Value(0)", "Bias starts at zero. The current source uses 0, not a random value; the video used a random one. Zero is the more common default because symmetry is already broken by the weights."],
          ["        self.nonlin = nonlin", "Store the flag so <code>__call__</code> can branch."],
          ["", ""],
          ["    def __call__(self, x):", "Calling a neuron calls it like a function. <code>n(x)</code> is the forward pass."],
          ["        act = sum((wi*xi for wi,xi in zip(self.w, x)), self.b)", "The weighted sum. The second argument to <code>sum</code> is the start value — <code>self.b</code>, a Value — so the result is a Value even for an empty input. Without it, <code>sum</code> would start at int 0 and the first addition would be <code>0 + Value</code>, which works via <code>__radd__</code> but is easy to get wrong."],
          ["        return act.relu() if self.nonlin else act", "Non-linearity on every layer except the last. A linear output layer is essential for regression and for logits."],
          ["", ""],
          ["    def parameters(self):", "The neuron's entire state: weights and bias."],
          ["        return self.w + [self.b]", "A new list, not a view. The optimizer iterates over it; no aliasing bugs."]
        ], deep: {
          8: { why: "The generator is consumed by <code>sum</code> with <code>self.b</code> as the initial accumulator. That makes the bias participate in the graph from the first addition, and it means a zero-input neuron still returns its bias as a Value.", del: "Without the start value, <code>sum</code> begins at 0 (an int). <code>0 + Value</code> works only because <code>__radd__</code> exists, and the first term would not be a graph node. The gradient path to the bias would be lost.", py: "act = x @ self.w + self.b  # torch equivalent" },
          9: { why: "ReLU is applied per neuron, not per layer, because each neuron has its own scalar pre-activation. In a tensor implementation this is one vectorized <code>relu</code> over the whole layer.", del: "A linear network collapses: two consecutive linear layers are one linear layer. The depth buys nothing and the model cannot represent an XOR.", py: "h = torch.relu(x @ W.T + b)" }
        } },
        { t: "p", h: "The weighted sum is the only place where the input meets the parameters. Everything else — depth, width, non-linearity, the loss — is arrangement around this one expression." },
        { t: "h2", x: "Layers are just lists of neurons" },
        { t: "code", file: "micrograd/nn.py", lang: "python", start: 30, lines: [
          ["class Layer(Module):", "A row of independent neurons. They share an input, not parameters — each has its own weights."],
          ["", ""],
          ["    def __init__(self, nin, nout, **kwargs):", "<code>kwargs</code> is forwarded to every Neuron, which is how the final layer gets <code>nonlin=False</code>."],
          ["        self.neurons = [Neuron(nin, **kwargs) for _ in range(nout)]", "<code>nout</code> independent neurons, each seeing the same <code>nin</code> inputs."],
          ["", ""],
          ["    def __call__(self, x):", "Forward: broadcast the input to every neuron."],
          ["        out = [n(x) for n in self.neurons]", "A Python list of Values, one per neuron. No tensor, no stacking."],
          ["        return out[0] if len(out) == 1 else out", "Convenience: a single-output layer returns a scalar Value, not a list of one. This is what makes the final layer of the demo usable as a prediction."],
          ["", ""],
          ["    def parameters(self):", "Flatten the neurons' parameters."],
          ["        return [p for n in self.neurons for p in n.parameters()]", "A list comprehension with two loops. Order is deterministic: neuron 0's weights, then its bias, then neuron 1's."]
        ], deep: {
          7: { why: "The special case for one output is a usability decision, not a mathematical one. It lets <code>MLP(3,[4,4,1])(x)</code> return a scalar that can be passed straight to a loss.", del: "The final layer would return <code>[Value]</code> and every caller would need to unwrap it. The 1-output MLP is the most common shape in the demo, so the special case pays for itself.", py: "layer(x) returns a tensor of shape (nout,), even when nout == 1" }
        } },
        { t: "h2", x: "The MLP: depth is a for-loop" },
        { t: "code", file: "micrograd/nn.py", lang: "python", start: 45, lines: [
          ["class MLP(Module):", "Multi-layer perceptron: a sequence of Layers, each consuming the previous one's output."],
          ["", ""],
          ["    def __init__(self, nin, nouts):", "<code>nouts</code> is a list, e.g. <code>[4, 4, 1]</code> for two hidden layers of 4 and an output of 1."],
          ["        sz = [nin] + nouts", "The size sequence: [3, 4, 4, 1]. Adjacent pairs define each layer's (in, out)."],
          ["        self.layers = [Layer(sz[i], sz[i+1], nonlin=i!=len(nouts)-1) for i in range(len(nouts))]", "Every layer gets a non-linearity except the last. That single boolean is the difference between a classifier and a stack of linear maps."],
          ["", ""],
          ["    def __call__(self, x):", "Forward is function composition."],
          ["        for layer in self.layers:", "The output of one layer is the input of the next. No residual connections here — those arrive in Module 3."],
          ["            x = layer(x)", "Reassignment is the whole forward pass."],
          ["        return x", "For the demo's [3,4,4,1], a scalar Value."],
          ["", ""],
          ["    def parameters(self):", "Flatten across layers."],
          ["        return [p for layer in self.layers for p in layer.parameters()]", "The optimizer sees one flat list; the structure is irrelevant to it."]
        ], deep: {
          4: { why: "The <code>nonlin</code> flag is computed from the layer index, not hard-coded. Any depth works, and only the last layer is linear.", del: "If every layer had ReLU, the output could never be negative — a regression output would be clamped at zero. If none did, the MLP would be a single linear map regardless of depth.", py: "nn.Sequential(*layers) with the last layer left as nn.Linear" }
        } },
        { t: "h2", x: "Counting parameters" },
        { t: "p", h: "For <code>MLP(3, [4, 4, 1])</code>: layer 1 has 4 neurons × (3 weights + 1 bias) = 16; layer 2 has 4 × (4 + 1) = 20; layer 3 has 1 × (4 + 1) = 5. Total 41 parameters. The forward pass on one input builds roughly 41 multiplication nodes plus additions and ReLUs — around 120 Values, each with a closure. That is why micrograd is a teaching tool and not a training library." },
        { t: "table", head: ["layer", "shape", "weights", "biases", "total"], rows: [
          ["1", "3 → 4", "12", "4", "16"],
          ["2", "4 → 4", "16", "4", "20"],
          ["3", "4 → 1", "4", "1", "5"],
          ["<b>total</b>", "", "<b>32</b>", "<b>9</b>", "<b>41</b>"]
        ] },
        { t: "note", k: "insight", title: "The architecture is the graph", h: "There is no separate model object that the engine consults. The MLP <i>is</i> a list of neurons; the graph is built by calling them. Change the list and you change the model. This is the mental model to keep when you meet <code>nn.ModuleList</code> in minGPT: PyTorch's module tree plays the same role as <code>self.layers</code> here." },
        { t: "quiz", q: "Why does the final layer of the MLP have <code>nonlin=False</code>?", opts: [
          "ReLU is too slow for a single output",
          "So the network can produce arbitrary real-valued predictions, including negatives",
          "Because the loss function applies ReLU internally",
          "To reduce the parameter count"
        ], a: 1, why: "A ReLU output is non-negative, so a regression target below zero would be unreachable and the gradient at the output would be zero for every negative prediction. Keeping the last layer linear lets the model output any real number. The same reasoning applies to logits in a classifier: softmax/cross-entropy expects unnormalized reals, not clamped positives." },
        { t: "take", items: [
          "A neuron is <code>sum(w·x) + b</code> followed by an optional non-linearity.",
          "A layer is a list of independent neurons; an MLP is a list of layers.",
          "Only the last layer is linear, so predictions can be any real number.",
          "Parameters are gathered by recursion; the optimizer only needs the flat list.",
          "For [3,4,4,1] there are 41 parameters and roughly 120 graph nodes per forward pass."
        ] }
      ]
    },
    {
      id: "training",
      title: "Training a micrograd MLP",
      sub: "The four-line loop that is still the loop: forward, loss, zero_grad, backward, step. Why each line exists, and what happens when one is missing.",
      minutes: 22,
      level: "core",
      file: "micrograd/demo.ipynb",
      blocks: [
        { t: "lead", h: "Training is not a separate algorithm. It is a small loop around the two functions you have already read: call the model, call backward, nudge the parameters. Everything in nanoGPT is this loop with more bookkeeping." },
        { t: "h2", x: "The data" },
        { t: "p", h: "The demo uses four three-dimensional inputs and one target each. The targets are chosen so that the first output is the sum of the inputs, and the second is the first minus the third — a hand-made function an MLP can learn. There is no train/test split, no batching, no shuffling. The point is to watch the loss fall." },
        { t: "code", file: "micrograd/demo.ipynb", lang: "python", start: 1, lines: [
          ["xs = [[2.0, 3.0, -1.0], [3.0, -1.0, 0.5], [0.5, 1.0, 1.0], [1.0, 1.0, -1.0]]", "Four examples, three features. A Python list of lists — no tensor, no batch axis."],
          ["ys = [1.0, -1.0, -1.0, 1.0]", "One target per example. The network must output these four numbers."],
          ["", ""],
          ["n = MLP(3, [4, 4, 1])", "3 inputs → 4 → 4 → 1 output. 41 parameters, two hidden ReLU layers."],
          ["n(xs[0])   # forward on one example", "Returns a single Value: the prediction."]
        ] },
        { t: "h2", x: "The loop, annotated" },
        { t: "code", file: "micrograd/demo.ipynb", lang: "python", start: 10, lines: [
          ["for k in range(20):", "Twenty full-batch steps. In a real run this is thousands of steps over minibatches."],
          ["", ""],
          ["    # forward pass", "Compute predictions for all four examples, building a fresh graph each time."],
          ["    ypred = [n(x) for x in xs]", "A list of four Values. Each call rebuilds the network's graph; the previous graph is garbage-collected."],
          ["    loss = sum((yout - ygt)**2 for ygt, yout in zip(ys, ypred))", "Mean squared error without the mean. The sum of four scalars is still a scalar, so one backward pass covers all four examples."],
          ["", ""],
          ["    # backward pass", "Reset, then differentiate."],
          ["    for p in n.parameters():", "Every leaf: 41 of them."],
          ["        p.grad = 0.0", "Must come before backward. Gradients accumulate; without this line, step k sees the sum of all previous gradients."],
          ["    loss.backward()", "Seed 1 at the loss, walk the topo order, fill every <code>.grad</code>."],
          ["", ""],
          ["    # update", "Gradient descent: move each parameter opposite its gradient."],
          ["    for p in n.parameters():", "Same flat list."],
          ["        p.data -= 0.05 * p.grad", "The learning rate is 0.05. <code>p.data</code> is a float, so this is an in-place numeric update; the Value object — and its identity in the parameter list — is preserved."],
          ["", ""],
          ["    print(k, loss.data)", "The only diagnostic. A loss that does not fall means the loop or the gradients are wrong, not that the model is too small."]
        ], deep: {
          5: { why: "MSE per example is <code>(pred − target)²</code>. Summing over examples keeps one scalar root, so a single <code>backward()</code> gives the gradient of the total loss. Dividing by the count would scale every gradient by 1/4 — a learning-rate change in disguise.", del: "If you averaged the loss but kept the same learning rate, the effective step would be four times smaller. Not wrong, just slower; and confusing when comparing runs.", py: "loss = ((ypred - y).pow(2)).mean()" },
          8: { why: "Zeroing before backward is the contract: <code>.grad</code> is an accumulator, not a per-pass output. The graph is rebuilt every iteration, but the parameter objects are the same, so their gradients persist across iterations unless cleared.", del: "The gradient becomes a running sum over all steps. The first step is correct; every later step is too large and in the wrong direction. The loss typically explodes instead of falling, and the bug looks like a bad learning rate.", py: "optimizer.zero_grad(set_to_none=True)" },
          13: { why: "<code>p.data</code> is a raw float; <code>p</code> is a Value that other nodes point to. Mutating <code>data</code> keeps the object identity, so the MLP's parameter list and the graph agree about which object is the parameter.", del: "Writing <code>p -= 0.05 * p.grad</code> would create a <i>new</i> Value via <code>__sub__</code> and rebind the local name; the parameter list would still point at the old object. The model would never change. This is the single most common micrograd bug.", py: "with torch.no_grad(): p -= lr * p.grad" }
        } },
        { t: "h2", x: "Why the loss falls" },
        { t: "p", h: "For a squared error, <code>∂L/∂pred = 2(pred − target)</code>. If the prediction is too high, the gradient is positive, and subtracting <code>lr · grad</code> lowers the prediction. That is the whole mechanism. The network does not 'know' the function; it repeatedly moves each of the 41 parameters in the direction that reduces the sum of four errors." },
        { t: "table", head: ["step", "loss (typical)", "what is happening"], rows: [
          ["0", "≈ 6.5", "random weights, predictions near zero"],
          ["1", "≈ 4.8", "the output bias moves first; it is the shortest path"],
          ["5", "≈ 1.4", "hidden layers begin to separate the examples"],
          ["10", "≈ 0.15", "the piecewise-linear function is roughly fitted"],
          ["19", "≈ 0.02", "near-interpolation of four points with 41 parameters"]
        ], caption: "Exact numbers depend on the random seed and on ReLU vs tanh. The shape — fast, then slow — is the signature of full-batch gradient descent on a tiny problem." },
        { t: "note", k: "warn", title: "Twenty steps proves the loop, not the model", h: "With 41 parameters and four examples, the network can memorize. A loss near zero here says nothing about generalization. Module 2 introduces a real dataset, a train/val split, and the first honest measure of whether a model has learned anything." },
        { t: "h2", x: "Overfit one example: the fastest debugger" },
        { t: "p", h: "When a training loop will not learn, replace the dataset with a single example and run a few hundred steps with a small learning rate. A correct implementation will drive the loss to nearly zero. If it cannot memorize one point, the bug is in the forward pass, the loss, the zeroing, or the update — in that order of likelihood. This trick works on micrograd and on a 124M-parameter GPT." },
        { t: "quiz", q: "You delete <code>p.grad = 0.0</code> from the loop. What happens?", opts: [
          "Nothing; <code>backward()</code> resets gradients automatically",
          "Each step's gradient includes every previous step's gradient, so the effective step grows over time",
          "The loss becomes negative",
          "The forward pass produces different values"
        ], a: 1, why: "The graph is rebuilt each iteration, but the 41 parameter Values are the same objects, and <code>.grad</code> is a field on them. <code>backward()</code> only assigns the root; every other node accumulates. Without the reset, step k's gradient is the sum of steps 0…k, so the updates grow and the model diverges in a way that looks exactly like a too-large learning rate." },
        { t: "take", items: [
          "Forward builds the graph; loss is a scalar; backward fills the gradients; the update mutates <code>.data</code>.",
          "Zero gradients before backward, every iteration.",
          "Subtract the gradient; the learning rate controls the step size.",
          "Overfit one example to test the loop before blaming the model."
        ] }
      ]
    },
    {
      id: "to-pytorch",
      title: "From micrograd to PyTorch",
      sub: "The same program in forty lines of torch. What maps to what, what PyTorch adds, and the three habits that prevent silent gradient bugs.",
      minutes: 20,
      level: "bridge",
      file: "micrograd → torch",
      blocks: [
        { t: "lead", h: "PyTorch is micrograd with tensors, kernels, and thirty years of engineering. The concepts do not change. If you can read one, you can read the other; only the granularity and the bookkeeping differ." },
        { t: "h2", x: "The mapping" },
        { t: "table", head: ["micrograd", "PyTorch", "note"], rows: [
          ["<code>Value(data)</code>", "<code>torch.tensor(x, requires_grad=True)</code>", "a node in the graph"],
          ["<code>.data</code>", "<code>.detach()</code> or <code>.item()</code>", "the raw number, no graph"],
          ["<code>.grad</code>", "<code>.grad</code>", "an accumulator; same semantics"],
          ["<code>_prev</code>", "<code>grad_fn.next_functions</code>", "the edges, managed by C++"],
          ["<code>_backward</code>", "the op's backward kernel", "one per operation, vectorized"],
          ["<code>out._backward = ...</code>", "the autograd engine", "you never write it"],
          ["<code>loss.backward()</code>", "<code>loss.backward()</code>", "identical"],
          ["<code>p.data -= lr*p.grad</code>", "<code>optimizer.step()</code>", "plus momentum, Adam, etc."],
          ["<code>Module.zero_grad()</code>", "<code>optimizer.zero_grad()</code>", "also identical semantics"]
        ] },
        { t: "h2", x: "The same network, in torch" },
        { t: "code", file: "torch_version.py", lang: "python", start: 1, lines: [
          ["import torch", "No custom engine. Autograd is part of the tensor type."],
          ["", ""],
          ["X = torch.tensor([[2.0, 3.0, -1.0], [3.0, -1.0, 0.5], [0.5, 1.0, 1.0], [1.0, 1.0, -1.0]])", "The whole dataset as one (4, 3) tensor. This is the first real difference: a batch axis exists from the start."],
          ["y = torch.tensor([1.0, -1.0, -1.0, 1.0])", "Targets, shape (4,)."],
          ["", ""],
          ["model = torch.nn.Sequential(", "A container. Each module owns its parameters."],
          ["    torch.nn.Linear(3, 4), torch.nn.ReLU(),", "Linear is the weighted sum + bias; ReLU is elementwise. Same two operations as Neuron."],
          ["    torch.nn.Linear(4, 4), torch.nn.ReLU(),", "The hidden stack. PyTorch initializes with Kaiming-uniform, not uniform(-1,1)."],
          ["    torch.nn.Linear(4, 1),", "No ReLU on the output, exactly like <code>nonlin=False</code>."],
          [")", ""],
          ["opt = torch.optim.SGD(model.parameters(), lr=0.05)", "The update rule, extracted from the loop. It owns the parameter list."],
          ["", ""],
          ["for step in range(20):", "The same twenty steps."],
          ["    pred = model(X).squeeze(-1)", "Forward. <code>(4,1)</code> → <code>(4,)</code> so it matches y."],
          ["    loss = ((pred - y) ** 2).sum()", "The same loss: sum of squared errors."],
          ["    opt.zero_grad()", "The same reset. PyTorch does not do it for you."],
          ["    loss.backward()", "The same seed-and-walk."],
          ["    opt.step()", "The same <code>p.data -= lr * p.grad</code>, plus any optimizer state."]
        ], deep: {
          13: { why: "<code>model.parameters()</code> is the analogue of <code>MLP.parameters()</code>: a recursive flatten over the module tree. SGD stores references, so updates mutate the same tensors the forward pass uses.", del: "If you passed a list of tensors instead of an iterable of Parameters, the optimizer would still run but the model's parameters would not be the objects being updated. The loss would never move.", py: "opt = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=0.1)" },
          16: { why: "PyTorch accumulates into <code>.grad</code> exactly like micrograd. The optimizer does not clear it. Forgetting <code>zero_grad()</code> is the most common PyTorch bug and produces the same runaway update you saw in the previous lesson.", del: "Gradients double, then triple, then grow without bound. The first few steps look fine, which makes it hard to catch.", py: "opt.zero_grad(set_to_none=True)  # faster: frees the buffer" }
        } },
        { t: "h2", x: "What PyTorch adds that micrograd does not have" },
        { t: "ul", items: [
          "<b>Tensors and broadcasting.</b> One node per matmul, not per scalar. A (B,T,C) activation is a single graph node.",
          "<b>Vectorized backward kernels.</b> The local derivative of a matmul is two matmuls; the engine calls into BLAS.",
          "<b>Devices and dtypes.</b> fp32, bf16, fp16, CUDA, MPS. The graph is device-agnostic; the kernels are not.",
          "<b>A module tree.</b> <code>named_parameters()</code>, state dicts, checkpointing, and the ability to move a whole model to a device at once.",
          "<b>An optimizer library.</b> SGD, Adam, AdamW, with state, weight decay, and fused kernels.",
          "<b>Higher-order gradients.</b> <code>create_graph=True</code>; micrograd's closures cannot do this.",
          "<b>Graph retention control.</b> <code>no_grad()</code>, <code>detach()</code>, and <code>torch.compile</code>, which traces and fuses the graph."
        ] },
        { t: "h3", x: "Leaf vs non-leaf, and why <code>.grad</code> is sometimes None" },
        { t: "p", h: "In PyTorch, only <b>leaf</b> tensors — those created by the user with <code>requires_grad=True</code>, or <code>nn.Parameter</code>s — retain their gradients by default. An intermediate <code>h = x @ W + b</code> is a non-leaf; it has a <code>grad_fn</code> but its <code>.grad</code> is <code>None</code> after backward, because keeping every intermediate gradient would waste memory. Call <code>h.retain_grad()</code> if you need it. This is a deliberate difference from micrograd, where every Value keeps its gradient." },
        { t: "note", k: "warn", title: "Three habits worth keeping", h: "<b>1.</b> Always zero before backward. <b>2.</b> Wrap evaluation and sampling in <code>torch.no_grad()</code>; otherwise you build a graph you will never use. <b>3.</b> When a loss will not move, print <code>p.grad.norm()</code> for a few parameters before changing the learning rate. A zero gradient is a wiring bug; a huge one is a scaling bug; NaN is usually a log of zero or a division." },
        { t: "h2", x: "Exercises" },
        { t: "ol", items: [
          "<b>Re-implement micrograd from memory.</b> Open a blank file. Write <code>Value</code>, <code>__add__</code>, <code>__mul__</code>, <code>tanh</code>, <code>backward</code>. Check against the numeric gradient. Aim for under 40 lines.",
          "<b>Add a missing op.</b> Implement <code>__truediv__</code> without using <code>**-1</code>, with its own closure. Verify with a central difference.",
          "<b>Add a second non-linearity.</b> Implement sigmoid as a primitive, then verify that its gradient matches <code>σ(1−σ)</code>.",
          "<b>Remove the sort.</b> Replace <code>reversed(topo)</code> with <code>topo</code> and train the demo. Explain exactly which gradients become wrong and why the loss still decreases for a few steps.",
          "<b>Port the demo to torch.</b> Match the final loss to within a few percent. Then change the initialization to uniform(-1,1) and see how much of the difference was initialization."
        ] },
        { t: "quiz", q: "After <code>loss.backward()</code>, you inspect an intermediate tensor <code>h</code> and find <code>h.grad is None</code>. Why?", opts: [
          "Backward did not reach h",
          "h is a non-leaf tensor; PyTorch does not retain gradients for intermediates unless asked",
          "The learning rate is zero",
          "h was created inside <code>no_grad()</code>"
        ], a: 1, why: "PyTorch frees intermediate gradients by default to save memory; only leaf tensors with <code>requires_grad=True</code> keep theirs. If backward had not reached <code>h</code>, its <code>grad_fn</code> would also be absent. Call <code>h.retain_grad()</code> before backward to keep it. micrograd makes the opposite trade: every Value keeps its gradient, which is convenient for teaching and wasteful for a 124M-parameter model." },
        { t: "take", items: [
          "Every micrograd concept has a direct PyTorch counterpart; the engine is hidden, not different.",
          "PyTorch accumulates gradients too. Zero them explicitly.",
          "Intermediate tensors do not keep <code>.grad</code> by default; call <code>retain_grad()</code> if you need it.",
          "Diagnose a stuck loss by inspecting gradient norms before touching hyperparameters."
        ] }
      ]
    }
  ]
});
