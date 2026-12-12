const menuToggle = document.querySelector(".site-nav__toggle");
const menuList = document.getElementById("site-menu");

if (menuToggle && menuList) {
  const desktopMenu = window.matchMedia("(min-width: 60rem)");

  const setMenu = (expanded) => {
    menuToggle.hidden = desktopMenu.matches;
    menuToggle.setAttribute("aria-expanded", String(!desktopMenu.matches && expanded));
    menuList.hidden = !desktopMenu.matches && !expanded;
  };

  setMenu(false);
  desktopMenu.addEventListener("change", () => {
    const focusWasInMenu = menuList.contains(document.activeElement);
    const focusWasOnToggle = document.activeElement === menuToggle;
    setMenu(false);
    if (!desktopMenu.matches && focusWasInMenu) menuToggle.focus();
    if (desktopMenu.matches && focusWasOnToggle) menuList.querySelector("a").focus();
  });
  menuToggle.addEventListener("click", () => setMenu(menuList.hidden));
  const navigation = menuToggle.closest("nav");
  navigation.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !navigation.contains(event.relatedTarget)) setMenu(false);
  });
  navigation.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !desktopMenu.matches && !menuList.hidden) {
      setMenu(false);
      menuToggle.focus();
    }
  });
}

const backToTop = document.querySelector("[data-back-to-top]");
if (backToTop) {
  function updateBackToTop() {
    backToTop.classList.toggle("is-visible", window.scrollY > 400);
  }

  window.addEventListener("scroll", updateBackToTop, { passive: true });
  updateBackToTop();
  backToTop.addEventListener("click", (event) => {
    if (event.detail === 0) document.querySelector("#main-content")?.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  });
}

initProductPages();
initPlatformDiscovery();
initCategory();
initCatalog();
initRequestForms();
initOrderDialog();
initCart();
shopMotion.revealOnScroll();

if (new URLSearchParams(location.search).has("debug")) {
  console.info("Пример товара:", createProductSummary(products[0]));
  console.info("Названия:", getProductTitles(products));
  console.info("В наличии:", countAvailableProducts(products));
  console.info("Сумма и средняя цена:", formatPrice(calculateTotalPrice(products)),
    formatPrice(Math.round(calculateAveragePrice(products))));
  console.table(getPreparedProducts(products));
}
