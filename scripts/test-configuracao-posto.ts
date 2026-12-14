/**
 * SUÍTE DE TESTES — CONFIGURAÇÃO DO POSTO, TANQUES, BICOS, DIAGRAMA E ACESSOS
 *
 * Valida regras de negócio, integridade de vínculos, mascaramento de senhas
 * e ausência de credenciais fictícias no código-fonte.
 */

import fs from 'fs';
import path from 'path';
import assert from 'node:assert/strict';
import {
  agruparDiagramaPista,
  bicoTemCombustivelDivergenteDoTanque,
  isUsuarioGestorPosto,
  mascararSenha,
  validarAcessoPostoInput,
  validarBicoInput,
  validarPerfilPostoInput,
  validarTanqueInput,
  verificarExclusaoTanque,
} from '../src/utils/postoConfigValidation';
import {
  formatarErroFirestorePtBr,
  isFirestorePermissionDenied,
} from '../src/repositories/firestoreRepository';
import { Bico, Tanque } from '../src/types';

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

const tanquesBase: Tanque[] = [
  {
    id: 'tq-1',
    postoId: 'posto-matriz-01',
    codigo: 'TQ-01',
    produto: 'Gasolina Comum',
    capacidadeNominal: 30000,
    capacidadeOperacional: 28500,
    nivelAtualLitros: 18000,
    unidade: 'Litros',
    formato: 'CILINDRICO_HORIZONTAL',
    ativo: true,
    tabelaRegua: [],
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tq-2',
    postoId: 'posto-matriz-01',
    codigo: 'TQ-02',
    produto: 'Diesel S10',
    capacidadeNominal: 20000,
    capacidadeOperacional: 19000,
    unidade: 'Litros',
    formato: 'CILINDRICO_HORIZONTAL',
    ativo: true,
    tabelaRegua: [],
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
];

const bicosBase: Bico[] = [
  {
    id: 'bico-1',
    postoId: 'posto-matriz-01',
    numero: 1,
    bomba: 'Bomba 01',
    tanqueId: 'tq-1',
    tanqueCodigo: 'TQ-01',
    produto: 'Gasolina Comum',
    lado: 'A',
    status: 'ATIVO',
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
  {
    id: 'bico-2',
    postoId: 'posto-matriz-01',
    numero: 2,
    bomba: 'Bomba 01',
    tanqueId: 'tq-2',
    tanqueCodigo: 'TQ-02',
    produto: 'Diesel S10',
    lado: 'B',
    status: 'ATIVO',
    criadoEm: '2026-01-01T00:00:00Z',
    atualizadoEm: '2026-01-01T00:00:00Z',
  },
];

runTest('Perfil do posto exige nome válido com mínimo de 2 caracteres', () => {
  assert.equal(validarPerfilPostoInput(' ').valido, false);
  assert.equal(validarPerfilPostoInput('A').valido, false);
  assert.equal(validarPerfilPostoInput('Posto Horizonte').valido, true);
});

runTest('Tanque impede código duplicado, capacidade inválida e nível acima da capacidade nominal', () => {
  assert.equal(
    validarTanqueInput(
      {
        codigo: 'tq-01',
        produto: 'Gasolina Comum',
        capacidadeNominal: 15000,
        capacidadeOperacional: 14000,
      },
      tanquesBase
    ).valido,
    false
  );

  assert.equal(
    validarTanqueInput(
      {
        codigo: 'TQ-03',
        produto: 'Etanol Hidratado',
        capacidadeNominal: 15000,
        capacidadeOperacional: 16000,
      },
      tanquesBase
    ).valido,
    false
  );

  assert.equal(
    validarTanqueInput(
      {
        codigo: 'TQ-03',
        produto: 'Etanol Hidratado',
        capacidadeNominal: 15000,
        capacidadeOperacional: 14250,
        nivelAtualLitros: 15500,
      },
      tanquesBase
    ).valido,
    false
  );

  assert.equal(
    validarTanqueInput(
      {
        codigo: 'TQ-03',
        produto: 'Etanol Hidratado',
        capacidadeNominal: 15000,
        capacidadeOperacional: 14250,
        nivelAtualLitros: 9500,
      },
      tanquesBase
    ).valido,
    true
  );
});

runTest('Bloqueia exclusão de tanque enquanto houver bicos vinculados', () => {
  const bloqueado = verificarExclusaoTanque(tanquesBase[0], bicosBase);
  assert.equal(bloqueado.valido, false);
  assert.equal(bloqueado.bicosVinculados.length, 1);

  const tanqueSemBico: Tanque = {
    ...tanquesBase[0],
    id: 'tq-99',
    codigo: 'TQ-99',
  };
  const permitido = verificarExclusaoTanque(tanqueSemBico, bicosBase);
  assert.equal(permitido.valido, true);
});

runTest('Bico valida número único e exige tanque existente', () => {
  assert.equal(
    validarBicoInput(
      {
        numero: 1,
        bomba: 'Bomba 02',
        lado: 'A',
        tanqueId: 'tq-1',
        produto: 'Gasolina Comum',
      },
      bicosBase,
      tanquesBase
    ).valido,
    false
  );

  assert.equal(
    validarBicoInput(
      {
        numero: 3,
        bomba: 'Bomba 02',
        lado: 'A',
        tanqueId: 'tq-inexistente',
        produto: 'Gasolina Comum',
      },
      bicosBase,
      tanquesBase
    ).valido,
    false
  );

  assert.equal(
    validarBicoInput(
      {
        numero: 3,
        bomba: 'Bomba 02',
        lado: 'A',
        tanqueId: 'tq-1',
        produto: 'Gasolina Comum',
      },
      bicosBase,
      tanquesBase
    ).valido,
    true
  );
});

runTest('Diagrama deriva bombas, Lado A/B e conexões com tanques corretamente', () => {
  const diagrama = agruparDiagramaPista(bicosBase, tanquesBase);
  assert.equal(diagrama.bombas.length, 1);
  assert.equal(diagrama.bombas[0].nomeBomba, 'Bomba 01');
  assert.equal(diagrama.bombas[0].ladoA.length, 1);
  assert.equal(diagrama.bombas[0].ladoB.length, 1);
  assert.equal(diagrama.bombas[0].tanquesConectados.length, 2);
  assert.equal(diagrama.bicosSemTanqueValido.length, 0);
  assert.equal(diagrama.tanquesResumo[0].nivelReferenciaLitros, 18000);
});

runTest('Controle de acesso liberado para todos os papéis autenticados e mascaramento de senhas do posto', () => {
  assert.equal(isUsuarioGestorPosto('OPERADOR'), true);
  assert.equal(isUsuarioGestorPosto('SUPERVISOR'), true);
  assert.equal(isUsuarioGestorPosto('GERENTE'), true);
  assert.equal(isUsuarioGestorPosto('gerente'), true);
  assert.equal(isUsuarioGestorPosto(' GERENTE '), true);
  assert.equal(isUsuarioGestorPosto('ADMINISTRADOR'), true);
  assert.equal(isUsuarioGestorPosto('administrador'), true);
  assert.equal(isUsuarioGestorPosto('MASTER'), true);
  assert.equal(isUsuarioGestorPosto(''), false);
  assert.equal(isUsuarioGestorPosto(undefined), false);

  assert.equal(mascararSenha('qualquer-valor'), '••••••••');
  assert.equal(mascararSenha(''), '—');

  assert.equal(validarAcessoPostoInput('Sistema ERP', 'abc', '').valido, false);
  assert.equal(validarAcessoPostoInput('Sistema ERP', 'abc', 'OPERADOR').valido, true);
  assert.equal(validarAcessoPostoInput('Sistema ERP', ' ', 'GERENTE').valido, false);
  assert.equal(validarAcessoPostoInput('Sistema ERP', 'segredo', 'GERENTE').valido, true);
  assert.equal(validarAcessoPostoInput('Sistema ERP', 'segredo', 'gerente').valido, true);
});

runTest('ConfiguracaoPostoView não envia senhas para auditoria, SyncContext ou console.log', () => {
  const viewPath = path.resolve(process.cwd(), 'src/features/configuracao/ConfiguracaoPostoView.tsx');
  const content = fs.readFileSync(viewPath, 'utf-8');

  assert.equal(content.includes('console.log'), false);
  assert.equal(content.includes('localStorage'), false);
  assert.equal(content.includes('window.alert'), false);
  assert.equal(content.includes('{ sistema: registro.sistema, possuiLogin: Boolean(registro.login) }'), true);
});

runTest('Navegação simplificada expõe Configuração do Posto no menu lateral e no Mais mobile sem duplicar barra superior', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  assert.equal(appContent.includes("id: 'configuracao'"), true);
  assert.equal(appContent.includes("label: 'Configuração do Posto'"), true);
  assert.equal(appContent.includes('aria-label="Navegação inferior"'), true);
  assert.equal(appContent.includes('Mais módulos'), true);
  assert.equal(appContent.includes('aria-label="Barra superior de abas"'), false);
  assert.equal(appContent.includes("activeTab === 'configuracao'"), true);
  assert.equal(appContent.includes('<ConfiguracaoPostoView'), true);
  assert.equal(appContent.includes('carregandoEstrutura={carregandoEstrutura}'), true);
});

runTest('Detecta divergência entre combustível do bico e combustível do tanque sem alterar dados existentes', () => {
  assert.equal(bicoTemCombustivelDivergenteDoTanque('Etanol', tanquesBase[0]), true);
  assert.equal(bicoTemCombustivelDivergenteDoTanque('Diesel S500', tanquesBase[1]), true);
  assert.equal(bicoTemCombustivelDivergenteDoTanque('Gasolina Comum', tanquesBase[0]), false);

  const tanqueEtanol: Tanque = {
    ...tanquesBase[0],
    id: 'tq-etanol',
    codigo: 'TQ-03',
    produto: 'Etanol Hidratado',
  };
  assert.equal(bicoTemCombustivelDivergenteDoTanque('Etanol', tanqueEtanol), false);
  assert.equal(bicoTemCombustivelDivergenteDoTanque('Etanol Hidratado', tanqueEtanol), false);
  assert.equal(bicoTemCombustivelDivergenteDoTanque('Etanol', undefined), false);

  const bicosComDivergencia: Bico[] = [
    ...bicosBase,
    {
      id: 'bico-div',
      postoId: 'posto-matriz-01',
      numero: 3,
      bomba: 'Bomba 02',
      tanqueId: 'tq-1',
      tanqueCodigo: 'TQ-01',
      produto: 'Etanol',
      lado: 'A',
      status: 'ATIVO',
      criadoEm: '2026-01-01T00:00:00Z',
      atualizadoEm: '2026-01-01T00:00:00Z',
    },
  ];
  const diagrama = agruparDiagramaPista(bicosComDivergencia, tanquesBase);
  assert.equal(diagrama.bicosComDivergenciaCombustivel.length, 1);
  assert.equal(diagrama.bicosComDivergenciaCombustivel[0].id, 'bico-div');
});

runTest('Tratamento de erro Firestore identifica permission-denied e gera mensagem clara sem expor senha', () => {
  const errPerm = { code: 'permission-denied', message: 'Missing or insufficient permissions.' };
  assert.equal(isFirestorePermissionDenied(errPerm), true);
  assert.equal(isFirestorePermissionDenied(new Error('network error')), false);

  const msgLeitura = formatarErroFirestorePtBr(errPerm, 'acessosPosto-leitura');
  assert.equal(msgLeitura.includes('permission-denied'), true);
  assert.equal(msgLeitura.includes('firestore.rules'), true);

  const msgEscrita = formatarErroFirestorePtBr(
    new Error('permission-denied ao salvar senhaSuperSecreta123'),
    'acessosPosto-escrita'
  );
  assert.equal(msgEscrita.includes('senhaSuperSecreta123'), false);
  assert.equal(msgEscrita.includes('firestore.rules'), true);
});

runTest('Listeners e UI de Configuração usam fluxo por passos, loading e tratamento de erros/timeout', () => {
  const viewContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/configuracao/ConfiguracaoPostoView.tsx'),
    'utf-8'
  );
  const diagramContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/configuracao/DiagramaPostoPista.tsx'),
    'utf-8'
  );
  const aferDiagramContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/afericoes/DiagramaBombaCombustivel.tsx'),
    'utf-8'
  );
  const repoContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/repositories/firestoreRepository.ts'),
    'utf-8'
  );

  assert.equal(viewContent.includes('window.setTimeout'), true);
  assert.equal(viewContent.includes('Tentar novamente'), true);
  assert.equal(viewContent.includes('Combustível diferente do tanque'), true);
  assert.equal(viewContent.includes('Voltar e corrigir'), true);
  assert.equal(viewContent.includes('Anterior ('), true);
  assert.equal(viewContent.includes('Próximo ('), true);
  assert.equal(viewContent.includes('carregandoEstrutura'), true);
  assert.equal(viewContent.includes('erroEstrutura'), true);
  assert.equal(diagramContent.includes('Combustível diferente do tanque'), true);
  assert.equal(diagramContent.includes('→'), true);
  assert.equal(aferDiagramContent.includes('Combustível diferente do tanque'), true);

  // subscribe() nunca deve chamar handleFirestoreError (que lança exceção assíncrona não capturada)
  const inicioSub1 = repoContent.indexOf('subscribe(');
  const fimSub1 = repoContent.indexOf('export class PostoPerfilRepository');
  const trechoSubscribe1 = repoContent.slice(inicioSub1, fimSub1);
  const inicioSub2 = repoContent.indexOf('subscribe(', fimSub1);
  const trechoSubscribe2 = repoContent.slice(inicioSub2);

  assert.equal(trechoSubscribe1.includes('handleFirestoreError('), false);
  assert.equal(trechoSubscribe2.includes('handleFirestoreError('), false);
});

console.log(`\nResultado: ${aprovados}/${total} testes aprovados.`);
if (aprovados !== total) {
  process.exit(1);
}
