import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  deleteUser,
  signOut as fbSignOut,
} from 'firebase/auth';
import { collection, doc, getDoc, limit, onSnapshot, query, setDoc } from 'firebase/firestore';
import { auth, googleProvider, db } from '../config/firebase';
import { UserProfile, UserRole } from '../types';
import { isUsuarioGestorPosto } from '../utils/postoConfigValidation';
import { resolverIdentificadorAcesso } from '../utils/authIdentifier';
import { traduzirErroFirebaseAuth } from '../utils/authErrors';
import { isFirestorePermissionDenied } from '../repositories/firestoreRepository';

export const BOOTSTRAP_ADMIN_EMAIL = 'ubirajaraaux@gmail.com';

export interface ContaCadastradaLocal {
  uid: string;
  nome: string;
  usuario?: string;
  email: string;
  role: UserRole;
  postoId: string;
  ativo: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

interface RegisterAccessParams {
  nome: string;
  usuario?: string;
  email?: string;
  senha: string;
}

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  usuariosCadastrados: ContaCadastradaLocal[];
  signInWithGoogle: () => Promise<void>;
  signInWithCredentials: (identificador: string, senha: string) => Promise<void>;
  registerAccess: (params: RegisterAccessParams) => Promise<void>;
  signOut: () => Promise<void>;
  setPostoAtivo: (postoId: string) => void;
  postoId: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function lerPerfilComRetry(fbUser: FirebaseUser) {
  const userDocRef = doc(db, 'usuarios', fbUser.uid);
  try {
    return { userDocRef, snap: await getDoc(userDocRef) };
  } catch (err) {
    if (isFirestorePermissionDenied(err)) {
      // Garante propagação do token recém-emitido antes de concluir erro de permissão
      await fbUser.getIdToken(true).catch(() => {});
      return { userDocRef, snap: await getDoc(userDocRef) };
    }
    // Nova tentativa curta para falhas transitórias de rede logo após login
    await new Promise((resolve) => setTimeout(resolve, 250));
    return { userDocRef, snap: await getDoc(userDocRef) };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [postoId, setPostoId] = useState<string>('posto-matriz-01');
  const [loading, setLoading] = useState<boolean>(true);
  const [contasNuvem, setContasNuvem] = useState<ContaCadastradaLocal[]>([]);

  // Evita corrida entre createUserWithEmailAndPassword e onAuthStateChanged antes do setDoc finalizar
  const cadastroEmAndamentoRef = useRef<boolean>(false);
  // Evita disparos duplicados do pop-up Google (auth/cancelled-popup-request)
  const googleLoginEmAndamentoRef = useRef<boolean>(false);

  const clearAuthError = () => setAuthError(null);

  // Sincronização em tempo real da equipe do posto (somente com perfil ativo e autenticado)
  useEffect(() => {
    if (!currentUser || !userProfile || !userProfile.ativo) {
      setContasNuvem([]);
      return;
    }

    const qUsuarios = query(collection(db, 'usuarios'), limit(200));
    const unsubUsuarios = onSnapshot(
      qUsuarios,
      (snap) => {
        const lista: ContaCadastradaLocal[] = snap.docs
          .map((d) => {
            const data = d.data() as Partial<UserProfile>;
            return {
              uid: d.id,
              nome: data.nome || 'Usuário',
              usuario: data.usuario,
              email: data.email || '',
              role: data.role || 'OPERADOR',
              postoId: data.postoId || 'posto-matriz-01',
              ativo: data.ativo ?? true,
              criadoEm: data.criadoEm || new Date().toISOString(),
              atualizadoEm: data.atualizadoEm || new Date().toISOString(),
            };
          })
          // Filtra usuários para manter isolamento de posto (a menos que seja gestor)
          .filter((u) => {
            if (isUsuarioGestorPosto(userProfile.role)) return true;
            return u.postoId === userProfile.postoId;
          });

        setContasNuvem(lista);
      },
      (err) => {
        console.warn('[Segurança] Listener de usuários restrito pelas regras:', err);
      }
    );

    return () => unsubUsuarios();
  }, [currentUser, userProfile]);

  // Autenticação Central Firebase Auth Oficial com Zero Confiança em LocalStorage
  useEffect(() => {
    try {
      localStorage.removeItem('meuposto_sessao_ativa_v1');
    } catch {
      // ignore
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setCurrentUser(fbUser);

      if (fbUser) {
        try {
          const { userDocRef, snap } = await lerPerfilComRetry(fbUser);

          if (snap.exists()) {
            const data = snap.data() as UserProfile;

            if (!data.ativo) {
              console.warn(`[Segurança] Usuário ${fbUser.uid} autenticado, mas inativo no sistema.`);
              setUserProfile(null);
              setAuthError('Sua conta está desativada no sistema. Entre em contato com o gerente do seu posto.');
            } else {
              setUserProfile(data);
              if (data.postoId && data.postoId.trim()) {
                setPostoId(data.postoId.trim());
              }
              setAuthError(null);
            }
          } else {
            // Enquanto registerAccess conclui a gravação inicial em /usuarios/{uid}, não exibe erro falso
            if (cadastroEmAndamentoRef.current) {
              setLoading(false);
              return;
            }

            const isBootstrapEmail =
              Boolean(fbUser.email) &&
              fbUser.email!.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

            // Administrador bootstrap pré-autorizado exige e-mail verificado (regra isBootstrapAdminEmail no Firestore)
            if (isBootstrapEmail && fbUser.emailVerified) {
              const agora = new Date().toISOString();
              const adminPerfil: UserProfile = {
                uid: fbUser.uid,
                nome: fbUser.displayName || 'Administrador Geral',
                email: fbUser.email!.toLowerCase(),
                role: 'GERENTE',
                postoId: 'posto-matriz-01',
                ativo: true,
                criadoEm: agora,
                atualizadoEm: agora,
              };

              await setDoc(userDocRef, adminPerfil, { merge: true });
              setUserProfile(adminPerfil);
              setPostoId(adminPerfil.postoId);
              setAuthError(null);
            } else if (isBootstrapEmail && !fbUser.emailVerified) {
              setUserProfile(null);
              setAuthError(
                'Para ativar o acesso de Administrador Geral com este e-mail, entre usando o botão "Entrar com Conta Google" (e-mail verificado).'
              );
            } else {
              console.warn(`[Segurança] Usuário ${fbUser.uid} sem perfil em /usuarios.`);
              setUserProfile(null);
              setAuthError('Perfil não localizado no sistema. Solicite ao gestor do posto para cadastrar seu acesso.');
            }
          }
        } catch (err) {
          console.error('[Segurança] Falha de leitura do perfil no Firestore:', err);
          if (!cadastroEmAndamentoRef.current) {
            setUserProfile(null);
            if (isFirestorePermissionDenied(err)) {
              setAuthError(
                'Acesso bloqueado pelas regras de segurança do Firestore ao validar seu perfil. Confirme que as regras estão atualizadas ou entre com a conta autorizada.'
              );
            } else {
              setAuthError(
                'Falha ao validar seu perfil de acesso na nuvem. Verifique a conexão com a internet e tente novamente.'
              );
            }
          }
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    if (googleLoginEmAndamentoRef.current) return;
    googleLoginEmAndamentoRef.current = true;
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const mensagem = traduzirErroFirebaseAuth(err, { modo: 'GOOGLE' });
      console.warn('Erro no login Google:', err);
      setAuthError(mensagem);
      throw new Error(mensagem);
    } finally {
      googleLoginEmAndamentoRef.current = false;
    }
  };

  /**
   * Cadastro seguro de acesso sem dependência de e-mail.
   * Aceita nome + usuário de login (ou e-mail legado opcional) e cria conta protegida no Firebase Auth.
   * Novos cadastros recebem compulsoriamente o papel OPERADOR.
   */
  const registerAccess = async ({ nome, usuario, email, senha }: RegisterAccessParams) => {
    setAuthError(null);
    const nomeLimpo = nome.trim();
    const identificadorBruto = (usuario ?? email ?? '').trim();

    if (!nomeLimpo || nomeLimpo.length < 2) {
      throw new Error('Informe seu nome completo (mínimo de 2 caracteres).');
    }
    if (!identificadorBruto) {
      throw new Error('Informe um usuário de acesso (mínimo de 3 letras ou números).');
    }

    const identificadorResolvido = resolverIdentificadorAcesso(identificadorBruto);

    if (
      identificadorResolvido.usaEmailProprio &&
      identificadorResolvido.authEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
    ) {
      throw new Error(
        'O e-mail de Administrador Geral utiliza autenticação verificada. Acesse a aba "Entrar" e clique em "Entrar com Conta Google".'
      );
    }

    if (!senha || senha.length < 6) {
      throw new Error('A senha de acesso deve ter pelo menos 6 caracteres.');
    }

    const roleDefinida: UserRole = 'OPERADOR';

    cadastroEmAndamentoRef.current = true;
    try {
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(auth, identificadorResolvido.authEmail, senha);
      } catch (err: unknown) {
        throw new Error(
          traduzirErroFirebaseAuth(err, {
            modo: 'CADASTRO',
            usuario: identificadorResolvido.usuario,
            usaEmailProprio: identificadorResolvido.usaEmailProprio,
          })
        );
      }

      const fbUser = cred.user;
      try {
        await updateProfile(fbUser, { displayName: nomeLimpo });
      } catch {
        // Atualização de displayName é secundária; não bloqueia o cadastro
      }

      // Garante que o token recém-emitido esteja ativo antes da escrita no Firestore
      await fbUser.getIdToken(true).catch(() => {});

      const agora = new Date().toISOString();
      const novoPerfil: UserProfile = {
        uid: fbUser.uid,
        nome: nomeLimpo,
        usuario: identificadorResolvido.usuario,
        email: identificadorResolvido.emailPerfil,
        role: roleDefinida,
        postoId: 'posto-matriz-01',
        ativo: true,
        criadoEm: agora,
        atualizadoEm: agora,
      };

      try {
        await setDoc(doc(db, 'usuarios', fbUser.uid), novoPerfil, { merge: true });
      } catch (firestoreErr) {
        // Evita usuário órfão no Firebase Auth sem documento de perfil correspondente
        try {
          await deleteUser(fbUser);
        } catch {
          await fbSignOut(auth).catch(() => {});
        }
        throw new Error(
          isFirestorePermissionDenied(firestoreErr)
            ? 'Não foi possível salvar seu perfil no servidor por restrição de permissão. Tente novamente ou contate o gestor.'
            : firestoreErr instanceof Error
            ? `Não foi possível salvar seu perfil no servidor (${firestoreErr.message}). Tente novamente.`
            : 'Não foi possível salvar seu perfil no servidor. Tente novamente.'
        );
      }

      setUserProfile(novoPerfil);
      setPostoId(novoPerfil.postoId);
      setAuthError(null);
    } finally {
      cadastroEmAndamentoRef.current = false;
    }
  };

  /**
   * Login com Usuário de Acesso (sem e-mail) ou E-mail + Senha.
   */
  const signInWithCredentials = async (identificador: string, senha: string) => {
    setAuthError(null);
    const raw = (identificador || '').trim();
    if (!raw || !senha) {
      throw new Error('Preencha o usuário (ou e-mail) e a senha para entrar.');
    }

    const identificadorResolvido = resolverIdentificadorAcesso(raw);

    try {
      await signInWithEmailAndPassword(auth, identificadorResolvido.authEmail, senha);
    } catch (err: unknown) {
      throw new Error(
        traduzirErroFirebaseAuth(err, {
          modo: 'LOGIN',
          usuario: identificadorResolvido.usuario,
          usaEmailProprio: identificadorResolvido.usaEmailProprio,
        })
      );
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
    } catch (e) {
      console.warn('Erro ao deslogar:', e);
    }
    setUserProfile(null);
    setCurrentUser(null);
    setAuthError(null);
  };

  const setPostoAtivo = (novoPostoId: string) => {
    setPostoId(novoPostoId);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        loading,
        authError,
        clearAuthError,
        usuariosCadastrados: contasNuvem,
        signInWithGoogle,
        signInWithCredentials,
        registerAccess,
        signOut,
        setPostoAtivo,
        postoId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return context;
};
