-- Expande reactions_kind_check para os 12 tipos de reação definidos em REACTION_KINDS.
-- Spec: docs/superpowers/specs/2026-12-28-depois-da-nota-design.md (parte A).

begin;

alter table public.reactions
  drop constraint reactions_kind_check,
  add constraint reactions_kind_check check (
    kind in (
      'fogo',
      'coracao',
      'risada',
      'concordo',
      'discordo',
      'aplauso',
      'pirei',
      'chorei',
      'duvida',
      'olhos',
      'sono',
      'joia'
    )
  );

commit;
