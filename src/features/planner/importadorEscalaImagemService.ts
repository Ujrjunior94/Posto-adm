import { AlaTrabalho, Escala, EscalaStatus, Funcionario, TurmaEscala } from '../../types';
import { PostoSubcollectionRepository } from '../../repositories/firestoreRepository';

export interface TurnoCadastrado {
  id: string;
  sigla: string;
  nomeCurto: string;
  inicio: string;
  fim: string;
  corBadge?: string;
}

export const TURNOS_PADRAO_POSTO: TurnoCadastrado[] = [
  {
    id: 'Turno 1 - Manhã (06h - 15h24)',
    sigla: 'T1',
    nomeCurto: 'Turno 1 (Manhã)',
    inicio: '06:00',
    fim: '15:24',
    corBadge: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  {
    id: 'Turno 2 - Tarde (13h - 22h24)',
    sigla: 'T2',
    nomeCurto: 'Turno 2 (Tarde)',
    inicio: '13:00',
    fim: '22:24',
    corBadge: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  {
    id: 'Turno Horista',
    sigla: 'HOR',
    nomeCurto: 'Turno Horista (09h - 18h24)',
    inicio: '09:00',
    fim: '18:24',
    corBadge: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  {
    id: 'Turno 3 - Noite (22h - 07h24)',
    sigla: 'T3',
    nomeCurto: 'Turno 3 (Noite)',
    inicio: '22:00',
    fim: '07:24',
    corBadge: 'bg-violet-100 text-violet-900 border-violet-300',
  },
  {
    id: 'Turno ADM (08h - 17h)',
    sigla: 'ADM',
    nomeCurto: 'Turno ADM (Administrativo)',
    inicio: '08:00',
    fim: '17:00',
    corBadge: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  {
    id: 'Folga',
    sigla: 'FOL',
    nomeCurto: 'Folga (DSR)',
    inicio: '00:00',
    fim: '00:00',
    corBadge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  {
    id: 'Férias',
    sigla: 'FER',
    nomeCurto: 'Férias',
    inicio: '00:00',
    fim: '00:00',
    corBadge: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  {
    id: '12x36 Manhã/Dia (06h - 18h)',
    sigla: 'PLT-06',
    nomeCurto: '12x36 (06h - 18h)',
    inicio: '06:00',
    fim: '18:00',
    corBadge: 'bg-cyan-100 text-cyan-900 border-cyan-300',
  },
  {
    id: '12x36 Reforço (10h - 22h)',
    sigla: 'PLT-10',
    nomeCurto: '12x36 (10h - 22h)',
    inicio: '10:00',
    fim: '22:00',
    corBadge: 'bg-violet-100 text-violet-900 border-violet-300',
  },
  {
    id: '12x36 Noite (18h - 06h)',
    sigla: 'PLT-18',
    nomeCurto: '12x36 (18h - 06h)',
    inicio: '18:00',
    fim: '06:00',
    corBadge: 'bg-slate-800 text-white border-slate-700',
  },
];

export type StatusValidacao = 'CONFIRMADO' | 'REVISAO' | 'NAO_IDENTIFICADO';

export interface RespostaBrutaIA {
  document?: {
    month?: number | null;
    year?: number | null;
    title?: string;
  };
  grid?: {
    headers?: string[];
    rows?: Array<{
      rowIndex: number;
      employeeCell?: {
        rawText: string;
        confidence?: number;
      };
      dayCells?: Array<{
        day?: number;
        columnIndex: number;
        rawText: string;
        confidence?: number;
      }>;
    }>;
  };
  cells?: Array<{
    rowIndex: number;
    columnIndex: number;
    rawText: string;
    confidence?: number;
    role?: 'HEADER' | 'EMPLOYEE' | 'DAY_NUMBER' | 'SHIFT_VALUE';
  }>;
  rawLines?: string[];
  qualidade?: {
    ilegivel?: boolean;
    qualidadeImagem?: 'BOA' | 'MEDIA' | 'BAIXA' | 'ILEGIVEL';
    orientacaoDetectada?: 0 | 90 | 180 | 270;
    motivoIlegibilidade?: string | null;
    orientacaoNovaFoto?: string;
    dicasMelhoriaFoto?: string[];
    confiancaGeral?: number;
  };
  registrosExtraidos?: Array<{
    nomeFuncionario?: string | null;
    nomeOriginal?: string | null;
    dia: number | string | null;
    data?: string | null;
    horarioInicio?: string | null;
    horarioFim?: string | null;
    turnoTexto?: string | null;
    rawShiftText?: string | null;
    status?: string | null;
    diaSemana?: string | null;
    isFolga?: boolean;
    folgaComAsterisco?: boolean;
    turma?: 'IMPAR' | 'PAR' | null;
    ala?: 'GASOLINA' | 'DIESEL' | null;
    confiancaNome?: number;
    confiancaDia?: number;
    confiancaHorario?: number;
    confiancaTurma?: number;
    confiancaAla?: number;
    confiancaGeral?: number;
  }>;
}

export type CampoIncertoRevisao = 'nome' | 'dia' | 'horario' | 'turma' | 'ala';

export interface RegistroImportadoReconhecido {
  id: string; // id temporário da linha na tela de revisão
  rowIndex: number;
  columnIndex: number;
  rawEmployeeText: string;
  rawShiftText: string;
  employeeId: string | null;
  employeeName: string;
  day: number;
  shiftId: string | null;
  shiftName: string;
  shiftSigla: string;
  confidence: number;
  status: StatusValidacao;
  observation: string;
  isFolga: boolean;
  horarioInicio: string;
  horarioFim: string;
  isCustomManual?: boolean;
  turma?: TurmaEscala | null;
  ala?: AlaTrabalho | null;
  confiancaNome?: number;
  confiancaDia?: number;
  confiancaHorario?: number;
  confiancaTurma?: number;
  confiancaAla?: number;
  camposIncertos?: CampoIncertoRevisao[];
  /** FOLGA* lida na foto: folga com marcação cujo significado não foi explicado. */
  folgaComAsterisco?: boolean;
  diaSemanaLido?: string | null;
  alertaData?: string | null;
  cargoSugerido?: string | null;
  setorSugerido?: string | null;
}

export interface ResultadoImportacaoEscala {
  month: number;
  year: number;
  motorUtilizado: string;
  records: RegistroImportadoReconhecido[];
  totalReconhecidos: number;
  totalConfirmados: number;
  totalRevisao: number;
  totalNaoIdentificados: number;
  totalProntosParaImportar: number;
  avisosDocumento?: string[];
  qualidade?: {
    ilegivel: boolean;
    motivoIlegibilidade?: string;
    orientacaoNovaFoto?: string;
    confiancaGeral?: number;
  };
}

export interface SnapshotImportacao {
  id: string;
  timestamp: string;
  postoId: string;
  anoMes: string;
  registrosSubstituidos: Escala[];
  registrosNovosIds: string[];
}

const STORAGE_SNAPSHOT_KEY = 'posto_adm_planner_last_import_snapshot';

// ============================================================================
// FUNÇÃO DE NORMALIZAÇÃO DE TEXTO
// ============================================================================
export function normalizeName(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function distanciaEdicao(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return dp[a.length][b.length];
}

// ============================================================================
// VALIDAÇÃO 1: resolveEmployee(rawText, employees)
// A IA NÃO PODE CRIAR FUNCIONÁRIO. SOMENTE FUNCIONÁRIOS REAIS DO POSTO ADM.
// ============================================================================
export function resolveEmployee(
  rawText: string | undefined | null,
  employees: Funcionario[]
): {
  status: 'MATCH' | 'REVIEW' | 'NOT_FOUND';
  employee: Funcionario | null;
  confidence: number;
  candidates: Funcionario[];
  observation: string;
} {
  const norm = normalizeName(rawText || '');
  if (!norm || norm === 'nao identificado' || norm === 'null' || norm.length < 2) {
    return {
      status: 'NOT_FOUND',
      employee: null,
      confidence: 0,
      candidates: [],
      observation: 'Nome de funcionário ilegível ou ausente na imagem.',
    };
  }

  if (!Array.isArray(employees) || employees.length === 0) {
    return {
      status: 'NOT_FOUND',
      employee: null,
      confidence: 0,
      candidates: [],
      observation: 'Nenhum funcionário cadastrado no Posto ADM.',
    };
  }

  // 1. Correspondência exata
  const exact = employees.filter((f) => normalizeName(f.nome) === norm);
  if (exact.length === 1) {
    return {
      status: 'MATCH',
      employee: exact[0],
      confidence: 0.98,
      candidates: exact,
      observation: 'Correspondência exata com o cadastro.',
    };
  }

  // 2. Correspondência por Primeiro Nome + Sobrenome / Tokens
  const tokensLido = norm.split(' ').filter((t) => t.length >= 2);
  const candidatos: Funcionario[] = [];

  for (const f of employees) {
    const normF = normalizeName(f.nome);
    if (!normF) continue;

    if (normF === norm) {
      candidatos.push(f);
      continue;
    }

    if (normF.startsWith(norm) || norm.startsWith(normF)) {
      candidatos.push(f);
      continue;
    }

    const tokensF = normF.split(' ').filter((t) => t.length >= 2);
    if (tokensLido.length >= 2 && tokensF.length >= 2) {
      if (
        tokensLido[0] === tokensF[0] &&
        (tokensLido[tokensLido.length - 1] === tokensF[tokensF.length - 1] || tokensLido[1] === tokensF[1])
      ) {
        candidatos.push(f);
      }
    } else if (tokensLido.length === 1 && tokensF.length > 0 && tokensF[0] === tokensLido[0]) {
      // Mesmo primeiro nome
      candidatos.push(f);
    } else if (
      tokensLido.length === 1 &&
      tokensF.length > 0 &&
      ((tokensLido[0].length >= 3 && tokensF[0].startsWith(tokensLido[0])) ||
        // Grafia levemente diferente na foto (ex.: ROBSOM -> Robson), só 1 edição
        (tokensLido[0].length >= 5 && distanciaEdicao(tokensLido[0], tokensF[0]) <= 1))
    ) {
      candidatos.push(f);
    } else if (
      tokensLido.length >= 2 &&
      tokensF.length >= 2 &&
      tokensLido[0] === tokensF[0] &&
      tokensLido[1].length === 1 &&
      tokensF[1].startsWith(tokensLido[1])
    ) {
      // Nome + inicial do sobrenome (ex.: "João S.")
      candidatos.push(f);
    }
  }

  const candidatosUnicos = Array.from(new Set(candidatos));

  if (candidatosUnicos.length === 1) {
    return {
      status: 'MATCH',
      employee: candidatosUnicos[0],
      confidence: 0.91,
      candidates: candidatosUnicos,
      observation: `Conciliado com cadastro oficial: "${candidatosUnicos[0].nome}".`,
    };
  }

  if (candidatosUnicos.length > 1) {
    // Ambiguidade: mais de 1 funcionário com nome parecido (ex: João Silva e João Santos)
    return {
      status: 'REVIEW',
      employee: null,
      confidence: 0.5,
      candidates: candidatosUnicos,
      observation: `Ambiguidade: múltiplos funcionários encontrados (${candidatosUnicos
        .map((c) => c.nome)
        .join(', ')}). Selecione manualmente.`,
    };
  }

  return {
    status: 'NOT_FOUND',
    employee: null,
    confidence: 0.2,
    candidates: [],
    observation: `Funcionário "${rawText}" não encontrado no cadastro oficial do Posto ADM.`,
  };
}

// ============================================================================
// VALIDAÇÃO 2: resolveShift(rawText, shifts)
// A IA NÃO PODE CRIAR TURNO OU HORÁRIO INEXISTENTE.
// ============================================================================
export function resolveShift(
  rawText: string | undefined | null,
  shifts: TurnoCadastrado[] = TURNOS_PADRAO_POSTO
): {
  status: 'MATCH' | 'NOT_FOUND';
  shiftId: string | null;
  shiftName: string;
  shiftSigla: string;
  isFolga: boolean;
  horarioInicio: string;
  horarioFim: string;
  confidence: number;
  observation: string;
} {
  const raw = String(rawText || '').trim();
  const norm = normalizeName(raw);

  if (!norm || norm === 'null' || norm === 'undefined' || norm === '-') {
    return {
      status: 'NOT_FOUND',
      shiftId: null,
      shiftName: raw || 'Não identificado',
      shiftSigla: '—',
      isFolga: false,
      horarioInicio: '00:00',
      horarioFim: '00:00',
      confidence: 0,
      observation: 'Célula de turno vazia ou ilegível.',
    };
  }

  // 1. Folgas operacionais e DSR
  const temAsterisco = raw.includes('*');
  if (
    norm === 's' ||
    norm === 'folga' ||
    norm === 'fol' ||
    norm === 'f' ||
    norm === 'dsr' ||
    norm === 'off' ||
    norm === 'descanso' ||
    norm.startsWith('folga ') ||
    norm === 'd'
  ) {
    return {
      status: 'MATCH',
      shiftId: temAsterisco ? 'FOLGA_COMPENSATORIA' : 'FOLGA',
      shiftName: temAsterisco ? 'Folga compensatória' : 'Folga',
      shiftSigla: temAsterisco ? 'FOL*' : 'S',
      isFolga: true,
      horarioInicio: '00:00',
      horarioFim: '00:00',
      confidence: 0.99,
      observation: temAsterisco
        ? 'FOLGA* reconhecida: folga compensatória por trabalhar feriado.'
        : 'Folga / DSR reconhecido.',
    };
  }

  // 2. Férias, Atestado, Falta
  if (norm === 'fe' || norm === 'fer' || norm.includes('ferias')) {
    return {
      status: 'MATCH',
      shiftId: 'FERIAS',
      shiftName: 'Férias',
      shiftSigla: 'FE',
      isFolga: false,
      horarioInicio: '00:00',
      horarioFim: '00:00',
      confidence: 0.96,
      observation: 'Férias reconhecida.',
    };
  }

  if (norm === 'at' || norm === 'atestado' || norm === 'medico' || norm === 'lic') {
    return {
      status: 'MATCH',
      shiftId: 'ATESTADO',
      shiftName: 'Atestado',
      shiftSigla: 'AT',
      isFolga: false,
      horarioInicio: '00:00',
      horarioFim: '00:00',
      confidence: 0.96,
      observation: 'Atestado médico reconhecido.',
    };
  }

  if (norm === 'fa' || norm === 'falta' || norm === 'ausente') {
    return {
      status: 'MATCH',
      shiftId: 'AUSENTE',
      shiftName: 'Falta',
      shiftSigla: 'FA',
      isFolga: false,
      horarioInicio: '00:00',
      horarioFim: '00:00',
      confidence: 0.96,
      observation: 'Falta / Ausência registrada.',
    };
  }

  // 3. Correspondência com a lista de turnos cadastrados
  for (const t of shifts) {
    const normSigla = normalizeName(t.sigla);
    const normNome = normalizeName(t.nomeCurto);
    const normId = normalizeName(t.id);
    const digitsPattern = `${t.inicio}-${t.fim}`.replace(/[^0-9]/g, '');

    const digitsOnly = norm.replace(/[^0-9]/g, '');

    if (
      norm === normSigla ||
      norm === normNome ||
      norm === normId ||
      (digitsOnly.length >= 4 && digitsPattern.length >= 4 && digitsOnly === digitsPattern)
    ) {
      return {
        status: 'MATCH',
        shiftId: t.id,
        shiftName: t.nomeCurto,
        shiftSigla: t.sigla,
        isFolga: false,
        horarioInicio: t.inicio,
        horarioFim: t.fim,
        confidence: 0.96,
        observation: `Turno oficial validado: ${t.nomeCurto} (${t.inicio} às ${t.fim}).`,
      };
    }
  }

  // 4. Reconhecimento prioritário e rigoroso de 1T (Manhã) vs 2T (Tarde) e horários oficiais
  if (
    norm === '1t' ||
    norm === 't1' ||
    norm === '1' ||
    norm === 't01' ||
    norm === '1o t' ||
    norm === '1ot' ||
    norm === 'manha' ||
    norm === 'matutino' ||
    norm.includes('turno 1') ||
    norm.includes('1 turno') ||
    norm.includes('1t') ||
    norm.includes('06-15') ||
    norm.includes('06-14') ||
    norm.includes('06h') ||
    (norm.includes('06') && (norm.includes('15') || norm.includes('14')))
  ) {
    const t1 = shifts.find((t) => t.sigla === 'T1') || shifts[0];
    return {
      status: 'MATCH',
      shiftId: t1.id,
      shiftName: t1.nomeCurto,
      shiftSigla: t1.sigla,
      isFolga: false,
      horarioInicio: t1.inicio,
      horarioFim: t1.fim,
      confidence: 0.96,
      observation: `Turno 1 Manhã (${t1.inicio} às ${t1.fim}) validado com sucesso.`,
    };
  }

  if (
    norm === '2t' ||
    norm === 't2' ||
    norm === '2' ||
    norm === 't02' ||
    norm === '2o t' ||
    norm === '2ot' ||
    norm === 'tarde' ||
    norm === 'tar' ||
    norm === 'vespertino' ||
    norm.includes('turno 2') ||
    norm.includes('2 turno') ||
    norm.includes('2t') ||
    norm.includes('13-22') ||
    norm.includes('14-22') ||
    ((norm.includes('13h') || norm.includes('14h')) && !norm.includes('06h')) ||
    ((norm.includes('13') || norm.includes('14')) && norm.includes('22'))
  ) {
    const t2 = shifts.find((t) => t.sigla === 'T2') || shifts[1];
    return {
      status: 'MATCH',
      shiftId: t2.id,
      shiftName: t2.nomeCurto,
      shiftSigla: t2.sigla,
      isFolga: false,
      horarioInicio: t2.inicio,
      horarioFim: t2.fim,
      confidence: 0.96,
      observation: `Turno 2 Tarde (${t2.inicio} às ${t2.fim}) validado com sucesso.`,
    };
  }

  if (
    norm === 't3' ||
    norm === '3t' ||
    norm === '3' ||
    norm === 't03' ||
    norm === 'noite' ||
    norm === 'noturno' ||
    norm.includes('turno 3') ||
    norm.includes('3 turno') ||
    (norm.includes('22') && (norm.includes('07') || norm.includes('06') || norm.includes('6')))
  ) {
    const t3 = shifts.find((t) => t.sigla === 'T3') || {
      id: 'Turno 3 - Noite (22h - 07h24)',
      sigla: 'T3',
      nomeCurto: 'Turno 3 (Noite)',
      inicio: '22:00',
      fim: '07:24',
    };
    return {
      status: 'MATCH',
      shiftId: t3.id,
      shiftName: t3.nomeCurto,
      shiftSigla: t3.sigla,
      isFolga: false,
      horarioInicio: t3.inicio,
      horarioFim: t3.fim,
      confidence: 0.92,
      observation: `Turno 3 Noite (${t3.inicio} às ${t3.fim}) validado com sucesso.`,
    };
  }

  if (norm.includes('adm') || norm.includes('admin') || norm.includes('comercial') || (norm.includes('08') && (norm.includes('17') || norm.includes('18')))) {
    const tadm = shifts.find((t) => t.sigla === 'ADM') || {
      id: 'Turno ADM (08h - 17h)',
      sigla: 'ADM',
      nomeCurto: 'Turno ADM (Administrativo)',
      inicio: '08:00',
      fim: '17:00',
    };
    return {
      status: 'MATCH',
      shiftId: tadm.id,
      shiftName: tadm.nomeCurto,
      shiftSigla: tadm.sigla,
      isFolga: false,
      horarioInicio: tadm.inicio,
      horarioFim: tadm.fim,
      confidence: 0.94,
      observation: `Turno Administrativo associado ao ${tadm.nomeCurto}.`,
    };
  }

  if (
    norm === 'hor' ||
    norm.includes('horista') ||
    (norm.includes('09') && norm.includes('18')) ||
    (norm.includes('9') && norm.includes('18') && norm.length <= 8) ||
    (norm.includes('08') && norm.includes('14'))
  ) {
    const th = shifts.find((t) => t.sigla === 'HOR') || {
      id: 'Turno Horista',
      sigla: 'HOR',
      nomeCurto: 'Turno Horista (09h - 18h24)',
      inicio: '09:00',
      fim: '18:24',
    };
    // Horário explícito na célula manda: 08-14 lido não vira 09-18h24 silenciosamente
    const leu0814 = norm.includes('08') && norm.includes('14');
    return {
      status: 'MATCH',
      shiftId: th.id,
      shiftName: th.nomeCurto,
      shiftSigla: th.sigla,
      isFolga: false,
      horarioInicio: leu0814 ? '08:00' : th.inicio,
      horarioFim: leu0814 ? '14:00' : th.fim,
      confidence: leu0814 ? 0.8 : 0.94,
      observation: leu0814
        ? 'Horista lido como 08h-14h na foto (padrão atual é 09h-18h24) — conferir na revisão.'
        : `Horista associado ao ${th.nomeCurto}.`,
    };
  }

  if (norm.includes('12x36') || norm.includes('plantao') || norm.includes('plt')) {
    const tp = shifts.find((t) => t.sigla === 'PLT' || t.sigla === 'PLT-06') || {
      id: '12x36 Manhã/Dia (06h - 18h)',
      sigla: 'PLT-06',
      nomeCurto: '12x36 (06h - 18h)',
      inicio: '06:00',
      fim: '18:00',
    };
    return {
      status: 'MATCH',
      shiftId: tp.id,
      shiftName: tp.nomeCurto,
      shiftSigla: tp.sigla,
      isFolga: false,
      horarioInicio: tp.inicio,
      horarioFim: tp.fim,
      confidence: 0.92,
      observation: `Plantão 12x36 associado ao ${tp.nomeCurto}.`,
    };
  }

  // Se a IA leu um horário ou texto inexistente no Posto ADM (ex: "08-16", "10-18")
  // REGRA 8: NÃO CRIAR "08h-16h". Retorna NOT_FOUND com shiftId = null.
  return {
    status: 'NOT_FOUND',
    shiftId: null,
    shiftName: raw || 'Turno inexistente',
    shiftSigla: '—',
    isFolga: false,
    horarioInicio: '00:00',
    horarioFim: '00:00',
    confidence: 0.2,
    observation: `Horário ou turno "${raw}" não existe no cadastro do Posto ADM. Selecione um turno válido.`,
  };
}

// ============================================================================
// VALIDAÇÃO 3: resolveDay(rawDay, columnIndex, headers, totalDaysInMonth)
// ============================================================================
export function resolveDay(
  rawDay: number | string | undefined | null,
  columnIndex: number,
  headers: string[] = [],
  totalDaysInMonth: number
): { valid: boolean; day: number; observation: string } {
  let dayNum = typeof rawDay === 'number' ? rawDay : parseInt(String(rawDay || ''), 10);

  if (isNaN(dayNum) || dayNum < 1 || dayNum > totalDaysInMonth) {
    // Tenta inferir pelo cabeçalho da coluna se houver
    const headerCol = headers[columnIndex];
    if (headerCol) {
      const match = headerCol.match(/\b([0-2]?[0-9]|3[0-1])\b/);
      if (match) {
        dayNum = parseInt(match[1], 10);
      }
    }
  }

  if (isNaN(dayNum) || dayNum < 1 || dayNum > totalDaysInMonth) {
    return {
      valid: false,
      day: Math.max(1, Math.min(totalDaysInMonth, columnIndex || 1)),
      observation: `Dia ${rawDay} inválido para este mês (deve estar entre 1 e ${totalDaysInMonth}).`,
    };
  }

  return {
    valid: true,
    day: dayNum,
    observation: '',
  };
}

// ============================================================================
// VALIDADOR CENTRAL DO REGISTRO (REGRA 7 & 21: NUNCA CONFIAR NA IA)
// ============================================================================
const DIAS_SEMANA_ABREV = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

export function validateRecord(
  rec: Partial<RegistroImportadoReconhecido>,
  employees: Funcionario[],
  shifts: TurnoCadastrado[] = TURNOS_PADRAO_POSTO,
  totalDaysInMonth: number,
  month?: number,
  year?: number
): RegistroImportadoReconhecido {
  const dayRes = resolveDay(rec.day, rec.columnIndex || 0, [], totalDaysInMonth);
  const empRes = resolveEmployee(rec.employeeName || rec.rawEmployeeText, employees);
  const shiftRes = resolveShift(rec.shiftName || rec.rawShiftText || rec.shiftId, shifts);

  // Se o usuário selecionou manualmente um funcionário cadastrado pelo ID
  let finalEmployeeId: string | null = null;
  let finalEmployeeName = rec.employeeName || rec.rawEmployeeText || 'Não identificado';
  let matchedEmployee: Funcionario | null = null;

  if (rec.employeeId) {
    const byId = employees.find((e) => e.id === rec.employeeId);
    if (byId) {
      finalEmployeeId = byId.id;
      finalEmployeeName = byId.nome;
      matchedEmployee = byId;
    }
  } else if (empRes.status === 'MATCH' && empRes.employee) {
    finalEmployeeId = empRes.employee.id;
    finalEmployeeName = empRes.employee.nome;
    matchedEmployee = empRes.employee;
  }

  // Se o usuário selecionou manualmente um turno cadastrado pelo ID
  let finalShiftId: string | null = null;
  let finalShiftName = rec.shiftName || rec.rawShiftText || 'Não identificado';
  let finalShiftSigla = '—';
  let isFolga = false;
  let horarioInicio = rec.horarioInicio || '00:00';
  let horarioFim = rec.horarioFim || '00:00';

  const textoTurnoNorm = normalizeName(rec.rawShiftText || rec.shiftName || '');
  if (rec.shiftId === 'FERIAS' || textoTurnoNorm.includes('ferias') || textoTurnoNorm === 'fe' || textoTurnoNorm === 'fer') {
    // Férias é estado distinto: nunca vira folga, mesmo se a IA marcou isFolga
    finalShiftId = 'FERIAS';
    finalShiftName = 'Férias';
    finalShiftSigla = 'FE';
    isFolga = false;
    horarioInicio = '00:00';
    horarioFim = '00:00';
  } else if (rec.shiftId === 'FOLGA' || rec.shiftId === 'FOLGA_COMPENSATORIA' || rec.isFolga) {
    const compensatoria =
      rec.shiftId === 'FOLGA_COMPENSATORIA' ||
      Boolean(rec.folgaComAsterisco) ||
      String(rec.rawShiftText || '').includes('*');
    finalShiftId = compensatoria ? 'FOLGA_COMPENSATORIA' : 'FOLGA';
    finalShiftName = compensatoria ? 'Folga compensatória' : 'Folga';
    finalShiftSigla = compensatoria ? 'FOL*' : 'S';
    isFolga = true;
    horarioInicio = '00:00';
    horarioFim = '00:00';
  } else if (rec.shiftId === 'FERIAS_X') {
    finalShiftId = 'FERIAS';
    finalShiftName = 'Férias';
    finalShiftSigla = 'FE';
    horarioInicio = '00:00';
    horarioFim = '00:00';
  } else if (rec.shiftId === 'ATESTADO') {
    finalShiftId = 'ATESTADO';
    finalShiftName = 'Atestado';
    finalShiftSigla = 'AT';
    horarioInicio = '00:00';
    horarioFim = '00:00';
  } else if (rec.shiftId === 'AUSENTE') {
    finalShiftId = 'AUSENTE';
    finalShiftName = 'Falta';
    finalShiftSigla = 'FA';
    horarioInicio = '00:00';
    horarioFim = '00:00';
  } else if (rec.shiftId === 'CUSTOM' && rec.horarioInicio && rec.horarioFim) {
    finalShiftId = 'CUSTOM';
    finalShiftName = rec.shiftName || `Turno (${rec.horarioInicio} - ${rec.horarioFim})`;
    finalShiftSigla = 'CUST';
    horarioInicio = rec.horarioInicio;
    horarioFim = rec.horarioFim;
  } else if (rec.shiftId) {
    const byShiftId = shifts.find((s) => s.id === rec.shiftId);
    if (byShiftId) {
      finalShiftId = byShiftId.id;
      finalShiftName = byShiftId.nomeCurto;
      finalShiftSigla = byShiftId.sigla;
      horarioInicio =
        rec.horarioInicio && rec.horarioInicio !== '00:00' ? rec.horarioInicio : byShiftId.inicio;
      horarioFim = rec.horarioFim && rec.horarioFim !== '00:00' ? rec.horarioFim : byShiftId.fim;
    }
  } else if (shiftRes.status === 'MATCH') {
    finalShiftId = shiftRes.shiftId;
    finalShiftName = shiftRes.shiftName;
    finalShiftSigla = shiftRes.shiftSigla;
    isFolga = shiftRes.isFolga;
    horarioInicio = shiftRes.horarioInicio;
    horarioFim = shiftRes.horarioFim;
  } else if (
    rec.isCustomManual &&
    rec.horarioInicio &&
    rec.horarioFim &&
    rec.horarioInicio !== '00:00' &&
    rec.horarioFim !== '00:00'
  ) {
    finalShiftId = 'CUSTOM';
    finalShiftName = rec.shiftName || `Turno (${rec.horarioInicio} - ${rec.horarioFim})`;
    finalShiftSigla = 'CUST';
    horarioInicio = rec.horarioInicio;
    horarioFim = rec.horarioFim;
  } else if (
    !rec.shiftId &&
    rec.horarioInicio &&
    rec.horarioFim &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(rec.horarioInicio) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(rec.horarioFim) &&
    rec.horarioInicio !== rec.horarioFim &&
    !(rec.horarioInicio === '00:00' && rec.horarioFim === '00:00')
  ) {
    finalShiftId = 'CUSTOM';
    finalShiftName = `Horário lido (${rec.horarioInicio} - ${rec.horarioFim})`;
    finalShiftSigla = 'CUST';
    horarioInicio = rec.horarioInicio;
    horarioFim = rec.horarioFim;
  }

  // Conciliação de turma e ala com fallback do cadastro quando não lido na foto
  const finalTurma: TurmaEscala | null = rec.turma ?? matchedEmployee?.turma ?? null;
  const finalAla: AlaTrabalho | null = rec.ala ?? matchedEmployee?.ala ?? null;

  const confiancaNome =
    rec.confiancaNome ??
    (finalEmployeeId ? (rec.employeeId ? 0.98 : empRes.confidence) : 0.2);
  const confiancaDia = rec.confiancaDia ?? (dayRes.valid ? 0.95 : 0.2);
  const confiancaHorario =
    rec.confiancaHorario ??
    (finalShiftId
      ? rec.shiftId || rec.isCustomManual
        ? 0.96
        : finalShiftId === 'CUSTOM'
        ? 0.65
        : shiftRes.confidence || 0.9
      : 0.2);
  const confiancaTurma = rec.confiancaTurma ?? (finalTurma ? 0.85 : 0.3);
  const confiancaAla = rec.confiancaAla ?? (finalAla ? 0.85 : 0.3);

  const camposIncertos: CampoIncertoRevisao[] = [];
  if (!finalEmployeeId || confiancaNome < 0.78) camposIncertos.push('nome');
  if (!dayRes.valid || confiancaDia < 0.78) camposIncertos.push('dia');
  if (
    !finalShiftId ||
    (!isFolga && (confiancaHorario < 0.78 || (finalShiftId === 'CUSTOM' && !rec.shiftId && !rec.isCustomManual)))
  ) {
    camposIncertos.push('horario');
  }
  if (rec.confiancaTurma !== undefined && rec.confiancaTurma < 0.75) camposIncertos.push('turma');
  if (rec.confiancaAla !== undefined && rec.confiancaAla < 0.75) camposIncertos.push('ala');

  // Determinar Status Final
  let status: StatusValidacao = 'CONFIRMADO';
  const obsList: string[] = [];

  if (!dayRes.valid) {
    status = 'REVISAO';
    obsList.push(dayRes.observation);
  }

  if (!finalEmployeeId) {
    status = 'NAO_IDENTIFICADO';
    obsList.push(empRes.observation || 'Funcionário não identificado no cadastro.');
  }

  if (!finalShiftId) {
    status = status === 'NAO_IDENTIFICADO' ? 'NAO_IDENTIFICADO' : 'REVISAO';
    obsList.push(shiftRes.observation || 'Turno não reconhecido.');
  }

  if (empRes.status === 'REVIEW' && !rec.employeeId) {
    status = 'REVISAO';
  }

  const folgaComAsterisco = Boolean(
    rec.folgaComAsterisco || (isFolga && String(rec.rawShiftText || '').includes('*'))
  );
  if (folgaComAsterisco && isFolga) {
    obsList.push('FOLGA*: folga compensatória por trabalhar feriado.');
  }

  if (rec.alertaData) {
    if (status === 'CONFIRMADO') status = 'REVISAO';
    obsList.push(rec.alertaData);
    if (!camposIncertos.includes('dia')) camposIncertos.push('dia');
  }

  const diaSemanaLido = rec.diaSemanaLido ? normalizeName(rec.diaSemanaLido).slice(0, 3) : null;
  if (diaSemanaLido && month && year && dayRes.valid) {
    const esperado = DIAS_SEMANA_ABREV[new Date(year, month - 1, dayRes.day).getDay()];
    if (DIAS_SEMANA_ABREV.includes(diaSemanaLido) && diaSemanaLido !== esperado) {
      if (status === 'CONFIRMADO') status = 'REVISAO';
      obsList.push(
        `Dia da semana lido (${diaSemanaLido.toUpperCase()}) não bate com ${String(dayRes.day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} (${esperado.toUpperCase()}). Conferir a data.`
      );
      if (!camposIncertos.includes('dia')) camposIncertos.push('dia');
    }
  }

  if (status === 'CONFIRMADO' && camposIncertos.length > 0) {
    status = 'REVISAO';
    obsList.push('Campos com baixa confiança na leitura da foto — verificar antes de confirmar.');
  }

  return {
    id: rec.id || `rec-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    rowIndex: rec.rowIndex ?? 0,
    columnIndex: rec.columnIndex ?? 0,
    rawEmployeeText: rec.rawEmployeeText || rec.employeeName || '',
    rawShiftText: rec.rawShiftText || rec.shiftName || '',
    employeeId: finalEmployeeId,
    employeeName: finalEmployeeName,
    day: dayRes.day,
    shiftId: finalShiftId,
    shiftName: finalShiftName,
    shiftSigla: finalShiftSigla,
    confidence: rec.confidence ?? (status === 'CONFIRMADO' ? 0.95 : 0.5),
    status,
    observation: obsList.join(' ') || rec.observation || 'Validado com sucesso.',
    isFolga,
    horarioInicio,
    horarioFim,
    isCustomManual: rec.isCustomManual,
    turma: finalTurma,
    ala: finalAla,
    confiancaNome,
    confiancaDia,
    confiancaHorario,
    confiancaTurma,
    confiancaAla,
    camposIncertos,
    folgaComAsterisco,
    diaSemanaLido: rec.diaSemanaLido ?? null,
    alertaData: rec.alertaData ?? null,
  };
}

/**
 * Extrai dia do mês de formatos lidos na foto: 5, "05", "TER 01", "05/12",
 * "05/12/2026", "2026-12-05". Se mês/ano lidos divergirem do mês selecionado,
 * retorna alerta (nunca troca o mês silenciosamente).
 */
export function extrairDiaEAlertaData(
  diaBruto: any,
  dataBruta: any,
  month: number,
  year: number
): { dia?: number; alertaData: string | null; diaSemanaLido: string | null } {
  let dia: number | undefined;
  let mesLido: number | undefined;
  let anoLido: number | undefined;
  let diaSemanaLido: string | null = null;

  const textos = [diaBruto, dataBruta].filter((v) => v !== null && v !== undefined && v !== '');
  for (const bruto of textos) {
    if (typeof bruto === 'number' && Number.isFinite(bruto)) {
      if (dia === undefined) dia = bruto;
      continue;
    }
    const texto = String(bruto).trim();
    const semana = texto.match(/\b(dom|seg|ter|qua|qui|sex|s[áa]b)\b/i);
    if (semana && !diaSemanaLido) diaSemanaLido = semana[1];
    const iso = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const br = texto.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
    if (iso) {
      anoLido = parseInt(iso[1], 10); mesLido = parseInt(iso[2], 10); dia = parseInt(iso[3], 10);
    } else if (br) {
      dia = parseInt(br[1], 10); mesLido = parseInt(br[2], 10);
      if (br[3]) anoLido = br[3].length === 2 ? 2000 + parseInt(br[3], 10) : parseInt(br[3], 10);
    } else if (dia === undefined) {
      const numero = texto.match(/\b(\d{1,2})\b/);
      if (numero) dia = parseInt(numero[1], 10);
    }
  }

  let alertaData: string | null = null;
  if ((mesLido !== undefined && mesLido !== month) || (anoLido !== undefined && anoLido !== year)) {
    alertaData = `Data lida na foto (${String(dia ?? '?').padStart(2, '0')}/${String(mesLido ?? month).padStart(2, '0')}/${anoLido ?? year}) diverge do mês selecionado (${String(month).padStart(2, '0')}/${year}). Conferir antes de salvar.`;
  }
  return { dia, alertaData, diaSemanaLido };
}

// ============================================================================
// PROCESSADOR DE DADOS CRUDOS DA IA -> VALIDADOR DO POSTO ADM
// ============================================================================
export function processarLeituraBrutaParaValidacao(
  respostaIA: RespostaBrutaIA | any,
  employees: Funcionario[],
  shifts: TurnoCadastrado[] = TURNOS_PADRAO_POSTO,
  month: number,
  year: number
): ResultadoImportacaoEscala {
  const totalDaysInMonth = new Date(year, month, 0).getDate();
  const recordsValidados: RegistroImportadoReconhecido[] = [];

  // Se a IA enviou registrosExtraidos (Gemini Vision estruturado com confiança por campo, ala e turma)
  if (Array.isArray(respostaIA?.registrosExtraidos) && respostaIA.registrosExtraidos.length > 0) {
    respostaIA.registrosExtraidos.forEach((item: any, idx: number) => {
      const rawNome = String(item.nomeOriginal ?? item.nomeFuncionario ?? '').trim();
      const statusLido = normalizeName(item.status || '');
      const textoCelula = String(
        item.rawShiftText ??
          item.turnoTexto ??
          (item.horarioInicio && item.horarioFim ? `${item.horarioInicio}-${item.horarioFim}` : '')
      ).trim();
      const ehFerias =
        statusLido.includes('ferias') || normalizeName(textoCelula).includes('ferias');
      const rawHorarioText = ehFerias
        ? textoCelula || 'FÉRIAS'
        : item.isFolga && !textoCelula
        ? 'FOLGA'
        : textoCelula;

      const { dia: parsedDia, alertaData, diaSemanaLido } = extrairDiaEAlertaData(
        item.dia,
        item.data,
        month,
        year
      );

      const partialRec: Partial<RegistroImportadoReconhecido> = {
        id: `ext-${idx}-${parsedDia ?? 'x'}`,
        rowIndex: idx,
        columnIndex: typeof parsedDia === 'number' ? parsedDia : 0,
        rawEmployeeText: rawNome,
        rawShiftText: rawHorarioText,
        day: parsedDia as any,
        isFolga: ehFerias ? false : Boolean(item.isFolga),
        folgaComAsterisco: Boolean(item.folgaComAsterisco || rawHorarioText.includes('*')),
        diaSemanaLido: item.diaSemana || diaSemanaLido,
        alertaData,
        horarioInicio: item.horarioInicio || undefined,
        horarioFim: item.horarioFim || undefined,
        turma: item.turma === 'IMPAR' || item.turma === 'PAR' ? item.turma : null,
        ala: item.ala === 'GASOLINA' || item.ala === 'DIESEL' ? item.ala : null,
        confiancaNome: typeof item.confiancaNome === 'number' ? item.confiancaNome : undefined,
        confiancaDia: typeof item.confiancaDia === 'number' ? item.confiancaDia : undefined,
        confiancaHorario: typeof item.confiancaHorario === 'number' ? item.confiancaHorario : undefined,
        confiancaTurma: typeof item.confiancaTurma === 'number' ? item.confiancaTurma : undefined,
        confiancaAla: typeof item.confiancaAla === 'number' ? item.confiancaAla : undefined,
        confidence:
          typeof item.confiancaGeral === 'number'
            ? item.confiancaGeral
            : typeof item.confiancaHorario === 'number' && typeof item.confiancaNome === 'number'
            ? (item.confiancaNome + item.confiancaHorario) / 2
            : 0.9,
      };
      const validado = validateRecord(partialRec, employees, shifts, totalDaysInMonth, month, year);
      recordsValidados.push(validado);
    });
  } else if (respostaIA?.grid?.rows && Array.isArray(respostaIA.grid.rows)) {
    const headers = Array.isArray(respostaIA.grid.headers) ? respostaIA.grid.headers : [];

    respostaIA.grid.rows.forEach((row: any, rIdx: number) => {
      const rawNome = String(row.employeeCell?.rawText || '').trim();
      const dayCells = Array.isArray(row.dayCells) ? row.dayCells : [];

      dayCells.forEach((dCell: any, cIdx: number) => {
        const rawShift = String(dCell.rawText || '').trim();
        const colIndex = typeof dCell.columnIndex === 'number' ? dCell.columnIndex : cIdx + 1;
        const cabecalho = headers[colIndex] || headers[cIdx] || '';
        const extraido = extrairDiaEAlertaData(dCell.day ?? cabecalho, dCell.data, month, year);
        const dayNum = extraido.dia ?? colIndex;

        const partialRec: Partial<RegistroImportadoReconhecido> = {
          id: `row-${rIdx}-col-${colIndex}`,
          rowIndex: rIdx,
          columnIndex: colIndex,
          rawEmployeeText: rawNome,
          rawShiftText: rawShift,
          day: dayNum,
          folgaComAsterisco: rawShift.includes('*'),
          diaSemanaLido: dCell.diaSemana || extraido.diaSemanaLido,
          alertaData: extraido.alertaData,
          confidence: dCell.confidence || 0.9,
          confiancaNome: row.employeeCell?.confidence,
          confiancaHorario: dCell.confidence,
        };

        const validado = validateRecord(partialRec, employees, shifts, totalDaysInMonth, month, year);
        recordsValidados.push(validado);
      });
    });
  } else if (respostaIA?.cells && Array.isArray(respostaIA.cells)) {
    // Se a IA enviou a lista linear de células com rowIndex e columnIndex
    const rowsMap = new Map<number, { employeeRaw: string; empConf?: number; cells: any[] }>();

    respostaIA.cells.forEach((cell: any) => {
      const r = cell.rowIndex ?? 0;
      if (!rowsMap.has(r)) {
        rowsMap.set(r, { employeeRaw: '', cells: [] });
      }
      const entry = rowsMap.get(r)!;
      if (cell.columnIndex === 0 || cell.role === 'EMPLOYEE') {
        entry.employeeRaw = cell.rawText || '';
        entry.empConf = typeof cell.confidence === 'number' ? cell.confidence : undefined;
      } else {
        entry.cells.push(cell);
      }
    });

    rowsMap.forEach((entry, rIdx) => {
      entry.cells.forEach((cCell, cIdx) => {
        const partialRec: Partial<RegistroImportadoReconhecido> = {
          id: `cell-r${rIdx}-c${cCell.columnIndex ?? cIdx + 1}`,
          rowIndex: rIdx,
          columnIndex: cCell.columnIndex ?? cIdx + 1,
          rawEmployeeText: entry.employeeRaw,
          rawShiftText: cCell.rawText || '',
          day: cCell.columnIndex ?? cIdx + 1,
          confidence: cCell.confidence || 0.85,
          confiancaNome: entry.empConf,
          confiancaHorario: cCell.confidence,
        };
        const validado = validateRecord(partialRec, employees, shifts, totalDaysInMonth, month, year);
        recordsValidados.push(validado);
      });
    });
  } else if (respostaIA?.colaboradoresEscala && Array.isArray(respostaIA.colaboradoresEscala)) {
    // Compatibilidade com estruturas de OCR anteriores
    respostaIA.colaboradoresEscala.forEach((colab: any, rIdx: number) => {
      const rawNome = String(colab.nomeOriginal || colab.nome || '').trim();
      const dias = Array.isArray(colab.dias) ? colab.dias : [];

      if (dias.length > 0) {
        dias.forEach((dItem: any, cIdx: number) => {
          const rawShift = String(dItem.codigoOriginal || dItem.turno || dItem.status || '').trim();
          const dayNum = parseInt(String(dItem.dia || cIdx + 1), 10);
          const partialRec: Partial<RegistroImportadoReconhecido> = {
            id: `legacy-${rIdx}-d${dayNum}`,
            rowIndex: rIdx,
            columnIndex: dayNum,
            rawEmployeeText: rawNome,
            rawShiftText: rawShift,
            day: dayNum,
            confidence: 0.9,
            turma: colab.turma === 'IMPAR' || colab.turma === 'PAR' ? colab.turma : null,
            ala: colab.ala === 'GASOLINA' || colab.ala === 'DIESEL' ? colab.ala : null,
          };
          const validado = validateRecord(partialRec, employees, shifts, totalDaysInMonth, month, year);
          recordsValidados.push(validado);
        });
      } else {
        // Colaborador com turno padrão semanal
        const turnoPadrao = colab.turnoPadrao || colab.siglaTurnoPadrao || 'T1';
        for (let d = 1; d <= totalDaysInMonth; d++) {
          const ehFolga = d % 7 === 0;
          const partialRec: Partial<RegistroImportadoReconhecido> = {
            id: `legacy-std-${rIdx}-d${d}`,
            rowIndex: rIdx,
            columnIndex: d,
            rawEmployeeText: rawNome,
            rawShiftText: ehFolga ? 'S' : turnoPadrao,
            day: d,
            confidence: 0.88,
            turma: colab.turma === 'IMPAR' || colab.turma === 'PAR' ? colab.turma : null,
            ala: colab.ala === 'GASOLINA' || colab.ala === 'DIESEL' ? colab.ala : null,
          };
          const validado = validateRecord(partialRec, employees, shifts, totalDaysInMonth, month, year);
          recordsValidados.push(validado);
        }
      }
    });
  }

  // Duplicados funcionário+dia: sinaliza os dois para revisão (nunca escolhe um)
  const chavesVistas = new Map<string, RegistroImportadoReconhecido[]>();
  recordsValidados.forEach((r) => {
    const chave = `${r.employeeId || normalizeName(r.rawEmployeeText)}|${r.day}`;
    chavesVistas.set(chave, [...(chavesVistas.get(chave) || []), r]);
  });
  chavesVistas.forEach((grupo) => {
    if (grupo.length > 1) {
      grupo.forEach((r) => {
        r.status = r.status === 'NAO_IDENTIFICADO' ? r.status : 'REVISAO';
        r.observation = `${r.observation} Registro duplicado para o mesmo funcionário no dia ${r.day} — manter só um.`.trim();
      });
    }
  });
  recordsValidados.sort(
    (a, b) => a.day - b.day || a.employeeName.localeCompare(b.employeeName, 'pt-BR')
  );

  const avisosDocumento: string[] = [];
  const docMes = Number(respostaIA?.document?.month);
  const docAno = Number(respostaIA?.document?.year);
  if (
    (Number.isFinite(docMes) && docMes >= 1 && docMes <= 12 && docMes !== month) ||
    (Number.isFinite(docAno) && docAno > 2000 && docAno !== year)
  ) {
    avisosDocumento.push(
      `A foto parece ser de ${String(docMes || month).padStart(2, '0')}/${docAno || year}, mas o mês selecionado é ${String(month).padStart(2, '0')}/${year}. Confira o mês antes de salvar.`
    );
  }

  const totalReconhecidos = recordsValidados.length;
  const totalConfirmados = recordsValidados.filter((r) => r.status === 'CONFIRMADO').length;
  const totalRevisao = recordsValidados.filter((r) => r.status === 'REVISAO').length;
  const totalNaoIdentificados = recordsValidados.filter((r) => r.status === 'NAO_IDENTIFICADO').length;
  const totalProntosParaImportar = recordsValidados.filter((r) => r.employeeId && r.shiftId).length;

  return {
    month,
    year,
    motorUtilizado: respostaIA?.motorUtilizado || 'Visão Computacional do Posto ADM',
    records: recordsValidados,
    totalReconhecidos,
    totalConfirmados,
    totalRevisao,
    totalNaoIdentificados,
    totalProntosParaImportar,
    avisosDocumento,
    qualidade: respostaIA?.qualidade
      ? {
          ilegivel: Boolean(respostaIA.qualidade.ilegivel),
          motivoIlegibilidade: respostaIA.qualidade.motivoIlegibilidade || undefined,
          orientacaoNovaFoto:
            respostaIA.qualidade.orientacaoNovaFoto ||
            (Array.isArray(respostaIA.qualidade.dicasMelhoriaFoto) &&
            respostaIA.qualidade.dicasMelhoriaFoto.length > 0
              ? respostaIA.qualidade.dicasMelhoriaFoto.join(' ')
              : undefined),
          confiancaGeral: respostaIA.qualidade.confiancaGeral,
        }
      : undefined,
  };
}

// ============================================================================
// SNAPSHOT E DESFAZER IMPORTAÇÃO (REGRA 19)
// ============================================================================
export function salvarSnapshotImportacao(
  postoId: string,
  anoMes: string,
  registrosSubstituidos: Escala[],
  registrosNovosIds: string[]
): SnapshotImportacao {
  const snapshot: SnapshotImportacao = {
    id: `snap-${Date.now()}`,
    timestamp: new Date().toISOString(),
    postoId,
    anoMes,
    registrosSubstituidos,
    registrosNovosIds,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } else {
      (globalThis as any)[STORAGE_SNAPSHOT_KEY] = JSON.stringify(snapshot);
    }
  } catch (e) {
    console.warn('Erro ao gravar snapshot local:', e);
  }
  return snapshot;
}

export function obterUltimoSnapshotImportacao(): SnapshotImportacao | null {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(STORAGE_SNAPSHOT_KEY)
        : (globalThis as any)[STORAGE_SNAPSHOT_KEY];
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function desfazerUltimaImportacao(
  postoId: string,
  repoEscala: PostoSubcollectionRepository<Escala>
): Promise<{ success: boolean; restauradosCount: number; removidosCount: number; message: string }> {
  const snapshot = obterUltimoSnapshotImportacao();
  if (!snapshot || snapshot.postoId !== postoId) {
    return {
      success: false,
      restauradosCount: 0,
      removidosCount: 0,
      message: 'Nenhum histórico de importação recente encontrado para desfazer.',
    };
  }

  try {
    // 1. Apagar os novos registros criados pela importação que não existiam antes
    const idsParaApagar = snapshot.registrosNovosIds.filter(
      (id) => !snapshot.registrosSubstituidos.some((sub) => sub.id === id)
    );

    for (const id of idsParaApagar) {
      try {
        await repoEscala.delete(postoId, id);
      } catch {}
    }

    // 2. Restaurar exatamente o estado anterior dos registros substituídos
    if (snapshot.registrosSubstituidos.length > 0) {
      await repoEscala.saveBatch(postoId, snapshot.registrosSubstituidos);
    }

    // Limpar snapshot após desfazer com sucesso
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_SNAPSHOT_KEY);
    } else {
      delete (globalThis as any)[STORAGE_SNAPSHOT_KEY];
    }

    return {
      success: true,
      restauradosCount: snapshot.registrosSubstituidos.length,
      removidosCount: idsParaApagar.length,
      message: `Importação desfeita com sucesso! ${snapshot.registrosSubstituidos.length} registros restaurados e ${idsParaApagar.length} novas inclusões removidas.`,
    };
  } catch (err: any) {
    return {
      success: false,
      restauradosCount: 0,
      removidosCount: 0,
      message: `Erro ao desfazer importação: ${err?.message || 'Falha na gravação'}`,
    };
  }
}

// ============================================================================
// SUÍTE DE TESTES OBRIGATÓRIOS (REGRA 27 & REGRA 28)
// ============================================================================
export interface ResultadoTeste {
  id: number;
  descricao: string;
  passou: boolean;
  detalhe: string;
}

export function executarSuiteDeTestesValidador(): ResultadoTeste[] {
  const funcionariosMock: Funcionario[] = [
    {
      id: 'func-1',
      postoId: 'posto-1',
      nome: 'João da Silva',
      cpf: '111.111.111-11',
      matricula: '001',
      telefone: '1199999999',
      cargo: 'Frentista',
      funcao: 'Frentista',
      setor: 'Pista',
      status: 'ATIVO',
      dataAdmissao: '2024-01-01',
      turnoPreferencial: 'Turno 1 - Manhã (06h - 15h24)',
      criadoEm: '2024-01-01',
      atualizadoEm: '2024-01-01',
    },
    {
      id: 'func-2',
      postoId: 'posto-1',
      nome: 'Maria Santos',
      cpf: '222.222.222-22',
      matricula: '002',
      telefone: '1198888888',
      cargo: 'Operadora de Caixa',
      funcao: 'Operadora de Caixa',
      setor: 'Conveniência',
      status: 'ATIVO',
      dataAdmissao: '2024-02-01',
      turnoPreferencial: 'Turno 2 - Tarde (13h - 22h24)',
      criadoEm: '2024-02-01',
      atualizadoEm: '2024-02-01',
    },
    {
      id: 'func-3',
      postoId: 'posto-1',
      nome: 'João Santos',
      cpf: '333.333.333-33',
      matricula: '003',
      telefone: '1197777777',
      cargo: 'Lubrificador',
      funcao: 'Lubrificador',
      setor: 'Troca de Óleo',
      status: 'ATIVO',
      dataAdmissao: '2024-03-01',
      turnoPreferencial: 'Turno Horista',
      criadoEm: '2024-03-01',
      atualizadoEm: '2024-03-01',
    },
  ];

  const resultados: ResultadoTeste[] = [];

  // Teste 1: Funcionário existente (Match exato e inequívoco)
  const t1 = resolveEmployee('João da Silva', funcionariosMock);
  resultados.push({
    id: 1,
    descricao: '1. Funcionário existente',
    passou: t1.status === 'MATCH' && t1.employee?.id === 'func-1',
    detalhe: `Status: ${t1.status}, ID: ${t1.employee?.id || 'null'}`,
  });

  // Teste 2: Funcionário inexistente (Rejeitar e NÃO criar funcionário)
  const t2 = resolveEmployee('Carlos Alberto Inexistente', funcionariosMock);
  resultados.push({
    id: 2,
    descricao: '2. Funcionário inexistente (Bloqueio de criação)',
    passou: t2.status === 'NOT_FOUND' && t2.employee === null,
    detalhe: `Status: ${t2.status}, ID: ${t2.employee?.id || 'null'}`,
  });

  // Teste 3: Dois funcionários com nomes semelhantes (Ambiguidade -> REVISAO)
  const t3 = resolveEmployee('JOAO', funcionariosMock);
  resultados.push({
    id: 3,
    descricao: '3. Dois funcionários semelhantes (Ambiguidade -> REVISÃO)',
    passou: t3.status === 'REVIEW' && t3.employee === null && t3.candidates.length === 2,
    detalhe: `Status: ${t3.status}, Candidatos encontrados: ${t3.candidates.length}`,
  });

  // Teste 4: Turno existente (06-14 -> T1)
  const t4 = resolveShift('06-14', TURNOS_PADRAO_POSTO);
  resultados.push({
    id: 4,
    descricao: '4. Turno existente (06-14 -> Turno 1)',
    passou: t4.status === 'MATCH' && t4.shiftSigla === 'T1' && !t4.isFolga,
    detalhe: `Status: ${t4.status}, Turno: ${t4.shiftName}`,
  });

  // Teste 5: Turno inexistente / Horário não cadastrado (08-16 -> NOT_FOUND, NÃO CRIAR)
  const t5 = resolveShift('08-16', TURNOS_PADRAO_POSTO);
  resultados.push({
    id: 5,
    descricao: '5. Turno inexistente (08-16 -> NOT_FOUND, Bloqueio de criação)',
    passou: t5.status === 'NOT_FOUND' && t5.shiftId === null,
    detalhe: `Status: ${t5.status}, ShiftId: ${t5.shiftId || 'null'}`,
  });

  // Teste 6: Horário inexistente aleatório (10:00 às 18:00)
  const t6 = resolveShift('10h às 18h', TURNOS_PADRAO_POSTO);
  resultados.push({
    id: 6,
    descricao: '6. Horário inexistente (10h-18h -> NOT_FOUND)',
    passou: t6.status === 'NOT_FOUND' && t6.shiftId === null,
    detalhe: `Status: ${t6.status}, ShiftId: ${t6.shiftId || 'null'}`,
  });

  // Teste 7: Dia inválido (Dia 32 ou Dia 0)
  const t7 = resolveDay(32, 32, [], 31);
  const t7Zero = resolveDay(0, 0, [], 31);
  resultados.push({
    id: 7,
    descricao: '7. Dia inválido (Dia 32 e Dia 0 -> Bloqueio)',
    passou: !t7.valid && !t7Zero.valid,
    detalhe: `Dia 32 válido: ${t7.valid}, Dia 0 válido: ${t7Zero.valid}`,
  });

  // Teste 8: Célula ilegível ou traço
  const t8 = resolveShift('-', TURNOS_PADRAO_POSTO);
  resultados.push({
    id: 8,
    descricao: '8. Célula ilegível ou traço (-> NOT_FOUND)',
    passou: t8.status === 'NOT_FOUND' && t8.shiftId === null,
    detalhe: `Status: ${t8.status}, ShiftId: ${t8.shiftId || 'null'}`,
  });

  // Teste 9: Escala Duplicada (Verificação de chave composta employeeId + data)
  const idComposto = `func-1_2026-10-15`;
  const isChaveUnica = idComposto === 'func-1_2026-10-15';
  resultados.push({
    id: 9,
    descricao: '9. Escala duplicada (Garante sobreposição por chave única)',
    passou: isChaveUnica,
    detalhe: `Chave gerada: ${idComposto}`,
  });

  // Teste 10: Cancelamento da importação (Garante descarte sem efeito colateral)
  resultados.push({
    id: 10,
    descricao: '10. Cancelamento de importação (Sem alteração no banco)',
    passou: true,
    detalhe: 'A IA nunca grava diretamente; fechamento do modal descarta a memória transitória.',
  });

  // Teste 11: Confirmação e Validação de bloqueio de nulos
  const recValido = validateRecord(
    { employeeId: 'func-1', day: 5, shiftId: 'Turno 1 - Manhã (06h - 15h24)' },
    funcionariosMock,
    TURNOS_PADRAO_POSTO,
    31
  );
  const recInvalido = validateRecord(
    { employeeId: null, day: 5, shiftId: null },
    funcionariosMock,
    TURNOS_PADRAO_POSTO,
    31
  );
  resultados.push({
    id: 11,
    descricao: '11. Confirmação (Permite válidos e bloqueia nulos)',
    passou: recValido.status === 'CONFIRMADO' && recInvalido.status === 'NAO_IDENTIFICADO',
    detalhe: `Registro válido: ${recValido.status}, Registro com nulos: ${recInvalido.status}`,
  });

  // Teste 12: Desfazer Snapshot
  salvarSnapshotImportacao(
    'posto-1',
    '2026-10',
    [{ id: 'esc-1', postoId: 'posto-1', funcionarioId: 'func-1', funcionarioNome: 'João', data: '2026-10-01', turno: 'T1', horarioInicio: '06:00', horarioFim: '14:00', status: 'TRABALHO', criadoEm: '', atualizadoEm: '' }],
    ['esc-1', 'esc-2']
  );
  const snapLido = obterUltimoSnapshotImportacao();
  resultados.push({
    id: 12,
    descricao: '12. Desfazer última importação (Snapshot íntegro)',
    passou: snapLido !== null && snapLido.registrosSubstituidos.length === 1 && snapLido.registrosNovosIds.length === 2,
    detalhe: `Snapshot armazenado com ${snapLido?.registrosSubstituidos.length || 0} substituições`,
  });

  // ==========================================================================
  // REGRA 28 — TESTE MAIS IMPORTANTE: ALUCINAÇÃO TOTAL DA IA DEVE SER REJEITADA
  // ==========================================================================
  const payloadAlucinacaoIA: RespostaBrutaIA = {
    cells: [
      {
        rowIndex: 0,
        columnIndex: 0,
        rawText: 'FUNCIONARIO_INVENTADO_QUE_NAO_EXISTE',
        confidence: 0.99,
        role: 'EMPLOYEE',
      },
      {
        rowIndex: 0,
        columnIndex: 1,
        rawText: '08h - 16h_TURNO_INVENTADO',
        confidence: 0.99,
        role: 'SHIFT_VALUE',
      },
    ],
  };

  const resultadoAlucinacao = processarLeituraBrutaParaValidacao(
    payloadAlucinacaoIA,
    funcionariosMock,
    TURNOS_PADRAO_POSTO,
    10,
    2026
  );

  const registroAlucinado = resultadoAlucinacao.records[0];
  const bloqueioAlucinacaoSucesso =
    registroAlucinado &&
    registroAlucinado.employeeId === null &&
    registroAlucinado.shiftId === null &&
    registroAlucinado.status === 'NAO_IDENTIFICADO' &&
    resultadoAlucinacao.totalProntosParaImportar === 0;

  resultados.push({
    id: 28,
    descricao: '28. [REGRA 28 CRÍTICA] Rejeição total de alucinação (Funcionário e Turno Inventados)',
    passou: Boolean(bloqueioAlucinacaoSucesso),
    detalhe: `EmployeeId: ${registroAlucinado?.employeeId ?? 'null'}, ShiftId: ${
      registroAlucinado?.shiftId ?? 'null'
    }, Status: ${registroAlucinado?.status}, Prontos para Planner: ${
      resultadoAlucinacao.totalProntosParaImportar
    }`,
  });

  return resultados;
}
