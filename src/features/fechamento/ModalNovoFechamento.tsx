import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FechamentoCaixa,
  ItemEncerranteBico,
  ValoresRecolhimentoCaixa,
  Bico,
  Tanque,
  Funcionario,
  Escala,
  UserProfile,
} from '../../types';
import { PostoSubcollectionRepository, registrarAuditoria } from '../../repositories/firestoreRepository';
import { formatarMoeda } from '../../utils/calculations';
import {
  chaveRascunho,
  lerRascunho,
  limparRascunho,
  salvarRascunho,
} from '../../utils/rascunhoFormulario';
import { AvisoRascunhoRestaurado } from '../../components/AvisoRascunhoRestaurado';
import {
  CamposEditadosBicoMap,
  encontrarFechamentoAnteriorSequencia,
  encontrarFechamentoSeguinteSequencia,
  obterEncerranteDeFechamento,
  obterEncerranteInicialDeFechamento,
  ordenarEncerrantesBicosCrescente,
  recalcularItemEncerrante,
  sincronizarItensBicosDinamicamente,
} from '../../utils/fechamentoBicos';
import {
  Fuel,
  CreditCard,
  QrCode,
  Banknote,
  Building2,
  Receipt,
  HelpCircle,
  AlertTriangle,
  CheckCircle2,
  X,
  ArrowRight,
  Calculator,
  UserCheck,
  Sparkles,
  Link2,
  RotateCcw,
} from 'lucide-react';

const repoFechamento = new PostoSubcollectionRepository<FechamentoCaixa>('fechamentos');
const repoBicos = new PostoSubcollectionRepository<Bico>('bicos');

interface ModalNovoFechamentoProps {
  isOpen: boolean;
  onClose: () => void;
  bicos: Bico[];
  tanques: Tanque[];
  funcionarios: Funcionario[];
  escalas: Escala[];
  fechamentos: FechamentoCaixa[];
  postoId: string;
  userProfile: UserProfile | null;
  fechamentoParaEditar?: FechamentoCaixa | null;
  onFechamentoSalvo: (fechamento: FechamentoCaixa) => void;
  onReload: () => void;
}

interface RascunhoFechamento {
  abaAtiva: 'BICOS' | 'RECOLHIMENTO' | 'CONFERENCIA';
  dataFechamento: string;
  turno: string;
  caixaId: string;
  funcionarioId: string;
  observacao: string;
  outrasVendasPista: number;
  itensBicos: ItemEncerranteBico[];
  draftInputs: Record<string, string>;
  camposEditados: CamposEditadosBicoMap;
  usarEncerrantesAnteriores: boolean;
  usarEncerrantesSeguintes?: boolean;
  usarCadastroFallback: boolean;
  toggleManualSequencia: boolean;
  toggleManualSeguinte?: boolean;
  pix: number;
  cartao: number;
  nota: number;
  deposito: number;
  pixCnpj: number;
  despesa: number;
  despesaDescricao: string;
  outros: number;
  outrosDescricao: string;
}

export const ModalNovoFechamento: React.FC<ModalNovoFechamentoProps> = ({
  isOpen,
  onClose,
  bicos,
  tanques,
  funcionarios,
  escalas,
  fechamentos,
  postoId,
  userProfile,
  fechamentoParaEditar,
  onFechamentoSalvo,
  onReload,
}) => {
  // Aba ativa de preenchimento (1: Bicos & Encerrantes, 2: Recolhimento Detalhado, 3: Conferência & Balanço)
  const [abaAtiva, setAbaAtiva] = useState<'BICOS' | 'RECOLHIMENTO' | 'CONFERENCIA'>('BICOS');

  // Dados Gerais
  const [dataFechamento, setDataFechamento] = useState(new Date().toISOString().slice(0, 10));
  const [turno, setTurno] = useState('Turno 1 - Manhã (06h - 15h24)');
  const [caixaId, setCaixaId] = useState('CX-01 (Pista Principal)');
  const [funcionarioId, setFuncionarioId] = useState(funcionarios[0]?.id || '');
  const [observacao, setObservacao] = useState('');
  const [outrasVendasPista, setOutrasVendasPista] = useState<number>(0);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');

  // Itens dos Encerrantes dos Bicos e controle de sequência
  const [itensBicos, setItensBicos] = useState<ItemEncerranteBico[]>([]);
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [usarEncerrantesAnteriores, setUsarEncerrantesAnteriores] = useState<boolean>(false);
  const [usarEncerrantesSeguintes, setUsarEncerrantesSeguintes] = useState<boolean>(false);
  const [usarCadastroFallback, setUsarCadastroFallback] = useState<boolean>(false);
  const camposEditadosRef = useRef<CamposEditadosBicoMap>({});
  const sessaoAbertaRef = useRef<string>('');
  const toggleManualSequenciaRef = useRef<boolean>(false);
  const toggleManualSeguinteRef = useRef<boolean>(false);
  // Rascunho automático local: não perder o digitado ao bloquear/recarregar
  const [rascunhoRestauradoEm, setRascunhoRestauradoEm] = useState<number | null>(null);
  const digitouRef = useRef<boolean>(false);
  const inicializadoRef = useRef<boolean>(false);
  const baselineRef = useRef<RascunhoFechamento | null>(null);
  const chaveRascunhoAtual = chaveRascunho(
    'fechamento-caixa',
    postoId,
    userProfile?.uid,
    fechamentoParaEditar ? `edit-${fechamentoParaEditar.id}` : 'novo'
  );

  const aplicarSnapshot = (snap: RascunhoFechamento) => {
    setAbaAtiva(snap.abaAtiva || 'BICOS');
    setDataFechamento(snap.dataFechamento);
    setTurno(snap.turno);
    setCaixaId(snap.caixaId);
    setFuncionarioId(snap.funcionarioId);
    setObservacao(snap.observacao || '');
    setOutrasVendasPista(snap.outrasVendasPista || 0);
    camposEditadosRef.current = snap.camposEditados || {};
    toggleManualSequenciaRef.current = Boolean(snap.toggleManualSequencia);
    toggleManualSeguinteRef.current = Boolean(snap.toggleManualSeguinte);
    setDraftInputs(snap.draftInputs || {});
    setUsarEncerrantesAnteriores(Boolean(snap.usarEncerrantesAnteriores));
    setUsarEncerrantesSeguintes(Boolean(snap.usarEncerrantesSeguintes));
    setUsarCadastroFallback(Boolean(snap.usarCadastroFallback));
    setItensBicos(
      ordenarEncerrantesBicosCrescente((snap.itensBicos || []).map((it) => recalcularItemEncerrante(it)))
    );
    setPix(snap.pix || 0);
    setCartao(snap.cartao || 0);
    setNota(snap.nota || 0);
    setDeposito(snap.deposito || 0);
    setPixCnpj(snap.pixCnpj || 0);
    setDespesa(snap.despesa || 0);
    setDespesaDescricao(snap.despesaDescricao || '');
    setOutros(snap.outros || 0);
    setOutrosDescricao(snap.outrosDescricao || '');
  };

  const descartarRascunho = () => {
    limparRascunho(chaveRascunhoAtual);
    digitouRef.current = false;
    setRascunhoRestauradoEm(null);
    setErroForm('');
    if (baselineRef.current) aplicarSnapshot(baselineRef.current);
  };

  const analiseSequencia = useMemo(
    () =>
      encontrarFechamentoAnteriorSequencia({
        fechamentos,
        dataAtual: dataFechamento,
        turnoAtual: turno,
        caixaIdAtual: caixaId,
        excluirFechamentoId: fechamentoParaEditar?.id,
      }),
    [fechamentos, dataFechamento, turno, caixaId, fechamentoParaEditar?.id]
  );

  // Sentido inverso: fechamento seguinte já registrado (fechamento retroativo)
  const analiseSeguinte = useMemo(
    () =>
      encontrarFechamentoSeguinteSequencia({
        fechamentos,
        dataAtual: dataFechamento,
        turnoAtual: turno,
        caixaIdAtual: caixaId,
        excluirFechamentoId: fechamentoParaEditar?.id,
      }),
    [fechamentos, dataFechamento, turno, caixaId, fechamentoParaEditar?.id]
  );

  // Itens Detalhados de Recolhimento
  const [pix, setPix] = useState<number>(0);
  const [cartao, setCartao] = useState<number>(0);
  const [nota, setNota] = useState<number>(0);
  const [deposito, setDeposito] = useState<number>(0);
  const [pixCnpj, setPixCnpj] = useState<number>(0);
  const [despesa, setDespesa] = useState<number>(0);
  const [despesaDescricao, setDespesaDescricao] = useState<string>('');
  const [outros, setOutros] = useState<number>(0);
  const [outrosDescricao, setOutrosDescricao] = useState<string>('');

  // Inicialização limpa na abertura do modal (novo ou edição) + reset de sessão ao fechar
  useEffect(() => {
    if (!isOpen) {
      sessaoAbertaRef.current = '';
      camposEditadosRef.current = {};
      toggleManualSequenciaRef.current = false;
      toggleManualSeguinteRef.current = false;
      digitouRef.current = false;
      inicializadoRef.current = false;
      setRascunhoRestauradoEm(null);
      setDraftInputs({});
      setErroForm('');
      return;
    }

    const chaveSessao = fechamentoParaEditar ? `edit:${fechamentoParaEditar.id}` : 'novo';
    if (sessaoAbertaRef.current === chaveSessao) return;
    sessaoAbertaRef.current = chaveSessao;
    camposEditadosRef.current = {};
    toggleManualSequenciaRef.current = false;
    toggleManualSeguinteRef.current = false;
    digitouRef.current = false;
    inicializadoRef.current = false;
    setRascunhoRestauradoEm(null);
    setDraftInputs({});
    setErroForm('');
    setAbaAtiva('BICOS');

    if (fechamentoParaEditar) {
      setDataFechamento(fechamentoParaEditar.data);
      setTurno(fechamentoParaEditar.turno);
      setCaixaId(fechamentoParaEditar.caixaId);
      setFuncionarioId(fechamentoParaEditar.funcionarioId);
      setObservacao(fechamentoParaEditar.observacao || '');
      setOutrasVendasPista(fechamentoParaEditar.outrasVendasPista || 0);
      setUsarEncerrantesAnteriores(false);
      setUsarEncerrantesSeguintes(false);
      setUsarCadastroFallback(false);

      const bicosSalvosOrdenados = ordenarEncerrantesBicosCrescente(
        fechamentoParaEditar.encerrantesBicos || []
      );
      if (bicosSalvosOrdenados.length > 0) {
        setItensBicos(
          sincronizarItensBicosDinamicamente({
            itensAtuais: bicosSalvosOrdenados.map((it) => recalcularItemEncerrante(it)),
            bicosAtuais: bicos,
            fechamentos,
            camposEditados: camposEditadosRef.current,
            modoEdicao: true,
          })
        );
      } else {
        setItensBicos(
          sincronizarItensBicosDinamicamente({
            itensAtuais: [],
            bicosAtuais: bicos,
            fechamentos,
            camposEditados: camposEditadosRef.current,
            modoEdicao: false,
            usarEncerrantesAnteriores: false,
            usarCadastroComoFallback: fechamentos.length === 0,
          })
        );
      }

      const rec = fechamentoParaEditar.recolhimento;
      setPix(rec?.pix || 0);
      setCartao(rec?.cartao || 0);
      setNota(rec?.nota || 0);
      setDeposito(rec?.deposito || 0);
      setPixCnpj(rec?.pixCnpj || 0);
      setDespesa(rec?.despesa || 0);
      setDespesaDescricao(rec?.despesaDescricao || '');
      setOutros(rec?.outros || 0);
      setOutrosDescricao(rec?.outrosDescricao || '');

      baselineRef.current = {
        abaAtiva: 'BICOS',
        dataFechamento: fechamentoParaEditar.data,
        turno: fechamentoParaEditar.turno,
        caixaId: fechamentoParaEditar.caixaId,
        funcionarioId: fechamentoParaEditar.funcionarioId,
        observacao: fechamentoParaEditar.observacao || '',
        outrasVendasPista: fechamentoParaEditar.outrasVendasPista || 0,
        itensBicos: bicosSalvosOrdenados.map((it) => recalcularItemEncerrante(it)),
        draftInputs: {},
        camposEditados: {},
        usarEncerrantesAnteriores: false,
        usarEncerrantesSeguintes: false,
        usarCadastroFallback: false,
        toggleManualSequencia: false,
        toggleManualSeguinte: false,
        pix: rec?.pix || 0,
        cartao: rec?.cartao || 0,
        nota: rec?.nota || 0,
        deposito: rec?.deposito || 0,
        pixCnpj: rec?.pixCnpj || 0,
        despesa: rec?.despesa || 0,
        despesaDescricao: rec?.despesaDescricao || '',
        outros: rec?.outros || 0,
        outrosDescricao: rec?.outrosDescricao || '',
      };
      const rascunhoEdit = lerRascunho<RascunhoFechamento>(chaveRascunhoAtual);
      if (rascunhoEdit) {
        aplicarSnapshot(rascunhoEdit.dados);
        setRascunhoRestauradoEm(rascunhoEdit.salvoEm);
      }
      inicializadoRef.current = true;
      return;
    }

    // Novo fechamento: zera campos de sessão anterior e verifica sequência automática
    const dataInicial = new Date().toISOString().slice(0, 10);
    const turnoInicial = 'Turno 1 - Manhã (06h - 15h24)';
    const caixaInicial = 'CX-01 (Pista Principal)';
    const seqInicial = encontrarFechamentoAnteriorSequencia({
      fechamentos,
      dataAtual: dataInicial,
      turnoAtual: turnoInicial,
      caixaIdAtual: caixaInicial,
    });
    const usarPrevInicial = seqInicial.segueSequenciaExata;
    const seqSeguinteInicial = encontrarFechamentoSeguinteSequencia({
      fechamentos,
      dataAtual: dataInicial,
      turnoAtual: turnoInicial,
      caixaIdAtual: caixaInicial,
    });
    const usarSegInicial = seqSeguinteInicial.segueSequenciaExata;
    const cadastroFallbackInicial = fechamentos.length === 0;

    setDataFechamento(dataInicial);
    setTurno(turnoInicial);
    setCaixaId(caixaInicial);
    const primeiroFunc = funcionarios.find((f) => f.status === 'ATIVO') || funcionarios[0];
    setFuncionarioId(primeiroFunc?.id || '');
    setObservacao('');
    setOutrasVendasPista(0);
    setPix(0);
    setCartao(0);
    setNota(0);
    setDeposito(0);
    setPixCnpj(0);
    setDespesa(0);
    setDespesaDescricao('');
    setOutros(0);
    setOutrosDescricao('');
    setUsarEncerrantesAnteriores(usarPrevInicial);
    setUsarEncerrantesSeguintes(usarSegInicial);
    setUsarCadastroFallback(cadastroFallbackInicial);

    const itensIniciais = sincronizarItensBicosDinamicamente({
      itensAtuais: [],
      bicosAtuais: bicos,
      fechamentos,
      camposEditados: camposEditadosRef.current,
      modoEdicao: false,
      fechamentoAnterior: seqInicial.fechamento,
      usarEncerrantesAnteriores: usarPrevInicial,
      fechamentoSeguinte: seqSeguinteInicial.fechamento,
      usarEncerrantesSeguintes: usarSegInicial,
      usarCadastroComoFallback: cadastroFallbackInicial,
    });
    setItensBicos(itensIniciais);

    baselineRef.current = {
      abaAtiva: 'BICOS',
      dataFechamento: dataInicial,
      turno: turnoInicial,
      caixaId: caixaInicial,
      funcionarioId: primeiroFunc?.id || '',
      observacao: '',
      outrasVendasPista: 0,
      itensBicos: itensIniciais,
      draftInputs: {},
      camposEditados: {},
      usarEncerrantesAnteriores: usarPrevInicial,
      usarEncerrantesSeguintes: usarSegInicial,
      usarCadastroFallback: cadastroFallbackInicial,
      toggleManualSequencia: false,
      toggleManualSeguinte: false,
      pix: 0,
      cartao: 0,
      nota: 0,
      deposito: 0,
      pixCnpj: 0,
      despesa: 0,
      despesaDescricao: '',
      outros: 0,
      outrosDescricao: '',
    };
    const rascunhoNovo = lerRascunho<RascunhoFechamento>(chaveRascunhoAtual);
    if (rascunhoNovo) {
      aplicarSnapshot(rascunhoNovo.dados);
      setRascunhoRestauradoEm(rascunhoNovo.salvoEm);
    }
    inicializadoRef.current = true;
  }, [isOpen, fechamentoParaEditar]);

  // Autosave do rascunho (debounce curto) + gravação imediata ao bloquear/sair da tela
  useEffect(() => {
    if (!isOpen || !inicializadoRef.current || !digitouRef.current || salvando) return;
    const snapshot: RascunhoFechamento = {
      abaAtiva,
      dataFechamento,
      turno,
      caixaId,
      funcionarioId,
      observacao,
      outrasVendasPista,
      itensBicos,
      draftInputs,
      camposEditados: camposEditadosRef.current,
      usarEncerrantesAnteriores,
      usarEncerrantesSeguintes,
      usarCadastroFallback,
      toggleManualSequencia: toggleManualSequenciaRef.current,
      toggleManualSeguinte: toggleManualSeguinteRef.current,
      pix,
      cartao,
      nota,
      deposito,
      pixCnpj,
      despesa,
      despesaDescricao,
      outros,
      outrosDescricao,
    };
    const gravar = () => salvarRascunho(chaveRascunhoAtual, snapshot);
    const timer = window.setTimeout(gravar, 400);
    const aoOcultar = () => {
      if (document.visibilityState === 'hidden') gravar();
    };
    document.addEventListener('visibilitychange', aoOcultar);
    window.addEventListener('pagehide', gravar);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoOcultar);
      window.removeEventListener('pagehide', gravar);
    };
  }, [
    isOpen,
    salvando,
    chaveRascunhoAtual,
    abaAtiva,
    dataFechamento,
    turno,
    caixaId,
    funcionarioId,
    observacao,
    outrasVendasPista,
    itensBicos,
    draftInputs,
    usarEncerrantesAnteriores,
    usarEncerrantesSeguintes,
    usarCadastroFallback,
    pix,
    cartao,
    nota,
    deposito,
    pixCnpj,
    despesa,
    despesaDescricao,
    outros,
    outrosDescricao,
  ]);

  // Quando data/turno/caixa mudam em um novo fechamento, atualiza a sugestão automática se o usuário não travou manualmente
  useEffect(() => {
    if (!isOpen || fechamentoParaEditar) return;
    if (!toggleManualSequenciaRef.current) {
      setUsarEncerrantesAnteriores(analiseSequencia.segueSequenciaExata);
      setUsarCadastroFallback(fechamentos.length === 0);
    }
    if (!toggleManualSeguinteRef.current) {
      setUsarEncerrantesSeguintes(analiseSeguinte.segueSequenciaExata);
    }
  }, [
    isOpen,
    fechamentoParaEditar,
    analiseSequencia.segueSequenciaExata,
    analiseSeguinte.segueSequenciaExata,
    fechamentos.length,
  ]);

  // Atualização dinâmica em tempo real quando bicos, fechamentos ou opção de sequência mudam sem apagar o que o usuário digitou
  useEffect(() => {
    if (!isOpen) return;
    setItensBicos((prev) =>
      sincronizarItensBicosDinamicamente({
        itensAtuais: prev,
        bicosAtuais: bicos,
        fechamentos,
        camposEditados: camposEditadosRef.current,
        modoEdicao: Boolean(fechamentoParaEditar),
        fechamentoAnterior: analiseSequencia.fechamento,
        usarEncerrantesAnteriores,
        fechamentoSeguinte: analiseSeguinte.fechamento,
        usarEncerrantesSeguintes,
        usarCadastroComoFallback: usarCadastroFallback,
      })
    );
  }, [
    isOpen,
    bicos,
    fechamentos,
    fechamentoParaEditar,
    analiseSequencia.fechamento,
    usarEncerrantesAnteriores,
    analiseSeguinte.fechamento,
    usarEncerrantesSeguintes,
    usarCadastroFallback,
  ]);

  // Garante seleção automática de funcionário caso a lista carregue após a abertura do modal
  useEffect(() => {
    if (!isOpen || fechamentoParaEditar) return;
    if (!funcionarioId && funcionarios.length > 0) {
      const primeiroFunc = funcionarios.find((f) => f.status === 'ATIVO') || funcionarios[0];
      if (primeiroFunc) setFuncionarioId(primeiroFunc.id);
    }
  }, [isOpen, fechamentoParaEditar, funcionarioId, funcionarios]);

  // Frentistas escalados no mesmo dia e turno
  const escaladosNoTurno = useMemo(() => {
    return funcionarios.filter((f) => {
      return escalas.some(
        (e) => e.funcionarioId === f.id && e.data === dataFechamento && e.status === 'TRABALHO'
      );
    });
  }, [funcionarios, escalas, dataFechamento]);

  // Atualização dinâmica de encerrante ou preço de um bico específico
  const handleAtualizarBicoInput = (
    bicoId: string,
    campo: 'encerranteInicial' | 'encerranteFinal' | 'afericaoLitros' | 'precoLitro',
    rawValue: string
  ) => {
    const key = `${bicoId}:${campo}`;
    setDraftInputs((prev) => ({ ...prev, [key]: rawValue }));

    const normalizado = rawValue.replace(',', '.').trim();
    const valorNumerico = normalizado === '' ? 0 : parseFloat(normalizado);
    const numeroLimpo = Number.isFinite(valorNumerico) ? Math.max(0, valorNumerico) : 0;

    camposEditadosRef.current[bicoId] = {
      ...(camposEditadosRef.current[bicoId] || {}),
      [campo]: true,
    };
    setErroForm('');

    setItensBicos((prev) =>
      ordenarEncerrantesBicosCrescente(
        prev.map((item) => {
          if (item.bicoId !== bicoId) return item;
          return recalcularItemEncerrante({
            ...item,
            [campo]: numeroLimpo,
          });
        })
      )
    );
  };

  const limparMarcacaoInicial = () => {
    Object.keys(camposEditadosRef.current).forEach((bId) => {
      if (camposEditadosRef.current[bId]) {
        delete camposEditadosRef.current[bId].encerranteInicial;
      }
    });
    setDraftInputs((prev) => {
      const copia = { ...prev };
      Object.keys(copia).forEach((k) => {
        if (k.endsWith(':encerranteInicial')) delete copia[k];
      });
      return copia;
    });
  };

  const handleAlternarUsarEncerrantesAnteriores = (ativar: boolean) => {
    toggleManualSequenciaRef.current = true;
    limparMarcacaoInicial();
    setUsarEncerrantesAnteriores(ativar);
    setUsarCadastroFallback(false);
    setErroForm('');

    if (fechamentoParaEditar) {
      if (ativar && analiseSequencia.fechamento) {
        const bicosPorId = new Map<string, Bico>(bicos.map((b) => [b.id, b]));
        setItensBicos((prev) =>
          ordenarEncerrantesBicosCrescente(
            prev.map((item) => {
              const bicoObj = bicosPorId.get(item.bicoId);
              const inicialAnterior = bicoObj
                ? obterEncerranteDeFechamento(bicoObj, analiseSequencia.fechamento)
                : obterEncerranteDeFechamento(
                    { id: item.bicoId, numero: item.numeroBico } as Bico,
                    analiseSequencia.fechamento
                  );
              if (inicialAnterior <= 0) return item;
              const editadoFinal = camposEditadosRef.current[item.bicoId]?.encerranteFinal;
              return recalcularItemEncerrante({
                ...item,
                encerranteInicial: inicialAnterior,
                encerranteFinal:
                  editadoFinal || item.encerranteFinal > item.encerranteInicial
                    ? item.encerranteFinal
                    : inicialAnterior,
              });
            })
          )
        );
      }
    }
  };

  const limparMarcacaoFinal = () => {
    Object.keys(camposEditadosRef.current).forEach((bId) => {
      if (camposEditadosRef.current[bId]) {
        delete camposEditadosRef.current[bId].encerranteFinal;
      }
    });
    setDraftInputs((prev) => {
      const copia = { ...prev };
      Object.keys(copia).forEach((k) => {
        if (k.endsWith(':encerranteFinal')) delete copia[k];
      });
      return copia;
    });
  };

  // Sentido inverso: encerrante inicial do fechamento seguinte vira o final deste
  const handleAlternarUsarEncerrantesSeguintes = (ativar: boolean) => {
    toggleManualSeguinteRef.current = true;
    limparMarcacaoFinal();
    setUsarEncerrantesSeguintes(ativar);
    setErroForm('');

    if (fechamentoParaEditar && ativar && analiseSeguinte.fechamento) {
      const bicosPorId = new Map<string, Bico>(bicos.map((b) => [b.id, b]));
      setItensBicos((prev) =>
        ordenarEncerrantesBicosCrescente(
          prev.map((item) => {
            const bicoObj = bicosPorId.get(item.bicoId);
            const finalSeguinte = bicoObj
              ? obterEncerranteInicialDeFechamento(bicoObj, analiseSeguinte.fechamento)
              : obterEncerranteInicialDeFechamento(
                  { id: item.bicoId, numero: item.numeroBico } as Bico,
                  analiseSeguinte.fechamento
                );
            if (finalSeguinte <= 0) return item;
            return recalcularItemEncerrante({
              ...item,
              encerranteFinal: finalSeguinte,
            });
          })
        )
      );
    }
  };

  const handleAplicarCadastro = () => {
    toggleManualSequenciaRef.current = true;
    limparMarcacaoInicial();
    setUsarEncerrantesAnteriores(false);
    setUsarCadastroFallback(true);
    setErroForm('');

    if (fechamentoParaEditar) {
      const bicosPorId = new Map<string, Bico>(bicos.map((b) => [b.id, b]));
      setItensBicos((prev) =>
        ordenarEncerrantesBicosCrescente(
          prev.map((item) => {
            const bicoObj = bicosPorId.get(item.bicoId);
            const inicialCadastro = Number(bicoObj?.ultimoEncerrante) || 0;
            const editadoFinal = camposEditadosRef.current[item.bicoId]?.encerranteFinal;
            return recalcularItemEncerrante({
              ...item,
              encerranteInicial: inicialCadastro,
              encerranteFinal:
                editadoFinal || item.encerranteFinal > item.encerranteInicial
                  ? item.encerranteFinal
                  : inicialCadastro,
            });
          })
        )
      );
    }
  };

  const handleFinalizarEdicaoCampoBico = (
    bicoId: string,
    campo: 'encerranteInicial' | 'encerranteFinal' | 'afericaoLitros' | 'precoLitro'
  ) => {
    const key = `${bicoId}:${campo}`;
    setDraftInputs((prev) => {
      if (!(key in prev)) return prev;
      const copia = { ...prev };
      delete copia[key];
      return copia;
    });
  };

  // Cadastrar bicos padrão caso o posto ainda não tenha bicos
  const handleCadastrarBicosPadrao = async () => {
    const tGas = tanques.find((t) => t.produto.includes('Gasolina'))?.id || tanques[0]?.id || 'tq-01';
    const tEta = tanques.find((t) => t.produto.includes('Etanol'))?.id || tanques[1]?.id || 'tq-02';
    const tDie = tanques.find((t) => t.produto.includes('Diesel'))?.id || tanques[0]?.id || 'tq-03';

    const bicosCriar: Bico[] = [
      {
        id: `bico-${Date.now()}-1`,
        postoId,
        numero: 1,
        bomba: 'Bomba 01 (Ilha Principal)',
        tanqueId: tGas,
        produto: 'Gasolina Comum',
        lado: 'A',
        status: 'ATIVO',
        precoLitro: 5.89,
        ultimoEncerrante: 125400.0,
        criadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
      },
      {
        id: `bico-${Date.now()}-2`,
        postoId,
        numero: 2,
        bomba: 'Bomba 01 (Ilha Principal)',
        tanqueId: tEta,
        produto: 'Etanol Hidratado',
        lado: 'B',
        status: 'ATIVO',
        precoLitro: 3.89,
        ultimoEncerrante: 84300.0,
        criadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
      },
      {
        id: `bico-${Date.now()}-3`,
        postoId,
        numero: 3,
        bomba: 'Bomba 02 (Pista Pesada)',
        tanqueId: tDie,
        produto: 'Diesel S10',
        lado: 'A',
        status: 'ATIVO',
        precoLitro: 6.19,
        ultimoEncerrante: 215900.0,
        criadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
      },
      {
        id: `bico-${Date.now()}-4`,
        postoId,
        numero: 4,
        bomba: 'Bomba 02 (Pista Pesada)',
        tanqueId: tGas,
        produto: 'Gasolina Aditivada',
        lado: 'B',
        status: 'ATIVO',
        precoLitro: 6.15,
        ultimoEncerrante: 98450.0,
        criadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
      },
    ];

    for (const b of bicosCriar) {
      await repoBicos.save(postoId, b);
    }
    await onReload();
  };

  // Cálculos consolidados em tempo real
  const totalLitrosCombustivel = useMemo(() => {
    return itensBicos.reduce((acc, it) => acc + (it.litrosVendidos || 0), 0);
  }, [itensBicos]);

  const totalVendasCombustivel = useMemo(() => {
    return Math.round(itensBicos.reduce((acc, it) => acc + (it.valorTotal || 0), 0) * 100) / 100;
  }, [itensBicos]);

  // Total a Prestar Contas (Total das Bombas + Outras Vendas de Pista)
  const totalVendasEsperado = useMemo(() => {
    return Math.round((totalVendasCombustivel + (outrasVendasPista || 0)) * 100) / 100;
  }, [totalVendasCombustivel, outrasVendasPista]);

  // Total Recolhido (Pix, Cartão, Nota, Depósito, Pix CNPJ, Despesas, Outros)
  const totalRecolhimento = useMemo(() => {
    const soma = (pix || 0) + (cartao || 0) + (nota || 0) + (deposito || 0) + (pixCnpj || 0) + (despesa || 0) + (outros || 0);
    return Math.round(soma * 100) / 100;
  }, [pix, cartao, nota, deposito, pixCnpj, despesa, outros]);

  // Diferença: Total Recolhido - Total Esperado das Vendas
  const diferencaApurada = useMemo(() => {
    return Math.round((totalRecolhimento - totalVendasEsperado) * 100) / 100;
  }, [totalRecolhimento, totalVendasEsperado]);

  const tipoDiferenca = useMemo(() => {
    if (Math.abs(diferencaApurada) < 0.01) return 'SEM_DIFERENCA';
    if (diferencaApurada < -0.01) return 'FALTA';
    return 'SOBRA';
  }, [diferencaApurada]);

  const bicosComEncerranteInvalido = useMemo(() => {
    return itensBicos.filter(
      (it) => it.encerranteFinal > 0 && it.encerranteFinal < it.encerranteInicial
    );
  }, [itensBicos]);

  // Salvar Fechamento Oficial
  const handleSalvar = async () => {
    setErroForm('');

    if (bicosComEncerranteInvalido.length > 0) {
      const lista = bicosComEncerranteInvalido.map((b) => `Bico ${b.numeroBico}`).join(', ');
      setErroForm(`O encerrante final está menor que o inicial em: ${lista}. Corrija antes de salvar.`);
      setAbaAtiva('BICOS');
      return;
    }

    setSalvando(true);
    try {
      const agoraIso = new Date().toISOString();
      const id = fechamentoParaEditar?.id || `fech-${Date.now()}`;
      const func = funcionarios.find((f) => f.id === funcionarioId);
      const encerrantesOrdenados = ordenarEncerrantesBicosCrescente(
        itensBicos.map((it) => recalcularItemEncerrante(it))
      );

      const valoresRecolhimento: ValoresRecolhimentoCaixa = {
        pix: Number(pix) || 0,
        cartao: Number(cartao) || 0,
        nota: Number(nota) || 0,
        deposito: Number(deposito) || 0,
        pixCnpj: Number(pixCnpj) || 0,
        despesa: Number(despesa) || 0,
        despesaDescricao: despesaDescricao.trim() || undefined,
        outros: Number(outros) || 0,
        outrosDescricao: outrosDescricao.trim() || undefined,
        totalRecolhido: totalRecolhimento,
      };

      const novoFechamento: FechamentoCaixa = {
        id,
        postoId,
        data: dataFechamento,
        turno,
        caixaId,
        funcionarioId,
        funcionarioNome: func?.nome || fechamentoParaEditar?.funcionarioNome || 'Operador',
        totalInformado: totalRecolhimento, // Valor apresentado nos recolhimentos
        totalConferido: totalVendasEsperado, // Valor esperado pelas bombas
        diferenca: diferencaApurada,
        tipoDiferenca,
        encerrantesBicos: encerrantesOrdenados,
        totalLitrosBicos: Math.round(totalLitrosCombustivel * 100) / 100,
        totalVendasBicos: totalVendasCombustivel,
        outrasVendasPista: Number(outrasVendasPista) || 0,
        recolhimento: valoresRecolhimento,
        observacao: observacao.trim() || undefined,
        conferidoPor: userProfile?.nome || 'Supervisor',
        status: 'CONFERIDO',
        criadoEm: fechamentoParaEditar?.criadoEm || agoraIso,
        atualizadoEm: agoraIso,
      };

      // 1. Grava o fechamento na subcoleção de fechamentos
      await repoFechamento.save(postoId, novoFechamento);

      // 2. Atualiza dinamicamente o último encerrante e preço de cada bico existente na nuvem
      const bicosPorId = new Map<string, Bico>(bicos.map((b) => [b.id, b]));
      for (const item of encerrantesOrdenados) {
        const bicoAtual = bicosPorId.get(item.bicoId);
        if (!bicoAtual || item.encerranteFinal <= 0) continue;

        const ultimoAtual = Number(bicoAtual.ultimoEncerrante) || 0;
        const deveAtualizarEncerrante =
          !fechamentoParaEditar || item.encerranteFinal >= ultimoAtual;

        if (deveAtualizarEncerrante) {
          try {
            await repoBicos.update(postoId, item.bicoId, {
              ultimoEncerrante: item.encerranteFinal,
              precoLitro: item.precoLitro,
            });
          } catch (updateErr) {
            console.warn(`Não foi possível atualizar encerrante do bico ${item.numeroBico}:`, updateErr);
          }
        }
      }

      // 3. Auditoria completa imutável
      await registrarAuditoria(
        postoId,
        userProfile?.uid || 'anon',
        userProfile?.nome || 'Supervisor',
        'FECHAMENTO_CAIXA',
        'FechamentoCaixa',
        id,
        fechamentoParaEditar ? 'UPDATE' : 'CREATE',
        fechamentoParaEditar ? (fechamentoParaEditar as unknown as Record<string, unknown>) : null,
        {
          data: dataFechamento,
          turno,
          caixaId,
          funcionario: novoFechamento.funcionarioNome,
          totalVendasEsperado,
          totalRecolhimento,
          diferenca: diferencaApurada,
          tipoDiferenca,
          itensRecolhimento: valoresRecolhimento,
          quantidadeBicos: encerrantesOrdenados.length,
        }
      );

      limparRascunho(chaveRascunhoAtual);
      digitouRef.current = false;
      setRascunhoRestauradoEm(null);
      onFechamentoSalvo(novoFechamento);
      await onReload();
      onClose();
    } catch (e: any) {
      console.error('Falha ao salvar fechamento de caixa:', e);
      setErroForm(
        e?.message
          ? `Não foi possível salvar o fechamento: ${e.message}`
          : 'Não foi possível salvar o fechamento. Tente novamente.'
      );
    } finally {
      setSalvando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onChangeCapture={() => {
        digitouRef.current = true;
      }}
      onInputCapture={() => {
        digitouRef.current = true;
      }}
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in">
        {/* Cabeçalho do Modal */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold">
                Fechamento Manual de Caixa (Encerrantes & Recolhimento)
              </h3>
              <p className="text-xs text-slate-400">
                Apuração de vendas por bico cadastrado e conferência detalhada dos valores recolhidos.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas do Fechamento */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-3 gap-2 overflow-x-auto text-xs font-semibold">
          <button
            onClick={() => setAbaAtiva('BICOS')}
            className={`pb-3 px-3 border-b-2 transition flex items-center gap-1.5 ${
              abaAtiva === 'BICOS'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Fuel className="w-4 h-4" />
            1. Encerrantes dos Bicos ({itensBicos.length})
          </button>
          <button
            onClick={() => setAbaAtiva('RECOLHIMENTO')}
            className={`pb-3 px-3 border-b-2 transition flex items-center gap-1.5 ${
              abaAtiva === 'RECOLHIMENTO'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Banknote className="w-4 h-4" />
            2. Recolhimento Detalhado (Pix, Cartão, Nota...)
          </button>
          <button
            onClick={() => setAbaAtiva('CONFERENCIA')}
            className={`pb-3 px-3 border-b-2 transition flex items-center gap-1.5 ${
              abaAtiva === 'CONFERENCIA'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calculator className="w-4 h-4" />
            3. Balanço e Conferência
          </button>
        </div>

        {/* Corpo com Scroll */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {rascunhoRestauradoEm !== null && (
            <AvisoRascunhoRestaurado salvoEm={rascunhoRestauradoEm} onDescartar={descartarRascunho} />
          )}
          {erroForm && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="font-semibold">{erroForm}</span>
            </div>
          )}

          {/* Identificação Geral do Turno / Caixa */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Data</label>
              <input
                type="date"
                required
                value={dataFechamento}
                onChange={(e) => setDataFechamento(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Turno</label>
              <select
                value={turno}
                onChange={(e) => setTurno(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
              >
                <option value="Turno 1 - Manhã (06h - 15h24)">Turno 1 — Manhã (06h - 15h24)</option>
                <option value="Turno 2 - Tarde (13h - 22h24)">Turno 2 — Tarde (13h - 22h24)</option>
                <option value="Turno 3 - Parte 1 (22h - 00h)">Turno 3 — Parte 1 (22h - 00h)</option>
                <option value="Turno 3 - Parte 2 (00h - 07h24)">Turno 3 — Parte 2 (00h - 06h)</option>
                <option value="Turno Horista">Turno Horista (09h - 18h24)</option>
                <option value="Turno ADM (08h - 17h)">Turno ADM — Administrativo (08h - 17h)</option>
                {![
                  'Turno 1 - Manhã (06h - 15h24)',
                  'Turno 2 - Tarde (13h - 22h24)',
                  'Turno 3 - Parte 1 (22h - 00h)',
                  'Turno 3 - Parte 2 (00h - 07h24)',
                  'Turno Horista',
                  'Turno ADM (08h - 17h)',
                ].includes(turno) && <option value={turno}>{turno}</option>}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Caixa / Ponto</label>
              <input
                type="text"
                value={caixaId}
                onChange={(e) => setCaixaId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                placeholder="Ex: CX-01 Pista"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1 flex items-center justify-between">
                <span>Operador / Frentista</span>
                {escaladosNoTurno.length > 0 && (
                  <span className="text-[10px] text-emerald-600 font-normal flex items-center gap-0.5">
                    <UserCheck className="w-3 h-3" /> Escalado
                  </span>
                )}
              </label>
              <select
                value={funcionarioId}
                onChange={(e) => setFuncionarioId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
              >
                {funcionarios.length === 0 && (
                  <option value="">Operador padrão</option>
                )}
                {funcionarios.map((f) => {
                  const escalado = escaladosNoTurno.some((esc) => esc.id === f.id);
                  return (
                    <option key={f.id} value={f.id}>
                      {f.nome} {escalado ? '★ (Na Escala)' : `(${f.cargo})`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* ABA 1: ENCERRANTES DOS BICOS */}
          {abaAtiva === 'BICOS' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Fuel className="w-4 h-4 text-emerald-600" />
                    Leitura de Encerrantes dos Bicos Cadastrados (Ordem Crescente)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Bicos ordenados do menor para o maior número. Volume, valores e atualizações da pista sincronizam automaticamente.
                  </p>
                </div>

                {itensBicos.length === 0 && (
                  <button
                    type="button"
                    onClick={handleCadastrarBicosPadrao}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Carregar Bicos Padrão (Demo)
                  </button>
                )}
              </div>

              {/* Opção de Sequência: Usar encerrantes do fechamento anterior */}
              {itensBicos.length > 0 && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    analiseSequencia.segueSequenciaExata
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : analiseSequencia.fechamento
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          analiseSequencia.segueSequenciaExata
                            ? 'bg-emerald-600 text-white'
                            : analiseSequencia.fechamento
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-600 text-white'
                        }`}
                      >
                        <Link2 className="w-3 h-3" />
                        {analiseSequencia.segueSequenciaExata
                          ? 'Segue sequência'
                          : analiseSequencia.fechamento
                          ? 'Fora de sequência'
                          : 'Sem histórico anterior'}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {analiseSequencia.fechamento
                          ? `Anterior: ${analiseSequencia.fechamento.data.split('-').reverse().join('/')} • ${analiseSequencia.fechamento.turno}`
                          : analiseSequencia.motivo}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {analiseSequencia.segueSequenciaExata
                        ? analiseSequencia.motivo
                        : analiseSequencia.fechamento
                        ? analiseSequencia.motivo
                        : 'Você pode preencher os encerrantes iniciais manualmente ou carregar do cadastro dos bicos.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {analiseSequencia.fechamento && (
                      <label className="min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer hover:bg-slate-50 select-none">
                        <input
                          type="checkbox"
                          checked={usarEncerrantesAnteriores}
                          onChange={(e) => handleAlternarUsarEncerrantesAnteriores(e.target.checked)}
                          className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                        />
                        <span>
                          {analiseSequencia.segueSequenciaExata
                            ? 'Usar encerrantes anteriores'
                            : 'Usar último anterior mesmo assim'}
                        </span>
                      </label>
                    )}

                    {usarEncerrantesAnteriores && analiseSequencia.fechamento && (
                      <button
                        type="button"
                        onClick={() => handleAlternarUsarEncerrantesAnteriores(true)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition"
                        title="Restaura os encerrantes iniciais a partir do fechamento anterior"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reaplicar
                      </button>
                    )}

                    {!usarEncerrantesAnteriores && (
                      <button
                        type="button"
                        onClick={handleAplicarCadastro}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition"
                        title="Preenche com o último encerrante salvo no cadastro de cada bico"
                      >
                        Usar do cadastro
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Opção de Sequência Inversa: usar encerrantes iniciais do fechamento seguinte como finais (fechamento retroativo) */}
              {itensBicos.length > 0 && analiseSeguinte.fechamento && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    analiseSeguinte.segueSequenciaExata
                      ? 'bg-sky-50/70 border-sky-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          analiseSeguinte.segueSequenciaExata
                            ? 'bg-sky-600 text-white'
                            : 'bg-amber-600 text-white'
                        }`}
                      >
                        <Link2 className="w-3 h-3" />
                        {analiseSeguinte.segueSequenciaExata
                          ? 'Segue sequência'
                          : 'Fora de sequência'}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {`Seguinte: ${analiseSeguinte.fechamento.data.split('-').reverse().join('/')} • ${analiseSeguinte.fechamento.turno}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {analiseSeguinte.motivo} O encerrante inicial de cada bico nesse
                      fechamento vira o encerrante final deste.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer hover:bg-slate-50 select-none">
                      <input
                        type="checkbox"
                        checked={usarEncerrantesSeguintes}
                        onChange={(e) => handleAlternarUsarEncerrantesSeguintes(e.target.checked)}
                        className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4"
                      />
                      <span>
                        {analiseSeguinte.segueSequenciaExata
                          ? 'Usar encerrantes do fechamento seguinte'
                          : 'Usar próximo seguinte mesmo assim'}
                      </span>
                    </label>

                    {usarEncerrantesSeguintes && (
                      <button
                        type="button"
                        onClick={() => handleAlternarUsarEncerrantesSeguintes(true)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold transition"
                        title="Restaura os encerrantes finais a partir do fechamento seguinte"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reaplicar
                      </button>
                    )}
                  </div>
                </div>
              )}

              {itensBicos.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-3">
                  <Fuel className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-600">
                    Nenhum bico cadastrado no posto até o momento.
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Cadastre os bicos do seu posto ou clique abaixo para carregar os bicos padrão (Gasolina Comum, Etanol, Diesel S10, Gasolina Aditivada).
                  </p>
                  <button
                    type="button"
                    onClick={handleCadastrarBicosPadrao}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition"
                  >
                    Inicializar Bicos Operacionais
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Bico / Bomba</th>
                        <th className="py-2.5 px-3">Combustível</th>
                        <th className="py-2.5 px-3 min-w-[130px]">Encerrante Inicial (L)</th>
                        <th className="py-2.5 px-3 min-w-[130px]">Encerrante Final (L)</th>
                        <th className="py-2.5 px-2 min-w-[80px]">Aferição (L)</th>
                        <th className="py-2.5 px-3 text-right">Litros Vendidos</th>
                        <th className="py-2.5 px-2 min-w-[90px] text-right">Preço (R$/L)</th>
                        <th className="py-2.5 px-3 text-right">Total (R$)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {itensBicos.map((item) => {
                        const ehGasolina = item.produto.toLowerCase().includes('gasolina');
                        const ehEtanol = item.produto.toLowerCase().includes('etanol');
                        const ehDiesel = item.produto.toLowerCase().includes('diesel');

                        const badgeColor = ehGasolina
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : ehEtanol
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : ehDiesel
                          ? 'bg-slate-100 text-slate-800 border-slate-300'
                          : 'bg-blue-50 text-blue-800 border-blue-200';

                        const leituraInvalida =
                          item.encerranteFinal > 0 && item.encerranteFinal < item.encerranteInicial;
                        const encerranteAnteriorBico = analiseSequencia.fechamento
                          ? obterEncerranteDeFechamento(
                              { id: item.bicoId, numero: item.numeroBico } as Bico,
                              analiseSequencia.fechamento
                            )
                          : 0;
                        const encerranteSeguinteBico = analiseSeguinte.fechamento
                          ? obterEncerranteInicialDeFechamento(
                              { id: item.bicoId, numero: item.numeroBico } as Bico,
                              analiseSeguinte.fechamento
                            )
                          : 0;

                        return (
                          <tr
                            key={item.bicoId}
                            className={`transition ${leituraInvalida ? 'bg-red-50/70' : 'hover:bg-slate-50/70'}`}
                          >
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              <div className="flex items-center gap-1.5">
                                <span className="w-6 h-6 rounded-full bg-slate-800 text-white flex items-center justify-center font-mono font-bold text-[11px]">
                                  {String(item.numeroBico).padStart(2, '0')}
                                </span>
                                <div>
                                  <div className="font-bold">Bico {String(item.numeroBico).padStart(2, '0')}</div>
                                  <div className="text-[10px] text-slate-400">
                                    {item.bomba} • Lado {item.lado}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeColor}`}>
                                {item.produto}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={draftInputs[`${item.bicoId}:encerranteInicial`] ?? item.encerranteInicial}
                                onChange={(e) =>
                                  handleAtualizarBicoInput(item.bicoId, 'encerranteInicial', e.target.value)
                                }
                                onBlur={() => handleFinalizarEdicaoCampoBico(item.bicoId, 'encerranteInicial')}
                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono bg-slate-50"
                              />
                              {usarEncerrantesAnteriores && analiseSequencia.fechamento && (
                                <div
                                  className={`text-[10px] font-semibold mt-0.5 ${
                                    encerranteAnteriorBico > 0 && item.encerranteInicial === encerranteAnteriorBico
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  {encerranteAnteriorBico > 0
                                    ? item.encerranteInicial === encerranteAnteriorBico
                                      ? 'Veio do fechamento anterior'
                                      : 'Diferente do fechamento anterior — confira'
                                    : 'Sem leitura no fechamento anterior — confira'}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={draftInputs[`${item.bicoId}:encerranteFinal`] ?? item.encerranteFinal}
                                onChange={(e) =>
                                  handleAtualizarBicoInput(item.bicoId, 'encerranteFinal', e.target.value)
                                }
                                onBlur={() => handleFinalizarEdicaoCampoBico(item.bicoId, 'encerranteFinal')}
                                placeholder="Encerrante final"
                                className={`w-full px-2 py-1 border rounded text-xs font-mono font-bold text-slate-900 focus:bg-white ${
                                  leituraInvalida
                                    ? 'border-red-500 bg-red-50'
                                    : 'border-emerald-400 bg-emerald-50/30'
                                }`}
                              />
                              {leituraInvalida && (
                                <div className="text-[10px] text-red-700 font-semibold mt-0.5">
                                  Menor que o inicial
                                </div>
                              )}
                              {usarEncerrantesSeguintes && analiseSeguinte.fechamento && (
                                <div
                                  className={`text-[10px] font-semibold mt-0.5 ${
                                    encerranteSeguinteBico > 0 && item.encerranteFinal === encerranteSeguinteBico
                                      ? 'text-sky-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  {encerranteSeguinteBico > 0
                                    ? item.encerranteFinal === encerranteSeguinteBico
                                      ? 'Veio do fechamento seguinte'
                                      : 'Diferente do fechamento seguinte — confira'
                                    : 'Sem leitura no fechamento seguinte — confira'}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={draftInputs[`${item.bicoId}:afericaoLitros`] ?? (item.afericaoLitros || 0)}
                                onChange={(e) =>
                                  handleAtualizarBicoInput(item.bicoId, 'afericaoLitros', e.target.value)
                                }
                                onBlur={() => handleFinalizarEdicaoCampoBico(item.bicoId, 'afericaoLitros')}
                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono text-center text-slate-600"
                                title="Litros de aferição descartados de volta ao tanque"
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                              {item.litrosVendidos.toLocaleString('pt-BR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}{' '}
                              L
                            </td>
                            <td className="py-2 px-2 text-right">
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                value={draftInputs[`${item.bicoId}:precoLitro`] ?? item.precoLitro}
                                onChange={(e) =>
                                  handleAtualizarBicoInput(item.bicoId, 'precoLitro', e.target.value)
                                }
                                onBlur={() => handleFinalizarEdicaoCampoBico(item.bicoId, 'precoLitro')}
                                className="w-20 px-1.5 py-1 border border-slate-300 rounded text-xs font-mono text-right font-semibold"
                              />
                              {item.temDesconto && (
                                <div className="text-[9px] text-emerald-700 font-bold whitespace-nowrap mt-0.5" title={item.motivoDesconto || 'Desconto ativo'}>
                                  {item.tipoDesconto === 'PERCENTUAL'
                                    ? `-${item.valorDesconto}%`
                                    : `-R$ ${item.valorDesconto?.toFixed(2)}/L`}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 text-sm">
                              {formatarMoeda(item.valorTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300 text-slate-800">
                      <tr>
                        <td colSpan={5} className="py-2.5 px-3 text-right text-xs uppercase font-bold">
                          Totais de Combustível nos Bicos:
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-sm text-slate-900">
                          {totalLitrosCombustivel.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          L
                        </td>
                        <td></td>
                        <td className="py-2.5 px-3 text-right font-mono text-sm text-emerald-800">
                          {formatarMoeda(totalVendasCombustivel)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {/* Outras Vendas de Pista & Resumo das Bombas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Outras Vendas de Pista / Lubrificantes / Aditivos (R$)
                  </label>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Valor faturado em produtos adicionais fora das bombas (óleo, aditivos, palhetas, etc.).
                  </p>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={outrasVendasPista}
                      onChange={(e) => setOutrasVendasPista(parseFloat(e.target.value) || 0)}
                      className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm font-mono font-semibold"
                      placeholder="0,00"
                    />
                  </div>
                </div>

                <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 uppercase">
                      Total a Prestar Contas (Bombas + Pista)
                    </span>
                    <Fuel className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-900 mt-2">
                    {formatarMoeda(totalVendasEsperado)}
                  </div>
                  <div className="text-xs text-emerald-700 mt-1">
                    {itensBicos.length} bicos apurados • {totalLitrosCombustivel.toFixed(1)} Litros vendidos
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setAbaAtiva('RECOLHIMENTO')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs transition"
                >
                  Avançar para Recolhimento Detalhado
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ABA 2: VALORES DE RECOLHIMENTO DETALHADO */}
          {abaAtiva === 'RECOLHIMENTO' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-600" />
                  Valores de Recolhimento do Caixa (Meios de Pagamento e Saídas)
                </h4>
                <p className="text-xs text-slate-500">
                  Informe exatamente o que foi recolhido em cada meio de pagamento e os comprovantes de despesas pagas pelo caixa.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1. Pix */}
                <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-2xs hover:border-purple-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-purple-900 uppercase flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-purple-600" />
                      Pix (Pista / Terminal)
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={pix || ''}
                      onChange={(e) => setPix(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-purple-200 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">Comprovantes Pix QR Code de pista</span>
                </div>

                {/* 2. Cartão */}
                <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-2xs hover:border-blue-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-blue-900 uppercase flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-blue-600" />
                      Cartão (Débito / Crédito)
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={cartao || ''}
                      onChange={(e) => setCartao(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-blue-200 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">Relatório de fechamento das maquininhas POS</span>
                </div>

                {/* 3. Nota */}
                <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-2xs hover:border-emerald-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-emerald-900 uppercase flex items-center gap-1.5">
                      <Banknote className="w-4 h-4 text-emerald-600" />
                      Nota (Dinheiro em Espécie / Prazo)
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={nota || ''}
                      onChange={(e) => setNota(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-emerald-200 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">Cédulas conferidas na gaveta do caixa</span>
                </div>

                {/* 4. Depósito */}
                <div className="bg-white p-4 rounded-xl border border-indigo-200 shadow-2xs hover:border-indigo-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-indigo-900 uppercase flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-indigo-600" />
                      Depósito / Sangria Envelope
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={deposito || ''}
                      onChange={(e) => setDeposito(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-indigo-200 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">Comprovantes de depósito ou cofre boca de lobo</span>
                </div>

                {/* 5. Pix CNPJ */}
                <div className="bg-white p-4 rounded-xl border border-violet-200 shadow-2xs hover:border-violet-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-violet-900 uppercase flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-violet-600" />
                      Pix CNPJ (Conta Posto)
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={pixCnpj || ''}
                      onChange={(e) => setPixCnpj(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-violet-200 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">Recebimentos diretos na chave CNPJ do posto</span>
                </div>

                {/* 6. Despesa */}
                <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-2xs hover:border-amber-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-amber-900 uppercase flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-amber-600" />
                      Despesa do Caixa
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={despesa || ''}
                      onChange={(e) => setDespesa(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-amber-200 rounded-lg text-sm font-mono font-bold text-amber-900 focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <input
                    type="text"
                    value={despesaDescricao}
                    onChange={(e) => setDespesaDescricao(e.target.value)}
                    placeholder="Motivo da despesa (ex: gelo, limpeza, recibo)"
                    className="w-full mt-2 px-2.5 py-1 border border-slate-200 rounded text-xs text-slate-700 bg-slate-50"
                  />
                </div>

                {/* 7. Outros */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-400 transition">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-slate-500" />
                      Outros (Vales / Cheques / Frotas)
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-mono font-bold">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={outros || ''}
                      onChange={(e) => setOutros(parseFloat(e.target.value) || 0)}
                      placeholder="0,00"
                      className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-slate-400"
                    />
                  </div>
                  <input
                    type="text"
                    value={outrosDescricao}
                    onChange={(e) => setOutrosDescricao(e.target.value)}
                    placeholder="Descrição de outros (ex: vales prefeitura)"
                    className="w-full mt-2 px-2.5 py-1 border border-slate-200 rounded text-xs text-slate-700 bg-slate-50"
                  />
                </div>
              </div>

              {/* Totalizador dos Recolhimentos */}
              <div className="bg-slate-900 text-white p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400 uppercase font-semibold">Total de Recolhimento Informado</div>
                  <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                    {formatarMoeda(totalRecolhimento)}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-300">
                  <div>Pix + CNPJ: <span className="font-bold text-white font-mono">{formatarMoeda((pix || 0) + (pixCnpj || 0))}</span></div>
                  <div>Cartão: <span className="font-bold text-white font-mono">{formatarMoeda(cartao || 0)}</span></div>
                  <div>Espécie: <span className="font-bold text-white font-mono">{formatarMoeda(nota || 0)}</span></div>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setAbaAtiva('BICOS')}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Voltar aos Bicos
                </button>
                <button
                  type="button"
                  onClick={() => setAbaAtiva('CONFERENCIA')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs transition"
                >
                  Avançar para Balanço & Conferência
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ABA 3: BALANÇO E CONFERÊNCIA FINAL */}
          {abaAtiva === 'CONFERENCIA' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-emerald-600" />
                  Conferência e Apuração do Caixa
                </h4>
                <p className="text-xs text-slate-500">
                  Compare o valor esperado apurado pelos encerrantes das bombas com o montante recolhido.
                </p>
              </div>

              {/* Comparativo Vendas Bombas vs Recolhimento */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-500 uppercase">1. Total Esperado (Bombas)</span>
                  <div className="text-xl font-bold font-mono text-slate-900 mt-2">
                    {formatarMoeda(totalVendasEsperado)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {totalLitrosCombustivel.toFixed(1)}L em combustíveis + pista
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-500 uppercase">2. Total Recolhido</span>
                  <div className="text-xl font-bold font-mono text-blue-700 mt-2">
                    {formatarMoeda(totalRecolhimento)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Pix, Cartão, Notas, Depósitos e Despesas
                  </div>
                </div>

                <div
                  className={`p-4 rounded-xl border ${
                    tipoDiferenca === 'FALTA'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : tipoDiferenca === 'SOBRA'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span className="text-xs font-bold uppercase flex items-center gap-1.5">
                    {tipoDiferenca === 'FALTA' && <AlertTriangle className="w-4 h-4 text-red-600" />}
                    {tipoDiferenca === 'SOBRA' && <AlertTriangle className="w-4 h-4 text-amber-600" />}
                    {tipoDiferenca === 'SEM_DIFERENCA' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                    3. Diferença Apurada
                  </span>
                  <div className="text-xl font-bold font-mono mt-2">
                    {formatarMoeda(diferencaApurada)}
                  </div>
                  <div className="text-xs font-semibold mt-1">
                    {tipoDiferenca === 'FALTA' && 'FALTA DE CAIXA'}
                    {tipoDiferenca === 'SOBRA' && 'SOBRA DE CAIXA'}
                    {tipoDiferenca === 'SEM_DIFERENCA' && 'CAIXA 100% BATIDO'}
                  </div>
                </div>
              </div>

              {/* Mensagem Explicativa se Falta ou Sobra */}
              {tipoDiferenca === 'FALTA' && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    Atenção: Foi apurada uma falta de {formatarMoeda(Math.abs(diferencaApurada))} neste fechamento.
                  </div>
                  <p>
                    Ao salvar o fechamento, o sistema permitirá abrir imediatamente uma ocorrência operacional para registro formal e eventual rateio entre os colaboradores escalados no turno.
                  </p>
                </div>
              )}

              {/* Observações Operacionais */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Observações e Justificativas Operacionais
                </label>
                <textarea
                  rows={3}
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Justificativas de diferenças, ocorrências no turno, notas a prazo, vales ou comprovantes retidos..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setAbaAtiva('RECOLHIMENTO')}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Voltar ao Recolhimento
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={handleSalvar}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-2"
                  >
                    {salvando ? 'Gravando Fechamento...' : 'Confirmar e Gravar Fechamento Oficial'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
