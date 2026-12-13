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
import { collection, doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, googleProvider, db } from '../config/firebase';
import { UserProfile, UserRole } from '../types';
import { isUsuarioGestorPosto } from '../utils/postoConfigValidation';
import { resolverIdentificadorAcesso } from '../utils/authIdentifier';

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
  usuariosCadastrados: ContaCadastradaLocal[];
  signInWithGoogle: () => Promise<void>;
  signInWithCredentials: (identificador: string, senha: string) => Promise<void>;
  registerAccess: (params: RegisterAccessParams) => Promise<void>;
  signOut: () => Promise<void>;
  setPostoAtivo: (postoId: string) => void;
  postoId: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [postoId, setPostoId] = useState<string>('posto-matriz-01');
  const [loading, setLoading] = useState<boolean>(true);
  const [contasNuvem, setContasNuvem] = useState<ContaCadastradaLocal[]>([]);

  // Evita corrida entre createUserWithEmailAndPassword e onAuthStateChanged antes do setDoc finalizar
  const cadastroEmAndamentoRef = useRef<boolean>(false);

  // Sincronização em tempo real da equipe do posto (somente com perfil ativo e autenticado)
  useEffect(() => {
    if (!currentUser || !userProfile || !userProfile.ativo) {
      setContasNuvem([]);
      return;
    }

    const unsubUsuarios = onSnapshot(
      collection(db, 'usuarios'),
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
      setAuthError(null);

      if (fbUser) {
        try {
          const userDocRef = doc(db, 'usuarios', fbUser.uid);
          const snap = await getDoc(userDocRef);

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

            // Administrador bootstrap pré-autorizado via Google Sign-In
            if (fbUser.email && fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
              const agora = new Date().toISOString();
              const adminPerfil: UserProfile = {
                uid: fbUser.uid,
                nome: fbUser.displayName || 'Administrador Geral',
                email: fbUser.email.toLowerCase(),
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
            setAuthError('Falha ao validar seu perfil de acesso na nuvem. Verifique a conexão com o servidor.');
          }
        }
      } else {
        setUserProfile(null);
        setAuthError(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.error('Erro no login Google:', err);
      setAuthError(err?.message || 'Falha na autenticação via Google.');
      throw err;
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

    if (!senha || senha.length < 6) {
      throw new Error('A senha de acesso deve ter pelo menos 6 caracteres.');
    }

    const roleDefinida: UserRole =
      identificadorResolvido.usaEmailProprio &&
      identificadorResolvido.authEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
        ? 'GERENTE'
        : 'OPERADOR';

    cadastroEmAndamentoRef.current = true;
    try {
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(auth, identificadorResolvido.authEmail, senha);
      } catch (err: any) {
        const code = err?.code;
        if (code === 'auth/email-already-in-use') {
          throw new Error(
            identificadorResolvido.usaEmailProprio
              ? 'Este e-mail já possui cadastro. Acesse a aba "Entrar" com suas credenciais.'
              : `O usuário "${identificadorResolvido.usuario}" já está em uso. Escolha outro usuário ou acesse a aba "Entrar".`
          );
        } else if (code === 'auth/weak-password') {
          throw new Error('Senha muito fraca. Utilize pelo menos 6 caracteres com números ou letras.');
        } else if (code === 'auth/invalid-email') {
          throw new Error('Usuário de acesso em formato inválido. Use letras, números, ponto ou traço.');
        } else if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
          throw new Error(
            'O provedor de acesso por usuário/senha ainda não foi habilitado no Firebase Authentication deste projeto. Ative "E-mail/senha" no Console do Firebase ou entre com Conta Google.'
          );
        } else {
          throw new Error(err?.message || 'Falha ao cadastrar acesso no Firebase Authentication.');
        }
      }

      const fbUser = cred.user;
      try {
        await updateProfile(fbUser, { displayName: nomeLimpo });
      } catch {
        // Atualização de displayName é secundária; não bloqueia o cadastro
      }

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
          firestoreErr instanceof Error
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
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        throw new Error('Usuário/e-mail ou senha incorretos.');
      } else if (code === 'auth/wrong-password') {
        throw new Error('Senha incorreta.');
      } else if (code === 'auth/invalid-email') {
        throw new Error('Usuário ou e-mail em formato inválido.');
      } else if (code === 'auth/too-many-requests') {
        throw new Error('Muitas tentativas sem sucesso. Aguarde alguns instantes e tente novamente.');
      } else if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        throw new Error(
          'O provedor de acesso por usuário/senha ainda não foi habilitado no Firebase Authentication deste projeto. Ative "E-mail/senha" no Console do Firebase ou entre com Conta Google.'
        );
      } else {
        throw new Error(err?.message || 'Falha na autenticação. Verifique suas credenciais.');
      }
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
