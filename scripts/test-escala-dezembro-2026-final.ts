import assert from 'node:assert/strict';
import { Funcionario } from '../src/types';
import {
  GRADE_FINAL_DEZEMBRO_2026,
  montarEscalaDezembro2026Final,
} from '../src/features/planner/escalaDezembro2026Final';

const nomes = [
  'Dean Silva',
  'Lucas Souza',
  'João Santos',
  'Antônio Pereira',
  'Robson Almeida',
  'Eduardo Costa',
  'Rogério Lima',
  'Eloy Martins',
];

const funcionarios: Funcionario[] = nomes.map((nome, i) => ({
  id: `func-${i + 1}`,
  postoId: 'posto-1',
  nome,
  cpf: '—',
  matricula: `MAT-${i + 1}`,
  telefone: '—',
  cargo: 'Frentista',
  funcao: 'Frentista',
  setor: 'Pista',
  status: 'ATIVO',
  dataAdmissao: '2026-01-01',
  turnoPreferencial: 'Turno 1 - Manhã (06h - 15h24)',
  criadoEm: '2026-01-01T00:00:00.000Z',
  atualizadoEm: '2026-01-01T00:00:00.000Z',
}));

const resultado = montarEscalaDezembro2026Final({
  postoId: 'posto-1',
  funcionarios,
  agora: '2026-12-16T14:00:00.000Z',
  usuarioNome: 'Teste',
});

assert.equal(GRADE_FINAL_DEZEMBRO_2026.length, 31);
assert.ok(GRADE_FINAL_DEZEMBRO_2026.every((linha) => linha.length === 9));
assert.deepEqual(resultado.naoEncontrados, []);
assert.deepEqual(resultado.ambiguos, []);
assert.equal(resultado.escalas.length, 248, '31 dias x 8 funcionários');
assert.equal(new Set(resultado.escalas.map((e) => e.id)).size, 248, 'IDs únicos');
assert.equal(
  new Set(resultado.escalas.map((e) => `${e.funcionarioId}_${e.data}`)).size,
  248,
  'uma célula por funcionário/dia'
);

const celula = (nome: string, dia: number) => {
  const data = `2026-12-${String(dia).padStart(2, '0')}`;
  const encontrada = resultado.escalas.find(
    (e) => e.funcionarioNome?.startsWith(nome) && e.data === data
  );
  assert.ok(encontrada, `${nome} dia ${dia}`);
  return encontrada;
};

// Horários antigos até 15/12 e novos a partir de 16/12.
assert.deepEqual(
  [celula('Dean', 15).horarioInicio, celula('Dean', 15).horarioFim],
  ['06:00', '14:00']
);
assert.deepEqual(
  [celula('Dean', 16).horarioInicio, celula('Dean', 16).horarioFim],
  ['06:00', '15:24']
);
assert.deepEqual(
  [celula('Antônio', 15).horarioInicio, celula('Antônio', 15).horarioFim],
  ['14:00', '22:00']
);
assert.deepEqual(
  [celula('Antônio', 16).horarioInicio, celula('Antônio', 16).horarioFim],
  ['13:00', '22:24']
);
assert.deepEqual(
  [celula('Rogério', 15).horarioInicio, celula('Rogério', 15).horarioFim],
  ['22:00', '06:00']
);
assert.deepEqual(
  [celula('Eloy', 16).horarioInicio, celula('Eloy', 16).horarioFim],
  ['22:00', '07:24']
);
assert.deepEqual(
  [celula('João', 13).horarioInicio, celula('João', 13).horarioFim],
  ['09:00', '18:00'],
  'horista antigo'
);
assert.deepEqual(
  [celula('João', 20).horarioInicio, celula('João', 20).horarioFim],
  ['09:00', '18:24'],
  'horista novo'
);

// Ajustes aprovados em 15/12/2026.
assert.equal(celula('Eduardo', 17).codigoOriginal, 'T2');
assert.equal(celula('Robson', 18).codigoOriginal, 'FOLGA');
assert.equal(celula('Antônio', 18).codigoOriginal, 'T2');
assert.equal(celula('João', 30).codigoOriginal, 'FOLGA');
assert.equal(celula('Robson', 30).codigoOriginal, 'T1');
assert.equal(celula('Eduardo', 31).codigoOriginal, 'T3');
assert.equal(celula('Rogério', 31).codigoOriginal, 'FOLGA');

// Códigos especiais.
assert.equal(resultado.escalas.filter((e) => e.status === 'FOLGA_COMPENSATORIA').length, 7);
assert.ok(
  resultado.escalas
    .filter((e) => e.status === 'FOLGA_COMPENSATORIA')
    .every((e) => e.codigoOriginal === 'FOLGA*' && e.turno === 'Folga compensatória')
);
assert.deepEqual(
  resultado.escalas.filter((e) => e.status === 'FERIAS').map((e) => e.data),
  ['2026-12-01', '2026-12-02', '2026-12-03']
);
assert.ok(resultado.escalas.filter((e) => e.status === 'FERIAS').every((e) => e.funcionarioNome?.startsWith('Eloy')));

// Quem falta é cadastrado junto, sem duplicar quem já existe.
assert.deepEqual(resultado.funcionariosParaCadastrar, []);
const semEloy = montarEscalaDezembro2026Final({
  postoId: 'posto-1',
  funcionarios: funcionarios.filter((f) => !f.nome.startsWith('Eloy')),
  agora: '2026-12-16T14:00:00.000Z',
});
assert.deepEqual(semEloy.naoEncontrados, ['Eloy']);
assert.equal(semEloy.escalas.length, 248);
assert.equal(semEloy.funcionariosParaCadastrar.length, 1);
assert.equal(semEloy.funcionariosParaCadastrar[0].nome, 'Eloy');
assert.equal(semEloy.funcionariosParaCadastrar[0].id, 'func-escala-dez2026-eloy');
assert.equal(semEloy.funcionariosParaCadastrar[0].cargo, 'Frentista');
assert.equal(semEloy.funcionariosParaCadastrar[0].status, 'ATIVO');
assert.ok(
  semEloy.escalas
    .filter((e) => e.funcionarioNome === 'Eloy')
    .every((e) => e.funcionarioId === 'func-escala-dez2026-eloy')
);

const semNinguem = montarEscalaDezembro2026Final({
  postoId: 'posto-1',
  funcionarios: [],
  agora: '2026-12-16T14:00:00.000Z',
});
assert.equal(semNinguem.funcionariosParaCadastrar.length, 8);
assert.equal(semNinguem.escalas.length, 248);

const ambiguo = montarEscalaDezembro2026Final({
  postoId: 'posto-1',
  funcionarios: [...funcionarios, { ...funcionarios[0], id: 'func-extra', nome: 'Dean Outro' }],
});
assert.deepEqual(ambiguo.ambiguos, ['Dean']);
assert.equal(ambiguo.escalas.length, 0);

// Reaproveita o ID existente do mesmo funcionário/dia ao substituir.
const comExistente = montarEscalaDezembro2026Final({
  postoId: 'posto-1',
  funcionarios,
  escalasExistentes: [
    {
      ...resultado.escalas[0],
      id: 'id-antigo-dean-01',
      criadoEm: '2026-11-01T00:00:00.000Z',
    },
  ],
});
assert.equal(comExistente.escalas[0].id, 'id-antigo-dean-01');
assert.equal(comExistente.escalas[0].criadoEm, '2026-11-01T00:00:00.000Z');

console.log('Escala final dezembro/2026: 248 células, horários e ajustes conferidos.');
