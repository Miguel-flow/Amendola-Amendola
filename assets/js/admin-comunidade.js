// Aba "Comunidade" do painel: publicações e eventos da comunidade.html.
// O admin.js chama carregarComunidade() depois de confirmar o login.
import { db } from "./firebase.js";
import {
  collection, doc, getDocs, setDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { escapeHtml, urlSegura } from "./cadastros.js";
import { CANAIS, formatarData, agoraLocal } from "./comunidade-comum.js";

const $ = (id) => document.getElementById(id);

// Um documento do Firestore aceita no máximo 1 MB; a foto vai dentro dele.
const LIMITE_FOTO = 700000;

let posts = [];
let eventos = [];
let editando = null;
let foto = "";
let avisar = () => {};

const maisNovo = (a, b) => String(b.data).localeCompare(String(a.data));

function mensagem(err) {
  return String((err && err.code) || "").includes("permission-denied")
    ? "Sem permissão. Publique as novas regras do firestore.rules no console do Firebase."
    : (err && err.message) || "Erro inesperado.";
}

export async function carregarComunidade(avisarPainel) {
  avisar = avisarPainel;
  try {
    const [p, e] = await Promise.all([
      getDocs(collection(db, "comunidade_posts")),
      getDocs(collection(db, "comunidade_eventos"))
    ]);
    posts = p.docs.map((d) => ({ id: d.id, ...d.data() })).sort(maisNovo);
    eventos = e.docs.map((d) => ({ id: d.id, ...d.data() })).sort(maisNovo);
    $("erroComunidade").hidden = true;
  } catch (err) {
    console.error(err);
    $("erroComunidade").textContent = mensagem(err);
    $("erroComunidade").hidden = false;
  }
  render();
}

function item(dado, tipo, icone, meta) {
  return `
    <article class="admin-item">
      <span class="link-icon orange"><i class="fa-solid ${icone}"></i></span>
      <div class="admin-item-info">
        <strong>${escapeHtml(dado.titulo || String(dado.texto || "").slice(0, 70))}</strong>
        <span class="admin-item-meta">${escapeHtml(meta)}</span>
      </div>
      <div class="admin-item-acoes">
        <button type="button" class="btn-sec" data-editar-${tipo}="${escapeHtml(dado.id)}"><i class="fa-solid fa-pen"></i> Editar</button>
        <button type="button" class="btn-perigo" data-excluir-${tipo}="${escapeHtml(dado.id)}" aria-label="Excluir"><i class="fa-solid fa-trash"></i></button>
      </div>
    </article>`;
}

function render() {
  $("listaPosts").innerHTML = posts.length
    ? posts.map((p) => item(p, "post", p.fixado ? "fa-thumbtack" : (CANAIS[p.canal] || CANAIS.avisos).icone,
      `${(CANAIS[p.canal] || CANAIS.avisos).rotulo} · ${formatarData(p.data)}`)).join("")
    : '<p class="admin-vazio">Nenhuma publicação ainda.</p>';
  $("listaEventos").innerHTML = eventos.length
    ? eventos.map((e) => item(e, "evento", "fa-calendar-days", formatarData(e.data))).join("")
    : '<p class="admin-vazio">Nenhum evento ainda.</p>';
}

function mostrarErro(id, texto) {
  $(id).textContent = texto;
  $(id).hidden = !texto;
}

// ---------------------------------------------------------------- foto

// Reduz a foto no próprio navegador até caber no banco (JPEG, até 1280px).
async function reduzirFoto(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [lado, qualidade] of [[1280, 0.82], [1280, 0.65], [960, 0.65], [720, 0.6]]) {
      const escala = Math.min(1, lado / Math.max(img.width, img.height));
      const tela = document.createElement("canvas");
      tela.width = Math.round(img.width * escala);
      tela.height = Math.round(img.height * escala);
      const ctx = tela.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, tela.width, tela.height);
      ctx.drawImage(img, 0, 0, tela.width, tela.height);
      const saida = tela.toDataURL("image/jpeg", qualidade);
      if (saida.length <= LIMITE_FOTO) return saida;
    }
    throw new Error("Foto grande demais.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function mostrarFoto() {
  $("postPreviaBox").hidden = !foto;
  $("postPrevia").src = foto || "";
}

$("postFoto").addEventListener("change", async (ev) => {
  const arquivo = ev.target.files[0];
  if (!arquivo) return;
  mostrarErro("erroPost", "");
  try {
    foto = await reduzirFoto(arquivo);
    mostrarFoto();
  } catch (err) {
    console.error(err);
    mostrarErro("erroPost", "Não consegui usar essa imagem. Tente uma foto JPG ou PNG.");
  }
});

$("postTirarFoto").addEventListener("click", () => {
  foto = "";
  $("postFoto").value = "";
  mostrarFoto();
});

// ---------------------------------------------------------------- formulários

Object.entries(CANAIS).forEach(([valor, c]) => $("postCanal").add(new Option(c.rotulo, valor)));

function abrirPost(p = null) {
  editando = p;
  $("dlgPostTitulo").textContent = p ? "Editar publicação" : "Nova publicação";
  $("postTitulo").value = p ? p.titulo || "" : "";
  $("postTexto").value = p ? p.texto || "" : "";
  $("postCanal").value = p && CANAIS[p.canal] ? p.canal : "avisos";
  $("postData").value = p ? p.data : agoraLocal();
  $("postAutor").value = p ? p.autor || "" : "Amendola & Amendola";
  $("postAnexoNome").value = p ? p.anexoNome || "" : "";
  $("postAnexoUrl").value = p ? p.anexoUrl || "" : "";
  $("postFixado").checked = !!(p && p.fixado);
  $("postFoto").value = "";
  foto = p ? p.imagem || "" : "";
  mostrarFoto();
  mostrarErro("erroPost", "");
  $("dlgPost").showModal();
}

function abrirEvento(e = null) {
  editando = e;
  $("dlgEventoTitulo").textContent = e ? "Editar evento" : "Novo evento";
  $("evTitulo").value = e ? e.titulo || "" : "";
  $("evData").value = e ? e.data : "";
  $("evLocal").value = e ? e.local || "" : "";
  $("evLink").value = e ? e.link || "" : "";
  $("evDescricao").value = e ? e.descricao || "" : "";
  mostrarErro("erroEvento", "");
  $("dlgEvento").showModal();
}

async function gravar({ form, colecao, lista, dados, dialogo, erro }) {
  const botao = form.querySelector("[type=submit]");
  botao.disabled = true;
  try {
    const ref = editando ? doc(db, colecao, editando.id) : doc(collection(db, colecao));
    await setDoc(ref, dados);
    const novo = { id: ref.id, ...dados };
    const i = lista.findIndex((x) => x.id === ref.id);
    if (i >= 0) lista[i] = novo; else lista.push(novo);
    lista.sort(maisNovo);
    render();
    dialogo.close();
    avisar("Salvo. Já aparece na página Comunidade.");
  } catch (err) {
    console.error(err);
    mostrarErro(erro, mensagem(err));
  } finally {
    botao.disabled = false;
  }
}

$("formPost").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const texto = $("postTexto").value.trim();
  const data = $("postData").value;
  const anexoUrl = $("postAnexoUrl").value.trim();
  if (!texto) return mostrarErro("erroPost", "Escreva o texto da publicação.");
  if (!data) return mostrarErro("erroPost", "Informe a data.");
  if (anexoUrl && !urlSegura(anexoUrl, { relativa: true })) return mostrarErro("erroPost", "O link precisa começar com http:// ou https://");

  await gravar({
    form: ev.currentTarget, colecao: "comunidade_posts", lista: posts, dialogo: $("dlgPost"), erro: "erroPost",
    dados: {
      titulo: $("postTitulo").value.trim(),
      texto,
      canal: $("postCanal").value,
      data,
      autor: $("postAutor").value.trim(),
      anexoNome: $("postAnexoNome").value.trim(),
      anexoUrl,
      imagem: foto,
      fixado: $("postFixado").checked
    }
  });
});

$("formEvento").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const titulo = $("evTitulo").value.trim();
  const data = $("evData").value;
  const link = $("evLink").value.trim();
  if (!titulo) return mostrarErro("erroEvento", "Informe o nome do evento.");
  if (!data) return mostrarErro("erroEvento", "Informe o dia e a hora.");
  if (link && !urlSegura(link)) return mostrarErro("erroEvento", "O link precisa começar com http:// ou https://");

  await gravar({
    form: ev.currentTarget, colecao: "comunidade_eventos", lista: eventos, dialogo: $("dlgEvento"), erro: "erroEvento",
    dados: { titulo, data, local: $("evLocal").value.trim(), link, descricao: $("evDescricao").value.trim() }
  });
});

async function excluir(colecao, lista, id) {
  const alvo = lista.find((x) => x.id === id);
  if (!alvo || !confirm(`Excluir "${alvo.titulo || "esta publicação"}"?\n\nEssa ação não pode ser desfeita.`)) return;
  try {
    await deleteDoc(doc(db, colecao, id));
    lista.splice(lista.indexOf(alvo), 1);
    render();
    avisar("Excluído.");
  } catch (err) {
    console.error(err);
    avisar(mensagem(err), "erro");
  }
}

$("btnNovoPost").addEventListener("click", () => abrirPost());
$("btnNovoEvento").addEventListener("click", () => abrirEvento());

$("abaComunidade").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.editarPost) abrirPost(posts.find((x) => x.id === d.editarPost));
  if (d.editarEvento) abrirEvento(eventos.find((x) => x.id === d.editarEvento));
  if (d.excluirPost) excluir("comunidade_posts", posts, d.excluirPost);
  if (d.excluirEvento) excluir("comunidade_eventos", eventos, d.excluirEvento);
});
