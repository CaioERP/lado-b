# Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Baixar capas no tamanho em que aparecem e parar de esperar ou gerar o que a tela não mostra.

**Architecture:** Um helper puro monta o `srcset` a partir da URL do Deezer, e `Cover` e `GroupCardHero` o usam. Um helper de servidor reconhece telefone e
evita gerar a coluna da direita. `cache()` do React junta as buscas da semana; `Suspense` tira as rodadas do caminho da casca.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind 4, Vitest (ambiente `node`, sem testes de componente).

**Spec:** [2026-12-28-performance-e-pequenas-vitorias-design](../specs/2026-12-28-performance-e-pequenas-vitorias-design.md), lote 1.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar uma API do Next. pnpm, nunca npm.
- Sem migração, sem dependência nova, sem mudança visual. Nada além do que está aqui.
- Nunca ler nem usar `.env.prod.local`; não imprimir `.env*`. Não fazer push.
- Um commit por tarefa, em pt-BR, `Performance: descrição`.
- Larguras do `srcset`: 120, 160, 250, 400, 600, 1000.

## Review Focus

- URL de capa fora do padrão (outro host, sem `NxN`, `http`, vazia): a imagem original aparece, sem `srcset`. (Tarefa 1)
- Original menor que 1000: nenhuma variante maior que o original. (Tarefa 1)
- Imagem que falha em `GroupCardHero`: a próxima opção entra, porque a falha é registrada com a URL original. (Tarefa 1)
- iPad, tablet Android e "versão para computador": continuam recebendo a coluna. (Tarefa 2)
- Erro ao buscar rodadas: a casca aparece sem o ponto. (Tarefa 4)

---

### Task 1: Capas no tamanho certo

**Files:**

- Create: `src/lib/ui/cover-image.ts`, `src/lib/ui/cover-image.test.ts`
- Modify: `src/components/ui/cover.tsx`, `src/components/groups/group-card-hero.tsx` e os 14 arquivos da tabela

**Interfaces:**

- Produces: `coverSrcSet(url: string): string | undefined`. `CoverProps` vira união: `size: 'full'` exige `sizes: string`; nos demais
  tamanhos `sizes` não é aceito.

- [ ] **Step 1: Teste que falha**

```ts
const HASH = 'https://cdn-images.dzcdn.net/images/cover/abc123';

it('lists every width for a 1000px Deezer cover', () => {
  expect(coverSrcSet(`${HASH}/1000x1000-000000-80-0-0.jpg`)).toBe(
    [120, 160, 250, 400, 600, 1000]
      .map((w) => `${HASH}/${w}x${w}-000000-80-0-0.jpg ${w}w`)
      .join(', '),
  );
});
it('accepts the short file name, artist images and other dzcdn hosts', () => {
  expect(coverSrcSet(`${HASH}/1000x1000.jpg`)).toContain(`${HASH}/250x250.jpg 250w`);
  expect(coverSrcSet('https://e-cdns-images.dzcdn.net/images/artist/x/1000x1000.jpg')).toContain(
    '/images/artist/x/120x120.jpg 120w',
  );
});
it('never goes above the original size', () => {
  expect(coverSrcSet(`${HASH}/500x500.jpg`)).toBe(
    [120, 160, 250, 400, 500].map((w) => `${HASH}/${w}x${w}.jpg ${w}w`).join(', '),
  );
});
it.each([
  '',
  'https://example.com/images/cover/abc/1000x1000.jpg',
  'https://dzcdn.net.evil.com/images/cover/abc/1000x1000.jpg',
  'https://cdn-images.dzcdn.net/images/cover/abc/cover.jpg',
  'https://cdn-images.dzcdn.net/images/cover/abc/1000x500.jpg',
])('returns undefined for %s', (url) => expect(coverSrcSet(url)).toBeUndefined());
```

- [ ] **Step 2:** `pnpm vitest run --project unit src/lib/ui/cover-image.test.ts` → FAIL (módulo não existe)
- [ ] **Step 3:** Implementar `coverSrcSet`. Rodar de novo → PASS
- [ ] **Step 4:** `Cover`: `srcSet={coverSrcSet(src)}` e `sizes` só quando há `srcSet`; `src` continua o original. `sizes` fixo por tamanho: `xs` `40px`,
      `sm` `48px`, `md` `64px`, `lg` `(min-width: 640px) 144px, 112px`. No JSX, `sizes` e `srcSet` vêm antes de `src`. Onde `className` aumenta a capa
      (`h-14 w-14 sm:h-16 sm:w-16` com `sm`, por exemplo), trocar o `size` pelo tamanho que cobre a maior largura, sem mudar o desenho.
- [ ] **Step 5:** `sizes` em cada uso de `size="full"`:

| Arquivo                                             | `sizes`                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `src/app/(app)/fila/queue-shelf.tsx`                | `(min-width: 768px) 160px, calc(50vw - 28px)`                            |
| `src/app/(app)/u/[username]/top-albums-section.tsx` | `(min-width: 640px) 165px, calc(50vw - 28px)`                            |
| `src/components/artist/artist-discography.tsx`      | `(min-width: 1024px) 160px, (min-width: 640px) 216px, calc(50vw - 28px)` |
| `src/components/discovery/discovery-feature.tsx`    | `(min-width: 768px) 260px, calc(100vw - 40px)`                           |
| `src/components/discovery/discovery-shelf.tsx`      | `(min-width: 768px) 160px, calc(33vw - 21px)`                            |
| `src/components/match/match-agreements.tsx`         | `(min-width: 768px) 125px, calc(33vw - 21px)`                            |
| `src/components/match/match-highlight.tsx`          | `(min-width: 640px) 216px, 136px`                                        |
| `src/components/retention/retro-hero-album.tsx`     | `(min-width: 640px) 288px, calc(100vw - 40px)`                           |
| `src/components/retention/retro-rail-sections.tsx`  | `96px`                                                                   |
| `src/components/retention/retro-rounds-grid.tsx`    | `(min-width: 640px) 160px, calc(50vw - 26px)`                            |
| `src/components/retention/retro-wall.tsx`           | `(min-width: 640px) 160px, calc(33vw - 21px)`                            |
| `src/components/search/search-album-tile.tsx`       | `(min-width: 768px) 125px, calc(33vw - 21px)`                            |
| `src/components/trending/home-trending-section.tsx` | `(min-width: 640px) 125px, calc(20vw - 14px)`                            |
| `src/components/trending/trending-feature.tsx`      | `(min-width: 768px) 260px, calc(100vw - 40px)`                           |

- [ ] **Step 6:** `GroupCardHero`: `srcSet` + `sizes` nas cinco `<img>`. Largura cheia: `singleCard` → `(min-width: 768px) 680px, calc(100vw - 40px)`; senão
      `(min-width: 640px) 332px, calc(100vw - 40px)`. Mosaico de 2 a 4 (metade): `singleCard` → `(min-width: 768px) 340px, calc(50vw - 20px)`; senão
      `(min-width: 640px) 166px, calc(50vw - 20px)`. `handleImageError` continua recebendo a URL original.
- [ ] **Step 7:** `pnpm typecheck && pnpm lint && pnpm test:unit` → PASS. O typecheck prova que nenhum `full` ficou sem `sizes`.
- [ ] **Step 8:** Commit `Performance: capas no tamanho em que aparecem`

### Task 2: Telefone não gera a coluna da direita

**Files:**

- Create: `src/lib/ui/device.ts`, `src/lib/ui/device.test.ts`, `src/lib/ui/device-server.ts`
- Modify: `src/app/(app)/layout.tsx` e as 10 `page.tsx` em `src/app/(app)/@rail/`

**Interfaces:**

- Produces: `isPhoneUserAgent(userAgent: string | null): boolean` (pura) e `isPhoneRequest(): Promise<boolean>` (`headers()`).

- [ ] **Step 1: Teste que falha** (user agents reais completos, um por linha)

```ts
it.each([IPHONE_SAFARI, ANDROID_CHROME_PHONE])('phone: %s', (ua) =>
  expect(isPhoneUserAgent(ua)).toBe(true),
);
it.each([
  IPAD_SAFARI_OLD,
  IPAD_SAFARI_DESKTOP_MODE,
  ANDROID_CHROME_TABLET,
  WINDOWS_CHROME,
  MAC_SAFARI,
  '',
  null,
])('not a phone: %s', (ua) => expect(isPhoneUserAgent(ua)).toBe(false));
```

`IPAD_SAFARI_OLD` contém "Mobile" sem "iPhone"; o tablet Android tem "Android" sem "Mobile".

- [ ] **Step 2:** Rodar → FAIL. Implementar: `iPhone`, `iPod`, ou `Android` junto de `Mobile`. Rodar → PASS
- [ ] **Step 3:** Em cada `@rail/**/page.tsx`, devolver `null` para telefone antes de qualquer consulta (junto da checagem de sessão). No layout, em telefone
      `home` e `trending` do `RightRail` vão como `null`; `RightRail` continua montado.
- [ ] **Step 4:** `pnpm typecheck && pnpm lint && pnpm test:unit` → PASS. Commit `Performance: telefone não gera a coluna da direita`

### Task 3: Uma busca das avaliações da semana por requisição

**Files:** Modify `src/lib/data/trending.ts`

- [ ] **Step 1:** `fetchWeeklyReviews(supabase)` vira `cache()`, sempre com `body`, e perde o parâmetro `includeBody`. Os três chamadores usam a mesma. O
      resultado é compartilhado: conferir que nenhum chamador altera a lista recebida. Atualizar o comentário de `getTrendingRailData`.
- [ ] **Step 2:** Conferir que o `body` não passa a ir para o navegador: `HomeTrendingSection` e `TrendingRail` são de servidor e não repassam `featuredReview` a
      componente de cliente.
- [ ] **Step 3:** `pnpm typecheck && pnpm lint && pnpm test:unit` → PASS. Commit `Performance: uma busca da semana por requisição`

### Task 4: Rodadas ativas sem segurar a casca

**Files:**

- Create: `src/components/app/app-nav-with-rounds.tsx`
- Modify: `src/app/(app)/layout.tsx`, `src/components/home/home-rail.tsx`

**Interfaces:**

- Produces: `AppNavWithRounds` (async, servidor) com `{ supabase, viewerId, username, variant, unreadNotifications? }`; `HomeRail` perde a prop `activeRounds`.

- [ ] **Step 1:** Tirar `getViewerActiveRounds` do `Promise.all` do layout.
- [ ] **Step 2:** `AppNavWithRounds` busca as rodadas, conta `actionState === 'needs_rating'` e devolve `AppNav`. Falha na busca conta como 0. No layout, as duas
      variantes ficam em `<Suspense fallback={<AppNav … />}>` com os mesmos dados e sem o ponto.
- [ ] **Step 3:** `HomeRail` busca as rodadas em paralelo com `getTrendingRailData` (a função já é `cache()`, então a página e o menu dividem a chamada). Falha → `[]`.
- [ ] **Step 4:** `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm build` → PASS. Commit `Performance: rodadas não seguram a casca do app`

## Pronto quando

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` passam, mais os e2e `trending`, `groups-list`, `p3-design-review`, `notifications` e
`rating-flow`. Medir de novo o peso das capas em Descobrir, `/fila`, perfil e `/grupos` a 390 px/DPR 3 (antes: 643, 147, 859 e 986 KB).
