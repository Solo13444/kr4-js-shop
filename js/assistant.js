(() => {
  const aliases = {
    instagram: /\binstagram\b|инстаграм|инста/u,
    tiktok: /\btik\s?tok\b|тик[\s-]?ток/u,
    telegram: /\btelegram\b|телеграм|телега/u,
    snapchat: /\bsnapchat\b|снапчат|снэпчат/u,
    whatsapp: /\bwhats\s?app\b|ватсап|вотсап|вотсапп|вацап/u,
    facebook: /\bfacebook\b|фейсбук/u,
    discord: /\bdiscord\b|дискорд/u,
    gmail: /\bgmail\b|джимейл|гмейл|джимэйл/u,
    reddit: /\breddit\b|реддит|редит/u,
    chatgpt: /\bchat\s?gpt\b|чат\s?гпт/u,
    claude: /\bclaude\b|клод/u,
    github: /\bgithub\b|гитхаб/u,
    twitch: /\btwitch\b|твич/u
  };
  const prompts = ["Telegram до 2 500 ₽", "Подборка нейросетей", "Скидка и промокод"];
  const catalogLink = { title: "Открыть каталог", href: "catalog.html" };
  const cartLink = { title: "Перейти в корзину", href: "cart.html" };

  function findBudget(query) {
    const prefix = query.match(/(?:до|бюджет(?:ом)?|не дороже|максимум)\s*[:=]?\s*([0-9]+(?:\s[0-9]{3})*)/u);
    const suffix = query.match(/([0-9]+(?:\s[0-9]{3})*)\s*(?:₽|руб)/u);
    const match = prefix || suffix;
    if (!match) return null;
    const value = Number(match[1].replace(/\s/gu, ""));
    return Number.isSafeInteger(value) ? value : null;
  }

  function suggestProducts({ platform, budget }) {
    const available = getAvailableProducts(products);
    const platformProducts = platform ? filterProductsByCategory(available, platform) : available;
    return sortProductsByPrice(platformProducts)
      .filter((product) => budget === null || getProductPrice(product) <= budget)
      .slice(0, 3);
  }

  function productLinks(suggestions) {
    return suggestions.map((product) => ({
      title: product.title + " · " + formatPrice(getProductPrice(product)),
      href: productUrl(product)
    }));
  }

  function getAnswer(question) {
    const query = question.toLocaleLowerCase("ru").replace(/ё/gu, "е");
    const platform = Object.keys(aliases).find((key) => aliases[key].test(query));
    const budget = findBudget(query);
    if (platform || budget !== null || /дешев|недорог|бюджет/u.test(query)) {
      const suggestions = suggestProducts({ platform, budget });
      const platformLink = platform
        ? { title: "Все карточки " + categories[platform].title, href: "category.html?platform=" + platform }
        : catalogLink;
      if (!suggestions.length) {
        const scope = platform ? " на платформе " + categories[platform].title : "";
        const priceNote = budget === null ? "" : " до " + formatPrice(budget);
        return {
          text: "Сейчас нет доступных предложений" + scope + priceNote + ". В каталоге можно сравнить другие варианты.",
          links: [platformLink, ...(platform ? [catalogLink] : [])]
        };
      }
      const priceNote = budget === null ? "" : " до " + formatPrice(budget);
      return {
        text: "Доступные варианты" + priceNote + ". Указаны цены с учётом скидок на товары.",
        links: [...productLinks(suggestions), platformLink]
      };
    }

    if (/промокод|скидк|social10/u.test(query)) {
      return {
        text: "Введите SOCIAL10 в корзине и нажмите «Применить». Промокод уменьшает сумму товаров на 10%.",
        links: [cartLink]
      };
    }

    if (/корзин|счет|оплат/u.test(query)) {
      return {
        text: "В корзине можно изменить количество, применить промокод и перейти к заявке. Если сайт открыт через сервер Go, там же доступен учебный счёт для печати.",
        links: [cartLink]
      };
    }

    if (/кабинет|истори|сохранить профиль/u.test(query)) {
      return {
        text: "В кабинете можно сохранить никнейм и любимую платформу. История содержит тему и время учебных заявок, которые вы заполнили в этом браузере.",
        links: [{ title: "Открыть личный кабинет", href: "account.html" }]
      };
    }

    if (/заявк|заказ|оформ/u.test(query)) {
      return {
        text: "Перейдите из корзины к заявке или откройте форму напрямую. После заполнения в кабинете появится учебная запись.",
        links: [{ title: "Перейти к заявке", href: "order.html" }, cartLink]
      };
    }

    const intent = [
      { query: /коротк|видео|(?:^|\s)ролик/u, categories: ["tiktok"] },
      { query: /связ|переписк|клиент|бизнес/u, categories: ["whatsapp"] },
      { query: /нейросет|генератив|(?:^|\s)ии(?:\s|$)/u, categories: ["chatgpt", "claude"] },
      { query: /почт|email/u, categories: ["gmail"] },
      { query: /стрим|трансляц/u, categories: ["twitch"] },
      { query: /репозитор|разработ/u, categories: ["github"] },
      { query: /чат|обсужден|сообществ/u, categories: ["discord", "facebook", "reddit"] },
      { query: /канал|публикац|посты/u, categories: ["telegram", "facebook"] },
      { query: /портфолио|фото|визуал/u, categories: ["instagram"] }
    ].find((entry) => entry.query.test(query));
    if (intent) {
      const matches = getAvailableProducts(products).filter((product) => intent.categories.includes(product.category));
      return {
        text: "Эти доступные предложения подходят для вашего сценария.",
        links: productLinks(sortProductsByPrice(matches).slice(0, 3))
      };
    }

    const titleMatches = searchProducts(getAvailableProducts(products), query).slice(0, 3);
    if (titleMatches.length) {
      return { text: "Найдено в каталоге.", links: productLinks(titleMatches) };
    }

    return {
      text: "Подскажу по платформам, бюджету, корзине и заявкам. Например, напишите «Telegram» или «до 1 800 ₽».",
      links: [catalogLink]
    };
  }

  const launch = makeElement("button", "assistant-launch");
  launch.type = "button";
  const launchIcon = makeElement("span", "assistant-launch__icon", "✦");
  launchIcon.setAttribute("aria-hidden", "true");
  launch.append(launchIcon, makeElement("span", "assistant-launch__label", "Ассистент"));
  launch.setAttribute("aria-haspopup", "dialog");
  launch.setAttribute("aria-controls", "shop-assistant");

  const dialog = makeElement("dialog", "assistant-dialog");
  dialog.id = "shop-assistant";
  dialog.setAttribute("aria-labelledby", "assistant-title");
  const heading = makeElement("h2", "assistant-title", "Ассистент SocialMarket");
  heading.id = "assistant-title";
  const close = makeElement("button", "assistant-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Закрыть ассистента");

  const header = makeElement("header", "assistant-header");
  header.append(heading, close);

  const log = makeElement("div", "assistant-log");
  log.setAttribute("role", "log");
  log.setAttribute("aria-label", "Переписка с ассистентом");

  const actions = makeElement("div", "assistant-actions");
  for (const prompt of prompts) {
    const shortcut = makeElement("button", "assistant-prompt", prompt);
    shortcut.type = "button";
    shortcut.addEventListener("click", () => {
      processQuestion(prompt);
      input.focus();
    });
    actions.append(shortcut);
  }

  const form = makeElement("form", "assistant-form");
  const fieldLabel = makeElement("label", "assistant-form__label", "Ваш вопрос");
  fieldLabel.htmlFor = "assistant-question";
  const input = makeElement("input", "assistant-form__input");
  input.id = "assistant-question";
  input.type = "search";
  input.maxLength = 180;
  input.required = true;
  input.placeholder = "Например, Gmail до 1 500 ₽";
  input.autocomplete = "off";
  const send = makeElement("button", "button button--primary", "Спросить");
  send.type = "submit";
  form.append(fieldLabel, input, send);

  dialog.append(header, log, actions, form);
  document.body.append(launch, dialog);

  let returnTo = launch;

  function openAssistant() {
    if (dialog.open) return;
    returnTo = document.activeElement === document.body ? launch : document.activeElement;
    dialog.showModal();
    input.focus();
  }

  function appendMessage(from, text, links = []) {
    const message = makeElement("div", "assistant-message assistant-message--" + from);
    const sender = from === "visitor" ? "Вы" : "Ассистент";
    message.append(makeElement("span", "assistant-message__sender", sender), makeElement("p", "", text));
    if (links.length) {
      const list = makeElement("ul", "assistant-link-list");
      for (const { title, href } of links) {
        const item = makeElement("li");
        const link = makeElement("a", "text-link", title);
        link.href = href;
        item.append(link);
        list.append(item);
      }
      message.append(list);
    }
    log.append(message);
    if (log.children.length > 13) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  function processQuestion(question) {
    appendMessage("visitor", question);
    const { text, links } = getAnswer(question);
    appendMessage("shop", text, links);
  }

  appendMessage("shop", "Помогу подобрать карточку по платформе или бюджету и объясню, как оформить заявку.");
  launch.addEventListener("click", openAssistant);
  document.addEventListener("socialmarket:open-assistant", openAssistant);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus();
  });
  input.addEventListener("input", () => input.setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) {
      input.setCustomValidity("Введите вопрос.");
      input.reportValidity();
      return;
    }
    processQuestion(question);
    input.value = "";
    input.focus();
  });
})();
