// HUD, overlay panelleri, tilt butonu. Tüm DOM işi burada.
export function createUI() {
  const m = document.getElementById("m");
  const overlay = document.getElementById("overlay");
  const panel = document.getElementById("panel");

  function setHud(text) { m.textContent = text; }

  function showOverlay(html, buttons) {
    panel.innerHTML = html;
    const btns = document.createElement("div");
    btns.className = "btns";
    for (const b of buttons) {
      const el = document.createElement("button");
      el.textContent = b.label;
      if (b.primary) el.className = "primary";
      el.onclick = b.onClick;
      btns.appendChild(el);
    }
    panel.appendChild(btns);
    overlay.classList.add("show");
  }

  function hideOverlay() { overlay.classList.remove("show"); }

  // tilt butonu (sağ üstte)
  const tiltBtn = document.createElement("button");
  tiltBtn.id = "tiltBtn";
  tiltBtn.textContent = "Telefonu yatırarak sür";
  tiltBtn.style.cssText =
    "position:fixed;right:8px;top:calc(52px + env(safe-area-inset-top,0px));flex:none;padding:10px;z-index:11;width:auto";
  document.body.appendChild(tiltBtn);

  return { setHud, showOverlay, hideOverlay, tiltBtn };
}