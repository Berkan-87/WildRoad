import { CONFIG } from "./config.js";

// Klavye + dokunmatik buton + tilt. Mevcut mantık birebir korundu.
// Dönüş: { K, getTilt, isTiltActive, enableTiltButton }
export function createControls() {
  const K = { L: 0, R: 0, B: 0, G: 0 };

  // dokunmatik butonlar
  for (const id in K) {
    const e = document.getElementById(id);
    e.onpointerdown = () => (K[id] = 1);
    e.onpointerup = e.onpointercancel = e.onpointerleave = () => (K[id] = 0);
    e.oncontextmenu = v => v.preventDefault();
  }

  // klavye
  const keys = { ArrowLeft: "L", ArrowRight: "R", ArrowDown: "B", ArrowUp: "G" };
  const key = v => e => {
    if (keys[e.key]) { K[keys[e.key]] = v; e.preventDefault(); }
  };
  window.addEventListener("keydown", key(1));
  window.addEventListener("keyup", key(0));

  // tilt
  let tilt = null;

  function onTilt(e) {
    if (e.gamma == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    const g = a == 90 ? e.beta : (a == 270 || a == -90) ? -e.beta : e.gamma;
    tilt = Math.abs(g) < CONFIG.tiltDeadzone ? 0 : Math.max(-1, Math.min(1, g / CONFIG.tiltMax));
    const L = document.getElementById("L"), R = document.getElementById("R");
    if (L) L.hidden = true;
    if (R) R.hidden = true;
    const tb = document.getElementById("tiltBtn");
    if (tb) tb.hidden = true;
  }

  // tilt butonu (opsiyonel, ui.js ekleyebilir)
  function attachTiltButton(btn) {
    btn.onclick = async () => {
      try {
        const D = window.DeviceOrientationEvent;
        if (D && D.requestPermission && (await D.requestPermission()) !== "granted") throw 0;
        window.addEventListener("deviceorientation", onTilt);
        setTimeout(() => {
          if (tilt === null) btn.textContent = "Eğme burada çalışmadı, düğmeleri kullan";
        }, 1500);
      } catch {
        btn.textContent = "Eğme izni alınamadı, düğmeleri kullan";
      }
    };
  }

  return { K, getTilt: () => tilt, attachTiltButton };
}