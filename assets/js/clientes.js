import { carregarColecao } from "./firebase.js";
import {
  SISTEMAS, normalizar, digitos, escapeHtml, urlSegura, hostSite,
  iniciais, ordenarLinks, compararNome
} from "./cadastros.js";

const input = document.getElementById("clienteSearch");
const grid = document.getElementById("clientesGrid");
const count = document.getElementById("cliCount");
const total = document.getElementById("cliTotal");
const empty = document.getElementById("clientesEmpty");
const loading = document.getElementById("clientesLoading");
const clear = document.getElementById("clienteClear");
const letras = document.getElementById("clientesLetras");

// Destaca no nome do cliente o trecho buscado (ignorando acentos).
function destacar(nome, termo) {
  const q = normalizar(termo);
  const base = normalizar(nome);
  const i = q ? base.indexOf(q) : -1;
  // normalizar() mantem o mesmo tamanho do texto (NFD sem acentos) so quando
  // nao ha caracteres compostos; se mudar, nao destaca para nao errar o trecho.
  if (i < 0 || base.length !== nome.length) return escapeHtml(nome);
  return escapeHtml(nome.slice(0, i))
    + "<mark>" + escapeHtml(nome.slice(i, i + q.length)) + "</mark>"
    + escapeHtml(nome.slice(i + q.length));
}

function compact(texto) {
  return normalizar(texto).replace(/[^a-z0-9]+/g, "");
}

function textoBusca(cliente) {
  return [
    cliente.nome, hostSite(cliente.site), digitos(cliente.cnpj), digitos(cliente.telefone)
  ].filter(Boolean).join(" ");
}

function montarLink(link) {
  const url = urlSegura(link.url);
  if (!url) return "";

  const sistema = SISTEMAS[link.tipo];
  const classe = sistema ? ` sys-${link.tipo}` : "";
  const icone = link.icone || (sistema && sistema.icone) || "fa-link";
  const rotulo = link.rotulo || (sistema && sistema.rotulo) || "Link";

  return `<a class="sys-link${classe}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">`
    + `<i class="fa-solid ${escapeHtml(icone)}"></i>${escapeHtml(rotulo)}</a>`;
}

function montarCard(cliente) {
  const card = document.createElement("article");
  card.className = "cliente-card";
  card.dataset.search = textoBusca(cliente);
  card.setAttribute("data-sr", "fade");

  const site = urlSegura(cliente.site);
  const tel = digitos(cliente.telefone);

  card.innerHTML = `
    <div class="cliente-top">
      <span class="cliente-badge">${escapeHtml(iniciais(cliente.nome))}</span>
      <div class="cliente-info">
        <h3 class="cliente-name">${escapeHtml(cliente.nome)}</h3>
      </div>
    </div>
    <div class="cliente-meta">
      ${site ? `<a href="${escapeHtml(site)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-globe"></i><span>${escapeHtml(hostSite(site))}</span></a>` : ""}
      ${tel ? `<a href="tel:+55${tel}"><i class="fa-solid fa-phone"></i><span>${escapeHtml(cliente.telefone)}</span></a>` : ""}
      ${cliente.cnpj ? `<span class="cliente-cnpj"><i class="fa-solid fa-id-card"></i><span>${escapeHtml(cliente.cnpj)}</span></span>` : ""}
    </div>
    <div class="cliente-links">${ordenarLinks(cliente.links).map(montarLink).join("")}</div>
  `;
  return card;
}

function renderizar(clientes) {
  const cards = [];
  const groups = [];
  let current = null;

  clientes.forEach((cliente) => {
    const card = montarCard(cliente);
    const letter = normalizar(cliente.nome.trim().charAt(0)).toUpperCase();

    if (!current || current.letter !== letter) {
      const sep = document.createElement("div");
      sep.className = "letter-sep";
      sep.innerHTML = '<span class="letter"></span><span class="line"></span><span class="letter-count"></span>';
      sep.querySelector(".letter").textContent = letter;
      grid.appendChild(sep);
      current = { letter, sep, cards: [] };
      groups.push(current);
    }

    // Entrada em cascata suave dentro de cada linha da grade.
    card.style.setProperty("--sr-stagger", (current.cards.length % 3) * 70 + "ms");
    card.dataset.nome = cliente.nome;
    grid.appendChild(card);
    current.cards.push(card);
    cards.push(card);
  });

  // Indice A-Z: pula direto para a letra.
  groups.forEach((g) => {
    g.sep.id = "letra-" + g.letter;
    const btn = document.createElement("a");
    btn.className = "letra-link";
    btn.href = "#letra-" + g.letter;
    btn.textContent = g.letter;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      if (btn.classList.contains("is-off")) return;
      g.sep.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    g.btn = btn;
    letras.appendChild(btn);
  });
  letras.hidden = groups.length < 2;

  function updateSeps() {
    groups.forEach((g) => {
      const visible = g.cards.filter((c) => !c.hidden).length;
      g.sep.hidden = visible === 0;
      g.btn.classList.toggle("is-off", visible === 0);
      g.btn.setAttribute("aria-disabled", visible === 0 ? "true" : "false");
      g.btn.tabIndex = visible === 0 ? -1 : 0;
      g.sep.querySelector(".letter-count").textContent = visible + (visible === 1 ? " cliente" : " clientes");
    });
  }

  function filter() {
    const raw = input.value.trim();
    const q = normalizar(raw);
    const qc = compact(raw);
    let visible = 0;

    cards.forEach((card) => {
      const hay = card.dataset.search;
      const match = !raw || normalizar(hay).includes(q) || (qc && compact(hay).includes(qc));
      card.hidden = !match;
      if (match) visible++;
      const nome = card.querySelector(".cliente-name");
      nome.innerHTML = destacar(card.dataset.nome, match && raw ? raw : "");
    });

    clear.hidden = !raw;

    count.textContent = visible;
    empty.hidden = visible !== 0;
    updateSeps();
  }

  total.textContent = clientes.length;
  input.addEventListener("input", filter);
  clear.addEventListener("click", () => {
    input.value = "";
    filter();
    input.focus();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) {
      input.value = "";
      filter();
    }
  });
  // Atalho "/" foca a busca (fora de campos de texto).
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
    e.preventDefault();
    input.focus();
  });
  filter();

  // Destaca no indice a letra que esta na tela.
  const toolbar = document.querySelector(".clientes-toolbar");
  let agendado = false;
  function letraAtual() {
    agendado = false;
    const limite = toolbar.getBoundingClientRect().bottom + 40;
    let atual = null;
    groups.forEach((g) => {
      if (!g.sep.hidden && g.sep.getBoundingClientRect().top <= limite) atual = g;
    });
    groups.forEach((g) => g.btn.classList.toggle("is-atual", g === atual));
    if (atual && letras.scrollWidth > letras.clientWidth) {
      const b = atual.btn;
      const alvo = b.offsetLeft - (letras.clientWidth - b.offsetWidth) / 2;
      if (Math.abs(letras.scrollLeft - alvo) > 4) letras.scrollLeft = alvo;
    }
  }
  window.addEventListener("scroll", () => {
    if (!agendado) { agendado = true; requestAnimationFrame(letraAtual); }
  }, { passive: true });
  input.addEventListener("input", letraAtual);
  letraAtual();

  // Sem o scroll-reveal novo (ex.: versao antiga em cache), mostra os cards
  // direto em vez de deixa-los invisiveis.
  if (window.srObserve) window.srObserve(grid);
  else grid.querySelectorAll("[data-sr]").forEach((el) => el.classList.add("sr-visible"));
}

carregarColecao("clientes", "data/clientes.json")
  .then(({ dados }) => {
    loading.hidden = true;
    renderizar(dados.filter((c) => c && c.nome).sort(compararNome));
  })
  .catch((err) => {
    console.error(err);
    loading.hidden = true;
    empty.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Não foi possível carregar os clientes. Tente novamente em instantes.';
    empty.hidden = false;
  });
