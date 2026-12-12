const accountStore = (() => {
  const profileKey = "socialmarket-profile-v1";
  const historyKey = "socialmarket-request-history-v1";
  const historyLimit = 12;
  const topicLabels = {
    account: "Вопрос по аккаунту",
    catalog: "Вопрос по каталогу",
    other: "Другая тема"
  };
  const dateFormat = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short"
  });

  function readStorage(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function readProfile() {
    const saved = readStorage(profileKey);
    return {
      nickname: typeof saved?.nickname === "string" ? saved.nickname.trim().slice(0, 40) : "",
      platform: typeof saved?.platform === "string" && Object.hasOwn(categories, saved.platform) ? saved.platform : ""
    };
  }

  function readRequests() {
    const saved = readStorage(historyKey);
    if (!Array.isArray(saved)) return [];

    return saved.filter((request) =>
      typeof request?.topic === "string" && Object.hasOwn(topicLabels, request.topic)
      && Number.isSafeInteger(request.createdAt) && request.createdAt > 0
      && request.createdAt <= 8640000000000000
    ).slice(0, historyLimit).map((request) => ({
      topic: request.topic,
      productId: getProductById(request.productId)?.id || "",
      createdAt: request.createdAt
    }));
  }

  function recordRequest(form) {
    const topic = form.elements.namedItem("topic")?.value;
    if (!Object.hasOwn(topicLabels, topic)) return false;

    const selected = form.elements.namedItem("product")?.value;
    const product = selected && products.find((entry) => entry.id === selected || entry.title === selected);
    const request = { topic, productId: product ? product.id : "", createdAt: Date.now() };
    return writeStorage(historyKey, [request, ...readRequests()].slice(0, historyLimit));
  }

  function renderAccount(page) {
    const form = page.querySelector("[data-account-form]");
    const nickname = form.elements.namedItem("nickname");
    const platform = form.elements.namedItem("platform");
    const status = page.querySelector("[data-account-status]");
    const greeting = page.querySelector("[data-account-greeting]");
    const avatar = page.querySelector("[data-account-avatar]");
    const reset = page.querySelector("[data-account-reset]");
    const shortcutTitle = page.querySelector("[data-account-shortcut-title]");
    const shortcutText = page.querySelector("[data-account-shortcut-text]");
    const shortcutLink = page.querySelector("[data-account-shortcut-link]");
    const requestList = page.querySelector("[data-account-history]");
    const emptyMessage = page.querySelector("[data-account-empty]");

    for (const [key, category] of Object.entries(categories)) {
      platform.add(new Option(category.title, key));
    }

    function showStatus(message, failed = false) {
      status.textContent = message;
      status.classList.toggle("account-status--error", failed);
    }

    function showProfile({ nickname: savedName, platform: savedPlatform }) {
      nickname.value = savedName;
      platform.value = savedPlatform;
      greeting.textContent = savedName ? "Привет, " + savedName : "Ваш профиль";
      avatar.textContent = savedName ? [...savedName][0].toLocaleUpperCase("ru") : "SM";
      reset.hidden = !savedName && !savedPlatform;

      const favorite = categories[savedPlatform];
      shortcutTitle.textContent = favorite ? favorite.title : "Быстрый доступ к каталогу";
      shortcutText.textContent = favorite ? favorite.description
        : "Сохраните любимую платформу, чтобы открывать её подборку из кабинета.";
      shortcutLink.textContent = favorite ? "Открыть подборку " + favorite.title : "Открыть каталог";
      shortcutLink.href = favorite ? "category.html?platform=" + encodeURIComponent(savedPlatform) : "catalog.html";
    }

    function showRequests() {
      const requests = readRequests();
      emptyMessage.hidden = requests.length > 0;
      requestList.replaceChildren(...requests.map((request) => {
        const date = new Date(request.createdAt);
        const row = makeElement("li", "account-request");
        const time = makeElement("time", "account-request__time", dateFormat.format(date));
        time.dateTime = date.toISOString();
        row.append(makeElement("strong", "account-request__topic", topicLabels[request.topic]), time);
        const product = getProductById(request.productId);
        if (product) {
          const link = makeElement("a", "text-link", product.title);
          link.href = productUrl(product);
          row.append(link);
        }
        return row;
      }));
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const profile = { nickname: nickname.value.trim().slice(0, 40), platform: platform.value };
      if (!writeStorage(profileKey, profile)) {
        showStatus("Не удалось сохранить профиль. Проверьте доступ к хранилищу браузера.", true);
        return;
      }
      showProfile(profile);
      showStatus("Профиль сохранён.");
    });

    reset.addEventListener("click", () => {
      const profile = { nickname: "", platform: "" };
      if (!writeStorage(profileKey, profile)) {
        showStatus("Не удалось сбросить профиль. Попробуйте ещё раз.", true);
        return;
      }
      showProfile(profile);
      nickname.focus();
      showStatus("Профиль сброшен.");
    });

    window.addEventListener("storage", (event) => {
      if (event.key === profileKey || event.key === null) showProfile(readProfile());
      if (event.key === historyKey || event.key === null) showRequests();
    });

    showProfile(readProfile());
    showRequests();
    form.hidden = false;
  }

  const page = document.querySelector("[data-account]");
  if (page) renderAccount(page);

  return { recordRequest };
})();

function recordDemoRequest(form) {
  return accountStore.recordRequest(form);
}
