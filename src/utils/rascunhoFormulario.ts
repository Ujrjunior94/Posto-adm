/**
 * Rascunho automático local de formulários.
 *
 * Objetivo: o que foi digitado não se perde se a tela bloquear, o app
 * recarregar ou o usuário sair da página antes de salvar de verdade.
 * O rascunho fica só no aparelho (localStorage), nunca vai para o servidor
 * sem o salvamento final confirmado pelo usuário, e expira em 24h para
 * não restaurar dado velho por cima de dado novo.
 */

export const RASCUNHO_VALIDADE_MS = 24 * 60 * 60 * 1000; // 24 horas

const PREFIXO = 'meuposto_rascunho_v1';

export interface RascunhoSalvo<T> {
  dados: T;
  salvoEm: number; // epoch ms
}

export interface StorageRascunho {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
  removeItem(chave: string): void;
}

function storagePadrao(): StorageRascunho | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Chave por tela + posto + usuário (+ contexto, ex.: id em edição). */
export function chaveRascunho(
  tela: string,
  postoId?: string | null,
  usuarioId?: string | null,
  contexto?: string | null
): string {
  const partes = [PREFIXO, tela, postoId || 'sem-posto', usuarioId || 'sem-usuario'];
  if (contexto) partes.push(contexto);
  return partes.join(':');
}

const CHAVE_SENSIVEL = /senha|password|token|secret|credential/i;

/** Remove campos sensíveis (senha etc.) de qualquer nível antes de gravar. */
export function removerCamposSensiveis<T>(valor: T): T {
  if (Array.isArray(valor)) {
    return valor.map((item) => removerCamposSensiveis(item)) as T;
  }
  if (valor && typeof valor === 'object') {
    const copia: Record<string, unknown> = {};
    for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
      if (CHAVE_SENSIVEL.test(chave)) continue;
      copia[chave] = removerCamposSensiveis(item);
    }
    return copia as T;
  }
  return valor;
}

export function salvarRascunho<T>(
  chave: string,
  dados: T,
  opcoes: { agora?: number; storage?: StorageRascunho | null } = {}
): boolean {
  const storage = opcoes.storage === undefined ? storagePadrao() : opcoes.storage;
  if (!storage) return false;
  try {
    const registro: RascunhoSalvo<T> = {
      dados: removerCamposSensiveis(dados),
      salvoEm: opcoes.agora ?? Date.now(),
    };
    storage.setItem(chave, JSON.stringify(registro));
    return true;
  } catch {
    // Cota cheia / modo privado: rascunho é melhor esforço, nunca quebra a tela.
    return false;
  }
}

export function lerRascunho<T>(
  chave: string,
  opcoes: {
    agora?: number;
    validadeMs?: number;
    storage?: StorageRascunho | null;
  } = {}
): RascunhoSalvo<T> | null {
  const storage = opcoes.storage === undefined ? storagePadrao() : opcoes.storage;
  if (!storage) return null;
  try {
    const bruto = storage.getItem(chave);
    if (!bruto) return null;
    const registro = JSON.parse(bruto) as RascunhoSalvo<T>;
    if (!registro || typeof registro.salvoEm !== 'number' || !('dados' in registro)) {
      storage.removeItem(chave);
      return null;
    }
    const agora = opcoes.agora ?? Date.now();
    const validade = opcoes.validadeMs ?? RASCUNHO_VALIDADE_MS;
    if (agora - registro.salvoEm > validade) {
      storage.removeItem(chave);
      return null;
    }
    return registro;
  } catch {
    try {
      storage.removeItem(chave);
    } catch {
      // ignore
    }
    return null;
  }
}

export function limparRascunho(
  chave: string,
  opcoes: { storage?: StorageRascunho | null } = {}
): void {
  const storage = opcoes.storage === undefined ? storagePadrao() : opcoes.storage;
  if (!storage) return;
  try {
    storage.removeItem(chave);
  } catch {
    // ignore
  }
}

export function formatarHoraRascunho(salvoEm: number): string {
  try {
    return new Date(salvoEm).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
