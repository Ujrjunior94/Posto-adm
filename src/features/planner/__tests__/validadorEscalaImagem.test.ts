/**
 * SUÍTE DE TESTES DO VALIDADOR E MÓDULOS DE ESCALA (MEU POSTO 2.0)
 * Regras 27/28 + Importação por Foto + Modalidades 5x2/12x36 + Cobertura por Ala
 */

import {
  resolveEmployee,
  resolveShift,
  resolveDay,
  validateRecord,
  processarLeituraBrutaParaValidacao,
  executarSuiteDeTestesValidador,
  TURNOS_PADRAO_POSTO,
  RespostaBrutaIA,
  salvarSnapshotImportacao,
  obterUltimoSnapshotImportacao,
  desfazerUltimaImportacao,
} from '../importadorEscalaImagemService';
import { validarArquivoImagemEscala } from '../imagemEscalaUtils';
import { gerarEscala12x36, gerarEscala5x2 } from '../geradorEscalaPosto';
import {
  analisarConflitosEscala,
  validarRegistrosRevisaoImportacao,
} from '../detectorConflitosEscala';
import {
  montarMensagemEscalaIndividual,
  construirLinkWhatsApp,
  construirLinkEmail,
} from '../envioEscalaService';
import { Escala, Funcionario } from '../../../types';
import { montarRespostaBrutaFotoDezembro2026 } from './fixtureEscalaDezembro2026';

export function runAllScaleValidatorTests(): boolean {
  const testResults = executarSuiteDeTestesValidador();
  console.log('=== RESULTADO DA SUÍTE DE TESTES DO VALIDADOR DE ESCALA (POSTO ADM) ===');
  testResults.forEach((t) => {
    console.log(`[${t.passou ? '✓ PASSOU' : '✗ FALHOU'}] ${t.descricao} -> ${t.detalhe}`);
  });
  const allPassed = testResults.every((t) => t.passou);
  console.log(
    `Resultado Geral Validador Base: ${allPassed ? 'TODOS OS 13 TESTES PASSARAM COM SUCESSO' : 'EXISTEM FALHAS'}`
  );
  return allPassed;
}

export async function runFullEscalaSuite(): Promise<{
  passed: number;
  failed: number;
  details: Array<{ name: string; ok: boolean; info: string }>;
}> {
  const details: Array<{ name: string; ok: boolean; info: string }> = [];
  const assert = (name: string, cond: boolean, info = '') => {
    details.push({ name, ok: Boolean(cond), info });
  };

  // 1. Validador base (13 testes incluindo Regra 28)
  const baseResults = executarSuiteDeTestesValidador();
  baseResults.forEach((r) => assert(`Base/${r.descricao}`, r.passou, r.detalhe));

  // 2. Validação de arquivo de foto (JPG, PNG, WEBP, tamanho e rejeições)
  assert(
    'Imagem/Aceita JPG válido',
    validarArquivoImagemEscala({ name: 'escala.jpg', type: 'image/jpeg', size: 1024 * 500 }).valid
  );
  assert(
    'Imagem/Aceita PNG válido',
    validarArquivoImagemEscala({ name: 'escala.png', type: 'image/png', size: 2048 }).valid
  );
  assert(
    'Imagem/Aceita WEBP válido',
    validarArquivoImagemEscala({ name: 'escala.webp', type: 'image/webp', size: 4096 }).valid
  );
  assert(
    'Imagem/Rejeita arquivo nulo',
    !validarArquivoImagemEscala(null).valid
  );
  assert(
    'Imagem/Rejeita arquivo vazio (0 bytes)',
    !validarArquivoImagemEscala({ name: 'vazio.jpg', type: 'image/jpeg', size: 0 }).valid
  );
  assert(
    'Imagem/Rejeita arquivo > 12MB',
    !validarArquivoImagemEscala({ name: 'grande.jpg', type: 'image/jpeg', size: 13 * 1024 * 1024 }).valid
  );
  assert(
    'Imagem/Rejeita formato não aceito (PDF/GIF)',
    !validarArquivoImagemEscala({ name: 'doc.pdf', type: 'application/pdf', size: 1024 }).valid &&
      !validarArquivoImagemEscala({ name: 'anim.gif', type: 'image/gif', size: 1024 }).valid
  );

  // 3. Montar 22 funcionários reais para 12x36
  const equipe22: Funcionario[] = Array.from({ length: 22 }, (_, i) => ({
    id: `f-${i + 1}`,
    postoId: 'posto-teste',
    nome: `Colaborador ${String(i + 1).padStart(2, '0')}`,
    cpf: `000.000.000-${String(i).padStart(2, '0')}`,
    matricula: `M${i + 1}`,
    telefone: '48999998888',
    cargo: 'Frentista',
    funcao: 'Frentista',
    setor: 'Pista',
    turnoPreferencial: 'Turno 1 - Manhã (06h - 14h)',
    status: 'ATIVO',
    dataAdmissao: '2025-01-01',
    criadoEm: '2025-01-01',
    atualizadoEm: '2025-01-01',
  }));

  // 3a. 12x36 padrão (10h-22h = 2G + 1D)
  const res12Padrao = gerarEscala12x36({
    anoMes: '2026-10',
    funcionarios: equipe22,
    inverterReforco10_22: false,
  });
  const dia1Impar = res12Padrao.escalas.filter((e) => e.data === '2026-10-01' && e.status === 'TRABALHO');
  const dia2Par = res12Padrao.escalas.filter((e) => e.data === '2026-10-02' && e.status === 'TRABALHO');
  const reforcoPadraoDia1 = dia1Impar.filter((e) => e.horarioInicio === '10:00' && e.horarioFim === '22:00');

  assert(
    '12x36 Padrão/22 alocados (11 Ímpar + 11 Par)',
    res12Padrao.totalFuncionariosEscalados === 22 &&
      res12Padrao.totalImpar === 11 &&
      res12Padrao.totalPar === 11 &&
      dia1Impar.length === 11 &&
      dia2Par.length === 11,
    `Ímpar=${res12Padrao.totalImpar}, Par=${res12Padrao.totalPar}`
  );
  assert(
    '12x36 Padrão/Reforço 10h-22h = 2 Gasolina + 1 Diesel',
    reforcoPadraoDia1.filter((e) => e.ala === 'GASOLINA').length === 2 &&
      reforcoPadraoDia1.filter((e) => e.ala === 'DIESEL').length === 1,
    `G=${reforcoPadraoDia1.filter((e) => e.ala === 'GASOLINA').length}, D=${reforcoPadraoDia1.filter((e) => e.ala === 'DIESEL').length}`
  );

  // Simular plantão 18h-06h do último dia do mês anterior (2026-09-30, dia par) para cobrir madrugada de 01/10
  const mesAnteriorVirada: Escala[] = res12Padrao.escalas
    .filter((e) => e.data === '2026-10-02' && e.status === 'TRABALHO' && e.horarioInicio === '18:00')
    .map((e) => ({ ...e, id: `prev-${e.funcionarioId}`, data: '2026-09-30' }));

  const aud12Padrao = analisarConflitosEscala({
    funcionarios: equipe22,
    escalas: [...mesAnteriorVirada, ...res12Padrao.escalas],
    anoMes: '2026-10',
  });
  assert(
    '12x36 Padrão/Cobertura >= 2 por ala em todas as 24h (sem alertas)',
    aud12Padrao.estatisticas.faltaCoberturaAlas === 0 &&
      aud12Padrao.estatisticas.sobreposicoes === 0 &&
      aud12Padrao.estatisticas.horariosInvalidos === 0,
    `AlertasAlas=${aud12Padrao.estatisticas.faltaCoberturaAlas}`
  );

  // 3b. 12x36 com inversão de reforço (10h-22h = 1G + 2D)
  const res12Inv = gerarEscala12x36({
    anoMes: '2026-10',
    funcionarios: equipe22,
    inverterReforco10_22: true,
  });
  const reforcoInvDia1 = res12Inv.escalas.filter(
    (e) => e.data === '2026-10-01' && e.status === 'TRABALHO' && e.horarioInicio === '10:00'
  );
  assert(
    '12x36 Invertido/Reforço 10h-22h = 1 Gasolina + 2 Diesel',
    reforcoInvDia1.filter((e) => e.ala === 'GASOLINA').length === 1 &&
      reforcoInvDia1.filter((e) => e.ala === 'DIESEL').length === 2,
    `G=${reforcoInvDia1.filter((e) => e.ala === 'GASOLINA').length}, D=${reforcoInvDia1.filter((e) => e.ala === 'DIESEL').length}`
  );

  // 3c. Equipe menor que 22: NÃO inventar colaboradores fictícios
  const equipe8 = equipe22.slice(0, 8);
  const res12Menor = gerarEscala12x36({ anoMes: '2026-10', funcionarios: equipe8 });
  assert(
    '12x36 Equipe < 22/Não inventa funcionários fictícios e emite aviso',
    res12Menor.totalFuncionariosEscalados === 8 && res12Menor.avisos.length > 0,
    `Escalados=${res12Menor.totalFuncionariosEscalados}`
  );

  // 4. Auditoria hora a hora: remover noturno 18h-06h do dia 01 e validar alerta de madrugada no dia 02
  const escalasSemNoturnoDia1 = [...mesAnteriorVirada, ...res12Padrao.escalas].filter(
    (e) => !(e.data === '2026-10-01' && e.horarioInicio === '18:00')
  );
  const audSemNoturno = analisarConflitosEscala({
    funcionarios: equipe22,
    escalas: escalasSemNoturnoDia1,
    anoMes: '2026-10',
  });
  assert(
    'Auditoria 24h/Detecta falta de cobertura < 2 na virada 18h-06h (Dia 01 e Dia 02 madrugada)',
    (audSemNoturno.coberturaHorariaPorDia[2]?.horasCriticasGasolina || []).includes(2) &&
      (audSemNoturno.coberturaHorariaPorDia[2]?.horasCriticasDiesel || []).includes(2),
    `HorasCriticasDia2Gas=${audSemNoturno.coberturaHorariaPorDia[2]?.horasCriticasGasolina.join(',')}`
  );

  // 5. Escala 5x2: 5 trabalho + 2 folgas consecutivas (Sáb/Dom)
  const res52 = gerarEscala5x2({
    anoMes: '2026-10',
    funcionarios: equipe22.slice(0, 4),
    padraoFolgas: 'SAB_DOM',
    horarioPadrao: '06:00-14:00',
  });
  const dia03Sab = res52.escalas.filter((e) => e.data === '2026-10-03'); // 2026-10-03 é sábado
  const dia04Dom = res52.escalas.filter((e) => e.data === '2026-10-04'); // domingo
  assert(
    '5x2/Sábado e Domingo marcados como FOLGA',
    dia03Sab.every((e) => e.status === 'FOLGA') && dia04Dom.every((e) => e.status === 'FOLGA'),
    `Sab=${dia03Sab.length} folgas, Dom=${dia04Dom.length} folgas`
  );

  // 6. OCR foto ilegível + campos incertos + validação de revisão
  const leituraIlegivel = processarLeituraBrutaParaValidacao(
    {
      qualidade: {
        ilegivel: true,
        motivoIlegibilidade: 'Foto desfocada com sombra',
        orientacaoNovaFoto: 'Tire nova foto com luz uniforme',
        confiancaGeral: 0.15,
      },
      registrosExtraidos: [],
    },
    equipe22,
    TURNOS_PADRAO_POSTO,
    10,
    2026
  );
  assert(
    'OCR/Foto ilegível retorna zero registros sem inventar dados',
    Boolean(leituraIlegivel.qualidade?.ilegivel) && leituraIlegivel.records.length === 0
  );

  const leituraComIncerteza = processarLeituraBrutaParaValidacao(
    {
      qualidade: { ilegivel: false, confiancaGeral: 0.72 },
      registrosExtraidos: [
        {
          nomeFuncionario: 'Colaborador 01',
          dia: 5,
          horarioInicio: '06:00',
          horarioFim: '18:00',
          isFolga: false,
          turma: 'IMPAR',
          ala: 'GASOLINA',
          confiancaNome: 0.95,
          confiancaDia: 0.95,
          confiancaHorario: 0.6, // abaixo de 0.78 -> deve marcar para verificação
          confiancaTurma: 0.9,
          confiancaAla: 0.9,
        },
        {
          nomeFuncionario: 'Colaborador 01',
          dia: 5,
          horarioInicio: '10:00',
          horarioFim: '22:00',
          isFolga: false,
          turma: 'IMPAR',
          ala: 'GASOLINA',
          confiancaNome: 0.95,
          confiancaDia: 0.95,
          confiancaHorario: 0.95,
          confiancaTurma: 0.95,
          confiancaAla: 0.95,
        },
      ],
    },
    equipe22,
    TURNOS_PADRAO_POSTO,
    10,
    2026
  );
  assert(
    'Revisão/Campo com baixa confiança entra em camposIncertos e status REVISAO',
    leituraComIncerteza.records[0]?.camposIncertos?.includes('horario') === true &&
      leituraComIncerteza.records[0]?.status === 'REVISAO'
  );

  const valRevisaoDuplicada = validarRegistrosRevisaoImportacao({
    registros: leituraComIncerteza.records,
    funcionarios: equipe22,
    anoMes: '2026-10',
  });
  assert(
    'Revisão/Bloqueia duplicidade no mesmo dia e sobreposição de horário',
    valRevisaoDuplicada.possuiErrosBloqueantes &&
      valRevisaoDuplicada.nomesDuplicadosNoMesmoDia.length === 1 &&
      valRevisaoDuplicada.sobreposicoesIds.length > 0
  );

  // 6b. Contrato exato de saída de processarEscalaOcrComGeminiServer (nomeOriginal, rawShiftText, data, dicasMelhoriaFoto)
  const leituraContratoGeminiServer = processarLeituraBrutaParaValidacao(
    {
      qualidade: {
        qualidadeImagem: 'BAIXA',
        orientacaoDetectada: 90,
        ilegivel: false,
        motivoIlegibilidade: null,
        dicasMelhoriaFoto: ['Evite sombra na coluna da direita', 'Enquadre a tabela de frente'],
      },
      registrosExtraidos: [
        {
          nomeOriginal: 'Colaborador 02',
          dia: null,
          data: '2026-10-12',
          horarioInicio: '07:00',
          horarioFim: '15:00',
          isFolga: false,
          turma: 'PAR',
          ala: 'DIESEL',
          rawShiftText: '07h-15h',
          confiancaNome: 0.94,
          confiancaDia: 0.91,
          confiancaHorario: 0.85,
          confiancaTurma: 0.65, // baixa -> entra em camposIncertos ('turma')
          confiancaAla: 0.92,
          confiancaGeral: 0.85,
        },
      ],
    },
    equipe22,
    TURNOS_PADRAO_POSTO,
    10,
    2026
  );
  const regGemini = leituraContratoGeminiServer.records[0];
  assert(
    'Contrato GeminiServer/Mapeia nomeOriginal, data, rawShiftText, horario HH:MM e dicasMelhoriaFoto',
    Boolean(regGemini) &&
      regGemini.employeeId === 'f-2' &&
      regGemini.day === 12 &&
      regGemini.horarioInicio === '07:00' &&
      regGemini.horarioFim === '15:00' &&
      regGemini.turma === 'PAR' &&
      regGemini.ala === 'DIESEL' &&
      regGemini.status === 'REVISAO' &&
      regGemini.camposIncertos?.includes('turma') === true &&
      regGemini.camposIncertos?.includes('horario') === true &&
      Boolean(leituraContratoGeminiServer.qualidade?.orientacaoNovaFoto?.includes('Evite sombra')),
    `emp=${regGemini?.employeeId}, day=${regGemini?.day}, incertos=${regGemini?.camposIncertos?.join(',')}`
  );

  // 7. Envio individual (WhatsApp & E-mail)
  const msgInd = montarMensagemEscalaIndividual({
    funcionario: { ...equipe22[0], ala: 'GASOLINA', turma: 'IMPAR' },
    escalasMes: res12Padrao.escalas,
    anoMes: '2026-10',
  });
  const waLink = construirLinkWhatsApp('(48) 99999-8888', msgInd);
  const mailLink = construirLinkEmail({
    email: 'colab@posto.com',
    funcionarioNome: equipe22[0].nome,
    anoMes: '2026-10',
    mensagem: msgInd,
  });
  assert(
    'Envio Individual/Gera mensagem PT-BR, link WhatsApp 55+DDD e mailto válidos',
    msgInd.includes('ESCALA DE TRABALHO') &&
      Boolean(waLink?.startsWith('https://wa.me/5548999998888?text=')) &&
      mailLink.startsWith('mailto:colab%40posto.com?subject=')
  );

  // 8. Snapshot e Desfazer (round-trip completo em repositório em memória)
  const store = new Map<string, Escala>([
    [
      'orig-1',
      {
        id: 'orig-1',
        postoId: 'posto-teste',
        funcionarioId: 'f-1',
        funcionarioNome: 'Colaborador 01',
        data: '2026-10-01',
        turno: 'T1',
        horarioInicio: '06:00',
        horarioFim: '14:00',
        status: 'TRABALHO',
        criadoEm: '2026-10-01',
        atualizadoEm: '2026-10-01',
      },
    ],
  ]);
  const repoMock: any = {
    delete: async (_postoId: string, id: string) => {
      store.delete(id);
    },
    saveBatch: async (_postoId: string, items: Escala[]) => {
      items.forEach((it) => store.set(it.id, it));
    },
  };
  const anterior = store.get('orig-1')!;
  salvarSnapshotImportacao('posto-teste', '2026-10', [anterior], ['novo-2']);
  store.set('orig-1', { ...anterior, horarioInicio: '10:00', horarioFim: '22:00' });
  store.set('novo-2', { ...anterior, id: 'novo-2', data: '2026-10-02' });

  const undoRes = await desfazerUltimaImportacao('posto-teste', repoMock);
  assert(
    'Desfazer/Restaura registro anterior e remove novo sem perder dados',
    undoRes.success &&
      store.get('orig-1')?.horarioInicio === '06:00' &&
      !store.has('novo-2') &&
      obterUltimoSnapshotImportacao() === null
  );


  // 9. Foto real dezembro/2026 (fixture transcrita): normalização da grade inteira
  const equipeFoto: Funcionario[] = ['Dean', 'Lucas', 'João', 'Antônio', 'Robson', 'Eduardo', 'Rogério', 'Eloy'].map(
    (nome, i) => ({
      id: `eq-${i + 1}`,
      postoId: 'posto-teste',
      nome,
      cpf: '',
      matricula: `${i + 1}`,
      telefone: '',
      cargo: 'Frentista',
      funcao: 'Frentista',
      setor: 'Pista',
      turnoPreferencial: 'Turno 1 - Manhã (06h - 14h)',
      status: 'ATIVO',
      dataAdmissao: '2025-01-01',
      criadoEm: '2025-01-01',
      atualizadoEm: '2025-01-01',
    })
  );
  const fotoDez = processarLeituraBrutaParaValidacao(
    montarRespostaBrutaFotoDezembro2026(),
    equipeFoto,
    TURNOS_PADRAO_POSTO,
    12,
    2026
  );
  const porSigla = (sigla: string) => fotoDez.records.filter((r) => r.shiftSigla === sigla).length;
  assert('FotoDez/248 células (31 dias x 8 funcionários), todas vinculadas', fotoDez.records.length === 248 && fotoDez.records.every((r) => r.employeeId), `total=${fotoDez.records.length}`);
  assert('FotoDez/ROBSOM da foto casa com Robson cadastrado', fotoDez.records.filter((r) => r.employeeName === 'Robson').length === 31);
  assert('FotoDez/FÉRIAS do Eloy dias 01-03 como estado distinto', fotoDez.records.filter((r) => r.shiftId === 'FERIAS').length === 3 && fotoDez.records.filter((r) => r.shiftId === 'FERIAS').every((r) => r.employeeName === 'Eloy' && !r.isFolga));
  assert('FotoDez/7 FOLGA* como folga compensatória distinta', fotoDez.records.filter((r) => r.shiftId === 'FOLGA_COMPENSATORIA').length === 7 && fotoDez.records.filter((r) => r.shiftId === 'FOLGA_COMPENSATORIA').every((r) => r.folgaComAsterisco && r.shiftName === 'Folga compensatória'));
  assert('FotoDez/T3 e HOR. reconhecidos (legenda antiga) com horários oficiais atuais 5x2 42h', porSigla('T3') > 0 && fotoDez.records.filter((r) => r.shiftSigla === 'T3').every((r) => r.horarioInicio === '22:00' && r.horarioFim === '07:24') && porSigla('HOR') === 9 && fotoDez.records.filter((r) => r.shiftSigla === 'HOR').every((r) => r.horarioInicio === '09:00' && r.horarioFim === '18:24'), `T3=${porSigla('T3')} HOR=${porSigla('HOR')}`);
  assert('FotoDez/dia da semana e mês conferem (sem alerta)', fotoDez.records.every((r) => !r.alertaData) && (fotoDez.avisosDocumento || []).length === 0);
  assert('FotoDez/sem duplicados e prontos para revisão', fotoDez.totalProntosParaImportar === 248, `prontos=${fotoDez.totalProntosParaImportar} revisao=${fotoDez.totalRevisao}`);

  const passed = details.filter((d) => d.ok).length;
  const failed = details.filter((d) => !d.ok).length;
  return { passed, failed, details };
}
