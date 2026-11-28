import { useEffect, useState } from "react";

export const RUN_ID = "pythia-14m-pilot";
const BASE = import.meta.env.BASE_URL;
export const DATA_ROOT = `${BASE}data/${RUN_ID}`;

export type Status = "accepted" | "rejected" | "inconclusive";

export interface RunMeta {
  run_id: string;
  model: { model: string; device: string; dtype: string; n_neurons: number; layers: number[]; params: number; load_seconds: number };
  config: Record<string, unknown>;
  corpus: { n_prompts: number; kinds: Record<string, number>; diagnostic_ids: string[] };
  coverage: { neurons_in_scope: number; evidence_complete: number; hypotheses_complete: number; direct_ablation_complete: number; missing: number; fraction: number; probe_ids: string[] };
  verdicts: Record<Status, number>;
  hypotheses: { n: number; by_family: Record<string, number>; accepted: number; rejected: number; inconclusive: number };
  confidence_histogram: Record<string, number>;
  layers: Record<string, { n: number; accepted: number; rejected: number; inconclusive: number; mean_top_auc: number; mean_abs_d_nll: number }>;
  concepts: Record<string, number>;
  gallery: GalleryItem[];
  accepted_examples: Example[];
  rejected_examples: Example[];
  layer_context: Record<string, { n: number; median_abs_d_nll: number; mad: number; max_abs_d_nll: number }>;
  timings: Record<string, number | boolean>;
  space: { budget_bytes: number; usage_bytes: number; tiers: Record<string, number>; files: number };
  provenance: { generator: string; llm_configured: boolean; measured: boolean; measurement: string; version: string };
  methods: Record<string, unknown>;
  references: Reference[];
  caveats: string[];
  artifacts: Record<string, string | number>;
}

export interface Reference { id: string; title: string; authors: string; url: string; use: string }

export interface GalleryItem {
  nid: string; layer: number; concept: string | null; auc: number | null;
  statement: string; confidence: number; family: string; dla_score?: number | null;
}

export interface Example {
  nid: string; layer: number; hid?: string; statement: string;
  confidence: number; family: string; q?: number | null;
}

export interface NeuronIndexItem {
  id: string; l: number; i: number; ch: number;
  c: string | null; a: number | null; attr: number; ce: number;
  acc: number; rej: number; inc: number; conf: number; st: Status; h: string;
}

export interface Concept {
  kind: string; scope: "prompt" | "token"; auc: number; d: number; z: number;
  n_pos: number; n_neg: number; auc_half_min?: number | null;
}

export interface TestResult {
  test: string; value: string; raw: number | null; llr: number;
  supports: "support" | "against" | "neutral"; detail: string;
}

export interface Hypothesis {
  hid: string; family: string; target?: string | null; targets?: string[];
  pole?: "pos" | "neg"; statement: string; mechanism?: string;
  prediction: string; falsifier?: string; status: Status; confidence: number;
  prior: number; q?: number | null; p?: number | null; veto?: string | null;
  tests: TestResult[]; n_support: number; n_against: number;
  evidence_quality: "strong" | "moderate" | "weak"; logodds: number;
  provenance: string; dla_score?: number | null;
}

export interface Causal {
  probe_ids: string[]; probe_kinds: string[]; d_nll: number[]; d_logp: number[];
  mean_abs_d_nll: number; max_abs_d_nll: number;
}

export interface NeuronRecord {
  id: string; layer: number; index: number; expert: number | null; shared: boolean;
  status: Status; confidence: number; headline: string;
  top_concept: string | null; top_auc: number | null;
  counts: { accepted: number; rejected: number; inconclusive: number };
  evidence: {
    stats: { mean: number; std: number; p95: number; p99: number; max: number; frac_active: number; kurtosis: number | null };
    concepts: Concept[];
    dla: { pos: [string, number][]; neg: [string, number][] };
    attribution: { loss_mean: number; loss_final: number; loss_z: number; final_z: number };
    dla_token_auc: number | null; dla_token_n: number;
    causal: Causal;
    kind_stats: Record<string, { act: number; attr: number; attr_z: number }>;
    exemplars: { prompt_id: string; kind: string; token: string; activation: number; context: string; position: number }[];
  };
  hypotheses: Hypothesis[];
}

export interface HypothesisIndex {
  nid: string; layer: number; hid: string; family: string;
  statement: string; status: Status; confidence: number; q?: number | null;
  target?: string | null; provenance: string; support: number; against: number;
}

const cache = new Map<string, Promise<unknown>>();

export function loadJson<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${r.statusText} — ${path}`);
      return r.json();
    }));
  }
  return cache.get(path) as Promise<T>;
}

export function useJson<T>(path: string | null): { data: T | null; error: string | null; loading: boolean } {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null, error: null, loading: !!path,
  });
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setState({ data: null, error: null, loading: true });
    loadJson<T>(path)
      .then((d) => alive && setState({ data: d, error: null, loading: false }))
      .catch((e) => alive && setState({ data: null, error: String(e), loading: false }));
    return () => { alive = false; };
  }, [path]);
  return state;
}

export const useRun = () => useJson<RunMeta>(`${DATA_ROOT}/run.json`);
export const useIndex = () => useJson<NeuronIndexItem[]>(`${DATA_ROOT}/neurons.index.json`);
export const useHypIndex = () => useJson<HypothesisIndex[]>(`${DATA_ROOT}/hypotheses.index.json`);

export function neuronPath(id: string) {
  return `#/neuron/${id}`;
}

export function fmt(x: number | null | undefined, d = 2): string {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  if (Math.abs(x) >= 100) return x.toFixed(0);
  if (Math.abs(x) >= 10) return x.toFixed(1);
  return x.toFixed(d);
}

export function num(x: number | null | undefined): string {
  if (x === null || x === undefined) return "—";
  return Math.round(x).toLocaleString("en-US");
}

export function pct(x: number | null | undefined, d = 1): string {
  return x === null || x === undefined ? "—" : `${(x * 100).toFixed(d)}%`;
}

export interface GroupPoint {
  id: string; x: number; y: number; g: string; l: number; auc: number;
}

export interface GroupMember {
  id: string; layer: number; auc: number; conf: number | null;
  concept: string | null; d_nll: number;
}

export interface NeuronGroup {
  id: string; name: string; kind: string; second_kind: string;
  role: string; causal_label: string; share_positive: number; mean_abs_attr: number;
  color: string; size: number; share: number; layers: Record<string, number>;
  profile: number[]; profile_act: number[]; profile_attr_z: number[];
  mean_auc: number; mean_abs_d_nll: number;
  top_tokens: string[]; exemplar_kinds: string[]; description: string;
  members: GroupMember[];
}

export interface GroupsData {
  run_id: string; n_neurons: number; k: number; silhouette: number;
  kinds: string[]; kind_names: Record<string, string>; method: string;
  groups: NeuronGroup[]; points: GroupPoint[];
}

export const STATUS_LABEL: Record<Status, string> = {
  accepted: "Accepted", rejected: "Rejected", inconclusive: "Inconclusive",
};

export const FAMILY_LABEL: Record<string, string> = {
  concept_detector: "Concept detector",
  polysemantic: "Polysemantic",
  output_promoter: "Output promoter",
  output_suppressor: "Output suppressor",
  circuit_member: "Circuit member",
  redundant: "Redundant",
};

export const CONCEPT_LABEL: Record<string, string> = {
  factual: "Factual recall", syntax: "Syntax & agreement", induction: "Induction / copying",
  arithmetic: "Arithmetic", code: "Code", multilingual: "Multilingual", sentiment: "Sentiment",
  negation: "Negation", safety: "Safety / refusal", coreference: "Coreference",
  temporal: "Temporal", geography: "Geography", biology: "Biology", logic: "Logic",
  format: "Format & punctuation",
};

export const conceptLabel = (c: string | null | undefined) => (c ? CONCEPT_LABEL[c] ?? c : "Untuned");

export function layerFromId(id: string): number {
  const m = id.match(/^L(\d+)/);
  return m ? Number(m[1]) : 0;
}

export function shortId(id: string): string {
  return id.replace(".N", " · n");
}
