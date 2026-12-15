import type { NamespaceCatalog } from '../../format';

const tour = {
  metadataTitle: 'Como funciona',
  heading: 'Como funciona o Lado B',
  skip: 'Pular',
  stepPrefixSr: 'Passo ',
  stepIndicator: '{current} de {total}',
  stepAriaLabel: 'Passo {current} de {total}',
  stepsNavAria: 'Passos do tutorial',
  goToStepAria: 'Ir para o passo {step}: {title}',
  back: 'Voltar',
  next: 'Próximo',
  start: 'Começar',
  stepRateTitle: 'Dê nota aos seus discos',
  stepRateBody:
    'Busque qualquer disco e dê uma nota de 0 a 10, em passos de meio ponto. Se quiser, escreva o que achou, escolha a faixa favorita e avalie faixa por faixa.',
  stepGroupsTitle: 'Ouça junto com seus grupos',
  stepGroupsBody:
    'Crie um grupo e chame os amigos pelo link de convite. A cada rodada, uma pessoa escolhe o disco e todo mundo ouve e avalia.',
  stepBlindTitle: 'Às cegas até a revelação',
  stepBlindBody:
    'As notas da rodada ficam escondidas até você publicar a sua, para ninguém influenciar ninguém. Quando a rodada fecha, todas aparecem juntas.',
  stepMatchTitle: 'Descubra com quem você combina',
  stepMatchBody:
    'Compare suas notas com qualquer pessoa e veja o match: onde vocês concordam e onde brigam. Em Descobrir, o Lado B sugere discos fora do óbvio a partir do seu gosto.',
  illustrationGroupName: 'Domingo de Disco',
  illustrationRoundMeta: 'Rodada 13 · escolha de Nina',
  illustrationInviteBadge: 'Convite',
  illustrationProgressLabel: 'Progresso da rodada',
  illustrationProgressCount: '3 de 4 avaliaram',
  illustrationYou: 'Você',
  illustrationHidden: 'Oculta',
  illustrationBlindOpen: 'Rodada aberta às cegas',
  illustrationJointReveal: 'Revelação junta',
  illustrationYouAndLeo: 'Você e Léo',
  illustrationTasteMatch: 'Match de gosto',
  illustrationAgree: 'Concordam · Blonde',
  illustrationDisagree: 'Brigam · Brat',
  illustrationDiscover: 'Descobrir',
  illustrationOffbeat: 'Fora do óbvio',
} as const satisfies NamespaceCatalog;

export default tour;
