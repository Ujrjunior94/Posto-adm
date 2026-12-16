import {
  HORISTA_HORARIO_FIM,
  HORISTA_HORARIO_INICIO,
  TURNOS_OFICIAIS_POSTO,
  isHorarioHoristaLegado,
  isHorarioHoristaReconhecido,
  type Funcionario,
} from '../src/types';
import { gerarEscala5x2 } from '../src/features/planner/geradorEscalaPosto';
import {
  normalizarSiglaTurno,
  obterHorariosPadraoTurno,
} from '../src/features/planner/detectorConflitosEscala';
import { classificarTurnoEHorario } from '../src/services/geminiOcrService';
import { normalizarTipoTurno } from '../src/utils/fechamentoBicos';

let passed = 0;
let failed = 0;
function assert(name: string, cond: boolean, info = '') {
  if (cond) {
    passed++;
    console.log(`[PASSOU] ${name}`);
  } else {
    failed++;
    console.log(`[FALHOU] ${name}${info ? ` -> ${info}` : ''}`);
  }
}

const func = (turnoPreferencial: string): Funcionario =>
  ({
    id: 'f1',
    postoId: 'posto-matriz-01',
    nome: 'Teste',
    cpf: '',
    matricula: '',
    telefone: '',
    cargo: 'Frentista',
    funcao: 'Frentista',
    status: 'ATIVO',
    dataAdmissao: '2026-01-01',
    turnoPreferencial,
    criadoEm: '',
    atualizadoEm: '',
  }) as Funcionario;

// Constante oficial e tipos
assert('Constante horista é 09:00-18:24', HORISTA_HORARIO_INICIO === '09:00' && HORISTA_HORARIO_FIM === '18:24');
const horOficial = TURNOS_OFICIAIS_POSTO.find((t) => t.sigla === 'HOR');
assert(
  'Turno oficial HOR é 09:00-18:24',
  horOficial?.inicio === '09:00' && horOficial?.fim === '18:24' && horOficial.nome.includes('09h'),
  JSON.stringify(horOficial)
);
assert('Legado 08:00-14:00 reconhecido', isHorarioHoristaLegado('08:00', '14:00') && isHorarioHoristaReconhecido('08:00', '14:00'));
assert('Atual 09:00-18:24 reconhecido', isHorarioHoristaReconhecido('09:00', '18:24'));
assert('Anterior 09:00-18:00 reconhecido', isHorarioHoristaReconhecido('09:00', '18:00'));
assert('ADM 08:00-17:00 não é horista', !isHorarioHoristaReconhecido('08:00', '17:00'));

// Gerador 5x2
const genHor = gerarEscala5x2({ anoMes: '2026-12', funcionarios: [func('Turno Horista')] });
const trabalhoHor = genHor.escalas.filter((e) => e.status === 'TRABALHO');
assert(
  'Gerador 5x2: preferência horista gera 09:00-18:24',
  trabalhoHor.length > 0 && trabalhoHor.every((e) => e.horarioInicio === '09:00' && e.horarioFim === '18:24' && e.turno.includes('09h')),
  JSON.stringify(trabalhoHor[0])
);
const genLegado = gerarEscala5x2({
  anoMes: '2026-12',
  funcionarios: [func('Turno Horista (08h - 14h)')],
  horarioPadrao: '08:00-14:00',
});
const trabalhoLegado = genLegado.escalas.filter((e) => e.status === 'TRABALHO');
assert(
  'Gerador 5x2: preferência/padrão legado 08-14h gera 09:00-18:24',
  trabalhoLegado.length > 0 && trabalhoLegado.every((e) => e.horarioInicio === '09:00' && e.horarioFim === '18:24'),
  JSON.stringify(trabalhoLegado[0])
);
const genPadrao = gerarEscala5x2({
  anoMes: '2026-12',
  funcionarios: [func('')],
  horarioPadrao: '09:00-18:00',
});
assert(
  'Gerador 5x2: padrão legado 09:00-18:00 converte para 09:00-18:24',
  genPadrao.escalas.filter((e) => e.status === 'TRABALHO').every((e) => e.horarioInicio === '09:00' && e.horarioFim === '18:24')
);

// Detector de conflitos/descanso
assert('Detector: sigla HOR por horário atual', normalizarSiglaTurno('', '09:00', '18:24') === 'HOR');
assert('Detector: sigla HOR por horário legado', normalizarSiglaTurno('', '08:00', '14:00') === 'HOR');
assert('Detector: sigla HOR por texto legado', normalizarSiglaTurno('Turno Horista (08h - 14h)') === 'HOR');
assert(
  'Detector: padrão HOR sem horário é 09:00-18:24',
  JSON.stringify(obterHorariosPadraoTurno('HOR')) === JSON.stringify({ inicio: '09:00', fim: '18:24' })
);
assert(
  'Detector: registro legado mantém horário salvo p/ descanso',
  JSON.stringify(obterHorariosPadraoTurno('HOR', '08:00', '14:00')) ===
    JSON.stringify({ inicio: '08:00', fim: '14:00' })
);

// Classificação OCR/IA
const ocrSemHorario = classificarTurnoEHorario('HOR', 'HOR', 'TRABALHO', '', '');
assert(
  'OCR: HOR sem horário vira 09:00-18:24',
  ocrSemHorario.sigla === 'HOR' && ocrSemHorario.horarioInicio === '09:00' && ocrSemHorario.horarioFim === '18:24',
  JSON.stringify(ocrSemHorario)
);
const ocrAtual = classificarTurnoEHorario('', '', 'TRABALHO', '09:00', '18:00');
assert('OCR: anterior 09:00-18:00 classifica HOR', ocrAtual.sigla === 'HOR', JSON.stringify(ocrAtual));
const ocrLegado = classificarTurnoEHorario('', '', 'TRABALHO', '08:00', '14:00');
assert(
  'OCR: legado 08:00-14:00 classifica HOR e preserva horário',
  ocrLegado.sigla === 'HOR' && ocrLegado.horarioInicio === '08:00' && ocrLegado.horarioFim === '14:00',
  JSON.stringify(ocrLegado)
);

// Sequência de fechamento
assert('Fechamento: horista atual na sequência', normalizarTipoTurno('Turno Horista (09h - 18h24)') === 'HORISTA');
assert('Fechamento: horista anterior na sequência', normalizarTipoTurno('Turno Horista (09h - 18h)') === 'HORISTA');
assert('Fechamento: horista legado na sequência', normalizarTipoTurno('Turno Horista (08h - 14h)') === 'HORISTA');

console.log(`\nResumo: ${passed} passou(aram), ${failed} falhou(aram)`);
if (failed > 0) process.exit(1);
