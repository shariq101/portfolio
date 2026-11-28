/* Reading apparatus: the progress hairline, the chapter rail, and a small
   keyboard courtesy (j/k move to the next/previous chapter). No framework. */
(() => {
  const bar = document.getElementById("progress");
  const doc = document.documentElement;
  const update = () => {
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (bar) bar.style.width = (p * 100).toFixed(2) + "%";
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();

  const rail = [...document.querySelectorAll(".rail a")];
  const targets = rail
    .map((a) => ({ a, el: document.querySelector(a.getAttribute("href")) }))
    .filter((x) => x.el);
  if (targets.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const pair = targets.find((x) => x.el === e.target);
          if (pair) pair.a.classList.toggle("on", e.isIntersecting);
        });
      },
      { rootMargin: "-38% 0px -54% 0px", threshold: 0 }
    );
    targets.forEach((x) => io.observe(x.el));
  }

  const chapters = [...document.querySelectorAll("section.chapter")];
  let current = -1;
  const findCurrent = () => {
    const y = window.scrollY + window.innerHeight * 0.28;
    let idx = -1;
    chapters.forEach((c, i) => {
      if (c.offsetTop <= y) idx = i;
    });
    return idx;
  };
  document.addEventListener("keydown", (e) => {
    if (e.target.matches("input, textarea, select, button")) return;
    if (e.key !== "j" && e.key !== "k") return;
    current = findCurrent();
    const next = e.key === "j" ? current + 1 : current - 1;
    if (chapters[next]) {
      e.preventDefault();
      chapters[next].scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
})();
