// Regras compartilhadas entre as paginas publicas (clientes, links) e o
// painel admin. Mudou um sistema, categoria ou cor? Mude so aqui.

// Sistemas que aparecem como botões nos cartões de clientes.
// A chave da esquerda (flow, scpi...) é o "tipo" gravado no banco: NÃO
// mude uma chave existente, senão os links já cadastrados somem dos
// cartões. "rotulo" = texto do botão; "icone" = ícone do Font Awesome.
// A ORDEM aqui é a ordem dos botões nos cartões.
export const SISTEMAS = {
  flow:       { rotulo: "FlowDocs",      icone: "fa-file-signature" },
  integrador: { rotulo: "Integrador",    icone: "fa-plug" },
  scpi:       { rotulo: "SCPI 9",        icone: "fa-chart-line" },
  transp:     { rotulo: "Transparência", icone: "fa-magnifying-glass-chart" },
  portal:     { rotulo: "Serviços",      icone: "fa-headset" },
  iss:        { rotulo: "ISS",           icone: "fa-file-invoice-dollar" },
  sip:        { rotulo: "Holerite",      icone: "fa-money-check-dollar" },
  sia:        { rotulo: "SIAWeb",        icone: "fa-database" },
  trib:       { rotulo: "Tributos",      icone: "fa-landmark" }
};

// Abas/filtros da página links.html.
export const CATEGORIAS_LINK = {
  all:        { label: "Todos",      icon: "fa-border-all" },
  sistemas:   { label: "Sistemas",   icon: "fa-display" },
  documentos: { label: "Documentos", icon: "fa-folder-open" },
  interno:    { label: "Interno",    icon: "fa-building-user" },
  suporte:    { label: "Suporte",    icon: "fa-headset" }
};

// Cores disponíveis para os cartões da página links.html (as cores em
// si ficam no links.css).
export const CORES_LINK = {
  orange: "Laranja",
  teal:   "Verde-água",
  blue:   "Azul",
  slate:  "Grafite",
  green:  "Verde",
  red:    "Vermelho"
};

// Deixa o texto minúsculo e sem acentos (para a busca achar "agua" em "Água").
export function normalizar(texto) {
  return String(texto ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function slug(texto) {
  return normalizar(texto).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function digitos(texto) {
  return String(texto ?? "").replace(/\D/g, "");
}

// Proteção: impede que um texto do banco vire código HTML na página.
// Nunca remova o uso desta função ao mostrar dados cadastrados.
export function escapeHtml(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

// So deixa passar http(s) (e, se permitido, caminho relativo do proprio site).
// Barra esquemas como javascript: vindos do banco.
export function urlSegura(url, { relativa = false } = {}) {
  const valor = String(url ?? "").trim();
  if (!valor) return "";
  if (/^https?:\/\/[^\s]+$/i.test(valor)) return valor;
  if (relativa && !/^[a-z][a-z0-9+.-]*:/i.test(valor) && !valor.startsWith("//")) return valor;
  return "";
}

export function hostSite(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return String(url ?? ""); }
}

// "Aguas de Lindóia - SAAE" -> AL, "Arealva" -> AR
export function iniciais(nome) {
  const palavras = String(nome ?? "").split(" - ")[0].split(/\s+/)
    .filter((p) => p && !/^(de|da|do|dos|das|e)$/i.test(p));
  const letras = palavras.length > 1 ? palavras[0][0] + palavras[1][0] : (palavras[0] || "").slice(0, 2);
  return normalizar(letras).toUpperCase();
}

export function classeIcone(icone) {
  const valor = String(icone || "fa-link");
  return /\bfa-(brands|regular|solid)\b/.test(valor) ? valor : `fa-solid ${valor}`;
}

const ORDEM_SISTEMAS = Object.keys(SISTEMAS);

export function ordenarLinks(links) {
  const posicao = (tipo) => {
    const i = ORDEM_SISTEMAS.indexOf(tipo);
    return i === -1 ? ORDEM_SISTEMAS.length : i;
  };
  return [...(links || [])].sort((a, b) => posicao(a.tipo) - posicao(b.tipo));
}

export function compararNome(a, b) {
  return String(a.nome).localeCompare(String(b.nome), "pt-BR", { sensitivity: "base" });
}

// Formatadores: 12345678000199 -> 12.345.678/0001-99 e 17999998888 -> (17) 99999-8888.
export function formatarCnpj(valor) {
  const d = digitos(valor);
  return d.length === 14
    ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")
    : String(valor ?? "").trim();
}

export function formatarTelefone(valor) {
  const d = digitos(valor);
  if (d.length === 10) return d.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
  if (d.length === 11) return d.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
  return String(valor ?? "").trim();
}
