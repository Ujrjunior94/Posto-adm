import assert from 'node:assert/strict';
import {
  BalancoMensal,
  FechamentoCaixa,
  LMCRegistro,
  Tanque,
} from '../src/types';
import {
  calcularDiaBalanco,
  calcularPeriodoBalanco,
  dataNoPeriodo,
  montarPeriodosBalanco,
  normalizarCombustivelBalanco,
  somarEstoqueTanques,
  validarBalancoMensal,
} from '../src/features/balanco-mensal/balancoMensalCalculos';

let total = 0;
let aprovados = 0;

function runTest(nome: string, fn: () => void) {
  total += 1;
  try {
    fn();
    aprovados += 1;
    console.log(`✅ [APROVADO] ${nome}`);
  } catch (err) {
    console.error(`❌ [FALHA] ${nome}:`, err);
  }
}

function balanco(
  id: string,
  data: string,
  estoques: Record<string, number>
): BalancoMensal {
  return {
    id,
    postoId: 'posto-matriz-01',
    data,
    estoques: Object.entries(estoques).map(([produto, litros]) => ({
      produto,
      litros,
    })),
    responsavelNome: 'Junior',
    criadoEm: `${data}T12:00:00Z`,
    atualizadoEm: `${data}T12:00:00Z`,
  };
}

function lmc(
  id: string,
  data: string,
  produto: string,
  entradas: number
): LMCRegistro {
  return {
    id,
    postoId: 'posto-matriz-01',
    data,
    produto,
    estoqueAbertura: 0,
    entradas,
    vendas: 0,
    afericoes: 0,
    estoqueEscritural: 0,
    estoqueFisico: 0,
    variacaoLitros: 0,
    variacaoPercentual: 0,
    toleranciaANPMaxLitros: 0,
    statusANP: 'CONFORME',
    fechado: true,
    criadoEm: `${data}T12:00:00Z`,
    atualizadoEm: `${data}T12:00:00Z`,
  };
}

function fechamento(
  id: string,
  data: string,
  itens: { produto: string; litrosVendidos: number }[]
): FechamentoCaixa {
  return {
    id,
    postoId: 'posto-matriz-01',
    data,
    turno: 'Turno 1 - Manhã (06h - 15h24)',
    caixaId: 'CX-01',
    funcionarioId: 'f1',
    totalInformado: 0,
    totalConferido: 0,
    diferenca: 0,
    tipoDiferenca: 'SEM_DIFERENCA',
    encerrantesBicos: itens.map((item, indice) => ({
      bicoId: `b-${indice + 1}`,
      numeroBico: indice + 1,
      bomba: 'Bomba 01',
      produto: item.produto,
      lado: 'A' as const,
      encerranteInicial: 0,
      encerranteFinal: item.litrosVendidos,
      // Aferição já descontada dos litrosVendidos: não pode subtrair de novo.
      afericaoLitros: 20,
      litrosVendidos: item.litrosVendidos,
      precoLitro: 5,
      valorTotal: item.litrosVendidos * 5,
    })),
    conferidoPor: 'Junior',
    status: 'CONFERIDO',
    criadoEm: `${data}T15:30:00Z`,
    atualizadoEm: `${data}T15:30:00Z`,
  };
}

const estoquesBase = {
  'Gasolina Comum': 10000,
  'Gasolina Aditivada': 5000,
  Etanol: 4000,
  'Diesel S10': 8000,
  'Diesel S500': 6000,
};

runTest('Normalização: Etanol Hidratado vira Etanol; diesel aditivado não vira gasolina', () => {
  assert.equal(normalizarCombustivelBalanco('Etanol Hidratado'), 'Etanol');
  assert.equal(normalizarCombustivelBalanco('Etanol Hidratado Comum'), 'Etanol');
  assert.equal(normalizarCombustivelBalanco('Gasolina Aditivada'), 'Gasolina Aditivada');
  assert.equal(normalizarCombustivelBalanco('Óleo Diesel S10 Aditivado'), 'Diesel S10');
  assert.equal(normalizarCombustivelBalanco('Diesel S-500'), 'Diesel S500');
  assert.equal(normalizarCombustivelBalanco('GNV'), 'GNV');
});

runTest('Regra do intervalo: depois do balanço inicial, até o final inclusive', () => {
  assert.equal(dataNoPeriodo('2026-11-16', '2026-11-16', '2026-12-16'), false);
  assert.equal(dataNoPeriodo('2026-11-17', '2026-11-16', '2026-12-16'), true);
  assert.equal(dataNoPeriodo('2026-12-16', '2026-11-16', '2026-12-16'), true);
  assert.equal(dataNoPeriodo('2026-12-17', '2026-11-16', '2026-12-16'), false);
});

runTest('Períodos: ordena por data, fecha no próximo balanço e abre o último até hoje', () => {
  const periodos = montarPeriodosBalanco(
    [
      balanco('b2', '2026-12-16', estoquesBase),
      balanco('b1', '2026-11-16', estoquesBase),
    ],
    '2026-12-17'
  );
  assert.equal(periodos.length, 2);
  assert.equal(periodos[0].inicio, '2026-11-16');
  assert.equal(periodos[0].fim, '2026-12-16');
  assert.equal(periodos[0].fechado, true);
  assert.equal(periodos[1].inicio, '2026-12-16');
  assert.equal(periodos[1].fim, '2026-12-17');
  assert.equal(periodos[1].fechado, false);
  assert.equal(periodos[1].balancoFinal, null);
});

runTest('Período fechado: compras do LMC, vendas dos fechamentos, sobra e falta', () => {
  const inicial = balanco('b1', '2026-11-16', estoquesBase);
  const final = balanco('b2', '2026-12-16', {
    'Gasolina Comum': 7300, // esperado 7200 -> sobra de 100
    'Gasolina Aditivada': 4900, // esperado 5000 -> falta de 100
    Etanol: 3900,
    'Diesel S10': 7900,
    'Diesel S500': 5900,
  });
  const [periodo] = montarPeriodosBalanco([inicial, final], '2026-12-17');

  const registrosLMC = [
    lmc('l-fora-antes', '2026-11-16', 'Gasolina Comum', 99999), // dia do balanço: fora
    lmc('l-gc', '2026-11-20', 'Gasolina Comum', 5000),
    lmc('l-etanol', '2026-12-01', 'Etanol Hidratado', 2000),
    lmc('l-fora-depois', '2026-12-17', 'Gasolina Comum', 88888), // depois do fim: fora
  ];
  const fechamentos = [
    fechamento('f-fora', '2026-11-16', [{ produto: 'Gasolina Comum', litrosVendidos: 7777 }]),
    fechamento('f1', '2026-11-20', [
      { produto: 'Gasolina Comum', litrosVendidos: 4000 },
      { produto: 'Etanol Hidratado', litrosVendidos: 1200 },
    ]),
    fechamento('f2', '2026-12-16', [
      { produto: 'Gasolina Comum', litrosVendidos: 3800 },
      { produto: 'Etanol', litrosVendidos: 900 },
    ]),
  ];

  const resultado = calcularPeriodoBalanco(periodo, registrosLMC, fechamentos);
  const gc = resultado.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc.estoqueInicial, 10000);
  assert.equal(gc.compras, 5000);
  assert.equal(gc.vendas, 7800);
  assert.equal(gc.estoqueEsperado, 7200);
  assert.equal(gc.estoqueAtual, 7300);
  assert.equal(gc.diferenca, 100);
  assert.equal(gc.situacao, 'SOBRA');
  assert.equal(gc.percentualSobreVendas, 1.28);

  // Etanol Hidratado (LMC e bico) soma junto com Etanol.
  const etanol = resultado.linhas.find((l) => l.produto === 'Etanol')!;
  assert.equal(etanol.compras, 2000);
  assert.equal(etanol.vendas, 2100);
  assert.equal(etanol.estoqueEsperado, 3900);
  assert.equal(etanol.diferenca, 0);
  assert.equal(etanol.situacao, 'SEM_DIFERENCA');

  const ga = resultado.linhas.find((l) => l.produto === 'Gasolina Aditivada')!;
  assert.equal(ga.diferenca, -100);
  assert.equal(ga.situacao, 'FALTA');
  assert.equal(ga.percentualSobreVendas, null); // sem vendas no período

  // Total: inicial 33000, compras 7000, vendas 9900, esperado 30100,
  // atual 29900, diferença -200.
  assert.equal(resultado.total.estoqueInicial, 33000);
  assert.equal(resultado.total.compras, 7000);
  assert.equal(resultado.total.vendas, 9900);
  assert.equal(resultado.total.estoqueEsperado, 30100);
  assert.equal(resultado.total.estoqueAtual, 29900);
  assert.equal(resultado.total.diferenca, -200);
  assert.equal(resultado.total.situacao, 'FALTA');
});

runTest('Período em aberto: estoque atual informado; em branco = sem medição', () => {
  const inicial = balanco('b1', '2026-12-16', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-17');
  const resultado = calcularPeriodoBalanco(
    periodo,
    [],
    [fechamento('f1', '2026-12-17', [{ produto: 'Diesel S10', litrosVendidos: 500 }])],
    {
      estoquesAtuaisInformados: {
        'Diesel S10': 7400, // esperado 7500 -> falta de 100
        'Gasolina Comum': null,
      },
    }
  );
  const s10 = resultado.linhas.find((l) => l.produto === 'Diesel S10')!;
  assert.equal(s10.estoqueEsperado, 7500);
  assert.equal(s10.diferenca, -100);
  assert.equal(s10.percentualSobreVendas, -20);

  const gc = resultado.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc.estoqueAtual, null);
  assert.equal(gc.diferenca, null);
  assert.equal(gc.situacao, 'SEM_MEDICAO');

  // Total sem todas as medições não inventa diferença.
  assert.equal(resultado.total.estoqueAtual, null);
  assert.equal(resultado.total.diferenca, null);
  assert.equal(resultado.total.vendas, 500);
});

runTest('Estoque dos tanques: soma por combustível, sem nível = sem medição, inativo fora', () => {
  const tanque = (parcial: Partial<Tanque>): Tanque => ({
    id: 'tq',
    postoId: 'posto-matriz-01',
    codigo: 'TQ-01',
    produto: 'Gasolina Comum',
    capacidadeNominal: 15000,
    capacidadeOperacional: 14250,
    unidade: 'Litros',
    formato: 'CILINDRICO_HORIZONTAL',
    ativo: true,
    tabelaRegua: [],
    criadoEm: '2026-12-01T00:00:00Z',
    atualizadoEm: '2026-12-01T00:00:00Z',
    ...parcial,
  });
  const resultado = somarEstoqueTanques([
    tanque({ id: 't1', codigo: 'TQ-01', produto: 'Gasolina Comum', nivelAtualLitros: 6000 }),
    tanque({ id: 't2', codigo: 'TQ-02', produto: 'Gasolina Comum', nivelAtualLitros: 4000 }),
    tanque({ id: 't3', codigo: 'TQ-03', produto: 'Etanol Hidratado', nivelAtualLitros: 3000 }),
    tanque({ id: 't4', codigo: 'TQ-04', produto: 'Diesel S10' }), // sem nível
    tanque({ id: 't5', codigo: 'TQ-05', produto: 'Diesel S500', nivelAtualLitros: 9999, ativo: false }),
    tanque({ id: 't6', codigo: 'TQ-06', produto: 'GNV', nivelAtualLitros: 100 }),
  ]);
  assert.equal(resultado.porProduto['Gasolina Comum'], 10000);
  assert.equal(resultado.porProduto['Etanol'], 3000);
  assert.equal(resultado.porProduto['Diesel S10'], null);
  assert.equal(resultado.porProduto['Diesel S500'], null); // só tanque inativo
  assert.deepEqual(resultado.tanquesSemNivel, ['TQ-04 (Diesel S10)']);
  assert.deepEqual(resultado.produtosForaCanonicos, ['GNV']);
});

runTest('Avisos: dias sem LMC, fechamento sem encerrantes e combustível fora do padrão', () => {
  const inicial = balanco('b1', '2026-12-14', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-17');
  const semEncerrantes = fechamento('f-sem', '2026-12-16', []);
  const resultado = calcularPeriodoBalanco(
    periodo,
    [
      lmc('l1', '2026-12-15', 'Gasolina Comum', 1000),
      lmc('l-gnv', '2026-12-15', 'GNV', 500),
    ],
    [semEncerrantes]
  );
  assert.deepEqual(resultado.diasSemLMC, ['2026-12-16', '2026-12-17']);
  assert.equal(resultado.fechamentosSemEncerrantes, 1);
  assert.ok(resultado.avisos.some((a) => a.includes('sem lançamento no LMC')));
  assert.ok(resultado.avisos.some((a) => a.includes('sem encerrantes')));
  assert.ok(resultado.avisos.some((a) => a.includes('GNV')));
  // GNV não entra nas compras dos 5 combustíveis.
  assert.equal(resultado.total.compras, 1000);
});

runTest('Relatório do dia: movimento do dia e acumulado até o dia', () => {
  const inicial = balanco('b1', '2026-11-16', estoquesBase);
  const final = balanco('b2', '2026-12-16', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial, final], '2026-12-17');
  const registrosLMC = [
    lmc('l1', '2026-11-20', 'Gasolina Comum', 5000),
    lmc('l2', '2026-12-10', 'Gasolina Comum', 3000),
    lmc('l3', '2026-12-16', 'Gasolina Comum', 2000), // depois do dia do relatório
  ];
  const fechamentos = [
    fechamento('f1', '2026-11-20', [{ produto: 'Gasolina Comum', litrosVendidos: 1000 }]),
    fechamento('f2', '2026-12-10', [{ produto: 'Gasolina Comum', litrosVendidos: 1500 }]),
  ];

  const dia = calcularDiaBalanco(periodo, '2026-12-10', registrosLMC, fechamentos);
  const gc = dia.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc.comprasDia, 3000);
  assert.equal(gc.vendasDia, 1500);
  assert.equal(gc.comprasAcumuladas, 8000);
  assert.equal(gc.vendasAcumuladas, 2500);
  assert.equal(gc.estoqueEsperado, 15500); // 10000 + 8000 - 2500
  assert.equal(gc.diferenca, null); // sem medição informada

  const diaComMedicao = calcularDiaBalanco(periodo, '2026-12-10', registrosLMC, fechamentos, {
    'Gasolina Comum': 15400,
  });
  const gc2 = diaComMedicao.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc2.diferenca, -100);
  assert.equal(gc2.situacao, 'FALTA');
});

runTest('Validação: data futura, duplicada e estoque faltando são barrados', () => {
  const existentes = [balanco('b1', '2026-12-16', estoquesBase)];
  const estoques = Object.entries(estoquesBase).map(([produto, litros]) => ({
    produto,
    litros,
  }));
  assert.deepEqual(
    validarBalancoMensal({ data: '2026-12-17', estoques }, existentes, '2026-12-17'),
    []
  );
  assert.ok(
    validarBalancoMensal({ data: '2026-12-18', estoques }, existentes, '2026-12-17')
      .some((e) => e.includes('futuro'))
  );
  assert.ok(
    validarBalancoMensal({ data: '2026-12-16', estoques }, existentes, '2026-12-17')
      .some((e) => e.includes('Já existe'))
  );
  // Editando o próprio balanço na mesma data é permitido.
  assert.deepEqual(
    validarBalancoMensal(
      { id: 'b1', data: '2026-12-16', estoques },
      existentes,
      '2026-12-17'
    ),
    []
  );
  assert.ok(
    validarBalancoMensal(
      { data: '2026-12-17', estoques: estoques.slice(0, 4) },
      existentes,
      '2026-12-17'
    ).some((e) => e.includes('Diesel S500'))
  );
});

console.log(`\n${aprovados}/${total} testes aprovados`);
if (aprovados !== total) {
  process.exit(1);
}
