# Pequenas Vitórias Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pôr o idioma onde se procura por ele, e fazer o carregamento e o erro parecerem o app.

**Architecture:** `LanguageSwitchLink` não muda por dentro, só de lugar. Uma `ErrorScreen` única serve às telas de erro da raiz e do app.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind 4, i18n próprio (`src/lib/i18n`), Playwright.

**Spec:** [2026-12-28-performance-e-pequenas-vitorias-design](../specs/2026-12-28-performance-e-pequenas-vitorias-design.md), lote 2.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar uma API do Next. pnpm, nunca npm.
- Sem migração, sem dependência nova. Nada além do que está aqui; o item do iPhone está fora.
- Todo texto visível passa pelo i18n, em pt-BR e en. Direção visual em `docs/DESIGN.md`; alvos de toque de pelo menos 44 px.
- Nunca ler nem usar `.env.prod.local`; não imprimir `.env*`. Não fazer push.
- Um commit por tarefa, em pt-BR, `Área: descrição`.

## Review Focus

- Perfil de outra pessoa e perfil visto por visitante: sem "Sair" nem idioma no topo do perfil. (Tarefa 1)
- Tela de 320 e 375 px: cabeçalho de visitante e landing sem quebra nem rolagem lateral, nos dois idiomas. (Tarefa 1)
- Erro na coluna da direita: a página continua, sem tela de erro dentro da coluna. (Tarefa 3)
- "Tentar de novo" que falha outra vez: a tela de erro continua utilizável. (Tarefa 3)
- Valor lançado que não é `Error`: a tela aparece do mesmo jeito e nunca mostra a mensagem técnica. (Tarefa 3)

---

### Task 1: Idioma fora do rodapé

**Files:**

- Modify: `src/app/(app)/layout.tsx` (só o bloco da conta), `src/app/(app)/u/[username]/page.tsx`, `src/components/app/app-footer.tsx`,
  `src/components/app/visitor-shell.tsx`, `src/app/login/page.tsx`, `src/app/conheca/page.tsx`, `src/components/app/language-switch-link.tsx` (só o comentário),
  `docs/ROADMAP.md` (linha "Trocar" do M8f)
- Test: `tests/e2e/m8f-i18n.spec.ts`

- [ ] **Step 1: Testes.** Em `m8f-i18n.spec.ts`:
  - visitante em `/`: trocar `page.locator('footer')` por `page.locator('header')`, e afirmar
    `await expect(page.locator('footer').getByTestId('language-switch-link')).toHaveCount(0)`;
  - `/login`: `getByTestId('language-switch-link')` visível, e a troca muda `html[lang]`;
  - logado, desktop: `page.getByRole('complementary').getByTestId('language-switch-link')` na home, ida e volta; rodapé sem o botão;
  - logado, 375 × 812, em `/u/nina` (usar o nome de usuário do seed): `getByTestId('profile-account-bar')` visível, com o botão de idioma e
    "Sair"; trocar para inglês e voltar; `document.documentElement.scrollWidth <= 375`; em `/u/leo`, `profile-account-bar` com `toHaveCount(0)`.
- [ ] **Step 2:** Barra lateral: `LanguageSwitchLink` entre "Privacidade e termos" e "Sair", com as classes do link de privacidade e alinhado à esquerda.
- [ ] **Step 3:** Próprio perfil: antes de `ProfileBanner`, linha `lg:hidden` alinhada à direita, `data-testid="profile-account-bar"`, com `LanguageSwitchLink` e o form
      `/auth/signout` (texto `shell.signOut`). Discreta: `text-caption text-encarte`, sem caixa, puxada para cima para não abrir um vão acima do banner.
- [ ] **Step 4:** Visitante e landing: no cabeçalho, imediatamente antes do "Entrar" (na landing, também antes de "Abrir o app"). Login: canto superior direito da tela, sem
      tirar o cartão do centro nem cobri-lo em telas baixas.
- [ ] **Step 5:** Remover o botão dos quatro rodapés. Buscar em `src` e `docs` textos que digam que a troca fica no rodapé e corrigir.
- [ ] **Step 6:** `pnpm lint && pnpm typecheck && pnpm test:unit` → PASS. Commit `Idioma: botão no menu, no perfil e no topo`

### Task 2: Esqueleto da home

**Files:** Modify `src/app/(app)/loading.tsx`

- [ ] **Step 1:** Mesmo ritmo da home (`space-y-6`): barra de duas abas com `border-b border-linha` e `h-11`; três filtros em pílula; quatro itens de feed com
      o desenho de `src/components/home/home-feed.tsx` (o bloco de feed atual do esqueleto já serve). Sem saudação, botões ou rodadas.
- [ ] **Step 2:** `pnpm lint && pnpm typecheck` → PASS. Commit `Início: esqueleto igual à tela atual`

### Task 3: Tela de erro

**Files:**

- Create: `src/components/app/error-screen.tsx`, `src/app/error.tsx`, `src/app/(app)/error.tsx`, `src/app/(app)/@rail/error.tsx`
- Modify: `src/lib/i18n/messages/pt-BR/common.ts`, `src/lib/i18n/messages/en/common.ts`

**Interfaces:**

- Produces: `ErrorScreen({ error, retry, variant }: { error: unknown; retry: () => void; variant: 'page' | 'inline' })`. Os arquivos `error.tsx` recebem
  `{ error: unknown; retry: () => void }` do Next (nesta versão é `retry`, não `reset`).

- [ ] **Step 1:** Textos:

| Chave              | pt-BR                                                            | en                                                      |
| ------------------ | ---------------------------------------------------------------- | ------------------------------------------------------- |
| `errorTitle`       | Algo deu errado                                                  | Something went wrong                                    |
| `errorDescription` | Não foi possível carregar esta tela. Tente de novo em instantes. | This screen could not be loaded. Try again in a moment. |
| `errorRetry`       | Tentar de novo                                                   | Try again                                               |

O segundo botão reaproveita `notFoundBackHome`.

- [ ] **Step 2:** `ErrorScreen` segue `src/app/not-found.tsx`. `page`: `<main>` de tela cheia com `Wordmark`. `inline`: só o conteúdo, sem `<main>` nem `Wordmark`, porque
      a casca já os tem. `console.error(error)` em `useEffect`; nunca mostrar `error.message`. "Tentar de novo" é o botão principal; "Voltar ao início" é um
      `<a href="/">`, que recarrega tudo.
- [ ] **Step 3:** `src/app/error.tsx` usa `page`; `src/app/(app)/error.tsx` usa `inline`; `@rail/error.tsx` devolve `null` e registra o erro no console.
- [ ] **Step 4: Provar.** Com um `throw` temporário, conferir em `next dev`: numa página do app, a casca e o menu continuam e "Tentar de novo" recupera a tela
      depois de tirar o `throw`; numa página de `@rail`, a página fica inteira e a coluna some; em `/conheca`, aparece a tela cheia. Tirar os `throw` e conferir com
      `git diff`. Sem `.env.local` no worktree, dizer no relatório o que não deu para provar.
- [ ] **Step 5:** `pnpm lint && pnpm typecheck && pnpm test:unit && pnpm build` → PASS. Commit `Erro: tela própria com tentar de novo`

## Pronto quando

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` passam, mais os e2e `m8f-i18n`, `auth`, `m8b-email-login` e `p3-design-review`.
