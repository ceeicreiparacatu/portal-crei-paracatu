/**
 * ============================================================================
 * CREI PARACATU — Script Principal (CMS Dinâmico, Blocos Visuais, A11y & UI)
 * ============================================================================
 */

(function () {
  "use strict";

  let DATA = window.CREI_DATA || {};
  let INST = DATA.instituicao || {};
  let isPreviewDraft = false;

  function getCurrentPage() {
    const path = window.location.pathname.split("/").pop();
    return path && path.endsWith(".html") ? path : "index.html";
  }

  function normalize(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function escHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function extractYouTubeId(input) {
    if (!input) return "";
    const clean = String(input).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
    const m = clean.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : clean;
  }

  function toDrivePreviewUrl(url) {
    if (!url) return "";
    const m = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
    return url;
  }

  // Toast
  function showToast(msg) {
    let toast = document.getElementById("crei-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "crei-toast";
      toast.className = "toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("is-visible");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }
  window.creiToast = showToast;

  window.copyText = function (text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showToast((label || "Texto") + " copiado: " + text);
      }).catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  };

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast((label || "Texto") + " copiado!");
    } catch (e) {
      showToast("Não foi possível copiar automaticamente.");
    }
    document.body.removeChild(ta);
  }

  // =========================================================================
  // 0. Carregamento Dinâmico do CMS (site-content.json + Pré-visualização)
  // =========================================================================
  async function loadSiteContent() {
    // 1) Em hospedagem web (http/https), busca a versão mais recente publicada
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const res = await fetch("assets/js/site-content.json?v=" + Date.now(), { cache: "no-store" });
        if (res.ok) {
          const remote = await res.json();
          if (remote && typeof remote === "object") {
            DATA = remote;
            window.CREI_DATA = DATA;
          }
        }
      } catch (err) {
        // Mantém fallback de data.js silenciosamente
      }
    }

    // 2) Se o administrador ativou o modo de pré-visualização de rascunho no painel
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("preview") === "0") {
      localStorage.removeItem("crei_admin_preview_active");
    } else if (urlParams.get("preview") === "1") {
      localStorage.setItem("crei_admin_preview_active", "1");
    }

    if (localStorage.getItem("crei_admin_preview_active") === "1") {
      try {
        const rawDraft = localStorage.getItem("crei_admin_draft");
        if (rawDraft) {
          DATA = JSON.parse(rawDraft);
          window.CREI_DATA = DATA;
          isPreviewDraft = true;
        }
      } catch (e) {
        // Ignora rascunho inválido
      }
    }

    INST = DATA.instituicao || {};
    applyDynamicTheme();
  }

  function applyDynamicTheme() {
    const tema = DATA.meta && DATA.meta.tema;
    if (!tema) return;
    const root = document.documentElement;
    if (tema.corPrimaria && /^#[0-9a-fA-F]{6}$/.test(tema.corPrimaria)) {
      root.style.setProperty("--brand-700", tema.corPrimaria);
    }
    if (tema.corDestaque && /^#[0-9a-fA-F]{6}$/.test(tema.corDestaque)) {
      root.style.setProperty("--accent-600", tema.corDestaque);
    }
  }

  // =========================================================================
  // 1. Injeção da Barra de Acessibilidade + Header + Footer + Modais
  // =========================================================================
  function injectChrome() {
    const page = getCurrentPage();
    const conceitosPages = ["conceitos-legislacoes.html", "marco-legal.html", "panorama-conceitual.html", "publicacoes-modelos.html"];
    const comunidadePages = ["comunidade.html", "recursos-didaticos.html", "tecnologias-assistivas.html", "boas-praticas.html"];

    const headerMount = document.getElementById("site-header-mount");
    if (headerMount) {
      const previewBanner = isPreviewDraft ? `
        <div class="cms-preview-bar" role="status">
          <span>Modo Pré-visualização de Rascunho (alterações ainda não publicadas)</span>
          <a href="admin.html">Voltar ao Painel Administrativo</a>
          <button type="button" id="exit-preview-btn">Sair da Prévia</button>
        </div>
      ` : "";

      headerMount.innerHTML = `
        ${previewBanner}
        <a href="#conteudo-principal" class="skip-link">Pular para o conteúdo principal</a>

        <div class="a11y-bar" role="region" aria-label="Barra de acessibilidade">
          <div class="container a11y-bar__inner">
            <div class="a11y-bar__meta">
              <span>${escHtml(INST.vinculo || "SRE Paracatu · Educação Inclusiva MG")}</span>
              <span aria-hidden="true">•</span>
              <span>Tel: ${escHtml(INST.telefoneFixo || "(38) 3671-6025")}</span>
            </div>
            <div class="a11y-bar__controls">
              <button type="button" class="a11y-btn" id="a11y-font-dec" title="Diminuir tamanho da fonte" aria-label="Diminuir fonte">A-</button>
              <button type="button" class="a11y-btn" id="a11y-font-reset" title="Tamanho padrão da fonte" aria-label="Fonte padrão">A</button>
              <button type="button" class="a11y-btn" id="a11y-font-inc" title="Aumentar tamanho da fonte" aria-label="Aumentar fonte">A+</button>
              <button type="button" class="a11y-btn" id="a11y-contrast" aria-pressed="false" title="Alternar alto contraste">Alto Contraste</button>
              <button type="button" class="a11y-btn" id="a11y-reading" aria-pressed="false" title="Espaçamento amigável para leitura e dislexia">Leitura Confortável</button>
              <button type="button" class="a11y-btn" id="a11y-theme" aria-pressed="false" title="Alternar tema claro/escuro">Tema Escuro</button>
            </div>
          </div>
        </div>

        <header class="site-header" id="site-header">
          <div class="container navbar">
            <a href="index.html" class="brand" aria-label="${escHtml(INST.nome || "CREI Paracatu")} - Página Inicial">
              <img src="assets/images/logo-crei.svg" alt="" class="brand__logo" width="42" height="42">
              <div class="brand__text">
                <span class="brand__title">${escHtml(INST.nome || "CREI Paracatu")}</span>
                <span class="brand__subtitle">${escHtml(INST.subtitulo || "Educação Inclusiva · SRE")}</span>
              </div>
            </a>

            <nav aria-label="Navegação principal">
              <ul class="nav-menu" id="nav-menu">
                <li class="nav-item">
                  <a href="index.html" class="nav-link ${page === "index.html" ? "is-active" : ""}">Início</a>
                </li>

                <li class="nav-item has-dropdown">
                  <button type="button" class="nav-link ${conceitosPages.includes(page) ? "is-active" : ""}" aria-expanded="false" aria-haspopup="true">
                    Conceitos e Legislações
                    <svg class="nav-link__chevron" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg>
                  </button>
                  <div class="nav-dropdown" role="menu">
                    <a href="conceitos-legislacoes.html" class="nav-dropdown__link ${page === "conceitos-legislacoes.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Visão Geral</span>
                      <span class="nav-dropdown__desc">Resumo das frentes normativas e conceituais</span>
                    </a>
                    <a href="marco-legal.html" class="nav-dropdown__link ${page === "marco-legal.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Marco Legal</span>
                      <span class="nav-dropdown__desc">Linha do tempo interativa das leis de inclusão</span>
                    </a>
                    <a href="panorama-conceitual.html" class="nav-dropdown__link ${page === "panorama-conceitual.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Panorama Conceitual</span>
                      <span class="nav-dropdown__desc">Glossário A–Z de termos e siglas da Educação Especial</span>
                    </a>
                    <a href="publicacoes-modelos.html" class="nav-dropdown__link ${page === "publicacoes-modelos.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Publicações e Modelos</span>
                      <span class="nav-dropdown__desc">Documentos, roteiros de PEI/PDI e guias práticos</span>
                    </a>
                  </div>
                </li>

                <li class="nav-item">
                  <a href="formacao-continuada.html" class="nav-link ${page === "formacao-continuada.html" ? "is-active" : ""}">Formação Continuada</a>
                </li>

                <li class="nav-item has-dropdown">
                  <button type="button" class="nav-link ${comunidadePages.includes(page) ? "is-active" : ""}" aria-expanded="false" aria-haspopup="true">
                    Comunidade
                    <svg class="nav-link__chevron" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg>
                  </button>
                  <div class="nav-dropdown" role="menu">
                    <a href="comunidade.html" class="nav-dropdown__link ${page === "comunidade.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Espaço Comunidade</span>
                      <span class="nav-dropdown__desc">Rede colaborativa de saberes e experiências</span>
                    </a>
                    <a href="recursos-didaticos.html" class="nav-dropdown__link ${page === "recursos-didaticos.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Recursos Didáticos (PNLD 2026)</span>
                      <span class="nav-dropdown__desc">Obras aprovadas por área do conhecimento</span>
                    </a>
                    <a href="tecnologias-assistivas.html" class="nav-dropdown__link ${page === "tecnologias-assistivas.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Tecnologias Assistivas</span>
                      <span class="nav-dropdown__desc">Pranchas em PDF e videoteca de CAA</span>
                    </a>
                    <a href="boas-praticas.html" class="nav-dropdown__link ${page === "boas-praticas.html" ? "is-active" : ""}" role="menuitem">
                      <span class="nav-dropdown__title">Boas Práticas</span>
                      <span class="nav-dropdown__desc">Experiências reais e inspiradoras nas escolas</span>
                    </a>
                  </div>
                </li>

                <li class="nav-item">
                  <a href="equipe-contato.html" class="nav-link ${page === "equipe-contato.html" ? "is-active" : ""}">Equipe e Contato</a>
                </li>
              </ul>
            </nav>

            <div class="nav-actions">
              <button type="button" class="search-trigger" id="open-search-btn" aria-label="Buscar no portal (Ctrl+K)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <span>Buscar</span>
                <kbd>Ctrl+K</kbd>
              </button>

              <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Abrir menu" aria-expanded="false" aria-controls="nav-menu">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
              </button>
            </div>
          </div>
        </header>
      `;

      document.getElementById("exit-preview-btn")?.addEventListener("click", () => {
        localStorage.removeItem("crei_admin_preview_active");
        window.location.href = page;
      });
    }

    const footerMount = document.getElementById("site-footer-mount");
    if (footerMount) {
      footerMount.innerHTML = `
        <footer class="site-footer">
          <div class="container">
            <div class="footer-grid">
              <div>
                <div class="brand" style="margin-bottom: 14px;">
                  <img src="assets/images/logo-crei.svg" alt="" class="brand__logo" width="40" height="40">
                  <div class="brand__text">
                    <span class="brand__title" style="color: #fff;">${escHtml(INST.nome || "CREI Paracatu")}</span>
                    <span class="brand__subtitle" style="color: #9BD1C8;">${escHtml(INST.nomeCompleto || "Centro de Referência em Educação Inclusiva")}</span>
                  </div>
                </div>
                <p style="color: rgba(255,255,255,0.78); font-size: 0.9rem; max-width: 36ch;">
                  Curadoria criteriosa de saberes, legislações, formações e ferramentas voltadas à construção de escolas acessíveis para todos os estudantes.
                </p>
              </div>

              <div>
                <h3 class="footer-title">Conceitos e Formação</h3>
                <ul class="footer-links">
                  <li><a href="marco-legal.html">Marco Legal</a></li>
                  <li><a href="panorama-conceitual.html">Panorama Conceitual</a></li>
                  <li><a href="publicacoes-modelos.html">Publicações e Modelos</a></li>
                  <li><a href="formacao-continuada.html">Formação Continuada</a></li>
                </ul>
              </div>

              <div>
                <h3 class="footer-title">Comunidade</h3>
                <ul class="footer-links">
                  <li><a href="comunidade.html">Espaço Comunidade</a></li>
                  <li><a href="recursos-didaticos.html">Recursos Didáticos (PNLD 2026)</a></li>
                  <li><a href="tecnologias-assistivas.html">Tecnologias Assistivas</a></li>
                  <li><a href="boas-praticas.html">Boas Práticas</a></li>
                </ul>
              </div>

              <div>
                <h3 class="footer-title">Atendimento e Localização</h3>
                <ul class="footer-contact-list">
                  <li>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4A261" stroke-width="2" style="flex-shrink:0;margin-top:2px" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                    <span><strong>${escHtml(INST.local || "Escola Estadual Antônio Carlos")}</strong><br>${escHtml(INST.endereco || "")}</span>
                  </li>
                  <li>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4A261" stroke-width="2" style="flex-shrink:0;margin-top:2px" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                    <span>Fixo: ${escHtml(INST.telefoneFixo || "")}<br>Celular: ${escHtml(INST.celular || "")}</span>
                  </li>
                  <li>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4A261" stroke-width="2" style="flex-shrink:0;margin-top:2px" aria-hidden="true"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                    <a href="mailto:${escHtml(INST.email || "")}">${escHtml(INST.email || "")}</a>
                  </li>
                </ul>
              </div>
            </div>

            <div class="footer-bottom">
              <span>© ${new Date().getFullYear()} ${escHtml(INST.nome || "CREI Paracatu")} · Superintendência Regional de Ensino de Paracatu (MG).</span>
              <span style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
                <span>Acessibilidade WCAG &amp; VLibras</span>
                <span aria-hidden="true">·</span>
                <a href="admin.html" style="color: #9BD1C8; font-weight: 600;">Área Administrativa</a>
              </span>
            </div>
          </div>
        </footer>
      `;
    }

    // Modal de Busca Global
    const searchModal = document.createElement("div");
    searchModal.id = "global-search-modal";
    searchModal.className = "modal-backdrop";
    searchModal.setAttribute("role", "dialog");
    searchModal.setAttribute("aria-modal", "true");
    searchModal.setAttribute("aria-label", "Busca global no portal CREI Paracatu");
    searchModal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-search-bar">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="search" id="global-search-input" placeholder="Buscar termos (AEE, PEI, TEA), leis, vídeos, PNLD, equipe..." autocomplete="off">
          <button type="button" class="modal-close" id="close-search-btn" aria-label="Fechar busca">✕</button>
        </div>
        <div class="search-results" id="global-search-results"></div>
      </div>
    `;
    document.body.appendChild(searchModal);

    // VLibras Oficial
    const vlibrasWrap = document.createElement("div");
    vlibrasWrap.setAttribute("vw", "");
    vlibrasWrap.className = "enabled";
    vlibrasWrap.innerHTML = `
      <div vw-access-button class="active"></div>
      <div vw-plugin-wrapper><div class="vw-plugin-top-wrapper"></div></div>
    `;
    document.body.appendChild(vlibrasWrap);
    const vlScript = document.createElement("script");
    vlScript.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
    vlScript.async = true;
    vlScript.onload = function () {
      if (window.VLibras && window.VLibras.Widget) {
        new window.VLibras.Widget("https://vlibras.gov.br/app");
      }
    };
    document.body.appendChild(vlScript);
  }

  // =========================================================================
  // 2. Controles de Acessibilidade Persistentes
  // =========================================================================
  function initAccessibility() {
    const html = document.documentElement;
    let fontScale = parseFloat(localStorage.getItem("crei_fontScale") || "1");
    let theme = localStorage.getItem("crei_theme") || "light";
    let contrast = localStorage.getItem("crei_contrast") || "normal";
    let reading = localStorage.getItem("crei_reading") || "normal";

    const btnContrast = document.getElementById("a11y-contrast");
    const btnTheme = document.getElementById("a11y-theme");
    const btnReading = document.getElementById("a11y-reading");

    function applyPrefs() {
      fontScale = Math.min(1.25, Math.max(0.88, Math.round(fontScale * 100) / 100));
      html.style.setProperty("--font-scale", fontScale);
      html.setAttribute("data-theme", theme);
      html.setAttribute("data-contrast", contrast);
      html.setAttribute("data-reading", reading);

      if (btnContrast) btnContrast.setAttribute("aria-pressed", String(contrast === "high"));
      if (btnTheme) {
        btnTheme.setAttribute("aria-pressed", String(theme === "dark"));
        btnTheme.textContent = theme === "dark" ? "Tema Claro" : "Tema Escuro";
      }
      if (btnReading) btnReading.setAttribute("aria-pressed", String(reading === "dyslexia"));

      localStorage.setItem("crei_fontScale", String(fontScale));
      localStorage.setItem("crei_theme", theme);
      localStorage.setItem("crei_contrast", contrast);
      localStorage.setItem("crei_reading", reading);
    }

    applyPrefs();

    document.getElementById("a11y-font-inc")?.addEventListener("click", () => { fontScale += 0.08; applyPrefs(); });
    document.getElementById("a11y-font-dec")?.addEventListener("click", () => { fontScale -= 0.08; applyPrefs(); });
    document.getElementById("a11y-font-reset")?.addEventListener("click", () => { fontScale = 1; applyPrefs(); });

    btnContrast?.addEventListener("click", () => {
      contrast = contrast === "high" ? "normal" : "high";
      applyPrefs();
    });

    btnTheme?.addEventListener("click", () => {
      contrast = "normal";
      theme = theme === "dark" ? "light" : "dark";
      applyPrefs();
    });

    btnReading?.addEventListener("click", () => {
      reading = reading === "dyslexia" ? "normal" : "dyslexia";
      applyPrefs();
    });
  }

  // =========================================================================
  // 3. Navegação Responsiva e Dropdowns
  // =========================================================================
  function initNavigation() {
    const header = document.getElementById("site-header");
    const menuBtn = document.getElementById("mobile-menu-btn");
    const navMenu = document.getElementById("nav-menu");

    window.addEventListener("scroll", () => {
      if (header) header.classList.toggle("is-scrolled", window.scrollY > 12);
    }, { passive: true });

    menuBtn?.addEventListener("click", () => {
      const open = navMenu.classList.toggle("is-open");
      document.body.classList.toggle("nav-open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    });

    document.querySelectorAll(".has-dropdown > button.nav-link").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        const item = btn.closest(".nav-item");
        const wasOpen = item.classList.contains("is-open");
        document.querySelectorAll(".nav-item.is-open").forEach((el) => {
          el.classList.remove("is-open");
          el.querySelector("button")?.setAttribute("aria-expanded", "false");
        });
        if (!wasOpen) {
          item.classList.add("is-open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".has-dropdown")) {
        document.querySelectorAll(".nav-item.is-open").forEach((el) => {
          el.classList.remove("is-open");
          el.querySelector("button")?.setAttribute("aria-expanded", "false");
        });
      }
    });
  }

  // =========================================================================
  // 4. Busca Global (Ctrl+K)
  // =========================================================================
  function initGlobalSearch() {
    const modal = document.getElementById("global-search-modal");
    const input = document.getElementById("global-search-input");
    const resultsEl = document.getElementById("global-search-results");
    const openBtn = document.getElementById("open-search-btn");
    const closeBtn = document.getElementById("close-search-btn");

    const index = [];
    (DATA.paginasBusca || []).forEach((p) => index.push(p));
    (DATA.cursos || []).forEach((c) => index.push({
      titulo: c.titulo,
      desc: c.objetivo || c.ementa || "",
      url: "formacao-continuada.html",
      categoria: "Curso"
    }));
    (DATA.glossario || []).forEach((g) => index.push({
      titulo: g.termo,
      desc: g.definicao,
      url: "panorama-conceitual.html?q=" + encodeURIComponent(g.termo),
      categoria: "Glossário"
    }));
    (DATA.marcoLegal || []).forEach((m) => index.push({
      titulo: `${m.ano} — ${m.titulo}`,
      desc: m.resumo,
      url: "marco-legal.html",
      categoria: "Marco Legal"
    }));
    (DATA.tecnologiasAssistivas?.videos || []).forEach((v) => index.push({
      titulo: v.titulo,
      desc: v.desc,
      url: "tecnologias-assistivas.html",
      categoria: "Vídeo TA"
    }));
    (DATA.pnld2026 || []).forEach((p) => index.push({
      titulo: `PNLD 2026 — ${p.area}`,
      desc: p.subtitulo,
      url: "recursos-didaticos.html",
      categoria: "PNLD 2026"
    }));
    (DATA.boasPraticas || []).forEach((b) => index.push({
      titulo: b.titulo,
      desc: b.resumo,
      url: "boas-praticas.html",
      categoria: "Boa Prática"
    }));
    [...(DATA.equipeCREI || []), ...(DATA.equipeSAI || [])].forEach((m) => index.push({
      titulo: m.nome,
      desc: `${m.cargo} · ${m.email}`,
      url: "equipe-contato.html",
      categoria: "Equipe"
    }));

    function renderResults(query) {
      const q = normalize(query.trim());
      const matches = q
        ? index.filter((item) => normalize(item.titulo + " " + item.desc + " " + item.categoria).includes(q)).slice(0, 12)
        : (DATA.paginasBusca || []).slice(0, 7);

      if (!matches.length) {
        resultsEl.innerHTML = `<p style="padding: 20px; text-align: center; color: var(--text-muted);">Nenhum resultado encontrado para "<strong>${escHtml(query)}</strong>". Tente termos como <em>AEE, PEI, PDI, Libras, PNLD</em> ou <em>Prancha</em>.</p>`;
        return;
      }

      resultsEl.innerHTML = matches.map((item) => `
        <a href="${escHtml(item.url)}" class="search-result-item">
          <div>
            <strong>${escHtml(item.titulo)}</strong>
            <span>${escHtml(item.desc.length > 110 ? item.desc.slice(0, 110) + "…" : item.desc)}</span>
          </div>
          <span class="badge badge--neutral" style="flex-shrink:0;">${escHtml(item.categoria)}</span>
        </a>
      `).join("");
    }

    function openModal() {
      modal.classList.add("is-open");
      renderResults(input.value);
      setTimeout(() => input.focus(), 40);
    }

    function closeModal() {
      modal.classList.remove("is-open");
    }

    openBtn?.addEventListener("click", openModal);
    closeBtn?.addEventListener("click", closeModal);
    modal?.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
    input?.addEventListener("input", () => renderResults(input.value));

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openModal();
      } else if (e.key === "Escape") {
        closeModal();
        const vModal = document.getElementById("video-modal");
        if (vModal && vModal.classList.contains("is-open")) {
          window.closeVideoModal && window.closeVideoModal();
        }
      }
    });
  }

  // =========================================================================
  // 5. Renderizador de Blocos Visuais Dinâmicos (Edição em Blocos do Admin)
  // =========================================================================
  function renderCustomBlocks() {
    const page = getCurrentPage();
    const blocos = (DATA.blocosPorPagina && DATA.blocosPorPagina[page]) || [];
    const visiveis = blocos.filter((b) => b && b.visivel !== false);
    if (!visiveis.length) return;

    let mount = document.getElementById("cms-blocks-mount");
    if (!mount) {
      const main = document.getElementById("conteudo-principal");
      if (!main) return;
      mount = document.createElement("div");
      mount.id = "cms-blocks-mount";
      main.appendChild(mount);
    }

    mount.innerHTML = visiveis.map((b) => {
      const altClass = b.fundoAlternado ? "cms-block-section--alt" : "";
      switch (b.tipo) {
        case "aviso":
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container">
                <div class="cms-notice ${b.estilo === "info" ? "cms-notice--info" : ""}">
                  <div>
                    ${b.selo ? `<span class="badge ${b.estilo === "info" ? "" : "badge--accent"}" style="margin-bottom:8px;">${escHtml(b.selo)}</span>` : ""}
                    <h2 style="font-size:1.45rem; margin-bottom:6px;">${escHtml(b.titulo)}</h2>
                    <p style="margin:0;">${escHtml(b.texto)}</p>
                  </div>
                  ${b.botaoTexto && b.botaoUrl ? `<a href="${escHtml(b.botaoUrl)}" ${b.botaoUrl.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""} class="btn btn--primary btn--sm">${escHtml(b.botaoTexto)}</a>` : ""}
                </div>
              </div>
            </section>
          `;

        case "texto": {
          const paragrafos = String(b.texto || "").split(/\n+/).filter(Boolean).map((p) => `<p>${escHtml(p)}</p>`).join("");
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container" style="max-width: 860px;">
                ${b.selo ? `<span class="badge" style="margin-bottom:10px;">${escHtml(b.selo)}</span>` : ""}
                <h2 style="font-size: clamp(1.55rem, 2.6vw, 2.15rem); margin-bottom: 16px;">${escHtml(b.titulo)}</h2>
                ${paragrafos}
                ${b.citacao ? `<blockquote class="cms-quote">${escHtml(b.citacao)}</blockquote>` : ""}
              </div>
            </section>
          `;
        }

        case "cards": {
          const cols = b.colunas === 2 ? "grid--2" : "grid--3";
          const cardsHtml = (b.itens || []).map((it) => `
            <article class="card ${it.url ? "card--interactive" : ""}">
              ${it.selo ? `<span class="badge" style="align-self:flex-start;">${escHtml(it.selo)}</span>` : ""}
              <h3 class="card__title">${escHtml(it.titulo)}</h3>
              <p class="card__desc">${escHtml(it.texto)}</p>
              ${it.url ? `<a href="${escHtml(it.url)}" ${it.url.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""} class="card__link">${escHtml(it.botaoTexto || "Acessar")} →</a>` : ""}
            </article>
          `).join("");
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container">
                ${b.titulo ? `
                  <div class="section-head">
                    <div class="section-head__copy">
                      ${b.selo ? `<span class="badge">${escHtml(b.selo)}</span>` : ""}
                      <h2 class="section-head__title">${escHtml(b.titulo)}</h2>
                      ${b.subtitulo ? `<p>${escHtml(b.subtitulo)}</p>` : ""}
                    </div>
                  </div>
                ` : ""}
                <div class="grid ${cols}">${cardsHtml}</div>
              </div>
            </section>
          `;
        }

        case "imagem-texto": {
          const paragrafos = String(b.texto || "").split(/\n+/).filter(Boolean).map((p) => `<p>${escHtml(p)}</p>`).join("");
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container">
                <div class="cms-split ${b.imagemDireita ? "cms-split--reverse" : ""}">
                  <div class="cms-split__media">
                    <img src="${escHtml(b.imagem || "assets/images/hero-inclusao.jpg")}" alt="${escHtml(b.titulo)}" loading="lazy">
                  </div>
                  <div>
                    ${b.selo ? `<span class="badge" style="margin-bottom:10px;">${escHtml(b.selo)}</span>` : ""}
                    <h2 style="font-size: clamp(1.5rem, 2.5vw, 2.1rem); margin-bottom: 14px;">${escHtml(b.titulo)}</h2>
                    ${paragrafos}
                    ${b.botaoTexto && b.botaoUrl ? `<div style="margin-top:20px;"><a href="${escHtml(b.botaoUrl)}" ${b.botaoUrl.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""} class="btn btn--primary btn--sm">${escHtml(b.botaoTexto)}</a></div>` : ""}
                  </div>
                </div>
              </div>
            </section>
          `;
        }

        case "pdf":
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container">
                <div class="pdf-showcase">
                  <div class="pdf-showcase__info">
                    <span class="badge badge--accent" style="align-self:flex-start;">Documento / PDF</span>
                    <h2 style="font-size:1.65rem;">${escHtml(b.titulo)}</h2>
                    <p>${escHtml(b.texto)}</p>
                    ${b.url ? `<div><a href="${escHtml(b.url)}" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm">Abrir / Baixar Documento ↗</a></div>` : ""}
                  </div>
                  <div class="pdf-showcase__embed">
                    <iframe src="${escHtml(toDrivePreviewUrl(b.url))}" title="${escHtml(b.titulo)}" loading="lazy"></iframe>
                  </div>
                </div>
              </div>
            </section>
          `;

        case "video": {
          const vid = extractYouTubeId(b.youtubeUrl);
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container" style="max-width: 880px;">
                ${b.selo ? `<span class="badge badge--sage" style="margin-bottom:10px;">${escHtml(b.selo)}</span>` : ""}
                <h2 style="font-size: clamp(1.5rem, 2.5vw, 2rem); margin-bottom: 10px;">${escHtml(b.titulo)}</h2>
                ${b.texto ? `<p style="margin-bottom:20px;">${escHtml(b.texto)}</p>` : ""}
                <div class="embed-box">
                  <div class="video-modal-frame">
                    <iframe src="https://www.youtube.com/embed/${escHtml(vid)}?rel=0" title="${escHtml(b.titulo)}" allowfullscreen loading="lazy"></iframe>
                  </div>
                </div>
              </div>
            </section>
          `;
        }

        case "cta":
          return `
            <section class="cms-block-section ${altClass}">
              <div class="container">
                <div class="cta-banner">
                  <div>
                    ${b.selo ? `<span class="badge" style="background:rgba(255,255,255,0.16); color:#fff; margin-bottom:10px;">${escHtml(b.selo)}</span>` : ""}
                    <h2>${escHtml(b.titulo)}</h2>
                    <p>${escHtml(b.texto)}</p>
                  </div>
                  ${b.botaoTexto && b.botaoUrl ? `<a href="${escHtml(b.botaoUrl)}" ${b.botaoUrl.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""} class="btn btn--accent">${escHtml(b.botaoTexto)}</a>` : ""}
                </div>
              </div>
            </section>
          `;

        default:
          return "";
      }
    }).join("");
  }

  // =========================================================================
  // 6. Hidratação Dinâmica das Páginas
  // =========================================================================
  function initHomeDynamic() {
    const heroMount = document.getElementById("home-hero-mount");
    if (heroMount && DATA.homeHero) {
      const h = DATA.homeHero;
      const gCount = (DATA.glossario || []).length;
      const pCount = (DATA.pnld2026 || []).length;
      const vCount = (DATA.tecnologiasAssistivas?.videos || []).length;

      heroMount.innerHTML = `
        <div>
          <div class="hero__eyebrow">
            <span class="hero__eyebrow-dot" aria-hidden="true"></span>
            ${escHtml(h.selo)}
          </div>
          <h1 class="hero__title">
            ${escHtml(h.tituloAntes)} <em>${escHtml(h.tituloDestaque)}</em> ${escHtml(h.tituloDepois)}
          </h1>
          <p class="hero__lead">${escHtml(h.descricao)}</p>
          <div class="hero__actions">
            <a href="${escHtml(h.ctaPrimarioUrl || "conceitos-legislacoes.html")}" class="btn btn--primary">
              ${escHtml(h.ctaPrimarioTexto || "Explorar Conceitos e Leis")}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
            </a>
            <a href="${escHtml(h.ctaSecundarioUrl || "formacao-continuada.html")}" class="btn btn--outline">${escHtml(h.ctaSecundarioTexto || "Formação Continuada")}</a>
            <a href="equipe-contato.html" class="btn btn--ghost">Falar com a Equipe</a>
          </div>

          <div class="hero__trust">
            <div class="hero__stat">
              <span class="hero__stat-value">${gCount}</span>
              <span class="hero__stat-label">Conceitos no Glossário A–Z</span>
            </div>
            <div class="hero__stat">
              <span class="hero__stat-value">${pCount} áreas</span>
              <span class="hero__stat-label">Obras PNLD 2026</span>
            </div>
            <div class="hero__stat">
              <span class="hero__stat-value">${vCount} vídeos</span>
              <span class="hero__stat-label">Tecnologias Assistivas</span>
            </div>
          </div>
        </div>

        <div class="hero__visual">
          <div class="hero__image-frame">
            <img src="${escHtml(h.imagem || "assets/images/hero-inclusao.jpg")}" alt="Ambiente escolar inclusivo do CREI Paracatu" width="800" height="550">
          </div>
          <div class="hero__float-card">
            <div class="hero__float-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>
            </div>
            <div>
              <span class="hero__float-title">${escHtml(h.seloFlutuanteTitulo || "Curadoria Confiável")}</span>
              <span class="hero__float-sub">${escHtml(h.seloFlutuanteSub || "Materiais selecionados para redes públicas de ensino")}</span>
            </div>
          </div>
        </div>
      `;
    }

    const homeCourse = document.getElementById("home-featured-course");
    if (homeCourse && (DATA.cursos || []).length) {
      const c = DATA.cursos.find((x) => x.destaque) || DATA.cursos[0];
      homeCourse.innerHTML = `
        <div class="feature-course__body">
          <span class="badge badge--accent" style="margin-bottom: 14px;">${escHtml(c.status || "Curso Certificado")} · ${escHtml(c.cargaHoraria)}</span>
          <h3 style="font-family: var(--font-display); font-size: 1.75rem; margin-bottom: 14px;">${escHtml(c.titulo)}</h3>
          <p>${escHtml(c.objetivo)}</p>
          <div style="display:flex; flex-wrap:wrap; gap:12px; margin-top: 24px;">
            ${c.linkInscricao ? `<a href="${escHtml(c.linkInscricao)}" target="_blank" rel="noopener noreferrer" class="btn btn--accent">${escHtml(c.textoBotao || "Inscrever-se no Curso")} ↗</a>` : ""}
            <a href="formacao-continuada.html" class="btn btn--outline">Ver ementa e público-alvo</a>
          </div>
        </div>
        <div class="feature-course__aside">
          <ul class="course-meta-list">
            <li class="course-meta-item">
              <div class="course-meta-item__icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <div>
                <strong>Carga Horária</strong>
                <span>${escHtml(c.cargaHoraria)} (${escHtml(c.formato)})</span>
              </div>
            </li>
            <li class="course-meta-item">
              <div class="course-meta-item__icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
              </div>
              <div>
                <strong>Período de Inscrições</strong>
                <span>${escHtml(c.periodoInscricoes)}</span>
              </div>
            </li>
            <li class="course-meta-item">
              <div class="course-meta-item__icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              </div>
              <div>
                <strong>Certificação</strong>
                <span>${escHtml(c.certificacao || "SRE Paracatu / CREI Paracatu")}</span>
              </div>
            </li>
          </ul>
        </div>
      `;
    }
  }

  function initFormacaoContinuada() {
    const mount = document.getElementById("courses-list-mount");
    if (!mount) return;

    const cursos = DATA.cursos || [];
    if (!cursos.length) {
      mount.innerHTML = `<div class="card"><p>Novos cursos e oficinas serão divulgados em breve.</p></div>`;
      return;
    }

    mount.innerHTML = cursos.map((c) => `
      <article class="feature-course" style="margin-bottom: 32px;">
        <div class="feature-course__body">
          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:16px;">
            <span class="badge badge--accent">${escHtml(c.status || "Formação")}</span>
            ${c.certificacao ? `<span class="badge badge--sage">${escHtml(c.certificacao)}</span>` : ""}
          </div>
          <h2 style="font-size: clamp(1.55rem, 2.8vw, 2.15rem); margin-bottom: 18px;">${escHtml(c.titulo)}</h2>
          ${c.objetivo ? `
            <h3 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand-700); margin-bottom: 8px;">Objetivo do Curso</h3>
            <p>${escHtml(c.objetivo)}</p>
          ` : ""}
          ${c.ementa ? `
            <h3 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand-700); margin: 20px 0 8px;">Ementa</h3>
            <p>${escHtml(c.ementa)}</p>
          ` : ""}
          ${(c.publicoAlvo && c.publicoAlvo.length) ? `
            <h3 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand-700); margin: 22px 0 6px;">Público-Alvo (ordem de prioridade)</h3>
            <ol class="priority-list">
              ${c.publicoAlvo.map((p, idx) => `<li><span class="priority-num">${idx + 1}</span> ${escHtml(p)}</li>`).join("")}
            </ol>
          ` : ""}
        </div>

        <aside class="feature-course__aside">
          <div>
            ${c.imagem ? `
              <div style="border-radius: var(--radius-md); overflow: hidden; margin-bottom: 24px; border: 1px solid var(--border-subtle);">
                <img src="${escHtml(c.imagem)}" alt="${escHtml(c.titulo)}" style="width:100%; aspect-ratio: 16/10; object-fit: cover;">
              </div>
            ` : ""}
            <ul class="course-meta-list">
              <li class="course-meta-item">
                <div class="course-meta-item__icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                </div>
                <div>
                  <strong>Carga Horária Total</strong>
                  <span>${escHtml(c.cargaHoraria || "A definir")}</span>
                </div>
              </li>
              <li class="course-meta-item">
                <div class="course-meta-item__icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>
                </div>
                <div>
                  <strong>Formato das Aulas</strong>
                  <span>${escHtml(c.formato || "On-line / Presencial")}</span>
                </div>
              </li>
              <li class="course-meta-item">
                <div class="course-meta-item__icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                </div>
                <div>
                  <strong>Período de Inscrições</strong>
                  <span>${escHtml(c.periodoInscricoes || "Consulte o edital")}</span>
                </div>
              </li>
            </ul>
          </div>

          ${c.linkInscricao ? `
            <div style="display:flex; flex-direction:column; gap:10px;">
              <a href="${escHtml(c.linkInscricao)}" target="_blank" rel="noopener noreferrer" class="btn btn--accent" style="width:100%;">
                ${escHtml(c.textoBotao || "INSCREVA-SE AGORA")} ↗
              </a>
              <p style="font-size: 0.78rem; text-align: center; color: var(--text-muted);">
                Inscrição via formulário oficial do CREI Paracatu com emissão de comprovante.
              </p>
            </div>
          ` : ""}
        </aside>
      </article>
    `).join("");
  }

  function initBoasPraticas() {
    const grid = document.getElementById("boas-praticas-grid");
    if (!grid) return;

    const list = DATA.boasPraticas || [];
    grid.innerHTML = list.map((b, idx) => `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="badge ${idx % 3 === 1 ? "badge--sage" : idx % 3 === 2 ? "badge--accent" : ""}">${escHtml(b.eixo || "Boa Prática")}</span>
          ${b.escola ? `<span class="badge badge--neutral">${escHtml(b.escola)}</span>` : ""}
        </div>
        <h3 class="card__title">${escHtml(b.titulo)}</h3>
        <p class="card__desc">${escHtml(b.resumo)}</p>
        ${b.autor ? `<div style="font-size:0.82rem; color:var(--text-muted); font-weight:600;">Por: ${escHtml(b.autor)}</div>` : ""}
        ${b.link ? `<a href="${escHtml(b.link)}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm" style="align-self:flex-start;">Ver relato completo ↗</a>` : ""}
      </article>
    `).join("");
  }

  function initMarcoLegal() {
    const container = document.getElementById("timeline-list");
    if (!container) return;

    const searchInput = document.getElementById("marco-search");
    const pills = document.querySelectorAll("[data-ambito-filter]");
    let currentAmbito = "Todos";

    function render() {
      const q = normalize(searchInput?.value || "");
      const items = (DATA.marcoLegal || []).filter((item) => {
        const matchAmbito = currentAmbito === "Todos" || item.ambito === currentAmbito;
        const matchQ = !q || normalize(item.ano + " " + item.titulo + " " + item.numero + " " + item.resumo + " " + item.impacto).includes(q);
        return matchAmbito && matchQ;
      });

      if (!items.length) {
        container.innerHTML = `<div class="card"><p>Nenhum marco legal encontrado para o filtro selecionado.</p></div>`;
        return;
      }

      container.innerHTML = items.map((item) => `
        <article class="timeline-item">
          <div class="timeline-item__head">
            <span class="timeline-item__year">${escHtml(item.ano)}</span>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <span class="badge">${escHtml(item.ambito)}</span>
              <span class="badge badge--neutral">${escHtml(item.numero)}</span>
            </div>
          </div>
          <h3 style="font-size: 1.25rem; margin-bottom: 10px;">${escHtml(item.titulo)}</h3>
          <p>${escHtml(item.resumo)}</p>
          <div class="timeline-item__impact">
            <strong>Síntese de impacto para gestores e professores:</strong> ${escHtml(item.impacto)}
          </div>
          ${item.link ? `
            <div style="margin-top: 16px;">
              <a href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">
                Consultar texto oficial
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" x2="21" y1="14" y2="3"/></svg>
              </a>
            </div>
          ` : ""}
        </article>
      `).join("");
    }

    pills.forEach((btn) => {
      btn.addEventListener("click", () => {
        pills.forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        currentAmbito = btn.getAttribute("data-ambito-filter");
        render();
      });
    });

    searchInput?.addEventListener("input", render);
    render();
  }

  function initPanoramaConceitual() {
    const container = document.getElementById("glossary-grid");
    const alphaBar = document.getElementById("alpha-bar");
    const searchInput = document.getElementById("glossary-search");
    const countEl = document.getElementById("glossary-count");
    if (!container) return;

    const items = DATA.glossario || [];
    const letters = ["Todas", ...Array.from(new Set(items.map((i) => i.letra))).sort()];
    let currentLetter = "Todas";

    const params = new URLSearchParams(window.location.search);
    if (params.get("q") && searchInput) {
      searchInput.value = params.get("q");
    }

    if (alphaBar) {
      alphaBar.innerHTML = letters.map((l) => `
        <button type="button" class="pill-btn ${l === "Todas" ? "is-active" : ""}" data-letter="${escHtml(l)}">${escHtml(l)}</button>
      `).join("");

      alphaBar.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          alphaBar.querySelectorAll("button").forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
          currentLetter = btn.getAttribute("data-letter");
          render();
        });
      });
    }

    function render() {
      const q = normalize(searchInput?.value || "");
      const filtered = items.filter((item) => {
        const matchL = currentLetter === "Todas" || item.letra === currentLetter;
        const matchQ = !q || normalize(item.termo + " " + item.definicao).includes(q);
        return matchL && matchQ;
      });

      if (countEl) {
        countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "conceito encontrado" : "conceitos encontrados"}`;
      }

      if (!filtered.length) {
        container.innerHTML = `<div class="card" style="grid-column: 1 / -1;"><p>Nenhum termo corresponde à busca informada.</p></div>`;
        return;
      }

      container.innerHTML = filtered.map((item) => {
        const full = (item.termo + ": " + item.definicao).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
        return `
          <article class="glossary-card">
            <div class="glossary-card__top">
              <span class="glossary-card__letter" aria-hidden="true">${escHtml(item.letra)}</span>
              <button type="button" class="copy-btn" onclick="copyText('${full}', 'Definição')" title="Copiar definição">Copiar</button>
            </div>
            <h3 style="font-size: 1.08rem;">${escHtml(item.termo)}</h3>
            <p style="font-size: 0.94rem;">${escHtml(item.definicao)}</p>
          </article>
        `;
      }).join("");
    }

    searchInput?.addEventListener("input", render);
    render();
  }

  function initRecursosDidaticos() {
    const grid = document.getElementById("pnld-grid");
    if (!grid) return;

    grid.innerHTML = (DATA.pnld2026 || []).map((item) => `
      <a href="${escHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="pnld-card">
        <div class="pnld-card__media">
          <img src="${escHtml(item.imagem)}" alt="PNLD 2026 — ${escHtml(item.area)}" loading="lazy">
        </div>
        <div class="pnld-card__body">
          <div>
            <span class="pnld-card__title">${escHtml(item.area)}</span>
            <span class="pnld-card__sub">${escHtml(item.subtitulo)}</span>
          </div>
          <span class="pnld-card__arrow" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M7 17 17 7M7 7h10v10"/></svg>
          </span>
        </div>
      </a>
    `).join("");
  }

  function initTecnologiasAssistivas() {
    const pdfMount = document.getElementById("ta-pdf-mount");
    if (pdfMount && DATA.tecnologiasAssistivas?.pdfPrancha) {
      const p = DATA.tecnologiasAssistivas.pdfPrancha;
      pdfMount.innerHTML = `
        <div class="pdf-showcase__info">
          <span class="badge badge--accent" style="align-self: flex-start;">Texto em Formato PDF</span>
          <h2 style="font-size: 1.75rem;">${escHtml(p.titulo)}</h2>
          <p>${escHtml(p.descricao)}</p>
          <div style="display:flex; flex-wrap:wrap; gap:12px; margin-top: 6px;">
            <a href="${escHtml(p.viewUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn--primary">
              Abrir / Baixar PDF ↗
            </a>
          </div>
        </div>
        <div class="pdf-showcase__embed">
          <iframe src="${escHtml(toDrivePreviewUrl(p.previewUrl || p.viewUrl))}" title="${escHtml(p.titulo)}" loading="lazy"></iframe>
        </div>
      `;
    }

    const grid = document.getElementById("ta-video-grid");
    if (!grid) return;

    const videos = DATA.tecnologiasAssistivas?.videos || [];
    const filterWrap = document.getElementById("ta-filters");
    const searchInput = document.getElementById("ta-search");
    const cats = ["Todos", ...Array.from(new Set(videos.map((v) => v.categoria)))];
    let currentCat = "Todos";

    const videoModal = document.createElement("div");
    videoModal.id = "video-modal";
    videoModal.className = "modal-backdrop";
    videoModal.setAttribute("role", "dialog");
    videoModal.setAttribute("aria-modal", "true");
    videoModal.setAttribute("aria-label", "Reprodutor de vídeo");
    videoModal.innerHTML = `
      <div class="modal-panel modal-panel--wide">
        <div class="embed-box__header">
          <strong id="video-modal-title" style="font-size: 1rem;"></strong>
          <button type="button" class="modal-close" id="close-video-modal" aria-label="Fechar vídeo">✕</button>
        </div>
        <div class="video-modal-frame" id="video-modal-frame"></div>
      </div>
    `;
    document.body.appendChild(videoModal);

    window.openVideoModal = function (id, title) {
      const vid = extractYouTubeId(id);
      document.getElementById("video-modal-title").textContent = title;
      document.getElementById("video-modal-frame").innerHTML = `
        <iframe src="https://www.youtube.com/embed/${escHtml(vid)}?autoplay=1&rel=0"
          title="${escHtml(title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen></iframe>
      `;
      videoModal.classList.add("is-open");
    };

    window.closeVideoModal = function () {
      videoModal.classList.remove("is-open");
      document.getElementById("video-modal-frame").innerHTML = "";
    };

    document.getElementById("close-video-modal")?.addEventListener("click", window.closeVideoModal);
    videoModal.addEventListener("click", (e) => { if (e.target === videoModal) window.closeVideoModal(); });

    if (filterWrap) {
      filterWrap.innerHTML = cats.map((c) => `
        <button type="button" class="pill-btn ${c === "Todos" ? "is-active" : ""}" data-cat="${escHtml(c)}">${escHtml(c)}</button>
      `).join("");

      filterWrap.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          filterWrap.querySelectorAll("button").forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
          currentCat = btn.getAttribute("data-cat");
          render();
        });
      });
    }

    function render() {
      const q = normalize(searchInput?.value || "");
      const list = videos.filter((v) => {
        const mCat = currentCat === "Todos" || v.categoria === currentCat;
        const mQ = !q || normalize(v.titulo + " " + v.desc + " " + v.categoria).includes(q);
        return mCat && mQ;
      });

      if (!list.length) {
        grid.innerHTML = `<div class="card" style="grid-column: 1 / -1;"><p>Nenhum vídeo encontrado para este filtro.</p></div>`;
        return;
      }

      grid.innerHTML = list.map((v) => {
        const vid = extractYouTubeId(v.id);
        const safeTitle = String(v.titulo || "").replace(/'/g, "\\'");
        return `
          <article class="video-card">
            <button type="button" class="video-card__thumb" onclick="openVideoModal('${escHtml(vid)}', '${safeTitle}')" aria-label="Assistir vídeo: ${escHtml(v.titulo)}">
              <img src="https://i.ytimg.com/vi/${escHtml(vid)}/hqdefault.jpg" alt="Miniatura do vídeo ${escHtml(v.titulo)}" loading="lazy">
              <span class="video-card__play">
                <span class="video-card__play-circle">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                </span>
              </span>
            </button>
            <div class="video-card__body">
              <div><span class="badge">${escHtml(v.categoria)}</span></div>
              <h3 class="video-card__title">${escHtml(v.titulo)}</h3>
              <p style="font-size: 0.88rem; flex: 1;">${escHtml(v.desc)}</p>
              <div style="display:flex; gap:10px; align-items:center; margin-top: 6px;">
                <button type="button" class="btn btn--primary btn--sm" onclick="openVideoModal('${escHtml(vid)}', '${safeTitle}')">Assistir aqui</button>
                <a href="https://www.youtube.com/watch?v=${escHtml(vid)}" target="_blank" rel="noopener noreferrer" class="btn btn--ghost btn--sm">YouTube ↗</a>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }

    searchInput?.addEventListener("input", render);
    render();
  }

  function initPublicacoesModelos() {
    const grid = document.getElementById("docs-grid");
    if (!grid) return;

    const pills = document.querySelectorAll("[data-doc-filter]");
    const searchInput = document.getElementById("docs-search");
    let currentType = "Todos";

    function render() {
      const q = normalize(searchInput?.value || "");
      const list = (DATA.publicacoesModelos || []).filter((d) => {
        const mType = currentType === "Todos" || d.tipo === currentType;
        const mQ = !q || normalize(d.titulo + " " + d.descricao + " " + d.categoria).includes(q);
        return mType && mQ;
      });

      grid.innerHTML = list.map((d) => `
        <article class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="badge">${escHtml(d.tipo)}</span>
            <span class="badge ${d.url ? "badge--sage" : "badge--accent"}">${escHtml(d.status)}</span>
          </div>
          <h3 class="card__title">${escHtml(d.titulo)}</h3>
          <p class="card__desc">${escHtml(d.descricao)}</p>
          <div style="margin-top: 6px;">
            ${d.url
              ? `<a href="${escHtml(d.url)}" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm">Acessar Documento ↗</a>`
              : `<a href="${escHtml(INST.formContatoUrl || "equipe-contato.html")}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">Solicitar modelo ao CREI</a>`
            }
          </div>
        </article>
      `).join("");
    }

    pills.forEach((btn) => {
      btn.addEventListener("click", () => {
        pills.forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        currentType = btn.getAttribute("data-doc-filter");
        render();
      });
    });

    searchInput?.addEventListener("input", render);
    render();
  }

  function initEquipe() {
    const creiGrid = document.getElementById("team-crei-grid");
    const saiGrid = document.getElementById("team-sai-grid");
    if (!creiGrid && !saiGrid) return;

    function renderCard(m, accent) {
      const emailEsc = escHtml(m.email);
      return `
        <article class="team-card">
          <div class="team-card__head">
            <div class="avatar ${accent ? "avatar--accent" : ""}" aria-hidden="true">${escHtml(m.iniciais || "CR")}</div>
            <div>
              <h3 class="team-card__name">${escHtml(m.nome)}</h3>
              <div class="team-card__role">${escHtml(m.cargo)}</div>
            </div>
          </div>
          <div class="team-card__email">
            <a href="mailto:${emailEsc}" title="${emailEsc}">${emailEsc}</a>
            <button type="button" class="copy-btn" onclick="copyText('${emailEsc}', 'E-mail')">Copiar</button>
          </div>
        </article>
      `;
    }

    if (creiGrid) {
      creiGrid.innerHTML = (DATA.equipeCREI || []).map((m) => renderCard(m, false)).join("");
    }
    if (saiGrid) {
      saiGrid.innerHTML = (DATA.equipeSAI || []).map((m) => renderCard(m, true)).join("");
    }
  }

  function initReveal() {
    const els = document.querySelectorAll(".reveal");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    els.forEach((el) => io.observe(el));
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await loadSiteContent();
    injectChrome();
    initAccessibility();
    initNavigation();
    initGlobalSearch();
    initHomeDynamic();
    initFormacaoContinuada();
    initBoasPraticas();
    initMarcoLegal();
    initPanoramaConceitual();
    initRecursosDidaticos();
    initTecnologiasAssistivas();
    initPublicacoesModelos();
    initEquipe();
    renderCustomBlocks();
    initReveal();
  });
})();
