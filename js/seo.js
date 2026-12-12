(() => {
  const pageSchema = document.querySelector("#page-schema");
  if (!pageSchema) return;

  const base = "https://solo13444.github.io/kr4-js-shop/";
  const params = new URLSearchParams(location.search);
  const schema = JSON.parse(pageSchema.textContent);
  const detail = document.querySelector("[data-product-id]");
  const categoryPage = document.querySelector("[data-category-page]");
  const catalogPage = document.querySelector("[data-catalog-filters]");

  if (detail) {
    const product = getProductById(params.get("item")) || products[0];
    const url = new URL(productUrl(product), base).href;
    setVariantMetadata(product.title + " | SocialMarket", product.description, url);
    schema.primaryImageOfPage = new URL("images/" + product.category + ".svg", base).href;
  }

  if (categoryPage) {
    const requested = params.get("platform");
    const key = Object.hasOwn(categories, requested) ? requested : "instagram";
    const category = categories[key];
    const url = new URL("category.html?platform=" + encodeURIComponent(key), base).href;
    setVariantMetadata("Демонстрационные предложения " + category.title + " | SocialMarket", category.description, url);
    schema.mainEntity = createItemList(filterProductsByCategory(products, key));
  }

  if (catalogPage) schema.mainEntity = createItemList(products);
  pageSchema.textContent = JSON.stringify(schema);

  function setVariantMetadata(title, description, url) {
    document.title = title;
    const canonical = document.createElement("link");
    canonical.rel = "canonical";
    canonical.href = url;
    document.head.append(canonical);

    document.querySelector('[name="description"]').content = description;
    document.querySelector('[property="og:description"]').content = description;
    document.querySelector('[name="twitter:description"]').content = description;
    document.querySelector('[property="og:title"]').content = title;
    document.querySelector('[name="twitter:title"]').content = title;
    document.querySelector('[property="og:url"]').content = url;
    schema.name = title;
    schema.description = description;
    schema.url = url;
  }

  function createItemList(list) {
    return {
      "@type": "ItemList",
      itemListElement: list.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: product.title,
        url: new URL(productUrl(product), base).href
      }))
    };
  }
})();
