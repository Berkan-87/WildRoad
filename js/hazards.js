// Yol kenarında kendi halinde takılan hayvanlar ve avcı + çamur bölgeleri.
const THREE = window.THREE;
const rnd = v => Math.abs(Math.sin(v * 12.9898) * 43758.5453) % 1;

export function createHazards(scene, world, cfg) {
  const V = THREE;
  const { cx, hy, half, bridge, END } = world;
  const hard = Math.min(1, Math.max(0, ((cfg.id || 1) - 1) / 9));
  const group = new V.Group();
  scene.add(group);

  const skin = new V.MeshLambertMaterial({ vertexColors: true, side: V.DoubleSide });
  const flat = c => new V.MeshLambertMaterial({ color: c });

  // Halkalardan tek parça pürüzsüz yüzey: halka = [z, y, genişlik, yükseklik]
  function loft(rings, color, belly = color, seg = 20) {
    const pos = [], col = [], idx = [];
    const top = new V.Color(color), bottom = new V.Color(belly), c = new V.Color();
    // uçları kapat
    const first = rings[0], last = rings[rings.length - 1];
    const all = [[first[0], first[1], 0.001, 0.001], ...rings, [last[0], last[1], 0.001, 0.001]];
    all.forEach(([z, y, w, h], i) => {
      const a = rings[Math.max(0, i - 2)], b = rings[Math.min(rings.length - 1, i)];
      let dz = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dz, dy) || 1;
      dz /= len; dy /= len;
      // kesitin "üst" yönü her zaman yukarı/öne baksın
      let uz = -dy, uy = dz;
      if (uy < 0 || (Math.abs(uy) < 0.01 && uz < 0)) { uz = -uz; uy = -uy; }
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * Math.PI * 2, s = Math.sin(t);
        pos.push(Math.cos(t) * w, y + uy * s * h, z + uz * s * h);
        const fur = 0.92 + 0.16 * rnd(i * 31 + (j % seg) * 7); // tüy dokusu
        c.copy(top).lerp(bottom, Math.min(1, Math.max(0, (-s - 0.25) * 2))).multiplyScalar(fur);
        col.push(c.r, c.g, c.b);
      }
    });
    for (let i = 0; i < all.length - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = i * (seg + 1) + j, b = a + 1, d = a + seg + 1, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
    }
    const g = new V.BufferGeometry();
    g.setAttribute("position", new V.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new V.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new V.Mesh(g, skin);
  }

  function pivot(parent, x, y, z) {
    const p = new V.Group();
    p.position.set(x, y, z);
    parent.add(p);
    return p;
  }
  function dot(parent, r, color, x, y, z) {
    const o = new V.Mesh(new V.SphereGeometry(r, 8, 6), flat(color));
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  // kalçadan sallanan, dizli bacak
  function leg(parent, x, y, z, len, r, color, hoof, flare = 1.9) {
    const hip = pivot(parent, x, y, z);
    hip.add(loft([[0, 0.08, r * Math.min(1.3, flare), r * flare], [0, -len * 0.2, r, r * Math.min(1.3, flare)], [0, -len * 0.5, r * 0.55, r * 0.65]], color));
    const knee = pivot(hip, 0, -len * 0.5, 0);
    knee.add(loft([[0, 0.02, r * 0.55, r * 0.65], [0.015, -len * 0.25, r * 0.38, r * 0.42], [0, -len * 0.47, r * 0.42, r * 0.48]], color));
    knee.add(loft([[0.01, -len * 0.45, r * 0.5, r * 0.55], [0.03, -len * 0.5, r * 0.65, r * 0.75]], hoof));
    return { hip, knee };
  }

  // modeller +z yönüne bakar
  function deer() {
    const root = new V.Group();
    const fur = "#8f5f38", belly = "#cbb08a", dark = "#5c3c22", horn = "#cdbb94";
    root.add(loft([
      [-0.68, 1.12, 0.1, 0.13], [-0.55, 1.13, 0.24, 0.29], [-0.3, 1.11, 0.27, 0.31], [0, 1.07, 0.25, 0.29],
      [0.3, 1.09, 0.27, 0.34], [0.52, 1.13, 0.2, 0.27], [0.66, 1.2, 0.1, 0.14]], fur, belly));
    const neck = pivot(root, 0, 1.22, 0.48);
    neck.add(loft([[0, 0, 0.16, 0.22], [0.16, 0.22, 0.11, 0.15], [0.27, 0.45, 0.085, 0.11], [0.32, 0.56, 0.08, 0.1]], fur, belly));
    const head = pivot(neck, 0, 0.56, 0.32);
    head.add(loft([[-0.09, 0.03, 0.09, 0.1], [0.03, 0.04, 0.125, 0.125], [0.17, -0.01, 0.085, 0.09], [0.31, -0.06, 0.055, 0.06], [0.38, -0.075, 0.04, 0.045]], fur, belly));
    dot(head, 0.042, "#1c120c", 0, -0.07, 0.39);
    const ears = [-1, 1].map(s => {
      dot(head, 0.022, "#0c0806", s * 0.108, 0.055, 0.1);
      const ear = pivot(head, s * 0.09, 0.1, -0.03);
      ear.add(loft([[0, 0, 0.03, 0.02], [-0.02, 0.09, 0.055, 0.02], [-0.05, 0.2, 0.01, 0.008]], fur));
      ear.rotation.z = -s * 0.7;
      // boynuz: kıvrık ana dal + iki çatal
      const antler = pivot(head, s * 0.06, 0.11, 0.02);
      antler.rotation.z = -s * 0.38;
      antler.add(loft([[0, 0, 0.025, 0.025], [-0.09, 0.18, 0.02, 0.02], [-0.07, 0.36, 0.016, 0.016], [0.06, 0.5, 0.006, 0.006]], horn));
      antler.add(loft([[-0.05, 0.11, 0.016, 0.016], [0.1, 0.22, 0.005, 0.005]], horn));
      antler.add(loft([[-0.09, 0.27, 0.014, 0.014], [0.05, 0.37, 0.005, 0.005]], horn));
      return ear;
    });
    const tail = pivot(root, 0, 1.2, -0.66);
    tail.add(loft([[0, 0, 0.06, 0.05], [-0.08, -0.06, 0.07, 0.04], [-0.12, -0.16, 0.015, 0.015]], fur, "#f3ead8"));
    const legs = [[-1, 0.4], [1, 0.4], [-1, -0.45], [1, -0.45]].map(([s, z]) => leg(root, s * 0.17, 0.98, z, 0.98, 0.075, fur, dark));
    return { root, neck, head, ears, tail, legs, graze: 1.75 };
  }

  function boar() {
    const root = new V.Group();
    const fur = "#4b3a2e", belly = "#6a5442", dark = "#241a13";
    root.add(loft([
      [-0.7, 0.66, 0.12, 0.15], [-0.52, 0.68, 0.28, 0.32], [-0.15, 0.68, 0.33, 0.36],
      [0.22, 0.74, 0.36, 0.44], [0.48, 0.71, 0.29, 0.36], [0.62, 0.66, 0.18, 0.22]], fur, belly));
    // sırt yelesi
    root.add(loft([[-0.4, 0.98, 0.02, 0.04], [0, 1.04, 0.04, 0.08], [0.28, 1.16, 0.04, 0.1], [0.52, 1.02, 0.02, 0.05]], dark));
    const neck = pivot(root, 0, 0.7, 0.55);
    const head = pivot(neck, 0, 0, 0);
    head.add(loft([[-0.05, 0.02, 0.22, 0.26], [0.18, -0.01, 0.2, 0.22], [0.38, -0.1, 0.11, 0.12], [0.52, -0.14, 0.085, 0.09], [0.56, -0.145, 0.095, 0.1]], fur, belly));
    dot(head, 0.07, "#8a6a60", 0, -0.145, 0.53).scale.set(1.2, 1.2, 0.6);
    const ears = [-1, 1].map(s => {
      dot(head, 0.022, "#0c0806", s * 0.175, 0.07, 0.22);
      const ear = pivot(head, s * 0.14, 0.18, 0.04);
      ear.add(loft([[0, 0, 0.05, 0.03], [0, 0.1, 0.06, 0.02], [0.01, 0.19, 0.008, 0.008]], dark));
      ear.rotation.z = -s * 0.45;
      const tusk = pivot(head, s * 0.1, -0.16, 0.43);
      tusk.rotation.z = -s * 0.5;
      tusk.add(loft([[0, 0, 0.02, 0.02], [0.04, 0.06, 0.015, 0.015], [0.02, 0.12, 0.003, 0.003]], "#e9e0c8"));
      return ear;
    });
    const tail = pivot(root, 0, 0.78, -0.68);
    tail.add(loft([[0, 0, 0.03, 0.03], [-0.08, -0.1, 0.018, 0.018], [-0.08, -0.26, 0.03, 0.03]], dark));
    const legs = [[-1, 0.35], [1, 0.35], [-1, -0.42], [1, -0.42]].map(([s, z]) => leg(root, s * 0.2, 0.55, z, 0.55, 0.085, dark, "#110c08"));
    return { root, neck, head, ears, tail, legs, graze: 0.5 };
  }

  function hunter() {
    const root = new V.Group();
    const vest = "#c9651c", cloth = "#4a5234", pants = "#3a3c2c", skinC = "#c99672", boot = "#24180f";
    // dikey gövde: z sabit, y yükselir
    root.add(loft([[0, 0.86, 0.17, 0.12], [0, 1.0, 0.18, 0.13], [0, 1.15, 0.17, 0.12], [0, 1.38, 0.25, 0.15], [0, 1.5, 0.22, 0.12], [0, 1.57, 0.08, 0.07]], vest));
    const neck = pivot(root, 0, 1.55, 0);
    neck.add(loft([[0, 0, 0.065, 0.065], [0, 0.1, 0.06, 0.06]], skinC));
    const head = pivot(neck, 0, 0.2, 0);
    head.add(loft([[0.01, -0.11, 0.06, 0.07], [0, -0.04, 0.11, 0.12], [0, 0.05, 0.12, 0.13], [0, 0.13, 0.09, 0.1]], skinC));
    head.add(loft([[0, 0.07, 0.19, 0.2], [0, 0.095, 0.13, 0.14], [0, 0.18, 0.11, 0.12], [0, 0.21, 0.05, 0.05]], cloth));
    dot(head, 0.022, skinC, 0, 0, 0.125);
    for (const s of [-1, 1]) {
      dot(head, 0.014, "#140c08", s * 0.045, 0.028, 0.115);
      const arm = pivot(root, s * 0.27, 1.45, 0);
      arm.add(loft([[0, 0.04, 0.08, 0.08], [0.02, -0.28, 0.055, 0.055], [0.18, -0.48, 0.042, 0.042]], cloth));
      dot(arm, 0.048, skinC, 0, -0.5, 0.21);
    }
    const legs = [-1, 1].map(s => {
      const l = leg(root, s * 0.11, 0.9, 0, 0.9, 0.09, pants, boot, 1);
      l.knee.add(loft([[-0.04, -0.45, 0.07, 0.05], [0.16, -0.46, 0.06, 0.035]], boot));
      return l;
    });
    const rifle = pivot(root, 0, 1.18, 0.24);
    rifle.rotation.x = -0.25;
    rifle.rotation.y = 1.25;
    rifle.add(loft([[-0.45, -0.03, 0.025, 0.065], [-0.2, 0, 0.025, 0.04], [0.15, 0, 0.022, 0.03]], "#4a2f1a"));
    rifle.add(loft([[0.1, 0.035, 0.014, 0.014], [0.65, 0.035, 0.012, 0.012]], "#1b1b1d"));
    return { root, neck, head, ears: [], tail: null, legs, graze: 0 };
  }

  // --- yumuşak yer gölgesi ---
  const shadowGeo = new V.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  const shadowMat = new V.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.22, depthWrite: false });

  // --- hazır model: models/ içinde dosya varsa kodla çizilen figürün yerine geçer ---
  // turn: model ters ya da yan yürürse Math.PI veya Math.PI / 2 yaz
  const MODELS = {
    deer:   { url: "models/geyik.glb", height: 2.0, turn: 0 },
    boar:   { url: "models/domuz.glb", height: 1.1, turn: 0 },
    hunter: { url: "models/avci.glb",  height: 1.8, turn: 0 },
  };
  const loader = V.GLTFLoader ? new V.GLTFLoader() : null;

  function loadModel(info, animal, shadow) {
    loader.load(info.url, gltf => {
      if (!group.parent) return;
      const model = gltf.scene;
      model.rotation.y = info.turn;
      model.updateMatrixWorld(true);
      const box = new V.Box3().setFromObject(model);
      const scale = info.height / (box.max.y - box.min.y || 1);
      model.scale.multiplyScalar(scale);
      model.position.y = -box.min.y * scale;
      model.traverse(o => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        if (o.material.map) o.material.map.encoding = V.LinearEncoding;
        if ("metalness" in o.material) o.material.metalness = 0;
      });
      animal.root.children.slice().forEach(c => { if (c !== shadow) animal.root.remove(c); });
      animal.root.add(model);
      const mixer = new V.AnimationMixer(model);
      const action = re => {
        const clip = gltf.animations.find(c => re.test(c.name)) || gltf.animations[0];
        return clip && mixer.clipAction(clip);
      };
      animal.clips = { walk: action(/walk/i), graze: action(/eat|graz/i), idle: action(/idle|stand/i) };
      animal.mixer = mixer;
      animal.playing = null;
    }, undefined, () => {}); // dosya yoksa kodla çizilen figür kalır
  }

  // --- yerleştirme: yamaç tarafında, yolun dışında ---
  const makers = [deer, boar, hunter];
  const animals = [];
  const count = 3 + Math.round(hard * 3);
  for (let i = 0; i < count; i++) {
    const z = 25 + ((i + rnd((cfg.id || 1) + i) * 0.6) * (END - 45)) / count;
    if (z > END - 8 || bridge(z) || bridge(z - 5) || bridge(z + 5)) continue;
    const maker = makers[(i + (cfg.id || 1) - 1) % makers.length];
    const m = maker();
    const shadow = new V.Mesh(shadowGeo, shadowMat);
    shadow.scale.set(0.45, 1, m.graze ? 0.85 : 0.4);
    shadow.position.y = 0.04;
    m.root.add(shadow);
    group.add(m.root);
    animals.push({
      ...m, z, home: z, dir: rnd(i + 2) > 0.5 ? 1 : -1, side: 1 + rnd(i + 4) * 0.25,
      yaw: (rnd(i + 5) - 0.5) * 3, mode: "idle", timer: rnd(i + 6) * 3, stride: 0, walk: 0, seed: rnd(i + 9) * 10,
    });
    if (loader) loadModel(MODELS[maker.name], animals[animals.length - 1], shadow);
  }

  // --- çamur ---
  const ranges = cfg.mud ?? [0.32, 0.72].slice(0, hard > 0.3 ? 2 : 1).map(f => [f * END, f * END + 10 + hard * 14]);
  const muds = ranges.filter(([a, b]) => !bridge(a) && !bridge(b) && !bridge((a + b) / 2));
  const mudMat = new V.MeshPhongMaterial({ color: "#3a2616", shininess: 70, specular: "#8a7a66", side: V.DoubleSide });
  for (const [a, b] of muds) {
    const pos = [], idx = [];
    let row = 0;
    for (let z = a; z <= b; z += 1, row++) {
      const fade = Math.min(1, (z - a + 1) / 3, (b - z + 1) / 3);
      const w = half(z) * 0.92 * fade;
      pos.push(cx(z) - w, hy(z) + 0.05, z, cx(z) + w, hy(z) + 0.05, z);
      if (row) {
        const n = row * 2;
        idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
      }
    }
    const g = new V.BufferGeometry();
    g.setAttribute("position", new V.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    group.add(new V.Mesh(g, mudMat));
  }

  // yumuşak geçiş
  const ease = (obj, key, to, k) => { obj[key] += (to - obj[key]) * k; };
  function block(parent, geo, color, x, y, z) {
    const o = new V.Mesh(geo, flat(color));
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  const box = (parent, w, h, d, color, x, y, z) => block(parent, new V.BoxGeometry(w, h, d), color, x, y, z);
  const clear = z => z > 20 && z < END - 15 && [-10, -5, 0, 5, 10].every(o => !bridge(z + o));
  // istenen noktaya en yakın köprüsüz ve virajsız yer
  function findSpot(want) {
    let best = null, score = Infinity;
    for (let z = 20; z < END - 15; z++) {
      if (!clear(z)) continue;
      const bend = Math.max(...[-5, 5].map(o => Math.abs(cx(z + o) - cx(z))));
      const sc = bend * 25 + Math.abs(z - want);
      if (sc < score) { score = sc; best = z; }
    }
    return best;
  }

  // --- ev: uçurum tarafında taş bir teras üzerinde, yola bakar ---
  const smoke = [];
  const houseZ = findSpot(END * 0.45);
  if (houseZ !== null) {
    const house = new V.Group();
    const w = half(houseZ), y = hy(houseZ);
    house.position.set(cx(houseZ) - w - 4.6, y, houseZ);
    group.add(house);
    box(house, 8, y + 22, 9, "#7d705f", 0, -(y + 22) / 2 - 0.2, 0);   // teras gövdesi
    box(house, 8, 0.2, 9, "#6f9a45", 0, -0.15, 0);                    // çim
    box(house, 3.6, 2.4, 4.6, "#e9dcc0", -0.8, 1.2, 0);               // duvarlar
    box(house, 3.7, 0.4, 4.7, "#8d8478", -0.8, 0.2, 0);               // taş temel
    const tri = new V.Shape();
    tri.moveTo(-2.3, 0); tri.lineTo(2.3, 0); tri.lineTo(0, 1.6); tri.lineTo(-2.3, 0);
    block(house, new V.ExtrudeGeometry(tri, { depth: 5.2, bevelEnabled: false }), "#9c4630", -0.8, 2.4, -2.6);
    box(house, 0.5, 1.3, 0.5, "#8a5a48", -1.8, 3.6, -1.2);            // baca
    box(house, 0.08, 1.6, 0.9, "#5a3a22", 1.04, 0.9, 0);              // kapı
    for (const z of [-1.5, 1.5]) {
      box(house, 0.06, 0.95, 0.95, "#6b4a30", 1.02, 1.45, z);
      box(house, 0.1, 0.75, 0.75, "#9fd0e8", 1.03, 1.45, z);
      box(house, 0.12, 0.75, 0.06, "#6b4a30", 1.04, 1.45, z);
    }
    for (let z = -4; z <= 4; z += 1) if (Math.abs(z) > 0.5) box(house, 0.1, 0.8, 0.12, "#b08a5c", 3.5, 0.4, z);
    for (const z of [-2.4, 2.4]) box(house, 0.07, 0.1, 3.3, "#b08a5c", 3.5, 0.6, z);
    for (let i = 0; i < 4; i++) {
      const puff = new V.Mesh(new V.SphereGeometry(0.25, 10, 8),
        new V.MeshBasicMaterial({ color: "#eee", transparent: true, depthWrite: false }));
      house.add(puff);
      smoke.push(puff);
    }
  }

  // --- yılan: yolda yavaşça bir kenardan diğerine sürünür ---
  let snake = null;
  const snakeZ = findSpot(END * 0.22);
  if (snakeZ !== null) {
    const parts = [];
    for (let i = 0; i < 24; i++) {
      const r = i === 0 ? 0.13 : 0.11 * (1 - i / 30);
      const o = block(group, new V.SphereGeometry(r, 10, 8), i % 4 < 2 ? "#5c6b2a" : "#c2a94a", 0, 0, 0);
      o.scale.set(1.3, 0.7, i === 0 ? 1.5 : 1.2);
      parts.push(o);
    }
    snake = { z: snakeZ, off: half(snakeZ) - 1, dir: -1, parts };
  }

  // --- traktör: yolun sağından yavaş gider, soldan sollanır ---
  let tractor = null;
  // duracağı yer: köprüden en az 30 m önce, dar olmayan bir nokta
  function tractorStop(z) {
    const nextBridge = Math.min(Infinity, ...(cfg.bridges ?? []).filter(([, b]) => b > z).map(([a]) => a));
    let stop = Math.floor(Math.min(z + 90, END - 20, nextBridge - 30));
    while (stop > z && half(stop) < 3.6) stop--;
    return stop;
  }
  // yeterince uzun yolu olan, istenen yere en yakın başlangıç
  let tractorZ = null;
  for (let z = 20; z < END - 40; z++) {
    if (!clear(z) || tractorStop(z) - z < 35) continue;
    if (tractorZ === null || Math.abs(z - END * 0.65) < Math.abs(tractorZ - END * 0.65)) tractorZ = z;
  }
  if (tractorZ !== null) {
    const body = new V.Group(), wheels = [];
    group.add(body);
    box(body, 0.9, 0.7, 1.5, "#2f7d32", 0, 1.05, 0.55);      // motor kaputu
    box(body, 1.1, 0.4, 1.4, "#276a2a", 0, 0.85, -0.6);      // şasi
    box(body, 0.12, 0.8, 0.12, "#333", 0.25, 1.75, 0.95);    // egzoz
    for (const x of [-0.5, 0.5]) for (const z of [-1.15, -0.1]) box(body, 0.08, 1.2, 0.08, "#222", x, 1.7, z);
    box(body, 1.3, 0.12, 1.4, "#2f7d32", 0, 2.35, -0.62);    // tavan
    box(body, 0.6, 0.7, 0.35, "#3b5a9a", 0, 1.5, -0.7);      // sürücü
    block(body, new V.SphereGeometry(0.2, 12, 10), "#d9a882", 0, 2.05, -0.65);
    for (const [x, z, r] of [[-0.8, -0.75, 0.75], [0.8, -0.75, 0.75], [-0.65, 1.05, 0.42], [0.65, 1.05, 0.42]]) {
      const wheel = new V.Group();
      wheel.position.set(x, r, z);
      body.add(wheel);
      block(wheel, new V.CylinderGeometry(r, r, 0.35, 18), "#161616", 0, 0, 0).rotation.z = Math.PI / 2;
      block(wheel, new V.CylinderGeometry(r * 0.5, r * 0.5, 0.37, 10), "#e8b923", 0, 0, 0).rotation.z = Math.PI / 2;
      box(wheel, 0.38, r * 0.9, 0.08, "#8a6d12", 0, 0, 0);
      wheels.push({ wheel, r });
    }
    tractor = { z: tractorZ, stop: tractorStop(tractorZ), body, wheels, touching: false };
  }

  // --- rüzgâr: ağaç yaprakları ve otlar sallanır (ekran kartında, telefonu yormaz) ---
  const windTime = { value: 0 };
  function sway(material, amount, base) {
    material.onBeforeCompile = shader => {
      shader.uniforms.windTime = windTime;
      shader.vertexShader = "uniform float windTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.25;
          float gust = 0.7 + 0.3 * sin(windTime * 0.5 + phase * 0.2);
          float wave = sin(windTime * 1.8 + phase) + 0.35 * sin(windTime * 4.3 + phase * 3.0 + position.x * 5.0);
          transformed.x += wave * gust * ${amount.toFixed(3)} * max(0.0, position.y + ${base.toFixed(2)});
        #endif`);
    };
    material.customProgramCacheKey = () => `wind-${amount}-${base}`;
    material.needsUpdate = true;
  }
  scene.traverse(o => {
    if (!o.isInstancedMesh) return;
    if (o.material.alphaTest > 0) sway(o.material, 0.16, 0);          // otlar
    else if (o.geometry.__cached && o.geometry.parameters.radius !== 0.12) sway(o.material, 0.09, 0.6); // yapraklar
  });

  // --- uçuşan yapraklar: aracın çevresinde rüzgârla süzülür ---
  const leafCount = 70;
  const leafGeo = new V.CircleGeometry(0.09, 5).scale(1, 0.55, 1);
  const leaves = new V.InstancedMesh(leafGeo, new V.MeshLambertMaterial({ color: "#ffffff", side: V.DoubleSide }), leafCount);
  const leafColors = ["#8db33a", "#d9a21b", "#c4661f", "#a8c545"].map(c => new V.Color(c));
  for (let i = 0; i < leafCount; i++) leaves.setColorAt(i, leafColors[i % leafColors.length]);
  leaves.frustumCulled = false;
  group.add(leaves);
  const dummy = new V.Object3D();
  const wrap = (v, size) => ((v % size) + size) % size;
  function moveLeaves(car) {
    for (let i = 0; i < leafCount; i++) {
      const x = wrap(rnd(i) * 24 + time * (1.1 + rnd(i + 1)), 24) - 12;
      const z = car.z - 4 + wrap(rnd(i + 2) * 36 - car.z + Math.sin(time * 0.7 + i), 36);
      const fall = wrap(rnd(i + 3) * 5 - time * (0.25 + 0.3 * rnd(i + 4)), 5);
      dummy.position.set(cx(z) + x, hy(z) + 0.2 + fall + Math.sin(time * 2 + i) * 0.2, z);
      dummy.rotation.set(time * 2 + i, time * 1.3 + i * 2, Math.sin(time * 3 + i));
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  // --- kuş sürüsü: arada bir gökyüzünden geçer ---
  const flock = new V.Group();
  flock.visible = false;
  group.add(flock);
  const birdMat = new V.MeshBasicMaterial({ color: "#2b2b33", side: V.DoubleSide });
  const wingGeo = new V.BufferGeometry();
  wingGeo.setAttribute("position", new V.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.14, 0.85, 0, -0.12], 3));
  const birds = [];
  for (let i = 0; i < 6; i++) {
    const bird = new V.Group();
    const side = i % 2 ? 1 : -1, rank = Math.ceil(i / 2);
    bird.position.set(side * rank * 1.5, rnd(i) * 0.6, -rank * 1.3); // V dizilişi
    const body = new V.Mesh(new V.SphereGeometry(0.12, 8, 6), birdMat);
    body.scale.set(0.8, 0.8, 2.4);
    bird.add(body);
    const wings = [1, -1].map(s => {
      const wing = new V.Mesh(wingGeo.clone(), birdMat);
      wing.scale.x = s;
      bird.add(wing);
      return { wing, s };
    });
    flock.add(bird);
    birds.push(wings);
  }
  let birdWait = 3, flight = null;
  function moveBirds(d, car) {
    if (!flight) {
      birdWait -= d;
      if (birdWait > 0) return;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const z = car.z + 45 + Math.random() * 20;
      flight = { dir, age: 0 };
      flock.position.set(cx(z) - dir * 30, hy(z) + 8 + Math.random() * 4, z);
      flock.rotation.y = dir * Math.PI / 2;
      flock.visible = true;
    }
    flight.age += d;
    flock.position.x += flight.dir * 6 * d;
    birds.forEach((wings, i) => wings.forEach(w => (w.wing.rotation.z = w.s * Math.sin(time * 8 + i * 0.8) * 0.6)));
    if (flight.age > 11) {
      flight = null;
      flock.visible = false;
      birdWait = 6 + Math.random() * 10;
    }
  }

  let time = 0;

  function update(d, car) {
    time += d;
    windTime.value = time;
    moveLeaves(car);
    moveBirds(d, car);
    const k = Math.min(1, 3 * d);
    for (const a of animals) {
      const person = a.graze === 0;
      const watching = Math.abs(a.z - car.z) < 11; // araç yaklaşınca başını kaldırıp bakar
      a.timer -= d;
      if (a.timer <= 0) {
        const r = Math.random();
        a.mode = r < 0.2 && !person ? "graze" : r < 0.85 ? "walk" : "idle";
        a.timer = 3 + Math.random() * 5;
        if (a.mode === "walk" && Math.random() < 0.4) a.dir *= -1;
      }
      const mode = watching && a.mode !== "walk" ? "watch" : a.mode;
      const walking = mode === "walk";
      if (walking) {
        if (Math.abs(a.z - a.home) > 7) a.dir = Math.sign(a.home - a.z);
        a.z += a.dir * 0.8 * d;
        a.stride += d * 5.5;
        ease(a, "yaw", a.dir > 0 ? 0 : Math.PI, Math.min(1, 2 * d));
      }
      ease(a, "walk", walking ? 1 : 0, k);

      a.root.position.set(cx(a.z) + half(a.z) + a.side, hy(a.z) + 0.2, a.z);
      a.root.rotation.y = a.yaw;

      // hazır modelin animasyonları arasında yumuşak geçiş
      if (a.mixer) {
        const next = a.clips[mode === "watch" ? "idle" : mode];
        if (next && next !== a.playing) {
          next.reset().fadeIn(0.4).play();
          if (a.playing) a.playing.fadeOut(0.4);
          a.playing = next;
        }
        a.mixer.update(d);
      }

      // çapraz bacaklar birlikte adım atar
      a.legs.forEach((l, i) => {
        const p = a.stride + (i === 0 || i === 3 ? 0 : Math.PI);
        l.hip.rotation.x = Math.sin(p) * 0.35 * a.walk;
        l.knee.rotation.x = Math.max(0, Math.cos(p)) * -0.55 * a.walk * (i < 2 ? 1 : -0.6);
      });
      ease(a.neck.rotation, "x", mode === "graze" ? a.graze : 0, k);
      ease(a.head.rotation, "x", mode === "graze" ? 0.15 : mode === "watch" ? -0.12 : 0, k);
      ease(a.head.rotation, "y", mode === "idle" ? Math.sin(time * 0.6 + a.seed) * 0.6 : 0, k);
      a.ears.forEach((e, i) => { e.rotation.x = Math.pow(Math.max(0, Math.sin(time * 1.7 + a.seed + i * 2)), 12) * -0.5; });
      if (a.tail) a.tail.rotation.z = Math.sin(time * 3 + a.seed) * 0.25;
    }
    smoke.forEach((p, i) => {
      const f = (time * 0.25 + i / smoke.length) % 1;
      p.position.set(-1.8 + f * 0.8, 4.3 + f * 2.2, -1.2);
      p.scale.setScalar(0.6 + f * 1.6);
      p.material.opacity = 0.6 * (1 - f);
    });

    if (snake) {
      const edge = half(snake.z) - 0.6;
      snake.off += snake.dir * 0.45 * d;
      if (Math.abs(snake.off) > edge) { snake.off = Math.sign(snake.off) * edge; snake.dir = -Math.sign(snake.off); }
      snake.parts.forEach((p, i) => {
        const x = cx(snake.z) + snake.off - snake.dir * i * 0.085;
        const wave = Math.sin(i * 0.55 - time * 5) * 0.16 * Math.min(1, i / 4);
        p.position.set(x, hy(snake.z + wave) + 0.1, snake.z + wave);
        p.rotation.y = Math.PI / 2;
      });
    }

    let warning = "";
    if (tractor) {
      const t = tractor;
      // araç yaklaşınca yürür; durak noktasına gelince durur
      const moving = t.z - car.z < 35 && t.z < t.stop;
      const speed = moving ? 3 : 0;
      t.z += speed * d;
      const lane = -(half(t.z) - 1.4);
      t.body.position.set(cx(t.z) + lane, hy(t.z), t.z);
      t.body.rotation.y = Math.atan(cx(t.z + 1) - cx(t.z));
      t.body.rotation.x = -Math.atan(hy(t.z + 1) - hy(t.z));
      t.wheels.forEach(w => (w.wheel.rotation.x += speed * d / w.r));

      const dz = car.z - t.z, dx = car.x - cx(t.z) - lane;
      const hit = Math.abs(dz) < 3 && Math.abs(dx) < 2.1;
      if (hit) {
        if (!t.touching) car.hp -= 8;
        if (dz < -2) { car.z = t.z - 3; car.u = Math.min(car.u, speed * 0.8); } // arkadan
        else { car.x += (2.1 - Math.abs(dx)) * Math.sign(dx || 1); car.u *= 0.95; } // yandan
      }
      t.touching = hit;
      if (dz < 0 && dz > -22) warning = "Traktör! Soldan solla";
    }

    if (muds.some(([a, b]) => car.z > a && car.z < b)) {
      car.u *= 1 - Math.min(0.5, 1.6 * d);
      return "Çamur! Gaza devam";
    }
    return warning;
  }

  function dispose() {
    scene.remove(group);
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  return { update, animals, muds, dispose };
}