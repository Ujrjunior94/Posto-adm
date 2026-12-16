import {
  Escala,
  EscalaStatus,
  Funcionario,
  HORISTA_ANTERIOR_HORARIO_FIM,
  HORISTA_HORARIO_FIM,
  HORISTA_HORARIO_INICIO,
  T1_HORARIO_FIM,
  T1_HORARIO_INICIO,
  T1_LEGADO_HORARIO_FIM,
  T1_LEGADO_TURNO_ID,
  T1_TURNO_ID,
  T2_HORARIO_FIM,
  T2_HORARIO_INICIO,
  T2_LEGADO_HORARIO_FIM,
  T2_LEGADO_HORARIO_INICIO,
  T2_LEGADO_TURNO_ID,
  T2_TURNO_ID,
  T3_HORARIO_FIM,
  T3_HORARIO_INICIO,
  T3_LEGADO_HORARIO_FIM,
  T3_LEGADO_TURNO_ID,
  T3_TURNO_ID,
} from '../../types';

/**
 * Escala final de dezembro/2026 aprovada pelo Junior.
 *
 * - Dias 01 a 15: grade e horários antigos, sem alteração.
 * - Dias 16 a 31: horários novos da escala 5x2 de 42h, já com os ajustes
 *   aprovados em 15/12/2026 (17/12 Eduardo HOR.->T2; 18/12 Robson T2->FOLGA
 *   e Antônio FOLGA->T2; 30/12 João T1->FOLGA e Robson FOLGA->T1;
 *   31/12 Eduardo FOLGA->T3 e Rogério T3->FOLGA).
 * - FOLGA* = folga compensatória por trabalhar feriado.
 * - FÉRIAS: Eloy nos dias 01 a 03.
 */

export const MES_ESCALA_DEZEMBRO_2026 = '2026-12';

export const FUNCIONARIOS_ESCALA_DEZEMBRO_2026 = [
  'Dean',
  'Lucas',
  'João',
  'Antônio',
  'Robson',
  'Eduardo',
  'Rogério',
  'Eloy',
] as const;

const F = 'FOLGA';
const FC = 'FOLGA*';
const H = 'HOR.';
const FE = 'FÉRIAS';

// [diaSemana, Dean, Lucas, João, Antônio, Robson, Eduardo, Rogério, Eloy]
export const GRADE_FINAL_DEZEMBRO_2026: string[][] = [
  ['TER', 'T1', 'T1', F, F, 'T2', 'T3', 'T2', FE],
  ['QUA', F, 'T1', 'T2', 'T1', F, 'T3', 'T2', FE],
  ['QUI', 'T1', 'T1', 'T1', 'T2', 'T2', F, 'T3', FE],
  ['SEX', 'T1', F, 'T1', 'T2', FC, 'T2', 'T3', 'T3'],
  ['SÁB', 'T1', 'T1', FC, 'T2', 'T2', H, 'T3', 'T3'],
  ['DOM', H, 'T1', F, 'T2', 'T2', F, 'T3', F],
  ['SEG', 'T1', 'T1', 'T1', F, 'T2', 'T2', 'T3', FC],
  ['TER', 'T1', F, 'T2', 'T1', 'T2', FC, F, 'T3'],
  ['QUA', F, 'T1', 'T2', 'T1', F, 'T2', 'T3', 'T3'],
  ['QUI', 'T1', 'T1', F, 'T2', 'T2', F, 'T3', 'T3'],
  ['SEX', 'T1', H, 'T1', FC, 'T2', 'T2', 'T3', 'T3'],
  ['SÁB', FC, 'T1', 'T1', 'T2', 'T2', H, 'T3', 'T3'],
  ['DOM', F, 'T1', H, F, F, 'T2', 'T3', 'T3'],
  ['SEG', 'T1', 'T1', 'T1', FC, 'T2', 'T2', 'T3', F],
  ['TER', 'T1', F, 'T1', 'T2', 'T2', F, 'T3', 'T3'],
  ['QUA', 'T1', 'T1', F, 'T2', F, 'T2', F, 'T3'],
  ['QUI', 'T1', 'T1', F, 'T2', 'T2', 'T2', 'T3', 'T3'],
  ['SEX', F, 'T1', 'T1', 'T2', F, 'T2', 'T3', F],
  ['SÁB', F, 'T1', 'T1', F, 'T2', 'T2', 'T3', F],
  ['DOM', 'T1', F, H, 'T2', 'T2', 'T3', F, 'T3'],
  ['SEG', 'T1', F, 'T1', 'T2', 'T2', F, F, 'T3'],
  ['TER', F, 'T1', 'T1', 'T2', 'T2', F, 'T3', 'T3'],
  ['QUA', 'T1', 'T1', F, 'T2', F, 'T2', 'T3', 'T3'],
  ['QUI', 'T1', 'T1', F, 'T2', F, 'T2', 'T3', 'T3'],
  ['SEX', H, 'T1', 'T1', F, 'T2', 'T2', 'T3', F],
  ['SÁB', F, 'T1', 'T1', F, 'T2', 'T2', F, 'T3'],
  ['DOM', 'T1', F, H, 'T2', 'T2', 'T3', 'T3', F],
  ['SEG', 'T1', F, 'T1', 'T2', 'T2', F, F, 'T3'],
  ['TER', 'T1', 'T2', 'T1', 'T2', F, F, 'T3', 'T3'],
  ['QUA', 'T1', F, F, 'T2', 'T1', 'T2', 'T3', 'T3'],
  ['QUI', 'T1', 'T1', F, 'T2', 'T2', 'T3', F, 'T3'],
];

function normalizarNome(nome: string): string {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function primeiroNome(nome: string): string {
  return normalizarNome(nome).split(' ')[0] || '';
}

export interface ResultadoMontagemEscalaDezembro2026 {
  escalas: Escala[];
  /** Nomes da escala sem funcionário cadastrado correspondente. */
  naoEncontrados: string[];
  /** Nomes da escala com mais de um funcionário cadastrado correspondente. */
  ambiguos: string[];
  /** Funcionários vinculados (já cadastrados ou a cadastrar), na ordem da escala. */
  vinculados: Funcionario[];
  /** Cadastros novos a gravar para quem ainda não estava cadastrado. */
  funcionariosParaCadastrar: Funcionario[];
}

const TURNO_PREFERENCIAL_POR_NOME: Record<string, string> = {
  Dean: 'Turno 1 - Manhã (06h - 15h24)',
  Lucas: 'Turno 1 - Manhã (06h - 15h24)',
  João: 'Turno 1 - Manhã (06h - 15h24)',
  Antônio: 'Turno 2 - Tarde (13h - 22h24)',
  Robson: 'Turno 2 - Tarde (13h - 22h24)',
  Eduardo: 'Turno 2 - Tarde (13h - 22h24)',
  Rogério: 'Turno 3 - Noite (22h - 07h24)',
  Eloy: 'Turno 3 - Noite (22h - 07h24)',
};

function turnoEHorario(codigo: string, dia: number): {
  turno: string;
  horarioInicio: string;
  horarioFim: string;
  status: EscalaStatus;
} {
  const horariosNovos = dia >= 16;

  switch (codigo) {
    case 'T1':
      return horariosNovos
        ? { turno: T1_TURNO_ID, horarioInicio: T1_HORARIO_INICIO, horarioFim: T1_HORARIO_FIM, status: 'TRABALHO' }
        : { turno: T1_LEGADO_TURNO_ID, horarioInicio: T1_HORARIO_INICIO, horarioFim: T1_LEGADO_HORARIO_FIM, status: 'TRABALHO' };
    case 'T2':
      return horariosNovos
        ? { turno: T2_TURNO_ID, horarioInicio: T2_HORARIO_INICIO, horarioFim: T2_HORARIO_FIM, status: 'TRABALHO' }
        : { turno: T2_LEGADO_TURNO_ID, horarioInicio: T2_LEGADO_HORARIO_INICIO, horarioFim: T2_LEGADO_HORARIO_FIM, status: 'TRABALHO' };
    case 'T3':
      return horariosNovos
        ? { turno: T3_TURNO_ID, horarioInicio: T3_HORARIO_INICIO, horarioFim: T3_HORARIO_FIM, status: 'TRABALHO' }
        : { turno: T3_LEGADO_TURNO_ID, horarioInicio: T3_HORARIO_INICIO, horarioFim: T3_LEGADO_HORARIO_FIM, status: 'TRABALHO' };
    case H:
      return {
        turno: 'Turno Horista',
        horarioInicio: HORISTA_HORARIO_INICIO,
        horarioFim: horariosNovos ? HORISTA_HORARIO_FIM : HORISTA_ANTERIOR_HORARIO_FIM,
        status: 'TRABALHO',
      };
    case FC:
      return { turno: 'Folga compensatória', horarioInicio: '00:00', horarioFim: '00:00', status: 'FOLGA_COMPENSATORIA' };
    case FE:
      return { turno: 'Férias', horarioInicio: '00:00', horarioFim: '00:00', status: 'FERIAS' };
    default:
      return { turno: 'Folga', horarioInicio: '00:00', horarioFim: '00:00', status: 'FOLGA' };
  }
}

/**
 * Monta os 248 registros da escala final, vinculados aos funcionários
 * cadastrados (casamento pelo primeiro nome, sem acento). Quem ainda não
 * estiver cadastrado entra em funcionariosParaCadastrar, com cadastro
 * básico a completar depois (CPF, telefone e admissão), para ser gravado
 * junto com a escala sem duplicar quem já existe. Se houver dois cadastros
 * com o mesmo primeiro nome, devolve o nome em ambiguos e nenhum registro
 * deve ser gravado.
 */
export function montarEscalaDezembro2026Final(params: {
  postoId: string;
  funcionarios: Funcionario[];
  escalasExistentes?: Escala[];
  agora?: string;
  usuarioNome?: string;
}): ResultadoMontagemEscalaDezembro2026 {
  const agora = params.agora || new Date().toISOString();
  const ativos = (params.funcionarios || []).filter((f) => f && f.status !== 'INATIVO');

  const vinculados: Funcionario[] = [];
  const naoEncontrados: string[] = [];
  const ambiguos: string[] = [];
  const funcionariosParaCadastrar: Funcionario[] = [];

  for (const nome of FUNCIONARIOS_ESCALA_DEZEMBRO_2026) {
    const alvo = primeiroNome(nome);
    const candidatos = ativos.filter((f) => primeiroNome(f.nome) === alvo);
    if (candidatos.length === 0) {
      naoEncontrados.push(nome);
      const novoFuncionario: Funcionario = {
        id: `func-escala-dez2026-${alvo}`,
        postoId: params.postoId,
        nome,
        cpf: '—',
        matricula: `ESC-${alvo.toUpperCase()}`,
        telefone: '—',
        cargo: 'Frentista',
        funcao: 'Frentista',
        setor: 'Pista',
        status: 'ATIVO',
        dataAdmissao: agora.slice(0, 10),
        turnoPreferencial: TURNO_PREFERENCIAL_POR_NOME[nome] || 'Turno 1 - Manhã (06h - 15h24)',
        observacoes:
          'Cadastrado ao vincular a escala final de dezembro/2026. Completar CPF, telefone, nome completo e data de admissão.',
        criadoEm: agora,
        atualizadoEm: agora,
      };
      funcionariosParaCadastrar.push(novoFuncionario);
      vinculados.push(novoFuncionario);
    } else if (candidatos.length > 1) {
      ambiguos.push(nome);
    } else {
      vinculados.push(candidatos[0]);
    }
  }

  if (ambiguos.length > 0) {
    return { escalas: [], naoEncontrados, ambiguos, vinculados, funcionariosParaCadastrar: [] };
  }

  const existentesPorFuncData = new Map<string, Escala>();
  (params.escalasExistentes || [])
    .filter((e) => e.data && e.data.startsWith(MES_ESCALA_DEZEMBRO_2026))
    .forEach((e) => {
      const chave = `${e.funcionarioId}_${e.data}`;
      if (!existentesPorFuncData.has(chave)) existentesPorFuncData.set(chave, e);
    });

  const escalas: Escala[] = [];

  GRADE_FINAL_DEZEMBRO_2026.forEach((linha, indice) => {
    const dia = indice + 1;
    const diaSemana = linha[0];
    const data = `${MES_ESCALA_DEZEMBRO_2026}-${String(dia).padStart(2, '0')}`;

    vinculados.forEach((funcionario, coluna) => {
      const codigo = linha[coluna + 1];
      const { turno, horarioInicio, horarioFim, status } = turnoEHorario(codigo, dia);
      const existente = existentesPorFuncData.get(`${funcionario.id}_${data}`);

      escalas.push({
        id: existente?.id || `escala-${funcionario.id}-${data}`,
        postoId: params.postoId,
        funcionarioId: funcionario.id,
        funcionarioNome: funcionario.nome,
        data,
        dataFormatada: `${String(dia).padStart(2, '0')}/12/2026`,
        diaSemana,
        turno,
        horarioInicio,
        horarioFim,
        intervalo: status === 'TRABALHO' ? '1h (Intrajornada)' : '—',
        setor: funcionario.setor || 'Pista',
        funcao: funcionario.funcao || funcionario.cargo || 'Frentista',
        ala: funcionario.ala,
        turma: funcionario.turma,
        modalidade: '5x2',
        status,
        statusConferencia: 'CONFIRMADO',
        origem: 'MANUAL',
        codigoOriginal: codigo,
        observacao:
          codigo === FC
            ? 'Escala final de dezembro/2026 — FOLGA* (folga compensatória por feriado)'
            : 'Escala final de dezembro/2026 vinculada no Planner (horários novos a partir de 16/12)',
        historicoAlteracoes: [
          ...(existente?.historicoAlteracoes || []),
          {
            dataHora: agora,
            usuario: params.usuarioNome || 'Operador',
            acao: 'Vínculo da escala final de dezembro/2026 (substituindo dezembro)',
            valorAnterior: existente ? `${existente.turno} (${existente.horarioInicio}-${existente.horarioFim})` : undefined,
            valorNovo: `${turno} (${horarioInicio}-${horarioFim})`,
          },
        ],
        criadoEm: existente?.criadoEm || agora,
        atualizadoEm: agora,
      });
    });
  });

  return { escalas, naoEncontrados, ambiguos, vinculados, funcionariosParaCadastrar };
}
