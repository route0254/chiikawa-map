"use strict";

(() => {
  const source = document.currentScript?.src;
  const target = document.querySelector(".site-header-inner") ||
    document.querySelector("main");
  if (!source || !target || document.getElementById("seven-seasonal-link")) return;

  const expires = Date.parse("2027-01-16T00:00:00+09:00");
  const refresh = () => {
    if (Date.now() >= expires) {
      document.getElementById("seven-seasonal-link")?.remove();
      return;
    }
    if (document.getElementById("seven-seasonal-link")) return;
    const link = document.createElement("a");
    link.id = "seven-seasonal-link";
    link.href = new URL("./seven-chiikawa.html", source).href;
    link.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:.55rem;flex-wrap:wrap;max-width:100%;width:fit-content;margin:.55rem auto .2rem;padding:.50rem .78rem;box-sizing:border-box;border:1px solid #e4d2ee;border-radius:12px;background:#f5eafa;color:#4c306c;font-size:.86rem;font-weight:750;line-height:1.4;text-decoration:underline;text-underline-offset:.22em;";
    if (document.querySelector("#map")) {
      link.style.margin = ".15rem auto 0";
      link.style.padding = ".24rem .70rem";
    }
    const text = document.createElement("span");
    text.textContent = "期間限定｜セブンのちいかわコラボ";
    const arrow = document.createElement("span");
    arrow.textContent = "→";
    arrow.setAttribute("aria-hidden", "true");
    link.append(text, arrow);
    target.appendChild(link);
  };
  refresh();
  window.addEventListener("pageshow", refresh);
  if (Date.now() < expires) {
    // setTimeout has a signed 32-bit limit. Re-evaluate on each safe chunk.
    const schedule = () => {
      const remaining = expires - Date.now();
      if (remaining <= 0) return refresh();
      setTimeout(schedule, Math.min(remaining, 2_000_000_000));
    };
    schedule();
  }
})();
