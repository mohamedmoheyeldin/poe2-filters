// Home page: point the main download button at the right file for this computer.
"use strict";
(async () => {
  const ua = navigator.userAgent;
  const os = /Windows/i.test(ua) ? "windows" : /Linux/i.test(ua) && !/Android/i.test(ua) ? "linux" : /Mac OS X|Macintosh/i.test(ua) ? "mac" : "other";
  const main = document.getElementById("dl-main");
  const note = document.getElementById("dl-note");
  let info = null;
  try {
    info = await (await fetch("/download/info")).json();
  } catch { /* buttons still work without the details */ }
  const mb = (n) => `${(n / 1048576).toFixed(n > 20971520 ? 0 : 1)} MB`;
  if (info && info.version) {
    document.getElementById("dl-version").textContent = `Version ${info.version}, straight from this site.`;
    for (const a of document.querySelectorAll("[data-kind]")) {
      const f = info.files[a.dataset.kind];
      if (f) a.textContent += ` · ${mb(f.size)}`;
      else a.hidden = true;
    }
  }
  if (os === "windows") {
    main.href = "/download/windows";
    main.textContent = "Download for Windows";
    note.textContent = info && info.version ? `Version ${info.version} · free · other systems below` : "Free · other systems below";
  } else if (os === "linux") {
    main.href = "/download/linux-appimage";
    main.textContent = "Download for Linux";
    note.textContent = "AppImage · .deb and .rpm below";
  } else if (os === "mac") {
    main.href = "#download";
    main.textContent = "See downloads";
    note.textContent = "macOS version coming soon";
  }
})();
