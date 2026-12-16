import {
  HORISTA_HORARIO_FIM,
  T1_HORARIO_FIM,
  T1_HORARIO_INICIO,
  T2_HORARIO_FIM,
  T2_HORARIO_INICIO,
  T3_HORARIO_FIM,
  T3_HORARIO_INICIO,
  TURNOS_OFICIAIS_POSTO,
  isHorarioT1Reconhecido,
  isHorarioT2Reconhecido,
  isHorarioT3Reconhecido,
  type Escala,
  type Funcionario,
} from '../src/types';
import { gerarEscala5x2 } from '../src/features/planner/geradorEscalaPosto';
import {
  REGRAS_PADRAO_ESCALA,
  analisarConflitosEscala,
  normalizarSiglaTurno,
  obterHorariosPadraoTurno,
} from '../src/features/planner/detectorConflitosEscala';
import { resolveShift } from '../src/features/planner/importadorEscalaImagemService';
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
    postoId: 'posto-teste',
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

// Constantes oficiais 5x2 42h (8h24 trabalhadas + 1h descanso = 9h24 no posto)
assert('T1 oficial 06:00-15:24', T1_HORARIO_INICIO === '06:00' && T1_HORARIO_FIM === '15:24');
assert('T2 oficial 13:00-22:24', T2_HORARIO_INICIO === '13:00' && T2_HORARIO_FIM === '22:24');
assert('T3 oficial 22:00-07:24', T3_HORARIO_INICIO === '22:00' && T3_HORARIO_FIM === '07:24');
assert('HOR oficial fim 18:24', HORISTA_HORARIO_FIM === '18:24');
const oficiais = Object.fromEntries(TURNOS_OFICIAIS_POSTO.map((t) => [t.sigla, t]));
assert(
  'TURNOS_OFICIAIS_POSTO com T1/T2/T3/HOR novos',
  oficiais.T1?.fim === '15:24' &&
    oficiais.T2?.inicio === '13:00' &&
    oficiais.T2?.fim === '22:24' &&
    oficiais.T3?.inicio === '22:00' &&
    oficiais.T3?.fim === '07:24' &&
    oficiais.HOR?.fim === '18:24',
  JSON.stringify(TURNOS_OFICIAIS_POSTO.map((t) => [t.sigla, t.inicio, t.fim]))
);
assert('Legado T1 06-14 reconhecido', isHorarioT1Reconhecido('06:00', '14:00'));
assert('Legado T2 14-22 reconhecido', isHorarioT2Reconhecido('14:00', '22:00'));
assert('Legado T3 22-06 reconhecido', isHorarioT3Reconhecido('22:00', '06:00'));

// Gerador 5x2
const genT1 = gerarEscala5x2({ anoMes: '2027-01', funcionarios: [func('Turno 1 - Manhã (06h - 14h)')] });
assert(
  'Gerador: preferência T1 legada gera 06:00-15:24',
  genT1.escalas
    .filter((e) => e.status === 'TRABALHO')
    .every((e) => e.horarioInicio === '06:00' && e.horarioFim === '15:24' && e.turno.includes('15h24')),
  JSON.stringify(genT1.escalas.find((e) => e.status === 'TRABALHO'))
);
const genT2 = gerarEscala5x2({
  anoMes: '2027-01',
  funcionarios: [func('')],
  horarioPadrao: '14:00-22:00',
});
assert(
  'Gerador: padrão legado 14:00-22:00 converte para 13:00-22:24',
  genT2.escalas
    .filter((e) => e.status === 'TRABALHO')
    .every((e) => e.horarioInicio === '13:00' && e.horarioFim === '22:24'),
  JSON.stringify(genT2.escalas.find((e) => e.status === 'TRABALHO'))
);

// Detector: padrões, siglas e regras
assert('Detector: padrão T1', JSON.stringify(obterHorariosPadraoTurno('T1')) === JSON.stringify({ inicio: '06:00', fim: '15:24' }));
assert('Detector: padrão T2', JSON.stringify(obterHorariosPadraoTurno('T2')) === JSON.stringify({ inicio: '13:00', fim: '22:24' }));
assert('Detector: padrão T3', JSON.stringify(obterHorariosPadraoTurno('T3')) === JSON.stringify({ inicio: '22:00', fim: '07:24' }));
assert('Detector: registro legado mantém horário salvo', JSON.stringify(obterHorariosPadraoTurno('T2', '14:00', '22:00')) === JSON.stringify({ inicio: '14:00', fim: '22:00' }));
assert('Detector: sigla T2 pelo rótulo novo (13h-22h24)', normalizarSiglaTurno('Turno 2 - Tarde (13h - 22h24)') === 'T2');
assert('Detector: sigla T2 pelo rótulo legado', normalizarSiglaTurno('Turno 2 - Tarde (14h - 22h)') === 'T2');
assert('Detector: máximo padrão é 5 dias seguidos (5x2)', REGRAS_PADRAO_ESCALA.maximoDiasConsecutivos === 5);
assert('Detector: descanso mínimo padrão 11h', REGRAS_PADRAO_ESCALA.horasMinimasInterjornada === 11);

const escala = (data: string, turno: string, ini: string, fim: string): Escala =>
  ({
    id: `f1_${data}`,
    postoId: 'posto-teste',
    funcionarioId: 'f1',
    funcionarioNome: 'Teste',
    data,
    turno,
    horarioInicio: ini,
    horarioFim: fim,
    status: 'TRABALHO',
    criadoEm: '',
    atualizadoEm: '',
  }) as Escala;

// Caso real: T2 dia 16 (sai 22:24) -> HOR dia 17 (entra 09:00) = 10h36 < 11h
const audDescanso = analisarConflitosEscala({
  funcionarios: [func('')],
  anoMes: '2026-12',
  escalas: [
    escala('2026-12-16', 'Turno 2 - Tarde (13h - 22h24)', '13:00', '22:24'),
    escala('2026-12-17', 'Turno Horista', '09:00', '18:24'),
  ],
  config: { alertarTurnoDescoberto: false, validarCoberturaPorAlaHoraAHora: false },
});
assert(
  'Detector: T2 22:24 -> HOR 09:00 alerta descanso < 11h',
  audDescanso.conflitos.some((c) => c.tipo === 'INTERJORNADA_INSUFICIENTE'),
  JSON.stringify(audDescanso.conflitos.map((c) => c.tipo))
);
// Ajuste aprovado: Eduardo T2 dia 17 (entra 13:00) = 14h36, sem alerta
const audOk = analisarConflitosEscala({
  funcionarios: [func('')],
  anoMes: '2026-12',
  escalas: [
    escala('2026-12-16', 'Turno 2 - Tarde (13h - 22h24)', '13:00', '22:24'),
    escala('2026-12-17', 'Turno 2 - Tarde (13h - 22h24)', '13:00', '22:24'),
  ],
  config: { alertarTurnoDescoberto: false, validarCoberturaPorAlaHoraAHora: false },
});
assert(
  'Detector: T2 -> T2 sem alerta de descanso',
  !audOk.conflitos.some((c) => c.tipo === 'INTERJORNADA_INSUFICIENTE'),
  JSON.stringify(audOk.conflitos.map((c) => c.tipo))
);
// 6 dias seguidos alerta; 5 não
const seisDias = [16, 17, 18, 19, 20, 21].map((d) =>
  escala(`2026-12-${d}`, 'Turno 1 - Manhã (06h - 15h24)', '06:00', '15:24')
);
const aud6 = analisarConflitosEscala({
  funcionarios: [func('')],
  anoMes: '2026-12',
  escalas: seisDias,
  config: { alertarTurnoDescoberto: false, validarCoberturaPorAlaHoraAHora: false },
});
assert(
  'Detector: 6 dias seguidos gera alerta 5x2',
  aud6.conflitos.some((c) => c.tipo === 'DIAS_CONSECUTIVOS_SEM_DESCANSO'),
  JSON.stringify(aud6.conflitos.map((c) => c.tipo))
);
const aud5 = analisarConflitosEscala({
  funcionarios: [func('')],
  anoMes: '2026-12',
  escalas: seisDias.slice(0, 5),
  config: { alertarTurnoDescoberto: false, validarCoberturaPorAlaHoraAHora: false },
});
assert(
  'Detector: 5 dias seguidos sem alerta',
  !aud5.conflitos.some((c) => c.tipo === 'DIAS_CONSECUTIVOS_SEM_DESCANSO')
);

// Importação por foto: sigla e legenda nova/antiga
const impT1 = resolveShift('T1');
assert('Importação: T1 vira 06:00-15:24', impT1.horarioInicio === '06:00' && impT1.horarioFim === '15:24', JSON.stringify(impT1));
const impT2Legado = resolveShift('14-22');
assert('Importação: legenda antiga 14-22 reconhecida como T2 atual', impT2Legado.shiftSigla === 'T2' && impT2Legado.horarioInicio === '13:00' && impT2Legado.horarioFim === '22:24', JSON.stringify(impT2Legado));
const impT3 = resolveShift('22-07');
assert('Importação: 22-07 reconhecido como T3 22:00-07:24', impT3.shiftSigla === 'T3' && impT3.horarioFim === '07:24', JSON.stringify(impT3));
const impHor = resolveShift('HOR.');
assert('Importação: HOR. vira 09:00-18:24', impHor.horarioInicio === '09:00' && impHor.horarioFim === '18:24', JSON.stringify(impHor));

// OCR/IA: sem horário usa oficial novo; explícito legado preservado
const ocrT2 = classificarTurnoEHorario('T2', 'T2', 'TRABALHO', '', '');
assert('OCR: T2 sem horário vira 13:00-22:24', ocrT2.horarioInicio === '13:00' && ocrT2.horarioFim === '22:24', JSON.stringify(ocrT2));
const ocrT3Legado = classificarTurnoEHorario('', '', 'TRABALHO', '22:00', '06:00');
assert('OCR: T3 legado 22:00-06:00 reconhecido e preservado', ocrT3Legado.sigla === 'T3' && ocrT3Legado.horarioFim === '06:00', JSON.stringify(ocrT3Legado));
const ocrT1Novo = classificarTurnoEHorario('', '', 'TRABALHO', '06:00', '15:24');
assert('OCR: 06:00-15:24 classifica T1', ocrT1Novo.sigla === 'T1', JSON.stringify(ocrT1Novo));

// Sequência de fechamento com sobreposição (T2 entra 13h, T1 sai 15h24): ordem T1 -> T2 -> T3 mantida
assert('Fechamento: T1 novo', normalizarTipoTurno('Turno 1 - Manhã (06h - 15h24)') === 'T1');
assert('Fechamento: T1 legado', normalizarTipoTurno('Turno 1 - Manhã (06h - 14h)') === 'T1');
assert('Fechamento: T2 novo', normalizarTipoTurno('Turno 2 - Tarde (13h - 22h24)') === 'T2');
assert('Fechamento: T2 legado', normalizarTipoTurno('Turno 2 - Tarde (14h - 22h)') === 'T2');
assert('Fechamento: T3 parte 2 nova', normalizarTipoTurno('Turno 3 - Parte 2 (00h - 07h24)') === 'T3_P2');
assert('Fechamento: T3 parte 2 legada', normalizarTipoTurno('Turno 3 - Parte 2 (00h - 06h)') === 'T3_P2');
assert('Fechamento: T3 noite nova', normalizarTipoTurno('Turno 3 - Noite (22h - 07h24)') === 'T3_NOITE');

console.log(`\nResumo: ${passed} passou(aram), ${failed} falhou(aram)`);
if (failed > 0) process.exit(1);
