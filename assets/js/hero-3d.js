/* =========================================================
   Hero 3D — "mar" de partículas em perspectiva + logos AA
   flutuando e girando em 3D sobre a superfície.
   Canvas 2D puro (sem bibliotecas). Só o fundo se move:
   o texto e o logo grande do hero não recebem transform.
   ========================================================= */
/* QUANDO É USADO: é a versão de RESERVA do fundo da home. O site tenta
   primeiro o 3D de verdade (hero3d.min.js, WebGL). Se o computador não
   tiver WebGL (ex.: PC antigo, Windows XP), o hero3d.min.js carrega este
   arquivo. Apagar este arquivo: nesses computadores o fundo fica parado.
   Os números de cor (rgb) definem o laranja da malha nos modos claro/escuro. */
(function () {
  var canvas = document.getElementById('waves-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var hero = canvas.parentElement;

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var W = 0, H = 0, DPR = 1;
  var COLS, ROWS, SPACING_X, SPACING_Z;
  var running = false, visible = true, rafId = 0;

  // parallax suave da câmera com o mouse (só no canvas)
  var mouseX = 0, mouseY = 0, camX = 0, camY = 0;

  var logo = new Image();
  logo.src = 'assets/img/foto-topo.png';

  // logos que "surfam" na superfície, nas laterais (fora do texto):
  // u = posição na largura da tela 0..1, v = profundidade 0 (perto) .. 1 (longe)
  var riders = [
    { u: 0.10, v: 0.18, size: 30, spin: 0.55, phase: 0.0 },
    { u: 0.88, v: 0.12, size: 32, spin: 0.45, phase: 1.7 },
    { u: 0.80, v: 0.55, size: 30, spin: 0.60, phase: 3.1 },
    { u: 0.20, v: 0.62, size: 28, spin: 0.50, phase: 4.4 }
  ];

  function isDark() {
    return document.documentElement.classList.contains('dark-mode');
  }

  function setup() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.offsetWidth;
    H = canvas.offsetHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    var mobile = W < 768;
    // Quantidade de colunas/linhas de pontos (celular : computador).
        // Mais pontos = mais bonito, porém mais pesado em PCs fracos.
    COLS = mobile ? 34 : 64;
    ROWS = mobile ? 22 : 30;
    SPACING_X = mobile ? 34 : 38;
    SPACING_Z = 34;
  }

  // altura da onda num ponto (x, z) no tempo t
  function heightAt(x, z, t) {
    return Math.sin(x * 0.012 + t * 0.9) * 22 +
           Math.cos(z * 0.018 + t * 0.7) * 18 +
           Math.sin((x + z) * 0.006 + t * 0.5) * 14;
  }

  // projeção perspectiva simples
  var FOV = 420;
  function project(x, y, z) {
    var cx = x - camX * 60;
    var cy = y - 150 + camY * 30;        // câmera acima da superfície
    var cz = z + 260;
    if (cz < 1) return null;
    var s = FOV / cz;
    return {
      x: W / 2 + cx * s,
      y: H * 0.48 - cy * s,               // horizonte perto do meio
      s: s,
      z: cz
    };
  }

  function draw(tms) {
    var t = (tms || 0) / 1000;

    // câmera segue o mouse devagar
    camX += (mouseX - camX) * 0.04;
    camY += (mouseY - camY) * 0.04;

    ctx.clearRect(0, 0, W, H);

    var dark = isDark();
    // Cor da malha: modo escuro : modo claro (vermelho, verde, azul).
    var rgb = dark ? '255,152,0' : '239,140,20';
    var maxZ = ROWS * SPACING_Z;
    var halfW = (COLS - 1) * SPACING_X / 2;

    // linhas ao longo de x (dão a sensação de "malha" ondulando)
    for (var r = ROWS - 1; r >= 0; r--) {
      var z = r * SPACING_Z;
      var depth = 1 - z / maxZ;            // 1 = perto, 0 = longe
      var alphaLine = (dark ? 0.16 : 0.12) * depth * depth;
      ctx.beginPath();
      var first = true;
      for (var c = 0; c < COLS; c++) {
        var x = c * SPACING_X - halfW;
        var p = project(x, heightAt(x, z, t), z);
        if (!p) continue;
        if (first) { ctx.moveTo(p.x, p.y); first = false; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(' + rgb + ',' + alphaLine.toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();

      // pontos
      var alphaDot = (dark ? 0.55 : 0.42) * depth;
      ctx.fillStyle = 'rgba(' + rgb + ',' + alphaDot.toFixed(3) + ')';
      for (c = 0; c < COLS; c++) {
        x = c * SPACING_X - halfW;
        p = project(x, heightAt(x, z, t), z);
        if (!p || p.x < -10 || p.x > W + 10 || p.y > H + 10) continue;
        var rad = Math.max(0.6, 2.2 * p.s);
        ctx.fillRect(p.x - rad / 2, p.y - rad / 2, rad, rad);
      }
    }

    // logos AA flutuando e girando em 3D sobre a superfície
    if (logo.complete && logo.naturalWidth > 0) {
      riders.forEach(function (rd) {
        var z = rd.v * maxZ;
        var x = (rd.u - 0.5) * W * (z + 260) / FOV;   // fixa a posição na tela
        if (W < 768 && rd.v > 0.4) return;            // no celular, só 2 logos
        var bob = Math.sin(t * 1.3 + rd.phase) * 6;
        var p = project(x, heightAt(x, z, t) + 34 + bob, z);
        if (!p) return;
        var size = rd.size * p.s * 1.6;
        var depth = 1 - z / maxZ;
        var turn = Math.cos(t * rd.spin + rd.phase);   // giro em torno do eixo Y
        var tilt = Math.sin(t * 0.8 + rd.phase) * 0.12;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(tilt);
        ctx.scale(Math.max(0.08, Math.abs(turn)), 1);
        ctx.globalAlpha = (0.45 + 0.4 * depth) * (0.55 + 0.45 * Math.abs(turn));
        ctx.shadowColor = 'rgba(239,159,39,0.35)';
        ctx.shadowBlur = 10;
        ctx.drawImage(logo, -size / 2, -size / 2, size, size);
        ctx.restore();

        // sombra no "mar"
        var ps = project(x, heightAt(x, z, t), z);
        if (ps) {
          ctx.fillStyle = 'rgba(' + rgb + ',' + (0.10 * depth).toFixed(3) + ')';
          ctx.beginPath();
          ctx.ellipse(ps.x, ps.y, size * 0.45 * Math.max(0.3, Math.abs(turn)), size * 0.12, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    if (running) rafId = requestAnimationFrame(draw);
  }

  function start() {
    if (running || reduceMotion || !visible || document.hidden) return;
    running = true;
    rafId = requestAnimationFrame(draw);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  setup();
  logo.onload = function () { if (!running) draw(8000); };

  if (reduceMotion) {
    draw(8000);                            // um quadro estático
  } else {
    start();
  }

  window.addEventListener('resize', function () {
    setup();
    if (!running) draw(8000);
  });

  // pausa quando o hero sai da tela ou a aba fica oculta (poupa bateria no celular)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      visible ? start() : stop();
    }).observe(hero);
  }
  document.addEventListener('visibilitychange', function () {
    document.hidden ? stop() : start();
  });

  // redesenha ao trocar o tema quando estiver parado
  new MutationObserver(function () { if (!running) draw(8000); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    hero.addEventListener('mousemove', function (e) {
      var r = hero.getBoundingClientRect();
      mouseX = (e.clientX - r.left) / r.width - 0.5;
      mouseY = (e.clientY - r.top) / r.height - 0.5;
    });
    hero.addEventListener('mouseleave', function () { mouseX = 0; mouseY = 0; });
  }
})();
