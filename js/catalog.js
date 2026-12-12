function makeElement(tag, classNames, value) {
  const element = document.createElement(tag);
  if (classNames) element.classList.add(...classNames.split(" "));
  if (value !== undefined) element.textContent = value;
  return element;
}

function productUrl(product) {
  return "product.html?item=" + encodeURIComponent(product.id);
}

function createCategoryLink(key, title, className) {
  const link = makeElement("a", className, title);
  link.href = "category.html?platform=" + encodeURIComponent(key);
  return link;
}

function createProductCard(product) {
  const card = makeElement("article", "product-card");
  card.dataset.catalogCard = "";
  card.dataset.platform = product.category;
  card.dataset.price = String(product.finalPrice);
  const platform = categories[product.category].title;
  const visual = makeElement("div", "product-card__visual product-card__visual--" + product.category);
  const image = makeElement("img", "product-card__icon");
  image.src = "images/" + product.category + ".svg";
  image.alt = "";
  image.width = 76;
  image.height = 76;
  image.loading = "lazy";
  image.decoding = "async";
  const badge = product.discountPercent
    ? makeElement("span", "product-card__badge product-card__badge--popular", "−" + product.discountPercent + "%")
    : makeElement("span", "product-card__badge product-card__badge--muted", product.status);
  visual.append(badge, image, makeElement("span", "product-card__platform", platform));

  const body = makeElement("div", "product-card__body");
  const title = makeElement("h3", "product-card__title", product.title);
  const description = makeElement("p", "product-card__description", product.description);
  const facts = makeElement("div", "product-card__facts");
  facts.append(makeElement("span", "", "Аудитория"), makeElement("strong", "", product.audience));
  const rating = makeElement("p", "product-card__rating", "Оценка " + product.rating.toLocaleString("ru-RU") + " из 5");

  const bottom = makeElement("div", "product-card__bottom");
  const price = makeElement("div", "product-card__price");
  const values = makeElement("div", "product-card__price-values");
  if (product.discountPercent) values.append(makeElement("s", "", formatPrice(product.price)));
  values.append(makeElement("strong", "", formatPrice(product.finalPrice)));
  price.append(makeElement("span", "", product.discountPercent ? "Цена со скидкой" : "Цена-пример"), values);
  const actions = makeElement("div", "product-card__actions");
  const details = makeElement("a", "button button--small button--outline", "Подробнее");
  details.href = productUrl(product);
  details.setAttribute("aria-label", "Подробнее о товаре «" + product.title + "»");
  const add = makeElement("button", "button button--small button--primary", "В корзину");
  add.type = "button";
  add.dataset.cartAdd = product.id;
  add.disabled = !product.isAvailable;
  actions.append(details, add);
  bottom.append(price, actions);
  body.append(title, description, facts, rating, bottom);
  card.append(visual, body);
  return card;
}

function renderProducts(container, list) {
  container.replaceChildren();
  container.append(...getPreparedProducts(list).map(createProductCard));
}

function initCatalog() {
  const filters = document.querySelector("[data-catalog-filters]");
  if (!filters) return;

  const search = filters.querySelector("[data-product-search]");
  const platform = filters.querySelector("[data-platform-filter]");
  const sort = filters.querySelector("[data-product-sort]");
  const range = filters.querySelector("[data-price-filter]");
  const grid = document.querySelector("[data-product-list]");
  const count = document.querySelector("[data-visible-count]");
  const summary = filters.querySelector("[data-filter-summary]");
  const priceOutput = filters.querySelector("[data-price-output]");
  const empty = document.querySelector("[data-catalog-empty]");
  const comparison = document.querySelector("[data-comparison-products]");
  const categoryList = filters.querySelector("[data-category-list]");
  const filterToggle = filters.querySelector("[data-filter-toggle]");
  const filterOptions = filters.querySelector("[data-filter-options]");
  const desktopFilters = window.matchMedia("(min-width: 64rem)");
  let expanded = false;

  function updateFilterPanel() {
    const desktop = desktopFilters.matches;
    const collapsed = !desktop && !expanded;
    if (desktop && document.activeElement === filterToggle) search.focus();
    filterToggle.hidden = desktop;
    if (collapsed && filterOptions.contains(document.activeElement)) filterToggle.focus();
    filterToggle.setAttribute("aria-expanded", String(!collapsed));
    filterOptions.hidden = collapsed;
  }

  filterToggle.addEventListener("click", () => {
    expanded = !expanded;
    updateFilterPanel();
  });
  desktopFilters.addEventListener("change", updateFilterPanel);
  updateFilterPanel();

  for (const [key, { title }] of Object.entries(categories)) {
    const option = makeElement("option", "", title);
    option.value = key;
    platform.append(option);

    const row = makeElement("li", "category-list__item");
    const link = createCategoryLink(key, title, "category-list__link");
    const dot = makeElement("span", "category-list__dot category-list__dot--" + key);
    dot.setAttribute("aria-hidden", "true");
    const size = filterProductsByCategory(products, key).length;
    link.prepend(dot);
    link.append(makeElement("span", "category-list__count", String(size)));
    row.append(link);
    categoryList.append(row);
  }

  const prices = products.map(getProductPrice);
  const step = Number(range.step);
  range.min = String(Math.floor(Math.min(...prices) / step) * step);
  range.max = String(Math.ceil(Math.max(...prices) / step) * step);
  range.value = range.max;
  filters.querySelector("[data-price-min]").textContent = formatPrice(Number(range.min));
  filters.querySelector("[data-price-max]").textContent = formatPrice(Number(range.max));
  let previousIds;

  function updateCatalog() {
    const matches = searchProducts(products, search.value);
    const categoryMatches = filterProductsByCategory(matches, platform.value);
    const filtered = categoryMatches.filter((product) => getProductPrice(product) <= Number(range.value));
    let visibleProducts = filtered;
    if (sort.value === "price-up") visibleProducts = sortProductsByPrice(filtered);
    if (sort.value === "price-down") visibleProducts = sortProductsByPrice(filtered, -1);
    if (sort.value === "title") visibleProducts = [...filtered].sort((a, b) => russianText.compare(a.title, b.title));
    const ids = visibleProducts.map(product => product.id).join(",");
    if (ids !== previousIds) {
      renderProducts(grid, visibleProducts);
      empty.hidden = visibleProducts.length > 0;
      if (previousIds !== undefined) {
        if (empty.hidden) Array.from(grid.children).forEach(shopMotion.enter);
        else shopMotion.enter(empty);
      }
      previousIds = ids;
    }
    priceOutput.textContent = formatPrice(Number(range.value));
    count.textContent = visibleProducts.length + " из " + products.length;
    summary.textContent = "Найдено: " + visibleProducts.length + " из " + products.length;
  }

  function resetFilters() {
    search.value = "";
    platform.value = "all";
    sort.value = "original";
    range.value = range.max;
    updateCatalog();
    search.focus();
  }

  search.addEventListener("input", updateCatalog);
  platform.addEventListener("change", updateCatalog);
  sort.addEventListener("change", updateCatalog);
  range.addEventListener("input", updateCatalog);
  document.querySelectorAll("[data-filter-reset]").forEach((button) => button.addEventListener("click", resetFilters));

  const stats = document.querySelector("[data-product-stats]");
  stats.textContent = "В наличии: " + countAvailableProducts(products) + " из " + products.length
    + " · Средняя цена: " + formatPrice(Math.round(calculateAveragePrice(products)));
  for (const product of products) {
    const row = makeElement("tr");
    const platformCell = makeElement("th", "", categories[product.category].title);
    platformCell.scope = "row";
    const titleCell = makeElement("td");
    const link = makeElement("a", "", product.title);
    link.href = productUrl(product);
    titleCell.append(link);
    row.append(platformCell, titleCell, makeElement("td", "", product.audience),
      makeElement("td", "", product.content), makeElement("td", "", formatPrice(getProductPrice(product))));
    comparison.append(row);
  }
  updateCatalog();
}

function initCategory() {
  const page = document.querySelector("[data-category-page]");
  if (!page) return;

  const requested = new URLSearchParams(location.search).get("platform");
  const key = Object.hasOwn(categories, requested) ? requested : "instagram";
  const category = categories[key];
  const list = filterProductsByCategory(products, key);
  document.title = category.title + " для каталога | SocialMarket";
  page.querySelector("[data-category-title]").textContent = category.title;
  page.querySelector("[data-category-description]").textContent = category.description;
  page.querySelector("[data-category-count]").textContent = "Предложений: " + list.length;
  const navigation = page.querySelector("[data-category-nav]");
  for (const [categoryKey, { title }] of Object.entries(categories)) {
    const link = createCategoryLink(categoryKey, title, "category-chip");
    if (categoryKey === key) {
      link.classList.add("category-chip--active");
      link.setAttribute("aria-current", "page");
    }
    navigation.append(link);
  }
  renderProducts(page.querySelector("[data-category-products]"), list);
}

function initPlatformDiscovery() {
  const grid = document.querySelector("[data-platform-discovery]");
  if (!grid) return;

  const featuredPlatforms = ["telegram", "gmail", "reddit", "chatgpt", "claude", "github", "twitch", "instagram"];
  for (const key of featuredPlatforms) {
    const tile = createCategoryLink(key, "", "platform-tile");
    tile.dataset.platform = key;
    const icon = makeElement("img");
    icon.src = "images/" + key + ".svg";
    icon.alt = "";
    icon.width = 36;
    icon.height = 36;
    icon.loading = "lazy";
    const label = makeElement("span", "platform-tile__label");
    label.append(makeElement("strong", "", categories[key].title),
      makeElement("small", "", "Карточек: " + filterProductsByCategory(products, key).length));
    const arrow = makeElement("span", "platform-tile__arrow", "↗");
    arrow.setAttribute("aria-hidden", "true");
    tile.append(icon, label, arrow);
    grid.append(tile);
  }

  for (const group of document.querySelectorAll(".platform-ticker__group")) {
    group.replaceChildren(...Object.values(categories).map(({ title }) => makeElement("li", "", title)));
  }
}

function initProductPages() {
  const featured = document.querySelector("[data-featured-products]");
  if (featured) renderProducts(featured, products.filter((product) => product.featured));

  const intro = document.querySelector("[data-product-summary]");
  if (intro) intro.textContent = createProductSummary(products[0]);

  const detail = document.querySelector("[data-product-id]");
  if (!detail) return;

  const requested = new URLSearchParams(location.search).get("item");
  const product = getProductById(requested) || products[0];
  const platform = categories[product.category].title;
  const price = formatPrice(getProductPrice(product));
  const labels = {
    "[data-product-title]": product.title,
    "[data-product-platform]": platform,
    "[data-product-platform-short]": platform,
    "[data-product-description]": product.description,
    "[data-product-price]": price,
    "[data-product-stock]": getProductStatus(product),
    "[data-detail-platform]": platform,
    "[data-detail-audience]": product.audience,
    '[data-detail-row="platform"]': platform,
    '[data-detail-row="audience"]': product.audience,
    '[data-detail-row="content"]': product.content,
    '[data-detail-row="price"]': price
  };
  Object.entries(labels).forEach(([selector, value]) => { document.querySelector(selector).textContent = value; });
  document.title = product.title + " | SocialMarket";
  const image = detail.querySelector("[data-product-image]");
  image.src = "images/" + product.category + ".svg";
  image.alt = "Логотип " + platform;
  const add = detail.querySelector("[data-cart-add]");
  add.dataset.cartAdd = product.id;
  add.disabled = !product.isAvailable;
  detail.querySelector("[data-open-dialog]").dataset.product = product.title;
}
