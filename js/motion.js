const shopMotion = (() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const running = new Set();
  const byElement = new WeakMap();
  const easing = "cubic-bezier(.22, 1, .36, 1)";

  function play(element, frames, options) {
    if (reduced.matches || typeof element?.animate !== "function") return;

    byElement.get(element)?.cancel();
    const animation = element.animate(frames, { easing, ...options });
    byElement.set(element, animation);
    running.add(animation);
    animation.finished.then(cleanup, cleanup);

    function cleanup() {
      running.delete(animation);
      if (byElement.get(element) === animation) byElement.delete(element);
    }
  }

  reduced.addEventListener("change", () => {
    if (reduced.matches) running.forEach(animation => animation.cancel());
  });

  function enter(element, index = 0) {
    play(element, [
      { translate: "0 18px", opacity: .65 },
      { translate: "0 0", opacity: 1 }
    ], { duration: 470, delay: Math.min(index, 4) * 38, fill: "backwards" });
  }

  function pulse(element, peak = 1.14) {
    play(element, [
      { scale: 1 },
      { scale: peak, offset: .36 },
      { scale: 1 }
    ], { duration: 320 });
  }

  function revealOnScroll() {
    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
      let index = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        enter(entry.target, index++);
      }
    }, { threshold: .12 });

    const targets = document.querySelectorAll(
      ".section-heading, .platform-tile, .advantage-card, .review-card, .faq-item, .account-panel, .products-grid .product-card"
    );
    for (const element of targets) {
      // Keep immediately visible content readable, including on slow first loads.
      if (element.getBoundingClientRect().top >= window.innerHeight) observer.observe(element);
    }
  }

  return { enter, pulse, revealOnScroll };
})();
