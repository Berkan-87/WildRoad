const THREE = window.THREE;
import { CONFIG } from "./config.js";
import { THEMES } from "./themes.js";

const rnd = z => Math.abs(Math.sin(z * 12.9898) * 43758.5453) % 1;

// dokular bir kez üretilir, her level'de tekrar kullanılır
const cache = {};
function canvasTex(name, size, draw, repeat) {
  if (cache[name]) return cache[name];
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (cache[name] = t);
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

  // zorluk: level 1 = 0, level 10 = 1
  const hard = Math.min(1, Math.max(0, ((cfg.id || 1) - 1) / 9));
  const ease = 0.6 + 0.4 * hard;

  const cx = z => (7 * Math.sin(z / 22) + 3 * Math.sin(z / 9)) * cfg.cxAmp * ease;
  const hy = z => (3 * Math.sin(z / 30) + 0.8 * Math.sin(z / 11)) * cfg.hyAmp * ease;
  const bridge = z => cfg.bridges.some(([a, b]) => z > a && z < b);
  const half = z => (bridge(z) ? 2 : cfg.halfWidth + (1 - hard) * 1.2);
  const END = cfg.len;
  const zMax = END + CONFIG.endDistancePad;

  const mat = (c, extra = {}) => new V.MeshLambertMaterial({ color: c, side: V.DoubleSide, ...extra });
  const add = (geo, m, x, y, z) => {
    const o = new V.Mesh(geo, m);
    o.position.set(x, y, z);
    scene.add(o);
    return o;
  };
  const mix = (a, b, t) => new V.Color(a).lerp(new V.Color(b), t);
  const shade = (base, f) => new V.Color(base).multiplyScalar(f);

  // şekli pürüzlendirir (keskin kutu görünümünü kırar)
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

  // --- gökyüzü: renk geçişi, güneş, yumuşak bulutlar (kamerayla birlikte gider) ---
  const skyGeo = new V.SphereGeometry(180, 24, 16);
  const horizon = new V.Color(T.fog), top = mix(T.sky, "#3d8ee0", 0.55);
  const skyCol = [];
  for (let i = 0; i < skyGeo.attributes.position.count; i++) {
    const c = horizon.clone().lerp(top, Math.min(1, Math.max(0, skyGeo.attributes.position.getY(i) / 50)));
    skyCol.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute("color", new V.Float32BufferAttribute(skyCol, 3));
  const sky = add(skyGeo, new V.MeshBasicMaterial({ vertexColors: true, side: V.BackSide, fog: false, depthWrite: false }), 0, 0, 0);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.onBeforeRender = (r, s, camera) => { sky.position.copy(camera.position); sky.updateMatrixWorld(); };

  function sprite(tex, x, y, z, w, h, opacity) {
    const s = new V.Sprite(new V.SpriteMaterial({ map: tex, transparent: true, opacity, fog: false, depthWrite: false }));
    s.position.set(x, y, z);
    s.scale.set(w, h, 1);
    sky.add(s);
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

  // --- zemin şeritleri ---
  const grain = canvasTex("grain", 128, (g, n) => {
    g.fillStyle = "#e4e4e4"; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1400; i++) {
      const v = 170 + Math.floor(rnd(i) * 85);
      g.fillStyle = `rgb(${v},${v},${v})`;
      const s = 1 + rnd(i + 7) * 3;
      g.fillRect(rnd(i + 1) * n, rnd(i + 2) * n, s, s);
    }
  }, true);

  function ribbon(profile, colorAt) {
    const pos = [], col = [], uv = [], idx = [];
    let row = 0;
    for (let z = -10; z <= zMax; z += 1, row++) {
      const pts = profile(z), n = pts.length;
      pts.forEach(([dx, dy], j) => {
        pos.push(cx(z) + dx, hy(z) + dy, z);
        uv.push(dx / 4, z / 4);
        const c = colorAt(z, j);
        col.push(c.r, c.g, c.b);
      });
      if (row === 0 || bridge(z) || bridge(z - 1)) continue;
      for (let j = 0; j < n - 1; j++) {
        const a = (row - 1) * n + j, b = a + 1, c = row * n + j, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new V.BufferGeometry();
    g.setAttribute("position", new V.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new V.Float32BufferAttribute(col, 3));
    g.setAttribute("uv", new V.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, new V.MeshLambertMaterial({ vertexColors: true, map: grain, side: V.DoubleSide }), 0, 0, 0);
  }

  // yumuşak renk lekeleri
  const patch = (x, z) => 0.92 + 0.09 * Math.sin(z * 0.23 + x * 1.7) + 0.07 * Math.sin(z * 0.71 - x * 2.9);

  const cols = [-1, -0.75, -0.55, -0.35, -0.1, 0.1, 0.35, 0.55, 0.75, 1];
  ribbon(
    z => cols.map(u => [u * half(z), Math.abs(u) === 0.55 ? -0.06 : 0]),
    (z, j) => {
      const u = Math.abs(cols[j]);
      const base = u === 1 ? mix(T.road[0], T.grass[0], 0.6) : new V.Color(T.road[0]);
      return base.multiplyScalar(patch(j, z) * (u === 0.55 ? 0.75 : 1.05));
    }
  );
  ribbon( // uçurum tarafı
    z => {
      const w = half(z);
      return [[-w, 0], [-w - 1.2, -0.15], [-w - 2.5, -4 - 2 * Math.sin(z * 0.3)], [-w - 5, -12 - Math.sin(z * 0.17) * 3], [-w - 9, -22 - hy(z)]];
    },
    (z, j) => shade(j < 2 ? T.grass[0] : T.rock[0], patch(j * 2, z) * (1 - j * 0.07))
  );
  ribbon( // yamaç tarafı
    z => {
      const w = half(z), h = 4 + 1.5 * Math.sin(z * 0.15) + Math.sin(z * 0.41);
      return [[w, 0], [w + 1.4, 0.3], [w + 3, h * 0.55], [w + 6, h], [w + 15, h + 3]];
    },
    (z, j) => shade(j % 2 ? T.grass[1] : T.grass[0], patch(j * 3, z) * (j === 2 ? 0.8 : 1))
  );

  // --- köprüler ---
  for (const [a, b] of cfg.bridges) {
    for (let z = a - 1; z <= b + 1; z += 0.9) {
      const plank = add(new V.BoxGeometry(4.2, 0.18, 0.75), mat(shade(T.bridge, 0.85 + 0.3 * rnd(z))), cx(z), hy(z) - 0.09, z);
      plank.rotation.order = "YXZ";
      plank.rotation.y = Math.atan(cx(z + 0.5) - cx(z - 0.5));
      plank.rotation.x = -Math.atan(hy(z + 0.5) - hy(z - 0.5));
    }
    for (let z = a; z <= b; z += 3) {
      for (const s of [-2.1, 2.1]) add(new V.CylinderGeometry(0.08, 0.1, 1.2, 8), mat("#5a3a1a"), cx(z) + s, hy(z) + 0.5, z);
    }
  }

  // --- yumuşak yer gölgesi ---
  const shadowTex = canvasTex("shadow", 64, g => puff(g, 32, 32, 32, "0,0,0"));
  const shadowMat = new V.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.6, depthWrite: false });
  const shadowGeo = new V.PlaneGeometry(1, 1);
  function shadow(x, y, z, size) {
    const o = add(shadowGeo, shadowMat, x + size * 0.12, y + 0.05, z);
    o.rotation.x = -Math.PI / 2;
    o.scale.set(size, size, 1);
  }

  // --- ağaçlar: tırtıklı çam ve yuvarlak yapraklı ---
  const trunkGeo = new V.CylinderGeometry(0.1, 0.22, 1, 8);
  const trunkMat = mat("#5a3d22");
  const pineGeo = lumpy(new V.ConeGeometry(1, 1, 16, 5), 0.16, 2);
  const crownGeo = lumpy(new V.SphereGeometry(1, 18, 14), 0.2, 5);
  const leafMats = T.tree.map(c => mat(c));
  function tree(x, y, z, h, i) {
    const m = leafMats[i % leafMats.length];
    add(trunkGeo, trunkMat, x, y + h * 0.22, z).scale.y = h * 0.45;
    if (i % 3 === 0) {
      [[0, 0.68, 0, 0.26], [0.16, 0.56, 0.08, 0.18], [-0.16, 0.6, -0.05, 0.19]].forEach(([a, b, c, r]) =>
        add(crownGeo, m, x + a * h, y + b * h, z + c * h).scale.setScalar(r * h));
    } else {
      for (let k = 0; k < 4; k++) {
        const o = add(pineGeo, m, x, y + h * (0.42 + k * 0.17), z);
        o.scale.set(h * (0.24 - k * 0.045), h * 0.32, h * (0.24 - k * 0.045));
        o.rotation.y = k * 1.3;
      }
    }
  }
  for (let z = 0; z < END + 30; z += 7) {
    const w = half(z), x = cx(z), y = hy(z), n = rnd(z + 1);
    tree(x - w - 11 - n * 7, -22, z + n * 3, 6 + n * 5, z / 7);
    if (z % 14 === 0) {
      tree(x + w + 3.5 + n * 2, y + 2.2, z + 2, 3.5 + n * 2.5, z / 14 + 1);
      tree(x + w + 8 + rnd(z) * 4, y + 3.5, z + 6, 4 + rnd(z) * 3, z / 14);
    }
  }

  // --- çim ve küçük çakıllar (tek seferde çizilir) ---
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
    for (let i = 0; i < count; i++) {
      place(i, d);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    }
    im.frustumCulled = false;
    scene.add(im);
  }
  const zAt = i => { const z = rnd(i + 0.5) * END; return bridge(z) ? -8 : z; };
  const tuft = new V.PlaneGeometry(0.9, 0.7).translate(0, 0.32, 0);
  scatter(tuft, mat(mix(T.grass[1], "#ffffff", 0.2), { map: bladeTex, alphaTest: 0.4 }), Math.floor(END * 4), (i, o) => {
    const z = zAt(i), side = i % 2 ? 1 : -1, w = half(z);
    o.position.set(cx(z) + side * (w - 0.1 + rnd(i + 2) * 1.1), hy(z) - 0.08, z);
    o.rotation.set(0, (rnd(i + 3) - 0.5) * 1.6, 0);
    o.scale.setScalar(0.6 + rnd(i + 4) * 0.8);
  });
  const pebble = lumpy(new V.SphereGeometry(0.12, 8, 6), 0.25, 9);
  scatter(pebble, mat(T.rock[0]), Math.floor(END * 1.5), (i, o) => {
    const z = zAt(i + 999), w = half(z);
    o.position.set(cx(z) + (rnd(i + 11) - 0.5) * 1.8 * w, hy(z), z);
    o.rotation.set(rnd(i) * 3, rnd(i + 1) * 3, 0);
    o.scale.set(0.4 + rnd(i + 12), 0.4, 0.4 + rnd(i + 13));
  });

  // --- uzak dağlar, vadi ve nehir ---
  function mountain(x, y, z, r, h, base, seed) {
    const g = lumpy(new V.ConeGeometry(r, h, 28, 14), 0.09, seed);
    const col = [];
    for (let i = 0; i < g.attributes.position.count; i++) {
      const t = g.attributes.position.getY(i) / h + 0.5;
      const c = t > 0.72 + 0.05 * Math.sin(i * 1.7) ? new V.Color(T.snowCap) : mix(base, T.fog, 0.15 + 0.3 * (1 - t));
      col.push(c.r, c.g, c.b);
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

  // --- yosunlu taşlar: başta az ve küçük, ileride sık ve büyük ---
  const rockMat = new V.MeshLambertMaterial({ vertexColors: true });
  function mossyRock(r, seed) {
    const g = lumpy(new V.SphereGeometry(r, 22, 16), 0.18, seed);
    g.scale(1, 0.72, 1);
    g.computeVertexNormals();
    const p = g.attributes.position, nr = g.attributes.normal, col = [];
    for (let i = 0; i < p.count; i++) {
      const speck = Math.sin(p.getX(i) * 11 + seed) * Math.sin(p.getZ(i) * 13) * Math.sin(p.getY(i) * 9);
      const moss = nr.getY(i) + speck * 0.6 > 0.55;
      const light = 0.6 + 0.45 * Math.max(0, nr.getY(i)) + speck * 0.18; // altı koyu, üstü aydınlık
      const c = new V.Color(moss ? "#5f8a2c" : T.rock[0]).multiplyScalar(light);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new V.Float32BufferAttribute(col, 3));
    return g;
  }
  const rocks = [];
  const step = 30 - 18 * hard;
  for (let z = 35; z < END - 10; z += step * (0.8 + 0.4 * rnd(z))) {
    if (bridge(z)) continue;
    const r = 0.45 + 0.35 * hard + 0.25 * rnd(z + 5);
    const x = cx(z) + (rnd(z + 8) - 0.5) * 2 * (half(z) - 1.4);
    rocks.push({ x, z, r, hit: 0 });
    shadow(x, hy(z), z, r * 3.2);
    add(mossyRock(r, z), rockMat, x, hy(z) + r * 0.12, z).rotation.y = rnd(z) * 6;
  }

  // --- hedef bayrağı ---
  add(new V.CylinderGeometry(0.08, 0.08, 5, 8), mat("#eee"), cx(END) + 3.5, hy(END) + 2.5, END);
  add(new V.PlaneGeometry(3, 1), mat("#d7263d"), cx(END) + 2, hy(END) + 4.5, END);

  return {
    cx, hy, half, bridge, END, rocks, theme: T,
    resetRocks() { rocks.forEach(r => (r.hit = 0)); },
  };
}