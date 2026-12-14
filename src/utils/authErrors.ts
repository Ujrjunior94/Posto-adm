export interface AuthErrorTranslationContext {
  modo?: 'LOGIN' | 'CADASTRO' | 'GOOGLE';
  usuario?: string;
  usaEmailProprio?: boolean;
  hostname?: string;
}

function extrairCodigoAuth(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '').trim();
    if (code) return code.toLowerCase();
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  const match = msg.match(/\((auth\/[a-z0-9.-]+)\)/i) || msg.match(/\b(auth\/[a-z0-9.-]+)\b/i);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Converte códigos técnicos do Firebase Authentication em mensagens claras em português.
 */
export function traduzirErroFirebaseAuth(
  err: unknown,
  contexto?: AuthErrorTranslationContext
): string {
  const code = extrairCodigoAuth(err);
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const host =
    contexto?.hostname ||
    (typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '');

  switch (code) {
    case 'auth/timeout':
      return rawMsg && !rawMsg.startsWith('Firebase:')
        ? rawMsg
        : 'A operação demorou demais para responder. Verifique sua conexão com a internet e tente novamente.';
    case 'auth/popup-closed-by-user':
      return 'A janela de login com Google foi fechada antes da conclusão. Tente novamente.';
    case 'auth/cancelled-popup-request':
      return 'Já existe uma solicitação de login em andamento. Aguarde um instante e tente novamente.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do login Google. Libere pop-ups para este endereço e tente novamente.';
    case 'auth/unauthorized-domain':
      return host
        ? `Este domínio (${host}) ainda não está autorizado no Firebase Authentication. Adicione-o em Authentication > Settings > Authorized domains no Console do Firebase.`
        : 'Este domínio ainda não está autorizado no Firebase Authentication. Verifique os domínios autorizados no Console do Firebase.';
    case 'auth/operation-not-allowed':
      return 'O acesso por usuário/senha ainda não está habilitado no Firebase Authentication deste projeto. Ative o provedor "E-mail/senha" em Authentication > Sign-in method no Console do Firebase ou entre com Conta Google.';
    case 'auth/admin-restricted-operation':
      return 'Operação restrita pelas configurações do Firebase Authentication. Contate o gestor ou entre com Conta Google.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Este navegador ou janela incorporada bloqueou a autenticação por pop-up. Abra o aplicativo em uma nova aba ou permita cookies de terceiros.';
    case 'auth/web-storage-unsupported':
      return 'Cookies ou armazenamento local estão bloqueados no navegador, impedindo a sessão do Firebase. Habilite cookies e tente novamente.';
    case 'auth/network-request-failed':
      return 'Falha de conexão com o Firebase Authentication. Verifique sua internet e tente novamente.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'A chave de configuração do Firebase (apiKey) é inválida para este projeto. Verifique firebase-applet-config.json.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada no Firebase Authentication. Procure o gerente do posto.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Usuário/e-mail ou senha incorretos.';
    case 'auth/wrong-password':
      return 'Senha incorreta.';
    case 'auth/email-already-in-use':
      if (contexto?.usaEmailProprio === false && contexto.usuario) {
        return `O usuário "${contexto.usuario}" já está em uso. Escolha outro usuário ou acesse a aba "Entrar".`;
      }
      return 'Este e-mail ou usuário já possui cadastro. Acesse a aba "Entrar" com suas credenciais.';
    case 'auth/weak-password':
      return 'Senha muito fraca. Utilize pelo menos 6 caracteres com letras ou números.';
    case 'auth/invalid-email':
      return 'Usuário ou e-mail em formato inválido. Use letras, números, ponto ou traço.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas sem sucesso. Aguarde alguns instantes e tente novamente.';
    case 'auth/account-exists-with-different-credential':
      return 'Já existe uma conta cadastrada com este e-mail usando outro método de login.';
    case 'auth/requires-recent-login':
      return 'Por segurança, entre novamente antes de concluir esta ação.';
    case 'auth/internal-error':
      return 'Erro interno temporário no Firebase Authentication. Verifique se cookies e pop-ups estão liberados e tente novamente.';
    default:
      if (rawMsg && !rawMsg.startsWith('Firebase:')) {
        return rawMsg;
      }
      if (contexto?.modo === 'GOOGLE') {
        return 'Não foi possível concluir o login com Conta Google. Verifique se pop-ups estão liberados e tente novamente.';
      }
      if (contexto?.modo === 'CADASTRO') {
        return 'Não foi possível concluir o cadastro de acesso no Firebase Authentication. Tente novamente.';
      }
      return 'Falha na autenticação com o Firebase. Verifique suas credenciais e conexão.';
  }
}
