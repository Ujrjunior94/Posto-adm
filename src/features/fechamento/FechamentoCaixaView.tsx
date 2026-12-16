import React, { useState, useMemo } from 'react';
import {
  FechamentoCaixa,
  OcorrenciaCaixa,
  Funcionario,
  Escala,
  Bico,
  Tanque,
} from '../../types';
import {
  PostoSubcollectionRepository,
  registrarAuditoria,
} from '../../repositories/firestoreRepository';
import { useAuth } from '../../contexts/AuthContext';
import { formatarMoeda } from '../../utils/calculations';
import { calcularPrecoEfetivoBico, formatarPrecoLitro } from '../../utils/pricing';
import {
  obterEncerranteInicialBico,
  ordenarBicosCrescente,
  ordenarFechamentosMaisRecentes,
} from '../../utils/fechamentoBicos';
import {
  exportarFechamentoCaixaPDF,
  exportarRelatorioFechamentosPDF,
} from '../../utils/pdfGenerator';
import { ModalNovoFechamento } from './ModalNovoFechamento';
import { ModalDetalhesFechamento } from './ModalDetalhesFechamento';
import { ModalFechamentosJuntados } from './ModalFechamentosJuntados';
import {
  fechamentoEstaArquivado,
  filtrarFechamentosAtivos,
  rotuloOrigemJuncao,
} from '../../utils/juntarFechamentos';
import {
  DollarSign,
  AlertCircle,
  Plus,
  Search,
  Fuel,
  Banknote,
  Eye,
  AlertTriangle,
  Receipt,
  TrendingDown,
  Printer,
  Download,
  Edit2,
  Trash2,
  X,
  Layers,
} from 'lucide-react';

const repoOcorrencia = new PostoSubcollectionRepository<OcorrenciaCaixa>('ocorrenciasCaixa');
const repoFechamento = new PostoSubcollectionRepository<FechamentoCaixa>('fechamentos');

interface FechamentoProps {
  fechamentos: FechamentoCaixa[];
  ocorrencias: OcorrenciaCaixa[];
  funcionarios: Funcionario[];
  escalas: Escala[];
  bicos?: Bico[];
  tanques?: Tanque[];
  onReload: () => void;
}

export const FechamentoCaixaView: React.FC<FechamentoProps> = ({
  fechamentos,
  ocorrencias,
  funcionarios,
  escalas,
  bicos = [],
  tanques = [],
  onReload,
}) => {
  const { postoId, userProfile } = useAuth();

  // Estados dos modais e avisos inline
  const [isModalNovoFechamento, setIsModalNovoFechamento] = useState(false);
  const [fechamentoParaEditar, setFechamentoParaEditar] = useState<FechamentoCaixa | null>(null);
  const [isModalDetalhes, setIsModalDetalhes] = useState(false);
  const [autoPrintModal, setAutoPrintModal] = useState(false);
  const [isModalOcorrencia, setIsModalOcorrencia] = useState(false);
  const [selectedFechamento, setSelectedFechamento] = useState<FechamentoCaixa | null>(null);
  const [fechamentoParaExcluir, setFechamentoParaExcluir] = useState<FechamentoCaixa | null>(null);
  const [excluindoFechamento, setExcluindoFechamento] = useState(false);
  const [avisoInline, setAvisoInline] = useState<{ tipo: 'erro' | 'info'; texto: string } | null>(null);

  // Seleção para juntar fechamentos (visão combinada + junção definitiva)
  const [idsSelecionadosJuntar, setIdsSelecionadosJuntar] = useState<string[]>([]);
  const [isModalJuntados, setIsModalJuntados] = useState(false);
  // Originais arquivados por junção definitiva ficam fora da lista/totais
  const [mostrarArquivados, setMostrarArquivados] = useState(false);
  const [fechamentoParaDesfazerJuncao, setFechamentoParaDesfazerJuncao] =
    useState<FechamentoCaixa | null>(null);
  const [desfazendoJuncao, setDesfazendoJuncao] = useState(false);

  const fechamentosAtivos = useMemo(
    () => filtrarFechamentosAtivos(fechamentos),
    [fechamentos]
  );
  const totalArquivados = fechamentos.length - fechamentosAtivos.length;

  const alternarSelecaoJuntar = (id: string, marcado: boolean) => {
    setIdsSelecionadosJuntar((prev) =>
      marcado ? [...new Set([...prev, id])] : prev.filter((item) => item !== id)
    );
  };

  const fechamentosSelecionadosJuntar = useMemo(
    () => fechamentos.filter((f) => idsSelecionadosJuntar.includes(f.id)),
    [fechamentos, idsSelecionadosJuntar]
  );

  // Junção definitiva: transação no servidor cria o fechamento único e
  // arquiva os originais (sem apagar). Erro sobe para o modal mostrar.
  const handleSalvarJuncaoDefinitiva = async (selecionados: FechamentoCaixa[]) => {
    const agora = new Date().toISOString();
    const id = `fechamento-juntado-${Date.now()}`;
    const juntado = await repoFechamento.juntarFechamentosDefinitivo(postoId, selecionados, {
      id,
      agora,
      conferidoPor: userProfile?.nome || 'Gerente',
    });
    await registrarAuditoria(
      postoId,
      userProfile?.uid || 'anon',
      userProfile?.nome || 'Operador',
      'FECHAMENTO_CAIXA',
      'FechamentoCaixa',
      juntado.id,
      'CREATE',
      null,
      juntado as unknown as Record<string, unknown>
    );
    setIdsSelecionadosJuntar([]);
    setAvisoInline({
      tipo: 'info',
      texto: `Junção definitiva salva: ${rotuloOrigemJuncao(juntado)} virou um fechamento único e os originais foram arquivados.`,
    });
    await onReload();
  };

  const confirmarDesfazerJuncao = async () => {
    if (!fechamentoParaDesfazerJuncao) return;
    setDesfazendoJuncao(true);
    try {
      await repoFechamento.desfazerJuncaoDefinitiva(
        postoId,
        fechamentoParaDesfazerJuncao,
        new Date().toISOString()
      );
      await registrarAuditoria(
        postoId,
        userProfile?.uid || 'anon',
        userProfile?.nome || 'Operador',
        'FECHAMENTO_CAIXA',
        'FechamentoCaixa',
        fechamentoParaDesfazerJuncao.id,
        'DELETE',
        fechamentoParaDesfazerJuncao as unknown as Record<string, unknown>,
        null
      );
      setFechamentoParaDesfazerJuncao(null);
      setAvisoInline({
        tipo: 'info',
        texto: 'Junção desfeita: os fechamentos originais voltaram para a lista.',
      });
      await onReload();
    } catch (err) {
      setAvisoInline({
        tipo: 'erro',
        texto:
          err instanceof Error
            ? err.message
            : 'Não foi possível desfazer a junção. Nada foi alterado; tente novamente.',
      });
    } finally {
      setDesfazendoJuncao(false);
    }
  };

  // Filtros de listagem
  const [busca, setBusca] = useState('');
  const [filtroTurno, setFiltroTurno] = useState('TODOS');
  const [filtroStatus, setFiltroStatus] = useState<'TODOS' | 'FALTA' | 'SOBRA' | 'SEM_DIFERENCA'>('TODOS');

  // Form Ocorrência/Falta
  const [participantesSelecionados, setParticipantesSelecionados] = useState<string[]>([]);
  const [regraDistribuicao, setRegraDistribuicao] = useState<
    'SOMENTE_RESPONSAVEL' | 'DIVISAO_IGUALITARIA' | 'PARTICIPANTES_SELECIONADOS'
  >('SOMENTE_RESPONSAVEL');
  const [obsOcorrencia, setObsOcorrencia] = useState('');
  const [salvandoOcorrencia, setSalvandoOcorrencia] = useState(false);

  // Fechamentos ordenados do mais recente ao mais antigo
  const fechamentosOrdenados = useMemo(
    () =>
      ordenarFechamentosMaisRecentes(
        mostrarArquivados ? fechamentos : fechamentosAtivos
      ),
    [fechamentos, fechamentosAtivos, mostrarArquivados]
  );
  // Para encerrante atual/sequência, só fechamentos ativos contam
  const fechamentosAtivosOrdenados = useMemo(
    () => ordenarFechamentosMaisRecentes(fechamentosAtivos),
    [fechamentosAtivos]
  );

  // Bicos ordenados em ordem crescente e atualizados dinamicamente com o último encerrante e preço efetivo
  const bicosOrdenadosDinamicos = useMemo(() => {
    return ordenarBicosCrescente(bicos).map((bico) => {
      const precoInfo = calcularPrecoEfetivoBico(bico);
      const encerranteAtual = obterEncerranteInicialBico(bico, fechamentosAtivosOrdenados);
      return {
        ...bico,
        precoEfetivo: precoInfo.precoFinal,
        temDesconto: precoInfo.temDesconto,
        encerranteAtual,
      };
    });
  }, [bicos, fechamentosAtivosOrdenados]);

  // Mantém o fechamento selecionado em detalhes sempre atualizado em tempo real
  const fechamentoDetalhesAtual = useMemo(() => {
    if (!selectedFechamento) return null;
    return fechamentos.find((f) => f.id === selectedFechamento.id) || selectedFechamento;
  }, [selectedFechamento, fechamentos]);

  // Fechamentos filtrados
  const fechamentosFiltrados = useMemo(() => {
    return fechamentosOrdenados.filter((f) => {
      const matchBusca =
        !busca.trim() ||
        f.funcionarioNome?.toLowerCase().includes(busca.toLowerCase()) ||
        f.caixaId?.toLowerCase().includes(busca.toLowerCase()) ||
        f.data?.includes(busca) ||
        f.conferidoPor?.toLowerCase().includes(busca.toLowerCase());

      const matchTurno = filtroTurno === 'TODOS' || f.turno.includes(filtroTurno);
      const matchStatus = filtroStatus === 'TODOS' || f.tipoDiferenca === filtroStatus;

      return matchBusca && matchTurno && matchStatus;
    });
  }, [fechamentosOrdenados, busca, filtroTurno, filtroStatus]);

  // Indicadores Consolidados
  const totalLitrosGeral = useMemo(() => {
    return fechamentosAtivos.reduce((acc, f) => acc + (f.totalLitrosBicos || 0), 0);
  }, [fechamentosAtivos]);

  const totalVendasBombasGeral = useMemo(() => {
    return fechamentosAtivos.reduce((acc, f) => acc + (f.totalConferido || 0), 0);
  }, [fechamentosAtivos]);

  const totalRecolhidoGeral = useMemo(() => {
    return fechamentosAtivos.reduce((acc, f) => acc + (f.totalInformado || 0), 0);
  }, [fechamentosAtivos]);

  const totalFaltasGeral = useMemo(() => {
    return fechamentosAtivos
      .filter((f) => f.tipoDiferenca === 'FALTA')
      .reduce((acc, f) => acc + Math.abs(f.diferenca), 0);
  }, [fechamentosAtivos]);

  // Frentistas escalados no período da ocorrência selecionada
  const escaladosNoPeriodo = useMemo(() => {
    if (!selectedFechamento) return [];
    return funcionarios.filter((f) => {
      return escalas.some(
        (e) =>
          e.funcionarioId === f.id &&
          e.data === selectedFechamento.data &&
          e.status === 'TRABALHO'
      );
    });
  }, [selectedFechamento, funcionarios, escalas]);

  // Salvar ocorrência de falta
  const handleSalvarOcorrencia = async () => {
    if (!selectedFechamento) return;
    setSalvandoOcorrencia(true);

    try {
      const valorFaltaAbsoluto = Math.abs(selectedFechamento.diferenca);
      const distribuicao: Record<string, number> = {};

      if (regraDistribuicao === 'SOMENTE_RESPONSAVEL') {
        distribuicao[selectedFechamento.funcionarioId] = valorFaltaAbsoluto;
      } else if (
        regraDistribuicao === 'DIVISAO_IGUALITARIA' &&
        participantesSelecionados.length > 0
      ) {
        const parte = Math.round((valorFaltaAbsoluto / participantesSelecionados.length) * 100) / 100;
        participantesSelecionados.forEach((id) => {
          distribuicao[id] = parte;
        });
      }

      const id = `ocorrencia-${Date.now()}`;
      const novaOcorrencia: OcorrenciaCaixa = {
        id,
        fechamentoId: selectedFechamento.id,
        postoId,
        data: selectedFechamento.data,
        turno: selectedFechamento.turno,
        valorFalta: valorFaltaAbsoluto,
        funcionarioPrincipalId: selectedFechamento.funcionarioId,
        participantes: participantesSelecionados,
        regraDistribuicao,
        distribuicao,
        observacao: obsOcorrencia,
        status: 'PENDENTE',
        criadoPor: userProfile?.nome || 'Supervisor',
        criadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
      };

      await repoOcorrencia.save(postoId, novaOcorrencia);
      await registrarAuditoria(
        postoId,
        userProfile?.uid || 'anon',
        userProfile?.nome || 'Operador',
        'OCORRENCIAS_CAIXA',
        'OcorrenciaCaixa',
        id,
        'CREATE',
        null,
        novaOcorrencia as unknown as Record<string, unknown>
      );

      setIsModalOcorrencia(false);
      setSelectedFechamento(null);
      setAvisoInline(null);
      await onReload();
    } catch (err) {
      console.error('Erro ao registrar ocorrência:', err);
      setAvisoInline({
        tipo: 'erro',
        texto: 'Não foi possível registrar a ocorrência no servidor. Tente novamente.',
      });
    } finally {
      setSalvandoOcorrencia(false);
    }
  };

  const handleImprimirComprovante = (fechamento?: FechamentoCaixa) => {
    const alvo =
      fechamento ||
      fechamentoDetalhesAtual ||
      (fechamentosFiltrados.length > 0 ? fechamentosFiltrados[0] : fechamentosOrdenados[0]);

    if (!alvo) {
      setAvisoInline({
        tipo: 'info',
        texto: 'Nenhum fechamento registrado para imprimir comprovante.',
      });
      return;
    }

    setAvisoInline(null);
    setSelectedFechamento(alvo);
    setAutoPrintModal(true);
    setIsModalDetalhes(true);
  };

  const abrirDetalhes = (fechamento: FechamentoCaixa) => {
    setAvisoInline(null);
    setSelectedFechamento(fechamento);
    setAutoPrintModal(false);
    setIsModalDetalhes(true);
  };

  const abrirOcorrenciaParaFechamento = (fechamento: FechamentoCaixa) => {
    setAvisoInline(null);
    setSelectedFechamento(fechamento);
    setParticipantesSelecionados([fechamento.funcionarioId]);
    setIsModalDetalhes(false);
    setIsModalOcorrencia(true);
  };

  const handleEditarFechamento = (fechamento: FechamentoCaixa) => {
    if (fechamentoEstaArquivado(fechamento) || fechamento.juncaoDefinitiva) {
      setAvisoInline({
        tipo: 'erro',
        texto:
          'Fechamento de junção definitiva não é alterado direto. Desfaça a junção para voltar aos originais.',
      });
      return;
    }
    setAvisoInline(null);
    setFechamentoParaEditar(fechamento);
    setIsModalNovoFechamento(true);
  };

  const handleExcluirFechamento = (fechamento: FechamentoCaixa) => {
    if (fechamentoEstaArquivado(fechamento) || fechamento.juncaoDefinitiva) {
      setAvisoInline({
        tipo: 'erro',
        texto:
          'Fechamento de junção definitiva não é excluído direto. Use “Desfazer junção” para restaurar os originais.',
      });
      return;
    }
    setAvisoInline(null);
    setFechamentoParaExcluir(fechamento);
  };

  const confirmarExclusaoFechamento = async () => {
    if (!fechamentoParaExcluir) return;
    setExcluindoFechamento(true);
    try {
      await repoFechamento.delete(postoId, fechamentoParaExcluir.id);
      await registrarAuditoria(
        postoId,
        userProfile?.uid || 'anon',
        userProfile?.nome || 'Operador',
        'FECHAMENTO_CAIXA',
        'FechamentoCaixa',
        fechamentoParaExcluir.id,
        'DELETE',
        fechamentoParaExcluir as unknown as Record<string, unknown>,
        null
      );
      setFechamentoParaExcluir(null);
      await onReload();
    } catch (err) {
      console.error('Erro ao excluir fechamento:', err);
      setAvisoInline({
        tipo: 'erro',
        texto: 'Não foi possível excluir este fechamento no momento. Tente novamente.',
      });
    } finally {
      setExcluindoFechamento(false);
    }
  };

  const handleFechamentoSalvo = (fechamento: FechamentoCaixa) => {
    setAvisoInline(null);
    if (fechamento.tipoDiferenca === 'FALTA') {
      setSelectedFechamento(fechamento);
      setParticipantesSelecionados([fechamento.funcionarioId]);
      setIsModalOcorrencia(true);
    }
  };

  return (
    <div className="space-y-6">
      {avisoInline && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 print:hidden ${
            avisoInline.tipo === 'erro'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {avisoInline.texto}
          </span>
          <button
            type="button"
            onClick={() => setAvisoInline(null)}
            className="p-1 rounded hover:bg-black/5"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Banner Principal e Ação de Fechamento */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs print:hidden">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Fuel className="w-4 h-4" />
            Controle Operacional de Pista e Caixa
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-emerald-600" />
            Fechamento Manual de Caixa
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Apuração exata de vendas pelo encerrante de cada bico cadastrado e conferência detalhada dos
            valores recolhidos (Pix, Cartão, Nota, Depósito, Pix CNPJ, Despesa e Outros).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (fechamentosFiltrados.length === 0) {
                setAvisoInline({
                  tipo: 'info',
                  texto: 'Nenhum fechamento para exportar no período filtrado.',
                });
                return;
              }
              setAvisoInline(null);
              exportarRelatorioFechamentosPDF(fechamentosFiltrados, busca || filtroTurno !== 'TODOS' ? `${filtroTurno}` : 'Geral');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm rounded-xl transition shadow-2xs hover:shadow-xs"
            title="Exportar relatório consolidado de fechamentos em PDF"
          >
            <Download className="w-5 h-5" />
            Relatório em PDF
          </button>

          <button
            type="button"
            onClick={() => handleImprimirComprovante()}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm rounded-xl border border-slate-300 transition shadow-2xs hover:shadow-xs"
            title="Imprimir comprovante do fechamento de caixa mais recente ou selecionado"
          >
            <Printer className="w-5 h-5 text-emerald-600" />
            Imprimir Comprovante
          </button>

          <button
            onClick={() => {
              setFechamentoParaEditar(null);
              setIsModalNovoFechamento(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition shadow-sm hover:shadow-md"
          >
            <Plus className="w-5 h-5" />
            Registrar Novo Fechamento
          </button>
        </div>
      </div>

      {/* Cards de Métricas Operacionais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Fechamentos Registrados</span>
            <div className="p-2 bg-slate-100 text-slate-700 rounded-lg">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {fechamentos.length}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {totalLitrosGeral.toFixed(1)} L em combustíveis apurados
          </span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Vendas das Bombas (Esperado)</span>
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg">
              <Fuel className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-700 mt-2">
            {formatarMoeda(totalVendasBombasGeral)}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Apurado nos encerrantes dos bicos
          </span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Total Recolhido Informado</span>
            <div className="p-2 bg-blue-50 text-blue-700 rounded-lg">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-blue-700 mt-2">
            {formatarMoeda(totalRecolhidoGeral)}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Pix, Cartões, Notas, Depósitos e Despesas
          </span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Total de Faltas Apuradas</span>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-red-600 mt-2">
            {formatarMoeda(totalFaltasGeral)}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {fechamentos.filter((f) => f.tipoDiferenca === 'FALTA').length} fechamentos com falta
          </span>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row gap-3 items-center justify-between print:hidden">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por operador, caixa, conferente ou data..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={filtroTurno}
            onChange={(e) => setFiltroTurno(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="TODOS">Todos os Turnos</option>
            <option value="Manhã">Turno 1 — Manhã</option>
            <option value="Tarde">Turno 2 — Tarde</option>
            <option value="Turno 3">Turno 3 — Noite/Madrugada (Todos)</option>
            <option value="Turno 3 - Parte 1">Turno 3 — Parte 1 (22h - 00h)</option>
            <option value="Turno 3 - Parte 2">Turno 3 — Parte 2 (00h - 07h24)</option>
            <option value="Horista">Turno Horista</option>
            <option value="ADM">Turno ADM — Administrativo</option>
          </select>

          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value as any)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="TODOS">Todos os Resultados</option>
            <option value="SEM_DIFERENCA">Caixa Batido</option>
            <option value="FALTA">Com Falta</option>
            <option value="SOBRA">Com Sobra</option>
          </select>
        </div>
      </div>

      {/* Painel Dinâmico de Bicos em Ordem Crescente */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h3 className="text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
            <Fuel className="w-4 h-4 text-emerald-600" />
            Bicos da Pista em Ordem Crescente ({bicosOrdenadosDinamicos.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Atualização automática conforme os fechamentos e preços cadastrados
          </span>
        </div>

        {bicosOrdenadosDinamicos.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
            Nenhum bico cadastrado ainda. Ao abrir um novo fechamento você pode inicializar os bicos padrão ou cadastrá-los na configuração do posto.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {bicosOrdenadosDinamicos.map((bico) => (
              <div
                key={bico.id}
                className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900">
                    Bico {String(bico.numero).padStart(2, '0')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Lado {bico.lado}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-slate-700 truncate" title={bico.produto}>
                  {bico.produto}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5 border-t border-slate-200">
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatarPrecoLitro(bico.precoEfetivo, 2)}/L
                  </span>
                  <span className="font-mono" title="Encerrante atual">
                    {bico.encerranteAtual > 0 ? `${bico.encerranteAtual.toFixed(1)} L` : '0,0 L'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tabela do Histórico de Fechamentos */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden print:hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="font-bold text-slate-800 text-xs uppercase flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-600" />
            Histórico Detalhado de Fechamentos Realizados ({fechamentosFiltrados.length})
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-[11px] text-slate-400">
              Marque 2 ou mais fechamentos para juntar e ver sobra/falta do conjunto
            </span>
            {totalArquivados > 0 && (
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer min-h-[32px]">
                <input
                  type="checkbox"
                  checked={mostrarArquivados}
                  onChange={(e) => setMostrarArquivados(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                Mostrar arquivados de junção ({totalArquivados})
              </label>
            )}
          </div>
        </div>

        {idsSelecionadosJuntar.length > 0 && (
          <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-900">
              {idsSelecionadosJuntar.length} fechamento(s) selecionado(s) para juntar
              {idsSelecionadosJuntar.length < 2 ? ' — marque pelo menos mais um' : ''}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIdsSelecionadosJuntar([])}
                className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Limpar seleção
              </button>
              <button
                type="button"
                disabled={idsSelecionadosJuntar.length < 2}
                onClick={() => setIsModalJuntados(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold"
              >
                <Layers className="w-4 h-4" />
                Juntar fechamentos
              </button>
            </div>
          </div>
        )}

        {/* Visão Mobile Adaptada em Cards Touch */}
        <div className="md:hidden divide-y divide-slate-200">
          {fechamentosFiltrados.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              <Fuel className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              Nenhum fechamento de caixa encontrado com os filtros aplicados.
            </div>
          ) : (
            fechamentosFiltrados.map((f) => {
              const rec = f.recolhimento;
              return (
                <div key={`mob-${f.id}`} className="p-4 space-y-3 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={idsSelecionadosJuntar.includes(f.id)}
                        disabled={fechamentoEstaArquivado(f) || Boolean(f.juncaoDefinitiva)}
                        onChange={(e) => alternarSelecaoJuntar(f.id, e.target.checked)}
                        className="mt-1 w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 shrink-0 disabled:opacity-40"
                        aria-label={`Selecionar fechamento de ${f.data} ${f.turno} para juntar`}
                      />
                      <span>
                        <span className="block text-[10px] font-bold uppercase text-emerald-700">
                          Juntar
                        </span>
                        <span className="block font-bold text-sm text-slate-900">{f.funcionarioNome}</span>
                        {f.juncaoDefinitiva && (
                          <span className="inline-flex mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                            Junção definitiva
                          </span>
                        )}
                        {fechamentoEstaArquivado(f) && (
                          <span className="inline-flex mt-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                            Arquivado — juntado
                          </span>
                        )}
                      </span>
                    </label>
                    <div className="text-xs text-slate-500 text-right">
                      <div>{f.data}</div>
                      <div>{f.turno}</div>
                      <div className="font-mono text-slate-600">{f.caixaId}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        f.tipoDiferenca === 'FALTA'
                          ? 'bg-red-100 text-red-800'
                          : f.tipoDiferenca === 'SOBRA'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {f.tipoDiferenca === 'SEM_DIFERENCA' ? 'BATIDO' : f.tipoDiferenca}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-xl text-center border border-slate-100">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">Vendas</div>
                      <div className="font-bold font-mono text-xs text-slate-900 mt-0.5">
                        {formatarMoeda(f.totalConferido)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">Recolhido</div>
                      <div className="font-bold font-mono text-xs text-blue-700 mt-0.5">
                        {formatarMoeda(f.totalInformado)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">Diferença</div>
                      <div
                        className={`font-bold font-mono text-xs mt-0.5 ${
                          f.diferenca < -0.01
                            ? 'text-red-600'
                            : f.diferenca > 0.01
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {formatarMoeda(f.diferenca)}
                      </div>
                    </div>
                  </div>

                  {rec && (
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>Pix: {formatarMoeda(rec.pix + rec.pixCnpj)}</span>
                      <span>•</span>
                      <span>Cartão: {formatarMoeda(rec.cartao)}</span>
                      <span>•</span>
                      <span>Nota/Espécie: {formatarMoeda(rec.nota)}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => exportarFechamentoCaixaPDF(f)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleImprimirComprovante(f)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5 text-emerald-600" />
                      Imprimir
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirDetalhes(f)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Detalhes
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditarFechamento(f)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Alterar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExcluirFechamento(f)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                    {f.tipoDiferenca === 'FALTA' && (
                      <button
                        type="button"
                        onClick={() => abrirOcorrenciaParaFechamento(f)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Rateio de Falta
                      </button>
                    )}
                    {f.juncaoDefinitiva && (
                      <button
                        type="button"
                        onClick={() => setFechamentoParaDesfazerJuncao(f)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Desfazer junção
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tabela do Histórico para Tablet e Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50/70 text-slate-700 font-bold uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-3 text-center">Juntar</th>
                <th className="px-5 py-3">Data / Turno</th>
                <th className="px-5 py-3">Operador / Ponto</th>
                <th className="px-5 py-3 text-right">Vendas Bombas (R$)</th>
                <th className="px-5 py-3 text-right">Recolhimento (R$)</th>
                <th className="px-5 py-3 text-right">Diferença</th>
                <th className="px-5 py-3 text-center">Situação</th>
                <th className="px-5 py-3 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {fechamentosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    <Fuel className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    Nenhum fechamento de caixa encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                fechamentosFiltrados.map((f) => {
                  const hasEncerrantes = f.encerrantesBicos && f.encerrantesBicos.length > 0;
                  const rec = f.recolhimento;

                  return (
                    <tr key={f.id} className="hover:bg-slate-50 transition">
                      <td className="px-3 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={idsSelecionadosJuntar.includes(f.id)}
                          disabled={fechamentoEstaArquivado(f) || Boolean(f.juncaoDefinitiva)}
                          onChange={(e) => alternarSelecaoJuntar(f.id, e.target.checked)}
                          className="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer disabled:opacity-40"
                          aria-label={`Selecionar fechamento de ${f.data} ${f.turno} para juntar`}
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{f.data}</div>
                        <div className="text-[11px] text-slate-400">{f.turno}</div>
                        {f.juncaoDefinitiva && (
                          <span className="inline-flex mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                            Junção definitiva
                          </span>
                        )}
                        {fechamentoEstaArquivado(f) && (
                          <span className="inline-flex mt-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                            Arquivado — juntado
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{f.funcionarioNome}</div>
                        <div className="text-[11px] text-slate-400">{f.caixaId}</div>
                      </td>

                      <td className="px-5 py-3.5 text-right font-mono font-bold text-slate-900">
                        {formatarMoeda(f.totalConferido)}
                        {f.totalLitrosBicos ? (
                          <div className="text-[10px] text-slate-400 font-normal">
                            {f.totalLitrosBicos.toFixed(1)} L em {f.encerrantesBicos?.length || 0} bicos
                          </div>
                        ) : null}
                      </td>

                      <td className="px-5 py-3.5 text-right font-mono font-bold text-blue-700">
                        {formatarMoeda(f.totalInformado)}
                        {rec ? (
                          <div className="text-[10px] text-slate-400 font-normal flex items-center justify-end gap-1">
                            <span>Pix: {formatarMoeda(rec.pix + rec.pixCnpj)}</span>
                            <span>•</span>
                            <span>Cartão: {formatarMoeda(rec.cartao)}</span>
                          </div>
                        ) : null}
                      </td>

                      <td className="px-5 py-3.5 text-right font-mono font-bold">
                        <span
                          className={
                            f.diferenca < -0.01
                              ? 'text-red-600'
                              : f.diferenca > 0.01
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }
                        >
                          {formatarMoeda(f.diferenca)}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            f.tipoDiferenca === 'FALTA'
                              ? 'bg-red-100 text-red-800'
                              : f.tipoDiferenca === 'SOBRA'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {f.tipoDiferenca === 'SEM_DIFERENCA' ? 'BATIDO' : f.tipoDiferenca}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => exportarFechamentoCaixaPDF(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold transition shadow-2xs"
                            title="Exportar fechamento oficial em PDF formatado"
                          >
                            <Download className="w-3.5 h-3.5 text-teal-600" />
                            PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => handleImprimirComprovante(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold transition shadow-2xs"
                            title="Imprimir comprovante deste fechamento"
                          >
                            <Printer className="w-3.5 h-3.5 text-emerald-600" />
                            Imprimir
                          </button>

                          <button
                            type="button"
                            onClick={() => abrirDetalhes(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition"
                            title="Ver espelho e detalhes do fechamento"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Detalhes
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEditarFechamento(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold transition"
                            title="Alterar este fechamento de caixa"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Alterar
                          </button>

                          <button
                            type="button"
                            onClick={() => handleExcluirFechamento(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold transition"
                            title="Excluir este fechamento de caixa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir
                          </button>

                          {f.tipoDiferenca === 'FALTA' && (
                            <button
                              type="button"
                              onClick={() => abrirOcorrenciaParaFechamento(f)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-semibold transition"
                              title="Abrir ocorrência de rateio de falta"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                              Ocorrência
                            </button>
                          )}
                          {f.juncaoDefinitiva && (
                            <button
                              type="button"
                              onClick={() => setFechamentoParaDesfazerJuncao(f)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold transition"
                              title="Desfazer junção definitiva e restaurar os originais"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              Desfazer junção
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Fechamentos Juntados (visão combinada) */}
      <ModalFechamentosJuntados
        isOpen={isModalJuntados}
        fechamentos={fechamentosSelecionadosJuntar}
        onClose={() => setIsModalJuntados(false)}
        onSalvarDefinitiva={handleSalvarJuncaoDefinitiva}
      />

      {/* Modal Novo / Alterar Fechamento */}
      <ModalNovoFechamento
        isOpen={isModalNovoFechamento}
        onClose={() => {
          setIsModalNovoFechamento(false);
          setFechamentoParaEditar(null);
        }}
        bicos={bicos}
        tanques={tanques}
        funcionarios={funcionarios}
        escalas={escalas}
        fechamentos={fechamentosAtivos}
        postoId={postoId}
        userProfile={userProfile}
        fechamentoParaEditar={fechamentoParaEditar}
        onFechamentoSalvo={handleFechamentoSalvo}
        onReload={onReload}
      />

      {/* Modal Detalhes e Comprovante do Fechamento */}
      <ModalDetalhesFechamento
        isOpen={isModalDetalhes}
        fechamento={fechamentoDetalhesAtual}
        autoPrint={autoPrintModal}
        onClose={() => {
          setIsModalDetalhes(false);
          setAutoPrintModal(false);
          setSelectedFechamento(null);
        }}
        onAbrirOcorrencia={abrirOcorrenciaParaFechamento}
      />

      {/* Modal Confirmação de Desfazer Junção Definitiva */}
      {fechamentoParaDesfazerJuncao && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Desfazer junção definitiva?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Os fechamentos originais (
                  {(fechamentoParaDesfazerJuncao.juncaoOrigemRotulos || []).join(' + ')})
                  voltam para a lista e o fechamento juntado é removido. Nada dos originais
                  foi apagado.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={desfazendoJuncao}
                onClick={() => setFechamentoParaDesfazerJuncao(null)}
                className="min-h-[40px] px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={desfazendoJuncao}
                onClick={confirmarDesfazerJuncao}
                className="min-h-[40px] px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold disabled:opacity-50"
              >
                {desfazendoJuncao ? 'Desfazendo...' : 'Confirmar e desfazer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirmação de Exclusão de Fechamento */}
      {fechamentoParaExcluir && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Excluir Fechamento de Caixa?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Confirma a exclusão do fechamento de{' '}
                  <strong>{fechamentoParaExcluir.data.split('-').reverse().join('/')}</strong> ({fechamentoParaExcluir.turno})?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={excluindoFechamento}
                onClick={() => setFechamentoParaExcluir(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={excluindoFechamento}
                onClick={confirmarExclusaoFechamento}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold disabled:opacity-50"
              >
                {excluindoFechamento ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ocorrência de Falta */}
      {isModalOcorrencia && selectedFechamento && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in">
            <h3 className="text-base font-bold text-red-600 mb-1 flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              Abertura de Ocorrência de Falta de Caixa
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Diferença apurada: <strong className="text-red-700">{formatarMoeda(Math.abs(selectedFechamento.diferenca))}</strong>.
              Consulte os frentistas escalados no turno para formalizar a apuração ou rateio operacional.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Funcionários Escalados no Turno ({escaladosNoPeriodo.length})
                </label>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 max-h-36 overflow-y-auto space-y-1.5">
                  {escaladosNoPeriodo.length === 0 ? (
                    <div className="text-xs text-slate-400 italic">
                      Nenhum colaborador registrado na escala deste turno.
                    </div>
                  ) : (
                    escaladosNoPeriodo.map((f) => (
                      <label key={f.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={participantesSelecionados.includes(f.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setParticipantesSelecionados((prev) => [...prev, f.id]);
                            } else {
                              setParticipantesSelecionados((prev) => prev.filter((id) => id !== f.id));
                            }
                          }}
                          className="rounded text-red-600 focus:ring-red-500"
                        />
                        <span>
                          {f.nome} ({f.cargo})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Regra de Distribuição da Falta
                </label>
                <select
                  value={regraDistribuicao}
                  onChange={(e) => setRegraDistribuicao(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="SOMENTE_RESPONSAVEL">Somente Responsável do Caixa ({selectedFechamento.funcionarioNome})</option>
                  <option value="DIVISAO_IGUALITARIA">Divisão Igualitária entre Selecionados</option>
                  <option value="PARTICIPANTES_SELECIONADOS">Participantes Selecionados com Análise</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Observações da Ocorrência
                </label>
                <textarea
                  rows={2}
                  value={obsOcorrencia}
                  onChange={(e) => setObsOcorrencia(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  placeholder="Relato dos fatos, verificação de conferência, etc."
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOcorrencia(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50"
                >
                  Pular / Cancelar
                </button>
                <button
                  type="button"
                  disabled={salvandoOcorrencia}
                  onClick={handleSalvarOcorrencia}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition disabled:opacity-50"
                >
                  {salvandoOcorrencia ? 'Gravando...' : 'Registrar Ocorrência'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
