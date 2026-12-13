export const INTERNAL_AUTH_EMAIL_DOMAIN = 'acesso.meuposto.local';

export interface IdentificadorAcessoResolvido {
  usuario: string;
  authEmail: string;
  emailPerfil: string;
  usaEmailProprio: boolean;
}

/**
 * Normaliza um identificador de usuário sem e-mail (ex.: "Carlos Silva" -> "carlos.silva").
 */
export function normalizarUsuarioAcesso(valor: string): string {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '');
}

/**
 * Converte usuário de acesso (sem e-mail) ou e-mail opcional para credencial aceita pelo Firebase Auth.
 */
export function resolverIdentificadorAcesso(identificador: string): IdentificadorAcessoResolvido {
  const bruto = String(identificador || '').trim();
  if (!bruto) {
    throw new Error('Informe um usuário de acesso.');
  }

  if (bruto.includes('@')) {
    const emailLimpo = bruto.toLowerCase();
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo);
    if (!emailValido) {
      throw new Error('Formato de e-mail inválido.');
    }

    if (emailLimpo.endsWith(`@${INTERNAL_AUTH_EMAIL_DOMAIN}`)) {
      const localPart = normalizarUsuarioAcesso(emailLimpo.split('@')[0]);
      if (localPart.length < 3) {
        throw new Error('O usuário de acesso deve ter pelo menos 3 caracteres.');
      }
      return {
        usuario: localPart,
        authEmail: `${localPart}@${INTERNAL_AUTH_EMAIL_DOMAIN}`,
        emailPerfil: '',
        usaEmailProprio: false,
      };
    }

    return {
      usuario: emailLimpo.split('@')[0].slice(0, 60),
      authEmail: emailLimpo,
      emailPerfil: emailLimpo,
      usaEmailProprio: true,
    };
  }

  const usuarioNormalizado = normalizarUsuarioAcesso(bruto);
  if (usuarioNormalizado.length < 3 || !/[a-z0-9]/.test(usuarioNormalizado)) {
    throw new Error('O usuário de acesso deve ter pelo menos 3 letras ou números.');
  }
  if (usuarioNormalizado.length > 50) {
    throw new Error('O usuário de acesso deve ter no máximo 50 caracteres.');
  }

  return {
    usuario: usuarioNormalizado,
    authEmail: `${usuarioNormalizado}@${INTERNAL_AUTH_EMAIL_DOMAIN}`,
    emailPerfil: '',
    usaEmailProprio: false,
  };
}

/**
 * Formata identificador amigável para exibição na interface sem vazar sufixo interno.
 */
export function formatarIdentificadorExibicao(
  email?: string | null,
  usuario?: string | null
): string {
  if (usuario && usuario.trim()) {
    return usuario.trim();
  }
  const emailLimpo = (email || '').trim();
  if (!emailLimpo) return 'usuário';

  const sufixoInterno = `@${INTERNAL_AUTH_EMAIL_DOMAIN}`;
  if (emailLimpo.toLowerCase().endsWith(sufixoInterno)) {
    return emailLimpo.slice(0, emailLimpo.length - sufixoInterno.length);
  }
  return emailLimpo;
}
