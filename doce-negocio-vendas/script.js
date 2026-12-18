/* ==========================================================================
   Doce Negócio — Página de vendas
   1. Meta Pixel (desativado enquanto META_PIXEL_ID estiver vazio)
   2. Abas da demonstração do app (acessíveis + preload discreto)
   3. Barra CTA fixa inteligente (somente mobile)
   4. CTAs de checkout: InitiateCheckout + aviso de modo prévia
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     1. META PIXEL
     ------------------------------------------------------------------------
     Preencher META_PIXEL_ID somente após a aprovação.
     Com o ID vazio, NENHUM script do Meta é carregado e nenhum evento dispara.
     O evento Purchase NÃO é disparado aqui: ele vem da integração nativa do
     checkout (Pixel + API de Conversões) após o pagamento aprovado.
     ------------------------------------------------------------------------ */
  const META_PIXEL_ID = ""; // Preencher após aprovação — NÃO dispara se vazio

  const PRODUCT = {
    content_name: "Doce Negocio",
    currency: "BRL",
    value: 27.0
  };

  const pixelEnabled = typeof META_PIXEL_ID === "string" && META_PIXEL_ID.trim() !== "";

  /** Carrega o código-base oficial do Meta Pixel e dispara o PageView. */
  function initMetaPixel() {
    if (!pixelEnabled) return;

    /* Código-base oficial do Meta Pixel */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0";
      n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");

    window.fbq("init", META_PIXEL_ID.trim());
    window.fbq("track", "PageView");
  }

  /**
   * Envia um evento padrão ao Pixel.
   * Sem ID configurado, apenas ignora (silenciosamente).
   */
  function trackEvent(eventName, params) {
    if (!pixelEnabled || typeof window.fbq !== "function") return;
    window.fbq("track", eventName, params || {});
  }

  /** ViewContent: 1× por sessão ao chegar na demonstração ou na oferta. */
  function setupViewContent() {
    const KEY = "dn_viewcontent_sent";
    const targets = ["#demonstracao", "#oferta"]
      .map(function (sel) { return document.querySelector(sel); })
      .filter(Boolean);

    if (!targets.length || !("IntersectionObserver" in window)) return;

    let sent = false;
    try { sent = sessionStorage.getItem(KEY) === "1"; } catch (e) { /* modo privado */ }
    if (sent) return;

    const io = new IntersectionObserver(function (entries) {
      const seen = entries.some(function (entry) { return entry.isIntersecting; });
      if (!seen) return;
      trackEvent("ViewContent", PRODUCT);
      try { sessionStorage.setItem(KEY, "1"); } catch (e) { /* ignora */ }
      io.disconnect();
    }, { threshold: 0.25 });

    targets.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------------
     2. ABAS DA DEMONSTRAÇÃO
     Padrão WAI-ARIA Tabs: setas ←/→ (e ↑/↓), Home e End; ativação automática.
     ------------------------------------------------------------------------ */
  function setupDemoTabs() {
    const root = document.querySelector("[data-demo]");
    if (!root) return;

    const tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    const panels = tabs.map(function (tab) {
      return document.getElementById(tab.getAttribute("aria-controls"));
    });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /** Pré-carrega a imagem de um painel (sem exibir). */
    function preloadPanel(panel) {
      if (!panel || panel.dataset.preloaded) return;
      const img = panel.querySelector("img");
      if (!img) return;
      panel.dataset.preloaded = "1";
      const pre = new Image();
      pre.decoding = "async";
      pre.src = img.currentSrc || img.src;
    }

    function selectTab(index, moveFocus) {
      const currentIndex = tabs.findIndex(function (t) {
        return t.getAttribute("aria-selected") === "true";
      });
      if (index === currentIndex) {
        if (moveFocus) tabs[index].focus();
        return;
      }

      tabs.forEach(function (tab, i) {
        const active = i === index;
        const panel = panels[i];
        tab.setAttribute("aria-selected", active ? "true" : "false");
        tab.tabIndex = active ? 0 : -1;
        if (!panel) return;

        if (active) {
          const img = panel.querySelector("img");
          if (img) img.loading = "eager"; // garante carga imediata ao exibir
          panel.hidden = false;
          panel.classList.add("is-active");
          if (!reduceMotion) {
            panel.classList.remove("is-entering");
            void panel.offsetWidth; // reinicia a animação
            panel.classList.add("is-entering");
          }
        } else {
          panel.hidden = true;
          panel.classList.remove("is-active", "is-entering");
        }
      });

      if (moveFocus) tabs[index].focus();

      // Mantém a aba visível na rolagem horizontal (mobile)
      const list = tabs[index].parentElement;
      if (list && list.scrollWidth > list.clientWidth) {
        const tab = tabs[index];
        const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
        list.scrollTo({ left: Math.max(0, left), behavior: reduceMotion ? "auto" : "smooth" });
      }

      // Antecipa a próxima tela
      preloadPanel(panels[(index + 1) % panels.length]);
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { selectTab(i, false); });

      // Pré-carrega ao apontar/focar (intenção de clique)
      tab.addEventListener("pointerenter", function () { preloadPanel(panels[i]); }, { passive: true });
      tab.addEventListener("focus", function () { preloadPanel(panels[i]); });

      tab.addEventListener("keydown", function (event) {
        let next = null;
        switch (event.key) {
          case "ArrowRight":
          case "ArrowDown":
            next = (i + 1) % tabs.length; break;
          case "ArrowLeft":
          case "ArrowUp":
            next = (i - 1 + tabs.length) % tabs.length; break;
          case "Home":
            next = 0; break;
          case "End":
            next = tabs.length - 1; break;
          default:
            return;
        }
        event.preventDefault();
        selectTab(next, true);
      });
    });

    // Orientação das abas acompanha o layout (vertical no desktop)
    const desktop = window.matchMedia("(min-width: 900px)");
    const tablist = root.querySelector('[role="tablist"]');
    function syncOrientation() {
      if (tablist) tablist.setAttribute("aria-orientation", desktop.matches ? "vertical" : "horizontal");
    }
    syncOrientation();
    if (desktop.addEventListener) desktop.addEventListener("change", syncOrientation);

    // Preload discreto de todas as telas quando a seção se aproxima e o navegador está ocioso
    const idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 600); };
    function preloadAll() { idle(function () { panels.forEach(preloadPanel); }); }

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          preloadAll();
          io.disconnect();
        }
      }, { rootMargin: "600px 0px" });
      io.observe(root);
    } else {
      window.addEventListener("load", preloadAll);
    }
  }

  /* ------------------------------------------------------------------------
     3. BARRA CTA FIXA (MOBILE)
     Aparece depois que o hero sai da tela e some quando a #oferta está visível.
     A exibição só no mobile é controlada pelo CSS (display: none ≥ 900px).
     ------------------------------------------------------------------------ */
  function setupStickyCta() {
    const bar = document.querySelector("[data-sticky-cta]");
    const hero = document.getElementById("hero");
    const offer = document.getElementById("oferta");
    if (!bar || !hero || !("IntersectionObserver" in window)) return;

    const link = bar.querySelector("a");
    const state = { heroVisible: true, offerVisible: false };

    function render() {
      const show = !state.heroVisible && !state.offerVisible;
      bar.classList.toggle("is-visible", show);
      bar.setAttribute("aria-hidden", show ? "false" : "true");
      if (link) link.tabIndex = show ? 0 : -1;
    }

    new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { state.heroVisible = entry.isIntersecting; });
      render();
    }, { threshold: 0, rootMargin: "-40% 0px 0px 0px" }).observe(hero);

    if (offer) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { state.offerVisible = entry.isIntersecting; });
        render();
      }, { threshold: 0 }).observe(offer);
    }
  }

  /* ------------------------------------------------------------------------
     4. CTAs DE CHECKOUT
     - InitiateCheckout em qualquer [data-checkout-cta]
     - Enquanto o href for "#checkout-link" (prévia), mostra aviso amigável
       e não altera a URL nem a posição da página.
     ------------------------------------------------------------------------ */
  const PREVIEW_HREF = "#checkout-link";
  let toastTimer = null;

  function showPreviewToast() {
    const toast = document.querySelector("[data-toast]");
    if (!toast) return;

    toast.hidden = false;
    // força reflow para a transição de entrada
    void toast.offsetWidth;
    toast.classList.add("is-visible");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4200);
  }

  function hideToast() {
    const toast = document.querySelector("[data-toast]");
    if (!toast || toast.hidden) return;
    toast.classList.remove("is-visible");
    clearTimeout(toastTimer);
    setTimeout(function () {
      if (!toast.classList.contains("is-visible")) toast.hidden = true;
    }, 320);
  }

  function setupCheckoutCtas() {
    document.addEventListener("click", function (event) {
      const cta = event.target.closest("[data-checkout-cta]");
      if (cta) {
        trackEvent("InitiateCheckout", {
          currency: PRODUCT.currency,
          value: PRODUCT.value,
          content_name: PRODUCT.content_name,
          cta_position: cta.getAttribute("data-checkout-cta")
        });
      }

      const previewLink = event.target.closest('a[href="' + PREVIEW_HREF + '"]');
      if (previewLink) {
        event.preventDefault();
        showPreviewToast();
      }
    });

    const closeBtn = document.querySelector("[data-toast-close]");
    if (closeBtn) closeBtn.addEventListener("click", hideToast);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") hideToast();
    });
  }

  /* ------------------------------------------------------------------------
     Inicialização
     ------------------------------------------------------------------------ */
  function init() {
    initMetaPixel();
    setupViewContent();
    setupDemoTabs();
    setupStickyCta();
    setupCheckoutCtas();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
