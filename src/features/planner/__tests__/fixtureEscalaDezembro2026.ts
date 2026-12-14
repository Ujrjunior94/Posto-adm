/**
 * Fixture transcrita da foto real enviada pelo Junior (ESCALA DE DEZEMBRO / 2026).
 * Grade transposta: linhas = dias (TER 01 .. QUI 31), colunas = funcionários.
 * Legenda da foto: T1 06-14h • HOR. 09-18h • T2 14-22h • T3 22-06h.
 * FOLGA* = folga compensatória por trabalhar feriado. FÉRIAS: Eloy dias 01-03.
 * "ROBSOM" é a grafia da foto e deve casar com o Robson cadastrado.
 * Uso: somente validação da normalização. Não salvar em cadastro real.
 */
export const FUNCIONARIOS_FOTO_DEZ_2026 = [
  'DEAN',
  'LUCAS',
  'JOÃO',
  'ANTÔNIO',
  'ROBSOM',
  'EDUARDO',
  'ROGÉRIO',
  'ELOY',
] as const;

const F = 'FOLGA';
const FC = 'FOLGA*';
const H = 'HOR.';
const FE = 'FÉRIAS';

// [diaSemana, DEAN, LUCAS, JOÃO, ANTÔNIO, ROBSOM, EDUARDO, ROGÉRIO, ELOY]
export const GRADE_DEZEMBRO_2026: string[][] = [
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
  ['QUI', 'T1', 'T1', F, 'T2', 'T2', H, 'T3', 'T3'],
  ['SEX', F, 'T1', 'T1', F, 'T2', 'T2', 'T3', F],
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
  ['QUA', 'T1', F, 'T1', 'T2', F, 'T2', 'T3', 'T3'],
  ['QUI', 'T1', 'T1', F, 'T2', 'T2', F, 'T3', 'T3'],
];

/** Monta a resposta bruta como o motor de visão deveria devolver para essa foto. */
export function montarRespostaBrutaFotoDezembro2026() {
  const registrosExtraidos: any[] = [];
  GRADE_DEZEMBRO_2026.forEach((linha, idx) => {
    const dia = idx + 1;
    const diaSemana = linha[0];
    FUNCIONARIOS_FOTO_DEZ_2026.forEach((nome, col) => {
      const celula = linha[col + 1];
      registrosExtraidos.push({
        nomeOriginal: nome,
        dia,
        diaSemana,
        data: `2026-12-${String(dia).padStart(2, '0')}`,
        rawShiftText: celula,
        status: celula === FE ? 'FERIAS' : celula.startsWith('FOLGA') ? 'FOLGA' : 'TRABALHO',
        isFolga: celula.startsWith('FOLGA'),
        folgaComAsterisco: celula === FC,
        horarioInicio: null,
        horarioFim: null,
        turma: null,
        ala: null,
        confiancaNome: 0.97,
        confiancaDia: 0.98,
        confiancaHorario: 0.97,
        confiancaGeral: 0.97,
      });
    });
  });
  return {
    document: { month: 12, year: 2026, title: 'ESCALA DE DEZEMBRO / 2026' },
    registrosExtraidos,
  };
}
