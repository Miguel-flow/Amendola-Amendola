/* Pagina de clientes: monta grupos, cards, busca e indice A-Z.
 *
 * Escrito em ES5 puro (sem const/let, arrow, template string, modules) para
 * funcionar tambem no Chrome 49 do Windows XP. Quem carrega os dados chama
 * window.ClientesUI.iniciar(lista, sistemas):
 *   - clientes.js (module, navegadores modernos): Firebase com fallback json;
 *   - clientes-legacy.js (nomodule, navegadores antigos): data/clientes.json.
 * Animacoes sao so CSS; sem elas, busca, filtro e links funcionam igual.
 */
(function () {
  "use strict";

  // Copia de SISTEMAS em assets/js/cadastros.js (usada so no modo antigo;
  // o modo moderno passa a lista original de cadastros.js).
  // ATENÇÃO: se adicionar um sistema em cadastros.js, adicione aqui também,
    // senão no Windows XP / Chrome 49 o botão desse sistema não aparece.
  var SISTEMAS_PADRAO = {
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

  // Quantidade de colunas de cartões usada para calcular a animação em
    // cascata (os cartões de uma mesma linha entram juntos).
  var COLUNAS = 3;

  function texto(v) { return v === null || v === undefined ? "" : String(v); }

  function normalizar(v) {
    var s = texto(v).toLowerCase();
    if (s.normalize) s = s.normalize("NFD");
    return s.replace(/[̀-ͯ]/g, "");
  }

  function digitos(v) { return texto(v).replace(/\D/g, ""); }

  function compact(v) { return normalizar(v).replace(/[^a-z0-9]+/g, ""); }

  var MAPA_HTML = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeHtml(v) {
    return texto(v).replace(/[&<>"']/g, function (c) { return MAPA_HTML[c]; });
  }

  // So deixa passar http(s); barra esquemas como javascript: vindos do banco.
  function urlSegura(url) {
    var v = texto(url).replace(/^\s+|\s+$/g, "");
    return /^https?:\/\/[^\s]+$/i.test(v) ? v : "";
  }

  function hostSite(url) {
    var m = /^[a-z][a-z0-9+.-]*:\/\/([^\/?#:]+)/i.exec(texto(url));
    return m ? m[1].toLowerCase().replace(/^www\./, "") : texto(url);
  }

  // "Aguas de Lindóia - SAAE" -> AL, "Arealva" -> AR
  function iniciais(nome) {
    var partes = texto(nome).split(" - ")[0].split(/\s+/);
    var palavras = [];
    for (var i = 0; i < partes.length; i++) {
      if (partes[i] && !/^(de|da|do|dos|das|e)$/i.test(partes[i])) palavras.push(partes[i]);
    }
    var letras = palavras.length > 1
      ? palavras[0].charAt(0) + palavras[1].charAt(0)
      : (palavras[0] || "").slice(0, 2);
    return normalizar(letras).toUpperCase();
  }

  function ordenarLinks(links, sistemas) {
    var ordem = [];
    for (var k in sistemas) if (sistemas.hasOwnProperty(k)) ordem.push(k);
    function pos(t) { var i = ordem.indexOf(t); return i === -1 ? ordem.length : i; }
    var copia = (links || []).slice();
    // sort estavel: empata pela posicao original
    for (var j = 0; j < copia.length; j++) copia[j] = { l: copia[j], i: j };
    copia.sort(function (a, b) { return (pos(a.l && a.l.tipo) - pos(b.l && b.l.tipo)) || (a.i - b.i); });
    for (var n = 0; n < copia.length; n++) copia[n] = copia[n].l;
    return copia;
  }

  function compararNome(a, b) {
    try {
      return texto(a.nome).localeCompare(texto(b.nome), "pt-BR", { sensitivity: "base" });
    } catch (e) {
      var x = normalizar(a.nome), y = normalizar(b.nome);
      return x < y ? -1 : x > y ? 1 : 0;
    }
  }

  // Destaca no nome o trecho buscado (ignorando acentos).
  function destacar(nome, termo) {
    var q = normalizar(termo);
    var base = normalizar(nome);
    var i = q ? base.indexOf(q) : -1;
    if (i < 0 || base.length !== nome.length) return escapeHtml(nome);
    return escapeHtml(nome.slice(0, i))
      + "<mark>" + escapeHtml(nome.slice(i, i + q.length)) + "</mark>"
      + escapeHtml(nome.slice(i + q.length));
  }

  function textoBusca(c) {
    var partes = [c.nome, hostSite(c.site), digitos(c.cnpj), digitos(c.telefone)];
    var saida = [];
    for (var i = 0; i < partes.length; i++) if (partes[i]) saida.push(partes[i]);
    return saida.join(" ");
  }

  function forEach(lista, fn) {
    for (var i = 0; i < lista.length; i++) fn(lista[i], i);
  }

  function temClasse(el, c) { return (" " + el.className + " ").indexOf(" " + c + " ") > -1; }
  function classe(el, c, ligar) {
    if (el.classList) { if (ligar) el.classList.add(c); else el.classList.remove(c); return; }
    var tem = temClasse(el, c);
    if (ligar && !tem) el.className += " " + c;
    if (!ligar && tem) el.className = (" " + el.className + " ").replace(" " + c + " ", " ").replace(/^\s+|\s+$/g, "");
  }

  function montarLink(link, sistemas) {
    if (!link) return "";
    var url = urlSegura(link.url);
    if (!url) return "";
    var sis = sistemas[link.tipo];
    var cls = sis ? " sys-" + link.tipo : " sys-outro";
    var icone = link.icone || (sis && sis.icone) || "fa-link";
    var rotulo = link.rotulo || (sis && sis.rotulo) || "Link";
    return '<a class="sys-link' + escapeHtml(cls) + '" href="' + escapeHtml(url)
      + '" target="_blank" rel="noopener noreferrer">'
      + '<i class="fa-solid ' + escapeHtml(icone) + '"></i><span>' + escapeHtml(rotulo) + "</span></a>";
  }

  // Monta o HTML de um cartão de cliente (iniciais, nome, CNPJ, telefone,
    // site e botões dos sistemas). Todo texto vindo do banco passa por
    // escapeHtml (proteção); não remova essas chamadas.
  function montarCard(c, sistemas) {
    var card = document.createElement("article");
    card.className = "cliente-card";
    card.setAttribute("data-sr", "fade");

    var site = urlSegura(c.site);
    var tel = digitos(c.telefone);
    var meta = "";
    if (site) {
      meta += '<a class="cliente-dado" href="' + escapeHtml(site) + '" target="_blank" rel="noopener noreferrer">'
        + '<i class="fa-solid fa-globe"></i><span>' + escapeHtml(hostSite(site)) + "</span></a>";
    }
    if (tel) {
      meta += '<a class="cliente-dado" href="tel:+55' + tel + '"><i class="fa-solid fa-phone"></i><span>'
        + escapeHtml(c.telefone) + "</span></a>";
    }
    if (c.cnpj) {
      meta += '<span class="cliente-dado cliente-cnpj"><i class="fa-solid fa-id-card"></i><span>'
        + escapeHtml(c.cnpj) + "</span></span>";
    }

    var links = "";
    forEach(ordenarLinks(c.links, sistemas), function (l) { links += montarLink(l, sistemas); });

    card.innerHTML =
      '<div class="cliente-top">'
      + '<span class="cliente-badge">' + escapeHtml(iniciais(c.nome)) + "</span>"
      + '<h3 class="cliente-name">' + escapeHtml(c.nome) + "</h3>"
      + "</div>"
      + (meta ? '<div class="cliente-meta">' + meta + "</div>" : "")
      + (links ? '<div class="cliente-links">' + links + "</div>" : "");
    return card;
  }

  function rolarAte(el) {
    try { el.scrollIntoView({ behavior: "smooth", block: "start" }); }
    catch (e) { el.scrollIntoView(true); }
  }

  // Ponto de entrada: recebe a lista de clientes e monta a página.
    // Os ids abaixo (clienteSearch, clientesGrid, cliCount...) precisam existir
    // no clientes.html; se mudar um id lá, mude aqui também, senão a página
    // de clientes fica em branco.
  function iniciar(lista, sistemas) {
    sistemas = sistemas || SISTEMAS_PADRAO;

    var input = document.getElementById("clienteSearch");
    var grid = document.getElementById("clientesGrid");
    var count = document.getElementById("cliCount");
    var total = document.getElementById("cliTotal");
    var empty = document.getElementById("clientesEmpty");
    var loading = document.getElementById("clientesLoading");
    var clear = document.getElementById("clienteClear");
    var letras = document.getElementById("clientesLetras");
    var toolbar = document.querySelector(".clientes-toolbar");

    loading.hidden = true;

    var clientes = [];
    forEach(lista || [], function (c) { if (c && c.nome) clientes.push(c); });
    clientes.sort(compararNome);

    var cards = [];
    var groups = [];
    var atual = null;
    var frag = document.createDocumentFragment();

    forEach(clientes, function (c) {
      var card = montarCard(c, sistemas);
      var letra = normalizar(texto(c.nome).replace(/^\s+/, "").charAt(0)).toUpperCase();

      if (!atual || atual.letra !== letra) {
        var sep = document.createElement("div");
        sep.className = "letter-sep";
        sep.id = "letra-" + letra;
        sep.innerHTML = '<span class="letter"></span>'
          + '<h2 class="letter-titulo"><span class="letter-rotulo">Clientes iniciados com</span> '
          + '<span class="letter-aspas"></span></h2>'
          + '<span class="letter-count"></span>';
        sep.querySelector(".letter").appendChild(document.createTextNode(letra));
        sep.querySelector(".letter-aspas").appendChild(document.createTextNode("“" + letra + "”"));
        frag.appendChild(sep);
        atual = { letra: letra, sep: sep, cards: [], contador: sep.querySelector(".letter-count") };
        groups.push(atual);
      }

      card.cliNome = c.nome;
      card.cliBusca = textoBusca(c);
      card.cliBuscaNorm = normalizar(card.cliBusca);
      card.cliBuscaCompact = compact(card.cliBusca);
      card.cliNomeEl = card.querySelector(".cliente-name");
      card.cliVisivel = true;
      // Entrada em cascata dentro de cada linha (via classe; sem CSS var).
      card.className += " sr-d" + (atual.cards.length % COLUNAS);
      frag.appendChild(card);
      atual.cards.push(card);
      cards.push(card);
    });
    grid.appendChild(frag);

    // Indice A-Z: pula direto para a letra.
    forEach(groups, function (g) {
      var a = document.createElement("a");
      a.className = "letra-link";
      a.href = "#letra-" + g.letra;
      a.appendChild(document.createTextNode(g.letra));
      a.addEventListener("click", function (e) {
        e.preventDefault();
        if (temClasse(a, "is-off")) return;
        rolarAte(g.sep);
        marcar(g);
      });
      g.btn = a;
      letras.appendChild(a);
    });
    letras.hidden = groups.length < 2;

    function updateSeps() {
      forEach(groups, function (g) {
        var v = 0;
        forEach(g.cards, function (c) { if (c.cliVisivel) v++; });
        g.sep.hidden = v === 0;
        classe(g.btn, "is-off", v === 0);
        g.btn.setAttribute("aria-disabled", v === 0 ? "true" : "false");
        g.btn.tabIndex = v === 0 ? -1 : 0;
        g.contador.textContent = v + (v === 1 ? " cliente" : " clientes");
      });
    }

    var ultimoTermo = "";
    function filter() {
      var raw = input.value.replace(/^\s+|\s+$/g, "");
      var q = normalizar(raw);
      var qc = compact(raw);
      var visiveis = 0;
      var mudou = raw !== ultimoTermo;
      ultimoTermo = raw;

      forEach(cards, function (card) {
        var ok = !raw || card.cliBuscaNorm.indexOf(q) > -1 || (qc && card.cliBuscaCompact.indexOf(qc) > -1);
        var antes = card.cliVisivel;
        card.cliVisivel = !!ok;
        card.hidden = !ok;
        if (ok) visiveis++;
        // Transicao suave so para quem reaparece durante a filtragem.
        if (ok && !antes && mudou) {
          classe(card, "cli-entrando", false);
          void card.offsetWidth;
          classe(card, "cli-entrando", true);
        }
        card.cliNomeEl.innerHTML = destacar(card.cliNome, ok && raw ? raw : "");
      });

      clear.hidden = !raw;
      count.textContent = visiveis;
      empty.hidden = visiveis !== 0;
      updateSeps();
      agendar();
    }

    total.textContent = clientes.length;
    input.addEventListener("input", filter);
    // IE/Chromes muito antigos sem evento input em alguns casos
    input.addEventListener("keyup", function () { if (input.value.replace(/^\s+|\s+$/g, "") !== ultimoTermo) filter(); });
    clear.addEventListener("click", function () {
      input.value = "";
      filter();
      input.focus();
    });
    input.addEventListener("keydown", function (e) {
      if ((e.key === "Escape" || e.keyCode === 27) && input.value) {
        input.value = "";
        filter();
      }
    });
    // Atalho "/" foca a busca (fora de campos de texto).
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      var alvo = e.target;
      if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
      e.preventDefault();
      input.focus();
    });

    // Destaca no indice a letra que esta na tela.
    var travado = null;
    function marcar(g) {
      travado = g;
      setTimeout(function () { travado = null; }, 900);
      aplicar(g);
    }
    function aplicar(g) {
      forEach(groups, function (x) { classe(x.btn, "is-atual", x === g); });
      if (g && letras.scrollWidth > letras.clientWidth) {
        var alvo = g.btn.offsetLeft - (letras.clientWidth - g.btn.offsetWidth) / 2;
        if (Math.abs(letras.scrollLeft - alvo) > 4) letras.scrollLeft = alvo;
      }
    }
    var pendente = false;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 50); };
    function letraAtual() {
      pendente = false;
      if (travado) return;
      var limite = toolbar.getBoundingClientRect().bottom + 40;
      var g = null;
      forEach(groups, function (x) {
        if (!x.sep.hidden && x.sep.getBoundingClientRect().top <= limite) g = x;
      });
      if (!g) {
        forEach(groups, function (x) { if (!g && !x.sep.hidden) g = x; });
      }
      aplicar(g);
    }
    function agendar() {
      if (!pendente) { pendente = true; raf(letraAtual); }
    }
    window.addEventListener("scroll", agendar);
    window.addEventListener("resize", agendar);

    filter();

    // Sem o scroll-reveal (ex.: navegador antigo), mostra os cards direto.
    if (window.srObserve) window.srObserve(grid);
    else forEach(grid.querySelectorAll("[data-sr]"), function (el) { classe(el, "sr-visible", true); });
  }

  // Mostra a mensagem de erro quando os dados não carregam.
  function erro() {
    var loading = document.getElementById("clientesLoading");
    var empty = document.getElementById("clientesEmpty");
    if (loading) loading.hidden = true;
    if (empty) {
      empty.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Não foi possível carregar os clientes. Tente novamente em instantes.';
      empty.hidden = false;
    }
  }

  // Deixa as funções disponíveis para clientes.js e clientes-legacy.js.
    // Não renomeie "ClientesUI": os dois arquivos chamam por esse nome.
  window.ClientesUI = { iniciar: iniciar, erro: erro, compararNome: compararNome };
})();
