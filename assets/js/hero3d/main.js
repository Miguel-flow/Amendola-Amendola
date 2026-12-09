/* =========================================================================
   Hero 3D da home — Three.js (WebGL)
   - Partículas laranja e prateadas viajam pelo cenário e formam o símbolo.
   - O símbolo vira um objeto 3D extrudado, metálico, flutuando e seguindo o mouse.
   - Fundo: malha 3D de partículas em ondas, poeira luminosa e símbolos menores
     em profundidades diferentes (parallax), tudo reagindo ao cursor.
   Fonte editável. O arquivo usado pelo site é assets/js/hero3d.min.js
   (gerado com esbuild; veja LEIA-ME.md nesta pasta).
   ========================================================================= */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ORANGE_PARTS, SWOOSH } from './logo-shape.js';

const ROOT = document.documentElement;
const BRAND_ORANGE = '#f79633';
const BRAND_SILVER = '#969899';

function fallback() {
  ROOT.classList.remove('hero-3d-pending', 'hero-3d-ready');
  ROOT.classList.add('hero-3d-off');
  // versão 2D (canvas simples) para quem não tem WebGL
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
  const anchor = document.getElementById('hero-symbol');
  if (!hero || !canvas || !anchor) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = matchMedia('(max-width: 768px)').matches;
  const conn = navigator.connection || {};
  let low = narrow ||
    (navigator.hardwareConcurrency || 8) <= 4 ||
    (navigator.deviceMemory || 8) <= 4 ||
    conn.saveData === true;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, alpha: true, antialias: !low, powerPreference: 'high-performance'
    });
  } catch (e) {
    fallback();
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;
  let maxDpr = low ? 1.25 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); fallback(); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const CAM_Z = 12;
  camera.position.set(0, 0, CAM_Z);

  // iluminação: ambiente de estúdio (reflexos metálicos) + luzes dinâmicas
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.16;
  room.dispose();
  pmrem.dispose();

  const keyLight = new THREE.DirectionalLight(0xffffff, 0.75);
  keyLight.position.set(3, 5, 8);
  scene.add(keyLight);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe2c4, 0.45));
  const mouseLight = new THREE.PointLight(0xffd7a8, 1.6, 0, 1.6);
  mouseLight.position.set(0, 0, 4);
  scene.add(mouseLight);
  const sweepLight = new THREE.PointLight(0xffffff, 1.2, 0, 1.6);
  scene.add(sweepLight);

  /* ---------- tema ---------- */
  const isDark = () => ROOT.classList.contains('dark-mode');
  const theme = { dark: isDark() };

  /* ---------- texturas geradas (sem arquivos extras) ---------- */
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
  function raysTexture(size = 512) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (i % 3) * 0.07;
      const w = 0.05 + (i % 4) * 0.025;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, size / 2, a - w, a + w);
      g.closePath();
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
      grd.addColorStop(0, 'rgba(255,190,110,0.55)');
      grd.addColorStop(0.35, 'rgba(255,190,110,0.18)');
      grd.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = grd;
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* =====================================================================
     SÍMBOLO 3D
     ===================================================================== */
  function toShape(pts) {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    return s;
  }
  const orangeShapes = ORANGE_PARTS.map(toShape);
  const swooshShape = toShape(SWOOSH);

  const O_DEPTH = 0.13, S_DEPTH = 0.07;
  function extrude(shapes, depth, bevel, segs) {
    const g = new THREE.ExtrudeGeometry(shapes, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.6,
      bevelSegments: segs, curveSegments: 4
    });
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    return g;
  }
  const orangeGeo = extrude(orangeShapes, O_DEPTH, 0.016, low ? 1 : 3);
  const swooshGeo = extrude(swooshShape, S_DEPTH, 0.012, low ? 1 : 3);

  const matOrangeFace = new THREE.MeshPhysicalMaterial({
    color: BRAND_ORANGE, emissive: BRAND_ORANGE, emissiveIntensity: 0.2,
    metalness: 0.2, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.2, transparent: true, opacity: 0
  });
  const matOrangeSide = new THREE.MeshPhysicalMaterial({
    color: '#d86c12', metalness: 0.55, roughness: 0.28, envMapIntensity: 2.2,
    clearcoat: 0.6, transparent: true, opacity: 0
  });
  const matSilver = new THREE.MeshPhysicalMaterial({
    color: '#b4b7ba', metalness: 1, roughness: 0.24, envMapIntensity: 4.2,
    clearcoat: 0.8, clearcoatRoughness: 0.1, transparent: true, opacity: 0
  });
  const logoMats = [matOrangeFace, matOrangeSide, matSilver];

  const logoRoot = new THREE.Group();   // posicionado sobre o espaço reservado no HTML
  const logoFloat = new THREE.Group();  // flutuação e rotação
  logoRoot.add(logoFloat);
  scene.add(logoRoot);

  const orangeMesh = new THREE.Mesh(orangeGeo, [matOrangeFace, matOrangeSide]);
  const swooshMesh = new THREE.Mesh(swooshGeo, matSilver);
  swooshMesh.position.z = O_DEPTH / 2 + 0.03;
  logoFloat.add(orangeMesh, swooshMesh);

  // sombra suave (contato) e brilho volumétrico atrás do símbolo
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.26),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(40,25,10,0.42)'], [0.55, 'rgba(40,25,10,0.12)'], [1, 'rgba(40,25,10,0)']]),
      transparent: true, depthWrite: false, opacity: 0, toneMapped: false
    })
  );
  shadow.position.set(0, -0.6, -0.2);
  logoRoot.add(shadow);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(255,196,120,0.55)'], [0.4, 'rgba(255,196,120,0.16)'], [1, 'rgba(255,196,120,0)']]),
      transparent: true, depthWrite: false, opacity: 0, toneMapped: false
    })
  );
  glow.position.z = -1.4;
  logoRoot.add(glow);

  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ map: raysTexture(), transparent: true, depthWrite: false, opacity: 0, toneMapped: false })
  );
  rays.position.z = -1.6;
  if (!low) logoRoot.add(rays);

  /* =====================================================================
     PARTÍCULAS QUE FORMAM O SÍMBOLO
     ===================================================================== */
  function inside(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const N = low ? 1400 : 3200;
  const pTarget = new Float32Array(N * 3);
  const pStart = new Float32Array(N * 3);
  const pColor = new Float32Array(N * 3);
  const pRnd = new Float32Array(N * 4);
  const cOrange = new THREE.Color(BRAND_ORANGE);
  const cOrangeHi = new THREE.Color('#ffc07a');
  const cSilver = new THREE.Color('#b9bcc0');
  const cWhite = new THREE.Color('#ffffff');
  for (let i = 0; i < N; i++) {
    let x, y, onSwoosh = false, ok = false;
    while (!ok) {
      x = (Math.random() - 0.5) * 1.3;
      y = (Math.random() - 0.5) * 1.02;
      if (inside([x, y], SWOOSH)) { ok = true; onSwoosh = true; }
      else ok = ORANGE_PARTS.some((p) => inside([x, y], p));
    }
    const z = onSwoosh ? O_DEPTH / 2 + 0.03 + (Math.random() - 0.5) * S_DEPTH : (Math.random() - 0.5) * O_DEPTH;
    pTarget.set([x, y, z], i * 3);
    // partida espalhada pelo cenário
    const r = 3 + Math.random() * 7;
    const th = Math.random() * Math.PI * 2;
    pStart.set([Math.cos(th) * r * 1.4, (Math.random() - 0.5) * 6, -6 + Math.random() * 9], i * 3);
    const col = onSwoosh
      ? (Math.random() < 0.3 ? cWhite : cSilver)
      : (Math.random() < 0.25 ? cOrangeHi : cOrange);
    pColor.set([col.r, col.g, col.b], i * 3);
    pRnd.set([Math.random(), Math.random(), Math.random(), Math.random() * 6.283], i * 4);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pTarget, 3));
  pGeo.setAttribute('aStart', new THREE.BufferAttribute(pStart, 3));
  pGeo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
  pGeo.setAttribute('aRnd', new THREE.BufferAttribute(pRnd, 4));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uProgress: { value: 0 }, uFade: { value: 0 },
      uSize: { value: 1 }
    },
    vertexShader: /* glsl */`
      attribute vec3 aStart; attribute vec3 aColor; attribute vec4 aRnd;
      uniform float uTime, uProgress, uFade, uSize;
      varying vec3 vColor; varying float vAlpha;
      void main(){
        float t = clamp((uProgress - aRnd.x * 0.4) / 0.6, 0.0, 1.0);
        float e = t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t + 2.0, 3.0) / 2.0;
        vec3 p = mix(aStart, position, e);
        float s = 1.0 - e;
        float a = aRnd.w + uTime * (0.7 + aRnd.y);
        p += vec3(cos(a), sin(a * 1.3), sin(a)) * s * (0.35 + aRnd.y * 0.6);
        p.z += sin(uTime * 2.4 + aRnd.w * 9.0) * 0.012 * e;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.7 + aRnd.z * 0.9) * (1.0 + s * 1.6) * (12.0 / -mv.z);
        vColor = aColor;
        vAlpha = smoothstep(0.0, 0.12, uProgress) * (1.0 - uFade) * (0.55 + 0.45 * e);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor; varying float vAlpha;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        gl_FragColor = vec4(vColor, smoothstep(0.5, 0.1, r) * vAlpha);
      }`
  });
  const formParticles = new THREE.Points(pGeo, pMat);
  formParticles.frustumCulled = false;
  logoFloat.add(formParticles);

  /* =====================================================================
     FUNDO: MALHA DE ONDAS 3D
     ===================================================================== */
  const GX = low ? 70 : 130, GZ = low ? 34 : 60;
  const SX = 40, Z0 = 5, Z1 = -26, GY = -2.5;
  const gPos = new Float32Array(GX * GZ * 3);
  const gRnd = new Float32Array(GX * GZ);
  for (let j = 0; j < GZ; j++) {
    for (let i = 0; i < GX; i++) {
      const k = j * GX + i;
      gPos[k * 3] = (i / (GX - 1) - 0.5) * SX;
      gPos[k * 3 + 1] = GY;
      gPos[k * 3 + 2] = Z0 + (j / (GZ - 1)) * (Z1 - Z0);
      gRnd[k] = Math.random();
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
  gridGeo.setAttribute('aRnd', new THREE.BufferAttribute(gRnd, 1));

  // linhas ligando os pontos ao longo de x (a cada 2 fileiras)
  const lineIdx = [];
  for (let j = 0; j < GZ; j += 2)
    for (let i = 0; i < GX - 1; i++) lineIdx.push(j * GX + i, j * GX + i + 1);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', gridGeo.getAttribute('position'));
  lineGeo.setAttribute('aRnd', gridGeo.getAttribute('aRnd'));
  lineGeo.setIndex(lineIdx);

  const waveGLSL = /* glsl */`
    uniform float uTime, uMouseStr, uIntro;
    uniform vec2 uMouse;
    float waveH(vec3 p){
      float h = sin(p.x * 0.32 + uTime * 0.7) * 0.32
              + cos(p.z * 0.42 + uTime * 0.55) * 0.28
              + sin((p.x + p.z) * 0.17 + uTime * 0.35) * 0.42;
      float md = distance(p.xz, uMouse);
      h += uMouseStr * 0.75 * exp(-md * md * 0.09) * cos(md * 1.5 - uTime * 2.6);
      return h * uIntro;
    }`;
  const gridUniforms = {
    uTime: { value: 0 }, uMouse: { value: new THREE.Vector2(0, -6) }, uMouseStr: { value: 0 },
    uIntro: { value: 0 }, uDark: { value: theme.dark ? 1 : 0 }, uSize: { value: 1 },
    uOrange: { value: new THREE.Color(BRAND_ORANGE) }
  };
  const gridMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: gridUniforms,
    vertexShader: waveGLSL + /* glsl */`
      attribute float aRnd; uniform float uSize, uDark;
      varying float vAlpha; varying float vKind;
      void main(){
        vec3 p = position; p.y += waveH(p);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = clamp((-mv.z - 6.0) / 32.0, 0.0, 1.0);
        gl_PointSize = uSize * (1.4 + aRnd * 1.6) * (14.0 / -mv.z);
        float edge = 1.0 - smoothstep(0.32, 0.5, abs(position.x) / 34.0);
        vAlpha = (1.0 - depth) * edge * (0.35 + 0.65 * uIntro);
        vKind = aRnd;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uOrange; uniform float uDark;
      varying float vAlpha; varying float vKind;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        vec3 silver = mix(vec3(0.58,0.60,0.63), vec3(0.85,0.87,0.9), uDark);
        vec3 white = mix(vec3(0.78,0.80,0.83), vec3(1.0), uDark);
        vec3 col = vKind < 0.32 ? uOrange : (vKind < 0.7 ? silver : white);
        float a = smoothstep(0.5, 0.15, r) * vAlpha * (vKind < 0.32 ? 0.9 : 0.7);
        gl_FragColor = vec4(col, a);
      }`
  });
  const lineMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: gridUniforms,
    vertexShader: waveGLSL + /* glsl */`
      varying float vAlpha;
      void main(){
        vec3 p = position; p.y += waveH(p);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = clamp((-mv.z - 6.0) / 30.0, 0.0, 1.0);
        float edge = 1.0 - smoothstep(0.3, 0.5, abs(position.x) / 34.0);
        vAlpha = (1.0 - depth) * (1.0 - depth) * edge * uIntro;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uOrange; uniform float uDark;
      varying float vAlpha;
      void main(){ gl_FragColor = vec4(uOrange, vAlpha * mix(0.16, 0.22, uDark)); }`
  });
  const gridPoints = new THREE.Points(gridGeo, gridMat);
  const gridLines = new THREE.LineSegments(lineGeo, lineMat);
  gridPoints.frustumCulled = gridLines.frustumCulled = false;
  const bgLayer = new THREE.Group();
  bgLayer.add(gridLines, gridPoints);
  scene.add(bgLayer);

  /* ---------- poeira luminosa em várias profundidades ---------- */
  const D = low ? 160 : 420;
  const dPos = new Float32Array(D * 3), dRnd = new Float32Array(D * 4);
  for (let i = 0; i < D; i++) {
    dPos.set([(Math.random() - 0.5) * 30, -4 + Math.random() * 10, -16 + Math.random() * 18], i * 3);
    dRnd.set([Math.random(), Math.random(), Math.random(), Math.random() * 6.283], i * 4);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('aRnd', new THREE.BufferAttribute(dRnd, 4));
  const dustUniforms = {
    uTime: { value: 0 }, uMouseNdc: { value: new THREE.Vector2(9, 9) }, uAspect: { value: 1 },
    uSize: { value: 1 }, uDark: gridUniforms.uDark, uOrange: gridUniforms.uOrange, uIntro: gridUniforms.uIntro
  };
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: dustUniforms,
    vertexShader: /* glsl */`
      attribute vec4 aRnd; uniform float uTime, uAspect, uSize, uIntro; uniform vec2 uMouseNdc;
      varying float vKind; varying float vAlpha;
      void main(){
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.08 + aRnd.y * 0.12) + 4.0, 10.0) - 4.0;
        p.x += sin(uTime * 0.3 + aRnd.w) * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vec4 clip = projectionMatrix * mv;
        vec2 ndc = clip.xy / clip.w;
        vec2 d = (ndc - uMouseNdc) * vec2(uAspect, 1.0);
        float f = exp(-dot(d, d) * 18.0) * 0.12;
        clip.xy += normalize(d + 1e-5) * f * clip.w / vec2(uAspect, 1.0);
        gl_Position = clip;
        gl_PointSize = uSize * (1.2 + aRnd.z * 2.6) * (12.0 / -mv.z);
        vKind = aRnd.x;
        float tw = 0.55 + 0.45 * sin(uTime * (1.0 + aRnd.y * 2.0) + aRnd.w * 5.0);
        vAlpha = tw * clamp(1.0 - (-mv.z - 8.0) / 22.0, 0.0, 1.0) * uIntro;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uOrange; uniform float uDark;
      varying float vKind; varying float vAlpha;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        vec3 silver = mix(vec3(0.62,0.64,0.67), vec3(0.9,0.92,0.95), uDark);
        vec3 col = vKind < 0.45 ? uOrange : silver;
        gl_FragColor = vec4(col, smoothstep(0.5, 0.0, r) * vAlpha * 0.75);
      }`
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  /* ---------- símbolos menores flutuando ---------- */
  const miniOrangeGeo = extrude(orangeShapes, O_DEPTH, 0, 1);
  const miniSwooshGeo = extrude(swooshShape, S_DEPTH, 0, 1);
  const miniMatO = new THREE.MeshStandardMaterial({ color: BRAND_ORANGE, metalness: 0.2, roughness: 0.4, transparent: true, opacity: 0 });
  const miniMatS = new THREE.MeshStandardMaterial({ color: '#c3c6c9', metalness: 1, roughness: 0.25, envMapIntensity: 4, transparent: true, opacity: 0 });
  const miniSpots = [
    [-7.2, 2.6, -7, 0.85], [7.4, 2.2, -9, 1.0], [-9.5, -0.6, -12, 1.1], [8.6, -0.2, -5, 0.7],
    [-4.6, 4.4, -14, 1.0], [4.8, 4.6, -16, 1.2], [-6.0, -2.2, -4, 0.55], [10.5, 3.6, -18, 1.4]
  ].slice(0, low ? 4 : 8);
  if (narrow) {
    // celular: símbolos menores nos cantos, longe do texto
    miniSpots.splice(0, miniSpots.length,
      [-2.0, 3.1, -5, 0.42], [2.3, 3.6, -9, 0.55], [-2.7, -2.9, -9, 0.5], [2.2, -2.2, -4, 0.38]);
  }
  const miniO = new THREE.InstancedMesh(miniOrangeGeo, miniMatO, miniSpots.length);
  const miniS = new THREE.InstancedMesh(miniSwooshGeo, miniMatS, miniSpots.length);
  const miniLayer = new THREE.Group();
  miniLayer.add(miniO, miniS);
  scene.add(miniLayer);
  const tmpObj = new THREE.Object3D();
  const swooshOffset = new THREE.Vector3(0, 0, O_DEPTH / 2 + 0.03);
  function updateMinis(t) {
    miniSpots.forEach(([x, y, z, s], i) => {
      tmpObj.position.set(x + Math.sin(t * 0.25 + i) * 0.3, y + Math.sin(t * 0.6 + i * 1.7) * 0.25, z);
      tmpObj.rotation.set(Math.sin(t * 0.4 + i) * 0.25, t * (0.25 + i * 0.03) + i, Math.sin(t * 0.3 + i * 2.0) * 0.12);
      tmpObj.scale.setScalar(s);
      tmpObj.updateMatrix();
      miniO.setMatrixAt(i, tmpObj.matrix);
      tmpObj.translateZ(swooshOffset.z * s);
      tmpObj.updateMatrix();
      miniS.setMatrixAt(i, tmpObj.matrix);
    });
    miniO.instanceMatrix.needsUpdate = true;
    miniS.instanceMatrix.needsUpdate = true;
  }

  /* =====================================================================
     LAYOUT: encaixa o símbolo 3D sobre o espaço reservado no HTML
     ===================================================================== */
  let W = 1, H = 1, worldPerPx = 1;
  function layout() {
    const r = hero.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    worldPerPx = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z) / H;
    const a = anchor.getBoundingClientRect();
    const cx = a.left - r.left + a.width / 2;
    const cy = a.top - r.top + a.height / 2;
    logoRoot.position.set((cx - W / 2) * worldPerPx, -(cy - H / 2) * worldPerPx, 0);
    logoRoot.scale.setScalar(a.height * worldPerPx * 0.94);
    const dpr = renderer.getPixelRatio();
    pMat.uniforms.uSize.value = (low ? 2.8 : 3.4) * dpr * Math.min(1.2, Math.max(0.75, a.height / 190));
    gridUniforms.uSize.value = 1.6 * dpr;
    dustUniforms.uSize.value = 1.8 * dpr;
    dustUniforms.uAspect.value = W / H;
    // no celular a malha e os símbolos ficam mais próximos do centro
    bgLayer.scale.x = W < 700 ? 0.6 : 1;
  }

  /* =====================================================================
     INTERAÇÃO
     ===================================================================== */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, active: 0, tActive: 0 };
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -GY);
  const hit = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  if (!reduceMotion) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouse.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
      mouse.tActive = 1;
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { mouse.tx = 0; mouse.ty = 0; mouse.tActive = 0; });
  }

  /* =====================================================================
     LOOP
     ===================================================================== */
  let lastNow = performance.now(), elapsed = 0;
  let introStart = -1;
  const INTRO = reduceMotion ? 0 : 2.8; // s até as partículas formarem o símbolo
  let running = false, visible = true, raf = 0;
  let perfFrames = 0, perfTime = 0, perfChecked = false;

  function setLogoOpacity(o) {
    logoMats.forEach((m) => { m.opacity = o; });
    const solid = o >= 1;
    logoMats.forEach((m) => {
      if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
    });
    shadow.material.opacity = 0.9 * o;
    glow.material.opacity = (theme.dark ? 0.4 : 0.7) * o;
  }

  function frame() {
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    elapsed += dt;
    const t = elapsed;
    if (introStart < 0) introStart = t;
    const it = reduceMotion ? 10 : t - introStart;

    // intro: partículas -> símbolo
    const prog = INTRO ? Math.min(it / INTRO, 1) : 1;
    pMat.uniforms.uProgress.value = prog;
    pMat.uniforms.uTime.value = t;
    const solidT = INTRO ? THREE.MathUtils.smoothstep(it, INTRO * 0.78, INTRO * 1.05) : 1;
    setLogoOpacity(solidT);
    const fadeT = INTRO ? THREE.MathUtils.smoothstep(it, INTRO * 0.92, INTRO * 1.25) : 1;
    pMat.uniforms.uFade.value = fadeT;
    formParticles.visible = fadeT < 1;
    const envIn = INTRO ? THREE.MathUtils.smoothstep(it, 0, INTRO * 0.7) : 1;
    gridUniforms.uIntro.value = envIn;
    miniMatO.opacity = miniMatS.opacity = (theme.dark ? 0.75 : 0.9) * envIn;
    rays.material.opacity = (theme.dark ? 0.1 : 0.16) * solidT;

    // mouse suavizado
    const k = 1 - Math.pow(0.0025, dt);
    mouse.x += (mouse.tx - mouse.x) * k * 0.5;
    mouse.y += (mouse.ty - mouse.y) * k * 0.5;
    mouse.active += (mouse.tActive - mouse.active) * k * 0.3;

    // parallax: a câmera se move, camadas em profundidades diferentes deslocam-se de formas diferentes
    camera.position.x = mouse.x * 0.9;
    camera.position.y = mouse.y * 0.5;
    camera.lookAt(0, 0, 0);

    // símbolo: flutuação natural + pequenas rotações 3D + segue o mouse
    const intro3d = 1 - solidT;
    logoFloat.position.y = Math.sin(t * 1.1) * 0.035;
    logoFloat.rotation.y = Math.sin(t * 0.55) * 0.16 + mouse.x * 0.3 + intro3d * 0.6;
    logoFloat.rotation.x = Math.sin(t * 0.8 + 1.2) * 0.05 - mouse.y * 0.2;
    logoFloat.rotation.z = Math.sin(t * 0.45) * 0.025;
    shadow.scale.setScalar(1 - logoFloat.position.y * 2.2);
    glow.position.x = mouse.x * 0.08;
    rays.rotation.z = t * 0.04;

    // luzes dinâmicas: uma acompanha o cursor, outra faz um reflexo que varre o símbolo
    const lp = logoRoot.position, ls = logoRoot.scale.x;
    mouseLight.position.set(lp.x + mouse.x * 3.2, lp.y + mouse.y * 2.4, 2.4 + ls);
    sweepLight.position.set(lp.x + Math.sin(t * 0.5) * ls * 1.6, lp.y + ls * 0.9, lp.z + ls * 0.9);
    sweepLight.intensity = 1.3 + Math.sin(t * 0.5 + 1.0) * 0.9;

    // mouse no "mar" de partículas
    ndc.set(mouse.x, mouse.y);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) gridUniforms.uMouse.value.set(hit.x / bgLayer.scale.x, hit.z);
    gridUniforms.uMouseStr.value = mouse.active;
    gridUniforms.uTime.value = t;
    dustUniforms.uTime.value = t;
    dustUniforms.uMouseNdc.value.set(mouse.active > 0.05 ? mouse.x : 9, mouse.active > 0.05 ? mouse.y : 9);

    updateMinis(t);
    renderer.render(scene, camera);

    // qualidade adaptativa: se ficar lento, reduz a resolução
    if (!perfChecked && it > INTRO + 0.3) {
      perfFrames++; perfTime += dt;
      if (perfFrames >= 90) {
        perfChecked = true;
        if (perfTime / perfFrames > 1 / 40 && renderer.getPixelRatio() > 1) {
          maxDpr = 1;
          renderer.setPixelRatio(1);
          layout();
        }
      }
    }
  }

  function loop() {
    if (!running) return;
    frame();
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (running || reduceMotion || !visible || document.hidden) return;
    running = true;
    lastNow = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }
  const renderStill = () => { if (!running) frame(); };

  /* ---------- eventos ---------- */
  layout();
  new ResizeObserver(() => { layout(); renderStill(); }).observe(hero);
  window.addEventListener('load', () => { layout(); renderStill(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); renderStill(); });

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) start(); else stop();
  }).observe(hero);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  new MutationObserver(() => {
    theme.dark = isDark();
    gridUniforms.uDark.value = theme.dark ? 1 : 0;
    renderStill();
  }).observe(ROOT, { attributes: true, attributeFilter: ['class'] });

  ROOT.classList.add('hero-3d-ready');
  ROOT.classList.remove('hero-3d-pending');
  if (reduceMotion) {
    formParticles.visible = false;
    frame();
  } else {
    start();
  }
}

function boot() {
  try { init(); } catch (e) { console.error('[hero3d]', e); fallback(); }
}
if ('requestIdleCallback' in window) requestIdleCallback(boot, { timeout: 600 });
else setTimeout(boot, 1);
