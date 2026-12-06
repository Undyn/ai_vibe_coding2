import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js";

const canvasHost = document.querySelector("#game-canvas");
const scoreElement = document.querySelector("#score");
const livesElement = document.querySelector("#lives");
const finalScoreElement = document.querySelector("#final-score");
const messageElement = document.querySelector("#game-message");
const coordinateX = document.querySelector("#coord-x");
const coordinateZ = document.querySelector("#coord-z");
const introPanel = document.querySelector("#intro-panel");
const gameoverPanel = document.querySelector("#gameover-panel");
const startButton = document.querySelector("#start-button");
const restartButton = document.querySelector("#restart-button");

if (
  !(canvasHost instanceof HTMLElement) ||
  !(scoreElement instanceof HTMLElement) ||
  !(livesElement instanceof HTMLElement) ||
  !(finalScoreElement instanceof HTMLElement) ||
  !(messageElement instanceof HTMLElement) ||
  !(coordinateX instanceof HTMLElement) ||
  !(coordinateZ instanceof HTMLElement) ||
  !(introPanel instanceof HTMLElement) ||
  !(gameoverPanel instanceof HTMLElement) ||
  !(startButton instanceof HTMLButtonElement) ||
  !(restartButton instanceof HTMLButtonElement)
) {
  throw new Error("The game interface is missing a required element.");
}

const scene = new THREE.Scene();
scene.background = new THREE.Color("#050914");
scene.fog = new THREE.FogExp2(0x070d1d, 0.0014);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 320);
camera.position.set(0, 1.45, 0);
camera.rotation.order = "YXZ";
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.domElement.setAttribute("aria-label", "First-person three-dimensional space shooter");
renderer.domElement.setAttribute("tabindex", "0");
canvasHost.append(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xa6c9ff, 0x191322, 1.45));

const keyLight = new THREE.DirectionalLight(0xd5e6ff, 3.2);
keyLight.position.set(-24, 35, 18);
scene.add(keyLight);

const fillLight = new THREE.PointLight(0x3989cf, 90, 110, 2);
fillLight.position.set(34, 20, -145);
scene.add(fillLight);

const cameraGlow = new THREE.PointLight(0x47d7e5, 1.1, 11, 2);
cameraGlow.position.set(0, -0.4, -2.4);
camera.add(cameraGlow);

const pressedKeys = new Set();
const asteroids = [];
const bullets = [];
const effects = [];
const stars = createStarfield();
scene.add(stars);
createDistantPlanet();

const FIRE_INTERVAL = 0.014;
const bulletCoreGeometry = new THREE.SphereGeometry(0.15, 12, 8);
const bulletCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xc7ffff });
const bulletTrailGeometry = new THREE.CylinderGeometry(0.025, 0.09, 1.35, 8);
const bulletTrailMaterial = new THREE.MeshStandardMaterial({
  color: 0x72f4f3,
  emissive: 0x36dce9,
  emissiveIntensity: 3.5,
  roughness: 0.22
});
const particleGeometry = new THREE.SphereGeometry(0.13, 8, 6);
const craterGeometry = new THREE.SphereGeometry(1, 12, 8);
const craterMaterial = new THREE.MeshStandardMaterial({
  color: 0x353a43,
  roughness: 1,
  metalness: 0.05,
  flatShading: true
});
const asteroidColors = [0x9d8a78, 0x827d7b, 0xb09179, 0x858d99, 0x9c7d72, 0x7d817d];
const worldUp = new THREE.Vector3(0, 1, 0);
const forwardVector = new THREE.Vector3();
const rightVector = new THREE.Vector3();
const upVector = new THREE.Vector3();
const moveVector = new THREE.Vector3();
const shotDirection = new THREE.Vector3();
const bulletStart = new THREE.Vector3();
const bulletSegment = new THREE.Vector3();
const closestBulletPoint = new THREE.Vector3();
const asteroidOffset = new THREE.Vector3();
const cameraRotation = new THREE.Euler(0, 0, 0, "YXZ");

let cockpit = null;
let score = 0;
let lives = 3;
let spawnTimer = 0.65;
let fireCooldown = 0;
let invulnerability = 0;
let running = false;
let mouseDown = false;
let yaw = 0;
let pitch = 0;
let movementSpeed = 0;
let previousFrame = performance.now();

function createStarfield() {
  const starCount = 1800;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);

  for (let index = 0; index < starCount; index += 1) {
    const radius = THREE.MathUtils.randFloat(45, 245);
    const theta = Math.random() * Math.PI * 2;
    const vertical = THREE.MathUtils.randFloatSpread(2);
    const horizontalRadius = Math.sqrt(1 - vertical * vertical);
    positions[index * 3] = radius * horizontalRadius * Math.cos(theta);
    positions[index * 3 + 1] = radius * vertical;
    positions[index * 3 + 2] = radius * horizontalRadius * Math.sin(theta);

    const color = new THREE.Color().setHSL(
      THREE.MathUtils.randFloat(0.52, 0.66),
      THREE.MathUtils.randFloat(0.24, 0.56),
      THREE.MathUtils.randFloat(0.48, 0.92)
    );
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 0.34,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false
  });
  const starfield = new THREE.Points(geometry, material);
  starfield.name = "starfield";
  starfield.frustumCulled = false;
  return starfield;
}

function createGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the space glow texture.");
  }

  const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, "rgba(98, 148, 255, 0.7)");
  gradient.addColorStop(0.3, "rgba(72, 93, 220, 0.27)");
  gradient.addColorStop(1, "rgba(30, 43, 130, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);

  return new THREE.CanvasTexture(canvas);
}

function createPlanetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the planet texture.");
  }

  const ocean = context.createLinearGradient(0, 0, 512, 256);
  ocean.addColorStop(0, "#2c506b");
  ocean.addColorStop(0.45, "#536e84");
  ocean.addColorStop(1, "#1c3855");
  context.fillStyle = ocean;
  context.fillRect(0, 0, 512, 256);

  for (let index = 0; index < 52; index += 1) {
    context.beginPath();
    context.ellipse(
      Math.random() * 512,
      Math.random() * 256,
      THREE.MathUtils.randFloat(8, 42),
      THREE.MathUtils.randFloat(4, 20),
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    context.fillStyle = index % 3 === 0
      ? "rgba(144, 174, 178, 0.34)"
      : "rgba(19, 39, 61, 0.35)";
    context.fill();
  }

  context.globalAlpha = 0.12;
  context.strokeStyle = "#d5e2e8";
  context.lineWidth = 1;
  for (let latitude = 18; latitude < 256; latitude += 22) {
    context.beginPath();
    context.moveTo(0, latitude);
    context.lineTo(512, latitude);
    context.stroke();
  }
  context.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createDistantPlanet() {
  const planet = new THREE.Group();
  planet.position.set(47, 19, -205);

  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(17, 48, 32),
    new THREE.MeshStandardMaterial({
      map: createPlanetTexture(),
      color: 0xc6d4e5,
      roughness: 0.92,
      metalness: 0.08,
      emissive: 0x101b2c,
      emissiveIntensity: 0.28
    })
  );
  planet.add(surface);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(23, 0.36, 8, 144),
    new THREE.MeshStandardMaterial({
      color: 0x879cb1,
      roughness: 0.82,
      metalness: 0.18,
      transparent: true,
      opacity: 0.68
    })
  );
  ring.rotation.set(1.15, 0.12, -0.18);
  planet.add(ring);
  scene.add(planet);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture(),
      color: 0x718eff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  glow.position.copy(planet.position);
  glow.scale.set(82, 82, 1);
  scene.add(glow);

  const distantNebula = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture(),
      color: 0x553f9f,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  distantNebula.position.set(-92, -42, -190);
  distantNebula.scale.set(120, 94, 1);
  scene.add(distantNebula);
}

function createCockpit() {
  const group = new THREE.Group();
  const depth = 4.7;
  const halfHeight = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const halfWidth = halfHeight * camera.aspect;
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-halfWidth * 1.8, -halfHeight * 1.58);
  hullShape.lineTo(halfWidth * 1.8, -halfHeight * 1.58);
  hullShape.lineTo(halfWidth * 1.65, -halfHeight * 0.99);
  hullShape.lineTo(halfWidth * 0.78, -halfHeight * 0.82);
  hullShape.lineTo(halfWidth * 0.45, -halfHeight * 0.75);
  hullShape.lineTo(-halfWidth * 0.45, -halfHeight * 0.75);
  hullShape.lineTo(-halfWidth * 0.78, -halfHeight * 0.82);
  hullShape.lineTo(-halfWidth * 1.65, -halfHeight * 0.99);
  hullShape.closePath();

  const hullGeometry = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.09,
    bevelThickness: 0.08
  });
  const hull = new THREE.Mesh(
    hullGeometry,
    new THREE.MeshStandardMaterial({
      color: 0x111b2a,
      metalness: 0.86,
      roughness: 0.3,
      emissive: 0x07121d,
      emissiveIntensity: 0.52,
      side: THREE.DoubleSide
    })
  );
  hull.position.z = -depth;
  group.add(hull);

  const outlineGeometry = new THREE.ShapeGeometry(hullShape);
  const trim = new THREE.LineSegments(
    new THREE.EdgesGeometry(outlineGeometry),
    new THREE.LineBasicMaterial({ color: 0x448894, transparent: true, opacity: 0.75 })
  );
  outlineGeometry.dispose();
  trim.position.set(0, 0, -depth + 0.38);
  group.add(trim);

  const panelMaterial = new THREE.MeshStandardMaterial({
    color: 0x101d2a,
    metalness: 0.72,
    roughness: 0.32,
    emissive: 0x0b2630,
    emissiveIntensity: 0.46
  });
  const screenMaterial = new THREE.MeshBasicMaterial({
    color: 0x35d5df,
    transparent: true,
    opacity: 0.72
  });

  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 0.48, halfHeight * 0.15, 0.2), panelMaterial);
    panel.position.set(side * halfWidth * 0.47, -halfHeight * 0.9, -depth + 0.42);
    group.add(panel);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 0.29, halfHeight * 0.07), screenMaterial);
    screen.position.set(side * halfWidth * 0.47, -halfHeight * 0.89, -depth + 0.54);
    group.add(screen);

    for (let index = 0; index < 4; index += 1) {
      const indicator = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        new THREE.MeshBasicMaterial({ color: index === 0 ? 0xff986f : 0x68e8d0 })
      );
      indicator.position.set(
        side * halfWidth * 0.47 + (index - 1.5) * 0.13,
        -halfHeight * 0.99,
        -depth + 0.57
      );
      group.add(indicator);
    }
  }

  const centerConsole = new THREE.Mesh(
    new THREE.BoxGeometry(halfWidth * 0.35, halfHeight * 0.11, 0.2),
    panelMaterial
  );
  centerConsole.position.set(0, -halfHeight * 0.84, -depth + 0.42);
  group.add(centerConsole);

  const centerScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 0.23, halfHeight * 0.042),
    new THREE.MeshBasicMaterial({ color: 0x8be4d3, transparent: true, opacity: 0.78 })
  );
  centerScreen.position.set(0, -halfHeight * 0.84, -depth + 0.54);
  group.add(centerScreen);

  return group;
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);

  if (cockpit) {
    camera.remove(cockpit);
    cockpit.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) {
          object.material.forEach((material) => material.dispose());
        } else {
          object.material.dispose();
        }
      }
    });
  }
  cockpit = createCockpit();
  camera.add(cockpit);
}

function updateCameraRotation() {
  cameraRotation.set(pitch, yaw, 0);
  camera.rotation.copy(cameraRotation);
}

function aimFromScreenPosition(clientX, clientY) {
  const normalizedX = (clientX / window.innerWidth) * 2 - 1;
  const normalizedY = (clientY / window.innerHeight) * 2 - 1;
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
  yaw = -normalizedX * horizontalFov * 0.88;
  pitch = THREE.MathUtils.clamp(-normalizedY * verticalFov * 0.84, -1.05, 1.05);
  updateCameraRotation();
}

function updateAim(event) {
  if (document.pointerLockElement === renderer.domElement) {
    yaw -= event.movementX * 0.0045;
    pitch = THREE.MathUtils.clamp(pitch - event.movementY * 0.0045, -1.48, 1.48);
    updateCameraRotation();
  } else {
    aimFromScreenPosition(event.clientX, event.clientY);
  }
}

function requestMouseCapture() {
  const request = renderer.domElement.requestPointerLock();
  if (request && typeof request.catch === "function") {
    request.catch(() => {
      if (running) {
        messageElement.innerHTML = "MOUSE LOOK READY <span>—</span> MOVE TO AIM";
      }
    });
  }
}

function makeAsteroid() {
  const radius = THREE.MathUtils.randFloat(1.25, 2.85);
  const group = new THREE.Group();
  const geometry = new THREE.IcosahedronGeometry(radius, 2);
  const positions = geometry.attributes.position;

  for (let index = 0; index < positions.count; index += 1) {
    const irregularity = THREE.MathUtils.randFloat(0.79, 1.22);
    positions.setXYZ(
      index,
      positions.getX(index) * irregularity,
      positions.getY(index) * irregularity,
      positions.getZ(index) * irregularity
    );
  }
  geometry.computeVertexNormals();

  const rock = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: asteroidColors[Math.floor(Math.random() * asteroidColors.length)],
      roughness: 0.94,
      metalness: 0.07,
      flatShading: true
    })
  );
  group.add(rock);

  for (let index = 0; index < THREE.MathUtils.randInt(3, 6); index += 1) {
    const normal = new THREE.Vector3(
      THREE.MathUtils.randFloatSpread(2),
      THREE.MathUtils.randFloatSpread(2),
      THREE.MathUtils.randFloatSpread(2)
    ).normalize();
    const crater = new THREE.Mesh(craterGeometry, craterMaterial);
    crater.position.copy(normal).multiplyScalar(radius * 0.92);
    crater.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    crater.scale.set(radius * 0.16, radius * 0.12, radius * 0.055);
    group.add(crater);
  }

  camera.updateMatrixWorld(true);
  camera.getWorldDirection(forwardVector);
  rightVector.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  upVector.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

  const distance = THREE.MathUtils.randFloat(48, 76);
  const halfHeightAtDistance = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const halfWidthAtDistance = halfHeightAtDistance * camera.aspect;
  group.position
    .copy(camera.position)
    .addScaledVector(forwardVector, distance)
    .addScaledVector(rightVector, THREE.MathUtils.randFloatSpread(halfWidthAtDistance * 0.9))
    .addScaledVector(upVector, THREE.MathUtils.randFloatSpread(halfHeightAtDistance * 0.9));
  group.rotation.set(
    Math.random() * Math.PI,
    Math.random() * Math.PI,
    Math.random() * Math.PI
  );
  scene.add(group);

  const velocity = camera.position.clone().sub(group.position).normalize()
    .multiplyScalar(THREE.MathUtils.randFloat(9.5, 13) + Math.min(score / 850, 5));
  velocity.add(new THREE.Vector3(
    THREE.MathUtils.randFloatSpread(2.4),
    THREE.MathUtils.randFloatSpread(1.8),
    THREE.MathUtils.randFloatSpread(2.4)
  ));

  asteroids.push({
    mesh: group,
    velocity,
    spin: new THREE.Vector3(
      THREE.MathUtils.randFloatSpread(0.72),
      THREE.MathUtils.randFloatSpread(0.72),
      THREE.MathUtils.randFloatSpread(0.72)
    ),
    radius
  });
}

function createBullet() {
  if (!running) {
    return;
  }

  camera.getWorldDirection(shotDirection);
  const group = new THREE.Group();
  const core = new THREE.Mesh(bulletCoreGeometry, bulletCoreMaterial);
  group.add(core);

  const trail = new THREE.Mesh(bulletTrailGeometry, bulletTrailMaterial);
  trail.position.y = -0.73;
  group.add(trail);
  group.quaternion.setFromUnitVectors(worldUp, shotDirection);
  group.position.copy(camera.position).addScaledVector(shotDirection, 1.25);
  scene.add(group);

  bullets.push({
    mesh: group,
    velocity: shotDirection.clone().multiplyScalar(74),
    age: 0
  });
  fireCooldown = 0.14;
}

function createBurst(position, color, size = 1) {
  const material = new THREE.MeshBasicMaterial({ color });
  const particles = [];

  for (let index = 0; index < 14; index += 1) {
    const particle = new THREE.Mesh(particleGeometry, material);
    particle.position.copy(position);
    particle.scale.setScalar(THREE.MathUtils.randFloat(0.6, 1.8) * size);
    scene.add(particle);
    particles.push({
      mesh: particle,
      velocity: new THREE.Vector3(
        THREE.MathUtils.randFloatSpread(12),
        THREE.MathUtils.randFloatSpread(12),
        THREE.MathUtils.randFloatSpread(12)
      ),
      life: THREE.MathUtils.randFloat(0.35, 0.8),
      maxLife: 0
    });
    particles[index].maxLife = particles[index].life;
  }

  effects.push({ particles, material });
}

function disposeAsteroid(asteroid) {
  scene.remove(asteroid.mesh);
  const rock = asteroid.mesh.children[0];
  rock.geometry.dispose();
  rock.material.dispose();
}

function removeAsteroid(index, awardPoints) {
  const asteroid = asteroids[index];
  if (awardPoints) {
    score += 100;
    scoreElement.textContent = String(score).padStart(6, "0");
    createBurst(asteroid.mesh.position, 0x70f3ee, Math.min(asteroid.radius * 0.45, 1.5));
    messageElement.innerHTML = "TARGET DESTROYED <span>—</span> +100 PTS";
  }

  disposeAsteroid(asteroid);
  asteroids.splice(index, 1);
}

function updateLives() {
  livesElement.textContent = Array.from({ length: 3 }, (_, index) => (index < lives ? "♥" : "·")).join(" ");
  livesElement.setAttribute("aria-label", `${lives} ${lives === 1 ? "life" : "lives"} remaining`);
}

function damagePlayer() {
  lives -= 1;
  updateLives();
  invulnerability = 1.8;
  createBurst(camera.position, 0xff806f, 1.8);
  messageElement.innerHTML = lives > 0
    ? "COLLISION WARNING <span>—</span> BREAK AWAY"
    : "HULL BREACHED <span>—</span> MISSION ENDED";

  if (lives <= 0) {
    running = false;
    mouseDown = false;
    finalScoreElement.textContent = String(score).padStart(6, "0");
    gameoverPanel.hidden = false;
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
    restartButton.focus();
  }
}

function resetGame() {
  for (const asteroid of asteroids) {
    disposeAsteroid(asteroid);
  }
  asteroids.length = 0;

  for (const bullet of bullets) {
    scene.remove(bullet.mesh);
  }
  bullets.length = 0;

  for (const effect of effects) {
    for (const particle of effect.particles) {
      scene.remove(particle.mesh);
    }
    effect.material.dispose();
  }
  effects.length = 0;

  score = 0;
  lives = 3;
  spawnTimer = 0.65;
  fireCooldown = 0;
  invulnerability = 0;
  mouseDown = false;
  yaw = 0;
  pitch = 0;
  movementSpeed = 0;
  camera.position.set(0, 1.45, 0);
  updateCameraRotation();
  scoreElement.textContent = "000000";
  updateLives();
}

function startGame() {
  resetGame();
  running = true;
  introPanel.hidden = true;
  gameoverPanel.hidden = true;
  messageElement.innerHTML = "FLIGHT SYSTEMS ACTIVE <span>—</span> CLICK TO FIRE";
  startButton.blur();
  restartButton.blur();
  requestMouseCapture();
}

function updatePlayer(deltaTime) {
  const horizontal = Number(pressedKeys.has("KeyD") || pressedKeys.has("ArrowRight"))
    - Number(pressedKeys.has("KeyA") || pressedKeys.has("ArrowLeft"));
  const vertical = Number(pressedKeys.has("KeyW") || pressedKeys.has("ArrowUp"))
    - Number(pressedKeys.has("KeyS") || pressedKeys.has("ArrowDown"));

  camera.getWorldDirection(forwardVector);
  rightVector.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  moveVector.set(0, 0, 0);
  moveVector.addScaledVector(forwardVector, vertical);
  moveVector.addScaledVector(rightVector, horizontal);

  if (moveVector.lengthSq() > 0) {
    moveVector.normalize();
    movementSpeed = 13;
    camera.position.addScaledVector(moveVector, movementSpeed * deltaTime);
  } else {
    movementSpeed = 0;
  }

  stars.position.copy(camera.position);
  fireCooldown -= deltaTime;
  invulnerability = Math.max(0, invulnerability - deltaTime);

  coordinateX.textContent = String(Math.round(camera.position.x)).padStart(3, "0");
  coordinateZ.textContent = String(Math.round(-camera.position.z)).padStart(3, "0");

  while (mouseDown && fireCooldown <= 0) {
    createBullet();
    fireCooldown += FIRE_INTERVAL;
  }
}

function updateAsteroids(deltaTime) {
  spawnTimer -= deltaTime;
  const spawnInterval = Math.max(0.45, 1.1 - score / 4500);
  if (spawnTimer <= 0 && asteroids.length < 16) {
    makeAsteroid();
    spawnTimer = spawnInterval;
  }

  camera.getWorldDirection(forwardVector);
  for (let index = asteroids.length - 1; index >= 0; index -= 1) {
    const asteroid = asteroids[index];
    asteroid.mesh.position.addScaledVector(asteroid.velocity, deltaTime);
    asteroid.mesh.rotation.x += asteroid.spin.x * deltaTime;
    asteroid.mesh.rotation.y += asteroid.spin.y * deltaTime;
    asteroid.mesh.rotation.z += asteroid.spin.z * deltaTime;

    const offset = asteroid.mesh.position.clone().sub(camera.position);
    const distance = offset.length();
    if (distance > 240 || offset.dot(forwardVector) < -2) {
      disposeAsteroid(asteroid);
      asteroids.splice(index, 1);
      continue;
    }

    if (distance < asteroid.radius + 1.35) {
      if (invulnerability <= 0) {
        damagePlayer();
      }
      disposeAsteroid(asteroid);
      asteroids.splice(index, 1);
    }
  }
}

function updateBullets(deltaTime) {
  for (let bulletIndex = bullets.length - 1; bulletIndex >= 0; bulletIndex -= 1) {
    const bullet = bullets[bulletIndex];
    bullet.age += deltaTime;
    bulletStart.copy(bullet.mesh.position);
    bullet.mesh.position.addScaledVector(bullet.velocity, deltaTime);
    bulletSegment.copy(bullet.mesh.position).sub(bulletStart);
    const segmentLengthSquared = bulletSegment.lengthSq();

    let hit = false;
    for (let asteroidIndex = asteroids.length - 1; asteroidIndex >= 0; asteroidIndex -= 1) {
      const asteroid = asteroids[asteroidIndex];
      asteroidOffset.copy(asteroid.mesh.position).sub(bulletStart);
      const segmentProgress = segmentLengthSquared > 0
        ? THREE.MathUtils.clamp(asteroidOffset.dot(bulletSegment) / segmentLengthSquared, 0, 1)
        : 0;
      closestBulletPoint.copy(bulletStart).addScaledVector(bulletSegment, segmentProgress);

      if (closestBulletPoint.distanceTo(asteroid.mesh.position) < asteroid.radius + 0.32) {
        removeAsteroid(asteroidIndex, true);
        hit = true;
        break;
      }
    }

    if (hit || bullet.age > 1.25) {
      scene.remove(bullet.mesh);
      bullets.splice(bulletIndex, 1);
    }
  }
}

function updateEffects(deltaTime) {
  for (let effectIndex = effects.length - 1; effectIndex >= 0; effectIndex -= 1) {
    const effect = effects[effectIndex];
    let isAlive = false;

    for (const particle of effect.particles) {
      if (particle.life <= 0) {
        continue;
      }
      isAlive = true;
      particle.life -= deltaTime;
      particle.mesh.position.addScaledVector(particle.velocity, deltaTime);
      particle.mesh.scale.multiplyScalar(Math.max(0, particle.life / particle.maxLife));
      particle.maxLife = particle.life;
    }

    if (!isAlive) {
      for (const particle of effect.particles) {
        scene.remove(particle.mesh);
      }
      effect.material.dispose();
      effects.splice(effectIndex, 1);
    }
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const deltaTime = Math.min((now - previousFrame) / 1000, 0.05);
  previousFrame = now;

  if (running) {
    updatePlayer(deltaTime);
    updateAsteroids(deltaTime);
    updateBullets(deltaTime);
  }
  updateEffects(deltaTime);
  renderer.render(scene, camera);
}

renderer.domElement.addEventListener("pointermove", updateAim);

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !running) {
    return;
  }

  if (document.pointerLockElement !== renderer.domElement) {
    aimFromScreenPosition(event.clientX, event.clientY);
    requestMouseCapture();
  }
  mouseDown = true;
  createBullet();
  fireCooldown = FIRE_INTERVAL;
});

window.addEventListener("pointerup", () => {
  mouseDown = false;
});

window.addEventListener("blur", () => {
  mouseDown = false;
  pressedKeys.clear();
});

document.addEventListener("pointerlockchange", () => {
  if (!running) {
    return;
  }
  messageElement.innerHTML = document.pointerLockElement === renderer.domElement
    ? "MOUSE LOOK ACTIVE <span>—</span> CLICK TO FIRE"
    : "MOUSE RELEASED <span>—</span> CLICK VIEW TO RECAPTURE";
});

document.addEventListener("pointerlockerror", () => {
  if (running) {
    messageElement.innerHTML = "MOUSE LOOK READY <span>—</span> MOVE TO AIM";
  }
});

window.addEventListener("keydown", (event) => {
  if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
    event.preventDefault();
    pressedKeys.add(event.code);
  }
});

window.addEventListener("keyup", (event) => {
  pressedKeys.delete(event.code);
});

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", startGame);
window.addEventListener("resize", resize);

resize();
updateLives();
requestAnimationFrame(animate);
