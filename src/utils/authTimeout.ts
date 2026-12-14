/**
 * Timeout recuperável para operações de autenticação/perfil.
 *
 * Firebase Auth e Firestore podem ficar pendentes indefinidamente em rede
 * instável (sem resolver nem rejeitar). Sem um limite, a tela fica presa em
 * "Carregando sessão..." / "Entrando..." para sempre. Com o timeout, a
 * operação falha com mensagem clara e o usuário pode tentar de novo.
 */
export class AuthTimeoutError extends Error {
  readonly code = 'auth/timeout';

  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'AuthTimeoutError';
  }
}

export function isAuthTimeout(err: unknown): err is AuthTimeoutError {
  return (
    err instanceof AuthTimeoutError ||
    (typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      String((err as { code?: unknown }).code) === 'auth/timeout')
  );
}

export const MENSAGEM_TIMEOUT_SESSAO =
  'A validação da sessão demorou demais. Verifique sua conexão com a internet e tente novamente.';

export const MENSAGEM_TIMEOUT_LOGIN =
  'O login demorou demais para responder. Verifique sua conexão com a internet e tente novamente.';

/**
 * Aguarda a promessa por no máximo `ms`; se estourar, rejeita com
 * AuthTimeoutError. A operação original pode concluir depois em segundo
 * plano — quem chama deve ignorar resultado tardio (ex.: guarda de geração).
 */
export function comTimeout<T>(
  promessa: Promise<T>,
  ms: number,
  mensagem: string = MENSAGEM_TIMEOUT_SESSAO
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AuthTimeoutError(mensagem)), ms);
  });
  return Promise.race([promessa, limite]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}
