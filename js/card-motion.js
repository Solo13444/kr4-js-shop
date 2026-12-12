function initCardMotion() {
  const enabled = window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)"
  );
  const cardSelector = ".product-card, .platform-tile";
  let active;
  let frame = 0;
  let pointerX;
  let pointerY;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!active) return;
    for (const property of ["--card-light-x", "--card-light-y", "--card-drift-x", "--card-drift-y", "--card-drift-angle"]) {
      active.style.removeProperty(property);
    }
    active = undefined;
  }

  function draw() {
    frame = 0;
    if (!active?.isConnected) return;
    const surface = active.querySelector(".product-card__visual") || active;
    const { left, top, width, height } = surface.getBoundingClientRect();
    if (!width || !height) return;
    const x = Math.min(1, Math.max(0, (pointerX - left) / width));
    const y = Math.min(1, Math.max(0, (pointerY - top) / height));
    active.style.setProperty("--card-light-x", x * 100 + "%");
    active.style.setProperty("--card-light-y", y * 100 + "%");
    active.style.setProperty("--card-drift-x", (x - .5) * 9 + "px");
    active.style.setProperty("--card-drift-y", (y - .5) * 5 + "px");
    active.style.setProperty("--card-drift-angle", (x - .5) * 9 + "deg");
  }

  function move(event) {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
    const card = event.target.closest(cardSelector);
    if (active !== card) {
      reset();
      active = card;
    }
    if (!active) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function leave(event) {
    if (active?.contains(event.target) && !active.contains(event.relatedTarget)) reset();
  }

  function update() {
    if (enabled.matches) {
      document.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerout", leave);
      window.addEventListener("blur", reset);
    } else {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      window.removeEventListener("blur", reset);
      reset();
    }
  }

  enabled.addEventListener("change", update);
  update();
}

initCardMotion();
