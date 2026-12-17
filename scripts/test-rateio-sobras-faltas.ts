import assert from 'node:assert/strict';
import { ehTurnoHorista, resumirSobrasFaltasPorColaborador } from '../src/features/sobras-faltas/rateioResumo';
import type { RateioTurno } from '../src/types';

let passou = 0;
const teste = (nome: string, fn: () => void) => { fn(); passou += 1; console.log(`ok - ${nome}`); };

const rateio = (parcial: Partial<RateioTurno>): RateioTurno => ({
  id: 'r', postoId: 'p', data: '2026-12-17', turno: 'Turno 1', tipo: 'FALTA',
  valorTotalDiferenca: 100, totalIntegrantesEscalados: 2, totalIntegrantesPresentes: 2,
  totalIntegrantesAusentes: 0, valorPorIntegrante: 50, integrantes: [], status: 'PENDENTE',
  criadoPor: 'Teste', criadoEm: '', atualizadoEm: '', ...parcial,
});
const integrante = (id: string, nome: string, valorIndividual: number, extra: object = {}) => ({
  funcionarioId: id, funcionarioNome: nome, presente: true, valorIndividual,
  pago: false, formaPagamento: 'PENDENTE' as const, ...extra,
});

teste('reconhece turno horista', () => {
  assert.equal(ehTurnoHorista('Turno Horista'), true);
  assert.equal(ehTurnoHorista('HOR'), true);
  assert.equal(ehTurnoHorista('Turno 1 - Manhã'), false);
});

teste('soma faltas e sobras e calcula a dívida por colaborador', () => {
  const resumo = resumirSobrasFaltasPorColaborador([
    rateio({ id: '1', integrantes: [integrante('a', 'Ana', 50), integrante('b', 'Beto', 50)] }),
    rateio({ id: '2', tipo: 'SOBRA', integrantes: [integrante('a', 'Ana', 20)] }),
    rateio({ id: '3', integrantes: [integrante('a', 'Ana', 30)] }),
  ]);
  assert.equal(resumo[0].funcionarioNome, 'Ana');
  assert.equal(resumo[0].totalFaltas, 80);
  assert.equal(resumo[0].totalSobras, 20);
  assert.equal(resumo[0].divida, 60);
  assert.equal(resumo[0].dividaPendente, 60);
});

teste('horista e ausente ficam fora do resumo', () => {
  const resumo = resumirSobrasFaltasPorColaborador([
    rateio({ turno: 'Turno Horista', integrantes: [integrante('h', 'Horista', 90)] }),
    rateio({ integrantes: [integrante('x', 'Ausente', 40, { presente: false })] }),
  ]);
  assert.equal(resumo.length, 0);
});

teste('dívida pendente desconta o já pago', () => {
  const resumo = resumirSobrasFaltasPorColaborador([
    rateio({ integrantes: [integrante('a', 'Ana', 50, { pago: true, formaPagamento: 'PIX' })] }),
    rateio({ id: '2', integrantes: [integrante('a', 'Ana', 25)] }),
  ]);
  assert.equal(resumo[0].divida, 75);
  assert.equal(resumo[0].dividaPendente, 25);
});

console.log(`\n${passou}/4 testes do rateio passaram`);
