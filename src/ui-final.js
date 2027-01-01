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
