# Supabase

Este diretório guarda as migrations SQL (`migrations/`) e a configuração de referência (`config.jsonc`) do projeto **Lado B**.

Não usamos stack local com Docker: o desenvolvimento roda o app Next.js localmente contra um projeto real do Supabase na nuvem (plano Free).

- Aplicar migrations na nuvem: `pnpm db:push`
- Criar/sincronizar os 6 usuários fictícios de desenvolvimento via Admin API: `pnpm db:seed` (substitui o antigo `seed.sql`)
- Remover os usuários `@ladob.dev` antes de convidar amigos reais: `pnpm db:unseed`
- Gerar tipos TypeScript (`src/lib/supabase/database.types.ts`): `pnpm db:types`

Consulte o [README.md](../README.md) na raiz para o passo a passo completo.
