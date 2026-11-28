/* mount.js — widget registry + mounter (loaded before the widget files) */
(function () {
  "use strict";
  var KC = (window.KC = window.KC || {});
  KC.widgets = KC.widgets || {};
  KC.registerWidget = function (id, fn) { KC.widgets[id] = fn; };
  KC.mountAll = function (root) {
    (root || document).querySelectorAll("[data-widget]").forEach(function (el) {
      if (el.dataset.mounted) return;
      var fn = KC.widgets[el.dataset.widget];
      if (!fn) return;
      var cfg = {};
      try { cfg = JSON.parse(el.dataset.cfg || "{}"); } catch (e) { cfg = {}; }
      var body = el.querySelector(".wg-body") || el;
      el.dataset.mounted = "1";
      try {
        fn(body, cfg);
      } catch (err) {
        body.innerHTML = '<div style="color:var(--red);font:12px var(--mono);padding:12px">Instrument error: ' + (err && err.message) + "</div>";
        console.error("[instrument:" + el.dataset.widget + "]", err);
      }
    });
  };
})();
