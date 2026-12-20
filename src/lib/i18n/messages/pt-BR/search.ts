import type { NamespaceCatalog } from '../../format';

const search = {
  metadataTitle: 'Buscar',
  loading: 'Carregando busca',
  backToRound: 'Voltar para Rodada {roundNumber}',
  backToGroup: 'Voltar para {groupName}',
  headingRoundPick: 'Escolher disco da Rodada {roundNumber}',
  headingGroupAdd: 'Adicionar disco em {groupName}',
  headingDefault: 'Buscar',
  subtitleRoundPick: '{groupName} · prazo em {time}',
  subtitleGroupAdd: 'Procure no catálogo do Deezer para adicionar à lista do grupo.',
  subtitleAlbums: 'Procure discos pelo nome ou artista para avaliar ou colocar na fila.',
  subtitleSongs: 'Procure uma música pelo nome ou artista para abrir o disco e dar sua nota.',
  subtitlePeople: 'Encontre amigos pelo nome ou @username para seguir.',
  tabNavAria: 'Tipo de busca',
  tabAlbums: 'Álbuns',
  tabSongs: 'Músicas',
  tabPeople: 'Pessoas',
  inputLabelAlbums: 'Buscar por álbum ou artista',
  inputLabelSongs: 'Buscar por música ou artista',
  inputLabelPeople: 'Buscar por nome ou @username',
  inputPlaceholderAlbums: 'Álbum ou artista',
  inputPlaceholderSongs: 'Música ou artista',
  inputPlaceholderPeople: 'Nome ou @username',
  submitCta: 'Buscar',
  emptyAlbumsPrompt:
    'Digite o título de um disco ou o nome de um artista para buscar no catálogo do Deezer.',
  retryCta: 'Tentar novamente',
  noAlbumsFound:
    'Nenhum álbum encontrado para “{query}”. Confira a grafia ou tente buscar pelo nome do artista.',
  clearSearchCta: 'Limpar busca',
  albumsFoundCount: {
    one: '1 álbum encontrado',
    other: '{count} álbuns encontrados',
  },
  albumResultsAria: 'Resultados da busca de álbuns',
  artistResultsAria: 'Artistas encontrados',
  artistLabel: 'Artista',
  alreadyRated: 'Você já avaliou · {score}',
  emptySongsPrompt:
    'Digite o nome de uma música ou de um artista para buscar no catálogo do Deezer.',
  noSongsFound:
    'Nenhuma música encontrada para “{query}”. Confira a grafia ou tente buscar pelo nome do artista.',
  songsFoundCount: {
    one: '1 música encontrada',
    other: '{count} músicas encontradas',
  },
  songResultsAria: 'Resultados da busca de músicas',
  emptyPeoplePrompt: 'Digite um nome ou @username acima para encontrar amigos no Lado B.',
  peopleError: 'Não foi possível concluir a busca agora. Tente novamente em instantes.',
  noPeopleFound: 'Nenhuma pessoa encontrada para “{query}”. Confira a grafia ou tente outro nome.',
  peopleFoundCount: {
    one: '1 pessoa encontrada',
    other: '{count} pessoas encontradas',
  },
  peopleResultsAria: 'Resultados da busca de pessoas',
  followingBadge: 'Seguindo',
  alreadyInGroupNamed: 'Já está no grupo {groupName}',
  addCta: 'Adicionar',
  addGroupSheetTitle: 'Adicionar a {groupName}',
  addGroupSheetDescription: 'Compartilhar "{albumTitle}" com os membros do grupo.',
  groupNoteLabel: 'Nota para o grupo (opcional)',
  groupNotePlaceholder: 'Ex.: Vale ouvir inteiro sem pular faixa',
  groupNoteTooLong: 'A nota pode ter no máximo {max} caracteres.',
  addAlbumSubmitCta: 'Adicionar disco',
  pickAlbumCta: 'Escolher disco',
  pickRoundSheetTitle: 'Abrir Rodada {roundNumber}?',
  pickRoundSheetDescription:
    '"{albumTitle}" ({albumArtist}) será o disco da Rodada {roundNumber} de {groupName}. As notas ficam às cegas até cada membro avaliar ou o prazo fechar.',
  pickRoundMembersRatedInfo:
    '{membersRatedLabel} este disco. Essas notas já contam para a rodada, sem precisar avaliar de novo.',
  confirmPickCta: 'Confirmar escolha',
  membersRatedOne: '{name} já avaliou',
  membersRatedList: '{initial} e {last} já avaliaram',
  membersRatedOverflow: '{first}, {second} e mais {rest} já avaliaram',
} as const satisfies NamespaceCatalog;

export default search;
