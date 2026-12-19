// Navegadores modernos: dados do Firebase (com fallback para data/clientes.json).
// A montagem da pagina fica em clientes-ui.js (ES5, compartilhado com o modo
// antigo clientes-legacy.js, usado pelo Chrome 49 / Windows XP).
// Carregado com <script type="module">: navegadores antigos ignoram este
// arquivo e usam o clientes-legacy.js. Se este arquivo falhar, a página
// mostra a mensagem "Não foi possível carregar os clientes".
import { carregarColecao } from "./firebase.js";
import { SISTEMAS } from "./cadastros.js";

carregarColecao("clientes", "data/clientes.json")
  .then(({ dados }) => {
    window.ClientesUI.iniciar(dados, SISTEMAS);
  })
  .catch((err) => {
    console.error(err);
    window.ClientesUI.erro();
  });
