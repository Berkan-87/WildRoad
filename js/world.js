const THREE = window.THREE;
import { CONFIG } from "./config.js";
import { THEMES } from "./themes.js";

const rnd = z => Math.abs(Math.sin(z * 12.9898) * 43758.5453) % 1;

// --- doku cache (level'lar arası paylaşılır, dispose edilmez) ---
const texCache = {};
function canvasTex(name, size, draw, repeat) {
  if (texCache[name]) return texCache[name];
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.__cached = true;
  return (texCache[name] = t);
}

// --- geometri cache (level'lar arası paylaşılır, dispose edilmez) ---
const geoCache = {};
function cachedGeo(name, make) {
  if (geoCache[name]) return geoCache[name];
  const g = make();
  g.__cached = true;
  return (geoCache[name] = g);
}

function lumpy(geo, amount, seed = 0) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 3.1 + seed) * Math.sin(y * 4.3 + seed * 2) * Math.sin(z * 3.7 + seed * 3)
            + 0.5 * Math.sin(x * 7.9 + y * 6.1 + z * 8.3 + seed);
    const k = 1 + n * amount;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function puff(g, x, y, r, color) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${color},0.9)`);
  gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

export function buildWorld(scene, cfg) {
  const V = THREE;
  const T = THEMES[cfg.theme] || THEMES.spring;

  const hard = Math.min(1, Math.max(0, ((cfg.id || 1) - 1) / 9));
  const ease = 0.6 + 0.4 * hard;

  const cxAmp = cfg.cxAmp ?? 1;
  const hyAmp = cfg.hyAmp ?? 1;
  const bridges = cfg.bridges ?? [];
  const halfWidth = cfg.halfWidth ?? 4;
  const END = cfg.len ?? 200;
  const zMax = END + CONFIG.endDistancePad;

  const cx = z => (7 * Math.sin(z / 22) + 3 * Math.sin(z / 9)) * cxAmp * ease;
  const hy = z => (3 * Math.sin(z / 30) + 0.8 * Math.sin(z / 11)) * hyAmp * ease;
  const bridge = z => bridges.some(([a, b]) => z > a && z < b);
  const tough = z => Math.max(0, Math.sin(z / 18 - 2) - 0.5) * 2; // aralıklı zor bölümler
  const half = z => (bridge(z) ? 2 : halfWidth + (1 - hard) * 1.2 - tough(z) * 1.2 * hard);

  // --- dispose takibi ---
  const owned = []; // bu level'a ait tüm nesneler
  function track(o) {
    owned.push(o);
    return o;
  }

  const mat = (c, extra = {}) => new V.MeshLambertMaterial({ color: c, side: V.DoubleSide, ...extra });
  const add = (geo, m, x, y, z) => {
    const o = new V.Mesh(geo, m);
    o.position.set(x, y, z);
    scene.add(o);
    track(o);
    return o;
  };
  const mix = (a, b, t) => new V.Color(a).lerp(new V.Color(b), t);
  const shade = (base, f) => new V.Color(base).multiplyScalar(f);

  // ---- gökyüzü ----
  const skyGeo = new V.SphereGeometry(180, 24, 16);
  const horizon = new V.Color(T.fog), top = mix(T.sky, "#3d8ee0", 0.55);
  const skyCol = [];
  const pos = skyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const c = horizon.clone().lerp(top, Math.min(1, Math.max(0, pos.getY(i) / 50)));
    skyCol.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute("color", new V.Float32BufferAttribute(skyCol, 3));
  const sky = add(skyGeo, new V.MeshBasicMaterial({ vertexColors: true, side: V.BackSide, fog: false, depthWrite: false }), 0, 0, 0);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.onBeforeRender = (r, s, camera) => { sky.position.copy(camera.position); };

  function sprite(tex, x, y, z, w, h, opacity) {
    const s = new V.Sprite(new V.SpriteMaterial({ map: tex, transparent: true, opacity, fog: false, depthWrite: false }));
    s.position.set(x, y, z);
    s.scale.set(w, h, 1);
    sky.add(s);
    track(s); // sprite'ın materyali dispose edilsin
    return s;
  }
  const sunTex = canvasTex("sun", 128, g => {
    puff(g, 64, 64, 64, "255,236,170");
    g.fillStyle = "#fffbe6";
    g.beginPath(); g.arc(64, 64, 18, 0, 7); g.fill();
  });
  sprite(sunTex, -55, 26, 140, 42, 42, 1);
  const cloudTex = canvasTex("cloud", 256, g => {
    for (let i = 0; i < 38; i++) {
      const x = 45 + rnd(i) * 166, y = 120 + (rnd(i + 50) - 0.5) * 55;
      puff(g, x, y, 22 + rnd(i + 9) * 24, "255,255,255");
    }
  });
  for (let i = 0; i < 11; i++) {
    const a = -1.9 + i * 0.38;
    sprite(cloudTex, Math.sin(a) * 150, 12 + rnd(i + 3) * 24, Math.cos(a) * 150, 55 + rnd(i) * 30, 42, 0.85);
  }

  // ---- zemin ----
  const grain = canvasTex("grain", 128, (g, n) => {
    g.fillStyle = "#e4e4e4"; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1400; i++) {
      const v = 170 + Math.floor(rnd(i) * 85);
      g.fillStyle = `rgb(${v},${v},${v})`;
      const s = 1 + rnd(i + 7) * 3;
      g.fillRect(rnd(i + 1) * n, rnd(i + 2) * n, s, s);
    }
  }, true);

  // köprü altında zemin kesilmez, kayalık bir çukura iner (boşluk oluşmaz)
  const dip = z => bridges.reduce((m, [a, b]) => Math.max(m, Math.min(6, 3 * Math.min(z - a, b - z))), 0);
  const ground_w = z => halfWidth + (1 - hard) * 1.2 - tough(z) * 1.2 * hard; // köprüde daralmayan zemin genişliği

  function ribbon(profile, colorAt, sinks = () => true) {
    const posArr = [], colArr = [], uvArr = [], idx = [];
    let row = 0;
    const rockC = new V.Color(T.rock[0]);
    for (let z = -10; z <= zMax; z += 1, row++) {
      const pts = profile(z), n = pts.length;
      pts.forEach(([dx, dy], j) => {
        const down = sinks(j) ? dip(z) : 0;
        posArr.push(cx(z) + dx, Math.max(-22, hy(z) + dy - down), z);
        uvArr.push(dx / 4, z / 4);
        const c = colorAt(z, j);
        if (down > 0) c.copy(rockC).multiplyScalar(0.6 + 0.3 * rnd(z + j * 3)); // çukur kaya rengi
        colArr.push(c.r, c.g, c.b);
      });
      if (row === 0) continue;
      for (let j = 0; j < n - 1; j++) {
        const a = (row - 1) * n + j, b = a + 1, c = row * n + j, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new V.BufferGeometry();
    g.setAttribute("position", new V.Float32BufferAttribute(posArr, 3));
    g.setAttribute("color", new V.Float32BufferAttribute(colArr, 3));
    g.setAttribute("uv", new V.Float32BufferAttribute(uvArr, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, new V.MeshLambertMaterial({ vertexColors: true, map: grain, side: V.DoubleSide }), 0, 0, 0);
  }

  const patch = (x, z) => 0.92 + 0.09 * Math.sin(z * 0.23 + x * 1.7) + 0.07 * Math.sin(z * 0.71 - x * 2.9);
  const cols = [-1, -0.75, -0.55, -0.35, -0.1, 0.1, 0.35, 0.55, 0.75, 1];
  ribbon( // yol
    z => cols.map(u => [u * ground_w(z), Math.abs(u) === 0.55 ? -0.06 : 0]),
    (z, j) => {
      const u = Math.abs(cols[j]);
      const base = u === 1 ? mix(T.road[0], T.grass[0], 0.6) : new V.Color(T.road[0]);
      return base.multiplyScalar(patch(j, z) * (u === 0.55 ? 0.75 : 1.05));
    }
  );
  ribbon( // uçurum tarafı
    z => {
      const w = ground_w(z);
      return [[-w, 0], [-w - 1.2, -0.15], [-w - 2.5, -4 - 2 * Math.sin(z * 0.3)], [-w - 5, -12 - Math.sin(z * 0.17) * 3], [-w - 9, -22 - hy(z)]];
    },
    (z, j) => shade(j < 2 ? T.grass[0] : T.rock[0], patch(j * 2, z) * (1 - j * 0.07))
  );
  ribbon( // sol yamaç
    z => {
      const w = ground_w(z), h = 4 + 1.5 * Math.sin(z * 0.15) + Math.sin(z * 0.41);
      return [[w, 0], [w + 1.4, 0.3], [w + 3, h * 0.55], [w + 6, h], [w + 15, h + 3]];
    },
    (z, j) => shade(j % 2 ? T.grass[1] : T.grass[0], patch(j * 3, z) * (j === 2 ? 0.8 : 1)),
    j => j < 2 // yamacın üst kısmı yerinde kalır
  );

  // ---- köprüler (InstancedMesh) ----
  const plankGeo = new V.BoxGeometry(4.2, 0.18, 0.75);
  const postGeo = new V.CylinderGeometry(0.08, 0.1, 1.2, 8);
  for (const [a, b] of bridges) {
    const plankCount = Math.max(0, Math.floor((b + 1 - (a - 1)) / 0.9) + 1);
    const postCount = Math.max(0, Math.floor((b - a) / 3) + 1) * 2;
    if (plankCount > 0) {
      const im = new V.InstancedMesh(plankGeo, mat(shade(T.bridge, 0.85)), plankCount);
      im.frustumCulled = false;
      const d = new V.Object3D();
      let i = 0;
      for (let z = a - 1; z <= b + 1 && i < plankCount; z += 0.9, i++) {
        d.position.set(cx(z), hy(z) - 0.09, z);
        d.rotation.order = "YXZ";
        d.rotation.y = Math.atan(cx(z + 0.5) - cx(z - 0.5));
        d.rotation.x = -Math.atan(hy(z + 0.5) - hy(z - 0.5));
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
      }
      scene.add(im);
      track(im);
    }
    if (postCount > 0) {
      const im = new V.InstancedMesh(postGeo, mat("#5a3a1a"), postCount);
      im.frustumCulled = false;
      const d = new V.Object3D();
      let i = 0;
      for (let z = a; z <= b && i < postCount; z += 3) {
        for (const s of [-2.1, 2.1]) {
          if (i >= postCount) break;
          d.position.set(cx(z) + s, hy(z) + 0.5, z);
          d.rotation.set(0, 0, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          im.setMatrixAt(i++, d.matrix);
        }
      }
      scene.add(im);
      track(im);
    }
  }

  // ---- gölge ----
  const shadowTex = canvasTex("shadow", 64, g => puff(g, 32, 32, 32, "0,0,0"));
  const shadowMat = new V.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.6, depthWrite: false });
  const shadowGeo = new V.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  // ---- ağaçlar (InstancedMesh) ----
  const trunkGeo = new V.CylinderGeometry(0.1, 0.22, 1, 8);
  const trunkMat = mat("#5a3d22");
  const pineGeo = cachedGeo("pine", () => lumpy(new V.ConeGeometry(1, 1, 16, 5), 0.16, 2));
  const crownGeo = cachedGeo("crown", () => lumpy(new V.SphereGeometry(1, 18, 14), 0.2, 5));
  const leafMats = T.tree.map(c => mat(c));

  const treeData = [];
  for (let z = 0; z < END + 30; z += 7) {
    const w = half(z), x = cx(z), y = hy(z), n = rnd(z + 1);
    treeData.push({ x: x - w - 11 - n * 7, y: -22, z: z + n * 3, h: 6 + n * 5, i: z / 7 });
    if (z % 14 === 0) {
      treeData.push({ x: x + w + 3.5 + n * 2, y: y + 2.2, z: z + 2, h: 3.5 + n * 2.5, i: z / 14 + 1 });
      treeData.push({ x: x + w + 8 + rnd(z) * 4, y: y + 3.5, z: z + 6, h: 4 + rnd(z) * 3, i: z / 14 });
    }
  }
  // gövde instanced
  {
    const im = new V.InstancedMesh(trunkGeo, trunkMat, treeData.length);
    im.frustumCulled = false;
    const d = new V.Object3D();
    treeData.forEach((t, k) => {
      d.position.set(t.x, t.y + t.h * 0.22, t.z);
      d.scale.set(1, t.h * 0.45, 1);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      im.setMatrixAt(k, d.matrix);
    });
    scene.add(im);
    track(im);
  }
  // yaprak instanced
  const leafGroups = new Map();
  treeData.forEach(t => {
    const mi = Math.floor(t.i) % leafMats.length;
    if (!leafGroups.has(mi)) leafGroups.set(mi, []);
    const arr = leafGroups.get(mi);
    if (Math.floor(t.i) % 3 === 0) {
      [[0, 0.68, 0, 0.26], [0.16, 0.56, 0.08, 0.18], [-0.16, 0.6, -0.05, 0.19]].forEach(([a, b, c, r]) =>
        arr.push({ geo: "crown", x: t.x + a * t.h, y: t.y + b * t.h, z: t.z + c * t.h, s: r * t.h, ry: 0 }));
    } else {
      for (let k = 0; k < 4; k++) {
        arr.push({
          geo: "pine",
          x: t.x, y: t.y + t.h * (0.42 + k * 0.17), z: t.z,
          sx: t.h * (0.24 - k * 0.045), sy: t.h * 0.32, sz: t.h * (0.24 - k * 0.045),
          ry: k * 1.3
        });
      }
    }
  });
  leafGroups.forEach((arr, mi) => {
    const pineArr = arr.filter(a => a.geo === "pine");
    const crownArr = arr.filter(a => a.geo === "crown");
    const d = new V.Object3D();
    if (pineArr.length) {
      const im = new V.InstancedMesh(pineGeo, leafMats[mi], pineArr.length);
      im.frustumCulled = false;
      pineArr.forEach((a, k) => {
        d.position.set(a.x, a.y, a.z);
        d.rotation.set(0, a.ry, 0);
        d.scale.set(a.sx, a.sy, a.sz);
        d.updateMatrix();
        im.setMatrixAt(k, d.matrix);
      });
      scene.add(im);
      track(im);
    }
    if (crownArr.length) {
      const im = new V.InstancedMesh(crownGeo, leafMats[mi], crownArr.length);
      im.frustumCulled = false;
      crownArr.forEach((a, k) => {
        d.position.set(a.x, a.y, a.z);
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(a.s);
        d.updateMatrix();
        im.setMatrixAt(k, d.matrix);
      });
      scene.add(im);
      track(im);
    }
  });

  // ---- çim & çakıl ----
  const bladeTex = canvasTex("blades", 128, g => {
    g.lineCap = "round";
    for (let i = 0; i < 34; i++) {
      const x = 24 + rnd(i) * 80;
      g.strokeStyle = `hsl(0,0%,${70 + rnd(i + 4) * 30}%)`;
      g.lineWidth = 2 + rnd(i + 2) * 3;
      g.beginPath(); g.moveTo(x, 128);
      g.quadraticCurveTo(x, 80, x + (rnd(i + 8) - 0.5) * 60, 20 + rnd(i + 3) * 60);
      g.stroke();
    }
  });
  const d = new V.Object3D();
  function scatter(geo, material, count, place) {
    const im = new V.InstancedMesh(geo, material, count);
    im.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      place(i, d);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    }
    scene.add(im);
    track(im);
    return im;
  }
  const zCache = new Map();
  const zAt = i => {
    if (zCache.has(i)) return zCache.get(i);
    const z = rnd(i + 0.5) * END;
    const v = bridge(z) ? -1 : z;
    zCache.set(i, v);
    return v;
  };
  const tuft = new V.PlaneGeometry(0.9, 0.7).translate(0, 0.32, 0);
  scatter(tuft, mat(mix(T.grass[1], "#ffffff", 0.2), { map: bladeTex, alphaTest: 0.4 }), Math.floor(END * 4), (i, o) => {
    const z = zAt(i), side = i % 2 ? 1 : -1, w = half(z);
    o.position.set(cx(z) + side * (w - 0.1 + rnd(i + 2) * 1.1), hy(z) - 0.08, z);
    o.rotation.set(0, (rnd(i + 3) - 0.5) * 1.6, 0);
    o.scale.setScalar(0.6 + rnd(i + 4) * 0.8);
  });
  const pebble = cachedGeo("pebble", () => lumpy(new V.SphereGeometry(0.12, 8, 6), 0.25, 9));
  scatter(pebble, mat(T.rock[0]), Math.floor(END * 1.5), (i, o) => {
    const z = zAt(i + 999), w = half(z);
    o.position.set(cx(z) + (rnd(i + 11) - 0.5) * 1.8 * w, hy(z), z);
    o.rotation.set(rnd(i) * 3, rnd(i + 1) * 3, 0);
    o.scale.set(0.4 + rnd(i + 12), 0.4, 0.4 + rnd(i + 13));
  });

  // ---- dağlar ----
  function mountain(x, y, z, r, h, base, seed) {
    const g = lumpy(new V.ConeGeometry(r, h, 28, 14), 0.09, seed);
    const col = [];
    const posAttr = g.attributes.position;
    const snowCap = new V.Color(T.snowCap);
    const baseC = new V.Color(base);
    const fogC = new V.Color(T.fog);
    const tmp = new V.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const t = posAttr.getY(i) / h + 0.5;
      if (t > 0.72 + 0.05 * Math.sin(i * 1.7)) {
        tmp.copy(snowCap);
      } else {
        tmp.copy(baseC).lerp(fogC, 0.15 + 0.3 * (1 - t));
      }
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute("color", new V.Float32BufferAttribute(col, 3));
    add(g, new V.MeshLambertMaterial({ vertexColors: true }), x, y, z);
  }
  for (let z = 0; z < END + 140; z += 30) {
    const n = rnd(z + 2);
    mountain(-65 - n * 18, -6, z, 24, 36 + n * 18, T.mountain[0], z);
    mountain(52 + n * 14, -2, z + 15, 20, 34 + n * 12, T.mountain[1], z + 1);
  }
  const ground = add(new V.PlaneGeometry(400, zMax + 400), mat(T.ground), 0, -22, zMax / 2);
  ground.rotation.x = -Math.PI / 2;
  const river = add(new V.PlaneGeometry(9, zMax + 400), mat(T.water), -24, -21.9, zMax / 2);
  river.rotation.x = -Math.PI / 2;

  // ---- yosunlu taşlar ----
  const rockMat = new V.MeshLambertMaterial({ vertexColors: true });
  function mossyRock(r, seed) {
    const g = lumpy(new V.SphereGeometry(r, 22, 16), 0.18, seed);
    g.scale(1, 0.72, 1);
    g.computeVertexNormals();
    const p = g.attributes.position, nr = g.attributes.normal, col = [];
    const rockC = new V.Color(T.rock[0]);
    const mossC = new V.Color("#5f8a2c");
    const tmp = new V.Color();
    for (let i = 0; i < p.count; i++) {
      const speck = Math.sin(p.getX(i) * 11 + seed) * Math.sin(p.getZ(i) * 13) * Math.sin(p.getY(i) * 9);
      const moss = nr.getY(i) + speck * 0.6 > 0.55;
      const light = 0.6 + 0.45 * Math.max(0, nr.getY(i)) + speck * 0.18;
      tmp.copy(moss ? mossC : rockC).multiplyScalar(light);
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute("color", new V.Float32BufferAttribute(col, 3));
    return g;
  }
  const rocks = [];
  const step = 30 - 18 * hard;
  const rockShadowData = [];
  for (let z = 35; z < END - 10; z += step * (0.8 + 0.4 * rnd(z)) * (tough(z) > 0 ? 0.55 : 1)) {
    if (bridge(z)) continue;
    const r = 0.45 + 0.35 * hard + 0.25 * rnd(z + 5);
    const x = cx(z) + (rnd(z + 8) - 0.5) * 2 * (half(z) - 1.4);
    rocks.push({ x, z, r, hit: 0 });
    rockShadowData.push({ x, y: hy(z), z, size: r * 3.2 });
    add(mossyRock(r, z), rockMat, x, hy(z) + r * 0.12, z).rotation.y = rnd(z) * 6;
  }
  if (rockShadowData.length) {
    const im = new V.InstancedMesh(shadowGeo, shadowMat, rockShadowData.length);
    im.frustumCulled = false;
    const dd = new V.Object3D();
    rockShadowData.forEach((s, k) => {
      dd.position.set(s.x + s.size * 0.12, s.y + 0.05, s.z);
      dd.scale.set(s.size, 1, s.size);
      dd.rotation.set(0, 0, 0);
      dd.updateMatrix();
      im.setMatrixAt(k, dd.matrix);
    });
    scene.add(im);
    track(im);
  }

  // ---- hedef bayrağı ----
  add(new V.CylinderGeometry(0.08, 0.08, 5, 8), mat("#eee"), cx(END) + 3.5, hy(END) + 2.5, END);
  add(new V.PlaneGeometry(3, 1), mat("#d7263d"), cx(END) + 2, hy(END) + 4.5, END);

  // ---- dispose ----
  function dispose() {
    for (const o of owned) {
      // sahneden çıkar
      if (o.parent) o.parent.remove(o);

      // materyal(ler)
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m) continue;
        if (m.map && !m.map.__cached) m.map.dispose();
        m.dispose();
      }

      // geometri (cache'li olanlara dokunma)
      if (o.geometry && !o.geometry.__cached) o.geometry.dispose();

      // InstancedMesh ekstra
      if (o.isInstancedMesh) o.dispose?.();
    }
    owned.length = 0;
  }

  return {
    cx, hy, half, bridge, END, rocks, theme: T,
    resetRocks() { rocks.forEach(r => (r.hit = 0)); },
    dispose,
  };
}