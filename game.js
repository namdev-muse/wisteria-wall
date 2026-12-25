// The Wisteria Wall v0.5.0 — 3D trellis vine-growing puzzle.
// Three.js 0.160.0 via CDN import map. Sim lives in physics.js;
// this file builds the dusk cottage wall, the plant-tag UI kit,
// Web Audio SFX and juice, and animates the sim's verdicts.
import * as THREE from 'three';
import {
  VERSION, LEVELS, levelByN, createState, applyAction,
  hooksTouched, rankFor, shadeCols,
} from './physics.js?v=0.5.0';

const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';

// ---------- settings & ranks (persisted) ----------
const store = {
  get(k, fallback) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const settings = { sound: true, volume: 80, reduceShake: false, reduceFlash: false,
  ...store.get('wisteria-settings', {}) };
const ranks = store.get('wisteria-ranks', {});
const RANK_ORDER = { S: 3, A: 2, B: 1 };

// ---------- audio ----------
let audioCtx = null, masterGain = null;
function ensureAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = settings.volume / 100 * 0.9;
    masterGain.connect(audioCtx.destination);
  } catch { audioCtx = null; }
}
function tone(freq, dur, { type = 'sine', gain = 0.18, delay = 0, slide = 0 } = {}) {
  if (!settings.sound || !audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(masterGain);
  o.start(t); o.stop(t + dur + 0.02);
}
function noiseBurst(dur, { freq = 900, gain = 0.12, type = 'bandpass', delay = 0 } = {}) {
  if (!settings.sound || !audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const len = Math.max(1, audioCtx.sampleRate * dur);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = audioCtx.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(masterGain);
  src.start(t);
}
const sfx = {
  grow() { noiseBurst(0.14, { freq: 750 + Math.random() * 350, gain: 0.10 }); tone(196, 0.1, { type: 'triangle', gain: 0.05, slide: 60 }); },
  hook() { tone(880, 0.35, { gain: 0.16 }); tone(1318, 0.45, { gain: 0.12, delay: 0.07 }); },
  sun() { tone(1568, 0.3, { gain: 0.10 }); tone(2093, 0.35, { gain: 0.07, delay: 0.06 }); },
  denial() { tone(138, 0.13, { type: 'square', gain: 0.10, slide: -40 }); },
  prune() { noiseBurst(0.08, { freq: 2600, gain: 0.14, type: 'highpass' }); },
  wait() { noiseBurst(0.2, { freq: 420, gain: 0.05 }); },
  click() { tone(660, 0.06, { type: 'triangle', gain: 0.08 }); },
  boxed() { tone(233, 0.3, { type: 'triangle', gain: 0.12, slide: -60 }); },
  aphid() { tone(1175, 0.16, { type: 'square', gain: 0.05, slide: -500 }); tone(1568, 0.12, { type: 'square', gain: 0.04, delay: 0.09, slide: -700 }); },
  nibble() { noiseBurst(0.12, { freq: 1800, gain: 0.13 }); tone(294, 0.25, { type: 'triangle', gain: 0.11, slide: -120 }); },
  shade() { tone(175, 0.5, { type: 'sine', gain: 0.08, slide: -45 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, { gain: 0.15, delay: i * 0.11 })); },
  lost() { [392, 330, 262].forEach((f, i) => tone(f, 0.45, { type: 'triangle', gain: 0.13, delay: i * 0.16 })); },
};

// ---------- renderer / scene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
let camCenter = new THREE.Vector3(0, 2.6, 0);
let camDist = 13;
let trauma = 0;

const hemi = new THREE.HemisphereLight(0xcdd8f2, 0x5a4a38, 0.85);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xffd9a0, 2.4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1536, 1536);
sunLight.shadow.camera.left = -9; sunLight.shadow.camera.right = 9;
sunLight.shadow.camera.top = 10; sunLight.shadow.camera.bottom = -4;
sunLight.shadow.bias = -0.0004;
scene.add(sunLight, sunLight.target);
const lanternLight = new THREE.PointLight(0xffb45e, 14, 9, 1.8);
scene.add(lanternLight);
const fill = new THREE.DirectionalLight(0x9db4e8, 0.5);
fill.position.set(6, 4, 9);
scene.add(fill);

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (screen === 'play') showOverlay('pause');
});

// ---------- procedural textures ----------
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const plasterTex = canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#e2c69a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    const x = hash(i) * w, y = hash(i + 9000) * h;
    g.fillStyle = hash(i + 4000) > 0.5 ? 'rgba(196,164,116,.35)' : 'rgba(250,238,210,.4)';
    g.fillRect(x, y, 2.4, 2.4);
  }
  for (let i = 0; i < 46; i++) { // soft weather stains + warm patches
    const x = hash(i + 700) * w, y = hash(i + 800) * h, r = 30 + hash(i + 900) * 110;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, hash(i) > 0.5 ? 'rgba(190,150,100,.20)' : 'rgba(255,244,214,.22)');
    rg.addColorStop(1, 'rgba(190,150,100,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(140,110,74,.35)'; g.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) { // hairline cracks
    let x = hash(i + 1100) * w, y = hash(i + 1200) * h;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (hash(i * 7 + k) - 0.5) * 36; y += 14 + hash(i + k) * 22; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(170,138,96,.28)'; g.lineWidth = 2;
  for (let y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (let r = 0; r < h / 64; r++) {
    for (let x = (r % 2) * 64; x <= w; x += 128) {
      g.beginPath(); g.moveTo(x, r * 64); g.lineTo(x, r * 64 + 64); g.stroke();
    }
  }
});
plasterTex.repeat.set(2.2, 1.6);
const woodTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#7a5636'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(${52 + hash(i) * 40},${34 + hash(i + 5) * 26},18,${0.25 + hash(i + 9) * 0.3})`;
    g.lineWidth = 1 + hash(i + 3) * 3;
    g.beginPath();
    const y = hash(i + 20) * h;
    g.moveTo(0, y);
    g.bezierCurveTo(w * 0.3, y + (hash(i + 7) - 0.5) * 14, w * 0.7, y + (hash(i + 11) - 0.5) * 14, w, y);
    g.stroke();
  }
});
const grassTex = canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#3f5c33'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const x = hash(i + 20000) * w, y = hash(i + 30000) * h;
    g.strokeStyle = hash(i) > 0.6 ? 'rgba(122,160,84,.7)' : 'rgba(38,66,34,.8)';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i + 6) - 0.5) * 5, y - 4 - hash(i + 8) * 6); g.stroke();
  }
  for (let i = 0; i < 60; i++) { // mossy patches
    const x = hash(i + 41000) * w, y = hash(i + 42000) * h, r = 18 + hash(i + 43000) * 60;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, hash(i) > 0.5 ? 'rgba(96,138,66,.35)' : 'rgba(30,52,30,.4)');
    rg.addColorStop(1, 'rgba(30,52,30,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 260; i++) { // tiny lawn flowers
    g.fillStyle = ['rgba(240,230,200,.85)','rgba(190,160,230,.85)','rgba(240,200,120,.85)'][i % 3];
    g.beginPath(); g.arc(hash(i + 44000) * w, hash(i + 45000) * h, 1.8, 0, 7); g.fill();
  }
});
grassTex.repeat.set(7, 4);
const stoneTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#8d8578'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = hash(i + 50000) > 0.5 ? 'rgba(110,102,90,.5)' : 'rgba(168,160,146,.5)';
    g.fillRect(hash(i) * w, hash(i + 60000) * h, 3, 3);
  }
  g.strokeStyle = 'rgba(80,74,64,.55)'; g.lineWidth = 3;
  g.strokeRect(4, 4, w / 2 - 6, h / 2 - 6); g.strokeRect(w / 2 + 2, 4, w / 2 - 6, h / 2 - 6);
  g.strokeRect(4, h / 2 + 2, w / 2 - 6, h / 2 - 6); g.strokeRect(w / 2 + 2, h / 2 + 2, w / 2 - 6, h / 2 - 6);
});

const roofTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#a85a3c'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
    g.fillStyle = `rgba(${140 + hash(r * 9 + c) * 60},${66 + hash(r + c * 7) * 30},40,.55)`;
    g.beginPath(); g.arc(c * 44 + 22, r * 44 + 40, 21, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(90,44,28,.6)'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(c * 44 + 22, r * 44 + 40, 21, Math.PI, 0); g.stroke();
  }
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = hash(i + 51000) > 0.5 ? 'rgba(255,210,170,.18)' : 'rgba(80,40,26,.22)';
    g.fillRect(hash(i) * w, hash(i + 52000) * h, 2.4, 2.4);
  }
});
roofTex.repeat.set(4, 1.4);

// ---------- shared materials / geometries ----------
const MAT = {
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.94 }),
  wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x5d4026, roughness: 0.9 }),
  trellis: new THREE.MeshStandardMaterial({ map: woodTex, color: 0xc7a071, roughness: 0.85 }),
  terra: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.9 }),
  terraDark: new THREE.MeshStandardMaterial({ color: 0x8c4630, roughness: 0.92 }),
  shutter: new THREE.MeshStandardMaterial({ color: 0x4d8474, roughness: 0.75 }),
  shutterDark: new THREE.MeshStandardMaterial({ color: 0x38655a, roughness: 0.8 }),
  windowGlow: new THREE.MeshStandardMaterial({ color: 0xffc06a, emissive: 0xff9a3c, emissiveIntensity: 1.5 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
  vine: new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 0.8 }),
  vineOld: new THREE.MeshStandardMaterial({ color: 0x6b5a38, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x568c3e, roughness: 0.7 }),
  leafLight: new THREE.MeshStandardMaterial({ color: 0x7fae54, roughness: 0.75 }),
  thorn: new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: 0.95 }),
  thornTip: new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.6 }),
  berry: new THREE.MeshStandardMaterial({ color: 0xa83240, roughness: 0.45 }),
  hookHalo: new THREE.MeshStandardMaterial({ color: 0x46306e, roughness: 0.9, transparent: true, opacity: 0.34 }),
  thornLeaf: new THREE.MeshStandardMaterial({ color: 0x2f4a2c, roughness: 0.9 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xd9b25e, emissive: 0x6b4d12, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.8 }),
  sunPatch: new THREE.MeshStandardMaterial({ color: 0xf2b84b, emissive: 0xd98a1e, emissiveIntensity: 0.85, roughness: 0.6 }),
  sunSpent: new THREE.MeshStandardMaterial({ color: 0xb99a62, emissive: 0x6b5322, emissiveIntensity: 0.25, roughness: 0.8 }),
  aphid: new THREE.MeshStandardMaterial({ color: 0x9cc24e, emissive: 0x2c4a10, emissiveIntensity: 0.35, roughness: 0.55 }),
  lavender: new THREE.MeshStandardMaterial({ color: 0x7a62b8, roughness: 0.8 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 0.95, flatShading: true }),
  silhouette: new THREE.MeshStandardMaterial({ color: 0x3c3a5e, roughness: 1 }),
  treeDark: new THREE.MeshStandardMaterial({ color: 0x2e4a30, roughness: 1, flatShading: true }),
};
const BLOSSOM_MATS = [0x9a7fc4, 0x8465b4, 0xb198d8, 0x7556a4].map((c) =>
  new THREE.MeshStandardMaterial({ color: c, emissive: 0x2c1e4e, emissiveIntensity: 0.28, roughness: 0.65 }));
const BLOSSOM_DIM = new THREE.MeshStandardMaterial({
  color: 0xa58ac8, emissive: 0x3d2a63, emissiveIntensity: 0.4,
  roughness: 0.8, transparent: true, opacity: 0.88,
});

// ---------- level scene ----------
let levelGroup = null, vineGroup = null, tipCurl = null;
let hookVisuals = new Map(), sunVisuals = new Map();
let shadeWash = null, shadeNext = null;
let disposables = [];
let currentLevel = LEVELS[0];

const cellX = (level, x) => x - (level.w - 1) / 2;
const cellY = (y) => y + 0.55;

function box(w, h, d, mat, x, y, z, parent) {
  const geo = new THREE.BoxGeometry(w, h, d);
  disposables.push(geo);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function blossomCluster(scale = 1, dim = false) {
  const g = new THREE.Group();
  const rows = [3, 5, 4, 3, 2, 1];
  rows.forEach((count, r) => {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.SphereGeometry(0.085 - r * 0.009, 8, 7);
      disposables.push(geo);
      const m = new THREE.Mesh(geo, dim ? BLOSSOM_DIM : BLOSSOM_MATS[(r + i) % BLOSSOM_MATS.length]);
      const a = (i / Math.max(1, count)) * Math.PI * 2 + r * 0.9;
      const rad = r === 0 ? 0.05 : 0.11 - r * 0.014;
      m.position.set(Math.cos(a) * rad, -r * 0.115, Math.sin(a) * rad * 0.7 + 0.03);
      m.castShadow = true;
      g.add(m);
    }
  });
  const sepalGeo = new THREE.ConeGeometry(0.09, 0.14, 7);
  disposables.push(sepalGeo);
  const sepal = new THREE.Mesh(sepalGeo, MAT.leaf);
  sepal.position.y = 0.1; sepal.rotation.x = Math.PI;
  g.add(sepal);
  g.scale.setScalar(scale);
  return g;
}

function buildLevel(level) {
  currentLevel = level;
  if (levelGroup) {
    scene.remove(levelGroup);
    for (const d of disposables) d.dispose?.();
  }
  disposables = [];
  hookVisuals = new Map(); sunVisuals = new Map();
  levelGroup = new THREE.Group();
  scene.add(levelGroup);
  const { w, h } = level;
  const wallW = w + 2.6, wallTop = h + 1.05, wallBot = -1.0;

  scene.fog = new THREE.Fog(level.fog, 24, 58);
  sunLight.color.set(level.sun);
  sunLight.position.set(level.sunAt[0], level.sunAt[1] + 5, 7);

  // Sky gradient + low sun + distant silhouettes.
  const skyTex = canvasTexture(64, 512, (g, gw, gh) => {
    const grad = g.createLinearGradient(0, 0, 0, gh);
    const top = '#' + level.sky[0].toString(16).padStart(6, '0');
    const hor = '#' + level.sky[1].toString(16).padStart(6, '0');
    grad.addColorStop(0, top); grad.addColorStop(0.55, hor); grad.addColorStop(1, hor);
    g.fillStyle = grad; g.fillRect(0, 0, gw, gh);
  });
  disposables.push(skyTex);
  const skyGeo = new THREE.PlaneGeometry(90, 27);
  disposables.push(skyGeo);
  const sky = new THREE.Mesh(skyGeo,
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  sky.position.set(0, 6.5, -20);
  levelGroup.add(sky);
  const sunGeo = new THREE.CircleGeometry(1.5, 32);
  disposables.push(sunGeo);
  const sunDisc = new THREE.Mesh(sunGeo,
    new THREE.MeshBasicMaterial({ color: level.sun, fog: false }));
  sunDisc.position.set(level.sunAt[0] * 1.6, level.sunAt[1] + 1.2, -19);
  levelGroup.add(sunDisc);
  const glowGeo = new THREE.CircleGeometry(3.1, 32);
  disposables.push(glowGeo);
  const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({
    color: level.sun, transparent: true, opacity: 0.22, fog: false,
  }));
  glow.position.copy(sunDisc.position); glow.position.z -= 0.1;
  levelGroup.add(glow);
  // Dusk stars + drifting cloud silhouettes.
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    starPos[i * 3] = (hash(i + 61000) - 0.5) * 56;
    starPos[i * 3 + 1] = 4.5 + hash(i + 62000) * 11;
    starPos[i * 3 + 2] = -18.5;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  disposables.push(starGeo);
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xfff2d8, size: 0.09, transparent: true, opacity: 0.8, fog: false,
  }));
  disposables.push(stars.material);
  levelGroup.add(stars);
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0x2e2a52, transparent: true, opacity: 0.34, fog: false });
  disposables.push(cloudMat);
  for (let i = 0; i < 7; i++) {
    const cg = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const cGeo = new THREE.SphereGeometry(0.7 + hash(i * 5 + k) * 0.8, 10, 8);
      disposables.push(cGeo);
      const puff = new THREE.Mesh(cGeo, cloudMat);
      puff.position.set(k * 1.1 - 1.6, (hash(i + k * 3) - 0.5) * 0.4, 0);
      puff.scale.y = 0.42;
      cg.add(puff);
    }
    cg.position.set((hash(i + 63000) - 0.5) * 34, 7.5 + hash(i + 64000) * 5.5, -16 - hash(i) * 2);
    levelGroup.add(cg);
  }
  // Neighbouring roof + hill silhouettes, tree.
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3.4, 0); roofShape.lineTo(0, 2.2); roofShape.lineTo(3.4, 0); roofShape.lineTo(3.4, -3); roofShape.lineTo(-3.4, -3); roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.4, bevelEnabled: false });
  disposables.push(roofGeo);
  const neighbour = new THREE.Mesh(roofGeo, MAT.silhouette);
  neighbour.position.set(-wallW / 2 - 3.6, 2.6, -7);
  levelGroup.add(neighbour);
  const neighbour2 = new THREE.Mesh(roofGeo, MAT.silhouette);
  neighbour2.position.set(wallW / 2 + 4.2, 1.8, -9);
  neighbour2.scale.setScalar(1.25);
  levelGroup.add(neighbour2);
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.4, 7);
  disposables.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, MAT.woodDark);
  trunk.position.set(wallW / 2 + 2.4, 0.8, -2.6);
  trunk.castShadow = true;
  levelGroup.add(trunk);
  [[0, 3.4, 0, 1.7], [-1, 2.7, 0.3, 1.2], [1, 2.8, -0.2, 1.3], [0.2, 4.3, 0, 1.15]].forEach(([dx, dy, dz, r], i) => {
    const geo = new THREE.IcosahedronGeometry(r, 1);
    disposables.push(geo);
    const blob = new THREE.Mesh(geo, i % 2 ? MAT.treeDark : MAT.thornLeaf);
    blob.position.set(wallW / 2 + 2.4 + dx, dy, -2.6 + dz);
    blob.rotation.set(hash(i) * 3, hash(i + 4) * 3, 0);
    blob.castShadow = true;
    levelGroup.add(blob);
  });

  // Cottage wall + timber frame.
  box(wallW, wallTop - wallBot, 0.45, MAT.plaster, 0, (wallTop + wallBot) / 2, -0.42, levelGroup);
  box(wallW + 0.24, 0.3, 0.56, MAT.wood, 0, wallBot + 0.15, -0.4, levelGroup);
  box(0.3, wallTop - wallBot, 0.56, MAT.wood, -wallW / 2 + 0.15, (wallTop + wallBot) / 2, -0.4, levelGroup);
  box(0.3, wallTop - wallBot, 0.56, MAT.wood, wallW / 2 - 0.15, (wallTop + wallBot) / 2, -0.4, levelGroup);
  box(wallW, 0.26, 0.56, MAT.wood, 0, h + 0.72, -0.4, levelGroup);

  // Terracotta roof edge.
  const roofSlab = box(wallW + 1.3, 0.22, 2.5, MAT.terra, 0, wallTop + 0.62, -0.55, levelGroup);
  roofSlab.rotation.x = 0.42;
  const ridgeGeo = new THREE.CylinderGeometry(0.17, 0.17, wallW + 1.3, 10);
  disposables.push(ridgeGeo);
  const ridge = new THREE.Mesh(ridgeGeo, MAT.terraDark);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(0, wallTop + 1.12, -1.55);
  ridge.castShadow = true;
  levelGroup.add(ridge);
  for (let i = 0; i < Math.floor(wallW + 1); i++) {
    const tileGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.9, 8, 1, false, 0, Math.PI);
    disposables.push(tileGeo);
    const tile = new THREE.Mesh(tileGeo, i % 2 ? MAT.terra : MAT.terraDark);
    tile.rotation.set(Math.PI / 2 + 0.42, 0, 0);
    tile.position.set(-wallW / 2 - 0.4 + i * 1.02, wallTop + 0.66, -0.5);
    tile.castShadow = true;
    levelGroup.add(tile);
  }
  const gutterGeo = new THREE.CylinderGeometry(0.11, 0.11, wallW + 1.1, 8);
  disposables.push(gutterGeo);
  const gutter = new THREE.Mesh(gutterGeo, MAT.woodDark);
  gutter.rotation.z = Math.PI / 2;
  gutter.position.set(0, wallTop + 0.08, 0.62);
  levelGroup.add(gutter);
  // Established wisteria racemes hanging from the eaves corners
  // and swagging along the top beam — the cottage's old vine.
  for (let i = 0; i < 9; i++) {
    const hx = -wallW / 2 + 0.5 + (i / 8) * (wallW - 1);
    const hang = blossomCluster(0.85 + hash(i + 71) * 0.5, i % 3 === 2);
    hang.position.set(hx, wallTop - 0.12 - Math.sin((i / 8) * Math.PI) * 0.18, 0.18);
    levelGroup.add(hang);
    const leafGeo2 = new THREE.SphereGeometry(0.19, 8, 6);
    disposables.push(leafGeo2);
    const lf = new THREE.Mesh(leafGeo2, i % 2 ? MAT.leaf : MAT.leafLight);
    lf.scale.set(1.25, 0.55, 0.6);
    lf.position.set(hx + 0.24, wallTop + 0.02, 0.12);
    lf.rotation.z = (hash(i + 72) - 0.5) * 0.9;
    lf.castShadow = true;
    levelGroup.add(lf);
  }
  // Corner climbers: old woody stems up both margins.
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 7; i++) {
      const lfGeo = new THREE.SphereGeometry(0.2, 8, 6);
      disposables.push(lfGeo);
      const lf = new THREE.Mesh(lfGeo, i % 2 ? MAT.leaf : MAT.thornLeaf);
      lf.scale.set(1.2, 0.6, 0.55);
      lf.position.set(side * (wallW / 2 - 0.42) + (hash(i + side * 9) - 0.5) * 0.3,
        -0.4 + i * ((h + 0.6) / 7), 0.02);
      lf.rotation.z = side * (0.5 + hash(i) * 0.5);
      lf.castShadow = true;
      levelGroup.add(lf);
    }
  });

  // Trellis lattice over the play grid.
  for (let x = 0; x <= w; x++) {
    box(0.055, h, 0.055, MAT.trellis, cellX(level, x) - 0.5, cellY(h / 2 - 0.5), -0.08, levelGroup)
      .castShadow = false;
  }
  for (let y = 0; y <= h; y++) {
    box(w, 0.055, 0.055, MAT.trellis, 0, cellY(y) - 0.5, -0.08, levelGroup)
      .castShadow = false;
  }
  // Diagonal cross-laths at the corners for craft.
  [[-1, 0], [1, 0], [-1, h - 1], [1, h - 1]].forEach(([side, gy]) => {
    const lath = box(1.35, 0.05, 0.05, MAT.trellis,
      side * (w / 2 - 0.5), cellY(gy), -0.06, levelGroup);
    lath.rotation.z = side * 0.72;
    lath.castShadow = false;
  });

  // Evening shade: plum wash over the shaded columns (bound
  // from Wall VII — width follows shadeCols; sealed walls show
  // a faint hint on the west margin). A paler strip previews
  // the next column the shade will take.
  const shadeGeo = new THREE.PlaneGeometry(1, h + 1.6);
  disposables.push(shadeGeo);
  const shadeTex = canvasTexture(128, 8, (g, gw, gh) => {
    const grad = g.createLinearGradient(0, 0, gw, 0);
    grad.addColorStop(0, '#241a44');
    grad.addColorStop(0.85, '#2e214e');
    grad.addColorStop(1, '#4a3870');
    g.fillStyle = grad; g.fillRect(0, 0, gw, gh);
  });
  disposables.push(shadeTex);
  shadeWash = new THREE.Mesh(shadeGeo, new THREE.MeshBasicMaterial({
    map: shadeTex, transparent: true, opacity: 0.16, depthWrite: false,
  }));
  shadeWash.position.set(-wallW / 2 + 0.75, h / 2 + 0.3, -0.12);
  shadeWash.scale.x = 1.5;
  levelGroup.add(shadeWash);
  shadeNext = new THREE.Mesh(shadeGeo, new THREE.MeshBasicMaterial({
    color: 0x3a2c5c, transparent: true, opacity: 0.10, depthWrite: false,
  }));
  shadeNext.position.set(0, h / 2 + 0.3, -0.12);
  shadeNext.visible = false;
  levelGroup.add(shadeNext);

  // Blocked cells: shutters and thorn brambles.
  for (const b of level.blocked) {
    const cx = cellX(level, b.x), cy = cellY(b.y);
    if (b.kind === 'shutter') {
      const g = new THREE.Group();
      g.position.set(cx, cy, -0.05);
      const glowPlane = box(0.8, 0.86, 0.04, MAT.windowGlow, 0, 0, -0.1, g);
      glowPlane.castShadow = false;
      box(0.94, 0.09, 0.1, MAT.shutterDark, 0, 0.46, 0.02, g);
      box(0.94, 0.09, 0.1, MAT.shutterDark, 0, -0.46, 0.02, g);
      box(0.09, 0.98, 0.1, MAT.shutterDark, -0.46, 0, 0.02, g);
      box(0.09, 0.98, 0.1, MAT.shutterDark, 0.46, 0, 0.02, g);
      box(0.07, 0.9, 0.08, MAT.shutterDark, 0, 0, 0.03, g);
      for (let i = 0; i < 7; i++) {
        const slat = box(0.82, 0.085, 0.035, i % 2 ? MAT.shutter : MAT.shutterDark,
          0, 0.36 - i * 0.12, 0.05, g);
        slat.rotation.x = 0.65;
      }
      const knobGeo = new THREE.SphereGeometry(0.045, 8, 7);
      disposables.push(knobGeo);
      const knob = new THREE.Mesh(knobGeo, MAT.brass);
      knob.position.set(0.09, 0, 0.12);
      g.add(knob);
      levelGroup.add(g);
    } else {
      const g = new THREE.Group();
      g.position.set(cx, cy, 0.02);
      for (let i = 0; i < 3; i++) {
        const arcGeo = new THREE.TorusGeometry(0.34 - i * 0.07, 0.03, 6, 14, Math.PI * 1.25);
        disposables.push(arcGeo);
        const arc = new THREE.Mesh(arcGeo, MAT.thorn);
        arc.rotation.z = i * 2.1 + 0.4;
        arc.position.z = i * 0.05;
        arc.castShadow = true;
        g.add(arc);
      }
      for (let i = 0; i < 9; i++) {
        const thornGeo = new THREE.ConeGeometry(0.035, 0.16, 5);
        disposables.push(thornGeo);
        const thorn = new THREE.Mesh(thornGeo, MAT.thornTip);
        const a = hash(i * 3 + b.x) * Math.PI * 2;
        thorn.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.08);
        thorn.rotation.z = a - Math.PI / 2;
        g.add(thorn);
        const leafGeo = new THREE.SphereGeometry(0.11, 7, 6);
        disposables.push(leafGeo);
        const leaf = new THREE.Mesh(leafGeo, MAT.thornLeaf);
        leaf.scale.set(1.3, 0.55, 0.5);
        leaf.position.set(Math.cos(a + 0.7) * 0.36, Math.sin(a + 0.7) * 0.36, 0.04);
        leaf.rotation.z = a;
        leaf.castShadow = true;
        g.add(leaf);
        if (i % 3 === 0) { // crimson hips — thorns, not hooks
          const berryGeo = new THREE.SphereGeometry(0.055, 8, 7);
          disposables.push(berryGeo);
          const berry = new THREE.Mesh(berryGeo, MAT.berry);
          berry.position.set(Math.cos(a + 1.4) * 0.33, Math.sin(a + 1.4) * 0.33, 0.12);
          berry.castShadow = true;
          g.add(berry);
        }
      }
      levelGroup.add(g);
    }
  }

  // Sun patches: golden disc with rays on the plaster.
  for (const [sx, sy] of level.suns) {
    const g = new THREE.Group();
    g.position.set(cellX(level, sx), cellY(sy), -0.1);
    const haloGeo = new THREE.CircleGeometry(0.46, 24);
    disposables.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
      color: 0xf2b84b, transparent: true, opacity: 0.28, depthWrite: false,
    }));
    disposables.push(halo.material);
    halo.position.z = -0.02;
    halo.userData.keepMat = true;
    g.add(halo);
    const discGeo = new THREE.CircleGeometry(0.32, 24);
    disposables.push(discGeo);
    const disc = new THREE.Mesh(discGeo, MAT.sunPatch);
    g.add(disc);
    for (let i = 0; i < 8; i++) {
      const ray = box(0.05, 0.2, 0.02, MAT.sunPatch, 0, 0.42, 0, g);
      ray.castShadow = false;
      const holder = new THREE.Group();
      holder.rotation.z = (i / 8) * Math.PI * 2;
      g.remove(ray); holder.add(ray); g.add(holder);
    }
    levelGroup.add(g);
    sunVisuals.set(sx + ',' + sy, g);
  }

  // Blossom hooks: brass hook + dim cluster until touched.
  for (const [hx, hy] of level.hooks) {
    const g = new THREE.Group();
    g.position.set(cellX(level, hx), cellY(hy), 0.06);
    const haloGeo = new THREE.CircleGeometry(0.4, 24);
    disposables.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, MAT.hookHalo);
    halo.position.z = -0.14;
    g.add(halo);
    const ringGeo = new THREE.TorusGeometry(0.21, 0.04, 8, 22);
    disposables.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, MAT.brass);
    ring.castShadow = true;
    g.add(ring);
    const hookGeo = new THREE.TorusGeometry(0.1, 0.026, 8, 14, Math.PI * 1.3);
    disposables.push(hookGeo);
    const hook = new THREE.Mesh(hookGeo, MAT.brass);
    hook.position.set(0, 0.24, 0);
    hook.rotation.z = Math.PI * 0.85;
    g.add(hook);
    const dim = blossomCluster(1.18, true);
    dim.position.set(0, -0.02, 0.1);
    g.add(dim);
    const vivid = blossomCluster(1.34, false);
    vivid.position.set(0, -0.02, 0.12);
    vivid.visible = false;
    g.add(vivid);
    levelGroup.add(g);
    hookVisuals.set(hx + ',' + hy, { group: g, dim, vivid });
  }

  // Aphid seeds: pale green eggs clustered in the cell corner;
  // larger with a warning ring once aphids bind (Wall VIII+).
  for (const [ax, ay] of level.aphidSeeds) {
    const bound = level.rules.aphids;
    if (bound) {
      const ringGeo = new THREE.TorusGeometry(0.3, 0.02, 6, 20);
      disposables.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, MAT.aphid);
      ring.position.set(cellX(level, ax) + 0.24, cellY(ay) - 0.26, 0.04);
      levelGroup.add(ring);
    }
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.SphereGeometry(bound ? 0.055 : 0.035, 7, 6);
      disposables.push(geo);
      const dot = new THREE.Mesh(geo, MAT.aphid);
      dot.position.set(cellX(level, ax) + 0.24 + (hash(i + ax) - 0.5) * 0.2,
        cellY(ay) - 0.26 + (hash(i * 3 + ay) - 0.5) * 0.2, 0.06);
      levelGroup.add(dot);
    }
  }

  // Stone planter at the root + plant tag stick.
  const rx = cellX(level, level.root.x);
  box(1.25, 0.62, 0.95, MAT.stone, rx, -0.62, 0.28, levelGroup);
  box(1.42, 0.14, 1.08, MAT.stone, rx, -0.28, 0.28, levelGroup);
  const soilGeo = new THREE.CircleGeometry(0.52, 18);
  disposables.push(soilGeo);
  const soil = new THREE.Mesh(soilGeo, MAT.soil);
  soil.rotation.x = -Math.PI / 2;
  soil.position.set(rx, -0.2, 0.28);
  soil.receiveShadow = true;
  levelGroup.add(soil);
  const stemGeo = new THREE.CylinderGeometry(0.05, 0.085, 0.85, 7);
  disposables.push(stemGeo);
  const stem = new THREE.Mesh(stemGeo, MAT.vineOld);
  stem.position.set(rx, 0.18, 0.14);
  stem.rotation.x = 0.18;
  stem.castShadow = true;
  levelGroup.add(stem);
  const tagStick = box(0.05, 0.7, 0.05, MAT.wood, rx + 0.48, 0.05, 0.5, levelGroup);
  tagStick.rotation.z = -0.16;
  const tagCard = box(0.42, 0.3, 0.03,
    new THREE.MeshStandardMaterial({ color: 0xf6ecd7, roughness: 0.9 }),
    rx + 0.55, 0.42, 0.52, levelGroup);
  disposables.push(tagCard.material);
  tagCard.rotation.set(-0.12, 0.25, -0.1);

  // Lantern on the east margin, warm point light.
  const lx = wallW / 2 - 0.62, ly = h - 0.4;
  box(0.5, 0.07, 0.07, MAT.woodDark, lx - 0.1, ly + 0.62, 0.25, levelGroup);
  const lampGlass = box(0.3, 0.4, 0.3, MAT.windowGlow, lx + 0.12, ly + 0.28, 0.3, levelGroup);
  lampGlass.castShadow = false;
  const lampCapGeo = new THREE.ConeGeometry(0.3, 0.22, 4);
  disposables.push(lampCapGeo);
  const lampCap = new THREE.Mesh(lampCapGeo, MAT.woodDark);
  lampCap.position.set(lx + 0.12, ly + 0.58, 0.3);
  lampCap.rotation.y = Math.PI / 4;
  lampCap.castShadow = true;
  levelGroup.add(lampCap);
  box(0.36, 0.06, 0.36, MAT.woodDark, lx + 0.12, ly + 0.05, 0.3, levelGroup);
  lanternLight.position.set(lx + 0.12, ly + 0.3, 0.85);

  // Garden foreground: lawn, stepping stones, tufts, lavender, rocks.
  const groundGeo = new THREE.PlaneGeometry(70, 34);
  disposables.push(groundGeo);
  const ground = new THREE.Mesh(groundGeo, MAT.grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.94, 7);
  ground.receiveShadow = true;
  levelGroup.add(ground);
  for (let i = 0; i < 5; i++) {
    const stoneGeo = new THREE.CylinderGeometry(0.42 + hash(i) * 0.14, 0.5, 0.09, 9);
    disposables.push(stoneGeo);
    const stone = new THREE.Mesh(stoneGeo, MAT.rock);
    stone.position.set(rx + (hash(i + 3) - 0.5) * 0.7, -0.9, 1.5 + i * 0.95);
    stone.receiveShadow = true; stone.castShadow = true;
    levelGroup.add(stone);
  }
  const tuftGeo = new THREE.ConeGeometry(0.16, 0.5, 6);
  disposables.push(tuftGeo);
  for (let i = 0; i < 80; i++) {
    const tuft = new THREE.Mesh(tuftGeo, i % 3 ? MAT.leaf : MAT.leafLight);
    const side = hash(i + 40) > 0.5 ? 1 : -1;
    tuft.position.set(side * (1.2 + hash(i) * (wallW / 2 + 2.4)),
      -0.72, 0.7 + hash(i + 80) * 4.6);
    tuft.rotation.z = (hash(i + 9) - 0.5) * 0.5;
    tuft.scale.setScalar(0.5 + hash(i + 21) * 0.65);
    levelGroup.add(tuft);
  }
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const px = side * (wallW / 2 - 0.4 - hash(i + 60) * 1.6);
    const pz = 0.9 + hash(i + 70) * 2.2;
    const stalkGeo = new THREE.CylinderGeometry(0.02, 0.03, 0.85, 5);
    disposables.push(stalkGeo);
    const stalk = new THREE.Mesh(stalkGeo, MAT.leaf);
    stalk.position.set(px, -0.55, pz);
    stalk.rotation.z = (hash(i) - 0.5) * 0.35;
    levelGroup.add(stalk);
    const spikeGeo = new THREE.ConeGeometry(0.09, 0.42, 7);
    disposables.push(spikeGeo);
    const spike = new THREE.Mesh(spikeGeo, MAT.lavender);
    spike.position.set(px + stalk.rotation.z * -0.4, 0.05, pz);
    spike.castShadow = true;
    levelGroup.add(spike);
  }
  for (let i = 0; i < 10; i++) {
    const rockGeo = new THREE.DodecahedronGeometry(0.16 + hash(i + 31) * 0.22, 0);
    disposables.push(rockGeo);
    const rock = new THREE.Mesh(rockGeo, MAT.rock);
    const side = hash(i + 51) > 0.5 ? 1 : -1;
    rock.position.set(side * (1.6 + hash(i + 61) * wallW / 2), -0.84, 0.8 + hash(i + 71) * 3.6);
    rock.rotation.set(hash(i) * 3, hash(i + 2) * 3, hash(i + 4) * 3);
    rock.castShadow = true; rock.receiveShadow = true;
    levelGroup.add(rock);
  }

  // Box hedge along the wall base + foreground flower drifts.
  for (let i = 0; i < Math.floor(wallW); i++) {
    const hedgeGeo = new THREE.IcosahedronGeometry(0.42 + hash(i + 81) * 0.14, 1);
    disposables.push(hedgeGeo);
    const hedge = new THREE.Mesh(hedgeGeo, i % 2 ? MAT.thornLeaf : MAT.treeDark);
    hedge.position.set(-wallW / 2 + 0.6 + i * 1.0, -0.72, 0.75 + (hash(i + 82) - 0.5) * 0.25);
    hedge.scale.y = 0.78;
    hedge.castShadow = true; hedge.receiveShadow = true;
    levelGroup.add(hedge);
  }
  const flowerMats = [0xe8d8f2, 0xf2c46b, 0xd88ab0].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  flowerMats.forEach((m) => disposables.push(m));
  for (let i = 0; i < 70; i++) {
    const fGeo = new THREE.SphereGeometry(0.05 + hash(i + 83) * 0.035, 7, 6);
    disposables.push(fGeo);
    const fl = new THREE.Mesh(fGeo, flowerMats[i % 3]);
    const side = hash(i + 84) > 0.5 ? 1 : -1;
    fl.position.set(side * (1.0 + hash(i + 85) * (wallW / 2 + 2.2)),
      -0.78 + hash(i + 86) * 0.22, 1.0 + hash(i + 87) * 4.2);
    levelGroup.add(fl);
  }
  // Picket fence wings at both garden edges.
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 6; i++) {
      const picket = box(0.11, 0.85, 0.05, MAT.wood,
        side * (wallW / 2 + 1.1 + i * 0.42), -0.55, 1.7, levelGroup);
      picket.rotation.y = side * -0.35;
      const tipGeo = new THREE.ConeGeometry(0.085, 0.16, 4);
      disposables.push(tipGeo);
      const tipM = new THREE.Mesh(tipGeo, MAT.wood);
      tipM.position.set(picket.position.x, -0.06, 1.7);
      tipM.rotation.y = Math.PI / 4 + side * -0.35;
      levelGroup.add(tipM);
    }
  });

  vineGroup = new THREE.Group();
  levelGroup.add(vineGroup);
  fitCamera();
}

function fitCamera() {
  const level = currentLevel;
  const aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  const boardW = level.w + 3.4, boardH = level.h + 3.6;
  const vFit = (boardH / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const hFit = (boardW / 2) / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect);
  camDist = Math.max(vFit, hFit) + 1.4;
  camCenter.set(aspect > 1.25 ? -0.85 : 0, level.h / 2 + 0.35, 0);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', fitCamera);

// ---------- vine rendering ----------
const leafGeoShared = new THREE.SphereGeometry(0.2, 8, 6);
let segmentAnims = [];
function rebuildVine(path, animateLast = false, aphids = []) {
  if (!vineGroup) return;
  while (vineGroup.children.length) vineGroup.remove(vineGroup.children[0]);
  segmentAnims = [];
  const level = currentLevel;
  const pts = path.map((c) => new THREE.Vector3(cellX(level, c.x), cellY(c.y), 0.14));
  path.forEach((cell, i) => {
    const seg = new THREE.Group();
    const p = pts[i];
    if (i === 0) {
      seg.position.copy(p);
      const budGeo = new THREE.SphereGeometry(0.13, 9, 8);
      disposables.push(budGeo);
      const bud = new THREE.Mesh(budGeo, MAT.vineOld);
      bud.castShadow = true;
      seg.add(bud);
    } else {
      const prev = pts[i - 1];
      seg.position.copy(prev);
      const dir = p.clone().sub(prev);
      const len = dir.length();
      const radius = THREE.MathUtils.lerp(0.11, 0.06, i / Math.max(1, path.length - 1));
      const cylGeo = new THREE.CylinderGeometry(radius * 0.82, radius, len, 8);
      disposables.push(cylGeo);
      const cyl = new THREE.Mesh(cylGeo, i < 3 ? MAT.vineOld : MAT.vine);
      cyl.position.copy(dir.clone().multiplyScalar(0.5));
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      cyl.castShadow = true;
      seg.add(cyl);
      // Two leaves per segment, alternating sides.
      for (let k = 0; k < 2; k++) {
        const leaf = new THREE.Mesh(leafGeoShared, (i + k) % 2 ? MAT.leaf : MAT.leafLight);
        const t = 0.35 + k * 0.4;
        const side = (i + k) % 2 ? 1 : -1;
        const perp = new THREE.Vector3(-dir.y, dir.x, 0).normalize().multiplyScalar(side * 0.17);
        leaf.position.copy(dir.clone().multiplyScalar(t)).add(perp);
        leaf.position.z += 0.06;
        leaf.scale.set(1.15, 0.55, 0.6);
        leaf.rotation.set(0.3, hash(i * 2 + k) * 1.2 - 0.6, Math.atan2(dir.y, dir.x) + side * 0.7);
        leaf.castShadow = true;
        seg.add(leaf);
      }
      if (level.hooks.some(([hx, hy]) => hx === cell.x && hy === cell.y)) {
        const cluster = blossomCluster(1.25, false);
        cluster.position.copy(dir).add(new THREE.Vector3(0, 0.05, 0.14));
        seg.add(cluster);
      }
    }
    vineGroup.add(seg);
    if (animateLast && i === path.length - 1 && i > 0) {
      seg.scale.setScalar(0.01);
      segmentAnims.push({ obj: seg, born: performance.now() });
    }
  });
  // Aphids riding the vine: plump green bodies with heads and
  // legs, sitting on their segment, facing the tip.
  for (const a of aphids) {
    if (a.index < 0 || a.index >= path.length) continue;
    const cell = path[a.index];
    const g = new THREE.Group();
    g.position.set(cellX(level, cell.x) + 0.16, cellY(cell.y) + 0.14, 0.3);
    const bodyGeo = new THREE.SphereGeometry(0.155, 10, 9);
    disposables.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, MAT.aphid);
    body.scale.set(1, 0.85, 0.9);
    body.castShadow = true;
    g.add(body);
    const headGeo = new THREE.SphereGeometry(0.085, 8, 7);
    disposables.push(headGeo);
    const head = new THREE.Mesh(headGeo, MAT.aphid);
    head.position.set(0.16, 0.04, 0.03);
    g.add(head);
    // Dark saddle stripe so the aphid reads against the leaves.
    const stripeGeo = new THREE.TorusGeometry(0.13, 0.03, 6, 14);
    disposables.push(stripeGeo);
    const stripe = new THREE.Mesh(stripeGeo, MAT.thorn);
    stripe.rotation.y = Math.PI / 2;
    stripe.position.z = 0.01;
    g.add(stripe);
    for (let i = 0; i < 3; i++) {
      const leg = box(0.2, 0.028, 0.028, MAT.thorn, -0.03 + i * 0.07, -0.14, 0.06, g);
      leg.rotation.z = -0.7 + i * 0.35;
      leg.castShadow = false;
    }
    vineGroup.add(g);
  }
  // Tendril tip curl + bud.
  const tip = pts[pts.length - 1];
  tipCurl = new THREE.Group();
  tipCurl.position.copy(tip).add(new THREE.Vector3(0, 0, 0.1));
  const curlGeo = new THREE.TorusGeometry(0.19, 0.045, 7, 18, Math.PI * 1.55);
  disposables.push(curlGeo);
  const curl = new THREE.Mesh(curlGeo, MAT.leafLight);
  curl.rotation.z = 0.7;
  curl.castShadow = true;
  tipCurl.add(curl);
  const budGeo = new THREE.SphereGeometry(0.11, 9, 8);
  disposables.push(budGeo);
  const bud = new THREE.Mesh(budGeo, BLOSSOM_MATS[2]);
  bud.position.set(0.17, 0.13, 0.02);
  tipCurl.add(bud);
  vineGroup.add(tipCurl);
}

function refreshCellVisuals(state) {
  // Shade wash tracks the bound columns; next column previewed.
  if (shadeWash) {
    const level = currentLevel;
    const cols = state.grows !== undefined ? shadeCols(state, level.rules) : 0;
    if (level.rules.shade) {
      shadeWash.material.opacity = 0.52;
      shadeWash.scale.x = Math.max(0.001, cols);
      shadeWash.position.x = -level.w / 2 + cols / 2;
      shadeWash.visible = cols > 0;
      if (shadeNext) {
        shadeNext.visible = cols < level.w;
        shadeNext.scale.x = 1;
        shadeNext.position.x = -level.w / 2 + cols + 0.5;
      }
    } else {
      shadeWash.material.opacity = 0.16;
      shadeWash.scale.x = 1.5;
      shadeWash.position.x = -(level.w + 2.6) / 2 + 0.75;
      shadeWash.visible = true;
      if (shadeNext) shadeNext.visible = false;
    }
  }
  const vine = new Set(state.path.map((c) => c.x + ',' + c.y));
  for (const [k, v] of hookVisuals) {
    const on = vine.has(k);
    v.dim.visible = !on;
    v.vivid.visible = on;
  }
  for (const [k, g] of sunVisuals) {
    const spent = state.sunUsed.includes(k);
    g.traverse((m) => { if (m.isMesh && !m.userData.keepMat) m.material = spent ? MAT.sunSpent : MAT.sunPatch; });
    g.scale.setScalar(spent ? 0.82 : 1);
  }
}

// ---------- particles & petals ----------
const PMAX = 420;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PMAX * 3);
const pCol = new Float32Array(PMAX * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.11, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false,
}));
particles.frustumCulled = false;
scene.add(particles);
const pData = Array.from({ length: PMAX }, () => ({ life: 0, vx: 0, vy: 0, vz: 0 }));
let pCursor = 0;
function burst(worldPos, hex, count = 16, speed = 1.6) {
  if (settings.reduceFlash) count = Math.ceil(count / 3);
  const color = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    const idx = pCursor; pCursor = (pCursor + 1) % PMAX;
    pPos[idx * 3] = worldPos.x; pPos[idx * 3 + 1] = worldPos.y; pPos[idx * 3 + 2] = worldPos.z;
    const a = Math.random() * Math.PI * 2, r = (0.3 + Math.random() * 0.7) * speed;
    pData[idx] = {
      life: 0.7 + Math.random() * 0.6,
      vx: Math.cos(a) * r, vy: Math.abs(Math.sin(a)) * r + 0.7, vz: 0.4 + Math.random() * 0.8,
    };
    const jitter = 0.85 + Math.random() * 0.3;
    pCol[idx * 3] = color.r * jitter; pCol[idx * 3 + 1] = color.g * jitter; pCol[idx * 3 + 2] = color.b * jitter;
  }
  pGeo.attributes.color.needsUpdate = true;
}
const PETALS = 70;
const petalGeo = new THREE.BufferGeometry();
const petalPos = new Float32Array(PETALS * 3);
for (let i = 0; i < PETALS; i++) {
  petalPos[i * 3] = (hash(i + 100) - 0.5) * 16;
  petalPos[i * 3 + 1] = hash(i + 200) * 9 - 0.5;
  petalPos[i * 3 + 2] = 0.6 + hash(i + 300) * 4;
}
petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({
  color: 0xd9c6f2, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false,
}));
petals.frustumCulled = false;
scene.add(petals);

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
const els = {
  hud: $('hud'), menu: $('menu'), how: $('how'), settings: $('settings'),
  pause: $('pause'), win: $('win'), lost: $('lost'),
  wallName: $('wall-name'), wallSub: $('wall-sub'), moves: $('moves-count'),
  movesSub: $('moves-sub'), pips: $('hook-pips'), hint: $('hint'),
  readout: $('readout'), banner: $('banner'), cards: $('wall-cards'),
  floaters: $('floaters'), winStamp: $('win-stamp'), winLine: $('win-line'),
  lostTitle: $('lost-title'), lostLine: $('lost-line'), nextBtn: $('next-btn'),
  chips: $('rule-chips'), pruneBtn: $('prune-btn'),
  winMenuBtn: $('win-menu-btn'),
  muteBtn: $('mute-btn'),
};
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
let screen = 'menu'; // menu | play | pause | win | lost
let sim = createState(1);
let readoutText = '';
let bannerTimer = null, overlayTimer = null;

function setReadout(text) {
  readoutText = text;
  els.readout.textContent = text;
}
function showBanner(text, ms = 1600) {
  els.banner.textContent = text;
  els.banner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => els.banner.classList.add('hidden'), ms);
}
function floater(cell, text, color = '#f6ecd7') {
  const v = new THREE.Vector3(cellX(currentLevel, cell.x), cellY(cell.y) + 0.4, 0.3);
  v.project(camera);
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.color = color;
  el.style.left = ((v.x * 0.5 + 0.5) * 100) + '%';
  el.style.top = ((-v.y * 0.5 + 0.5) * 100) + '%';
  els.floaters.appendChild(el);
  setTimeout(() => el.remove(), 1250);
}
function refreshHUD() {
  const level = currentLevel;
  els.wallName.textContent = level.name;
  els.wallSub.textContent = `${level.place} · Wall ${ROMAN[level.n - 1]}`;
  els.moves.textContent = sim.moves;
  els.movesSub.textContent = `par ${level.par} · water ${level.budget}`;
  els.hint.textContent = level.hint;
  const touched = hooksTouched(sim);
  els.pips.innerHTML = level.hooks.map((_, i) =>
    `<span class="pip${i < touched ? ' on' : ''}"></span>`).join('');
  els.muteBtn.textContent = settings.sound ? 'Snd' : 'Off';
  const chip = (live, label) =>
    `<span class="chip${live ? ' live' : ' sealed'}">${live ? '' : '? '}${label}</span>`;
  els.chips.innerHTML =
    chip(level.rules.shade, 'Shade drift · VII') +
    chip(level.rules.aphids, 'Aphids · VIII') +
    chip(level.rules.pruning, 'Pruning · IX');
  els.pruneBtn.classList.toggle('sealed-btn', !level.rules.pruning);
  els.pruneBtn.title = level.rules.pruning
    ? 'Prune the last segment (X) — costs 1 water'
    : 'Pruning is sealed until Wall IX';
}
function isUnlocked(n) {
  return unlockAll || n === 1 || !!ranks[n - 1];
}
function buildCards() {
  els.cards.innerHTML = '';
  for (const level of LEVELS) {
    const card = document.createElement('button');
    card.className = 'wall-card';
    const unlocked = isUnlocked(level.n);
    card.disabled = !unlocked;
    const rank = ranks[level.n];
    card.innerHTML =
      '<span class="tag-hole"></span>' +
      `<span class="wall-no">Wall ${ROMAN[level.n - 1]}</span>` +
      `<span class="wall-title">${level.name}</span>` +
      `<span class="wall-place">${level.place}</span>` +
      `<span class="wall-meta">${unlocked
        ? `${level.hooks.length} hooks · par ${level.par} · water ${level.budget}`
        : 'Still in bud — bloom the wall before'}</span>` +
      (rank ? `<span class="blossom-stamp">${rank}</span>` : '');
    card.addEventListener('click', () => { ensureAudio(); sfx.click(); startWall(level.n); });
    els.cards.appendChild(card);
  }
}
function showOverlay(name) {
  for (const k of ['menu', 'how', 'settings', 'pause', 'win', 'lost']) {
    els[k].classList.toggle('hidden', k !== name);
  }
  if (name) {
    const btn = els[name].querySelector('button:not(:disabled)');
    btn?.focus?.({ preventScroll: true });
  }
}
function toMenu() {
  screen = 'menu';
  sim = createState(1);
  clearTimeout(overlayTimer);
  els.hud.classList.add('hidden');
  buildLevel(levelByN(1));
  // Decorative half-grown vine behind the menu labels.
  const demo = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 },
    { x: 4, y: 0 }, { x: 5, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 1 },
    { x: 6, y: 2 }, { x: 6, y: 3 }, { x: 5, y: 3 }, { x: 4, y: 3 },
  ];
  rebuildVine(demo);
  refreshCellVisuals({ path: demo, sunUsed: ['3,0'] });
  buildCards();
  showOverlay('menu');
}
function startWall(n) {
  const level = levelByN(n);
  sim = createState(level.n);
  screen = 'play';
  clearTimeout(overlayTimer);
  buildLevel(level);
  rebuildVine(sim.path, false, sim.aphids);
  refreshCellVisuals(sim);
  els.hud.classList.remove('hidden');
  showOverlay(null);
  setReadout('The tendril stirs in the planter. Grow toward a blossom hook.');
  refreshHUD();
}
function restartWall() {
  if (screen === 'menu') return;
  ensureAudio(); sfx.click();
  startWall(currentLevel.n);
}

function doAction(action) {
  if (screen !== 'play') return;
  ensureAudio();
  const before = sim;
  const result = applyAction(sim, action);
  if (!result.ok) {
    setReadout(result.denial);
    sfx.denial();
    if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.16);
    return;
  }
  sim = result.state;
  const grew = result.events.some((e) => e.kind === 'grow');
  rebuildVine(sim.path, grew, sim.aphids);
  refreshCellVisuals(sim);
  const tip = sim.path[sim.path.length - 1];
  const tipWorld = new THREE.Vector3(cellX(currentLevel, tip.x), cellY(tip.y), 0.3);
  let message = null;
  for (const e of result.events) {
    if (e.kind === 'grow') {
      sfx.grow();
      burst(tipWorld, 0x7fae54, 7, 0.9);
      message = e.shaded
        ? 'Into the shade — that grow drank 2 water.'
        : 'The tendril reaches another cell.';
    } else if (e.kind === 'hook') {
      sfx.hook();
      burst(tipWorld, 0xb198d8, 26, 1.9);
      floater(tip, 'blossom hook!', '#d9c6f2');
      if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.22);
      message = `Blossom hook ${e.touched} of ${e.total} — the cluster opens.`;
      if (e.touched < e.total) showBanner(`Hook ${e.touched} of ${e.total}`, 1100);
    } else if (e.kind === 'sun') {
      sfx.sun();
      burst(tipWorld, 0xf2b84b, 20, 1.5);
      floater(tip, 'sun patch · +2 water', '#ffd98a');
      message = 'Sun patch — the tendril drinks light and refunds 2 water.';
    } else if (e.kind === 'wait') {
      sfx.wait();
      message = 'You wait, watering can in hand. The light does not wait with you.';
    } else if (e.kind === 'prune') {
      sfx.prune();
      message = 'Snip — the last segment falls. The tip retreats.';
    } else if (e.kind === 'boxed') {
      sfx.boxed();
      message = currentLevel.rules.pruning
        ? 'The tip is boxed in by its own vine. Press X to prune it back, or R to regrow.'
        : 'The tip is boxed in by its own vine. Press R to regrow — pocket hooks go last.';
      showBanner('Boxed in', 1400);
    } else if (e.kind === 'aphid-attach') {
      sfx.aphid();
      floater(tip, 'aphids!', '#b7d977');
      message = 'Aphids attach to that segment — they spread toward the tip. Keep growing away.';
    } else if (e.kind === 'aphid-nibble') {
      sfx.nibble();
      if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.3);
      floater({ x: e.x, y: e.y }, 'tip nibbled!', '#b7d977');
      showBanner('Tip nibbled', 1300);
      message = 'An aphid reached the tip and nibbled the segment clean off!';
    } else if (e.kind === 'shade') {
      sfx.shade();
      message = `Evening shade takes another column from the west (${e.cols} shaded).`;
    }
  }
  if (message) setReadout(message);
  refreshHUD();
  void before;

  if (sim.status === 'won') {
    const rank = rankFor(currentLevel, sim.moves);
    if (!ranks[currentLevel.n] || RANK_ORDER[rank] > RANK_ORDER[ranks[currentLevel.n]]) {
      ranks[currentLevel.n] = rank;
      store.set('wisteria-ranks', ranks);
    }
    sfx.win();
    burst(tipWorld, 0xd9c6f2, 60, 2.6);
    showBanner('The wall is in bloom', 1800);
    setReadout(`Every hook in bloom, ${sim.moves} water against par ${currentLevel.par}.`);
    overlayTimer = setTimeout(() => {
      screen = 'win';
      els.winStamp.textContent = rank;
      els.winLine.textContent =
        `${currentLevel.name} blooms in ${sim.moves} water (par ${currentLevel.par}, ` +
        `budget ${currentLevel.budget}) — blossom stamp ${rank}.`;
      const hasNext = currentLevel.n < LEVELS.length;
      els.nextBtn.querySelector('span').textContent = hasNext ? 'Next wall' : 'Garden labels';
      els.winMenuBtn.style.display = hasNext ? '' : 'none';
      showOverlay('win');
    }, 750);
  } else if (sim.status === 'lost') {
    sfx.lost();
    showBanner(sim.lostReason === 'aphid' ? 'Nibbled to the root' : 'The water is gone', 1800);
    overlayTimer = setTimeout(() => {
      screen = 'lost';
      els.lostTitle.textContent = sim.lostReason === 'aphid'
        ? 'Nibbled to the root' : 'The water is gone';
      els.lostLine.textContent = sim.lostReason === 'aphid'
        ? 'The aphids reached the root. Regrow the wall and route around their seeds.'
        : `${hooksTouched(sim)} of ${currentLevel.hooks.length} hooks in bloom when the ` +
          `water ran out at ${sim.moves}. Sun patches refund water — and pocket hooks go last.`;
      showOverlay('lost');
    }, 750);
  }
}

// ---------- input ----------
const KEY_DIRS = {
  w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down',
  a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
};
addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (e.repeat) return;
  if (screen === 'play') {
    if (KEY_DIRS[key]) { e.preventDefault(); doAction({ type: 'grow', dir: KEY_DIRS[key] }); }
    else if (key === '.') doAction({ type: 'wait' });
    else if (key === 'x') doAction({ type: 'prune' });
    else if (key === 'r') restartWall();
    else if (key === 'p') { screen = 'pause'; showOverlay('pause'); }
    else if (key === 'm') toggleMute();
    else if (key === 'escape') toMenu();
  } else if (screen === 'pause') {
    if (key === 'p' || key === 'escape') { screen = 'play'; showOverlay(null); }
    else if (key === 'm') toggleMute();
  } else if (screen === 'win' && key === 'enter') {
    nextWall();
  } else if (screen === 'lost' && (key === 'r' || key === 'enter')) {
    startWall(currentLevel.n);
  } else if (key === 'm') toggleMute();
});
function toggleMute() {
  ensureAudio();
  settings.sound = !settings.sound;
  store.set('wisteria-settings', settings);
  syncSettingsUI();
  refreshHUD();
}
function nextWall() {
  ensureAudio(); sfx.click();
  if (currentLevel.n < LEVELS.length) startWall(currentLevel.n + 1);
  else toMenu();
}

const raycaster = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'play') return;
  ensureAudio();
  const ndc = new THREE.Vector2(
    (e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.14);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(plane, hit)) return;
  const cx = Math.round(hit.x + (currentLevel.w - 1) / 2);
  const cy = Math.round(hit.y - 0.55);
  const tip = sim.path[sim.path.length - 1];
  const dx = cx - tip.x, dy = cy - tip.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    const dir = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'up' : 'down';
    doAction({ type: 'grow', dir });
  } else if (cx === tip.x && cy === tip.y) {
    setReadout('That is the tendril tip — grow it into a neighbouring cell.');
  } else {
    setReadout('The tendril only reaches the next cell — click beside the tip.');
    sfx.denial();
  }
});

// ---------- buttons & settings ----------
$('play-btn').addEventListener('click', () => {
  ensureAudio(); sfx.click();
  const next = LEVELS.find((l) => isUnlocked(l.n) && !ranks[l.n]) || LEVELS[0];
  startWall(next.n);
});
$('how-btn').addEventListener('click', () => { ensureAudio(); sfx.click(); showOverlay('how'); });
$('settings-btn').addEventListener('click', () => { ensureAudio(); sfx.click(); showOverlay('settings'); });
document.querySelectorAll('.close-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    ensureAudio(); sfx.click();
    showOverlay(screen === 'play' || screen === 'pause' ? null : 'menu');
    if (screen !== 'play' && screen !== 'pause') screen = 'menu';
  });
});
$('resume-btn').addEventListener('click', () => { sfx.click(); screen = 'play'; showOverlay(null); });
$('pause-menu-btn').addEventListener('click', () => { sfx.click(); toMenu(); });
$('next-btn').addEventListener('click', nextWall);
$('win-menu-btn').addEventListener('click', () => { sfx.click(); toMenu(); });
$('retry-btn').addEventListener('click', () => { sfx.click(); startWall(currentLevel.n); });
$('lost-menu-btn').addEventListener('click', () => { sfx.click(); toMenu(); });
$('wait-btn').addEventListener('click', () => doAction({ type: 'wait' }));
$('prune-btn').addEventListener('click', () => doAction({ type: 'prune' }));
$('restart-btn').addEventListener('click', restartWall);
$('pause-btn').addEventListener('click', () => {
  if (screen === 'play') { sfx.click(); screen = 'pause'; showOverlay('pause'); }
});
$('mute-btn').addEventListener('click', toggleMute);
$('menu-btn').addEventListener('click', () => { sfx.click(); toMenu(); });
document.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('mouseenter', () => { if (audioCtx) sfx.click(); });
});

function syncSettingsUI() {
  $('set-sound').checked = settings.sound;
  $('set-volume').value = settings.volume;
  $('set-shake').checked = settings.reduceShake;
  $('set-flash').checked = settings.reduceFlash;
}
$('set-sound').addEventListener('change', (e) => {
  settings.sound = e.target.checked; store.set('wisteria-settings', settings); refreshHUD();
});
$('set-volume').addEventListener('input', (e) => {
  settings.volume = +e.target.value; store.set('wisteria-settings', settings);
  if (masterGain) masterGain.gain.value = settings.volume / 100 * 0.9;
});
$('set-shake').addEventListener('change', (e) => {
  settings.reduceShake = e.target.checked; store.set('wisteria-settings', settings);
});
$('set-flash').addEventListener('change', (e) => {
  settings.reduceFlash = e.target.checked; store.set('wisteria-settings', settings);
});
syncSettingsUI();

// ---------- main loop ----------
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;

  // Segment grow pops (ease-out-back).
  segmentAnims = segmentAnims.filter(({ obj, born }) => {
    const k = Math.min(1, (now - born) / 260);
    const s = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
    obj.scale.setScalar(Math.max(0.01, k >= 1 ? 1 : s));
    return k < 1;
  });
  if (tipCurl) {
    const pulse = 1 + Math.sin(t * 3.1) * 0.09;
    tipCurl.scale.setScalar(pulse);
    tipCurl.rotation.z = Math.sin(t * 1.7) * 0.12;
  }
  // Particles.
  for (let i = 0; i < PMAX; i++) {
    const p = pData[i];
    if (p.life <= 0) { pPos[i * 3 + 1] = -50; continue; }
    p.life -= dt;
    p.vy -= 2.6 * dt;
    pPos[i * 3] += p.vx * dt;
    pPos[i * 3 + 1] += p.vy * dt;
    pPos[i * 3 + 2] += p.vz * dt;
  }
  pGeo.attributes.position.needsUpdate = true;
  // Ambient falling petals.
  for (let i = 0; i < PETALS; i++) {
    petalPos[i * 3 + 1] -= dt * (0.32 + hash(i + 7) * 0.3);
    petalPos[i * 3] += Math.sin(t * 1.3 + i) * dt * 0.35;
    if (petalPos[i * 3 + 1] < -0.9) petalPos[i * 3 + 1] = 8.4;
  }
  petalGeo.attributes.position.needsUpdate = true;
  lanternLight.intensity = 13 + Math.sin(t * 9.3) * 1.4 + Math.sin(t * 23.7) * 0.8;

  // Camera: gentle sway + trauma shake (accessibility respected).
  trauma = Math.max(0, trauma - dt * 2.4);
  const shake = settings.reduceShake ? 0 : trauma * trauma * 0.16;
  const swayX = settings.reduceShake ? 0 : Math.sin(t * 0.24) * 0.16;
  const swayY = settings.reduceShake ? 0 : Math.sin(t * 0.31 + 1.2) * 0.08;
  camera.position.set(
    camCenter.x + swayX + (Math.random() - 0.5) * shake,
    camCenter.y + swayY + (Math.random() - 0.5) * shake,
    camDist);
  camera.lookAt(camCenter.x, camCenter.y - 0.12, 0);
  renderer.render(scene, camera);
}

// ---------- boot ----------
const startLevel = params.get('level');
if (startLevel && levelByN(+startLevel).n === +startLevel) {
  startWall(+startLevel);
} else {
  toMenu();
}
refreshHUD();
requestAnimationFrame(frame);

// Test hook for the headless render check (not player-facing).
window.__wisteria = {
  version: VERSION,
  start: (n) => startWall(n),
  state: () => ({
    version: VERSION,
    screen,
    level: currentLevel.n,
    moves: sim.moves,
    par: currentLevel.par,
    budget: currentLevel.budget,
    hooks: hooksTouched(sim),
    hooksTotal: currentLevel.hooks.length,
    tip: { ...sim.path[sim.path.length - 1] },
    pathLength: sim.path.length,
    status: sim.status,
    readout: readoutText,
    sealedChips: document.querySelectorAll('#rule-chips .chip.sealed').length,
    liveChips: document.querySelectorAll('#rule-chips .chip.live').length,
    rules: { ...currentLevel.rules },
    shadeCols: shadeCols(sim, currentLevel.rules),
    aphids: sim.aphids.length,
    grows: sim.grows,
    rank: ranks[currentLevel.n] || null,
  }),
};
