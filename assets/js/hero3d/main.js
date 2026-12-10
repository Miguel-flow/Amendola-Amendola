/* =========================================================================
   Hero 3D da home — Three.js (WebGL)
   Esquerda: símbolo Amendola extrudado (frente, verso, laterais, chanfro)
   girando 360° no eixo Y a cada 15 s e levitando sobre uma plataforma fixa
   (topo branco acetinado, laterais prata, LED laranja embutido, anéis na base).
   Fundo: ondas 3D de pontos calculadas na GPU (GLSL), com linhas luminosas.
   Bloom seletivo só no LED, nos anéis e nas linhas luminosas.
   Fonte editável. O site usa assets/js/hero3d.min.js (veja LEIA-ME.md).
   ========================================================================= */
import * as THREE from 'three';
import { gsap } from 'gsap';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ORANGE_PARTS, SWOOSH } from './logo-shape.js';

const ROOT = document.documentElement;
const BRAND_ORANGE = '#f79633';
const TURN_SECONDS = 15;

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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.autoClear = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); fallback(); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const CAM_Z = 12;
  camera.position.set(0, 0, CAM_Z);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  /* ---------- iluminação de estúdio + environment map ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = keep(pmrem.fromScene(room, 0.04).texture);
  scene.environment = envTex;
  scene.environmentIntensity = 0.3;
  room.dispose();
  pmrem.dispose();

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);   // softbox principal
  keyLight.position.set(-3, 6, 8);
  const fillLight = new THREE.DirectionalLight(0xf3f6ff, 0.7);  // preenchimento frio
  fillLight.position.set(7, 1, 5);
  const rimLight = new THREE.DirectionalLight(0xfff0dc, 1.3);   // contraluz para recortar as bordas
  rimLight.position.set(3, 4, -7);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xe9e2da, 0.5);
  const ledLight = new THREE.PointLight(0xff8f2e, 0, 0, 1.8);   // luz laranja indireta vinda da plataforma
  scene.add(keyLight, fillLight, rimLight, hemi, ledLight);

  /* ---------- gradiente ambiental branco / cinza-claro ---------- */
  const isDark = () => ROOT.classList.contains('dark-mode');
  const theme = { dark: isDark() };
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 1024; bgCanvas.height = 512;
  const bgTex = keep(new THREE.CanvasTexture(bgCanvas));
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
    const c0 = theme.dark ? '58,48,40' : '255,255,255';
    const grd = g.createRadialGradient(spot.x * 1024, spot.y * 512, 10, spot.x * 1024, spot.y * 512, 640);
    grd.addColorStop(0, `rgba(${c0},1)`);
    grd.addColorStop(0.5, `rgba(${c0},0.55)`);
    grd.addColorStop(1, `rgba(${c0},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 1024, 512);
    // leve escurecimento cinza na base (piso)
    const fl = g.createLinearGradient(0, 330, 0, 512);
    const c1 = theme.dark ? '0,0,0' : '214,218,224';
    fl.addColorStop(0, `rgba(${c1},0)`);
    fl.addColorStop(1, `rgba(${c1},${theme.dark ? 0.35 : 0.28})`);
    g.fillStyle = fl;
    g.fillRect(0, 330, 1024, 182);
    // manchas de luz laranja: halo atrás do símbolo e brilhos nos cantos
    const blush = (x, y, r, a) => {
      const b = g.createRadialGradient(x, y, 0, x, y, r);
      b.addColorStop(0, `rgba(247,150,51,${a})`);
      b.addColorStop(0.45, `rgba(247,150,51,${a * 0.35})`);
      b.addColorStop(1, 'rgba(247,150,51,0)');
      g.fillStyle = b;
      g.fillRect(0, 0, 1024, 512);
    };
    const k = theme.dark ? 1.4 : 1;
    blush(spot.x * 1024, spot.y * 512 + 10, 300, 0.16 * k);
    blush(1024, 0, 420, 0.13 * k);
    blush(0, 512, 380, 0.12 * k);
    blush(1024, 512, 300, 0.08 * k);
    bgTex.needsUpdate = true;
  }
  paintBg();
  scene.background = bgTex;

  function radialTexture(stops, size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => grd.addColorStop(o, col));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* =====================================================================
     SÍMBOLO 3D — contornos vetorizados da logo -> Shape -> ExtrudeGeometry
     ===================================================================== */
  const toShape = (pts) => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    return s;
  };
  const O_DEPTH = 0.17, S_DEPTH = 0.085;   // profundidade proporcional à altura (1)
  function extrude(shapes, depth, bevel, segs) {
    const g = new THREE.ExtrudeGeometry(shapes, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7,
      bevelSegments: segs, curveSegments: 4
    });
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    return keep(g);
  }
  const orangeGeo = extrude(ORANGE_PARTS.map(toShape), O_DEPTH, 0.02, low ? 2 : 5);
  const swooshGeo = extrude(toShape(SWOOSH), S_DEPTH, 0.016, low ? 2 : 5);

  // laranja metálico acetinado (frente/verso) e laterais um pouco mais escuras
  const matFace = keep(new THREE.MeshPhysicalMaterial({
    color: '#ff7f0f', emissive: '#ff700a', emissiveIntensity: 0.1,
    metalness: 0.5, roughness: 0.38, envMapIntensity: 1.3,
    clearcoat: 0.35, clearcoatRoughness: 0.28, sheen: 0.3, sheenColor: new THREE.Color('#ffd2a0'),
    transparent: true, opacity: 0
  }));
  const matSide = keep(new THREE.MeshPhysicalMaterial({
    color: '#e8700e', emissive: '#b84e04', emissiveIntensity: 0.08,
    metalness: 0.7, roughness: 0.3, envMapIntensity: 2.0, clearcoat: 0.4,
    transparent: true, opacity: 0
  }));
  // prata metálica polida
  const matSilver = keep(new THREE.MeshPhysicalMaterial({
    color: '#f4f6f8', metalness: 0.85, roughness: 0.14, envMapIntensity: 5.5,
    clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0
  }));
  const logoMats = [matFace, matSide, matSilver];

  const symbolRoot = new THREE.Group();
  const symbolSpin = new THREE.Group();
  symbolRoot.add(symbolSpin);
  const orangeMesh = new THREE.Mesh(orangeGeo, [matFace, matSide]);
  const swooshMesh = new THREE.Mesh(swooshGeo, matSilver);
  swooshMesh.position.z = O_DEPTH / 2 + 0.04;
  const spinPivot = new THREE.Group();   // centraliza a profundidade: gira sobre o próprio eixo
  spinPivot.position.z = -0.035;
  spinPivot.add(orangeMesh, swooshMesh);
  symbolSpin.add(spinPivot);
  scene.add(symbolRoot);

  /* =====================================================================
     PLATAFORMA (fixa): Cylinder + Ring + Torus, materiais físicos
     ===================================================================== */
  const BLOOM = [];
  const platform = new THREE.Group();
  const seg = low ? 80 : 160;
  const silverMat = keep(new THREE.MeshPhysicalMaterial({
    color: '#e6e9ec', metalness: 1, roughness: 0.26, envMapIntensity: 3.4, clearcoat: 0.6, clearcoatRoughness: 0.1
  }));
  const whiteSatin = keep(new THREE.MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3,
    sheen: 0.4, sheenColor: new THREE.Color('#ffffff')
  }));
  // corpo em duas partes com um sulco para o LED embutido
  const upper = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 1.0, 0.1, seg)), silverMat);
  upper.position.y = -0.05;
  const lower = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 1.05, 0.12, seg)), silverMat);
  lower.position.y = -0.2;
  const groove = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.975, 0.975, 0.04, seg)), keep(new THREE.MeshStandardMaterial({ color: '#7d6a5a', metalness: 0.6, roughness: 0.5 })));
  groove.position.y = -0.12;
  const topRim = new THREE.Mesh(keep(new THREE.TorusGeometry(0.985, 0.018, 12, seg)), silverMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.0;
  platform.add(upper, lower, groove, topRim);

  // topo branco acetinado, com reflexo moderado (espelho real só em aparelhos fortes)
  let reflector = null;
  if (!low) {
    reflector = new Reflector(keep(new THREE.CircleGeometry(0.97, seg)), {
      textureWidth: 512, textureHeight: 512, color: 0x7f7f7f, clipBias: 0.003
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0.001;
    platform.add(reflector);
    disposables.push(reflector.getRenderTarget(), reflector.material);
  }
  const topMat = whiteSatin.clone();
  keep(topMat);
  if (reflector) { topMat.transparent = true; topMat.opacity = 0.93; topMat.depthWrite = false; }
  const top = new THREE.Mesh(keep(new THREE.CircleGeometry(0.97, seg)), topMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.003;
  platform.add(top);

  // LED laranja embutido na lateral
  const ledMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND_ORANGE), toneMapped: false }));
  const led = new THREE.Mesh(keep(new THREE.TorusGeometry(0.985, 0.014, 10, seg)), ledMat);
  led.rotation.x = Math.PI / 2;
  led.position.y = -0.12;
  platform.add(led);
  BLOOM.push(led);

  // brilho indireto no topo, logo abaixo do símbolo
  const underGlow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1.5, 1.5)),
    keep(new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(255,150,60,0.55)'], [0.45, 'rgba(255,150,60,0.18)'], [1, 'rgba(255,150,60,0)']]),
      transparent: true, depthWrite: false, toneMapped: false, opacity: 0
    }))
  );
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.y = 0.006;
  platform.add(underGlow);

  // sombra de contato do símbolo sobre o topo
  const shadow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1.25, 0.42)),
    keep(new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(70,62,58,0.4)'], [0.5, 'rgba(70,62,58,0.12)'], [1, 'rgba(70,62,58,0)']]),
      transparent: true, depthWrite: false, opacity: 0
    }))
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.007;
  platform.add(shadow);

  // anéis luminosos discretos no piso, ao redor da base (RingGeometry)
  const rings = [1.28, 1.52].map((r, i) => {
    const m = new THREE.Mesh(
      keep(new THREE.RingGeometry(r, r + (i ? 0.008 : 0.012), seg)),
      keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND_ORANGE), transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide }))
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = -0.26;
    platform.add(m);
    BLOOM.push(m);
    return m;
  });
  // brilho laranja suave no piso + sombra de contato da plataforma
  const floorGlow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(4, 4)),
    keep(new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(255,150,60,0)'], [0.42, 'rgba(255,150,60,0)'], [0.5, 'rgba(255,150,60,0.3)'], [0.75, 'rgba(255,150,60,0.05)'], [1, 'rgba(255,150,60,0)']]),
      transparent: true, depthWrite: false, toneMapped: false, opacity: 0
    }))
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -0.262;
  const floorShadow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(2.7, 2.7)),
    keep(new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(40,35,30,0.45)'], [0.55, 'rgba(40,35,30,0.12)'], [1, 'rgba(40,35,30,0)']]),
      transparent: true, depthWrite: false, opacity: 0
    }))
  );
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = -0.264;
  platform.add(floorShadow, floorGlow);
  scene.add(platform);

  /* =====================================================================
     ONDAS 3D (pontos na GPU) + LINHAS LUMINOSAS
     ===================================================================== */
  const cOrange = new THREE.Color(BRAND_ORANGE);
  const cSilverL = new THREE.Color('#a4a9af'), cSilverD = new THREE.Color('#c9ccd1');
  const cWhiteL = new THREE.Color('#d3d7dc'), cWhiteD = new THREE.Color('#f2f2f2');
  const waveUniforms = {
    uTime: { value: 0 }, uMouse: { value: new THREE.Vector2(99, 99) }, uMouseStr: { value: 0 },
    uIntro: { value: 0 }, uSize: { value: 1 },
    uOrange: { value: cOrange }, uSilver: { value: cSilverL.clone() }, uWhite: { value: cWhiteL.clone() },
    uText: { value: new THREE.Vector4(2, 2, 2, 2) },
    uStretch: { value: 1 }
  };
  // Ondas que contornam a composição: base (frente e fundo), canto superior esquerdo e borda direita
  const RIBBONS = [
    // [x0, x1, y0, z0], [amp, freq, fase, vel], [largura, torção, ampZ, inclinação]
    [[-9.5, 9.5, -2.75, 1.0], [0.32, 2.4, 0.0, 0.32], [0.9, 2.2, 0.4, 0.5]],
    [[-9.5, 9.5, -2.2, -2.5], [0.45, 1.9, 1.7, 0.26], [1.3, 2.8, 0.6, -0.4]],
    [[-9.5, 2.0, 2.9, -3.0], [0.4, 1.6, 3.1, 0.22], [0.9, 2.0, 0.5, -0.8]],
    [[3.0, 9.5, -0.6, -5.0], [0.9, 1.3, 4.4, 0.2], [1.2, 1.7, 0.7, 2.6]]
  ].slice(0, low ? 3 : 4);
  const U = low ? 140 : 240, V = low ? 7 : 12;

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
      float tw = u * uC.y + uTime * 0.1 + uB.z;
      // ondulação de tecido: segunda frequência ao longo da largura
      float cloth = sin(u * 18.0 + v * 4.0 + uTime * 0.9) * 0.035;
      vec3 p = vec3(x, y + v * uC.x * cos(tw) + cloth, z + v * uC.x * sin(tw));
      vec2 d = p.xy - uMouse;
      float m = exp(-dot(d, d) * 0.7) * uMouseStr;
      p.z += m * 0.45;
      p.y += m * 0.12 * sign(d.y);
      return p;
    }
    float textFade(vec4 clip, vec4 r){
      vec2 n = clip.xy / clip.w;
      vec2 a = smoothstep(r.xy - 0.1, r.xy + 0.03, n) * (1.0 - smoothstep(r.zw - 0.03, r.zw + 0.1, n));
      return 1.0 - 0.95 * a.x * a.y;
    }
    float ends(float u){ return smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.84, 1.0, u)); }`;
  const pointsVS = ribbonGLSL + /* glsl */`
    attribute vec2 aUV; attribute float aRnd;
    uniform float uSize; uniform vec4 uText;
    varying float vAlpha; varying float vKind;
    void main(){
      vec3 p = ribbon(aUV);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * mv;
      gl_Position = clip;
      gl_PointSize = uSize * (0.9 + aRnd * 1.2) * (12.0 / -mv.z);
      float edge = 1.0 - pow(abs(aUV.y - 0.5) * 2.0, 2.0) * 0.8;
      vAlpha = ends(aUV.x) * edge * uIntro * textFade(clip, uText) * clamp(1.25 - (-mv.z - 10.0) / 12.0, 0.3, 1.0);
      vKind = aRnd;
    }`;
  const pointsFS = /* glsl */`
    uniform vec3 uOrange, uSilver, uWhite;
    varying float vAlpha; varying float vKind;
    void main(){
      float r = length(gl_PointCoord - 0.5);
      if (r > 0.5) discard;
      vec3 col = vKind < 0.36 ? uOrange : (vKind < 0.7 ? uSilver : uWhite);
      gl_FragColor = vec4(col, smoothstep(0.5, 0.15, r) * vAlpha);
      #include <colorspace_fragment>
    }`;
  const glowVS = ribbonGLSL + /* glsl */`
    attribute vec2 aUV; attribute float aRnd;
    uniform float uSize; uniform float uSpeed; uniform vec4 uText;
    varying float vAlpha;
    void main(){
      vec3 p = ribbon(aUV);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * mv;
      gl_Position = clip;
      // linha contínua tênue + pulso de luz percorrendo a curva
      float head = fract(uTime * uSpeed + aRnd);
      float d = aUV.x - head;
      float pulse = d < 0.0 ? exp(d * 18.0) : exp(-d * 220.0);
      vAlpha = (0.22 + 0.78 * pulse) * ends(aUV.x) * uIntro * textFade(clip, uText);
      gl_PointSize = uSize * (0.9 + 1.4 * pulse) * (12.0 / -mv.z);
    }`;
  const glowFS = /* glsl */`
    uniform vec3 uGlow;
    varying float vAlpha;
    void main(){
      float r = length(gl_PointCoord - 0.5);
      if (r > 0.5 || vAlpha < 0.01) discard;
      gl_FragColor = vec4(uGlow, smoothstep(0.5, 0.0, r) * vAlpha);
      #include <colorspace_fragment>
    }`;

  const waveGroup = new THREE.Group();
  RIBBONS.forEach(([A, B, C], ri) => {
    const uniforms = Object.assign({}, waveUniforms, {
      uA: { value: new THREE.Vector4(...A) }, uB: { value: new THREE.Vector4(...B) }, uC: { value: new THREE.Vector4(...C) }
    });
    const n = U * V;
    const uv = new Float32Array(n * 2), rnd = new Float32Array(n);
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const k = j * U + i;
      uv[k * 2] = i / (U - 1); uv[k * 2 + 1] = j / (V - 1); rnd[k] = Math.random();
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
    const pts = new THREE.Points(g, keep(new THREE.ShaderMaterial({ uniforms, vertexShader: pointsVS, fragmentShader: pointsFS, transparent: true, depthWrite: false })));

    // linhas luminosas laranja acompanhando 2 curvas de cada onda
    const GU = low ? 420 : 900, rows = low ? (ri % 2 ? [0.5] : [0.3, 0.7]) : (ri % 2 ? [0.2, 0.5, 0.8] : [0.15, 0.3, 0.7, 0.85]);
    const guv = new Float32Array(GU * rows.length * 2), grnd = new Float32Array(GU * rows.length);
    rows.forEach((row, r) => {
      const off = Math.random();
      for (let i = 0; i < GU; i++) {
        const k = r * GU + i;
        guv[k * 2] = i / (GU - 1); guv[k * 2 + 1] = row; grnd[k] = off;
      }
    });
    const gg = keep(new THREE.BufferGeometry());
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GU * rows.length * 3), 3));
    gg.setAttribute('aUV', new THREE.BufferAttribute(guv, 2));
    gg.setAttribute('aRnd', new THREE.BufferAttribute(grnd, 1));
    const glow = new THREE.Points(gg, keep(new THREE.ShaderMaterial({
      uniforms: Object.assign({}, uniforms, { uSpeed: { value: 0.045 + ri * 0.01 }, uGlow: { value: new THREE.Color('#ff9b3d') } }),
      vertexShader: glowVS, fragmentShader: glowFS, transparent: true, depthWrite: false
    })));
    pts.frustumCulled = glow.frustumCulled = false;
    waveGroup.add(pts, glow);
    BLOOM.push(glow);
  });
  scene.add(waveGroup);

  /* =====================================================================
     EFEITOS LARANJA EXTRAS: halo atrás do símbolo, ondas de luz saindo
     da plataforma, partículas flutuantes e feixes de luz cruzando o fundo
     ===================================================================== */
  // halo laranja respirando atrás do símbolo
  const halo = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1, 1)),
    keep(new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(255,160,70,0.6)'], [0.3, 'rgba(255,150,60,0.28)'], [0.62, 'rgba(255,140,50,0.07)'], [1, 'rgba(255,140,50,0)']]),
      transparent: true, depthWrite: false, toneMapped: false, opacity: 0
    }))
  );
  halo.renderOrder = -1;
  scene.add(halo);

  // ondas de luz que se expandem a partir da base da plataforma
  const SHOCK = 3;
  const shocks = Array.from({ length: SHOCK }, () => {
    const m = new THREE.Mesh(
      keep(new THREE.RingGeometry(1, 1.012, seg)),
      keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND_ORANGE), transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }))
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = -0.258;
    platform.add(m);
    BLOOM.push(m);
    return m;
  });

  // partículas laranja flutuando para cima (bokeh), calculadas na GPU
  const fxUniforms = {
    uTime: waveUniforms.uTime, uIntro: waveUniforms.uIntro, uText: waveUniforms.uText,
    uSize: waveUniforms.uSize, uHalf: { value: new THREE.Vector2(6, 3.3) },
    uOrange: { value: new THREE.Color('#ff9a3c') }, uWarm: { value: new THREE.Color('#ffc27a') }
  };
  const PN = low ? 110 : 260;
  const pSeed = new Float32Array(PN * 4);
  for (let i = 0; i < PN * 4; i++) pSeed[i] = Math.random();
  const pGeo = keep(new THREE.BufferGeometry());
  pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 4));
  const sparks = new THREE.Points(pGeo, keep(new THREE.ShaderMaterial({
    uniforms: fxUniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 aSeed;
      uniform float uTime, uIntro, uSize; uniform vec2 uHalf; uniform vec4 uText;
      varying float vAlpha; varying float vWarm;
      void main(){
        float z = mix(-4.0, 1.5, aSeed.z);
        float sc = (12.0 - z) / 12.0;
        float spd = 0.08 + aSeed.w * 0.16;
        float y = mod(aSeed.y * 2.0 * uHalf.y * sc * 1.2 + uTime * spd, 2.0 * uHalf.y * sc * 1.2) - uHalf.y * sc * 1.2;
        float x = (aSeed.x * 2.0 - 1.0) * uHalf.x * sc * 1.05 + sin(uTime * (0.3 + aSeed.w * 0.4) + aSeed.y * 6.28) * 0.18;
        vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
        vec4 clip = projectionMatrix * mv;
        gl_Position = clip;
        float tw = 0.55 + 0.45 * sin(uTime * (1.2 + aSeed.x * 2.0) + aSeed.z * 20.0);
        gl_PointSize = uSize * (2.0 + aSeed.w * 4.5) * (12.0 / -mv.z);
        vec2 n = clip.xy / clip.w;
        vec2 a = smoothstep(uText.xy - 0.08, uText.xy + 0.04, n) * (1.0 - smoothstep(uText.zw - 0.04, uText.zw + 0.08, n));
        float edgeY = smoothstep(1.05, 0.75, abs(n.y));
        vAlpha = tw * uIntro * (1.0 - 0.9 * a.x * a.y) * edgeY * (0.5 + 0.5 * aSeed.w);
        vWarm = aSeed.x;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uOrange, uWarm;
      varying float vAlpha; varying float vWarm;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5 || vAlpha < 0.01) discard;
        float core = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(mix(uOrange, uWarm, vWarm * 0.5), core * core * vAlpha);
        #include <colorspace_fragment>
      }`
  })));
  sparks.frustumCulled = false;
  scene.add(sparks);
  BLOOM.push(sparks);

  // feixes de luz laranja (cometas) cruzando o fundo em diagonal, longe do texto
  const STREAK_N = low ? 3 : 6;
  const streakTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 16;
    const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 0, 256, 0);
    lg.addColorStop(0, 'rgba(247,150,51,0)');
    lg.addColorStop(0.75, 'rgba(247,150,51,0.55)');
    lg.addColorStop(0.97, 'rgba(255,214,160,1)');
    lg.addColorStop(1, 'rgba(255,214,160,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, 256, 16);
    const vg = g.createLinearGradient(0, 0, 0, 16);
    vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.5, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = vg;
    g.fillRect(0, 0, 256, 16);
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const streakGeo = keep(new THREE.PlaneGeometry(1, 1));
  const streaks = Array.from({ length: STREAK_N }, (_, i) => {
    const m = new THREE.Mesh(streakGeo, keep(new THREE.MeshBasicMaterial({
      map: streakTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0
    })));
    m.userData = { t: -i * 1.7 - Math.random() * 2, dur: 1, band: i % 3 };
    m.visible = false;
    scene.add(m);
    BLOOM.push(m);
    return m;
  });
  const V3 = new THREE.Vector3();
  function resetStreak(m) {
    const d = m.userData;
    d.dur = 2.2 + Math.random() * 1.6;
    d.t = -(1.5 + Math.random() * 4.5);
    // faixas: topo, base e coluna do símbolo (nunca sobre o texto)
    const yBand = d.band === 0 ? 0.62 + Math.random() * 0.3 : d.band === 1 ? -0.95 + Math.random() * 0.25 : -0.2 + Math.random() * 0.6;
    const xMax = d.band === 2 ? -0.15 : 1.0;
    d.ang = (Math.random() < 0.5 ? 1 : -1) * (0.12 + Math.random() * 0.22);
    d.len = 1.4 + Math.random() * 1.8;
    d.y = yBand; d.xMax = xMax;
    d.z = -1.5 - Math.random() * 2.5;
  }
  streaks.forEach((m) => { const t0 = m.userData.t; resetStreak(m); m.userData.t = t0; });

  /* =====================================================================
     BLOOM SELETIVO: renderiza só os elementos luminosos, desfoca e
     sobrepõe à cena (que é desenhada direto na tela com ACES + antialias)
     ===================================================================== */
  const useBloom = !low;
  let bloomComposer, overlay, overlayScene, overlayCam;
  if (useBloom) {
    bloomComposer = new EffectComposer(renderer);
    bloomComposer.renderToScreen = false;
    bloomComposer.addPass(new RenderPass(scene, camera));
    bloomComposer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.5, 0.0));
    overlayScene = new THREE.Scene();
    overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tBloom: { value: bloomComposer.renderTarget2.texture }, uK: { value: 0.75 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tBloom; uniform float uK; varying vec2 vUv;
        void main(){
          vec3 b = texture2D(tBloom, vUv).rgb;
          float a = clamp(max(b.r, max(b.g, b.b)), 0.0, 1.0);
          gl_FragColor = vec4(b / max(a, 1e-4), a * uK);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false
    }));
    overlayScene.add(overlay);
    disposables.push(overlay.geometry, overlay.material);
  }
  const bloomSet = new Set(BLOOM);
  const occluders = [orangeMesh, swooshMesh, upper, lower, top];
  const maskMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const black = new THREE.Color(0x000000);
  const hidden = [];
  function render() {
    if (useBloom) {
      scene.background = black;
      const tm = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      scene.traverse((o) => {
        if (!(o.isMesh || o.isPoints || o.isLine) || bloomSet.has(o) || !o.visible) return;
        if (occluders.includes(o)) { o.userData.m = o.material; o.material = maskMat; }
        else { o.visible = false; hidden.push(o); }
      });
      bloomComposer.render();
      hidden.forEach((o) => { o.visible = true; });
      hidden.length = 0;
      occluders.forEach((o) => { o.material = o.userData.m; });
      renderer.toneMapping = tm;
      scene.background = bgTex;
    }
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(scene, camera);
    if (useBloom) renderer.render(overlayScene, overlayCam);
  }

  /* =====================================================================
     LAYOUT: símbolo + plataforma na coluna esquerda
     ===================================================================== */
  let W = 1, H = 1, S = 1;
  const stageC = new THREE.Vector3();
  const toNdc = (px, py) => [(px / W) * 2 - 1, -((py / H) * 2 - 1)];
  function layout() {
    const r = hero.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    if (useBloom) { bloomComposer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1)); bloomComposer.setSize(W, H); }
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const wpp = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z) / H;
    const a = stage.getBoundingClientRect();
    const cx = a.left - r.left + a.width / 2, cy = a.top - r.top + a.height / 2;
    S = a.height * wpp;
    stageC.set((cx - W / 2) * wpp, -(cy - H / 2) * wpp, 0);
    symbolRoot.position.set(stageC.x, stageC.y + S * 0.12, 0);
    symbolRoot.scale.setScalar(S * 0.47);
    platform.scale.setScalar(S * 0.33);
    platform.rotation.x = 0.34;
    spot = { x: cx / W, y: cy / H };
    paintBg();
    if (textCol) {
      const t = textCol.getBoundingClientRect();
      const [x0, y1] = toNdc(t.left - r.left, t.top - r.top);
      const [x1, y0] = toNdc(t.right - r.left, t.bottom - r.top);
      waveUniforms.uText.value.set(x0, y0, x1, y1);
    }
    waveUniforms.uSize.value = 2.0 * renderer.getPixelRatio();
    waveUniforms.uStretch.value = Math.max(0.5, Math.min(1.25, W / H / 1.9));
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z;
    fxUniforms.uHalf.value.set(halfH * camera.aspect, halfH);
    halo.position.set(stageC.x, stageC.y + S * 0.08, -0.8);
    halo.scale.setScalar(S * 1.25);
  }

  /* =====================================================================
     INTERAÇÃO
     ===================================================================== */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0 };
  const onMove = (e) => {
    const r = hero.getBoundingClientRect();
    mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
    mouse.ta = 1;
  };
  const onLeave = () => { mouse.tx = 0; mouse.ty = 0; mouse.ta = 0; };
  if (!reduceMotion) {
    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave);
  }
  const ray = new THREE.Raycaster();
  const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  /* =====================================================================
     ENTRADA (~2 s, GSAP): fundo -> plataforma acende -> símbolo sobe ->
     giro começa -> (textos via CSS) -> ondas começam a se mover
     ===================================================================== */
  const intro = { bg: 0, plat: 0, sym: 0, spin: 0, waves: 0, flow: 0 };
  if (reduceMotion) {
    Object.keys(intro).forEach((k) => { intro[k] = 1; });
    intro.spin = 0; intro.flow = 0;
  } else {
    canvas.style.opacity = '0';
    gsap.timeline({ defaults: { ease: 'power2.out' } })
      .to(canvas, { opacity: 1, duration: 0.5 }, 0)
      .to(intro, { plat: 1, duration: 0.8, ease: 'power1.inOut' }, 0.15)
      .to(intro, { sym: 1, duration: 0.9, ease: 'power3.out' }, 0.55)
      .to(intro, { spin: 1, duration: 1.2, ease: 'power1.in' }, 0.9)
      .to(intro, { waves: 1, duration: 0.9 }, 0.4)
      .to(intro, { flow: 1, duration: 1.0, ease: 'power1.in' }, 1.2);
  }

  /* =====================================================================
     LOOP
     ===================================================================== */
  let lastNow = performance.now(), t = 0, angle = -0.5, waveT = 0;
  let running = false, visible = true, raf = 0;
  let perfN = 0, perfT = 0, perfDone = false;

  function setLogoOpacity(o) {
    const solid = o >= 0.999;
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

    // símbolo: surge com leve elevação; giro contínuo de 360° a cada 15 s
    setLogoOpacity(intro.sym);
    angle += dt * ((Math.PI * 2) / TURN_SECONDS) * intro.spin;
    const bob = reduceMotion ? 0 : Math.sin(t * 1.05) * 0.04;
    const tiltX = -mouse.y * 0.1 * mouse.a, tiltZ = -mouse.x * 0.05 * mouse.a;
    symbolSpin.rotation.set(tiltX, angle + mouse.x * 0.25 * mouse.a, tiltZ);
    symbolSpin.position.y = bob - (1 - intro.sym) * 0.22;

    // plataforma fixa: acende progressivamente e pulsa de leve
    const pulse = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.8);
    const p = intro.plat;
    ledMat.color.copy(cOrange).multiplyScalar((0.55 + 0.35 * pulse) * p);
    rings[0].material.opacity = (0.32 + 0.18 * pulse) * p;
    rings[1].material.opacity = (0.16 + 0.12 * (1 - pulse)) * p;
    floorGlow.material.opacity = (0.55 + 0.25 * pulse) * p * (theme.dark ? 1.2 : 1);
    underGlow.material.opacity = (0.3 + 0.18 * pulse) * p * intro.sym;
    ledLight.intensity = (0.5 + 0.35 * pulse) * p;
    floorShadow.material.opacity = 0.9 * Math.max(p, 0.2);
    const width = 0.42 + 0.58 * Math.abs(Math.cos(angle));
    shadow.scale.set(width * (1 - bob * 2), 1 - bob * 2, 1);
    shadow.material.opacity = (0.55 - bob * 2) * intro.sym;
    platform.position.set(stageC.x, stageC.y - S * 0.3, 0);
    ledLight.position.set(stageC.x, stageC.y - S * 0.2, S * 0.28);

    // parallax suave e ondas que reagem ao cursor
    const k = 1 - Math.pow(0.002, dt);
    mouse.x += (mouse.tx - mouse.x) * k * 0.35;
    mouse.y += (mouse.ty - mouse.y) * k * 0.35;
    mouse.a += (mouse.ta - mouse.a) * k * 0.3;
    camera.position.x = mouse.x * 0.3;
    camera.position.y = mouse.y * 0.18;
    camera.lookAt(0, 0, 0);
    waveGroup.position.set(-mouse.x * 0.3, -mouse.y * 0.16, 0);
    ndc.set(mouse.x, mouse.y);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(zPlane, hit)) waveUniforms.uMouse.value.set(hit.x - waveGroup.position.x, hit.y - waveGroup.position.y);
    waveUniforms.uMouseStr.value = mouse.a;
    waveT += dt * (reduceMotion ? 0 : intro.flow);
    waveUniforms.uTime.value = waveT + 3.0;
    waveUniforms.uIntro.value = intro.waves;

    // efeitos laranja extras
    const halfH = fxUniforms.uHalf.value.y, halfW = fxUniforms.uHalf.value.x;
    halo.material.opacity = (0.55 + 0.25 * pulse) * intro.sym * (theme.dark ? 1.25 : 1);
    halo.scale.setScalar(S * (1.2 + 0.06 * pulse));
    const SHOCK_T = 4.2;
    shocks.forEach((m, i) => {
      const ph = reduceMotion ? (i + 0.5) / SHOCK : ((t / SHOCK_T) + i / SHOCK) % 1;
      const r = 1.1 + ph * 2.0;
      m.scale.set(r, r, 1);
      m.material.opacity = Math.pow(1 - ph, 1.4) * Math.min(1, ph * 8) * 0.75 * p;
    });
    streaks.forEach((m) => {
      const d = m.userData;
      if (reduceMotion) { m.visible = false; return; }
      d.t += dt * intro.flow;
      if (d.t > d.dur) resetStreak(m);
      if (d.t < 0) { m.visible = false; return; }
      const q = d.t / d.dur;
      const sz = (12 - d.z) / 12;
      const x0 = -1.15 * halfW * sz, x1 = d.xMax * halfW * sz;
      const ease = q * q * (3 - 2 * q);
      const x = x0 + (x1 - x0) * ease;
      const y = d.y * halfH * sz + Math.tan(d.ang) * (x - x0);
      const len = d.len * Math.min(1, q * 4);
      V3.set(Math.cos(d.ang), Math.sin(d.ang), 0);
      m.position.set(x - V3.x * len / 2, y - V3.y * len / 2, d.z);
      m.rotation.set(0, 0, d.ang);
      m.scale.set(len, 0.06, 1);
      m.material.opacity = Math.sin(Math.PI * q) * 0.9 * intro.waves;
      m.visible = true;
    });

    render();

    if (!perfDone && t > 3) {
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
  const ro = new ResizeObserver(() => { layout(); still(); });
  ro.observe(hero);
  window.addEventListener('load', () => { layout(); still(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); still(); });
  const io = new IntersectionObserver((en) => { visible = en[0].isIntersecting; visible ? start() : stop(); });
  io.observe(hero);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVis);
  const mo = new MutationObserver(() => {
    const d = isDark();
    if (d === theme.dark) return;
    theme.dark = d;
    waveUniforms.uSilver.value.copy(d ? cSilverD : cSilverL);
    waveUniforms.uWhite.value.copy(d ? cWhiteD : cWhiteL);
    requestAnimationFrame(() => { paintBg(); still(); });
  });
  mo.observe(ROOT, { attributes: true, attributeFilter: ['class'] });

  // libera os recursos da GPU ao sair da página
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    stop();
    ro.disconnect(); io.disconnect(); mo.disconnect();
    disposables.forEach((d) => d && d.dispose && d.dispose());
    if (bloomComposer) bloomComposer.dispose();
    renderer.dispose();
  });

  ROOT.classList.add('hero-3d-ready');
  ROOT.classList.remove('hero-3d-pending');
  if (reduceMotion) frame(); else start();
}

function boot() {
  try { init(); } catch (e) { console.error('[hero3d]', e); fallback(); }
}
if ('requestIdleCallback' in window) requestIdleCallback(boot, { timeout: 500 });
else setTimeout(boot, 1);
