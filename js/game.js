const THREE = window.THREE;
import { CONFIG, LEVELS, UPGRADES } from "./config.js";
import { SaveManager } from "./save.js";
import { buildWorld } from "./world.js";
import { createVehicle } from "./vehicle.js";
import { createControls } from "./controls.js";
import { createUI } from "./ui.js";

export function startGame() {
  const V = THREE;
  const scene = new V.Scene();
  const cam = new V.PerspectiveCamera(65, 1, 0.1, 200);
  const rn = new V.WebGLRenderer({ antialias: true });
  document.body.prepend(rn.domElement);

  scene.background = new V.Color("#a9dcf5");
  scene.fog = new V.Fog("#a9dcf5", 35, 160);

  scene.add(new V.HemisphereLight("#fff", "#4a3a2a", 0.8));
  const sun = new V.DirectionalLight("#ffe2b0", 0.8);
  sun.position.set(-5, 10, -3);
  scene.add(sun);

  function size() {
    rn.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  }
  onresize = size;
  size();

  const ui = createUI();
  const controls = createControls();
  ui.tiltBtn && controls.attachTiltButton(ui.tiltBtn);

  const vehicle = createVehicle(scene);

  let world = null;
  let levelIndex = 0;
  let state = "menu"; // menu | playing | complete | failed
  let last = 0;
  let overTimer = 0;
  let failReason = "";
  let fall = false;

  function clearWorld() {
    // sahneyi temizle: araç hariç her şeyi kaldır
    const keep = new Set();
    scene.traverse(o => {
      if (o === vehicle.car || o.isLight) keep.add(o);
    });
    // vehicle.car alt ağacı da kalsın
    vehicle.car.traverse(o => keep.add(o));
    const toRemove = [];
    scene.children.forEach(o => { if (!keep.has(o)) toRemove.push(o); });
    toRemove.forEach(o => scene.remove(o));
  }

  function loadLevel(idx) {
    levelIndex = idx;
    const cfg = LEVELS[idx];
    clearWorld();
    world = buildWorld(scene, cfg);
    world.resetRocks();
    vehicle.reset(world.cx, world.hy);
    vehicle.applyUpgrades(SaveManager.load().upgrades);
    fall = false;
    overTimer = 0;
    state = "playing";
    ui.hideOverlay();
    ui.setHud(`${cfg.name} — Başla!`);
    SaveManager.addAttempt(cfg.id);
  }

  function showMenu() {
    state = "menu";
    const save = SaveManager.load();
    const nextIdx = Math.min(save.unlockedLevel, LEVELS.length - 1);
    const next = LEVELS[nextIdx];
    ui.showOverlay(
      `<h2>Cliff Trail 3D</h2>
       <p>Para: <b>${save.money}</b></p>
       <p>Sonraki level: <b>${next.name}</b> (${next.id}/10)</p>`,
      [
        { label: "Oyna", primary: true, onClick: () => loadLevel(nextIdx) },
        { label: "Baştan Başla", onClick: () => { SaveManager.reset(); showMenu(); } },
      ]
    );
  }

  function levelComplete() {
    state = "complete";
    const cfg = LEVELS[levelIndex];
    SaveManager.addMoney(cfg.reward);
    SaveManager.markCompleted(cfg.id);
    const isLast = levelIndex >= LEVELS.length - 1;
    ui.showOverlay(
      `<h2>Level Tamamlandı!</h2>
       <p>${cfg.name} — ödül: <b>+${cfg.reward}</b></p>
       <p>Toplam para: <b>${SaveManager.getMoney()}</b></p>`,
      isLast
        ? [{ label: "Menü", primary: true, onClick: showMenu }]
        : [
            { label: "Sonraki Level", primary: true, onClick: () => loadLevel(levelIndex + 1) },
            { label: "Menü", onClick: showMenu },
          ]
    );
  }

  function levelFailed(reason) {
    state = "failed";
    const cfg = LEVELS[levelIndex];
    const scrap = Math.floor(cfg.reward * CONFIG.failRewardRatio);
    SaveManager.addMoney(scrap);
    ui.showOverlay(
      `<h2>Başarısız</h2>
       <p>${reason}</p>
       <p>Hurda: <b>+${scrap}</b> · Toplam: <b>${SaveManager.getMoney()}</b></p>`,
      [
        { label: "Tekrar Dene", primary: true, onClick: () => loadLevel(levelIndex) },
        { label: "Menü", onClick: showMenu },
      ]
    );
  }

  function step(now) {
    const d = Math.min((now - last) / 1000 || 0, 0.033);
    last = now;

    if (state === "playing") {
      const ev = vehicle.step(d, controls.K, controls.getTilt(), world);
      const cfg = LEVELS[levelIndex];
      const s = vehicle.state;

      if (ev.reachedEnd) {
        levelComplete();
      } else if (ev.fell) {
        fall = true; overTimer = 1.8;
        failReason = world.bridge(s.z) ? "Köprüden düştün!" : "Uçuruma düştün!";
        state = "falling";
      } else if (ev.hpZero) {
        levelFailed("Araç hasar aldı. Taşlarda daha yavaş git.");
      } else if (ev.rolled) {
        levelFailed("Araç devrildi!");
      } else if (s.z > 6) {
        ui.setHud(`Kalan ${Math.ceil(world.END - s.z)} m   Sağlamlık %${Math.ceil(s.hp)}   Hız ${Math.round(Math.abs(s.u) * 3.6)}`);
      }
    } else if (state === "falling") {
      vehicle.fallStep(d);
      overTimer -= d;
      if (overTimer <= 0) levelFailed(failReason);
    }

    // kamera
    const s = vehicle.state;
    const f = fall ? s.z : s.z - 8;
    cam.position.set(
      fall ? cam.position.x : s.x - Math.sin(s.yaw) * 8,
      fall ? cam.position.y : s.y + 5,
      fall ? cam.position.z : s.z - Math.cos(s.yaw) * 8
    );
    cam.lookAt(s.x, s.y + 1, s.z + Math.cos(s.yaw) * 3);

    rn.render(scene, cam);
    requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
  showMenu();
}