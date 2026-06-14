const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (type === "coin") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(440, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      880,
      audioCtx.currentTime + 0.18,
    );
    gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
  } else if (type === "bomb") {
    osc.type = "square";
    osc.frequency.setValueAtTime(120, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(60, audioCtx.currentTime + 0.22);
    gain.gain.setValueAtTime(0.24, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.22);
  } else if (type === "turboStart") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      560,
      audioCtx.currentTime + 0.18,
    );
    gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
  }

  osc.start();
  osc.stop(audioCtx.currentTime + 0.22);
}

let audioReady = false;
let engineOsc, engineGain, turboOsc, turboGain;
let wasTurbo = false;

function initEngineAudio() {
  if (audioReady) return;
  audioReady = true;

  engineOsc = audioCtx.createOscillator();
  engineGain = audioCtx.createGain();
  engineOsc.type = "sawtooth";
  engineOsc.frequency.setValueAtTime(120, audioCtx.currentTime);
  engineGain.gain.setValueAtTime(0, audioCtx.currentTime);
  engineOsc.connect(engineGain);
  engineGain.connect(audioCtx.destination);
  engineOsc.start();

  turboOsc = audioCtx.createOscillator();
  turboGain = audioCtx.createGain();
  turboOsc.type = "triangle";
  turboOsc.frequency.setValueAtTime(180, audioCtx.currentTime);
  turboGain.gain.setValueAtTime(0, audioCtx.currentTime);
  turboOsc.connect(turboGain);
  turboGain.connect(audioCtx.destination);
  turboOsc.start();
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050810);
scene.fog = new THREE.FogExp2(0x050810, 0.018);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
camera.position.set(0, 12, 18);
camera.lookAt(0, 0, 0);

function onResize() {
  const w = window.innerWidth,
    h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener("resize", onResize);
onResize();

const state = {
  running: false,
  paused: false,
  score: 0,
  level: 1,
  combo: 1,
  comboTimer: 0,
  time: 60,
  maxTime: 60,
  speed: 0.12,
  turbo: false,
  camAngleH: 0,
  camAngleV: 0.5,
  camRadius: 20,
  camTarget: new THREE.Vector3(),
};

const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.key] = true;
  handleKeyDown(e);
});
window.addEventListener("keyup", (e) => {
  keys[e.key] = false;
});

const ambient = new THREE.AmbientLight(0x101830, 1.5);
scene.add(ambient);

const dirLight = new THREE.DirectionalLight(0xffffff, 2);
dirLight.position.set(20, 30, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 0.1;
dirLight.shadow.camera.far = 100;
dirLight.shadow.camera.left = dirLight.shadow.camera.bottom = -30;
dirLight.shadow.camera.right = dirLight.shadow.camera.top = 30;
scene.add(dirLight);

const pointCyan = new THREE.PointLight(0x00f5ff, 3, 30);
pointCyan.position.set(-10, 8, 0);
scene.add(pointCyan);

const pointPink = new THREE.PointLight(0xff0080, 3, 30);
pointPink.position.set(10, 8, 0);
scene.add(pointPink);

function makeGrid() {
  const size = 40,
    div = 20;
  const geo = new THREE.PlaneGeometry(size, size, div, div);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x080f1e,
    roughness: 0.9,
    metalness: 0.1,
  });
  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2;
  plane.receiveShadow = true;
  scene.add(plane);

  const gridHelper = new THREE.GridHelper(size, div, 0x00f5ff, 0x001a2e);
  gridHelper.material.opacity = 0.3;
  gridHelper.material.transparent = true;
  scene.add(gridHelper);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x001933,
    roughness: 0.8,
    metalness: 0.3,
    transparent: true,
    opacity: 0.6,
  });
  const wallH = 2,
    wallT = 0.5,
    halfS = size / 2;
  const walls = [
    {
      pos: [0, wallH / 2, -halfS],
      rot: [0, 0, 0],
      sx: size,
      sy: wallH,
      sz: wallT,
    },
    {
      pos: [0, wallH / 2, halfS],
      rot: [0, 0, 0],
      sx: size,
      sy: wallH,
      sz: wallT,
    },
    {
      pos: [-halfS, wallH / 2, 0],
      rot: [0, Math.PI / 2, 0],
      sx: size,
      sy: wallH,
      sz: wallT,
    },
    {
      pos: [halfS, wallH / 2, 0],
      rot: [0, Math.PI / 2, 0],
      sx: size,
      sy: wallH,
      sz: wallT,
    },
  ];
  walls.forEach((w) => {
    const wg = new THREE.BoxGeometry(w.sx, w.sy, w.sz);
    const wm = new THREE.Mesh(wg, wallMat);
    wm.position.set(...w.pos);
    wm.rotation.set(...w.rot);
    scene.add(wm);
  });

  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
  [
    [0, -halfS, 0],
    [0, halfS, 0],
    [-halfS, 0, 0],
    [halfS, 0, 0],
  ].forEach((p, i) => {
    const eg = new THREE.BoxGeometry(
      i < 2 ? size : 0.1,
      0.05,
      i < 2 ? 0.1 : size,
    );
    const em = new THREE.Mesh(eg, edgeMat);
    em.position.set(...p);
    scene.add(em);
  });
}
makeGrid();

const car = new THREE.Group();
scene.add(car);

function makePart(w, h, d, color, rough = 0.4, metal = 0.6) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

const body = makePart(2.4, 0.55, 4.2, 0x1a6bff, 0.3, 0.8);
body.position.y = 0.55;
car.add(body);

const cabin = makePart(1.8, 0.55, 2.2, 0x0044cc, 0.2, 0.9);
cabin.position.set(0, 1.1, -0.1);
car.add(cabin);

const windshield = makePart(1.6, 0.4, 0.08, 0x88ccff, 0.05, 0.1);
windshield.material.transparent = true;
windshield.material.opacity = 0.5;
windshield.position.set(0, 1.1, 0.95);
windshield.rotation.x = Math.PI * 0.08;
car.add(windshield);

const hood = makePart(2.2, 0.18, 1.4, 0x1a6bff, 0.3, 0.7);
hood.position.set(0, 0.87, 1.5);
car.add(hood);

const spoilerBase = makePart(2.0, 0.1, 0.3, 0xff4400, 0.4, 0.6);
spoilerBase.position.set(0, 1.3, -1.9);
car.add(spoilerBase);
const spoilerLeft = makePart(0.1, 0.5, 0.25, 0xff4400, 0.4, 0.6);
spoilerLeft.position.set(-0.9, 1.5, -1.9);
car.add(spoilerLeft);
const spoilerRight = spoilerLeft.clone();
spoilerRight.position.x = 0.9;
car.add(spoilerRight);
const spoilerWing = makePart(2.2, 0.08, 0.7, 0xff4400, 0.3, 0.5);
spoilerWing.position.set(0, 1.78, -1.9);
car.add(spoilerWing);

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16);
const wheelMat = new THREE.MeshStandardMaterial({
  color: 0x111111,
  roughness: 0.9,
});
const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.3, 8);
const rimMat = new THREE.MeshStandardMaterial({
  color: 0xcccccc,
  roughness: 0.3,
  metalness: 0.9,
});

const wheelPositions = [
  [-1.3, 0, 1.4],
  [1.3, 0, 1.4],
  [-1.3, 0, -1.4],
  [1.3, 0, -1.4],
];
const wheels = [];
wheelPositions.forEach((p) => {
  const wg = new THREE.Group();
  const wm = new THREE.Mesh(wheelGeo, wheelMat);
  wm.rotation.z = Math.PI / 2;
  wm.castShadow = true;
  const rm = new THREE.Mesh(rimGeo, rimMat);
  rm.rotation.z = Math.PI / 2;
  wg.add(wm);
  wg.add(rm);
  wg.position.set(...p);
  wg.position.y = 0.22;
  car.add(wg);
  wheels.push(wg);
});

[
  [0.8, 0.55, 2.12],
  [-0.8, 0.55, 2.12],
].forEach((p) => {
  const lg = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.18, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  lg.position.set(...p);
  car.add(lg);
  const pl = new THREE.PointLight(0xffffff, 1.5, 8);
  pl.position.set(...p);
  car.add(pl);
});

[
  [0.8, 0.55, -2.12],
  [-0.8, 0.55, -2.12],
].forEach((p) => {
  const tg = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.15, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xff0000 }),
  );
  tg.position.set(...p);
  car.add(tg);
});

car.position.set(0, 0, 0);

const turboFlame = new THREE.Group();
const flameSegments = [];
function makeFlameSegment(xOffset) {
  const geo = new THREE.ConeGeometry(0.18, 0.8, 8);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xff8c00,
    emissive: 0xff5500,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.75,
    roughness: 0.2,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI;
  mesh.position.set(xOffset, 0.45, -2.65);
  return mesh;
}
flameSegments.push(makeFlameSegment(-0.22));
flameSegments.push(makeFlameSegment(0.22));
flameSegments.forEach((seg) => turboFlame.add(seg));
const flameGlow = new THREE.PointLight(0xff8400, 0, 8, 2);
flameGlow.position.set(0, 0.5, -2.4);
turboFlame.add(flameGlow);
turboFlame.userData = { segments: flameSegments, glow: flameGlow };
turboFlame.visible = false;
car.add(turboFlame);

const collectibles = [];
const obstacles = [];

function spawnCoin() {
  if (collectibles.length >= 8) return;
  const g = new THREE.Group();
  const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.15, 16);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xffcc00,
    roughness: 0.2,
    metalness: 0.9,
    emissive: 0xffaa00,
    emissiveIntensity: 0.4,
  });
  const coin = new THREE.Mesh(coinGeo, coinMat);
  coin.castShadow = true;
  g.add(coin);
  const glow = new THREE.PointLight(0xffcc00, 2, 4);
  g.add(glow);
  const ax = (Math.random() - 0.5) * 34,
    az = (Math.random() - 0.5) * 34;
  g.position.set(ax, 1.2, az);
  g.userData = {
    type: "coin",
    spin: Math.random() * 0.02 + 0.02,
    bobPhase: Math.random() * Math.PI * 2,
  };
  scene.add(g);
  collectibles.push(g);
}

function spawnBomb() {
  if (obstacles.length >= 4) return;
  const g = new THREE.Group();
  const bGeo = new THREE.SphereGeometry(0.45, 12, 10);
  const bMat = new THREE.MeshStandardMaterial({
    color: 0x220000,
    roughness: 0.5,
    metalness: 0.6,
    emissive: 0xff0000,
    emissiveIntensity: 0.3,
  });
  const bm = new THREE.Mesh(bGeo, bMat);
  bm.castShadow = true;
  g.add(bm);
  const fGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6);
  const fm = new THREE.Mesh(
    fGeo,
    new THREE.MeshStandardMaterial({ color: 0x996633 }),
  );
  fm.position.y = 0.65;
  g.add(fm);
  const gl = new THREE.PointLight(0xff2200, 2, 5);
  g.add(gl);
  const ax = (Math.random() - 0.5) * 34,
    az = (Math.random() - 0.5) * 34;
  g.position.set(ax, 0.6, az);
  g.userData = { type: "bomb", spin: (Math.random() - 0.5) * 0.04 };
  scene.add(g);
  obstacles.push(g);
}

for (let i = 0; i < 6; i++) spawnCoin();
for (let i = 0; i < 3; i++) spawnBomb();

function explodeAt(pos, color) {
  const count = 20;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    velocities.push(
      new THREE.Vector3(
        (Math.random() - 0.5) * 0.3,
        Math.random() * 0.3,
        (Math.random() - 0.5) * 0.3,
      ),
    );
  }
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size: 0.2,
    transparent: true,
    opacity: 1,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  let life = 0;
  function animPts() {
    life++;
    const pos = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      pos[i * 3] += velocities[i].x;
      pos[i * 3 + 1] += velocities[i].y;
      pos[i * 3 + 2] += velocities[i].z;
      velocities[i].y -= 0.01;
    }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = 1 - life / 40;
    if (life < 40) requestAnimationFrame(animPts);
    else scene.remove(pts);
  }
  animPts();
}

let isDragging = false,
  lastMX = 0,
  lastMY = 0;

canvas.addEventListener("mousedown", (e) => {
  isDragging = true;
  lastMX = e.clientX;
  lastMY = e.clientY;
});
canvas.addEventListener("mousemove", (e) => {
  updateHover(e);
  if (!isDragging) return;
  const dx = e.clientX - lastMX,
    dy = e.clientY - lastMY;
  state.camAngleH -= dx * 0.005;
  state.camAngleV = Math.max(0.1, Math.min(1.4, state.camAngleV + dy * 0.005));
  lastMX = e.clientX;
  lastMY = e.clientY;
});
canvas.addEventListener("mouseup", () => (isDragging = false));
canvas.addEventListener("mouseleave", () => (isDragging = false));
canvas.addEventListener("wheel", (e) => {
  state.camRadius = Math.max(
    6,
    Math.min(40, state.camRadius + e.deltaY * 0.03),
  );
});

canvas.addEventListener("click", (e) => {
  if (!state.running) return;
  const rect = canvas.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(mouse, camera);
  const objs = collectibles.map((c) => c.children[0]);
  const hits = ray.intersectObjects(objs);
  if (hits.length > 0) {
    const idx = objs.indexOf(hits[0].object);
    if (idx >= 0) collectCoin(collectibles[idx]);
  }
});

const hoverTip = document.getElementById("hover-tip");
const raycaster = new THREE.Raycaster();
const mouse2 = new THREE.Vector2();

function updateHover(e) {
  const rect = canvas.getBoundingClientRect();
  mouse2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouse2, camera);

  const allMeshes = [];
  collectibles.forEach((c) =>
    allMeshes.push({ mesh: c.children[0], data: c.userData }),
  );
  obstacles.forEach((c) =>
    allMeshes.push({ mesh: c.children[0], data: c.userData }),
  );
  const objs = allMeshes.map((x) => x.mesh);
  const hits = raycaster.intersectObjects(objs);

  if (hits.length > 0 && state.running) {
    const hitIdx = objs.indexOf(hits[0].object);
    const data = allMeshes[hitIdx].data;
    hoverTip.textContent =
      data.type === "coin" ? "🟡 Koin +10 Poin" : "💣 BAHAYA! Hindari!";
    hoverTip.style.left = e.clientX + 14 + "px";
    hoverTip.style.top = e.clientY - 10 + "px";
    hoverTip.classList.add("show");
    canvas.style.cursor = data.type === "coin" ? "pointer" : "not-allowed";
  } else {
    hoverTip.classList.remove("show");
    canvas.style.cursor = isDragging ? "grabbing" : "crosshair";
  }
}

function handleKeyDown(e) {
  if (e.key === "r" || e.key === "R") resetCamera();
  if (e.key === " ") {
    e.preventDefault();
    togglePause();
  }
}

function resetCamera() {
  state.camAngleH = 0;
  state.camAngleV = 0.5;
  state.camRadius = 20;
}

let gameTimer = null;

window.startGame = function () {
  initEngineAudio();
  document.getElementById("overlay").classList.add("hidden");
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.level = 1;
  state.combo = 1;
  state.time = state.maxTime = 60;
  updateHUD();
};

window.togglePause = function () {
  if (!state.running) return;
  state.paused = !state.paused;
};

window.resetGame = function () {
  state.running = false;
  state.paused = false;
  state.score = 0;
  state.level = 1;
  state.combo = 1;
  state.time = 60;
  wasTurbo = false;
  car.position.set(0, 0, 0);
  car.rotation.y = 0;
  collectibles.forEach((c) => scene.remove(c));
  collectibles.length = 0;
  obstacles.forEach((c) => scene.remove(c));
  obstacles.length = 0;
  for (let i = 0; i < 6; i++) spawnCoin();
  for (let i = 0; i < 3; i++) spawnBomb();
  document.getElementById("overlay").classList.add("hidden");
  updateHUD();
  state.running = true;
};

function gameOver() {
  state.running = false;
  const ov = document.getElementById("overlay");
  ov.innerHTML = `
    <div class="overlay-logo" style="font-size:40px">GAME OVER</div>
    <div style="font-family:'Exo 2';font-size:14px;letter-spacing:4px;color:rgba(255,255,255,0.4);margin-bottom:10px">WAKTU HABIS!</div>
    <div class="overlay-score-big">${state.score}</div>
    <div class="overlay-sub" style="margin-bottom:20px">FINAL SCORE — LEVEL ${state.level}</div>
    <button class="btn btn-primary" style="font-size:14px;padding:14px 40px" onclick="resetGame()">🔄 MAIN LAGI</button>
  `;
  ov.classList.remove("hidden");
}

function collectCoin(group) {
  const idx = collectibles.indexOf(group);
  if (idx < 0) return;
  state.combo = Math.min(state.combo + 1, 8);
  state.comboTimer = 3;
  const pts = 10 * state.combo;
  state.score += pts;
  playSound("coin");
  explodeAt(group.position, 0xffcc00);
  scene.remove(group);
  collectibles.splice(idx, 1);
  showCombo(pts);
  updateHUD();
  setTimeout(spawnCoin, 1000 + Math.random() * 2000);
}

function hitBomb(group) {
  const idx = obstacles.indexOf(group);
  if (idx < 0) return;
  state.score = Math.max(0, state.score - 30);
  state.combo = 1;
  state.comboTimer = 0;
  playSound("bomb");
  explodeAt(group.position, 0xff2200);
  scene.remove(group);
  obstacles.splice(idx, 1);
  updateHUD();
  shakeCamera();
  setTimeout(spawnBomb, 2000 + Math.random() * 3000);
}

function shakeCamera() {
  let t = 0;
  const orig = camera.position.clone();
  function sh() {
    t++;
    camera.position.x += (Math.random() - 0.5) * 0.3;
    camera.position.y += (Math.random() - 0.5) * 0.2;
    if (t < 12) requestAnimationFrame(sh);
  }
  sh();
}

function showCombo(pts) {
  const el = document.getElementById("combo-popup");
  el.textContent =
    state.combo > 1 ? `x${state.combo} COMBO! +${pts}` : `+${pts}`;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}

function updateHUD() {
  document.getElementById("score-display").textContent = state.score;
  document.getElementById("level-display").textContent = state.level;
  document.getElementById("combo-display").textContent = `x${state.combo}`;
  const pct = (state.time / state.maxTime) * 100;
  const bar = document.getElementById("timer-bar");
  bar.style.width = pct + "%";
  if (pct < 30) bar.style.background = "linear-gradient(90deg,#ff4400,#ff0080)";
  else if (pct < 60)
    bar.style.background = "linear-gradient(90deg,#ffee00,#ff4400)";
  else bar.style.background = "linear-gradient(90deg,#00f5ff,#ff0080)";
}

function updateCamera() {
  if (keys["ArrowLeft"]) state.camAngleH += 0.03;
  if (keys["ArrowRight"]) state.camAngleH -= 0.03;
  if (keys["ArrowUp"]) state.camAngleV = Math.max(0.1, state.camAngleV - 0.02);
  if (keys["ArrowDown"])
    state.camAngleV = Math.min(1.4, state.camAngleV + 0.02);

  const target = car.position.clone();
  state.camTarget.lerp(target, 0.08);

  const cx =
    state.camTarget.x +
    state.camRadius * Math.sin(state.camAngleH) * Math.cos(state.camAngleV);
  const cy = state.camTarget.y + state.camRadius * Math.sin(state.camAngleV);
  const cz =
    state.camTarget.z +
    state.camRadius * Math.cos(state.camAngleH) * Math.cos(state.camAngleV);
  camera.position.set(cx, cy, cz);
  camera.lookAt(state.camTarget);
}

const ARENA = 18;
let carVelX = 0,
  carVelZ = 0;
let carRotTarget = 0;

function updateCar(dt) {
  state.turbo = keys["Shift"] || keys["ShiftLeft"] || keys["ShiftRight"];
  const speed = state.turbo ? state.speed * 2.2 : state.speed;
  let moving = false;

  if (keys["s"] || keys["S"]) {
    carVelZ -= Math.cos(car.rotation.y) * speed;
    carVelX -= Math.sin(car.rotation.y) * speed;
    moving = true;
  }
  if (keys["w"] || keys["W"]) {
    carVelZ += Math.cos(car.rotation.y) * speed * 0.6;
    carVelX += Math.sin(car.rotation.y) * speed * 0.6;
    moving = true;
  }
  if (keys["a"] || keys["A"]) {
    car.rotation.y += 0.035;
  }
  if (keys["d"] || keys["D"]) {
    car.rotation.y -= 0.035;
  }

  if (!audioReady) initEngineAudio();
  if (state.turbo && !wasTurbo) {
    playSound("turboStart");
  }
  wasTurbo = state.turbo;

  if (audioReady) {
    const vel = Math.abs(carVelX) + Math.abs(carVelZ);
    const targetFreq = 110 + vel * 90 + (state.turbo ? 40 : 0);
    engineOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(
      moving ? 0.14 : 0.0,
      audioCtx.currentTime,
      0.08,
    );
    turboOsc.frequency.setTargetAtTime(
      state.turbo ? 280 : 180,
      audioCtx.currentTime,
      0.1,
    );
    turboGain.gain.setTargetAtTime(
      state.turbo ? 0.23 : 0.0,
      audioCtx.currentTime,
      0.06,
    );
  }

  carVelX *= 0.85;
  carVelZ *= 0.85;

  car.position.x += carVelX;
  car.position.z += carVelZ;

  car.position.x = Math.max(-ARENA, Math.min(ARENA, car.position.x));
  car.position.z = Math.max(-ARENA, Math.min(ARENA, car.position.z));

  const wheelSpeed = (Math.abs(carVelX) + Math.abs(carVelZ)) * 5;
  wheels.forEach((w) => {
    w.rotation.x += wheelSpeed;
  });

  const targetScale = state.turbo ? 1.05 : 1;
  car.scale.z += (targetScale - car.scale.z) * 0.1;

  const turnL = keys["a"] || keys["A"],
    turnR = keys["d"] || keys["D"];
  car.rotation.z +=
    ((turnL ? 0.06 : turnR ? -0.06 : 0) - car.rotation.z) * 0.15;

  const spd = Math.min(
    100,
    ((Math.abs(carVelX) + Math.abs(carVelZ)) / speed) *
      100 *
      (state.turbo ? 0.5 : 1),
  );
  document.getElementById("speed-fill").style.height = Math.max(5, spd) + "%";
  document.getElementById("speed-fill").style.background = state.turbo
    ? "linear-gradient(0deg,#ff0080,#ffee00)"
    : "linear-gradient(0deg,#00f5ff,#ff0080)";
}

function checkCollisions() {
  const carPos = car.position;
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    if (carPos.distanceTo(c.position) < 1.6) collectCoin(c);
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (carPos.distanceTo(o.position) < 1.5) hitBomb(o);
  }
}

let elapsed = 0;
function animateObjects(dt) {
  elapsed += dt;
  collectibles.forEach((c) => {
    c.rotation.y += c.userData.spin;
    c.position.y = 1.2 + Math.sin(elapsed * 1.5 + c.userData.bobPhase) * 0.25;
  });
  obstacles.forEach((o) => {
    o.rotation.y += o.userData.spin;
    o.children[0].material.emissiveIntensity =
      0.3 + Math.sin(elapsed * 4) * 0.2;
  });

  if (turboFlame) {
    turboFlame.visible = state.turbo;
    if (state.turbo) {
      const segments = turboFlame.userData.segments || [];
      segments.forEach((flame, i) => {
        const scale = 0.9 + 0.45 * Math.abs(Math.sin(elapsed * 12 + i * 1.4));
        flame.scale.set(1, scale, 1);
        flame.material.opacity =
          0.35 + 0.45 * Math.abs(Math.sin(elapsed * 18 + i * 0.9));
      });
      const glow = turboFlame.userData.glow;
      if (glow) {
        glow.intensity = 1.4 + Math.abs(Math.sin(elapsed * 20)) * 1.8;
      }
    }
  }

  pointCyan.intensity = 2 + Math.sin(elapsed * 0.7) * 1;
  pointPink.intensity = 2 + Math.cos(elapsed * 0.5) * 1;
}

function checkLevel() {
  const newLevel = Math.floor(state.score / 100) + 1;
  if (newLevel > state.level) {
    state.level = newLevel;
    state.speed = 0.12 + (state.level - 1) * 0.015;
    updateHUD();
    spawnCoin();
    spawnBomb();
  }
}

let lastTime = 0;
function gameLoop(ts) {
  requestAnimationFrame(gameLoop);
  const dt = Math.min((ts - lastTime) / 1000, 0.05);
  lastTime = ts;

  if (state.running && !state.paused) {
    state.time -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }
    if (state.time <= 0) {
      state.time = 0;
      updateHUD();
      gameOver();
    } else {
      updateCar(dt);
      updateCamera();
      animateObjects(dt);
      checkCollisions();
      checkLevel();
      updateHUD();
    }
  } else {
    updateCamera();
    animateObjects(dt);
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(gameLoop);