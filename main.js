import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const GRID = 7;
const CELL = 16;
const ROAD = 5.5;
const BLOCK = CELL - ROAD;
const HALF = ((GRID - 1) * CELL) / 2;
const LANE_LIMIT = 60;
const LOOP_LENGTH = LANE_LIMIT * 2;
const STOP_LINE = ROAD / 2 + 0.35;
const SIGNAL_CYCLE = 12;
const MIN_CAR_GAP = 0.55;
const BASE_Y = 0.3;

const WALK_EYE = 0.65;
const WALK_RADIUS = 0.35;
const WALK_SPEED = 2.6;
const WALK_SPRINT = 5.2;
const WALK_START_YAW = Math.PI / 4;

const ROAD_COORDS = [];
for (let k = -1; k < GRID; k++) ROAD_COORDS.push(-HALF + CELL * (k + 0.5));

const PALETTES = [
  {
    name: 'WEATHERED CONCRETE', swatch: 0x8f8d84,
    wall: 0x82837e, podium: 0x6b6c66, trim: 0x97958c,
    windowTint: '#28343d', grime: 0.32
  },
  {
    name: 'SOOTY BRICK', swatch: 0x865b4c,
    wall: 0x7d5347, podium: 0x5d4139, trim: 0x8c7768,
    windowTint: '#26292e', grime: 0.38
  },
  {
    name: 'PRECAST STONE', swatch: 0xa79f8d,
    wall: 0xa49c8b, podium: 0x857d70, trim: 0xb5ad9c,
    windowTint: '#2b3539', grime: 0.22
  },
  {
    name: 'DARK STEEL & GLASS', swatch: 0x4b5763,
    wall: 0x4c5660, podium: 0x3a424b, trim: 0x66717a,
    windowTint: '#1b2732', grime: 0.18
  },
  {
    name: 'STAINED STUCCO', swatch: 0x9c8f7c,
    wall: 0x9a8c79, podium: 0x7a6f61, trim: 0xaca08d,
    windowTint: '#2d3337', grime: 0.3
  }
];

const MOODS = {
  day: {
    label: 'DAY',
    skyTop: 0x5c80a4, skyHorizon: 0xb6c2c8, skyGlow: 0xffe8c4,
    sunColor: 0xfff1da, sunIntensity: 2.7, sunPos: [70, 115, 55],
    ambient: 0xbac6d2, ambientIntensity: 0.5,
    hemiSky: 0x9db9d4, hemiGround: 0x4d4842, hemiIntensity: 0.75,
    fog: 0xb0bac0, fogDensity: 0.0045,
    exposure: 1.02, bloom: 0.0, bloomThreshold: 0.92,
    windowEmissive: 0.0, doorEmissive: 0.0,
    lampEmissive: 0.0, poolOpacity: 0.0,
    signalScale: 0.7, headlightScale: 0.45, taillightScale: 0.55,
    beaconEmissive: 0.0, walkerLight: 0.0,
    sunStrength: 0.7, starStrength: 0.0,
    particle: 0xd2cec0, particleOpacity: 0.16
  },
  dusk: {
    label: 'DUSK',
    skyTop: 0x2a304f, skyHorizon: 0xc27a5a, skyGlow: 0xffb477,
    sunColor: 0xffb773, sunIntensity: 1.45, sunPos: [95, 30, 40],
    ambient: 0x5a5a72, ambientIntensity: 0.5,
    hemiSky: 0x7c7392, hemiGround: 0x3a3332, hemiIntensity: 0.55,
    fog: 0x77696c, fogDensity: 0.008,
    exposure: 1.0, bloom: 0.28, bloomThreshold: 0.82,
    windowEmissive: 0.42, doorEmissive: 0.65,
    lampEmissive: 0.85, poolOpacity: 0.2,
    signalScale: 1.25, headlightScale: 1.0, taillightScale: 1.15,
    beaconEmissive: 1.1, walkerLight: 2.5,
    sunStrength: 0.85, starStrength: 0.18,
    particle: 0xd0a184, particleOpacity: 0.2
  },
  night: {
    label: 'NIGHT',
    skyTop: 0x080e1c, skyHorizon: 0x1e2a3d, skyGlow: 0x3c4c68,
    sunColor: 0x9eb6d8, sunIntensity: 0.42, sunPos: [-55, 90, -45],
    ambient: 0x2d3b52, ambientIntensity: 0.42,
    hemiSky: 0x3d5173, hemiGround: 0x1a1c22, hemiIntensity: 0.42,
    fog: 0x151d2b, fogDensity: 0.009,
    exposure: 1.05, bloom: 0.45, bloomThreshold: 0.75,
    windowEmissive: 1.05, doorEmissive: 1.35,
    lampEmissive: 1.45, poolOpacity: 0.32,
    signalScale: 1.6, headlightScale: 1.7, taillightScale: 1.6,
    beaconEmissive: 1.6, walkerLight: 5.0,
    sunStrength: 0.12, starStrength: 0.75,
    particle: 0x8894a8, particleOpacity: 0.08
  }
};

const MOOD_ORDER = ['day', 'dusk', 'night'];

const settings = {
  bloom: MOODS.day.bloom,
  trafficSpeed: 1.0,
  fogDensity: MOODS.day.fogDensity,
  autoRotate: false,
  mood: 'day',
  seed: 1337,
  mode: 'orbit'
};

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rng = mulberry32(settings.seed);

// ---------------------------------------------------------------------------
// Renderer / camera / controls
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const canvas = renderer.domElement;
document.body.appendChild(canvas);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(MOODS.day.fog, settings.fogDensity);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 700);
const DEFAULT_CAMERA = new THREE.Vector3(78, 54, 88);
const DEFAULT_TARGET = new THREE.Vector3(0, 8, 0);
camera.position.copy(DEFAULT_CAMERA);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(DEFAULT_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 18;
controls.maxDistance = 220;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotateSpeed = 0.45;

// ---------------------------------------------------------------------------
// Sky dome & lighting
// ---------------------------------------------------------------------------
const skyUniforms = {
  topColor: { value: new THREE.Color(MOODS.day.skyTop) },
  horizonColor: { value: new THREE.Color(MOODS.day.skyHorizon) },
  glowColor: { value: new THREE.Color(MOODS.day.skyGlow) },
  sunDir: { value: new THREE.Vector3(...MOODS.day.sunPos).normalize() },
  sunStrength: { value: MOODS.day.sunStrength },
  starStrength: { value: MOODS.day.starStrength }
};

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(340, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      uniform vec3 sunDir;
      uniform float sunStrength;
      uniform float starStrength;
      varying vec3 vWorld;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = dir.y;
        float t = clamp(h * 1.6 + 0.15, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(t, 0.65));
        float sun = max(dot(dir, sunDir), 0.0);
        col += glowColor * pow(sun, 32.0) * sunStrength * 0.9;
        col += glowColor * pow(sun, 5.0) * sunStrength * 0.16;
        if (starStrength > 0.001 && h > 0.05) {
          vec3 cell = floor(dir * 280.0);
          float n = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float star = step(0.9986, n) * smoothstep(0.05, 0.35, h);
          col += vec3(star * starStrength);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
);
scene.add(sky);

const ambient = new THREE.AmbientLight(MOODS.day.ambient, MOODS.day.ambientIntensity);
scene.add(ambient);

const hemi = new THREE.HemisphereLight(
  MOODS.day.hemiSky, MOODS.day.hemiGround, MOODS.day.hemiIntensity
);
scene.add(hemi);

const sunLight = new THREE.DirectionalLight(MOODS.day.sunColor, MOODS.day.sunIntensity);
sunLight.position.set(...MOODS.day.sunPos);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -85;
sunLight.shadow.camera.right = 85;
sunLight.shadow.camera.top = 85;
sunLight.shadow.camera.bottom = -85;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 280;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.03;
scene.add(sunLight);

// Small practical lights that follow the walker at dusk / night only.
const walkerLights = [];
for (const offset of [[0, 3.2, 0], [2.5, 2.4, -2.5]]) {
  const light = new THREE.PointLight(0xffd5a0, 0, 15, 2);
  scene.add(light);
  walkerLights.push({ light, offset: new THREE.Vector3(...offset) });
}

// ---------------------------------------------------------------------------
// Post processing
// ---------------------------------------------------------------------------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  settings.bloom,
  0.45,
  MOODS.day.bloomThreshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// Procedural textures (canvas based, no external assets)
// ---------------------------------------------------------------------------
function canvasTexture(canvas, repeat = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function hexColor(hex) {
  return '#' + hex.toString(16).padStart(6, '0');
}

// Gritty surface texture: concrete, brick, paving slabs or asphalt.
function makeSurfaceTexture(rand, baseHex, kind = 'concrete') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const base = new THREE.Color(baseHex);
  ctx.fillStyle = '#' + base.getHexString();
  ctx.fillRect(0, 0, 128, 128);

  if (kind === 'brick') {
    const bh = 16;
    const bw = 32;
    for (let row = 0; row < 128 / bh; row++) {
      const offset = (row % 2) * (bw / 2);
      for (let x = -bw; x < 128 + bw; x += bw) {
        const shade = 0.84 + rand() * 0.3;
        ctx.fillStyle = '#' + base.clone().multiplyScalar(shade).getHexString();
        ctx.fillRect(x + offset + 1, row * bh + 1, bw - 2, bh - 2);
      }
    }
  } else if (kind === 'paving') {
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        const shade = 0.88 + rand() * 0.2;
        ctx.fillStyle = '#' + base.clone().multiplyScalar(shade).getHexString();
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
  }

  // Grime blotches and vertical rain stains
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = `rgba(22, 20, 18, ${0.03 + rand() * 0.08})`;
    const x = rand() * 128;
    const y = rand() * 128;
    ctx.fillRect(x, y, 3 + rand() * 24, kind === 'concrete' ? 8 + rand() * 45 : 3 + rand() * 12);
  }
  // Fine aggregate speckle
  for (let i = 0; i < 520; i++) {
    const bright = rand() < 0.45;
    ctx.fillStyle = bright ? `rgba(230,225,215,${rand() * 0.1})` : `rgba(12,11,10,${rand() * 0.18})`;
    ctx.fillRect(rand() * 128, rand() * 128, 1 + rand() * 2, 1 + rand() * 2);
  }
  return canvasTexture(c);
}

// Day glass (reflective tinted panes with blinds) + matching night emissive map.
function makeFacadeTextures(rand, palette) {
  const W = 128;
  const H = 256;
  const cols = 4;
  const rows = 8;
  const cw = W / cols;
  const rh = H / rows;

  const panes = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      panes.push({
        lit: rand() < 0.34,
        warm: rand() < 0.78,
        level: 0.55 + rand() * 0.45,
        blind: rand() < 0.28 ? 0.25 + rand() * 0.55 : 0
      });
    }
  }

  const day = document.createElement('canvas');
  day.width = W; day.height = H;
  const dctx = day.getContext('2d');
  const wallColor = new THREE.Color(palette.wall);
  dctx.fillStyle = '#' + wallColor.getHexString();
  dctx.fillRect(0, 0, W, H);

  // Concrete / brick weathering
  for (let i = 0; i < 65; i++) {
    dctx.fillStyle = `rgba(18,16,14,${0.02 + rand() * 0.09})`;
    dctx.fillRect(rand() * W, rand() * H, 2 + rand() * 18, 6 + rand() * 38);
  }

  const night = document.createElement('canvas');
  night.width = W; night.height = H;
  const nctx = night.getContext('2d');
  nctx.fillStyle = '#000000';
  nctx.fillRect(0, 0, W, H);

  panes.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = Math.round(col * cw + 4);
    const y = Math.round(row * rh + 5);
    const w = Math.round(cw - 8);
    const h = Math.round(rh - 10);

    // Recessed dark frame + glass pane
    dctx.fillStyle = '#2b2b2b';
    dctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    dctx.fillStyle = palette.windowTint;
    dctx.fillRect(x, y, w, h);
    // Faint sky reflection on upper portion of glass
    dctx.fillStyle = 'rgba(150, 175, 195, 0.16)';
    dctx.fillRect(x, y, w, Math.round(h * 0.4));
    if (p.blind > 0) {
      dctx.fillStyle = `rgba(190, 184, 170, ${p.blind * 0.55})`;
      dctx.fillRect(x, y, w, Math.round(h * p.blind));
    }
    // Window mullion
    dctx.fillStyle = '#202327';
    dctx.fillRect(x + Math.floor(w / 2), y, 2, h);

    if (p.lit) {
      const glow = p.warm ? [255, 210, 148] : [198, 220, 236];
      const a = p.level.toFixed(2);
      nctx.fillStyle = `rgba(${glow[0]}, ${glow[1]}, ${glow[2]}, ${a})`;
      nctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      if (p.blind > 0) {
        nctx.fillStyle = `rgba(255, 210, 148, ${(p.level * 0.45).toFixed(2)})`;
        nctx.fillRect(x + 1, y + 1, w - 2, Math.round(h * p.blind));
      }
    }
  });

  return { day: canvasTexture(day), night: canvasTexture(night) };
}

// ---------------------------------------------------------------------------
// Ground & painted road markings
// ---------------------------------------------------------------------------
const asphaltTex = makeSurfaceTexture(mulberry32(9101), 0x333539, 'asphalt');
asphaltTex.repeat.set(48, 48);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240),
  new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.94, metalness: 0.04 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function nearIntersection(p) {
  return ROAD_COORDS.some(r => Math.abs(p - r) < ROAD / 2 + 0.9);
}

function buildRoadMarkings() {
  const dashGeo = new THREE.PlaneGeometry(1.7, 0.13);
  dashGeo.rotateX(-Math.PI / 2);
  const edgeGeo = new THREE.PlaneGeometry(1, 0.1);
  edgeGeo.rotateX(-Math.PI / 2);
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });

  const marks = [];
  for (const r of ROAD_COORDS) {
    for (const axis of ['x', 'z']) {
      for (let p = -LANE_LIMIT; p <= LANE_LIMIT; p += 3.6) {
        if (nearIntersection(p)) continue;
        marks.push({ geo: 'dash', axis, r, p, len: 1, shade: 0.62 + (p % 5) * 0.02, offset: 0 });
      }
      const bounds = [-LANE_LIMIT, ...ROAD_COORDS, LANE_LIMIT];
      for (let b = 0; b < bounds.length - 1; b++) {
        const a = bounds[b];
        const z = bounds[b + 1];
        const mid = (a + z) / 2;
        const len = (z - a) - ROAD - 1.4;
        if (len <= 0.5) continue;
        for (const offset of [-(ROAD / 2 - 0.22), ROAD / 2 - 0.22]) {
          marks.push({ geo: 'edge', axis, r: r + offset, p: mid, len, shade: 0.55, offset: 0 });
        }
      }
    }
  }
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (const kind of ['dash', 'edge']) {
    const group = marks.filter(m => m.geo === kind);
    const mesh = new THREE.InstancedMesh(kind === 'dash' ? dashGeo : edgeGeo, paintMat, group.length);
    group.forEach((m, i) => {
      if (m.axis === 'x') {
        dummy.position.set(m.p, 0.032, m.r);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(kind === 'edge' ? m.len / 1 : 1, 1, 1);
      } else {
        dummy.position.set(m.r, 0.032, m.p);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(kind === 'edge' ? m.len / 1 : 1, 1, 1);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.setRGB(m.shade, m.shade * 0.98, m.shade * 0.93));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  }
}
buildRoadMarkings();

// Shared architectural materials (created once, reused across regenerations).
const pavingTex = makeSurfaceTexture(mulberry32(7211), 0x8b8981, 'paving');
const pathTex = makeSurfaceTexture(mulberry32(7331), 0x9a978e, 'paving');
const metalTex = makeSurfaceTexture(mulberry32(7411), 0x43474b, 'concrete');

const pavingMat = new THREE.MeshStandardMaterial({ map: pavingTex, roughness: 0.92, metalness: 0.02 });
const pathMat = new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.9, metalness: 0.02 });
const curbMat = new THREE.MeshStandardMaterial({ color: 0x85837b, roughness: 0.9, metalness: 0.02 });
const darkMetalMat = new THREE.MeshStandardMaterial({ map: metalTex, color: 0x666a6e, roughness: 0.55, metalness: 0.65 });
const roofMetalMat = new THREE.MeshStandardMaterial({ color: 0x5a5e62, roughness: 0.6, metalness: 0.55 });
const doorGlassMat = new THREE.MeshStandardMaterial({
  color: 0x1c252c, roughness: 0.22, metalness: 0.45
});
const doorGlowMat = new THREE.MeshStandardMaterial({
  color: 0x201d18, emissive: 0xffcf94, emissiveIntensity: MOODS.day.doorEmissive,
  roughness: 0.7
});
const planterMat = new THREE.MeshStandardMaterial({ color: 0x6e6a60, roughness: 0.92 });
const soilMat = new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 1.0 });
const foliageMat = new THREE.MeshStandardMaterial({ color: 0x465942, roughness: 0.95 });
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3e33, roughness: 0.95 });

const paletteMats = PALETTES.map((p, i) => {
  const { day, night } = makeFacadeTextures(mulberry32(4100 + i * 97), p);
  return {
    ...p,
    wallMat: new THREE.MeshStandardMaterial({
      color: 0xffffff, map: day,
      emissive: 0xffffff, emissiveMap: night,
      emissiveIntensity: MOODS.day.windowEmissive,
      roughness: 0.72, metalness: 0.12
    }),
    podiumMat: new THREE.MeshStandardMaterial({
      map: makeSurfaceTexture(mulberry32(5100 + i * 31), p.podium, i === 1 ? 'brick' : 'concrete'),
      roughness: 0.9, metalness: 0.03
    }),
    trimMat: new THREE.MeshStandardMaterial({
      map: makeSurfaceTexture(mulberry32(6100 + i * 31), p.trim, 'concrete'),
      roughness: 0.88, metalness: 0.04
    })
  };
});

// ---------------------------------------------------------------------------
// City generation
// ---------------------------------------------------------------------------
const cityGroup = new THREE.Group();
scene.add(cityGroup);
const pickables = [];
const blinkers = [];
const colliders = [];
let selectionBox = null;
let selectedBuilding = null;

const beaconMat = new THREE.MeshStandardMaterial({
  color: 0x2a0d0d, emissive: 0xff3c2e, emissiveIntensity: 0, roughness: 0.4
});

// Scale box UVs so window / masonry textures keep a consistent physical size.
function scaleBoxUVs(geo, w, h, d, tileW, tileH) {
  const uv = geo.attributes.uv;
  const scales = [
    [d / tileW, h / tileH], [d / tileW, h / tileH],
    [w / tileW, d / tileH], [w / tileW, d / tileH],
    [w / tileW, h / tileH], [w / tileW, h / tileH]
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * scales[f][0], uv.getY(i) * scales[f][1]);
    }
  }
  uv.needsUpdate = true;
}

function boxPart(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function orientedBox(w, h, d, lx, ly, lz, yaw, ox, oz) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(lx, ly, lz);
  if (yaw) g.rotateY(yaw);
  g.translate(ox, 0, oz);
  return g;
}

function addMerged(parts, material, group, building) {
  if (!parts.length) return;
  const geo = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.building = building;
  group.add(mesh);
  pickables.push(mesh);
}

function nearestRoadDist(v) {
  let best = Infinity;
  for (const r of ROAD_COORDS) best = Math.min(best, Math.abs(v - r));
  return best;
}

const FACES = [
  { dx: 1, dz: 0, yaw: Math.PI / 2 },
  { dx: -1, dz: 0, yaw: -Math.PI / 2 },
  { dx: 0, dz: 1, yaw: 0 },
  { dx: 0, dz: -1, yaw: Math.PI }
];

// Architectural relief: plinth, cornice, pilasters, spandrels, parapet, roof gear.
function addRelief(parts, roofParts, w, d, podiumH, shaftH, yTop, rand) {
  const shaftW = w - 0.36;
  const shaftD = d - 0.36;
  const yPodium = BASE_Y + podiumH;
  const yShaftMid = yPodium + shaftH / 2;

  // Heavy plinth and projecting podium cornice
  parts.push(boxPart(w + 0.22, 0.34, d + 0.22, 0, BASE_Y + 0.17, 0));
  parts.push(boxPart(w + 0.38, 0.28, d + 0.38, 0, yPodium - 0.14, 0));

  // Vertical pilasters protruding past the recessed window wall
  const postW = 0.26;
  const postD = 0.34;
  const stepX = Math.max(2.3, shaftW / Math.max(1, Math.round(shaftW / 3.0)));
  const stepZ = Math.max(2.3, shaftD / Math.max(1, Math.round(shaftD / 3.0)));
  for (let px = -shaftW / 2 + 0.18; px <= shaftW / 2 - 0.1; px += stepX) {
    for (const sign of [-1, 1]) {
      parts.push(boxPart(postD, shaftH, postW, sign * (w / 2 - 0.06), yShaftMid, px));
    }
  }
  for (let pz = -shaftD / 2 + 0.18; pz <= shaftD / 2 - 0.1; pz += stepZ) {
    for (const sign of [-1, 1]) {
      parts.push(boxPart(postW, shaftH, postD, pz, yShaftMid, sign * (d / 2 - 0.06)));
    }
  }

  // Horizontal floor spandrels / ledges casting raking shadows
  for (let y = yPodium + 3.1; y < yTop - 0.3; y += 3.15) {
    parts.push(boxPart(w + 0.14, 0.18, d + 0.14, 0, y, 0));
  }

  // Roof cornice + low parapet rim
  parts.push(boxPart(w + 0.4, 0.34, d + 0.4, 0, yTop + 0.17, 0));
  const rimY = yTop + 0.55;
  parts.push(boxPart(w + 0.24, 0.42, 0.2, 0, rimY, d / 2 + 0.02));
  parts.push(boxPart(w + 0.24, 0.42, 0.2, 0, rimY, -d / 2 - 0.02));
  parts.push(boxPart(0.2, 0.42, d + 0.24, w / 2 + 0.02, rimY, 0));
  parts.push(boxPart(0.2, 0.42, d + 0.24, -w / 2 - 0.02, rimY, 0));

  // Rooftop mechanical units
  const units = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < units; i++) {
    const uw = Math.min(w * 0.45, 0.8 + rand() * 1.1);
    const ud = Math.min(d * 0.45, 0.8 + rand() * 1.1);
    const uh = 0.5 + rand() * 0.9;
    roofParts.push(boxPart(uw, uh, ud,
      (rand() - 0.5) * Math.max(0.2, w - uw - 0.8),
      yTop + 0.34 + uh / 2,
      (rand() - 0.5) * Math.max(0.2, d - ud - 0.8)
    ));
  }
}

function addTower(parent, x, z, w, d, h, palette, label, sector, blockCenter) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.userData = { name: label, sector, height: h, palette };

  const podiumH = Math.min(4.2, Math.max(2.5, h * 0.17));
  const shaftH = h - podiumH;
  const shaftW = w - 0.36;
  const shaftD = d - 0.36;

  // Ground-floor podium
  const podGeo = new THREE.BoxGeometry(w, podiumH, d);
  scaleBoxUVs(podGeo, w, podiumH, d, 3.4, 3.4);
  podGeo.translate(0, BASE_Y + podiumH / 2, 0);
  const podium = new THREE.Mesh(podGeo, palette.podiumMat);
  podium.castShadow = true;
  podium.receiveShadow = true;
  podium.userData.building = group;
  group.add(podium);
  pickables.push(podium);

  // Recessed main facade with day / night window maps
  const shaftGeo = new THREE.BoxGeometry(shaftW, shaftH, shaftD);
  scaleBoxUVs(shaftGeo, shaftW, shaftH, shaftD, 4.0, 6.4);
  shaftGeo.translate(0, BASE_Y + podiumH + shaftH / 2, 0);
  const shaft = new THREE.Mesh(shaftGeo, palette.wallMat);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  shaft.userData.building = group;
  group.add(shaft);
  pickables.push(shaft);

  colliders.push({
    minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2
  });

  const stoneParts = [];
  const roofParts = [];
  addRelief(stoneParts, roofParts, w, d, podiumH, shaftH, BASE_Y + h, rng);

  // Street-facing ground-level entrance doors and paved connector paths
  const frameParts = [];
  const glassParts = [];
  const glowParts = [];
  const pathParts = [];
  const faceOrder = FACES.map(f => ({
    ...f,
    dist: f.dx ? nearestRoadDist(x + f.dx * w / 2) : nearestRoadDist(z + f.dz * d / 2)
  })).sort((a, b) => a.dist - b.dist);

  const faceCount = (faceOrder[1] && faceOrder[1].dist < 6.8 && rng() < 0.55) ? 2 : 1;
  for (const face of faceOrder.slice(0, faceCount)) {
    const ox = face.dx * w / 2;
    const oz = face.dz * d / 2;
    const span = face.dx ? d : w;
    const shift = span > 3.2 ? (rng() - 0.5) * Math.min(1.2, span - 3.0) : 0;
    const lx = face.dz ? shift : 0;
    const lz = face.dx ? shift : 0;
    const yaw = face.yaw;
    const ob = (bw, bh, bd, px, py, pz) =>
      orientedBox(bw, bh, bd, lx + px, py, lz + pz, yaw, ox, oz);

    // Door jambs, header, transom, double glazed doors, canopy, step and interior glow
    frameParts.push(ob(0.13, 2.42, 0.18, -0.66, BASE_Y + 1.21, 0.08));
    frameParts.push(ob(0.13, 2.42, 0.18, 0.66, BASE_Y + 1.21, 0.08));
    frameParts.push(ob(1.45, 0.16, 0.2, 0, BASE_Y + 2.36, 0.09));
    frameParts.push(ob(0.05, 2.1, 0.1, 0, BASE_Y + 1.12, 0.11));
    frameParts.push(ob(1.95, 0.13, 0.78, 0, BASE_Y + 2.58, 0.42));
    frameParts.push(ob(0.07, 0.2, 0.52, -0.76, BASE_Y + 2.42, 0.3));
    frameParts.push(ob(0.07, 0.2, 0.52, 0.76, BASE_Y + 2.42, 0.3));
    frameParts.push(ob(1.68, 0.12, 0.42, 0, BASE_Y + 0.06, 0.24));
    glassParts.push(ob(1.2, 2.05, 0.04, 0, BASE_Y + 1.1, 0.08));
    glassParts.push(ob(1.2, 0.22, 0.04, 0, BASE_Y + 2.22, 0.08));
    glowParts.push(ob(1.18, 2.16, 0.02, 0, BASE_Y + 1.16, 0.025));

    // Paved walkway from the entrance to the sidewalk curb
    if (blockCenter) {
      let pathLen, px, pz, pw, pd;
      if (face.dx) {
        const edge = blockCenter.cx + face.dx * BLOCK / 2;
        pathLen = Math.max(0.8, Math.abs(edge - (x + ox)));
        px = (edge - (x + ox)) / 2;
        pz = lz;
        pw = pathLen;
        pd = 1.6;
      } else {
        const edge = blockCenter.cz + face.dz * BLOCK / 2;
        pathLen = Math.max(0.8, Math.abs(edge - (z + oz)));
        px = lx;
        pz = (edge - (z + oz)) / 2;
        pw = 1.6;
        pd = pathLen;
      }
      pathParts.push(boxPart(pw, 0.02, pd, ox + px, BASE_Y + 0.014, oz + pz));
    }
  }

  addMerged(stoneParts, palette.trimMat, group, group);
  addMerged(roofParts, roofMetalMat, group, group);
  addMerged(frameParts, darkMetalMat, group, group);
  addMerged(glassParts, doorGlassMat, group, group);
  addMerged(glowParts, doorGlowMat, group, group);
  addMerged(pathParts, pathMat, group, group);

  // Upper setback tier with its own relief
  if (h > 30 && rng() < 0.45) {
    const tw = w * (0.52 + rng() * 0.16);
    const td = d * (0.52 + rng() * 0.16);
    const th = 4 + rng() * 9;
    const tierBase = BASE_Y + h;
    const tierGeo = new THREE.BoxGeometry(tw - 0.24, th, td - 0.24);
    scaleBoxUVs(tierGeo, tw - 0.24, th, td - 0.24, 4.0, 6.4);
    tierGeo.translate(0, tierBase + th / 2, 0);
    const tier = new THREE.Mesh(tierGeo, palette.wallMat);
    tier.castShadow = true;
    tier.userData.building = group;
    group.add(tier);
    pickables.push(tier);

    const tierStone = [];
    const tierRoof = [];
    addRelief(tierStone, tierRoof, tw, td, 0.1, th - 0.1, tierBase + th, rng);
    // addRelief uses BASE_Y for plinth; shift it to the setback tier base
    for (const g of tierStone) g.translate(0, tierBase - BASE_Y, 0);
    for (const g of tierRoof) g.translate(0, tierBase - BASE_Y, 0);
    addMerged(tierStone, palette.trimMat, group, group);
    addMerged(tierRoof, roofMetalMat, group, group);
    group.userData.height += th;

    // Rooftop antenna + soft red aviation beacon (night / dusk only)
    const antH = 3 + rng() * 5;
    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.09, antH, 6),
      roofMetalMat
    );
    ant.position.y = tierBase + th + antH / 2;
    group.add(ant);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), beaconMat);
    beacon.position.y = tierBase + th + antH;
    group.add(beacon);
  }

  parent.add(group);
  return group;
}

function addPlaza(parent, cx, cz, palette, sector) {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  const stoneParts = [];
  const woodParts = [];
  const planterParts = [];
  const soilParts = [];
  const leafParts = [];
  const trunkParts = [];

  // Circular paved center and low stone fountain basin
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.05, 16), pathMat);
  disc.position.y = BASE_Y + 0.025;
  disc.receiveShadow = true;
  group.add(disc);
  stoneParts.push(boxPart(1.7, 0.72, 1.7, 0, BASE_Y + 0.36, 0));
  stoneParts.push(boxPart(1.42, 0.06, 1.42, 0, BASE_Y + 0.71, 0));

  // Planters with small trees and benches
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2 + Math.PI / 4;
    const px = Math.cos(angle) * 3.1;
    const pz = Math.sin(angle) * 3.1;
    planterParts.push(boxPart(1.35, 0.46, 1.35, px, BASE_Y + 0.23, pz));
    soilParts.push(boxPart(1.15, 0.06, 1.15, px, BASE_Y + 0.47, pz));
    trunkParts.push(boxPart(0.14, 1.35, 0.14, px, BASE_Y + 1.12, pz));
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), foliageMat);
    crown.position.set(px, BASE_Y + 2.05, pz);
    crown.castShadow = true;
    group.add(crown);
  }
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    const bx = Math.cos(angle) * 3.6;
    const bz = Math.sin(angle) * 3.6;
    woodParts.push(boxPart(1.4, 0.1, 0.42, bx, BASE_Y + 0.48, bz));
    woodParts.push(boxPart(0.12, 0.45, 0.36, bx - 0.52, BASE_Y + 0.22, bz));
    woodParts.push(boxPart(0.12, 0.45, 0.36, bx + 0.52, BASE_Y + 0.22, bz));
  }

  addMerged(stoneParts, curbMat, group, group);
  addMerged(woodParts, darkMetalMat, group, group);
  addMerged(planterParts, planterMat, group, group);
  addMerged(soilParts, soilMat, group, group);
  addMerged(trunkParts, trunkMat, group, group);
  addMerged(leafParts, foliageMat, group, group);

  colliders.push({ minX: cx - 0.9, maxX: cx + 0.9, minZ: cz - 0.9, maxZ: cz + 0.9 });
  group.userData = { name: `PLAZA ${sector}`, sector, height: 2.6, palette };
  parent.add(group);
  return group;
}

function disposeCity() {
  clearSelection();
  const geometries = new Set();
  cityGroup.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
  });
  cityGroup.clear();
  geometries.forEach((g) => g.dispose());
  pickables.length = 0;
  colliders.length = 0;
}

let towerCount = 0;

function buildCity(seed) {
  disposeCity();
  rng = mulberry32(seed);
  towerCount = 0;

  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const cx = -HALF + i * CELL;
      const cz = -HALF + j * CELL;
      const sector = `${String.fromCharCode(65 + i)}${j + 1}`;
      const palette = paletteMats[Math.floor(rng() * paletteMats.length)];
      const blockCenter = { cx, cz };

      // Paved sidewalk block with weathered stone curb
      const padGeo = new THREE.BoxGeometry(BLOCK, BASE_Y, BLOCK);
      scaleBoxUVs(padGeo, BLOCK, BASE_Y, BLOCK, 2.6, 2.6);
      const pad = new THREE.Mesh(padGeo, pavingMat);
      pad.position.set(cx, BASE_Y / 2, cz);
      pad.receiveShadow = true;
      cityGroup.add(pad);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(BLOCK + 0.14, 0.1, BLOCK + 0.14), curbMat);
      curb.position.set(cx, 0.05, cz);
      curb.receiveShadow = true;
      cityGroup.add(curb);

      const dist = Math.hypot(cx, cz) / (HALF * 1.42);
      const centerBoost = 1 + 1.15 * (1 - Math.min(dist, 1));
      const layout = rng();
      const label = () => `TOWER ${String(++towerCount).padStart(2, '0')}-${'ABCDEF'[Math.floor(rng() * 6)]}`;

      if (layout < 0.07) {
        addPlaza(cityGroup, cx, cz, palette, sector);
      } else if (layout < 0.58) {
        const w = BLOCK * (0.56 + rng() * 0.28);
        const d = BLOCK * (0.56 + rng() * 0.28);
        const h = Math.min(62, (8 + rng() * 24) * centerBoost);
        addTower(cityGroup, cx + (rng() - 0.5) * 0.7, cz + (rng() - 0.5) * 0.7, w, d, h, palette, label(), sector, blockCenter);
      } else {
        const sub = 2.9;
        for (const ox of [-sub, sub]) {
          for (const oz of [-sub, sub]) {
            if (rng() < 0.12) continue;
            const w = 3.4 + rng() * 1.9;
            const d = 3.4 + rng() * 1.9;
            const h = Math.min(46, (6 + rng() * 15) * centerBoost);
            const p = rng() < 0.7 ? palette : paletteMats[Math.floor(rng() * paletteMats.length)];
            addTower(cityGroup, cx + ox, cz + oz, w, d, h, p, label(), sector, blockCenter);
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Traffic (instanced sculpted cyber vehicles)
// ---------------------------------------------------------------------------
const WHEEL_RADIUS = 0.15;
const WHEEL_OFFSETS = [
  [0.32, 0.44], [0.32, -0.44],
  [-0.32, 0.44], [-0.32, -0.44]
];
const BODY_COLORS = [
  0x9ba0a4, 0xd6d4cc, 0x2b3036, 0x21324a,
  0x7b2b29, 0xc49a34, 0x515b55, 0x3e444c
];
const VEHICLE_TYPES = ['sedan', 'van', 'sport'];

const ROAD_INDEX = new Map(ROAD_COORDS.map((r, i) => [r, i]));
const cars = [];
const typeCars = { sedan: [], van: [], sport: [] };
const lanes = new Map();
for (const r of ROAD_COORDS) {
  for (const dir of [-1, 1]) {
    for (let n = 0; n < 5; n++) {
      const roll = rng();
      const type = roll < 0.7 ? 'sedan' : roll < 0.9 ? 'van' : 'sport';
      const length = type === 'van' ? 2.7 + rng() * 0.5 :
                     type === 'sport' ? 2.2 + rng() * 0.3 : 2.1 + rng() * 0.4;
      const width = 0.8 + rng() * 0.15;
      const speed = type === 'van' ? 5 + rng() * 4 :
                    type === 'sport' ? 11 + rng() * 7 : 7 + rng() * 6;
      const lightY = type === 'van' ? 0.34 : type === 'sport' ? 0.25 : 0.30;
      const bodyColor = BODY_COLORS[Math.floor(rng() * BODY_COLORS.length)];
      const glowColor = 0x8b8e92; // muted metal hub tint
      const yawX = dir > 0 ? 0 : Math.PI;
      const yawZ = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      const lanePos = -LANE_LIMIT + (n + 0.15 + rng() * 0.7) * (LOOP_LENGTH / 5);
      for (const spec of [
        { axis: 'x', road: r, offset: dir * 1.3, yaw: yawX },
        { axis: 'z', road: r, offset: -dir * 1.3, yaw: yawZ }
      ]) {
        const car = {
          ...spec, dir,
          pos: lanePos * dir,
          curSpeed: speed,
          speed, length, width, type, lightY, bodyColor, glowColor,
          index: cars.length,
          wx: 0, wz: 0, hx: 0, hz: 0,
          transverseIdx: ROAD_INDEX.get(r),
          laneKey: `${spec.axis}:${r}:${dir}`
        };
        cars.push(car);
        typeCars[type].push(car);
        if (!lanes.has(car.laneKey)) lanes.set(car.laneKey, []);
        lanes.get(car.laneKey).push(car);
      }
    }
  }
}
// Monotonic distance along a lane's 120-unit wrap-around loop.
function laneS(c) {
  return c.dir > 0 ? c.pos + LANE_LIMIT : LANE_LIMIT - c.pos;
}

for (const group of lanes.values()) {
  group.sort((a, b) => laneS(a) - laneS(b));
}

// Signal phases are staggered along the grid to create a green wave for +dir traffic.
// Axis 'x' is green for u in [0, 0.38), axis 'z' for u in [0.52, 0.90),
// with a short all-red clearance between phases.
function signalState(xIdx, zIdx, axis, t) {
  const u = (((t + (xIdx + zIdx) * 1.8) / SIGNAL_CYCLE) % 1 + 1) % 1;
  if (axis === 'x') return u < 0.26 ? 0 : u < 0.30 ? 1 : 2; // green, amber, red
  return (u >= 0.50 && u < 0.76) ? 0 : (u >= 0.76 && u < 0.80) ? 1 : 2;
}

// Intersections reserved by vehicles that have crossed a stop line and not yet cleared.
const intersectionLocks = new Map();

function makeProfile(shape, depth, bevel = 0.04) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
    steps: 1
  });
  geo.translate(0, 0, -depth / 2);
  return toCreasedNormals(geo, Math.PI / 4);
}

const SHAPES = {
  sedan: {
    body: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.46, 0.18);
      s.lineTo(0.43, 0.18);
      s.quadraticCurveTo(0.50, 0.19, 0.50, 0.30);
      s.quadraticCurveTo(0.48, 0.38, 0.36, 0.40);
      s.lineTo(0.20, 0.42);
      s.lineTo(-0.30, 0.42);
      s.quadraticCurveTo(-0.44, 0.41, -0.48, 0.35);
      s.quadraticCurveTo(-0.50, 0.27, -0.46, 0.18);
      return s;
    },
    canopy: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.32, 0.40);
      s.quadraticCurveTo(-0.22, 0.59, -0.07, 0.62);
      s.lineTo(0.08, 0.62);
      s.quadraticCurveTo(0.20, 0.60, 0.27, 0.41);
      s.closePath();
      return s;
    },
    bodyDepth: 0.88, canopyDepth: 0.70
  },
  van: {
    body: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.47, 0.18);
      s.lineTo(0.43, 0.18);
      s.quadraticCurveTo(0.50, 0.19, 0.50, 0.30);
      s.lineTo(0.50, 0.40);
      s.quadraticCurveTo(0.48, 0.47, 0.38, 0.48);
      s.lineTo(-0.40, 0.48);
      s.quadraticCurveTo(-0.49, 0.46, -0.49, 0.34);
      s.closePath();
      return s;
    },
    canopy: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.46, 0.45);
      s.lineTo(0.18, 0.45);
      s.quadraticCurveTo(0.30, 0.46, 0.36, 0.63);
      s.lineTo(0.36, 0.76);
      s.quadraticCurveTo(0.34, 0.83, 0.24, 0.83);
      s.lineTo(-0.36, 0.83);
      s.quadraticCurveTo(-0.47, 0.81, -0.47, 0.68);
      s.closePath();
      return s;
    },
    bodyDepth: 0.90, canopyDepth: 0.84
  },
  sport: {
    body: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.46, 0.15);
      s.lineTo(0.43, 0.15);
      s.quadraticCurveTo(0.50, 0.16, 0.50, 0.24);
      s.quadraticCurveTo(0.42, 0.32, 0.22, 0.34);
      s.lineTo(-0.26, 0.38);
      s.quadraticCurveTo(-0.42, 0.37, -0.49, 0.30);
      s.quadraticCurveTo(-0.50, 0.22, -0.46, 0.15);
      return s;
    },
    canopy: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.26, 0.36);
      s.quadraticCurveTo(-0.18, 0.51, -0.05, 0.53);
      s.lineTo(0.06, 0.53);
      s.quadraticCurveTo(0.18, 0.50, 0.24, 0.34);
      s.closePath();
      return s;
    },
    bodyDepth: 0.90, canopyDepth: 0.72
  }
};

function makeTrafficPart(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.42, roughness: 0.42 });
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x1a232a, metalness: 0.5, roughness: 0.2
});
const vanUpperMat = new THREE.MeshStandardMaterial({
  color: 0xb4b2aa, metalness: 0.22, roughness: 0.55
});
const carColor = new THREE.Color();
const typeMeshes = {};
const trafficParts = [];

for (const type of VEHICLE_TYPES) {
  const cfg = SHAPES[type];
  const carsOfType = typeCars[type];
  const body = makeTrafficPart(makeProfile(cfg.body(), cfg.bodyDepth), bodyMat, carsOfType.length);
  const canopy = makeTrafficPart(
    makeProfile(cfg.canopy(), cfg.canopyDepth, 0.035),
    type === 'van' ? vanUpperMat : glassMat,
    carsOfType.length
  );
  carsOfType.forEach((c, slot) => body.setColorAt(slot, carColor.setHex(c.bodyColor)));
  body.instanceColor.needsUpdate = true;
  typeMeshes[type] = { body, canopy, cars: carsOfType };
  trafficParts.push(body, canopy);
}

const headGeo = new THREE.CapsuleGeometry(0.035, 0.56, 4, 8);
headGeo.rotateX(Math.PI / 2);
const tailGeo = new THREE.CapsuleGeometry(0.035, 0.58, 4, 8);
tailGeo.rotateX(Math.PI / 2);
const underGeo = new THREE.PlaneGeometry(1.45, 1.15);
underGeo.rotateX(-Math.PI / 2);
const tireGeo = new THREE.TorusGeometry(0.105, 0.045, 8, 20);
const hubGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.12, 16);
hubGeo.rotateX(Math.PI / 2);

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const headMesh = makeTrafficPart(
  headGeo,
  new THREE.MeshBasicMaterial({ color: 0xffffff }),
  cars.length
);
const tailMesh = makeTrafficPart(
  tailGeo,
  new THREE.MeshBasicMaterial({ color: 0xffffff }),
  cars.length
);
// Subtle contact shadow instead of neon underglow
const underMesh = makeTrafficPart(
  underGeo,
  new THREE.MeshBasicMaterial({
    map: makeGlowTexture(), color: 0xffffff, transparent: true, opacity: 0.26,
    depthWrite: false
  }),
  cars.length
);
const tireMesh = makeTrafficPart(
  tireGeo,
  new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.88, metalness: 0.05 }),
  cars.length * 4
);
const hubMesh = makeTrafficPart(
  hubGeo,
  new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.38 }),
  cars.length * 4
);
trafficParts.push(headMesh, tailMesh, underMesh, tireMesh, hubMesh);

cars.forEach((c, i) => {
  underMesh.setColorAt(i, carColor.setHex(0x181a1c));
  for (let w = 0; w < 4; w++) {
    hubMesh.setColorAt(i * 4 + w, carColor.setHex(c.glowColor));
  }
});
for (const mesh of [underMesh, hubMesh]) mesh.instanceColor.needsUpdate = true;

function updateVehicleLights() {
  const mood = MOODS[settings.mood];
  cars.forEach((c, i) => {
    headMesh.setColorAt(i, carColor.setHex(0xfff1d6).multiplyScalar(mood.headlightScale));
    tailMesh.setColorAt(i, carColor.setHex(0xe02420).multiplyScalar(mood.taillightScale));
  });
  headMesh.instanceColor.needsUpdate = true;
  tailMesh.instanceColor.needsUpdate = true;
}

const dummy = new THREE.Object3D();
const lightDummy = new THREE.Object3D();
const glowDummy = new THREE.Object3D();
const wheelDummy = new THREE.Object3D();
const carMatrix = new THREE.Matrix4();
const localPos = new THREE.Vector3();
const worldPos = new THREE.Vector3();

function updateSharedParts(c) {
  const i = c.index;
  const lx = 0.48 * c.length;
  worldPos.copy(localPos.set(lx, c.lightY, 0)).applyMatrix4(carMatrix);
  lightDummy.position.copy(worldPos);
  lightDummy.rotation.set(0, c.yaw, 0);
  lightDummy.scale.set(1, 1, c.width);
  lightDummy.updateMatrix();
  headMesh.setMatrixAt(i, lightDummy.matrix);

  worldPos.copy(localPos.set(-lx, c.lightY, 0)).applyMatrix4(carMatrix);
  lightDummy.position.copy(worldPos);
  lightDummy.updateMatrix();
  tailMesh.setMatrixAt(i, lightDummy.matrix);

  glowDummy.position.set(carMatrix.elements[12], 0.03, carMatrix.elements[14]);
  glowDummy.rotation.set(0, c.yaw, 0);
  glowDummy.scale.set(c.length / 2.3, 1, c.width / 0.85);
  glowDummy.updateMatrix();
  underMesh.setMatrixAt(i, glowDummy.matrix);

  const spin = (c.pos / WHEEL_RADIUS) * c.dir;
  for (let w = 0; w < 4; w++) {
    worldPos.copy(localPos.set(WHEEL_OFFSETS[w][0], WHEEL_RADIUS, WHEEL_OFFSETS[w][1])).applyMatrix4(carMatrix);
    wheelDummy.position.copy(worldPos);
    wheelDummy.rotation.set(0, c.yaw, 0);
    wheelDummy.rotateZ(spin);
    wheelDummy.scale.set(1, 1, 1);
    wheelDummy.updateMatrix();
    const idx = i * 4 + w;
    tireMesh.setMatrixAt(idx, wheelDummy.matrix);
    hubMesh.setMatrixAt(idx, wheelDummy.matrix);
  }
}

let trafficTime = 0;

function intersectionIndices(c, k) {
  return c.axis === 'x'
    ? [k, c.transverseIdx]
    : [c.transverseIdx, k];
}

function isCommitted(c, k) {
  const d = (ROAD_COORDS[k] - c.pos) * c.dir;
  return d > -(ROAD / 2 + c.length / 2) && d < STOP_LINE + c.length / 2;
}

function loopDelta(target, sVal) {
  let d = ((target - sVal) % LOOP_LENGTH + LOOP_LENGTH) % LOOP_LENGTH;
  if (d > LOOP_LENGTH / 2) d -= LOOP_LENGTH;
  return d;
}

function adjustLock(c, k, delta) {
  const [xIdx, zIdx] = intersectionIndices(c, k);
  const key = `${xIdx}:${zIdx}`;
  let entry = intersectionLocks.get(key);
  if (!entry) {
    entry = { x: 0, z: 0 };
    intersectionLocks.set(key, entry);
  }
  entry[c.axis] += delta;
}

function updateTraffic(dt) {
  trafficTime += dt;
  const sdt = dt * settings.trafficSpeed;
  const accel = 4.5;
  const brake = 9.0;

  // Rebuild the set of intersections currently committed to each axis.
  intersectionLocks.clear();
  for (const c of cars) {
    for (let k = 0; k < ROAD_COORDS.length; k++) {
      if (isCommitted(c, k)) adjustLock(c, k, 1);
    }
  }

  // Compute safe speeds and moves for each lane (sorted back-to-front).
  for (const group of lanes.values()) {
    const count = group.length;
    for (let i = 0; i < count; i++) {
      const c = group[i];
      const aheadCar = group[(i + 1) % count];
      const s = laneS(c);
      const sAhead = laneS(aheadCar);
      const wrappedGap = (sAhead - s + LOOP_LENGTH) % LOOP_LENGTH;
      const gap = wrappedGap - (c.length + aheadCar.length) / 2;

      let maxStep = Math.max(0, gap - MIN_CAR_GAP);
      let target = Math.min(c.speed, Math.max(0, (gap - MIN_CAR_GAP) * 2.4));
      c.waiting = false;

      // Obey the signal, committed cross traffic, and don't block the box.
      for (let k = 0; k < ROAD_COORDS.length; k++) {
        const distToCenter = (ROAD_COORDS[k] - c.pos) * c.dir;
        if (distToCenter < 0 || distToCenter > 14) continue;
        const [xIdx, zIdx] = intersectionIndices(c, k);
        const perpAxis = c.axis === 'x' ? 'z' : 'x';
        const nearLine = distToCenter <= STOP_LINE + c.length / 2 + 1.5;
        const boxBlocked = nearLine && aheadCar.curSpeed < 2.0 &&
          gap < distToCenter + ROAD / 2 + c.length / 2 + MIN_CAR_GAP;
        const lock = intersectionLocks.get(`${xIdx}:${zIdx}`);
        const mustStop = signalState(xIdx, zIdx, c.axis, trafficTime) !== 0 ||
                         ((lock && lock[perpAxis]) || 0) > 0 ||
                         boxBlocked;
        if (!mustStop) continue;
        const distToStop = distToCenter - (STOP_LINE + c.length / 2);
        if (distToStop < 0) continue; // already past the line: clear the intersection
        target = Math.min(target, Math.sqrt(Math.max(0, 2 * 6.5 * distToStop)));
        maxStep = Math.min(maxStep, Math.max(0, distToStop));
        if (distToStop < 0.4) {
          target = 0;
          c.curSpeed = 0;
        }
        c.waiting = true;
      }

      c.curSpeed = target > c.curSpeed
        ? Math.min(target, c.curSpeed + accel * sdt)
        : Math.max(target, c.curSpeed - brake * sdt);
      const step = Math.min(c.curSpeed * sdt, maxStep);
      const sNew = (s + step) % LOOP_LENGTH;
      c.pos = c.dir > 0 ? sNew - LANE_LIMIT : LANE_LIMIT - sNew;

      // Keep intersection reservations exact as cars cross stop lines / clear boxes.
      for (let k = 0; k < ROAD_COORDS.length; k++) {
        const sInter = c.dir > 0 ? ROAD_COORDS[k] + LANE_LIMIT : LANE_LIMIT - ROAD_COORDS[k];
        const before = loopDelta(sInter, s);
        const after = loopDelta(sInter, s + step);
        if (Math.max(Math.abs(before), Math.abs(after)) > 22) continue;
        const limit = ROAD / 2 + c.length / 2;
        const was = before > -limit && before < STOP_LINE + c.length / 2;
        const now = after > -limit && after < STOP_LINE + c.length / 2;
        if (was !== now) adjustLock(c, k, now ? 1 : -1);
      }
    }
  }

  for (const type of VEHICLE_TYPES) {
    const group = typeMeshes[type];
    for (let slot = 0; slot < group.cars.length; slot++) {
      const c = group.cars[slot];
      c.wx = c.axis === 'x' ? c.pos : c.road + c.offset;
      c.wz = c.axis === 'z' ? c.pos : c.road + c.offset;
      c.hx = (c.axis === 'x' ? c.length : c.width) * 0.5 + 0.04;
      c.hz = (c.axis === 'z' ? c.length : c.width) * 0.5 + 0.04;

      dummy.position.set(c.wx, 0, c.wz);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(c.length, 1, c.width);
      dummy.updateMatrix();
      carMatrix.copy(dummy.matrix);

      group.body.setMatrixAt(slot, carMatrix);
      group.canopy.setMatrixAt(slot, carMatrix);
      updateSharedParts(c);
    }
  }
  for (const mesh of trafficParts) mesh.instanceMatrix.needsUpdate = true;
}

// Settle initial random placements so vehicles do not start inside intersections.
for (let i = 0; i < 60; i++) updateTraffic(0.05);
updateTraffic(0);

// ---------------------------------------------------------------------------
// Street furniture (crossings, lamps, traffic signals, sector signs)
// ---------------------------------------------------------------------------
const streetDummy = new THREE.Object3D();
const streetParts = [];

function makeStreetPart(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  streetParts.push(mesh);
  return mesh;
}

function placeStreetInstance(mesh, index, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1) {
  streetDummy.position.set(x, y, z);
  streetDummy.rotation.set(0, yaw, 0);
  streetDummy.scale.set(sx, sy, sz);
  streetDummy.updateMatrix();
  mesh.setMatrixAt(index, streetDummy.matrix);
}

// Sidewalk pads only exist inside the grid; outer-edge corners sit on the road plane.
function streetY(x, z) {
  return Math.max(Math.abs(x), Math.abs(z)) <= HALF + BLOCK / 2 ? BASE_Y : 0;
}

// Zebra crossings and glowing stop bars on all four approaches
const STRIPE_OFFSETS = [-1.875, -1.125, -0.375, 0.375, 1.125, 1.875];
const approaches = [];
for (const [xIdx, rX] of ROAD_COORDS.entries()) {
  for (const [zIdx, rZ] of ROAD_COORDS.entries()) {
    for (const axis of ['x', 'z']) {
      for (const dir of [-1, 1]) {
        approaches.push({ xIdx, zIdx, rX, rZ, axis, dir, side: -dir });
      }
    }
  }
}
const stripeGeo = new THREE.BoxGeometry(1, 0.025, 1);
const stripeMesh = makeStreetPart(
  stripeGeo,
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }),
  approaches.length * STRIPE_OFFSETS.length
);
const stopBarGeo = new THREE.BoxGeometry(1, 0.03, 1);
const stopBarMesh = makeStreetPart(
  stopBarGeo,
  new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.95 }),
  approaches.length
);

approaches.forEach((a, idx) => {
  const crossDist = STOP_LINE + 0.95;
  for (let s = 0; s < STRIPE_OFFSETS.length; s++) {
    const off = STRIPE_OFFSETS[s];
    const x = a.axis === 'x' ? a.rX + a.side * crossDist : a.rX + off;
    const z = a.axis === 'z' ? a.rZ + a.side * crossDist : a.rZ + off;
    placeStreetInstance(
      stripeMesh, idx * STRIPE_OFFSETS.length + s, x, 0.02, z, 0,
      a.axis === 'x' ? 1.0 : 0.34, 1, a.axis === 'z' ? 1.0 : 0.34
    );
  }
  const bx = a.axis === 'x' ? a.rX + a.side * STOP_LINE : a.rX;
  const bz = a.axis === 'z' ? a.rZ + a.side * STOP_LINE : a.rZ;
  placeStreetInstance(
    stopBarMesh, idx, bx, 0.026, bz, 0,
    a.axis === 'x' ? 0.18 : ROAD - 0.8, 1, a.axis === 'z' ? 0.18 : ROAD - 0.8
  );
});
const paintColor = new THREE.Color();
for (let i = 0; i < stripeMesh.count; i++) {
  const v = 0.68 + ((i * 7) % 11) * 0.022;
  stripeMesh.setColorAt(i, paintColor.setRGB(v, v * 0.98, v * 0.92));
}
stripeMesh.instanceColor.needsUpdate = true;

// Weathered street lamps at every intersection corner with warm light pools
const lampCorners = [];
for (const rX of ROAD_COORDS) {
  for (const rZ of ROAD_COORDS) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        lampCorners.push({
          x: rX + sx * (ROAD / 2 + 0.55),
          z: rZ + sz * (ROAD / 2 + 0.55),
          yaw: Math.atan2(-sx, -sz)
        });
      }
    }
  }
}
const lampPoleGeo = new THREE.CylinderGeometry(0.055, 0.09, 4.6, 8);
lampPoleGeo.translate(0, 2.3, 0);
const lampArmGeo = new THREE.BoxGeometry(0.08, 0.08, 1.18);
lampArmGeo.translate(0, 4.5, 0.59);
const lampHoodGeo = new THREE.BoxGeometry(0.32, 0.13, 0.56);
lampHoodGeo.translate(0, 4.55, 1.18);
const lampBulbGeo = new THREE.BoxGeometry(0.24, 0.05, 0.40);
lampBulbGeo.translate(0, 4.46, 1.18);
const lampPoolGeo = new THREE.PlaneGeometry(4.2, 4.2);
lampPoolGeo.rotateX(-Math.PI / 2);
lampPoolGeo.translate(0, 0, 1.18);

const lampMetalMat = new THREE.MeshStandardMaterial({
  color: 0x3a3e42, metalness: 0.65, roughness: 0.55
});
const lampBulbMat = new THREE.MeshStandardMaterial({
  color: 0x46443f, emissive: 0xffd6a0, emissiveIntensity: MOODS.day.lampEmissive,
  roughness: 0.4
});
const lampPoolMat = new THREE.MeshBasicMaterial({
  map: makeGlowTexture(), color: 0xffd3a0, transparent: true,
  opacity: MOODS.day.poolOpacity, depthWrite: false
});

const lampPoleMesh = makeStreetPart(lampPoleGeo, lampMetalMat, lampCorners.length);
const lampArmMesh = makeStreetPart(lampArmGeo, lampMetalMat, lampCorners.length);
const lampHoodMesh = makeStreetPart(lampHoodGeo, lampMetalMat, lampCorners.length);
const lampBulbMesh = makeStreetPart(lampBulbGeo, lampBulbMat, lampCorners.length);
const lampPoolMesh = makeStreetPart(lampPoolGeo, lampPoolMat, lampCorners.length);
lampCorners.forEach((l, i) => {
  placeStreetInstance(lampPoleMesh, i, l.x, streetY(l.x, l.z), l.z, l.yaw);
  placeStreetInstance(lampArmMesh, i, l.x, streetY(l.x, l.z), l.z, l.yaw);
  placeStreetInstance(lampHoodMesh, i, l.x, streetY(l.x, l.z), l.z, l.yaw);
  placeStreetInstance(lampBulbMesh, i, l.x, streetY(l.x, l.z), l.z, l.yaw);
  placeStreetInstance(lampPoolMesh, i, l.x, 0.04, l.z, l.yaw);
});

// Corner traffic signals driven by the same signalState() cars obey
const signalGeo = new THREE.CylinderGeometry(0.055, 0.07, 3.35, 8);
signalGeo.translate(0, 1.675, 0);
const housingGeo = new THREE.BoxGeometry(0.42, 1.05, 0.24);
housingGeo.translate(0, 3.12, 0);
const visorGeo = new THREE.BoxGeometry(0.46, 0.06, 0.36);
visorGeo.translate(0, 3.62, 0.08);
const lensGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.05, 12);
lensGeo.rotateX(Math.PI / 2);

const signalPoleMesh = makeStreetPart(signalGeo, lampMetalMat, approaches.length);
const signalHousingMesh = makeStreetPart(
  housingGeo,
  new THREE.MeshStandardMaterial({ color: 0x232729, metalness: 0.42, roughness: 0.62 }),
  approaches.length
);
const signalVisorMesh = makeStreetPart(visorGeo, lampMetalMat, approaches.length);
const lensMesh = makeStreetPart(
  lensGeo,
  new THREE.MeshBasicMaterial({ color: 0xffffff }),
  approaches.length * 3
);

const LENS_COLORS = [0x2ecc71, 0xf0a020, 0xd93829]; // green, amber, red
const lensColor = new THREE.Color();
approaches.forEach((a, idx) => {
  const right = a.axis === 'x' ? a.dir : -a.dir;
  // Near-side right-hand corner: back along the travel axis, out to the right across it.
  // The extra setback along the road keeps the signal clear of the corner street lamp.
  const lateral = right * (ROAD / 2 + 0.55);
  const back = -a.dir * (ROAD / 2 + 1.15);
  const x = a.rX + (a.axis === 'x' ? back : lateral);
  const z = a.rZ + (a.axis === 'z' ? back : lateral);
  const yaw = a.axis === 'x' ? -a.dir * Math.PI / 2 : (a.dir > 0 ? Math.PI : 0);
  a.signal = { x, z, yaw };
  placeStreetInstance(signalPoleMesh, idx, x, streetY(x, z), z, yaw);
  placeStreetInstance(signalHousingMesh, idx, x, streetY(x, z), z, yaw);
  placeStreetInstance(signalVisorMesh, idx, x, streetY(x, z), z, yaw);
  for (let l = 0; l < 3; l++) {
    const off = (1 - l) * 0.30;
    placeStreetInstance(lensMesh, idx * 3 + l, x + Math.sin(yaw) * 0.14, streetY(x, z) + 3.12 + off, z + Math.cos(yaw) * 0.14, yaw);
  }
});

let lastSignalStates = null;
function updateSignals() {
  const states = approaches.map(a => signalState(a.xIdx, a.zIdx, a.axis, trafficTime));
  const scale = MOODS[settings.mood].signalScale;
  if (lastSignalStates && lastSignalStates.scale === scale &&
      states.every((s, i) => s === lastSignalStates.values[i])) return;
  lastSignalStates = { values: states, scale };
  states.forEach((state, idx) => {
    for (let l = 0; l < 3; l++) {
      const active = l === state;
      lensMesh.setColorAt(
        idx * 3 + l,
        lensColor.setHex(LENS_COLORS[l]).multiplyScalar(active ? scale : 0.03)
      );
    }
  });
  lensMesh.instanceColor.needsUpdate = true;
}
updateSignals();

// Muted enamel sector wayfinding signs along the block edges
function makeSignTexture(label, arrow) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2e3c3a';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#d4d2c6';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 240, 144);
  ctx.fillStyle = '#e2e0d5';
  ctx.font = 'bold 42px monospace';
  ctx.fillText(label, 24, 72);
  ctx.font = 'bold 46px monospace';
  ctx.fillText(arrow, 192, 72);
  ctx.fillStyle = '#b9b8ad';
  ctx.font = '18px monospace';
  ctx.fillText('CITY SECTOR', 24, 122);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SIGN_LABELS = [
  ['A-01', '→'], ['B-02', '←'], ['C-03', '↑'], ['D-04', '↓']
];
const signPlates = SIGN_LABELS.map(([label, arrow]) =>
  makeStreetPart(
    new THREE.PlaneGeometry(1.25, 0.78),
    new THREE.MeshStandardMaterial({
      map: makeSignTexture(label, arrow), side: THREE.DoubleSide,
      roughness: 0.65, metalness: 0.1
    }),
    13
  )
);
const signPoleGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.7, 6);
signPoleGeo.translate(0, 1.35, 0);
const signPoleMesh = makeStreetPart(signPoleGeo, lampMetalMat, 49);
let signCounts = [0, 0, 0, 0];
for (let ix = 0; ix < ROAD_COORDS.length - 1; ix++) {
  for (let iz = 0; iz < ROAD_COORDS.length - 1; iz++) {
    const x = ROAD_COORDS[ix] + ROAD / 2 + 0.9;
    const z = ROAD_COORDS[iz] + ROAD / 2 + 0.9;
    const yaw = (ix + iz) % 2 ? Math.PI / 4 : -Math.PI / 4;
    const variant = (ix * 3 + iz) % 4;
    const slot = signCounts[variant]++;
    placeStreetInstance(signPoleMesh, ix * 7 + iz, x, BASE_Y, z, yaw);
    placeStreetInstance(signPlates[variant], slot, x + Math.sin(yaw) * 0.07, BASE_Y + 2.35, z + Math.cos(yaw) * 0.07, yaw);
  }
}
for (const mesh of streetParts) mesh.instanceMatrix.needsUpdate = true;

// ---------------------------------------------------------------------------
// Atmospheric particles
// ---------------------------------------------------------------------------
const PARTICLE_COUNT = 550;
const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  particlePositions[i * 3] = (rng() - 0.5) * 170;
  particlePositions[i * 3 + 1] = 2 + rng() * 55;
  particlePositions[i * 3 + 2] = (rng() - 0.5) * 170;
}
const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
const particleMat = new THREE.PointsMaterial({
  color: MOODS.day.particle,
  size: 0.24,
  transparent: true,
  opacity: MOODS.day.particleOpacity,
  depthWrite: false
});
const particles = new THREE.Points(particleGeo, particleMat);
scene.add(particles);

function updateParticles(dt) {
  particles.rotation.y += dt * 0.012;
  const arr = particleGeo.attributes.position.array;
  for (let i = 1; i < arr.length; i += 3) {
    arr[i] += dt * 0.45;
    if (arr[i] > 58) arr[i] = 2;
  }
  particleGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Selection / raycasting
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const infoPanel = document.getElementById('info');

function clearSelection() {
  if (selectionBox) {
    scene.remove(selectionBox);
    selectionBox.geometry.dispose();
    selectionBox.material.dispose();
    selectionBox = null;
  }
  selectedBuilding = null;
  infoPanel.classList.add('hidden');
}

function selectBuilding(building, withBox = true) {
  clearSelection();
  if (!building) return;
  selectedBuilding = building;
  if (withBox) {
    building.updateMatrixWorld(true);
    selectionBox = new THREE.BoxHelper(building, 0xf3e2c0);
    selectionBox.material.depthTest = false;
    selectionBox.material.transparent = true;
    selectionBox.material.opacity = 0.8;
    scene.add(selectionBox);
  }

  const data = building.userData;
  document.getElementById('info-name').textContent = data.name;
  document.getElementById('info-sector').textContent = data.sector;
  document.getElementById('info-height').textContent = `${(data.height * 3.2).toFixed(0)} m`;
  document.getElementById('info-floors').textContent = Math.max(2, Math.round(data.height / 1.7));
  document.getElementById('info-facade').innerHTML =
    `${data.palette.name}<span id="info-swatch" class="swatch"></span>`;
  document.getElementById('info-swatch').style.color = '#' + data.palette.swatch.toString(16).padStart(6, '0');
  document.getElementById('info-swatch').style.background = 'currentColor';
  infoPanel.classList.remove('hidden');
}

function pickAt(event) {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  return hits.length ? hits[0].object.userData.building : null;
}

// ---------------------------------------------------------------------------
// First-person walk mode
// ---------------------------------------------------------------------------
const walk = {
  active: false,
  locked: false,
  dragging: false,
  dragStart: { x: 0, y: 0 },
  lastX: 0,
  lastY: 0,
  pos: new THREE.Vector3(ROAD_COORDS[4], BASE_Y + WALK_EYE, ROAD_COORDS[4]),
  yaw: WALK_START_YAW,
  pitch: 0.06,
  bob: 0,
  bobAmp: 0,
  keys: new Set(),
  lookAccum: 0,
  savedPos: new THREE.Vector3(),
  savedTarget: new THREE.Vector3()
};

const walkBtn = document.getElementById('walk-mode');
const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight'
]);

function blocked(x, z, ignoreCar = null) {
  if (Math.abs(x) > LANE_LIMIT - 1 || Math.abs(z) > LANE_LIMIT - 1) return true;
  for (const c of colliders) {
    if (x > c.minX - WALK_RADIUS && x < c.maxX + WALK_RADIUS &&
        z > c.minZ - WALK_RADIUS && z < c.maxZ + WALK_RADIUS) return true;
  }
  for (const c of cars) {
    if (c === ignoreCar) continue;
    if (x > c.wx - c.hx - WALK_RADIUS && x < c.wx + c.hx + WALK_RADIUS &&
        z > c.wz - c.hz - WALK_RADIUS && z < c.wz + c.hz + WALK_RADIUS) return true;
  }
  return false;
}

// If a moving vehicle reaches a stationary walker, nudge the walker clear.
function pushOutOfCars() {
  for (let pass = 0; pass < 3; pass++) {
    let pushed = false;
    for (const c of cars) {
      const minX = c.wx - c.hx - WALK_RADIUS;
      const maxX = c.wx + c.hx + WALK_RADIUS;
      const minZ = c.wz - c.hz - WALK_RADIUS;
      const maxZ = c.wz + c.hz + WALK_RADIUS;
      const px = walk.pos.x;
      const pz = walk.pos.z;
      if (px <= minX || px >= maxX || pz <= minZ || pz >= maxZ) continue;
      const options = [
        [minX - 0.02, pz, px - minX],
        [maxX + 0.02, pz, maxX - px],
        [px, minZ - 0.02, pz - minZ],
        [px, maxZ + 0.02, maxZ - pz]
      ].sort((a, b) => a[2] - b[2]);
      for (const [nx, nz] of options) {
        if (!blocked(nx, nz, c)) {
          walk.pos.x = nx;
          walk.pos.z = nz;
          pushed = true;
          break;
        }
      }
    }
    if (!pushed) break;
  }
}

function applyLook(dx, dy) {
  walk.yaw -= dx * 0.0022;
  walk.pitch = THREE.MathUtils.clamp(walk.pitch - dy * 0.0022, -1.25, 1.25);
}

function requestLookLock() {
  if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
  const result = canvas.requestPointerLock();
  if (result && result.catch) result.catch(() => {});
}

function updateWalkInspect() {
  pointer.set(0, 0);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  const building = hits.length && hits[0].distance < 45 ? hits[0].object.userData.building : null;
  if (building !== selectedBuilding) selectBuilding(building, false);
}

function updateWalk(dt) {
  const forward = (walk.keys.has('KeyW') || walk.keys.has('ArrowUp') ? 1 : 0) -
                  (walk.keys.has('KeyS') || walk.keys.has('ArrowDown') ? 1 : 0);
  const strafe = (walk.keys.has('KeyD') || walk.keys.has('ArrowRight') ? 1 : 0) -
                 (walk.keys.has('KeyA') || walk.keys.has('ArrowLeft') ? 1 : 0);
  const moving = forward !== 0 || strafe !== 0;
  if (moving) {
    const len = Math.hypot(forward, strafe);
    const speed = (walk.keys.has('ShiftLeft') || walk.keys.has('ShiftRight')) ? WALK_SPRINT : WALK_SPEED;
    const f = (forward / len) * speed * dt;
    const s = (strafe / len) * speed * dt;
    const sin = Math.sin(walk.yaw);
    const cos = Math.cos(walk.yaw);
    const dx = -sin * f + cos * s;
    const dz = -cos * f - sin * s;
    const nx = walk.pos.x + dx;
    if (!blocked(nx, walk.pos.z)) walk.pos.x = nx;
    const nz = walk.pos.z + dz;
    if (!blocked(walk.pos.x, nz)) walk.pos.z = nz;
    walk.bob += dt * (speed > WALK_SPEED ? 13 : 9);
  }
  pushOutOfCars();
  walk.bobAmp = THREE.MathUtils.lerp(walk.bobAmp, moving ? 0.022 : 0, Math.min(1, dt * 8));
  camera.position.set(walk.pos.x, BASE_Y + WALK_EYE + Math.sin(walk.bob) * walk.bobAmp, walk.pos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(walk.pitch, walk.yaw, 0);

  walk.lookAccum += dt;
  if (walk.lookAccum > 0.18) {
    walk.lookAccum = 0;
    updateWalkInspect();
  }
}

function enterWalk() {
  if (walk.active) return;
  walk.active = true;
  settings.mode = 'walk';
  walk.savedPos.copy(camera.position);
  walk.savedTarget.copy(controls.target);
  controls.enabled = false;
  controls.autoRotate = false;
  walk.pos.set(ROAD_COORDS[4], BASE_Y + WALK_EYE, ROAD_COORDS[4]);
  walk.yaw = WALK_START_YAW;
  walk.pitch = 0.06;
  walk.bob = 0;
  walk.bobAmp = 0;
  walk.keys.clear();
  clearSelection();
  document.body.classList.add('walk-mode');
  walkBtn.textContent = 'EXIT WALK MODE';
  walkBtn.classList.add('active');
  requestLookLock();
}

function exitWalk() {
  if (!walk.active) return;
  walk.active = false;
  settings.mode = 'orbit';
  walk.keys.clear();
  walk.dragging = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  document.body.classList.remove('walk-mode', 'walk-unlocked');
  walkBtn.textContent = 'WALK MODE';
  walkBtn.classList.remove('active');
  clearSelection();
  camera.position.copy(walk.savedPos);
  controls.target.copy(walk.savedTarget);
  controls.enabled = true;
  controls.autoRotate = settings.autoRotate;
  controls.update();
}

walkBtn.addEventListener('click', () => (walk.active ? exitWalk() : enterWalk()));

window.addEventListener('keydown', (e) => {
  if (!walk.active) return;
  if (e.code === 'Escape') {
    if (!walk.locked) exitWalk();
    return;
  }
  if (MOVE_KEYS.has(e.code)) {
    walk.keys.add(e.code);
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => walk.keys.delete(e.code));
window.addEventListener('blur', () => walk.keys.clear());

document.addEventListener('pointerlockchange', () => {
  walk.locked = document.pointerLockElement === canvas;
  walk.dragging = false;
  document.body.classList.toggle('walk-unlocked', walk.active && !walk.locked);
});

window.addEventListener('mousemove', (e) => {
  if (walk.active && walk.locked) applyLook(e.movementX, e.movementY);
});

let pointerDown = null;
canvas.addEventListener('pointerdown', (e) => {
  if (walk.active) {
    walk.dragging = true;
    walk.dragStart = { x: e.clientX, y: e.clientY };
    walk.lastX = e.clientX;
    walk.lastY = e.clientY;
    return;
  }
  pointerDown = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  if (walk.active) {
    const moved = Math.hypot(e.clientX - walk.dragStart.x, e.clientY - walk.dragStart.y);
    walk.dragging = false;
    if (moved < 6 && !walk.locked) requestLookLock();
    return;
  }
  if (!pointerDown) return;
  const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  pointerDown = null;
  if (moved > 6) return;
  selectBuilding(pickAt(e));
});

canvas.addEventListener('pointermove', (e) => {
  if (walk.active) {
    if (walk.dragging && !walk.locked) applyLook(e.clientX - walk.lastX, e.clientY - walk.lastY);
    walk.lastX = e.clientX;
    walk.lastY = e.clientY;
    return;
  }
  canvas.style.cursor = pickAt(e) ? 'pointer' : 'grab';
});

// Read-only state hook for debugging / automation
function trafficDiagnostics() {
  let minGap = Infinity;
  let stopped = 0;
  for (const group of lanes.values()) {
    for (let i = 0; i < group.length; i++) {
      const c = group[i];
      const ahead = group[(i + 1) % group.length];
      const gap = ((laneS(ahead) - laneS(c) + LOOP_LENGTH) % LOOP_LENGTH) -
                  (c.length + ahead.length) / 2;
      if (gap < minGap) minGap = gap;
      if (c.waiting || c.curSpeed < 0.2) stopped++;
    }
  }
  let crossOverlap = 0;
  const overlapPairs = [];
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      if (a.axis === b.axis) continue;
      if (Math.abs(a.wx - b.wx) < a.hx + b.hx && Math.abs(a.wz - b.wz) < a.hz + b.hz) {
        crossOverlap++;
        if (overlapPairs.length < 4) {
          const xi = ROAD_COORDS.reduce((best, r, k) =>
            Math.abs(r - a.wx) < Math.abs(ROAD_COORDS[best] - a.wx) ? k : best, 0);
          const zi = ROAD_COORDS.reduce((best, r, k) =>
            Math.abs(r - a.wz) < Math.abs(ROAD_COORDS[best] - a.wz) ? k : best, 0);
          overlapPairs.push({
            a: [a.axis, a.road, a.dir, Number(a.pos.toFixed(1)), Number(a.curSpeed.toFixed(1))],
            b: [b.axis, b.road, b.dir, Number(b.pos.toFixed(1)), Number(b.curSpeed.toFixed(1))],
            at: [Number(a.wx.toFixed(1)), Number(a.wz.toFixed(1))],
            sigA: signalState(xi, zi, a.axis, trafficTime),
            sigB: signalState(xi, zi, b.axis, trafficTime),
            t: Number(trafficTime.toFixed(2))
          });
        }
      }
    }
  }
  return { minGap: Number(minGap.toFixed(2)), stopped, crossOverlap, overlapPairs, time: Number(trafficTime.toFixed(2)) };
}

window.neonGridState = () => ({
  mode: settings.mode,
  position: camera.position.toArray(),
  yaw: walk.yaw,
  pitch: walk.pitch,
  colliders: colliders.length,
  vehicles: cars.length,
  locked: walk.locked,
  inCollider: blocked(walk.pos.x, walk.pos.z),
  inCar: cars.some(c =>
    walk.pos.x > c.wx - c.hx - WALK_RADIUS && walk.pos.x < c.wx + c.hx + WALK_RADIUS &&
    walk.pos.z > c.wz - c.hz - WALK_RADIUS && walk.pos.z < c.wz + c.hz + WALK_RADIUS
  ),
  traffic: trafficDiagnostics()
});

// Debug helper to advance traffic simulation quickly for automated checks
window.neonGridStep = (steps = 60, dt = 0.05) => {
  for (let i = 0; i < steps; i++) {
    updateTraffic(dt);
    updateSignals();
  }
  return window.neonGridState();
};

window.neonGridWalkStep = (steps = 60, dt = 0.05) => {
  for (let i = 0; i < steps; i++) {
    updateTraffic(dt);
    updateSignals();
    if (walk.active) updateWalk(dt);
  }
  return window.neonGridState();
};

window.neonGridNear = (xIdx, zIdx) => ({
  t: Number(trafficTime.toFixed(2)),
  lock: intersectionLocks.get(`${xIdx}:${zIdx}`),
  signalX: signalState(xIdx, zIdx, 'x', trafficTime),
  signalZ: signalState(xIdx, zIdx, 'z', trafficTime),
  cars: cars.filter(c =>
    Math.abs(c.wx - ROAD_COORDS[xIdx]) < 8 && Math.abs(c.wz - ROAD_COORDS[zIdx]) < 8
  ).map(c => [c.axis, c.dir, Number(c.pos.toFixed(1)), Number(c.curSpeed.toFixed(1)), c.waiting])
});

// ---------------------------------------------------------------------------
// HUD wiring
// ---------------------------------------------------------------------------
function applyMood(name) {
  const m = MOODS[name];
  settings.mood = name;
  skyUniforms.topColor.value.setHex(m.skyTop);
  skyUniforms.horizonColor.value.setHex(m.skyHorizon);
  skyUniforms.glowColor.value.setHex(m.skyGlow);
  skyUniforms.sunDir.value.set(...m.sunPos).normalize();
  skyUniforms.sunStrength.value = m.sunStrength;
  skyUniforms.starStrength.value = m.starStrength;

  scene.fog.color.setHex(m.fog);
  settings.fogDensity = m.fogDensity;
  scene.fog.density = m.fogDensity;
  document.getElementById('fog').value = m.fogDensity;
  document.getElementById('fog-val').textContent = m.fogDensity.toFixed(3);

  ambient.color.setHex(m.ambient);
  ambient.intensity = m.ambientIntensity;
  hemi.color.setHex(m.hemiSky);
  hemi.groundColor.setHex(m.hemiGround);
  hemi.intensity = m.hemiIntensity;
  sunLight.color.setHex(m.sunColor);
  sunLight.intensity = m.sunIntensity;
  sunLight.position.set(...m.sunPos);

  renderer.toneMappingExposure = m.exposure;
  particleMat.color.setHex(m.particle);
  particleMat.opacity = m.particleOpacity;

  for (const p of paletteMats) p.wallMat.emissiveIntensity = m.windowEmissive;
  doorGlowMat.emissiveIntensity = m.doorEmissive;
  lampBulbMat.emissiveIntensity = m.lampEmissive;
  lampPoolMat.opacity = m.poolOpacity;
  lampPoolMesh.visible = m.poolOpacity > 0;
  for (const w of walkerLights) w.light.intensity = m.walkerLight;

  settings.bloom = m.bloom;
  bloomPass.strength = m.bloom;
  bloomPass.threshold = m.bloomThreshold;
  document.getElementById('bloom').value = m.bloom;
  document.getElementById('bloom-val').textContent = m.bloom.toFixed(2);
  document.getElementById('mood').textContent = `MOOD: ${m.label}`;

  updateVehicleLights();
  updateSignals();
}

document.getElementById('bloom').addEventListener('input', (e) => {
  settings.bloom = parseFloat(e.target.value);
  bloomPass.strength = settings.bloom;
  document.getElementById('bloom-val').textContent = settings.bloom.toFixed(2);
});

document.getElementById('traffic').addEventListener('input', (e) => {
  settings.trafficSpeed = parseFloat(e.target.value);
  document.getElementById('traffic-val').textContent = `${settings.trafficSpeed.toFixed(1)}x`;
});

document.getElementById('fog').addEventListener('input', (e) => {
  settings.fogDensity = parseFloat(e.target.value);
  scene.fog.density = settings.fogDensity;
  document.getElementById('fog-val').textContent = settings.fogDensity.toFixed(3);
});

document.getElementById('mood').addEventListener('click', () => {
  const next = (MOOD_ORDER.indexOf(settings.mood) + 1) % MOOD_ORDER.length;
  applyMood(MOOD_ORDER[next]);
});

const orbitBtn = document.getElementById('orbit');
orbitBtn.addEventListener('click', () => {
  settings.autoRotate = !settings.autoRotate;
  controls.autoRotate = settings.autoRotate;
  orbitBtn.classList.toggle('active', settings.autoRotate);
});

document.getElementById('regen').addEventListener('click', () => {
  settings.seed = Math.floor(Math.random() * 1e9);
  buildCity(settings.seed);
  if (walk.active) {
    walk.pos.set(ROAD_COORDS[4], BASE_Y + WALK_EYE, ROAD_COORDS[4]);
    walk.yaw = WALK_START_YAW;
  }
});

document.getElementById('reset').addEventListener('click', () => {
  if (walk.active) {
    walk.pos.set(ROAD_COORDS[4], BASE_Y + WALK_EYE, ROAD_COORDS[4]);
    walk.yaw = WALK_START_YAW;
    walk.pitch = 0.06;
    walk.keys.clear();
    clearSelection();
    return;
  }
  camera.position.copy(DEFAULT_CAMERA);
  controls.target.copy(DEFAULT_TARGET);
  controls.update();
  clearSelection();
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
});

// ---------------------------------------------------------------------------
// Boot & animation loop
// ---------------------------------------------------------------------------
buildCity(settings.seed);
applyMood(settings.mood);

const clock = new THREE.Clock();
let firstFrame = true;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  updateTraffic(dt);
  updateSignals();
  if (walk.active) updateWalk(dt);
  else controls.update();
  updateParticles(dt);
  for (const b of blinkers) {
    b.mat.emissiveIntensity = 0.4 + 2.2 * (0.5 + 0.5 * Math.sin(t * 3.4 + b.phase));
  }
  if (selectionBox && selectedBuilding) selectionBox.update();

  composer.render();

  if (firstFrame) {
    firstFrame = false;
    const loading = document.getElementById('loading');
    loading.classList.add('done');
    setTimeout(() => loading.remove(), 600);
  }
}
animate();
