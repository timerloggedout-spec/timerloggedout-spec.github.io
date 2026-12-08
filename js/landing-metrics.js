"use strict";

(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (!root || !root.document) return;

  var metrics = api.createLandingMetrics({
    fetchImpl: root.fetch.bind(root),
    document: root.document,
    origin: root.location.origin,
    setTimeoutImpl: root.setTimeout.bind(root),
    clearTimeoutImpl: root.clearTimeout.bind(root),
    AbortControllerImpl: root.AbortController
  });
  metrics.loadTraffic();
  metrics.loadFacebook();
})(typeof window !== "undefined" ? window : null, function () {
  var REQUEST_TIMEOUT_MS = 10000;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function createLandingMetrics(deps) {
    var fetchImpl = deps.fetchImpl;
    var doc = deps.document;
    var origin = deps.origin;
    var setTimeoutImpl = deps.setTimeoutImpl;
    var clearTimeoutImpl = deps.clearTimeoutImpl;
    var AbortControllerImpl = deps.AbortControllerImpl;

    async function fetchJson(path) {
      var controller = new AbortControllerImpl();
      var timer = setTimeoutImpl(function () { controller.abort(); }, REQUEST_TIMEOUT_MS);
      try {
        var url = new URL(path, origin).href;
        var response = await fetchImpl(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("HTTP " + response.status);
        return await response.json();
      } catch (error) {
        if (error && error.name === "AbortError") {
          throw new Error("request timed out after " + (REQUEST_TIMEOUT_MS / 1000) + " seconds");
        }
        throw error;
      } finally {
        clearTimeoutImpl(timer);
      }
    }

    async function loadTraffic() {
      var note = doc.getElementById("tNote");
      try {
        var feed = await fetchJson("/data/traffic-feed.json");
        if (!feed || feed.schema !== "traffic-feed/1" || !feed.views ||
            !Number.isFinite(feed.views.count) || !Number.isFinite(feed.views.uniques)) {
          throw new Error("invalid traffic-feed/1 response");
        }
        doc.getElementById("tViews").textContent = String(feed.views.count);
        doc.getElementById("tUniques").textContent = String(feed.views.uniques);
        var refs = (Array.isArray(feed.referrers) ? feed.referrers : []).map(function (item) {
          return '<div class="tref"><span>' + escapeHtml(item.referrer) + '</span><span>' +
            escapeHtml(item.count) + ' visits · ' + escapeHtml(item.uniques) + ' unique</span></div>';
        }).join("");
        doc.getElementById("tRefs").innerHTML = refs || "<p>No referrers recorded in this window.</p>";
        note.textContent = (feed.note || "") + " Record generated " +
          (feed.generated_at || "unknown") + " · Source: " + (feed.source || "unknown") + ".";
        return { ok: true, generated_at: feed.generated_at || null };
      } catch (error) {
        note.textContent = "Traffic record unavailable: " + error.message + ". Current traffic is unknown.";
        return { ok: false, error: error.message };
      }
    }

    async function loadFacebook() {
      var target = doc.getElementById("tFb");
      try {
        var feed = await fetchJson("/help-wanted/data/fb-traffic.json");
        var count = function (value) {
          var number = Number.parseInt(value, 10);
          return Number.isFinite(number) ? number : 0;
        };
        var html = "<h3>Facebook Pages — per-cell metrics</h3>";
        (Array.isArray(feed.pages) ? feed.pages : []).forEach(function (page) {
          var totals = { views: 0, unique: 0, engagements: 0, clicks: 0 };
          var rows = (Array.isArray(page.posts) ? page.posts : []).map(function (post) {
            var metrics = post.metrics || {};
            totals.views += count(metrics.views);
            totals.unique += count(metrics.unique_viewers);
            totals.engagements += count(metrics.engagements);
            totals.clicks += count(metrics.link_clicks);
            var caption = String(post.caption_head || "").split("\n")[0];
            if (caption.length > 64) caption = caption.slice(0, 63) + "…";
            return '<div class="tref"><span>' + escapeHtml(caption) + '</span><span>' +
              escapeHtml(metrics.views || "0") + " views · " +
              escapeHtml(metrics.link_clicks || "0") + " link clicks</span></div>";
          }).join("");
          html += "<p><strong>" + escapeHtml(page.page) + "</strong> · cell " +
            escapeHtml(page.cell || "") + " — totals: " + totals.views + " views · " +
            totals.unique + " unique · " + totals.engagements + " engagements · " +
            totals.clicks + " link clicks</p>" + rows;
        });
        html += "<p>Facebook record as of " + escapeHtml(feed.as_of || "unknown") +
          " · Source: " + escapeHtml(feed.source || "unknown") + ". " +
          escapeHtml(feed.note || "") + "</p>";
        target.innerHTML = html;
        return { ok: true };
      } catch (error) {
        target.textContent = "Facebook metrics unavailable: " + error.message + ".";
        return { ok: false, error: error.message };
      }
    }

    return { fetchJson: fetchJson, loadTraffic: loadTraffic, loadFacebook: loadFacebook };
  }

  return { createLandingMetrics: createLandingMetrics };
});
