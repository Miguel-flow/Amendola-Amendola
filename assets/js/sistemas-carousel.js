// =====================================================================
// sistemas-carousel.js = esteira de "Funcionalidades" nas páginas de cada
// sistema (sas, sia, sis, scpi...). Os cartões deslizam sozinhos para a
// esquerda; as setas avançam/voltam um cartão. A esteira para com o botão
// "Pausar", com o mouse em cima ou ao clicar num cartão.
// Como funciona: copia os cartões (clones) atrás dos originais e, quando
// chega ao fim do primeiro conjunto, volta ao começo sem a pessoa perceber.
// Velocidade: atributo data-carousel-speed na <section> (padrão 62 px por
// segundo). Se remover este arquivo: os cartões ficam parados, lado a lado.
// Usa sintaxe moderna (=>, crases): não roda no Chrome 49 / Windows XP
// (lá os cartões só ficam parados).
// =====================================================================
(function () {
  function createButton(direction) {
    const button = document.createElement("button");
    const isPrevious = direction === "prev";

    button.type = "button";
    button.className = `functionality-gallery-button gallery-${direction}`;
    button.setAttribute(isPrevious ? "data-carousel-prev" : "data-carousel-next", "");
    button.setAttribute("aria-label", isPrevious ? "Funcionalidade anterior" : "Próxima funcionalidade");
    button.innerHTML = `<i class="fa-solid fa-chevron-${isPrevious ? "left" : "right"}" aria-hidden="true"></i>`;

    return button;
  }

  // Prepara uma seção .functionalities: cria a "janela" (viewport), as setas
    // e os clones, e começa a animação.
  function setupCarousel(section) {
    if (section.dataset.carouselReady === "true") return;

    const track = section.querySelector(".functionalities-container");
    if (!track) return;

    section.dataset.carouselReady = "true";
    section.classList.add("functionality-gallery");
    track.classList.add("functionality-track");

    section.querySelectorAll(".functionality-gallery-controls, .functionality-gallery-dots").forEach((el) => el.remove());
    track.querySelectorAll('.functionality[aria-hidden="true"]').forEach((el) => el.remove());

    let viewport = section.querySelector(".functionality-gallery-viewport");
    if (!viewport) {
      viewport = document.createElement("div");
      viewport.className = "functionality-gallery-viewport";
      viewport.setAttribute("aria-label", "Galeria automatica de funcionalidades");
      track.parentNode.insertBefore(viewport, track);
      viewport.appendChild(track);
    }

    // Setas e botão de pausar ficam juntos, embaixo da esteira.
    const controls = document.createElement("div");
    controls.className = "functionality-controls";
    const previousButton = createButton("prev");
    const playButton = document.createElement("button");
    const nextButton = createButton("next");
    playButton.type = "button";
    playButton.className = "functionality-gallery-button gallery-play";
    playButton.innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i><span>Pausar</span>';
    controls.append(previousButton, playButton, nextButton);

    const originalCards = Array.from(track.children).filter((el) => el.classList.contains("functionality"));
    if (originalCards.length < 2) return;
    viewport.after(controls);

    let position = 0;
    let loopWidth = 0;
    let lastTime = null;
    let paused = false; // parada pelo botão ou por clique num cartão
    let hovering = false; // mouse em cima: para só enquanto estiver lá
    const speed = Number(section.dataset.carouselSpeed || 62);

    function appendCloneSet() {
      originalCards.forEach((card) => {
        const clone = card.cloneNode(true);
        clone.setAttribute("aria-hidden", "true");
        // Clones are never observed by scroll-reveal, so a copied data-sr
        // attribute would keep them stuck at opacity:0 and leave blank gaps
        // sliding through the loop. Strip it so clones are always visible.
        clone.removeAttribute("data-sr");
        clone.classList.add("sr-visible");
        track.appendChild(clone);
      });
    }

    function measureLoop() {
      const firstClone = track.children[originalCards.length];
      loopWidth = firstClone ? firstClone.offsetLeft : track.scrollWidth / 2;
    }

    function normalizePosition() {
      if (!loopWidth) return;
      while (position >= loopWidth) position -= loopWidth;
      while (position < 0) position += loopWidth;
    }

    function render() {
      track.style.transform = `translate3d(${-position}px, 0, 0)`;
    }

    function getStep() {
      const firstCard = track.querySelector(".functionality");
      if (!firstCard) return 320;

      const style = window.getComputedStyle(track);
      const gap = parseFloat(style.columnGap || style.gap || 0);
      return firstCard.getBoundingClientRect().width + gap;
    }

    function fillLoop() {
      appendCloneSet();
      measureLoop();
      ensureLoopFill();
    }

    function ensureLoopFill() {
      let guard = 0;
      while (track.scrollWidth < loopWidth + viewport.clientWidth + getStep() && guard < 6) {
        appendCloneSet();
        guard += 1;
      }
    }

    function moveManual(direction) {
      measureLoop();
      position += direction * getStep();
      normalizePosition();
      render();
      lastTime = null;
    }

    function clearSelection() {
      track.querySelectorAll(".functionality.is-selected").forEach((card) => card.classList.remove("is-selected"));
    }

    function setPaused(value) {
      paused = value;
      if (!paused) clearSelection();
      playButton.querySelector("i").className = `fa-solid fa-${paused ? "play" : "pause"}`;
      playButton.querySelector("span").textContent = paused ? "Continuar" : "Pausar";
    }

    // Clicar num cartão para a esteira e o destaca; clicar de novo solta.
    // Quem só está selecionando o texto para copiar não conta como clique.
    function selectCard(event) {
      const card = event.target.closest(".functionality");
      if (!card || String(window.getSelection())) return;
      if (card.classList.contains("is-selected")) {
        setPaused(false);
        return;
      }
      clearSelection();
      card.classList.add("is-selected");
      setPaused(true);
    }

    // Move a esteira a cada quadro da tela. O limite de 64 ms evita um "pulo"
        // grande quando a aba volta de segundo plano.
    function animate(time) {
      if (!loopWidth) measureLoop();
      if (lastTime === null) lastTime = time;

      const delta = Math.min(time - lastTime, 64);
      lastTime = time;
      if (!paused && !hovering) position += (speed * delta) / 1000;
      normalizePosition();
      render();

      window.requestAnimationFrame(animate);
    }

    previousButton.addEventListener("click", () => moveManual(-1));
    nextButton.addEventListener("click", () => moveManual(1));
    playButton.addEventListener("click", () => setPaused(!paused));
    track.addEventListener("click", selectCard);
    // Só para o mouse: no toque do celular o "hover" ficaria preso.
    viewport.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") hovering = true; });
    viewport.addEventListener("pointerleave", () => { hovering = false; });
    window.addEventListener("resize", () => {
      measureLoop();
      ensureLoopFill();
      measureLoop();
      normalizePosition();
      render();
    });

    window.requestAnimationFrame(() => {
      fillLoop();
      measureLoop();
      render();
      window.requestAnimationFrame(animate);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".page-sistema .functionalities").forEach(setupCarousel);
  });
})();
