function trackHomePointer(surface, desktopPointer, onMove) {
  let frame = null;
  let latestPointer;

  function render() {
    frame = null;
    const bounds = surface.getBoundingClientRect();
    const x = (latestPointer.clientX - bounds.left) / bounds.width;
    const y = (latestPointer.clientY - bounds.top) / bounds.height;
    surface.style.setProperty("--home-pointer-x", String(2 * x - 1));
    surface.style.setProperty("--home-pointer-y", String(2 * y - 1));
    surface.dataset.homePointer = "active";
    onMove?.(x, y);
  }

  surface.addEventListener("pointermove", (event) => {
    if (!desktopPointer.matches || event.pointerType !== "mouse") return;
    latestPointer = event;
    if (frame === null) frame = requestAnimationFrame(render);
  }, { passive: true });

  function reset() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    delete surface.dataset.homePointer;
    surface.style.removeProperty("--home-pointer-x");
    surface.style.removeProperty("--home-pointer-y");
  }

  surface.addEventListener("pointerleave", reset);
  surface.addEventListener("pointercancel", reset);
  desktopPointer.addEventListener("change", reset);
  window.addEventListener("blur", reset);
}


function initHomeMotion() {
  const ticker = document.querySelector("[data-platform-ticker]");
  const gauge = document.querySelector("[data-catalog-gauge]");
  if (!ticker && !gauge) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (ticker) {
    const button = ticker.querySelector("[data-ticker-toggle]");
    function updateTickerMotion() {
      ticker.dataset.tickerMoving = String(!reducedMotion.matches);
      button.hidden = reducedMotion.matches;
    }

    button.addEventListener("click", () => {
      const paused = ticker.dataset.tickerPaused !== "true";
      ticker.dataset.tickerPaused = String(paused);
      button.textContent = paused ? "Продолжить" : "Пауза";
    });
    reducedMotion.addEventListener("change", updateTickerMotion);
    updateTickerMotion();
  }

  if (!gauge) return;

  const desktopPointer = window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)"
  );
  const hero = gauge.closest(".hero");
  const panel = gauge.closest(".market-panel");
  if (hero) trackHomePointer(hero, desktopPointer);
  if (panel) {
    trackHomePointer(panel, desktopPointer, (x, y) => {
      panel.style.setProperty("--glow-x", x * 100 + "%");
      panel.style.setProperty("--glow-y", y * 100 + "%");
    });
  }

  const value = gauge.querySelector("[data-gauge-value]");
  const maximum = gauge.querySelector("[data-gauge-max]");
  const caption = gauge.querySelector("[data-gauge-caption]");
  const dial = gauge.querySelector(".catalog-gauge__dial");
  const count = countAvailableProducts(products);
  const total = products.length;
  const fill = total ? (count / total) * 260 : 0;
  maximum.textContent = String(total);
  caption.textContent = "В наличии " + count + " из " + total + " позиций";

  function renderGauge(progress) {
    dial.style.setProperty("--gauge-fill", fill * progress + "deg");
    value.textContent = String(Math.round(count * progress));
  }

  if (reducedMotion.matches) {
    renderGauge(1);
    return;
  }

  const start = performance.now();

  function step(now) {
    const progress = Math.min((now - start) / 850, 1);
    renderGauge(reducedMotion.matches ? 1 : 1 - (1 - progress) ** 3);
    if (progress < 1 && !reducedMotion.matches) requestAnimationFrame(step);
  }

  renderGauge(0);
  requestAnimationFrame(step);
}

initHomeMotion();
