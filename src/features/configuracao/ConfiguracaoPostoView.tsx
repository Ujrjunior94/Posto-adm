import React, { useEffect, useMemo, useState } from 'react';
import {
  AcessoPostoCredencial,
  Afericao,
  Bico,
  PostoPerfil,
  Tanque,
} from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import {
  PostoPerfilRepository,
  PostoSubcollectionRepository,
  formatarErroFirestorePtBr,
  registrarAuditoria,
} from '../../repositories/firestoreRepository';
import {
  COMBUSTIVEIS_OPCOES_PADRAO,
  obterCoresCombustivel,
} from '../../utils/fuelColors';
import {
  agruparDiagramaPista,
  bicoTemCombustivelDivergenteDoTanque,
  isUsuarioGestorPosto,
  mascararSenha,
  validarAcessoPostoInput,
  validarBicoInput,
  validarPerfilPostoInput,
  validarTanqueInput,
  verificarExclusaoTanque,
} from '../../utils/postoConfigValidation';
import { DiagramaPostoPista } from './DiagramaPostoPista';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  Edit2,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';

const repoPostoPerfil = new PostoPerfilRepository();
const repoTanques = new PostoSubcollectionRepository<Tanque>('tanques');
const repoBicos = new PostoSubcollectionRepository<Bico>('bicos');
const repoAcessosPosto = new PostoSubcollectionRepository<AcessoPostoCredencial>('acessosPosto');

type PassoConfig = 'GERAL' | 'TANQUES' | 'BICOS' | 'DIAGRAMA' | 'ACESSOS';

interface ConfiguracaoPostoViewProps {
  postoPerfil: PostoPerfil | null;
  postosDisponiveis: PostoPerfil[];
  tanques: Tanque[];
  bicos: Bico[];
  afericoes: Afericao[];
  carregandoEstrutura?: boolean;
  erroEstrutura?: string;
  onReload: () => void;
  onNavigate: (aba: string) => void;
  onSelectPosto?: (postoId: string) => void;
}

const PASSOS_ORDEM: Array<{ id: PassoConfig; numero: number; label: string }> = [
  { id: 'GERAL', numero: 1, label: 'Perfil' },
  { id: 'TANQUES', numero: 2, label: 'Tanques' },
  { id: 'BICOS', numero: 3, label: 'Bicos' },
  { id: 'DIAGRAMA', numero: 4, label: 'Diagrama' },
  { id: 'ACESSOS', numero: 5, label: 'Senhas' },
];

export const ConfiguracaoPostoView: React.FC<ConfiguracaoPostoViewProps> = ({
  postoPerfil,
  postosDisponiveis,
  tanques,
  bicos,
  afericoes,
  carregandoEstrutura = false,
  erroEstrutura = '',
  onReload,
  onNavigate,
  onSelectPosto,
}) => {
  const { postoId, userProfile } = useAuth();
  const podeGerir = Boolean(userProfile) || isUsuarioGestorPosto(userProfile?.role);

  const [passoAtual, setPassoAtual] = useState<PassoConfig>('GERAL');
  const [acoesAbertasId, setAcoesAbertasId] = useState<string | null>(null);
  const [bannerSucesso, setBannerSucesso] = useState('');
  const [bannerErro, setBannerErro] = useState('');

  // 1. Perfil do Posto
  const [nomePosto, setNomePosto] = useState(postoPerfil?.nome || '');
  const [cnpjPosto, setCnpjPosto] = useState(postoPerfil?.cnpj || '');
  const [cidadePosto, setCidadePosto] = useState(postoPerfil?.cidade || '');
  const [ufPosto, setUfPosto] = useState(postoPerfil?.uf || '');
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);

  // Nova unidade opcional
  const [modalNovoPostoAberto, setModalNovoPostoAberto] = useState(false);
  const [novoPostoNome, setNovoPostoNome] = useState('');
  const [novoPostoCidade, setNovoPostoCidade] = useState('');
  const [novoPostoUf, setNovoPostoUf] = useState('');

  useEffect(() => {
    setNomePosto(postoPerfil?.nome || (postoId === 'posto-matriz-01' ? 'Meu Posto' : ''));
    setCnpjPosto(postoPerfil?.cnpj || '');
    setCidadePosto(postoPerfil?.cidade || '');
    setUfPosto(postoPerfil?.uf || '');
  }, [postoPerfil, postoId]);

  useEffect(() => {
    setAcoesAbertasId(null);
  }, [passoAtual]);

  // 2. Tanques Modal
  const [modalTanqueAberto, setModalTanqueAberto] = useState(false);
  const [tanqueEditando, setTanqueEditando] = useState<Tanque | null>(null);
  const [tqCodigo, setTqCodigo] = useState('');
  const [tqProduto, setTqProduto] = useState<string>(COMBUSTIVEIS_OPCOES_PADRAO[0]);
  const [tqCapNominal, setTqCapNominal] = useState<number>(15000);
  const [tqCapOperacional, setTqCapOperacional] = useState<number>(14250);
  const [tqNivelAtual, setTqNivelAtual] = useState<string>('');
  const [tqObservacoes, setTqObservacoes] = useState('');
  const [salvandoTanque, setSalvandoTanque] = useState(false);
  const [erroModalTanque, setErroModalTanque] = useState('');
  const [confirmarExcluirTanque, setConfirmarExcluirTanque] = useState<Tanque | null>(null);

  // 3. Bicos Modal
  const [modalBicoAberto, setModalBicoAberto] = useState(false);
  const [bicoEditando, setBicoEditando] = useState<Bico | null>(null);
  const [bcNumero, setBcNumero] = useState<number>(1);
  const [bcBomba, setBcBomba] = useState('Bomba 01');
  const [bcLado, setBcLado] = useState<'A' | 'B'>('A');
  const [bcTanqueId, setBcTanqueId] = useState('');
  const [bcProduto, setBcProduto] = useState<string>(COMBUSTIVEIS_OPCOES_PADRAO[0]);
  const [bcStatus, setBcStatus] = useState<'ATIVO' | 'MANUTENCAO' | 'INATIVO'>('ATIVO');
  const [bcPrecoLitro, setBcPrecoLitro] = useState<string>('');
  const [salvandoBico, setSalvandoBico] = useState(false);
  const [erroModalBico, setErroModalBico] = useState('');
  const [confirmarDivergenciaBico, setConfirmarDivergenciaBico] = useState(false);
  const [confirmarExcluirBico, setConfirmarExcluirBico] = useState<Bico | null>(null);

  // 4. Senhas e Acessos do Posto (somente gestor)
  const [acessos, setAcessos] = useState<AcessoPostoCredencial[]>([]);
  const [carregandoAcessos, setCarregandoAcessos] = useState(false);
  const [erroAcessos, setErroAcessos] = useState('');
  const [tentativaAcessos, setTentativaAcessos] = useState(0);
  const [senhasVisiveisIds, setSenhasVisiveisIds] = useState<Record<string, boolean>>({});
  const [modalAcessoAberto, setModalAcessoAberto] = useState(false);
  const [acessoEditando, setAcessoEditando] = useState<AcessoPostoCredencial | null>(null);
  const [acSistema, setAcSistema] = useState('');
  const [acLogin, setAcLogin] = useState('');
  const [acSenha, setAcSenha] = useState('');
  const [acObservacao, setAcObservacao] = useState('');
  const [mostrarSenhaForm, setMostrarSenhaForm] = useState(false);
  const [salvandoAcesso, setSalvandoAcesso] = useState(false);
  const [erroModalAcesso, setErroModalAcesso] = useState('');
  const [confirmarExcluirAcesso, setConfirmarExcluirAcesso] = useState<AcessoPostoCredencial | null>(
    null
  );

  const notificarSucesso = (msg: string) => {
    setBannerErro('');
    setBannerSucesso(msg);
    setTimeout(() => setBannerSucesso(''), 4500);
  };

  const notificarErro = (msg: string) => {
    setBannerSucesso('');
    setBannerErro(msg);
  };

  // Subscreve acessosPosto apenas para gestores autenticados (com timeout e tratamento explícito)
  useEffect(() => {
    setSenhasVisiveisIds({});
    if (!podeGerir || !postoId) {
      setAcessos([]);
      setErroAcessos('');
      setCarregandoAcessos(false);
      return;
    }

    let ativo = true;
    setCarregandoAcessos(true);
    setErroAcessos('');

    const timeoutId = window.setTimeout(() => {
      if (!ativo) return;
      setCarregandoAcessos(false);
      setErroAcessos(
        'Tempo limite atingido ao carregar as credenciais do posto. Verifique sua conexão ou permissões e tente novamente.'
      );
    }, 10000);

    let unsub = () => {};
    try {
      unsub = repoAcessosPosto.subscribe(
        postoId,
        (itens) => {
          if (!ativo) return;
          window.clearTimeout(timeoutId);
          const ordenados = [...itens].sort((a, b) =>
            (a.sistema || '').localeCompare(b.sistema || '', 'pt-BR')
          );
          setAcessos(ordenados);
          setErroAcessos('');
          setCarregandoAcessos(false);
        },
        (err) => {
          if (!ativo) return;
          window.clearTimeout(timeoutId);
          setAcessos([]);
          setCarregandoAcessos(false);
          setErroAcessos(formatarErroFirestorePtBr(err, 'acessosPosto-leitura'));
        }
      );
    } catch (err) {
      window.clearTimeout(timeoutId);
      setCarregandoAcessos(false);
      setErroAcessos(formatarErroFirestorePtBr(err, 'acessosPosto-leitura'));
    }

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      try {
        unsub();
      } catch {
        // ignore
      }
    };
  }, [postoId, podeGerir, tentativaAcessos]);

  const diagramaDerivado = useMemo(
    () => agruparDiagramaPista(bicos, tanques),
    [bicos, tanques]
  );

  const nomesBombasExistentes = useMemo(
    () => Array.from(new Set(bicos.map((b) => b.bomba).filter(Boolean))),
    [bicos]
  );

  // Salvar Perfil do Posto
  const handleSalvarPerfilPosto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeGerir) {
      notificarErro('Faça login para alterar os dados do posto.');
      return;
    }

    const check = validarPerfilPostoInput(nomePosto);
    if (!check.valido) {
      notificarErro(check.erro || 'Dados do posto inválidos.');
      return;
    }

    setSalvandoPerfil(true);
    try {
      const agora = new Date().toISOString();
      const perfilAtualizado: PostoPerfil = {
        id: postoId,
        nome: nomePosto.trim(),
        cnpj: cnpjPosto.trim() || undefined,
        cidade: cidadePosto.trim() || undefined,
        uf: ufPosto.trim().toUpperCase().slice(0, 2) || undefined,
        criadoEm: postoPerfil?.criadoEm || agora,
        atualizadoEm: agora,
      };

      await repoPostoPerfil.save(perfilAtualizado);
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'PostoPerfil',
          postoId,
          postoPerfil ? 'UPDATE' : 'CREATE',
          postoPerfil ? { nome: postoPerfil.nome } : null,
          { nome: perfilAtualizado.nome, cidade: perfilAtualizado.cidade || null }
        );
      }
      onReload();
      notificarSucesso(`Perfil de "${perfilAtualizado.nome}" salvo.`);
    } catch {
      notificarErro('Não foi possível salvar os dados do posto. Verifique sua permissão e conexão.');
    } finally {
      setSalvandoPerfil(false);
    }
  };

  // Criar nova unidade de posto
  const handleCriarNovaUnidade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeGerir) return;

    const check = validarPerfilPostoInput(novoPostoNome);
    if (!check.valido) {
      notificarErro(check.erro || 'Nome do posto inválido.');
      return;
    }

    setSalvandoPerfil(true);
    try {
      const slugBase = novoPostoNome
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 28);
      const novoId = `posto-${slugBase || 'unidade'}-${Date.now().toString().slice(-4)}`;
      const agora = new Date().toISOString();

      const perfilNovo: PostoPerfil = {
        id: novoId,
        nome: novoPostoNome.trim(),
        cidade: novoPostoCidade.trim() || undefined,
        uf: novoPostoUf.trim().toUpperCase().slice(0, 2) || undefined,
        criadoEm: agora,
        atualizadoEm: agora,
      };

      await repoPostoPerfil.save(perfilNovo);
      setModalNovoPostoAberto(false);
      setNovoPostoNome('');
      setNovoPostoCidade('');
      setNovoPostoUf('');
      onSelectPosto?.(novoId);
      onReload();
      notificarSucesso(`Unidade "${perfilNovo.nome}" criada.`);
    } catch {
      notificarErro('Falha ao criar nova unidade de posto.');
    } finally {
      setSalvandoPerfil(false);
    }
  };

  // Handlers de Tanques
  const abrirModalNovoTanque = () => {
    setBannerErro('');
    setErroModalTanque('');
    setTanqueEditando(null);
    const proximoNum = tanques.length + 1;
    setTqCodigo(`TQ-${String(proximoNum).padStart(2, '0')}`);
    setTqProduto(COMBUSTIVEIS_OPCOES_PADRAO[0]);
    setTqCapNominal(15000);
    setTqCapOperacional(14250);
    setTqNivelAtual('');
    setTqObservacoes('');
    setModalTanqueAberto(true);
  };

  const abrirModalEditarTanque = (tq: Tanque) => {
    setBannerErro('');
    setErroModalTanque('');
    setAcoesAbertasId(null);
    setTanqueEditando(tq);
    setTqCodigo(tq.codigo);
    setTqProduto(tq.produto);
    setTqCapNominal(tq.capacidadeNominal);
    setTqCapOperacional(tq.capacidadeOperacional);
    setTqNivelAtual(
      typeof tq.nivelAtualLitros === 'number' ? String(tq.nivelAtualLitros) : ''
    );
    setTqObservacoes(tq.observacoes || '');
    setModalTanqueAberto(true);
  };

  const handleSalvarTanque = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalTanque('');
    const nivelNum =
      tqNivelAtual.trim() === '' ? undefined : Number(tqNivelAtual.replace(',', '.'));

    const check = validarTanqueInput(
      {
        id: tanqueEditando?.id,
        codigo: tqCodigo,
        produto: tqProduto,
        capacidadeNominal: Number(tqCapNominal),
        capacidadeOperacional: Number(tqCapOperacional),
        nivelAtualLitros: nivelNum,
      },
      tanques
    );
    if (!check.valido) {
      setErroModalTanque(check.erro || 'Dados do tanque inválidos.');
      return;
    }

    setSalvandoTanque(true);
    try {
      const id = tanqueEditando?.id || `tq-${Date.now()}`;
      const agora = new Date().toISOString();
      const capNom = Number(tqCapNominal);
      const novoTanque: Tanque = {
        id,
        postoId,
        codigo: tqCodigo.trim(),
        produto: tqProduto.trim(),
        capacidadeNominal: capNom,
        capacidadeOperacional: Number(tqCapOperacional),
        nivelAtualLitros: nivelNum,
        unidade: tanqueEditando?.unidade || 'Litros',
        formato: tanqueEditando?.formato || 'CILINDRICO_HORIZONTAL',
        ativo: true,
        tabelaRegua:
          tanqueEditando?.tabelaRegua?.length
            ? tanqueEditando.tabelaRegua
            : [
                { altura: 0, volume: 0 },
                { altura: 50, volume: Math.round(capNom * 0.2) },
                { altura: 100, volume: Math.round(capNom * 0.5) },
                { altura: 150, volume: Math.round(capNom * 0.8) },
                { altura: 200, volume: capNom },
              ],
        observacoes: tqObservacoes.trim() || undefined,
        criadoEm: tanqueEditando?.criadoEm || agora,
        atualizadoEm: agora,
      };

      await repoTanques.save(postoId, novoTanque);
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'Tanque',
          id,
          tanqueEditando ? 'UPDATE' : 'CREATE',
          tanqueEditando ? { codigo: tanqueEditando.codigo, produto: tanqueEditando.produto } : null,
          { codigo: novoTanque.codigo, produto: novoTanque.produto }
        );
      }
      setModalTanqueAberto(false);
      setTanqueEditando(null);
      onReload();
      notificarSucesso(`Tanque ${novoTanque.codigo} salvo.`);
    } catch (err) {
      setErroModalTanque(formatarErroFirestorePtBr(err));
    } finally {
      setSalvandoTanque(false);
    }
  };

  const handleSolicitarExclusaoTanque = (tq: Tanque) => {
    setAcoesAbertasId(null);
    const check = verificarExclusaoTanque(tq, bicos);
    if (!check.valido) {
      notificarErro(check.erro || 'Este tanque possui bicos vinculados.');
      return;
    }
    setBannerErro('');
    setConfirmarExcluirTanque(tq);
  };

  const handleConfirmarExclusaoTanque = async () => {
    if (!confirmarExcluirTanque) return;
    const check = verificarExclusaoTanque(confirmarExcluirTanque, bicos);
    if (!check.valido) {
      setConfirmarExcluirTanque(null);
      notificarErro(check.erro || 'Tanque vinculado a bicos.');
      return;
    }

    try {
      await repoTanques.delete(postoId, confirmarExcluirTanque.id);
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'Tanque',
          confirmarExcluirTanque.id,
          'DELETE',
          { codigo: confirmarExcluirTanque.codigo, produto: confirmarExcluirTanque.produto },
          null
        );
      }
      notificarSucesso(`Tanque ${confirmarExcluirTanque.codigo} excluído.`);
      setConfirmarExcluirTanque(null);
      onReload();
    } catch {
      notificarErro('Erro ao excluir tanque.');
    }
  };

  // Handlers de Bicos
  const abrirModalNovoBico = () => {
    setBannerErro('');
    setErroModalBico('');
    setConfirmarDivergenciaBico(false);
    if (tanques.length === 0) {
      notificarErro('Cadastre pelo menos um tanque antes de cadastrar os bicos.');
      setPassoAtual('TANQUES');
      return;
    }

    const primeiroTanque = tanques[0];
    const proximoNumero =
      bicos.length > 0 ? Math.max(...bicos.map((b) => b.numero)) + 1 : 1;
    setBicoEditando(null);
    setBcNumero(proximoNumero);
    setBcBomba(nomesBombasExistentes[0] || 'Bomba 01');
    setBcLado('A');
    setBcTanqueId(primeiroTanque.id);
    setBcProduto(primeiroTanque.produto);
    setBcStatus('ATIVO');
    setBcPrecoLitro('');
    setModalBicoAberto(true);
  };

  const abrirModalEditarBico = (b: Bico) => {
    setBannerErro('');
    setErroModalBico('');
    setAcoesAbertasId(null);
    setConfirmarDivergenciaBico(false);
    setBicoEditando(b);
    setBcNumero(b.numero);
    setBcBomba(b.bomba || 'Bomba 01');
    setBcLado(b.lado || 'A');
    const tanqueExiste = tanques.find((t) => t.id === b.tanqueId);
    setBcTanqueId(tanqueExiste?.id || tanques[0]?.id || '');
    setBcProduto(b.produto);
    setBcStatus(b.status || 'ATIVO');
    setBcPrecoLitro(
      typeof b.precoLitro === 'number' ? String(b.precoLitro) : ''
    );
    setModalBicoAberto(true);
  };

  const executarSalvamentoBico = async () => {
    setErroModalBico('');
    const check = validarBicoInput(
      {
        id: bicoEditando?.id,
        numero: Number(bcNumero),
        bomba: bcBomba,
        lado: bcLado,
        tanqueId: bcTanqueId,
        produto: bcProduto,
      },
      bicos,
      tanques
    );
    if (!check.valido) {
      setErroModalBico(check.erro || 'Dados do bico inválidos.');
      return;
    }

    const tanqueEscolhido = tanques.find((t) => t.id === bcTanqueId);
    if (!tanqueEscolhido) {
      setErroModalBico('Tanque vinculado não encontrado.');
      return;
    }

    const precoNum =
      bcPrecoLitro.trim() === ''
        ? bicoEditando?.precoLitro
        : Number(bcPrecoLitro.replace(',', '.'));
    if (precoNum !== undefined && (!Number.isFinite(precoNum) || precoNum < 0)) {
      setErroModalBico('Informe um preço por litro válido.');
      return;
    }

    setSalvandoBico(true);
    try {
      const id = bicoEditando?.id || `bico-${Number(bcNumero)}-${Date.now()}`;
      const agora = new Date().toISOString();
      const novoBico: Bico = {
        ...(bicoEditando || {}),
        id,
        postoId,
        numero: Number(bcNumero),
        bomba: bcBomba.trim(),
        lado: bcLado,
        tanqueId: tanqueEscolhido.id,
        tanqueCodigo: tanqueEscolhido.codigo,
        produto: bcProduto.trim(),
        status: bcStatus,
        precoLitro: precoNum,
        precoBase: bicoEditando?.precoBase ?? precoNum,
        criadoEm: bicoEditando?.criadoEm || agora,
        atualizadoEm: agora,
      };

      await repoBicos.save(postoId, novoBico);
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'Bico',
          id,
          bicoEditando ? 'UPDATE' : 'CREATE',
          bicoEditando ? { numero: bicoEditando.numero, bomba: bicoEditando.bomba } : null,
          { numero: novoBico.numero, bomba: novoBico.bomba, tanque: tanqueEscolhido.codigo }
        );
      }
      setConfirmarDivergenciaBico(false);
      setModalBicoAberto(false);
      setBicoEditando(null);
      onReload();
      notificarSucesso(`Bico ${String(novoBico.numero).padStart(2, '0')} salvo.`);
    } catch (err) {
      setErroModalBico(formatarErroFirestorePtBr(err));
    } finally {
      setSalvandoBico(false);
    }
  };

  const handleSalvarBico = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalBico('');
    const check = validarBicoInput(
      {
        id: bicoEditando?.id,
        numero: Number(bcNumero),
        bomba: bcBomba,
        lado: bcLado,
        tanqueId: bcTanqueId,
        produto: bcProduto,
      },
      bicos,
      tanques
    );
    if (!check.valido) {
      setErroModalBico(check.erro || 'Dados do bico inválidos.');
      return;
    }

    const tanqueEscolhido = tanques.find((t) => t.id === bcTanqueId);
    if (
      tanqueEscolhido &&
      bicoTemCombustivelDivergenteDoTanque(bcProduto, tanqueEscolhido) &&
      !confirmarDivergenciaBico
    ) {
      setConfirmarDivergenciaBico(true);
      return;
    }

    await executarSalvamentoBico();
  };

  const handleConfirmarExclusaoBico = async () => {
    if (!confirmarExcluirBico) return;
    try {
      await repoBicos.delete(postoId, confirmarExcluirBico.id);
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'Bico',
          confirmarExcluirBico.id,
          'DELETE',
          { numero: confirmarExcluirBico.numero, bomba: confirmarExcluirBico.bomba },
          null
        );
      }
      notificarSucesso(`Bico ${String(confirmarExcluirBico.numero).padStart(2, '0')} excluído.`);
      setConfirmarExcluirBico(null);
      onReload();
    } catch {
      notificarErro('Erro ao excluir bico.');
    }
  };

  // Handlers de Acessos/Senhas do Posto
  const abrirModalNovoAcesso = () => {
    setBannerErro('');
    setErroModalAcesso('');
    setAcessoEditando(null);
    setAcSistema('');
    setAcLogin('');
    setAcSenha('');
    setAcObservacao('');
    setMostrarSenhaForm(false);
    setModalAcessoAberto(true);
  };

  const abrirModalEditarAcesso = (item: AcessoPostoCredencial) => {
    setBannerErro('');
    setErroModalAcesso('');
    setAcoesAbertasId(null);
    setAcessoEditando(item);
    setAcSistema(item.sistema);
    setAcLogin(item.login || '');
    setAcSenha(item.senha);
    setAcObservacao(item.observacao || '');
    setMostrarSenhaForm(false);
    setModalAcessoAberto(true);
  };

  const handleSalvarAcesso = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalAcesso('');
    const check = validarAcessoPostoInput(acSistema, acSenha, userProfile?.role);
    if (!check.valido) {
      setErroModalAcesso(check.erro || 'Preencha os campos obrigatórios.');
      return;
    }

    setSalvandoAcesso(true);
    try {
      const id = acessoEditando?.id || `acesso-${Date.now()}`;
      const agora = new Date().toISOString();
      const registro: AcessoPostoCredencial = {
        id,
        postoId,
        sistema: acSistema.trim(),
        login: acLogin.trim() || undefined,
        senha: acSenha,
        observacao: acObservacao.trim() || undefined,
        criadoEm: acessoEditando?.criadoEm || agora,
        atualizadoEm: agora,
      };

      await repoAcessosPosto.save(postoId, registro);

      // Segurança: auditoria grava APENAS metadados, nunca a senha em texto puro
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'AcessoPosto',
          id,
          acessoEditando ? 'UPDATE' : 'CREATE',
          acessoEditando ? { sistema: acessoEditando.sistema } : null,
          { sistema: registro.sistema, possuiLogin: Boolean(registro.login) }
        );
      }

      setModalAcessoAberto(false);
      setAcessoEditando(null);
      setAcSistema('');
      setAcLogin('');
      setAcSenha('');
      setAcObservacao('');
      setMostrarSenhaForm(false);
      setErroModalAcesso('');
      notificarSucesso(`Acesso "${registro.sistema}" salvo.`);
    } catch (err) {
      setErroModalAcesso(formatarErroFirestorePtBr(err, 'acessosPosto-escrita'));
    } finally {
      setSalvandoAcesso(false);
    }
  };

  const handleConfirmarExclusaoAcesso = async () => {
    if (!confirmarExcluirAcesso || !podeGerir) return;
    try {
      await repoAcessosPosto.delete(postoId, confirmarExcluirAcesso.id);
      if (userProfile) {
        await registrarAuditoria(
          postoId,
          userProfile.uid,
          userProfile.nome,
          'CONFIGURACAO',
          'AcessoPosto',
          confirmarExcluirAcesso.id,
          'DELETE',
          { sistema: confirmarExcluirAcesso.sistema },
          null
        );
      }
      setConfirmarExcluirAcesso(null);
      notificarSucesso('Credencial removida.');
    } catch (err) {
      setConfirmarExcluirAcesso(null);
      notificarErro(formatarErroFirestorePtBr(err, 'acessosPosto-escrita'));
    }
  };

  const toggleVisibilidadeSenha = (id: string) => {
    setSenhasVisiveisIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const nomeExibicaoPosto = postoPerfil?.nome || nomePosto || 'Meu Posto';
  const indicePasso = PASSOS_ORDEM.findIndex((p) => p.id === passoAtual);
  const passoAnterior = indicePasso > 0 ? PASSOS_ORDEM[indicePasso - 1] : null;
  const proximoPasso =
    indicePasso < PASSOS_ORDEM.length - 1 ? PASSOS_ORDEM[indicePasso + 1] : null;

  const badgeTanques =
    carregandoEstrutura && tanques.length === 0 ? '...' : String(tanques.length);
  const badgeBicos =
    carregandoEstrutura && bicos.length === 0 ? '...' : String(bicos.length);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Cabeçalho direto */}
      <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Configuração do Posto
          </h1>
          <span className="text-xs font-semibold text-slate-600">{nomeExibicaoPosto}</span>
        </div>
        <p className="text-sm text-slate-500">
          Passo {indicePasso + 1} de {PASSOS_ORDEM.length}:{' '}
          {PASSOS_ORDEM[indicePasso].label}
        </p>
      </header>

      {/* Alertas */}
      {bannerSucesso && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerSucesso}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSucesso('')}
            aria-label="Fechar aviso"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {bannerErro && (
        <div className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{bannerErro}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerErro('')}
            aria-label="Fechar erro"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {erroEstrutura && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 px-4 py-3 rounded-xl text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{erroEstrutura}</span>
          </div>
          <button
            type="button"
            onClick={onReload}
            className="min-h-[44px] px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Recarregar
          </button>
        </div>
      )}

      {/* Barra de passos 1 -> 5 */}
      <nav
        aria-label="Passos da configuração"
        className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto"
      >
        {PASSOS_ORDEM.map((passo) => {
          const ativo = passoAtual === passo.id;
          const contagem =
            passo.id === 'TANQUES'
              ? badgeTanques
              : passo.id === 'BICOS'
                ? badgeBicos
                : undefined;

          return (
            <button
              key={passo.id}
              type="button"
              onClick={() => setPassoAtual(passo.id)}
              className={`min-h-[44px] flex-1 min-w-[92px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                ativo
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="font-mono">{passo.numero}.</span>
              <span>{passo.label}</span>
              {contagem !== undefined && (
                <span
                  className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                    ativo ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {contagem}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* PASSO 1: PERFIL DO POSTO */}
      {passoAtual === 'GERAL' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              Perfil do Posto
            </h2>
            {!podeGerir && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                <Lock className="w-3.5 h-3.5" />
                Somente leitura
              </span>
            )}
          </div>

          <form onSubmit={handleSalvarPerfilPosto} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Nome do Posto *
              </label>
              <input
                type="text"
                required
                disabled={!podeGerir || salvandoPerfil}
                value={nomePosto}
                onChange={(e) => setNomePosto(e.target.value)}
                placeholder="Digite o nome fantasia do posto"
                className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  CNPJ (opcional)
                </label>
                <input
                  type="text"
                  disabled={!podeGerir || salvandoPerfil}
                  value={cnpjPosto}
                  onChange={(e) => setCnpjPosto(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Cidade (opcional)
                </label>
                <input
                  type="text"
                  disabled={!podeGerir || salvandoPerfil}
                  value={cidadePosto}
                  onChange={(e) => setCidadePosto(e.target.value)}
                  placeholder="Cidade"
                  className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  UF (opcional)
                </label>
                <input
                  type="text"
                  maxLength={2}
                  disabled={!podeGerir || salvandoPerfil}
                  value={ufPosto}
                  onChange={(e) => setUfPosto(e.target.value.toUpperCase())}
                  placeholder="UF"
                  className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono uppercase text-slate-900 disabled:bg-slate-50"
                />
              </div>
            </div>

            {podeGerir && (
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={salvandoPerfil}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {salvandoPerfil ? 'Salvando...' : 'Salvar Perfil do Posto'}
                </button>
              </div>
            )}
          </form>

          {/* Resumo simples da estrutura */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-center">
            <button
              type="button"
              onClick={() => setPassoAtual('TANQUES')}
              className="min-h-[68px] p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50 cursor-pointer"
            >
              <div className="text-lg sm:text-xl font-mono font-bold text-slate-900 tabular-nums">
                {badgeTanques}
              </div>
              <div className="text-xs font-semibold text-slate-600">Tanques</div>
            </button>
            <button
              type="button"
              onClick={() => setPassoAtual('BICOS')}
              className="min-h-[68px] p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50 cursor-pointer"
            >
              <div className="text-lg sm:text-xl font-mono font-bold text-slate-900 tabular-nums">
                {badgeBicos}
              </div>
              <div className="text-xs font-semibold text-slate-600">Bicos</div>
            </button>
            <button
              type="button"
              onClick={() => setPassoAtual('DIAGRAMA')}
              className="min-h-[68px] p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50 cursor-pointer"
            >
              <div className="text-lg sm:text-xl font-mono font-bold text-slate-900 tabular-nums">
                {carregandoEstrutura && bicos.length === 0
                  ? '...'
                  : diagramaDerivado.bombas.length}
              </div>
              <div className="text-xs font-semibold text-slate-600">Bombas</div>
            </button>
          </div>

          {/* Troca ou criação de unidade agrupada discretamente no Perfil */}
          {podeGerir && (postosDisponiveis.length > 1 || onSelectPosto) && (
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              {postosDisponiveis.length > 1 && onSelectPosto ? (
                <select
                  value={postoId}
                  onChange={(e) => onSelectPosto(e.target.value)}
                  aria-label="Selecionar unidade do posto"
                  className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold bg-white text-slate-800"
                >
                  {postosDisponiveis.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs text-slate-500">Unidade ativa: {nomeExibicaoPosto}</span>
              )}

              <button
                type="button"
                onClick={() => setModalNovoPostoAberto(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nova Unidade
              </button>
            </div>
          )}
        </section>
      )}

      {/* PASSO 2: TANQUES */}
      {passoAtual === 'TANQUES' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tanques ({badgeTanques})
              </h2>
              <p className="text-xs text-slate-500">
                Tanques cadastrados para ligação dos bicos.
              </p>
            </div>
            <button
              type="button"
              onClick={abrirModalNovoTanque}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Adicionar Tanque
            </button>
          </div>

          {carregandoEstrutura && tanques.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Carregando tanques do posto...
            </div>
          ) : tanques.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
              <Database className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">Nenhum tanque cadastrado.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {diagramaDerivado.tanquesResumo.map(({ tanque, bicosLigados }) => {
                const cores = obterCoresCombustivel(tanque.produto);
                const acoesAbertas = acoesAbertasId === `tq-${tanque.id}`;

                return (
                  <li key={tanque.id} className="bg-white px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${cores.bgHeader}`}
                        />
                        <div className="min-w-0 truncate text-sm text-slate-900">
                          <span className="font-mono font-bold">{tanque.codigo}</span>
                          <span className="text-slate-400"> · </span>
                          <span className="font-semibold">{tanque.produto}</span>
                          <span className="text-slate-400"> · </span>
                          <span className="font-mono text-slate-600">
                            {tanque.capacidadeNominal.toLocaleString('pt-BR')} L
                          </span>
                          {bicosLigados.length > 0 && (
                            <span className="hidden sm:inline text-xs text-slate-500">
                              {' '}
                              · {bicosLigados.length} bico(s)
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setAcoesAbertasId(acoesAbertas ? null : `tq-${tanque.id}`)
                        }
                        aria-label={`Ações do tanque ${tanque.codigo}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <MoreHorizontal className="w-5 h-5" />
                      </button>
                    </div>

                    {acoesAbertas && (
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => abrirModalEditarTanque(tanque)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-blue-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSolicitarExclusaoTanque(tanque)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-red-50 text-red-700 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* PASSO 3: BICOS */}
      {passoAtual === 'BICOS' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Bicos ({badgeBicos})
              </h2>
              <p className="text-xs text-slate-500">
                Cada bico conectado a sua bomba e tanque.
              </p>
            </div>
            <button
              type="button"
              onClick={abrirModalNovoBico}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Adicionar Bico
            </button>
          </div>

          {!carregandoEstrutura && tanques.length === 0 && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <span>Cadastre ao menos um tanque antes dos bicos.</span>
              <button
                type="button"
                onClick={() => setPassoAtual('TANQUES')}
                className="min-h-[44px] px-4 py-2 bg-amber-600 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Ir para Tanques
              </button>
            </div>
          )}

          {diagramaDerivado.bicosComDivergenciaCombustivel.length > 0 && (
            <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Há{' '}
                <strong>
                  {diagramaDerivado.bicosComDivergenciaCombustivel.length}
                </strong>{' '}
                bico(s) com combustível diferente do tanque vinculado.
              </span>
            </div>
          )}

          {carregandoEstrutura && bicos.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Carregando bicos do posto...
            </div>
          ) : bicos.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
              <Gauge className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">Nenhum bico cadastrado.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {diagramaDerivado.bombas.map((grupo) => (
                <div
                  key={grupo.nomeBomba}
                  className="border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">
                      {grupo.nomeBomba}
                    </span>
                    <span className="text-xs font-mono text-slate-500">
                      {grupo.totalBicos} bico(s)
                    </span>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {[...grupo.ladoA, ...grupo.ladoB]
                      .sort((a, b) => a.numero - b.numero)
                      .map((b) => {
                        const cores = obterCoresCombustivel(b.produto);
                        const tq = tanques.find((t) => t.id === b.tanqueId);
                        const combustivelDivergente =
                          bicoTemCombustivelDivergenteDoTanque(b.produto, tq);
                        const acoesAbertas = acoesAbertasId === `bico-${b.id}`;

                        return (
                          <li key={b.id} className="bg-white px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${cores.bgHeader}`}
                                />
                                <div className="min-w-0">
                                  <div className="text-sm text-slate-900 truncate">
                                    <span className="font-mono font-bold">
                                      Bico {String(b.numero).padStart(2, '0')}
                                    </span>
                                    <span className="text-slate-400"> · </span>
                                    <span className="text-xs font-semibold text-slate-600">
                                      Lado {b.lado}
                                    </span>
                                    <span className="text-slate-400"> · </span>
                                    <span className="font-semibold">{b.produto}</span>
                                    <span className="text-slate-400"> → </span>
                                    <span className="font-mono font-semibold text-slate-700">
                                      {tq ? tq.codigo : 'Sem tanque'}
                                    </span>
                                  </div>
                                  {combustivelDivergente && (
                                    <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                      <span>Combustível diferente do tanque</span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setAcoesAbertasId(acoesAbertas ? null : `bico-${b.id}`)
                                }
                                aria-label={`Ações do Bico ${String(b.numero).padStart(2, '0')}`}
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
                              >
                                <MoreHorizontal className="w-5 h-5" />
                              </button>
                            </div>

                            {acoesAbertas && (
                              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => abrirModalEditarBico(b)}
                                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-blue-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAcoesAbertasId(null);
                                    setConfirmarExcluirBico(b);
                                  }}
                                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-red-50 text-red-700 rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Excluir
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* PASSO 4: DIAGRAMA DA BOMBA */}
      {passoAtual === 'DIAGRAMA' && (
        <section className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-slate-600">
              Toque em qualquer bico para ajustar bomba ou tanque.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('afericoes')}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl cursor-pointer"
            >
              <span>Abrir Aferições 20L</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <DiagramaPostoPista
            postoNome={nomeExibicaoPosto}
            tanques={tanques}
            bicos={bicos}
            afericoes={afericoes}
            carregando={carregandoEstrutura}
            onNovoTanque={abrirModalNovoTanque}
            onNovoBico={abrirModalNovoBico}
            onSelectBico={abrirModalEditarBico}
          />
        </section>
      )}

      {/* PASSO 5: SENHAS E ACESSOS */}
      {passoAtual === 'ACESSOS' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Senhas & Acessos</h2>
              <p className="text-xs text-slate-500">
                Credenciais de acesso do posto. Ocultas por padrão.
              </p>
            </div>

            {podeGerir && (
              <button
                type="button"
                onClick={abrirModalNovoAcesso}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Adicionar Acesso
              </button>
            )}
          </div>

          {!podeGerir ? (
            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 text-center space-y-2">
              <Lock className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                Faça login para gerenciar senhas e acessos
              </p>
              <p className="text-xs text-slate-500">
                Entre com sua conta para visualizar e editar credenciais do posto.
              </p>
            </div>
          ) : erroAcessos ? (
            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-sm text-amber-950 space-y-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Não foi possível carregar os acessos cadastrados</p>
                  <p className="text-xs text-slate-700">{erroAcessos}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTentativaAcessos((n) => n + 1)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Tentar novamente
                </button>
                <button
                  type="button"
                  onClick={abrirModalNovoAcesso}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Abrir formulário de novo acesso
                </button>
              </div>
            </div>
          ) : carregandoAcessos ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Carregando acessos cadastrados...
            </div>
          ) : acessos.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 rounded-xl">
              <KeyRound className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">
                Nenhuma senha cadastrada para este posto.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {acessos.map((item) => {
                const visivel = Boolean(senhasVisiveisIds[item.id]);
                const acoesAbertas = acoesAbertasId === `ac-${item.id}`;

                return (
                  <li key={item.id} className="bg-white px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 truncate text-sm text-slate-900">
                        <span className="font-bold">{item.sistema}</span>
                        {item.login && (
                          <>
                            <span className="text-slate-400"> · </span>
                            <span className="font-mono text-xs text-slate-600">
                              {item.login}
                            </span>
                          </>
                        )}
                        <span className="text-slate-400"> · </span>
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {visivel ? item.senha : mascararSenha(item.senha)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setAcoesAbertasId(acoesAbertas ? null : `ac-${item.id}`)
                        }
                        aria-label={`Ações para ${item.sistema}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <MoreHorizontal className="w-5 h-5" />
                      </button>
                    </div>

                    {acoesAbertas && (
                      <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        {item.observacao ? (
                          <span className="text-xs text-slate-500">{item.observacao}</span>
                        ) : (
                          <span />
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleVisibilidadeSenha(item.id)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            {visivel ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                Ocultar
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                Mostrar
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirModalEditarAcesso(item)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-blue-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Alterar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAcoesAbertasId(null);
                              setConfirmarExcluirAcesso(item);
                            }}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-red-50 text-red-700 rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Rodapé passo-a-passo: Anterior / Próximo */}
      <footer className="flex items-center justify-between gap-3 pt-1">
        {passoAnterior ? (
          <button
            type="button"
            onClick={() => setPassoAtual(passoAnterior.id)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-xl cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              Anterior ({passoAnterior.label})
            </span>
          </button>
        ) : (
          <div />
        )}

        {proximoPasso && (
          <button
            type="button"
            onClick={() => setPassoAtual(proximoPasso.id)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            <span>
              Próximo ({proximoPasso.label})
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </footer>

      {/* MODAL NOVO / EDITAR TANQUE */}
      {modalTanqueAberto && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {tanqueEditando ? `Editar Tanque ${tanqueEditando.codigo}` : 'Cadastrar Tanque'}
              </h3>
              <button
                type="button"
                onClick={() => setModalTanqueAberto(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroModalTanque && (
              <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{erroModalTanque}</span>
              </div>
            )}

            <form onSubmit={handleSalvarTanque} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Código *
                  </label>
                  <input
                    type="text"
                    required
                    value={tqCodigo}
                    onChange={(e) => setTqCodigo(e.target.value)}
                    placeholder="Ex.: TQ-01"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Combustível *
                  </label>
                  <select
                    value={tqProduto}
                    onChange={(e) => setTqProduto(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white font-semibold"
                  >
                    {!COMBUSTIVEIS_OPCOES_PADRAO.includes(
                      tqProduto as (typeof COMBUSTIVEIS_OPCOES_PADRAO)[number]
                    ) && <option value={tqProduto}>{tqProduto}</option>}
                    {COMBUSTIVEIS_OPCOES_PADRAO.map((comb) => (
                      <option key={comb} value={comb}>
                        {comb}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Capacidade Nominal (L) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={tqCapNominal}
                    onChange={(e) => setTqCapNominal(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Capacidade Operacional (L) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={tqCapOperacional}
                    onChange={(e) => setTqCapOperacional(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nível Atual (L — opcional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={tqNivelAtual}
                  onChange={(e) => setTqNivelAtual(e.target.value)}
                  placeholder="Deixe em branco para usar a capacidade operacional"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={tqObservacoes}
                  onChange={(e) => setTqObservacoes(e.target.value)}
                  placeholder="Compartimento ou detalhe técnico"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalTanqueAberto(false)}
                  className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoTanque}
                  className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {salvandoTanque ? 'Salvando...' : 'Salvar Tanque'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NOVO / EDITAR BICO */}
      {modalBicoAberto && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {bicoEditando
                  ? `Editar Bico ${String(bicoEditando.numero).padStart(2, '0')}`
                  : 'Cadastrar Bico'}
              </h3>
              <button
                type="button"
                onClick={() => setModalBicoAberto(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroModalBico && (
              <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{erroModalBico}</span>
              </div>
            )}

            <form onSubmit={handleSalvarBico} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Número do Bico *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={bcNumero}
                    onChange={(e) => setBcNumero(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lado *
                  </label>
                  <select
                    value={bcLado}
                    onChange={(e) => setBcLado(e.target.value as 'A' | 'B')}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white font-semibold"
                  >
                    <option value="A">Lado A</option>
                    <option value="B">Lado B</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Bomba *
                </label>
                <input
                  type="text"
                  required
                  list="lista-bombas-posto"
                  value={bcBomba}
                  onChange={(e) => setBcBomba(e.target.value)}
                  placeholder="Ex.: Bomba 01"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold"
                />
                <datalist id="lista-bombas-posto">
                  {nomesBombasExistentes.map((nome) => (
                    <option key={nome} value={nome} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanque Vinculado *
                </label>
                <select
                  required
                  value={bcTanqueId}
                  onChange={(e) => {
                    const idEscolhido = e.target.value;
                    setBcTanqueId(idEscolhido);
                    setConfirmarDivergenciaBico(false);
                    const tq = tanques.find((t) => t.id === idEscolhido);
                    if (tq && !bicoEditando) {
                      setBcProduto(tq.produto);
                    }
                  }}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white font-semibold"
                >
                  {tanques.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.codigo} — {t.produto}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Combustível *
                  </label>
                  <select
                    value={bcProduto}
                    onChange={(e) => {
                      setBcProduto(e.target.value);
                      setConfirmarDivergenciaBico(false);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white font-semibold"
                  >
                    {!COMBUSTIVEIS_OPCOES_PADRAO.includes(
                      bcProduto as (typeof COMBUSTIVEIS_OPCOES_PADRAO)[number]
                    ) && <option value={bcProduto}>{bcProduto}</option>}
                    {COMBUSTIVEIS_OPCOES_PADRAO.map((comb) => (
                      <option key={comb} value={comb}>
                        {comb}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Situação
                  </label>
                  <select
                    value={bcStatus}
                    onChange={(e) =>
                      setBcStatus(e.target.value as 'ATIVO' | 'MANUTENCAO' | 'INATIVO')
                    }
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white font-semibold"
                  >
                    <option value="ATIVO">Ativo</option>
                    <option value="MANUTENCAO">Em manutenção</option>
                    <option value="INATIVO">Inativo</option>
                  </select>
                </div>
              </div>

              {(() => {
                const tanqueSel = tanques.find((t) => t.id === bcTanqueId);
                if (!tanqueSel || !bicoTemCombustivelDivergenteDoTanque(bcProduto, tanqueSel)) {
                  return null;
                }
                return (
                  <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Combustível diferente do tanque vinculado</p>
                        <p className="text-amber-900 mt-0.5">
                          O bico está configurado com <strong>{bcProduto}</strong>, mas o tanque{' '}
                          <strong className="font-mono">{tanqueSel.codigo}</strong> está cadastrado como{' '}
                          <strong>{tanqueSel.produto}</strong>.
                        </p>
                      </div>
                    </div>

                    {confirmarDivergenciaBico && (
                      <div className="pt-2 border-t border-amber-200 space-y-2">
                        <p className="font-semibold text-amber-950">
                          Deseja voltar para corrigir o tanque/combustível ou confirmar e salvar assim mesmo?
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmarDivergenciaBico(false)}
                            className="min-h-[44px] px-3.5 py-2 border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Voltar e corrigir
                          </button>
                          <button
                            type="button"
                            disabled={salvandoBico}
                            onClick={executarSalvamentoBico}
                            className="min-h-[44px] px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            {salvandoBico ? 'Salvando...' : 'Confirmar e salvar assim mesmo'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Preço por Litro (R$ — opcional)
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={bcPrecoLitro}
                  onChange={(e) => setBcPrecoLitro(e.target.value)}
                  placeholder="Ex.: 5.890"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>

              {!confirmarDivergenciaBico && (
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalBicoAberto(false)}
                    className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={salvandoBico}
                    className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {salvandoBico ? 'Salvando...' : 'Salvar Bico'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* MODAL NOVO / EDITAR ACESSO DO POSTO */}
      {modalAcessoAberto && podeGerir && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {acessoEditando ? 'Alterar Acesso do Posto' : 'Novo Acesso do Posto'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalAcessoAberto(false);
                  setAcSenha('');
                  setErroModalAcesso('');
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroModalAcesso && (
              <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{erroModalAcesso}</span>
              </div>
            )}

            <form onSubmit={handleSalvarAcesso} className="space-y-3.5" autoComplete="off">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sistema ou Serviço *
                </label>
                <input
                  type="text"
                  required
                  value={acSistema}
                  onChange={(e) => setAcSistema(e.target.value)}
                  placeholder="Nome do sistema, portal ou equipamento"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Usuário / Login (opcional)
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={acLogin}
                  onChange={(e) => setAcLogin(e.target.value)}
                  placeholder="Identificação de usuário, se houver"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Senha *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={mostrarSenhaForm ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={acSenha}
                    onChange={(e) => setAcSenha(e.target.value)}
                    placeholder="Digite a senha de acesso"
                    className="flex-1 min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenhaForm((prev) => !prev)}
                    aria-label={mostrarSenhaForm ? 'Ocultar senha' : 'Mostrar senha'}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    {mostrarSenhaForm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={acObservacao}
                  onChange={(e) => setAcObservacao(e.target.value)}
                  placeholder="Nota operacional curta"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setModalAcessoAberto(false);
                    setAcSenha('');
                    setErroModalAcesso('');
                  }}
                  className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoAcesso}
                  className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {salvandoAcesso ? 'Salvando...' : 'Salvar Acesso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NOVA UNIDADE DE POSTO */}
      {modalNovoPostoAberto && podeGerir && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Cadastrar Nova Unidade</h3>
              <button
                type="button"
                onClick={() => setModalNovoPostoAberto(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCriarNovaUnidade} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nome do Novo Posto *
                </label>
                <input
                  type="text"
                  required
                  value={novoPostoNome}
                  onChange={(e) => setNovoPostoNome(e.target.value)}
                  placeholder="Nome da nova unidade"
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cidade (opcional)
                  </label>
                  <input
                    type="text"
                    value={novoPostoCidade}
                    onChange={(e) => setNovoPostoCidade(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">UF</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={novoPostoUf}
                    onChange={(e) => setNovoPostoUf(e.target.value.toUpperCase())}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalNovoPostoAberto(false)}
                  className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoPerfil}
                  className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {salvandoPerfil ? 'Criando...' : 'Criar Unidade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE TANQUE */}
      {confirmarExcluirTanque && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Excluir tanque {confirmarExcluirTanque.codigo}?
            </h3>
            <p className="text-xs text-slate-600">
              O tanque de {confirmarExcluirTanque.produto} será removido da configuração deste posto.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarExcluirTanque(null)}
                className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarExclusaoTanque}
                className="min-h-[44px] px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Excluir Tanque
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE BICO */}
      {confirmarExcluirBico && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Excluir Bico {String(confirmarExcluirBico.numero).padStart(2, '0')}?
            </h3>
            <p className="text-xs text-slate-600">
              O bico da {confirmarExcluirBico.bomba} (Lado {confirmarExcluirBico.lado}) será removido do diagrama. O histórico de aferições será preservado.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarExcluirBico(null)}
                className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarExclusaoBico}
                className="min-h-[44px] px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Excluir Bico
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE ACESSO */}
      {confirmarExcluirAcesso && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Excluir acesso &ldquo;{confirmarExcluirAcesso.sistema}&rdquo;?
            </h3>
            <p className="text-xs text-slate-600">
              Esta credencial será removida permanentemente do perfil do posto.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarExcluirAcesso(null)}
                className="min-h-[44px] px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarExclusaoAcesso}
                className="min-h-[44px] px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
