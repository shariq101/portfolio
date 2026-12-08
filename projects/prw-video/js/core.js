/* Small helpers shared by every view. */

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

export const num = (value, digits = 4) =>
  value === null || value === undefined || Number.isNaN(Number(value))
    ? '—'
    : Number(value).toFixed(digits);

export const pct = (value, digits = 1) =>
  value === null || value === undefined ? '—' : `${(Number(value) * 100).toFixed(digits)}%`;

export const duration = (seconds) => {
  if (seconds === null || seconds === undefined) return '—';
  if (seconds < 120) return `${Math.round(seconds)} s`;
  if (seconds < 7200) return `${(seconds / 60).toFixed(0)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
};

export const ink = (value, digits = 4) =>
  `<span class="mono tnum">${num(value, digits)}</span>`;

export const iou = (a, b) => {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[2], b[2]);
  const y2 = Math.min(a[3], b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - inter;
  return union > 0 ? inter / union : 0;
};

/* The PRW/SeqNet threshold: 0.5 for normal boxes, lower for tiny people. */
export const adaptiveThreshold = (box) => {
  const w = Math.max(0, box[2] - box[0]);
  const h = Math.max(0, box[3] - box[1]);
  return Math.min(0.5, (w * h) / ((w + 10) * (h + 10)));
};

export const barCell = (value, max, digits = 4, alt = false) => {
  const width = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return `<div class="barcell"><span class="mono tnum">${num(value, digits)}</span>
    <span class="bartrack"><i class="barfill${alt ? ' alt' : ''}" style="width:${(width * 100).toFixed(1)}%"></i></span></div>`;
};
