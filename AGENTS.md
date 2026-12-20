<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Lado B: guia para agentes

App de notas de discos entre amigos. Visão do produto no `README.md`, setup completo em `docs/DESENVOLVIMENTO.md`, direção visual em `docs/DESIGN.md`.

## Stack
- Next.js 16 (App Router, Server Actions) na Vercel. Node 24+ e **pnpm** (não use npm nem yarn; não gere `package-lock.json`).
- Supabase na nuvem: Postgres, Auth e RLS, `pg_cron` para fechar rodadas e lembretes, `pg_net` para disparar Web Push. Não há stack local com Docker.
- Interface em pt-BR e inglês: todo texto visível passa por `src/lib/i18n` (mensagens em `src/lib/i18n/messages`).

## Comandos
| Para | Comando |
|---|---|
| Rodar o app | `pnpm dev` (http://localhost:3000) |
| Lint / formatação | `pnpm lint` · `pnpm format:check` |
| Tipos | `pnpm typecheck` |
| Testes unitários | `pnpm test:unit` (`src/**/*.test.ts[x]`) |
| Testes de banco (RLS etc.) | `pnpm vitest run --project db` (`tests/db/`) |
| Todos os testes vitest | `pnpm test` |
| E2E | `pnpm test:e2e` (Playwright, `tests/e2e/`) |
| Migrações | `pnpm db:push` (aplica no projeto Supabase de **dev**, configurado no `.env.local`) e depois `pnpm db:types` |

Antes de declarar uma tarefa pronta: `pnpm lint && pnpm typecheck && pnpm test`. Quando a mudança tocar um fluxo de tela, rode também o e2e do fluxo afetado.

## Regras do projeto
- O "às cegas" é garantido no banco: a visibilidade das notas fica em políticas de RLS. Qualquer mudança nisso exige migração em `supabase/migrations/` **e** teste em `tests/db/`. Não esconda dados só na interface.
- Dev e produção são projetos Supabase separados. `.env.local` aponta para o dev, onde `db:push`, seed e testes de banco são rotina. `.env.prod.local` é produção: nunca o use, leia ou carregue sem pedido explícito do usuário, nem faça deploy de produção (`vercel --prod`) por conta própria.
- Não imprima o conteúdo de nenhum `.env*`. A chave service role só pode aparecer em código server-only.
- Planos e specs ficam em `docs/superpowers/plans/` e `docs/superpowers/specs/`.
- Commits em pt-BR, no formato `Área: descrição` (ex.: `Rodada: encerrar antes do prazo`, `Testes de banco: etapas dos lembretes`).
- Para trabalho de design existe a skill `impeccable` e seus agentes em `.claude/` (local, fora do git).
