// =====================================================================
// ARQUIVO ANTIGO / SEM USO: nenhuma página carrega este arquivo hoje.
// A lógica do menu de idiomas está no assets/components/loader.js
// (função initFooter) e no assets/js/i18n.js.
// Se incluir este arquivo numa página junto com o loader.js, o menu de
// idiomas pode abrir e fechar no mesmo clique (dois códigos fazendo a
// mesma coisa) e aparecem mensagens de teste no console.
// Pode ser apagado do servidor sem efeito no site.
// =====================================================================
function initFooter() {
  const button = document.getElementById("langButton");
  const menu = document.getElementById("langMenu");
  const selector = document.getElementById("langSelector");
  const langLinks = document.querySelectorAll("#langMenu a");

  if (!button || !menu || !selector) {
    console.warn("Footer não inicializado: elementos não encontrados");
    return;
  }

  button.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.classList.toggle("active");
  });

  document.addEventListener("click", (e) => {
    if (!selector.contains(e.target)) {
      menu.classList.remove("active");
    }
  });

  console.log("Footer inicializado ✅");
}

window.initFooter = initFooter;

setTimeout(() => {
  const button = document.getElementById("langButton");
  const menu = document.getElementById("langMenu");

  console.log("button:", button);
  console.log("menu:", menu);

  if(button && menu){
    button.addEventListener("click", () => {
      console.log("clicou");
      menu.classList.toggle("active");
    });
  } else {
    console.log("button ou menu não encontrados ainda!");
  }
}, 50);
