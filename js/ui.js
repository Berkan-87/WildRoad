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

  // tilt butonu
  const tiltBtn = document.createElement("button");
  tiltBtn.id = "tiltBtn";
  tiltBtn.textContent = "Telefonu yatırarak sür";
  tiltBtn.style.cssText =
    "position:fixed;right:8px;top:calc(52px + env(safe-area-inset-top,0px));flex:none;padding:10px;z-index:11;width:auto";
  document.body.appendChild(tiltBtn);

  // pause butonu
  const pauseBtn = document.createElement("button");
  pauseBtn.id = "pauseBtn";
  pauseBtn.textContent = "⏸";
  pauseBtn.style.cssText =
    "position:fixed;left:8px;top:calc(52px + env(safe-area-inset-top,0px));padding:10px 14px;z-index:11;width:auto;font-size:18px";
  document.body.appendChild(pauseBtn);

  return { setHud, showOverlay, hideOverlay, tiltBtn, pauseBtn };
}