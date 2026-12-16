import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AlaTrabalho, Escala, EscalaStatus, Funcionario, TurmaEscala } from '../../types';
import { where } from 'firebase/firestore';
import { PostoSubcollectionRepository } from '../../repositories/firestoreRepository';
import { useAuth } from '../../contexts/AuthContext';
import {
  TURNOS_PADRAO_POSTO,
  RegistroImportadoReconhecido,
  validateRecord,
  salvarSnapshotImportacao,
  executarSuiteDeTestesValidador,
  ResultadoTeste,
} from './importadorEscalaImagemService';
import {
  validarArquivoImagemEscala,
  lerArquivoComoDataUrl,
  processarImagemNoCanvas,
  FiltroPreprocessamentoImagem,
  DiagnosticoQualidadeLocal,
} from './imagemEscalaUtils';
import {
  validarRegistrosRevisaoImportacao,
  validarHorarioHhMm,
} from './detectorConflitosEscala';
import { scheduleImageImporter } from '../../services/ai/scheduleImageImporter';
import {
  Camera,
  Upload,
  Sparkles,
  X,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  RotateCw,
  RotateCcw,
  Contrast,
  Search,
  Plus,
  Trash2,
  FileImage,
  ShieldCheck,
  Check,
  FlaskConical,
  ArrowLeft,
  SlidersHorizontal,
} from 'lucide-react';

const repoEscala = new PostoSubcollectionRepository<Escala>('escalas');

interface ModalImportarEscalaImagemProps {
  isOpen: boolean;
  onClose: () => void;
  funcionarios: Funcionario[];
  anoMesAtual: string; // "YYYY-MM"
  currentDate: Date;
  onSuccess: () => void;
}

const PRESETS_HORARIO = [
  { label: '12x36 Manhã (06:00–18:00)', inicio: '06:00', fim: '18:00' },
  { label: '12x36 Reforço (10:00–22:00)', inicio: '10:00', fim: '22:00' },
  { label: '12x36 Noite (18:00–06:00)', inicio: '18:00', fim: '06:00' },
  { label: 'T1 Manhã (06:00–15:24)', inicio: '06:00', fim: '15:24' },
  { label: 'T2 Tarde (13:00–22:24)', inicio: '13:00', fim: '22:24' },
  { label: 'T3 Noite (22:00–07:24)', inicio: '22:00', fim: '07:24' },
  { label: 'ADM (08:00–17:00)', inicio: '08:00', fim: '17:00' },
  { label: 'Horista (09:00–18:24)', inicio: '09:00', fim: '18:24' },
];


// Grade dia x funcionário da revisão: simples, colorida e editável célula a célula.
const OPCOES_GRADE = [
  { valor: 'T1', rotulo: 'T1', classe: 'bg-sky-200 text-sky-950' },
  { valor: 'HOR', rotulo: 'HOR.', classe: 'bg-emerald-200 text-emerald-950' },
  { valor: 'T2', rotulo: 'T2', classe: 'bg-amber-200 text-amber-950' },
  { valor: 'T3', rotulo: 'T3', classe: 'bg-violet-200 text-violet-950' },
  { valor: 'FOLGA', rotulo: 'FOLGA', classe: 'bg-yellow-200 text-yellow-950' },
  { valor: 'FOLGA_COMPENSATORIA', rotulo: 'FOLGA*', classe: 'bg-orange-300 text-orange-950' },
  { valor: 'FERIAS', rotulo: 'FÉRIAS', classe: 'bg-rose-200 text-rose-950' },
] as const;

function valorGrade(rec: RegistroImportadoReconhecido): string {
  if (rec.shiftId === 'FERIAS') return 'FERIAS';
  if (rec.shiftId === 'FOLGA_COMPENSATORIA' || rec.folgaComAsterisco) return 'FOLGA_COMPENSATORIA';
  if (rec.isFolga || rec.shiftId === 'FOLGA') return 'FOLGA';
  const sigla = (rec.shiftSigla || '').toUpperCase();
  if (sigla === 'HOR') return 'HOR';
  if (['T1', 'T2', 'T3'].includes(sigla)) return sigla;
  // Horários atuais (5x2 42h) e legados já salvos são reconhecidos.
  if (rec.horarioInicio === '06:00' && (rec.horarioFim === '15:24' || rec.horarioFim === '14:00')) return 'T1';
  if (
    (rec.horarioInicio === '13:00' && rec.horarioFim === '22:24') ||
    (rec.horarioInicio === '14:00' && rec.horarioFim === '22:00')
  )
    return 'T2';
  if (rec.horarioInicio === '22:00') return 'T3';
  if (rec.horarioInicio === '09:00' && (rec.horarioFim === '18:24' || rec.horarioFim === '18:00')) return 'HOR';
  if (rec.horarioInicio === '08:00' && rec.horarioFim === '14:00') return 'HOR'; // legado lido na foto
  return '';
}

const GradeRevisaoEscala: React.FC<{
  registros: RegistroImportadoReconhecido[];
  funcionarios: Funcionario[];
  year: number;
  month: number;
  totalDiasMes: number;
  onAtualizar: (id: string, patch: Partial<RegistroImportadoReconhecido>) => void;
}> = ({ registros, funcionarios, year, month, totalDiasMes, onAtualizar }) => {
  const dias = Array.from({ length: totalDiasMes }, (_, i) => i + 1);
  const semana = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
  // Linhas: funcionários cadastrados presentes na leitura + não identificados
  const linhas = useMemo(() => {
    const ids = new Set(registros.map((r) => r.employeeId).filter(Boolean) as string[]);
    const base = funcionarios
      .filter((f) => ids.has(f.id))
      .map((f) => ({ chave: f.id, nome: f.nome, employeeId: f.id as string | null }));
    const semCadastro = Array.from(
      new Set(registros.filter((r) => !r.employeeId).map((r) => r.rawEmployeeText || r.employeeName))
    ).map((nome) => ({ chave: `sem-${nome}`, nome: `${nome} (?)`, employeeId: null }));
    return [...base, ...semCadastro];
  }, [registros, funcionarios]);

  const aplicar = (rec: RegistroImportadoReconhecido, valor: string) => {
    if (valor === 'FOLGA' || valor === 'FOLGA_COMPENSATORIA') {
      onAtualizar(rec.id, {
        isFolga: true,
        shiftId: valor,
        rawShiftText: valor === 'FOLGA_COMPENSATORIA' ? 'FOLGA*' : 'FOLGA',
        horarioInicio: '00:00',
        horarioFim: '00:00',
        folgaComAsterisco: valor === 'FOLGA_COMPENSATORIA',
      });
    } else if (valor === 'FERIAS') {
      onAtualizar(rec.id, { isFolga: false, shiftId: 'FERIAS', rawShiftText: 'FÉRIAS', horarioInicio: '00:00', horarioFim: '00:00' });
    } else {
      const turno = TURNOS_PADRAO_POSTO.find((t) => t.sigla === valor);
      if (turno) {
        onAtualizar(rec.id, {
          isFolga: false,
          shiftId: turno.id,
          shiftName: turno.nomeCurto,
          rawShiftText: valor,
          horarioInicio: turno.inicio,
          horarioFim: turno.fim,
          folgaComAsterisco: false,
        });
      }
    }
  };

  if (linhas.length === 0) return null;
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
      <table className="border-collapse text-[11px] min-w-full">
        <thead>
          <tr>
            <th className="sticky left-0 bg-slate-900 text-white px-2 py-2 text-left z-10">DIA</th>
            {linhas.map((l) => (
              <th key={l.chave} className="bg-slate-900 text-white px-1 py-2 font-extrabold whitespace-nowrap">
                {l.nome.split(' ')[0].toUpperCase()}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dias.map((dia) => {
            const dow = new Date(year, month - 1, dia).getDay();
            return (
              <tr key={dia} className={dow === 0 ? 'bg-slate-50' : ''}>
                <td className="sticky left-0 bg-slate-100 px-2 py-1 font-bold whitespace-nowrap z-10">
                  {semana[dow]} {String(dia).padStart(2, '0')}
                </td>
                {linhas.map((l) => {
                  const rec = registros.find(
                    (r) =>
                      r.day === dia &&
                      (l.employeeId ? r.employeeId === l.employeeId : !r.employeeId && (r.rawEmployeeText || r.employeeName) === l.nome.replace(' (?)', ''))
                  );
                  if (!rec) return <td key={l.chave} className="px-1 py-1 text-center text-slate-300">·</td>;
                  const valor = valorGrade(rec);
                  const opcao = OPCOES_GRADE.find((o) => o.valor === valor);
                  const precisaVerificar = rec.status !== 'CONFIRMADO' || Boolean(rec.camposIncertos?.length);
                  return (
                    <td key={l.chave} className="px-0.5 py-0.5">
                      <select
                        aria-label={`${l.nome} dia ${dia}`}
                        title={rec.observation}
                        value={valor}
                        onChange={(e) => aplicar(rec, e.target.value)}
                        className={`w-full min-w-[58px] min-h-[36px] rounded-md px-1 font-extrabold text-center cursor-pointer ${
                          opcao ? opcao.classe : 'bg-red-100 text-red-900'
                        } ${precisaVerificar ? 'ring-2 ring-amber-500' : ''}`}
                      >
                        {!valor && <option value="">{rec.rawShiftText || '?'}</option>}
                        {OPCOES_GRADE.map((o) => (
                          <option key={o.valor} value={o.valor}>
                            {o.rotulo}
                          </option>
                        ))}
                      </select>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-3 py-2 text-[11px] text-slate-500">
        T1 06–14h • HOR. 09–18h • T2 14–22h • T3 22–06h • célula com contorno amarelo = verificar leitura
        FOLGA* = folga compensatória por feriado. Correções aqui valem para a lista detalhada.
      </p>
    </div>
  );
};

export const ModalImportarEscalaImagem: React.FC<ModalImportarEscalaImagemProps> = ({
  isOpen,
  onClose,
  funcionarios,
  anoMesAtual,
  currentDate,
  onSuccess,
}) => {
  const { postoId } = useAuth();

  const [etapa, setEtapa] = useState<'UPLOAD' | 'PROCESSANDO' | 'REVISAO' | 'TESTES'>('UPLOAD');

  // Estado da foto selecionada
  const [imagemOriginalUrl, setImagemOriginalUrl] = useState<string | null>(null);
  const [imagemProcessadaUrl, setImagemProcessadaUrl] = useState<string | null>(null);
  const [nomeArquivoSelecionado, setNomeArquivoSelecionado] = useState<string>('');
  const [filtroPreProcessamento, setFiltroPreProcessamento] =
    useState<FiltroPreprocessamentoImagem>('auto-contrast');
  const [rotacaoGraus, setRotacaoGraus] = useState<number>(0);
  const [qualidadeLocal, setQualidadeLocal] = useState<DiagnosticoQualidadeLocal | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Estado da leitura por visão
  const [motorSelecionado, setMotorSelecionado] = useState<'gemini' | 'openrouter' | 'deepseek'>('gemini');
  const [motorUtilizado, setMotorUtilizado] = useState<string>('Google Gemini Vision');
  const [mensagemProgresso, setMensagemProgresso] = useState<string>('');
  const [erroUpload, setErroUpload] = useState<string>('');
  const [erroLeituraIlegivel, setErroLeituraIlegivel] = useState<{
    titulo: string;
    motivo: string;
    orientacao: string;
  } | null>(null);
  const [lendoImagem, setLendoImagem] = useState(false);

  // Registros na tela de revisão editável
  const [registros, setRegistros] = useState<RegistroImportadoReconhecido[]>([]);
  const [filtroStatus, setFiltroStatus] = useState<'TODOS' | 'VERIFICAR' | 'ERROS' | 'CONFIRMADOS'>('TODOS');
  const [modoRevisao, setModoRevisao] = useState<'LISTA' | 'GRADE'>('GRADE');
  const [avisosDocumento, setAvisosDocumento] = useState<string[]>([]);
  const [buscaFuncionario, setBuscaFuncionario] = useState('');
  const [salvandoNoPlanner, setSalvandoNoPlanner] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string>('');

  // Testes internos
  const [resultadosTestes, setResultadosTestes] = useState<ResultadoTeste[]>([]);

  // Refs
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1;
  const totalDiasMes = useMemo(() => new Date(year, month, 0).getDate(), [year, month]);
  const listaDiasMes = useMemo(() => Array.from({ length: totalDiasMes }, (_, i) => i + 1), [totalDiasMes]);

  const nomeMesFormatado = useMemo(() => {
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(currentDate);
  }, [currentDate]);

  const funcionariosCadastrados = useMemo(() => {
    return funcionarios.filter((f) => f && f.status !== 'INATIVO');
  }, [funcionarios]);

  useEffect(() => {
    if (!isOpen) {
      abortControllerRef.current?.abort();
      setEtapa('UPLOAD');
      setImagemOriginalUrl(null);
      setImagemProcessadaUrl(null);
      setNomeArquivoSelecionado('');
      setRegistros([]);
      setErroUpload('');
      setErroLeituraIlegivel(null);
      setErroSalvar('');
      setMensagemProgresso('');
      setRotacaoGraus(0);
      setFiltroPreProcessamento('auto-contrast');
      setQualidadeLocal(null);
      setLendoImagem(false);
      setBuscaFuncionario('');
      setFiltroStatus('TODOS');
    }
  }, [isOpen]);

  // Reprocessa prévia quando rotação ou filtro mudam
  useEffect(() => {
    let cancelled = false;
    if (!imagemOriginalUrl) return;

    processarImagemNoCanvas(imagemOriginalUrl, {
      rotationDeg: rotacaoGraus,
      filterMode: filtroPreProcessamento,
    })
      .then((res) => {
        if (!cancelled) {
          setImagemProcessadaUrl(res.dataUrl);
          setQualidadeLocal(res.qualidadeLocal);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImagemProcessadaUrl(imagemOriginalUrl);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [imagemOriginalUrl, rotacaoGraus, filtroPreProcessamento]);

  // Validação ao vivo da tela de revisão editável
  const validacaoRevisao = useMemo(() => {
    return validarRegistrosRevisaoImportacao({
      registros,
      funcionarios: funcionariosCadastrados,
      anoMes: anoMesAtual,
    });
  }, [registros, funcionariosCadastrados, anoMesAtual]);

  const estatisticasRevisao = useMemo(() => {
    const total = registros.length;
    const comErro = registros.filter((r) => Boolean(validacaoRevisao.errosBloqueantesPorLinha[r.id])).length;
    const verificar = registros.filter(
      (r) =>
        !validacaoRevisao.errosBloqueantesPorLinha[r.id] &&
        (r.status !== 'CONFIRMADO' || (r.camposIncertos && r.camposIncertos.length > 0))
    ).length;
    const confirmados = total - comErro - verificar;
    return { total, comErro, verificar, confirmados };
  }, [registros, validacaoRevisao]);

  const registrosFiltrados = useMemo(() => {
    return registros.filter((r) => {
      const temErro = Boolean(validacaoRevisao.errosBloqueantesPorLinha[r.id]);
      const precisaVerificar = r.status !== 'CONFIRMADO' || Boolean(r.camposIncertos?.length);

      if (filtroStatus === 'ERROS' && !temErro) return false;
      if (filtroStatus === 'VERIFICAR' && !precisaVerificar && !temErro) return false;
      if (filtroStatus === 'CONFIRMADOS' && (temErro || precisaVerificar)) return false;

      if (buscaFuncionario.trim()) {
        const termo = buscaFuncionario.toLowerCase();
        if (
          !r.employeeName.toLowerCase().includes(termo) &&
          !r.rawEmployeeText.toLowerCase().includes(termo)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [registros, filtroStatus, buscaFuncionario, validacaoRevisao]);

  const handleSelecionarArquivo = async (file: File | null | undefined) => {
    setErroUpload('');
    setErroLeituraIlegivel(null);

    const validacao = validarArquivoImagemEscala(file);
    if (!validacao.valid || !file) {
      setErroUpload(validacao.error || 'Arquivo inválido.');
      return;
    }

    try {
      const dataUrl = await lerArquivoComoDataUrl(file);
      setNomeArquivoSelecionado(file.name);
      setRotacaoGraus(0);
      setFiltroPreProcessamento('auto-contrast');
      setImagemOriginalUrl(dataUrl);
      setImagemProcessadaUrl(dataUrl);
    } catch (err: any) {
      setErroUpload(err?.message || 'Não foi possível carregar a imagem selecionada.');
    }
  };

  const handleRemoverImagem = () => {
    setImagemOriginalUrl(null);
    setImagemProcessadaUrl(null);
    setNomeArquivoSelecionado('');
    setQualidadeLocal(null);
    setErroUpload('');
    setErroLeituraIlegivel(null);
    setRotacaoGraus(0);
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleLerFotoEscala = async () => {
    if (lendoImagem) return;
    if (!imagemProcessadaUrl && !imagemOriginalUrl) {
      setErroUpload('Nenhuma imagem selecionada. Importe uma foto da galeria ou tire pela câmera.');
      return;
    }

    const base64Alvo = imagemProcessadaUrl || imagemOriginalUrl!;
    setErroUpload('');
    setErroLeituraIlegivel(null);
    setLendoImagem(true);
    setEtapa('PROCESSANDO');
    setMensagemProgresso('Lendo a foto da escala...');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const validacao = await scheduleImageImporter.processImage(
        base64Alvo,
        funcionariosCadastrados,
        TURNOS_PADRAO_POSTO,
        month,
        year,
        {
          motor: motorSelecionado,
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted) return;

      setMotorUtilizado(validacao.motorUtilizado || 'Google Gemini Vision');

      if (validacao.qualidade?.ilegivel || validacao.records.length === 0) {
        setErroLeituraIlegivel({
          titulo: validacao.qualidade?.ilegivel
            ? 'Foto difícil de ler com segurança'
            : 'Nenhuma escala legível encontrada na foto',
          motivo:
            validacao.qualidade?.motivoIlegibilidade ||
            'Não foi possível identificar nomes, dias e horários com nitidez suficiente. Para não inventar dados, a leitura foi interrompida.',
          orientacao:
            validacao.qualidade?.orientacaoNovaFoto ||
            'Tire uma nova foto em local bem iluminado, sem sombras ou reflexos na folha, enquadrando a tabela inteira de frente e com foco nítido.',
        });
        setEtapa('UPLOAD');
        return;
      }

      setRegistros(validacao.records);
      setAvisosDocumento(validacao.avisosDocumento || []);
      setEtapa('REVISAO');
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        setEtapa('UPLOAD');
        return;
      }
      const msg = err?.message || 'Erro ao analisar a foto da escala.';
      setErroUpload(msg);
      setEtapa('UPLOAD');
    } finally {
      setLendoImagem(false);
    }
  };

  const handleCancelarLeitura = () => {
    abortControllerRef.current?.abort();
    setLendoImagem(false);
    setEtapa('UPLOAD');
  };

  const handleAtualizarRegistro = (
    id: string,
    patch: Partial<RegistroImportadoReconhecido>
  ) => {
    setRegistros((prev) =>
      prev.map((rec) => {
        if (rec.id !== id) return rec;
        const mesclado: RegistroImportadoReconhecido = {
          ...rec,
          ...patch,
          isCustomManual: true,
        };
        const revalidado = validateRecord(
          mesclado,
          funcionariosCadastrados,
          TURNOS_PADRAO_POSTO,
          totalDiasMes
        );
        // Se usuário corrigiu manualmente um campo que estava incerto, limpa a incerteza daquele campo
        const camposRestantes = (revalidado.camposIncertos || []).filter((c) => {
          if (c === 'nome' && patch.employeeId) return false;
          if (c === 'dia' && patch.day !== undefined) return false;
          if (c === 'horario' && (patch.horarioInicio || patch.horarioFim || patch.isFolga !== undefined))
            return false;
          if (c === 'turma' && patch.turma !== undefined) return false;
          if (c === 'ala' && patch.ala !== undefined) return false;
          return true;
        });

        const statusFinal =
          revalidado.employeeId &&
          (revalidado.isFolga ||
            (validarHorarioHhMm(revalidado.horarioInicio) &&
              validarHorarioHhMm(revalidado.horarioFim) &&
              revalidado.horarioInicio !== revalidado.horarioFim)) &&
          camposRestantes.length === 0
            ? 'CONFIRMADO'
            : revalidado.status;

        return {
          ...revalidado,
          camposIncertos: camposRestantes,
          status: statusFinal,
        };
      })
    );
  };

  const handleAdicionarLinha = () => {
    const primeiroFunc = funcionariosCadastrados[0];
    const novaLinha: RegistroImportadoReconhecido = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rowIndex: registros.length + 1,
      columnIndex: 1,
      rawEmployeeText: primeiroFunc ? primeiroFunc.nome : 'Novo registro',
      rawShiftText: '06:00-18:00',
      employeeId: primeiroFunc ? primeiroFunc.id : null,
      employeeName: primeiroFunc ? primeiroFunc.nome : 'Selecione o funcionário',
      day: 1,
      shiftId: 'CUSTOM',
      shiftName: 'Turno Manual',
      shiftSigla: 'MAN',
      confidence: 1,
      status: primeiroFunc ? 'CONFIRMADO' : 'NAO_IDENTIFICADO',
      observation: 'Linha adicionada manualmente na revisão.',
      isFolga: false,
      horarioInicio: '06:00',
      horarioFim: '18:00',
      turma: primeiroFunc?.turma ?? null,
      ala: primeiroFunc?.ala ?? null,
      camposIncertos: [],
      isCustomManual: true,
    };
    setRegistros((prev) => [novaLinha, ...prev]);
  };

  const handleRemoverLinha = (id: string) => {
    setRegistros((prev) => prev.filter((r) => r.id !== id));
  };

  const handleConfirmarEGerarEscala = async () => {
    if (!postoId || salvandoNoPlanner || validacaoRevisao.possuiErrosBloqueantes || registros.length === 0) {
      return;
    }

    setErroSalvar('');
    setSalvandoNoPlanner(true);

    try {
      const inicioMes = `${anoMesAtual}-01`;
      const fimMes = `${anoMesAtual}-${String(totalDiasMes).padStart(2, '0')}`;

      // 1. Busca registros reais atuais do mês antes de qualquer escrita para permitir Desfazer completo
      const escalasAtuaisMes = await repoEscala
        .getAll(postoId, where('data', '>=', inicioMes))
        .catch(() => [] as Escala[]);
      const existentesFiltradas = escalasAtuaisMes.filter(
        (e) => e.data && e.data >= inicioMes && e.data <= fimMes
      );

      const registrosSubstituidos: Escala[] = [];
      const registrosParaGravar: Escala[] = [];
      const registrosNovosIds: string[] = [];
      const idsExtrasParaExcluir: string[] = [];
      const idsSubstituidosVistos = new Set<string>();
      const agoraIso = new Date().toISOString();

      registros.forEach((rec) => {
        if (!rec.employeeId) return;
        const dataIso = `${anoMesAtual}-${String(rec.day).padStart(2, '0')}`;
        const escalaIdPadrao = `${rec.employeeId}_${dataIso}`;

        const existentesDia = existentesFiltradas.filter(
          (e) => e.id === escalaIdPadrao || (e.funcionarioId === rec.employeeId && e.data === dataIso)
        );
        const existentePrincipal = existentesDia[0];
        const idFinal = existentePrincipal ? existentePrincipal.id : escalaIdPadrao;

        if (existentePrincipal) {
          existentesDia.forEach((ex, idx) => {
            if (!idsSubstituidosVistos.has(ex.id)) {
              idsSubstituidosVistos.add(ex.id);
              registrosSubstituidos.push(ex);
            }
            if (idx > 0 && ex.id !== idFinal) {
              idsExtrasParaExcluir.push(ex.id);
            }
          });
        } else {
          registrosNovosIds.push(idFinal);
        }

        const statusEscala: EscalaStatus = rec.shiftId === 'FOLGA_COMPENSATORIA'
          ? 'FOLGA_COMPENSATORIA'
          : rec.isFolga
          ? 'FOLGA'
          : rec.shiftId === 'FERIAS'
          ? 'FERIAS'
          : rec.shiftId === 'ATESTADO'
          ? 'AFASTADO'
          : rec.shiftId === 'AUSENTE'
          ? 'AUSENTE'
          : 'TRABALHO';

        const turnoNome = rec.shiftId === 'FOLGA_COMPENSATORIA'
          ? 'Folga compensatória'
          : rec.isFolga
          ? 'Folga'
          : rec.shiftId === 'FERIAS'
          ? 'Férias'
          : `${rec.horarioInicio} - ${rec.horarioFim}`;

        registrosParaGravar.push({
          id: idFinal,
          postoId,
          funcionarioId: rec.employeeId,
          funcionarioNome: rec.employeeName,
          data: dataIso,
          turno: turnoNome,
          horarioInicio: rec.isFolga ? '00:00' : rec.horarioInicio,
          horarioFim: rec.isFolga ? '00:00' : rec.horarioFim,
          status: statusEscala,
          ala: rec.ala || undefined,
          turma: rec.turma || undefined,
          observacao: `Importado via foto (${motorUtilizado})${rec.folgaComAsterisco ? ' — FOLGA* (folga compensatória por feriado)' : ''}`,
          codigoOriginal: rec.rawShiftText || undefined,
          criadoEm: existentePrincipal?.criadoEm || agoraIso,
          atualizadoEm: agoraIso,
        });
      });

      if (registrosParaGravar.length === 0) {
        setErroSalvar('Nenhum registro válido disponível para salvar.');
        return;
      }

      salvarSnapshotImportacao(postoId, anoMesAtual, registrosSubstituidos, registrosNovosIds);
      if (idsExtrasParaExcluir.length > 0) {
        await repoEscala.deleteBatch(postoId, idsExtrasParaExcluir);
      }
      await repoEscala.saveBatch(postoId, registrosParaGravar);

      onSuccess();
      onClose();
    } catch (err: any) {
      setErroSalvar(
        err?.message || 'Erro ao gravar a escala revisada no banco de dados. A escala atual foi mantida.'
      );
    } finally {
      setSalvandoNoPlanner(false);
    }
  };

  const handleExecutarTestes = () => {
    setResultadosTestes(executarSuiteDeTestesValidador());
    setEtapa('TESTES');
  };

  if (!isOpen) return null;

  const avisosCoberturaAla = validacaoRevisao.auditoriaCompleta.conflitos.filter(
    (c) => c.tipo === 'COBERTURA_ALA_ABAIXO_MINIMO'
  );
  const semTurmaOuAlaCount = validacaoRevisao.linhasSemTurmaOuAlaIds.length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[95vh]">
        {/* Cabeçalho */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5 text-teal-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                Importar Escala por Foto ({nomeMesFormatado})
              </h3>
              <p className="text-xs text-slate-300 truncate">
                {etapa === 'UPLOAD' && '1. Selecione ou tire foto nítida da escala'}
                {etapa === 'PROCESSANDO' && '2. Lendo a foto da escala com visão computacional...'}
                {etapa === 'REVISAO' && '3. Revisão obrigatória: confira e edite antes de gerar a escala'}
                {etapa === 'TESTES' && 'Auditoria de validação e proteção contra alucinação'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExecutarTestes}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <FlaskConical className="w-4 h-4 text-teal-300" />
              Testes
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cancelar importação"
              className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50 space-y-5">
          {/* ================================================================= */}
          {/* ETAPA 1: UPLOAD E PRÉVIA DA FOTO */}
          {/* ================================================================= */}
          {etapa === 'UPLOAD' && (
            <div className="space-y-5">
              {/* Erro de validação do arquivo ou servidor */}
              {erroUpload && (
                <div className="p-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-900 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-bold">Não foi possível prosseguir</div>
                    <p className="mt-0.5">{erroUpload}</p>
                  </div>
                </div>
              )}

              {/* Aviso de foto ilegível / baixa qualidade retornada pela IA */}
              {erroLeituraIlegivel && (
                <div className="p-4 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-950 space-y-2">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-extrabold text-sm sm:text-base">{erroLeituraIlegivel.titulo}</h4>
                      <p className="text-xs sm:text-sm mt-1">{erroLeituraIlegivel.motivo}</p>
                    </div>
                  </div>
                  <div className="bg-white/80 rounded-lg p-3 border border-amber-200 text-xs space-y-1">
                    <div className="font-bold text-amber-900">Como tirar uma foto melhor da escala:</div>
                    <p>{erroLeituraIlegivel.orientacao}</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700 mt-1">
                      <li>Coloque a folha em local bem iluminado, evitando sombras do celular sobre os horários.</li>
                      <li>Segure o celular paralelo à folha e enquadre todos os nomes, dias e horários.</li>
                      <li>Se a folha estiver de lado, use os botões <strong>Girar -90° / +90°</strong> abaixo antes de enviar.</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Inputs escondidos */}
              <input
                ref={galleryInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleSelecionarArquivo(e.target.files?.[0])}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => handleSelecionarArquivo(e.target.files?.[0])}
              />

              {/* Botões Mobile-First claros (Importar da galeria / Tirar foto pela câmera) */}
              {!imagemOriginalUrl ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    handleSelecionarArquivo(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-6 sm:p-10 text-center transition ${
                    isDragOver
                      ? 'border-teal-500 bg-teal-50/70'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="w-16 h-16 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto mb-4">
                    <FileImage className="w-8 h-8" />
                  </div>
                  <h4 className="text-base sm:text-lg font-extrabold text-slate-900">
                    Envie uma foto da tabela de escala
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-lg mx-auto">
                    Aceita fotos <strong>JPG, PNG ou WEBP</strong> (até 12 MB). Nada será gravado na escala sem antes passar pela tela de revisão editável.
                  </p>

                  <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-lg mx-auto">
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition cursor-pointer"
                    >
                      <Upload className="w-5 h-5" />
                      Importar foto da galeria
                    </button>

                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm shadow-sm transition cursor-pointer"
                    >
                      <Camera className="w-5 h-5" />
                      Tirar foto pela câmera
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 truncate">
                        Prévia da foto selecionada
                      </div>
                      <div className="text-xs text-slate-500 truncate">{nomeArquivoSelecionado}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Trocar foto
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold transition cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        Nova foto câmera
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoverImagem}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        Remover imagem
                      </button>
                    </div>
                  </div>

                  {/* Aviso local de qualidade de luz/contraste */}
                  {qualidadeLocal?.avisoQualidade && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{qualidadeLocal.avisoQualidade}</span>
                    </div>
                  )}

                  {/* Ferramentas de rotação e ajuste visual */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRotacaoGraus((r) => (r - 90 + 360) % 360)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Girar -90°
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotacaoGraus((r) => (r + 90) % 360)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <RotateCw className="w-4 h-4" />
                        Girar +90°
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-500 mr-1 inline-flex items-center gap-1">
                        <Contrast className="w-3.5 h-3.5" />
                        Melhorar leitura:
                      </span>
                      {(
                        [
                          { id: 'auto-contrast', label: 'Auto-Contraste' },
                          { id: 'sharp', label: 'Nitidez P&B' },
                          { id: 'original', label: 'Original' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFiltroPreProcessamento(opt.id)}
                          className={`min-h-[40px] px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                            filtroPreProcessamento === opt.id
                              ? 'bg-slate-900 text-white'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Prévia da foto */}
                  <div className="rounded-xl border border-slate-200 bg-slate-900/5 overflow-hidden flex items-center justify-center max-h-[380px] p-2">
                    <img
                      src={imagemProcessadaUrl || imagemOriginalUrl}
                      alt="Prévia da escala selecionada"
                      className="max-h-[360px] w-auto object-contain rounded-lg shadow-xs"
                    />
                  </div>

                  {/* Motor de Visão e Ação */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Motor de leitura:</span>
                      <select
                        value={motorSelecionado}
                        onChange={(e) => setMotorSelecionado(e.target.value as any)}
                        className="min-h-[40px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 text-xs"
                      >
                        <option value="gemini">Gemini Vision (Recomendado)</option>
                        <option value="openrouter">OpenRouter Vision</option>
                        <option value="deepseek">DeepSeek Vision</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={lendoImagem || !imagemProcessadaUrl}
                      onClick={handleLerFotoEscala}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-sm shadow-md transition disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-5 h-5" />
                      Ler a foto da escala
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* ETAPA 2: CARREGANDO / LENDO FOTO */}
          {/* ================================================================= */}
          {etapa === 'PROCESSANDO' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center space-y-5">
              <div className="w-16 h-16 rounded-full border-4 border-teal-100 border-t-teal-600 animate-spin mx-auto" />
              <div>
                <h4 className="text-lg font-extrabold text-slate-900">
                  Lendo a foto da escala...
                </h4>
                <p className="text-sm text-slate-600 mt-1">{mensagemProgresso}</p>
                <p className="text-xs text-slate-500 mt-2">
                  Extraindo nomes, dias, horários de entrada/saída, folgas, turmas e alas sem inventar dados.
                </p>
              </div>
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={handleCancelarLeitura}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Cancelar e voltar
                </button>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* ETAPA 3: TELA DE REVISÃO EDITÁVEL OBRIGATÓRIA */}
          {/* ================================================================= */}
          {etapa === 'REVISAO' && (
            <div className="space-y-4">
              {/* Resumo e alertas de cobertura / consistência */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Total Linhas</div>
                  <div className="text-xl font-extrabold text-slate-900">{estatisticasRevisao.total}</div>
                </div>
                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-700 uppercase">Confirmados</div>
                  <div className="text-xl font-extrabold text-emerald-900">{estatisticasRevisao.confirmados}</div>
                </div>
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-300">
                  <div className="text-[11px] font-bold text-amber-800 uppercase">Verificar</div>
                  <div className="text-xl font-extrabold text-amber-900">{estatisticasRevisao.verificar}</div>
                </div>
                <div className="bg-red-50 p-3 rounded-xl border border-red-200">
                  <div className="text-[11px] font-bold text-red-700 uppercase">Com Erro</div>
                  <div className="text-xl font-extrabold text-red-900">{estatisticasRevisao.comErro}</div>
                </div>
              </div>

              {/* Erros bloqueantes */}
              {validacaoRevisao.possuiErrosBloqueantes && (
                <div className="p-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-950 space-y-1.5">
                  <div className="font-extrabold text-sm flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                    Corrija os erros abaixo antes de confirmar e gerar a escala:
                  </div>
                  <ul className="list-disc pl-6 text-xs space-y-0.5">
                    {validacaoRevisao.resumoErrosBloqueantes.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Alertas não bloqueantes (cobertura < 2 por ala hora a hora, campos sem turma/ala) */}
              {(avisosCoberturaAla.length > 0 || semTurmaOuAlaCount > 0) && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-1 text-xs">
                  <div className="font-extrabold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    Alertas de cobertura e consistência (verifique antes de confirmar):
                  </div>
                  {semTurmaOuAlaCount > 0 && (
                    <p>
                      • {semTurmaOuAlaCount} linha(s) de trabalho estão sem Turma (Ímpar/Par) ou sem Ala (Gasolina/Diesel) definida.
                    </p>
                  )}
                  {avisosCoberturaAla.slice(0, 4).map((av) => (
                    <p key={av.id}>• {av.descricao}</p>
                  ))}
                  {avisosCoberturaAla.length > 4 && (
                    <p className="font-semibold">
                      • ... e mais {avisosCoberturaAla.length - 4} alerta(s) de cobertura abaixo de 2 por ala.
                    </p>
                  )}
                </div>
              )}

              {erroSalvar && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-semibold">
                  {erroSalvar}
                </div>
              )}

              {avisosDocumento.length > 0 && (
                <div className="p-3.5 rounded-xl bg-red-50 border-2 border-red-300 text-red-950 text-xs font-semibold space-y-1">
                  {avisosDocumento.map((aviso, i) => (
                    <p key={i}>⚠ {aviso}</p>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'GRADE', label: 'Grade do mês' },
                    { id: 'LISTA', label: 'Lista detalhada' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModoRevisao(m.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      modoRevisao === m.id
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
                <span className="text-[11px] text-slate-500">
                  Toque numa célula da grade para corrigir antes de salvar. Nada salva sem confirmar.
                </span>
              </div>

              {modoRevisao === 'GRADE' && (
                <GradeRevisaoEscala
                  registros={registros}
                  funcionarios={funcionariosCadastrados}
                  year={year}
                  month={month}
                  totalDiasMes={totalDiasMes}
                  onAtualizar={handleAtualizarRegistro}
                />
              )}

              {/* Barra de filtro, busca e botão Adicionar linha */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'TODOS', label: `Todos (${estatisticasRevisao.total})` },
                      { id: 'VERIFICAR', label: `Verificar (${estatisticasRevisao.verificar + estatisticasRevisao.comErro})` },
                      { id: 'ERROS', label: `Com Erro (${estatisticasRevisao.comErro})` },
                      { id: 'CONFIRMADOS', label: `Confirmados (${estatisticasRevisao.confirmados})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroStatus(f.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        filtroStatus === f.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={buscaFuncionario}
                      onChange={(e) => setBuscaFuncionario(e.target.value)}
                      placeholder="Buscar funcionário..."
                      className="w-full sm:w-52 min-h-[44px] pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAdicionarLinha}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Adicionar linha
                  </button>
                </div>
              </div>

              {modoRevisao === 'LISTA' && (
              <>
              {/* Lista mobile (cards < md) */}
              <div className="space-y-3 md:hidden">
                {registrosFiltrados.length === 0 ? (
                  <div className="bg-white p-6 rounded-xl border border-slate-200 text-center text-xs text-slate-500">
                    Nenhuma linha encontrada com o filtro atual.
                  </div>
                ) : (
                  registrosFiltrados.map((rec) => {
                    const errosLinha = validacaoRevisao.errosBloqueantesPorLinha[rec.id] || [];
                    const avisosLinha = validacaoRevisao.avisosPorLinha[rec.id] || [];
                    const temErro = errosLinha.length > 0;
                    const temIncerteza = Boolean(rec.camposIncertos && rec.camposIncertos.length > 0);

                    return (
                      <div
                        key={rec.id}
                        className={`bg-white rounded-xl p-4 border-2 space-y-3 ${
                          temErro
                            ? 'border-red-400 bg-red-50/30'
                            : temIncerteza || rec.status !== 'CONFIRMADO'
                            ? 'border-amber-400 bg-amber-50/30'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            {temErro && (
                              <span className="px-2 py-0.5 rounded bg-red-100 text-red-900 border border-red-300 text-[11px] font-bold">
                                Erro — Corrigir
                              </span>
                            )}
                            {!temErro && (temIncerteza || rec.status !== 'CONFIRMADO') && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                                Verificar leitura
                              </span>
                            )}
                            {!temErro && !temIncerteza && rec.status === 'CONFIRMADO' && (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold">
                                Confirmado
                              </span>
                            )}
                            {rec.folgaComAsterisco && (
                              <span className="px-2 py-0.5 rounded bg-yellow-200 text-yellow-950 border border-yellow-500 text-[11px] font-extrabold">
                                FOLGA* — compensatória (feriado)
                              </span>
                            )}
                            {rec.observation && rec.status !== 'CONFIRMADO' && (
                              <span className="w-full text-[11px] text-slate-600">{rec.observation}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoverLinha(rec.id)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-red-600 hover:bg-red-100"
                            aria-label="Remover linha"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-2.5 text-xs">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Funcionário{' '}
                              {(!rec.employeeId || rec.camposIncertos?.includes('nome')) && (
                                <span className="text-amber-700">(não reconhecido / verificar)</span>
                              )}
                            </label>
                            <select
                              value={rec.employeeId || ''}
                              onChange={(e) => {
                                const func = funcionariosCadastrados.find((f) => f.id === e.target.value);
                                handleAtualizarRegistro(rec.id, {
                                  employeeId: e.target.value || null,
                                  employeeName: func ? func.nome : 'Não identificado',
                                });
                              }}
                              className={`w-full min-h-[44px] px-3 py-2 rounded-xl border font-bold ${
                                !rec.employeeId
                                  ? 'border-red-400 bg-red-50'
                                  : rec.camposIncertos?.includes('nome')
                                  ? 'border-amber-400 bg-amber-50'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              <option value="">-- Selecione o funcionário --</option>
                              {funcionariosCadastrados.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.nome}
                                </option>
                              ))}
                            </select>
                            {rec.rawEmployeeText && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Lido na foto: &quot;{rec.rawEmployeeText}&quot;
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">Dia do Mês</label>
                              <select
                                value={rec.day}
                                onChange={(e) =>
                                  handleAtualizarRegistro(rec.id, { day: Number(e.target.value) || 1 })
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                              >
                                {listaDiasMes.map((d) => (
                                  <option key={d} value={d}>
                                    Dia {String(d).padStart(2, '0')}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-slate-700 mb-1">Tipo</label>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAtualizarRegistro(rec.id, {
                                    isFolga: !rec.isFolga,
                                    shiftId: !rec.isFolga ? 'FOLGA' : 'CUSTOM',
                                    horarioInicio: !rec.isFolga ? '00:00' : '06:00',
                                    horarioFim: !rec.isFolga ? '00:00' : '18:00',
                                  })
                                }
                                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border font-bold ${
                                  rec.isFolga
                                    ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                                    : 'bg-slate-100 border-slate-300 text-slate-800'
                                }`}
                              >
                                {rec.isFolga ? 'FOLGA' : 'TRABALHO'}
                              </button>
                            </div>
                          </div>

                          {!rec.isFolga && (
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block font-bold text-slate-700 mb-1">Entrada</label>
                                <input
                                  type="time"
                                  value={rec.horarioInicio}
                                  onChange={(e) =>
                                    handleAtualizarRegistro(rec.id, {
                                      shiftId: 'CUSTOM',
                                      horarioInicio: e.target.value,
                                      isFolga: false,
                                    })
                                  }
                                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                                />
                              </div>
                              <div>
                                <label className="block font-bold text-slate-700 mb-1">Saída</label>
                                <input
                                  type="time"
                                  value={rec.horarioFim}
                                  onChange={(e) =>
                                    handleAtualizarRegistro(rec.id, {
                                      shiftId: 'CUSTOM',
                                      horarioFim: e.target.value,
                                      isFolga: false,
                                    })
                                  }
                                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                                />
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">Turma</label>
                              <select
                                value={rec.turma || ''}
                                onChange={(e) =>
                                  handleAtualizarRegistro(rec.id, {
                                    turma: (e.target.value as TurmaEscala) || null,
                                  })
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                              >
                                <option value="">Sem turma</option>
                                <option value="IMPAR">Turma Ímpar</option>
                                <option value="PAR">Turma Par</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">Ala</label>
                              <select
                                value={rec.ala || ''}
                                onChange={(e) =>
                                  handleAtualizarRegistro(rec.id, {
                                    ala: (e.target.value as AlaTrabalho) || null,
                                  })
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                              >
                                <option value="">Sem ala</option>
                                <option value="GASOLINA">Gasolina</option>
                                <option value="DIESEL">Diesel</option>
                              </select>
                            </div>
                          </div>

                          {(errosLinha.length > 0 || avisosLinha.length > 0) && (
                            <div className="text-[11px] space-y-0.5 pt-1">
                              {errosLinha.map((err, i) => (
                                <div key={i} className="text-red-700 font-bold">
                                  • {err}
                                </div>
                              ))}
                              {avisosLinha.map((av, i) => (
                                <div key={i} className="text-amber-800 font-semibold">
                                  • {av}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Tabela Desktop (>= md) */}
              <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto max-h-[430px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Funcionário</th>
                        <th className="p-2.5 w-24">Dia</th>
                        <th className="p-2.5 w-24">Folga</th>
                        <th className="p-2.5 w-60">Horário (Início / Fim / Padrão)</th>
                        <th className="p-2.5 w-32">Turma</th>
                        <th className="p-2.5 w-32">Ala</th>
                        <th className="p-2.5 w-44">Status / Alertas</th>
                        <th className="p-2.5 w-14 text-center">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {registrosFiltrados.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="p-6 text-center text-slate-500">
                            Nenhuma linha encontrada com o filtro selecionado.
                          </td>
                        </tr>
                      ) : (
                        registrosFiltrados.map((rec) => {
                          const errosLinha = validacaoRevisao.errosBloqueantesPorLinha[rec.id] || [];
                          const avisosLinha = validacaoRevisao.avisosPorLinha[rec.id] || [];
                          const temErro = errosLinha.length > 0;
                          const incertos = rec.camposIncertos || [];

                          return (
                            <tr
                              key={rec.id}
                              className={
                                temErro
                                  ? 'bg-red-50/40'
                                  : incertos.length > 0 || rec.status !== 'CONFIRMADO'
                                  ? 'bg-amber-50/35'
                                  : 'hover:bg-slate-50'
                              }
                            >
                              <td className="p-2.5">
                                <select
                                  value={rec.employeeId || ''}
                                  onChange={(e) => {
                                    const func = funcionariosCadastrados.find((f) => f.id === e.target.value);
                                    handleAtualizarRegistro(rec.id, {
                                      employeeId: e.target.value || null,
                                      employeeName: func ? func.nome : 'Não identificado',
                                    });
                                  }}
                                  className={`w-full px-2.5 py-2 rounded-lg border font-bold ${
                                    !rec.employeeId
                                      ? 'border-red-400 bg-red-50 text-red-900'
                                      : incertos.includes('nome')
                                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                                      : 'border-slate-300 bg-white text-slate-900'
                                  }`}
                                >
                                  <option value="">-- Não reconhecido (selecione) --</option>
                                  {funcionariosCadastrados.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.nome}
                                    </option>
                                  ))}
                                </select>
                                {rec.rawEmployeeText && (
                                  <div className="text-[10px] text-slate-500 mt-0.5">
                                    Foto: &quot;{rec.rawEmployeeText}&quot;
                                  </div>
                                )}
                              </td>

                              <td className="p-2.5">
                                <select
                                  value={rec.day}
                                  onChange={(e) =>
                                    handleAtualizarRegistro(rec.id, { day: Number(e.target.value) || 1 })
                                  }
                                  className={`w-full px-2 py-2 rounded-lg border font-bold ${
                                    incertos.includes('dia')
                                      ? 'border-amber-400 bg-amber-50'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {listaDiasMes.map((d) => (
                                    <option key={d} value={d}>
                                      Dia {String(d).padStart(2, '0')}
                                    </option>
                                  ))}
                                </select>
                              </td>

                              <td className="p-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAtualizarRegistro(rec.id, {
                                      isFolga: !rec.isFolga,
                                      shiftId: !rec.isFolga ? 'FOLGA' : 'CUSTOM',
                                      horarioInicio: !rec.isFolga ? '00:00' : '06:00',
                                      horarioFim: !rec.isFolga ? '00:00' : '18:00',
                                    })
                                  }
                                  className={`w-full px-2.5 py-2 rounded-lg border font-bold cursor-pointer ${
                                    rec.isFolga
                                      ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                                      : 'bg-slate-100 border-slate-300 text-slate-700'
                                  }`}
                                >
                                  {rec.isFolga ? 'FOLGA' : 'TRABALHO'}
                                </button>
                              </td>

                              <td className="p-2.5">
                                {rec.isFolga ? (
                                  <span className="text-emerald-800 font-bold">Dia de Folga (DSR)</span>
                                ) : (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="time"
                                        value={rec.horarioInicio}
                                        onChange={(e) =>
                                          handleAtualizarRegistro(rec.id, {
                                            shiftId: 'CUSTOM',
                                            horarioInicio: e.target.value,
                                            isFolga: false,
                                          })
                                        }
                                        className={`w-24 px-2 py-1.5 rounded-lg border font-bold ${
                                          incertos.includes('horario') || !validarHorarioHhMm(rec.horarioInicio)
                                            ? 'border-amber-400 bg-amber-50'
                                            : 'border-slate-300 bg-white'
                                        }`}
                                      />
                                      <span className="text-slate-400">às</span>
                                      <input
                                        type="time"
                                        value={rec.horarioFim}
                                        onChange={(e) =>
                                          handleAtualizarRegistro(rec.id, {
                                            shiftId: 'CUSTOM',
                                            horarioFim: e.target.value,
                                            isFolga: false,
                                          })
                                        }
                                        className={`w-24 px-2 py-1.5 rounded-lg border font-bold ${
                                          incertos.includes('horario') || !validarHorarioHhMm(rec.horarioFim)
                                            ? 'border-amber-400 bg-amber-50'
                                            : 'border-slate-300 bg-white'
                                        }`}
                                      />
                                    </div>
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const preset = PRESETS_HORARIO.find((p) => p.label === e.target.value);
                                        if (preset) {
                                          handleAtualizarRegistro(rec.id, {
                                            shiftId: 'CUSTOM',
                                            horarioInicio: preset.inicio,
                                            horarioFim: preset.fim,
                                            isFolga: false,
                                          });
                                        }
                                      }}
                                      className="w-full px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-600"
                                    >
                                      <option value="">Aplicar horário padrão...</option>
                                      {PRESETS_HORARIO.map((p) => (
                                        <option key={p.label} value={p.label}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </td>

                              <td className="p-2.5">
                                <select
                                  value={rec.turma || ''}
                                  onChange={(e) =>
                                    handleAtualizarRegistro(rec.id, {
                                      turma: (e.target.value as TurmaEscala) || null,
                                    })
                                  }
                                  className={`w-full px-2 py-2 rounded-lg border font-bold ${
                                    incertos.includes('turma')
                                      ? 'border-amber-400 bg-amber-50'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  <option value="">Sem turma</option>
                                  <option value="IMPAR">Ímpar</option>
                                  <option value="PAR">Par</option>
                                </select>
                              </td>

                              <td className="p-2.5">
                                <select
                                  value={rec.ala || ''}
                                  onChange={(e) =>
                                    handleAtualizarRegistro(rec.id, {
                                      ala: (e.target.value as AlaTrabalho) || null,
                                    })
                                  }
                                  className={`w-full px-2 py-2 rounded-lg border font-bold ${
                                    incertos.includes('ala')
                                      ? 'border-amber-400 bg-amber-50'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  <option value="">Sem ala</option>
                                  <option value="GASOLINA">Gasolina</option>
                                  <option value="DIESEL">Diesel</option>
                                </select>
                              </td>

                              <td className="p-2.5">
                                {temErro ? (
                                  <div className="space-y-0.5 text-[11px] text-red-700 font-bold">
                                    {errosLinha.map((err, i) => (
                                      <div key={i}>• {err}</div>
                                    ))}
                                  </div>
                                ) : incertos.length > 0 || rec.status !== 'CONFIRMADO' ? (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                                      <AlertTriangle className="w-3 h-3" />
                                      Verificar ({incertos.join(', ') || 'leitura'})
                                    </span>
                                    {avisosLinha.map((av, i) => (
                                      <div key={i} className="text-[10px] text-amber-800">
                                        {av}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold">
                                      <Check className="w-3 h-3" />
                                      Confirmado
                                    </span>
                                    {avisosLinha.map((av, i) => (
                                      <div key={i} className="text-[10px] text-amber-800">
                                        {av}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>

                              <td className="p-2.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoverLinha(rec.id)}
                                  className="p-2 rounded-lg text-red-600 hover:bg-red-100 transition cursor-pointer"
                                  title="Remover linha"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              </>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* ETAPA 4: SUÍTE DE TESTES DO VALIDADOR */}
          {/* ================================================================= */}
          {etapa === 'TESTES' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    Suíte de Testes Anti-Alucinação
                  </h4>
                  <p className="text-xs text-slate-500">
                    Verifica que a importação não cria funcionários nem horários fictícios.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEtapa(registros.length > 0 ? 'REVISAO' : 'UPLOAD')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Voltar
                </button>
              </div>

              <div className="space-y-2">
                {resultadosTestes.map((t) => (
                  <div
                    key={t.id}
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      t.passou
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-red-50 border-red-200 text-red-950'
                    }`}
                  >
                    {t.passou ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-bold">
                        {t.descricao} — {t.passou ? 'PASSOU' : 'FALHOU'}
                      </div>
                      <div className="font-mono text-[11px] opacity-80 mt-0.5">{t.detalhe}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="bg-slate-900 px-4 sm:px-6 py-4 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-white">
          <div className="text-xs text-slate-300">
            {etapa === 'REVISAO' ? (
              <span>
                Revisando <strong>{registros.length}</strong> registro(s) via{' '}
                <strong>{motorUtilizado}</strong>. A escala atual só será alterada ao confirmar.
              </span>
            ) : (
              <span>Nenhuma alteração será aplicada sem sua confirmação na tela de revisão.</span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {etapa === 'REVISAO' && (
              <button
                type="button"
                onClick={() => setEtapa('UPLOAD')}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
            >
              Cancelar importação
            </button>

            {etapa === 'REVISAO' && (
              <button
                type="button"
                disabled={
                  salvandoNoPlanner ||
                  registros.length === 0 ||
                  validacaoRevisao.possuiErrosBloqueantes
                }
                onClick={handleConfirmarEGerarEscala}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle className="w-4 h-4" />
                {salvandoNoPlanner
                  ? 'Gerando escala...'
                  : 'Confirmar e gerar escala'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
