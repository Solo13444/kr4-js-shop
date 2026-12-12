function getFieldError(field) {
  if (field.validity.valueMissing) {
    if (field.type === "checkbox") return "Подтвердите согласие для оформления заявки.";
    if (field.tagName === "SELECT") return "Выберите тему заявки.";
    return "Заполните это поле.";
  }
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(field.value.trim())) {
    return "Введите e-mail в формате name@example.ru.";
  }
  if (field.type === "tel" && !/^(?:\+?7|8)\d{10}$/u.test(field.value.replace(/[\s()\-]/gu, ""))) {
    return "Введите 11 цифр, начиная с +7, 7 или 8.";
  }
  if (field.minLength > 0 && field.value.trim().length < field.minLength) {
    return "Введите не менее " + field.minLength + " символов.";
  }
  if (!field.validity.valid && field.type !== "tel") return field.validationMessage;
  return "";
}

function initRequestForms() {
  document.querySelectorAll("[data-request-form]").forEach((form) => {
    const fields = [...form.querySelectorAll("input:not([type=hidden]), select, textarea")];
    const message = form.querySelector("[data-form-message]");
    form.noValidate = true;
    message.tabIndex = -1;

    const feedback = new Map(fields.map((field) => {
      const error = document.createElement("p");
      error.classList.add("order-form__error");
      error.id = field.id + "-error";
      error.hidden = true;
      field.closest(".order-form__field").append(error);
      const describedBy = field.getAttribute("aria-describedby");
      field.setAttribute("aria-describedby", [describedBy, error.id].filter(Boolean).join(" "));
      return [field, error];
    }));

    function setFieldError(field, value) {
      const error = feedback.get(field);
      error.textContent = value;
      error.hidden = !value;
      if (value) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }

    function showMessage(value, invalid = false) {
      message.textContent = value;
      message.classList.toggle("order-form__message--visible", Boolean(value));
      message.classList.toggle("order-form__message--error", invalid);
    }

    for (const field of fields) {
      const update = () => {
        if (field.hasAttribute("aria-invalid")) setFieldError(field, getFieldError(field));
        if (!message.classList.contains("order-form__message--error")) showMessage("");
      };
      field.addEventListener("input", update);
      field.addEventListener("change", update);
    }

    form.addEventListener("reset", () => {
      fields.forEach((field) => setFieldError(field, ""));
      showMessage("");
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      let firstInvalid;
      for (const field of fields) {
        const error = getFieldError(field);
        setFieldError(field, error);
        if (error && !firstInvalid) firstInvalid = field;
      }
      if (firstInvalid) {
        showMessage("Проверьте выделенные поля.", true);
        firstInvalid.focus();
        return;
      }

      recordDemoRequest(form);
      form.reset();
      showMessage("Заявка подготовлена. Данные введены в учебном режиме и остались в браузере.");
      message.focus();
    });
  });
}
