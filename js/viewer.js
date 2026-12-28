import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  detectFormat, isSupported, parseGlbHeader, validateGltfJson,
  formatBytes, formatDimension,
} from './model-utils.js';

const $ = (id) => document.getElementById(id);
const canvasWrap = $('canvas-wrap');
const statusEl = $('status');
const errorEl = $('error');
const statsEl = $('stats');
const objectListEl = $('object-list');
const animControls = $('anim-controls');
const animSelect = $('anim-select');
const playBtn = $('play-btn');
const DEFAULT_MODEL = 'examples/blue_pixel_car.glb';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(canvasWrap.clientWidth, canvasWrap.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
canvasWrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111418);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
camera.position.set(4, 3, 4);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotateSpeed = 1.2;

const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
keyLight.position.set(4, 6, 3);
scene.add(keyLight);
scene.add(new THREE.AmbientLight(0xffffff, 0.35));

const grid = new THREE.GridHelper(20, 20, 0x445566, 0x222a33);
scene.add(grid);

const pmrem = new THREE.PMREMGenerator(renderer);
const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTexture;

const loader = new GLTFLoader();
let currentModel = null;
let mixer = null;
let activeAction = null;
let loadSeq = 0; // guards against out-of-order loads

function setStatus(msg) { statusEl.textContent = msg; }
function showError(title, detail = '') {
  errorEl.hidden = false;
  errorEl.innerHTML = '';
  const h = document.createElement('strong'); h.textContent = title;
  const p = document.createElement('p'); p.textContent = detail;
  errorEl.append(h, p);
}
function clearError() { errorEl.hidden = true; errorEl.textContent = ''; }

function disposeObject(root) {
  root?.traverse((obj) => {
    obj.geometry?.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (!m) return;
      Object.values(m).forEach((v) => v?.isTexture && v.dispose());
      m.dispose();
    });
  });
}

function computeStats(root, byteLength) {
  let meshes = 0, triangles = 0, vertices = 0;
  const materials = new Set();
  root.traverse((obj) => {
    if (obj.isMesh) {
      meshes++;
      const pos = obj.geometry?.attributes?.position;
      if (pos) vertices += pos.count;
      triangles += obj.geometry?.index
        ? obj.geometry.index.count / 3
        : (pos?.count ?? 0) / 3;
      (Array.isArray(obj.material) ? obj.material : [obj.material])
        .forEach((m) => m && materials.add(m.name || m.type));
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  return { meshes, triangles: Math.round(triangles), vertices, materials: materials.size,
    size, box };
}

function renderStats(name, byteLength, stats, animations) {
  const rows = [
    ['File', name], ['Size', formatBytes(byteLength)],
    ['Meshes', stats.meshes], ['Triangles', stats.triangles.toLocaleString()],
    ['Vertices', stats.vertices.toLocaleString()], ['Materials', stats.materials],
    ['Dimensions', `${formatDimension(stats.size.x)} × ${formatDimension(stats.size.y)} × ${formatDimension(stats.size.z)}`],
    ['Animations', animations.length || 'None'],
  ];
  statsEl.innerHTML = '';
  for (const [k, v] of rows) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = String(v);
    row.append(dt, dd);
    statsEl.appendChild(row);
  }
  objectListEl.innerHTML = '';
  const seen = new Map();
  currentModel.traverse((obj) => {
    if (!obj.isMesh) return;
    const label = obj.name || '(unnamed mesh)';
    seen.set(label, (seen.get(label) ?? 0) + 1);
  });
  for (const [label, count] of seen) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.textContent = count > 1 ? `${label} ×${count}` : label;
    btn.addEventListener('click', () => focusOn(label));
    li.appendChild(btn);
    objectListEl.appendChild(li);
  }
  // Badge in the collapsible header; hidden when there are no objects.
  // The <details> element itself lives in static HTML, so its open/collapsed
  // state survives model reloads (only this <ul> is re-rendered).
  $('object-count').textContent = seen.size ? `(${seen.size})` : '';
}

function frameBox(box, offset = 1.3) {
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.5;
  const dist = Math.max(radius * offset / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), 0.5);
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.lengthSq() === 0) dir.set(1, 0.6, 1).normalize();
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(dir, dist);
  controls.update();
}

function focusOn(label) {
  const target = currentModel?.getObjectByName(label);
  if (!target) return;
  frameBox(new THREE.Box3().setFromObject(target));
}

function setupAnimations(animations) {
  mixer?.stopAllAction();
  mixer = animations.length ? new THREE.AnimationMixer(currentModel) : null;
  animControls.hidden = !animations.length;
  animSelect.innerHTML = '';
  animations.forEach((clip, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = clip.name || `Animation ${i + 1}`;
    animSelect.appendChild(opt);
  });
  playBtn.textContent = 'Pause';
  if (animations.length) playAnimation(0);
}

function playAnimation(index) {
  if (!mixer) return;
  mixer.stopAllAction();
  activeAction = mixer.clipAction(currentModel.animations[Number(index)]);
  activeAction.reset().setLoop(THREE.LoopRepeat).fadeIn(0.2).play();
  playBtn.textContent = 'Pause';
}
animSelect.addEventListener('change', () => playAnimation(animSelect.value));
playBtn.addEventListener('click', () => {
  if (!activeAction) return;
  if (activeAction.isRunning()) { activeAction.paused = true; playBtn.textContent = 'Play'; }
  else { activeAction.paused = false; playBtn.textContent = 'Pause'; }
});

function adoptModel(gltf, name, byteLength) {
  if (currentModel) { scene.remove(currentModel); disposeObject(currentModel); }
  currentModel = gltf.scene;
  scene.add(currentModel);
  const stats = computeStats(currentModel, byteLength);
  renderStats(name, byteLength, stats, gltf.animations);
  setupAnimations(gltf.animations);
  frameBox(stats.box);
  clearError();
  setStatus(`Loaded “${name}” — ${stats.meshes} mesh(es), ${stats.triangles.toLocaleString()} triangles.`);
}

async function loadBuffer(name, buffer) {
  const seq = ++loadSeq;
  const format = detectFormat(name);
  if (format === 'blend') {
    showError('Blender .blend files cannot be previewed in a browser.',
      'Export from Blender first: File → Export → glTF (GLB), then drop the .glb file here. See README.md for the exact steps.');
    setStatus('No model loaded.');
    return;
  }
  if (!isSupported(format)) {
    showError('Unsupported file type.', `“${name}” is not a .glb or .gltf file. Export your Blender model as glTF (GLB) and try again.`);
    return;
  }
  try {
    if (format === 'glb') parseGlbHeader(buffer);
    else validateGltfJson(new TextDecoder().decode(buffer));
  } catch (err) {
    showError('File looks corrupt or is not a glTF model.', err.message);
    return;
  }
  setStatus(`Loading “${name}”…`);
  try {
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });
    if (seq !== loadSeq) return; // a newer load superseded this one
    adoptModel(gltf, name, buffer.byteLength);
  } catch (err) {
    showError('Could not load this model.', err.message);
  }
}

async function loadUrl(url) {
  const name = url.split('/').pop().split('?')[0] || url;
  const format = detectFormat(name);
  if (!isSupported(format)) {
    showError('Unsupported URL.', 'The URL must point to a .glb or .gltf file.');
    return;
  }
  setStatus(`Fetching “${name}”…`);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    await loadBuffer(name, await res.arrayBuffer());
  } catch (err) {
    showError('Could not fetch that URL.', err.message);
  }
}

function handleFiles(files) {
  const file = [...files].find((f) => isSupported(detectFormat(f.name)))
    ?? [...files].find((f) => detectFormat(f.name) === 'blend') ?? files[0];
  if (!file) return;
  file.arrayBuffer().then((buf) => loadBuffer(file.name, buf))
    .catch((err) => showError('Could not read that file.', err.message));
}

$('file-input').addEventListener('change', (e) => handleFiles(e.target.files));
$('url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = $('url-input').value.trim();
  if (url) loadUrl(url);
});
$('load-sample').addEventListener('click', () => loadUrl(DEFAULT_MODEL));

for (const ev of ['dragenter', 'dragover']) {
  canvasWrap.addEventListener(ev, (e) => { e.preventDefault(); canvasWrap.classList.add('dragging'); });
}
for (const ev of ['dragleave', 'drop']) {
  canvasWrap.addEventListener(ev, (e) => { e.preventDefault(); canvasWrap.classList.remove('dragging'); });
}
canvasWrap.addEventListener('drop', (e) => handleFiles(e.dataTransfer.files));

$('wireframe').addEventListener('change', (e) => {
  currentModel?.traverse((o) => {
    if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material])
      .forEach((m) => { if (m) m.wireframe = e.target.checked; });
  });
});
$('autorotate').addEventListener('change', (e) => { controls.autoRotate = e.target.checked; });
$('grid').addEventListener('change', (e) => { grid.visible = e.target.checked; });
$('environment').addEventListener('change', (e) => {
  scene.environment = e.target.checked ? envTexture : null;
});
$('reset-view').addEventListener('click', () => currentModel && frameBox(new THREE.Box3().setFromObject(currentModel)));

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if (e.key === 'w' || e.key === 'W') {
    $('wireframe').checked = !$('wireframe').checked;
    $('wireframe').dispatchEvent(new Event('change'));
  } else if (e.key === 'r' || e.key === 'R') {
    $('reset-view').click();
  }
});

function resize() {
  const w = canvasWrap.clientWidth, h = canvasWrap.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvasWrap);
resize();

renderer.setAnimationLoop(() => {
  controls.update();
  mixer?.update(1 / 60);
  renderer.render(scene, camera);
});

const param = new URLSearchParams(location.search).get('model');
if (param) loadUrl(param);
else loadUrl(DEFAULT_MODEL);
