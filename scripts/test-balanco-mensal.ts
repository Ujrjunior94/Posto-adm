import assert from 'node:assert/strict';
import {
  BalancoMensal,
  FechamentoCaixa,
  LancamentoDiarioBalancoMensal,
  LMCRegistro,
  Tanque,
} from '../src/types';
import {
  COMBUSTIVEIS_CANONICOS,
  calcularDiaBalanco,
  calcularPeriodoBalanco,
  dataNoPeriodo,
  estoquesPreservadosBalanco,
  itensPreservadosLancamentoBalanco,
  montarPeriodosBalanco,
  normalizarCombustivelBalanco,
  normalizarDataIsoBalanco,
  parseNumeroTextoBalanco,
  proximoDiaLancamentoBalanco,
  somarEstoqueTanques,
  sugestaoAutomaticaDoDia,
  validarBalancoMensal,
  validarLancamentoDiarioBalanco,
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


function lancamento(
  data: string,
  itens: { produto: string; compras: number; vendas: number }[]
): LancamentoDiarioBalancoMensal {
  return {
    id: `lancamento-${data}`,
    postoId: 'posto-matriz-01',
    data,
    itens: itens.map((item) => ({
      produto: item.produto,
      comprasLitros: item.compras,
      vendasLitros: item.vendas,
    })),
    criadoEm: `${data}T12:00:00Z`,
    atualizadoEm: `${data}T12:00:00Z`,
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

runTest('Período fechado: compras/vendas MANUAIS diárias, sobra e falta', () => {
  const inicial = balanco('b1', '2026-11-16', estoquesBase);
  const final = balanco('b2', '2026-12-16', {
    'Gasolina Comum': 7300, // esperado 7200 -> sobra de 100
    'Gasolina Aditivada': 4900, // esperado 5000 -> falta de 100
    Etanol: 3900,
    'Diesel S10': 7900,
    'Diesel S500': 5900,
  });
  const [periodo] = montarPeriodosBalanco([inicial, final], '2026-12-17');

  const lancamentos = [
    // Dia do balanço inicial e depois do fim: fora do período.
    lancamento('2026-11-16', [{ produto: 'Gasolina Comum', compras: 99999, vendas: 7777 }]),
    lancamento('2026-11-20', [
      { produto: 'Gasolina Comum', compras: 5000, vendas: 4000 },
      { produto: 'Etanol Hidratado', compras: 2000, vendas: 1200 },
    ]),
    lancamento('2026-12-16', [
      { produto: 'Gasolina Comum', compras: 0, vendas: 3800 },
      { produto: 'Etanol', compras: 0, vendas: 900 },
    ]),
    lancamento('2026-12-17', [{ produto: 'Gasolina Comum', compras: 88888, vendas: 0 }]),
  ];

  const resultado = calcularPeriodoBalanco(periodo, lancamentos);
  const gc = resultado.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc.estoqueInicial, 10000);
  assert.equal(gc.compras, 5000);
  assert.equal(gc.vendas, 7800);
  assert.equal(gc.estoqueEsperado, 7200);
  assert.equal(gc.estoqueAtual, 7300);
  assert.equal(gc.diferenca, 100);
  assert.equal(gc.situacao, 'SOBRA');
  assert.equal(gc.percentualSobreVendas, 1.28);

  // Etanol Hidratado (lançamento manual) soma junto com Etanol.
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

  // Total SEM Diesel S500 (retirado do balanço): inicial 27000,
  // compras 7000, vendas 9900, esperado 24100, atual 24000, dif. -100.
  assert.equal(resultado.linhas.some((l) => l.produto === 'Diesel S500'), false);
  assert.equal(resultado.total.estoqueInicial, 27000);
  assert.equal(resultado.total.compras, 7000);
  assert.equal(resultado.total.vendas, 9900);
  assert.equal(resultado.total.estoqueEsperado, 24100);
  assert.equal(resultado.total.estoqueAtual, 24000);
  assert.equal(resultado.total.diferenca, -100);
  assert.equal(resultado.total.situacao, 'FALTA');
});

runTest('Período em aberto: estoque atual informado; em branco = sem medição', () => {
  const inicial = balanco('b1', '2026-12-16', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-17');
  const resultado = calcularPeriodoBalanco(
    periodo,
    [lancamento('2026-12-17', [{ produto: 'Diesel S10', compras: 0, vendas: 500 }])],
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
  assert.equal('Diesel S500' in resultado.porProduto, false); // S500 fora do balanço
  assert.deepEqual(resultado.tanquesSemNivel, ['TQ-04 (Diesel S10)']);
  assert.deepEqual(resultado.produtosForaCanonicos, ['GNV']);
});

runTest('Avisos: dias sem lançamento manual e combustível fora do padrão', () => {
  const inicial = balanco('b1', '2026-12-14', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-17');
  const resultado = calcularPeriodoBalanco(periodo, [
    lancamento('2026-12-15', [
      { produto: 'Gasolina Comum', compras: 1000, vendas: 300 },
      { produto: 'GNV', compras: 500, vendas: 0 },
    ]),
  ]);
  assert.deepEqual(resultado.diasSemLancamento, ['2026-12-16', '2026-12-17']);
  assert.ok(resultado.avisos.some((a) => a.includes('sem lançamento manual')));
  assert.ok(resultado.avisos.some((a) => a.includes('GNV')));
  // GNV não entra nas compras dos combustíveis do balanço; dia sem lançamento = zero.
  assert.equal(resultado.total.compras, 1000);
  assert.equal(resultado.total.vendas, 300);
});

runTest('Sugestão automática do dia: LMC + fechamentos, só para conferir', () => {
  const sugestao = sugestaoAutomaticaDoDia(
    '2026-12-15',
    [lmc('l1', '2026-12-15', 'Gasolina Comum', 5000)],
    [
      fechamento('f1', '2026-12-15', [
        { produto: 'Gasolina Comum', litrosVendidos: 800 },
        { produto: 'Etanol Hidratado', litrosVendidos: 200 },
      ]),
    ]
  );
  assert.equal(sugestao.comprasPorProduto['Gasolina Comum'], 5000);
  assert.equal(sugestao.vendasPorProduto['Gasolina Comum'], 800);
  assert.equal(sugestao.vendasPorProduto['Etanol'], 200);
});

runTest('Validação do lançamento manual: fora do período, futuro e negativo', () => {
  const inicial = balanco('b1', '2026-12-14', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-17');
  const itensOk = Object.keys(estoquesBase).map((produto) => ({
    produto,
    comprasLitros: 0,
    vendasLitros: 0,
  }));
  assert.deepEqual(
    validarLancamentoDiarioBalanco({ data: '2026-12-15', itens: itensOk }, periodo, '2026-12-17'),
    []
  );
  assert.ok(
    validarLancamentoDiarioBalanco({ data: '2026-12-14', itens: itensOk }, periodo, '2026-12-17')
      .some((e) => e.includes('dentro do período'))
  );
  assert.ok(
    validarLancamentoDiarioBalanco({ data: '2026-12-18', itens: itensOk }, periodo, '2026-12-17')
      .some((e) => e.includes('futuro'))
  );
  const negativo = itensOk.map((i) =>
    i.produto === 'Etanol' ? { ...i, vendasLitros: -1 } : i
  );
  assert.ok(
    validarLancamentoDiarioBalanco({ data: '2026-12-15', itens: negativo }, periodo, '2026-12-17')
      .some((e) => e.includes('negativas'))
  );
});

runTest('Relatório do dia: manual do dia e acumulado até o dia', () => {
  const inicial = balanco('b1', '2026-11-16', estoquesBase);
  const final = balanco('b2', '2026-12-16', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial, final], '2026-12-17');
  const lancamentos = [
    lancamento('2026-11-20', [{ produto: 'Gasolina Comum', compras: 5000, vendas: 1000 }]),
    lancamento('2026-12-10', [{ produto: 'Gasolina Comum', compras: 3000, vendas: 1500 }]),
    lancamento('2026-12-16', [{ produto: 'Gasolina Comum', compras: 2000, vendas: 0 }]),
  ];

  const dia = calcularDiaBalanco(periodo, '2026-12-10', lancamentos);
  const gc = dia.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc.comprasDia, 3000);
  assert.equal(gc.vendasDia, 1500);
  assert.equal(gc.comprasAcumuladas, 8000);
  assert.equal(gc.vendasAcumuladas, 2500);
  assert.equal(gc.estoqueEsperado, 15500); // 10000 + 8000 - 2500
  assert.equal(gc.diferenca, null); // sem medição informada

  const diaComMedicao = calcularDiaBalanco(periodo, '2026-12-10', lancamentos, {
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
      { data: '2026-12-17', estoques: estoques.slice(0, 3) },
      existentes,
      '2026-12-17'
    ).some((e) => e.includes('Diesel S10'))
  );
});

runTest('Diesel S500 retirado: fora da lista, da conta e sem aviso; dado antigo preservado', () => {
  assert.equal(COMBUSTIVEIS_CANONICOS.includes('Diesel S500'), false);
  assert.equal(COMBUSTIVEIS_CANONICOS.length, 4);
  const inicial = balanco('b1', '2026-12-16', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-17');
  const lancamentoAntigo = lancamento('2026-12-17', [
    { produto: 'Gasolina Comum', compras: 0, vendas: 100 },
    { produto: 'Diesel S500', compras: 5000, vendas: 900 },
  ]);
  const resultado = calcularPeriodoBalanco(periodo, [lancamentoAntigo]);
  assert.equal(resultado.total.compras, 0);
  assert.equal(resultado.total.vendas, 100);
  assert.equal(resultado.avisos.some((a) => a.includes('S500')), false);
  // Salvar de novo preserva o item/estoque antigo de S500 (não apaga).
  assert.deepEqual(itensPreservadosLancamentoBalanco(lancamentoAntigo), [
    { produto: 'Diesel S500', comprasLitros: 5000, vendasLitros: 900 },
  ]);
  assert.deepEqual(estoquesPreservadosBalanco(inicial), [
    { produto: 'Diesel S500', litros: 6000 },
  ]);
});

runTest('Salvar lançamento: próximo dia dentro do período, sem passar de hoje/fim', () => {
  const inicial = balanco('b1', '2026-12-10', estoquesBase);
  const final = balanco('b2', '2026-12-16', estoquesBase);
  const [periodoFechado, periodoAberto] = montarPeriodosBalanco(
    [inicial, final],
    '2026-12-17'
  );
  assert.equal(
    proximoDiaLancamentoBalanco('2026-12-11', periodoFechado, '2026-12-17'),
    '2026-12-12'
  );
  // Último dia do período fechado: não há próximo.
  assert.equal(
    proximoDiaLancamentoBalanco('2026-12-16', periodoFechado, '2026-12-17'),
    null
  );
  // Período aberto: hoje é o limite, não avança para o futuro.
  assert.equal(
    proximoDiaLancamentoBalanco('2026-12-17', periodoAberto, '2026-12-17'),
    null
  );
  assert.equal(
    proximoDiaLancamentoBalanco('2026-12-16', periodoAberto, '2026-12-17'),
    '2026-12-17'
  );
});

runTest('Vendas agrupadas: soma TODOS os dias do período, não só o último', () => {
  // Caso relatado pelo Junior em 19/12/2026: vendas agrupadas dia a
  // dia e o cálculo parecia pegar só o último dia lançado.
  const inicial = balanco('b1', '2026-11-27', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-19');
  const dias: [string, number, number][] = [
    // data, vendas GC, compras GC
    ['2026-11-28', 3066, 10000],
    ['2026-11-29', 2159, 0],
    ['2026-11-30', 2816, 0],
    ['2026-12-01', 2499, 3000],
    ['2026-12-16', 3206, 0],
    ['2026-12-17', 3000, 0],
    ['2026-12-18', 3100, 5000],
  ];
  // Fora de ordem de propósito: a soma não pode depender da ordem.
  const lancamentos = [...dias].reverse().map(([data, vendas, compras]) =>
    lancamento(data, [
      { produto: 'Gasolina Comum', compras, vendas },
      { produto: 'Etanol', compras: 0, vendas: 100 },
    ])
  );
  const resultado = calcularPeriodoBalanco(periodo, lancamentos);
  const gc = resultado.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  // À mão: vendas 3066+2159+2816+2499+3206+3000+3100 = 19846
  // (só o último dia seriam 3100); compras 10000+3000+5000 = 18000.
  assert.equal(gc.vendas, 19846);
  assert.equal(gc.compras, 18000);
  assert.equal(gc.estoqueEsperado, 10000 + 18000 - 19846);
  const etanol = resultado.linhas.find((l) => l.produto === 'Etanol')!;
  assert.equal(etanol.vendas, 700); // 7 dias × 100, não só o último
  assert.equal(resultado.total.vendas, 19846 + 700);
});

runTest('Agrupado em partes na mesma data e data em outro formato somam', () => {
  const inicial = balanco('b1', '2026-12-10', estoquesBase);
  const [periodo] = montarPeriodosBalanco([inicial], '2026-12-19');
  const parte1 = lancamento('2026-12-18', [
    { produto: 'Gasolina Comum', compras: 0, vendas: 2000 },
  ]);
  const parte2 = {
    ...lancamento('18/12/2026', [
      { produto: 'Gasolina Comum', compras: 0, vendas: 1100 },
    ]),
    id: 'lancamento-2026-12-18-parte2',
  };
  const diaAnterior = lancamento('2026-12-17T12:00:00Z', [
    { produto: 'Gasolina Comum', compras: 0, vendas: 3000 },
  ]);
  const resultado = calcularPeriodoBalanco(periodo, [
    parte1,
    parte2,
    diaAnterior,
  ]);
  const gc = resultado.linhas.find((l) => l.produto === 'Gasolina Comum')!;
  assert.equal(gc.vendas, 6100); // 2000 + 1100 + 3000
  assert.equal(normalizarDataIsoBalanco('18/12/2026'), '2026-12-18');
  assert.equal(
    normalizarDataIsoBalanco('2026-12-17T12:00:00Z'),
    '2026-12-17'
  );
  // 17 e 18/12 lançados: não aparecem como dias sem lançamento.
  assert.equal(resultado.diasSemLancamento.includes('2026-12-17'), false);
  assert.equal(resultado.diasSemLancamento.includes('2026-12-18'), false);
});

runTest('Total agrupado com ponto de milhar não vira decimal', () => {
  assert.equal(parseNumeroTextoBalanco('51.899'), 51899);
  assert.equal(parseNumeroTextoBalanco('117.869'), 117869);
  assert.equal(parseNumeroTextoBalanco('1.234.567'), 1234567);
  assert.equal(parseNumeroTextoBalanco('12.345,67'), 12345.67);
  assert.equal(parseNumeroTextoBalanco('12345,67'), 12345.67);
  assert.equal(parseNumeroTextoBalanco('12345.67'), 12345.67);
  assert.equal(parseNumeroTextoBalanco('3,5'), 3.5);
  assert.equal(parseNumeroTextoBalanco(''), null);
  assert.equal(parseNumeroTextoBalanco('abc'), null);
});

console.log(`\n${aprovados}/${total} testes aprovados`);
if (aprovados !== total) {
  process.exit(1);
}
