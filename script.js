/**
 * Espaço Vivência Psico - JavaScript
 * Handles: mobile navigation, theme toggle, scroll animations, FAQ accordion, form submission
 */

(() => {
  'use strict';

  // ==========================================================================
  // DOM Elements Cache
  // ==========================================================================
  const header = document.getElementById('header');
  const navToggle = document.querySelector('.nav__toggle');
  const navMenu = document.getElementById('nav-menu');
  const navLinks = document.querySelectorAll('.nav__link');
  const themeToggle = document.getElementById('theme-toggle');
  const contactForm = document.getElementById('contact-form');
  const yearSpan = document.getElementById('current-year');
  const faqItems = document.querySelectorAll('.faq__item');

  // ==========================================================================
  // Mobile Navigation
  // ==========================================================================
  function initMobileNav() {
    if (!navToggle || !navMenu) return;

    const setMenuState = (open) => {
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
      navMenu.classList.toggle('nav__menu--open', open);
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) navMenu.querySelector('a')?.focus();
    };

    navToggle.addEventListener('click', () => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      setMenuState(!isOpen);
    });

    navLinks.forEach(link => {
      link.addEventListener('click', () => {
        setMenuState(false);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (!navMenu.classList.contains('nav__menu--open')) return;

      if (e.key === 'Escape') {
        setMenuState(false);
        navToggle.focus();
      }

      if (e.key === 'Tab') {
        const focusable = [...navMenu.querySelectorAll('a[href]')];
        const first = focusable[0];
        const last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 768 && navMenu.classList.contains('nav__menu--open')) {
        setMenuState(false);
      }
    });
  }

  // ==========================================================================
  // Theme Toggle
  // ==========================================================================
  function initThemeToggle() {
    if (!themeToggle) return;

    const savedTheme = localStorage.getItem('theme') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

    const applyTheme = (theme) => {
      const isDark = theme === 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', isDark ? 'Ativar tema claro' : 'Ativar tema escuro');
    };

    applyTheme(savedTheme);

    themeToggle.addEventListener('click', () => {
      const currentTheme = document.documentElement.getAttribute('data-theme');
      const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
      applyTheme(newTheme);
      localStorage.setItem('theme', newTheme);
    });
  }

  // ==========================================================================
  // Header Scroll Effect
  // ==========================================================================
  function initHeaderScroll() {
    const threshold = 50;

    window.addEventListener('scroll', () => {
      const currentScroll = window.scrollY;

      if (currentScroll > threshold) {
        header.classList.add('header--scrolled');
      } else {
        header.classList.remove('header--scrolled');
      }
    }, { passive: true });
  }

  // ==========================================================================
  // Scroll Reveal Animations
  // ==========================================================================
  function initScrollReveal() {
    // Query after addRevealClasses() has run
    const revealElements = document.querySelectorAll('.reveal');

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealElements.forEach(el => el.classList.add('reveal--visible'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('reveal--visible');
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.1,
      rootMargin: '0px 0px -10% 0px'  // Trigger slightly before element enters viewport
    });

    revealElements.forEach(el => observer.observe(el));
  }

  // ==========================================================================
  // Smooth Scroll for Anchor Links
  // ==========================================================================
  function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function(e) {
        const targetId = this.getAttribute('href');
        if (targetId === '#') return;

        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          const headerHeight = header.offsetHeight;
          const targetPosition = target.getBoundingClientRect().top + window.scrollY - headerHeight;

          window.scrollTo({
            top: targetPosition,
            behavior: 'smooth'
          });

          history.pushState(null, '', targetId);
        }
      });
    });
  }

  // ==========================================================================
  // Active Navigation Link on Scroll
  // ==========================================================================
  function initActiveNav() {
    const sections = document.querySelectorAll('section[id]');
    const navLinksMap = {};

    navLinks.forEach(link => {
      const href = link.getAttribute('href');
      if (href && href.startsWith('#')) {
        navLinksMap[href] = link;
      }
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = '#' + entry.target.id;
          Object.values(navLinksMap).forEach(l => l.classList.remove('nav__link--active'));
          if (navLinksMap[id]) {
            navLinksMap[id].classList.add('nav__link--active');
          }
        }
      });
    }, {
      rootMargin: `-${header.offsetHeight}px 0px -66% 0px`,
      threshold: 0
    });

    sections.forEach(section => observer.observe(section));
  }

  // ==========================================================================
  // Interactive therapeutic approach diagram
  // ==========================================================================
  function initApproachDiagram() {
    const diagram = document.querySelector('.approach__diagram');
    const nodes = diagram?.querySelectorAll('.diagram__node');
    const methodCards = document.querySelectorAll('.method[data-approach]');
    const centerLabel = document.getElementById('diagram-center-label');
    const description = document.getElementById('diagram-description');
    if (!diagram || !nodes?.length || !centerLabel || !description) return;

    const defaultDescription = description.textContent;

    const resetDiagram = () => {
      nodes.forEach(node => node.classList.remove('diagram__node--active'));
      methodCards.forEach(card => card.classList.remove('method--active'));
      diagram.classList.remove('approach__diagram--active');
      centerLabel.textContent = 'Você';
      description.textContent = defaultDescription;
    };

    const activateNode = (node) => {
      nodes.forEach(item => item.classList.toggle('diagram__node--active', item === node));
      methodCards.forEach(card => card.classList.toggle('method--active', card.dataset.approach === node.dataset.approach));
      diagram.classList.add('approach__diagram--active');
      centerLabel.textContent = node.dataset.label;
      description.classList.add('diagram__description--changing');
      requestAnimationFrame(() => {
        description.textContent = node.dataset.description;
        description.classList.remove('diagram__description--changing');
      });
    };

    nodes.forEach(node => {
      node.addEventListener('pointerenter', () => activateNode(node));
      node.addEventListener('focus', () => activateNode(node));
      node.addEventListener('click', () => activateNode(node));
    });

    methodCards.forEach(card => {
      const matchingNode = Array.from(nodes).find(node => node.dataset.approach === card.dataset.approach);
      if (!matchingNode) return;

      card.addEventListener('pointerenter', () => activateNode(matchingNode));
      card.addEventListener('focus', () => activateNode(matchingNode));
      card.addEventListener('pointerleave', () => {
        if (!card.contains(document.activeElement)) resetDiagram();
      });
      card.addEventListener('blur', () => {
        if (!card.matches(':hover')) resetDiagram();
      });
    });

    diagram.addEventListener('pointerleave', () => {
      if (!diagram.contains(document.activeElement)) resetDiagram();
    });

    diagram.addEventListener('focusout', () => {
      requestAnimationFrame(() => {
        if (!diagram.contains(document.activeElement) && !diagram.matches(':hover')) resetDiagram();
      });
    });
  }

  // ==========================================================================
  // FAQ Accordion - Let native <details> handle it
  // ==========================================================================
  function initFaqAccordion() {
    // No JS needed - native <details>/<summary> works automatically
    // Just ensure keyboard accessibility
    faqItems.forEach(item => {
      const summary = item.querySelector('.faq__question');
      if (!summary) return;

      // Ensure proper ARIA
      summary.setAttribute('role', 'button');
      summary.setAttribute('aria-expanded', item.hasAttribute('open').toString());

      // Sync aria-expanded when toggled
      item.addEventListener('toggle', () => {
        summary.setAttribute('aria-expanded', item.hasAttribute('open').toString());
      });

      // Keyboard support is native for <summary>
    });
  }

  // ==========================================================================
  // Contact Form Handling
  // ==========================================================================
  function initContactForm() {
    if (!contactForm) return;

    const submitBtn = contactForm.querySelector('button[type="submit"]');
    const submitLabel = contactForm.querySelector('.form__submit-label');
    const phoneInput = contactForm.querySelector('#telefone');
    const messageInput = contactForm.querySelector('#mensagem');
    const messageCounter = contactForm.querySelector('#message-counter');
    const formStatus = contactForm.querySelector('#form-status');
    const whatsappContainer = contactForm.querySelector('#form-whatsapp');
    const whatsappLink = contactForm.querySelector('#form-whatsapp-link');

    const updateCounter = () => {
      if (messageInput && messageCounter) {
        messageCounter.textContent = `${messageInput.value.length}/300`;
      }
    };

    const setStatus = (message, type) => {
      if (!formStatus) return;
      formStatus.textContent = message;
      formStatus.className = `form__status form__status--${type}`;
      formStatus.hidden = false;
    };

    phoneInput?.addEventListener('input', () => {
      const digits = phoneInput.value.replace(/\D/g, '').slice(0, 11);
      let formatted = digits;
      if (digits.length > 2) formatted = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      if (digits.length > 6 && digits.length <= 10) formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
      if (digits.length > 10) formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
      phoneInput.value = formatted;
    });

    messageInput?.addEventListener('input', updateCounter);
    updateCounter();

    contactForm.querySelectorAll('input[required], select[required]').forEach(field => {
      field.addEventListener('invalid', () => field.setAttribute('aria-invalid', 'true'));
      field.addEventListener('input', () => {
        if (field.checkValidity()) field.removeAttribute('aria-invalid');
      });
      field.addEventListener('change', () => {
        if (field.checkValidity()) field.removeAttribute('aria-invalid');
      });
    });

    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (!submitBtn || !submitLabel) return;
      submitBtn.disabled = true;
      submitBtn.setAttribute('aria-busy', 'true');
      submitLabel.textContent = 'Enviando...';
      if (formStatus) formStatus.hidden = true;
      if (whatsappContainer) whatsappContainer.hidden = true;

      const formData = new FormData(contactForm);

      try {
        const response = await fetch(contactForm.action, {
          method: 'POST',
          body: formData,
          headers: { 'Accept': 'application/json' },
          signal: AbortSignal.timeout(15000)
        });

        const data = await response.json().catch(() => ({}));

        if (response.ok && data.success) {
          const successMessage = 'Solicitação enviada. Entrarei em contato para confirmar a disponibilidade.';
          setStatus(successMessage, 'success');
          if (data.whatsapp_url) {
            showToast(
              'Solicitação enviada! Clique abaixo para continuar no WhatsApp.',
              'success',
              { text: 'Continuar no WhatsApp', url: data.whatsapp_url }
            );
          } else {
            showToast(successMessage, 'success');
          }
          contactForm.reset();
          updateCounter();

          if (whatsappContainer && whatsappLink && data.whatsapp_url) {
            whatsappLink.href = data.whatsapp_url;
            whatsappContainer.hidden = false;
          }
        } else {
          throw new Error(data.detail || data.message || 'Erro no envio');
        }
      } catch (error) {
        const errorMessage = error.name === 'TimeoutError'
          ? 'O envio demorou mais que o esperado. Tente novamente ou use um contato direto.'
          : (error.message || 'Não foi possível enviar. Tente novamente ou use um contato direto.');
        setStatus(errorMessage, 'error');
        showToast(errorMessage, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.removeAttribute('aria-busy');
        submitLabel.textContent = 'Solicitar contato';
      }
    });
  }

  // ==========================================================================
  // Toast Notification System
  // ==========================================================================
  function showToast(message, type = 'info', action = null) {
    document.querySelectorAll('.toast').forEach(t => t.remove());

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

    const messageElement = document.createElement('span');
    messageElement.className = 'toast__message';
    messageElement.textContent = message;
    toast.appendChild(messageElement);

    if (action && action.url) {
      const actionLink = document.createElement('a');
      actionLink.href = action.url;
      actionLink.className = 'toast__action';
      actionLink.target = '_blank';
      actionLink.rel = 'noopener';
      actionLink.textContent = action.text || 'Continuar no WhatsApp';
      toast.appendChild(actionLink);
    }

    const closeButton = document.createElement('button');
    closeButton.className = 'toast__close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Fechar');
    closeButton.textContent = '×';
    toast.appendChild(closeButton);

    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('toast--visible'));

    const dismissTimer = setTimeout(() => dismissToast(toast), 8000);

    closeButton.addEventListener('click', () => {
      clearTimeout(dismissTimer);
      dismissToast(toast);
    });
  }

  function dismissToast(toast) {
      toast.classList.remove('toast--visible');
      toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    }

  // ==========================================================================
  // Current Year in Footer
  // ==========================================================================
  function updateYear() {
    if (yearSpan) {
      yearSpan.textContent = new Date().getFullYear();
    }
  }

  // ==========================================================================
  // Add Reveal Classes
  // ==========================================================================
  function addRevealClasses() {
    // Sections (except hero)
    document.querySelectorAll('section:not(.hero)').forEach((section, index) => {
      section.classList.add('reveal');
      section.classList.add(`reveal-delay-${Math.min(index, 6)}`);
    });

    // Cards and other elements
    document.querySelectorAll('.specialty-card, .method, .process-card, .faq__item, .contact__method')
      .forEach((el, i) => {
        el.classList.add('reveal');
        el.classList.add(`reveal-delay-${(i % 6) + 1}`);
      });

    // About highlights
    document.querySelectorAll('.highlight').forEach((el, i) => {
      el.classList.add('reveal');
      el.classList.add(`reveal-delay-${(i % 3) + 1}`);
    });

    // Approach visual
    const approachVisual = document.querySelector('.approach__visual');
    if (approachVisual) {
      approachVisual.classList.add('reveal');
      approachVisual.classList.add('reveal-delay-2');
    }
  }

  // ==========================================================================
  // Initialize All
  // ==========================================================================
  function init() {
    initMobileNav();
    initThemeToggle();
    initHeaderScroll();
    addRevealClasses();        // Must run BEFORE initScrollReveal
    initScrollReveal();        // Now sees the .reveal elements
    initSmoothScroll();
    initActiveNav();
    initApproachDiagram();
    initFaqAccordion();
    initContactForm();
    updateYear();

  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
