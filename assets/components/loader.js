// =====================================================================
// loader.js = "montador" das páginas. Usado em TODAS as páginas.
// O que faz:
//  1. Aplica o modo escuro salvo antes de desenhar (evita "piscar" branco).
//  2. Busca os pedaços repetidos (menu, rodapé, cookies, contato) em
//     assets/components/ e coloca nos <div> com os ids certos.
//  3. Liga o menu do celular, o destaque do link atual, o modo escuro e
//     o menu de idioma.
// Se este arquivo falhar ou for removido: as páginas ficam sem menu e sem
// rodapé (o conteúdo principal continua aparecendo).
// Atenção: usa sintaxe moderna (async/await, =>). No Chrome 49 (Windows XP)
// ele NÃO roda; por isso a página de clientes tem o clientes-legacy.js
// como reserva.
// =====================================================================
// =============================
// 1. APLICAR TEMA IMEDIATAMENTE
// =============================
// Lê a escolha guardada no navegador (localStorage "darkMode") e coloca a
// classe "dark-mode" no <html>. As cores escuras estão no style.css em
// "html.dark-mode { ... }".
(function applyThemeEarly() {
  const saved = localStorage.getItem("darkMode") === "true";
  if (saved) {
    document.documentElement.classList.add("dark-mode");
  }
})();

// =============================
// 2. FUNÇÃO PARA CARREGAR COMPONENTES
// =============================
// loadComponent("navbar", "assets/components/navbar.html"):
// baixa o arquivo e coloca o conteúdo dentro do elemento com aquele id.
// No servidor tenta primeiro sem ".html" (URL limpa); no computador local
// (localhost ou arquivo aberto direto) tenta primeiro com ".html".
// Devolve true se deu certo, false se não achou o arquivo.
async function loadComponent(id, file) {
  const el = document.getElementById(id);
  if (!el) return;

  const cleanFile = file.replace(/\.html$/i, "");
  const localHosts = ["localhost", "127.0.0.1", "::1"];
  const useHtmlFirst = localHosts.includes(window.location.hostname) || window.location.protocol === "file:";
  const candidates = cleanFile === file
    ? [file]
    : (useHtmlFirst ? [file, cleanFile] : [cleanFile, file]);

  let lastError;

  for (const candidate of candidates) {
    try {
      // cache: "no-cache" = sempre revalida com o servidor antes de usar a
      // copia local (ETag/304, resposta barata). Sem isso o navegador segura
      // versoes antigas do componente: um fetch() feito por JS NAO respeita o
      // Ctrl+F5, entao a navbar continuava velha mesmo apos hard refresh.
      const res = await fetch(candidate, { cache: "no-cache" });
      if (!res.ok) throw new Error(`Erro ao carregar: ${candidate}`);
      el.innerHTML = await res.text();
      return true;
    } catch (err) {
      lastError = err;
    }
  }

  console.error(lastError);
  return false;
}

// =============================
//  DARK MODE
// =============================
// Clique na chave do rodapé (#darkModeToggle): liga/desliga o modo escuro
// e guarda a escolha. Funciona por "delegação" (escuta o documento todo),
// por isso funciona mesmo o rodapé chegando depois.
function initDarkMode() {
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest("#darkModeToggle");
    if (!toggle) return;

    const isDark = document.documentElement.classList.toggle("dark-mode");
    localStorage.setItem("darkMode", isDark);
  });
}

// =============================
//  NAVBAR (Menu Mobile)
// =============================
// Menu do celular: o botão hambúrguer abre/fecha (classe "active" no menu,
// "open" no botão). Clicar num link do menu fecha o menu.
function initNavbarLogic() {
  document.addEventListener('click', (e) => {
    const menuIcon = e.target.closest('#mobile-menu-icon');
    const navMenu = document.getElementById('navbar-menu');

    if (menuIcon && navMenu) {
      navMenu.classList.toggle('active');
      menuIcon.classList.toggle('open');
      menuIcon.setAttribute('aria-expanded', navMenu.classList.contains('active'));
    }

    if (e.target.closest('.navbar-links a') && navMenu) {
      navMenu.classList.remove('active');
      const button = document.getElementById('mobile-menu-icon');
      if (button) button.setAttribute('aria-expanded', 'false');
    }
  });
}

// Destaca no menu o link da página atual (classe "active" + aria-current).
// Compara o nome da página do endereço com o href de cada link.
function initActiveNavLink() {
  function getPageSlug(value) {
    const cleanPath = (value || '').split(/[?#]/)[0];
    if (!cleanPath || cleanPath === '.' || cleanPath === './' || cleanPath.endsWith('/')) {
      return 'index';
    }

    return (cleanPath.split('/').pop() || 'index')
      .replace(/\.html$/i, '')
      .toLowerCase();
  }

  const currentPage = getPageSlug(window.location.pathname);

  document.querySelectorAll('.navbar-links a').forEach((link) => {
    const targetPage = getPageSlug(link.getAttribute('href'));
    if (targetPage === currentPage) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });
}

// SÓ NO COMPUTADOR LOCAL (localhost): os links do site não têm ".html"
// (no servidor o web.config completa). Localmente não há quem complete,
// então aqui o clique em "contato" vira "contato.html". No site publicado
// esta função não faz nada.
function initLocalCleanUrlFallback() {
  const localHosts = ['localhost', '127.0.0.1', '::1'];
  const isLocalPreview = localHosts.includes(window.location.hostname);

  if (!isLocalPreview) return;

  function toLocalHtmlPath(href) {
    if (!href || href.startsWith('#')) return null;
    if (/^(https?:|mailto:|tel:|whatsapp:)/i.test(href)) return null;
    if (/\.[a-z0-9]+$/i.test(href)) return null;

    const suffix = href.match(/[?#].*$/)?.[0] || '';
    const cleanHref = href.split(/[?#]/)[0].replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/$/, '');
    if (!cleanHref || cleanHref === '.') return null;

    const pageFiles = {
      sas: 'SAS.html',
      sia: 'SIA.html',
      sis: 'SIS.html',
      sse: 'SSE.html'
    };

    return `${pageFiles[cleanHref.toLowerCase()] || `${cleanHref}.html`}${suffix}`;
  }

  document.addEventListener('click', (e) => {
    const backButton = e.target.closest('.btn-back');
    if (backButton) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = 'sistemas.html';
      return;
    }

    const link = e.target.closest('a[href]');
    if (!link || e.button !== 0) return;

    const localPath = toLocalHtmlPath(link.getAttribute('href'));
    if (!localPath) return;

    e.preventDefault();
    if (link.target === '_blank') {
      window.open(localPath, '_blank');
    } else {
      window.location.href = localPath;
    }
  }, true);
}

// =============================
//  3. FOOTER (IDIOMA)
// =============================
// Abre/fecha a lista de idiomas do rodapé; clicar fora fecha.
// (A troca de idioma em si fica no i18n.js.)
function initFooter() {
  document.addEventListener("click", (e) => {
    const button = e.target.closest("#langButton");
    const menu = document.getElementById("langMenu");
    const selector = document.getElementById("langSelector");

    if (button && menu) {
      e.stopPropagation();
      menu.classList.toggle("active");
    } else if (menu && selector && !selector.contains(e.target)) {
      menu.classList.remove("active");
    }
  });
}

// =============================
//  5. INICIALIZAÇÃO GERAL
// =============================
// Ponto de partida: carrega todos os componentes ao mesmo tempo e, quando
// todos chegarem, liga os comportamentos. Para criar um novo componente
// compartilhado: crie o .html em assets/components/, ponha um
// <div id="..."> nas páginas e acrescente um "if" igual aos de baixo.
async function initPage() {
  const tasks = [];

  if (document.getElementById("navbar")) {
    tasks.push(loadComponent("navbar", "assets/components/navbar.html"));
  }
  
 
  if (document.getElementById("footer-area")) {
    tasks.push(loadComponent("footer-area", "assets/components/footer.html"));
  }

  if (document.getElementById("cookies-area")) {
    tasks.push(loadComponent("cookies-area", "assets/components/cookies.html"));
  }
  
  if (document.getElementById("contato-area")) {
    tasks.push(loadComponent("contato-area", "assets/components/contato.html"));
  }

  await Promise.all(tasks);

  initActiveNavLink();
  initLocalCleanUrlFallback();
  initNavbarLogic(); 
  initFooter();      
  initDarkMode();    
}

document.addEventListener("DOMContentLoaded", initPage);
