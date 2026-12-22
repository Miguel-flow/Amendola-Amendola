// =====================================================================
// rede-pontos.js = fundo de pontos em onda das páginas contato e links
// (mesma ideia do fundo da home) e a luz que segue o mouse nos painéis.
// Escrito em ES5 para funcionar também em navegadores antigos.
// Se for removido: as páginas continuam normais, só sem os pontos e a luz.
// =====================================================================
(function () {
  'use strict';

  var parado = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var quadro = window.requestAnimationFrame || function (f) { return setTimeout(f, 33); };

  function onda(canvas) {
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    var largura = 0, altura = 0, visivel = true, t = 0;

    function medir() {
      var escala = Math.min(window.devicePixelRatio || 1, 2);
      largura = canvas.offsetWidth;
      altura = canvas.offsetHeight;
      canvas.width = largura * escala;
      canvas.height = altura * escala;
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
    }

    // Grade em perspectiva: as linhas do fundo ficam menores e mais claras.
    function desenhar() {
      var escuro = document.documentElement.classList.contains('dark-mode');
      var linhas = 13, colunas = largura < 700 ? 34 : 70;
      ctx.clearRect(0, 0, largura, altura);
      for (var l = 0; l < linhas; l++) {
        var p = l / (linhas - 1);
        var base = altura - 150 + p * p * 150;
        for (var c = 0; c <= colunas; c++) {
          var x = largura / 2 + (c / colunas - 0.5) * largura * (0.85 + p * 0.55);
          var y = base + Math.sin(c * 0.22 + t + l * 0.45) * (5 + p * 16) - Math.cos(c * 0.09 - t * 0.6) * 10;
          var laranja = (c + l * 3) % 11 === 0;
          ctx.globalAlpha = (0.18 + p * 0.42) * (laranja ? 1.3 : 1);
          ctx.fillStyle = laranja ? '#ff9800' : (escuro ? '#8d8f93' : '#969899');
          ctx.fillRect(x, y, 1 + p * 1.6, 1 + p * 1.6);
        }
      }
      ctx.globalAlpha = 1;
    }

    function girar() {
      if (visivel && !document.hidden) { t += 0.012; desenhar(); }
      quadro(girar);
    }

    medir();
    desenhar();
    window.addEventListener('resize', function () { medir(); desenhar(); });

    if (parado) {
      // sem animação: redesenha só quando o tema claro/escuro muda
      document.addEventListener('click', function () { setTimeout(desenhar, 50); });
      return;
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { visivel = e[0].isIntersecting; }).observe(canvas);
    }
    girar();
  }

  Array.prototype.forEach.call(document.querySelectorAll('canvas.conexao-pontos'), onda);

  document.addEventListener('mousemove', function (e) {
    var el = e.target;
    while (el && el !== document) {
      if (el.classList && el.classList.contains('luz')) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
        return;
      }
      el = el.parentNode;
    }
  });
})();
