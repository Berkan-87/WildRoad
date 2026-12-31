const THREE = window.THREE;
import { CONFIG, LEVELS, UPGRADES } from "./config.js";
import { SaveManager } from "./save.js";
import { buildWorld } from "./world.js";
import { createVehicle } from "./vehicle.js";
import { createControls } from "./controls.js";
import { createUI } from "./ui.js";
import { createAudio } from "./audio.js";
import { createHazards } from "./hazards.js";

export function startGame() {
  const V = THREE;
  const scene = new V.Scene();
  const cam = new V.PerspectiveCamera(65, 1, 0.1, 200);
  const rn = new V.WebGLRenderer({ antialias: true });
  rn.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // telefonda net görüntü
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
  const audio = createAudio();
  ui.tiltBtn && controls.attachTiltButton(ui.tiltBtn);

  const vehicle = createVehicle(scene);

  let world = null;
  let hazards = null;
  let levelIndex = 0;
  let state = "menu"; // menu | playing | falling | paused | complete | failed
  let last = 0;
  let overTimer = 0;
  let failReason = "";
  let fall = false;
  let prevHp = 100;
  const camGoal = new V.Vector3();

  // eski level'i sahneden kaldır ve belleği boşalt
  function clearWorld() {
    const old = scene.children.filter(o => o !== vehicle.car && !o.isLight);
    old.forEach(o => {
      o.traverse(m => {
        if (m.geometry) m.geometry.dispose();
        if (m.material) m.material.dispose();
      });
      scene.remove(o);
    });
  }

  function cameraTarget() {
    const s = vehicle.state;
    return camGoal.set(s.x - Math.sin(s.yaw) * 8, s.y + 5, s.z - Math.cos(s.yaw) * 8);
  }

  function loadLevel(idx) {
    levelIndex = idx;
    const cfg = LEVELS[idx];
    clearWorld();
    world = buildWorld(scene, cfg);
    world.resetRocks();
    hazards = createHazards(scene, world, cfg);

    const T = world.theme;
    scene.background = new V.Color(T.sky);
    scene.fog = new V.Fog(T.fog, T.fogNear, T.fogFar);
    sun.color.set(T.sun);
    sun.intensity = T.sunInt;
    scene.traverse(o => {
      if (o.isHemisphereLight) {
        o.color.set(T.hemiSky);
        o.groundColor.set(T.hemiGround);
        o.intensity = T.hemiInt;
      }
    });

    vehicle.reset(world.cx, world.hy);
    vehicle.applyUpgrades(SaveManager.load().upgrades);
    cam.position.copy(cameraTarget()); // level başında kamera hemen araca geçsin
    fall = false;
    overTimer = 0;
    prevHp = 100;
    state = "playing";
    ui.hideOverlay();
    ui.setHud(`${cfg.name} — Başla!`);
    SaveManager.addAttempt(cfg.id);
    audio.resume();
  }

  function showMenu() {
    state = "menu";
    const save = SaveManager.load();
    const nextIdx = Math.min(save.unlockedLevel, LEVELS.length - 1);
    const next = LEVELS[nextIdx];
    ui.showOverlay(
      `<h2>Wild Road</h2>
       <p>Zorlu arazide hayatta kal</p>
       <p>Para: <b>${save.money}</b></p>
       <p>Sonraki level: <b>${next.name}</b> (${next.id}/${LEVELS.length})</p>`,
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
    audio.success();
    audio.silence();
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
    audio.fail();
    audio.silence();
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

  // duraklat
  function pause() {
    if (state !== "playing") return;
    state = "paused";
    audio.silence();
    ui.showOverlay(
      `<h2>Duraklatıldı</h2><p>${LEVELS[levelIndex].name}</p>`,
      [
        { label: "Devam Et", primary: true, onClick: () => { ui.hideOverlay(); state = "playing"; audio.resume(); } },
        { label: "Menü", onClick: showMenu },
      ]
    );
  }
  ui.pauseBtn.onclick = pause;
  // başka uygulamaya geçilince oyun ve ses dursun
  document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); audio.silence(); } });

  function step(now) {
    const d = Math.min((now - last) / 1000 || 0, 0.033);
    last = now;

    if (state === "playing") {
      const ev = vehicle.step(d, controls.K, controls.getTilt(), world);
      const s = vehicle.state;
      const warning = hazards.update(d, s);
      if (s.hp <= 0) ev.hpZero = true;

      // ses güncelle
      audio.update(s.u, controls.K.G, controls.K.B);
      // çarpma tespiti
      if (s.hp < prevHp - 0.5) audio.crash((prevHp - s.hp) / 15);
      prevHp = s.hp;

      if (ev.reachedEnd) {
        levelComplete();
      } else if (ev.fell) {
        fall = true; overTimer = 1.8;
        failReason = world.bridge(s.z) ? "Köprüden düştün!" : "Uçuruma düştün!";
        state = "falling";
        audio.silence();
        audio.crash(2);
      } else if (ev.hpZero) {
        levelFailed("Araç hasar aldı. Taşlarda ve hayvanlarda yavaşla.");
      } else if (ev.rolled) {
        levelFailed("Araç devrildi!");
      } else if (s.z > 6) {
        ui.setHud(`Kalan ${Math.ceil(world.END - s.z)} m   Sağlamlık %${Math.ceil(s.hp)}   Hız ${Math.round(Math.abs(s.u) * 3.6)}${warning ? "   " + warning : ""}`);
      }
    } else if (state === "falling") {
      vehicle.fallStep(d);
      overTimer -= d;
      if (overTimer <= 0) levelFailed(failReason);
    } else {
      // duraklatma, menü, sonuç ekranı: sesi kıs
      audio.silence();
    }

    // kamera aracı yumuşak takip eder; düşerken yerinde kalır
    const s = vehicle.state;
    if (!fall) cam.position.lerp(cameraTarget(), 1 - Math.exp(-6 * d));
    cam.lookAt(s.x, s.y + 1, s.z + Math.cos(s.yaw) * 3);

    rn.render(scene, cam);
    requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
  showMenu();
}