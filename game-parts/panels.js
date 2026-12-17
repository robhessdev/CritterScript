// Modal side panels: inert background, predictable Tab order, and return focus.
const Panels = (() => {
  const sessions = new WeakMap();
  function finish(el) {
    const session = sessions.get(el);
    if (!session || el.open) return;
    sessions.delete(el);
    el.hidden = true;
    session.trigger?.setAttribute("aria-expanded", "false");
    const visible = node => node instanceof HTMLElement && node !== document.body && node.getClientRects().length;
    (visible(session.focus) ? session.focus : session.trigger)?.focus();
    session.onClose?.();
  }
  function open(el, { first, trigger, onClose } = {}) {
    if (el.open) return;
    sessions.set(el, { focus: document.activeElement, trigger, onClose });
    el.onclose = () => finish(el);
    el.onkeydown = event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(el); return; }
      if (event.key !== "Tab") return;
      const items = [...el.querySelectorAll("button, a[href], summary, input, select, textarea, [tabindex]")]
        .filter(item => !item.disabled && item.tabIndex >= 0 && item.getClientRects().length);
      if (items.length && document.activeElement === (event.shiftKey ? items[0] : items.at(-1))) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      }
    };
    el.hidden = false;
    el.showModal();
    trigger?.setAttribute("aria-expanded", "true");
    el.querySelector(first || "button")?.focus();
  }
  function close(el) {
    if (el.open) el.close();
    finish(el);
  }
  return { open, close };
})();
