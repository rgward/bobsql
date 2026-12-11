(() => {
  const param = new URLSearchParams(window.location.search).get("scoutTheme");
  document.documentElement.dataset.theme = param === "light" ? "light" : "dark";

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme");
    function updateTheme() {
      const theme = document.documentElement.dataset.theme;
      button.textContent = theme === "dark" ? "Light mode" : "Dark mode";
      document.querySelectorAll("a[data-local-link]").forEach(link => {
        const url = new URL(link.href);
        url.searchParams.set("scoutTheme", theme);
        link.href = url.href;
      });
    }
    button.addEventListener("click", () => {
      document.documentElement.dataset.theme =
        document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      updateTheme();
    });
    updateTheme();
  });
})();
