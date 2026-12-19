// =====================================================================
// scroll-reveal.js = animação "aparecer ao rolar".
// Todo elemento com o atributo data-sr começa invisível e surge suave
// quando entra na tela (o CSS da animação fica no style.css, procure
// "SCROLL REVEAL"). Variações: data-sr="up" (padrão, sobe), "left",
// "right", "fade" (só esmaece). data-sr-delay="1..4" atrasa a entrada.
// Se este arquivo for removido: tudo aparece direto, sem animação
// (nada fica escondido, porque o CSS só esconde quando o script roda).
// =====================================================================
(function () {
  'use strict';

  function mostrar(el) {
    el.classList.add('sr-visible');
  }

  // Sem IntersectionObserver nada seria revelado: deixa tudo visivel
  // (o CSS so esconde [data-sr] quando <html> tem a classe sr-on).
  if (!('IntersectionObserver' in window)) {
    window.srObserve = function () {};
    return;
  }

  document.documentElement.classList.add('sr-on');

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        mostrar(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, {
    // threshold 0.12 = aparece quando 12% do elemento está visível.
        // rootMargin -48px = espera o elemento subir 48px além da borda de baixo.
        // Aumentar esses números faz os elementos aparecerem mais "tarde".
    threshold: 0.12,
    rootMargin: '0px 0px -48px 0px'
  });

  function init(root) {
    (root || document).querySelectorAll('[data-sr]').forEach(function (el) {
      observer.observe(el);
    });
  }

  // Conteudo inserido depois do carregamento (ex.: cards vindos do Firebase)
  // precisa chamar window.srObserve(container), senao fica invisivel.
  window.srObserve = init;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(); });
  } else {
    init();
  }

  // Rede de seguranca: se o observer nao disparar (aba em segundo plano,
  // navegador com bug), o que ja esta na tela nao pode ficar invisivel.
  window.addEventListener('load', function () {
    setTimeout(function () {
      document.querySelectorAll('[data-sr]:not(.sr-visible)').forEach(function (el) {
        if (el.getBoundingClientRect().top < window.innerHeight) {
          mostrar(el);
          observer.unobserve(el);
        }
      });
    }, 1200);
  });
})();
