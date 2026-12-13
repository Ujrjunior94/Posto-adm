import { db, auth } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  onSnapshot,
  QueryConstraint,
  addDoc,
  getDocFromServer,
} from 'firebase/firestore';
import { AuditAcao } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function createFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function isFirestorePermissionDenied(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = `${code} ${msg}`.toLowerCase();
  return (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('insufficient permissions')
  );
}

export function formatarErroFirestorePtBr(error: unknown, contexto?: string): string {
  if (isFirestorePermissionDenied(error)) {
    if (contexto === 'acessosPosto-leitura') {
      return 'Sem permissão no Firestore para ler as credenciais deste posto (permission-denied). Isso ocorre quando as regras atualizadas de firestore.rules (coleção acessosPosto) ainda não foram implantadas no projeto Firebase ou quando o perfil atual não é de gerente/administrador ativo.';
    }
    if (contexto === 'acessosPosto-escrita') {
      return 'Sem permissão no Firestore para salvar ou remover credenciais do posto (permission-denied). Confirme que seu perfil ativo é GERENTE/ADMINISTRADOR e que as regras atualizadas de firestore.rules já foram implantadas no Firebase.';
    }
    return 'Permissão insuficiente no Firestore para concluir esta operação. Verifique seu perfil de acesso e a implantação das regras de segurança.';
  }

  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Não foi possível conectar ao servidor do Firestore. Verifique sua conexão e tente novamente.';
  }
  return 'Não foi possível concluir a operação no servidor. Tente novamente em instantes.';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = createFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Remove valores undefined recursivamente para evitar erros do SDK do Firestore
 */
function sanitizarParaFirestore<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj
      .filter((item) => item !== undefined)
      .map((item) => sanitizarParaFirestore(item)) as unknown as T;
  }
  const limpo: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (value !== undefined) {
      limpo[key] = sanitizarParaFirestore(value);
    }
  }
  return limpo as T;
}

/**
 * Validação de conexão em tempo real 24h com a nuvem Firestore
 */
export async function testConnection(): Promise<boolean> {
  try {
    await getDoc(doc(db, 'test', 'connection'));
    return true;
  } catch {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Registra trilha de auditoria diretamente na nuvem Firestore 24h
 */
export async function registrarAuditoria(
  postoId: string,
  usuarioId: string,
  usuarioNome: string,
  modulo: string,
  entidade: string,
  entidadeId: string,
  acao: AuditAcao,
  dadosAnteriores?: Record<string, unknown> | null,
  dadosNovos?: Record<string, unknown> | null
) {
  const path = `postos/${postoId}/auditoria`;
  try {
    const colRef = collection(db, 'postos', postoId, 'auditoria');
    const payload = sanitizarParaFirestore({
      postoId,
      usuarioId: usuarioId || 'operador-nuvem',
      usuarioNome: usuarioNome || 'Operador',
      modulo,
      entidade,
      entidadeId: entidadeId || 'geral',
      acao,
      dadosAnteriores: dadosAnteriores || null,
      dadosNovos: dadosNovos || null,
      timestamp: new Date().toISOString(),
      dispositivo: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 100) : 'Web Cloud 24h',
    });
    await addDoc(colRef, payload);
  } catch (err) {
    if (isFirestorePermissionDenied(err)) {
      console.warn('Auditoria não gravada por permissão pendente no Firestore.');
    } else {
      console.warn('Falha ao gravar auditoria na nuvem:', err);
    }
  }
}

/**
 * Repositório Base Genérico conectado 24h em tempo real ao Google Cloud Firestore
 */
export class PostoSubcollectionRepository<T extends { id: string }> {
  constructor(private subcollectionName: string) {}

  private getCollection(postoId: string) {
    return collection(db, 'postos', postoId, this.subcollectionName);
  }

  async getById(postoId: string, id: string): Promise<T | null> {
    const path = `postos/${postoId}/${this.subcollectionName}/${id}`;
    try {
      const dRef = doc(db, 'postos', postoId, this.subcollectionName, id);
      const snap = await getDoc(dRef);
      if (!snap.exists()) return null;
      return { id: snap.id, ...snap.data() } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
      return null;
    }
  }

  async getAll(postoId: string, ...constraints: QueryConstraint[]): Promise<T[]> {
    const path = `postos/${postoId}/${this.subcollectionName}`;
    try {
      const col = this.getCollection(postoId);
      const q = query(col, ...constraints);
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
      return [];
    }
  }

  async save(postoId: string, item: T): Promise<void> {
    const path = `postos/${postoId}/${this.subcollectionName}/${item.id}`;
    try {
      const dRef = doc(db, 'postos', postoId, this.subcollectionName, item.id);
      const payload = sanitizarParaFirestore({
        ...item,
        postoId,
      });
      await setDoc(dRef, payload, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async saveBatch(postoId: string, items: T[]): Promise<void> {
    if (!items || items.length === 0) return;
    const path = `postos/${postoId}/${this.subcollectionName}`;
    try {
      for (let i = 0; i < items.length; i += 400) {
        const batch = writeBatch(db);
        items.slice(i, i + 400).forEach((item) => {
          const dRef = doc(db, 'postos', postoId, this.subcollectionName, item.id);
          const payload = sanitizarParaFirestore({
            ...item,
            postoId,
          });
          batch.set(dRef, payload as Record<string, unknown>, { merge: true });
        });
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteBatch(postoId: string, ids: string[]): Promise<void> {
    if (!ids || ids.length === 0) return;
    const path = `postos/${postoId}/${this.subcollectionName}`;
    try {
      for (let i = 0; i < ids.length; i += 400) {
        const batch = writeBatch(db);
        ids.slice(i, i + 400).forEach((id) => {
          const dRef = doc(db, 'postos', postoId, this.subcollectionName, id);
          batch.delete(dRef);
        });
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  async update(postoId: string, id: string, data: Partial<T>): Promise<void> {
    const path = `postos/${postoId}/${this.subcollectionName}/${id}`;
    try {
      const dRef = doc(db, 'postos', postoId, this.subcollectionName, id);
      const payload = sanitizarParaFirestore({
        ...data,
        postoId,
      });
      await updateDoc(dRef, payload as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  async delete(postoId: string, id: string): Promise<void> {
    const path = `postos/${postoId}/${this.subcollectionName}/${id}`;
    try {
      const dRef = doc(db, 'postos', postoId, this.subcollectionName, id);
      await deleteDoc(dRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  async clearAll(postoId: string): Promise<void> {
    const path = `postos/${postoId}/${this.subcollectionName}`;
    try {
      const col = this.getCollection(postoId);
      const snap = await getDocs(col);
      if (snap.empty) return;
      // Firestore batch suporta até 500 operações por lote
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => {
          batch.delete(d.ref);
        });
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  subscribe(
    postoId: string,
    onUpdate: (items: T[]) => void,
    onErrorOrConstraint?: ((err: unknown, info: FirestoreErrorInfo) => void) | QueryConstraint,
    ...constraints: QueryConstraint[]
  ) {
    const path = `postos/${postoId}/${this.subcollectionName}`;
    const col = this.getCollection(postoId);
    const hasCallback = typeof onErrorOrConstraint === 'function';
    const onError = hasCallback
      ? (onErrorOrConstraint as (err: unknown, info: FirestoreErrorInfo) => void)
      : undefined;
    const queryConstraints = hasCallback
      ? constraints
      : onErrorOrConstraint
      ? [onErrorOrConstraint as QueryConstraint, ...constraints]
      : constraints;

    const q = query(col, ...queryConstraints);
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
        onUpdate(items);
      },
      (err) => {
        const errInfo = createFirestoreErrorInfo(err, OperationType.LIST, path);
        console.warn(`Listener em nuvem da coleção ${this.subcollectionName} indisponível:`, errInfo.error);
        if (onError) {
          onError(err, errInfo);
        }
      }
    );
  }
}

export class PostoPerfilRepository {
  async getById(
    postoId: string,
    options?: { silentOnPermissionDenied?: boolean }
  ): Promise<import('../types').PostoPerfil | null> {
    const path = `postos/${postoId}`;
    try {
      const dRef = doc(db, 'postos', postoId);
      const snap = await getDoc(dRef);
      if (!snap.exists()) return null;
      return { id: snap.id, ...snap.data() } as import('../types').PostoPerfil;
    } catch (err) {
      if (options?.silentOnPermissionDenied && isFirestorePermissionDenied(err)) {
        console.warn(`Perfil do posto (${path}) aguardando implantação de regras ou permissão.`);
        return null;
      }
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  async listAll(): Promise<import('../types').PostoPerfil[]> {
    try {
      const snap = await getDocs(collection(db, 'postos'));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() } as import('../types').PostoPerfil));
    } catch {
      return [];
    }
  }

  async save(perfil: import('../types').PostoPerfil): Promise<void> {
    const path = `postos/${perfil.id}`;
    try {
      const dRef = doc(db, 'postos', perfil.id);
      const payload = sanitizarParaFirestore({
        ...perfil,
        atualizadoEm: new Date().toISOString(),
      });
      await setDoc(dRef, payload, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  subscribe(
    postoId: string,
    onUpdate: (perfil: import('../types').PostoPerfil | null) => void,
    onError?: (err: unknown, info: FirestoreErrorInfo) => void
  ) {
    const path = `postos/${postoId}`;
    const dRef = doc(db, 'postos', postoId);
    return onSnapshot(
      dRef,
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
        } else {
          onUpdate({ id: snap.id, ...snap.data() } as import('../types').PostoPerfil);
        }
      },
      (err) => {
        const errInfo = createFirestoreErrorInfo(err, OperationType.GET, path);
        console.warn('Listener do perfil do posto aguardando criação ou permissão:', errInfo.error);
        onError?.(err, errInfo);
      }
    );
  }
}

