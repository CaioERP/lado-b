# Lado B — direção de design (revisão de 13/12/2026)

Revisão do front-end feita antes do M1 com a skill `frontend-design`. Ela **refina** o design aprovado no canvas
(https://claude.ai/artifact/VDARcgyx6jNyjytjU4n8et), sem trocar a identidade: fundo escuro, acento limão e a marca
"Lado B" continuam. O que muda é o que deixava a interface com cara de template. Todo agente que implementar telas
segue este documento; quando ele e o canvas divergirem, **vale este documento**.

## 1. Brief

- **Assunto:** discos. O nome vem do lado B do vinil, a face menos óbvia e mais pessoal de um disco.
- **Público:** um grupo pequeno de amigos brasileiros que levam música a sério e se provocam por causa de nota.
  Uso principal no celular, à noite, ouvindo.
- **Trabalho principal da interface:** dar uma nota rápido, ver como os amigos votaram e ter assunto para a
  conversa. A **nota** é o conteúdo central; as **capas** são a cor.

## 2. Plano de tokens

### Cor (base mantida do canvas, papéis mais restritos)

| Nome | Hex | Papel único |
|---|---|---|
| Vinil | `#0F0F0E` | fundo |
| Capa | `#1A1A18` | superfícies que você **mexe** (compor review, rodada aberta, folhas/sheets) |
| Papel | `#F2F0EA` | texto principal |
| Encarte | `#A3A097` | texto secundário (contraste AA sobre Vinil e Capa) |
| Agulha | `#D7F75B` | **você e suas ações**: botão principal, sua nota, item ativo. Nunca decoração. |
| Contraponto | `#B9A6FF` | **os outros e a comparação**: match, notas de amigos em gráficos |
| Atrito | `#FF8A65` | polêmica, discordância forte, erro e ação destrutiva |

Linhas e divisórias: `#2A2A26`. A paleta de avatares (8 cores) continua só para avatares.
Regra: numa tela, no máximo **um** elemento grande em Agulha. Se tudo é limão, nada é.

### Tipografia (troca principal)

Sai o trio Space Grotesk + Inter + JetBrains Mono. Entra **uma família só, Archivo (variável, eixos `wght` e
`wdth`)**, usando a **largura** como contraste, como num selo ou contracapa de disco:

- **Archivo condensado** (`wdth` 62–75, peso 700–800) para **notas**, títulos de álbum e títulos de tela. É o
  elemento que dá personalidade; números com `font-variant-numeric: tabular-nums`.
- **Archivo normal** (`wdth` 100, peso 400/500/600) para todo o resto da interface.
- Sem fonte mono. Números técnicos (duração de faixa, ano) usam Archivo com `tabular-nums`.

Escala (base 16px, razão 1,25), em rem: 0,8125 (legenda 13px) · 1 (corpo 16px) · 1,25 (20px) · 1,5625 (25px) ·
1,9375 (31px) · 3,8125 (61px, nota grande) · 6 (96px, nota na revelação).
Corpo com `line-height` 1,5; títulos condensados com 1,05. Texto corrido com no máximo ~70 caracteres por linha.
Pesos: 400 corpo, 600 ênfase de interface, 800 só no condensado.

### Layout

- **Celular primeiro, coluna única alinhada à esquerda**, margem lateral de 16–20px. No PC, menu lateral + coluna de
  conteúdo de até 680px + coluna de apoio opcional (como no canvas desktop).
- **Listas antes de cards.** Feed, reviews, membros, faixas e notificações são **listas com divisória**, não pilhas de
  cards. Superfície (Capa) só para o que é interativo ou está "aberto": a rodada da semana, o compositor de review,
  folhas e diálogos.
- **Raios com hierarquia:** capas de disco **2px** (capa é quadrada, cantos quase retos, como a capa física);
  botões e campos 10px; folhas/diálogos 20px; pílulas só para filtros e tags.
- Sem sombras decorativas. Profundidade vem da cor de superfície.

```
Celular — Início                          PC — Álbum
┌──────────────────────────┐             ┌──────┬──────────────────────────┬───────────┐
│ Lado B             (sino)│             │ menu │ [capa]  Blonde           │ faixas    │
│┌────────────────────────┐│             │      │         Frank Ocean, 2016 │ ...       │
││ Rodada 13              ││  ← Capa     │      │ 9.5  sua nota            │           │
││ [capa] Clube da Esquina││             │      │ ─────────────────────────│           │
││ 4 de 6 já avaliaram    ││             │      │ notas do grupo (lista)   │           │
││ [ Avaliar ]            ││             │      │ ─────────────────────────│           │
│└────────────────────────┘│             │      │ reviews (lista)          │           │
│ Nina avaliou Blonde  9.5 │  ← lista    └──────┴──────────────────────────┴───────────┘
│ ──────────────────────── │
│ Léo avaliou Brat     4.0 │
└──────────────────────────┘
```

### Princípios

1. **A nota é o herói.** Ela é sempre o maior elemento tipográfico da linha/tela, em Archivo condensado.
   Sua nota em Agulha; notas dos outros em Papel; discordância forte em Atrito.
2. **Ousadia num lugar só: a revelação da rodada ("virar o disco").** É o único movimento automático do app:
   as notas ocultas viram, uma de cada vez, como quem vira o vinil para o lado B (rotação no eixo Y, ~600ms
   no total, escalonado). Com `prefers-reduced-motion`, aparecem sem animação. Fora isso, movimento só como
   resposta a ação (abrir, expandir, confirmar).
3. **Estrutura é informação.** Divisória separa itens de uma lista; superfície marca o que é interativo;
   numeração só onde existe sequência real (faixas, ordem do rodízio, ranking).
4. **A capa traz a cor.** Interface neutra, capas grandes e sem moldura decorativa.

## 3. Revisão do plano contra o brief (o que mudou e por quê)

| Antes (canvas/M0) | Agora | Por quê |
|---|---|---|
| Space Grotesk + Inter + JetBrains Mono | Archivo, larguras condensada e normal | O trio é o padrão de qualquer app gerado. Largura condensada remete a selo/contracapa de disco e deixa a nota marcante. |
| Rótulos mono em CAIXA ALTA acima das seções ("RODADA #13 · DOMINGO DE DISCO") | Títulos em caixa normal ("Rodada 13", com o grupo na linha de baixo) | Rótulo em caixa alta acima de tudo é o vício nº 1 de template e não informa nada que o título não informe. |
| Metadados encadeados com "·" ("Milton & Lô · 1972 · 21 faixas") | Hierarquia em linhas: artista numa linha, ano e faixas em texto menor | Ponto do meio em toda parte vira ruído; a hierarquia separa melhor. |
| Tudo em card arredondado igual (raio 14–16) | Listas com divisória; card só para o que é interativo; raios por função | "Kit de cards" é o vício nº 4; lista é mais rápida de ler num feed. |
| Capas com raio 6–10px | Capas com 2px | Capa de disco é quadrada. |
| Limão em pills, bordas, rótulos, links, barras | Limão só para "você e suas ações" | Preto + limão é um dos looks mais genéricos; restringir o uso transforma em significado (é seu). |
| Links com "›" no fim | Chevron só em linhas de lista que navegam; links sem seta | Seta no fim do texto é enfeite; em linha de lista é affordance real. |
| Animações espalhadas | Um único momento (virar o disco na revelação) | Um momento orquestrado marca mais que efeitos em todo card. |

Mantido de propósito: fundo escuro (as capas são a cor e o uso é noturno), limão como cor da marca e da sua ação
(aprovado por você), roxo do match, coral da polêmica, paleta de avatares, layout mobile-first e estrutura das telas.

## 4. Regras de texto

- Português do Brasil, caixa normal, verbos diretos. O botão diz o que acontece: "Publicar nota", "Criar grupo",
  "Copiar link". A mesma ação mantém o nome no fluxo inteiro ("Publicar nota" → aviso "Nota publicada").
- Estados vazios convidam para a ação ("Nenhum grupo ainda. Crie um e chame os amigos.") e erros dizem o que houve
  e como resolver, sem pedir desculpa e sem culpar a pessoa.
- Nomes pelo que a pessoa entende: "Fila", "Rodada", "Match"; nunca termos de sistema.

## 5. Piso de qualidade (sem negociação)

Contraste WCAG AA; foco visível (contorno 2px Agulha); alvos ≥ 44px; `lang="pt-BR"`; HTML semântico (listas são
`<ul>`, notas têm rótulo acessível "Nota 9,5 de 10"); `prefers-reduced-motion` respeitado; nada de `next/image`
(free tier); funciona de 360px a 1440px sem rolagem horizontal.

## 6. Para o seu feedback

1. A troca para Archivo condensado nas notas e títulos funcionou?
2. Quer manter o limão como acento? Alternativa a avaliar: um laranja-selo (`#FF6B2C`) ou um azul-etiqueta (`#4C7BFF`),
   mantendo o resto.
3. A revelação "virar o disco" ficou boa ou exagerada?
