(async function () {
  const s = await VA.init("experiments");
  if (!s) return;
  const d = await VA.data("experiments");
  const exps = d.experiments || [];
  const counts = d.counts || {};
  let filter = "";

  const nok = counts.supported ?? 0, nno = counts.not_supported ?? 0, nu = counts.underpowered ?? 0;
  document.getElementById("n-ok").textContent = nok;
  document.getElementById("n-no").textContent = nno;
  document.getElementById("n-u").textContent = nu;
  document.getElementById("ex-kpis").innerHTML = [
    [d.n_experiments ?? exps.length, "cards", "pre-registered"],
    [d.n_hypotheses ?? "—", "hypotheses", "with a status rule"],
    [nok, "supported", "inequality passed"],
    [nno + nu, "null / underpowered", "printed, not dropped"],
  ].map(([v, k, n]) => `<div class="kpi"><div class="v">${VA.fmt(v, 0)}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  function card(e) {
    const hyps = (e.hypotheses || []).map((h) => `<div class="hyp-row"><div class="hid">${h.id}</div><div><div class="ht">${VA.esc(h.text)}</div><div class="he">${VA.esc(h.evidence || "")}${h.n != null ? ` · n = ${VA.fmt(h.n, 0)}` : ""}</div></div><div>${VA.status(h.status)}</div></div>`).join("");
    const links = (e.viz || []).map((v) => `<a class="pill" href="${VA.esc(v)}">${VA.esc(v.replace(".html", ""))}</a>`).join("");
    return `<article class="exp-card" id="${VA.esc(e.id)}">
      <div class="top"><span class="eid">${VA.esc(e.id)}</span><h3>${VA.esc(e.title)}</h3><span class="cap" style="margin-left:auto">${VA.esc(e.scope || "")}</span></div>
      <div class="q">${VA.esc(e.question || "")}</div>
      ${hyps}
      <div class="verdict">${VA.esc(e.verdict || "")}</div>
      <div class="limits">${VA.esc(e.limits || "")}</div>
      <div class="chip-row" style="margin-top:10px">${links}</div>
    </article>`;
  }

  function render() {
    const list = exps.filter((e) => !filter || (e.hypotheses || []).some((h) => h.status === filter));
    document.getElementById("cards").innerHTML = list.map(card).join("") || `<div class="no-data">No cards with this status.</div>`;
    document.getElementById("shown").textContent = `${list.length} / ${exps.length} cards`;
  }
  document.querySelectorAll("#filter button").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.f;
    document.querySelectorAll("#filter button").forEach((x) => x.classList.toggle("on", x === b));
    render();
  }));
  render();
  if (location.hash) {
    const el = document.querySelector(location.hash);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }
})();
