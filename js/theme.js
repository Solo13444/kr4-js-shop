(() => {
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  const key = "socialmarket-theme-v1";

  function readTheme() {
    try {
      const value = localStorage.getItem(key);
      return value === "dark" || value === "light" ? value : null;
    } catch {
      return null;
    }
  }

  let selected = readTheme();
  let toggle;

  function applyTheme() {
    const theme = selected || (preference.matches ? "dark" : "light");
    root.dataset.theme = theme;
    if (themeColor) themeColor.content = theme === "dark" ? "#121628" : "#f7f6fc";
    toggle?.setAttribute("aria-pressed", String(theme === "dark"));
  }

  applyTheme();
  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.querySelector("[data-theme-toggle]");
    if (!toggle) return;

    applyTheme();
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      selected = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(key, selected);
      } catch {
        // The current page can still switch themes when storage is disabled.
      }
      applyTheme();
    });
  });
  preference.addEventListener("change", applyTheme);
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      selected = readTheme();
      applyTheme();
    }
  });
})();
