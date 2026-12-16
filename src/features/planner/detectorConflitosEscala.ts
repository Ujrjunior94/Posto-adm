import {
  AlaTrabalho,
  Escala,
  EscalaStatus,
  Funcionario,
  HORISTA_HORARIO_FIM,
  HORISTA_HORARIO_INICIO,
  isHorarioHoristaReconhecido,
  TurmaEscala,
} from '../../types';
import { normalizarTextoComparacao } from '../../services/geminiOcrService';

export type TipoConflitoEscala =
  | 'INTERJORNADA_INSUFICIENTE' // Menos de 11h entre o término de um turno e o início do próximo
  | 'DOBRA_DE_TURNO_DIRETO' // Turnos colados ou consecutivos imediatos sem intervalo
  | 'DIAS_CONSECUTIVOS_SEM_DESCANSO' // Mais de 5 dias seguidos de trabalho sem folga (5x2, termo aditivo CCT)
  | 'TURNO_SEM_COBERTURA' // Turno com 0 colaboradores escalados no dia
  | 'COBERTURA_ABAIXO_DO_MINIMO' // Turno com menos colaboradores do que o mínimo configurado
  | 'COBERTURA_ALA_ABAIXO_MINIMO' // Hora do dia com < 2 colaboradores na ala Gasolina ou Diesel
  | 'HORARIO_INVALIDO' // Horário malformado, vazio ou entrada igual à saída
  | 'SOBREPOSICAO_HORARIO' // Sobreposição indevida entre dois turnos do mesmo colaborador
  | 'CAMPO_OBRIGATORIO_AUSENTE' // Funcionário/registro sem turma, sem ala ou sem horário
  | 'DUPLICIDADE_TURNO_MESMO_DIA'; // Mesmo funcionário com múltiplos turnos ativos no mesmo dia

export type SeveridadeConflito = 'CRITICO' | 'AVISO';

export interface CoberturaHoraDia {
  hora: number; // 0..23
  horaLabel: string; // '00h', '01h'...
  gasolina: number;
  diesel: number;
  semAla: number;
  total: number;
  abaixoMinimoGasolina: boolean;
  abaixoMinimoDiesel: boolean;
}

export interface ResumoCoberturaAlasDia {
  dia: number;
  dataIso: string;
  horas: CoberturaHoraDia[];
  horasCriticasGasolina: number[];
  horasCriticasDiesel: number[];
  minimoGasolinaDia: number;
  minimoDieselDia: number;
  temHistoricoMadrugadaAnterior: boolean;
}

export interface ConflitoEscala {
  id: string;
  tipo: TipoConflitoEscala;
  severidade: SeveridadeConflito;
  titulo: string;
  descricao: string;
  explicacaoLegal: string;
  funcionarioId?: string;
  funcionarioNome?: string;
  data: string; // YYYY-MM-DD
  dataFim?: string;
  diaMes: number;
  turnoId?: string; // T1, T2, T3, HOR, PLT
  turnoNome?: string;
  ala?: AlaTrabalho;
  horaCritica?: number;
  detalhes?: {
    horasDescanso?: number;
    diasConsecutivos?: number;
    coberturaAtual?: number;
    coberturaMinima?: number;
    horarioSaidaAnterior?: string;
    horarioEntradaSeguinte?: string;
    turnosConflitantes?: string[];
    horasCriticas?: number[];
  };
  sugestaoCorrecao: string;
}

export interface ConfiguracaoRegrasEscala {
  minimoColaboradoresPorTurno: Record<string, number>;
  minimoColaboradoresPadrao: number;
  horasMinimasInterjornada: number; // Padrão: 11 horas (CLT Art. 66)
  maximoDiasConsecutivos: number; // Padrão: 5 dias (Escala 5x2 / termo aditivo CCT 2026/2027)
  alertarTurnoDescoberto: boolean; // Padrão: true
  turnosMonitorados: Array<{ sigla: string; nome: string; inicioPadrao: string; fimPadrao: string }>;
  validarCoberturaPorAlaHoraAHora?: boolean; // Padrão: automático quando há alas/12x36
  minimoPorAlaPorHora?: number; // Padrão: 2 pessoas por ala em todos os horários
  exigirTurmaEAla?: boolean; // Padrão: false (true em 12x36 ou revisão com alas)
}

export const REGRAS_PADRAO_ESCALA: ConfiguracaoRegrasEscala = {
  minimoColaboradoresPorTurno: {
    T1: 1, // Pelo menos 1 no 1º Turno (Manhã)
    T2: 1, // Pelo menos 1 no 2º Turno (Tarde)
    T3: 1, // Pelo menos 1 no 3º Turno (Noite)
    HOR: 0,
    PLT: 0,
  },
  minimoColaboradoresPadrao: 1,
  horasMinimasInterjornada: 11,
  maximoDiasConsecutivos: 5,
  alertarTurnoDescoberto: true,
  turnosMonitorados: [
    { sigla: 'T1', nome: '1º Turno (Manhã 06h-15h24)', inicioPadrao: '06:00', fimPadrao: '15:24' },
    { sigla: 'T2', nome: '2º Turno (Tarde 13h-22h24)', inicioPadrao: '13:00', fimPadrao: '22:24' },
    { sigla: 'T3', nome: '3º Turno (Noite 22h-07h24)', inicioPadrao: '22:00', fimPadrao: '07:24' },
  ],
  minimoPorAlaPorHora: 2,
};

/**
 * Valida se uma string está no formato HH:MM válido (00:00 a 23:59)
 */
export function validarHorarioHhMm(hora?: string): boolean {
  if (!hora || typeof hora !== 'string') return false;
  const match = hora.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return Boolean(match);
}

/**
 * Converte HH:MM para minutos desde 00:00 (0..1439)
 */
export function converterHoraParaMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Converte data (YYYY-MM-DD) e hora (HH:MM) para timestamp numérico em milissegundos
 */
function calcularTimestamp(dataIso: string, horaHhMm: string, diaOffset: number = 0): number {
  if (!dataIso) return 0;
  const [ano, mes, dia] = dataIso.split('-').map(Number);
  const [hora, min] = (horaHhMm || '00:00').split(':').map(Number);
  const d = new Date(ano, mes - 1, dia + diaOffset, hora || 0, min || 0, 0, 0);
  return d.getTime();
}

/**
 * Extrai a sigla padronizada do turno (T1, T2, T3, HOR, PLT)
 */
export function normalizarSiglaTurno(
  turno?: string,
  horarioInicio?: string,
  horarioFim?: string
): string {
  const t = (turno || '').toLowerCase();
  const h = (horarioInicio || '').trim();

  if (
    t.includes('plantão') ||
    t.includes('plantao') ||
    t.includes('12x36') ||
    t === 'plt' ||
    t.includes('06h-18h') ||
    t.includes('10h-22h') ||
    t.includes('18h-06h')
  ) {
    return 'PLT';
  }
  // Horista atual 09-18h24, anterior 09-18h e legado 08-14h são reconhecidos como HOR.
  if (t.includes('horista') || t === 'hor' || isHorarioHoristaReconhecido(h, (horarioFim || '').trim()))
    return 'HOR';
  if (t.includes('noite') || t.includes('turno 3') || t === 't3' || h.startsWith('22:') || h.startsWith('23:')) {
    return 'T3';
  }
  // T1 - Manhã (06h - 15h24; legado 06h - 14h também reconhecido / 1T / T1)
  if (
    t.includes('turno 1') ||
    t.includes('manhã') ||
    t.includes('manha') ||
    t.includes('1t') ||
    t === 't1' ||
    t === '1' ||
    t.includes('06h') ||
    t.includes('06-14') ||
    h.startsWith('05:') ||
    h.startsWith('06:') ||
    h.startsWith('07:')
  ) {
    return 'T1';
  }
  // T2 - Tarde (13h - 22h24; legado 14h - 22h também reconhecido / 2T / T2)
  if (
    t.includes('turno 2') ||
    t.includes('tarde') ||
    t.includes('vespertino') ||
    t.includes('2t') ||
    t === 't2' ||
    t === '2' ||
    t.includes('13-22') ||
    t.includes('14-22') ||
    ((t.includes('13h') || t.includes('14h')) && !t.includes('06h')) ||
    h.startsWith('12:') ||
    h.startsWith('13:') ||
    h.startsWith('14:') ||
    h.startsWith('15:')
  ) {
    return 'T2';
  }
  return 'T1';
}

/**
 * Obtém horários de entrada e saída padrão para uma sigla de turno
 */
export function obterHorariosPadraoTurno(sigla: string, entradaInformada?: string, saidaInformada?: string) {
  if (entradaInformada && saidaInformada && entradaInformada !== '00:00' && saidaInformada !== '00:00') {
    return { inicio: entradaInformada, fim: saidaInformada };
  }
  switch (sigla) {
    case 'T1':
      return { inicio: '06:00', fim: '15:24' };
    case 'T2':
      return { inicio: '13:00', fim: '22:24' };
    case 'T3':
      return { inicio: '22:00', fim: '07:24' };
    case 'HOR':
      // Sem horário informado, usa o oficial atual. Registro legado com 08:00-14:00
      // informado é preservado acima (descanso calculado pelo horário realmente salvo).
      return { inicio: HORISTA_HORARIO_INICIO, fim: HORISTA_HORARIO_FIM };
    case 'PLT':
      return { inicio: '06:00', fim: '18:00' };
    default:
      return { inicio: '06:00', fim: '15:24' };
  }
}

export interface ResultadoAuditoriaConflitos {
  conflitos: ConflitoEscala[];
  conflitosCriticos: ConflitoEscala[];
  conflitosAvisos: ConflitoEscala[];
  estatisticas: {
    total: number;
    criticos: number;
    avisos: number;
    interjornadas: number;
    diasSemDescanso: number;
    faltaCobertura: number;
    faltaCoberturaAlas: number;
    horariosInvalidos: number;
    sobreposicoes: number;
    camposAusentes: number;
    duplicidades: number;
  };
  mapaConflitosPorCelula: Record<string, ConflitoEscala[]>;
  mapaConflitosPorDia: Record<number, ConflitoEscala[]>;
  coberturaPorDia: Record<number, Record<string, number>>;
  coberturaHorariaPorDia: Record<number, ResumoCoberturaAlasDia>;
  turnosDescobertosPorDia: Record<number, string[]>;
  modo12x36Detectado: boolean;
}

function resolveAlaEscala(esc: Escala, func?: Funcionario): AlaTrabalho | undefined {
  if (esc.ala === 'GASOLINA' || esc.ala === 'DIESEL') return esc.ala;
  if (func?.ala === 'GASOLINA' || func?.ala === 'DIESEL') return func.ala;
  const obs = `${esc.observacao || ''} ${esc.turno || ''} ${func?.setor || ''} ${func?.funcao || ''}`.toLowerCase();
  if (obs.includes('diesel')) return 'DIESEL';
  if (obs.includes('gasolina')) return 'GASOLINA';
  return undefined;
}

function resolveTurmaEscala(esc: Escala, func?: Funcionario): TurmaEscala | undefined {
  if (esc.turma === 'IMPAR' || esc.turma === 'PAR') return esc.turma;
  if (func?.turma === 'IMPAR' || func?.turma === 'PAR') return func.turma;
  return undefined;
}

function formatarListaHoras(horas: number[]): string {
  if (horas.length === 0) return '';
  const ordenadas = Array.from(new Set(horas)).sort((a, b) => a - b);
  return ordenadas.map((h) => `${String(h).padStart(2, '0')}h`).join(', ');
}

/**
 * Motor Principal de Auditoria Automática de Conflitos e Cobertura Hora a Hora do Planner
 */
export function analisarConflitosEscala(params: {
  funcionarios: Funcionario[];
  escalas: Escala[];
  anoMes: string; // YYYY-MM
  config?: Partial<ConfiguracaoRegrasEscala>;
}): ResultadoAuditoriaConflitos {
  const { funcionarios, escalas, anoMes } = params;
  const config: ConfiguracaoRegrasEscala = {
    ...REGRAS_PADRAO_ESCALA,
    ...(params.config || {}),
    minimoColaboradoresPorTurno: {
      ...REGRAS_PADRAO_ESCALA.minimoColaboradoresPorTurno,
      ...(params.config?.minimoColaboradoresPorTurno || {}),
    },
    minimoPorAlaPorHora: params.config?.minimoPorAlaPorHora ?? 2,
  };

  const [anoStr, mesStr] = anoMes.split('-');
  const ano = parseInt(anoStr, 10) || new Date().getFullYear();
  const mes = parseInt(mesStr, 10) || new Date().getMonth() + 1;
  const diasNoMes = new Date(ano, mes, 0).getDate();

  // Data do último dia do mês anterior (YYYY-MM-DD) para spillover da virada da noite 18h–06h no Dia 01
  const dataUltimoDiaMesAnterior = new Date(ano, mes - 1, 0);
  const isoMesAnteriorFim = `${dataUltimoDiaMesAnterior.getFullYear()}-${String(
    dataUltimoDiaMesAnterior.getMonth() + 1
  ).padStart(2, '0')}-${String(dataUltimoDiaMesAnterior.getDate()).padStart(2, '0')}`;

  const conflitos: ConflitoEscala[] = [];
  const mapaConflitosPorCelula: Record<string, ConflitoEscala[]> = {};
  const mapaConflitosPorDia: Record<number, ConflitoEscala[]> = {};
  const coberturaPorDia: Record<number, Record<string, number>> = {};
  const coberturaHorariaPorDia: Record<number, ResumoCoberturaAlasDia> = {};
  const turnosDescobertosPorDia: Record<number, string[]> = {};

  for (let d = 1; d <= diasNoMes; d++) {
    coberturaPorDia[d] = {
      T1: 0,
      T2: 0,
      T3: 0,
      HOR: 0,
      PLT: 0,
      totalTrabalho: 0,
      totalFolga: 0,
    };
    turnosDescobertosPorDia[d] = [];
    mapaConflitosPorDia[d] = [];
  }

  const funcionariosPorId = new Map<string, Funcionario>();
  const funcionariosPorNomeNorm = new Map<string, Funcionario>();
  funcionarios.forEach((f) => {
    funcionariosPorId.set(f.id, f);
    funcionariosPorNomeNorm.set(normalizarTextoComparacao(f.nome), f);
  });

  const escalasMes = escalas.filter((e) => e.data && e.data.startsWith(anoMes));
  const escalasMesAnteriorFim = escalas.filter(
    (e) => e.data === isoMesAnteriorFim && (e.status === 'TRABALHO' || e.status === 'PLANTAO')
  );
  const temHistoricoDiaAnterior = escalasMesAnteriorFim.length > 0;

  // Detecta se o mês opera em regime 12x36 ou usa alas Gasolina/Diesel
  const temModalidade12x36 = escalasMes.some(
    (e) =>
      e.modalidade === '12x36' ||
      String(e.turno || '').toLowerCase().includes('12x36') ||
      (e.horarioInicio === '06:00' && e.horarioFim === '18:00') ||
      (e.horarioInicio === '10:00' && e.horarioFim === '22:00') ||
      (e.horarioInicio === '18:00' && e.horarioFim === '06:00')
  );

  const temAlasDefinidas =
    escalasMes.some((e) => Boolean(e.ala)) ||
    funcionarios.some((f) => f.ala === 'GASOLINA' || f.ala === 'DIESEL');

  const validarPorAla =
    config.validarCoberturaPorAlaHoraAHora !== undefined
      ? config.validarCoberturaPorAlaHoraAHora
      : temModalidade12x36 || temAlasDefinidas;

  const exigirTurmaEAla = config.exigirTurmaEAla ?? temModalidade12x36;

  // Estrutura horária: coberturaHora[dia][hora] -> { gasolina, diesel, semAla }
  const gradeHoraria: Record<number, Array<{ gasolina: number; diesel: number; semAla: number }>> = {};
  for (let d = 1; d <= diasNoMes; d++) {
    gradeHoraria[d] = Array.from({ length: 24 }, () => ({
      gasolina: 0,
      diesel: 0,
      semAla: 0,
    }));
  }

  // Função auxiliar para contabilizar horas de um turno ativo na grade do mês
  const registrarTurnoNaGradeHoraria = (
    diaBase: number, // 0 para último dia do mês anterior, 1..diasNoMes para mês atual
    inicio: string,
    fim: string,
    ala?: AlaTrabalho
  ) => {
    if (!validarHorarioHhMm(inicio) || !validarHorarioHhMm(fim)) return;
    const startMin = converterHoraParaMinutos(inicio);
    const endMin = converterHoraParaMinutos(fim);
    if (startMin === endMin) return;

    const addSlot = (diaTarget: number, horaIdx: number) => {
      if (diaTarget < 1 || diaTarget > diasNoMes || horaIdx < 0 || horaIdx > 23) return;
      const cell = gradeHoraria[diaTarget][horaIdx];
      if (ala === 'GASOLINA') cell.gasolina++;
      else if (ala === 'DIESEL') cell.diesel++;
      else cell.semAla++;
    };

    if (endMin > startMin) {
      // Mesmo dia [startMin, endMin)
      if (diaBase >= 1 && diaBase <= diasNoMes) {
        for (let h = 0; h < 24; h++) {
          const hStart = h * 60;
          const hEnd = (h + 1) * 60;
          if (Math.min(endMin, hEnd) > Math.max(startMin, hStart)) {
            addSlot(diaBase, h);
          }
        }
      }
    } else {
      // Virada da noite (ex: 18:00 -> 06:00): cobre [startMin, 1440) no diaBase e [0, endMin) no diaBase + 1
      if (diaBase >= 1 && diaBase <= diasNoMes) {
        for (let h = 0; h < 24; h++) {
          const hStart = h * 60;
          const hEnd = (h + 1) * 60;
          if (Math.min(1440, hEnd) > Math.max(startMin, hStart)) {
            addSlot(diaBase, h);
          }
        }
      }
      const diaSeguinte = diaBase + 1;
      if (diaSeguinte >= 1 && diaSeguinte <= diasNoMes) {
        for (let h = 0; h < 24; h++) {
          const hStart = h * 60;
          const hEnd = (h + 1) * 60;
          if (Math.min(endMin, hEnd) > Math.max(0, hStart)) {
            addSlot(diaSeguinte, h);
          }
        }
      }
    }
  };

  // Inclui virada da noite do último dia do mês anterior, se existir nos dados carregados
  escalasMesAnteriorFim.forEach((esc) => {
    const func =
      funcionariosPorId.get(esc.funcionarioId) ||
      funcionariosPorNomeNorm.get(normalizarTextoComparacao(esc.funcionarioNome));
    const sigla = normalizarSiglaTurno(esc.turno, esc.horarioInicio, esc.horarioFim);
    const { inicio, fim } = obterHorariosPadraoTurno(sigla, esc.horarioInicio, esc.horarioFim);
    const ala = resolveAlaEscala(esc, func);
    registrarTurnoNaGradeHoraria(0, inicio, fim, ala);
  });

  interface ItemJornadaFuncionario {
    escalaId: string;
    dia: number;
    dataIso: string;
    siglaTurno: string;
    turnoNome: string;
    horarioInicio: string;
    horarioFim: string;
    horarioValido: boolean;
    status: EscalaStatus;
    tsInicio: number;
    tsFim: number;
    ala?: AlaTrabalho;
    turma?: TurmaEscala;
    escalaOriginal: Escala;
  }

  const jornadasPorFuncionario = new Map<string, ItemJornadaFuncionario[]>();
  const escalasPorFuncionarioMes = new Map<string, Escala[]>();

  // Agrupa e tabula a cobertura por dia e por hora
  escalasMes.forEach((esc) => {
    const diaNum = parseInt(esc.data.split('-')[2] || '0', 10);
    if (diaNum < 1 || diaNum > diasNoMes) return;

    const func =
      funcionariosPorId.get(esc.funcionarioId) ||
      funcionariosPorNomeNorm.get(normalizarTextoComparacao(esc.funcionarioNome));
    const funcKey = esc.funcionarioId || `nome:${normalizarTextoComparacao(esc.funcionarioNome)}`;

    if (!escalasPorFuncionarioMes.has(funcKey)) {
      escalasPorFuncionarioMes.set(funcKey, []);
    }
    escalasPorFuncionarioMes.get(funcKey)!.push(esc);

    const ehTrabalho = esc.status === 'TRABALHO' || esc.status === 'PLANTAO';
    const ehFolga = esc.status === 'FOLGA' || esc.status === 'FOLGA_COMPENSATORIA';
    const sigla = normalizarSiglaTurno(esc.turno, esc.horarioInicio, esc.horarioFim);

    if (ehTrabalho) {
      if (coberturaPorDia[diaNum][sigla] !== undefined) {
        coberturaPorDia[diaNum][sigla]++;
      }
      coberturaPorDia[diaNum].totalTrabalho++;

      const inicioInformado = (esc.horarioInicio || '').trim();
      const fimInformado = (esc.horarioFim || '').trim();
      const possuiHorarioExplicit =
        Boolean(inicioInformado || fimInformado) &&
        !(inicioInformado === '00:00' && fimInformado === '00:00');

      const { inicio, fim } = possuiHorarioExplicit
        ? { inicio: inicioInformado, fim: fimInformado }
        : esc.turno
        ? obterHorariosPadraoTurno(sigla)
        : { inicio: '', fim: '' };

      const horarioValido =
        validarHorarioHhMm(inicio) &&
        validarHorarioHhMm(fim) &&
        converterHoraParaMinutos(inicio) !== converterHoraParaMinutos(fim);

      const ala = resolveAlaEscala(esc, func);
      const turma = resolveTurmaEscala(esc, func);

      if (!horarioValido) {
        const conflitoHorario: ConflitoEscala = {
          id: `horario-inv-${esc.id}-${esc.data}`,
          tipo: 'HORARIO_INVALIDO',
          severidade: 'CRITICO',
          titulo: 'Horário de Trabalho Inválido ou Ausente',
          descricao: `${esc.funcionarioNome || func?.nome || 'Colaborador'} no dia ${String(diaNum).padStart(
            2,
            '0'
          )} está com horário inválido ("${inicio || 'vazio'}" até "${fim || 'vazio'}").`,
          explicacaoLegal: 'Todo dia de trabalho deve possuir horário de entrada e saída válidos no formato HH:MM e diferentes entre si.',
          funcionarioId: esc.funcionarioId,
          funcionarioNome: esc.funcionarioNome || func?.nome,
          data: esc.data,
          diaMes: diaNum,
          sugestaoCorrecao: 'Informe horário válido no formato HH:MM (ex.: 06:00 às 18:00) ou marque como Folga.',
        };
        conflitos.push(conflitoHorario);
        adicionarAoMapa(mapaConflitosPorCelula, `${esc.funcionarioId}_${esc.data}`, conflitoHorario);
        mapaConflitosPorDia[diaNum].push(conflitoHorario);
      } else {
        registrarTurnoNaGradeHoraria(diaNum, inicio, fim, ala);
      }

      if (exigirTurmaEAla && (!ala || !turma)) {
        const faltantes: string[] = [];
        if (!turma) faltantes.push('Turma (Ímpar/Par)');
        if (!ala) faltantes.push('Ala (Gasolina/Diesel)');

        const conflitoCampo: ConflitoEscala = {
          id: `campo-aus-${esc.id}-${esc.data}`,
          tipo: 'CAMPO_OBRIGATORIO_AUSENTE',
          severidade: 'AVISO',
          titulo: 'Cadastro de Turma/Ala Incompleto',
          descricao: `${esc.funcionarioNome || func?.nome || 'Colaborador'} no dia ${String(diaNum).padStart(
            2,
            '0'
          )} está sem ${faltantes.join(' e ')}.`,
          explicacaoLegal: 'Na operação por alas e turmas, cada colaborador ativo precisa de Turma e Ala definidas para garantir o dimensionamento correto.',
          funcionarioId: esc.funcionarioId,
          funcionarioNome: esc.funcionarioNome || func?.nome,
          data: esc.data,
          diaMes: diaNum,
          sugestaoCorrecao: 'Defina a Turma (Ímpar/Par) e a Ala (Gasolina/Diesel) do colaborador.',
        };
        conflitos.push(conflitoCampo);
        adicionarAoMapa(mapaConflitosPorCelula, `${esc.funcionarioId}_${esc.data}`, conflitoCampo);
        mapaConflitosPorDia[diaNum].push(conflitoCampo);
      }

      const [hIni] = (horarioValido ? inicio : '06:00').split(':').map(Number);
      const [hFim] = (horarioValido ? fim : '15:24').split(':').map(Number);
      const diaOffsetFim = hFim <= hIni ? 1 : 0;
      const tsInicio = calcularTimestamp(esc.data, horarioValido ? inicio : '06:00', 0);
      const tsFim = calcularTimestamp(esc.data, horarioValido ? fim : '15:24', diaOffsetFim);

      if (!jornadasPorFuncionario.has(funcKey)) {
        jornadasPorFuncionario.set(funcKey, []);
      }

      jornadasPorFuncionario.get(funcKey)!.push({
        escalaId: esc.id,
        dia: diaNum,
        dataIso: esc.data,
        siglaTurno: sigla,
        turnoNome: esc.turno || sigla,
        horarioInicio: inicio,
        horarioFim: fim,
        horarioValido,
        status: esc.status,
        tsInicio,
        tsFim,
        ala,
        turma,
        escalaOriginal: esc,
      });
    } else if (ehFolga) {
      coberturaPorDia[diaNum].totalFolga++;
    }
  });

  // =========================================================================
  // 1. AUDITORIA INDIVIDUAL: Duplicidades, Sobreposições, Interjornada e dias seguidos (5x2)
  // =========================================================================
  const todosFuncionariosKeys = Array.from(
    new Set([
      ...funcionarios.map((f) => f.id),
      ...Array.from(jornadasPorFuncionario.keys()),
    ])
  );

  todosFuncionariosKeys.forEach((fKey) => {
    const func = funcionariosPorId.get(fKey);
    const jornadas = jornadasPorFuncionario.get(fKey) || [];
    if (jornadas.length === 0) return;

    const nomeFunc = func?.nome || jornadas[0]?.escalaOriginal.funcionarioNome || 'Colaborador';
    const nomeNorm = normalizarTextoComparacao(nomeFunc);
    const funcIdReal = func?.id || jornadas[0]?.escalaOriginal.funcionarioId || fKey;

    jornadas.sort((a, b) => a.tsInicio - b.tsInicio);

    // 1.1 Duplicidade de escala ativa no mesmo dia
    const jornadasPorDia = new Map<number, ItemJornadaFuncionario[]>();
    jornadas.forEach((j) => {
      if (!jornadasPorDia.has(j.dia)) jornadasPorDia.set(j.dia, []);
      jornadasPorDia.get(j.dia)!.push(j);
    });

    jornadasPorDia.forEach((itensDia, dNum) => {
      if (itensDia.length > 1) {
        const dataIso = `${anoMes}-${String(dNum).padStart(2, '0')}`;
        const turnosStr = itensDia.map((it) => `${it.siglaTurno} (${it.horarioInicio}-${it.horarioFim})`).join(' e ');
        const conflito: ConflitoEscala = {
          id: `dup-${funcIdReal}-${dataIso}`,
          tipo: 'DUPLICIDADE_TURNO_MESMO_DIA',
          severidade: 'CRITICO',
          titulo: 'Múltiplos Turnos / Nome Duplicado no Mesmo Dia',
          descricao: `${nomeFunc} está escalado em mais de um turno no dia ${String(dNum).padStart(2, '0')}: ${turnosStr}.`,
          explicacaoLegal: 'Um colaborador não pode estar alocado em dois turnos simultâneos no mesmo dia.',
          funcionarioId: funcIdReal,
          funcionarioNome: nomeFunc,
          data: dataIso,
          diaMes: dNum,
          detalhes: {
            turnosConflitantes: itensDia.map((it) => it.turnoNome),
          },
          sugestaoCorrecao: 'Remova um dos lançamentos duplicados ou consolide em um único turno.',
        };
        conflitos.push(conflito);
        adicionarAoMapa(mapaConflitosPorCelula, `${funcIdReal}_${dataIso}`, conflito);
        adicionarAoMapa(mapaConflitosPorCelula, `nome:${nomeNorm}_${dataIso}`, conflito);
        mapaConflitosPorDia[dNum].push(conflito);
      }
    });

    // 1.2 Sobreposição de Horários (diferencaMs < 0) e Descanso Interjornada (< 11h)
    for (let i = 0; i < jornadas.length - 1; i++) {
      const atual = jornadas[i];
      const proximo = jornadas[i + 1];
      if (!atual.horarioValido || !proximo.horarioValido) continue;

      const diferencaMs = proximo.tsInicio - atual.tsFim;
      const horasDescanso = diferencaMs / (1000 * 60 * 60);

      if (diferencaMs < 0) {
        const conflitoSobreposicao: ConflitoEscala = {
          id: `sobrep-${funcIdReal}-${atual.dataIso}-${proximo.dataIso}-${i}`,
          tipo: 'SOBREPOSICAO_HORARIO',
          severidade: 'CRITICO',
          titulo: 'Sobreposição Indevida de Horários',
          descricao: `${nomeFunc}: turno ${atual.horarioInicio}–${atual.horarioFim} (dia ${String(atual.dia).padStart(
            2,
            '0'
          )}) sobrepõe o horário ${proximo.horarioInicio}–${proximo.horarioFim} (dia ${String(proximo.dia).padStart(
            2,
            '0'
          )}).`,
          explicacaoLegal: 'Dois turnos do mesmo colaborador não podem se cruzar no mesmo intervalo de horário.',
          funcionarioId: funcIdReal,
          funcionarioNome: nomeFunc,
          data: proximo.dataIso,
          diaMes: proximo.dia,
          turnoId: proximo.siglaTurno,
          turnoNome: proximo.turnoNome,
          detalhes: {
            horarioSaidaAnterior: `${atual.dataIso} às ${atual.horarioFim}`,
            horarioEntradaSeguinte: `${proximo.dataIso} às ${proximo.horarioInicio}`,
          },
          sugestaoCorrecao: 'Ajuste os horários de início/fim ou remova um dos turnos sobrepostos.',
        };
        conflitos.push(conflitoSobreposicao);
        adicionarAoMapa(mapaConflitosPorCelula, `${funcIdReal}_${proximo.dataIso}`, conflitoSobreposicao);
        adicionarAoMapa(mapaConflitosPorCelula, `nome:${nomeNorm}_${proximo.dataIso}`, conflitoSobreposicao);
        mapaConflitosPorDia[proximo.dia].push(conflitoSobreposicao);
      } else if (horasDescanso < config.horasMinimasInterjornada) {
        const ehDobraDireta = horasDescanso <= 1.0;
        const tipo: TipoConflitoEscala = ehDobraDireta ? 'DOBRA_DE_TURNO_DIRETO' : 'INTERJORNADA_INSUFICIENTE';
        const severidade: SeveridadeConflito = horasDescanso < 8 ? 'CRITICO' : 'AVISO';

        const conflito: ConflitoEscala = {
          id: `inter-${funcIdReal}-${atual.dataIso}-${proximo.dataIso}`,
          tipo,
          severidade,
          titulo: ehDobraDireta ? 'Dobra de Turno sem Descanso' : 'Descanso Interjornada Insuficiente (< 11h)',
          descricao: `${nomeFunc}: Sai do ${atual.siglaTurno} às ${atual.horarioFim} (Dia ${String(atual.dia).padStart(
            2,
            '0'
          )}) e entra no ${proximo.siglaTurno} às ${proximo.horarioInicio} (Dia ${String(proximo.dia).padStart(
            2,
            '0'
          )}). Descanso de apenas ${horasDescanso.toFixed(1)}h.`,
          explicacaoLegal:
            'CLT Artigo 66: Entre 2 (duas) jornadas de trabalho haverá um período mínimo de 11 (onze) horas consecutivas para descanso.',
          funcionarioId: funcIdReal,
          funcionarioNome: nomeFunc,
          data: proximo.dataIso,
          diaMes: proximo.dia,
          turnoId: proximo.siglaTurno,
          turnoNome: proximo.turnoNome,
          detalhes: {
            horasDescanso: Math.max(0, parseFloat(horasDescanso.toFixed(1))),
            horarioSaidaAnterior: `${atual.dataIso} às ${atual.horarioFim}`,
            horarioEntradaSeguinte: `${proximo.dataIso} às ${proximo.horarioInicio}`,
          },
          sugestaoCorrecao: `Altere o turno de entrada para permitir no mínimo 11h de repouso, ou insira uma Folga (S) no dia ${String(
            proximo.dia
          ).padStart(2, '0')}.`,
        };

        conflitos.push(conflito);
        adicionarAoMapa(mapaConflitosPorCelula, `${funcIdReal}_${proximo.dataIso}`, conflito);
        adicionarAoMapa(mapaConflitosPorCelula, `nome:${nomeNorm}_${proximo.dataIso}`, conflito);
        mapaConflitosPorDia[proximo.dia].push(conflito);
      }
    }

    // 1.3 Excesso de Dias Consecutivos Trabalhados sem Folga (escala 5x2: alerta acima de 5 dias seguidos)
    const diasTrabalhadosSet = new Set(jornadas.map((j) => j.dia));
    let diasConsecutivos = 0;
    let diaInicioStreak = 1;

    for (let d = 1; d <= diasNoMes; d++) {
      if (diasTrabalhadosSet.has(d)) {
        if (diasConsecutivos === 0) diaInicioStreak = d;
        diasConsecutivos++;

        if (diasConsecutivos > config.maximoDiasConsecutivos) {
          const dataIso = `${anoMes}-${String(d).padStart(2, '0')}`;
          const conflito: ConflitoEscala = {
            id: `dias-sem-descanso-${funcIdReal}-${dataIso}`,
            tipo: 'DIAS_CONSECUTIVOS_SEM_DESCANSO',
            severidade: diasConsecutivos >= 8 ? 'CRITICO' : 'AVISO',
            titulo: 'Mais de 5 dias seguidos de trabalho (5x2)',
            descricao: `${nomeFunc} está escalado há ${diasConsecutivos} dias consecutivos de trabalho (desde o dia ${String(
              diaInicioStreak
            ).padStart(2, '0')}) sem nenhuma folga DSR.`,
            explicacaoLegal:
              'Termo aditivo à CCT 2026/2027 (escala 5x2): 5 dias de trabalho e 2 folgas semanais de 24h, uma preferencialmente aos domingos, com teto de 42h semanais.',
            funcionarioId: funcIdReal,
            funcionarioNome: nomeFunc,
            data: dataIso,
            diaMes: d,
            detalhes: { diasConsecutivos },
            sugestaoCorrecao: `Conceda folga no dia ${String(d).padStart(2, '0')} para não passar de 5 dias seguidos na escala 5x2.`,
          };

          conflitos.push(conflito);
          adicionarAoMapa(mapaConflitosPorCelula, `${funcIdReal}_${dataIso}`, conflito);
          adicionarAoMapa(mapaConflitosPorCelula, `nome:${nomeNorm}_${dataIso}`, conflito);
          mapaConflitosPorDia[d].push(conflito);
        }
      } else {
        diasConsecutivos = 0;
      }
    }
  });

  // =========================================================================
  // 2. AUDITORIA COLETIVA: Cobertura por Turno + Cobertura Hora a Hora por Ala
  // =========================================================================
  const minPorAla = config.minimoPorAlaPorHora ?? 2;

  for (let d = 1; d <= diasNoMes; d++) {
    const dataIso = `${anoMes}-${String(d).padStart(2, '0')}`;
    const cobDia = coberturaPorDia[d];

    // 2.1 Cobertura Hora a Hora por Ala (Gasolina e Diesel separadas)
    const horasResumo: CoberturaHoraDia[] = [];
    const horasCriticasGasolina: number[] = [];
    const horasCriticasDiesel: number[] = [];

    for (let h = 0; h < 24; h++) {
      const counts = gradeHoraria[d][h];
      // No dia 1, 00h-05h depende do último plantão noturno do mês anterior se o histórico anterior não estiver carregado
      const ignorarMadrugadaDia1SemHistorico = d === 1 && h < 6 && !temHistoricoDiaAnterior;

      const abaixoMinG = validarPorAla && !ignorarMadrugadaDia1SemHistorico && counts.gasolina < minPorAla;
      const abaixoMinD = validarPorAla && !ignorarMadrugadaDia1SemHistorico && counts.diesel < minPorAla;

      if (abaixoMinG) horasCriticasGasolina.push(h);
      if (abaixoMinD) horasCriticasDiesel.push(h);

      horasResumo.push({
        hora: h,
        horaLabel: `${String(h).padStart(2, '0')}h`,
        gasolina: counts.gasolina,
        diesel: counts.diesel,
        semAla: counts.semAla,
        total: counts.gasolina + counts.diesel + counts.semAla,
        abaixoMinimoGasolina: abaixoMinG,
        abaixoMinimoDiesel: abaixoMinD,
      });
    }

    const horasConsideradas = horasResumo.filter((hr) => !(d === 1 && hr.hora < 6 && !temHistoricoDiaAnterior));
    coberturaHorariaPorDia[d] = {
      dia: d,
      dataIso,
      horas: horasResumo,
      horasCriticasGasolina,
      horasCriticasDiesel,
      minimoGasolinaDia: horasConsideradas.length
        ? Math.min(...horasConsideradas.map((x) => x.gasolina))
        : 0,
      minimoDieselDia: horasConsideradas.length
        ? Math.min(...horasConsideradas.map((x) => x.diesel))
        : 0,
      temHistoricoMadrugadaAnterior: d > 1 || temHistoricoDiaAnterior,
    };

    if (validarPorAla && cobDia.totalTrabalho > 0) {
      if (horasCriticasGasolina.length > 0) {
        const minEncontradoG = Math.min(...horasCriticasGasolina.map((h) => gradeHoraria[d][h].gasolina));
        const conflitoGas: ConflitoEscala = {
          id: `ala-gasolina-min-${d}`,
          tipo: 'COBERTURA_ALA_ABAIXO_MINIMO',
          severidade: minEncontradoG === 0 ? 'CRITICO' : 'AVISO',
          titulo: `Ala Gasolina abaixo de ${minPorAla} pessoas`,
          descricao: `Dia ${String(d).padStart(
            2,
            '0'
          )}: Ala Gasolina com menos de ${minPorAla} colaboradores nos horários: ${formatarListaHoras(
            horasCriticasGasolina
          )} (mínimo encontrado: ${minEncontradoG}).`,
          explicacaoLegal: `Regra operacional da pista: manter no mínimo ${minPorAla} colaboradores na Ala Gasolina em todas as 24h.`,
          data: dataIso,
          diaMes: d,
          ala: 'GASOLINA',
          detalhes: {
            coberturaAtual: minEncontradoG,
            coberturaMinima: minPorAla,
            horasCriticas: horasCriticasGasolina,
          },
          sugestaoCorrecao: 'Aloque mais frentistas na Ala Gasolina ou ajuste o reforço 10h–22h / plantão 18h–06h.',
        };
        conflitos.push(conflitoGas);
        mapaConflitosPorDia[d].push(conflitoGas);
      }

      if (horasCriticasDiesel.length > 0) {
        const minEncontradoD = Math.min(...horasCriticasDiesel.map((h) => gradeHoraria[d][h].diesel));
        const conflitoDiesel: ConflitoEscala = {
          id: `ala-diesel-min-${d}`,
          tipo: 'COBERTURA_ALA_ABAIXO_MINIMO',
          severidade: minEncontradoD === 0 ? 'CRITICO' : 'AVISO',
          titulo: `Ala Diesel abaixo de ${minPorAla} pessoas`,
          descricao: `Dia ${String(d).padStart(
            2,
            '0'
          )}: Ala Diesel com menos de ${minPorAla} colaboradores nos horários: ${formatarListaHoras(
            horasCriticasDiesel
          )} (mínimo encontrado: ${minEncontradoD}).`,
          explicacaoLegal: `Regra operacional da pista: manter no mínimo ${minPorAla} colaboradores na Ala Diesel em todas as 24h.`,
          data: dataIso,
          diaMes: d,
          ala: 'DIESEL',
          detalhes: {
            coberturaAtual: minEncontradoD,
            coberturaMinima: minPorAla,
            horasCriticas: horasCriticasDiesel,
          },
          sugestaoCorrecao: 'Aloque mais frentistas na Ala Diesel ou ative a inversão de reforço (10h–22h para 1G + 2D).',
        };
        conflitos.push(conflitoDiesel);
        mapaConflitosPorDia[d].push(conflitoDiesel);
      }
    }

    // 2.2 Cobertura clássica por Turno (T1, T2, T3) quando NÃO está em regime 12x36 puro
    if (config.alertarTurnoDescoberto && funcionarios.length > 0 && !temModalidade12x36) {
      config.turnosMonitorados.forEach((t) => {
        const qtdEscalados = cobDia[t.sigla] || 0;
        const minExigido = config.minimoColaboradoresPorTurno[t.sigla] ?? config.minimoColaboradoresPadrao;

        if (minExigido > 0) {
          if (qtdEscalados === 0) {
            turnosDescobertosPorDia[d].push(t.sigla);

            const conflito: ConflitoEscala = {
              id: `cob-zero-${d}-${t.sigla}`,
              tipo: 'TURNO_SEM_COBERTURA',
              severidade: 'CRITICO',
              titulo: `Turno Descoberto: ${t.nome}`,
              descricao: `O ${t.nome} está sem NENHUM colaborador escalado no dia ${String(d).padStart(
                2,
                '0'
              )}! O posto ficará desassistido neste horário.`,
              explicacaoLegal:
                'Regra Operacional: Cada turno ativo deve possuir no mínimo 1 colaborador escalado para garantir a operação do posto.',
              data: dataIso,
              diaMes: d,
              turnoId: t.sigla,
              turnoNome: t.nome,
              detalhes: { coberturaAtual: 0, coberturaMinima: minExigido },
              sugestaoCorrecao: `Escale pelo menos ${minExigido} colaborador(es) no ${t.sigla} para o dia ${String(
                d
              ).padStart(2, '0')}.`,
            };

            conflitos.push(conflito);
            mapaConflitosPorDia[d].push(conflito);
          } else if (qtdEscalados < minExigido) {
            const conflito: ConflitoEscala = {
              id: `cob-abaixo-${d}-${t.sigla}`,
              tipo: 'COBERTURA_ABAIXO_DO_MINIMO',
              severidade: 'AVISO',
              titulo: `Cobertura Insuficiente: ${t.sigla}`,
              descricao: `O ${t.nome} possui apenas ${qtdEscalados} colaborador(es) no dia ${String(d).padStart(
                2,
                '0'
              )}, abaixo do mínimo configurado (${minExigido}).`,
              explicacaoLegal:
                'Dimensionamento de Equipe: A equipe alocada está inferior ao limite mínimo de segurança para a demanda do posto.',
              data: dataIso,
              diaMes: d,
              turnoId: t.sigla,
              turnoNome: t.nome,
              detalhes: { coberturaAtual: qtdEscalados, coberturaMinima: minExigido },
              sugestaoCorrecao: `Adicione mais ${minExigido - qtdEscalados} funcionário(s) no ${t.sigla} deste dia.`,
            };

            conflitos.push(conflito);
            mapaConflitosPorDia[d].push(conflito);
          }
        }
      });
    }
  }

  const criticos = conflitos.filter((c) => c.severidade === 'CRITICO');
  const avisos = conflitos.filter((c) => c.severidade === 'AVISO');

  return {
    conflitos,
    conflitosCriticos: criticos,
    conflitosAvisos: avisos,
    estatisticas: {
      total: conflitos.length,
      criticos: criticos.length,
      avisos: avisos.length,
      interjornadas: conflitos.filter(
        (c) => c.tipo === 'INTERJORNADA_INSUFICIENTE' || c.tipo === 'DOBRA_DE_TURNO_DIRETO'
      ).length,
      diasSemDescanso: conflitos.filter((c) => c.tipo === 'DIAS_CONSECUTIVOS_SEM_DESCANSO').length,
      faltaCobertura: conflitos.filter(
        (c) => c.tipo === 'TURNO_SEM_COBERTURA' || c.tipo === 'COBERTURA_ABAIXO_DO_MINIMO'
      ).length,
      faltaCoberturaAlas: conflitos.filter((c) => c.tipo === 'COBERTURA_ALA_ABAIXO_MINIMO').length,
      horariosInvalidos: conflitos.filter((c) => c.tipo === 'HORARIO_INVALIDO').length,
      sobreposicoes: conflitos.filter((c) => c.tipo === 'SOBREPOSICAO_HORARIO').length,
      camposAusentes: conflitos.filter((c) => c.tipo === 'CAMPO_OBRIGATORIO_AUSENTE').length,
      duplicidades: conflitos.filter((c) => c.tipo === 'DUPLICIDADE_TURNO_MESMO_DIA').length,
    },
    mapaConflitosPorCelula,
    mapaConflitosPorDia,
    coberturaPorDia,
    coberturaHorariaPorDia,
    turnosDescobertosPorDia,
    modo12x36Detectado: temModalidade12x36,
  };
}

export interface ItemRevisaoValidavel {
  id: string;
  employeeId: string | null;
  employeeName: string;
  day: number;
  horarioInicio: string;
  horarioFim: string;
  isFolga: boolean;
  shiftId: string | null;
  shiftName?: string;
  turma?: TurmaEscala | null;
  ala?: AlaTrabalho | null;
}

export interface ResultadoValidacaoRevisao {
  errosBloqueantesPorLinha: Record<string, string[]>;
  avisosPorLinha: Record<string, string[]>;
  nomesDuplicadosNoMesmoDia: Array<{ employeeName: string; day: number; ids: string[] }>;
  horariosInvalidosIds: string[];
  sobreposicoesIds: string[];
  linhasSemTurmaOuAlaIds: string[];
  auditoriaCompleta: ResultadoAuditoriaConflitos;
  possuiErrosBloqueantes: boolean;
  resumoErrosBloqueantes: string[];
}

/**
 * Executa validação ao vivo sobre a lista editável da tela de revisão antes de confirmar importação.
 */
export function validarRegistrosRevisaoImportacao(params: {
  registros: ItemRevisaoValidavel[];
  funcionarios: Funcionario[];
  anoMes: string;
  exigirTurmaEAla?: boolean;
}): ResultadoValidacaoRevisao {
  const { registros, funcionarios, anoMes, exigirTurmaEAla = false } = params;
  const errosBloqueantesPorLinha: Record<string, string[]> = {};
  const avisosPorLinha: Record<string, string[]> = {};
  const horariosInvalidosIds: string[] = [];
  const sobreposicoesIds: string[] = [];
  const linhasSemTurmaOuAlaIds: string[] = [];
  const resumoErrosBloqueantes: string[] = [];

  const [anoStr, mesStr] = anoMes.split('-');
  const ano = parseInt(anoStr, 10) || new Date().getFullYear();
  const mes = parseInt(mesStr, 10) || new Date().getMonth() + 1;
  const diasNoMes = new Date(ano, mes, 0).getDate();

  const addErro = (id: string, msg: string) => {
    if (!errosBloqueantesPorLinha[id]) errosBloqueantesPorLinha[id] = [];
    if (!errosBloqueantesPorLinha[id].includes(msg)) errosBloqueantesPorLinha[id].push(msg);
  };
  const addAviso = (id: string, msg: string) => {
    if (!avisosPorLinha[id]) avisosPorLinha[id] = [];
    if (!avisosPorLinha[id].includes(msg)) avisosPorLinha[id].push(msg);
  };

  // Agrupa por (funcionário + dia) para detectar duplicidades diretamente na revisão (inclusive nomes não conciliados repetidos)
  const gruposFuncDia = new Map<string, ItemRevisaoValidavel[]>();

  const escalasSimuladas: Escala[] = [];
  const agoraIso = new Date().toISOString();

  registros.forEach((reg) => {
    if (!reg.employeeId && !reg.employeeName.trim()) {
      addErro(reg.id, 'Selecione ou informe o funcionário.');
    } else if (!reg.employeeId) {
      addErro(reg.id, `Funcionário "${reg.employeeName}" precisa ser vinculado a um cadastro.`);
    }

    if (!Number.isInteger(reg.day) || reg.day < 1 || reg.day > diasNoMes) {
      addErro(reg.id, `Dia ${reg.day} inválido para o mês (1 a ${diasNoMes}).`);
    }

    const ehAusenciaSemHorario =
      reg.isFolga || reg.shiftId === 'FOLGA' || reg.shiftId === 'FERIAS' || reg.shiftId === 'ATESTADO' || reg.shiftId === 'AUSENTE';

    if (!ehAusenciaSemHorario) {
      const hOk =
        validarHorarioHhMm(reg.horarioInicio) &&
        validarHorarioHhMm(reg.horarioFim) &&
        converterHoraParaMinutos(reg.horarioInicio) !== converterHoraParaMinutos(reg.horarioFim);
      if (!hOk) {
        horariosInvalidosIds.push(reg.id);
        addErro(reg.id, 'Horário inválido (use HH:MM com entrada diferente da saída).');
      }
      if (!reg.turma || !reg.ala) {
        linhasSemTurmaOuAlaIds.push(reg.id);
        const faltando = [!reg.turma ? 'Turma' : null, !reg.ala ? 'Ala' : null].filter(Boolean).join(' e ');
        if (exigirTurmaEAla) {
          addAviso(reg.id, `Falta definir ${faltando}.`);
        } else {
          addAviso(reg.id, `Sem ${faltando} definida.`);
        }
      }
    }

    const chaveFuncDia = `${reg.employeeId || `nome:${normalizarTextoComparacao(reg.employeeName)}`}_${reg.day}`;
    if (!gruposFuncDia.has(chaveFuncDia)) gruposFuncDia.set(chaveFuncDia, []);
    gruposFuncDia.get(chaveFuncDia)!.push(reg);

    if (reg.day >= 1 && reg.day <= diasNoMes) {
      const dataIso = `${anoMes}-${String(reg.day).padStart(2, '0')}`;
      const status: EscalaStatus = reg.shiftId === 'FOLGA_COMPENSATORIA'
        ? 'FOLGA_COMPENSATORIA'
        : reg.isFolga || reg.shiftId === 'FOLGA'
        ? 'FOLGA'
        : reg.shiftId === 'FERIAS'
        ? 'FERIAS'
        : reg.shiftId === 'ATESTADO'
        ? 'AFASTADO'
        : reg.shiftId === 'AUSENTE'
        ? 'AUSENTE'
        : 'TRABALHO';

      escalasSimuladas.push({
        id: reg.id,
        postoId: funcionarios[0]?.postoId || 'posto-revisao',
        funcionarioId: reg.employeeId || `temp_${normalizarTextoComparacao(reg.employeeName)}`,
        funcionarioNome: reg.employeeName || 'Não identificado',
        data: dataIso,
        turno: reg.shiftName || (ehAusenciaSemHorario ? 'Folga' : `${reg.horarioInicio}-${reg.horarioFim}`),
        horarioInicio: ehAusenciaSemHorario ? '00:00' : reg.horarioInicio,
        horarioFim: ehAusenciaSemHorario ? '00:00' : reg.horarioFim,
        status,
        ala: reg.ala || undefined,
        turma: reg.turma || undefined,
        criadoEm: agoraIso,
        atualizadoEm: agoraIso,
      });
    }
  });

  const nomesDuplicadosNoMesmoDia: Array<{ employeeName: string; day: number; ids: string[] }> = [];
  gruposFuncDia.forEach((itens) => {
    if (itens.length > 1) {
      nomesDuplicadosNoMesmoDia.push({
        employeeName: itens[0].employeeName || 'Colaborador',
        day: itens[0].day,
        ids: itens.map((i) => i.id),
      });
      itens.forEach((it) => {
        addErro(it.id, `Registro duplicado para ${it.employeeName || 'este colaborador'} no dia ${it.day}.`);
      });
    }
  });

  // Roda auditoria completa hora a hora e interjornada/sobreposição
  const auditoriaCompleta = analisarConflitosEscala({
    funcionarios,
    escalas: escalasSimuladas,
    anoMes,
    config: {
      alertarTurnoDescoberto: false,
      validarCoberturaPorAlaHoraAHora: registros.some((r) => Boolean(r.ala)),
      exigirTurmaEAla: true,
    },
  });

  auditoriaCompleta.conflitos.forEach((conf) => {
    if (conf.tipo === 'SOBREPOSICAO_HORARIO' && conf.funcionarioId) {
      registros
        .filter(
          (r) =>
            (r.employeeId === conf.funcionarioId ||
              normalizarTextoComparacao(r.employeeName) === normalizarTextoComparacao(conf.funcionarioNome || '')) &&
            r.day === conf.diaMes
        )
        .forEach((r) => {
          sobreposicoesIds.push(r.id);
          addErro(r.id, conf.titulo);
        });
    }
  });

  if (nomesDuplicadosNoMesmoDia.length > 0) {
    resumoErrosBloqueantes.push(
      `${nomesDuplicadosNoMesmoDia.length} caso(s) de colaborador duplicado no mesmo dia.`
    );
  }
  if (horariosInvalidosIds.length > 0) {
    resumoErrosBloqueantes.push(`${horariosInvalidosIds.length} linha(s) com horário inválido.`);
  }
  if (sobreposicoesIds.length > 0) {
    resumoErrosBloqueantes.push(`${sobreposicoesIds.length} linha(s) com sobreposição de horários.`);
  }
  const semFuncionarioOuDia = Object.entries(errosBloqueantesPorLinha).filter(
    ([id]) =>
      !horariosInvalidosIds.includes(id) &&
      !sobreposicoesIds.includes(id) &&
      !nomesDuplicadosNoMesmoDia.some((d) => d.ids.includes(id))
  );
  if (semFuncionarioOuDia.length > 0) {
    resumoErrosBloqueantes.push(
      `${semFuncionarioOuDia.length} linha(s) com funcionário não vinculado ou dia inválido.`
    );
  }

  const possuiErrosBloqueantes = Object.keys(errosBloqueantesPorLinha).length > 0;

  return {
    errosBloqueantesPorLinha,
    avisosPorLinha,
    nomesDuplicadosNoMesmoDia,
    horariosInvalidosIds,
    sobreposicoesIds,
    linhasSemTurmaOuAlaIds,
    auditoriaCompleta,
    possuiErrosBloqueantes,
    resumoErrosBloqueantes,
  };
}

function adicionarAoMapa(mapa: Record<string, ConflitoEscala[]>, chave: string, conflito: ConflitoEscala) {
  if (!mapa[chave]) {
    mapa[chave] = [];
  }
  mapa[chave].push(conflito);
}
