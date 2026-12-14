import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { Bico, FechamentoCaixa } from '../src/types';
import {
  criarItemEncerranteDeBico,
  obterEncerranteInicialBico,
  ordenarBicosCrescente,
  ordenarEncerrantesBicosCrescente,
  ordenarFechamentosMaisRecentes,
  recalcularItemEncerrante,
  sincronizarItensBicosDinamicamente,
} from '../src/utils/fechamentoBicos';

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

const bicosDesordenados: Bico[] = [
  {
    id: 'b-10',
    postoId: 'posto-matriz-01',
    numero: 10,
    bomba: 'Bomba 03',
    tanqueId: 'tq-1',
    produto: 'Gasolina Aditivada',
    lado: 'B',
    status: 'ATIVO',
    precoLitro: 6.29,
    ultimoEncerrante: 5400,
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
  {
    id: 'b-2',
    postoId: 'posto-matriz-01',
    numero: 2,
    bomba: 'Bomba 01',
    tanqueId: 'tq-2',
    produto: 'Etanol Hidratado',
    lado: 'B',
    status: 'ATIVO',
    precoLitro: 3.99,
    ultimoEncerrante: 1200,
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
  {
    id: 'b-1',
    postoId: 'posto-matriz-01',
    numero: 1,
    bomba: 'Bomba 01',
    tanqueId: 'tq-1',
    produto: 'Gasolina Comum',
    lado: 'A',
    status: 'ATIVO',
    precoLitro: 5.89,
    ultimoEncerrante: 1000,
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
];

runTest('Ordena bicos em ordem crescente numérica (1, 2, 10)', () => {
  const ordenados = ordenarBicosCrescente(bicosDesordenados);
  assert.deepEqual(
    ordenados.map((b) => b.numero),
    [1, 2, 10]
  );
});

runTest('Obtém encerrante inicial a partir do fechamento mais recente ordenado por data', () => {
  const fechamentos: FechamentoCaixa[] = [
    {
      id: 'fech-antigo',
      postoId: 'posto-matriz-01',
      data: '2026-12-01',
      turno: 'Turno 1 - Manhã (06h - 14h)',
      caixaId: 'CX-01',
      funcionarioId: 'f1',
      totalInformado: 1000,
      totalConferido: 1000,
      diferenca: 0,
      tipoDiferenca: 'SEM_DIFERENCA',
      encerrantesBicos: [
        {
          bicoId: 'b-1',
          numeroBico: 1,
          bomba: 'Bomba 01',
          produto: 'Gasolina Comum',
          lado: 'A',
          encerranteInicial: 900,
          encerranteFinal: 1100,
          litrosVendidos: 200,
          precoLitro: 5.89,
          valorTotal: 1178,
        },
      ],
      conferidoPor: 'Gerente',
      status: 'CONFERIDO',
      criadoEm: '2026-12-01T14:00:00Z',
      atualizadoEm: '2026-12-01T14:00:00Z',
    },
    {
      id: 'fech-recente',
      postoId: 'posto-matriz-01',
      data: '2026-12-10',
      turno: 'Turno 4 - Madrugada / 24h (00h - 06h)',
      caixaId: 'CX-01',
      funcionarioId: 'f1',
      totalInformado: 1500,
      totalConferido: 1500,
      diferenca: 0,
      tipoDiferenca: 'SEM_DIFERENCA',
      encerrantesBicos: [
        {
          bicoId: 'b-1',
          numeroBico: 1,
          bomba: 'Bomba 01',
          produto: 'Gasolina Comum',
          lado: 'A',
          encerranteInicial: 1100,
          encerranteFinal: 1450.5,
          litrosVendidos: 350.5,
          precoLitro: 5.89,
          valorTotal: 2064.45,
        },
      ],
      conferidoPor: 'Gerente',
      status: 'CONFERIDO',
      criadoEm: '2026-12-10T06:00:00Z',
      atualizadoEm: '2026-12-10T06:00:00Z',
    },
  ];

  const ordenados = ordenarFechamentosMaisRecentes(fechamentos);
  assert.equal(ordenados[0].id, 'fech-recente');

  const inicial = obterEncerranteInicialBico(bicosDesordenados[2], ordenados);
  assert.equal(inicial, 1450.5);
});

runTest('Sincroniza novos bicos e preços dinamicamente sem apagar valores digitados pelo operador', () => {
  const iniciais = sincronizarItensBicosDinamicamente({
    itensAtuais: [],
    bicosAtuais: bicosDesordenados,
    fechamentos: [],
    camposEditados: {},
    modoEdicao: false,
  });

  assert.deepEqual(
    iniciais.map((i) => i.numeroBico),
    [1, 2, 10]
  );

  // Operador digitou encerranteFinal no Bico 1 e não editou o Bico 2
  const comDigitacao = iniciais.map((it) =>
    it.bicoId === 'b-1'
      ? recalcularItemEncerrante({ ...it, encerranteFinal: 1150 })
      : it
  );

  // Atualização em tempo real: preço do Bico 2 mudou, Bico 5 foi adicionado na nuvem
  const bicosAtualizados: Bico[] = [
    ...bicosDesordenados.map((b) =>
      b.id === 'b-2' ? { ...b, precoLitro: 4.19, ultimoEncerrante: 1300 } : b
    ),
    {
      id: 'b-5',
      postoId: 'posto-matriz-01',
      numero: 5,
      bomba: 'Bomba 02',
      tanqueId: 'tq-1',
      produto: 'Diesel S10',
      lado: 'A',
      status: 'ATIVO',
      precoLitro: 6.19,
      ultimoEncerrante: 3000,
      criadoEm: '2026-01-01T00:00:00Z',
      atualizadoEm: '2026-01-01T00:00:00Z',
    },
  ];

  const sincronizados = sincronizarItensBicosDinamicamente({
    itensAtuais: comDigitacao,
    bicosAtuais: bicosAtualizados,
    fechamentos: [],
    camposEditados: {
      'b-1': { encerranteFinal: true },
    },
    modoEdicao: false,
  });

  assert.deepEqual(
    sincronizados.map((i) => i.numeroBico),
    [1, 2, 5, 10]
  );
  const bico1 = sincronizados.find((i) => i.bicoId === 'b-1')!;
  const bico2 = sincronizados.find((i) => i.bicoId === 'b-2')!;
  assert.equal(bico1.encerranteFinal, 1150);
  assert.equal(bico1.litrosVendidos, 150);
  assert.equal(bico2.precoLitro, 4.19);
  assert.equal(bico2.encerranteInicial, 1300);
});

runTest('Aplica desconto efetivo do bico ao criar item de encerrante', () => {
  const item = criarItemEncerranteDeBico(
    {
      ...bicosDesordenados[2],
      precoBase: 6.0,
      precoLitro: 6.0,
      temDesconto: true,
      tipoDesconto: 'VALOR',
      valorDesconto: 0.25,
    },
    []
  );
  assert.equal(item.precoLitro, 5.75);
});

runTest('Ordena encerrantes salvos e verifica correções estruturais nos componentes e PDF', () => {
  const ordenados = ordenarEncerrantesBicosCrescente([
    {
      bicoId: 'b-9',
      numeroBico: 9,
      bomba: 'B3',
      produto: 'Diesel S10',
      lado: 'A',
      encerranteInicial: 0,
      encerranteFinal: 10,
      litrosVendidos: 10,
      precoLitro: 6,
      valorTotal: 60,
    },
    {
      bicoId: 'b-3',
      numeroBico: 3,
      bomba: 'B1',
      produto: 'Etanol',
      lado: 'A',
      encerranteInicial: 0,
      encerranteFinal: 10,
      litrosVendidos: 10,
      precoLitro: 4,
      valorTotal: 40,
    },
  ]);
  assert.deepEqual(
    ordenados.map((x) => x.numeroBico),
    [3, 9]
  );

  const detalhesContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/fechamento/ModalDetalhesFechamento.tsx'),
    'utf-8'
  );
  const viewContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/fechamento/FechamentoCaixaView.tsx'),
    'utf-8'
  );
  const modalNovoContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/fechamento/ModalNovoFechamento.tsx'),
    'utf-8'
  );
  const pdfContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/pdfGenerator.ts'),
    'utf-8'
  );

  // Hooks antes do return null em ModalDetalhesFechamento
  assert.equal(
    detalhesContent.indexOf('useEffect(') < detalhesContent.indexOf('if (!isOpen || !fechamento) return null;'),
    true
  );
  // Remoção do erro rec.dinheiro inexistente
  assert.equal(viewContent.includes('rec.dinheiro'), false);
  assert.equal(viewContent.includes('rec.nota'), true);
  // Sem alert/window.confirm
  assert.equal(viewContent.includes('window.confirm'), false);
  assert.equal(modalNovoContent.includes('alert('), false);
  // Turno 4 para posto 24h
  assert.equal(modalNovoContent.includes('Turno 4'), true);
  assert.equal(viewContent.includes('Turno 4'), true);
  // Ordenação crescente no PDF
  assert.equal(pdfContent.includes('ordenarEncerrantesBicosCrescente(fechamento.encerrantesBicos)'), true);
});

console.log(`\nResultado: ${aprovados}/${total} testes aprovados.`);
if (aprovados !== total) {
  process.exit(1);
}
