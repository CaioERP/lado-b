<div align="center">

# Lado B

**Notas de discos entre amigos.**

Um disco por rodada, todo mundo dá nota às cegas, e as notas viram juntas no final.

[**Abrir o Lado B →**](https://lado-b-app.vercel.app)

</div>

![Página inicial do Lado B com a demonstração da revelação das notas](docs/readme/landing.png)

## A ideia

Todo grupo de amigos que leva música a sério tem a mesma conversa: "você já ouviu aquele disco?", "nota quanto?", "como assim 6?". O Lado B dá um lugar para essa conversa.

O nome vem do lado B do vinil, a face menos óbvia e mais pessoal de um disco. O app foi pensado para isso: um grupo pequeno, ouvindo junto no seu ritmo, sem ranking público, sem algoritmo decidindo o que é bom.

## Como funciona uma rodada

1. **Alguém escolhe o disco.** A vez de escolher passa por todo mundo do grupo, em rodízio.
2. **Todo mundo ouve e dá nota às cegas.** A nota vai de 0 a 10, em passos de meio ponto. Ninguém vê a nota de ninguém antes de publicar a sua, para ninguém influenciar ninguém.
3. **As notas viram juntas.** Quando o prazo acaba, ou até 24h depois que o último avaliou, as notas são reveladas uma por uma, como quem vira o vinil para o lado B. Sai a nota do grupo, e quem ficou muito longe da média ganha o selo de polêmica.
4. **Começa a discussão.** Reações, comentários e "como assim você deu 4?". Depois, a vez passa para o próximo.

Quem escolheu o disco ou um admin do grupo pode encerrar a rodada antes, se o grupo não quiser esperar.

<p align="center">
  <img src="docs/readme/home.png" alt="Início com a rodada da semana" width="250">
  &nbsp;
  <img src="docs/readme/disco.png" alt="Página do disco com a sua nota" width="250">
  &nbsp;
  <img src="docs/readme/perfil.png" alt="Perfil de um amigo com o match de gosto" width="250">
</p>

## Além das rodadas

- **Nota faixa a faixa.** Avalie cada música; a de maior nota vira sua faixa favorita.
- **Match de gosto.** Compare suas notas com as de qualquer pessoa e veja onde vocês concordam e onde brigam.
- **Descobrir.** Sugestões de discos fora do óbvio, a partir das suas notas e das de quem tem gosto parecido com o seu.
- **Fila.** Guarde indicações para ouvir depois.
- **Retrospectiva.** O resumo do seu período e do grupo: médias, destaques, polêmicas, quem mais avaliou.
- **Top 4 e perfil público.** Seus quatro discos de cabeceira num perfil que você compartilha por link, ou deixa privado.
- **No celular, como app.** Instale na tela de início e receba avisos quando a rodada abrir, quando for sua vez de escolher ou quando as notas forem reveladas.

Você ouve onde quiser (streaming, vinil, arquivo). O Lado B só guarda e compara as notas, com atalhos para abrir o disco no Spotify, no Deezer ou no YouTube Music.

## Por dentro

O Lado B é um projeto pessoal, feito para rodar de graça e com cuidado de produto de verdade.

- **Next.js 16** (App Router, Server Actions) na **Vercel**, e **Supabase** (Postgres, Auth) no plano gratuito.
- **O "às cegas" é garantido no banco, não só na tela.** As regras de visibilidade das notas ficam em políticas de RLS no Postgres. Mesmo chamando a API direto, ninguém lê a nota de outra pessoa antes da hora.
- **Rodadas que andam sozinhas.** O `pg_cron` fecha rodadas, abre a próxima e manda lembretes. Avisos no celular saem por Web Push, disparados pelo próprio banco (`pg_net`), sem servidor extra.
- **Catálogo** vindo da API do Deezer, com gêneros refinados pelo Last.fm.
- **Design próprio.** Uma família tipográfica só (Archivo, com a largura condensada para as notas), fundo escuro para as capas trazerem a cor, e um único momento animado: a revelação. A direção está em [docs/DESIGN.md](docs/DESIGN.md).
- **Acessível e testado.** Auditoria automática de WCAG 2.2 AA, centenas de testes unitários e de banco (incluindo as regras de RLS) e testes ponta a ponta com Playwright nos fluxos principais.

## Rodar localmente

O passo a passo (Supabase, variáveis de ambiente, usuários de teste, scripts e testes) está em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md). O planejamento e o histórico das entregas ficam em [docs/ROADMAP.md](docs/ROADMAP.md).

## Ideias e bugs

Achou um bug ou tem uma ideia? [Abra uma issue](https://github.com/CaioERP/lado-b/issues).
