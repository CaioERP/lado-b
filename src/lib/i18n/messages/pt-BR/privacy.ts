import type { NamespaceCatalog } from '../../format';

const privacy = {
  metadataTitle: 'Privacidade e termos',
  metadataDescription:
    'Como o Lado B coleta, usa e protege seus dados, além dos termos básicos de uso.',
  backToApp: 'Voltar ao Lado B',
  backToSignIn: 'Voltar para entrar',
  draftNoticeAria: 'Aviso de rascunho',
  draftNoticeTitle: 'Rascunho para revisão',
  draftNoticeBody:
    'Este texto é uma versão provisória da política de privacidade e termos de uso do Lado B, criada para revisão do responsável antes da publicação oficial.',
  heading: 'Privacidade e termos',
  intro:
    'O Lado B é um espaço entre amigos para avaliar discos e comparar notas. Aqui explicamos, em linguagem direta, quais dados guardamos e como eles são usados.',
  collectHeading: 'O que coletamos',
  collectGoogleLabel: 'Conta Google:',
  collectGoogleBody:
    'nome, endereço de e-mail e foto de perfil enviados no login, usados para autenticar sua conta e preencher seu perfil inicial.',
  collectProfileLabel: 'Perfil no Lado B:',
  collectProfileBody:
    'seu @username, nome de exibição, bio, cor de avatar e qualquer foto de perfil que você enviar.',
  collectActivityLabel: 'Atividade no app:',
  collectActivityBody:
    'perfis que você segue, avaliações de discos, notas, faixas favoritas, listas e participações em grupos e rodadas.',
  whyHeading: 'Por que coletamos',
  whyBody:
    'Usamos esses dados apenas para o funcionamento do Lado B: manter você autenticado, mostrar seu perfil e suas avaliações para outros usuários logados, calcular afinidade de gosto musical (match) e organizar grupos e rodadas entre amigos. Também acompanhamos números agregados de uso (como quantas pessoas e grupos usam o app) para entender e melhorar o Lado B, e o responsável pelo aplicativo pode ver dados básicos de atividade da conta (nome, @username, data de entrada e última atividade) para esse fim.',
  whereHeading: 'Onde seus dados ficam',
  whereIntro: 'O Lado B utiliza dois provedores de infraestrutura para operar o serviço:',
  whereSupabaseLabel: 'Supabase:',
  whereSupabaseBody: 'banco de dados, autenticação de contas e armazenamento de fotos de avatar.',
  whereVercelLabel: 'Vercel:',
  whereVercelBody: 'hospedagem e entrega da aplicação web.',
  noAdsHeading: 'Sem anúncios e sem venda de dados',
  noAdsBody:
    'Não exibimos anúncios, não usamos rastreadores publicitários e nunca vendemos, alugamos ou compartilhamos seus dados pessoais com terceiros para fins comerciais. Perfis e avaliações só ficam visíveis para pessoas autenticadas no app.',
  editDeleteHeading: 'Como editar ou pedir exclusão',
  editDeleteBody:
    'Você pode atualizar seu nome, @username, bio e remover sua foto de perfil a qualquer momento na tela de edição de perfil. Para solicitar uma cópia dos seus dados ou a exclusão definitiva da sua conta e de todo o histórico associado, fale diretamente com o responsável pelo Lado B (em breve, o pedido de exportação e exclusão também estará disponível nas configurações da conta).',
  termsHeading: 'Termos básicos de uso',
  termsBody:
    'Ao usar o Lado B, você concorda em manter o ambiente respeitoso entre amigos, não usar nomes de usuário reservados ou que se passem por outra pessoa e não enviar imagens ilegais ou ofensivas como avatar. O serviço é oferecido gratuitamente, sem garantias comerciais de disponibilidade contínua.',
} as const satisfies NamespaceCatalog;

export default privacy;
