/* =========================================================
   Peu Drinks — Prévia premium · LB Code
   JS sem dependências.
   ========================================================= */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var WHATSAPP_NUMBER = '5531991783370';
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =======================================================
     1. RASTREAMENTO (PREPARADO, DESATIVADO)
     -------------------------------------------------------
     Nenhum script externo é carregado. Os eventos ficam
     apenas em window.dataLayer (array local).
     Para ativar GA4 / Meta Pixel: descomente os snippets no
     <head> do index.html e troque os flags abaixo para true.
     ======================================================= */
  var TRACKING_CONFIG = {
    ga4: false,        // envia também via gtag('event', ...) quando true e gtag existir
    metaPixel: false,  // envia também via fbq('trackCustom', ...) quando true e fbq existir
    debug: false       // loga os eventos no console
  };

  window.dataLayer = window.dataLayer || [];

  window.PeuTracking = {
    config: TRACKING_CONFIG,
    /**
     * Registra um evento de conversão estruturado.
     * @param {string} eventName  ex.: 'whatsapp_click', 'lead_submit', 'event_select', 'drink_filter'
     * @param {object} payload    dados adicionais
     */
    trackConversionEvent: function (eventName, payload) {
      var entry = Object.assign({
        event: eventName,
        event_time: new Date().toISOString(),
        page_path: location.pathname + location.hash
      }, payload || {});

      window.dataLayer.push(entry);

      if (TRACKING_CONFIG.ga4 && typeof window.gtag === 'function') {
        window.gtag('event', eventName, payload || {});
      }
      if (TRACKING_CONFIG.metaPixel && typeof window.fbq === 'function') {
        window.fbq('trackCustom', eventName, payload || {});
      }
      if (TRACKING_CONFIG.debug && window.console) {
        console.info('[PeuTracking]', entry);
      }
      return entry;
    }
  };
  var track = window.PeuTracking.trackConversionEvent;

  /* =======================================================
     2. PONTE DE LEADS (integração futura com o sistema LB Code)
     -------------------------------------------------------
     Hoje: monta o leadPayload e abre o WhatsApp.
     Futuro: com CRM_INTEGRATION.enabled = true e um endpoint
     definido, o mesmo payload também é enviado via POST (JSON)
     para o sistema de gestão da LB Code. Nada é enviado nesta prévia.
     ======================================================= */
  var CRM_INTEGRATION = {
    enabled: false,   // mantenha false na prévia
    endpoint: null,   // ex.: 'https://api.lbcode.example/peudrinks/leads' (definir na integração)
    headers: { 'Content-Type': 'application/json' },
    timeoutMs: 8000
  };

  function getUtmParams() {
    var params = new URLSearchParams(location.search);
    return {
      utm_source: params.get('utm_source') || null,
      utm_medium: params.get('utm_medium') || null,
      utm_campaign: params.get('utm_campaign') || null
    };
  }

  function formatDateBR(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso;
  }

  window.PeuLeadBridge = {
    config: CRM_INTEGRATION,

    /** Monta o objeto estruturado do lead a partir dos dados do formulário. */
    buildLeadPayload: function (data) {
      var utm = getUtmParams();
      return {
        nome: data.nome,
        tipo_evento: data.tipo_evento,
        data_evento: data.data_evento,            // ISO (AAAA-MM-DD)
        cidade: data.cidade,
        convidados: Number(data.convidados),
        informacoes: data.informacoes || '',
        utm_source: utm.utm_source,
        utm_medium: utm.utm_medium,
        utm_campaign: utm.utm_campaign,
        timestamp: new Date().toISOString(),
        origin: 'site_peudrinks_previa',
        page_url: location.href.split('#')[0],
        referrer: document.referrer || null,
        channel: 'whatsapp'
      };
    },

    /** Mensagem organizada para o WhatsApp. */
    buildWhatsAppMessage: function (lead) {
      var lines = [
        'Olá, Peu Drinks! Gostaria de um orçamento.',
        '',
        '• Nome: ' + lead.nome,
        '• Tipo de evento: ' + lead.tipo_evento,
        '• Data: ' + formatDateBR(lead.data_evento),
        '• Cidade: ' + lead.cidade,
        '• Convidados (estimativa): ' + lead.convidados
      ];
      if (lead.informacoes) {
        lines.push('• Informações adicionais: ' + lead.informacoes);
      }
      lines.push('', 'Enviado pelo site.');
      return lines.join('\n');
    },

    buildWhatsAppUrl: function (message) {
      return 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message);
    },

    /** Envio ao CRM — inativo enquanto CRM_INTEGRATION.enabled === false. */
    sendToCRM: function (lead) {
      if (!CRM_INTEGRATION.enabled || !CRM_INTEGRATION.endpoint) {
        return Promise.resolve({ skipped: true, reason: 'CRM_INTEGRATION desativado na prévia' });
      }
      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, CRM_INTEGRATION.timeoutMs) : null;
      return fetch(CRM_INTEGRATION.endpoint, {
        method: 'POST',
        headers: CRM_INTEGRATION.headers,
        body: JSON.stringify(lead),
        signal: controller ? controller.signal : undefined
      }).then(function (res) {
        if (timer) clearTimeout(timer);
        return { ok: res.ok, status: res.status };
      }).catch(function (err) {
        if (timer) clearTimeout(timer);
        return { ok: false, error: String(err) };
      });
    },

    /** Ponto único de envio. */
    submit: function (data) {
      var lead = this.buildLeadPayload(data);
      var message = this.buildWhatsAppMessage(lead);
      var url = this.buildWhatsAppUrl(message);
      this.lastLead = lead;
      this.sendToCRM(lead); // não bloqueia o WhatsApp
      return { lead: lead, message: message, url: url };
    }
  };

  /* =======================================================
     3. HEADER + MENU MOBILE
     ======================================================= */
  var header = document.querySelector('.site-header');
  var waFloat = document.querySelector('.wa-float');
  var footer = document.querySelector('.site-footer');

  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    header.classList.toggle('is-scrolled', y > 24);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var toggle = document.querySelector('.menu-toggle');
  var drawer = document.getElementById('mobile-menu');
  var lastFocus = null;

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('no-scroll', open);
    if ('inert' in drawer) drawer.inert = !open;
    if (open) {
      lastFocus = document.activeElement;
      var first = drawer.querySelector('a');
      if (first) setTimeout(function () { first.focus(); }, 60);
    } else if (lastFocus) {
      lastFocus.focus();
    }
  }
  if ('inert' in drawer) drawer.inert = true;
  toggle.addEventListener('click', function () {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });
  drawer.addEventListener('click', function (e) {
    if (e.target.closest('a')) { lastFocus = null; setMenu(false); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setMenu(false);
    // foco preso no drawer
    if (e.key === 'Tab' && drawer.classList.contains('is-open')) {
      var focusables = [toggle].concat(Array.prototype.slice.call(drawer.querySelectorAll('a')));
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 1080 && drawer.classList.contains('is-open')) setMenu(false);
  });

  // link ativo no menu
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.main-nav a'));
  if ('IntersectionObserver' in window && navLinks.length) {
    var navMap = {};
    navLinks.forEach(function (a) { navMap[a.getAttribute('href').slice(1)] = a; });
    var navObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && navMap[en.target.id]) {
          navLinks.forEach(function (a) { a.classList.remove('is-active'); });
          navMap[en.target.id].classList.add('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(navMap).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) navObs.observe(el);
    });
  }

  // esconder o botão flutuante sobre o formulário e o rodapé
  if ('IntersectionObserver' in window && waFloat) {
    var hideTargets = [document.getElementById('orcamento'), footer].filter(Boolean);
    var visibleSet = new Set();
    var waObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visibleSet.add(en.target); else visibleSet.delete(en.target);
      });
      waFloat.classList.toggle('is-hidden', visibleSet.size > 0);
    }, { threshold: 0.15 });
    hideTargets.forEach(function (t) { waObs.observe(t); });
  }

  /* =======================================================
     4. REVEAL ON SCROLL
     ======================================================= */
  var reveals = document.querySelectorAll('.reveal');
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          revObs.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { revObs.observe(el); });
  }

  /* =======================================================
     5. VÍDEOS — autoplay só quando visível; respeita
        prefers-reduced-motion
     ======================================================= */
  var videos = Array.prototype.slice.call(document.querySelectorAll('video.js-autoplay'));
  if (prefersReducedMotion) {
    videos.forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); v.setAttribute('controls', ''); });
  } else if ('IntersectionObserver' in window) {
    var vidObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting) {
          if (v.preload === 'none') v.preload = 'auto';
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.2 });
    videos.forEach(function (v) { v.muted = true; vidObs.observe(v); });
  }

  /* =======================================================
     6. EVENTOS → pré-seleção no formulário
     ======================================================= */
  var selectTipo = document.getElementById('f-tipo');
  document.querySelectorAll('[data-event]').forEach(function (link) {
    link.addEventListener('click', function () {
      var value = link.getAttribute('data-event');
      if (selectTipo) {
        selectTipo.value = value;
        selectTipo.dispatchEvent(new Event('change', { bubbles: true }));
        var field = selectTipo.closest('.field');
        field.classList.add('is-highlight');
        setTimeout(function () { field.classList.remove('is-highlight'); }, 2200);
      }
      track('event_select', { event_type: value, origin: 'secao_eventos' });
      // foca o primeiro campo após a rolagem
      setTimeout(function () {
        var nome = document.getElementById('f-nome');
        if (nome && !nome.value) nome.focus({ preventScroll: true });
      }, prefersReducedMotion ? 0 : 700);
    });
  });

  // CTAs genéricos
  document.querySelectorAll('[data-cta]').forEach(function (el) {
    el.addEventListener('click', function () {
      track('cta_click', { cta: el.getAttribute('data-cta') });
    });
  });

  // cliques de WhatsApp
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-track="whatsapp"]');
    if (a) track('whatsapp_click', { origin: a.getAttribute('data-origin') || 'desconhecido' });
  });

  /* =======================================================
     7. FILTRO DA CARTA DE DRINKS
     ======================================================= */
  var filters = Array.prototype.slice.call(document.querySelectorAll('.filter'));
  var drinks = Array.prototype.slice.call(document.querySelectorAll('.drink'));
  filters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var f = btn.getAttribute('data-filter');
      filters.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      drinks.forEach(function (d) {
        var show = f === 'todos' || d.getAttribute('data-cat') === f;
        d.classList.toggle('is-hidden', !show);
        d.classList.remove('is-entering');
        if (show && !prefersReducedMotion) {
          void d.offsetWidth; // reinicia a animação
          d.classList.add('is-entering');
        }
      });
      track('drink_filter', { filter: f });
    });
  });

  /* =======================================================
     8. LIGHTBOX DO PORTFÓLIO
     ======================================================= */
  var lb = document.getElementById('lightbox');
  var lbImg = lb.querySelector('.lb-img');
  var lbText = lb.querySelector('.lb-text');
  var lbCount = lb.querySelector('.lb-count');
  var lbClose = lb.querySelector('.lb-close');
  var items = Array.prototype.slice.call(document.querySelectorAll('.g-btn'));
  var current = 0;
  var lbOpener = null;

  function showItem(i) {
    current = (i + items.length) % items.length;
    var it = items[current];
    lbImg.classList.add('is-loading');
    lbImg.onload = function () { lbImg.classList.remove('is-loading'); };
    lbImg.src = it.getAttribute('data-full');
    lbImg.alt = it.getAttribute('data-caption') || '';
    lbText.textContent = it.getAttribute('data-caption') || '';
    lbCount.textContent = String(current + 1).padStart(2, '0') + ' / ' + String(items.length).padStart(2, '0');
  }
  function openLb(i) {
    lbOpener = document.activeElement;
    lb.hidden = false;
    document.body.classList.add('no-scroll');
    showItem(i);
    requestAnimationFrame(function () { lb.classList.add('is-open'); });
    lbClose.focus();
    track('portfolio_open', { index: i + 1 });
  }
  function closeLb() {
    lb.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
    setTimeout(function () { lb.hidden = true; lbImg.removeAttribute('src'); }, prefersReducedMotion ? 0 : 300);
    if (lbOpener) lbOpener.focus();
  }
  items.forEach(function (btn, i) {
    btn.addEventListener('click', function () { openLb(i); });
  });
  lbClose.addEventListener('click', closeLb);
  lb.querySelector('.lb-prev').addEventListener('click', function () { showItem(current - 1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { showItem(current + 1); });
  lb.addEventListener('click', function (e) {
    if (e.target === lb || e.target.classList.contains('lb-figure')) closeLb();
  });
  document.addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb();
    else if (e.key === 'ArrowLeft') showItem(current - 1);
    else if (e.key === 'ArrowRight') showItem(current + 1);
    else if (e.key === 'Tab') {
      var f = Array.prototype.slice.call(lb.querySelectorAll('button'));
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  // swipe
  var touchX = null, touchY = null;
  lb.addEventListener('touchstart', function (e) {
    touchX = e.changedTouches[0].clientX; touchY = e.changedTouches[0].clientY;
  }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (touchX === null) return;
    var dx = e.changedTouches[0].clientX - touchX;
    var dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) showItem(current + (dx < 0 ? 1 : -1));
    touchX = touchY = null;
  }, { passive: true });

  /* =======================================================
     9. FAQ — ACORDEÃO
     ======================================================= */
  document.querySelectorAll('.acc-trigger').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      var panel = document.getElementById(btn.getAttribute('aria-controls'));
      btn.setAttribute('aria-expanded', String(!open));
      panel.classList.toggle('is-open', !open);
      if (!open) track('faq_open', { question: btn.textContent.trim() });
    });
  });

  /* =======================================================
     10. FORMULÁRIO DE ORÇAMENTO
     ======================================================= */
  var form = document.getElementById('lead-form');
  var dateInput = document.getElementById('f-data');
  var success = document.getElementById('form-success');
  var preview = document.getElementById('form-preview');
  var confirmLink = document.getElementById('wa-confirm-link');

  function todayISO() {
    var d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  if (dateInput) dateInput.min = todayISO();

  var validators = {
    nome: function (v) {
      if (!v) return 'Informe seu nome.';
      if (v.length < 2) return 'O nome precisa ter pelo menos 2 letras.';
      return '';
    },
    tipo_evento: function (v) { return v ? '' : 'Selecione o tipo de evento.'; },
    data_evento: function (v) {
      if (!v) return 'Informe a data do evento.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Use uma data válida.';
      if (v < todayISO()) return 'A data do evento precisa ser hoje ou uma data futura.';
      return '';
    },
    cidade: function (v) { return v ? '' : 'Informe a cidade do evento.'; },
    convidados: function (v) {
      if (!v) return 'Informe a quantidade estimada de convidados.';
      var n = Number(v);
      if (!Number.isFinite(n) || n < 1 || Math.floor(n) !== n) return 'Use um número inteiro maior que zero.';
      if (n > 10000) return 'Confira a quantidade informada.';
      return '';
    }
  };

  function setError(input, msg) {
    var field = input.closest('.field');
    var err = document.getElementById(input.getAttribute('aria-describedby'));
    field.classList.toggle('has-error', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) err.textContent = msg;
  }

  function validateField(input) {
    var fn = validators[input.name];
    if (!fn) return true;
    var msg = fn(input.value.trim());
    setError(input, msg);
    return !msg;
  }

  if (form) {
    Object.keys(validators).forEach(function (name) {
      var input = form.elements[name];
      if (!input) return;
      input.addEventListener('blur', function () { if (input.value) validateField(input); });
      input.addEventListener('input', function () {
        if (input.closest('.field').classList.contains('has-error')) validateField(input);
      });
      input.addEventListener('change', function () {
        if (input.closest('.field').classList.contains('has-error')) validateField(input);
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstInvalid = null;
      Object.keys(validators).forEach(function (name) {
        var input = form.elements[name];
        if (!validateField(input) && !firstInvalid) firstInvalid = input;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        track('lead_validation_error', { field: firstInvalid.name });
        return;
      }

      var data = {
        nome: form.elements.nome.value.trim(),
        tipo_evento: form.elements.tipo_evento.value,
        data_evento: form.elements.data_evento.value,
        cidade: form.elements.cidade.value.trim(),
        convidados: form.elements.convidados.value.trim(),
        informacoes: form.elements.informacoes.value.trim()
      };

      var result = window.PeuLeadBridge.submit(data);

      confirmLink.href = result.url;
      preview.textContent = result.message;
      success.hidden = false;

      track('lead_submit', {
        event_type: result.lead.tipo_evento,
        guests: result.lead.convidados,
        city: result.lead.cidade,
        utm_source: result.lead.utm_source,
        utm_medium: result.lead.utm_medium,
        utm_campaign: result.lead.utm_campaign
      });
      track('whatsapp_click', { origin: 'formulario_orcamento' });

      window.open(result.url, '_blank', 'noopener');
      success.focus({ preventScroll: false });
    });
  }
})();
