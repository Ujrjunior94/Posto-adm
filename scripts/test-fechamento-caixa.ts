import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { Bico, FechamentoCaixa } from '../src/types';
import {
  criarItemEncerranteDeBico,
  encontrarFechamentoAnteriorSequencia,
  encontrarFechamentoSeguinteSequencia,
  obterEncerranteInicialBico,
  obterEncerranteInicialDeFechamento,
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
      turno: 'Turno 3 - Parte 2 (00h - 06h)',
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
  // Turno 3 dividido em Parte 1 (22h - 00h) e Parte 2 (00h - 07h24), sem Turno 4
  assert.equal(modalNovoContent.includes('Turno 3 - Parte 1 (22h - 00h)'), true);
  assert.equal(modalNovoContent.includes('Turno 3 - Parte 2 (00h - 07h24)'), true);
  assert.equal(modalNovoContent.includes('Turno 4'), false);
  assert.equal(viewContent.includes('Turno 3 - Parte 1'), true);
  assert.equal(viewContent.includes('Turno 3 - Parte 2'), true);
  assert.equal(viewContent.includes('Turno 4'), false);
  const sobrasContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/sobras-faltas/SobrasFaltasView.tsx'),
    'utf-8'
  );
  assert.equal(sobrasContent.includes('Turno 3 - Parte 1 (22h - 00h)'), true);
  assert.equal(sobrasContent.includes('Turno 3 - Parte 2 (00h - 07h24)'), true);
  assert.equal(sobrasContent.includes('Turno 4'), false);
  // Ordenação crescente no PDF
  assert.equal(pdfContent.includes('ordenarEncerrantesBicosCrescente(fechamento.encerrantesBicos)'), true);
  // Opção de usar encerrantes anteriores se seguir sequência
  assert.equal(modalNovoContent.includes('Usar encerrantes anteriores'), true);
  assert.equal(modalNovoContent.includes('encontrarFechamentoAnteriorSequencia'), true);
});

runTest('Detecta sequência direta de turnos (incluindo Turno 3 Parte 1 -> Parte 2 -> Turno 1) e respeita opção usarEncerrantesAnteriores', () => {
  const criarFech = (
    id: string,
    data: string,
    turno: string,
    encFinalB1: number
  ): FechamentoCaixa => ({
    id,
    postoId: 'posto-matriz-01',
    data,
    turno,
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
        encerranteInicial: encFinalB1 - 100,
        encerranteFinal: encFinalB1,
        litrosVendidos: 100,
        precoLitro: 5.89,
        valorTotal: 589,
      },
    ],
    conferidoPor: 'Gerente',
    status: 'CONFERIDO',
    criadoEm: `${data}T12:00:00Z`,
    atualizadoEm: `${data}T12:00:00Z`,
  });

  const historico: FechamentoCaixa[] = [
    criarFech('f-t1', '2026-12-13', 'Turno 1 - Manhã (06h - 14h)', 2100),
    criarFech('f-t2', '2026-12-13', 'Turno 2 - Tarde (14h - 22h)', 2350),
    criarFech('f-t3-p1', '2026-12-13', 'Turno 3 - Parte 1 (22h - 00h)', 2500),
  ];

  // Turno 3 Parte 2 da madrugada seguinte (14/12 00h-06h) segue exatamente 13/12 Parte 1 (22h-00h)
  const seqP2 = encontrarFechamentoAnteriorSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-14',
    turnoAtual: 'Turno 3 - Parte 2 (00h - 06h)',
    caixaIdAtual: 'CX-01',
  });
  assert.equal(seqP2.segueSequenciaExata, true);
  assert.equal(seqP2.fechamento?.id, 'f-t3-p1');

  // Mesmo se o operador registrar 13/12 Parte 2 com a mesma data do início do turno, segue sequência de 13/12 Parte 1
  const seqP2MesmaData = encontrarFechamentoAnteriorSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-13',
    turnoAtual: 'Turno 3 - Parte 2 (00h - 06h)',
    caixaIdAtual: 'CX-01',
  });
  assert.equal(seqP2MesmaData.segueSequenciaExata, true);
  assert.equal(seqP2MesmaData.fechamento?.id, 'f-t3-p1');

  // Se pular a Parte 2 e tentar abrir 14/12 Turno 1 - Manhã direto, detecta quebra de sequência
  const seqQuebrada = encontrarFechamentoAnteriorSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-14',
    turnoAtual: 'Turno 1 - Manhã (06h - 14h)',
    caixaIdAtual: 'CX-01',
  });
  assert.equal(seqQuebrada.segueSequenciaExata, false);
  assert.equal(seqQuebrada.fechamento?.id, 'f-t3-p1');

  // Ao ativar usarEncerrantesAnteriores=true, herda exatamente 2500 (e ao desativar, zera para entrada manual)
  const comAnterior = sincronizarItensBicosDinamicamente({
    itensAtuais: [],
    bicosAtuais: [bicosDesordenados[2]],
    fechamentos: historico,
    camposEditados: {},
    modoEdicao: false,
    fechamentoAnterior: seqP2.fechamento,
    usarEncerrantesAnteriores: true,
  });
  assert.equal(comAnterior[0].encerranteInicial, 2500);

  const semAnterior = sincronizarItensBicosDinamicamente({
    itensAtuais: comAnterior,
    bicosAtuais: [bicosDesordenados[2]],
    fechamentos: historico,
    camposEditados: {},
    modoEdicao: false,
    fechamentoAnterior: seqP2.fechamento,
    usarEncerrantesAnteriores: false,
  });
  assert.equal(semAnterior[0].encerranteInicial, 0);
});

runTest('Sentido inverso: inicial do fechamento seguinte vira final do anterior (retroativo)', () => {
  const criarFech = (
    id: string,
    data: string,
    turno: string,
    encInicialB1: number,
    encFinalB1: number
  ): FechamentoCaixa => ({
    id,
    postoId: 'posto-matriz-01',
    data,
    turno,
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
        encerranteInicial: encInicialB1,
        encerranteFinal: encFinalB1,
        litrosVendidos: encFinalB1 - encInicialB1,
        precoLitro: 5.89,
        valorTotal: 0,
      },
    ],
    conferidoPor: 'Gerente',
    status: 'CONFERIDO',
    criadoEm: `${data}T12:00:00Z`,
    atualizadoEm: `${data}T12:00:00Z`,
  });

  const historico: FechamentoCaixa[] = [
    criarFech('f-t1', '2026-12-13', 'Turno 1 - Manhã (06h - 14h)', 2000, 2100),
    criarFech('f-t2', '2026-12-13', 'Turno 2 - Tarde (14h - 22h)', 2100, 2350),
    criarFech('f-t3-p1', '2026-12-13', 'Turno 3 - Parte 1 (22h - 00h)', 2350, 2500),
    criarFech('f-t3-p2', '2026-12-14', 'Turno 3 - Parte 2 (00h - 06h)', 2500, 2600),
    criarFech('f-t1-14', '2026-12-14', 'Turno 1 - Manhã (06h - 14h)', 2600, 2800),
  ];

  // Sequência exata nos dois sentidos da virada do Turno 3 e dos turnos do dia
  const segT1 = encontrarFechamentoSeguinteSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-13',
    turnoAtual: 'Turno 1 - Manhã (06h - 14h)',
    caixaIdAtual: 'CX-01',
    excluirFechamentoId: 'f-t1',
  });
  assert.equal(segT1.segueSequenciaExata, true);
  assert.equal(segT1.fechamento?.id, 'f-t2');

  const segP1 = encontrarFechamentoSeguinteSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-13',
    turnoAtual: 'Turno 3 - Parte 1 (22h - 00h)',
    caixaIdAtual: 'CX-01',
    excluirFechamentoId: 'f-t3-p1',
  });
  assert.equal(segP1.segueSequenciaExata, true);
  assert.equal(segP1.fechamento?.id, 'f-t3-p2');

  const segP2 = encontrarFechamentoSeguinteSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-14',
    turnoAtual: 'Turno 3 - Parte 2 (00h - 06h)',
    caixaIdAtual: 'CX-01',
    excluirFechamentoId: 'f-t3-p2',
  });
  assert.equal(segP2.segueSequenciaExata, true);
  assert.equal(segP2.fechamento?.id, 'f-t1-14');

  // Sem fechamento seguinte: nada a reaproveitar
  const semSeguinte = encontrarFechamentoSeguinteSequencia({
    fechamentos: historico,
    dataAtual: '2026-12-14',
    turnoAtual: 'Turno 2 - Tarde (14h - 22h)',
    caixaIdAtual: 'CX-01',
  });
  assert.equal(semSeguinte.fechamento, null);
  assert.equal(semSeguinte.segueSequenciaExata, false);

  // Fora de sequência: T1 sem T2 registrado, só há fechamento mais adiante
  const foraSequencia = encontrarFechamentoSeguinteSequencia({
    fechamentos: [historico[2]],
    dataAtual: '2026-12-13',
    turnoAtual: 'Turno 1 - Manhã (06h - 14h)',
    caixaIdAtual: 'CX-01',
  });
  assert.equal(foraSequencia.segueSequenciaExata, false);
  assert.equal(foraSequencia.fechamento?.id, 'f-t3-p1');

  // Leitura do inicial do seguinte por bico (bico sem leitura retorna 0)
  assert.equal(obterEncerranteInicialDeFechamento(bicosDesordenados[2], historico[1]), 2100);
  assert.equal(obterEncerranteInicialDeFechamento(bicosDesordenados[1], historico[1]), 0);

  // Os dois vizinhos juntos: inicial vem do anterior, final vem do seguinte
  const ambos = sincronizarItensBicosDinamicamente({
    itensAtuais: [],
    bicosAtuais: [bicosDesordenados[2], bicosDesordenados[1]],
    fechamentos: historico,
    camposEditados: {},
    modoEdicao: false,
    fechamentoAnterior: historico[0],
    usarEncerrantesAnteriores: true,
    fechamentoSeguinte: historico[2],
    usarEncerrantesSeguintes: true,
  });
  const b1Ambos = ambos.find((i) => i.bicoId === 'b-1')!;
  assert.equal(b1Ambos.encerranteInicial, 2100);
  assert.equal(b1Ambos.encerranteFinal, 2350);
  assert.equal(b1Ambos.litrosVendidos, 250);
  // Bico 2 sem leitura nos vizinhos: não inventa valor, final acompanha o inicial
  const b2Ambos = ambos.find((i) => i.bicoId === 'b-2')!;
  assert.equal(b2Ambos.encerranteFinal, b2Ambos.encerranteInicial);

  // Valor final digitado manualmente não é sobrescrito pelo seguinte
  const comManual = sincronizarItensBicosDinamicamente({
    itensAtuais: ambos.map((it) =>
      it.bicoId === 'b-1' ? recalcularItemEncerrante({ ...it, encerranteFinal: 2400 }) : it
    ),
    bicosAtuais: [bicosDesordenados[2], bicosDesordenados[1]],
    fechamentos: historico,
    camposEditados: { 'b-1': { encerranteFinal: true } },
    modoEdicao: false,
    fechamentoAnterior: historico[0],
    usarEncerrantesAnteriores: true,
    fechamentoSeguinte: historico[2],
    usarEncerrantesSeguintes: true,
  });
  assert.equal(comManual.find((i) => i.bicoId === 'b-1')!.encerranteFinal, 2400);

  // Desativar a opção do seguinte: final volta a acompanhar o inicial
  const semSeguinteSync = sincronizarItensBicosDinamicamente({
    itensAtuais: ambos,
    bicosAtuais: [bicosDesordenados[2], bicosDesordenados[1]],
    fechamentos: historico,
    camposEditados: {},
    modoEdicao: false,
    fechamentoAnterior: historico[0],
    usarEncerrantesAnteriores: true,
    fechamentoSeguinte: historico[2],
    usarEncerrantesSeguintes: false,
  });
  const b1Sem = semSeguinteSync.find((i) => i.bicoId === 'b-1')!;
  assert.equal(b1Sem.encerranteInicial, 2100);
  assert.equal(b1Sem.encerranteFinal, 2100);
});

console.log(`\nResultado: ${aprovados}/${total} testes aprovados.`);
if (aprovados !== total) {
  process.exit(1);
}
