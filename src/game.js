import * as THREE from 'https://esm.sh/three@0.170.0';

const canvas = document.querySelector('#scene');
const startScreen = document.querySelector('#startScreen');
const hud = document.querySelector('#hud');
const pauseScreen = document.querySelector('#pauseScreen');
const crashScreen = document.querySelector('#crashScreen');
const mobileControls = document.querySelector('#mobileControls');
const ui = {
  speed: document.querySelector('#speed'), distance: document.querySelector('#distance'),
  gear: document.querySelector('#gear'), rpm: document.querySelector('#rpm'),
  fill: document.querySelector('#speedFill'), driveState: document.querySelector('#driveState'),
  cameraMode: document.querySelector('#cameraMode'), status: document.querySelector('#statusText'),
  toast: document.querySelector('#toast'), healthText: document.querySelector('#healthText'),
  healthFill: document.querySelector('#healthFill'), impact: document.querySelector('#impactFlash'),
  modeText: document.querySelector('#modeText'), liveScore: document.querySelector('#liveScore'),
  leaderboard: document.querySelector('#leaderboardList'), personalBest: document.querySelector('#personalBest'),
  levelStatus: document.querySelector('#levelStatus'), weatherStatus: document.querySelector('#weatherStatus'),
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

// Fixed route seed makes every run feel familiar and keeps scenery reproducible.
const routeRandom = seeded(982145);
const routePoints = [{ z: 620, x: 0 }];
let routeX = 0, routeHeading = 0;
for (let i = 1; i < 106; i++) {
  if (i % 3 === 1) routeHeading = (routeRandom() - 0.5) * 0.62;
  routeX += Math.tan(routeHeading) * 320;
  if (routeX > 112) { routeX = 112; routeHeading = -Math.abs(routeHeading) * 0.72; }
  if (routeX < -112) { routeX = -112; routeHeading = Math.abs(routeHeading) * 0.72; }
  routePoints.push({ z: 620 - i * 320, x: routeX });
}
function roadCenter(z) {
  const u = THREE.MathUtils.clamp((620 - z) / 320, 0, routePoints.length - 1.000001);
  const i = Math.floor(u), t = u - i;
  const p0 = routePoints[Math.max(0, i - 1)].x, p1 = routePoints[i].x;
  const p2 = routePoints[Math.min(routePoints.length - 1, i + 1)].x;
  const p3 = routePoints[Math.min(routePoints.length - 1, i + 2)].x;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}
const roadExits = Array.from({ length: 11 }, (_, i) => {
  const startZ = -850 - i * 2500 - routeRandom() * 620;
  const length = 520 + routeRandom() * 420;
  const exit = { id: i + 1, startZ, endZ: startZ - length, length, side: routeRandom() > 0.5 ? 1 : -1, spread: 38 + routeRandom() * 19 };
  exit.center = z => roadCenter(z) + exit.side * exit.spread * Math.sin(Math.PI * THREE.MathUtils.clamp((exit.startZ - z) / exit.length, 0, 1));
  return exit;
});
const terrainHeight = (x, z) => {
  const waves = Math.sin(x * 0.006 + z * 0.0011) * 8 + Math.cos(z * 0.0017 - x * 0.004) * 7 + Math.sin(x * 0.014 + z * 0.003) * 2.2;
  let distanceFromRoad = Math.abs(x - roadCenter(z));
  for (const exit of roadExits) if (z <= exit.startZ && z >= exit.endZ) distanceFromRoad = Math.min(distanceFromRoad, Math.abs(x - exit.center(z)));
  const fade = THREE.MathUtils.smoothstep(distanceFromRoad, 10, 54);
  return waves * fade;
};

function makeTerrain() {
  const xSteps = 62, zSteps = 760, xMin = -1300, xMax = 1300, zMax = 700, zMin = -31100;
  const positions = [], colors = [], indices = [];
  const low = new THREE.Color('#5c7147'), high = new THREE.Color('#92936b');
  for (let zi = 0; zi <= zSteps; zi++) {
    const z = zMax + (zMin - zMax) * zi / zSteps;
    for (let xi = 0; xi <= xSteps; xi++) {
      const x = xMin + (xMax - xMin) * xi / xSteps;
      const y = terrainHeight(x, z) - 0.18;
      positions.push(x, y, z);
      const variation = THREE.MathUtils.clamp((y + 14) / 32 + Math.sin(x * 0.015 + z * 0.006) * 0.08, 0, 1);
      const color = low.clone().lerp(high, variation);
      colors.push(color.r, color.g, color.b);
      if (zi < zSteps && xi < xSteps) {
        const a = zi * (xSteps + 1) + xi, b = a + xSteps + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; scene.add(mesh);
}
makeTerrain();

const sky = new THREE.Mesh(new THREE.SphereGeometry(1850, 32, 18), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vWorld; void main(){ vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'varying vec3 vWorld; void main(){ float h = normalize(vWorld).y; vec3 horizon = vec3(0.78,0.79,0.68); vec3 zenith = vec3(0.25,0.39,0.47); float t = smoothstep(-0.10,0.70,h); vec3 sky = mix(horizon,zenith,t); float warm = exp(-pow((h-0.12)*7.0,2.0)); sky += vec3(0.12,0.065,0.022)*warm; gl_FragColor = vec4(sky,1.0); }',
}));
scene.add(sky);

function makeRoad() {
  const positions = [], indices = [], edgePositions = [], dividerA = [], dividerB = [];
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
    dividerA.push(x - n.x * 0.19, -0.142, z - n.y * 0.19);
    dividerB.push(x + n.x * 0.19, -0.142, z + n.y * 0.19);
    if (i < samples) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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
  const dividerMaterial = new THREE.LineBasicMaterial({ color: '#e6c65c', linewidth: 2 });
  for (const stripe of [dividerA, dividerB]) {
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripe, 3));
    scene.add(new THREE.Line(lineGeo, dividerMaterial));
  }
  return { edgePositions };
}
const road = makeRoad();

for (const exit of roadExits) {
  const positions = [], edgePositions = [], edgeIndices = [], roadIndices = [], dividerA = [], dividerB = [];
  const steps = Math.ceil(exit.length / 8), halfWidth = 4.7;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps, z = exit.startZ - exit.length * t, x = exit.center(z);
    const dx = exit.center(z - 1) - exit.center(z + 1);
    const normal = new THREE.Vector2(1, dx / 2).normalize();
    for (const side of [-1, 1]) {
      const px = x + normal.x * side * halfWidth;
      const pz = z + normal.y * side * halfWidth;
      positions.push(px, -0.158, pz);
      edgePositions.push(px + normal.x * side * 0.14, -0.145, pz + normal.y * side * 0.14);
    }
    dividerA.push(x - normal.x * 0.16, -0.136, z - normal.y * 0.16);
    dividerB.push(x + normal.x * 0.16, -0.136, z + normal.y * 0.16);
    if (j < steps) {
      const a = j * 2;
      roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      edgeIndices.push(a, a + 2, a + 1, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.setIndex(roadIndices); geo.computeVertexNormals();
  const branch = new THREE.Mesh(geo, mats.asphalt); branch.receiveShadow = true; scene.add(branch);
  const edgeGeo = new THREE.BufferGeometry(); edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3)); edgeGeo.setIndex(edgeIndices);
  scene.add(new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: '#dfdac8', transparent: true, opacity: 0.62 })));
  for (const stripe of [dividerA, dividerB]) {
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripe, 3));
    scene.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#e6c65c' })));
  }
  const boardCanvas = document.createElement('canvas'); boardCanvas.width = 384; boardCanvas.height = 128;
  const context = boardCanvas.getContext('2d');
  context.fillStyle = '#24473b'; context.fillRect(0, 0, 384, 128);
  context.strokeStyle = '#dbe4c4'; context.lineWidth = 5; context.strokeRect(5, 5, 374, 118);
  context.fillStyle = '#f1efd9'; context.font = 'bold 42px monospace'; context.fillText(`EXIT ${String(exit.id).padStart(2, '0')}`, 22, 58);
  context.font = 'bold 48px monospace'; context.fillStyle = '#d7f56a'; context.fillText(exit.side > 0 ? '→' : '←', 267, 103);
  const signTexture = new THREE.CanvasTexture(boardCanvas); signTexture.colorSpace = THREE.SRGBColorSpace;
  const signMaterial = new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide });
  const sign = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.15, 6), mats.trunk);
  post.position.y = 1.55; sign.add(post);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 1.12), signMaterial);
  board.position.set(0, 3.08, 0); sign.add(board);
  sign.position.set(roadCenter(exit.startZ + 84) + exit.side * 9, terrainHeight(roadCenter(exit.startZ + 84) + exit.side * 9, exit.startZ + 84), exit.startZ + 84);
  scene.add(sign);
}

// Rain leaves irregular reflective patches on the driving surface.
const puddleGeometry = new THREE.PlaneGeometry(1, 1);
const puddleMaterial = new THREE.MeshPhysicalMaterial({ color: '#536b70', roughness: .09, metalness: .14, clearcoat: 1, clearcoatRoughness: .08, transparent: true, opacity: .56, depthWrite: false });
const puddles = new THREE.InstancedMesh(puddleGeometry, puddleMaterial, 420);
const puddleTransform = new THREE.Object3D();
const puddleRandom = seeded(74129);
for (let i = 0; i < 420; i++) {
  const z = 390 - puddleRandom() * 28000;
  const side = puddleRandom() > .5 ? 1 : -1;
  puddleTransform.position.set(roadCenter(z) + side * (.45 + puddleRandom() * 4.2), -.145, z);
  puddleTransform.rotation.set(-Math.PI / 2, (puddleRandom() - .5) * .3, 0);
  puddleTransform.scale.set(.45 + puddleRandom() * 2.8, .35 + puddleRandom() * 1.4, 1);
  puddleTransform.updateMatrix(); puddles.setMatrixAt(i, puddleTransform.matrix);
}
puddles.visible = false; scene.add(puddles);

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
const treeCount = 560;
const trees = new THREE.Group();
const treeTrunks = new THREE.InstancedMesh(trunkGeo, mats.trunk, treeCount);
const treeCrowns = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), treeCount);
const treeTransform = new THREE.Object3D();
const treePalette = ['#425a38', '#536b40', '#67784a'].map(color => new THREE.Color(color));
for (let i = 0; i < treeCount; i++) {
  const z = 370 - random() * 17600;
  const side = random() > 0.5 ? 1 : -1;
  const distance = 12 + random() * 75;
  const x = roadCenter(z) + side * distance;
  const height = 3.2 + random() * 7.5;
  const baseY = terrainHeight(x, z);
  treeTransform.position.set(x, baseY + height * 0.18, z);
  treeTransform.rotation.set(0, random() * Math.PI * 2, 0);
  treeTransform.scale.setScalar(0.72 + random() * 0.65);
  treeTransform.updateMatrix(); treeTrunks.setMatrixAt(i, treeTransform.matrix);
  treeTransform.position.set(x, baseY + height * 0.73, z);
  treeTransform.scale.set(1.1 + random() * 1.4, height / 2.4, 1.1 + random() * 1.4);
  treeTransform.updateMatrix(); treeCrowns.setMatrixAt(i, treeTransform.matrix);
  treeCrowns.setColorAt(i, treePalette[Math.floor(random() * treePalette.length)]);
}
treeTrunks.castShadow = treeCrowns.castShadow = true;
trees.add(treeTrunks, treeCrowns);
scene.add(trees);

const shrubs = new THREE.Group();
const shrubGeo = new THREE.IcosahedronGeometry(1, 1);
const shrubCount = 420;
const shrubMesh = new THREE.InstancedMesh(shrubGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), shrubCount);
const shrubPalette = ['#687a49', '#7c8750', '#4f6942'].map(color => new THREE.Color(color));
const shrubTransform = new THREE.Object3D();
for (let i = 0; i < shrubCount; i++) {
  const z = 400 - random() * 19400, side = random() > 0.5 ? 1 : -1;
  const x = roadCenter(z) + side * (8 + random() * 86);
  shrubTransform.scale.set(0.7 + random() * 2.4, 0.5 + random() * 1.1, 0.8 + random() * 2.6);
  shrubTransform.position.set(x, terrainHeight(x, z) + shrubTransform.scale.y * 0.65, z);
  shrubTransform.rotation.set(random() * 0.3, random() * Math.PI, random() * 0.3);
  shrubTransform.updateMatrix(); shrubMesh.setMatrixAt(i, shrubTransform.matrix);
  shrubMesh.setColorAt(i, shrubPalette[Math.floor(random() * shrubPalette.length)]);
}
shrubs.add(shrubMesh);
scene.add(shrubs);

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

// Soft contact shadows add weight without the cost of a full-screen AO pass.
const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 128;
const shadowContext = shadowCanvas.getContext('2d');
const shadowGradient = shadowContext.createRadialGradient(64, 64, 8, 64, 64, 62);
shadowGradient.addColorStop(0, 'rgba(10,14,12,.56)'); shadowGradient.addColorStop(.42, 'rgba(10,14,12,.28)'); shadowGradient.addColorStop(1, 'rgba(10,14,12,0)');
shadowContext.fillStyle = shadowGradient; shadowContext.fillRect(0, 0, 128, 128);
const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
function addContactShadow(parent, width, length) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: .76 }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = -.12; parent.add(mesh); return mesh;
}
addContactShadow(car, 3.5, 5.6);

function makeTrafficCar(color) {
  const vehicle = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.38, roughness: 0.32, clearcoat: 0.7 });
  const windowMaterial = new THREE.MeshPhysicalMaterial({ color: '#45534e', metalness: 0.1, roughness: 0.22, transparent: true, opacity: 0.82 });
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: '#171918', roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.55, 4.15), paint);
  body.position.y = 0.78; body.castShadow = true; vehicle.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.58, 2.1), windowMaterial);
  cabin.position.set(0, 1.28, -0.18); cabin.castShadow = true; vehicle.add(cabin);
  for (const x of [-0.96, 0.96]) for (const z of [-1.34, 1.34]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 16), wheelMaterial);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.42, z); wheel.castShadow = true; vehicle.add(wheel);
  }
  const lightMaterial = new THREE.MeshStandardMaterial({ color: '#f8e1aa', emissive: '#c98238', emissiveIntensity: 0.65 });
  for (const x of [-0.64, 0.64]) {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.08), lightMaterial);
    headlight.position.set(x, 0.9, -2.1); vehicle.add(headlight);
  }
  return vehicle;
}
const trafficColors = ['#d7d0bf', '#354c4d', '#d29b56', '#717f6a', '#6d3330', '#c5c9c1'];
const traffic = Array.from({ length: 14 }, (_, i) => {
  const group = makeTrafficCar(trafficColors[i % trafficColors.length]);
  const direction = i % 2 === 0 ? -1 : 1;
  const ordinal = Math.floor(i / 2);
  const startZ = direction < 0 ? -145 - ordinal * 230 : -410 - ordinal * 270;
  const laneOffset = direction < 0 ? 2.25 + (ordinal % 3 - 1) * 0.18 : -2.25 + (ordinal % 3 - 1) * 0.18;
  const item = { group, startZ, z: startZ, laneOffset, speed: 11 + random() * 10, direction };
  group.position.set(roadCenter(startZ) + laneOffset, 0, startZ);
  scene.add(group);
  return item;
});

function makePoliceCar() {
  const group = makeTrafficCar('#101719');
  const white = new THREE.MeshStandardMaterial({ color: '#e4e3d8', metalness: 0.15, roughness: 0.48 });
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 1.12), white);
    door.position.set(side * 0.985, 0.83, 0.16); door.castShadow = true; group.add(door);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: '#161919', roughness: 0.4 }));
  bar.position.set(0, 1.61, -0.2); group.add(bar);
  const redSiren = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.21), new THREE.MeshStandardMaterial({ color: '#ff3026', emissive: '#ff1b10', emissiveIntensity: 0.2 }));
  const blueSiren = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.21), new THREE.MeshStandardMaterial({ color: '#268cff', emissive: '#0878ff', emissiveIntensity: 0.2 }));
  redSiren.position.set(-0.25, 1.69, -0.2); blueSiren.position.set(0.25, 1.69, -0.2);
  group.add(redSiren, blueSiren);
  return { group, sirens: [redSiren.material, blueSiren.material] };
}
const policeCars = [
  { ...makePoliceCar(), role: 'front', offset: 82, laneOffset: 1.65, pincer: 0, z: -114, pulse: 0.1 },
  { ...makePoliceCar(), role: 'front', offset: 178, laneOffset: -3.2, pincer: -2.7, z: -232, pulse: 1.5 },
  { ...makePoliceCar(), role: 'behind', offset: 64, laneOffset: -1.65, pincer: 1.2, z: 116, pulse: 2.8 },
  { ...makePoliceCar(), role: 'behind', offset: 148, laneOffset: 3.2, pincer: -3.1, z: 211, pulse: 4.2 },
];
for (const police of policeCars) { police.group.visible = false; scene.add(police.group); police.shadow = addContactShadow(police.group, 3.5, 5.6); }

// Small roadside stones, placed deterministically along the route.
const rocks = new THREE.Group();
const rockCount = 180;
const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mats.rock, rockCount);
const rockTransform = new THREE.Object3D();
for (let i = 0; i < rockCount; i++) {
  const z = 150 - random() * 14000; const side = random() > .5 ? 1 : -1;
  const x = roadCenter(z) + side * (8 + random() * 35);
  const size = 0.7 + random() * 1.5;
  rockTransform.position.set(x, terrainHeight(x, z) + 0.05, z);
  rockTransform.rotation.set(random(), random() * 3, random());
  rockTransform.scale.set(size, size * (0.35 + random() * 0.5), size);
  rockTransform.updateMatrix(); rockMesh.setMatrixAt(i, rockTransform.matrix);
}
rockMesh.castShadow = true; rocks.add(rockMesh);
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

const laneHome = 2.25;
const state = { started: false, paused: false, immobilized: false, pursuit: false, activeBranch: null, speed: 0, distance: 0, positionZ: 0, lane: laneHome, steer: 0, heading: 0, cameraIndex: 0, handbrake: false, health: 100, collisionCooldown: 0, hitFlash: 0, maxSpeedKmh: 0, pursuitTime: 0, runRecorded: false, visualLevel: 7, rain: false };
const rainCount = window.innerWidth < 700 ? 260 : 620;
const rainPositions = new Float32Array(rainCount * 6);
const rainGeometry = new THREE.BufferGeometry(); rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: '#c9d9df', transparent: true, opacity: .32 }));
rain.visible = false; scene.add(rain);
const rainRandom = seeded(3117);
for (let i = 0; i < rainCount; i++) {
  const n = i * 6; rainPositions[n] = (rainRandom() - .5) * 54; rainPositions[n + 1] = rainRandom() * 32; rainPositions[n + 2] = -rainRandom() * 72;
  rainPositions[n + 3] = rainPositions[n] - .12; rainPositions[n + 4] = rainPositions[n + 1] - 1.1; rainPositions[n + 5] = rainPositions[n + 2] - .28;
}
rainGeometry.attributes.position.needsUpdate = true; rainGeometry.computeBoundingSphere();
function setVisualLevel(level) {
  state.visualLevel = THREE.MathUtils.clamp(level, 0, 9);
  ui.levelStatus.textContent = `LEVEL ${state.visualLevel}`;
  // Higher levels bring in richer atmosphere and weather; controls remain responsive on low-end devices.
  renderer.toneMappingExposure = 1.08 + state.visualLevel * .012;
  scene.fog.density = .00135 + state.visualLevel * .000045;
  sun.intensity = 2.65 + state.visualLevel * .055;
  rain.visible = state.rain && state.visualLevel >= 4;
  puddles.visible = state.rain && state.visualLevel >= 5;
  toast(`VISUAL LEVEL ${state.visualLevel}`);
}
function toggleWeather() {
  state.rain = !state.rain; rain.visible = state.rain && state.visualLevel >= 4;
  puddles.visible = state.rain && state.visualLevel >= 5;
  mats.asphalt.roughness = state.rain ? .38 : .96;
  mats.asphalt.color.set(state.rain ? '#202b2d' : '#343a38');
  ui.weatherStatus.textContent = state.rain ? 'RAIN' : 'DRY';
  toast(state.rain ? 'RAIN ON · ROAD CONDITIONS WET' : 'RAIN OFF · ROAD DRYING');
}
const cameraModes = ['CHASE', 'HOOD'];
const keys = new Set();
const touch = { left: false, right: false, accelerate: false, brake: false, handbrake: false };
let toastTimer = 0;
function toast(message) { ui.toast.textContent = message; ui.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1500); }
function isDown(...codes) { return codes.some(code => keys.has(code)); }
function isMobile() { return matchMedia('(pointer: coarse)').matches || window.innerWidth < 700; }
function driveRoadCenter(z) { return state.activeBranch ? state.activeBranch.center(z) : roadCenter(z); }

const scoreStorageKey = 'rynx-local-scoreboard-v1';
function readScores() {
  try { const saved = JSON.parse(localStorage.getItem(scoreStorageKey) || '[]'); return Array.isArray(saved) ? saved.filter(item => Number.isFinite(item.score)).slice(0, 5) : []; }
  catch { return []; }
}
function formatScore(score) { return Math.max(0, Math.round(score)).toLocaleString('en-US').padStart(6, '0'); }
function currentScore() { return Math.round(state.distance * 1000 + state.maxSpeedKmh * 3 + (state.pursuit ? state.pursuitTime * 30 : 0)); }
function renderScores() {
  const scores = readScores(); ui.leaderboard.replaceChildren();
  if (!scores.length) {
    const empty = document.createElement('li'); empty.className = 'empty-score'; empty.textContent = 'No runs yet. Set the first record.'; ui.leaderboard.append(empty);
    ui.personalBest.textContent = '000000'; return;
  }
  scores.forEach((entry, index) => {
    const row = document.createElement('li');
    const rank = document.createElement('span'); rank.className = 'rank'; rank.textContent = `#${index + 1}`;
    const mode = document.createElement('span'); mode.textContent = entry.mode === 'police' ? 'PURSUIT' : 'FREE DRIVE';
    const points = document.createElement('span'); points.className = 'score'; points.textContent = formatScore(entry.score);
    const meta = document.createElement('span'); meta.className = 'run-meta'; meta.textContent = `${Number(entry.distance || 0).toFixed(2)} KM  ·  ${Math.round(entry.maxSpeed || 0)} KM/H TOP`;
    row.append(rank, mode, points, meta); ui.leaderboard.append(row);
  });
  ui.personalBest.textContent = formatScore(scores[0].score);
}
function recordRun() {
  if (!state.started || state.runRecorded || (state.distance < 0.02 && state.maxSpeedKmh < 5)) return;
  state.runRecorded = true;
  const entry = { score: currentScore(), distance: state.distance, maxSpeed: state.maxSpeedKmh, mode: state.pursuit ? 'police' : 'free', date: Date.now() };
  const scores = [...readScores(), entry].sort((a, b) => b.score - a.score).slice(0, 5);
  try { localStorage.setItem(scoreStorageKey, JSON.stringify(scores)); } catch { /* Keep the run playable when storage is unavailable. */ }
  renderScores();
}
renderScores();

function startDrive() {
  state.started = true; state.paused = false;
  state.runRecorded = false; state.maxSpeedKmh = 0; state.pursuitTime = 0;
  ui.modeText.textContent = state.pursuit ? 'POLICE PURSUIT' : 'FREE DRIVE';
  ui.modeText.classList.toggle('pursuit-active', state.pursuit);
  for (const police of policeCars) police.group.visible = state.pursuit;
  document.querySelector('#loadingScreen').classList.remove('hidden');
  setTimeout(() => {
    document.querySelector('#loadingScreen').classList.add('hidden');
    startScreen.classList.add('hidden'); hud.classList.remove('hidden');
    mobileControls.classList.toggle('hidden', !isMobile());
    ui.status.textContent = state.pursuit ? 'PURSUIT ACTIVE' : 'ON THE ROAD';
    toast(state.pursuit ? 'POLICE ARE FASTER · DODGE THE INTERCEPT' : 'GOOD MORNING. TAKE IT EASY.');
    canvas.focus?.();
  }, 700);
}
function pauseGame() {
  if (!state.started || state.immobilized) return;
  state.paused = true; pauseScreen.classList.remove('hidden'); ui.status.textContent = 'PAUSED';
}
function resumeGame() { if (state.immobilized) return; state.paused = false; pauseScreen.classList.add('hidden'); ui.status.textContent = 'ON THE ROAD'; }
function setHealth(value) {
  state.health = THREE.MathUtils.clamp(value, 0, 100);
  ui.healthText.textContent = `${Math.ceil(state.health)}%`;
  ui.healthFill.style.width = `${state.health}%`;
  ui.healthFill.classList.toggle('warning', state.health <= 35);
}
function resetCar() {
  recordRun();
  state.speed = 0; state.distance = 0; state.positionZ = 0; state.lane = laneHome; state.steer = 0; state.heading = 0; state.activeBranch = null;
  state.immobilized = false; state.paused = false; state.collisionCooldown = 0; state.hitFlash = 0;
  state.maxSpeedKmh = 0; state.pursuitTime = 0; state.runRecorded = false;
  setHealth(100); pauseScreen.classList.add('hidden'); crashScreen.classList.add('hidden');
  for (const vehicle of traffic) { vehicle.z = vehicle.startZ; vehicle.group.position.set(roadCenter(vehicle.z) + vehicle.laneOffset, 0, vehicle.z); }
  for (const police of policeCars) {
    police.z = state.positionZ + (police.role === 'front' ? -police.offset - 32 : police.offset + 32);
    police.group.position.set(roadCenter(police.z) + police.laneOffset, 0, police.z);
    police.group.visible = state.started && state.pursuit;
  }
  ui.status.textContent = state.started ? (state.pursuit ? 'PURSUIT ACTIVE' : 'ON THE ROAD') : 'WORLD READY';
  toast('CAR RESET · HEALTH 100%');
}
function crash(damage) {
  if (state.collisionCooldown > 0 || state.immobilized) return;
  state.collisionCooldown = 1.15;
  setHealth(state.health - damage);
  state.speed *= 0.28;
  state.hitFlash = 0.52;
  if (state.health <= 0) {
    state.speed = 0; state.immobilized = true; state.paused = true;
    pauseScreen.classList.add('hidden'); crashScreen.classList.remove('hidden');
    ui.status.textContent = 'VEHICLE DISABLED';
    recordRun();
    toast('CAR HEALTH 0% · RESET REQUIRED');
  } else {
    toast(`COLLISION · CAR HEALTH ${Math.ceil(state.health)}%`);
  }
}
function changeCamera() { state.cameraIndex = (state.cameraIndex + 1) % cameraModes.length; ui.cameraMode.textContent = cameraModes[state.cameraIndex]; toast(`${cameraModes[state.cameraIndex]} CAMERA`); }

document.querySelector('#playBtn').addEventListener('click', startDrive);
document.querySelector('#pauseBtn').addEventListener('click', pauseGame);
document.querySelector('#hudPause').addEventListener('click', pauseGame);
document.querySelector('#resumeBtn').addEventListener('click', resumeGame);
document.querySelector('#resetBtn').addEventListener('click', () => { resetCar(); resumeGame(); });
document.querySelector('#repairBtn').addEventListener('click', () => { resetCar(); resumeGame(); });
for (const option of document.querySelectorAll('[data-mode]')) {
  option.addEventListener('click', () => {
    state.pursuit = option.dataset.mode === 'police';
    for (const other of document.querySelectorAll('[data-mode]')) {
      const active = other === option;
      other.classList.toggle('selected', active); other.setAttribute('aria-pressed', String(active));
    }
  });
}
window.addEventListener('keydown', event => {
  const code = event.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
  keys.add(code);
  if (code === 'Escape') state.paused ? resumeGame() : pauseGame();
  if (code === 'KeyC' && !event.repeat) changeCamera();
  if (code === 'KeyR' && !event.repeat) resetCar();
  if (code === 'KeyT' && !event.repeat) toggleWeather();
  if (/^Digit[0-9]$/.test(code) && !event.repeat) setVisualLevel(Number(code.slice(-1)));
  if (code === 'Enter' && !state.started) startDrive();
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('pagehide', recordRun);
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
  state.collisionCooldown = Math.max(0, state.collisionCooldown - dt);
  state.hitFlash = Math.max(0, state.hitFlash - dt);
  ui.impact.style.opacity = String(Math.min(0.58, state.hitFlash * 1.2));
  if (state.immobilized) { state.speed = 0; return; }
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
  state.lane = laneHome + (state.lane - laneHome) * Math.pow(state.handbrake ? 0.997 : 0.988, dt * 60);
  state.lane = THREE.MathUtils.clamp(state.lane, -26, 26);
  const forward = Math.max(0, state.speed);
  state.positionZ = THREE.MathUtils.clamp(state.positionZ - state.speed * dt, -28900, 430);
  state.distance += Math.abs(state.speed) * dt / 1000;
  const z = state.positionZ;
  if (!state.activeBranch) {
    for (const exit of roadExits) {
      const t = (exit.startZ - z) / exit.length;
      if (t < 0.02 || t > 0.26 || state.lane * exit.side < 4) continue;
      const branchOffset = exit.center(z) - roadCenter(z);
      if (Math.abs(state.lane - branchOffset) <= 9) {
        state.activeBranch = exit;
        state.lane -= branchOffset;
        toast(`EXIT ${String(exit.id).padStart(2, '0')} · SCENIC ROUTE`);
        break;
      }
    }
  } else if (z <= state.activeBranch.endZ) {
    const completedExit = state.activeBranch.id;
    state.activeBranch = null;
    toast(`EXIT ${String(completedExit).padStart(2, '0')} · BACK ON ROUTE`);
  }
  const center = driveRoadCenter(z);
  const tangent = Math.atan2(driveRoadCenter(z - 6) - driveRoadCenter(z + 6), 12);
  car.position.set(center + state.lane, 0.025 + Math.sin(clock.elapsedTime * 11) * Math.min(forward / 600, 0.025), z);
  car.rotation.y = tangent + state.heading;
  shell.rotation.z = smooth(shell.rotation.z, -state.steer * 0.035 * steerScale, dt * 3);
  shell.rotation.x = smooth(shell.rotation.x, (accelerate ? -0.018 : brake ? 0.025 : 0) * Math.min(forward / 30, 1), dt * 2);
  for (const wheel of wheels) {
    wheel.pivot.rotation.x -= state.speed * dt / 0.46;
    wheel.pivot.rotation.y = wheel.front ? state.steer * steerScale * 0.28 : 0;
  }
  for (const vehicle of traffic) {
    vehicle.z += vehicle.direction * vehicle.speed * dt;
    if (vehicle.z > z + 40) {
      vehicle.z = z - 720 - random() * 780;
      vehicle.laneOffset = vehicle.direction < 0 ? 2.25 + (random() - 0.5) * 0.45 : -2.25 + (random() - 0.5) * 0.45;
      vehicle.speed = 10 + random() * 12;
    }
    vehicle.group.position.set(roadCenter(vehicle.z) + vehicle.laneOffset, 0, vehicle.z);
    vehicle.group.rotation.y = Math.atan2(roadCenter(vehicle.z - 5) - roadCenter(vehicle.z + 5), 10) + (vehicle.direction > 0 ? Math.PI : 0);
    const gapZ = Math.abs(vehicle.z - z);
    const gapX = Math.abs(vehicle.group.position.x - car.position.x);
    if (gapZ < 4.15 && gapX < 2.05) {
      const relativeSpeed = Math.abs(state.speed + vehicle.direction * vehicle.speed);
      const damage = THREE.MathUtils.clamp(11 + relativeSpeed * 0.62, 12, 44);
      vehicle.z -= state.speed >= vehicle.speed ? 13 : -13;
      crash(damage);
    }
  }
  if (state.pursuit) {
    state.pursuitTime += dt;
    for (const police of policeCars) {
      const playerSpeed = Math.abs(state.speed);
      const chaseSpeed = Math.min(88, Math.max(38, playerSpeed + 30));
      const directionZ = police.role === 'front' ? 1 : -1;
      police.z += directionZ * chaseSpeed * dt;
      const targetX = car.position.x + police.pincer;
      const oldX = police.group.position.x;
      const lateralSpeed = Math.min(18, 10 + playerSpeed * 0.12);
      const nextX = oldX + THREE.MathUtils.clamp(targetX - oldX, -lateralSpeed * dt, lateralSpeed * dt);
      const lateralVelocity = (nextX - oldX) / Math.max(dt, 0.001);
      if (police.role === 'front' && police.z > z + 90) police.z = z - 560 - police.offset;
      if (police.role === 'behind' && police.z < z - 90) police.z = z + 560 + police.offset;
      police.group.position.set(nextX, 0, police.z);
      const roadHeading = Math.atan2(roadCenter(police.z - 5) - roadCenter(police.z + 5), 10);
      police.group.rotation.y = roadHeading + Math.atan2(-lateralVelocity, -directionZ);
      const sirenPhase = Math.sin(clock.elapsedTime * 10 + police.pulse);
      police.sirens[0].emissiveIntensity = sirenPhase > 0 ? 2.6 : 0.14;
      police.sirens[1].emissiveIntensity = sirenPhase > 0 ? 0.14 : 2.6;
      if (Math.abs(police.z - z) < 4.1 && Math.abs(police.group.position.x - car.position.x) < 2.05) {
        const damage = THREE.MathUtils.clamp(20 + Math.abs(state.speed + directionZ * chaseSpeed) * 0.32, 20, 52);
        police.z += police.role === 'front' ? -13 : 13;
        crash(damage);
      }
    }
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
  state.maxSpeedKmh = Math.max(state.maxSpeedKmh, speedKmh);
  ui.speed.textContent = String(speedKmh).padStart(3, '0');
  ui.distance.textContent = state.distance.toFixed(2);
  ui.liveScore.textContent = formatScore(currentScore());
  ui.gear.textContent = isReverse ? 'R' : forward < 1 ? 'N' : String(Math.min(6, Math.ceil(forward / 10.5)));
  ui.rpm.textContent = (0.8 + Math.min(forward / 10, 6.8) + (accelerate ? 0.5 : 0)).toFixed(1);
  ui.fill.style.width = `${Math.min(speedKmh / 220, 1) * 100}%`;
  ui.driveState.textContent = state.handbrake ? 'SLIDE' : state.pursuit ? (isReverse ? 'EVADE' : forward < 2 ? 'POLICE NEARBY' : 'PURSUIT') : isReverse ? 'REVERSE' : forward < 2 ? 'IDLE' : forward > 40 ? 'PUSHING' : 'CRUISE';
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  updateDrive(dt);
  sky.position.copy(camera.position);
  if (rain.visible) {
    const positions = rainGeometry.attributes.position.array;
    for (let i = 0; i < rainCount; i++) {
      const n = i * 6; positions[n + 1] -= dt * (30 + Math.abs(state.speed) * .18); positions[n + 4] = positions[n + 1] - 1.1;
      if (positions[n + 1] < -1) { positions[n] = (rainRandom() - .5) * 54; positions[n + 1] = 25 + rainRandom() * 10; positions[n + 2] = -rainRandom() * 72; positions[n + 3] = positions[n] - .12; positions[n + 5] = positions[n + 2] - .28; }
    }
    rain.position.copy(camera.position);
    rainGeometry.attributes.position.needsUpdate = true; rainGeometry.computeBoundingSphere();
  }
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
setHealth(100);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = window.innerWidth < 700 ? 63 : 58;
  camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.25 : 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (state.started && isMobile()) mobileControls.classList.remove('hidden');
});

