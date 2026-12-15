/**
 * ============================================================================
 * CREI PARACATU — Motor do Painel Administrativo Visual (Editor em Blocos)
 * ============================================================================
 * Recursos:
 *  - Autenticação real na hospedagem via GitHub REST API (verifica push=true)
 *  - Autenticação local com hash SHA-256 (funciona em https://, http:// e file://)
 *  - Editor Visual em Blocos (Adicionar, Arrastar/Reordenar, Duplicar, Ocultar, Excluir)
 *  - Pré-visualização ao vivo (Desktop / Tablet / Celular)
 *  - Upload visual de imagens (otimização automática + envio ao GitHub quando conectado)
 *  - Publicação com 1 clique diretamente na hospedagem (atualiza JSON + data.js)
 *  - Backup (Exportar / Importar JSON) e Alteração de Senha Administrativa
 * ============================================================================
 */

(function () {
  "use strict";

  // =========================================================================
  // SHA-256 em JavaScript puro (funciona em file://, http:// e https://)
  // =========================================================================
  function sha256Hex(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    const words = [];
    const utf8 = unescape(encodeURIComponent(ascii));
    const asciiBitLength = utf8.length * 8;

    let hash = sha256Hex.h = sha256Hex.h || [];
    const k = sha256Hex.k = sha256Hex.k || [];
    let primeCounter = k.length;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);

    const padded = utf8 + "\x80";
    let padStr = padded;
    while ((padStr.length % 64) - 56) padStr += "\x00";
    for (let i = 0; i < padStr.length; i++) {
      const j = padStr.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] = i < 16 ? w[i] : (
            w[i - 16] +
            (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
            w[i - 7] +
            (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    let result = "";
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  // Base64 UTF-8 seguro para API do GitHub
  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return btoa(binary);
  }

  function fromBase64Utf8(b64) {
    const binary = atob(b64.replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function toast(msg) {
    const el = document.getElementById("adm-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("is-visible"), 3200);
  }

  // =========================================================================
  // Estado Global do Painel
  // =========================================================================
  let baseData = deepClone(window.CREI_DATA || {});
  let state = deepClone(baseData);
  let dirty = false;
  let currentPage = "index.html";
  let authMode = "none"; // "cloud" | "local"
  let cloudCfg = null;   // { owner, repo, branch, basePath, token, user }
  let dragIndex = null;

  const BLOCK_LABELS = {
    "aviso": "📢 Aviso / Comunicado",
    "texto": "📝 Texto Editorial",
    "cards": "🃏 Grade de Cards",
    "imagem-texto": "🖼️ Imagem + Texto",
    "pdf": "📄 Documento / PDF",
    "video": "🎬 Vídeo YouTube",
    "cta": "🎯 Banner Chamada (CTA)"
  };

  function ensureSchema(d) {
    d.meta = d.meta || { versao: "2.0", tema: { corPrimaria: "#0B4F5C", corDestaque: "#C86D2D" }, seguranca: {} };
    d.meta.tema = d.meta.tema || { corPrimaria: "#0B4F5C", corDestaque: "#C86D2D" };
    d.meta.seguranca = d.meta.seguranca || { adminSenhaHash: sha256Hex("crei2026") };
    d.instituicao = d.instituicao || {};
    d.homeHero = d.homeHero || {};
    d.cursos = Array.isArray(d.cursos) ? d.cursos : [];
    d.boasPraticas = Array.isArray(d.boasPraticas) ? d.boasPraticas : [];
    d.publicacoesModelos = Array.isArray(d.publicacoesModelos) ? d.publicacoesModelos : [];
    d.pnld2026 = Array.isArray(d.pnld2026) ? d.pnld2026 : [];
    d.marcoLegal = Array.isArray(d.marcoLegal) ? d.marcoLegal : [];
    d.glossario = Array.isArray(d.glossario) ? d.glossario : [];
    d.equipeCREI = Array.isArray(d.equipeCREI) ? d.equipeCREI : [];
    d.equipeSAI = Array.isArray(d.equipeSAI) ? d.equipeSAI : [];
    d.tecnologiasAssistivas = d.tecnologiasAssistivas || { pdfPrancha: {}, videos: [] };
    d.tecnologiasAssistivas.pdfPrancha = d.tecnologiasAssistivas.pdfPrancha || {};
    d.tecnologiasAssistivas.videos = Array.isArray(d.tecnologiasAssistivas.videos) ? d.tecnologiasAssistivas.videos : [];
    d.blocosPorPagina = d.blocosPorPagina || {};
    return d;
  }

  function markDirty(refreshPreview) {
    dirty = true;
    const badge = document.getElementById("dirty-badge");
    if (badge) badge.style.display = "inline-flex";
    saveDraftToStorage(false);
    if (refreshPreview) refreshLivePreview();
  }

  function saveDraftToStorage(showMsg) {
    try {
      state.meta.atualizadoEm = new Date().toISOString().slice(0, 10);
      localStorage.setItem("crei_admin_draft", JSON.stringify(state));
      localStorage.setItem("crei_admin_preview_active", "1");
      if (showMsg) toast("Rascunho salvo no navegador! Pré-visualização atualizada.");
    } catch (e) {
      if (showMsg) toast("Rascunho grande demais para localStorage (evite imagens muito pesadas).");
    }
  }

  async function loadInitialBaseData() {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const res = await fetch("assets/js/site-content.json?v=" + Date.now(), { cache: "no-store" });
        if (res.ok) {
          baseData = ensureSchema(await res.json());
        }
      } catch (e) {}
    }
    baseData = ensureSchema(baseData);

    // Se houver rascunho em andamento, carrega no editor
    try {
      const savedDraft = localStorage.getItem("crei_admin_draft");
      state = savedDraft ? ensureSchema(JSON.parse(savedDraft)) : deepClone(baseData);
    } catch (e) {
      state = deepClone(baseData);
    }
  }

  // =========================================================================
  // GitHub API (Verificação de Privilégios + Publicação + Upload de Imagens)
  // =========================================================================
  function repoFilePath(relPath) {
    const bp = (cloudCfg?.basePath || "").replace(/^\/+|\/+$/g, "");
    return bp ? `${bp}/${relPath}` : relPath;
  }

  async function ghRequest(endpoint, options = {}) {
    const res = await fetch("https://api.github.com" + endpoint, {
      ...options,
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": "Bearer " + cloudCfg.token,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.headers || {})
      }
    });
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch (e) {}
    if (!res.ok) {
      throw new Error(json.message || `Erro HTTP ${res.status}`);
    }
    return json;
  }

  async function verifyCloudAdmin(cfg) {
    cloudCfg = cfg;
    const repoInfo = await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`);
    if (!repoInfo.permissions || !repoInfo.permissions.push) {
      cloudCfg = null;
      throw new Error("Este token não possui permissão de escrita/publicação (push) neste repositório.");
    }
    let userLogin = cfg.owner;
    try {
      const u = await ghRequest("/user");
      if (u && u.login) userLogin = u.login;
    } catch (e) {}
    cloudCfg.user = userLogin;

    // Tenta baixar a versão atual do site-content.json direto do repositório
    try {
      const fileData = await ghRequest(`/repos/${cfg.owner}/${cfg.repo}/contents/${repoFilePath("assets/js/site-content.json")}?ref=${encodeURIComponent(cfg.branch)}`);
      if (fileData && fileData.content) {
        const parsed = ensureSchema(JSON.parse(fromBase64Utf8(fileData.content)));
        baseData = deepClone(parsed);
        state = deepClone(parsed);
      }
    } catch (e) {
      // Se ainda não existir no repo, publicará na primeira vez
    }
    return cloudCfg;
  }

  async function ghPutFile(relPath, base64Content, commitMsg) {
    const path = repoFilePath(relPath);
    let sha = undefined;
    try {
      const existing = await ghRequest(`/repos/${cloudCfg.owner}/${cloudCfg.repo}/contents/${path}?ref=${encodeURIComponent(cloudCfg.branch)}`);
      sha = existing.sha;
    } catch (e) {
      // Arquivo novo
    }
    return ghRequest(`/repos/${cloudCfg.owner}/${cloudCfg.repo}/contents/${path}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: commitMsg,
        content: base64Content,
        branch: cloudCfg.branch,
        ...(sha ? { sha } : {})
      })
    });
  }

  async function publishToCloud() {
    if (authMode !== "cloud" || !cloudCfg) {
      switchView("publicacao");
      toast("Conecte seu repositório na aba Segurança & Publicação para publicar direto na nuvem.");
      return;
    }

    const btn = document.getElementById("btn-publish-cloud");
    const prevTxt = btn.textContent;
    btn.disabled = true;
    btn.textContent = "⏳ Publicando no site...";

    try {
      state.meta.atualizadoEm = new Date().toISOString().slice(0, 10);
      const jsonStr = JSON.stringify(state, null, 2);
      const jsStr = `// Atualizado pelo Painel Administrativo CREI Paracatu em ${new Date().toLocaleString("pt-BR")}\nwindow.CREI_DATA = ${jsonStr};\n`;
      const msg = `Atualização visual via Painel Administrativo CREI (${new Date().toLocaleDateString("pt-BR")})`;

      await ghPutFile("assets/js/site-content.json", toBase64Utf8(jsonStr), msg);
      await ghPutFile("assets/js/data.js", toBase64Utf8(jsStr), msg);

      dirty = false;
      document.getElementById("dirty-badge").style.display = "none";
      localStorage.setItem("crei_admin_draft", jsonStr);
      toast("✅ Publicado com sucesso! A hospedagem atualizará o site em ~30 segundos.");
    } catch (err) {
      toast("❌ Erro ao publicar: " + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = prevTxt;
    }
  }

  // Upload de Imagem (Comprime via Canvas e envia ao GitHub ou usa DataURL)
  async function handleImageFileUpload(file, onDone) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = async function () {
        const maxW = 1280;
        let w = img.width, h = img.height;
        if (w > maxW) { h = Math.round(h * (maxW / w)); w = maxW; }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);

        if (authMode === "cloud" && cloudCfg) {
          try {
            const safeName = "img-" + Date.now() + "-" + file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/\.[^.]+$/, "") + ".jpg";
            const rel = `assets/images/uploads/${safeName}`;
            const b64 = dataUrl.split(",")[1];
            toast("Enviando imagem para a hospedagem...");
            await ghPutFile(rel, b64, `Upload de imagem via Painel CREI: ${safeName}`);
            onDone(rel);
            toast("Imagem enviada com sucesso para o site!");
            return;
          } catch (err) {
            toast("Falha no upload para nuvem, usando imagem incorporada: " + err.message);
          }
        }
        onDone(dataUrl);
        toast("Imagem otimizada e aplicada!");
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Exportar JSON ou Salvar Direto
  async function exportContentFile() {
    state.meta.atualizadoEm = new Date().toISOString().slice(0, 10);
    const jsonStr = JSON.stringify(state, null, 2);

    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: "site-content.json",
          types: [{ description: "Conteúdo do Portal CREI (JSON)", accept: { "application/json": [".json"] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(jsonStr);
        await writable.close();
        toast("Arquivo site-content.json salvo na pasta escolhida!");
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }

    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "site-content.json";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Arquivo site-content.json baixado! Substitua em assets/js/site-content.json.");
  }

  // =========================================================================
  // Login & Sessão Administrativa
  // =========================================================================
  function enterAdminApp(mode, label) {
    authMode = mode;
    document.getElementById("login-screen").style.display = "none";
    document.getElementById("admin-shell").classList.add("is-active");

    const badge = document.getElementById("privilege-badge");
    badge.textContent = label;
    badge.className = "status-pill " + (mode === "cloud" ? "status-pill--cloud" : "");

    saveDraftToStorage(false);
    renderAllViews();
    refreshLivePreview();
  }

  function initAuthUI() {
    // Alternância das abas de login
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.getAttribute("data-auth-tab");
        document.querySelectorAll("[data-auth-tab]").forEach((t) => {
          t.classList.toggle("is-active", t === tab);
          t.setAttribute("aria-selected", String(t === tab));
        });
        document.getElementById("cloud-login-form").classList.toggle("is-active", target === "cloud");
        document.getElementById("local-login-form").classList.toggle("is-active", target === "local");
      });
    });

    // Pré-preenche dados do repositório salvos (nunca o token)
    try {
      const savedRepo = JSON.parse(localStorage.getItem("crei_gh_repo_cfg") || "{}");
      if (savedRepo.owner) document.getElementById("gh-owner").value = savedRepo.owner;
      if (savedRepo.repo) document.getElementById("gh-repo").value = savedRepo.repo;
      if (savedRepo.branch) document.getElementById("gh-branch").value = savedRepo.branch;
      if (savedRepo.basePath) document.getElementById("gh-basepath").value = savedRepo.basePath;
    } catch (e) {}

    // Login Nuvem (GitHub API)
    document.getElementById("cloud-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("cloud-login-error");
      errBox.style.display = "none";

      const cfg = {
        owner: document.getElementById("gh-owner").value.trim(),
        repo: document.getElementById("gh-repo").value.trim(),
        branch: document.getElementById("gh-branch").value.trim() || "main",
        basePath: document.getElementById("gh-basepath").value.trim(),
        token: document.getElementById("gh-token").value.trim()
      };

      const btn = e.target.querySelector("button[type='submit']");
      btn.disabled = true;
      btn.textContent = "Verificando privilégios no GitHub...";

      try {
        await verifyCloudAdmin(cfg);
        localStorage.setItem("crei_gh_repo_cfg", JSON.stringify({
          owner: cfg.owner, repo: cfg.repo, branch: cfg.branch, basePath: cfg.basePath
        }));
        sessionStorage.setItem("crei_admin_session", JSON.stringify({ mode: "cloud", cfg }));
        enterAdminApp("cloud", `🟢 Admin Nuvem (${cfg.owner}/${cfg.repo})`);
        toast("Privilégio administrativo verificado com sucesso!");
      } catch (err) {
        errBox.textContent = "Acesso negado: " + err.message;
        errBox.style.display = "block";
      } finally {
        btn.disabled = false;
        btn.textContent = "Entrar com Privilégio de Publicação";
      }
    });

    // Login Local (SHA-256)
    document.getElementById("local-login-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const errBox = document.getElementById("local-login-error");
      errBox.style.display = "none";
      const pwd = document.getElementById("local-password").value;
      const expected = state.meta?.seguranca?.adminSenhaHash || sha256Hex("crei2026");

      if (sha256Hex(pwd) !== expected) {
        errBox.textContent = "Senha administrativa incorreta. Tente novamente.";
        errBox.style.display = "block";
        return;
      }

      sessionStorage.setItem("crei_admin_session", JSON.stringify({ mode: "local" }));
      enterAdminApp("local", "🟡 Admin Local / Pré-visualização");
      toast("Bem-vindo ao Editor Visual CREI Paracatu!");
    });

    // Logout
    document.getElementById("logout-btn").addEventListener("click", () => {
      sessionStorage.removeItem("crei_admin_session");
      localStorage.removeItem("crei_admin_preview_active");
      cloudCfg = null;
      window.location.reload();
    });
  }

  // =========================================================================
  // Navegação do Painel
  // =========================================================================
  function switchView(viewId) {
    document.querySelectorAll(".sidebar-btn").forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute("data-view") === viewId);
    });
    document.querySelectorAll(".section-view").forEach((v) => {
      v.classList.toggle("is-active", v.id === "view-" + viewId);
    });
    document.getElementById("admin-sidebar")?.classList.remove("is-open");
  }

  function refreshLivePreview() {
    const iframe = document.getElementById("live-preview-iframe");
    if (!iframe) return;
    saveDraftToStorage(false);
    iframe.src = `${currentPage}?preview=1&t=${Date.now()}`;
  }

  // =========================================================================
  // 1. EDITOR VISUAL EM BLOCOS (CRUD + Drag & Drop)
  // =========================================================================
  function createDefaultBlock(tipo) {
    const id = "blk-" + Date.now() + "-" + Math.floor(Math.random() * 999);
    const templates = {
      "aviso": { id, tipo, visivel: true, fundoAlternado: false, estilo: "accent", selo: "Comunicado", titulo: "Novo aviso importante", texto: "Escreva aqui a informação que deseja destacar para escolas e famílias.", botaoTexto: "Saiba mais", botaoUrl: "equipe-contato.html" },
      "texto": { id, tipo, visivel: true, fundoAlternado: false, selo: "Informativo", titulo: "Título da seção editorial", texto: "Escreva o primeiro parágrafo do seu conteúdo.\n\nUse linhas em branco para criar novos parágrafos automaticamente.", citacao: "" },
      "cards": {
        id, tipo, visivel: true, fundoAlternado: true, selo: "Destaques", titulo: "Nova seção em cards", subtitulo: "Organize links, projetos ou avisos em colunas responsivas.", colunas: 3,
        itens: [
          { selo: "Item 1", titulo: "Primeiro card", texto: "Descrição objetiva deste destaque.", botaoTexto: "Acessar", url: "" },
          { selo: "Item 2", titulo: "Segundo card", texto: "Descrição objetiva deste destaque.", botaoTexto: "Acessar", url: "" },
          { selo: "Item 3", titulo: "Terceiro card", texto: "Descrição objetiva deste destaque.", botaoTexto: "Acessar", url: "" }
        ]
      },
      "imagem-texto": { id, tipo, visivel: true, fundoAlternado: false, imagemDireita: false, selo: "Destaque Visual", titulo: "Título ao lado da imagem", texto: "Conte a história de um projeto, evento ou iniciativa do CREI Paracatu.", imagem: "assets/images/formacao-equipe.jpg", botaoTexto: "Ver detalhes", botaoUrl: "" },
      "pdf": { id, tipo, visivel: true, fundoAlternado: false, titulo: "Novo Documento / Cartilha em PDF", texto: "Cole abaixo o link compartilhado do arquivo PDF no Google Drive.", url: "https://drive.google.com/file/d/1y0LlsVcZFVFwLiRYD-lHyYSwVDtO6gRL/view" },
      "video": { id, tipo, visivel: true, fundoAlternado: false, selo: "Vídeo", titulo: "Título do vídeo educativo", texto: "Breve explicação sobre o tema abordado neste vídeo.", youtubeUrl: "https://www.youtube.com/watch?v=Ow2hXWufVE0" },
      "cta": { id, tipo, visivel: true, fundoAlternado: false, selo: "Participe", titulo: "Chamada para ação em destaque", texto: "Convide professores, gestores ou famílias para participar de uma iniciativa.", botaoTexto: "Acessar formulário", botaoUrl: state.instituicao?.formContatoUrl || "equipe-contato.html" }
    };
    return templates[tipo] || templates["texto"];
  }

  function renderBlocksEditor() {
    const container = document.getElementById("blocks-container");
    if (!container) return;
    const blocos = state.blocosPorPagina[currentPage] = state.blocosPorPagina[currentPage] || [];

    if (!blocos.length) {
      container.innerHTML = `
        <div class="info-box" style="margin:0; text-align:center; padding: 24px;">
          Esta página ainda não possui blocos extras personalizados.<br>
          <strong>Clique em qualquer botão da paleta acima</strong> para inserir um bloco visual instantaneamente!
        </div>
      `;
      return;
    }

    container.innerHTML = blocos.map((b, idx) => `
      <div class="block-item ${b.visivel === false ? "is-hidden" : ""}" draggable="true" data-block-idx="${idx}">
        <div class="block-item__bar">
          <div class="block-item__title">
            <span title="Arraste para reordenar" style="opacity:0.55;">⋮⋮</span>
            <span class="block-type-tag">${esc(BLOCK_LABELS[b.tipo] || b.tipo)}</span>
            <span>${esc(b.titulo || "(Sem título)")}</span>
            ${b.visivel === false ? `<span class="block-type-tag" style="background:#FEE2E2; color:#B91C1C;">Oculto</span>` : ""}
          </div>
          <div class="block-item__tools">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-blk-act="up" data-idx="${idx}" title="Mover para cima">↑</button>
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-blk-act="down" data-idx="${idx}" title="Mover para baixo">↓</button>
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-blk-act="dup" data-idx="${idx}" title="Duplicar bloco">Duplicar</button>
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-blk-act="toggle" data-idx="${idx}">${b.visivel === false ? "Exibir" : "Ocultar"}</button>
            <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-blk-act="del" data-idx="${idx}">Excluir</button>
          </div>
        </div>
        <div class="block-item__body">
          ${renderBlockFields(b, idx)}
          <label style="display:inline-flex; align-items:center; gap:8px; font-size:0.82rem; font-weight:600; margin-top:6px; cursor:pointer;">
            <input type="checkbox" data-blk-field="fundoAlternado" data-idx="${idx}" ${b.fundoAlternado ? "checked" : ""}>
            Usar fundo suave alternado nesta seção
          </label>
        </div>
      </div>
    `).join("");

    // Eventos de Drag & Drop
    container.querySelectorAll(".block-item").forEach((el) => {
      el.addEventListener("dragstart", () => {
        dragIndex = Number(el.getAttribute("data-block-idx"));
        el.classList.add("is-dragging");
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("is-dragging");
        dragIndex = null;
      });
      el.addEventListener("dragover", (e) => e.preventDefault());
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        const dropIndex = Number(el.getAttribute("data-block-idx"));
        if (dragIndex === null || dragIndex === dropIndex) return;
        const arr = state.blocosPorPagina[currentPage];
        const [moved] = arr.splice(dragIndex, 1);
        arr.splice(dropIndex, 0, moved);
        markDirty(true);
        renderBlocksEditor();
      });
    });

    // Ações dos botões do bloco
    container.querySelectorAll("[data-blk-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-blk-act");
        const i = Number(btn.getAttribute("data-idx"));
        const arr = state.blocosPorPagina[currentPage];
        if (act === "up" && i > 0) {
          [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
        } else if (act === "down" && i < arr.length - 1) {
          [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
        } else if (act === "dup") {
          const copy = deepClone(arr[i]);
          copy.id = "blk-" + Date.now();
          arr.splice(i + 1, 0, copy);
        } else if (act === "toggle") {
          arr[i].visivel = arr[i].visivel === false ? true : false;
        } else if (act === "del") {
          arr.splice(i, 1);
        }
        markDirty(true);
        renderBlocksEditor();
      });
    });

    // Bind dos campos de texto/select/checkbox
    container.querySelectorAll("[data-blk-field]").forEach((inp) => {
      const handler = () => {
        const i = Number(inp.getAttribute("data-idx"));
        const field = inp.getAttribute("data-blk-field");
        const val = inp.type === "checkbox" ? inp.checked : (field === "colunas" ? Number(inp.value) : inp.value);
        state.blocosPorPagina[currentPage][i][field] = val;
        markDirty(false);
      };
      inp.addEventListener("input", handler);
      inp.addEventListener("change", () => { handler(); refreshLivePreview(); });
    });

    // Subitens de Grade de Cards
    container.querySelectorAll("[data-card-sub]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const bi = Number(inp.getAttribute("data-idx"));
        const ci = Number(inp.getAttribute("data-cidx"));
        const field = inp.getAttribute("data-card-sub");
        state.blocosPorPagina[currentPage][bi].itens[ci][field] = inp.value;
        markDirty(false);
      });
    });

    container.querySelectorAll("[data-add-subcard]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bi = Number(btn.getAttribute("data-add-subcard"));
        state.blocosPorPagina[currentPage][bi].itens.push({ selo: "Novo", titulo: "Novo card", texto: "Descrição do card.", botaoTexto: "Acessar", url: "" });
        markDirty(true);
        renderBlocksEditor();
      });
    });

    container.querySelectorAll("[data-del-subcard]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bi = Number(btn.getAttribute("data-idx"));
        const ci = Number(btn.getAttribute("data-del-subcard"));
        state.blocosPorPagina[currentPage][bi].itens.splice(ci, 1);
        markDirty(true);
        renderBlocksEditor();
      });
    });

    // Upload de imagem dentro de bloco imagem-texto
    container.querySelectorAll("[data-blk-img-upload]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const i = Number(inp.getAttribute("data-blk-img-upload"));
        handleImageFileUpload(inp.files[0], (imgUrl) => {
          state.blocosPorPagina[currentPage][i].imagem = imgUrl;
          markDirty(true);
          renderBlocksEditor();
        });
      });
    });
  }

  function renderBlockFields(b, idx) {
    if (b.tipo === "aviso") {
      return `
        <div class="field-grid field-grid--3">
          <div class="field"><label>Selo</label><input type="text" data-blk-field="selo" data-idx="${idx}" value="${esc(b.selo)}"></div>
          <div class="field"><label>Título do aviso</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field"><label>Cor do destaque</label>
            <select data-blk-field="estilo" data-idx="${idx}">
              <option value="accent" ${b.estilo !== "info" ? "selected" : ""}>Âmbar (Alerta/Destaque)</option>
              <option value="info" ${b.estilo === "info" ? "selected" : ""}>Verde-Petróleo (Informativo)</option>
            </select>
          </div>
          <div class="field field--full"><label>Mensagem</label><textarea data-blk-field="texto" data-idx="${idx}">${esc(b.texto)}</textarea></div>
          <div class="field"><label>Texto do botão (opcional)</label><input type="text" data-blk-field="botaoTexto" data-idx="${idx}" value="${esc(b.botaoTexto)}"></div>
          <div class="field"><label>Link do botão</label><input type="text" data-blk-field="botaoUrl" data-idx="${idx}" value="${esc(b.botaoUrl)}"></div>
        </div>
      `;
    }
    if (b.tipo === "texto") {
      return `
        <div class="field-grid">
          <div class="field"><label>Selo (opcional)</label><input type="text" data-blk-field="selo" data-idx="${idx}" value="${esc(b.selo)}"></div>
          <div class="field"><label>Título da seção</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field field--full"><label>Texto (separe parágrafos com Enter)</label><textarea data-blk-field="texto" data-idx="${idx}">${esc(b.texto)}</textarea></div>
          <div class="field field--full"><label>Citação em destaque (opcional)</label><input type="text" data-blk-field="citacao" data-idx="${idx}" value="${esc(b.citacao)}"></div>
        </div>
      `;
    }
    if (b.tipo === "cards") {
      const subCards = (b.itens || []).map((c, ci) => `
        <div class="subcard-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <strong style="font-size:0.82rem;">Card #${ci + 1}</strong>
            <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-idx="${idx}" data-del-subcard="${ci}">Remover</button>
          </div>
          <div class="field-grid field-grid--3">
            <div class="field"><label>Selo</label><input type="text" data-idx="${idx}" data-cidx="${ci}" data-card-sub="selo" value="${esc(c.selo)}"></div>
            <div class="field"><label>Título</label><input type="text" data-idx="${idx}" data-cidx="${ci}" data-card-sub="titulo" value="${esc(c.titulo)}"></div>
            <div class="field"><label>Link (opcional)</label><input type="text" data-idx="${idx}" data-cidx="${ci}" data-card-sub="url" value="${esc(c.url)}"></div>
            <div class="field field--full"><label>Descrição</label><textarea style="min-height:60px;" data-idx="${idx}" data-cidx="${ci}" data-card-sub="texto">${esc(c.texto)}</textarea></div>
          </div>
        </div>
      `).join("");
      return `
        <div class="field-grid field-grid--3">
          <div class="field"><label>Selo da seção</label><input type="text" data-blk-field="selo" data-idx="${idx}" value="${esc(b.selo)}"></div>
          <div class="field"><label>Título da seção</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field"><label>Colunas</label>
            <select data-blk-field="colunas" data-idx="${idx}">
              <option value="3" ${b.colunas !== 2 ? "selected" : ""}>3 Colunas</option>
              <option value="2" ${b.colunas === 2 ? "selected" : ""}>2 Colunas</option>
            </select>
          </div>
          <div class="field field--full"><label>Subtítulo</label><input type="text" data-blk-field="subtitulo" data-idx="${idx}" value="${esc(b.subtitulo)}"></div>
        </div>
        ${subCards}
        <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-add-subcard="${idx}">+ Adicionar Card na Grade</button>
      `;
    }
    if (b.tipo === "imagem-texto") {
      return `
        <div class="field-grid">
          <div class="field"><label>Selo</label><input type="text" data-blk-field="selo" data-idx="${idx}" value="${esc(b.selo)}"></div>
          <div class="field"><label>Título</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field field--full">
            <label>Imagem (cole o caminho/URL ou envie do computador)</label>
            <div class="img-upload-row">
              <img src="${esc(b.imagem || "assets/images/hero-inclusao.jpg")}" alt="" class="img-preview-mini">
              <input type="text" style="flex:1;" data-blk-field="imagem" data-idx="${idx}" value="${esc(b.imagem)}">
              <label class="adm-btn adm-btn--outline adm-btn--sm" style="cursor:pointer;">
                Enviar Foto
                <input type="file" accept="image/*" style="display:none;" data-blk-img-upload="${idx}">
              </label>
            </div>
          </div>
          <div class="field field--full"><label>Texto</label><textarea data-blk-field="texto" data-idx="${idx}">${esc(b.texto)}</textarea></div>
          <div class="field"><label>Texto do botão (opcional)</label><input type="text" data-blk-field="botaoTexto" data-idx="${idx}" value="${esc(b.botaoTexto)}"></div>
          <div class="field"><label>Link do botão</label><input type="text" data-blk-field="botaoUrl" data-idx="${idx}" value="${esc(b.botaoUrl)}"></div>
          <div class="field field--full">
            <label style="display:inline-flex; align-items:center; gap:8px; cursor:pointer;">
              <input type="checkbox" data-blk-field="imagemDireita" data-idx="${idx}" ${b.imagemDireita ? "checked" : ""}>
              Exibir imagem à direita do texto
            </label>
          </div>
        </div>
      `;
    }
    if (b.tipo === "pdf") {
      return `
        <div class="field-grid">
          <div class="field"><label>Título do documento</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field"><label>Link do PDF no Google Drive</label><input type="url" data-blk-field="url" data-idx="${idx}" value="${esc(b.url)}"></div>
          <div class="field field--full"><label>Descrição</label><textarea data-blk-field="texto" data-idx="${idx}">${esc(b.texto)}</textarea></div>
        </div>
      `;
    }
    if (b.tipo === "video") {
      return `
        <div class="field-grid">
          <div class="field"><label>Selo</label><input type="text" data-blk-field="selo" data-idx="${idx}" value="${esc(b.selo)}"></div>
          <div class="field"><label>Título do vídeo</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field field--full"><label>Link do YouTube</label><input type="url" data-blk-field="youtubeUrl" data-idx="${idx}" value="${esc(b.youtubeUrl)}" placeholder="https://www.youtube.com/watch?v=..."></div>
          <div class="field field--full"><label>Descrição (opcional)</label><textarea data-blk-field="texto" data-idx="${idx}">${esc(b.texto)}</textarea></div>
        </div>
      `;
    }
    if (b.tipo === "cta") {
      return `
        <div class="field-grid">
          <div class="field"><label>Selo</label><input type="text" data-blk-field="selo" data-idx="${idx}" value="${esc(b.selo)}"></div>
          <div class="field"><label>Título em destaque</label><input type="text" data-blk-field="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field field--full"><label>Texto de apoio</label><textarea data-blk-field="texto" data-idx="${idx}">${esc(b.texto)}</textarea></div>
          <div class="field"><label>Texto do botão</label><input type="text" data-blk-field="botaoTexto" data-idx="${idx}" value="${esc(b.botaoTexto)}"></div>
          <div class="field"><label>Link do botão</label><input type="text" data-blk-field="botaoUrl" data-idx="${idx}" value="${esc(b.botaoUrl)}"></div>
        </div>
      `;
    }
    return "";
  }

  // =========================================================================
  // 2. CAPA, CORES & DADOS INSTITUCIONAIS
  // =========================================================================
  function renderIdentidade() {
    const mount = document.getElementById("identidade-form-mount");
    const h = state.homeHero;
    const inst = state.instituicao;
    const tema = state.meta.tema;

    mount.innerHTML = `
      <div class="adm-card">
        <h3>🎨 Identidade &amp; Cores do Portal</h3>
        <div class="field-grid">
          <div class="field"><label>Nome do Portal</label><input type="text" data-inst="nome" value="${esc(inst.nome)}"></div>
          <div class="field"><label>Subtítulo no Cabeçalho</label><input type="text" data-inst="subtitulo" value="${esc(inst.subtitulo)}"></div>
          <div class="field"><label>Cor Principal da Marca</label>
            <div style="display:flex; gap:10px; align-items:center;">
              <input type="color" data-tema="corPrimaria" value="${esc(tema.corPrimaria || "#0B4F5C")}" style="width:52px; height:40px; border:none; cursor:pointer;">
              <span class="field-help">Padrão institucional: #0B4F5C</span>
            </div>
          </div>
          <div class="field"><label>Cor de Destaque (Botões / Selos)</label>
            <div style="display:flex; gap:10px; align-items:center;">
              <input type="color" data-tema="corDestaque" value="${esc(tema.corDestaque || "#C86D2D")}" style="width:52px; height:40px; border:none; cursor:pointer;">
              <span class="field-help">Padrão acolhedor: #C86D2D</span>
            </div>
          </div>
        </div>
      </div>

      <div class="adm-card">
        <h3>🏠 Capa da Página Inicial (Hero)</h3>
        <div class="field-grid field-grid--3">
          <div class="field field--full"><label>Selo Superior</label><input type="text" data-hero="selo" value="${esc(h.selo)}"></div>
          <div class="field"><label>Título (início)</label><input type="text" data-hero="tituloAntes" value="${esc(h.tituloAntes)}"></div>
          <div class="field"><label>Título (destaque itálico)</label><input type="text" data-hero="tituloDestaque" value="${esc(h.tituloDestaque)}"></div>
          <div class="field"><label>Título (final)</label><input type="text" data-hero="tituloDepois" value="${esc(h.tituloDepois)}"></div>
          <div class="field field--full"><label>Texto de boas-vindas</label><textarea data-hero="descricao">${esc(h.descricao)}</textarea></div>
          <div class="field field--full">
            <label>Imagem principal da Capa</label>
            <div class="img-upload-row">
              <img src="${esc(h.imagem || "assets/images/hero-inclusao.jpg")}" alt="" class="img-preview-mini">
              <input type="text" style="flex:1;" data-hero="imagem" value="${esc(h.imagem)}">
              <label class="adm-btn adm-btn--outline adm-btn--sm" style="cursor:pointer;">
                Trocar Foto
                <input type="file" accept="image/*" style="display:none;" id="hero-img-upload">
              </label>
            </div>
          </div>
          <div class="field"><label>Botão Principal (texto)</label><input type="text" data-hero="ctaPrimarioTexto" value="${esc(h.ctaPrimarioTexto)}"></div>
          <div class="field"><label>Botão Principal (link)</label><input type="text" data-hero="ctaPrimarioUrl" value="${esc(h.ctaPrimarioUrl)}"></div>
          <div class="field"><label>Selo sobre a foto</label><input type="text" data-hero="seloFlutuanteTitulo" value="${esc(h.seloFlutuanteTitulo)}"></div>
        </div>
      </div>

      <div class="adm-card">
        <h3>📍 Dados de Contato e Rodapé</h3>
        <div class="field-grid">
          <div class="field"><label>Local / Escola Sede</label><input type="text" data-inst="local" value="${esc(inst.local)}"></div>
          <div class="field"><label>E-mail Institucional</label><input type="email" data-inst="email" value="${esc(inst.email)}"></div>
          <div class="field field--full"><label>Endereço Completo</label><input type="text" data-inst="endereco" value="${esc(inst.endereco)}"></div>
          <div class="field"><label>Telefone Fixo</label><input type="text" data-inst="telefoneFixo" value="${esc(inst.telefoneFixo)}"></div>
          <div class="field"><label>Celular / WhatsApp</label><input type="text" data-inst="celular" value="${esc(inst.celular)}"></div>
          <div class="field field--full"><label>Link do Formulário de Contato (Google Forms)</label><input type="url" data-inst="formContatoUrl" value="${esc(inst.formContatoUrl)}"></div>
        </div>
      </div>
    `;

    mount.querySelectorAll("[data-inst]").forEach((i) => i.addEventListener("input", () => { state.instituicao[i.getAttribute("data-inst")] = i.value; markDirty(false); }));
    mount.querySelectorAll("[data-hero]").forEach((i) => i.addEventListener("input", () => { state.homeHero[i.getAttribute("data-hero")] = i.value; markDirty(false); }));
    mount.querySelectorAll("[data-tema]").forEach((i) => i.addEventListener("input", () => { state.meta.tema[i.getAttribute("data-tema")] = i.value; markDirty(false); }));
    document.getElementById("hero-img-upload")?.addEventListener("change", (ev) => {
      handleImageFileUpload(ev.target.files[0], (url) => { state.homeHero.imagem = url; markDirty(true); renderIdentidade(); });
    });
  }

  // =========================================================================
  // 3. GESTORES DE ACERVOS (Cursos, Documentos, Boas Práticas, PNLD, TA, Leis, Glossário, Equipe)
  // =========================================================================
  function renderCursos() {
    const mount = document.getElementById("cursos-crud-mount");
    mount.innerHTML = state.cursos.map((c, idx) => `
      <div class="crud-item">
        <div class="crud-item__top">
          <strong>🎓 ${esc(c.titulo || "Novo Curso")}</strong>
          <div style="display:flex; gap:8px;">
            <label style="font-size:0.8rem; font-weight:700; display:inline-flex; align-items:center; gap:5px;">
              <input type="checkbox" data-curso="destaque" data-idx="${idx}" ${c.destaque ? "checked" : ""}> Destaque na Home
            </label>
            <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-curso="${idx}">Excluir</button>
          </div>
        </div>
        <div class="field-grid">
          <div class="field"><label>Título do Curso</label><input type="text" data-curso="titulo" data-idx="${idx}" value="${esc(c.titulo)}"></div>
          <div class="field"><label>Status / Selo</label><input type="text" data-curso="status" data-idx="${idx}" value="${esc(c.status)}"></div>
          <div class="field"><label>Carga Horária</label><input type="text" data-curso="cargaHoraria" data-idx="${idx}" value="${esc(c.cargaHoraria)}"></div>
          <div class="field"><label>Período de Inscrições</label><input type="text" data-curso="periodoInscricoes" data-idx="${idx}" value="${esc(c.periodoInscricoes)}"></div>
          <div class="field field--full"><label>Formato das Aulas</label><input type="text" data-curso="formato" data-idx="${idx}" value="${esc(c.formato)}"></div>
          <div class="field field--full"><label>Link do Formulário de Inscrição</label><input type="url" data-curso="linkInscricao" data-idx="${idx}" value="${esc(c.linkInscricao)}"></div>
          <div class="field field--full"><label>Objetivo</label><textarea data-curso="objetivo" data-idx="${idx}">${esc(c.objetivo)}</textarea></div>
          <div class="field field--full"><label>Ementa</label><textarea data-curso="ementa" data-idx="${idx}">${esc(c.ementa)}</textarea></div>
          <div class="field field--full"><label>Público-Alvo (1 item por linha)</label><textarea data-curso="publicoAlvo" data-idx="${idx}">${esc((c.publicoAlvo || []).join("\n"))}</textarea></div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll("[data-curso]").forEach((inp) => {
      const fn = () => {
        const i = Number(inp.getAttribute("data-idx"));
        const f = inp.getAttribute("data-curso");
        if (f === "destaque") state.cursos[i].destaque = inp.checked;
        else if (f === "publicoAlvo") state.cursos[i].publicoAlvo = inp.value.split("\n").map((s) => s.trim()).filter(Boolean);
        else state.cursos[i][f] = inp.value;
        markDirty(false);
      };
      inp.addEventListener("input", fn);
      inp.addEventListener("change", fn);
    });
    mount.querySelectorAll("[data-del-curso]").forEach((b) => b.addEventListener("click", () => {
      state.cursos.splice(Number(b.getAttribute("data-del-curso")), 1);
      markDirty(false); renderCursos();
    }));
  }

  function renderDocs() {
    const mount = document.getElementById("docs-crud-mount");
    mount.innerHTML = state.publicacoesModelos.map((d, idx) => `
      <div class="crud-item">
        <div class="crud-item__top">
          <strong>📄 ${esc(d.titulo || "Novo Documento")}</strong>
          <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-doc="${idx}">Excluir</button>
        </div>
        <div class="field-grid field-grid--3">
          <div class="field"><label>Tipo</label>
            <select data-doc="tipo" data-idx="${idx}">
              <option value="Publicações" ${d.tipo === "Publicações" ? "selected" : ""}>Publicações</option>
              <option value="Modelos de Documentos" ${d.tipo === "Modelos de Documentos" ? "selected" : ""}>Modelos de Documentos</option>
            </select>
          </div>
          <div class="field"><label>Categoria</label><input type="text" data-doc="categoria" data-idx="${idx}" value="${esc(d.categoria)}"></div>
          <div class="field"><label>Status</label><input type="text" data-doc="status" data-idx="${idx}" value="${esc(d.status)}"></div>
          <div class="field"><label>Título</label><input type="text" data-doc="titulo" data-idx="${idx}" value="${esc(d.titulo)}"></div>
          <div class="field"><label>Link do PDF (Google Drive / URL)</label><input type="url" data-doc="url" data-idx="${idx}" value="${esc(d.url)}" placeholder="https://drive.google.com/..."></div>
          <div class="field field--full"><label>Descrição</label><textarea style="min-height:64px;" data-doc="descricao" data-idx="${idx}">${esc(d.descricao)}</textarea></div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll("[data-doc]").forEach((inp) => inp.addEventListener("input", () => {
      const i = Number(inp.getAttribute("data-idx"));
      state.publicacoesModelos[i][inp.getAttribute("data-doc")] = inp.value;
      if (inp.getAttribute("data-doc") === "url" && inp.value.trim()) {
        state.publicacoesModelos[i].status = "Disponível";
      }
      markDirty(false);
    }));
    mount.querySelectorAll("[data-del-doc]").forEach((b) => b.addEventListener("click", () => {
      state.publicacoesModelos.splice(Number(b.getAttribute("data-del-doc")), 1);
      markDirty(false); renderDocs();
    }));
  }

  function renderBoasPraticas() {
    const mount = document.getElementById("bp-crud-mount");
    mount.innerHTML = state.boasPraticas.map((b, idx) => `
      <div class="crud-item">
        <div class="crud-item__top">
          <strong>⭐ ${esc(b.titulo || "Nova Boa Prática")}</strong>
          <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-bp="${idx}">Excluir</button>
        </div>
        <div class="field-grid field-grid--3">
          <div class="field"><label>Eixo Temático</label><input type="text" data-bp="eixo" data-idx="${idx}" value="${esc(b.eixo)}"></div>
          <div class="field"><label>Escola / Município</label><input type="text" data-bp="escola" data-idx="${idx}" value="${esc(b.escola)}"></div>
          <div class="field"><label>Autor(es)</label><input type="text" data-bp="autor" data-idx="${idx}" value="${esc(b.autor)}"></div>
          <div class="field"><label>Título da Prática</label><input type="text" data-bp="titulo" data-idx="${idx}" value="${esc(b.titulo)}"></div>
          <div class="field"><label>Link do Relato / Fotos (opcional)</label><input type="url" data-bp="link" data-idx="${idx}" value="${esc(b.link)}"></div>
          <div class="field field--full"><label>Resumo da Experiência</label><textarea style="min-height:70px;" data-bp="resumo" data-idx="${idx}">${esc(b.resumo)}</textarea></div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll("[data-bp]").forEach((inp) => inp.addEventListener("input", () => {
      state.boasPraticas[Number(inp.getAttribute("data-idx"))][inp.getAttribute("data-bp")] = inp.value;
      markDirty(false);
    }));
    mount.querySelectorAll("[data-del-bp]").forEach((b) => b.addEventListener("click", () => {
      state.boasPraticas.splice(Number(b.getAttribute("data-del-bp")), 1);
      markDirty(false); renderBoasPraticas();
    }));
  }

  function renderPnld() {
    const mount = document.getElementById("pnld-crud-mount");
    mount.innerHTML = state.pnld2026.map((p, idx) => `
      <div class="crud-item">
        <div class="crud-item__top">
          <strong>📚 ${esc(p.area || "Nova Área")}</strong>
          <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-pnld="${idx}">Excluir</button>
        </div>
        <div class="field-grid">
          <div class="field"><label>Área do Conhecimento</label><input type="text" data-pnld="area" data-idx="${idx}" value="${esc(p.area)}"></div>
          <div class="field"><label>Subtítulo</label><input type="text" data-pnld="subtitulo" data-idx="${idx}" value="${esc(p.subtitulo)}"></div>
          <div class="field field--full"><label>Link do Catálogo (Google Docs / PDF)</label><input type="url" data-pnld="url" data-idx="${idx}" value="${esc(p.url)}"></div>
          <div class="field field--full">
            <label>Imagem de Capa</label>
            <div class="img-upload-row">
              <img src="${esc(p.imagem || "")}" alt="" class="img-preview-mini">
              <input type="text" style="flex:1;" data-pnld="imagem" data-idx="${idx}" value="${esc(p.imagem)}">
              <label class="adm-btn adm-btn--outline adm-btn--sm" style="cursor:pointer;">
                Enviar Capa
                <input type="file" accept="image/*" style="display:none;" data-pnld-upload="${idx}">
              </label>
            </div>
          </div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll("[data-pnld]").forEach((inp) => inp.addEventListener("input", () => {
      state.pnld2026[Number(inp.getAttribute("data-idx"))][inp.getAttribute("data-pnld")] = inp.value;
      markDirty(false);
    }));
    mount.querySelectorAll("[data-pnld-upload]").forEach((inp) => inp.addEventListener("change", () => {
      const i = Number(inp.getAttribute("data-pnld-upload"));
      handleImageFileUpload(inp.files[0], (url) => { state.pnld2026[i].imagem = url; markDirty(false); renderPnld(); });
    }));
    mount.querySelectorAll("[data-del-pnld]").forEach((b) => b.addEventListener("click", () => {
      state.pnld2026.splice(Number(b.getAttribute("data-del-pnld")), 1);
      markDirty(false); renderPnld();
    }));
  }

  function renderAssistivas() {
    const mount = document.getElementById("assistivas-crud-mount");
    const pdf = state.tecnologiasAssistivas.pdfPrancha;
    const videos = state.tecnologiasAssistivas.videos;

    mount.innerHTML = `
      <div class="adm-card">
        <h3>📄 PDF em Destaque (Prancha de Comunicação)</h3>
        <div class="field-grid">
          <div class="field"><label>Título</label><input type="text" data-pdf="titulo" value="${esc(pdf.titulo)}"></div>
          <div class="field"><label>Link do Google Drive</label><input type="url" data-pdf="viewUrl" value="${esc(pdf.viewUrl)}"></div>
          <div class="field field--full"><label>Descrição</label><textarea style="min-height:66px;" data-pdf="descricao">${esc(pdf.descricao)}</textarea></div>
        </div>
      </div>

      <div class="adm-card">
        <h3>🎬 Vídeos de Tecnologias Assistivas (${videos.length})</h3>
        ${videos.map((v, idx) => `
          <div class="crud-item">
            <div class="crud-item__top">
              <strong>${esc(v.titulo || "Novo Vídeo")}</strong>
              <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-vid="${idx}">Excluir</button>
            </div>
            <div class="field-grid field-grid--3">
              <div class="field"><label>Título do Vídeo</label><input type="text" data-vid="titulo" data-idx="${idx}" value="${esc(v.titulo)}"></div>
              <div class="field"><label>Categoria</label><input type="text" data-vid="categoria" data-idx="${idx}" value="${esc(v.categoria)}"></div>
              <div class="field"><label>Link ou ID do YouTube</label><input type="text" data-vid="id" data-idx="${idx}" value="${esc(v.id)}"></div>
              <div class="field field--full"><label>Descrição breve</label><input type="text" data-vid="desc" data-idx="${idx}" value="${esc(v.desc)}"></div>
            </div>
          </div>
        `).join("")}
      </div>
    `;

    mount.querySelectorAll("[data-pdf]").forEach((inp) => inp.addEventListener("input", () => {
      const f = inp.getAttribute("data-pdf");
      state.tecnologiasAssistivas.pdfPrancha[f] = inp.value;
      if (f === "viewUrl") state.tecnologiasAssistivas.pdfPrancha.previewUrl = inp.value;
      markDirty(false);
    }));
    mount.querySelectorAll("[data-vid]").forEach((inp) => inp.addEventListener("input", () => {
      state.tecnologiasAssistivas.videos[Number(inp.getAttribute("data-idx"))][inp.getAttribute("data-vid")] = inp.value;
      markDirty(false);
    }));
    mount.querySelectorAll("[data-del-vid]").forEach((b) => b.addEventListener("click", () => {
      state.tecnologiasAssistivas.videos.splice(Number(b.getAttribute("data-del-vid")), 1);
      markDirty(false); renderAssistivas();
    }));
  }

  function renderMarcoLegal() {
    const mount = document.getElementById("marco-crud-mount");
    mount.innerHTML = state.marcoLegal.map((m, idx) => `
      <div class="crud-item">
        <div class="crud-item__top">
          <strong>⚖️ ${esc(m.ano)} — ${esc(m.titulo)}</strong>
          <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-lei="${idx}">Excluir</button>
        </div>
        <div class="field-grid field-grid--3">
          <div class="field"><label>Ano</label><input type="text" data-lei="ano" data-idx="${idx}" value="${esc(m.ano)}"></div>
          <div class="field"><label>Âmbito</label>
            <select data-lei="ambito" data-idx="${idx}">
              <option value="Federal" ${m.ambito === "Federal" ? "selected" : ""}>Federal</option>
              <option value="Estadual (MG)" ${m.ambito === "Estadual (MG)" ? "selected" : ""}>Estadual (MG)</option>
              <option value="Internacional" ${m.ambito === "Internacional" ? "selected" : ""}>Internacional</option>
            </select>
          </div>
          <div class="field"><label>Número / Referência</label><input type="text" data-lei="numero" data-idx="${idx}" value="${esc(m.numero)}"></div>
          <div class="field"><label>Título</label><input type="text" data-lei="titulo" data-idx="${idx}" value="${esc(m.titulo)}"></div>
          <div class="field"><label>Link Oficial</label><input type="url" data-lei="link" data-idx="${idx}" value="${esc(m.link)}"></div>
          <div class="field field--full"><label>Resumo</label><textarea style="min-height:66px;" data-lei="resumo" data-idx="${idx}">${esc(m.resumo)}</textarea></div>
          <div class="field field--full"><label>Síntese de impacto para gestores e professores</label><textarea style="min-height:56px;" data-lei="impacto" data-idx="${idx}">${esc(m.impacto)}</textarea></div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll("[data-lei]").forEach((inp) => inp.addEventListener("input", () => {
      state.marcoLegal[Number(inp.getAttribute("data-idx"))][inp.getAttribute("data-lei")] = inp.value;
      markDirty(false);
    }));
    mount.querySelectorAll("[data-del-lei]").forEach((b) => b.addEventListener("click", () => {
      state.marcoLegal.splice(Number(b.getAttribute("data-del-lei")), 1);
      markDirty(false); renderMarcoLegal();
    }));
  }

  function renderGlossario() {
    const mount = document.getElementById("glossario-crud-mount");
    mount.innerHTML = state.glossario.map((g, idx) => `
      <div class="crud-item">
        <div class="crud-item__top">
          <strong>📖 ${esc(g.termo)}</strong>
          <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-termo="${idx}">Excluir</button>
        </div>
        <div class="field-grid">
          <div class="field"><label>Termo / Sigla</label><input type="text" data-termo="termo" data-idx="${idx}" value="${esc(g.termo)}"></div>
          <div class="field"><label>Letra Inicial</label><input type="text" maxlength="1" data-termo="letra" data-idx="${idx}" value="${esc(g.letra)}"></div>
          <div class="field field--full"><label>Definição</label><textarea style="min-height:66px;" data-termo="definicao" data-idx="${idx}">${esc(g.definicao)}</textarea></div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll("[data-termo]").forEach((inp) => inp.addEventListener("input", () => {
      const i = Number(inp.getAttribute("data-idx"));
      const f = inp.getAttribute("data-termo");
      state.glossario[i][f] = f === "letra" ? inp.value.toUpperCase() : inp.value;
      if (f === "termo" && inp.value.trim()) {
        state.glossario[i].letra = inp.value.trim()[0].toUpperCase();
      }
      markDirty(false);
    }));
    mount.querySelectorAll("[data-del-termo]").forEach((b) => b.addEventListener("click", () => {
      state.glossario.splice(Number(b.getAttribute("data-del-termo")), 1);
      markDirty(false); renderGlossario();
    }));
  }

  function renderEquipe() {
    const mount = document.getElementById("equipe-crud-mount");
    function groupHtml(list, key, title) {
      return `
        <div class="adm-card">
          <h3>${title} (${list.length})</h3>
          ${list.map((m, idx) => `
            <div class="crud-item">
              <div class="crud-item__top">
                <strong>${esc(m.nome)}</strong>
                <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-eq="${key}" data-idx="${idx}">Excluir</button>
              </div>
              <div class="field-grid field-grid--3">
                <div class="field"><label>Nome</label><input type="text" data-eq="${key}" data-field="nome" data-idx="${idx}" value="${esc(m.nome)}"></div>
                <div class="field"><label>Cargo / Função</label><input type="text" data-eq="${key}" data-field="cargo" data-idx="${idx}" value="${esc(m.cargo)}"></div>
                <div class="field"><label>E-mail Institucional</label><input type="email" data-eq="${key}" data-field="email" data-idx="${idx}" value="${esc(m.email)}"></div>
              </div>
            </div>
          `).join("")}
        </div>
      `;
    }

    mount.innerHTML =
      groupHtml(state.equipeCREI, "equipeCREI", "👥 Equipe CREI Paracatu") +
      groupHtml(state.equipeSAI, "equipeSAI", "🏛️ Equipe SAI da SRE Paracatu");

    mount.querySelectorAll("[data-eq]").forEach((inp) => inp.addEventListener("input", () => {
      const key = inp.getAttribute("data-eq");
      const i = Number(inp.getAttribute("data-idx"));
      const f = inp.getAttribute("data-field");
      state[key][i][f] = inp.value;
      if (f === "nome") {
        const parts = inp.value.trim().split(/\s+/).filter(Boolean);
        state[key][i].iniciais = ((parts[0]?.[0] || "C") + (parts[parts.length - 1]?.[0] || "R")).toUpperCase();
      }
      markDirty(false);
    }));
    mount.querySelectorAll("[data-del-eq]").forEach((b) => b.addEventListener("click", () => {
      state[b.getAttribute("data-del-eq")].splice(Number(b.getAttribute("data-idx")), 1);
      markDirty(false); renderEquipe();
    }));
  }

  // =========================================================================
  // 4. SEGURANÇA, PRIVILÉGIOS & PUBLICAÇÃO NA HOSPEDAGEM
  // =========================================================================
  function renderPublicacao() {
    const mount = document.getElementById("publicacao-mount");
    const savedRepo = JSON.parse(localStorage.getItem("crei_gh_repo_cfg") || "{}");

    mount.innerHTML = `
      <div class="adm-card">
        <h3>🚀 Conexão com a Hospedagem (Publicação Direta com Privilégio Administrativo)</h3>
        <div class="info-box">
          ${authMode === "cloud" && cloudCfg
            ? `<strong>Conectado com privilégio de publicação!</strong> Repositório <code>${esc(cloudCfg.owner)}/${esc(cloudCfg.repo)}</code> (branch <code>${esc(cloudCfg.branch)}</code>). Qualquer clique em <strong>Publicar no Site ao Vivo</strong> atualiza o site automaticamente.`
            : `<strong>Atualmente em Modo Local.</strong> Para publicar direto pelo navegador no site hospedado (GitHub Pages, Netlify, Vercel ou Cloudflare Pages), informe abaixo o repositório e seu <strong>Token Administrativo do GitHub</strong>.`
          }
        </div>
        <form id="inline-cloud-connect">
          <div class="field-grid">
            <div class="field"><label>Usuário / Organização GitHub</label><input type="text" id="pub-owner" value="${esc(cloudCfg?.owner || savedRepo.owner || "")}" required></div>
            <div class="field"><label>Nome do Repositório</label><input type="text" id="pub-repo" value="${esc(cloudCfg?.repo || savedRepo.repo || "")}" required></div>
            <div class="field"><label>Branch</label><input type="text" id="pub-branch" value="${esc(cloudCfg?.branch || savedRepo.branch || "main")}" required></div>
            <div class="field"><label>Subpasta (opcional)</label><input type="text" id="pub-basepath" value="${esc(cloudCfg?.basePath || savedRepo.basePath || "")}"></div>
            <div class="field field--full"><label>Token Administrativo (Fine-Grained PAT com permissão Contents: Read &amp; Write)</label><input type="password" id="pub-token" placeholder="github_pat_..." required></div>
          </div>
          <button type="submit" class="adm-btn adm-btn--success">Validar Privilégio e Conectar</button>
        </form>
      </div>

      <div class="adm-card">
        <h3>🔑 Alterar Senha Administrativa Local</h3>
        <p class="field-help" style="margin-bottom:14px;">A senha é armazenada somente em formato criptografado (hash SHA-256). Após alterar, clique em <strong>Publicar</strong> ou <strong>Baixar Arquivo Atualizado</strong> para gravar permanentemente.</p>
        <form id="change-pwd-form" class="field-grid">
          <div class="field"><label>Nova Senha Administrativa</label><input type="password" id="new-pwd-1" minlength="6" placeholder="Mínimo 6 caracteres" required></div>
          <div class="field"><label>Confirmar Nova Senha</label><input type="password" id="new-pwd-2" minlength="6" placeholder="Repita a nova senha" required></div>
          <div class="field field--full"><button type="submit" class="adm-btn adm-btn--primary">Atualizar Senha</button></div>
        </form>
      </div>

      <div class="adm-card">
        <h3>💾 Backup, Restauração e Modo Arquivo</h3>
        <p class="field-help" style="margin-bottom:14px;">Você pode salvar uma cópia de segurança de todo o conteúdo do site, importar um backup anterior ou restaurar o estado publicado.</p>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button type="button" class="adm-btn adm-btn--outline" id="btn-backup-export">⬇ Baixar Backup (site-content.json)</button>
          <label class="adm-btn adm-btn--outline" style="cursor:pointer;">
            ⬆ Importar Backup (JSON)
            <input type="file" accept="application/json" style="display:none;" id="btn-backup-import">
          </label>
          <button type="button" class="adm-btn adm-btn--danger" id="btn-reset-draft">↺ Descartar Rascunho e Restaurar Original</button>
        </div>
      </div>
    `;

    document.getElementById("inline-cloud-connect").addEventListener("submit", async (e) => {
      e.preventDefault();
      const cfg = {
        owner: document.getElementById("pub-owner").value.trim(),
        repo: document.getElementById("pub-repo").value.trim(),
        branch: document.getElementById("pub-branch").value.trim() || "main",
        basePath: document.getElementById("pub-basepath").value.trim(),
        token: document.getElementById("pub-token").value.trim()
      };
      try {
        await verifyCloudAdmin(cfg);
        authMode = "cloud";
        localStorage.setItem("crei_gh_repo_cfg", JSON.stringify({ owner: cfg.owner, repo: cfg.repo, branch: cfg.branch, basePath: cfg.basePath }));
        sessionStorage.setItem("crei_admin_session", JSON.stringify({ mode: "cloud", cfg }));
        const badge = document.getElementById("privilege-badge");
        badge.textContent = `🟢 Admin Nuvem (${cfg.owner}/${cfg.repo})`;
        badge.className = "status-pill status-pill--cloud";
        renderPublicacao();
        toast("Conectado com privilégio de publicação na hospedagem!");
      } catch (err) {
        toast("Falha ao conectar: " + err.message);
      }
    });

    document.getElementById("change-pwd-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const p1 = document.getElementById("new-pwd-1").value;
      const p2 = document.getElementById("new-pwd-2").value;
      if (p1 !== p2) { toast("As senhas não coincidem."); return; }
      state.meta.seguranca.adminSenhaHash = sha256Hex(p1);
      markDirty(false);
      e.target.reset();
      toast("Nova senha administrativa aplicada (lembre-se de Publicar ou Baixar o arquivo)!");
    });

    document.getElementById("btn-backup-export").addEventListener("click", exportContentFile);
    document.getElementById("btn-backup-import").addEventListener("change", (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          state = ensureSchema(JSON.parse(r.result));
          markDirty(true);
          renderAllViews();
          toast("Backup importado com sucesso!");
        } catch (err) {
          toast("Arquivo JSON inválido.");
        }
      };
      r.readAsText(f);
    });
    document.getElementById("btn-reset-draft").addEventListener("click", () => {
      localStorage.removeItem("crei_admin_draft");
      state = deepClone(baseData);
      dirty = false;
      document.getElementById("dirty-badge").style.display = "none";
      renderAllViews();
      refreshLivePreview();
      toast("Rascunho descartado. Conteúdo restaurado para a versão publicada.");
    });
  }

  function renderAllViews() {
    renderBlocksEditor();
    renderIdentidade();
    renderCursos();
    renderDocs();
    renderBoasPraticas();
    renderPnld();
    renderAssistivas();
    renderMarcoLegal();
    renderGlossario();
    renderEquipe();
    renderPublicacao();
  }

  // =========================================================================
  // Inicialização de Eventos Globais do Painel
  // =========================================================================
  function initWorkspaceControls() {
    document.querySelectorAll(".sidebar-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.getAttribute("data-view")));
    });

    document.getElementById("sidebar-toggle-btn")?.addEventListener("click", () => {
      document.getElementById("admin-sidebar").classList.toggle("is-open");
    });

    document.getElementById("page-selector")?.addEventListener("change", (e) => {
      currentPage = e.target.value;
      renderBlocksEditor();
      refreshLivePreview();
    });

    document.querySelectorAll("[data-add-block]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tipo = btn.getAttribute("data-add-block");
        state.blocosPorPagina[currentPage] = state.blocosPorPagina[currentPage] || [];
        state.blocosPorPagina[currentPage].push(createDefaultBlock(tipo));
        markDirty(true);
        renderBlocksEditor();
        toast("Bloco adicionado! Edite os campos e confira na prévia abaixo.");
      });
    });

    document.querySelectorAll("[data-preview-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const size = btn.getAttribute("data-preview-size");
        const iframe = document.getElementById("live-preview-iframe");
        iframe.classList.remove("is-tablet", "is-mobile");
        if (size === "tablet") iframe.classList.add("is-tablet");
        if (size === "mobile") iframe.classList.add("is-mobile");
      });
    });

    document.getElementById("btn-refresh-preview")?.addEventListener("click", refreshLivePreview);
    document.getElementById("btn-save-draft")?.addEventListener("click", () => { saveDraftToStorage(true); refreshLivePreview(); });
    document.getElementById("btn-export-json")?.addEventListener("click", exportContentFile);
    document.getElementById("btn-publish-cloud")?.addEventListener("click", publishToCloud);

    // Botões "+ Novo" dos acervos
    document.getElementById("btn-add-curso")?.addEventListener("click", () => {
      state.cursos.unshift({
        id: "curso-" + Date.now(), destaque: false, status: "Inscrições Abertas", certificacao: "Certificação SRE Paracatu",
        titulo: "Novo Curso / Oficina", objetivo: "Descreva o objetivo da formação.", ementa: "Descreva a ementa.",
        cargaHoraria: "40 horas", formato: "On-line (Google Meet)", periodoInscricoes: "A definir",
        imagem: "assets/images/formacao-equipe.jpg", linkInscricao: "", textoBotao: "INSCREVA-SE", publicoAlvo: ["Professores da rede pública"]
      });
      markDirty(false); renderCursos();
    });

    document.getElementById("btn-add-doc")?.addEventListener("click", () => {
      state.publicacoesModelos.unshift({
        tipo: "Publicações", categoria: "Guia Técnico", titulo: "Nova Publicação / Modelo",
        descricao: "Descrição breve do documento em PDF.", status: "Disponível", url: ""
      });
      markDirty(false); renderDocs();
    });

    document.getElementById("btn-add-bp")?.addEventListener("click", () => {
      state.boasPraticas.unshift({
        id: "bp-" + Date.now(), eixo: "Acessibilização Curricular", escola: "Escola Estadual",
        titulo: "Nova Experiência Inclusiva", resumo: "Conte os objetivos e resultados alcançados na escola.", autor: "Equipe Escolar", link: ""
      });
      markDirty(false); renderBoasPraticas();
    });

    document.getElementById("btn-add-pnld")?.addEventListener("click", () => {
      state.pnld2026.push({
        area: "Nova Área", subtitulo: "Obras aprovadas · PNLD", imagem: "assets/images/pnld-linguagens.png", url: ""
      });
      markDirty(false); renderPnld();
    });

    document.getElementById("btn-add-video")?.addEventListener("click", () => {
      state.tecnologiasAssistivas.videos.unshift({
        id: "Ow2hXWufVE0", titulo: "Novo Vídeo de Tecnologia Assistiva", categoria: "Fundamentos", desc: "Descrição breve do vídeo."
      });
      markDirty(false); renderAssistivas();
    });

    document.getElementById("btn-add-lei")?.addEventListener("click", () => {
      state.marcoLegal.push({
        ano: String(new Date().getFullYear()), titulo: "Nova Norma / Resolução", numero: "Resolução SEE/MG",
        ambito: "Estadual (MG)", resumo: "Resumo da normativa.", impacto: "Impacto prático para a gestão e sala de aula.", link: ""
      });
      markDirty(false); renderMarcoLegal();
    });

    document.getElementById("btn-add-termo")?.addEventListener("click", () => {
      state.glossario.unshift({ letra: "D", termo: "DUA (Desenho Universal para a Aprendizagem)", definicao: "Abordagem pedagógica que planeja ambientes e recursos flexíveis desde a origem para atender à diversidade de estudantes." });
      markDirty(false); renderGlossario();
    });

    document.getElementById("btn-add-crei")?.addEventListener("click", () => {
      state.equipeCREI.push({ nome: "Novo Integrante", cargo: "Equipe CREI Paracatu", iniciais: "NI", email: "ceei.creiparacatu@educacao.mg.gov.br" });
      markDirty(false); renderEquipe();
    });

    document.getElementById("btn-add-sai")?.addEventListener("click", () => {
      state.equipeSAI.push({ nome: "Novo Integrante SAI", cargo: "Equipe SAI da SRE Paracatu", iniciais: "NS", email: "ceei.creiparacatu@educacao.mg.gov.br" });
      markDirty(false); renderEquipe();
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await loadInitialBaseData();
    initAuthUI();
    initWorkspaceControls();

    // Restaura sessão ativa nesta aba, se houver
    try {
      const sess = JSON.parse(sessionStorage.getItem("crei_admin_session") || "null");
      if (sess && sess.mode === "cloud" && sess.cfg) {
        await verifyCloudAdmin(sess.cfg);
        enterAdminApp("cloud", `🟢 Admin Nuvem (${sess.cfg.owner}/${sess.cfg.repo})`);
      } else if (sess && sess.mode === "local") {
        enterAdminApp("local", "🟡 Admin Local / Pré-visualização");
      }
    } catch (e) {
      sessionStorage.removeItem("crei_admin_session");
    }
  });
})();
