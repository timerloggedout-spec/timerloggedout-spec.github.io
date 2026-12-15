(function (root, factory) {
  var renderer = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = renderer;
  if (root) root.FlywheelRenderer = renderer;
})(typeof window !== "undefined" ? window : null, function () {
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function formatBody(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  function renderActivityLine(line) {
    line = line || {};
    var actor = line.actor || line.from || "";
    var event = line.event || "";
    var body = formatBody(line.body !== undefined ? line.body : line.raw);
    return "<div class='line'><span class='ts'>" + escapeHtml(line.ts || "") +
      "</span> <b>" + escapeHtml(actor) + "</b> " +
      (event ? "<span class='event'>" + escapeHtml(event) + "</span> " : "") +
      escapeHtml(body) + "</div>";
  }

  return { escapeHtml: escapeHtml, formatBody: formatBody, renderActivityLine: renderActivityLine };
});
