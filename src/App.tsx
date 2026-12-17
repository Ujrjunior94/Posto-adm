import React, { useState, useEffect, useMemo } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SyncProvider, useSync } from './contexts/SyncContext';
import {
  Funcionario,
  Escala,
  FechamentoCaixa,
  OcorrenciaCaixa,
  Tanque,
  Bico,
  Afericao,
  RegistroDensidade,
  Conformidade,
  AuditLog,
  LMCRegistro,
  RateioTurno,
  UserRole,
  EscalaImportada,
  PostoPerfil,
} from './types';
import {
  PostoPerfilRepository,
  PostoSubcollectionRepository,
  testConnection,
  registrarAuditoria,
  isFirestorePermissionDenied,
} from './repositories/firestoreRepository';
import { DashboardView } from './features/dashboard/DashboardView';
import { FuncionariosView } from './features/funcionarios/FuncionariosView';
import { PlannerView } from './features/planner/PlannerView';
import { FechamentoCaixaView } from './features/fechamento/FechamentoCaixaView';
import { filtrarFechamentosAtivos } from './utils/juntarFechamentos';
import { SobrasFaltasView } from './features/sobras-faltas/SobrasFaltasView';
import { LMCView } from './features/lmc/LMCView';
import { BalancoMensalView } from './features/balanco-mensal/BalancoMensalView';
import { TanquesView } from './features/tanques/TanquesView';
import { BicosAfericoesView } from './features/afericoes/BicosAfericoesView';
import { AnalisesConformidadeView } from './features/analises/AnalisesConformidadeView';
import { RelatoriosView } from './features/relatorios/RelatoriosView';
import { IAEscalaView } from './features/ia-escala/IAEscalaView';
import { ConfiguracaoPostoView } from './features/configuracao/ConfiguracaoPostoView';
import {
  LayoutDashboard,
  Users,
  Calendar,
  DollarSign,
  Fuel,
  Gauge,
  TestTubes,
  FileText,
  Sparkles,
  Settings,
  WifiOff,
  LogOut,
  RefreshCw,
  Menu,
  X,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  BookOpen,
  ClipboardList,
  Scale,
  Sun,
  Sunrise,
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  formatarIdentificadorExibicao,
  normalizarUsuarioAcesso,
} from './utils/authIdentifier';

const repoFunc = new PostoSubcollectionRepository<Funcionario>('funcionarios');
const repoEscalas = new PostoSubcollectionRepository<Escala>('escalas');
const repoFech = new PostoSubcollectionRepository<FechamentoCaixa>('fechamentos');
const repoOcorr = new PostoSubcollectionRepository<OcorrenciaCaixa>('ocorrenciasCaixa');
const repoTanques = new PostoSubcollectionRepository<Tanque>('tanques');
const repoBicos = new PostoSubcollectionRepository<Bico>('bicos');
const repoAfericoes = new PostoSubcollectionRepository<Afericao>('afericoes');
const repoDensidades = new PostoSubcollectionRepository<RegistroDensidade>('densidades');
const repoConformidades = new PostoSubcollectionRepository<Conformidade>('conformidades');
const repoAuditoria = new PostoSubcollectionRepository<AuditLog>('auditoria');
const repoLMC = new PostoSubcollectionRepository<LMCRegistro>('lmc');
const repoRateio = new PostoSubcollectionRepository<RateioTurno>('rateios');
const repoEscalasImportadas = new PostoSubcollectionRepository<EscalaImportada>('escalasImportadas');
const repoPostoPerfil = new PostoPerfilRepository();

interface MenuItemDef {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
  tagColor?: string;
  description: string;
}

interface MenuCategoryDef {
  title: string;
  items: MenuItemDef[];
}

const MENU_PRIMARY_CATEGORIES: MenuCategoryDef[] = [
  {
    title: 'Principal',
    items: [
      {
        id: 'dashboard',
        label: 'Início',
        shortLabel: 'Início',
        icon: LayoutDashboard,
        description: 'Resumo do dia e atalhos',
      },
    ],
  },
  {
    title: 'Operação',
    items: [
      {
        id: 'fechamento',
        label: 'Fechamento de Caixa',
        shortLabel: 'Caixa',
        icon: DollarSign,
        description: 'Conferência de turnos',
      },
      {
        id: 'afericoes',
        label: 'Pista & Aferições',
        shortLabel: 'Pista',
        icon: Gauge,
        description: 'Bombas e aferição 20L',
      },
      {
        id: 'tanques',
        label: 'Tanques & Régua',
        shortLabel: 'Tanques',
        icon: Fuel,
        description: 'Níveis e arqueação',
      },
    ],
  },
  {
    title: 'Equipe & Escala',
    items: [
      {
        id: 'planner',
        label: 'Planner & Escalas',
        shortLabel: 'Escala',
        icon: Calendar,
        description: 'Escala mensal e turnos',
      },
      {
        id: 'ia-escala',
        label: 'Escala por Foto',
        shortLabel: 'Foto Escala',
        icon: Sparkles,
        description: 'Importar folha por foto',
      },
      {
        id: 'funcionarios',
        label: 'Equipe',
        shortLabel: 'Equipe',
        icon: Users,
        description: 'Frentistas e cargos',
      },
    ],
  },
  {
    title: 'Gestão do Posto',
    items: [
      {
        id: 'configuracao',
        label: 'Configuração do Posto',
        shortLabel: 'Configuração',
        icon: Settings,
        description: 'Perfil, tanques, bicos e senhas',
      },
      {
        id: 'relatorios',
        label: 'Relatórios',
        shortLabel: 'Relatórios',
        icon: FileText,
        description: 'Exportação e auditoria',
      },
    ],
  },
];

const MENU_SECONDARY_ITEMS: MenuItemDef[] = [
  {
    id: 'sobras-faltas',
    label: 'Sobras & Rateio',
    shortLabel: 'Rateio',
    icon: Scale,
    description: 'Rateio de diferenças por turno',
  },
  {
    id: 'lmc',
    label: 'LMC — Movimentação',
    shortLabel: 'LMC',
    icon: BookOpen,
    description: 'Livro de movimentação ANP',
  },
  {
    id: 'balanco-mensal',
    label: 'Balanço Mensal',
    shortLabel: 'Balanço',
    icon: ClipboardList,
    description: 'Estoque entre balanços da empresa',
  },
  {
    id: 'analises',
    label: 'Qualidade & ANP',
    shortLabel: 'Qualidade',
    icon: TestTubes,
    description: 'Proveta D32 e densidades',
  },
];

const MENU_CATEGORIES: MenuCategoryDef[] = [
  ...MENU_PRIMARY_CATEGORIES,
  {
    title: 'Mais Módulos',
    items: MENU_SECONDARY_ITEMS,
  },
];

const ALL_MENU_ITEMS: MenuItemDef[] = MENU_CATEGORIES.flatMap((c) => c.items);

const MainApp: React.FC = () => {
  const {
    currentUser,
    userProfile,
    loading: authLoading,
    authError,
    clearAuthError,
    postoId,
    signInWithGoogle,
    signInWithCredentials,
    registerAccess,
    signOut,
    setPostoAtivo,
  } = useAuth();
  const { isOnline, pendingCount, syncNow } = useSync();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [abrirAfericaoAoEntrar, setAbrirAfericaoAoEntrar] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [maisModulosAberto, setMaisModulosAberto] = useState(false);
  const [modalLimpezaAberto, setModalLimpezaAberto] = useState(false);
  const [limpandoDados, setLimpandoDados] = useState(false);
  const [toastSucesso, setToastSucesso] = useState('');
  const [toastErro, setToastErro] = useState('');
  const [postoPerfil, setPostoPerfil] = useState<PostoPerfil | null>(null);
  const [postosDisponiveis, setPostosDisponiveis] = useState<PostoPerfil[]>([]);
  const [carregandoTanques, setCarregandoTanques] = useState(true);
  const [carregandoBicos, setCarregandoBicos] = useState(true);
  const [erroEstrutura, setErroEstrutura] = useState('');

  // Estados da tela simplificada de Login e Cadastro de Acesso (sem depender de e-mail)
  const [modoAcesso, setModoAcesso] = useState<'LOGIN' | 'CADASTRO'>('LOGIN');
  const [loginIdentificador, setLoginIdentificador] = useState('');
  const [loginSenha, setLoginSenha] = useState('');
  const [mostrarLoginSenha, setMostrarLoginSenha] = useState(false);
  const [cadastroNome, setCadastroNome] = useState('');
  const [cadastroUsuario, setCadastroUsuario] = useState('');
  const [cadastroSenha, setCadastroSenha] = useState('');
  const [mostrarCadastroSenha, setMostrarCadastroSenha] = useState(false);
  const [erroAuth, setErroAuth] = useState('');
  const [autenticando, setAutenticando] = useState(false);
  const [autenticandoGoogle, setAutenticandoGoogle] = useState(false);
  const [sessaoDemorando, setSessaoDemorando] = useState(false);

  // Se a validação da sessão passar de alguns segundos, oferece saída
  // (recarregar) em vez de deixar o spinner eterno na tela.
  useEffect(() => {
    if (!authLoading) {
      setSessaoDemorando(false);
      return;
    }
    const timer = setTimeout(() => setSessaoDemorando(true), 8000);
    return () => clearTimeout(timer);
  }, [authLoading]);

  // States dos dados operacionais reais em tempo real
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [fechamentos, setFechamentos] = useState<FechamentoCaixa[]>([]);
  // Originais arquivados por junção definitiva não contam nos totais das
  // outras telas (dashboard, sobras/faltas, LMC, relatórios) para não
  // contar em dobro com o fechamento juntado. A tela de fechamentos recebe
  // todos, para poder mostrar/restaurar os arquivados.
  const fechamentosAtivos = useMemo(
    () => filtrarFechamentosAtivos(fechamentos),
    [fechamentos]
  );
  const [ocorrencias, setOcorrencias] = useState<OcorrenciaCaixa[]>([]);
  const [tanques, setTanques] = useState<Tanque[]>([]);
  const [bicos, setBicos] = useState<Bico[]>([]);
  const [afericoes, setAfericoes] = useState<Afericao[]>([]);
  const [densidades, setDensidades] = useState<RegistroDensidade[]>([]);
  const [conformidades, setConformidades] = useState<Conformidade[]>([]);
  const [auditoria, setAuditoria] = useState<AuditLog[]>([]);
  const [escalasImportadas, setEscalasImportadas] = useState<EscalaImportada[]>([]);
  const [registrosLMC, setRegistrosLMC] = useState<LMCRegistro[]>([]);

  const carregandoEstrutura = carregandoTanques || carregandoBicos;
  const podeGerir = Boolean(userProfile);
  const abaSecundariaAtiva = MENU_SECONDARY_ITEMS.some((i) => i.id === activeTab);

  // Turno operacional ao vivo baseado no relógio (Turno 1 = Manhã, Turno 2 = Tarde)
  const horaAtual = new Date().getHours();
  const turnoAtual =
    horaAtual < 14
      ? { nome: 'Turno 1 — Manhã', icone: Sunrise }
      : { nome: 'Turno 2 — Tarde', icone: Sun };

  const TurnoIcone = turnoAtual.icone;

  const currentTabDef = ALL_MENU_ITEMS.find((item) => item.id === activeTab) || ALL_MENU_ITEMS[0];

  const postoNome = postoPerfil?.nome || 'Meu Posto';

  const carregarDadosNuvem = async () => {
    const resultados = await Promise.allSettled([
      repoFunc.getAll(postoId),
      repoTanques.getAll(postoId),
      repoBicos.getAll(postoId),
      repoEscalas.getAll(postoId),
      repoFech.getAll(postoId),
      repoOcorr.getAll(postoId),
      repoAfericoes.getAll(postoId),
      repoDensidades.getAll(postoId),
      repoConformidades.getAll(postoId),
      repoAuditoria.getAll(postoId),
      repoEscalasImportadas.getAll(postoId),
      repoPostoPerfil.getById(postoId, { silentOnPermissionDenied: true }),
    ]);

    const obterOuAtual = <T,>(idx: number, atual: T): T =>
      resultados[idx].status === 'fulfilled' ? (resultados[idx] as PromiseFulfilledResult<T>).value : atual;

    setFuncionarios(obterOuAtual(0, funcionarios));
    setTanques(obterOuAtual(1, tanques));
    setBicos(obterOuAtual(2, bicos));
    setEscalas(obterOuAtual(3, escalas));
    setFechamentos(obterOuAtual(4, fechamentos));
    setOcorrencias(obterOuAtual(5, ocorrencias));
    setAfericoes(obterOuAtual(6, afericoes));
    setDensidades(obterOuAtual(7, densidades));
    setConformidades(obterOuAtual(8, conformidades));
    setAuditoria(obterOuAtual(9, auditoria));
    setEscalasImportadas(obterOuAtual(10, escalasImportadas));
    setPostoPerfil(obterOuAtual(11, postoPerfil));

    if (userProfile) {
      repoPostoPerfil.listAll().then(setPostosDisponiveis).catch(() => {});
    }
  };

  const carregarDados = async () => {
    await carregarDadosNuvem();
  };

  // Função para remover todos os dados de demonstração e zerar as coleções na nuvem Firestore
  const handleRemoverDadosDemonstracao = async () => {
    setLimpandoDados(true);
    try {
      await Promise.all([
        repoFunc.clearAll(postoId),
        repoEscalas.clearAll(postoId),
        repoFech.clearAll(postoId),
        repoOcorr.clearAll(postoId),
        repoTanques.clearAll(postoId),
        repoBicos.clearAll(postoId),
        repoAfericoes.clearAll(postoId),
        repoDensidades.clearAll(postoId),
        repoConformidades.clearAll(postoId),
        repoAuditoria.clearAll(postoId),
        repoLMC.clearAll(postoId),
        repoRateio.clearAll(postoId),
      ]);

      if (typeof window !== 'undefined' && window.localStorage) {
        const chavesParaRemover: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('meuposto_demo_') || key === 'meu_posto_sync_queue')) {
            chavesParaRemover.push(key);
          }
        }
        chavesParaRemover.forEach((k) => localStorage.removeItem(k));
      }

      setFuncionarios([]);
      setEscalas([]);
      setFechamentos([]);
      setOcorrencias([]);
      setTanques([]);
      setBicos([]);
      setAfericoes([]);
      setDensidades([]);
      setConformidades([]);
      setAuditoria([]);

      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'SISTEMA',
          'BANCO_DE_DADOS_NUVEM',
          postoId,
          'DELETE',
          { acao: 'Limpeza completa de dados de demonstração na nuvem 24h' },
          null
        );
      }

      setModalLimpezaAberto(false);
      setToastSucesso('Dados de demonstração limpos na nuvem! Sistema pronto para operação real 24h.');
      setTimeout(() => setToastSucesso(''), 5000);
    } catch (err) {
      console.error('Erro ao remover dados de demonstração:', err);
      setToastErro('Erro ao limpar dados na nuvem: ' + (err instanceof Error ? err.message : String(err)));
      setTimeout(() => setToastErro(''), 6000);
    } finally {
      setLimpandoDados(false);
    }
  };

  useEffect(() => {
    if (!userProfile) return;

    testConnection();
    setCarregandoTanques(true);
    setCarregandoBicos(true);
    setErroEstrutura('');

    const lidarErroListener = (colecao: string) => (err: unknown) => {
      if (isFirestorePermissionDenied(err)) {
        console.warn(`[Nuvem] Acesso restrito ou regra pendente para "${colecao}".`);
      } else {
        console.warn(`[Nuvem] Erro temporário no listener de "${colecao}":`, err);
      }
      if (colecao === 'tanques' || colecao === 'bicos') {
        if (colecao === 'tanques') setCarregandoTanques(false);
        if (colecao === 'bicos') setCarregandoBicos(false);
        setErroEstrutura(
          'Não foi possível ler os tanques e bicos no servidor. Verifique sua permissão ou tente recarregar.'
        );
      }
    };

    // Conexão 24 horas em tempo real (onSnapshot) diretamente no Google Cloud Firestore
    const unFunc = repoFunc.subscribe(postoId, setFuncionarios, lidarErroListener('funcionarios'));
    const unEsc = repoEscalas.subscribe(postoId, setEscalas, lidarErroListener('escalas'));
    const unFech = repoFech.subscribe(postoId, setFechamentos, lidarErroListener('fechamentos'));
    const unOcorr = repoOcorr.subscribe(postoId, setOcorrencias, lidarErroListener('ocorrenciasCaixa'));
    const unTanq = repoTanques.subscribe(
      postoId,
      (itens) => {
        setTanques(itens);
        setCarregandoTanques(false);
        setErroEstrutura('');
      },
      lidarErroListener('tanques')
    );
    const unBic = repoBicos.subscribe(
      postoId,
      (itens) => {
        setBicos(itens);
        setCarregandoBicos(false);
        setErroEstrutura('');
      },
      lidarErroListener('bicos')
    );
    const unAfer = repoAfericoes.subscribe(postoId, setAfericoes, lidarErroListener('afericoes'));
    const unDens = repoDensidades.subscribe(postoId, setDensidades, lidarErroListener('densidades'));
    const unConf = repoConformidades.subscribe(postoId, setConformidades, lidarErroListener('conformidades'));
    const unAud = repoAuditoria.subscribe(postoId, setAuditoria, lidarErroListener('auditoria'));
    const unEscImp = repoEscalasImportadas.subscribe(postoId, setEscalasImportadas, lidarErroListener('escalasImportadas'));
    const unLMC = repoLMC.subscribe(postoId, setRegistrosLMC, lidarErroListener('lmc'));
    const unPerfil = repoPostoPerfil.subscribe(postoId, setPostoPerfil, lidarErroListener('postoPerfil'));

    repoPostoPerfil.listAll().then(setPostosDisponiveis).catch(() => {});

    return () => {
      unFunc();
      unEsc();
      unFech();
      unOcorr();
      unTanq();
      unBic();
      unAfer();
      unDens();
      unConf();
      unAud();
      unEscImp();
      unLMC();
      unPerfil();
    };
  }, [postoId, userProfile]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="flex items-center gap-3 text-sm font-semibold">
            <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
            <span>Carregando sessão...</span>
          </div>
          {sessaoDemorando && (
            <>
              <p className="text-xs text-slate-400">
                Está demorando mais que o normal. Verifique sua conexão com a internet e, se não
                entrar, recarregue a página para tentar de novo.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-xl transition cursor-pointer"
              >
                Recarregar e tentar de novo
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // Tela de Login e Cadastro de Acesso sem dependência obrigatória de e-mail
  if (!userProfile) {
    const usuarioNormalizadoPreview =
      cadastroUsuario.trim() && !cadastroUsuario.includes('@')
        ? normalizarUsuarioAcesso(cadastroUsuario)
        : '';

    const handleSubmeterLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setErroAuth('');
      setAutenticando(true);
      try {
        await signInWithCredentials(loginIdentificador, loginSenha);
      } catch (err: unknown) {
        setErroAuth(err instanceof Error ? err.message : 'Erro ao entrar.');
      } finally {
        setAutenticando(false);
      }
    };

    const handleSubmeterCadastro = async (e: React.FormEvent) => {
      e.preventDefault();
      setErroAuth('');
      setAutenticando(true);
      try {
        await registerAccess({
          nome: cadastroNome,
          usuario: cadastroUsuario,
          senha: cadastroSenha,
        });
      } catch (err: unknown) {
        setErroAuth(err instanceof Error ? err.message : 'Erro ao cadastrar acesso.');
      } finally {
        setAutenticando(false);
      }
    };

    const handleLoginGoogle = async () => {
      if (autenticando || autenticandoGoogle) return;
      setErroAuth('');
      clearAuthError();
      setAutenticandoGoogle(true);
      try {
        await signInWithGoogle();
      } catch (err: unknown) {
        setErroAuth(err instanceof Error ? err.message : 'Falha na autenticação via Google.');
      } finally {
        setAutenticandoGoogle(false);
      }
    };

    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 p-6 sm:p-7 rounded-2xl shadow-2xl space-y-5">
          {/* Cabeçalho Enxuto */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Fuel className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-white">MEU POSTO</h1>
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-blue-600 text-white uppercase">
                  2.0
                </span>
              </div>
              <p className="text-xs text-slate-400">Acesso ao Sistema Operacional</p>
            </div>
          </div>

          {/* Alternador Entrar / Cadastrar Acesso */}
          <div className="grid grid-cols-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setModoAcesso('LOGIN');
                setErroAuth('');
                clearAuthError();
              }}
              className={`min-h-[44px] py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                modoAcesso === 'LOGIN'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setModoAcesso('CADASTRO');
                setErroAuth('');
                clearAuthError();
              }}
              className={`min-h-[44px] py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                modoAcesso === 'CADASTRO'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Cadastrar Acesso
            </button>
          </div>

          {/* Alerta de Erro ou Bloqueio de Acesso */}
          {(erroAuth || authError) && (
            <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-800 text-red-200 text-xs flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{erroAuth || authError}</span>
              </div>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="self-start min-h-[36px] text-xs underline text-red-300 hover:text-white cursor-pointer"
                >
                  Encerrar sessão de{' '}
                  {formatarIdentificadorExibicao(currentUser.email, currentUser.displayName)}
                </button>
              )}
            </div>
          )}

          {modoAcesso === 'LOGIN' ? (
            <form onSubmit={handleSubmeterLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Usuário ou E-mail
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginIdentificador}
                  onChange={(e) => setLoginIdentificador(e.target.value)}
                  placeholder="Ex: carlos.silva ou seu@email.com"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Senha</label>
                <div className="flex items-center gap-2">
                  <input
                    type={mostrarLoginSenha ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginSenha}
                    onChange={(e) => setLoginSenha(e.target.value)}
                    placeholder="Digite sua senha"
                    className="flex-1 min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarLoginSenha((v) => !v)}
                    aria-label={mostrarLoginSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-white cursor-pointer"
                  >
                    {mostrarLoginSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={autenticando || autenticandoGoogle}
                className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
              >
                {autenticando ? 'Entrando...' : 'Entrar no Sistema'}
              </button>

              <button
                type="button"
                disabled={autenticando || autenticandoGoogle}
                onClick={handleLoginGoogle}
                className="w-full min-h-[44px] py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-semibold text-xs rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <span>{autenticandoGoogle ? 'Conectando com Google...' : 'Entrar com Conta Google'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmeterCadastro} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={cadastroNome}
                  onChange={(e) => setCadastroNome(e.target.value)}
                  placeholder="Ex: Carlos Eduardo"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Usuário de Acesso (sem e-mail)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={cadastroUsuario}
                  onChange={(e) => setCadastroUsuario(e.target.value)}
                  placeholder="Ex: carlos.silva ou frentista01"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
                {usuarioNormalizadoPreview && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Seu login será:{' '}
                    <span className="font-mono font-semibold text-slate-200">
                      {usuarioNormalizadoPreview}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Criar Senha
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={mostrarCadastroSenha ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={cadastroSenha}
                    onChange={(e) => setCadastroSenha(e.target.value)}
                    placeholder="Mín. 6 caracteres"
                    className="flex-1 min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarCadastroSenha((v) => !v)}
                    aria-label={mostrarCadastroSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-white cursor-pointer"
                  >
                    {mostrarCadastroSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-2.5 bg-slate-950/60 border border-slate-800/80 rounded-xl text-[11px] text-slate-400">
                <span>
                  Não precisa de e-mail: informe apenas um nome de usuário e senha para criar seu acesso completo.
                </span>
              </div>

              <button
                type="submit"
                disabled={autenticando}
                className="w-full min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
              >
                {autenticando ? 'Cadastrando...' : 'Criar Acesso e Entrar'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden bg-slate-100 flex flex-col md:flex-row text-slate-900 font-sans print:bg-white print:min-h-0 print:h-auto print:overflow-visible">
      {/* 1. Sidebar Desktop/Tablet Ilustrada e Organizada por Categorias (Colapsável) */}
      <aside
        className={`hidden md:flex md:h-full flex-col ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        } bg-slate-900 text-slate-300 border-r border-slate-800 print:hidden shrink-0 transition-all duration-200 select-none overflow-hidden`}
      >
        {/* Cabeçalho da Marca & Posto com botão para recolher */}
        <div className="px-3 py-3 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shrink-0">
              <Fuel className="w-4 h-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="font-bold text-white text-sm truncate">MEU POSTO</div>
                <div className="text-[11px] text-slate-400 truncate">{postoNome}</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition shrink-0 cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Perfil do Usuário */}
        <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-7 h-7 rounded-full bg-slate-800 text-slate-200 font-bold text-xs flex items-center justify-center shrink-0"
              title={`${userProfile.nome} (${userProfile.role})`}
            >
              {userProfile.nome.slice(0, 1).toUpperCase()}
            </div>
            {!sidebarCollapsed && (
              <div className="truncate min-w-0">
                <div className="font-semibold text-xs text-white truncate">{userProfile.nome}</div>
                <div className="text-[10px] text-slate-400 uppercase">{userProfile.role}</div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={signOut}
              title="Encerrar sessão"
              className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Lista de Navegação Enxuta por Grupos + "Mais módulos" Recolhível */}
        <nav aria-label="Menu lateral" className="flex-1 px-2 py-2 space-y-3 overflow-y-auto">
          {MENU_PRIMARY_CATEGORIES.map((category) => (
            <div key={category.title} className="space-y-0.5">
              {!sidebarCollapsed && (
                <div className="px-2.5 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {category.title}
                </div>
              )}
              {category.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-sidebar-tab={item.id}
                    onClick={() => setActiveTab(item.id)}
                    title={item.label}
                    className={`w-full flex items-center ${
                      sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'
                    } rounded-lg text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Secundários Recolhidos em "Mais módulos" */}
          <div className="pt-2 border-t border-slate-800 space-y-1">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setMaisModulosAberto((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <span>Mais módulos</span>
                {maisModulosAberto || abaSecundariaAtiva ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            {(sidebarCollapsed || maisModulosAberto || abaSecundariaAtiva) && (
              <div className="space-y-0.5">
                {MENU_SECONDARY_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-sidebar-tab={item.id}
                      onClick={() => setActiveTab(item.id)}
                      title={item.label}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5'
                      } rounded-lg text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setModalLimpezaAberto(true)}
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5'
                  } rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/10 hover:text-red-300 transition cursor-pointer`}
                  title="Remover Demonstração"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span>Remover Demonstração</span>}
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Rodapé Minimalista de Sincronização */}
        <div className="px-3 py-2.5 border-t border-slate-800 bg-slate-950/60 text-[11px] space-y-1.5 shrink-0">
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-1.5'}`}>
            {isOnline ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            )}
            {!sidebarCollapsed && (
              <span className={`text-[11px] font-medium ${isOnline ? 'text-slate-300' : 'text-rose-400'}`}>
                {isOnline ? 'Nuvem conectada' : 'Offline'}
              </span>
            )}
          </div>

          {!sidebarCollapsed && pendingCount > 0 && (
            <button
              type="button"
              onClick={syncNow}
              className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Sincronizar ({pendingCount})</span>
            </button>
          )}
        </div>
      </aside>

      {/* 2. Topbar Mobile Compacta (sem segunda barra de abas) */}
      <header className="md:hidden bg-slate-900 text-white h-14 px-3.5 flex items-center justify-between sticky top-0 z-40 print:hidden border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shrink-0">
            <Fuel className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex items-center gap-1.5 truncate">
            <span className="font-bold text-xs text-white truncate">{postoNome}</span>
            <span className="text-slate-500 text-xs" aria-hidden="true">·</span>
            <span className="text-xs font-semibold text-blue-400 truncate">
              {currentTabDef.shortLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Abrir Menu Mais"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-200 hover:bg-slate-800 transition cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Drawer "Mais" no Mobile (Acesso organizado e óbvio à Configuração e secundários) */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/80 transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />

          <div className="relative w-80 max-w-[85vw] bg-slate-900 text-slate-200 h-full flex flex-col border-r border-slate-800 z-10">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="min-w-0">
                <div className="font-bold text-sm text-white truncate">{postoNome}</div>
                <div className="text-xs text-slate-400 truncate">
                  {userProfile.nome} · {userProfile.role}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 p-3 space-y-4 overflow-y-auto">
              {/* Destaque claro para Configuração do Posto dentro de Mais */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('configuracao');
                  setMobileMenuOpen(false);
                }}
                className={`w-full min-h-[48px] flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${
                  activeTab === 'configuracao'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                <Settings className="w-5 h-5 shrink-0" />
                <span>Configuração do Posto</span>
              </button>

              {MENU_CATEGORIES.map((category) => {
                const itensFiltrados = category.items.filter((it) => it.id !== 'configuracao');
                if (itensFiltrados.length === 0) return null;
                return (
                  <div key={category.title} className="space-y-1">
                    <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {category.title}
                    </div>
                    {itensFiltrados.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                            active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              <div className="pt-2 border-t border-slate-800 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setModalLimpezaAberto(true);
                  }}
                  className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remover Demonstração</span>
                </button>

                <button
                  type="button"
                  onClick={signOut}
                  className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sair da Conta</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Área Principal (Sem Barra de Abas Duplicada) */}
      <div className="flex-1 flex flex-col min-w-0 md:overflow-hidden">
        <header className="hidden md:flex items-center justify-between px-6 py-3 bg-white border-b border-slate-200 print:hidden shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-500 truncate max-w-[200px]">{postoNome}</span>
            <span className="text-xs text-slate-300" aria-hidden="true">/</span>
            <span className="font-bold text-sm text-slate-900 truncate">
              {currentTabDef.label}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <TurnoIcone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              {turnoAtual.nome}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className={`font-medium ${isOnline ? 'text-slate-600' : 'text-rose-600 font-semibold'}`}>
              {isOnline ? 'Nuvem conectada' : 'Offline'}
            </span>
          </div>
        </header>

        {/* Toasts */}
        {toastSucesso && (
          <div className="fixed top-5 right-5 z-50 bg-emerald-700 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastSucesso}</span>
          </div>
        )}
        {toastErro && (
          <div className="fixed top-5 right-5 z-50 bg-red-700 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{toastErro}</span>
          </div>
        )}

        {/* Modal de Confirmação de Remoção de Dados de Demonstração */}
        {modalLimpezaAberto && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Remover Dados de Demonstração?</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Esta ação limpará permanentemente todos os registros de demonstração de funcionários, escalas, fechamentos, tanques e bicos do posto atual.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">O que será zerado:</p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-500">
                  <li>Funcionários e operadores cadastrados</li>
                  <li>Escalas de trabalho e planejamentos</li>
                  <li>Fechamentos de caixa e faltas registradas</li>
                  <li>Tanques de combustível e tabelas de régua</li>
                  <li>Bicos e histórico de aferições</li>
                  <li>Análises de densidade e checklists</li>
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={limpandoDados}
                  onClick={() => setModalLimpezaAberto(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={limpandoDados}
                  onClick={handleRemoverDadosDemonstracao}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-xl transition shadow-xs disabled:opacity-50"
                >
                  {limpandoDados ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Limpando dados...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      Confirmar e Limpar Tudo
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Conteúdo Principal Renderizado */}
        <main className="flex-1 p-3 sm:p-5 md:p-6 pb-24 md:pb-8 md:overflow-y-auto max-w-6xl mx-auto w-full print:p-0 print:m-0 print:max-w-none print:overflow-visible">
          {activeTab === 'dashboard' && (
            <DashboardView
              postoNome={postoNome}
              podeGerir={podeGerir}
              carregandoDados={carregandoEstrutura}
              funcionarios={funcionarios}
              escalas={escalas}
              fechamentos={fechamentosAtivos}
              ocorrencias={ocorrencias}
              tanques={tanques}
              bicos={bicos}
              afericoes={afericoes}
              densidades={densidades}
              conformidades={conformidades}
              escalasImportadas={escalasImportadas}
              registrosLMC={registrosLMC}
              onNavigate={(aba) => setActiveTab(aba)}
              onIniciarAfericao={() => {
                setAbrirAfericaoAoEntrar(true);
                setActiveTab('afericoes');
              }}
            />
          )}

          {activeTab === 'funcionarios' && (
            <FuncionariosView funcionarios={funcionarios} onReload={carregarDados} />
          )}

          {activeTab === 'fechamento' && (
            <FechamentoCaixaView
              fechamentos={fechamentos}
              ocorrencias={ocorrencias}
              funcionarios={funcionarios}
              escalas={escalas}
              bicos={bicos}
              tanques={tanques}
              onReload={carregarDados}
            />
          )}

          {activeTab === 'sobras-faltas' && (
            <SobrasFaltasView
              escalas={escalas}
              funcionarios={funcionarios}
              fechamentos={fechamentosAtivos}
              onReload={carregarDados}
            />
          )}

          {activeTab === 'planner' && (
            <PlannerView
              escalas={escalas}
              funcionarios={funcionarios}
              escalasImportadas={escalasImportadas}
              onReload={carregarDados}
              onNavigateToIAEscala={() => setActiveTab('ia-escala')}
            />
          )}

          {activeTab === 'lmc' && (
            <LMCView
              tanques={tanques}
              bicos={bicos}
              fechamentos={fechamentosAtivos}
              onReload={carregarDados}
            />
          )}

          {activeTab === 'balanco-mensal' && (
            <BalancoMensalView
              tanques={tanques}
              fechamentos={fechamentosAtivos}
              registrosLMC={registrosLMC}
              postoNome={postoNome}
              onReload={carregarDados}
            />
          )}

          {activeTab === 'tanques' && (
            <TanquesView tanques={tanques} bicos={bicos} onReload={carregarDados} />
          )}

          {activeTab === 'afericoes' && (
            <BicosAfericoesView
              bicos={bicos}
              afericoes={afericoes}
              tanques={tanques}
              funcionarios={funcionarios}
              onReload={carregarDados}
              onNavigateConfig={() => setActiveTab('configuracao')}
              abrirAfericaoAoEntrar={abrirAfericaoAoEntrar}
              onAfericaoAberta={() => setAbrirAfericaoAoEntrar(false)}
            />
          )}

          {activeTab === 'analises' && (
            <AnalisesConformidadeView
              densidades={densidades}
              conformidades={conformidades}
              funcionarios={funcionarios}
              onReload={carregarDados}
            />
          )}

          {activeTab === 'configuracao' && (
            <ConfiguracaoPostoView
              postoPerfil={postoPerfil}
              postosDisponiveis={postosDisponiveis}
              tanques={tanques}
              bicos={bicos}
              afericoes={afericoes}
              carregandoEstrutura={carregandoEstrutura}
              erroEstrutura={erroEstrutura}
              onReload={carregarDados}
              onNavigate={(aba) => setActiveTab(aba)}
              onSelectPosto={setPostoAtivo}
            />
          )}

          {activeTab === 'relatorios' && (
            <RelatoriosView
              funcionarios={funcionarios}
              escalas={escalas}
              fechamentos={fechamentosAtivos}
              ocorrencias={ocorrencias}
              tanques={tanques}
              bicos={bicos}
              afericoes={afericoes}
              densidades={densidades}
              conformidades={conformidades}
              auditoria={auditoria}
              onLimparDemonstracao={() => setModalLimpezaAberto(true)}
            />
          )}

          {activeTab === 'ia-escala' && (
            <IAEscalaView
              funcionarios={funcionarios}
              escalas={escalas}
              escalasImportadas={escalasImportadas}
              onReload={carregarDados}
              onNavigateToPlanner={() => setActiveTab('planner')}
            />
          )}
        </main>

        {/* Barra de Navegação Inferior Fixa no Mobile (5 Destinos Essenciais) */}
        <nav
          aria-label="Navegação inferior"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800 h-16 px-2 grid grid-cols-5 items-center print:hidden pb-safe"
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setMobileMenuOpen(false);
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
              activeTab === 'dashboard' ? 'text-blue-400 font-bold' : 'text-slate-400'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Início</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('afericoes');
              setMobileMenuOpen(false);
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
              ['afericoes', 'tanques', 'fechamento', 'lmc', 'balanco-mensal', 'analises', 'sobras-faltas'].includes(activeTab)
                ? 'text-blue-400 font-bold'
                : 'text-slate-400'
            }`}
          >
            <Gauge className="w-5 h-5" />
            <span>Pista</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('planner');
              setMobileMenuOpen(false);
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
              ['planner', 'ia-escala'].includes(activeTab) ? 'text-blue-400 font-bold' : 'text-slate-400'
            }`}
          >
            <Calendar className="w-5 h-5" />
            <span>Escala</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('funcionarios');
              setMobileMenuOpen(false);
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
              activeTab === 'funcionarios' ? 'text-blue-400 font-bold' : 'text-slate-400'
            }`}
          >
            <Users className="w-5 h-5" />
            <span>Equipe</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
              mobileMenuOpen || ['configuracao', 'relatorios'].includes(activeTab)
                ? 'text-blue-400 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>Mais</span>
          </button>
        </nav>
      </div>
    </div>
  );
};

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, AppErrorBoundaryState> {
  declare state: AppErrorBoundaryState;
  declare readonly props: Readonly<{ children: React.ReactNode }>;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado de renderização.',
    };
  }

  componentDidCatch(error: Error) {
    console.warn('[AppErrorBoundary] Erro capturado na interface:', error?.message || error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-red-800/60 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold">Algo interrompeu esta tela</h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              O sistema capturou uma falha inesperada sem perder os dados salvos. Tente recarregar a página para continuar.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs text-slate-400 bg-slate-950/70 border border-slate-800 rounded-lg p-3 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition cursor-pointer"
            >
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <SyncProvider>
          <MainApp />
        </SyncProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
