function initCart() {
  const storageKey = "socialmarket-cart-v1";
  const promoCode = "SOCIAL10";
  const promoPercent = 10;
  const quantityLimit = 99;
  const countFormat = new Intl.PluralRules("ru-RU");
  const countWords = { one: "товар", few: "товара", many: "товаров", other: "товара" };
  const counters = document.querySelectorAll("[data-cart-count]");
  const cartPage = document.querySelector("[data-cart-page]");
  const list = cartPage?.querySelector("[data-cart-items]");
  const empty = cartPage?.querySelector("[data-cart-empty]");
  const content = cartPage?.querySelector("[data-cart-content]");
  const totalPrice = cartPage?.querySelector("[data-cart-total]");
  const promoForm = cartPage?.querySelector("[data-cart-promo-form]");
  const promoInput = promoForm?.elements.promo;
  const promoStatus = cartPage?.querySelector("[data-cart-promo-status]");
  const promoRemove = cartPage?.querySelector("[data-cart-promo-remove]");
  const summaryForm = cartPage?.querySelector("[data-cart-invoice]");
  const invoiceButton = summaryForm?.querySelector("button");
  const pricingStatus = cartPage?.querySelector("[data-cart-pricing-status]");
  const serverPricingEnabled = Boolean(document.querySelector('meta[name="socialmarket-cart-api"]'));
  const fromCart = new URLSearchParams(location.search).get("from") === "cart";
  const orderSummary = fromCart ? document.querySelector("[data-cart-order-summary]") : null;
  const status = document.querySelector("[data-cart-status]") || createStatus();
  let canUseStorage = true;
  let statusTimer;
  let quoteController;
  let displayedTotal;
  let displayedCount;
  let state = { items: [], promoCode: "" };
  state = readCart();

  function createStatus() {
    const element = document.createElement("p");
    element.classList.add("cart-status--floating");
    element.setAttribute("role", "status");
    document.body.append(element);
    return element;
  }

  function readCart() {
    if (!canUseStorage) return state;

    let rawCart;
    try {
      rawCart = localStorage.getItem(storageKey);
    } catch {
      canUseStorage = false;
      return state;
    }

    let parsed;
    try {
      parsed = JSON.parse(rawCart);
    } catch {
      return { items: [], promoCode: "" };
    }
    if (!Array.isArray(parsed?.items)) return { items: [], promoCode: "" };

    const itemsById = new Map();
    for (const item of parsed.items) {
      if (typeof item?.id !== "string" ||
          !getProductById(item.id)?.isAvailable ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1) continue;

      const current = itemsById.get(item.id)?.quantity || 0;
      itemsById.set(item.id, {
        id: item.id,
        quantity: Math.min(quantityLimit, current + item.quantity)
      });
    }

    const items = [...itemsById.values()];
    const hasPromo = items.length > 0 && parsed.promoCode === promoCode;
    return { items, promoCode: hasPromo ? promoCode : "" };
  }

  function saveCart() {
    if (canUseStorage) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
        canUseStorage = false;
      }
    }
    render();
  }

  function announce(message) {
    status.textContent = message;
    shopMotion.enter(status);
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => { status.textContent = ""; }, 4500);
  }

  function countText(quantity) {
    return `${quantity} ${countWords[countFormat.select(quantity)]}`;
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function makeButton(text, action, label) {
    const button = makeElement("button", "button button--small button--outline", text);
    button.type = "button";
    button.dataset.cartAction = action;
    button.setAttribute("aria-label", label);
    return button;
  }

  function makeRow(item) {
    const product = getProductById(item.id);
    const row = makeElement("li", "cart__item");
    row.dataset.cartRow = item.id;

    const detail = makeElement("div");
    const heading = makeElement("h3");
    const link = makeElement("a", "text-link", product.title);
    link.href = `product.html?item=${encodeURIComponent(item.id)}`;
    link.dataset.cartAction = "details";
    heading.append(link);
    const unitPrice = makeElement("p", "cart__unit-price",
      `${formatPrice(getProductPrice(product))} за единицу`);
    unitPrice.dataset.cartUnitPrice = "";
    detail.append(heading, unitPrice);

    const controls = makeElement("div", "cart__item-actions");
    const quantity = makeElement("div", "cart__quantity");
    const number = makeElement("input");
    number.type = "number";
    number.min = "1";
    number.max = String(quantityLimit);
    number.step = "1";
    number.inputMode = "numeric";
    number.dataset.cartAction = "quantity";
    number.setAttribute("aria-label", `Количество — ${product.title}`);
    quantity.append(
      makeButton("−", "decrease", `Уменьшить количество — ${product.title}`),
      number,
      makeButton("+", "increase", `Увеличить количество — ${product.title}`)
    );
    controls.append(quantity, makeButton("Удалить", "remove", `Удалить из корзины — ${product.title}`));

    const total = makeElement("p", "cart__item-total");
    total.dataset.cartRowTotal = "";
    row.append(detail, controls, total);
    return row;
  }

  function updateRows() {
    const rows = [...list.children];
    if (rows.length !== state.items.length || rows.some((row, index) => row.dataset.cartRow !== state.items[index].id)) {
      const active = document.activeElement;
      const activeRow = active?.closest("[data-cart-row]");
      const activeIndex = rows.indexOf(activeRow);
      list.replaceChildren(...state.items.map(makeRow));

      if (activeIndex >= 0) {
        const row = [...list.children].find(entry => entry.dataset.cartRow === activeRow.dataset.cartRow);
        const nextRow = list.children[Math.min(activeIndex, list.children.length - 1)];
        const sameControl = row?.querySelector(`[data-cart-action="${active.dataset.cartAction}"]`);
        const heading = empty.querySelector("[data-cart-empty-title]");
        const nextControl = sameControl || nextRow?.querySelector("[data-cart-action='details']") || heading;
        nextControl.focus({ preventScroll: true });
      }
    }

    state.items.forEach((item, index) => {
      const row = list.children[index];
      const quantity = row.querySelector("[data-cart-action='quantity']");
      const decrease = row.querySelector("[data-cart-action='decrease']");
      const increase = row.querySelector("[data-cart-action='increase']");
      const total = row.querySelector("[data-cart-row-total]");
      quantity.value = String(item.quantity);
      decrease.setAttribute("aria-disabled", String(item.quantity === 1));
      increase.setAttribute("aria-disabled", String(item.quantity === quantityLimit));
      total.textContent = formatPrice(getProductPrice(getProductById(item.id)) * item.quantity);
    });
  }

  function renderPrices({ subtotal, discount, total }, count) {
    if (orderSummary) {
      orderSummary.hidden = count === 0;
      orderSummary.textContent = count
        ? "В корзине " + countText(count) + ". Сумма заявки — " + formatPrice(total) + "."
        : "";
    }
    if (!cartPage) return;

    cartPage.querySelector("[data-cart-subtotal]").textContent = formatPrice(subtotal);
    cartPage.querySelector("[data-cart-discount]").textContent = "−" + formatPrice(discount);
    totalPrice.textContent = formatPrice(total);
    if (displayedTotal !== undefined && displayedTotal !== total && count > 0) {
      shopMotion.pulse(totalPrice, 1.08);
    }
    displayedTotal = total;
  }

  async function requestServerQuote(count) {
    quoteController?.abort();
    quoteController = null;
    if (invoiceButton) {
      invoiceButton.disabled = true;
      summaryForm.elements.cart.value = "";
    }
    if (!serverPricingEnabled || !count || (!cartPage && !orderSummary)) return;

    const controller = new AbortController();
    quoteController = controller;
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    const cartSnapshot = JSON.stringify(state);
    if (pricingStatus) pricingStatus.textContent = "Уточняем сумму на сервере…";

    try {
      const response = await fetch("api/cart/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: cartSnapshot,
        signal: controller.signal
      });
      if (!response.ok) throw new Error("Сервер отклонил расчёт.");
      const receipt = await response.json();
      if (quoteController !== controller) return;
      renderPrices(receipt, count);

      if (list) {
        const linesByID = new Map(receipt.lines.map(line => [line.id, line]));
        for (const row of list.children) {
          const line = linesByID.get(row.dataset.cartRow);
          if (!line) continue;
          row.querySelector("[data-cart-unit-price]").textContent = formatPrice(line.unitPrice) + " за единицу";
          row.querySelector("[data-cart-row-total]").textContent = formatPrice(line.total);
        }
      }
      if (invoiceButton) {
        summaryForm.elements.cart.value = cartSnapshot;
        invoiceButton.disabled = false;
        pricingStatus.textContent = "Сумма рассчитана на Go. Счёт откроется в новой вкладке.";
      }
    } catch {
      if (quoteController === controller && pricingStatus) {
        pricingStatus.textContent = "Сервер недоступен. Показан расчёт браузера, счёт пока недоступен.";
      }
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function render() {
    const count = state.items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = state.items.reduce((sum, item) => {
      const product = getProductById(item.id);
      return sum + getProductPrice(product) * item.quantity;
    }, 0);
    const discount = state.promoCode ? Math.round(subtotal * promoPercent / 100) : 0;
    const total = subtotal - discount;

    counters.forEach(counter => {
      counter.classList.add("cart-count");
      counter.textContent = String(count);
      if (displayedCount !== undefined && displayedCount !== count) shopMotion.pulse(counter);
    });
    displayedCount = count;

    renderPrices({ subtotal, discount, total }, count);
    requestServerQuote(count);

    if (!cartPage) return;

    empty.hidden = count > 0;
    if (count > 0) content.hidden = false;
    updateRows();
    content.hidden = count === 0;
    cartPage.querySelector("[data-cart-discount-row]").hidden = !state.promoCode;
    promoRemove.hidden = !state.promoCode;
    if (count === 0) {
      promoForm.reset();
      promoInput.removeAttribute("aria-invalid");
      promoStatus.textContent = "";
    }
  }

  function addProduct(id) {
    const product = getProductById(id);
    if (!product?.isAvailable) return;

    state = readCart();
    const item = state.items.find(entry => entry.id === id);
    if (item?.quantity === quantityLimit) {
      announce(`В корзине уже ${quantityLimit} единиц этого предложения.`);
      return;
    }
    if (item) item.quantity += 1;
    else state.items.push({ id, quantity: 1 });

    saveCart();
    announce(`Добавлено в корзину — ${product.title}. Количество: ${item?.quantity || 1}.`);
  }

  function updateItem(id, action) {
    state = readCart();
    const item = state.items.find(entry => entry.id === id);
    if (!item) return;
    const product = getProductById(id);

    if (action === "remove") {
      state.items = state.items.filter(entry => entry.id !== id);
      if (!state.items.length) state.promoCode = "";
      saveCart();
      announce(`Удалено из корзины — ${product.title}.`);
      return;
    }

    const quantity = item.quantity + (action === "decrease" ? -1 : 1);
    if (quantity < 1 || quantity > quantityLimit) return;
    item.quantity = quantity;
    saveCart();
    announce(`${product.title}. Количество: ${quantity}.`);
  }

  function editQuantity(input) {
    state = readCart();
    const id = input.closest("[data-cart-row]").dataset.cartRow;
    const item = state.items.find(entry => entry.id === id);
    if (!item) return;

    const quantity = input.valueAsNumber;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > quantityLimit) {
      input.value = String(item.quantity);
      announce(`Введите целое количество от 1 до ${quantityLimit}.`);
      return;
    }

    item.quantity = quantity;
    saveCart();
    announce(`${getProductById(id).title}. Количество: ${quantity}.`);
  }

  function showPromoMessage(message, isError = false) {
    promoInput.setAttribute("aria-invalid", String(isError));
    promoStatus.classList.toggle("cart__promo-status--error", isError);
    promoStatus.textContent = message;
  }

  document.addEventListener("click", event => {
    const addButton = event.target instanceof Element && event.target.closest("[data-cart-add]");
    if (addButton) addProduct(addButton.dataset.cartAdd);
  });

  if (cartPage) {
    list.addEventListener("click", event => {
      const button = event.target.closest("button[data-cart-action]");
      if (!button || button.getAttribute("aria-disabled") === "true") return;
      const id = button.closest("[data-cart-row]").dataset.cartRow;
      updateItem(id, button.dataset.cartAction);
    });
    list.addEventListener("change", event => {
      if (event.target.matches("[data-cart-action='quantity']")) editQuantity(event.target);
    });
    promoInput.value = state.promoCode;
    promoInput.addEventListener("input", () => {
      if (promoInput.getAttribute("aria-invalid") === "true") showPromoMessage("");
    });
    promoForm.addEventListener("submit", event => {
      event.preventDefault();
      const value = promoInput.value.trim().toUpperCase();
      if (value !== promoCode) {
        showPromoMessage("Проверьте промокод.", true);
        return;
      }
      state = readCart();
      if (!state.items.length) {
        render();
        return;
      }
      state.promoCode = promoCode;
      promoInput.value = promoCode;
      saveCart();
      showPromoMessage("Промокод применён.");
    });
    promoRemove.addEventListener("click", () => {
      state = readCart();
      state.promoCode = "";
      promoInput.value = "";
      saveCart();
      showPromoMessage("Промокод удалён.");
      promoInput.focus();
    });
  }

  window.addEventListener("storage", event => {
    if (event.key === storageKey || event.key === null) {
      state = readCart();
      render();
    }
  });

  render();
}
