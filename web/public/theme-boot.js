/* global localStorage, document */
(function () {
  var theme = "light";
  try {
    var raw = JSON.parse(localStorage.getItem("postern.display") || "null");
    if (raw && raw.version === 1 && (raw.theme === "dark" || raw.theme === "system")) theme = raw.theme;
  } catch {
    // Storage is blocked or the value isn't ours: light.
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
