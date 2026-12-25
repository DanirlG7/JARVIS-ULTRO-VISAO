# Handoff — Frontend (`02-web-hud`)

Documento de transição para abrir um **novo chat de frontend** sem perder contexto, decisões visuais ou métricas já validadas.

---

## 1. Estado Atual do Git
- **Branch:** `sprint/7-frontend` (rastreada em `origin/sprint/7-frontend`)
- **Base funcional validada:** commit atual (Open Finance V2 + Arena de Debate fullscreen `ultron:debate` em `sprint/7-frontend`, `24/24` Vitest, `vite build` `3.28s`)
- **Commits recentes (pontos de restauração):**
  - `(atual)` — Adiciona overlay fullscreen **Arena de Debate** (`UltronDebateOverlay.tsx`) em obsidian com pipeline visual 3 agentes, `ReportMarkdown`, histórico da sessão, drawer `user_overrides` e correção de race de foco nos overlays
  - `ee934ec` — Adiciona overlay fullscreen **Open Finance & FinOps V2** (`ultron:finops`) em obsidian monocromático, `MoneyText` tabular-nums, `Orçamentos` 2 colunas com slider `.of-range`, `Investimentos` com donut `6px`, 6 estados simuláveis, `forceSensitive: true` (ADR-011) e telemetria real de `/api/quotas`
  - `77d9597` — Adiciona syntax highlighting colorido sem deps (`codeHighlight.ts`), numeração de linhas, `Quebrar` e animações de chegada na resposta do chat
  - `7406e38` — Centraliza placeholder do `PromptComposer` e adiciona renderização rica de relatórios (`markdownParser`, `ReportMarkdown`, `reportExport`) com tabelas GFM, checklists animados, callouts, timeline, código e export `.md`/PDF
  - `7e7ef7b` — Unifica `PC WORK` (`embedded`) no mesmo bloco de vidro dos agentes com divisor `h-px` e alinhamento de `1px` corrigido (`px-[9px]`)
  - `88782e2` — Suaviza `PcStatusBadge3D` para vidro escuro discreto e equilibra barra esquerda em 3 grupos simétricos (`max-w-[736px]`)
  - `41e64f3` — Unifica controles da conversa no `PromptComposer` (`max-w-3xl`), libera topo e adiciona `PcStatusBadge3D` abaixo dos agentes
  - `071508d` — Empilha `PersonaSwitcher` verticalmente (`grid-rows-3`) na lateral direita do composer com `[2%] [↑]` puxados à esquerda
  - `a3bc51f` — Move seletor de personas para `PromptComposer` (`PersonaSwitcher.tsx`) com slider animado, remove ponto final e deixa `grid-cols-3` simétrico
  - `18c00f6` — Corrige overflow mobile (`Monitor`/`Organizador` `0 px` em `390×844`) e evita `HTTP 422` sem `ALLOWED_ROOTS`
  - `2b8168e` — Refatora `VisaoModules.tsx` (`1136` → `4` linhas barrel) em 4 submódulos sob `components/modules/visao/`
  - `ae33d06` — Refatora `OrganizerTabsSecondary.tsx` (`1221` → `14` linhas barrel) em 3 submódulos
  - `d9ea0ea` — Refatora `JarvisMonitorModule.tsx` (`1796` → `489` linhas) em 5 submódulos de abas sem mudança visual
  - `7c84cbc` — Amplia regra de rotação de chat para `~60–80` turnos do usuário
  - `86eebf6` — Refatora `ruixen-moon-chat.tsx` (`1165` → `721` linhas) em 4 módulos coesos sem mudança visual
  - `710fe9d` — Restaura `activeCommand` e anexos (preservando `previewUrl`) ao falhar `/api/ask`
  - `d0feb81` — Revisão ao vivo + correções de proxy offline `:8775`, dedupe `:8765`, abort real, bolha `Você` e teclado/a11y
  - `98f7fde` — `ComplexitySelect` customizado, header `sm:grid-cols-[1fr_auto_1fr]`, `SidebarPanel` interativa (busca `<mark>`, thumb deslizante, grupos recolhíveis, spotlight/tilt 3D), `QuotaReactorCard` com `HoloCube` lazy e `PersonaOrb` 3D no topo e na sidebar
  - `6058821` — Regra de rotação automática de chat e handoff
  - `4605744` — Criação da regra de rotação e `HANDOFF_FRONTEND.md`
  - `d329400` — Responsividade 6 viewports (`100dvh`, `viewport-fit=cover`, header mobile 2 linhas, toolbar mobile compacta, footer `z-10`)
  - `33989a4` — Refino de partículas, code-splitting dos 13 módulos, `.org-hud` isolado, `@fontsource` local, skeleton HTML inline, banner offline zero-CLS, LCP/CWV medido
  - `3ea6f04` — Select de complexidade centralizado (`appearance-none` + `ChevronDown`) *(substituído por `ComplexitySelect` popover)*
  - `0fc03ad` — Pills da barra do prompt alinhados em `h-8 rounded-full`
  - `a310f37` — Títulos principais sem ponto final (`J.A.R.V.I.S`, `U.L.T.R.O.N`, `V.I.S.Ã.O`)
  - `482905d` — `ParticleTitle` centralizado em `top-[38%]` no modo zen
- **Nota de push no Windows:** `schannel` falha com `SEC_E_UNTRUSTED_ROOT`. Usar `git -c http.sslBackend=openssl push origin sprint/7-frontend` (mantém verificação TLS estrita; **nunca** desativar `sslVerify`).
- **Fronteira de escopo:** não alterar `01-cloud-core/` nem `03-local-worker/` sem necessidade expressa registrada em `docs/DECISOES.md`.

---

## 2. Decisões Visuais Travadas (Não Desfazer)
- **Acesso direto local:** sem tela de login (`HUD_AUTH_ENABLED=false` em `docker-compose.pc.yml`, ADR-025).
- **Título central (`ParticleTitle.tsx`):** manter aparência **branca + azul brilhante** (`lighter`, 14 clusters `inSwarm = 0.72`, `swirlArc`, onda de brilho e cintilação em cruz) + correções mantidas: `shiftX/shiftY` no rewind, ignorar `resize` mobile quando o título não muda, `pointerup`/`pointercancel`, `SMALL_FONT < 28px` virando texto sólido, e `title.style.color = "transparent"` apenas após `build()` com pontos prontos.
- **Títulos das personas:** `J.A.R.V.I.S`, `U.L.T.R.O.N`, `V.I.S.Ã.O` (sem ponto final).
- **`ParticleLoading.tsx`:** modo `compact` (nome acima da resposta) forma em `0.8s`, vira texto sólido nítido e para o `requestAnimationFrame`.
- **`ParticleSphere` (`particle-sphere.tsx`):** `3500` desktop / `2000` mobile, `dpr` `1.5` no mobile (`2` no desktop), boot adiado 1 `rAF`, `pointerup`/`pointercancel`, cores por persona vindas de `PersonaThemeContext.tsx`.
- **Mini célula 3D (`HoloCube.tsx`):** canvas HiDPI `36×36` com núcleo + 72 partículas em enxame.
- **Layout principal:**
  - `100dvh` + `viewport-fit=cover` (App, PersonaThemeContext e skeleton em `index.html`).
  - Topo livre sobre a esfera (`ChatHeader.tsx` retorna `null` com chat visível e exibe apenas o botão flutuante `Mostrar chat` quando `hideChat=true`).
  - Composer `max-w-[736px]` unificado: barra esquerda dividida em 3 grupos com 2 divisores sutis (`[📎 | 🎤] │ [Local | RAG | Normal] │ [◧ 📄 👁 | 2% | ↑]`, gaps simétricos `24.81px / 24.81px / 25px`); coluna direita (`border-l`) com **um único bloco `rounded-2xl` (`127×113px`)** unindo `PersonaSwitcher` (`embedded`, `grid-rows-3` vertical desktop / `grid-cols-3` mobile, sem ponto final `J.A.R.V.I.S`, `U.L.T.R.O.N`, `V.I.S.Ã.O`, slider `translate3d`, barra luminosa `--edge-rgb`, glow pulsante e ripple) + divisor `h-px` + `PcStatusBadge3D` (`embedded`, sem borda própria em repouso, `px-[9px]` alinhando os 4 ícones e labels no mesmo eixo, giroscópio 3D orbital, tilt/spotlight suaves, estados `ONLINE`/`GAMING`/`ECO`/`STANDBY`/`OFFLINE` e popover interativo). Cores de `PersonaOrb`, `ParticleSphere` e `ParticleTitle` intactas.
  - Toolbar do prompt em `h-8 rounded-full` (`ComplexitySelect` popover em `PromptExtras.tsx`, sem seta nativa `▼` duplicada; `Paperclip`/`Mic` `min-w-[32px] rounded-full`); mobile em 2 linhas.
  - `PersonaOrb` 3D (CSS puro em GPU, 3 geometrias dessincronizadas por `seed`) no `PersonaSwitcher` do composer, no filtro da sidebar e em cada linha de conversa (respeita `prefers-reduced-motion: reduce`).
  - Sidebar `Conversas` (`320px`, `w-[min(320px,calc(100vw-2rem))]` mobile) com busca `<mark>` + setas/`Enter`, toggle sensível, thumb deslizante em 1 linha (`Todas / Jarvis / Ultron / Visão`), grupos de data recolhíveis, spotlight no cursor, ação rápida `Comprimir memória` na conversa ativa e `QuotaReactorCard` (`PC & Cotas` recolhível, `HoloCube` lazy + anel orbital + provedores expansíveis com `pr-1.5`).
  - Footer com `relative z-10` (não ficar atrás de `MoonHorizon` `fixed z-0`).
  - Banner `Núcleo inacessível` / `401` como overlay `fixed top-16 z-30` (zero CLS).
  - Modo zen (`hideChat`) mantém `ParticleTitle` visível no centro exato (`top-[38%]`) sobre a esfera.
- **Módulos inline por persona (ADR-026 / ADR-027):** abrem no palco central (sem barra lateral fixa); **Organizador de Arquivos** é port 1:1 do `jarvis-organizador` (10 abas, CSS escopado em `organizer.css` sob `.org-hud`, scroll interno sem vazar).

---

## 3. Mapa de Arquivos Principais
- `index.html` — skeleton inline dentro de `<div id="root">`, `viewport-fit=cover`, Google Fonts só para `JetBrains Mono` + `Orbitron` (não-bloqueante).
- `src/main.tsx` — imports locais `@fontsource/plus-jakarta-sans` (`400/500/600/700` latin) e `@fontsource/oxanium` (`500/600/700` latin).
- `vite.config.ts` — proxies `/api` (`:8080`), `/monitor` (`:8765`), `/organizer` (`:8775`) removendo `Origin` + `manualChunks` (`react-vendor`, `icons`).
- `src/components/ui/ruixen-moon-chat.tsx` — orquestrador principal do chat (`721` linhas, reduzido de `1165`).
- `src/components/chat/ChatHeader.tsx` — botão flutuante `Mostrar chat` exibido apenas no modo zen (`hideChat=true`).
- `src/components/chat/PersonaSwitcher.tsx` — seletor simétrico animado de personas (`grid-rows-3` desktop / `grid-cols-3` mobile) na lateral direita do composer.
- `src/components/chat/PcStatusBadge3D.tsx` — badge 3D orbital interativo de status do PC/núcleo abaixo do `PersonaSwitcher` (popover + tilt + estados online/standby/offline).
- `src/components/chat/markdownParser.ts` — parser seguro sem deps (itálico, negrito, riscado, tabelas GFM, checklists, callouts, timelines `HH:MM`, prioridades `ALTA|MÉDIA|BAIXA` e bloqueio de `javascript:`).
- `src/components/chat/ReportMarkdown.tsx` — renderizador de relatórios com checkboxes SVG stroke-draw + progresso, tabelas com export `CSV` e blocos de código com cópia animada.
- `src/components/chat/reportExport.ts` — download `.md` e impressão/PDF em folha limpa com escape HTML contra XSS.
- `src/components/chat/codeHighlight.ts` — syntax highlighting sem deps (Go, TS/JS/TSX, Python, Java, Rust, SQL, Bash/PowerShell, JSON, YAML, CSS, HTML).
- `src/test/report-markdown.test.tsx` — suíte Vitest (`5/5`) cobrindo relatórios, tabelas, checklists, links seguros e syntax highlighting Go.
- `src/components/chat/CoreStatusBanners.tsx` — banners fixos `Núcleo inacessível` / `401` zero-CLS (`72` linhas).
- `src/components/chat/PromptComposer.tsx` — card do prompt, menu slash, drag-and-drop, voz/Local/RAG/`ComplexitySelect`/`ContextMeterPill` (`361` linhas).
- `src/components/chat/executeConfirmedAction.ts` — executor assíncrono de ações `CONFIRMATION_REQUIRED` (`75` linhas).
- `src/components/chat/PromptExtras.tsx` — `SlashCommandMenu`, `CommandPill`, `AttachmentChip`, `EffortBars`, `ComplexitySelect`, `ContextMeterPill`.
- `src/components/ui/PersonaOrb.tsx` — emblemas 3D CSS puros em GPU por persona (`JARVIS`, `ULTRON`, `VISAO`).
- `src/components/SidebarPanel.tsx` — painel interativo `Conversas` (busca `<mark>`, filtro deslizante, grupos recolhíveis, spotlight/tilt 3D).
- `src/components/sidebar/QuotaReactorCard.tsx` — card reator 3D `PC & Cotas` com `HoloCube` lazy, anel orbital SVG e provedores expansíveis.
- `src/components/ui/particle-utils.ts` — `seededRandom`, `lerpChannel`, `lerpRgb`, `mixRgb`, `toRgba`, `prefersReducedMotion`.
- `src/components/ui/particle-sphere.tsx` — esfera 3D de fundo.
- `src/components/ui/ParticleTitle.tsx` — título de partículas central.
- `src/components/ui/ParticleLoading.tsx` — `Loading...` + nome compacto.
- `src/components/ui/CircuitLoader.tsx` — loader PCB (fallback de `Suspense` e carregamento de mensagens/módulos).
- `src/components/cockpit/HoloCube.tsx` — mini célula 3D dos módulos.
- `src/components/modules/JarvisMonitorModule.tsx` — orquestrador do Monitor 3D (`489` linhas, reduzido de `1796`).
- `src/components/modules/monitor/` — submódulos (`monitorTypes.ts`, `MonitorOverviewTab.tsx`, `MonitorMetricsTab.tsx`, `MonitorMemoryTab.tsx`, `MonitorSecondaryTabs.tsx`).
- `src/components/modules/organizer/` — `OrganizerOverviewTab.tsx`, `OrganizerCompareAndExplorerTabs.tsx`, `OrganizerCleanupAndCloudTabs.tsx`, `OrganizerSystemTabs.tsx`, barrel `OrganizerTabsSecondary.tsx` (`14` linhas) e `organizer.css` isolado.
- `src/components/modules/visao/` — `VisaoObsidianModule.tsx`, `VisaoRagModule.tsx`, `VisaoPreferencesModule.tsx`, `VisaoProfilesModule.tsx` (barrel `VisaoModules.tsx` `4` linhas).
- `src/components/modules/ModuleRouter.tsx` — `React.lazy` + `Suspense` para os 13 módulos.
- `src/components/modules/organizer/organizer.css` — CSS `.org-hud` isolado (só baixa ao abrir o Organizador).
- `src/context/PersonaThemeContext.tsx` — temas e paletas RGB por persona.
- `src/context/AuthContext.tsx` — polling `/api/health` + `/api/auth/me`.
- `src/components/modules/ultron/` — overlay fullscreen `ultron:finops` (`UltronOpenFinanceOverlay.tsx`, `OpenFinanceOverviewTab.tsx`, `OpenFinanceLedgerTabs.tsx`, `OpenFinanceWealthAndFinOpsTabs.tsx`, `OpenFinanceCharts.tsx`, `OpenFinanceStateBanner.tsx`, `openFinanceMockData.ts`).
- `src/components/modules/ultron/UltronDebateOverlay.tsx` — overlay fullscreen `ultron:debate` (`7.37 kB` gzip) com pipeline 3 agentes, `ReportMarkdown`, histórico de sessão, `user_overrides` real e `forceSensitive`.
- `src/test/ultron-debate.test.tsx` — suíte Vitest (`2/2`) da Arena de Debate fullscreen e bloqueio fail-closed `503`.
- `src/test/ultron-open-finance.test.tsx` — suíte Vitest (`3/3`) do overlay Open Finance & FinOps V2 (abas/teclado/revogação/privacidade/estados/ADR-011).
- `src/test/ruixen-chat.test.tsx` — suíte Vitest (`14/14` passando).

---

## 4. Métricas Já Validadas
- **Testes:** `14/14` Vitest (`src/test/ruixen-chat.test.tsx`).
- **Build:** `tsc -b && vite build` limpo (`4.75s`).
  - JS inicial: `269.14 kB` bruto / `83.57 kB` gzip (`index` `103.81` + `react-vendor` `133.93` + `icons` `31.40`) — caiu de `464.72 kB` / `123.74 kB` gzip.
  - JS lazy fora do boot: `~223.61 kB` bruto (`HoloCube` `4.09 kB`, `JarvisMonitorModule` `61.76 kB`, `JarvisFilesModule` `68.60 kB`, `VisaoModules` `31.56 kB`).
  - CSS inicial: `65.81 kB` (`13.12 kB` gzip); `JarvisFilesModule.css` `9.22 kB` lazy.
- **LCP/CWV reais (Chrome headless `1440×900`, `vite preview`, cache off):**
  - Localhost aquecido: `TTFB 9 ms`, `FCP 92 ms`, `LCP 156 ms` (`<h1>J.A.R.V.I.S</h1>`), `CLS 0.0008`, `issues: []`.
  - Fast 3G + CPU 4×: `TTFB 152 ms`, `FCP 624 ms`, `LCP 1060 ms`, `CLS 0.0008`, `issues: []`.
- **Responsividade real (Chrome headless, 6 viewports):**
  - `360×800`, `390×844`, `768×1024`, `1280×720`, `1366×768`, `1440×900`: `horizOverflowPx: 0`, `vertOverflowPx: 0`, `clippedControls: []`, `smallButtons: []` nos dois celulares.
- **Dependências (`package.json`):** apenas `react`, `react-dom`, `lucide-react`, `@fontsource/plus-jakarta-sans`, `@fontsource/oxanium`.

---

## 5. Comandos Úteis
```powershell
# Dev local (http://127.0.0.1:5173)
npm --prefix 02-web-hud run dev

# Testes e build
npm --prefix 02-web-hud test
npm --prefix 02-web-hud run build

# Preview de produção (http://127.0.0.1:4173) — usar para medir performance
npm --prefix 02-web-hud run preview

# Push no Windows evitando erro schannel
git -c http.sslBackend=openssl push origin sprint/7-frontend
```

---

## 6. Backlog e Pendências Conhecidas
1. ~~**Validar módulos com serviços reais ativos:** `jarvis-pc-monitor` (`:8765`) e `jarvis-organizador` (`:8775`) — desktop e mobile~~ *(concluído ao vivo com `0 px` de overflow mobile, `0` erros console e `0/50` falhas HTTP; configurar `ALLOWED_ROOTS` em `jarvis-organizador` para simular pastas reais).*
2. **Testar em hardware real:** Safari iOS (WebKit), Firefox e celular físico (toque, FPS da esfera, aquecimento e barra/teclado virtual).
3. **Refatorar arquivos longos (concluído em 1 commit por arquivo, sem mudar visual):**
   - ~~`src/components/modules/JarvisMonitorModule.tsx` (`1796` → `489` linhas, `d9ea0ea`)~~
   - ~~`src/components/modules/organizer/OrganizerTabsSecondary.tsx` (`1221` → `14` linhas barrel, `ae33d06`)~~
   - ~~`src/components/ui/ruixen-moon-chat.tsx` (`1165` → `721` linhas, `86eebf6`)~~
   - ~~`src/components/modules/VisaoModules.tsx` (`1136` → `4` linhas barrel)~~
4. **Pendências antigas do repositório (fora do frontend):** rebuild Docker B1 (`Flyway V5`), cadastro Oracle Cloud e PR #1 (`feat/travas-render-neon`).

---

## 7. Prompt Pronto para o Novo Chat
```text
Leia `CONTEXTO_PROJETO.md` e `02-web-hud/HANDOFF_FRONTEND.md` antes de agir.
Estamos na branch `sprint/7-frontend` (base `2b8168e` + correção mobile/422).
Mantenha todas as decisões visuais travadas na seção 2 do handoff e não mexa em `01-cloud-core/` nem `03-local-worker/`.
Objetivo desta sessão: [descreva aqui a próxima tarefa do frontend].
```
