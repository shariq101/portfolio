import { Fragment, useMemo, useState } from "react";
import { fmt, useJson } from "../data";
import "../tests.css";

const BASE = import.meta.env.BASE_URL;

type Verdict = "accepted" | "rejected" | "inconclusive";
interface Hyp {
  kind?: string; auc?: number; auc_resid?: number; d_prob?: number;
  r_brightness?: number; active_frac?: number; cv?: number; top_share?: number;
  p?: number; q?: number; verdict: Verdict;
}
interface Channel {
  id: string; layer: string; idx: number; group: string; profile: number[];
  auc: number; top_kind: string; d_prob: number; probe_delta?: number[];
  hypotheses: { h1: Hyp; h2: Hyp; h3: Hyp; h4: Hyp; h5: Hyp; h6: Hyp }; verdict: string;
}
interface Group { id: string; name: string; color: string; size: number }
interface AlexNetData {
  channels: Channel[]; groups: Group[]; kinds: string[]; kind_names: Record<string, string>;
  hypothesis_summary: { overall: Record<string, number>; tests: Record<string, Record<string, number>>; n_channels: number; n_hypotheses: number };
  hypotheses_spec: Record<string, string>;
  stimuli: { id: string; kind: string }[];
}

const TESTS = [
  { key: "h1", label: "H1", short: "tuned to a kind", title: "tuning" },
  { key: "h2", label: "H2", short: "causal on output", title: "causality" },
  { key: "h3", label: "H3", short: "not brightness", title: "control" },
  { key: "h4", label: "H4", short: "not silent", title: "participation" },
  { key: "h5", label: "H5", short: "exemplars agree", title: "consistency" },
  { key: "h6", label: "H6", short: "effect concentrated", title: "specificity" },
] as const;

const LAYERS = ["all", "conv1", "conv2", "conv3", "conv4", "conv5"];
const JOINTS = ["all", "supported", "shape only", "causal only", "refuted", "partial"];

function p(v?: number): string {
  if (v === undefined) return "—";
  if (v === 0) return "0";
  if (v < 0.0001) return v.toExponential(1);
  return v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

function Verdict({ v }: { v: Verdict }) {
  return <span className={`axh-v ${v}`}>{v}</span>;
}

const readout = (h: Hyp, k: string): string => {
  if (k === "h1") return `AUC ${fmt(h.auc ?? 0, 3)} · p ${p(h.p)}`;
  if (k === "h2") return `|Δp| ${(h.d_prob ?? 0).toFixed(4)} · p ${p(h.p)}`;
  if (k === "h3") return `residual AUC ${fmt(h.auc_resid ?? 0, 3)} · r ${fmt(h.r_brightness ?? 0, 2)}`;
  if (k === "h4") return `${Math.round((h.active_frac ?? 0) * 24)}/24 stimuli answered`;
  if (k === "h5") return `CV ${fmt(h.cv ?? 0, 2)} across the three exemplars`;
  return `top probe holds ${Math.round((h.top_share ?? 0) * 100)}% of the effect`;
};

const meaning = (h: Hyp, k: string): string => {
  if (k === "h1") return h.verdict === "accepted"
    ? "the preferred kind separates cleanly from the other 21 stimuli."
    : h.verdict === "rejected"
    ? "the preferred kind is not separable at this sample size."
    : "separation is too weak to call either way.";
  if (k === "h2") return h.verdict === "accepted"
    ? "zeroing it moves the base-class probability more than same-layer channels usually do."
    : h.verdict === "rejected"
    ? "the ablation effect is at or below the layer's ordinary range, so the channel is not load-bearing here."
    : "the effect sits inside the layer's ordinary spread.";
  if (k === "h3") return h.verdict === "accepted"
    ? "selectivity survives regressing out mean pixel brightness."
    : h.verdict === "rejected"
    ? "most of the apparent selectivity is explained by brightness."
    : "the brightness control removes too much contrast to decide.";
  if (k === "h4") return h.verdict === "accepted"
    ? "the channel participates across the battery, so a tuning claim is about a live unit."
    : h.verdict === "rejected"
    ? "the channel is silent on almost every stimulus; any apparent preference is noise."
    : "it answers on some stimuli only; participation is partial.";
  if (k === "h5") return h.verdict === "accepted"
    ? "the three exemplars of the preferred kind agree, so no single image carries the result."
    : h.verdict === "rejected"
    ? "one exemplar dominates the preferred kind's mean; the tuning claim is image-specific."
    : "exemplar agreement is moderate.";
  return h.verdict === "accepted"
    ? "the causal effect is concentrated on particular probes rather than smeared across all six."
    : h.verdict === "rejected"
    ? "the effect is spread almost evenly, which is what a non-specific perturbation looks like."
    : "the effect is neither concentrated nor uniform.";
};

function Conclusion({ c, data }: { c: Channel; data: AlexNetData }) {
  const h = c.hypotheses;
  const g = data.groups.find((x) => x.id === c.group);
  const kind = data.kind_names[h.h1.kind ?? c.top_kind];
  const nLayer = data.channels.filter((x) => x.layer === c.layer).length;
  return (
    <div className="axh-detail">
      <div className="axh-detail-head">
        <span className="mono">{c.id}</span>
        <span className="mono">{g?.name}</span>
        <span className="mono">joint verdict: {c.verdict}</span>
      </div>
      <p className="axh-detail-lead">
        Preferred kind <em>{kind}</em>. Six claims were written down before the numbers were read, and each one
        gets its own null. The same six are computed for all {data.hypothesis_summary.n_channels.toLocaleString()} channels.
      </p>
      <ol className="axh-steps">
        <li>
          <div className="axh-step-title">H1 · is it tuned to one kind?</div>
          <p>
            The three exemplars of <em>{kind}</em> were ranked against the other 21 stimuli by this channel's
            global-mean post-ReLU response. Exact permutation over every C(24,3) = 2,024 three-subset gives
            p = <b>{p(h.h1.p)}</b>{h.h1.q !== undefined ? <> (q = <b>{p(h.h1.q)}</b> after BH-FDR)</> : null}, with the
            8-way kind scan already corrected. <Verdict v={h.h1.verdict} /> — {meaning(h.h1, "h1")} {readout(h.h1, "h1")}.
          </p>
        </li>
        <li>
          <div className="axh-step-title">H2 · does zeroing it move the output?</div>
          <p>
            The channel was ablated to zero on each probe and the base-class probability re-read. Null: this
            channel is exchangeable with the other {nLayer} channels of {c.layer} (rank null). p = <b>{p(h.h2.p)}</b>.{" "}
            <Verdict v={h.h2.verdict} /> — {meaning(h.h2, "h2")}
          </p>
        </li>
        <li>
          <div className="axh-step-title">H3 · is it just brightness?</div>
          <p>
            Response was regressed on mean pixel intensity over the 24 stimuli and the kind contrast recomputed on
            the residuals. <Verdict v={h.h3.verdict} /> — {meaning(h.h3, "h3")}
          </p>
        </li>
        <li>
          <div className="axh-step-title">H4 · is the channel even live?</div>
          <p>
            A silent unit can look selective by rounding noise. Counted how many of the 24 stimuli moved it by at
            least 5% of its own peak response. <Verdict v={h.h4.verdict} /> — {meaning(h.h4, "h4")}
          </p>
        </li>
        <li>
          <div className="axh-step-title">H5 · do the three exemplars agree?</div>
          <p>
            If one image supplies the whole preferred-kind mean, the claim is about that image, not the kind.
            Measured how far the preferred kind's three responses spread relative to their mean.{" "}
            <Verdict v={h.h5.verdict} /> — {meaning(h.h5, "h5")}
          </p>
        </li>
        <li>
          <div className="axh-step-title">H6 · is the causal effect specific?</div>
          <p>
            Per-probe |Δp| values were kept rather than averaged. If the largest probe holds most of the six-probe
            effect, the channel does something particular; if every probe moves equally, it looks like an
            unspecific perturbation. <Verdict v={h.h6.verdict} /> — {meaning(h.h6, "h6")}
          </p>
        </li>
      </ol>
      <p className="axh-verdict-note">
        Joint rule: <b>supported</b> needs H1, H2, H4 and H5 accepted and H3 not rejected; <b>refuted</b> means
        H1, H3, H4 or H5 was rejected. This channel is <b>{c.verdict}</b>.
      </p>
    </div>
  );
}

function Matrix({ data, onPick, picked }: { data: AlexNetData; onPick: (id: string) => void; picked: string | null }) {
  const [hover, setHover] = useState<string | null>(null);
  const layers = LAYERS.filter((l) => l !== "all");
  return (
    <div className="axm">
      <div className="axm-legend">
        <span className="mono">six tests × {data.hypothesis_summary.n_channels.toLocaleString()} channels</span>
        <span className="axm-keys">
          <i className="accepted" /> accepted
          <i className="inconclusive" /> inconclusive
          <i className="rejected" /> rejected
        </span>
      </div>
      {layers.map((layer) => {
        const rows = data.channels.filter((c) => c.layer === layer);
        return (
          <section key={layer} className="axm-block">
            <header className="axm-block-head">
              <span className="mono axm-layer">{layer}</span>
              <span className="mono axm-dim">{rows.length} channels · {rows.length * 6} tests</span>
              <span className="axm-rates">
                {TESTS.map((t) => {
                  const acc = rows.filter((c) => c.hypotheses[t.key].verdict === "accepted").length;
                  return (
                    <span key={t.key} className="mono" title={`${t.label} accepted on ${acc}/${rows.length}`}>
                      {t.label} {Math.round((acc / rows.length) * 100)}%
                    </span>
                  );
                })}
              </span>
            </header>
            <div className="axm-body">
              <div className="axm-labels">
                {TESTS.map((t) => <span key={t.key} className="mono" title={t.short}>{t.label}</span>)}
              </div>
              <div
                className="axm-grid"
                style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}
              >
                {TESTS.map((t) => rows.map((c) => {
                  const v = c.hypotheses[t.key].verdict;
                  return (
                    <button
                      key={`${t.key}-${c.id}`}
                      type="button"
                      className={`axm-cell ${v}${picked === c.id ? " picked" : ""}`}
                      title={`${c.id} · ${t.label} ${t.short} · ${v} · ${readout(c.hypotheses[t.key], t.key)}`}
                      onClick={() => onPick(c.id)}
                      onMouseEnter={() => setHover(`${c.id} · ${t.label} ${t.title} · ${v}`)}
                      onMouseLeave={() => setHover(null)}
                    />
                  );
                }))}
              </div>
            </div>
          </section>
        );
      })}
      <p className="axm-read mono">{hover ?? "hover a cell for its channel and verdict · click to open the full protocol"}</p>
    </div>
  );
}

export default function TestsPage() {
  const { data, error, loading } = useJson<AlexNetData>(`${BASE}data/alexnet/alexnet.json`);
  const [view, setView] = useState<"matrix" | "ledger">("matrix");
  const [layer, setLayer] = useState("all");
  const [joint, setJoint] = useState("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const all = data?.channels ?? [];
    const q = query.trim().toLowerCase();
    return all.filter((c) =>
      (layer === "all" || c.layer === layer) &&
      (joint === "all" || c.verdict === joint) &&
      (!q || c.id.toLowerCase().includes(q)));
  }, [data, layer, joint, query]);

  const selected = useMemo(
    () => data?.channels.find((c) => c.id === open) ?? null,
    [data, open],
  );

  if (loading) return <div className="axh-state mono">loading test ledger…</div>;
  if (error) return <div className="axh-state mono">alexnet.json unavailable — {error}</div>;
  if (!data) return null;

  const layerCounts: Record<string, number> = {};
  for (const c of data.channels) layerCounts[c.layer] = (layerCounts[c.layer] ?? 0) + 1;
  const t = data.hypothesis_summary.tests;

  return (
    <div className="axh">
      <header className="axh-head">
        <div className="mono axh-kicker">
          hypothesis ledger · {data.hypothesis_summary.n_hypotheses.toLocaleString()} tests · {data.hypothesis_summary.n_channels.toLocaleString()} channels
        </div>
        <h1>Every channel, every test</h1>
        <p className="axh-sub">
          Six falsifiable claims per channel. The matrix is the whole result at a glance: one row per test, one
          column per channel, one colour per verdict. Click any cell to read exactly how that test was run.
        </p>
      </header>

      <section className="axh-protocol">
        <div className="axh-protocol-grid">
          <div>
            <span className="mono">stimuli</span>
            <p>8 kinds (vertical, horizontal, diagonal, circle, curve, colour, checker, noise) × 3 exemplars = 24 images, 224².</p>
          </div>
          <div>
            <span className="mono">response</span>
            <p>Global-mean post-ReLU activation of the channel on one forward pass per stimulus, after the checkpoint's own normalisation.</p>
          </div>
          {TESTS.map((test) => (
            <div key={test.key}>
              <span className="mono">{test.label} · {test.title}</span>
              <p>{data.hypotheses_spec[test.key]}</p>
            </div>
          ))}
          <div>
            <span className="mono">decision rule</span>
            <p>
              Accepted if the effect clears its threshold (p ≤ α where a test uses p); rejected if it falls clearly
              short; otherwise inconclusive. Nothing is inferred from a gap that the test cannot separate.
            </p>
          </div>
        </div>
        <p className="axh-note">
          Every number on this page is read from the analysis output, not typed in.{" "}
          <span className="mono">scripts/verify_alexnet.py</span> re-derives the counts, verdicts and group
          partitions from the raw records and fails if they disagree.
        </p>
      </section>

      <section className="axh-summary">
        {TESTS.map((test) => {
          const counts = t[test.key] ?? {};
          const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
          return (
            <div key={test.key} className="axh-summary-card">
              <span className="mono">{test.label} · {test.short}</span>
              <div className="axh-nums">
                <b>{counts.accepted ?? 0}</b><i>accepted</i>
                <b>{counts.rejected ?? 0}</b><i>rejected</i>
                <b>{counts.inconclusive ?? 0}</b><i>inconclusive</i>
              </div>
              <div className="axh-bar">
                <span className="accepted" style={{ width: `${((counts.accepted ?? 0) / total) * 100}%` }} />
                <span className="inconclusive" style={{ width: `${((counts.inconclusive ?? 0) / total) * 100}%` }} />
                <span className="rejected" style={{ width: `${((counts.rejected ?? 0) / total) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </section>

      <div className="axm-switch">
        <button type="button" className={view === "matrix" ? "on" : ""} onClick={() => setView("matrix")}>matrix</button>
        <button type="button" className={view === "ledger" ? "on" : ""} onClick={() => setView("ledger")}>ledger</button>
      </div>

      {view === "matrix" ? (
        <>
          <Matrix data={data} picked={open} onPick={setOpen} />
          <div className="axh-controls">
            <label>
              <span className="mono">open channel</span>
              <select value={open ?? ""} onChange={(e) => setOpen(e.target.value || null)}>
                <option value="">choose…</option>
                {(layer === "all" ? data.channels : rows).map((c) => (
                  <option key={c.id} value={c.id}>{c.id}</option>
                ))}
              </select>
            </label>
            <span className="mono axh-count">{selected ? `${selected.id} · ${selected.verdict}` : "no channel open"}</span>
          </div>
          {selected ? <Conclusion c={selected} data={data} /> : null}
        </>
      ) : (
        <>
          <section className="axh-controls">
            <label>
              <span className="mono">layer</span>
              <select value={layer} onChange={(e) => setLayer(e.target.value)}>
                {LAYERS.map((l) => (
                  <option key={l} value={l}>{l === "all" ? `all (${data.channels.length})` : `${l} (${layerCounts[l] ?? 0})`}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="mono">joint verdict</span>
              <select value={joint} onChange={(e) => setJoint(e.target.value)}>
                {JOINTS.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </label>
            <label className="axh-search">
              <span className="mono">channel</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="conv1.7" />
            </label>
            <span className="mono axh-count">{rows.length} shown</span>
          </section>

          <table className="axh-table">
            <thead>
              <tr>
                <th>channel</th>
                <th>population</th>
                {TESTS.map((test) => <th key={test.key}>{test.label} {test.title}</th>)}
                <th>joint</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <Fragment key={c.id}>
                  <tr className={open === c.id ? "on" : ""} onClick={() => setOpen(open === c.id ? null : c.id)}>
                    <td className="mono">{c.id}</td>
                    <td>{data.groups.find((g) => g.id === c.group)?.name}</td>
                    {TESTS.map((test) => <td key={test.key}><Verdict v={c.hypotheses[test.key].verdict} /></td>)}
                    <td className="mono">{c.verdict}</td>
                  </tr>
                  {open === c.id ? (
                    <tr className="axh-expand"><td colSpan={9}><Conclusion c={c} data={data} /></td></tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
