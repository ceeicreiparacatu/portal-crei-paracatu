# Guia de Hospedagem e Administração Visual — Portal CREI Paracatu

O portal modernizado agora conta com um **Painel Administrativo Visual em Blocos embutido no próprio site (`admin.html`)**, permitindo editar páginas, adicionar blocos visuais, cadastrar cursos, PDFs, vídeos, leis, glossário, boas práticas e equipe **diretamente pelo navegador — sem abrir código e sem depender deste projeto no computador**.

---

## 1. Como Hospedar Gratuitamente com Publicação Direta pelo Painel Admin ⭐ (Recomendado)

Para que o botão **"🚀 Publicar no Site ao Vivo"** dentro de `seusite.com/admin.html` salve as alterações com **privilégios administrativos reais** e atualize o site automaticamente para todos os visitantes:

### Passo A — Suba o site no GitHub (gratuito)
1. Crie uma conta gratuita em **https://github.com** e clique em **New repository** (ex.: `portal-crei-paracatu`, marcado como *Public*).
2. Clique em **Add file → Upload files** e arraste todo o conteúdo da pasta `crei-paracatu-moderno` (`index.html`, `admin.html`, demais `.html` e a pasta `assets/`).
3. Clique em **Commit changes**.

### Passo B — Ative a hospedagem gratuita (escolha 1 das 3 opções)
- **GitHub Pages (mais simples, tudo no mesmo lugar):**
  - No repositório, vá em **Settings → Pages**.
  - Em **Branch**, selecione `main` e `/ (root)` → **Save**.
  - Seu site estará no ar em `https://SEU-USUARIO.github.io/portal-crei-paracatu/` e o painel em `https://SEU-USUARIO.github.io/portal-crei-paracatu/admin.html`.
- **Netlify / Vercel / Cloudflare Pages (CDN ultrarrápida + domínio customizado gratuito):**
  - Conecte sua conta gratuita ao repositório do GitHub.
  - Sempre que você clicar em **Publicar** no `admin.html`, a hospedagem detecta a atualização e publica o site novo automaticamente em ~30 segundos!

### Passo C — Crie o Token Administrativo (Privilégio Real de Escrita)
1. No GitHub, acesse **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Em **Repository access**, selecione **Only select repositories** e marque apenas `portal-crei-paracatu`.
3. Em **Repository permissions**, habilite apenas **Contents → Read and write**.
4. Gere o token (`github_pat_...`) e guarde-o em local seguro (apenas administradores autorizados devem tê-lo).

> **Segurança real:** O GitHub verifica criptograficamente se o token pertence a alguém com permissão de publicação no repositório. Visitantes comuns **não conseguem** alterar o site. Além disso, cada publicação gera um histórico automático de versões no GitHub, permitindo desfazer qualquer alteração se necessário.

---

## 2. Como Usar o Painel Administrativo Visual (`admin.html`)

Acesse **`seusite.com/admin.html`** (ou clique em **"Área Administrativa"** no rodapé do site):

1. **Aba "Publicação na Nuvem (GitHub)":** informe seu usuário, nome do repositório, branch (`main`) e seu Token Administrativo para entrar com privilégios de publicação ao vivo.
2. **Aba "Acesso Local / Senha":** ideal para testar localmente ou preparar rascunhos.
   - **Senha inicial padrão:** `crei2026`
   - **Importante:** altere essa senha na aba **🔐 Segurança & Publicação** assim que fizer seu primeiro acesso.

### O que você pode editar visualmente em blocos (sem programar):
- **🧱 Blocos das Páginas:** selecione qualquer uma das 11 páginas do site e adicione com 1 clique:
  - *Aviso / Comunicado*, *Texto Editorial*, *Grade de Cards (2 ou 3 colunas)*, *Imagem + Texto* (com envio de foto direto do computador), *Documento / PDF do Google Drive*, *Vídeo do YouTube* e *Banner Chamada (CTA)*.
  - Arraste e solte para reordenar, duplique, oculte sem apagar e veja a **Pré-visualização ao Vivo em Desktop, Tablet e Celular** dentro da própria tela!
- **🏠 Capa, Cores e Contato:** altere o título principal da Home, imagem de destaque, cores da identidade visual, endereço, telefones e e-mail do rodapé.
- **🎓 Formação Continuada:** edite o Curso PDI ou cadastre novos cursos e oficinas com datas, carga horária e link de inscrição.
- **📄 Publicações e Modelos / ⭐ Boas Práticas / 📚 PNLD / ♿ Tecnologias Assistivas / ⚖️ Marco Legal / 📖 Glossário / 👥 Equipe:** gerenciadores visuais prontos para incluir, editar ou remover qualquer item.

---

## 3. Alternativa Rápida sem GitHub (Netlify Drop)

Se preferir hospedar apenas arrastando a pasta em **https://app.netlify.com/drop**:
1. Faça as edições visuais no `admin.html` usando o **Acesso Local**.
2. Clique em **Baixar Arquivo Atualizado** (`site-content.json`) e substitua o arquivo em `crei-paracatu-moderno/assets/js/site-content.json`.
3. Arraste a pasta atualizada novamente no painel do Netlify.
