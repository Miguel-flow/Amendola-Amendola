// Usado pela página comunidade.html e pelo painel (admin-comunidade.js).

// Canais da comunidade. A chave da esquerda é o que fica gravado no banco:
// NÃO mude uma chave existente. Para criar um canal, acrescente uma linha.
export const CANAIS = {
  avisos:       { rotulo: "Avisos",                 icone: "fa-bullhorn" },
  emunicipio:   { rotulo: "Atualizações e-Município", icone: "fa-mobile-screen-button" },
  sistemas:     { rotulo: "Sistemas",               icone: "fa-display" },
  treinamentos: { rotulo: "Treinamentos",           icone: "fa-graduation-cap" },
  dicas:        { rotulo: "Dicas",                  icone: "fa-lightbulb" }
};

// "2026-12-31T14:30" -> "31 de dezembro de 2026 às 14:30"
export function formatarData(valor, { hora = true } = {}) {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "";
  const lingua = document.documentElement.lang || "pt-BR";
  const opcoes = { day: "numeric", month: "long", year: "numeric" };
  if (hora) { opcoes.hour = "2-digit"; opcoes.minute = "2-digit"; }
  return d.toLocaleString(lingua, opcoes);
}

// Data e hora de agora no formato do campo <input type="datetime-local">.
export function agoraLocal() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}
