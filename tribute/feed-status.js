(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.FreeTierFeedStatus = api;
})(typeof window !== "undefined" ? window : null, function () {
  function classify(feed, nowMs, stampState) {
    var freshness = feed && typeof stampState === "function"
      ? stampState(feed.generated_at, nowMs)
      : "unknown";
    var hasRows = !!feed && Array.isArray(feed.sessions) && feed.sessions.length > 0;
    var label;

    if (freshness === "STALE") {
      label = hasRows ? "STALE SESSION SNAPSHOT" : "STALE · NO VALIDATED SESSION FEED";
    } else if (freshness !== "fresh") {
      label = "FRESHNESS UNKNOWN · SESSION FEED UNKNOWN";
    } else {
      label = hasRows ? "SESSION SNAPSHOT CURRENT" : "NO VALIDATED SESSION FEED";
    }

    return { freshness: freshness, hasRows: hasRows, label: label };
  }

  return { classify: classify };
});
