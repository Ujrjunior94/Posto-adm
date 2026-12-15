import assert from 'node:assert/strict';
import { FechamentoCaixa } from '../src/types';
import {
  fechamentoEstaArquivado,
  filtrarFechamentosAtivos,
  juntarFechamentos,
  montarFechamentoJuntadoDefinitivo,
  montarOriginaisArquivados,
  montarOriginaisRestaurados,
  ordenarFechamentosSequencia,
  resumirPorCombustivel,
  validarDesfazerJuncao,
  validarJuncaoDefinitiva,
} from '../src/utils/juntarFechamentos';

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

/**
 * Caso do Junior: 14/12 T1 e T2, automação parada, alteração de preço
 * entre os dois batimentos. Sobra no T1, falta no T2.
 */
function fechamentoT1(): FechamentoCaixa {
  return {
    id: 'fech-14-t1',
    postoId: 'posto-matriz-01',
    data: '2026-12-14',
    turno: 'Turno 1 - Manhã (06h - 14h)',
    caixaId: 'CX-01',
    funcionarioId: 'f1',
    funcionarioNome: 'Operador T1',
    // Esperado: bicos 1000 + 400 = 1400, sem outras vendas.
    // Recolhido 1450 => sobra de 50.
    totalInformado: 1450,
    totalConferido: 1400,
    diferenca: 50,
    tipoDiferenca: 'SOBRA',
    encerrantesBicos: [
      {
        bicoId: 'b-2',
        numeroBico: 2,
        bomba: 'Bomba 01',
        produto: 'Etanol Hidratado',
        lado: 'B',
        encerranteInicial: 2000,
        encerranteFinal: 2100,
        litrosVendidos: 100,
        precoLitro: 4.0,
        valorTotal: 400,
      },
      {
        bicoId: 'b-1',
        numeroBico: 1,
        bomba: 'Bomba 01',
        produto: 'Gasolina Comum',
        lado: 'A',
        encerranteInicial: 1000,
        encerranteFinal: 1200,
        litrosVendidos: 200,
        precoLitro: 5.0,
        valorTotal: 1000,
      },
    ],
    totalLitrosBicos: 300,
    totalVendasBicos: 1400,
    outrasVendasPista: 0,
    recolhimento: {
      pix: 500,
      cartao: 600,
      nota: 350,
      deposito: 0,
      pixCnpj: 0,
      despesa: 0,
      outros: 0,
      totalRecolhido: 1450,
    },
    conferidoPor: 'Gerente',
    status: 'CONFERIDO',
    criadoEm: '2026-12-14T14:05:00Z',
    atualizadoEm: '2026-12-14T14:05:00Z',
  };
}

function fechamentoT2(): FechamentoCaixa {
  return {
    id: 'fech-14-t2',
    postoId: 'posto-matriz-01',
    data: '2026-12-14',
    turno: 'Turno 2 - Tarde (14h - 22h)',
    caixaId: 'CX-01',
    funcionarioId: 'f2',
    funcionarioNome: 'Operador T2',
    // Preço alterado: gasolina 5,00 -> 5,50. Esperado: 825 + 420 + 55 outras = 1300.
    // Recolhido 1220 => falta de 80.
    totalInformado: 1220,
    totalConferido: 1300,
    diferenca: -80,
    tipoDiferenca: 'FALTA',
    encerrantesBicos: [
      {
        bicoId: 'b-1',
        numeroBico: 1,
        bomba: 'Bomba 01',
        produto: 'Gasolina Comum',
        lado: 'A',
        // Continuidade ok: inicial = final do T1 (1200).
        encerranteInicial: 1200,
        encerranteFinal: 1350,
        litrosVendidos: 150,
        precoLitro: 5.5,
        valorTotal: 825,
      },
      {
        bicoId: 'b-2',
        numeroBico: 2,
        bomba: 'Bomba 01',
        produto: 'Etanol Hidratado',
        lado: 'B',
        // Divergência: final do T1 foi 2100, inicial do T2 lançado 2105 (+5 L).
        encerranteInicial: 2105,
        encerranteFinal: 2205,
        litrosVendidos: 100,
        precoLitro: 4.2,
        valorTotal: 420,
      },
    ],
    totalLitrosBicos: 250,
    totalVendasBicos: 1245,
    outrasVendasPista: 55,
    recolhimento: {
      pix: 400,
      cartao: 500,
      nota: 200,
      deposito: 100,
      pixCnpj: 50,
      despesa: 20,
      despesaDescricao: 'Gelo',
      outros: -50,
      totalRecolhido: 1220,
    },
    conferidoPor: 'Gerente',
    status: 'CONFERIDO',
    criadoEm: '2026-12-14T22:05:00Z',
    atualizadoEm: '2026-12-14T22:05:00Z',
  };
}

runTest('Ordena na sequência T1 antes de T2 mesmo vindo invertido', () => {
  const ordenados = ordenarFechamentosSequencia([fechamentoT2(), fechamentoT1()]);
  assert.deepEqual(
    ordenados.map((f) => f.id),
    ['fech-14-t1', 'fech-14-t2']
  );
});

runTest('Junta T1+T2: sobra de um e falta do outro viram falta combinada', () => {
  const junto = juntarFechamentos([fechamentoT2(), fechamentoT1()]);
  assert.equal(junto.totalInformado, 2670);
  assert.equal(junto.totalConferido, 2700);
  // Convenção do app: diferenca = recolhido - esperado.
  assert.equal(junto.diferenca, -30);
  assert.equal(junto.tipoDiferenca, 'FALTA');
  // E bate com a soma das diferenças gravadas (+50 e -80).
  assert.equal(junto.somaDiferencas, -30);
});

runTest('Bicos em ordem crescente, inicial do primeiro e final do último', () => {
  const junto = juntarFechamentos([fechamentoT1(), fechamentoT2()]);
  assert.deepEqual(
    junto.bicos.map((b) => b.numeroBico),
    [1, 2]
  );
  const bico1 = junto.bicos[0];
  assert.equal(bico1.encerranteInicial, 1000);
  assert.equal(bico1.encerranteFinal, 1350);
  assert.equal(bico1.litrosVendidos, 350);
  assert.equal(bico1.presenteEm, 2);
});

runTest('Preço alterado: valor soma os trechos, nunca recalcula por um preço só', () => {
  const junto = juntarFechamentos([fechamentoT1(), fechamentoT2()]);
  const bico1 = junto.bicos[0];
  // 200 L x 5,00 + 150 L x 5,50 = 1000 + 825.
  assert.equal(bico1.valorTotal, 1825);
  assert.equal(bico1.precosDiferentes, true);
  assert.deepEqual(bico1.precos, [5, 5.5]);
  assert.deepEqual(
    bico1.trechos.map((t) => t.precoLitro),
    [5, 5.5]
  );
});

runTest('Continuidade: bico ok sem divergência, bico com salto sinalizado', () => {
  const junto = juntarFechamentos([fechamentoT1(), fechamentoT2()]);
  assert.equal(junto.bicos[0].divergenciasContinuidade.length, 0);
  const divergencias = junto.bicos[1].divergenciasContinuidade;
  assert.equal(divergencias.length, 1);
  assert.equal(divergencias[0].encerranteFinalAnterior, 2100);
  assert.equal(divergencias[0].encerranteInicialSeguinte, 2105);
  assert.equal(divergencias[0].diferencaLitros, 5);
});

runTest('Recolhimento soma por forma e outras vendas entram no combinado', () => {
  const junto = juntarFechamentos([fechamentoT1(), fechamentoT2()]);
  assert.equal(junto.recolhimento.pix, 900);
  assert.equal(junto.recolhimento.cartao, 1100);
  assert.equal(junto.recolhimento.nota, 550);
  assert.equal(junto.recolhimento.deposito, 100);
  assert.equal(junto.recolhimento.pixCnpj, 50);
  assert.equal(junto.recolhimento.despesa, 20);
  assert.equal(junto.recolhimento.outros, -50);
  assert.equal(junto.recolhimento.totalRecolhido, 2670);
  assert.equal(junto.recolhimento.despesaDescricao, 'Gelo');
  assert.equal(junto.outrasVendasPista, 55);
  assert.equal(junto.totalLitrosBicos, 550);
  assert.equal(junto.totalVendasBicos, 2645);
});

runTest('Sobra combinada e caixa batido seguem a mesma convenção de sinal', () => {
  const t1 = fechamentoT1();
  const t2 = fechamentoT2();
  t2.totalInformado = 1400;
  t2.diferenca = 100;
  t2.tipoDiferenca = 'SOBRA';
  const sobra = juntarFechamentos([t1, t2]);
  assert.equal(sobra.diferenca, 150);
  assert.equal(sobra.tipoDiferenca, 'SOBRA');

  t2.totalInformado = 1250;
  t2.diferenca = -50;
  t2.tipoDiferenca = 'FALTA';
  const batido = juntarFechamentos([t1, t2]);
  assert.equal(batido.diferenca, 0);
  assert.equal(batido.tipoDiferenca, 'SEM_DIFERENCA');
});

runTest('Bico ausente num fechamento e fechamento sem encerrantes geram aviso', () => {
  const t2 = fechamentoT2();
  t2.encerrantesBicos = (t2.encerrantesBicos || []).filter((i) => i.numeroBico === 1);
  const junto = juntarFechamentos([fechamentoT1(), t2]);
  assert.ok(junto.avisos.some((a) => a.includes('Bico 2 aparece em 1 de 2')));

  const semEncerrantes = fechamentoT2();
  semEncerrantes.encerrantesBicos = [];
  delete semEncerrantes.recolhimento;
  const junto2 = juntarFechamentos([fechamentoT1(), semEncerrantes]);
  assert.ok(junto2.avisos.some((a) => a.includes('não tem encerrantes')));
  assert.ok(junto2.avisos.some((a) => a.includes('não tem recolhimento')));
  // Totais continuam somando mesmo sem detalhe.
  assert.equal(junto2.totalInformado, 2670);
});

runTest('Litragem e valor por combustível somam T1+T2 respeitando preço alterado', () => {
  const junto = juntarFechamentos([fechamentoT1(), fechamentoT2()]);
  assert.equal(junto.combustiveis.length, 2);

  const gasolina = junto.combustiveis.find((c) => c.produto === 'Gasolina Comum');
  assert.ok(gasolina);
  assert.equal(gasolina.litrosVendidos, 350);
  // 200 L x 5,00 (T1) + 150 L x 5,50 (T2), sem recalcular por um preço só.
  assert.equal(gasolina.valorTotal, 1825);
  assert.deepEqual(gasolina.numerosBicos, [1]);
  assert.equal(gasolina.precosDiferentes, true);
  assert.deepEqual(
    gasolina.trechos.map((t) => [t.litrosVendidos, t.precos, t.valorTotal]),
    [
      [200, [5], 1000],
      [150, [5.5], 825],
    ]
  );

  const etanol = junto.combustiveis.find((c) => c.produto === 'Etanol Hidratado');
  assert.ok(etanol);
  assert.equal(etanol.litrosVendidos, 200);
  assert.equal(etanol.valorTotal, 820);
  assert.deepEqual(etanol.precos, [4, 4.2]);
});

runTest('Resumo por combustível de um fechamento só (detalhe individual)', () => {
  const resumo = resumirPorCombustivel([fechamentoT2()]);
  assert.equal(resumo.length, 2);
  const gasolina = resumo.find((c) => c.produto === 'Gasolina Comum');
  assert.ok(gasolina);
  assert.equal(gasolina.litrosVendidos, 150);
  assert.equal(gasolina.valorTotal, 825);
  assert.equal(gasolina.trechos.length, 1);
  assert.equal(gasolina.precosDiferentes, false);
});

runTest('Mesmo combustível em vários bicos soma litragem e lista bicos crescentes', () => {
  const t1 = fechamentoT1();
  t1.encerrantesBicos = [
    ...(t1.encerrantesBicos || []),
    {
      bicoId: 'b-3',
      numeroBico: 3,
      bomba: 'Bomba 02',
      produto: 'Gasolina Comum',
      lado: 'A',
      encerranteInicial: 500,
      encerranteFinal: 550,
      litrosVendidos: 50,
      precoLitro: 5.0,
      valorTotal: 250,
    },
  ];
  const resumo = resumirPorCombustivel([t1]);
  const gasolina = resumo.find((c) => c.produto === 'Gasolina Comum');
  assert.ok(gasolina);
  assert.equal(gasolina.litrosVendidos, 250);
  assert.equal(gasolina.valorTotal, 1250);
  assert.deepEqual(gasolina.numerosBicos, [1, 3]);
});

runTest('Originais não são alterados pela junção', () => {
  const t1 = fechamentoT1();
  const t2 = fechamentoT2();
  const copiaT1 = JSON.stringify(t1);
  const copiaT2 = JSON.stringify(t2);
  juntarFechamentos([t2, t1]);
  assert.equal(JSON.stringify(t1), copiaT1);
  assert.equal(JSON.stringify(t2), copiaT2);
});

runTest('Junção definitiva monta fechamento único T1+T2 com preço alterado', () => {
  const juntado = montarFechamentoJuntadoDefinitivo([fechamentoT2(), fechamentoT1()], {
    id: 'fech-juntado-14',
    agora: '2026-12-15T12:00:00Z',
    conferidoPor: 'Junior',
  });
  // Data/turno do primeiro da sequência.
  assert.equal(juntado.data, '2026-12-14');
  assert.equal(juntado.turno, 'Turno 1 - Manhã (06h - 14h)');
  assert.equal(juntado.juncaoDefinitiva, true);
  assert.deepEqual(juntado.juncaoOrigemIds, ['fech-14-t1', 'fech-14-t2']);
  assert.ok(juntado.observacao?.includes('Junção definitiva de 14/12/2026 Turno 1 + 14/12/2026 Turno 2'));
  // Sobra +50 e falta -80 viram falta combinada de 30.
  assert.equal(juntado.totalInformado, 2670);
  assert.equal(juntado.totalConferido, 2700);
  assert.equal(juntado.diferenca, -30);
  assert.equal(juntado.tipoDiferenca, 'FALTA');
  assert.equal(juntado.recolhimento.totalRecolhido, 2670);
  assert.equal(juntado.outrasVendasPista, 55);
  // Bicos crescentes, inicial do primeiro e final do último.
  assert.deepEqual(
    (juntado.encerrantesBicos || []).map((i) => i.numeroBico),
    [1, 2]
  );
  const bico1 = (juntado.encerrantesBicos || [])[0];
  assert.equal(bico1.encerranteInicial, 1000);
  assert.equal(bico1.encerranteFinal, 1350);
  assert.equal(bico1.litrosVendidos, 350);
  // Valor preservado por trecho, nunca recalculado por um preço só.
  assert.equal(bico1.valorTotal, 1825);
  assert.deepEqual(
    (bico1.trechosJuncao || []).map((t) => [t.litrosVendidos, t.precoLitro, t.valorTotal]),
    [
      [200, 5, 1000],
      [150, 5.5, 825],
    ]
  );
  assert.ok(juntado.observacao?.includes('Preço alterado'));
});

runTest('Originais arquivados saem dos ativos e não podem ser rejuntados', () => {
  const t1 = fechamentoT1();
  const t2 = fechamentoT2();
  const arquivados = montarOriginaisArquivados([t2, t1], 'fech-juntado-14', '2026-12-15T12:00:00Z');
  assert.equal(arquivados.length, 2);
  assert.ok(arquivados.every((f) => fechamentoEstaArquivado(f)));
  assert.ok(arquivados.every((f) => f.juntadoNoId === 'fech-juntado-14'));
  // Originais de entrada não são alterados.
  assert.equal(t1.juntadoNoId, undefined);

  const juntado = montarFechamentoJuntadoDefinitivo([t1, t2], {
    id: 'fech-juntado-14',
    agora: '2026-12-15T12:00:00Z',
    conferidoPor: 'Junior',
  });
  // Ativos = só o juntado (sem contar em dobro).
  const ativos = filtrarFechamentosAtivos([...arquivados, juntado]);
  assert.deepEqual(ativos.map((f) => f.id), ['fech-juntado-14']);

  // Rejunção bloqueada: arquivado e resultado de junção.
  assert.ok(validarJuncaoDefinitiva(arquivados).some((e) => e.includes('já foi juntado')));
  assert.ok(
    validarJuncaoDefinitiva([juntado, fechamentoT1()]).some((e) =>
      e.includes('já é resultado de uma junção')
    )
  );
  assert.throws(() =>
    montarFechamentoJuntadoDefinitivo(arquivados, {
      id: 'x',
      agora: '2026-12-15T12:00:00Z',
      conferidoPor: 'Junior',
    })
  );
  assert.ok(validarJuncaoDefinitiva([fechamentoT1()]).length > 0);
});

runTest('Desfazer junção restaura originais e valida a origem', () => {
  const t1 = fechamentoT1();
  const t2 = fechamentoT2();
  const juntado = montarFechamentoJuntadoDefinitivo([t1, t2], {
    id: 'fech-juntado-14',
    agora: '2026-12-15T12:00:00Z',
    conferidoPor: 'Junior',
  });
  const arquivados = montarOriginaisArquivados([t1, t2], juntado.id, '2026-12-15T12:00:00Z');
  assert.deepEqual(validarDesfazerJuncao(juntado, arquivados), []);

  const restaurados = montarOriginaisRestaurados(arquivados, '2026-12-15T13:00:00Z');
  assert.ok(restaurados.every((f) => !fechamentoEstaArquivado(f)));
  assert.ok(restaurados.every((f) => f.juntadoNoId === null && f.juntadoEm === null));
  // Valores originais preservados na restauração.
  assert.equal(restaurados.find((f) => f.id === 'fech-14-t1')?.diferenca, 50);
  assert.equal(restaurados.find((f) => f.id === 'fech-14-t2')?.diferenca, -80);

  // Desfazer inválido: original faltando ou não arquivado nesta junção.
  assert.ok(validarDesfazerJuncao(juntado, [arquivados[0]]).length > 0);
  assert.ok(validarDesfazerJuncao(juntado, [t1, t2]).length > 0);
  assert.ok(validarDesfazerJuncao(t1, arquivados).length > 0);
});


console.log(`\n${aprovados}/${total} testes aprovados`);
if (aprovados !== total) {
  process.exit(1);
}
