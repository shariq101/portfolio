const PARTS = [
  {
    label: "I · Foundations",
    items: [
      ["01-the-problem.html", "1. The problem"],
      ["02-information-and-redundancy.html", "2. Information and redundancy"],
    ],
  },
  {
    label: "II · The classical stack",
    items: [
      ["03-classical-toolkit.html", "3. The classical toolkit"],
      ["04-statistical-decipherment.html", "4. Statistical decipherment"],
    ],
  },
  {
    label: "III · Parallel text and neural models",
    items: [
      ["05-alignment-and-parallel-text.html", "5. Alignment and parallel text"],
      ["06-neural-sequence-models.html", "6. Neural sequence models"],
      ["07-unsupervised-decipherment.html", "7. Unsupervised decipherment"],
    ],
  },
  {
    label: "IV · Foundation models",
    items: [["08-foundation-models-and-llms.html", "8. Foundation models and LLMs"]],
  },
  {
    label: "V · The epigraphic turn",
    items: [["09-the-epigraphic-turn.html", "9. The epigraphic turn"]],
  },
  {
    label: "VI · Science and frontier",
    items: [
      ["10-evaluation.html", "10. Evaluation and epistemics"],
      ["11-frontier.html", "11. The frontier program"],
    ],
  },
];

const here = location.pathname.split("/").pop();
const toc = document.querySelector(".toc");
if (toc) {
  toc.innerHTML = `<h4>Contents</h4>` + PARTS.map((p) =>
    `<div class="part">${p.label}</div>` +
    p.items.map(([href, label]) =>
      `<a href="${href}"${href === here ? ' class="on"' : ""}>${label}</a>`).join("")
  ).join("");
}
