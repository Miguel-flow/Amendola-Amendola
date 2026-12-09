/* =========================================================================
   Hero 3D da home — Three.js (WebGL)
   Esquerda: símbolo Amendola extrudado (frente, verso, laterais) girando 360°
   a cada 12 s, levitando sobre uma plataforma branca metálica com anel LED
   laranja. Fundo: ondas 3D de pontos e linhas com feixes de luz e bloom
   seletivo (só o LED e os feixes brilham).
   Fonte editável. O site usa assets/js/hero3d.min.js (veja LEIA-ME.md).
   ========================================================================= */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ORANGE_PARTS, SWOOSH } from './logo-shape.js';

const ROOT = document.documentElement;
const BRAND_ORANGE = '#f79633';
const TURN_SECONDS = 12;

function fallback() {
  ROOT.classList.remove('hero-3d-pending', 'hero-3d-ready');
  ROOT.classList.add('hero-3d-off');
  if (!document.querySelector('script[data-hero-2d]')) {
    const s = document.createElement('script');
    s.src = 'assets/js/hero-3d.js?v=20261209';
    s.dataset.hero2d = '1';
    document.body.appendChild(s);
  }
}

function init() {
  const hero = document.querySelector('.hero-section');
  const canvas = document.getElementById('hero-gl');
  const stage = document.getElementById('hero-stage');
  const textCol = hero && hero.querySelector('.hero-content');
  if (!hero || !canvas || !stage) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = matchMedia('(max-width: 860px)').matches;
  const conn = navigator.connection || {};
  const low = narrow ||
    (navigator.hardwareConcurrency || 8) <= 4 ||
    (navigator.deviceMemory || 8) <= 4 ||
    conn.saveData === true;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { fallback(); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); fallback(); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const CAM_Z = 12;
  camera.position.set(0, 0, CAM_Z);

  /* ---------- luzes e ambiente (PBR) ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.16;
  room.dispose();
  pmrem.dispose();

  const keyLight = new THREE.DirectionalLight(0xffffff, 0.8);
  keyLight.position.set(-2, 5, 8);
  const rimLight = new THREE.DirectionalLight(0xfff1e0, 0.9);
  rimLight.position.set(4, 3, -6);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffe2c4, 0.75);
  const fillLight = new THREE.DirectionalLight(0xffffff, 0.45);
  fillLight.position.set(6, 1, 5);
  scene.add(fillLight);
  const ledLight = new THREE.PointLight(0xff9a3c, 1.2, 0, 1.5); // luz do anel iluminando o símbolo por baixo
  scene.add(keyLight, rimLight, hemi, ledLight);

  /* ---------- fundo branco / cinza-claro (acompanha o tema) ---------- */
  const isDark = () => ROOT.classList.contains('dark-mode');
  const theme = { dark: isDark() };
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 1024; bgCanvas.height = 512;
  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  let spot = { x: 0.3, y: 0.55 };
  function pageBg() {
    let el = document.body;
    while (el) {
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
      el = el.parentElement;
    }
    return theme.dark ? '#121212' : '#f5f6f8';
  }
  function paintBg() {
    const g = bgCanvas.getContext('2d');
    g.fillStyle = pageBg();
    g.fillRect(0, 0, 1024, 512);
    const grd = g.createRadialGradient(spot.x * 1024, spot.y * 512, 10, spot.x * 1024, spot.y * 512, 620);
    grd.addColorStop(0, theme.dark ? 'rgba(60,48,38,1)' : 'rgba(255,255,255,1)');
    grd.addColorStop(0.45, theme.dark ? 'rgba(34,30,28,0.7)' : 'rgba(252,252,253,0.7)');
    grd.addColorStop(1, theme.dark ? 'rgba(34,30,28,0)' : 'rgba(252,252,253,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 1024, 512);
    bgTex.needsUpdate = true;
  }
  paintBg();
  scene.background = bgTex;

  /* ---------- texturas geradas ---------- */
  function radialTexture(stops, size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => grd.addColorStop(o, col));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* =====================================================================
     SÍMBOLO 3D (geometria real: frente, verso, laterais e chanfro)
     ===================================================================== */
  const toShape = (pts) => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    return s;
  };
  const O_DEPTH = 0.15, S_DEPTH = 0.08;
  function extrude(shapes, depth, bevel, segs) {
    const g = new THREE.ExtrudeGeometry(shapes, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.6,
      bevelSegments: segs, curveSegments: 4
    });
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    return g;
  }
  const orangeGeo = extrude(ORANGE_PARTS.map(toShape), O_DEPTH, 0.018, low ? 2 : 4);
  const swooshGeo = extrude(toShape(SWOOSH), S_DEPTH, 0.014, low ? 2 : 4);

  const matFace = new THREE.MeshPhysicalMaterial({
    color: BRAND_ORANGE, emissive: BRAND_ORANGE, emissiveIntensity: 0.3,
    metalness: 0.25, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.12,
    transparent: true, opacity: 0
  });
  const matSide = new THREE.MeshPhysicalMaterial({
    color: '#e07418', emissive: '#c85a08', emissiveIntensity: 0.12,
    metalness: 0.7, roughness: 0.22, envMapIntensity: 2.4, clearcoat: 0.8,
    transparent: true, opacity: 0
  });
  const matSilver = new THREE.MeshPhysicalMaterial({
    color: '#e4e6e9', metalness: 0.62, roughness: 0.26, envMapIntensity: 6,
    clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0
  });
  const logoMats = [matFace, matSide, matSilver];

  const symbolRoot = new THREE.Group();   // posição/escala sobre a coluna esquerda
  const symbolSpin = new THREE.Group();   // giro no eixo vertical + flutuação
  symbolRoot.add(symbolSpin);
  const orangeMesh = new THREE.Mesh(orangeGeo, [matFace, matSide]);
  const swooshMesh = new THREE.Mesh(swooshGeo, matSilver);
  swooshMesh.position.z = O_DEPTH / 2 + 0.035;
  const spinPivot = new THREE.Group();   // centraliza a profundidade para girar sobre o próprio eixo
  spinPivot.position.z = -0.03;
  spinPivot.add(orangeMesh, swooshMesh);
  symbolSpin.add(spinPivot);
  scene.add(symbolRoot);

  /* =====================================================================
     PLATAFORMA (fixa)
     ===================================================================== */
  const BLOOM = [];
  const platform = new THREE.Group();
  const R = 1;
  const platMat = new THREE.MeshPhysicalMaterial({
    color: theme.dark ? '#d9dbde' : '#f7f7f8', emissive: '#ffffff', emissiveIntensity: 0.14,
    metalness: 0.18, roughness: 0.24, envMapIntensity: 2.2, clearcoat: 1, clearcoatRoughness: 0.06
  });
  const platTopMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.22, metalness: 0.05, roughness: 0.3, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.04
  });
  const seg = low ? 72 : 128;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.06, 0.16, seg, 1), platMat);
  base.position.y = -0.08;
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.9, R * 0.95, 0.04, seg, 1), platTopMat);
  lip.position.y = 0.02;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.06, R * 0.98, 0.06, seg, 1), platMat);
  foot.position.y = -0.19;
  platform.add(base, lip, foot);

  const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND_ORANGE), toneMapped: false });
  const ledTop = new THREE.Mesh(new THREE.TorusGeometry(R * 0.925, 0.016, 10, seg), ledMat);
  ledTop.rotation.x = Math.PI / 2;
  ledTop.position.y = 0.045;
  const ledSide = new THREE.Mesh(new THREE.TorusGeometry(R * 1.03, 0.012, 8, seg), ledMat);
  ledSide.rotation.x = Math.PI / 2;
  ledSide.position.y = -0.1;
  platform.add(ledTop, ledSide);
  BLOOM.push(ledTop, ledSide);

  // halo do LED (visível também sem bloom)
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 2.9, R * 2.9),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(255,150,50,0)'], [0.55, 'rgba(255,150,50,0)'], [0.635, 'rgba(255,150,50,0.5)'], [0.68, 'rgba(255,150,50,0.04)'], [1, 'rgba(255,150,50,0)']]),
      transparent: true, depthWrite: false, toneMapped: false
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;
  platform.add(halo);

  // sombra do símbolo sobre a plataforma (muda com a flutuação e o giro)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 1.3, R * 0.5),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(60,35,15,0.5)'], [0.5, 'rgba(60,35,15,0.16)'], [1, 'rgba(60,35,15,0)']]),
      transparent: true, depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.046;
  platform.add(shadow);

  // sombra da plataforma no "chão"
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 3.2, R * 1.1),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(40,30,20,0.32)'], [0.6, 'rgba(40,30,20,0.08)'], [1, 'rgba(40,30,20,0)']]),
      transparent: true, depthWrite: false
    })
  );
  groundShadow.position.set(0, -0.3, -0.2);
  platform.add(groundShadow);

  // feixe de luz suave subindo da plataforma (volumétrico discreto)
  const beamTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const v = g.createLinearGradient(0, 256, 0, 0);
    v.addColorStop(0, 'rgba(255,170,90,0.5)');
    v.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 256);
    const h = g.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0, 'rgba(255,255,255,1)');
    h.addColorStop(0.5, 'rgba(255,255,255,0)');
    h.addColorStop(1, 'rgba(255,255,255,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = h;
    g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const volBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 1.7, R * 2.2),
    new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.35 })
  );
  volBeam.position.set(0, 1.1, -0.35);
  platform.add(volBeam);
  scene.add(platform);

  /* =====================================================================
     ONDAS 3D (pontos + linhas) COM FEIXES DE LUZ
     ===================================================================== */
  const cOrange = new THREE.Color(BRAND_ORANGE);
  const cSilverL = new THREE.Color('#9ea3a9'), cSilverD = new THREE.Color('#c9ccd1');
  const cWhiteL = new THREE.Color('#cfd3d8'), cWhiteD = new THREE.Color('#f2f2f2');
  const waveUniforms = {
    uTime: { value: 0 }, uMouse: { value: new THREE.Vector2(99, 99) }, uMouseStr: { value: 0 },
    uIntro: { value: 0 }, uSize: { value: 1 },
    uOrange: { value: cOrange }, uSilver: { value: cSilverL.clone() }, uWhite: { value: cWhiteL.clone() },
    uText: { value: new THREE.Vector4(2, 2, 2, 2) }, // coluna de texto em NDC (x0, y0, x1, y1)
    uStretch: { value: 1 }
  };
  const RIBBONS = [
    // [x0, x1, y0, z0], [amp, freq, fase, vel], [largura, torção, ampZ, inclinação]
    [[-9, 9, -1.9, -1.5], [0.75, 2.1, 0.0, 0.32], [1.0, 2.6, 0.6, 1.6]],
    [[-9, 9, -2.9, 0.8], [0.35, 2.8, 1.7, 0.4], [0.55, 3.2, 0.3, -0.5]],
    [[-9, 9, 2.5, -4.0], [0.5, 2.4, 3.1, 0.26], [0.8, 2.2, 0.5, -0.9]],
    [[-9, 9, 0.6, -7.0], [0.9, 1.6, 4.4, 0.2], [1.3, 1.8, 0.8, 0.7]]
  ].slice(0, low ? 3 : 4);
  const U = low ? 150 : 260, V = low ? 7 : 11;

  const ribbonGLSL = /* glsl */`
    uniform float uTime, uMouseStr, uIntro, uStretch;
    uniform vec2 uMouse;
    uniform vec4 uA, uB, uC;
    vec3 ribbon(vec2 uv){
      float u = uv.x, v = uv.y - 0.5;
      float ph = uB.z + uTime * uB.w;
      float x = mix(uA.x, uA.y, u) * uStretch;
      float y = uA.z + uB.x * sin(u * uB.y * 3.14159 + ph) + uC.w * (u - 0.5);
      float z = uA.w + uC.z * cos(u * uB.y * 2.2 + ph * 0.8);
      float tw = u * uC.y + uTime * 0.12 + uB.z;
      vec3 p = vec3(x, y + v * uC.x * cos(tw), z + v * uC.x * sin(tw));
      vec2 d = p.xy - uMouse;
      float m = exp(-dot(d, d) * 0.6) * uMouseStr;
      p.z += m * 0.6;
      p.y += m * 0.18 * sign(d.y);
      return p;
    }
    float textFade(vec4 clip, vec4 r){
      vec2 n = clip.xy / clip.w;
      vec2 a = smoothstep(r.xy - 0.08, r.xy + 0.04, n) * (1.0 - smoothstep(r.zw - 0.04, r.zw + 0.08, n));
      return 1.0 - 0.7 * a.x * a.y;
    }`;
  const pointsVS = ribbonGLSL + /* glsl */`
    attribute vec2 aUV; attribute float aRnd;
    uniform float uSize; uniform vec4 uText;
    varying float vAlpha; varying float vKind;
    void main(){
      vec3 p = ribbon(aUV);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * mv;
      gl_Position = clip;
      gl_PointSize = uSize * (1.1 + aRnd * 1.4) * (12.0 / -mv.z);
      float ends = smoothstep(0.0, 0.12, aUV.x) * (1.0 - smoothstep(0.88, 1.0, aUV.x));
      float edge = 1.0 - abs(aUV.y - 0.5) * 1.2;
      vAlpha = ends * edge * uIntro * textFade(clip, uText) * clamp(1.2 - (-mv.z - 10.0) / 14.0, 0.25, 1.0);
      vKind = aRnd;
    }`;
  const pointsFS = /* glsl */`
    uniform vec3 uOrange, uSilver, uWhite;
    varying float vAlpha; varying float vKind;
    void main(){
      float r = length(gl_PointCoord - 0.5);
      if (r > 0.5) discard;
      vec3 col = vKind < 0.3 ? uOrange : (vKind < 0.68 ? uSilver : uWhite);
      gl_FragColor = vec4(col, smoothstep(0.5, 0.12, r) * vAlpha * 0.85);
      #include <colorspace_fragment>
    }`;
  const linesVS = ribbonGLSL + /* glsl */`
    attribute vec2 aUV; uniform vec4 uText;
    varying float vAlpha; varying float vRow;
    void main(){
      vec3 p = ribbon(aUV);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * mv;
      gl_Position = clip;
      float ends = smoothstep(0.0, 0.15, aUV.x) * (1.0 - smoothstep(0.85, 1.0, aUV.x));
      vAlpha = ends * uIntro * textFade(clip, uText) * clamp(1.2 - (-mv.z - 10.0) / 14.0, 0.25, 1.0);
      vRow = aUV.y;
    }`;
  const linesFS = /* glsl */`
    uniform vec3 uOrange, uSilver;
    varying float vAlpha; varying float vRow;
    void main(){
      vec3 col = mix(uSilver, uOrange, smoothstep(0.35, 0.65, vRow));
      gl_FragColor = vec4(col, vAlpha * 0.22);
      #include <colorspace_fragment>
    }`;
  const beamVS = ribbonGLSL + /* glsl */`
    attribute vec2 aUV; attribute float aRnd;
    uniform float uSize; uniform float uBeamSpeed; uniform vec4 uText;
    varying float vAlpha;
    void main(){
      vec3 p = ribbon(aUV);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * mv;
      gl_Position = clip;
      float head = fract(uTime * uBeamSpeed + aRnd);
      float d = aUV.x - head;
      float tail = d < 0.0 ? exp(d * 26.0) : exp(-d * 260.0);
      float ends = smoothstep(0.05, 0.2, aUV.x) * (1.0 - smoothstep(0.8, 0.95, aUV.x));
      vAlpha = tail * ends * uIntro * textFade(clip, uText);
      gl_PointSize = uSize * (1.0 + 2.2 * tail) * (12.0 / -mv.z);
    }`;
  const beamFS = /* glsl */`
    uniform vec3 uBeamColor;
    varying float vAlpha;
    void main(){
      float r = length(gl_PointCoord - 0.5);
      if (r > 0.5 || vAlpha < 0.01) discard;
      gl_FragColor = vec4(uBeamColor, smoothstep(0.5, 0.0, r) * vAlpha);
      #include <colorspace_fragment>
    }`;

  const waveGroup = new THREE.Group();
  RIBBONS.forEach(([A, B, C], ri) => {
    const uniforms = Object.assign({}, waveUniforms, {
      uA: { value: new THREE.Vector4(...A) }, uB: { value: new THREE.Vector4(...B) }, uC: { value: new THREE.Vector4(...C) }
    });
    const uv = new Float32Array(U * V * 2), rnd = new Float32Array(U * V);
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const k = j * U + i;
      uv[k * 2] = i / (U - 1); uv[k * 2 + 1] = j / (V - 1); rnd[k] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(U * V * 3), 3));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: pointsVS, fragmentShader: pointsFS, transparent: true, depthWrite: false }));

    const idx = [];
    for (let j = 0; j < V; j += (low ? 2 : 1)) for (let i = 0; i < U - 1; i++) idx.push(j * U + i, j * U + i + 1);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', g.getAttribute('position'));
    lg.setAttribute('aUV', g.getAttribute('aUV'));
    lg.setIndex(idx);
    const lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ uniforms, vertexShader: linesVS, fragmentShader: linesFS, transparent: true, depthWrite: false }));

    // feixes de luz percorrendo as curvas (3 trilhas por onda)
    const BU = low ? 300 : 520, rows = [0.2, 0.5, 0.8];
    const buv = new Float32Array(BU * rows.length * 2), brnd = new Float32Array(BU * rows.length);
    rows.forEach((row, r) => {
      const off = Math.random();
      for (let i = 0; i < BU; i++) {
        const k = r * BU + i;
        buv[k * 2] = i / (BU - 1); buv[k * 2 + 1] = row; brnd[k] = off;
      }
    });
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BU * rows.length * 3), 3));
    bg.setAttribute('aUV', new THREE.BufferAttribute(buv, 2));
    bg.setAttribute('aRnd', new THREE.BufferAttribute(brnd, 1));
    const beams = new THREE.Points(bg, new THREE.ShaderMaterial({
      uniforms: Object.assign({}, uniforms, {
        uBeamSpeed: { value: 0.05 + ri * 0.012 },
        uBeamColor: { value: new THREE.Color(ri % 2 ? '#ffffff' : '#ffb15c') }
      }),
      vertexShader: beamVS, fragmentShader: beamFS, transparent: true, depthWrite: false
    }));
    [pts, lines, beams].forEach((o) => { o.frustumCulled = false; });
    waveGroup.add(lines, pts, beams);
    BLOOM.push(beams);
  });
  scene.add(waveGroup);

  /* =====================================================================
     PÓS-PROCESSAMENTO: bloom seletivo (só LED e feixes)
     ===================================================================== */
  const useBloom = !low;
  let bloomComposer, finalComposer;
  if (useBloom) {
    bloomComposer = new EffectComposer(renderer);
    bloomComposer.renderToScreen = false;
    bloomComposer.addPass(new RenderPass(scene, camera));
    bloomComposer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.9, 0.45, 0.0));
    const mixPass = new ShaderPass(new THREE.ShaderMaterial({
      uniforms: { baseTexture: { value: null }, bloomTexture: { value: bloomComposer.renderTarget2.texture } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main(){ vec4 base = texture2D(baseTexture, vUv); vec3 b = texture2D(bloomTexture, vUv).rgb; float a = clamp(max(b.r, max(b.g, b.b)), 0.0, 1.0); vec3 hue = b / max(a, 1e-4); gl_FragColor = vec4(mix(base.rgb, hue, a * 0.8) + b * 0.12, base.a); }'
    }), 'baseTexture');
    mixPass.needsSwap = true;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    finalComposer = new EffectComposer(renderer, rt);
    finalComposer.addPass(new RenderPass(scene, camera));
    finalComposer.addPass(mixPass);
    finalComposer.addPass(new OutputPass());
  }
  const bloomSet = new Set(BLOOM);
  const occluders = [orangeMesh, swooshMesh, base, lip, foot];
  const maskMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const black = new THREE.Color(0x000000);
  const hidden = [];
  function render() {
    if (!useBloom) { renderer.render(scene, camera); return; }
    // 1) só o que brilha, sobre fundo preto (símbolo e plataforma viram máscara preta)
    scene.background = black;
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine) || bloomSet.has(o) || !o.visible) return;
      if (occluders.includes(o)) { o.userData.m = o.material; o.material = maskMat; }
      else { o.visible = false; hidden.push(o); }
    });
    bloomComposer.render();
    hidden.forEach((o) => { o.visible = true; });
    hidden.length = 0;
    occluders.forEach((o) => { o.material = o.userData.m; });
    scene.background = bgTex;
    // 2) cena completa + bloom
    finalComposer.render();
  }

  /* =====================================================================
     LAYOUT: símbolo + plataforma sobre a coluna esquerda
     ===================================================================== */
  let W = 1, H = 1, S = 1;
  const stageC = new THREE.Vector3();
  const toNdc = (px, py) => [(px / W) * 2 - 1, -((py / H) * 2 - 1)];
  function layout() {
    const r = hero.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    if (useBloom) {
      const pr = renderer.getPixelRatio();
      bloomComposer.setPixelRatio(pr); finalComposer.setPixelRatio(pr);
      bloomComposer.setSize(W, H); finalComposer.setSize(W, H);
    }
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const wpp = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z) / H;
    const a = stage.getBoundingClientRect();
    const cx = a.left - r.left + a.width / 2, cy = a.top - r.top + a.height / 2;
    S = a.height * wpp;
    stageC.set((cx - W / 2) * wpp, -(cy - H / 2) * wpp, 0);
    symbolRoot.position.set(stageC.x, stageC.y + S * 0.14, 0);
    symbolRoot.scale.setScalar(S * 0.46);
    platform.scale.setScalar(S * 0.31);
    platform.rotation.x = 0.36;
    ledLight.position.set(stageC.x, stageC.y - S * 0.14, S * 0.3);
    spot = { x: cx / W, y: cy / H };
    paintBg();
    if (textCol) {
      const t = textCol.getBoundingClientRect();
      const [x0, y1] = toNdc(t.left - r.left, t.top - r.top);
      const [x1, y0] = toNdc(t.right - r.left, t.bottom - r.top);
      waveUniforms.uText.value.set(x0, y0, x1, y1);
    }
    waveUniforms.uSize.value = 1.7 * renderer.getPixelRatio();
    waveUniforms.uStretch.value = Math.max(0.55, Math.min(1.25, W / H / 1.9));
  }

  /* =====================================================================
     INTERAÇÃO: parallax leve + ondas reagem ao cursor
     ===================================================================== */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0 };
  if (!reduceMotion) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouse.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
      mouse.ta = 1;
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { mouse.tx = 0; mouse.ty = 0; mouse.ta = 0; });
  }
  const ray = new THREE.Raycaster();
  const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  /* =====================================================================
     LOOP
     ===================================================================== */
  let lastNow = performance.now(), t = 0;
  let running = false, visible = true, raf = 0;
  const INTRO = reduceMotion ? 0 : 1.6;
  const easeOut = (x) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);
  let perfN = 0, perfT = 0, perfDone = false;

  function setLogoOpacity(o) {
    const solid = o >= 1;
    logoMats.forEach((m) => {
      m.opacity = o;
      if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
    });
  }

  function frame() {
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    t += dt;

    // entrada suave
    const kSym = INTRO ? easeOut((t - 0.25) / INTRO) : 1;
    const kPlat = INTRO ? easeOut(t / (INTRO * 0.8)) : 1;
    setLogoOpacity(kSym);
    waveUniforms.uIntro.value = INTRO ? easeOut(t / (INTRO * 1.3)) : 1;

    // símbolo: 360° a cada 12 s, constante; flutuação vertical leve
    const angle = reduceMotion ? -0.55 : (t / TURN_SECONDS) * Math.PI * 2;
    symbolSpin.rotation.y = angle;
    const bob = reduceMotion ? 0 : Math.sin(t * 1.15) * 0.045;
    symbolSpin.position.y = bob - (1 - kSym) * 0.25;
    symbolSpin.scale.setScalar(0.92 + 0.08 * kSym);

    // plataforma fixa: pulsação discreta do LED
    const pulse = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.1);
    ledMat.color.copy(cOrange).multiplyScalar((0.75 + 0.25 * pulse) * kPlat);
    halo.material.opacity = (0.22 + 0.16 * pulse) * kPlat * (theme.dark ? 1.4 : 1);
    ledLight.intensity = (0.35 + 0.25 * pulse) * kPlat;
    volBeam.material.opacity = (theme.dark ? 0.22 : 0.3) * (0.8 + 0.2 * pulse) * kSym;
    const width = 0.45 + 0.55 * Math.abs(Math.cos(angle));
    shadow.scale.set(width * (1 - bob * 1.5), 1 - bob * 1.5, 1);
    shadow.material.opacity = (0.85 - bob * 2.5) * kSym;
    groundShadow.material.opacity = kPlat;
    platform.position.set(stageC.x, stageC.y - S * 0.29 - (1 - kPlat) * S * 0.08, 0);

    // parallax: câmera acompanha o mouse de leve; o fundo desloca mais
    const k = 1 - Math.pow(0.002, dt);
    mouse.x += (mouse.tx - mouse.x) * k * 0.4;
    mouse.y += (mouse.ty - mouse.y) * k * 0.4;
    mouse.a += (mouse.ta - mouse.a) * k * 0.3;
    camera.position.x = mouse.x * 0.35;
    camera.position.y = mouse.y * 0.22;
    camera.lookAt(0, 0, 0);
    waveGroup.position.x = -mouse.x * 0.35;
    waveGroup.position.y = -mouse.y * 0.2;

    ndc.set(mouse.x, mouse.y);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(zPlane, hit)) waveUniforms.uMouse.value.set(hit.x - waveGroup.position.x, hit.y - waveGroup.position.y);
    waveUniforms.uMouseStr.value = mouse.a;
    waveUniforms.uTime.value = reduceMotion ? 4 : t;

    render();

    // qualidade adaptativa: se ficar lento, reduz a resolução
    if (!perfDone && t > 2.5) {
      perfN++; perfT += dt;
      if (perfN >= 90) {
        perfDone = true;
        if (perfT / perfN > 1 / 40 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); layout(); }
      }
    }
  }

  function loop() { if (!running) return; frame(); raf = requestAnimationFrame(loop); }
  function start() {
    if (running || reduceMotion || !visible || document.hidden) return;
    running = true;
    lastNow = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }
  const still = () => { if (!running) frame(); };

  if (theme.dark) {
    waveUniforms.uSilver.value.copy(cSilverD);
    waveUniforms.uWhite.value.copy(cWhiteD);
  }
  layout();
  new ResizeObserver(() => { layout(); still(); }).observe(hero);
  window.addEventListener('load', () => { layout(); still(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); still(); });
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; visible ? start() : stop(); }).observe(hero);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  new MutationObserver(() => {
    const d = isDark();
    if (d === theme.dark) return;
    theme.dark = d;
    waveUniforms.uSilver.value.copy(d ? cSilverD : cSilverL);
    waveUniforms.uWhite.value.copy(d ? cWhiteD : cWhiteL);
    platMat.color.set(d ? '#d9dbde' : '#f4f5f7');
    requestAnimationFrame(() => { paintBg(); still(); });
  }).observe(ROOT, { attributes: true, attributeFilter: ['class'] });

  ROOT.classList.add('hero-3d-ready');
  ROOT.classList.remove('hero-3d-pending');
  if (reduceMotion) frame(); else start();
}

function boot() {
  try { init(); } catch (e) { console.error('[hero3d]', e); fallback(); }
}
if ('requestIdleCallback' in window) requestIdleCallback(boot, { timeout: 600 });
else setTimeout(boot, 1);
