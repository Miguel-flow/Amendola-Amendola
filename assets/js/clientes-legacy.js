/* Modo compatibilidade (nomodule): so roda em navegadores que nao entendem
 * <script type="module">, como o Chrome 49 do Windows XP. Os modernos ignoram
 * este arquivo. ES5 puro.
 *  - le data/clientes.json e entrega para ClientesUI (clientes-ui.js);
 *  - se o loader.js do site nao rodou (ele usa sintaxe nova), carrega aqui
 *    o menu e o rodape, aplica o modo escuro salvo e liga o menu do celular.
 */
(function () {
  "use strict";

  // Baixa um arquivo do servidor (modo antigo, sem fetch). O "_=" + hora no
    // fim do endereço impede o navegador de usar uma cópia velha.
  function get(url, ok, falha) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url + (url.indexOf("?") > -1 ? "&" : "?") + "_=" + new Date().getTime(), true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) ok(xhr.responseText);
      else if (falha) falha(new Error("HTTP " + xhr.status + " em " + url));
    };
    xhr.send();
  }

  // ---- Dados ----
  function carregarDados() {
    if (!window.ClientesUI) return;
    get("data/clientes.json", function (txt) {
      try { window.ClientesUI.iniciar(JSON.parse(txt)); }
      catch (e) { window.ClientesUI.erro(); }
    }, function () { window.ClientesUI.erro(); });
  }

  // ---- Menu / rodape (so se o loader.js falhou) ----
  function componente(id, arquivo) {
    var el = document.getElementById(id);
    if (!el || el.innerHTML.replace(/\s+/g, "")) return;
    get(arquivo, function (html) {
      if (!el.innerHTML.replace(/\s+/g, "")) el.innerHTML = html;
    });
  }

  function fallbackLayout() {
    if (typeof window.loadComponent === "function") return;
    try {
      if (localStorage.getItem("darkMode") === "true") {
        document.documentElement.className += " dark-mode";
      }
    } catch (e) {}
    componente("navbar", "assets/components/navbar.html");
    componente("footer-area", "assets/components/footer.html");

    document.addEventListener("click", function (e) {
      var alvo = e.target;
      while (alvo && alvo !== document) {
        if (alvo.id === "mobile-menu-icon") {
          var menu = document.getElementById("navbar-menu");
          if (menu) {
            var aberto = (" " + menu.className + " ").indexOf(" active ") > -1;
            menu.className = aberto ? menu.className.replace(/\s*\bactive\b/, "") : menu.className + " active";
            alvo.setAttribute("aria-expanded", aberto ? "false" : "true");
          }
          return;
        }
        if (alvo.id === "darkModeToggle") {
          var html = document.documentElement;
          var escuro = (" " + html.className + " ").indexOf(" dark-mode ") > -1;
          html.className = escuro ? html.className.replace(/\s*\bdark-mode\b/, "") : html.className + " dark-mode";
          try { localStorage.setItem("darkMode", escuro ? "false" : "true"); } catch (err) {}
          return;
        }
        alvo = alvo.parentNode;
      }
    });
  }

  function iniciar() {
    fallbackLayout();
    carregarDados();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
