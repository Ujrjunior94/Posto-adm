import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BalancoMensal,
  FechamentoCaixa,
  LancamentoDiarioBalancoMensal,
  LMCRegistro,
  Tanque,
} from '../../types';
import {
  PostoSubcollectionRepository,
  registrarAuditoria,
} from '../../repositories/firestoreRepository';
import { useAuth } from '../../contexts/AuthContext';
import { obterCoresCombustivel } from '../../utils/fuelColors';
import { formatarDataBR, formatarLitros } from '../../utils/pdfGenerator';
import {
  COMBUSTIVEIS_CANONICOS,
  LinhaBalanco,
  calcularDiaBalanco,
  calcularPeriodoBalanco,
  estoquesDoBalanco,
  dataNoPeriodo,
  estoquesPreservadosBalanco,
  itensPreservadosLancamentoBalanco,
  montarPeriodosBalanco,
  normalizarCombustivelBalanco,
  normalizarDataIsoBalanco,
  parseNumeroTextoBalanco,
  proximoDiaLancamentoBalanco,
  somarDiasIso,
  somarEstoqueTanques,
  sugestaoAutomaticaDoDia,
  validarBalancoMensal,
  validarLancamentoDiarioBalanco,
} from './balancoMensalCalculos';
import {
  gerarImagemRelatorioDiarioBalanco,
  gerarPdfPeriodoBalanco,
} from './balancoMensalRelatorios';
import {
  AlertTriangle,
  CalendarDays,
  ClipboardList,
  FileText,
  ImageDown,
  Info,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';

const repoBalancos = new PostoSubcollectionRepository<BalancoMensal>(
  'balancosMensais'
);
const repoLancamentos =
  new PostoSubcollectionRepository<LancamentoDiarioBalancoMensal>(
    'balancoLancamentosDiarios'
  );

interface BalancoMensalViewProps {
  tanques: Tanque[];
  /** Fechamentos ativos (originais de junção definitiva já fora). */
  fechamentos: FechamentoCaixa[];
  registrosLMC: LMCRegistro[];
  postoNome: string;
  onReload?: () => void;
}

/** Hoje no fuso do aparelho (YYYY-MM-DD), sem virar o dia pelo UTC. */
function hojeLocalIso(): string {
  const agora = new Date();
  const mm = String(agora.getMonth() + 1).padStart(2, '0');
  const dd = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mm}-${dd}`;
}

/**
 * Aceita "12345,67", "12.345,67", "12345.67" e total agrupado com
 * ponto de milhar ("51.899" = 51899 litros); vazio/inválido = null.
 */
const parseNumeroTexto = parseNumeroTextoBalanco;

function numeroParaTexto(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '';
  return String(Math.round(valor * 100) / 100).replace('.', ',');
}

function fmtLitrosOuSemMedicao(valor: number | null): string {
  return valor === null ? 'sem medição' : formatarLitros(valor);
}

function fmtDiferenca(linha: LinhaBalanco): string {
  if (linha.diferenca === null) return 'sem medição';
  const sinal = linha.diferenca > 0 ? '+' : '';
  const rotulo =
    linha.situacao === 'SOBRA'
      ? 'Sobra '
      : linha.situacao === 'FALTA'
      ? 'Falta '
      : '';
  return `${rotulo}${sinal}${formatarLitros(linha.diferenca)}`;
}

function fmtPercentual(percentual: number | null): string {
  if (percentual === null) return '—';
  const sinal = percentual > 0 ? '+' : '';
  return `${sinal}${percentual.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function classeDiferenca(linha: LinhaBalanco): string {
  if (linha.situacao === 'SOBRA') return 'text-emerald-700';
  if (linha.situacao === 'FALTA') return 'text-red-700';
  return 'text-slate-600';
}

type ConfirmacaoPendente =
  | { tipo: 'DESBLOQUEAR'; balanco: BalancoMensal }
  | { tipo: 'EXCLUIR'; balanco: BalancoMensal }
  | { tipo: 'EXCLUIR_LANCAMENTO'; lancamento: LancamentoDiarioBalancoMensal }
  | { tipo: 'PREENCHER_AUTOMATICO' };

export const BalancoMensalView: React.FC<BalancoMensalViewProps> = ({
  tanques,
  fechamentos,
  registrosLMC,
  postoNome,
  onReload,
}) => {
  const { postoId, userProfile } = useAuth();
  const hojeIso = hojeLocalIso();

  const [balancos, setBalancos] = useState<BalancoMensal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarregar, setErroCarregar] = useState('');
  const [periodoIdSelecionado, setPeriodoIdSelecionado] = useState<string | null>(
    null
  );
  const [msgSucesso, setMsgSucesso] = useState('');
  const [msgErro, setMsgErro] = useState('');

  // Estoque atual de conferência (período em aberto): editável na tela,
  // pré-preenchido pelos tanques, NÃO é salvo no balanço.
  const [estoquesAtuaisTexto, setEstoquesAtuaisTexto] = useState<
    Record<string, string>
  >({});
  const conferenciaEditadaRef = useRef(false);

  const [diaRelatorio, setDiaRelatorio] = useState('');
  const [gerandoImagem, setGerandoImagem] = useState(false);

  // Formulário de novo balanço / correção desbloqueada
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<BalancoMensal | null>(null);
  const [formData, setFormData] = useState(hojeIso);
  const [formEstoques, setFormEstoques] = useState<Record<string, string>>({});
  const [formResponsavel, setFormResponsavel] = useState('');
  const [formObservacoes, setFormObservacoes] = useState('');
  const [erroForm, setErroForm] = useState('');
  const [salvando, setSalvando] = useState(false);

  const [lancamentos, setLancamentos] = useState<
    LancamentoDiarioBalancoMensal[]
  >([]);
  const [lancData, setLancData] = useState('');
  const [lancCompras, setLancCompras] = useState<Record<string, string>>({});
  const [lancVendas, setLancVendas] = useState<Record<string, string>>({});
  const [lancObservacoes, setLancObservacoes] = useState('');
  const [erroLancamento, setErroLancamento] = useState('');
  const [salvandoLancamento, setSalvandoLancamento] = useState(false);

  const [confirmacao, setConfirmacao] = useState<ConfirmacaoPendente | null>(null);
  const [processandoConfirmacao, setProcessandoConfirmacao] = useState(false);

  const exibirSucesso = (msg: string) => {
    setMsgErro('');
    setMsgSucesso(msg);
    window.setTimeout(() => setMsgSucesso(''), 5000);
  };
  const exibirErro = (msg: string) => {
    setMsgSucesso('');
    setMsgErro(msg);
  };

  // Assinatura local da coleção de balanços (padrão do LMCView)
  useEffect(() => {
    setCarregando(true);
    const unsub = repoBalancos.subscribe(
      postoId,
      (items) => {
        setBalancos(items);
        setErroCarregar('');
        setCarregando(false);
      },
      () => {
        setErroCarregar(
          'Não foi possível carregar os balanços salvos. Confira a conexão e tente de novo.'
        );
        setCarregando(false);
      }
    );
    return () => unsub();
  }, [postoId]);

  useEffect(() => {
    const unsub = repoLancamentos.subscribe(
      postoId,
      (items) => setLancamentos(items),
      () =>
        exibirErro(
          'Não foi possível carregar os lançamentos diários de compras/vendas.'
        )
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postoId]);

  const periodos = useMemo(
    () => montarPeriodosBalanco(balancos, hojeIso),
    [balancos, hojeIso]
  );
  const periodo = useMemo(() => {
    if (periodos.length === 0) return null;
    return (
      periodos.find((p) => p.id === periodoIdSelecionado) ||
      periodos[periodos.length - 1]
    );
  }, [periodos, periodoIdSelecionado]);

  const estoqueTanques = useMemo(() => somarEstoqueTanques(tanques), [tanques]);

  // Ao trocar de período, a conferência volta ao nível dos tanques.
  useEffect(() => {
    conferenciaEditadaRef.current = false;
    setDiaRelatorio('');
  }, [periodo?.id]);

  useEffect(() => {
    if (!periodo || periodo.fechado || conferenciaEditadaRef.current) return;
    const textos: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      textos[produto] = numeroParaTexto(estoqueTanques.porProduto[produto]);
    });
    setEstoquesAtuaisTexto(textos);
  }, [periodo, estoqueTanques]);

  // Dia do relatório diário: último dia do período por padrão.
  const diaRelatorioEfetivo = useMemo(() => {
    if (!periodo) return '';
    if (
      diaRelatorio &&
      diaRelatorio > periodo.inicio &&
      diaRelatorio <= periodo.fim
    ) {
      return diaRelatorio;
    }
    return periodo.fim > periodo.inicio ? periodo.fim : '';
  }, [periodo, diaRelatorio]);

  const estoquesAtuaisInformados = useMemo(() => {
    const informados: Record<string, number | null> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      informados[produto] = parseNumeroTexto(estoquesAtuaisTexto[produto] || '');
    });
    return informados;
  }, [estoquesAtuaisTexto]);

  const resultado = useMemo(() => {
    if (!periodo) return null;
    return calcularPeriodoBalanco(periodo, lancamentos, {
      estoquesAtuaisInformados,
      tanques,
    });
  }, [periodo, lancamentos, estoquesAtuaisInformados, tanques]);

  const resultadoDia = useMemo(() => {
    if (!periodo || !diaRelatorioEfetivo) return null;
    // Estoque atual/diferença só no último dia do período, que é quando
    // existe medição (balanço seguinte ou conferência de hoje).
    let estoquesAtuais: Record<string, number | null> | undefined;
    if (diaRelatorioEfetivo === periodo.fim) {
      estoquesAtuais = periodo.fechado
        ? estoquesDoBalanco(periodo.balancoFinal)
        : estoquesAtuaisInformados;
    }
    return calcularDiaBalanco(
      periodo,
      diaRelatorioEfetivo,
      lancamentos,
      estoquesAtuais
    );
  }, [periodo, diaRelatorioEfetivo, lancamentos, estoquesAtuaisInformados]);

  const abrirNovoBalanco = () => {
    const textos: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      textos[produto] = numeroParaTexto(estoqueTanques.porProduto[produto]);
    });
    setEditando(null);
    setFormData(hojeIso);
    setFormEstoques(textos);
    setFormResponsavel(userProfile?.nome || '');
    setFormObservacoes('');
    setErroForm('');
    setFormAberto(true);
  };

  const abrirCorrecao = (balanco: BalancoMensal) => {
    const estoques = estoquesDoBalanco(balanco);
    const textos: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      textos[produto] = numeroParaTexto(estoques[produto]);
    });
    setEditando(balanco);
    setFormData(balanco.data);
    setFormEstoques(textos);
    setFormResponsavel(balanco.responsavelNome || userProfile?.nome || '');
    setFormObservacoes(balanco.observacoes || '');
    setErroForm('');
    setFormAberto(true);
  };

  const auditar = (
    acao: 'CREATE' | 'UPDATE' | 'DELETE',
    entidadeId: string,
    dadosAnteriores: Record<string, unknown> | null,
    dadosNovos: Record<string, unknown> | null
  ) =>
    registrarAuditoria(
      postoId,
      userProfile?.uid || 'anon',
      userProfile?.nome || 'Operador',
      'BALANCO_MENSAL',
      'BalancoMensal',
      entidadeId,
      acao,
      dadosAnteriores,
      dadosNovos
    );


  const lancamentosDoPeriodo = useMemo(() => {
    if (!periodo) return [];
    return lancamentos
      .filter((l) => dataNoPeriodo(l.data, periodo.inicio, periodo.fim))
      .sort((a, b) =>
        normalizarDataIsoBalanco(b.data).localeCompare(
          normalizarDataIsoBalanco(a.data)
        )
      );
  }, [lancamentos, periodo]);

  const lancDataEfetiva = lancData || diaRelatorioEfetivo || hojeIso;

  const preencherFormLancamento = (
    lancamento: LancamentoDiarioBalancoMensal
  ) => {
    const compras: Record<string, string> = {};
    const vendas: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      const item = lancamento.itens.find((i) => i.produto === produto);
      compras[produto] = numeroParaTexto(item?.comprasLitros ?? 0);
      vendas[produto] = numeroParaTexto(item?.vendasLitros ?? 0);
    });
    setLancData(lancamento.data);
    setLancCompras(compras);
    setLancVendas(vendas);
    setLancObservacoes(lancamento.observacoes || '');
    setErroLancamento('');
  };

  const novoLancamento = () => {
    const compras: Record<string, string> = {};
    const vendas: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      compras[produto] = '0';
      vendas[produto] = '0';
    });
    setLancData(diaRelatorioEfetivo || hojeIso);
    setLancCompras(compras);
    setLancVendas(vendas);
    setLancObservacoes('');
    setErroLancamento('');
  };

  const aplicarSugestaoAutomatica = () => {
    const sugestao = sugestaoAutomaticaDoDia(
      lancDataEfetiva,
      registrosLMC,
      fechamentos
    );
    const compras: Record<string, string> = {};
    const vendas: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      compras[produto] = numeroParaTexto(sugestao.comprasPorProduto[produto] ?? 0);
      vendas[produto] = numeroParaTexto(sugestao.vendasPorProduto[produto] ?? 0);
    });
    setLancData(lancDataEfetiva);
    setLancCompras(compras);
    setLancVendas(vendas);
    setErroLancamento('');
    exibirSucesso(
      'Valores automáticos preenchidos para conferir. Confira e toque em Salvar lançamento — nada foi salvo ainda.'
    );
  };

  const salvarLancamento = async () => {
    if (!periodo) return;
    const itens = COMBUSTIVEIS_CANONICOS.map((produto) => ({
      produto,
      comprasLitros: parseNumeroTexto(lancCompras[produto] || '') as number,
      vendasLitros: parseNumeroTexto(lancVendas[produto] || '') as number,
    }));
    const erros = validarLancamentoDiarioBalanco(
      { data: lancDataEfetiva, itens },
      periodo,
      hojeIso
    );
    if (erros.length > 0) {
      setErroLancamento(erros.join(' '));
      return;
    }
    const existente = lancamentos.find((l) => l.data === lancDataEfetiva);
    const agora = new Date().toISOString();
    const lancamento: LancamentoDiarioBalancoMensal = {
      id: existente?.id || `lancamento-${lancDataEfetiva}`,
      postoId,
      data: lancDataEfetiva,
      // Preserva itens antigos fora da tela (ex.: Diesel S500 já
      // lançado) para salvar de novo não apagar dado gravado.
      itens: [...itens, ...itensPreservadosLancamentoBalanco(existente)],
      responsavelNome: userProfile?.nome || undefined,
      observacoes: lancObservacoes.trim() || undefined,
      criadoEm: existente?.criadoEm || agora,
      atualizadoEm: agora,
    };
    setSalvandoLancamento(true);
    setErroLancamento('');
    try {
      await repoLancamentos.save(postoId, lancamento);
      await auditar(
        existente ? 'UPDATE' : 'CREATE',
        lancamento.id,
        existente
          ? (existente as unknown as Record<string, unknown>)
          : null,
        lancamento as unknown as Record<string, unknown>
      );
      // Lançamento em sequência: passa para o próximo dia com as
      // células limpas. Se o próximo dia já foi lançado, carrega os
      // valores dele em vez de limpar (para não sobrescrever sem ver).
      const proximoDia = proximoDiaLancamentoBalanco(
        lancamento.data,
        periodo,
        hojeIso
      );
      if (proximoDia) {
        const existenteProximo = lancamentos.find(
          (l) => l.data === proximoDia
        );
        if (existenteProximo) {
          preencherFormLancamento(existenteProximo);
          exibirSucesso(
            `Compras e vendas de ${formatarDataBR(lancamento.data)} salvas. ` +
              `${formatarDataBR(proximoDia)} já tinha lançamento — valores carregados para conferir.`
          );
        } else {
          const comprasLimpas: Record<string, string> = {};
          const vendasLimpas: Record<string, string> = {};
          COMBUSTIVEIS_CANONICOS.forEach((produto) => {
            comprasLimpas[produto] = '0';
            vendasLimpas[produto] = '0';
          });
          setLancData(proximoDia);
          setLancCompras(comprasLimpas);
          setLancVendas(vendasLimpas);
          setLancObservacoes('');
          exibirSucesso(
            `Compras e vendas de ${formatarDataBR(lancamento.data)} salvas. ` +
              `Próximo dia: ${formatarDataBR(proximoDia)}, campos limpos.`
          );
        }
      } else {
        exibirSucesso(
          `Compras e vendas de ${formatarDataBR(lancamento.data)} salvas no balanço. ` +
            'Não há próximo dia neste período para lançar.'
        );
      }
      onReload?.();
    } catch {
      setErroLancamento(
        'Não foi possível salvar o lançamento. Confira a conexão e tente de novo.'
      );
    } finally {
      setSalvandoLancamento(false);
    }
  };

  const confirmarAcaoPendente = async () => {
    if (!confirmacao) return;
    setProcessandoConfirmacao(true);
    try {
      if (confirmacao.tipo === 'PREENCHER_AUTOMATICO') {
        setConfirmacao(null);
        aplicarSugestaoAutomatica();
        return;
      }
      if (confirmacao.tipo === 'EXCLUIR_LANCAMENTO') {
        const { lancamento } = confirmacao;
        await repoLancamentos.delete(postoId, lancamento.id);
        await auditar(
          'DELETE',
          lancamento.id,
          lancamento as unknown as Record<string, unknown>,
          null
        );
        setConfirmacao(null);
        exibirSucesso(
          `Lançamento de ${formatarDataBR(lancamento.data)} excluído. O período foi recalculado.`
        );
        onReload?.();
        return;
      }
      const { tipo, balanco } = confirmacao;
      if (tipo === 'DESBLOQUEAR') {
        // O desbloqueio em si fica registrado na auditoria, mesmo se a
        // pessoa desistir da correção depois.
        await auditar('UPDATE', balanco.id, null, {
          acao: 'DESBLOQUEIO_PARA_CORRECAO',
          data: balanco.data,
        });
        setConfirmacao(null);
        abrirCorrecao(balanco);
      } else {
        await repoBalancos.delete(postoId, balanco.id);
        await auditar(
          'DELETE',
          balanco.id,
          balanco as unknown as Record<string, unknown>,
          null
        );
        setConfirmacao(null);
        if (periodoIdSelecionado === balanco.id) {
          setPeriodoIdSelecionado(null);
        }
        exibirSucesso(
          `Balanço de ${formatarDataBR(balanco.data)} excluído. Os períodos foram recalculados.`
        );
        onReload?.();
      }
    } catch {
      exibirErro('Não foi possível concluir. Confira a conexão e tente de novo.');
    } finally {
      setProcessandoConfirmacao(false);
    }
  };

  const salvarBalanco = async (e: React.FormEvent) => {
    e.preventDefault();
    const estoques = COMBUSTIVEIS_CANONICOS.map((produto) => ({
      produto,
      litros: parseNumeroTexto(formEstoques[produto] || '') as number,
    }));
    const erros = validarBalancoMensal(
      { id: editando?.id, data: formData, estoques },
      balancos,
      hojeIso
    );
    if (erros.length > 0) {
      setErroForm(erros.join(' '));
      return;
    }

    const agora = new Date().toISOString();
    const balanco: BalancoMensal = {
      id: editando?.id || `balanco-${formData}-${Date.now()}`,
      postoId,
      data: formData,
      // Preserva estoques antigos fora da tela (ex.: Diesel S500).
      estoques: [...estoques, ...estoquesPreservadosBalanco(editando)],
      responsavelNome: formResponsavel.trim() || undefined,
      observacoes: formObservacoes.trim() || undefined,
      criadoEm: editando?.criadoEm || agora,
      atualizadoEm: agora,
    };

    setSalvando(true);
    setErroForm('');
    try {
      await repoBalancos.save(postoId, balanco);
      await auditar(
        editando ? 'UPDATE' : 'CREATE',
        balanco.id,
        editando
          ? (editando as unknown as Record<string, unknown>)
          : null,
        balanco as unknown as Record<string, unknown>
      );
      setFormAberto(false);
      setEditando(null);
      if (editando) {
        setPeriodoIdSelecionado(balanco.id);
      } else {
        // Ao registrar um balanço novo, mostrar o período que acabou
        // de FECHAR (com todas as compras/vendas agrupadas somadas),
        // e não pular direto para o período novo em aberto — que só
        // tem o último dia e passa a impressão de cálculo errado.
        // O período novo continua no seletor, para lançar os próximos
        // dias.
        const periodoQueFechou = [...periodos]
          .filter((p) => p.inicio < balanco.data)
          .sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
        setPeriodoIdSelecionado(periodoQueFechou?.id || balanco.id);
      }
      exibirSucesso(
        editando
          ? `Balanço de ${formatarDataBR(balanco.data)} corrigido e travado de novo.`
          : `Balanço de ${formatarDataBR(balanco.data)} salvo. O período anterior foi fechado com todas as compras e vendas somadas — é ele que está na tela. Um novo período começou nessa data e está no seletor de período.`
      );
      onReload?.();
    } catch {
      setErroForm('Não foi possível salvar o balanço. Confira a conexão e tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  const usarNivelDosTanques = () => {
    conferenciaEditadaRef.current = false;
    const textos: Record<string, string> = {};
    COMBUSTIVEIS_CANONICOS.forEach((produto) => {
      textos[produto] = numeroParaTexto(estoqueTanques.porProduto[produto]);
    });
    setEstoquesAtuaisTexto(textos);
  };

  const gerarBlobImagemDia = async (): Promise<Blob | null> => {
    if (!periodo || !resultadoDia) return null;
    return gerarImagemRelatorioDiarioBalanco({
      postoNome,
      periodo,
      resultadoDia,
    });
  };

  const baixarImagemDia = async () => {
    setGerandoImagem(true);
    try {
      const blob = await gerarBlobImagemDia();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `balanco-mensal-dia-${diaRelatorioEfetivo}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      exibirSucesso('Imagem do dia baixada.');
    } catch {
      exibirErro('Não foi possível gerar a imagem neste aparelho.');
    } finally {
      setGerandoImagem(false);
    }
  };

  const compartilharImagemDia = async () => {
    setGerandoImagem(true);
    try {
      const blob = await gerarBlobImagemDia();
      if (!blob) return;
      const arquivo = new File(
        [blob],
        `balanco-mensal-dia-${diaRelatorioEfetivo}.png`,
        { type: 'image/png' }
      );
      const navegador = navigator as Navigator & {
        canShare?: (dados: { files: File[] }) => boolean;
        share?: (dados: {
          files?: File[];
          title?: string;
          text?: string;
        }) => Promise<void>;
      };
      if (navegador.share && navegador.canShare?.({ files: [arquivo] })) {
        await navegador.share({
          files: [arquivo],
          title: `Balanço Mensal — ${formatarDataBR(diaRelatorioEfetivo)}`,
          text: `${postoNome} · Balanço Mensal do dia ${formatarDataBR(diaRelatorioEfetivo)}`,
        });
      } else {
        // Sem compartilhamento de arquivo neste aparelho: baixa a imagem
        // para a pessoa anexar no WhatsApp manualmente.
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = arquivo.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        exibirSucesso(
          'Este aparelho não compartilha imagem direto daqui: a imagem foi baixada, é só anexar no WhatsApp.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      exibirErro('Não foi possível compartilhar a imagem.');
    } finally {
      setGerandoImagem(false);
    }
  };

  const baixarPdfPeriodo = () => {
    if (!resultado) return;
    try {
      gerarPdfPeriodoBalanco({ postoNome, resultado });
      exibirSucesso('PDF do período gerado.');
    } catch {
      exibirErro('Não foi possível gerar o PDF neste aparelho.');
    }
  };

  const rotuloPeriodo = (p: (typeof periodos)[number]) =>
    p.fechado
      ? `${formatarDataBR(p.inicio)} → ${formatarDataBR(p.fim)} (fechado)`
      : `${formatarDataBR(p.inicio)} → hoje (em aberto)`;

  return (
    <div className="space-y-4">
      {msgSucesso && (
        <div className="bg-emerald-950 text-emerald-200 border border-emerald-700 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between shadow-md">
          <span>✓ {msgSucesso}</span>
          <button
            type="button"
            onClick={() => setMsgSucesso('')}
            className="text-emerald-400 hover:text-white cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {msgErro && (
        <div className="bg-red-50 text-red-900 border border-red-300 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{msgErro}</span>
          </div>
          <button
            type="button"
            onClick={() => setMsgErro('')}
            className="text-red-700 hover:text-red-900 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Balanço Mensal</h2>
            <p className="text-xs text-slate-500">
              Estoque medido na data do balanço da empresa, conferido com
              compras, vendas e estoque atual — parecido com o LMC, por período.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={abrirNovoBalanco}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs rounded-xl transition shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Registrar novo balanço
        </button>
      </div>

      {carregando && (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Carregando balanços salvos…
        </div>
      )}

      {!carregando && erroCarregar && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{erroCarregar}</span>
        </div>
      )}

      {!carregando && periodos.length === 0 && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">
            Nenhum balanço registrado ainda
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Registre a data do balanço da empresa e o estoque medido nos
            tanques nesse dia, por combustível. Esse estoque inicial fica{' '}
            <strong>travado</strong> até o próximo balanço. A partir dele, o
            você lança <strong>manualmente, todos os dias</strong>, as
            compras e vendas de cada combustível, e o app mostra a
            diferença para o estoque atual: sobra ou falta, igual ao LMC.
          </p>
          <button
            type="button"
            onClick={abrirNovoBalanco}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Registrar o primeiro balanço
          </button>
        </div>
      )}

      {periodo && resultado && (
        <>
          {/* Seletor de período + regra da conta */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label
                htmlFor="balanco-periodo"
                className="text-xs font-bold text-slate-700 shrink-0"
              >
                Período do balanço
              </label>
              <select
                id="balanco-periodo"
                value={periodo.id}
                onChange={(e) => setPeriodoIdSelecionado(e.target.value)}
                className="w-full sm:w-auto px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 bg-white"
              >
                {[...periodos].reverse().map((p) => (
                  <option key={p.id} value={p.id}>
                    {rotuloPeriodo(p)}
                  </option>
                ))}
              </select>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border w-fit ${
                  periodo.fechado
                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-teal-50 text-teal-800 border-teal-300'
                }`}
              >
                <Lock className="w-3 h-3" />
                Início travado em {formatarDataBR(periodo.inicio)}
                {periodo.fechado ? ' · período fechado' : ' · em aberto'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
              <span>
                Compras e vendas contam <strong>depois de {formatarDataBR(periodo.inicio)}</strong>{' '}
                até <strong>{formatarDataBR(periodo.fim)}</strong>, inclusive.
                Compras e vendas são <strong>lançadas manualmente por
                você, dia a dia</strong>, na seção abaixo — o app não puxa
                automático do LMC nem dos fechamentos. Dia sem lançamento
                entra como zero. Estoque esperado =
                inicial + compras − vendas; diferença = estoque atual −
                esperado.
              </span>
            </p>
          </div>

          {/* Resumo do período */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                Compras
              </p>
              <p className="text-[13px] sm:text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatarLitros(resultado.total.compras)}
              </p>
              <p className="text-[10px] text-slate-400">soma de {lancamentosDoPeriodo.length} dia(s) lançado(s)</p>
            </div>
            <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                Vendas
              </p>
              <p className="text-[13px] sm:text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatarLitros(resultado.total.vendas)}
              </p>
              <p className="text-[10px] text-slate-400">soma de {lancamentosDoPeriodo.length} dia(s) lançado(s)</p>
            </div>
            <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                Diferença
              </p>
              <p
                className={`text-[13px] sm:text-lg font-bold font-mono tabular-nums mt-1 ${classeDiferenca(resultado.total)}`}
              >
                {resultado.total.diferenca === null
                  ? 'sem medição'
                  : `${resultado.total.diferenca > 0 ? '+' : ''}${formatarLitros(resultado.total.diferenca)}`}
              </p>
              <p className="text-[10px] text-slate-400">
                {resultado.total.diferenca === null
                  ? 'informe o estoque atual'
                  : `${resultado.total.situacao === 'SOBRA' ? 'sobra' : resultado.total.situacao === 'FALTA' ? 'falta' : 'sem diferença'} · ${fmtPercentual(resultado.total.percentualSobreVendas)} das vendas`}
              </p>
            </div>
          </div>

          {/* Conferência do estoque atual (período em aberto) */}
          {!periodo.fechado && (
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900 text-sm">
                  Estoque atual medido (conferência)
                </h3>
                <button
                  type="button"
                  onClick={usarNivelDosTanques}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Usar nível dos tanques
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Pré-preenchido pela soma do nível atual dos tanques. Ajuste
                para a medição de agora se precisar. Isso é{' '}
                <strong>só conferência</strong>: não salva no balanço nem muda
                o estoque inicial travado. Campo em branco = sem medição
                (diferença não calculada).
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {COMBUSTIVEIS_CANONICOS.map((produto) => {
                  const cores = obterCoresCombustivel(produto);
                  const semTanque = estoqueTanques.porProduto[produto] === null;
                  return (
                    <label key={produto} className="block">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${cores.badge}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${cores.dot}`} />
                        {produto}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={estoquesAtuaisTexto[produto] || ''}
                        onChange={(e) => {
                          conferenciaEditadaRef.current = true;
                          setEstoquesAtuaisTexto((atual) => ({
                            ...atual,
                            [produto]: e.target.value,
                          }));
                        }}
                        placeholder={semTanque ? 'sem medição' : 'litros'}
                        className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-right"
                        aria-label={`Estoque atual de ${produto} em litros`}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tabela do período (celular: cards; sm+: tabela) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 pb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900 text-sm">
                {periodo.fechado
                  ? `Período ${formatarDataBR(periodo.inicio)} → ${formatarDataBR(periodo.fim)}`
                  : `Período desde ${formatarDataBR(periodo.inicio)} (em aberto)`}
              </h3>
              <button
                type="button"
                onClick={baixarPdfPeriodo}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] rounded-lg transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF do período
              </button>
            </div>

            <div className="sm:hidden divide-y divide-slate-100">
              {[...resultado.linhas, resultado.total].map((linha) => {
                const cores = obterCoresCombustivel(linha.produto);
                const ehTotal = linha.produto === 'Total';
                return (
                  <div
                    key={linha.produto}
                    className={`p-4 space-y-2 ${ehTotal ? 'bg-slate-100' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold border ${
                          ehTotal
                            ? 'bg-slate-900 text-white border-slate-900'
                            : cores.badge
                        }`}
                      >
                        {!ehTotal && (
                          <span className={`w-1.5 h-1.5 rounded-full ${cores.dot}`} />
                        )}
                        {linha.produto}
                      </span>
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${classeDiferenca(linha)}`}
                      >
                        {fmtDiferenca(linha)}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Inicial</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-800">
                          {fmtLitrosOuSemMedicao(linha.estoqueInicial)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Compras</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-800">
                          {formatarLitros(linha.compras)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Vendas</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-800">
                          {formatarLitros(linha.vendas)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Esperado</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-800">
                          {linha.estoqueEsperado === null
                            ? '—'
                            : formatarLitros(linha.estoqueEsperado)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Atual</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-800">
                          {fmtLitrosOuSemMedicao(linha.estoqueAtual)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Dif. % vendas</dt>
                        <dd
                          className={`font-mono tabular-nums font-semibold ${classeDiferenca(linha)}`}
                        >
                          {fmtPercentual(linha.percentualSobreVendas)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-left">
                    <th className="px-4 py-2.5 font-bold">Combustível</th>
                    <th className="px-3 py-2.5 font-bold text-right">Inicial</th>
                    <th className="px-3 py-2.5 font-bold text-right">Compras</th>
                    <th className="px-3 py-2.5 font-bold text-right">Vendas</th>
                    <th className="px-3 py-2.5 font-bold text-right">Esperado</th>
                    <th className="px-3 py-2.5 font-bold text-right">Atual</th>
                    <th className="px-3 py-2.5 font-bold text-right">Diferença</th>
                    <th className="px-4 py-2.5 font-bold text-right">% vendas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...resultado.linhas, resultado.total].map((linha) => {
                    const cores = obterCoresCombustivel(linha.produto);
                    const ehTotal = linha.produto === 'Total';
                    return (
                      <tr key={linha.produto} className={ehTotal ? 'bg-slate-100 font-bold' : ''}>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold border ${
                              ehTotal
                                ? 'bg-slate-900 text-white border-slate-900'
                                : cores.badge
                            }`}
                          >
                            {!ehTotal && (
                              <span className={`w-1.5 h-1.5 rounded-full ${cores.dot}`} />
                            )}
                            {linha.produto}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {fmtLitrosOuSemMedicao(linha.estoqueInicial)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatarLitros(linha.compras)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatarLitros(linha.vendas)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                          {linha.estoqueEsperado === null
                            ? '—'
                            : formatarLitros(linha.estoqueEsperado)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {fmtLitrosOuSemMedicao(linha.estoqueAtual)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold ${classeDiferenca(linha)}`}
                        >
                          {fmtDiferenca(linha)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums ${classeDiferenca(linha)}`}
                        >
                          {fmtPercentual(linha.percentualSobreVendas)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-4 pb-4 pt-2 text-[11px] text-slate-400">
              {periodo.fechado
                ? `Estoque atual = medição do balanço de ${formatarDataBR(periodo.fim)}.`
                : 'Estoque atual = medição informada na conferência acima (não fica salva no balanço).'}
            </p>
          </div>

          {/* Avisos de qualidade */}
          {resultado.avisos.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-1.5">
              <h3 className="font-bold text-amber-900 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Avisos de conferência
              </h3>
              {resultado.avisos.map((aviso) => (
                <p key={aviso} className="text-[11px] text-amber-900 leading-relaxed">
                  • {aviso}
                </p>
              ))}
              {resultado.diasSemLancamento.length > 0 &&
                resultado.diasSemLancamento.length <= 31 && (
                  <p className="text-[11px] text-amber-800">
                    Dias sem lançamento manual:{' '}
                    {resultado.diasSemLancamento
                      .map((d) => formatarDataBR(d))
                      .join(', ')}
                  </p>
                )}
            </div>
          )}

          {/* Lançamento diário manual de compras e vendas */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900 text-sm">
                Compras e vendas do dia (manual)
              </h3>
              <button
                type="button"
                onClick={novoLancamento}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo dia
              </button>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Lance <strong>todos os dias</strong> as compras e vendas de
              cada combustível, em litros. É só isso que entra na conta do
              balanço — nada é puxado automático. Ao salvar, o app passa
              para o próximo dia com os campos limpos, para lançar em
              sequência. Para corrigir um dia, escolha a data dele acima.
            </p>

            {erroLancamento && (
              <div className="bg-red-50 border border-red-300 text-red-900 px-3 py-2.5 rounded-xl text-xs font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{erroLancamento}</span>
              </div>
            )}

            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">
                Data do lançamento
              </span>
              <input
                type="date"
                value={lancDataEfetiva}
                min={somarDiasIso(periodo.inicio, 1)}
                max={periodo.fim}
                onChange={(e) => {
                  const data = e.target.value;
                  const existente = lancamentos.find((l) => l.data === data);
                  if (existente) {
                    preencherFormLancamento(existente);
                  } else {
                    setLancData(data);
                  }
                }}
                className="mt-1 block px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800"
              />
            </label>

            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_5.5rem_5.5rem] sm:grid-cols-[1fr_8rem_8rem] gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-wide px-1">
                <span>Combustível</span>
                <span className="text-right">Compras (L)</span>
                <span className="text-right">Vendas (L)</span>
              </div>
              {COMBUSTIVEIS_CANONICOS.map((produto) => {
                const cores = obterCoresCombustivel(produto);
                return (
                  <div
                    key={produto}
                    className="grid grid-cols-[1fr_5.5rem_5.5rem] sm:grid-cols-[1fr_8rem_8rem] gap-2 items-center"
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-bold border w-fit ${cores.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${cores.dot}`} />
                      {produto}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={lancCompras[produto] ?? '0'}
                      onChange={(e) =>
                        setLancCompras((atual) => ({
                          ...atual,
                          [produto]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-right"
                      aria-label={`Compras de ${produto} em litros`}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={lancVendas[produto] ?? '0'}
                      onChange={(e) =>
                        setLancVendas((atual) => ({
                          ...atual,
                          [produto]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-right"
                      aria-label={`Vendas de ${produto} em litros`}
                    />
                  </div>
                );
              })}
            </div>

            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">
                Observações (opcional)
              </span>
              <input
                type="text"
                value={lancObservacoes}
                onChange={(e) => setLancObservacoes(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-800"
                placeholder="Ex.: compra NF 1234 chegou à tarde"
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={salvarLancamento}
                disabled={salvandoLancamento}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                {salvandoLancamento && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                Salvar e ir para o próximo dia
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmacao({ tipo: 'PREENCHER_AUTOMATICO' })
                }
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                Preencher com automático (conferir)
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              O botão automático só preenche os campos com os valores do
              LMC/fechamentos daquele dia para você conferir. Nada é salvo
              nem entra na conta até você tocar em “Salvar lançamento”.
            </p>

            <div className="pt-1">
              <h4 className="font-bold text-slate-800 text-xs mb-2">
                Dias lançados neste período ({lancamentosDoPeriodo.length})
              </h4>
              {lancamentosDoPeriodo.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhum dia lançado ainda neste período. Comece pelo dia
                  seguinte ao balanço inicial.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                  {lancamentosDoPeriodo.map((lancamento) => {
                    const itensDaTela = lancamento.itens.filter((i) =>
                      COMBUSTIVEIS_CANONICOS.includes(
                        normalizarCombustivelBalanco(i.produto)
                      )
                    );
                    const totalCompras = itensDaTela.reduce(
                      (acc, i) => acc + (Number(i.comprasLitros) || 0),
                      0
                    );
                    const totalVendas = itensDaTela.reduce(
                      (acc, i) => acc + (Number(i.vendasLitros) || 0),
                      0
                    );
                    return (
                      <div
                        key={lancamento.id}
                        className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">
                            {formatarDataBR(lancamento.data)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            compras {formatarLitros(totalCompras)} · vendas{' '}
                            {formatarLitros(totalVendas)}
                            {lancamento.observacoes
                              ? ` · ${lancamento.observacoes}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => preencherFormLancamento(lancamento)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmacao({
                                tipo: 'EXCLUIR_LANCAMENTO',
                                lancamento,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold text-[11px] rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Relatório diário em imagem */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-teal-700" />
              Relatório do dia em imagem
            </h3>
            {diaRelatorioEfetivo && resultadoDia ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-600">
                      Dia dentro do período
                    </span>
                    <input
                      type="date"
                      value={diaRelatorioEfetivo}
                      min={somarDiasIso(periodo.inicio, 1)}
                      max={periodo.fim}
                      onChange={(e) => setDiaRelatorio(e.target.value)}
                      className="mt-1 block px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={baixarImagemDia}
                      disabled={gerandoImagem}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                    >
                      {gerandoImagem ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImageDown className="w-4 h-4" />
                      )}
                      Baixar imagem
                    </button>
                    <button
                      type="button"
                      onClick={compartilharImagemDia}
                      disabled={gerandoImagem}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      Compartilhar
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  A imagem mostra, por combustível, as compras e vendas do dia
                  e o acumulado do período até esse dia (inicial + compras −
                  vendas = esperado). A diferença aparece quando o dia é o
                  último do período e há estoque atual medido.
                </p>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                  {[...resultadoDia.linhas, resultadoDia.total].map((linha) => (
                    <div
                      key={linha.produto}
                      className={`px-3 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-[11px] ${
                        linha.produto === 'Total' ? 'bg-slate-100 font-bold' : ''
                      }`}
                    >
                      <span className="font-bold text-slate-800">{linha.produto}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        dia: compras {formatarLitros(linha.comprasDia)} · vendas{' '}
                        {formatarLitros(linha.vendasDia)}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        esperado acumulado:{' '}
                        {linha.estoqueEsperado === null
                          ? '—'
                          : formatarLitros(linha.estoqueEsperado)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                O período começou hoje ({formatarDataBR(periodo.inicio)}). O
                relatório do dia fica disponível a partir de amanhã, quando
                houver compras/vendas depois da data do balanço.
              </p>
            )}
          </div>
        </>
      )}

      {/* Histórico de balanços (travados) */}
      {periodos.length > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">
            Balanços registrados
          </h3>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Balanço salvo fica <strong>travado</strong>: não edita direto.
            Para corrigir, use “Desbloquear para corrigir” e confirme — o
            desbloqueio fica registrado na auditoria. Registrar um novo
            balanço fecha o período anterior e abre o novo.
          </p>
          <div className="space-y-2">
            {[...periodos].reverse().map((p) => {
              const balanco = p.balancoInicial;
              const estoques = estoquesDoBalanco(balanco);
              const totalLitros = COMBUSTIVEIS_CANONICOS.reduce(
                (acc, produto) => acc + (estoques[produto] || 0),
                0
              );
              return (
                <div
                  key={balanco.id}
                  className="border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      Balanço de {formatarDataBR(balanco.data)}
                      <span className="text-[11px] font-semibold text-slate-500">
                        {p.fechado ? '· período fechado' : '· período atual'}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Estoque total medido: {formatarLitros(totalLitros)}
                      {balanco.responsavelNome
                        ? ` · Responsável: ${balanco.responsavelNome}`
                        : ''}
                      {balanco.observacoes ? ` · ${balanco.observacoes}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmacao({ tipo: 'DESBLOQUEAR', balanco })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-semibold text-[11px] rounded-lg transition cursor-pointer"
                    >
                      <LockOpen className="w-3.5 h-3.5" />
                      Desbloquear para corrigir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmacao({ tipo: 'EXCLUIR', balanco })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold text-[11px] rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: novo balanço / correção */}
      {formAberto && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={salvarBalanco}
            className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  {editando
                    ? `Corrigir balanço de ${formatarDataBR(editando.data)}`
                    : 'Registrar novo balanço'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  {editando
                    ? 'Confira a data e os estoques medidos. Ao salvar, o balanço volta a ficar travado.'
                    : 'Informe a data do balanço da empresa e o estoque medido nos tanques nesse dia. Ao salvar, o período anterior fecha e um novo período começa — o estoque inicial fica travado até o próximo balanço.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormAberto(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroForm && (
              <div className="bg-red-50 border border-red-300 text-red-900 px-3 py-2.5 rounded-xl text-xs font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{erroForm}</span>
              </div>
            )}

            <label className="block">
              <span className="text-xs font-bold text-slate-700">
                Data do balanço da empresa
              </span>
              <input
                type="date"
                value={formData}
                max={hojeIso}
                onChange={(e) => setFormData(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800"
                required
              />
            </label>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                Estoque medido por combustível (litros)
              </p>
              {!editando && (
                <p className="text-[11px] text-slate-500">
                  Pré-preenchido pela soma do nível atual dos tanques; ajuste
                  para a medição do dia do balanço. Tanque sem nível aparece
                  em branco — informe a medição (pode ser 0).
                </p>
              )}
              {COMBUSTIVEIS_CANONICOS.map((produto) => {
                const cores = obterCoresCombustivel(produto);
                return (
                  <label
                    key={produto}
                    className="flex items-center justify-between gap-3"
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-bold border ${cores.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${cores.dot}`} />
                      {produto}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formEstoques[produto] || ''}
                      onChange={(e) =>
                        setFormEstoques((atual) => ({
                          ...atual,
                          [produto]: e.target.value,
                        }))
                      }
                      placeholder="0"
                      className="w-36 px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-mono tabular-nums text-right"
                      aria-label={`Estoque medido de ${produto} em litros`}
                    />
                  </label>
                );
              })}
            </div>

            <label className="block">
              <span className="text-xs font-bold text-slate-700">
                Responsável (opcional)
              </span>
              <input
                type="text"
                value={formResponsavel}
                onChange={(e) => setFormResponsavel(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-800"
                placeholder="Quem fez a medição"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-700">
                Observações (opcional)
              </span>
              <textarea
                value={formObservacoes}
                onChange={(e) => setFormObservacoes(e.target.value)}
                rows={2}
                className="mt-1 w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-800"
                placeholder="Ex.: medição com régua às 06h, antes da abertura"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFormAberto(false)}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                {salvando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                {editando ? 'Salvar correção e travar' : 'Salvar e travar balanço'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: confirmações */}
      {confirmacao && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              {confirmacao.tipo === 'DESBLOQUEAR' ? (
                <>
                  <LockOpen className="w-5 h-5 text-amber-600" />
                  Desbloquear balanço de {formatarDataBR(confirmacao.balanco.data)}?
                </>
              ) : confirmacao.tipo === 'EXCLUIR' ? (
                <>
                  <Trash2 className="w-5 h-5 text-red-600" />
                  Excluir balanço de {formatarDataBR(confirmacao.balanco.data)}?
                </>
              ) : confirmacao.tipo === 'EXCLUIR_LANCAMENTO' ? (
                <>
                  <Trash2 className="w-5 h-5 text-red-600" />
                  Excluir lançamento de {formatarDataBR(confirmacao.lancamento.data)}?
                </>
              ) : (
                <>
                  <RefreshCw className="w-5 h-5 text-teal-700" />
                  Preencher com os valores automáticos?
                </>
              )}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmacao.tipo === 'DESBLOQUEAR' ? (
                <>
                  O estoque inicial desse balanço está travado. Desbloquear
                  permite corrigir a data e os estoques medidos, e isso muda
                  a conta do período. O desbloqueio e a correção ficam
                  registrados na auditoria com seu nome.
                </>
              ) : confirmacao.tipo === 'EXCLUIR' ? (
                <>
                  Excluir apaga essa medição e junta os períodos vizinhos: a
                  conta passa a ir do balanço anterior até o seguinte (ou até
                  hoje). A exclusão fica registrada na auditoria. Não dá para
                  desfazer pela tela.
                </>
              ) : confirmacao.tipo === 'EXCLUIR_LANCAMENTO' ? (
                <>
                  As compras e vendas manuais desse dia saem da conta do
                  balanço e o período é recalculado. A exclusão fica
                  registrada na auditoria.
                </>
              ) : (
                <>
                  Isso troca os valores que estão nos campos de compras e
                  vendas pelos valores automáticos do LMC/fechamentos desse
                  dia, só para você conferir. Nada é salvo: o lançamento
                  manual só muda quando você tocar em “Salvar lançamento”.
                </>
              )}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmacao(null)}
                disabled={processandoConfirmacao}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarAcaoPendente}
                disabled={processandoConfirmacao}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition cursor-pointer ${
                  confirmacao.tipo === 'DESBLOQUEAR'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : confirmacao.tipo === 'PREENCHER_AUTOMATICO'
                    ? 'bg-teal-700 hover:bg-teal-800'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {processandoConfirmacao && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                {confirmacao.tipo === 'DESBLOQUEAR'
                  ? 'Sim, desbloquear'
                  : confirmacao.tipo === 'PREENCHER_AUTOMATICO'
                  ? 'Sim, preencher'
                  : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
