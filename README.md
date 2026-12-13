# Lado B

Hub social para amigos avaliarem álbuns juntos, criarem grupos privados, compararem notas e descobrirem matches de gosto musical.

Consulte o planejamento completo em [docs/ROADMAP.md](docs/ROADMAP.md).

## Pré-requisitos

- **Node.js 24+** e **pnpm** (`corepack enable` ou instalação global do pnpm)
- **Docker Desktop** (necessário para rodar o Supabase local com Postgres, Auth e Storage)

> A Supabase CLI já está instalada como `devDependency` do projeto (`supabase`), então não precisa instalar globalmente — use os scripts `pnpm db:*`.

## Primeiros passos (ambiente local)

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Crie o arquivo `.env.local` a partir do exemplo:

   ```bash
   cp .env.example .env.local
   ```

3. Suba o Supabase local (com Docker Desktop aberto):

   ```bash
   pnpm db:start
   ```

4. Copie a `Publishable key` / `anon key` exibida no final de `pnpm db:start` (ou rodando `pnpm exec supabase status`) para `NEXT_PUBLIC_SUPABASE_ANON_KEY` no `.env.local`.

5. Inicie o app Next.js:

   ```bash
   pnpm dev
   ```

   Acesse `http://localhost:3000`.

## Configurar o login com Google (local)

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/apis/credentials) e crie ou selecione um projeto.
2. Em **APIs e serviços → Tela de permissão OAuth**, configure um app do tipo **Externo** (em modo de teste, adicione seu e-mail como usuário de teste).
3. Em **Credenciais → Criar credenciais → ID do cliente OAuth**, escolha **Aplicativo da Web**.
4. Adicione em **URIs de redirecionamento autorizados**:
   - `http://127.0.0.1:54321/auth/v1/callback`
5. Copie o **ID do cliente** e a **Chave secreta do cliente** para `.env.local`:
   - `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`
   - `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`
6. Reinicie o Supabase local para carregar as variáveis no container de Auth:

   ```bash
   pnpm db:stop
   pnpm db:start
   ```

> **Dica:** a Supabase CLI lê as variáveis de ambiente do shell ou do arquivo `.env` na raiz (não `.env.local`). Se preferir exportar antes de rodar `pnpm db:start`, defina `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` e `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` no terminal ou em `.env` (também ignorado pelo Git).

## Login rápido de desenvolvimento (6 usuários de teste)

Para testar fluxos com vários amigos localmente sem precisar criar seis contas Google, o seed (`supabase/seed.sql`) cria 6 usuários com a senha `ladob-dev-123`:

- `voce@ladob.dev` (`@voce` · Você)
- `nina@ladob.dev` (`@nina` · Nina)
- `rafa@ladob.dev` (`@rafa` · Rafa)
- `bia@ladob.dev` (`@bia` · Bia)
- `leo@ladob.dev` (`@leo` · Léo)
- `theo@ladob.dev` (`@theo` · Theo)

Quando `NODE_ENV=development` **e** `NEXT_PUBLIC_ENABLE_DEV_LOGIN=true`, a tela `/login` mostra o bloco **"Entrar como (dev)"** com acesso em um clique. Esse atalho e seu endpoint (`/api/auth/dev-login`) são bloqueados no servidor e nunca ficam disponíveis em builds de produção.

## Scripts úteis

| Comando          | O que faz                                                         |
| ---------------- | ----------------------------------------------------------------- |
| `pnpm dev`       | Inicia o servidor de desenvolvimento Next.js                      |
| `pnpm build`     | Gera o build de produção                                          |
| `pnpm lint`      | Executa o ESLint                                                  |
| `pnpm typecheck` | Executa checagem de tipos (`tsc --noEmit`)                        |
| `pnpm format`    | Formata os arquivos com Prettier                                  |
| `pnpm test`      | Roda testes unitários (Vitest)                                    |
| `pnpm test:e2e`  | Roda testes ponta a ponta no Chromium (Playwright)                |
| `pnpm db:start`  | Inicia a stack local do Supabase                                  |
| `pnpm db:stop`   | Para a stack local do Supabase                                    |
| `pnpm db:reset`  | Recria o banco local aplicando migrations e `seed.sql`            |
| `pnpm db:types`  | Gera `src/lib/supabase/database.types.ts` a partir do banco local |

Para preparar o navegador do Playwright pela primeira vez:

```bash
pnpm exec playwright install chromium
```
