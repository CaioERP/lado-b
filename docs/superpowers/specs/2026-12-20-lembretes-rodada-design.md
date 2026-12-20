# Lembretes da rodada — desenho

Data: 20/12/2026 · Relacionado: [Menções](2026-12-19-mencoes-design.md) · [Rodada](2026-12-19-rodada-rework-design.md)

## Por quê

Hoje quem não avaliou o disco da rodada recebe só dois avisos: um nas últimas 24h e outro nas últimas 3h. O texto
("Faltam 24h para fechar a Rodada 4…") é seco e não diz, em dias, quanto tempo sobra. Em rodadas longas (de 7 a 30
dias) o primeiro aviso chega tarde demais: o disco fica esquecido por semanas.

Pedido do usuário: "quero que mande notificações push como lembretes para as rodadas do grupo, algo como: restam
apenas 2 dias para vc avaliar X album no grupo Y". Os quatro lembretes escolhidos foram: metade do prazo, 2 dias,
1 dia e 3 horas antes de fechar.

## Metas, não-metas e anti-metas

- **Metas:** lembrar quem ainda não avaliou, no ritmo do prazo da rodada; texto amigável com o disco e o grupo; um
  único interruptor ("Rodada fechando") para todos os lembretes.
- **Não-metas:** mudar o envio do push (trigger `pg_net` e rota de push), criar tabelas ou novo tipo de
  notificação, lembrar quem já avaliou, lembrar rodadas fechadas ou sem disco.
- **Anti-metas:** dois pushes ao mesmo tempo para a mesma rodada; empilhar pushes no celular; revelar nota de
  alguém (o texto só cita disco e grupo).

## Os quatro lembretes

Todos usam o tipo `round_closing_soon`, então a preferência "Rodada fechando" já cobre os quatro. Todos vão só para
membros atuais do grupo **sem avaliação** do disco da rodada, em rodadas abertas (`album_id`, `opens_at` e
`closes_at` preenchidos e `opens_at <= now < closes_at`). A função `public.send_round_reminders()` continua rodando
a cada 15 min pelo `advance_all_rounds` no pg_cron.

| etapa | dispara quando | travas extras | `dedupe_key` |
|---|---|---|---|
| `mid` | `closes_at <= now + make_interval(days => floor(D/2))`, com D = dias inteiros de `closes_at - opens_at` | D >= 7 e `closes_at > now + 60h` (nunca cola no aviso de 2 dias; ver nota abaixo) | `'round:' ‖ id ‖ ':mid'` |
| `48h` | `closes_at <= now + 48h` | janela maior que 72h e `closes_at > now + 24h` | `'round:' ‖ id ‖ ':48h'` |
| `24h` | `closes_at <= now + 24h` | `closes_at > now + 3h` (trava nova: rodada já nas últimas 3h não recebe dois avisos de uma vez) | `'round:' ‖ id` (a chave que já existe, então o que foi enviado continua deduplicado) |
| `3h` | `closes_at <= now + 3h` | nenhuma | `'round:' ‖ id ‖ ':3h'` |

`groups.round_duration_days` vai de 1 a 30. Como o `mid` dispara quando restam `floor(D/2)` dias inteiros, uma
rodada de 7 dias recebe com 3 dias restantes, uma de 10 dias com 5 e uma de 30 dias com 15.

Nota sobre a trava do `mid`: com D = 7 o `mid` dispara com exatamente 72h restantes. Como o cron roda a cada 15 min, uma trava `> now + 72h` nunca deixaria esse caso disparar. Por isso a trava é 60h: o `mid` ainda sai para a rodada de 7 dias e fica pelo menos 12h longe do aviso de 48h.

Quantos lembretes cada duração recebe:

- 1 a 3 dias: `24h` e `3h` (a janela não passa de 72h, então não há `48h`). Em rodada de 1 dia o `24h` sai logo
  na primeira passada depois da abertura, como hoje.
- 4 a 6 dias: `48h`, `24h` e `3h`.
- 7 dias ou mais: `mid`, `48h`, `24h` e `3h`.

O payload ganha `reminder_stage` (`'mid' | '48h' | '24h' | '3h'`), além do que já existe: `round_id`,
`round_number`, `group_id`, `group_name`, `album_id`, `album_title`, `closes_at`.

## Texto

O título do push continua "Rodada fechando" (en: "Round closing soon"). O texto é escolhido por `reminder_stage`.
O número vem de `closes_at − agora` no momento do envio: dias N = `Math.round(horas/24)` com mínimo 1; horas H =
`Math.max(1, Math.round(horas))`.

| etapa | pt-BR | en |
|---|---|---|
| `mid` | `Restam {N} dias para você avaliar {disco} no grupo {grupo}` | `{N} days left to rate {album} in {group}` |
| `48h`, `24h` | `Restam só {N} dias para você avaliar {disco} no grupo {grupo}` / com 1: `Resta só 1 dia para você avaliar {disco} no grupo {grupo}` | `Only {N} days left to rate {album} in {group}` / `Only 1 day left to rate {album} in {group}` |
| `3h` | `Últimas {H} horas para avaliar {disco} no grupo {grupo}` / com 1: `Última hora para avaliar {disco} no grupo {grupo}` | `Last {H} hours to rate {album} in {group}` / `Last hour to rate {album} in {group}` |

Regras:

- Sem título de disco: "o disco da rodada" / "this round's album". Sem nome do grupo: o fallback que já existe.
- Sem `reminder_stage` (linha antiga): escolhe pelo tempo que falta. Menos de 20h usa o texto de horas; de 20h para
  cima usa o texto de dias com "só".
- `closes_at` ausente, inválido ou já passado: mantém o texto atual "fecha em breve".
- Plurais pelos objetos `{ one, other }` do i18n, no mesmo estilo de `remainingHours`.
- O texto da tela de notificações (`renderNotification`) usa a mesma frase, calculada na hora em que a lista é lida.
- `optRoundClosingDesc` passa a dizer: "Lembretes se faltar a sua nota: na metade do prazo, 2 dias, 1 dia e 3 horas
  antes de fechar." (en equivalente).

## Um push por rodada no celular

O `tag` do push continua `round:{id}` para todas as etapas. Cada lembrete novo **substitui** o anterior no celular
em vez de empilhar. Isso é proposital e fica coberto por teste.

## Migração

Arquivo novo `supabase/migrations/20261230000000_round_reminders_stages.sql`: `create or replace function
public.send_round_reminders()` copiada da versão da m9 (passos 1, 3 e 4 idênticos; `security definer`,
`set search_path = ''`, nomes qualificados, chamadas `pg_catalog.`). Muda só o passo 2, que vira quatro inserts
(2a `mid`, 2b `48h`, 2c `24h`, 2d `3h`). Depois da função, repete o `comment on` (com o texto atualizado) e o mesmo
`revoke all … from public, anon, authenticated` da m9. Sem mudança de tabela.

## Testes

- Unitários: `push.test.ts` (cada etapa, plurais, pt-BR e en, disco ausente, etapa ausente, estabilidade do `tag`) e
  `social.test.ts` (texto da tela de notificações).
- Banco (`tests/db/round-reminders-stages.test.ts`, pulados sem `SUPABASE_DB_URL`): rodadas de 10 e de 2 dias, quais
  etapas inserem em cada momento (deslocando `opens_at`/`closes_at`), dedupe (rodar duas vezes não insere de novo) e
  quem já avaliou não recebe nada.

## Fora de escopo

O envio do push (trigger `pg_net` e rota de push) não muda. A migração não é aplicada em lugar nenhum por esta
tarefa: o usuário aplica no dev depois da revisão.
