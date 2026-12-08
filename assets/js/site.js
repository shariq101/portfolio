/* ==========================================================================
   Rendering — reads window.PORTFOLIO (assets/js/data.js) and fills the page.
   No dependencies, no build step.
   ========================================================================== */

(function () {
  "use strict";

  var P = window.PORTFOLIO || { profile: {}, works: [], books: [], writing: [] };
  var profile = P.profile || {};
  var works = (P.works || []).slice();
  var books = (P.books || []).slice();
  var writing = (P.writing || []).slice();
  var archive = (P.archive || []).slice();
  var imageMap = P.images || {};
  var bookImageMap = P.bookImages || {};
  works.forEach(function (w) {
    if (imageMap[w.id]) w.image = imageMap[w.id];
  });
  books.forEach(function (b) {
    if (bookImageMap[b.title]) b.image = bookImageMap[b.title];
  });
  var ladder = works
    .filter(function (w) {
      return w.ladder;
    })
    .sort(function (a, b) {
      return a.ladder.rung - b.ladder.rung;
    });

  var ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return ESCAPES[ch];
    });
  }

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function repoUrl(slug) {
    if (!slug) return "";
    if (/^https?:\/\//i.test(slug)) return slug;
    if (!profile.github) return "";
    return profile.github.replace(/\/+$/, "") + "/" + slug;
  }

  function statusClass(status) {
    var s = String(status || "").toLowerCase();
    if (s === "measured" || s === "tested" || s === "published") return "is-measured";
    return "is-designed";
  }

  /* --- deterministic art --------------------------------------------------- */

  function hashSeed(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function svgOpen() {
    return (
      '<svg viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" ' +
      'role="presentation" aria-hidden="true" focusable="false">'
    );
  }

  function artAtlas(r) {
    var out = [];
    for (var row = 0; row < 6; row += 1) {
      for (var col = 0; col < 14; col += 1) {
        var x = 26 + col * 27;
        var y = 28 + row * 23;
        var hot = r() < 0.045;
        if (hot) {
          out.push('<circle class="s-accent" cx="' + x + '" cy="' + y + '" r="8"/>');
          out.push('<circle class="f-accent" cx="' + x + '" cy="' + y + '" r="2.7"/>');
        } else {
          out.push('<circle class="f-faint" cx="' + x + '" cy="' + y + '" r="1.3"/>');
        }
      }
    }
    return out.join("");
  }

  function artLadder() {
    var out = [];
    for (var i = 0; i < 5; i += 1) {
      var y = 140 - i * 26;
      var x2 = 118 + i * 52;
      out.push('<line class="s-mid" x1="34" y1="' + y + '" x2="' + x2 + '" y2="' + y + '"/>');
      for (var t = 34; t < x2; t += 18) {
        out.push('<line class="s-faint" x1="' + t + '" y1="' + (y - 3) + '" x2="' + t + '" y2="' + (y + 3) + '"/>');
      }
      out.push('<rect class="f-mid" x="' + (x2 - 4) + '" y="' + (y - 4) + '" width="8" height="8"/>');
    }
    out.push('<line class="s-faint" x1="368" y1="18" x2="368" y2="150"/>');
    out.push('<circle class="f-accent" cx="368" cy="20" r="3"/>');
    return out.join("");
  }

  function artMesh(r) {
    var pts = [];
    for (var i = 0; i < 17; i += 1) {
      pts.push({ x: 28 + r() * 344, y: 24 + r() * 122 });
    }
    var out = [];
    pts.forEach(function (p, i) {
      for (var k = 1; k <= 2; k += 1) {
        var q = pts[(i + k * 3) % pts.length];
        out.push(
          '<line class="s-faint" x1="' + p.x.toFixed(1) + '" y1="' + p.y.toFixed(1) +
            '" x2="' + q.x.toFixed(1) + '" y2="' + q.y.toFixed(1) + '"/>'
        );
      }
    });
    pts.forEach(function (p, i) {
      if (i === 4) {
        out.push('<circle class="s-accent" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="9"/>');
        out.push('<circle class="f-accent" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3"/>');
      } else {
        out.push('<circle class="f-mid" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2"/>');
      }
    });
    return out.join("");
  }

  function artPages(r) {
    var out = [];
    for (var i = 2; i >= 0; i -= 1) {
      var x = 92 + i * 24;
      var y = 30 + i * 11;
      out.push(
        '<rect class="s-mid" x="' + x + '" y="' + y + '" width="188" height="108"/>'
      );
      for (var l = 0; l < 5; l += 1) {
        out.push(
          '<line class="s-faint" x1="' + (x + 16) + '" y1="' + (y + 24 + l * 15) +
            '" x2="' + (x + 16 + 70 + r() * 80) + '" y2="' + (y + 24 + l * 15) + '"/>'
        );
      }
    }
    out.push('<line class="s-accent" x1="116" y1="34" x2="116" y2="118"/>');
    out.push('<circle class="f-accent" cx="116" cy="34" r="3"/>');
    return out.join("");
  }

  function artTrace() {
    var out = [];
    for (var x = 30; x <= 370; x += 28) {
      out.push('<line class="s-faint" x1="' + x + '" y1="20" x2="' + x + '" y2="150"/>');
    }
    for (var y = 26; y <= 150; y += 25) {
      out.push('<line class="s-faint" x1="24" y1="' + y + '" x2="376" y2="' + y + '"/>');
    }
    var path = [
      [30, 138], [86, 138], [86, 88], [142, 88], [142, 113], [198, 113],
      [198, 63], [254, 63], [254, 38], [310, 38], [310, 88], [370, 88],
    ];
    out.push(
      '<polyline class="s-accent" points="' +
        path.map(function (p) { return p[0] + "," + p[1]; }).join(" ") +
        '"/>'
    );
    path.forEach(function (p) {
      out.push('<circle class="f-accent" cx="' + p[0] + '" cy="' + p[1] + '" r="2.6"/>');
    });
    out.push('<circle class="f-mid" cx="30" cy="138" r="5.5"/>');
    out.push('<circle class="f-mid" cx="370" cy="88" r="5.5"/>');
    return out.join("");
  }

  function artBlocks(r) {
    var out = [];
    for (var row = 0; row < 5; row += 1) {
      for (var col = 0; col < 14; col += 1) {
        var on = r() > 0.62;
        out.push(
          '<rect class="' + (on ? "f-mid" : "s-faint") + '" x="' + (28 + col * 25) +
            '" y="' + (25 + row * 25) + '" width="17" height="17"/>'
        );
      }
    }
    out.push('<rect class="s-accent" x="' + (28 + 9 * 25) + '" y="' + (25 + 2 * 25) + '" width="17" height="17"/>');
    return out.join("");
  }

  function artBars(r) {
    var out = [];
    var heights = [];
    for (var i = 0; i < 15; i += 1) {
      var h = 18 + r() * 95;
      heights.push(h);
      var x = 32 + i * 23;
      out.push(
        '<rect class="' + (i > 10 ? "f-accent" : "f-faint") + '" x="' + x + '" y="' + (148 - h) +
          '" width="12" height="' + h + '"/>'
      );
    }
    var pts = heights.map(function (h, i) {
      return 38 + i * 23 + "," + (144 - h);
    });
    out.push('<polyline class="s-mid" points="' + pts.join(" ") + '"/>');
    return out.join("");
  }

  function artOrbits() {
    var out = [
      '<ellipse class="s-mid" cx="200" cy="86" rx="140" ry="34" transform="rotate(-16 200 86)"/>',
      '<ellipse class="s-mid" cx="200" cy="86" rx="132" ry="46" transform="rotate(4 200 86)"/>',
      '<ellipse class="s-faint" cx="200" cy="86" rx="118" ry="58" transform="rotate(22 200 86)"/>',
      '<circle class="s-accent" cx="200" cy="86" r="26"/>',
      '<circle class="f-accent" cx="200" cy="86" r="6"/>',
    ];
    var dots = [[78, 58], [322, 116], [148, 30], [268, 142], [60, 112], [340, 46]];
    dots.forEach(function (p) {
      out.push('<circle class="f-mid" cx="' + p[0] + '" cy="' + p[1] + '" r="2.4"/>');
    });
    return out.join("");
  }

  function artTokens() {
    var out = [];
    for (var row = 0; row < 6; row += 1) {
      for (var col = 0; col < 13; col += 1) {
        var hot = col === 9;
        out.push(
          '<rect class="' + (hot ? "f-accent" : "s-faint") + '" x="' + (28 + col * 26) +
            '" y="' + (24 + row * 22) + '" width="18" height="12" rx="2"/>'
        );
      }
    }
    return out.join("");
  }

  /* The plate is the biggest thing on a card, so it opens the work too —
     not just the title and the small link underneath. */
  function specimenLink(inner, work) {
    var href = repoUrl(work.repo) || work.site || "";
    if (!href) return inner;
    return (
      '<a class="spec-link" href="' + esc(href) + '"' +
      (/^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : '') +
      ' aria-label="Open ' + esc(work.title) + '">' + inner + "</a>"
    );
  }

  function specimen(work, index) {
    // A card can carry a looping clip instead of a still: `video` is the
    // source, `image` the poster shown before the first frame decodes.
    if (work.video) {
      return specimenLink(
        '<div class="spec spec--image spec--' + esc(work.tone || "red") + '">' +
        '<video class="spec__video" src="' + esc(work.video) + '"' +
        (work.image ? ' poster="' + esc(work.image) + '"' : "") +
        ' autoplay muted loop playsinline preload="metadata"></video>' +
        '<span class="spec__no">' + pad(index + 1) + "</span>" +
        '<span class="spec__tag">' + esc(work.kind || "Work") + "</span></div>",
        work
      );
    }
    if (work.image) {
      return specimenLink(
        '<div class="spec spec--image spec--' + esc(work.tone || "red") + '">' +
        '<img src="' + esc(work.image) + '" alt="" loading="lazy" />' +
        '<span class="spec__no">' + pad(index + 1) + "</span>" +
        '<span class="spec__tag">' + esc(work.kind || "Work") + "</span></div>",
        work
      );
    }
    var seed = hashSeed(work.id || work.title || "work");
    var r = rng(seed);
    var motif = work.motif || "atlas";
    var art;
    if (motif === "ladder") art = artLadder();
    else if (motif === "mesh") art = artMesh(r);
    else if (motif === "pages") art = artPages(r);
    else if (motif === "trace") art = artTrace();
    else if (motif === "blocks") art = artBlocks(r);
    else if (motif === "bars") art = artBars(r);
    else if (motif === "orbits") art = artOrbits();
    else if (motif === "tokens") art = artTokens();
    else art = artAtlas(r);

    return specimenLink(
      '<div class="spec spec--' + esc(work.tone || "red") + '">' +
      '<span class="spec__no">' + pad(index + 1) + "</span>" +
      '<span class="spec__tag">' + esc(work.kind || "Work") + "</span>" +
      svgOpen() + art + "</svg></div>",
      work
    );
  }

  /* --- cards --------------------------------------------------------------- */

  function card(work, index) {
    var href = repoUrl(work.repo);
    var title = esc(work.title);
    // A card with a bundled site but no repository still opens somewhere:
    // the title goes to the site when there is no repo to link to.
    var titleHref = href || work.site || "";
    var titleHtml = titleHref
      ? '<a href="' + esc(titleHref) + '"' +
        (/^https?:/i.test(titleHref) ? ' target="_blank" rel="noopener"' : '') +
        ">" + title + "</a>"
      : title;

    var metrics = (work.metrics || [])
      .map(function (m) {
        return "<div><dt>" + esc(m.label) + "</dt><dd>" + esc(m.value) + "</dd></div>";
      })
      .join("");

    var actions = [];
    if (work.site) {
      var externalSite = /^https?:/i.test(work.site);
      actions.push(
        '<a class="card__link" href="' + esc(work.site) + '"' +
          (externalSite ? ' target="_blank" rel="noopener"' : '') +
          '>Open site <span class="arrow" aria-hidden="true">&rarr;</span></a>'
      );
    }
    (work.files || []).forEach(function (file) {
      var externalFile = /^https?:/i.test(file.href);
      actions.push(
        '<a class="card__link" href="' + esc(file.href) + '"' +
          (externalFile ? ' target="_blank" rel="noopener"' : '') +
          '>' + esc(file.label) + "</a>"
      );
    });
    if (href) {
      actions.push(
        '<a class="card__link" href="' + esc(href) +
          '" target="_blank" rel="noopener">Source <span class="arrow" aria-hidden="true">&#8599;</span></a>'
      );
    }

    return (
      '<article class="card" data-track="' + esc(work.track) + '" id="' + esc(work.id) + '">' +
      specimen(work, index) +
      '<div class="card__body">' +
      '<div class="card__top"><span class="tag">' + esc(work.kind) +
      '</span><span class="pill ' + statusClass(work.status) + '">' + esc(work.status) + "</span></div>" +
      '<h3 class="card__title">' + titleHtml + "</h3>" +
      '<p class="card__claim">' + esc(work.claim) + "</p>" +
      '<dl class="card__meta">' + metrics + "</dl>" +
      '<div class="card__foot"><span class="card__year">' + esc(work.year) + "</span>" +
      (actions.length ? '<span class="card__links">' + actions.join("") + "</span>" : "") +
      "</div></div></article>"
    );
  }

  function ladderStep(work) {
    return (
      '<a class="ladder-step" href="' + esc(work.site) + '">' +
      '<span class="ladder-step__no">RUNG ' + pad(work.ladder.rung) + "</span>" +
      '<span class="ladder-step__model">' + esc(work.ladder.model) + "</span>" +
      '<span class="ladder-step__units">' + esc(work.ladder.units) + "</span>" +
      '<span class="ladder-step__go">Open rung &rarr;</span></a>'
    );
  }

  function rungRow(work, index) {
    var pages = (work.pages || [])
      .map(function (p) {
        return '<a href="' + esc(p.href) + '">' + esc(p.label) + "</a>";
      })
      .join("");

    return (
      '<article class="rung" id="' + esc(work.id) + '">' +
      '<div class="rung__no">' + pad(work.ladder.rung) + "</div>" +
      '<div class="rung__body">' +
      '<p class="rung__meta">' + esc(work.ladder.family) + " · " + esc(work.year) + "</p>" +
      '<h3 class="rung__title"><a href="' + esc(work.site) + '">Rung ' + work.ladder.rung +
      " — " + esc(work.ladder.model) + "</a></h3>" +
      '<p class="rung__claim">' + esc(work.claim) + "</p>" +
      '<div class="rung__links"><a class="is-open" href="' + esc(work.site) +
      '">Open rung <span class="arrow" aria-hidden="true">&rarr;</span></a>' + pages + "</div></div>" +
      '<dl class="rung__stats">' +
      '<div><dt>Units</dt><dd>' + esc(work.ladder.units.replace(" units", "")) + "</dd></div>" +
      "<div><dt>Rung</dt><dd>" + work.ladder.rung + " of 7</dd></div>" +
      "<div><dt>Year</dt><dd>" + esc(work.year) + "</dd></div>" +
      '<div><dt>Status</dt><dd>' + esc(work.status) + "</dd></div>" +
      '<span class="pill ' + statusClass(work.status) + ' rung__status">' + esc(work.status) + "</span>" +
      "</dl></article>"
    );
  }

  function cover(book, index) {
    var art;
    if (book.image) {
      art =
        '<a class="cover__art cover__art--image cover--' + esc(book.theme || "ink") +
        '" href="' + esc(book.href) + '">' +
        '<img src="' + esc(book.image) + '" alt="" loading="lazy" />' +
        '<span class="cover__series">' + esc(book.kind) + "</span>" +
        '<span class="cover__meta">' + esc(book.subtitle || "") + "</span>" +
        '<span class="cover__no">' + pad(index + 1) + "</span></a>";
    } else {
      art =
        '<a class="cover__art cover--' + esc(book.theme || "ink") + '" href="' + esc(book.href) + '">' +
        '<span class="cover__series">' + esc(book.kind) + "</span>" +
        '<span class="cover__title">' + esc(book.title) + "</span>" +
        '<span class="cover__rule"></span>' +
        '<span class="cover__meta">' + esc(book.subtitle || "") + "</span>" +
        '<span class="cover__no">' + pad(index + 1) + "</span></a>";
    }
    var extra = (book.extra || [])
      .map(function (l) {
        return '<a href="' + esc(l.href) + '">' + esc(l.label) + "</a>";
      })
      .join("");
    var primary =
      '<a href="' + esc(book.href) + '">' + esc(book.linkLabel || "Open") +
      ' <span class="arrow" aria-hidden="true">&rarr;</span></a>';

    return (
      '<article class="cover">' +
      art +
      '<div class="cover__body"><h3><a href="' + esc(book.href) + '">' + esc(book.title) + "</a></h3>" +
      "<p>" + esc(book.blurb) + "</p>" +
      '<p class="note">' + esc(book.meta) + "</p>" +
      '<div class="cover__links">' + primary + extra + "</div></div></article>"
    );
  }

  function row(item) {
    var title = esc(item.title);
    var titleHtml = item.href ? '<a href="' + esc(item.href) + '">' + title + "</a>" : title;

    return (
      '<article class="row">' +
      '<div class="row__year">' + esc(item.year || "") + "</div>" +
      '<div class="row__body"><h3 class="row__title">' + titleHtml + "</h3>" +
      '<p class="row__excerpt">' + esc(item.excerpt || "") + "</p></div>" +
      '<div class="row__kind">' + esc(item.kind || "") + "</div></article>"
    );
  }

  function archiveRow(item) {
    return (
      '<article class="row">' +
      '<div class="row__year">' + esc(item.year || "") + "</div>" +
      '<div class="row__body"><h3 class="row__title"><a href="' + esc(item.site) + '">' +
      esc(item.title) + "</a></h3><p class=\"row__excerpt\">" + esc(item.excerpt || "") + "</p></div>" +
      '<div class="row__kind">' + esc(item.kind || "") +
      '<a class="row__open" href="' + esc(item.site) + '">Open site &rarr;</a></div></article>'
    );
  }

  function fill(selector, html) {
    var node = document.querySelector(selector);
    if (node) node.innerHTML = html;
  }

  /* Card clips are muted and looping, but a browser can leave one paused until
     it is on screen — play it while visible, pause it when it scrolls away. */
  function activateCardVideos(scope) {
    if (!scope) return;
    var vids = scope.querySelectorAll(".spec__video");
    if (!vids.length) return;

    function play(video) {
      var promise = video.play();
      if (promise && promise.catch) promise.catch(function () {});
    }

    vids.forEach(play);
    if (!("IntersectionObserver" in window)) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) play(entry.target);
        });
      },
      { threshold: 0.2 }
    );
    vids.forEach(function (video) {
      observer.observe(video);
    });
  }

  /* --- hero plate ---------------------------------------------------------- */

  function renderHeroPlate() {
    var target = document.querySelector("#hero-plate");
    if (!target) return;

    var dots = [];
    var total = 240;
    var golden = 2.399963229728653;
    for (var i = 0; i < total; i += 1) {
      var angle = i * golden;
      var radius = 12 + Math.sqrt(i / total) * 176;
      var x = 260 + Math.cos(angle) * radius;
      var y = 260 + Math.sin(angle) * radius;
      var hot = i % 47 === 0 || i % 71 === 0;
      if (hot) {
        dots.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="7" fill="none" stroke="#d4552f" stroke-width="0.9" opacity="0.8"/>');
        dots.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.4" fill="#d4552f"/>');
      } else {
        dots.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="1.05" fill="#f2ecdd" opacity="' + (0.16 + (i % 5) * 0.06).toFixed(2) + '"/>');
      }
    }

    var ticks = [];
    for (var t = 0; t < 72; t += 1) {
      var a = (t / 72) * Math.PI * 2;
      var r1 = t % 6 === 0 ? 204 : 210;
      var r2 = 218;
      ticks.push(
        '<line x1="' + (260 + Math.cos(a) * r1).toFixed(1) + '" y1="' + (260 + Math.sin(a) * r1).toFixed(1) +
        '" x2="' + (260 + Math.cos(a) * r2).toFixed(1) + '" y2="' + (260 + Math.sin(a) * r2).toFixed(1) +
        '" stroke="#f2ecdd" stroke-width="0.7" opacity="' + (t % 6 === 0 ? 0.45 : 0.18) + '"/>'
      );
    }

    target.innerHTML =
      '<svg viewBox="0 0 520 520" role="presentation" aria-hidden="true" focusable="false">' +
      '<g fill="none" stroke="#f2ecdd" opacity="0.16">' +
      '<circle cx="260" cy="260" r="58"/><circle cx="260" cy="260" r="112"/>' +
      '<circle cx="260" cy="260" r="166"/><circle cx="260" cy="260" r="220"/>' +
      "</g>" +
      '<line x1="260" y1="8" x2="260" y2="512" stroke="#f2ecdd" opacity="0.1"/>' +
      '<line x1="8" y1="260" x2="512" y2="260" stroke="#f2ecdd" opacity="0.1"/>' +
      ticks.join("") + dots.join("") +
      '<circle cx="260" cy="260" r="4" fill="#f2ecdd" opacity="0.7"/>' +
      "</svg>" +
      '<span class="plate__corner plate__corner--tl">Fig. 01</span>' +
      '<span class="plate__corner plate__corner--tr">Unit field</span>' +
      '<span class="plate__corner plate__corner--bl">Qwen2.5-0.5B / MLP</span>' +
      '<span class="plate__corner plate__corner--br">116,736</span>';
  }

  /* --- renderers ----------------------------------------------------------- */

  function renderStats() {
    var target = document.querySelector("#stats");
    if (!target || !profile.stats) return;
    target.innerHTML = profile.stats
      .map(function (s) {
        return (
          '<div class="stat"><p class="stat__value">' + esc(s.value) +
          '</p><p class="stat__label">' + esc(s.label) +
          '</p><p class="stat__note">' + esc(s.note) + "</p></div>"
        );
      })
      .join("");
  }

  function renderHome() {
    var featured = works.filter(function (w) {
      return w.featured;
    });
    fill("#home-works", featured.map(card).join(""));
    activateCardVideos(document.querySelector("#home-works"));
    fill("#home-writing", writing.slice(0, 2).map(row).join(""));
    fill("#home-books", books.slice(0, 3).map(cover).join(""));
  }

  function renderLadderStrip() {
    var target = document.querySelector("#home-ladder");
    if (!target) return;
    target.innerHTML =
      ladder.map(ladderStep).join("") +
      '<a class="ladder-step ladder-step--more" href="visionatlas.html">' +
      '<span class="ladder-step__no">THE LADDER</span>' +
      '<span class="ladder-step__model">Four measured rungs</span>' +
      '<span class="ladder-step__units">AlexNet &rarr; DINOv2</span>' +
      '<span class="ladder-step__go">Open the atlas &rarr;</span></a>';
  }

  function renderAtlasPage() {
    fill("#atlas-rungs", ladder.map(rungRow).join(""));
  }

  function renderBooksPage() {
    fill("#books-grid", books.map(cover).join(""));
  }

  function renderWorksPage() {
    var grid = document.querySelector("#works-grid");
    if (!grid) return;
    var chips = document.querySelectorAll("[data-filter]");
    grid.innerHTML = works.map(card).join("");
    activateCardVideos(grid);

    function apply(track, button) {
      var shown = 0;
      var cards = grid.querySelectorAll(".card");
      for (var i = 0; i < cards.length; i += 1) {
        var match = track === "all" || cards[i].getAttribute("data-track") === track;
        cards[i].hidden = !match;
        if (match) shown += 1;
      }
      grid.hidden = shown === 0;
      for (var j = 0; j < chips.length; j += 1) {
        chips[j].setAttribute("aria-pressed", String(chips[j] === button));
      }
    }

    for (var i = 0; i < chips.length; i += 1) {
      chips[i].addEventListener("click", function () {
        apply(this.getAttribute("data-filter"), this);
      });
    }
    apply("all", chips[0]);
  }

  function renderArchivePage() {
    fill("#archive-list", archive.map(archiveRow).join(""));
  }

  function renderWritingPage() {
    fill("#writing-essays", writing.map(row).join(""));
    var longform = works.filter(function (w) {
      return w.kind === "Book" || w.kind === "Course" || w.kind === "Annotated edition";
    });
    fill(
      "#writing-longform",
      longform
        .map(function (w) {
          return row({
            title: w.title,
            year: w.year,
            kind: w.kind,
            excerpt: w.claim,
            href: "works.html#" + w.id,
          });
        })
        .join("")
    );
  }

  function renderCounts() {
    var longform = works.filter(function (w) {
      return w.kind === "Book" || w.kind === "Course" || w.kind === "Annotated edition";
    });
    var counts = {
      works: works.length,
      writing: writing.length,
      longform: longform.length,
      sites: works.filter(function (w) {
        return Boolean(w.site);
      }).length,
      archive: archive.length,
      books: books.length,
      rungs: ladder.length,
    };
    var nodes = document.querySelectorAll("[data-count]");
    for (var i = 0; i < nodes.length; i += 1) {
      var key = nodes[i].getAttribute("data-count");
      if (counts[key] != null) nodes[i].textContent = counts[key];
    }
  }

  function renderProfile() {
    var nodes = document.querySelectorAll("[data-profile]");
    for (var i = 0; i < nodes.length; i += 1) {
      var key = nodes[i].getAttribute("data-profile");
      if (profile[key]) nodes[i].textContent = profile[key];
    }

    var mail = document.querySelectorAll("[data-mail]");
    for (var m = 0; m < mail.length; m += 1) {
      mail[m].setAttribute("href", "mailto:" + profile.email);
      if (mail[m].getAttribute("data-mail") === "label") {
        mail[m].textContent = profile.email;
      }
    }

    var gh = document.querySelectorAll("[data-github]");
    for (var g = 0; g < gh.length; g += 1) {
      if (profile.github) {
        gh[g].setAttribute("href", profile.github);
      } else {
        gh[g].hidden = true;
      }
    }

    var year = document.querySelectorAll("[data-year]");
    var now = new Date().getFullYear();
    for (var y = 0; y < year.length; y += 1) year[y].textContent = now;
  }

  function markNav() {
    var page = document.body.getAttribute("data-page");
    if (!page) return;
    var links = document.querySelectorAll(".nav a");
    for (var i = 0; i < links.length; i += 1) {
      if (links[i].getAttribute("data-nav") === page) {
        links[i].setAttribute("aria-current", "page");
      }
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    markNav();
    renderProfile();
    renderCounts();
    renderStats();
    renderHeroPlate();
    renderHome();
    renderLadderStrip();
    renderAtlasPage();
    renderBooksPage();
    renderWorksPage();
    renderArchivePage();
    renderWritingPage();
  });
})();
