// Proteção contra abandono acidental (spec 11), compartilhada por todos os caminhos
// que iniciam uma partida nova (menu, "Jogar novamente").

/**
 * Se houver partida ativa, pergunta o que fazer.
 * Devolve true quando é seguro iniciar outra (não havia ativa, ou foi abandonada com confirmação);
 * false quando o usuário escolheu continuar a partida atual.
 */
export async function ensureNoActiveGame({ session, dialogs }) {
  if (!session.state.game) return true;

  const choice = await dialogs.choose({
    title: 'Há uma partida em andamento',
    message: 'Para iniciar uma nova partida, a atual precisa ser abandonada.',
    actions: [
      { label: 'Continuar partida', value: 'continue', kind: 'primary', cancel: true },
      { label: 'Abandonar e iniciar nova', value: 'abandon', kind: 'danger' },
    ],
  });
  if (choice !== 'abandon') return false;

  const sure = await dialogs.confirm({
    title: 'Abandonar a partida?',
    message: 'Todos os lançamentos desta partida serão descartados e ela não entrará no histórico.',
    confirmLabel: 'Abandonar',
    cancelLabel: 'Voltar',
    danger: true,
  });
  if (!sure) return false;

  await session.abandon();
  return true;
}
