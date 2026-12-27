const THREE = window.THREE;
import { CONFIG } from "./config.js";

// Mevcut prosedürel üretim mantığı, artık cfg parametrelerine bağlı.
// Dışarıya: buildWorld(scene, cfg) -> { cx, hy, half, bridge, END, rocks, resetRocks }
export function buildWorld(scene, cfg) {
  const V = THREE;

  // --- yol eğrileri (cfg genlikleriyle) ---
  const cx = z => (7 * Math.sin(z / 22) + 3 * Math.sin(z / 9)) * cfg.cxAmp;
  const hy = z => (3 * Math.sin(z / 30) + 0.8 * Math.sin(z / 11)) * cfg.hyAmp;

  const bridge = z => cfg.bridges.some(([a, b]) => z > a && z < b);
  const half = z => (bridge(z) ? 2 : cfg.halfWidth);

  const END = cfg.len;

  const mat = c => new V.MeshLambertMaterial({ color: c, flatShading: true, side: V.DoubleSide });
  const box = (w, h, d, c, x, y, z, p = scene) => {
    const o = new V.Mesh(new V.BoxGeometry(w, h, d), mat(c));
    o.position.set(x, y, z); p.add(o); return o;
  };
  const cone = (r, h, c, x, y, z) => {
    const o = new V.Mesh(new V.ConeGeometry(r, h, 7), mat(c));
    o.position.set(x, y, z); scene.add(o);
  };
  const ball = (r, c, x, y, z) => {
    const o = new V.Mesh(new V.IcosahedronGeometry(r, 0), mat(c));
    o.position.set(x, y, z); scene.add(o);
  };

  // --- yol parçaları + yan duvarlar + bitki ---
  for (let z = -10; z < END + CONFIG.endDistancePad; z += 2) {
    const br = bridge(z + 1), w = half(z + 1), x = cx(z + 1), y = hy(z + 1);
    const s = box(
      w * 2, br ? 0.3 : 6, br ? 1.7 : 2.1,
      br ? "#8b5a2b" : (z / 2 & 1 ? "#8a7458" : "#836d52"),
      x, y - (br ? 0.15 : 3), z + 1
    );
    s.rotation.x = -Math.atan((hy(z + 2) - hy(z)) / 2);
    s.rotation.y = Math.atan((cx(z + 2) - cx(z)) / 2);

    const n = Math.abs(Math.sin(z * 7)), H = 4 + 3 * n;
    const G = ["#2f6b34", "#3f8a3c", "#57a345"];
    if (!br) {
      box(6, H + 6, 2.3, G[z / 2 & 1], x + w + 3.2, y + H / 2 - 3, z + 1);
      box(0.6, 0.15, 2.1, "#5fae3e", x + w - 0.3, y + 0.05, z + 1);
      box(0.4, 0.15, 2.1, "#5fae3e", x - w + 0.2, y + 0.05, z + 1);
      cone(1 + n * 0.6, 3 + n * 2, G[(z / 2) % 3 & 3] || G[0], x + w + 2 + n * 3, y + H + 1.5, z);
      ball(0.5 + n * 0.3, G[2], x + w + 0.6, y + 0.4, z + 1);
      if (z % 6 == 0) {
        ball(0.18, z % 12 ? "#ffd93d" : "#ff6fa5", x + w - 0.2, y + 0.3, z);
        cone(1.4, 4, G[1], x - w - 4 - n * 5, y - 7, z);
      }
    } else if (z % 6 == 0) {
      box(0.2, 1, 0.2, "#5a3a1a", x + w, y + 0.5, z);
      box(0.2, 1, 0.2, "#5a3a1a", x - w, y + 0.5, z);
    }
  }

  // --- dağlar, bulutlar, zemin, nehir ---
  for (let z = 0; z < END + 100; z += 28) {
    const n = Math.abs(Math.sin(z));
    cone(18, 30 + n * 14, "#5e8f74", -55 - n * 15, -14, z);
    cone(6, 11, "#ffffff", -55 - n * 15, n * 7 - 4, z);
    cone(16, 34, "#477a4d", 48 + n * 10, -6, z + 14);
  }
  for (let z = 10; z < END + 80; z += 23) ball(2.5, "#ffffff", -30 + 20 * Math.sin(z), 22, z);
  box(400, 1, 600, "#4f9a4a", 0, -22, 150);
  box(9, 0.3, 600, "#3aa6d8", -24, -21, 150);

  // --- taşlar ---
  const rocks = [];
  for (let z = 20; z < END - 10; z += cfg.rockStep) {
    if (bridge(z)) continue;
    const r = {
      x: cx(z) + Math.sin(z * 13) * 2.8,
      z,
      r: 0.7 + 0.5 * Math.abs(Math.sin(z * 5)),
      hit: 0,
    };
    rocks.push(r);
    const o = new V.Mesh(new V.DodecahedronGeometry(r.r), mat("#55504a"));
    o.position.set(r.x, hy(z), z);
    o.scale.y = 0.6;
    scene.add(o);
  }

  // --- hedef bayrağı ---
  box(0.2, 5, 0.2, "#eee", cx(END) + 3.5, hy(END) + 2.5, END);
  box(7, 1, 0.1, "#d7263d", cx(END), hy(END) + 4.5, END);

  return {
    cx, hy, half, bridge, END, rocks,
    resetRocks() { rocks.forEach(r => (r.hit = 0)); },
  };
}