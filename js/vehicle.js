const THREE = window.THREE;
import { CONFIG } from "./config.js";

// Araç modeli + fizik. Mevcut mantık taşındı; yükseltme çarpanları hazır (şimdilik 1).
export function createVehicle(scene) {
  const V = THREE;
  const mat = c => new V.MeshLambertMaterial({ color: c, flatShading: true, side: V.DoubleSide });
  const box = (w, h, d, c, x, y, z, p) => {
    const o = new V.Mesh(new V.BoxGeometry(w, h, d), mat(c));
    o.position.set(x, y, z); p.add(o); return o;
  };

  const car = new V.Group();
  car.rotation.order = "YXZ";
  scene.add(car);

  box(1.8, 0.6, 3, "#e8751a", 0, 0.9, 0, car);
  box(1.6, 0.7, 1.4, "#f4a340", 0, 1.5, -0.3, car);
  box(1.4, 0.45, 0.1, "#bfe6ff", 0, 1.55, 0.42, car);

  const wheels = [[1, 1.1], [-1, 1.1], [1, -1.1], [-1, -1.1]].map(([a, b]) => {
    const w = new V.Mesh(new V.CylinderGeometry(0.55, 0.55, 0.45, 12), mat("#151515"));
    w.rotation.z = Math.PI / 2;
    w.position.set(a, 0.55, b);
    car.add(w);
    return { o: w, a, b };
  });

  // fizik durumu
  const state = { x: 0, z: 2, yaw: 0, u: 0, hp: 100, y: 0, pitch: 0, roll: 0, over: 0, fall: 0 };

  // yükseltme çarpanları (Faz 2'de SaveManager'dan doldurulacak)
  const mult = { engine: 1, grip: 1, armor: 1, steering: 1 };

  function applyUpgrades(upgrades) {
    mult.engine   = 1 + upgrades.engine   * 0.08;
    mult.grip     = 1 + upgrades.grip     * 0.10;
    mult.armor    = 1 + upgrades.armor    * 0.15;
    mult.steering = 1 + upgrades.steering * 0.10;
  }

  function reset(cx, hy) {
    state.z = 2; state.x = cx(2); state.yaw = Math.atan(cx(3) - state.x);
    state.u = 0; state.hp = 100; state.y = hy(2);
    state.pitch = state.roll = 0; state.fall = 0; state.over = 0;
  }

  function ground(px, pz, rocks, hy) {
    let h = hy(pz);
    for (const r of rocks) {
      const q = Math.hypot(px - r.x, pz - r.z) / r.r;
      if (q < 1) {
        h += r.r * 0.6 * (1 - q * q);
        if (!r.hit) {
          r.hit = 1;
          if (Math.abs(state.u) > 6) {
            state.hp -= Math.abs(state.u) * 3 / mult.armor;
            state.u *= 0.4;
          }
        }
      }
    }
    return h;
  }

  // bir frame ilerlet. K = {L,R,B,G}. world = {cx,hy,half,bridge,END,rocks}
  // dönüş: { fell:boolean, hpZero:boolean, rolled:boolean, reachedEnd:boolean }
  function step(d, K, tilt, world) {
    const { cx, hy, half, bridge, END, rocks } = world;
    const ev = { fell: false, hpZero: false, rolled: false, reachedEnd: false };
    if (state.over > 0) return ev;

    state.u += (K.G * 9 * mult.engine - K.B * 7 - state.u * 0.7
      - (hy(state.z + 1) - hy(state.z - 1)) * 2.5 * Math.cos(state.yaw)) * d;

    const steer = (tilt === null ? K.L - K.R : -tilt);
    state.yaw += steer * d * Math.max(-1, Math.min(1, state.u / 4)) * 1.3 * mult.steering;

    state.x += Math.sin(state.yaw) * state.u * d;
    state.z = Math.max(0, state.z + Math.cos(state.yaw) * state.u * d);

    const w = half(state.z), off = state.x - cx(state.z);
    const s = Math.sin(state.yaw), c = Math.cos(state.yaw);

    const hs = wheels.map(q => {
      const g = ground(state.x + q.a * c + q.b * s, state.z - q.a * s + q.b * c, rocks, hy);
      q.o.position.y = 0.55 + Math.max(-0.3, Math.min(0.3, g - state.y));
      q.o.rotation.x += state.u * d / 0.55;
      return g;
    });
    const avg = (hs[0] + hs[1] + hs[2] + hs[3]) / 4, k = Math.min(1, 9 * d);
    state.y += (avg - state.y) * k;
    state.pitch += (-Math.atan((hs[0] + hs[1] - hs[2] - hs[3]) / 4.4) - state.pitch) * k;
    state.roll  += ( Math.atan((hs[0] + hs[2] - hs[1] - hs[3]) / 4) - state.roll)  * k;

    if (off > w - 1) {
      if (bridge(state.z)) { state.fall = 1; ev.fell = true; }
      else { state.x = cx(state.z) + w - 1; state.u *= 0.96; }
    }
    if (off < -w + 0.2) { state.fall = 1; ev.fell = true; }

    if (state.hp <= 0) ev.hpZero = true;
    if (Math.abs(state.roll) > 0.55) ev.rolled = true;
    if (state.z >= END) ev.reachedEnd = true;

    car.position.set(state.x, state.y, state.z);
    car.rotation.set(state.pitch, state.yaw, state.roll);
    return ev;
  }

  function fallStep(d) {
    state.y -= 18 * d;
    state.roll += 2 * d;
    car.position.y = state.y;
    car.rotation.z = state.roll;
  }

  return { car, state, wheels, step, fallStep, reset, applyUpgrades, mult };
}