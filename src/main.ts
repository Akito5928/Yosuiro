import * as THREE from 'three';
import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const entry = document.querySelector<HTMLElement>('#entry')!;
const enterButton = document.querySelector<HTMLButtonElement>('#enter')!;
const controls = document.querySelector<HTMLElement>('#controls')!;
const audioToggle = document.querySelector<HTMLButtonElement>('#audio-toggle')!;
const volumeInput = document.querySelector<HTMLInputElement>('#volume')!;
const fullscreenButton = document.querySelector<HTMLButtonElement>('#fullscreen')!;
const errorBox = document.querySelector<HTMLElement>('#error')!;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9eafa9);
scene.fog = new THREE.FogExp2(0x9eafa9, 0.018);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
camera.position.set(0, 2.15, 7.8);
camera.lookAt(0, 0.42, -2.8);

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
} catch (error) {
  errorBox.hidden = false;
  errorBox.textContent = 'このブラウザでは3D描画を開始できません。WebGLに対応したブラウザで開いてください。';
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const hemi = new THREE.HemisphereLight(0xdce8e1, 0x51483a, 2.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6c4, 2.25);
sun.position.set(-4, 8, 5);
scene.add(sun);

function standard(color: number, roughness = 0.88, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

// A shallow, long concrete channel. The near end sits just outside the frame.
const concrete = standard(0x777a70, 0.96);
const concreteLight = standard(0x929185, 0.93);
const earth = standard(0x514d3d, 1);
const grassMat = standard(0x53684a, 1, { side: THREE.DoubleSide });

const bed = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.22, 24), concrete);
bed.position.set(0, -0.18, -5.8);
scene.add(bed);

const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 24), concreteLight);
leftWall.position.set(-2.12, 0.24, -5.8);
scene.add(leftWall);
const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 24), concrete);
rightWall.position.set(2.12, 0.24, -5.8);
scene.add(rightWall);

// Slightly irregular top lips soften the manufactured geometry.
for (const side of [-1, 1]) {
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 24), concreteLight);
  lip.position.set(side * 2.1, 0.72, -5.8);
  scene.add(lip);
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), earth);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.31, -5);
scene.add(ground);

// Ground shoulders and scattered low vegetation.
const shoulderGeo = new THREE.BoxGeometry(2.8, 0.18, 24);
for (const side of [-1, 1]) {
  const shoulder = new THREE.Mesh(shoulderGeo, earth);
  shoulder.position.set(side * 3.45, -0.19, -5.8);
  scene.add(shoulder);
}

let seed = 93471;
function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const grassPositions: THREE.Vector3[] = [];
for (let i = 0; i < 310; i++) {
  const side = random() > 0.5 ? 1 : -1;
  const x = side * (2.55 + random() * 2.6);
  const z = 5 - random() * 27;
  const y = -0.2 + random() * 0.04;
  grassPositions.push(new THREE.Vector3(x, y, z));
}
const grassGroup = new THREE.Group();
for (const p of grassPositions) {
  const h = 0.12 + random() * 0.42;
  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(0.035 + random() * 0.025, h, 3),
    grassMat,
  );
  blade.position.copy(p);
  blade.position.y += h * 0.48;
  blade.rotation.z = (random() - 0.5) * 0.55;
  blade.rotation.x = (random() - 0.5) * 0.35;
  grassGroup.add(blade);
}
scene.add(grassGroup);

// Small stones and stains are part of the fixed environment, not interactable objects.
for (let i = 0; i < 42; i++) {
  const side = random() > 0.5 ? 1 : -1;
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.045 + random() * 0.09, 0),
    standard(i % 3 === 0 ? 0x6b6a58 : 0x777665, 1),
  );
  rock.position.set(side * (2.2 + random() * 1.1), -0.17 + random() * 0.03, 4 - random() * 24);
  rock.scale.y = 0.45;
  scene.add(rock);
}

// Water plane, with two flowing noise layers and depth/edge variation.
const waterUniforms = {
  uTime: { value: 0 },
  uColorDeep: { value: new THREE.Color(0x315b59) },
  uColorShallow: { value: new THREE.Color(0x789b8e) },
  uSunDirection: { value: new THREE.Vector3(-0.4, 0.85, 0.3).normalize() },
};
const waterMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorld;
    varying vec3 vNormal;
    void main() {
      vUv = uv;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform float uTime;
    uniform vec3 uColorDeep;
    uniform vec3 uColorShallow;
    uniform vec3 uSunDirection;
    varying vec2 vUv;
    varying vec3 vWorld;
    varying vec3 vNormal;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += noise(p) * a;
        p = p * 2.03 + vec2(13.1, 7.7);
        a *= 0.5;
      }
      return v;
    }
    void main() {
      // Flow travels toward the viewer; slower water hugs the concrete edges.
      float edge = smoothstep(0.0, 0.12, min(vUv.x, 1.0 - vUv.x));
      float flow = mix(0.48, 1.0, edge);
      vec2 p1 = vec2(vUv.x * 8.0, vUv.y * 30.0 - uTime * 0.34 * flow);
      vec2 p2 = vec2(vUv.x * 17.0 + 4.2, vUv.y * 53.0 - uTime * 0.58 * flow);
      float n1 = fbm(p1);
      float n2 = fbm(p2);
      float ripple = n1 * 0.68 + n2 * 0.32;
      float bands = sin((vUv.y * 78.0 - uTime * 1.8 * flow) + (n1 - 0.5) * 5.0);
      float detail = ripple + bands * 0.035;
      float depth = smoothstep(0.0, 0.85, vUv.y);
      vec3 base = mix(uColorShallow, uColorDeep, 0.28 + depth * 0.48);
      base += (detail - 0.48) * vec3(0.12, 0.18, 0.15);

      // Broad, broken highlights suggest a soft sky reflection.
      float glint = pow(max(0.0, bands * 0.5 + n2 * 0.55 - 0.56), 5.0);
      float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(uSunDirection)), 0.0), 2.0);
      base += vec3(0.48, 0.55, 0.48) * glint * (0.35 + fresnel * 0.7);
      base += vec3(0.09, 0.12, 0.10) * fresnel * 0.22;

      // Very subtle turbulence where water meets the channel.
      float edgeFoam = smoothstep(0.0, 0.055, vUv.x) * (1.0 - smoothstep(0.0, 0.055, 1.0 - vUv.x));
      float foam = smoothstep(0.72, 0.9, noise(vec2(vUv.x * 34.0, vUv.y * 70.0 - uTime * 0.8))) * edgeFoam;
      base = mix(base, vec3(0.72, 0.78, 0.7), foam * 0.12);

      gl_FragColor = vec4(base, 0.96);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
  transparent: true,
  depthWrite: false,
});

const water = new THREE.Mesh(new THREE.PlaneGeometry(3.86, 23.5, 1, 1), waterMaterial);
water.rotation.x = -Math.PI / 2;
water.position.set(0, -0.052, -5.8);
scene.add(water);

// A few distant reeds silhouette the banks and break the horizon.
const reedMaterial = standard(0x435b43, 1);
for (let i = 0; i < 38; i++) {
  const side = random() > 0.5 ? 1 : -1;
  const h = 0.55 + random() * 1.15;
  const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, h, 4), reedMaterial);
  reed.position.set(side * (2.8 + random() * 1.8), 0.55 + h * 0.35, -10 - random() * 17);
  reed.rotation.z = (random() - 0.5) * 0.24;
  scene.add(reed);
}

// Soft sky dome: a large sphere with a gentle vertical color gradient.
const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  vertexShader: `varying vec3 vPosition; void main(){ vPosition=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    varying vec3 vPosition;
    void main(){
      float h = normalize(vPosition).y;
      vec3 low = vec3(0.72,0.77,0.72);
      vec3 high = vec3(0.34,0.49,0.54);
      vec3 c = mix(low, high, smoothstep(-0.12,0.8,h));
      gl_FragColor = vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  depthWrite: false,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(65, 24, 16), skyMaterial);
sky.position.y = 5;
scene.add(sky);

// Keep the horizon quiet and low; distant tree masses are intentionally soft.
const distantMat = standard(0x53634f, 1);
for (let i = 0; i < 26; i++) {
  const x = -19 + i * 1.5 + (random() - 0.5) * 1.2;
  const tree = new THREE.Mesh(new THREE.SphereGeometry(1.2 + random() * 1.7, 7, 5), distantMat);
  tree.scale.y = 0.65 + random() * 0.55;
  tree.position.set(x, -0.2 + random() * 0.6, -29 - random() * 5);
  scene.add(tree);
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener('resize', resize);
resize();

// Procedural, non-looping water ambience. Filtered noise is continuously generated.
class AmbientWater {
  private context?: AudioContext;
  private master?: GainNode;
  private started = false;

  async start() {
    if (this.started) {
      await this.context?.resume();
      return;
    }
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    this.context = context;
    const master = context.createGain();
    master.gain.value = Number(volumeInput.value);
    master.connect(context.destination);
    this.master = master;

    const bufferSize = context.sampleRate * 30;
    const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.985 + white * 0.015;
      data[i] = white * 0.22 + last * 0.9;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const low = context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 1050;
    low.Q.value = 0.35;
    const body = context.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = 420;
    body.Q.value = 0.55;
    const bodyGain = context.createGain();
    bodyGain.gain.value = 0.22;
    const mainGain = context.createGain();
    mainGain.gain.value = 0.68;

    source.connect(low);
    low.connect(mainGain);
    source.connect(body);
    body.connect(bodyGain);
    bodyGain.connect(master);
    mainGain.connect(master);
    source.start();
    this.started = true;
    await context.resume();
  }

  setVolume(value: number) {
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(value, this.context.currentTime, 0.08);
    }
  }

  async toggleMute() {
    if (!this.master || !this.context) return false;
    const muted = this.master.gain.value > 0.001;
    this.master.gain.setTargetAtTime(muted ? 0 : Number(volumeInput.value), this.context.currentTime, 0.08);
    return !muted;
  }

  get isStarted() { return this.started; }
}
const audio = new AmbientWater();

let audioEnabled = true;
enterButton.addEventListener('click', async () => {
  entry.classList.add('leaving');
  await audio.start();
  controls.classList.add('visible');
  window.setTimeout(() => { entry.hidden = true; }, 1100);
  audioToggle.textContent = '音声 ON';
});

audioToggle.addEventListener('click', async () => {
  if (!audio.isStarted) {
    await audio.start();
    audioEnabled = true;
  } else {
    audioEnabled = await audio.toggleMute();
  }
  audioToggle.textContent = audioEnabled ? '音声 ON' : '音声 OFF';
  audioToggle.setAttribute('aria-label', audioEnabled ? '音声をミュート' : '音声を再生');
});

volumeInput.addEventListener('input', () => {
  audio.setVolume(Number(volumeInput.value));
  if (Number(volumeInput.value) > 0) audioEnabled = true;
});

fullscreenButton.addEventListener('click', async () => {
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
  else await document.exitFullscreen?.();
});

window.addEventListener('keydown', async (event) => {
  if (event.key.toLowerCase() === 'f') {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
    else await document.exitFullscreen?.();
  }
  if (event.key.toLowerCase() === 'm') audioToggle.click();
});

// Controls only appear after entering and fade when the scene is left alone.
let hideTimer = 0;
function revealControls() {
  if (entry.hidden) {
    controls.classList.add('visible');
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => controls.classList.remove('visible'), 2800);
  }
}
window.addEventListener('pointermove', revealControls, { passive: true });
window.addEventListener('pointerdown', revealControls, { passive: true });
window.addEventListener('touchstart', revealControls, { passive: true });

let debugPanel: HTMLDivElement | undefined;
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'd') return;
  if (debugPanel) {
    debugPanel.remove();
    debugPanel = undefined;
    return;
  }
  debugPanel = document.createElement('div');
  debugPanel.className = 'debug-panel';
  debugPanel.innerHTML = `
    <strong>Yosuiro · Debug</strong>
    <label>流速 <input id="debug-speed" type="range" min="0.2" max="2.5" step="0.01" value="1"></label>
    <label>水色 <input id="debug-color" type="range" min="0" max="1" step="0.01" value="0.5"></label>
    <label>露出 <input id="debug-exposure" type="range" min="0.6" max="1.6" step="0.01" value="1.12"></label>
    <small>Dキーで閉じる</small>`;
  document.body.appendChild(debugPanel);
  const speed = debugPanel.querySelector<HTMLInputElement>('#debug-speed')!;
  const color = debugPanel.querySelector<HTMLInputElement>('#debug-color')!;
  const exposure = debugPanel.querySelector<HTMLInputElement>('#debug-exposure')!;
  speed.addEventListener('input', () => { speedScale = Number(speed.value); });
  color.addEventListener('input', () => {
    waterUniforms.uColorShallow.value.setRGB(0.38 + Number(color.value) * 0.45, 0.58 + Number(color.value) * 0.25, 0.53 + Number(color.value) * 0.25);
  });
  exposure.addEventListener('input', () => { renderer.toneMappingExposure = Number(exposure.value); });
});

let elapsed = 0;
let speedScale = 1;
let previous = performance.now();
function animate(now: number) {
  const delta = Math.min((now - previous) / 1000, 0.05);
  previous = now;
  elapsed += delta;
  waterUniforms.uTime.value = elapsed * speedScale;
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && audio.isStarted) void audio.start();
});
