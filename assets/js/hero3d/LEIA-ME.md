# Hero 3D da home (Three.js)

O site carrega só `assets/js/hero3d.min.js` (já pronto, não precisa compilar nada para publicar).

Esta pasta guarda o código-fonte:
- `main.js`: cena 3D (símbolo extrudado girando 360° a cada 15 s, plataforma com LED embutido e reflexo, ondas de pontos com linhas luminosas, efeitos laranja no fundo (halo atrás do símbolo, ondas de luz saindo da plataforma, partículas flutuantes e feixes de luz), bloom seletivo, entrada com GSAP).
- `logo-shape.js`: contorno do símbolo, vetorizado a partir de `assets/img/logo grande.png`.

Para alterar e gerar o `.min.js` de novo (precisa de Node.js):

    npm i three@0.187.0 gsap@3.15.1 esbuild
    npx esbuild assets/js/hero3d/main.js --bundle --minify --format=iife --target=es2019 --legal-comments=eof --outfile=assets/js/hero3d.min.js

Sem WebGL, o script carrega a versão 2D antiga (`assets/js/hero-3d.js`).
Com "reduzir movimento" ativado no sistema, mostra a cena 3D parada.
Para mudar a velocidade do giro, altere `TURN_SECONDS` no topo de `main.js`.
