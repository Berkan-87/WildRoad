const THREE = window.THREE;

// Procedural arazi aracı: süspansiyonlu gövde, dönen ön tekerlekler, dişli lastikler.
export function createVehicle(scene) {
  const V = THREE;
  const mat = (c, extra = {}) => new V.MeshLambertMaterial({ color: c, flatShading: true, ...extra });

  const car = new V.Group();
  car.rotation.order = "YXZ";
  scene.add(car);

  // gövde ayrı grup: tekerlekler yerde kalırken gövde yaylanır
  const body = new V.Group();
  car.add(body);

  const paint = mat("#e8751a"), dark = mat("#2a2a2e"), glass = mat("#8fc7e8"), metal = mat("#9a9aa2");

  function box(w, h, d, m, x, y, z, rx = 0, parent = body) {
    const o = new V.Mesh(new V.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.rotation.x = rx;
    parent.add(o);
    return o;
  }

  // --- gövde ---
  box(1.6, 0.3, 3.3, dark, 0, 0.72, 0);              // şasi
  box(1.85, 0.55, 3.1, paint, 0, 1.08, 0);           // alt gövde
  box(1.7, 0.16, 1.0, paint, 0, 1.4, 1.05, 0.07);    // kaput
  box(1.7, 0.72, 1.75, paint, 0, 1.7, -0.45);        // kabin
  box(1.55, 0.14, 1.65, mat("#f4ead5"), 0, 2.13, -0.47); // açık renk tavan

  // --- camlar ---
  box(1.5, 0.5, 0.08, glass, 0, 1.77, 0.45, -0.25);
  box(1.4, 0.42, 0.06, glass, 0, 1.8, -1.34);
  for (const x of [-0.86, 0.86]) {
    box(0.04, 0.4, 0.68, glass, x, 1.8, 0.0);
    box(0.04, 0.4, 0.68, glass, x, 1.8, -0.82);
  }

  // --- arazi detayları ---
  for (const x of [-0.65, 0.65]) box(0.07, 0.07, 1.5, dark, x, 2.32, -0.47);   // port bagaj
  for (const z of [-1.1, -0.47, 0.16]) box(1.37, 0.06, 0.07, dark, 0, 2.32, z);
  box(0.55, 0.22, 0.45, mat("#3f6b45"), -0.25, 2.47, -0.8);                    // çanta
  box(1.95, 0.24, 0.24, dark, 0, 0.86, 1.68);        // ön tampon
  box(1.95, 0.24, 0.24, dark, 0, 0.86, -1.68);       // arka tampon
  box(0.9, 0.28, 0.05, dark, 0, 1.15, 1.57);         // ızgara
  box(0.12, 0.95, 0.12, dark, 0.9, 1.75, 0.55);      // şnorkel
  for (const x of [-1.02, 1.02]) {
    for (const z of [-1.15, 1.15]) box(0.32, 0.14, 1.3, dark, x, 1.3, z);      // çamurluk
  }

  // arkada yedek lastik
  const spare = new V.Mesh(new V.CylinderGeometry(0.46, 0.46, 0.28, 14), mat("#151515"));
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.45, -1.75);
  body.add(spare);
  box(0.3, 0.3, 0.06, metal, 0, 1.45, -1.91);

  // --- farlar ve stoplar ---
  const head = mat("#fff8d0", { emissive: "#ffe88a", emissiveIntensity: 0.6 });
  const tail = mat("#cc2222", { emissive: "#881111", emissiveIntensity: 0.5 });
  for (const x of [-0.68, 0.68]) {
    box(0.3, 0.24, 0.08, head, x, 1.15, 1.58);
    box(0.22, 0.3, 0.08, tail, x, 1.18, -1.58);
  }

  // --- tekerlekler ---
  const wheels = [[1, 1.15], [-1, 1.15], [1, -1.15], [-1, -1.15]].map(([a, b]) => {
    const grp = new V.Group();
    grp.rotation.order = "YXZ"; // önce direksiyon, sonra dönme
    grp.position.set(a * 1.02, 0.6, b);

    const tire = new V.Mesh(new V.CylinderGeometry(0.56, 0.56, 0.44, 18), mat("#161616"));
    tire.rotation.z = Math.PI / 2;
    grp.add(tire);

    // lastik dişleri
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2;
      box(0.48, 0.1, 0.16, dark, 0, Math.cos(t) * 0.56, Math.sin(t) * 0.56, t, grp);
    }

    const rim = new V.Mesh(new V.CylinderGeometry(0.3, 0.3, 0.46, 10), metal);
    rim.rotation.z = Math.PI / 2;
    grp.add(rim);
    for (let i = 0; i < 3; i++) box(0.49, 0.54, 0.08, mat("#55555c"), 0, 0, 0, (i * Math.PI) / 3, grp);

    car.add(grp);
    return { o: grp, a, b };
  });

  // --- fizik durumu ---
  const state = { x: 0, z: 2, yaw: 0, u: 0, hp: 100, y: 0, pitch: 0, roll: 0, over: 0, fall: 0,
                  steer: 0, squat: 0, lean: 0 };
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
    state.steer = state.squat = state.lean = 0;
    body.rotation.set(0, 0, 0);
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

  function step(d, K, tilt, world) {
    const { cx, hy, half, bridge, END, rocks, theme } = world;
    const grip = (theme?.grip ?? 1) * mult.grip;
    const ev = { fell: false, hpZero: false, rolled: false, reachedEnd: false };
    if (state.over > 0) return ev;

    // gaz / fren / geri: fren güçlü, geri vites yavaş
    const oldU = state.u;
    const brake = K.B ? (state.u > 0.5 ? 14 * grip : 5) : 0;
    const slope = (hy(state.z + 1) - hy(state.z - 1)) * 2.5 * Math.cos(state.yaw);
    state.u += (K.G * 9 * mult.engine * grip - brake - state.u * 0.7 - slope) * d;
    state.u = Math.max(-4, state.u);

    // direksiyon yumuşak döner
    const target = tilt === null ? K.L - K.R : -tilt;
    state.steer += (target - state.steer) * Math.min(1, 7 * d);
    state.yaw += state.steer * d * Math.max(-1, Math.min(1, state.u / 4)) * 1.3 * mult.steering;

    state.x += Math.sin(state.yaw) * state.u * d;
    state.z = Math.max(0, state.z + Math.cos(state.yaw) * state.u * d);

    const w = half(state.z), off = state.x - cx(state.z);
    const s = Math.sin(state.yaw), c = Math.cos(state.yaw);

    const hs = wheels.map(q => {
      const g = ground(state.x + q.a * c + q.b * s, state.z - q.a * s + q.b * c, rocks, hy);
      q.o.position.y = 0.6 + Math.max(-0.3, Math.min(0.3, g - state.y));
      q.o.rotation.x += state.u * d / 0.6;
      if (q.b > 0) q.o.rotation.y = state.steer * 0.45;
      return g;
    });
    const avg = (hs[0] + hs[1] + hs[2] + hs[3]) / 4, k = Math.min(1, 9 * d);
    state.y += (avg - state.y) * k;
    state.pitch += (-Math.atan((hs[0] + hs[1] - hs[2] - hs[3]) / 4.6) - state.pitch) * k;
    state.roll  += ( Math.atan((hs[0] + hs[2] - hs[1] - hs[3]) / 4) - state.roll)  * k;

    // gövde yaylanması: gazda arkaya çöker, frende öne dalar, virajda yatar
    const acc = d ? (state.u - oldU) / d : 0;
    const sm = Math.min(1, 5 * d);
    state.squat += (Math.max(-0.09, Math.min(0.09, -acc * 0.008)) - state.squat) * sm;
    state.lean  += (state.steer * state.u * 0.008 - state.lean) * sm;
    body.rotation.x = state.squat;
    body.rotation.z = state.lean;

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