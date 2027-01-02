// UI finalne Plinko: banner, scroll, podzakladki, cooldown, AMOLED,
// hamulec wydatkow, kolejka toastow, sheet/back. Baza 4fb9a72,
// wpiecie w prawdziwe UI game.js przy P10 (audyt Puszka: iterate).
export const UI_FINAL = {
  amoledDefault: true,
  bannerCollapsed: true,
  toastQueueMax: 3,
  spendBrakeConfirmAbove: 0.5
};

export function collapseBanner(el) {
  if (!el || !el.classList) return;
  el.classList.add("ui-banner-collapsed");
  if (el.setAttribute) el.setAttribute("aria-expanded", "false");
}

export function preserveScroll(panel, render) {
  const top = panel ? panel.scrollTop : 0;
  render();
  if (panel) panel.scrollTop = top;
}

export function showCooldown(button, seconds) {
  if (!button) return;
  // Tylko wskaznik wizualny: cooldown 1,15 s pilnuje game.js, a
  // przytrzymanie przycisku laduje moc, wiec nie blokujemy przycisku.
  button.dataset.cooldown = String(seconds);
  setTimeout(() => { delete button.dataset.cooldown; }, seconds * 1000);
}

const toastQueue = [];
let toastShowing = false;
export function queueToast(message, show) {
  if (!message) return;
  if (toastQueue.length >= UI_FINAL.toastQueueMax) toastQueue.shift();
  toastQueue.push(message);
  if (toastShowing) return;
  toastShowing = true;
  const next = () => {
    const msg = toastQueue.shift();
    if (!msg) { toastShowing = false; return; }
    show(msg);
    setTimeout(next, 2600);
  };
  next();
}

export function spendNeedsConfirm(cost, balance) {
  return balance > 0 && cost / balance > UI_FINAL.spendBrakeConfirmAbove;
}

export function initUiFinal(doc = document) {
  if (!doc || !doc.getElementById || !doc.querySelector || !doc.addEventListener) return;
  if (doc.documentElement && doc.documentElement.dataset && !doc.documentElement.dataset.theme) doc.documentElement.dataset.theme = "amoled";
  if (doc.body) doc.body.classList.add("ui-amoled");
  const banner = doc.getElementById("contractBanner");
  collapseBanner(banner);
  if (banner && banner.setAttribute) { banner.setAttribute("role", "button"); banner.setAttribute("tabindex", "0"); banner.setAttribute("aria-label", "Cel: pokaż lub ukryj szczegóły"); }
  if (banner && banner.addEventListener) banner.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); banner.click(); }
  });
  if (banner && banner.addEventListener) banner.addEventListener("click", (event) => {
    if (event.target && event.target.closest && event.target.closest("button")) return;
    const collapsed = banner.classList.toggle("ui-banner-collapsed");
    if (banner.setAttribute) banner.setAttribute("aria-expanded", collapsed ? "false" : "true");
  });

  const panel = doc.getElementById("panel");
  if (panel) {
    let saved = 0, restoring = false;
    panel.addEventListener("scroll", () => { if (!restoring) saved = panel.scrollTop; }, { passive: true });
    if (typeof MutationObserver !== "undefined") new MutationObserver(() => {
      if (!panel.classList.contains("open") || saved <= 0) return;
      restoring = true;
      requestAnimationFrame(() => { panel.scrollTop = saved; restoring = false; });
    }).observe(panel, { childList: true });
  }

  // Glitch-hunt Oli P10: zadnych podzakladek doklejanych do .tabs —
  // duplikowaly Kontrakty/Stol pod nawigacja. Jedna nawigacja na dole.
  const toast = doc.getElementById("toast");
  if (toast && toast.addEventListener) toast.addEventListener("click", () => toast.classList.remove("show"));
  if (toast) {
    let ownWrite = false, last = "";
    if (typeof MutationObserver !== "undefined") new MutationObserver(() => {
      const text = toast.textContent;
      if (ownWrite || !text || text === last) return;
      last = text;
      queueToast(text, (msg) => {
        if (msg === toast.textContent) return;
        ownWrite = true;
        toast.textContent = msg;
        toast.classList.add("show");
        setTimeout(() => { ownWrite = false; }, 50);
      });
    }).observe(toast, { childList: true, characterData: true, subtree: true });
  }

  const spendLog = [];
  doc.addEventListener("click", (event) => {
    const btn = event.target.closest && event.target.closest("button");
    if (!btn) return;
    if (btn.id === "dropBtn") showCooldown(btn, 1.15);
    if (btn.dataset.uiConfirmed) { delete btn.dataset.uiConfirmed; return; }
    const label = btn.textContent || "";
    const match = label.match(/(?:stawka|za|-\s?)(\d+)\s*monet/); // data-cost ma pierwszenstwo (fmt "110 tys.")
    const cost = Number(btn.dataset.cost || (match ? match[1] : 0));
    const balance = Number((window.__plinkoTest && window.__plinkoTest.coins && window.__plinkoTest.coins()) || 0);
    if (cost) {
      const now = Date.now();
      while (spendLog.length && now - spendLog[0].at > 10000) spendLog.shift();
      const rapid = spendLog.filter((x) => x.action === (btn.dataset.action || "")).length >= 4;
      if ((spendNeedsConfirm(cost, balance) || rapid) &&
          !confirm(rapid ? `Seria wydatków: kolejny wydatek ${cost} monet w 10 s. Kontynuować?`
            : `Duży wydatek: ${cost} monet z ${balance}. Kontynuować?`)) {
        event.preventDefault(); event.stopImmediatePropagation(); return;
      }
      spendLog.push({ at: now, action: btn.dataset.action || "" });
    }
  }, true);

  window.addEventListener("popstate", () => {
    doc.querySelectorAll(".ui-sheet.open, .sheet.open, .panel.open").forEach((s) => s.classList.remove("open"));
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => initUiFinal());
  else initUiFinal();
}
