// Home page: download details, and the right file highlighted for this computer.
"use strict";
void (async () => {
  const ua = navigator.userAgent;
  const os = /Windows/i.test(ua) ? "windows" : /Linux/i.test(ua) && !/Android/i.test(ua) ? "linux" : /Mac OS X|Macintosh/i.test(ua) ? "mac" : "other";
  let info = null;
  try {
    info = await (await fetch("/download/info")).json();
  } catch { /* the buttons still work without the details */ }
  const mb = (n) => `${(n / 1048576).toFixed(n > 20971520 ? 0 : 1)} MB`;
  if (info && info.version) {
    document.getElementById("dl-version").textContent = `Version ${info.version}, free, straight from this site.`;
    for (const a of document.querySelectorAll("[data-kind]")) {
      const f = info.files[a.dataset.kind];
      if (f) a.textContent += ` · ${mb(f.size)}`;
      else a.hidden = true;
    }
  }
  const pick = { windows: "windows", linux: "linux-appimage" }[os];
  const rec = document.getElementById("dl-recommended");
  if (pick) {
    const btn = document.querySelector(`[data-kind="${pick}"]`);
    if (btn && !btn.hidden) {
      btn.classList.add("recommended");
      btn.closest(".dl-group").classList.add("recommended");
      rec.hidden = false;
      rec.replaceChildren("For your computer: ", Object.assign(document.createElement("a"), { href: btn.getAttribute("href"), className: "btn primary big", textContent: os === "windows" ? "Download for Windows" : "Download for Linux (AppImage)" }));
    }
  } else if (os === "mac") {
    rec.hidden = false;
    rec.textContent = "The macOS version is coming soon.";
  }
})();
