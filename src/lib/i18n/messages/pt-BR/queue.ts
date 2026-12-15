import type { NamespaceCatalog } from '../../format';

const queue = {
  metadataTitle: 'Fila',
  loading: 'Carregando fila',
  heading: 'Fila',
  subtitle: 'Discos que você salvou para ouvir com calma depois. Só você vê esta lista.',
  emptyBody: 'Sua fila está vazia. Busque discos que você quer ouvir e clique em “Quero ouvir”.',
  searchAlbumsCta: 'Buscar discos',
  itemsCount: {
    one: '1 disco na fila',
    other: '{count} discos na fila',
  },
  editQueueAria: 'Editar fila',
  doneEditingQueueAria: 'Concluir edição da fila',
  listAria: 'Sua fila para ouvir',
  alreadyRated: 'Você já avaliou · {score}',
  recommendedBy: 'Indicado por @{username}',
  removeFromQueueAria: 'Remover {title} da fila',
  errInvalidAlbum: 'Disco inválido.',
  errInvalidRecommendation: 'Indicação inválida.',
  errAuthRequired: 'Entre na sua conta para atualizar sua fila.',
  errAddFailed: 'Não foi possível adicionar à fila agora. Tente novamente.',
  errRemoveFailed: 'Não foi possível remover da fila agora. Tente novamente.',
} as const satisfies NamespaceCatalog;

export default queue;
