# Coluna direita: uma tabela de rotas (Plano B)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um único módulo decide, para cada pathname, o rótulo da coluna direita e o que ocupa a coluna (rail da home, host da faixa do disco, slot `@rail` ou "quem seguir"). Hoje isso está repartido entre três componentes cliente e regex em cinco arquivos.

**Architecture:** Novo módulo puro `src/lib/ui/right-rail-routes.ts` com `resolveRightRailRoute(pathname)`. `RightRail` passa a ser o único componente cliente que consulta a rota; `RouteRail` e `AlbumRightRailHost` deixam de existir. Os predicados de caminho saem dos módulos de domínio (`round.ts`, `group-page.ts`, `notifications.ts`, `tracklist-preview.ts`), o que também tira o catálogo de i18n inteiro do bundle cliente da casca: `route-rail.tsx` importava `round.ts`, que importa `getTranslator`.

**Tech Stack:** Next.js 16 App Router (parallel route `@rail`), React client components, vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-arquitetura-aprofundamentos.md` (seção B)

## Global Constraints

- O resultado de cada caminho em letras minúsculas listado na Task 1 é idêntico ao de hoje. O pathname é normalizado para minúsculas uma vez, no começo; caminhos com maiúsculas passam a se comportar como a versão minúscula.
- O `div` do host do disco mantém `id="album-right-rail-slot"` e `data-testid="album-tracks-rail"` (usados por `album-tracklist-placement.tsx` e pelos e2e).
- `<aside>` mantém classes, `tabIndex={0}` e o comportamento `:has(*)` atuais.
- Sem texto novo; os rótulos continuam vindo do layout via `getTranslations`.
- pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

- Navegação suave de `/grupos/x` para `/descobrir`: o Next mantém o segmento anterior do `@rail`; a coluna precisa mostrar "quem seguir", não o rail do grupo (hoje garantido pelo `RouteRail`; agora pelo `content: 'people'`).
- `/album/<não-uuid>` continua com rótulo de contexto e conteúdo "quem seguir" (comportamento atual).
- `/grupos/x/rodadas/foo` (número inválido) continua contexto + "quem seguir".
- Celular (`isPhone`): layout continua passando `null` para os três conteúdos, sem consultas.
- Nenhum componente cliente da casca importa mais `@/lib/domain/round`, `group-page`, `notifications` ou `tracklist-preview`.

---

### Task 1: Módulo `right-rail-routes`

**Files:**

- Create: `src/lib/ui/right-rail-routes.ts`
- Test: `src/lib/ui/right-rail-routes.test.ts`
- Modify: `src/lib/ui/app-nav.ts:44-125` (remover regex de rail, predicados `is*RailPath`, `RightRailKind` e `resolveRightRail`; `isNavItemActive` fica)
- Modify: `src/lib/ui/app-nav.test.ts:61-125` (casos migram para o teste novo)
- Modify: `src/lib/domain/round.ts:490-499`, `src/lib/domain/group-page.ts:120-128`, `src/lib/domain/notifications.ts:32-40`, `src/lib/domain/tracklist-preview.ts:4-6,41-46` (remover regex e predicados de caminho)
- Modify: os testes desses quatro módulos (remover os `describe` de predicados de caminho; os casos estão na tabela nova)

**Interfaces:**

- Produces:
  - `export type RightRailKind = 'home' | 'context' | 'notifications' | 'profile' | 'trending-people' | 'people'`
  - `export type RightRailContent = 'home' | 'album' | 'slot' | 'people'`
  - `export interface RightRailRoute { kind: RightRailKind; content: RightRailContent }`
  - `export function resolveRightRailRoute(pathname: string | null | undefined): RightRailRoute` (null/undefined/'' tratados como `'/'`)

- [ ] **Step 1: Escrever o teste de tabela** com `it.each` sobre exatamente estes casos (`[path, kind, content]`):

```ts
const CASES: Array<[string, RightRailKind, RightRailContent]> = [
  ['/', 'home', 'home'],
  ['/em-alta', 'trending-people', 'slot'],
  ['/em-alta/', 'trending-people', 'slot'],
  ['/em-altax', 'people', 'people'],
  ['/notificacoes', 'notifications', 'slot'],
  ['/Notificacoes', 'notifications', 'slot'],
  ['/notificacoes/extra', 'people', 'people'],
  ['/u/nina', 'profile', 'slot'],
  ['/u/Nina/', 'profile', 'slot'],
  ['/u/nina/seguidores', 'people', 'people'],
  ['/u', 'people', 'people'],
  ['/album/123e4567-e89b-12d3-a456-426614174000', 'context', 'album'],
  ['/album/123E4567-E89B-12D3-A456-426614174000', 'context', 'album'],
  ['/album/not-a-uuid', 'context', 'people'],
  ['/album/deezer/12345', 'people', 'people'],
  ['/artista/232', 'context', 'slot'],
  ['/artista/abc', 'people', 'people'],
  ['/match/rafa', 'context', 'slot'],
  ['/match/rafa/extra', 'people', 'people'],
  ['/buscar', 'context', 'slot'],
  ['/buscarx', 'people', 'people'],
  ['/grupos', 'people', 'people'],
  ['/grupos/abc', 'context', 'slot'],
  ['/grupos/abc/', 'context', 'slot'],
  ['/grupos/abc/rodadas/3', 'context', 'slot'],
  ['/grupos/abc/rodadas/0', 'context', 'people'],
  ['/grupos/abc/rodadas/foo', 'context', 'people'],
  ['/grupos/abc/rodadas/1/extra', 'people', 'people'],
  ['/grupos/abc/configuracoes', 'people', 'people'],
  ['/grupos/abc/retrospectiva', 'context', 'slot'],
  ['/retrospectiva', 'context', 'slot'],
  ['/retrospectiva/extra', 'people', 'people'],
  ['/descobrir', 'people', 'people'],
  ['/fila', 'people', 'people'],
];
```

Mais: `expect(resolveRightRailRoute(null)).toEqual({ kind: 'home', content: 'home' })`.

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run --project unit src/lib/ui/right-rail-routes.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar** como uma lista ordenada de entradas `{ pattern: RegExp; kind; content }` testadas em ordem sobre o pathname em minúsculas (primeira que casa vence; nenhuma casa → `people/people`). Reaproveitar as regex existentes; a do disco exige UUID para `content: 'album'`, e uma entrada seguinte `^/album/(?!deezer(?:/|$))[^/]+/?$` dá `context/people`. A rodada exige número `[1-9]\d*` para `slot`; uma entrada seguinte com `rodadas/[^/]+` dá `context/people`.
- [ ] **Step 4: Remover os predicados antigos** (lista em Files) e os testes deles. `pnpm vitest run --project unit src/lib` → PASS. Typecheck falha só nos três componentes da Task 2.
- [ ] **Step 5: Commit** — `git commit -m "Casca: tabela única de rotas da coluna direita"` (pode ir junto com a Task 2 para manter o typecheck verde).

### Task 2: `RightRail` consome a tabela; somem `RouteRail` e `AlbumRightRailHost`

**Files:**

- Modify: `src/components/app/right-rail.tsx`
- Delete: `src/components/app/route-rail.tsx`, `src/components/app/album-right-rail-host.tsx`
- Modify: `src/app/(app)/layout.tsx:5,10,203-233`
- Modify: `src/app/(app)/album/[id]/album-tracklist-placement.tsx:5` (importar `ALBUM_RIGHT_RAIL_SLOT_ID` de `right-rail.tsx`)

**Interfaces:**

- Consumes: `resolveRightRailRoute`, `RightRailKind` (Task 1).
- Produces:
  - `export const ALBUM_RIGHT_RAIL_SLOT_ID = 'album-right-rail-slot'` em `right-rail.tsx`
  - `RightRail` props: `{ labels: Record<RightRailKind, string>; home: ReactNode; slot: ReactNode; people: ReactNode }`. Renderiza dentro do `<aside>`: `home` → `home`; `album` → `<div id={ALBUM_RIGHT_RAIL_SLOT_ID} data-testid="album-tracks-rail" />`; `slot` → `slot`; `people` → `people`.

- [ ] **Step 1: Reescrever `RightRail`** com as props acima; manter o comentário de soft navigation que hoje está em `route-rail.tsx` (por que o slot só aparece quando a tabela diz `slot`).
- [ ] **Step 2: Atualizar o layout** — `labels={{ home: t('homeRailAria'), 'trending-people': tTrending('peopleRailAria'), notifications: t('notificationsRailAria'), profile: t('profileRailAria'), context: t('sideRailAria'), people: tTrending('railAria') }}`; `home` como hoje; `slot={isPhone ? null : rail}`; `people` = o `<Suspense fallback={null}><PeopleRail …/></Suspense>` de hoje (ou `null` no celular). Remover imports de `RouteRail`/`AlbumRightRailHost`.
- [ ] **Step 3: Verificar imports** — `grep -rn "route-rail\|album-right-rail-host\|resolveRightRail\b\|is[A-Z][a-zA-Z]*RailPath\|isAlbumDetailPath" src` → nenhum resultado.
- [ ] **Step 4: Verificar** — `pnpm lint && pnpm typecheck && pnpm test:unit` → PASS.
- [ ] **Step 5: e2e da coluna** — `PLAYWRIGHT_PORT=3150 pnpm test:e2e tests/e2e/m8a-tracks.spec.ts tests/e2e/m8a-a11y.spec.ts tests/e2e/notifications.spec.ts tests/e2e/trending.spec.ts tests/e2e/retrospectiva.spec.ts` → PASS (relate qualquer falha com a saída).
- [ ] **Step 6: Commit** — `git add -A src && git commit -m "Casca: coluna direita decide o conteúdo pela tabela de rotas"`
