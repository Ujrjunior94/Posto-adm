import {
  AlaTrabalho,
  Escala,
  Funcionario,
  HORISTA_FAIXA_HORARIO,
  HORISTA_HORARIO_FIM,
  HORISTA_HORARIO_INICIO,
  HORISTA_LEGADO_FAIXA_HORARIO,
  ModalidadeEscala,
  TurmaEscala,
} from '../../types';

export type FaixaHorario12x36 = '06:00-18:00' | '10:00-22:00' | '18:00-06:00';

export interface AlocacaoManual12x36 {
  funcionarioId: string;
  turma: TurmaEscala;
  ala: AlaTrabalho;
  faixaHorario: FaixaHorario12x36;
}

export interface OpcoesGeracao12x36 {
  anoMes: string; // YYYY-MM
  funcionarios: Funcionario[];
  inverterReforco10_22?: boolean;
  alocacoesManuais?: AlocacaoManual12x36[];
}

export type PadraoFolgas5x2 = 'SAB_DOM' | 'DOM_SEG' | 'ALTERNADA';

export interface OpcoesGeracao5x2 {
  anoMes: string; // YYYY-MM
  funcionarios: Funcionario[];
  padraoFolgas?: PadraoFolgas5x2;
  // '08:00-14:00' é o horista legado: aceito na entrada e convertido para 09:00-18:24 ao gerar.
  // Faixas legadas (06:00-14:00, 14:00-22:00, 09:00-18:00, 08:00-14:00) são aceitas e convertidas para as oficiais atuais ao gerar.
  horarioPadrao?:
    | '06:00-15:24'
    | '13:00-22:24'
    | '08:00-17:00'
    | '09:00-18:24'
    | '06:00-14:00'
    | '14:00-22:00'
    | '09:00-18:00'
    | '08:00-14:00';
}

export interface SlotModelo12x36 {
  turma: TurmaEscala;
  faixaHorario: FaixaHorario12x36;
  ala: AlaTrabalho;
}

export interface ResumoGeracaoEscala {
  modalidade: ModalidadeEscala;
  anoMes: string;
  escalas: Escala[];
  alocacoes12x36?: AlocacaoManual12x36[];
  totalFuncionariosEscalados: number;
  totalImpar?: number;
  totalPar?: number;
  totalGasolina?: number;
  totalDiesel?: number;
  inverterReforco10_22?: boolean;
  avisos: string[];
}

function obterNomeTurno12x36(faixa: FaixaHorario12x36): string {
  switch (faixa) {
    case '06:00-18:00':
      return '12x36 Manhã/Dia (06h-18h)';
    case '10:00-22:00':
      return '12x36 Reforço (10h-22h)';
    case '18:00-06:00':
      return '12x36 Noite (18h-06h)';
  }
}

function obterNomeTurno5x2(horario: string): string {
  if (horario === '06:00-15:24' || horario === '06:00-14:00') return 'Turno 1 - Manhã (06h - 15h24)';
  if (horario === '13:00-22:24' || horario === '14:00-22:00') return 'Turno 2 - Tarde (13h - 22h24)';
  if (horario === '08:00-17:00') return 'Turno ADM (08h - 17h)';
  if (horario === HORISTA_FAIXA_HORARIO || horario === HORISTA_LEGADO_FAIXA_HORARIO)
    return 'Turno Horista (09h - 18h24)';
  return `Escala 5x2 (${horario})`;
}

/**
 * Monta os 11 slots por turma (22 no total) do modelo oficial 12x36 do posto:
 * - 06h–18h: 2 Gasolina + 2 Diesel
 * - 10h–22h: 2 Gasolina + 1 Diesel (ou 1 Gasolina + 2 Diesel quando invertido)
 * - 18h–06h: 2 Gasolina + 2 Diesel
 */
export function construirSlotsBase12x36(inverterReforco10_22 = false): SlotModelo12x36[] {
  const slots: SlotModelo12x36[] = [];
  const turmas: TurmaEscala[] = ['IMPAR', 'PAR'];

  for (const turma of turmas) {
    // 06h-18h: 2 Gasolina + 2 Diesel
    slots.push({ turma, faixaHorario: '06:00-18:00', ala: 'GASOLINA' });
    slots.push({ turma, faixaHorario: '06:00-18:00', ala: 'GASOLINA' });
    slots.push({ turma, faixaHorario: '06:00-18:00', ala: 'DIESEL' });
    slots.push({ turma, faixaHorario: '06:00-18:00', ala: 'DIESEL' });

    // 10h-22h: padrão 2G + 1D; invertido 1G + 2D
    if (inverterReforco10_22) {
      slots.push({ turma, faixaHorario: '10:00-22:00', ala: 'GASOLINA' });
      slots.push({ turma, faixaHorario: '10:00-22:00', ala: 'DIESEL' });
      slots.push({ turma, faixaHorario: '10:00-22:00', ala: 'DIESEL' });
    } else {
      slots.push({ turma, faixaHorario: '10:00-22:00', ala: 'GASOLINA' });
      slots.push({ turma, faixaHorario: '10:00-22:00', ala: 'GASOLINA' });
      slots.push({ turma, faixaHorario: '10:00-22:00', ala: 'DIESEL' });
    }

    // 18h-06h: 2 Gasolina + 2 Diesel
    slots.push({ turma, faixaHorario: '18:00-06:00', ala: 'GASOLINA' });
    slots.push({ turma, faixaHorario: '18:00-06:00', ala: 'GASOLINA' });
    slots.push({ turma, faixaHorario: '18:00-06:00', ala: 'DIESEL' });
    slots.push({ turma, faixaHorario: '18:00-06:00', ala: 'DIESEL' });
  }

  return slots;
}

function inferirFaixaPreferencial(func: Funcionario): FaixaHorario12x36 | null {
  const pref = String(func.turnoPreferencial || '').toLowerCase();
  if (pref.includes('18') || pref.includes('noite') || pref.includes('t3') || pref.includes('22')) {
    return '18:00-06:00';
  }
  if (pref.includes('10') || pref.includes('t2') || pref.includes('tarde')) {
    return '10:00-22:00';
  }
  if (pref.includes('06') || pref.includes('t1') || pref.includes('manh')) {
    return '06:00-18:00';
  }
  return null;
}

/**
 * Sugere a alocação automática respeitando turma, ala e turnoPreferencial já cadastrados nos funcionários.
 * Nunca cria funcionários fictícios; trabalha apenas com os colaboradores ativos reais do posto.
 */
export function planejarAlocacoes12x36(
  funcionarios: Funcionario[],
  inverterReforco10_22 = false
): { alocacoes: AlocacaoManual12x36[]; avisos: string[] } {
  const ativos = funcionarios.filter((f) => f.status !== 'INATIVO' && f.status !== 'AFASTADO');
  const slotsDisponiveis = construirSlotsBase12x36(inverterReforco10_22).map((s, idx) => ({
    ...s,
    idx,
    ocupado: false,
  }));

  const alocacoes: AlocacaoManual12x36[] = [];
  const naoAlocados: Funcionario[] = [];
  const avisos: string[] = [];

  if (ativos.length < 22) {
    avisos.push(
      `O posto possui ${ativos.length} colaborador(es) ativo(s). O modelo completo 12x36 utiliza 22 colaboradores (11 Ímpar + 11 Par) para garantir mínimo de 2 por ala em todos os horários.`
    );
  } else if (ativos.length > 22) {
    avisos.push(
      `Foram encontrados ${ativos.length} colaboradores ativos; os primeiros 22 ocupam os postos base 12x36 e os demais permanecem disponíveis para cobertura/folguista.`
    );
  }

  // Passo 1: Aloca quem já tem turma e ala definidos (priorizando faixa preferencial)
  const restantesPasso1: Funcionario[] = [];
  for (const func of ativos) {
    if (func.turma && func.ala) {
      const faixaPref = inferirFaixaPreferencial(func);
      const slot =
        slotsDisponiveis.find(
          (s) =>
            !s.ocupado &&
            s.turma === func.turma &&
            s.ala === func.ala &&
            (!faixaPref || s.faixaHorario === faixaPref)
        ) ||
        slotsDisponiveis.find((s) => !s.ocupado && s.turma === func.turma && s.ala === func.ala);

      if (slot) {
        slot.ocupado = true;
        alocacoes.push({
          funcionarioId: func.id,
          turma: slot.turma,
          ala: slot.ala,
          faixaHorario: slot.faixaHorario,
        });
        continue;
      }
    }
    restantesPasso1.push(func);
  }

  // Passo 2: Aloca quem tem apenas turma OU apenas ala definidos
  const restantesPasso2: Funcionario[] = [];
  for (const func of restantesPasso1) {
    const faixaPref = inferirFaixaPreferencial(func);
    let slot: (typeof slotsDisponiveis)[number] | undefined;

    if (func.turma) {
      slot =
        slotsDisponiveis.find(
          (s) => !s.ocupado && s.turma === func.turma && (!faixaPref || s.faixaHorario === faixaPref)
        ) || slotsDisponiveis.find((s) => !s.ocupado && s.turma === func.turma);
    } else if (func.ala) {
      slot =
        slotsDisponiveis.find(
          (s) => !s.ocupado && s.ala === func.ala && (!faixaPref || s.faixaHorario === faixaPref)
        ) || slotsDisponiveis.find((s) => !s.ocupado && s.ala === func.ala);
    }

    if (slot) {
      slot.ocupado = true;
      alocacoes.push({
        funcionarioId: func.id,
        turma: slot.turma,
        ala: slot.ala,
        faixaHorario: slot.faixaHorario,
      });
    } else {
      restantesPasso2.push(func);
    }
  }

  // Passo 3: Distribui restantes nos slots livres em ordem equilibrada
  for (const func of restantesPasso2) {
    const faixaPref = inferirFaixaPreferencial(func);
    const slot =
      slotsDisponiveis.find((s) => !s.ocupado && (!faixaPref || s.faixaHorario === faixaPref)) ||
      slotsDisponiveis.find((s) => !s.ocupado);

    if (slot) {
      slot.ocupado = true;
      alocacoes.push({
        funcionarioId: func.id,
        turma: slot.turma,
        ala: slot.ala,
        faixaHorario: slot.faixaHorario,
      });
    } else {
      naoAlocados.push(func);
    }
  }

  const vagasRestantes = slotsDisponiveis.filter((s) => !s.ocupado).length;
  if (vagasRestantes > 0) {
    avisos.push(
      `Ficaram ${vagasRestantes} vaga(s) do modelo 12x36 sem colaborador associado. Você pode revisar ou completar na grade antes de confirmar.`
    );
  }
  if (naoAlocados.length > 0) {
    avisos.push(
      `${naoAlocados.length} colaborador(es) excedente(s) ao quadro de 22 vagas 12x36 não foram alocados automaticamente.`
    );
  }

  return { alocacoes, avisos };
}

/**
 * Gera a escala mensal completa na modalidade 12x36:
 * - Turma Ímpar trabalha nos dias ímpares (1, 3, 5...) e folga nos pares.
 * - Turma Par trabalha nos dias pares (2, 4, 6...) e folga nos ímpares.
 * - Preserva separação de Ala (GASOLINA / DIESEL) e horários (06-18, 10-22, 18-06).
 */
export function gerarEscala12x36(opcoes: OpcoesGeracao12x36): ResumoGeracaoEscala {
  const { anoMes, funcionarios, inverterReforco10_22 = false } = opcoes;
  const [anoStr, mesStr] = anoMes.split('-');
  const ano = parseInt(anoStr, 10) || new Date().getFullYear();
  const mes = parseInt(mesStr, 10) || new Date().getMonth() + 1;
  const diasNoMes = new Date(ano, mes, 0).getDate();

  const planejado = opcoes.alocacoesManuais
    ? { alocacoes: opcoes.alocacoesManuais, avisos: [] as string[] }
    : planejarAlocacoes12x36(funcionarios, inverterReforco10_22);

  const funcMap = new Map<string, Funcionario>(funcionarios.map((f) => [f.id, f]));
  const escalas: Escala[] = [];
  const agoraIso = new Date().toISOString();

  planejado.alocacoes.forEach((aloc) => {
    const func = funcMap.get(aloc.funcionarioId);
    if (!func) return;

    const [horarioInicio, horarioFim] = aloc.faixaHorario.split('-');
    const turnoNome = obterNomeTurno12x36(aloc.faixaHorario);

    for (let d = 1; d <= diasNoMes; d++) {
      const dataIso = `${anoMes}-${String(d).padStart(2, '0')}`;
      const isDiaImpar = d % 2 === 1;
      const trabalhaHoje =
        (aloc.turma === 'IMPAR' && isDiaImpar) || (aloc.turma === 'PAR' && !isDiaImpar);

      escalas.push({
        id: `${func.id}_${dataIso}`,
        postoId: func.postoId,
        funcionarioId: func.id,
        funcionarioNome: func.nome,
        data: dataIso,
        turno: trabalhaHoje ? turnoNome : 'Folga',
        horarioInicio: trabalhaHoje ? horarioInicio : '00:00',
        horarioFim: trabalhaHoje ? horarioFim : '00:00',
        status: trabalhaHoje ? 'TRABALHO' : 'FOLGA',
        ala: aloc.ala,
        turma: aloc.turma,
        modalidade: '12x36',
        observacao: `Gerado automaticamente (12x36 · Turma ${
          aloc.turma === 'IMPAR' ? 'Ímpar' : 'Par'
        } · Ala ${aloc.ala === 'GASOLINA' ? 'Gasolina' : 'Diesel'})`,
        criadoEm: agoraIso,
        atualizadoEm: agoraIso,
      });
    }
  });

  const totalImpar = planejado.alocacoes.filter((a) => a.turma === 'IMPAR').length;
  const totalPar = planejado.alocacoes.filter((a) => a.turma === 'PAR').length;
  const totalGasolina = planejado.alocacoes.filter((a) => a.ala === 'GASOLINA').length;
  const totalDiesel = planejado.alocacoes.filter((a) => a.ala === 'DIESEL').length;

  return {
    modalidade: '12x36',
    anoMes,
    escalas,
    alocacoes12x36: planejado.alocacoes,
    totalFuncionariosEscalados: planejado.alocacoes.length,
    totalImpar,
    totalPar,
    totalGasolina,
    totalDiesel,
    inverterReforco10_22,
    avisos: planejado.avisos,
  };
}

/**
 * Gera escala mensal 5x2 (5 dias consecutivos de trabalho + 2 folgas consecutivas),
 * preservando ala/turma já cadastradas quando existirem.
 */
export function gerarEscala5x2(opcoes: OpcoesGeracao5x2): ResumoGeracaoEscala {
  const {
    anoMes,
    funcionarios,
    padraoFolgas = 'SAB_DOM',
    horarioPadrao: horarioPadraoBruto = '06:00-15:24',
  } = opcoes;
  // Faixas legadas não são mais geradas: viram as oficiais atuais (5x2 42h).
  const horarioPadrao =
    horarioPadraoBruto === HORISTA_LEGADO_FAIXA_HORARIO || horarioPadraoBruto === '09:00-18:00'
      ? HORISTA_FAIXA_HORARIO
      : horarioPadraoBruto === '06:00-14:00'
        ? '06:00-15:24'
        : horarioPadraoBruto === '14:00-22:00'
          ? '13:00-22:24'
          : horarioPadraoBruto;

  const [anoStr, mesStr] = anoMes.split('-');
  const ano = parseInt(anoStr, 10) || new Date().getFullYear();
  const mes = parseInt(mesStr, 10) || new Date().getMonth() + 1;
  const diasNoMes = new Date(ano, mes, 0).getDate();

  const ativos = funcionarios.filter((f) => f.status !== 'INATIVO' && f.status !== 'AFASTADO');
  const [inicioPadrao, fimPadrao] = horarioPadrao.split('-');
  const agoraIso = new Date().toISOString();
  const escalas: Escala[] = [];
  const avisos: string[] = [];

  if (ativos.length === 0) {
    avisos.push('Nenhum funcionário ativo encontrado para gerar a escala 5x2.');
  }

  // Pares de dias da semana de folga (0 = Dom .. 6 = Sáb)
  const paresAlternados: Array<[number, number]> = [
    [6, 0], // Sáb + Dom
    [0, 1], // Dom + Seg
    [1, 2], // Seg + Ter
    [2, 3], // Ter + Qua
    [3, 4], // Qua + Qui
    [4, 5], // Qui + Sex
    [5, 6], // Sex + Sáb
  ];

  ativos.forEach((func, idx) => {
    // Respeita turnoPreferencial se compatível com os horários oficiais
    let hIni = inicioPadrao;
    let hFim = fimPadrao;
    const pref = String(func.turnoPreferencial || '').toLowerCase();
    if ((pref.includes('13') || pref.includes('14')) && pref.includes('22')) {
      hIni = '13:00';
      hFim = '22:24';
    } else if (pref.includes('08') && pref.includes('17')) {
      hIni = '08:00';
      hFim = '17:00';
    } else if (
      pref.includes('horista') ||
      (pref.includes('09') && pref.includes('18')) ||
      (pref.includes('08') && pref.includes('14')) // preferência legada 08-14h = horista, gera 09-18h24
    ) {
      hIni = HORISTA_HORARIO_INICIO;
      hFim = HORISTA_HORARIO_FIM;
    } else if (pref.includes('06') && (pref.includes('15') || pref.includes('14'))) {
      hIni = '06:00';
      hFim = '15:24';
    }

    const parFolga: [number, number] =
      padraoFolgas === 'SAB_DOM'
        ? [6, 0]
        : padraoFolgas === 'DOM_SEG'
        ? [0, 1]
        : paresAlternados[idx % paresAlternados.length];

    for (let d = 1; d <= diasNoMes; d++) {
      const dataObj = new Date(ano, mes - 1, d);
      const dow = dataObj.getDay();
      const dataIso = `${anoMes}-${String(d).padStart(2, '0')}`;
      const isFolga = dow === parFolga[0] || dow === parFolga[1];

      escalas.push({
        id: `${func.id}_${dataIso}`,
        postoId: func.postoId,
        funcionarioId: func.id,
        funcionarioNome: func.nome,
        data: dataIso,
        turno: isFolga ? 'Folga' : obterNomeTurno5x2(`${hIni}-${hFim}`),
        horarioInicio: isFolga ? '00:00' : hIni,
        horarioFim: isFolga ? '00:00' : hFim,
        status: isFolga ? 'FOLGA' : 'TRABALHO',
        ala: func.ala,
        turma: func.turma,
        modalidade: '5x2',
        observacao: 'Gerado automaticamente (Escala 5x2)',
        criadoEm: agoraIso,
        atualizadoEm: agoraIso,
      });
    }
  });

  return {
    modalidade: '5x2',
    anoMes,
    escalas,
    totalFuncionariosEscalados: ativos.length,
    totalGasolina: ativos.filter((f) => f.ala === 'GASOLINA').length,
    totalDiesel: ativos.filter((f) => f.ala === 'DIESEL').length,
    avisos,
  };
}
