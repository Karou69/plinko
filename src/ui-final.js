// UI finalne Plinko: banner, scroll, podzakladki, cooldown, AMOLED,
// hamulec wydatkow, kolejka toastow, sheet/back. Baza 4fb9a72.
export const UI_FINAL = {
  amoledDefault: true,
  bannerCollapsed: true,
  toastQueueMax: 3,
  spendBrakeConfirmAbove: 0.5
};

export function collapseBanner(el) {
  if (!el) return;
  el.classList.add("ui-banner-collapsed");
  el.setAttribute("aria-expanded", "false");
}

export function preserveScroll(panel, render) {
  const top = panel ? panel.scrollTop : 0;
  render();
  if (panel) panel.scrollTop = top;
}

export function showCooldown(button, seconds) {
  if (!button) return;
  button.disabled = true;
  button.dataset.cooldown = String(seconds);
  setTimeout(() => { button.disabled = false; delete button.dataset.cooldown; }, seconds * 1000);
}

const toastQueue = [];
export function queueToast(message, show) {
  if (toastQueue.length >= UI_FINAL.toastQueueMax) toastQueue.shift();
  toastQueue.push(message);
  show(toastQueue[toastQueue.length - 1]);
}

export function spendNeedsConfirm(cost, balance) {
  return balance > 0 && cost / balance > UI_FINAL.spendBrakeConfirmAbove;
}

export function initUiFinal(doc = document) {
  doc.documentElement.dataset.theme = "amoled";
  doc.body.classList.add("ui-amoled");
  collapseBanner(doc.getElementById("contractBanner"));

  const panel = doc.querySelector(".panel, #panel, main");
  if (panel) {
    let saved = 0;
    panel.addEventListener("scroll", () => { saved = panel.scrollTop; }, { passive: true });
    new MutationObserver(() => { panel.scrollTop = saved; }).observe(panel, { childList: true });
  }

  const tabs = doc.querySelector(".tabs, #tabs, nav");
  if (tabs && !doc.querySelector(".ui-subtabs")) {
    const sub = doc.createElement("div");
    sub.className = "ui-subtabs";
    sub.innerHTML = '<button type="button">Kontrakty</button><button type="button">Stół</button>';
    tabs.appendChild(sub);
  }

  const toast = doc.getElementById("toast");
  if (toast) {
    new MutationObserver(() => {
      if (toast.textContent) queueToast(toast.textContent, () => {});
    }).observe(toast, { childList: true, characterData: true, subtree: true });
  }

  doc.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn) return;
    if (btn.id === "dropBtn") showCooldown(btn, 1);
    const cost = Number(btn.dataset.cost || 0);
    const balance = Number((doc.getElementById("coinsLabel") || {}).textContent || 0);
    if (cost && spendNeedsConfirm(cost, balance) && !confirm("Duży wydatek. Kontynuować?")) {
      event.preventDefault(); event.stopImmediatePropagation();
    }
  }, true);

  window.addEventListener("popstate", () => {
    doc.querySelectorAll(".ui-sheet.open, .sheet.open").forEach((s) => s.classList.remove("open"));
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => initUiFinal());
  else initUiFinal();
}
