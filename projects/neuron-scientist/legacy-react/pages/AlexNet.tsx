import { useMemo, useRef, useState } from "react";
import { fmt, useJson } from "../data";
import "../alexnet.css";

const BASE = import.meta.env.BASE_URL;

interface Stimulus { id: string; kind: string; path: string }
type Verdict = "accepted" | "rejected" | "inconclusive";
interface Hyp { kind?: string; auc?: number; auc_resid?: number; d_prob?: number; r_brightness?: number; p: number; q?: number; verdict: Verdict }
interface Channel {
  id: string; layer: string; idx: number; group: string; profile: number[]; act: number[];
  auc: number; top_kind: string; top_stim: string; d_prob: number;
  hypotheses: { h1: Hyp; h2: Hyp; h3: Hyp }; verdict: string;
}
interface Group {
  id: string; name: string; kind: string; second_kind: string; color: string; size: number;
  layers: Record<string, number>; profile: number[]; mean_auc: number; mean_d_prob: number;
  channels: string[]; top_stimuli: string[]; causal_label?: string;
}
interface Layer { name: string; channels: number; spatial: number | null; analyzed: boolean; kind: "conv" | "fc" }
interface AlexNetData {
  model: string; weights: string; n_channels_analyzed: number; stimuli: Stimulus[];
  kinds: string[]; kind_names: Record<string, string>; layers: Layer[];
  channels: Channel[]; groups: Group[];
  hypothesis_summary: { overall: Record<string, number>; tests: Record<string, Record<string, number>>; n_channels: number; n_hypotheses: number };
  hypotheses_spec: Record<string, string>;
  method: string; caveats: string[];
}

const KIND_SHORT: Record<string, string> = {
  vertical_edge: "vert", horizontal_edge: "horiz", diagonal_edge: "diag", circle: "circle",
  curve: "curve", colour_patch: "colour", checker: "texture", noise: "hfreq",
};

const VERDICT_LABEL: Record<Verdict, string> = {
  accepted: "accepted", rejected: "rejected", inconclusive: "inconclusive",
};

function fmtEffect(x: number): string {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  if (Math.abs(x) < 0.001) return x.toExponential(1).replace("e-0", "e-");
  return x.toFixed(4);
}

function VerdictPill({ v }: { v: Verdict }) {
  return <span className={`axv-pill ${v}`}>{VERDICT_LABEL[v]}</span>;
}

function StackBar({ counts, total }: { counts: Record<string, number>; total: number }) {
  const order: Verdict[] = ["accepted", "inconclusive", "rejected"];
  return (
    <div className="axv-stack">
      {order.map((k) => (
        <span key={k} className={k} style={{ width: `${(100 * (counts[k] ?? 0)) / total}%` }} />
      ))}
    </div>
  );
}

export default function AlexNetPage() {
  const { data, error, loading } = useJson<AlexNetData>(`${BASE}data/alexnet/alexnet.json`);
  const [hoverGroup, setHoverGroup] = useState<string | null>(null);
  const [pinnedGroup, setPinnedGroup] = useState<string | null>(null);
  const [hoverChannel, setHoverChannel] = useState<Channel | null>(null);
  const [pinnedChannel, setPinnedChannel] = useState<Channel | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const active = hoverGroup ?? pinnedGroup;
  const groupById = useMemo(() => new Map((data?.groups ?? []).map((g) => [g.id, g])), [data]);
  const stimById = useMemo(() => new Map((data?.stimuli ?? []).map((s) => [s.id, s])), [data]);
  const byLayer = useMemo(() => {
    const m = new Map<string, Channel[]>();
    for (const c of data?.channels ?? []) m.set(c.layer, [...(m.get(c.layer) ?? []), c]);
    for (const l of m.values()) l.sort((a, b) => a.idx - b.idx);
    return m;
  }, [data]);

  if (loading) return <div className="axv-state mono">loading AlexNet audit…</div>;
  if (error) return <div className="axv-state mono">alexnet.json unavailable — {error}</div>;
  if (!data) return null;

  const activeGroup = active ? groupById.get(active) ?? null : null;
  const inspector = pinnedChannel ?? hoverChannel ??
    (activeGroup ? data.channels.find((c) => c.group === activeGroup.id) ?? null : data.channels[0]);
  const hyp = data.hypothesis_summary;

  return (
    <div className="axv">
      <header className="axv-hero">
        <div className="mono axv-kicker">vision audit · {hyp.n_hypotheses.toLocaleString()} tests</div>
        <h1>AlexNet, unit by unit</h1>
        <p className="axv-sub">
          1,152 conv channels, each measured, each given falsifiable claims — and six of them tested.
        </p>
        <div className="axv-stats">
          <div><span className="mono">channels</span><strong>{data.n_channels_analyzed.toLocaleString()}</strong></div>
          <div><span className="mono">hypotheses</span><strong>{hyp.n_hypotheses.toLocaleString()}</strong></div>
          <div><span className="mono">supported</span><strong>{hyp.overall.supported ?? 0}</strong></div>
          <div><span className="mono">refuted</span><strong>{hyp.overall.refuted ?? 0}</strong></div>
          <div><span className="mono">populations</span><strong>{data.groups.length}</strong></div>
        </div>
      </header>

      <section className="axv-hypo-strip">
        {(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((k) => {
          const t = hyp.tests[k] ?? {};
          const total = Object.values(t).reduce((a, b) => a + b, 0) || 1;
          const labels = {
            h1: "H1 · tuned to a kind",
            h2: "H2 · causal on the output",
            h3: "H3 · not brightness",
            h4: "H4 · not silent",
            h5: "H5 · exemplars agree",
            h6: "H6 · effect concentrated",
          };
          return (
            <div key={k} className="axv-hypo-card">
              <div className="mono axv-hypo-name">{labels[k]}</div>
              <div className="axv-hypo-nums">
                <b>{t.accepted ?? 0}</b><span>accepted</span>
                <b>{t.rejected ?? 0}</b><span>rejected</span>
              </div>
              <StackBar counts={t} total={total} />
              <p>{data.hypotheses_spec[k]}</p>
            </div>
          );
        })}
        <div className="axv-hypo-card overall">
          <div className="mono axv-hypo-name">joint verdict</div>
          <div className="axv-verdicts">
            {Object.entries(hyp.overall).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <div key={k}><span>{k}</span><b className="mono">{n}</b></div>
            ))}
          </div>
        </div>
      </section>

      <section className="axv-stage" ref={stageRef}>
        <div className="axv-stage-head">
          <div className="mono axv-stage-title">architecture · conv1 → fc8</div>
          <div className="axv-stage-hint mono">
            {activeGroup ? `${activeGroup.size} channels lit · ${activeGroup.name}` : "hover a population to light up the stack"}
          </div>
        </div>

        <div className="axv-stage-body">
          <aside className="axv-rail">
            <div className="mono axv-rail-title">populations</div>
            {data.groups.map((g) => (
              <button
                key={g.id}
                className={`axv-group ${active === g.id ? "on" : ""}`}
                onMouseEnter={() => setHoverGroup(g.id)}
                onMouseLeave={() => setHoverGroup(null)}
                onClick={() => setPinnedGroup(pinnedGroup === g.id ? null : g.id)}
              >
                <span className="axv-dot" style={{ background: g.color, boxShadow: `0 0 10px ${g.color}` }} />
                <span className="axv-group-name">{g.name}</span>
                <span className="axv-group-n mono">{g.size}</span>
                <span className="axv-group-bar">
                  <span style={{ width: `${Math.round((g.mean_auc - 0.5) * 200)}%`, background: g.color }} />
                </span>
              </button>
            ))}
            {pinnedGroup && (
              <button className="axv-clear mono" onClick={() => setPinnedGroup(null)}>clear selection</button>
            )}
          </aside>

          <div className="axv-main">
          <div className="axv-arch-wrap" onMouseMove={(e) => {
            if (!tip) return;
            const r = stageRef.current?.getBoundingClientRect();
            if (!r) return;
            setTip({ x: e.clientX - r.left, y: e.clientY - r.top });
          }}>
            <div className="axv-arch">
              {data.layers.map((layer) => {
                const chans = byLayer.get(layer.name) ?? [];
                return (
                  <div key={layer.name} className="axv-col">
                    <div className="axv-col-head">
                      <b>{layer.name}</b>
                      <span className="mono">{layer.channels}{layer.spatial ? ` · ${layer.spatial}²` : ""}</span>
                    </div>
                    {layer.analyzed ? (
                      <div
                        className="axv-sheet"
                        style={{
                          gridTemplateColumns: `repeat(${Math.max(4, Math.round(Math.sqrt(chans.length * 0.57)))}, minmax(0, 1fr))`,
                          gridTemplateRows: `repeat(${Math.ceil(chans.length / Math.max(4, Math.round(Math.sqrt(chans.length * 0.57))))}, minmax(0, 1fr))`,
                          ...(() => {
                            const n = active ? chans.filter((c) => c.group === active).length : 0;
                            const col = active ? groupById.get(active)?.color : null;
                            return n && col
                              ? { borderColor: `${col}3a` }
                              : {};
                          })(),
                        }}
                      >
                        {chans.map((c) => {
                          const g = groupById.get(c.group);
                          const isOn = active ? c.group === active : false;
                          const dim = !!active && !isOn;
                          const strength = Math.max(0, Math.min(1, (c.auc - 0.5) / 0.5));
                          return (
                            <button
                              key={c.id}
                              className={`axv-cell ${isOn ? "on" : ""} ${pinnedChannel?.id === c.id ? "pinned" : ""}`}
                              style={{
                                background: g?.color ?? "#777",
                                opacity: dim ? 0.07 : active ? 1 : 0.22 + 0.5 * strength,
                                filter: dim ? "saturate(0.15)" : "none",
                                boxShadow: undefined,
                              }}
                              onMouseEnter={(e) => {
                                setHoverChannel(c);
                                const r = stageRef.current?.getBoundingClientRect();
                                if (r) setTip({ x: e.clientX - r.left, y: e.clientY - r.top });
                              }}
                              onMouseLeave={() => { setHoverChannel(null); setTip(null); }}
                              onClick={() => { setPinnedChannel(c); setPinnedGroup(c.group); }}
                              aria-label={c.id}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="axv-fc">
                        <span className="mono">not audited</span>
                        <span className="axv-fc-n mono">{layer.channels.toLocaleString()}</span>
                      </div>
                    )}
                    <div className="axv-col-foot mono">
                      {layer.analyzed ? (active ? (
                        <span style={{ color: groupById.get(active)?.color }}>
                          {chans.filter((c) => c.group === active).length} here
                        </span>
                      ) : (
                        <span>{(() => {
                          const gc: Record<string, number> = {};
                          for (const c of chans) gc[c.group] = (gc[c.group] ?? 0) + 1;
                          const top = Object.entries(gc).sort((a, b) => b[1] - a[1])[0];
                          return top ? `${groupById.get(top[0])?.name.split(" ")[0]} ${top[1]}` : "";
                        })()}</span>
                      )) : "readout layer"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        {tip && hoverChannel && (
          <div className="axv-tip" style={{ left: tip.x + 16, top: tip.y + 14 }}>
            <div className="mono axv-tip-id">{hoverChannel.id}</div>
            <div className="axv-tip-row"><span>group</span><b>{groupById.get(hoverChannel.group)?.name}</b></div>
            <div className="axv-tip-row"><span>AUC</span><b>{fmt(hoverChannel.auc, 3)}</b></div>
            <div className="axv-tip-row"><span>Δp</span><b>{fmtEffect(hoverChannel.d_prob)}</b></div>
            <div className="axv-tip-row"><span>verdict</span><b>{hoverChannel.verdict}</b></div>
            {stimById.get(hoverChannel.top_stim) && (
              <img src={`${BASE}data/alexnet/${stimById.get(hoverChannel.top_stim)!.path}`} alt="" />
            )}
          </div>
        )}

        <div className="axv-inspect">
          <div className="axv-card">
            <div className="mono axv-card-title">channel inspector</div>
            {inspector ? (
              <>
                <div className="axv-chan-head">
                  <strong>{inspector.id}</strong>
                  <span className="mono">{inspector.layer} · channel {inspector.idx}</span>
                </div>
                <div className="axv-chan-grid">
                  <div><span className="mono">population</span><b>{groupById.get(inspector.group)?.name}</b></div>
                  <div><span className="mono">preferred kind</span><b>{data.kind_names[inspector.top_kind]}</b></div>
                  <div><span className="mono">selectivity AUC</span><b>{fmt(inspector.auc, 3)}</b></div>
                  <div><span className="mono">ablation |Δp|</span><b>{fmtEffect(inspector.d_prob)}</b></div>
                </div>
                <div className="axv-profile">
                  {inspector.profile.map((v, i) => (
                    <div key={data.kinds[i]} className="axv-prof-col" title={data.kind_names[data.kinds[i]]}>
                      <span className="axv-prof-bar">
                        <i style={{
                          height: `${Math.max(6, Math.min(52, Math.abs(v) * 26))}px`,
                          background: groupById.get(inspector.group)?.color ?? "#888",
                        }} />
                      </span>
                      <em>{KIND_SHORT[data.kinds[i]]}</em>
                    </div>
                  ))}
                </div>
                <div className="axv-hyp-list">
                  <div className="axv-hyp-row">
                    <span className="mono">H1</span>
                    <p>tuned to {data.kind_names[inspector.hypotheses.h1.kind ?? inspector.top_kind]}</p>
                    <span className="mono axv-stat">AUC {fmt(inspector.hypotheses.h1.auc ?? 0, 3)} · p {fmt(inspector.hypotheses.h1.p, 4)}</span>
                    <VerdictPill v={inspector.hypotheses.h1.verdict} />
                  </div>
                  <div className="axv-hyp-row">
                    <span className="mono">H2</span>
                    <p>zeroing it moves the base class</p>
                    <span className="mono axv-stat">|Δp| {fmtEffect(inspector.d_prob)} · p {fmt(inspector.hypotheses.h2.p, 3)}</span>
                    <VerdictPill v={inspector.hypotheses.h2.verdict} />
                  </div>
                  <div className="axv-hyp-row">
                    <span className="mono">H3</span>
                    <p>survives brightness control</p>
                    <span className="mono axv-stat">AUC′ {fmt(inspector.hypotheses.h3.auc_resid ?? 0, 3)} · r {fmt(inspector.hypotheses.h3.r_brightness ?? 0, 2)}</span>
                    <VerdictPill v={inspector.hypotheses.h3.verdict} />
                  </div>
                </div>
              </>
            ) : <p className="axv-muted">hover a channel.</p>}
          </div>

          <div className="axv-card">
            <div className="mono axv-card-title">population</div>
            {activeGroup ? (
              <>
                <h3 style={{ color: activeGroup.color }}>{activeGroup.name}</h3>
                <div className="axv-pop-meta mono">
                  {activeGroup.size} channels · AUC {fmt(activeGroup.mean_auc, 3)} · |Δp| {fmtEffect(activeGroup.mean_d_prob)}
                </div>
                <div className="axv-depth">
                  {Object.entries(activeGroup.layers).sort().map(([L, n]) => (
                    <div key={L} className="axv-depth-row">
                      <span className="mono">{L}</span>
                      <span className="axv-depth-track">
                        <span style={{ width: `${(n / Math.max(...Object.values(activeGroup.layers))) * 100}%`, background: activeGroup.color }} />
                      </span>
                      <span className="mono">{n}</span>
                    </div>
                  ))}
                </div>
                <div className="axv-strong">
                  <div className="mono axv-strong-title">strongest causal members</div>
                  {data.channels
                    .filter((c) => c.group === activeGroup.id)
                    .sort((a, b) => b.d_prob - a.d_prob)
                    .slice(0, 4)
                    .map((c) => (
                      <button key={c.id} className="axv-strong-row" onClick={() => setPinnedChannel(c)}>
                        <span className="mono">{c.id}</span>
                        <span className="mono">{c.verdict}</span>
                        <span className="mono">|Δp| {fmtEffect(c.d_prob)}</span>
                      </button>
                    ))}
                </div>
                <div className="axv-stims">
                  {activeGroup.top_stimuli.slice(0, 4).map((sid) => {
                    const s = stimById.get(sid);
                    return s ? (
                      <figure key={sid}>
                        <img src={`${BASE}data/alexnet/${s.path}`} alt={sid} />
                        <figcaption className="mono">{s.kind.replace("_", " ")}</figcaption>
                      </figure>
                    ) : null;
                  })}
                </div>
              </>
            ) : (
              <p className="axv-muted">
                Pick a population on the left. Every channel in it lights up across all five conv layers at once.
              </p>
            )}
          </div>
          </div>
        </div>
        </div>
      </section>

      <section className="axv-method">
        <span className="mono">method</span>
        <p>{data.method}</p>
        {data.caveats.map((c) => <p key={c} className="muted">{c}</p>)}
      </section>
    </div>
  );
}
