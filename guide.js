const themeButton = document.querySelector("#guide-theme");
const searchInput = document.querySelector("#guide-search");
const noResults = document.querySelector("#guide-no-results");
const guideSections = [...document.querySelectorAll("[data-guide-section]")];
const guideLinks = [...document.querySelectorAll(".guide-nav a")];
let toastTimer;

function applyTheme(theme, persist = false) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = selectedTheme;
  const lightMode = selectedTheme === "light";
  document.querySelector('meta[name="theme-color"]').content = lightMode ? "#f3f7fd" : "#0b1424";
  themeButton.textContent = lightMode ? "☾" : "☼";
  themeButton.setAttribute("aria-label", `Switch to ${lightMode ? "dark" : "light"} mode`);
  themeButton.title = `Switch to ${lightMode ? "dark" : "light"} mode`;
  if (persist) localStorage.setItem("bpr-theme", selectedTheme);
}

function searchGuide(query) {
  const normalized = query.trim().toLowerCase();
  let visibleCount = 0;
  guideSections.forEach((section) => {
    const matches = !normalized || section.textContent.toLowerCase().includes(normalized);
    section.hidden = !matches;
    if (matches) visibleCount += 1;
  });
  noResults.hidden = visibleCount > 0;
  guideLinks.forEach((link) => {
    const section = document.querySelector(link.hash);
    link.hidden = Boolean(normalized) && (!section || section.hidden);
  });
}

function showToast(message) {
  const toast = document.querySelector("#guide-toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
}

themeButton.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
});
searchInput.addEventListener("input", () => searchGuide(searchInput.value));
document.querySelector("#copy-csv-header").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(document.querySelector("#csv-header-text").textContent);
    showToast("CSV header copied.");
  } catch {
    showToast("Clipboard access is unavailable in this browser.");
  }
});
guideLinks.forEach((link) => {
  link.addEventListener("click", () => {
    guideLinks.forEach((item) => item.classList.toggle("selected", item === link));
  });
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
  }
});
applyTheme(localStorage.getItem("bpr-theme") || "light");

if (location.hash) {
  const selectedLink = guideLinks.find((link) => link.hash === location.hash);
  if (selectedLink) {
    guideLinks.forEach((link) => link.classList.toggle("selected", link === selectedLink));
  }
}
