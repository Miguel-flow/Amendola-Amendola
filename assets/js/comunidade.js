// Página comunidade.html: mostra as publicações e os eventos cadastrados no
// painel (aba "Comunidade"). Visitantes só leem; quem grava é o admin
// (ver firestore.rules).
import { db } from "./firebase.js";
import {
  collection, getDocs, query, orderBy, limit
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { escapeHtml, urlSegura, normalizar } from "./cadastros.js";
import { CANAIS, formatarData } from "./comunidade-comum.js";

const $ = (id) => document.getElementById(id);

let posts = [];
let eventos = [];
let canal = "todos";
let aba = "publicacoes";
let carregado = false;

// Texto digitado no painel: escapa o HTML e transforma endereços em links.
function textoRico(texto) {
  return escapeHtml(texto).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g,
    (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`);
}

// Aceita foto gravada no próprio banco (data:image) ou endereço http/relativo.
function imagemSegura(valor) {
  const v = String(valor || "");
  return /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(v) ? v : urlSegura(v, { relativa: true });
}

const canalDe = (item) => CANAIS[item.canal] ? item.canal : "avisos";

function filtrados(lista, campos) {
  const q = normalizar($("buscaCom").value.trim());
  return lista.filter((item) =>
    (canal === "todos" || canalDe(item) === canal)
    && (!q || normalizar(campos.map((c) => item[c]).join(" ")).includes(q)));
}

const vazio = (icone, titulo, texto) => `
  <div class="com-cartao com-vazio">
    <i class="fa-solid ${icone}"></i>
    <h3>${titulo}</h3>
    <p class="com-suave">${texto}</p>
  </div>`;

function htmlPost(p) {
  const c = CANAIS[canalDe(p)];
  const imagem = imagemSegura(p.imagem);
  const anexo = urlSegura(p.anexoUrl, { relativa: true });
  return `
    <article class="com-cartao com-post${p.fixado ? " fixado" : ""}" id="post-${escapeHtml(p.id)}">
      ${p.fixado ? '<span class="com-fixado"><i class="fa-solid fa-thumbtack"></i> Fixado</span>' : ""}
      <header>
        <img src="assets/img/logo-simbolo.png" alt="">
        <div>
          <strong>${escapeHtml(p.autor || "Amendola & Amendola")}</strong>
          <span class="com-suave">${escapeHtml(formatarData(p.data))}</span>
        </div>
        <span class="com-etiqueta"><i class="fa-solid ${c.icone}"></i> ${c.rotulo}</span>
      </header>
      ${p.titulo ? `<h3>${escapeHtml(p.titulo)}</h3>` : ""}
      <div class="com-texto">${textoRico(p.texto)}</div>
      ${imagem ? `<img class="com-foto" src="${escapeHtml(imagem)}" alt="" loading="lazy">` : ""}
      ${anexo ? `<a class="com-anexo" href="${escapeHtml(anexo)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-paperclip"></i> <span>${escapeHtml(p.anexoNome || "Abrir anexo")}</span></a>` : ""}
      <footer>
        <button type="button" class="com-copiar" data-copiar="${escapeHtml(p.id)}"><i class="fa-solid fa-link"></i> <span>Copiar link</span></button>
      </footer>
    </article>`;
}

function htmlEvento(e) {
  const d = new Date(e.data);
  const link = urlSegura(e.link);
  const lingua = document.documentElement.lang || "pt-BR";
  return `
    <article class="com-cartao com-evento${d < new Date() ? " passado" : ""}">
      <div class="com-dia"><b>${d.getDate()}</b><span>${escapeHtml(d.toLocaleString(lingua, { month: "short" }).replace(".", ""))}</span></div>
      <div class="com-evento-info">
        <h3>${escapeHtml(e.titulo)}</h3>
        <span class="com-suave">${escapeHtml(formatarData(e.data))}${e.local ? " · " + escapeHtml(e.local) : ""}</span>
        ${e.descricao ? `<div class="com-texto">${textoRico(e.descricao)}</div>` : ""}
        ${link ? `<a class="com-acao" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Participar <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ""}
      </div>
    </article>`;
}

function render() {
  if (!carregado) return;

  const lista = filtrados(posts, ["titulo", "texto", "anexoNome"]);
  $("abaPublicacoes").innerHTML = lista.length ? lista.map(htmlPost).join("")
    : posts.length ? vazio("fa-magnifying-glass", "Nada encontrado", "Tente outro canal ou outro termo.")
      : vazio("fa-comments", "Em breve, novidades por aqui", "As primeiras publicações da comunidade vão aparecer nesta página.");

  // Primeiro os que ainda vão acontecer (o mais próximo no topo), depois os passados.
  const agora = new Date();
  const evs = filtrados(eventos, ["titulo", "descricao", "local"]);
  const futuros = evs.filter((e) => new Date(e.data) >= agora);
  const passados = evs.filter((e) => new Date(e.data) < agora).reverse();
  $("abaEventos").innerHTML = evs.length ? [...futuros, ...passados].map(htmlEvento).join("")
    : vazio("fa-calendar-days", "Nenhum evento", "Treinamentos e reuniões marcados aparecem aqui.");

  const arquivos = lista.filter((p) => urlSegura(p.anexoUrl, { relativa: true }));
  $("abaArquivos").innerHTML = arquivos.length ? arquivos.map((p) => `
      <a class="com-cartao com-arquivo" href="${escapeHtml(urlSegura(p.anexoUrl, { relativa: true }))}" target="_blank" rel="noopener noreferrer">
        <i class="fa-solid fa-file-lines"></i>
        <span><strong>${escapeHtml(p.anexoNome || p.titulo || "Anexo")}</strong>
        <span class="com-suave">${escapeHtml(formatarData(p.data, { hora: false }))}</span></span>
        <i class="fa-solid fa-arrow-up-right-from-square"></i>
      </a>`).join("")
    : vazio("fa-paperclip", "Nenhum arquivo", "Manuais e links enviados nas publicações aparecem aqui.");

  const proximos = eventos.filter((e) => new Date(e.data) >= agora).slice(0, 3);
  $("proximosEventos").innerHTML = proximos.length ? proximos.map((e) => `
      <button type="button" class="com-proximo" data-ir="eventos">
        <strong>${escapeHtml(e.titulo)}</strong>
        <span class="com-suave">${escapeHtml(formatarData(e.data))}</span>
      </button>`).join("")
    : '<p class="com-suave">Nenhum evento marcado.</p>';
}

function renderCanais() {
  const todos = [["todos", { rotulo: "Todos os canais", icone: "fa-border-all" }], ...Object.entries(CANAIS)];
  $("listaCanais").innerHTML = todos.map(([chave, c]) => `
    <button type="button" class="com-canal${chave === canal ? " ativo" : ""}" data-canal="${chave}" aria-pressed="${chave === canal}">
      <i class="fa-solid ${c.icone}"></i> <span>${c.rotulo}</span>
    </button>`).join("");
}

function abrirAba(nome) {
  aba = nome;
  document.querySelectorAll("[data-aba]").forEach((b) => {
    b.classList.toggle("ativa", b.dataset.aba === aba);
    b.setAttribute("aria-selected", b.dataset.aba === aba);
  });
  $("abaPublicacoes").hidden = aba !== "publicacoes";
  $("abaEventos").hidden = aba !== "eventos";
  $("abaArquivos").hidden = aba !== "arquivos";
}

document.addEventListener("click", (ev) => {
  const botaoAba = ev.target.closest("[data-aba]");
  if (botaoAba) abrirAba(botaoAba.dataset.aba);

  const ir = ev.target.closest("[data-ir]");
  if (ir) {
    abrirAba(ir.dataset.ir);
    document.querySelector(".com-abas").scrollIntoView({ behavior: "smooth" });
  }

  const botaoCanal = ev.target.closest("[data-canal]");
  if (botaoCanal) {
    canal = botaoCanal.dataset.canal;
    renderCanais();
    render();
  }

  const copiar = ev.target.closest("[data-copiar]");
  if (copiar && navigator.clipboard) {
    const url = new URL(location.href);
    url.hash = `post-${copiar.dataset.copiar}`;
    navigator.clipboard.writeText(url.href).then(() => {
      const rotulo = copiar.querySelector("span");
      rotulo.textContent = "Link copiado";
      setTimeout(() => { rotulo.textContent = "Copiar link"; }, 1500);
    });
  }
});

$("buscaCom").addEventListener("input", render);

async function ler(nome, direcao) {
  const snap = await getDocs(query(collection(db, nome), orderBy("data", direcao), limit(100)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function iniciar() {
  renderCanais();
  // Cada lista é lida separada: se uma falhar, a outra ainda aparece.
  const [p, e] = await Promise.allSettled([ler("comunidade_posts", "desc"), ler("comunidade_eventos", "asc")]);
  if (p.status === "fulfilled") posts = p.value.sort((a, b) => Number(!!b.fixado) - Number(!!a.fixado));
  else console.warn("Publicações indisponíveis.", p.reason);
  if (e.status === "fulfilled") eventos = e.value;
  else console.warn("Eventos indisponíveis.", e.reason);

  carregado = true;
  $("estadoCom").hidden = true;
  render();

  // Link direto para uma publicação (comunidade#post-...).
  const alvo = location.hash.startsWith("#post-") && document.getElementById(location.hash.slice(1));
  if (alvo) alvo.scrollIntoView();
}

iniciar();
