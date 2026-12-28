# Lote 1A: Reações e Conversa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar quem reagiu, oferecer 12 emojis e abrir a conversa a partir do aviso de comentário.

**Architecture:** Os tipos de reação continuam em `src/lib/domain/social.ts`, espelhados pela constraint do banco. Os nomes vêm no mesmo select que já conta as reações. A própria `ReviewSocialBar` lê a âncora e se abre.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Supabase, Vitest.

**Spec:** [2026-12-28-depois-da-nota-design](../specs/2026-12-28-depois-da-nota-design.md), parte A.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar API do Next. pnpm, nunca npm. Sem dependência nova.
- Todo texto visível no i18n, pt-BR e en, só no namespace `social`. Alvos de toque de 44 px. Direção em `docs/DESIGN.md`.
- Migração só no Supabase de **dev** (`pnpm db:push`, `.env.local`). Nunca ler `.env.prod.local`, nunca imprimir `.env*`, nunca fazer push do git.
- Outras frentes trabalham em paralelo. Não tocar em: página da rodada, `round-reveal.tsx`, página do grupo, `rating-sheet`, feed, layout.
- Um commit por tarefa, pt-BR, `Área: descrição`.

## Review Focus

- Nome muito longo ou 20 pessoas no mesmo emoji: a dica não estoura a tela em 320 px. (Tarefa 2)
- Reagir e desfazer rápido, ou erro do servidor: a lista de nomes volta junto com a contagem. (Tarefa 2)
- Perfil de quem reagiu ausente no join: não quebra a tela nem conta errado. (Tarefa 2)
- Âncora de uma avaliação que não existe mais: a página abre normal. (Tarefa 3)
- Avisos antigos, já gravados: ganham o link novo, porque o href é montado na leitura. (Tarefa 3)

---

### Task 1: Doze reações

**Files:**

- Create: `supabase/migrations/20270102000000_more_reactions.sql`
- Modify: `src/lib/domain/social.ts`, `src/lib/i18n/messages/{pt-BR,en}/social.ts`, `src/lib/supabase/database.types.ts` (só se `db:types` mudar)
- Test: `src/lib/domain/social.test.ts`, `tests/db/m6.social.test.ts`

**Interfaces:**

- Produces: `REACTION_KINDS = ['fogo','coracao','risada','concordo','discordo','aplauso','pirei','chorei','duvida','olhos','sono','joia'] as const`.

- [ ] Teste: `REACTION_KINDS` igual à lista acima, nessa ordem; todo kind tem emoji único e rótulo não vazio e diferente nos dois idiomas. Atualizar o `toEqual` existente. Rodar e ver falhar.
- [ ] Implementar. `REACTION_BY_KIND` deve ser derivado de `REACTIONS` em vez de índices fixos. Rótulos:

| kind    | emoji | pt-BR     | en              |
| ------- | ----- | --------- | --------------- |
| aplauso | 👏    | Aplausos  | Applause        |
| pirei   | 🤯    | Pirei     | Mind blown      |
| chorei  | 😭    | Chorei    | Made me cry     |
| duvida  | 🤔    | Será?     | Not so sure     |
| olhos   | 👀    | De olho   | Eyes on this    |
| sono    | 😴    | Deu sono  | Put me to sleep |
| joia    | 💎    | Joia rara | Hidden gem      |

- [ ] Migração: `drop constraint reactions_kind_check` e recriar com os 12 kinds, na mesma transação. Sem mudar policy nem trigger. O laço do teste de banco passa por todos os kinds; o kind inválido continua rejeitado.
- [ ] `pnpm db:push`, `pnpm db:types`, `pnpm vitest run --project db tests/db/m6.social.test.ts`, `pnpm test:unit`: tudo passa. Commit.

### Task 2: Quem reagiu

**Files:**

- Modify: `src/lib/domain/social.ts`, `src/lib/data/social.ts`, `src/components/social/review-social-bar.tsx`, `src/app/(app)/album/[id]/page.tsx` e `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx` (**só** a troca do padrão vazio), i18n `social`
- Create: `src/components/social/reaction-people-sheet.tsx`
- Test: `src/lib/domain/social.test.ts`

**Interfaces:**

- Produces:
  - `interface ReactionPerson { id: string; username: string; displayName: string; avatarUrl: string | null; avatarColor: string | null }`
  - `ReviewReactionSummary` ganha `people: ReactionPerson[]`, na ordem em que reagiram.
  - `emptyReactionSummaries(): ReviewReactionSummary[]`, usada no lugar dos `REACTION_KINDS.map(...)` repetidos.
  - `toggleReactionSummary(summaries, kind, viewer: ReactionPerson): ReviewReactionSummary[]`, pura: inclui ou retira o viewer, ajusta `count` e `reactedByViewer`.
  - `formatReactionPeople(people, viewerId, locale, max = 8): string`, com o viewer primeiro como "Você"/"You" e "e mais N"/"and N more".

- [ ] Testes das três funções: incluir, desfazer (volta ao original), viewer primeiro, 1/2/9 nomes nos dois idiomas, lista vazia → `''`.
- [ ] `getGroupReviewsSocial`: join `profiles!reactions_user_id_fkey(id, username, display_name, avatar_url, avatar_color)`, ordenado por `created_at`. `count` continua vindo das linhas, mesmo sem perfil.
- [ ] O viewer completo para o estado otimista: derivar no servidor. Se a página não tiver o perfil à mão, `getGroupReviewsSocial` pode devolvê-lo; não criar busca nova por barra.
- [ ] Pílula: em hover e em `:focus-visible`, dica com emoji, rótulo e `formatReactionPeople`. `role="tooltip"` ligado por `aria-describedby`, fecha com Esc, some no toque, não fica cortada em 320 px. O clique continua alternando a reação.
- [ ] Botão de texto "Quem reagiu" / "Who reacted" (44 px, `data-testid="reaction-people-button"`), só quando há reação. Abre a folha (usar o componente de folha que já existe) com uma seção por emoji usado e, em cada uma, avatar e nome com link para `/u/<username>`.
- [ ] O seletor com 12 emojis: grade de 6 colunas, 2 linhas, sem rolagem lateral em 320 px.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 3: Aviso de comentário abre a conversa

**Files:**

- Modify: `src/lib/domain/social.ts` (`renderNotification`, `buildReviewGroupHref`), `src/components/social/review-social-bar.tsx`
- Test: `src/lib/domain/social.test.ts`, `src/lib/domain/push.test.ts` se comparar o href

**Interfaces:**

- Produces: `buildReviewConversationAnchor(reviewId: string): string` → `conversa-<reviewId>`. O aviso `comment` usa `#conversa-<id>`; o de `reaction` continua em `#review-<id>`.

- [ ] Testes: href de comentário na rodada e no álbum (`/album/<a>?grupo=<g>#conversa-<id>`); href de reação sem mudança.
- [ ] A barra recebe `id="conversa-<id>"`. Ao montar e em `hashchange`, se a âncora for a dela: abre os comentários e rola até a barra (`block: 'center'`, sem animação com movimento reduzido). Não roubar o foco para o campo de texto.
- [ ] Acrescentar ao `tests/e2e/m6.spec.ts` a verificação de que abrir `#conversa-<id>` mostra `review-comments-panel`. Não rodar e2e aqui: ele roda na integração.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

**Pronto quando:** as três tarefas estão commitadas, com a saída real dos comandos no relato.
