import * as THREE from 'https://esm.sh/three@0.170.0';

const canvas = document.querySelector('#scene');
const startScreen = document.querySelector('#startScreen');
const hud = document.querySelector('#hud');
const pauseScreen = document.querySelector('#pauseScreen');
const mobileControls = document.querySelector('#mobileControls');
const ui = {
  speed: document.querySelector('#speed'), distance: document.querySelector('#distance'),
  gear: document.querySelector('#gear'), rpm: document.querySelector('#rpm'),
  fill: document.querySelector('#speedFill'), driveState: document.querySelector('#driveState'),
  cameraMode: document.querySelector('#cameraMode'), status: document.querySelector('#statusText'),
  toast: document.querySelector('#toast'),
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#91afb1');
scene.fog = new THREE.FogExp2('#aeb8a4', 0.00165);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 2500);
camera.position.set(0, 5, 12);

scene.add(new THREE.HemisphereLight('#e4f0e7', '#596343', 2.0));
const sun = new THREE.DirectionalLight('#fff0ca', 3.1);
sun.position.set(-110, 155, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -85; sun.shadow.camera.right = 85;
sun.shadow.camera.top = 100; sun.shadow.camera.bottom = -85;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 360;
sun.shadow.bias = -0.00018;
scene.add(sun);

const mats = {
  grass: new THREE.MeshStandardMaterial({ color: '#627b4c', roughness: 1 }),
  asphalt: new THREE.MeshStandardMaterial({ color: '#343a38', roughness: 0.96 }),
  edge: new THREE.MeshStandardMaterial({ color: '#c8c3ac', roughness: 0.9 }),
  line: new THREE.MeshStandardMaterial({ color: '#e7dfc6', roughness: 0.85 }),
  tree: ['#425a38', '#536b40', '#67784a'].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 })),
  trunk: new THREE.MeshStandardMaterial({ color: '#574a37', roughness: 1 }),
  mountain: ['#708170', '#87907b', '#9d9b7e'].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 })),
  rock: new THREE.MeshStandardMaterial({ color: '#817f6e', roughness: 1 }),
};

const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 32000), mats.grass);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.26, -14500);
ground.receiveShadow = true;
scene.add(ground);

const roadCenter = z => 20 * Math.sin(z * 0.00062) + 9 * Math.sin(z * 0.00175 + 0.65) + 4 * Math.sin(z * 0.0031);
const roadCurve = new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => {
  const z = 240 - i * 1050;
  return new THREE.Vector3(roadCenter(z), 0, z);
}));

function makeRoad() {
  const positions = [], indices = [], edgePositions = [], dashPositions = [];
  const samples = 700, halfWidth = 6.3;
  for (let i = 0; i <= samples; i++) {
    const z = 450 - i * 42;
    const x = roadCenter(z);
    const dx = roadCenter(z - 1) - roadCenter(z + 1);
    const n = new THREE.Vector2(1, dx / 2).normalize();
    for (const side of [-1, 1]) {
      const px = x + n.x * side * halfWidth;
      const pz = z + n.y * side * halfWidth;
      positions.push(px, -0.17, pz);
      edgePositions.push(px + n.x * side * 0.19, -0.155, pz + n.y * side * 0.19);
    }
    if (i < samples) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      const dash = ((i * 42) % 58) < 27;
      if (dash) {
        const z2 = z - 20;
        const x2 = roadCenter(z2);
        dashPositions.push(x - 0.075, -0.145, z, x + 0.075, -0.145, z, x2 + 0.075, -0.145, z2, x2 - 0.075, -0.145, z2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const road = new THREE.Mesh(geo, mats.asphalt);
  road.receiveShadow = true; scene.add(road);
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
  const edgeIndices = [];
  for (let i = 0; i < samples; i++) edgeIndices.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  edgeGeo.setIndex(edgeIndices);
  const edgeLines = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: '#d3cfba', transparent: true, opacity: 0.68 }));
  scene.add(edgeLines);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(dashPositions, 3));
  const centerMarks = new THREE.Mesh(lineGeo, mats.line);
  const dashIndices = [];
  for (let i = 0; i < dashPositions.length / 12; i++) {
    const base = i * 4;
    dashIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  centerMarks.geometry.setIndex(dashIndices);
  centerMarks.material = new THREE.MeshStandardMaterial({ color: '#d5d0bb', roughness: 0.8, side: THREE.DoubleSide });
  scene.add(centerMarks);
  return { edgePositions };
}
const road = makeRoad();

// Low-detail rolling hills make a broad, quiet horizon without heavy assets.
for (let i = 0; i < 18; i++) {
  const side = i % 2 ? 1 : -1;
  const z = -210 - Math.floor(i / 2) * 470;
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 13), new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? '#74865b' : '#829064', roughness: 1 }));
  hill.scale.set(100 + (i % 4) * 32, 18 + (i % 5) * 5, 150 + (i % 3) * 28);
  hill.position.set(side * (125 + (i % 4) * 32), -2, z);
  hill.receiveShadow = true; scene.add(hill);
}
for (let i = 0; i < 16; i++) {
  const z = -450 - i * 1050;
  const side = i % 2 ? 1 : -1;
  const mountain = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), mats.mountain[i % mats.mountain.length]);
  const scale = 100 + (i % 4) * 38;
  mountain.scale.set(scale, scale * 0.72, scale * 0.7);
  mountain.position.set(side * (300 + (i % 5) * 90), 29, z);
  mountain.rotation.y = i * 0.74;
  scene.add(mountain);
}

function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const random = seeded(72108);
const treeGeo = new THREE.ConeGeometry(1, 2.4, 7);
const trunkGeo = new THREE.CylinderGeometry(0.15, 0.21, 1.1, 6);
const trees = new THREE.Group();
for (let i = 0; i < 410; i++) {
  const z = 370 - random() * 17600;
  const side = random() > 0.5 ? 1 : -1;
  const distance = 12 + random() * 75;
  const x = roadCenter(z) + side * distance;
  const height = 3.2 + random() * 7.5;
  const trunk = new THREE.Mesh(trunkGeo, mats.trunk);
  trunk.position.set(x, height * 0.18, z); trunk.scale.setScalar(0.72 + random() * 0.65);
  const crown = new THREE.Mesh(treeGeo, mats.tree[Math.floor(random() * mats.tree.length)]);
  crown.position.set(x, height * 0.73, z); crown.scale.set(1.1 + random() * 1.4, height / 2.4, 1.1 + random() * 1.4);
  trunk.castShadow = crown.castShadow = true; trees.add(trunk, crown);
}
scene.add(trees);

const car = new THREE.Group();
const shell = new THREE.Group(); car.add(shell);
const redPaint = new THREE.MeshPhysicalMaterial({ color: '#a81917', metalness: 0.52, roughness: 0.27, clearcoat: 0.9, clearcoatRoughness: 0.2 });
const darkPaint = new THREE.MeshStandardMaterial({ color: '#171d1d', metalness: 0.32, roughness: 0.35 });
const glass = new THREE.MeshPhysicalMaterial({ color: '#627875', metalness: 0.2, roughness: 0.2, transparent: true, opacity: 0.83, clearcoat: 0.7 });
const rubber = new THREE.MeshStandardMaterial({ color: '#111312', roughness: 0.92 });
const rim = new THREE.MeshStandardMaterial({ color: '#a5aaa2', metalness: 0.8, roughness: 0.24 });
const lamp = new THREE.MeshStandardMaterial({ color: '#ffe7ac', emissive: '#f4c56a', emissiveIntensity: 1.4 });
const tail = new THREE.MeshStandardMaterial({ color: '#771510', emissive: '#fd2518', emissiveIntensity: 0.5 });
function carPart(geometry, material, position, scale, parent = shell) {
  const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.scale.set(...scale); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
carPart(new THREE.BoxGeometry(1, 1, 1), redPaint, [0, 0.83, 0], [2.05, 0.55, 4.55]);
carPart(new THREE.BoxGeometry(1, 1, 1), redPaint, [0, 1.18, -0.35], [1.88, 0.38, 3.45]);
carPart(new THREE.BoxGeometry(1, 1, 1), glass, [0, 1.53, -0.32], [1.56, 0.55, 2.12]);
carPart(new THREE.BoxGeometry(1, 1, 1), darkPaint, [0, 1.18, -2.18], [2.03, 0.18, 0.14]);
carPart(new THREE.BoxGeometry(1, 1, 1), darkPaint, [0, 0.56, 2.18], [1.88, 0.2, 0.23]);
for (const side of [-1, 1]) {
  carPart(new THREE.BoxGeometry(0.26, 0.16, 0.12), lamp, [side * 0.72, 0.95, -2.31], [1, 1, 1]);
  carPart(new THREE.BoxGeometry(0.3, 0.15, 0.1), tail, [side * 0.73, 0.94, 2.31], [1, 1, 1]);
}
const wheels = [];
for (const x of [-0.99, 0.99]) for (const z of [-1.45, 1.5]) {
  const pivot = new THREE.Group(); pivot.position.set(x, 0.47, z); shell.add(pivot);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 24), rubber);
  tire.rotation.z = Math.PI / 2; tire.castShadow = true; pivot.add(tire);
  for (const side of [-1, 1]) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.315, 12), rim);
    hub.rotation.z = Math.PI / 2; hub.position.x = side * 0.02; pivot.add(hub);
  }
  wheels.push({ pivot, front: z < 0 });
}
scene.add(car);

// Small roadside stones, placed deterministically along the route.
const rocks = new THREE.Group();
for (let i = 0; i < 125; i++) {
  const z = 150 - random() * 14000; const side = random() > .5 ? 1 : -1;
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + random() * 1.5, 0), mats.rock);
  stone.scale.y = 0.35 + random() * 0.5;
  stone.position.set(roadCenter(z) + side * (8 + random() * 35), -0.15, z);
  stone.rotation.set(random(), random() * 3, random()); stone.castShadow = true; rocks.add(stone);
}
scene.add(rocks);

const clouds = new THREE.Group();
const cloudMat = new THREE.MeshStandardMaterial({ color: '#e7e7d9', roughness: 1, transparent: true, opacity: 0.68 });
for (let i = 0; i < 26; i++) {
  const cloud = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cloudMat);
  cloud.scale.set(18 + random() * 32, 2 + random() * 4, 7 + random() * 9);
  cloud.position.set((random() - .5) * 700, 68 + random() * 35, -random() * 17500);
  clouds.add(cloud);
}
scene.add(clouds);

const state = { started: false, paused: false, speed: 0, distance: 0, lane: 0, steer: 0, heading: 0, cameraIndex: 0, handbrake: false };
const cameraModes = ['CHASE', 'HOOD'];
const keys = new Set();
const touch = { left: false, right: false, accelerate: false, brake: false, handbrake: false };
let toastTimer = 0;
function toast(message) { ui.toast.textContent = message; ui.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1500); }
function isDown(...codes) { return codes.some(code => keys.has(code)); }
function isMobile() { return matchMedia('(pointer: coarse)').matches || window.innerWidth < 700; }

function startDrive() {
  state.started = true; state.paused = false;
  document.querySelector('#loadingScreen').classList.remove('hidden');
  setTimeout(() => {
    document.querySelector('#loadingScreen').classList.add('hidden');
    startScreen.classList.add('hidden'); hud.classList.remove('hidden');
    mobileControls.classList.toggle('hidden', !isMobile());
    ui.status.textContent = 'ON THE ROAD';
    toast('GOOD MORNING. TAKE IT EASY.');
    canvas.focus?.();
  }, 700);
}
function pauseGame() {
  if (!state.started) return;
  state.paused = true; pauseScreen.classList.remove('hidden'); ui.status.textContent = 'PAUSED';
}
function resumeGame() { state.paused = false; pauseScreen.classList.add('hidden'); ui.status.textContent = 'ON THE ROAD'; }
function resetCar() { state.speed = 0; state.lane = 0; state.steer = 0; state.heading = 0; toast('BACK ON THE ROAD'); }
function changeCamera() { state.cameraIndex = (state.cameraIndex + 1) % cameraModes.length; ui.cameraMode.textContent = cameraModes[state.cameraIndex]; toast(`${cameraModes[state.cameraIndex]} CAMERA`); }

document.querySelector('#playBtn').addEventListener('click', startDrive);
document.querySelector('#pauseBtn').addEventListener('click', pauseGame);
document.querySelector('#hudPause').addEventListener('click', pauseGame);
document.querySelector('#resumeBtn').addEventListener('click', resumeGame);
document.querySelector('#resetBtn').addEventListener('click', () => { resetCar(); resumeGame(); });
window.addEventListener('keydown', event => {
  const code = event.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
  keys.add(code);
  if (code === 'Escape') state.paused ? resumeGame() : pauseGame();
  if (code === 'KeyC' && !event.repeat) changeCamera();
  if (code === 'KeyR' && !event.repeat) resetCar();
  if (code === 'Enter' && !state.started) startDrive();
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && state.started && !state.paused) pauseGame(); });
for (const button of document.querySelectorAll('[data-control]')) {
  const control = button.dataset.control;
  const down = event => { event.preventDefault(); touch[control] = true; button.classList.add('pressed'); button.setPointerCapture?.(event.pointerId); };
  const up = event => { event.preventDefault(); touch[control] = false; button.classList.remove('pressed'); };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up); button.addEventListener('pointercancel', up); button.addEventListener('lostpointercapture', up);
}

const lookTarget = new THREE.Vector3();
const desiredCamera = new THREE.Vector3();
const cameraLook = new THREE.Vector3();
const clock = new THREE.Clock();
function smooth(current, target, amount) { return current + (target - current) * amount; }
function updateDrive(dt) {
  if (!state.started || state.paused) return;
  const accelerate = isDown('KeyW', 'ArrowUp') || touch.accelerate;
  const brake = isDown('KeyS', 'ArrowDown') || touch.brake;
  const steerInput = (isDown('KeyD', 'ArrowRight') || touch.right ? 1 : 0) - (isDown('KeyA', 'ArrowLeft') || touch.left ? 1 : 0);
  state.handbrake = isDown('Space') || touch.handbrake;
  if (accelerate) state.speed += (state.speed < 0 ? 30 : 19) * dt;
  else if (brake) state.speed -= (state.speed > 0 ? 39 : 9) * dt;
  else state.speed *= Math.pow(0.982, dt * 60);
  state.speed = THREE.MathUtils.clamp(state.speed, -15, 62);
  if (state.handbrake) state.speed *= Math.pow(0.982, dt * 60);
  const steerScale = THREE.MathUtils.clamp(Math.abs(state.speed) / 23, 0.18, 1);
  state.steer = smooth(state.steer, steerInput, Math.min(1, dt * 6));
  state.heading = smooth(state.heading, -state.steer * 0.16 * steerScale, Math.min(1, dt * 2.4));
  state.lane += state.steer * steerScale * Math.max(Math.abs(state.speed), 2) * dt * 0.58;
  state.lane *= Math.pow(state.handbrake ? 0.997 : 0.988, dt * 60);
  state.lane = THREE.MathUtils.clamp(state.lane, -26, 26);
  const forward = Math.max(0, state.speed);
  state.distance += forward * dt / 1000;
  const z = -state.distance * 1000;
  const center = roadCenter(z);
  const tangent = Math.atan2(roadCenter(z - 6) - roadCenter(z + 6), 12);
  car.position.set(center + state.lane, 0.025 + Math.sin(clock.elapsedTime * 11) * Math.min(forward / 600, 0.025), z);
  car.rotation.y = tangent + state.heading;
  shell.rotation.z = smooth(shell.rotation.z, -state.steer * 0.035 * steerScale, dt * 3);
  shell.rotation.x = smooth(shell.rotation.x, (accelerate ? -0.018 : brake ? 0.025 : 0) * Math.min(forward / 30, 1), dt * 2);
  for (const wheel of wheels) {
    wheel.pivot.rotation.x -= state.speed * dt / 0.46;
    wheel.pivot.rotation.y = wheel.front ? state.steer * steerScale * 0.28 : 0;
  }
  const isReverse = state.speed < -0.6;
  const cameraMode = cameraModes[state.cameraIndex];
  if (cameraMode === 'HOOD') {
    desiredCamera.set(car.position.x, car.position.y + 1.62, car.position.z - 0.7);
    lookTarget.set(car.position.x + Math.sin(tangent + state.heading) * 4, car.position.y + 1.35, car.position.z - 22);
  } else {
    const behind = 8.5 + Math.min(forward / 14, 2.8);
    desiredCamera.set(car.position.x - Math.sin(tangent + state.heading) * 2.0, car.position.y + 4.1 + Math.min(forward / 55, .7), car.position.z + behind);
    lookTarget.set(car.position.x + Math.sin(tangent + state.heading) * 4, car.position.y + 0.8, car.position.z - 9);
  }
  camera.position.lerp(desiredCamera, 1 - Math.exp(-dt * (cameraMode === 'HOOD' ? 6 : 3.2)));
  cameraLook.lerp(lookTarget, 1 - Math.exp(-dt * 4.2));
  camera.lookAt(cameraLook);
  const speedKmh = Math.round(Math.abs(state.speed) * 3.6);
  ui.speed.textContent = String(speedKmh).padStart(3, '0');
  ui.distance.textContent = state.distance.toFixed(2);
  ui.gear.textContent = isReverse ? 'R' : forward < 1 ? 'N' : String(Math.min(6, Math.ceil(forward / 10.5)));
  ui.rpm.textContent = (0.8 + Math.min(forward / 10, 6.8) + (accelerate ? 0.5 : 0)).toFixed(1);
  ui.fill.style.width = `${Math.min(speedKmh / 220, 1) * 100}%`;
  ui.driveState.textContent = state.handbrake ? 'SLIDE' : isReverse ? 'REVERSE' : forward < 2 ? 'IDLE' : forward > 40 ? 'PUSHING' : 'CRUISE';
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  updateDrive(dt);
  if (state.started && !state.paused) {
    const z = car.position.z;
    const shift = roadCenter(z) - camera.position.x;
    sun.position.x = camera.position.x - 110;
    // The scene is deliberately wide; shadows stay centered near the moving car.
    sun.target.position.set(car.position.x, 0, z - 45);
    sun.target.updateMatrixWorld();
    const targetExposure = state.speed > 35 ? 1.22 : 1.15;
    renderer.toneMappingExposure = smooth(renderer.toneMappingExposure, targetExposure, 0.015);
    void shift;
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = window.innerWidth < 700 ? 63 : 58;
  camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.25 : 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (state.started && isMobile()) mobileControls.classList.remove('hidden');
});

