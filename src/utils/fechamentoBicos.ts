import { Bico, FechamentoCaixa, ItemEncerranteBico } from '../types';
import { calcularPrecoEfetivoBico } from './pricing';

/**
 * Ordena bicos de abastecimento em ordem crescente pelo número do bico
 * (com desempate natural por bomba, lado e id).
 */
export function ordenarBicosCrescente(bicos: Bico[]): Bico[] {
  return [...(bicos || [])].sort((a, b) => {
    const numA = Number(a.numero);
    const numB = Number(b.numero);
    const validA = Number.isFinite(numA) ? numA : Number.MAX_SAFE_INTEGER;
    const validB = Number.isFinite(numB) ? numB : Number.MAX_SAFE_INTEGER;
    if (validA !== validB) return validA - validB;

    const bombaCmp = String(a.bomba || '').localeCompare(String(b.bomba || ''), 'pt-BR', {
      numeric: true,
    });
    if (bombaCmp !== 0) return bombaCmp;

    const ladoCmp = String(a.lado || '').localeCompare(String(b.lado || ''), 'pt-BR');
    if (ladoCmp !== 0) return ladoCmp;

    return String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR');
  });
}

/**
 * Ordena itens de encerrante por bico em ordem crescente pelo número do bico.
 */
export function ordenarEncerrantesBicosCrescente(
  itens: ItemEncerranteBico[]
): ItemEncerranteBico[] {
  return [...(itens || [])].sort((a, b) => {
    const numA = Number(a.numeroBico);
    const numB = Number(b.numeroBico);
    const validA = Number.isFinite(numA) ? numA : Number.MAX_SAFE_INTEGER;
    const validB = Number.isFinite(numB) ? numB : Number.MAX_SAFE_INTEGER;
    if (validA !== validB) return validA - validB;

    const bombaCmp = String(a.bomba || '').localeCompare(String(b.bomba || ''), 'pt-BR', {
      numeric: true,
    });
    if (bombaCmp !== 0) return bombaCmp;

    const ladoCmp = String(a.lado || '').localeCompare(String(b.lado || ''), 'pt-BR');
    if (ladoCmp !== 0) return ladoCmp;

    return String(a.bicoId || '').localeCompare(String(b.bicoId || ''), 'pt-BR');
  });
}

/**
 * Ordena fechamentos de caixa do mais recente para o mais antigo.
 */
export function ordenarFechamentosMaisRecentes(fechamentos: FechamentoCaixa[]): FechamentoCaixa[] {
  return [...(fechamentos || [])].sort((a, b) => {
    const dataCmp = String(b.data || '').localeCompare(String(a.data || ''));
    if (dataCmp !== 0) return dataCmp;
    const atualCmp = String(b.atualizadoEm || b.criadoEm || '').localeCompare(
      String(a.atualizadoEm || a.criadoEm || '')
    );
    if (atualCmp !== 0) return atualCmp;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

/**
 * Recalcula litros vendidos e valor total de um item de encerrante.
 */
export function recalcularItemEncerrante(item: ItemEncerranteBico): ItemEncerranteBico {
  const inicial = Number.isFinite(item.encerranteInicial) ? Math.max(0, item.encerranteInicial) : 0;
  const finalVal = Number.isFinite(item.encerranteFinal) ? Math.max(0, item.encerranteFinal) : 0;
  const afericao = Number.isFinite(item.afericaoLitros) ? Math.max(0, item.afericaoLitros || 0) : 0;
  const preco = Number.isFinite(item.precoLitro) ? Math.max(0, item.precoLitro) : 0;

  const diferencaLitros = Math.max(0, finalVal - inicial);
  const litrosVendidos = Math.round(Math.max(0, diferencaLitros - afericao) * 100) / 100;
  const valorTotal = Math.round(litrosVendidos * preco * 100) / 100;

  return {
    ...item,
    encerranteInicial: inicial,
    encerranteFinal: finalVal,
    afericaoLitros: afericao,
    precoLitro: preco,
    litrosVendidos,
    valorTotal,
  };
}

/**
 * Subtrai dias de uma data ISO (YYYY-MM-DD) sem sofrer deslocamento de fuso horário.
 */
export function subtrairDiasISO(dataISO: string, dias: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataISO || '').trim());
  if (!match) return '';
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  const dt = new Date(Date.UTC(ano, mes - 1, dia - dias));
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

/**
 * Soma dias a uma data ISO (YYYY-MM-DD) sem sofrer deslocamento de fuso horário.
 */
export function somarDiasISO(dataISO: string, dias: number): string {
  return subtrairDiasISO(dataISO, -dias);
}

export type TipoTurnoSequencia =
  | 'T3_P2'
  | 'T1'
  | 'ADM'
  | 'HORISTA'
  | 'T2'
  | 'T3_P1'
  | 'T3_NOITE'
  | 'OUTRO';

/**
 * Classifica o nome do turno em categorias padronizadas para ordenação e sequência.
 */
export function normalizarTipoTurno(turno: string): TipoTurnoSequencia {
  const t = String(turno || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (t.includes('parte 2') || t.includes('00h - 07h24') || t.includes('00h - 06h') || t.includes('turno 4') || t.includes('madrugada')) {
    return 'T3_P2';
  }
  if (t.includes('parte 1') || t.includes('22h - 00h')) {
    return 'T3_P1';
  }
  if (t.includes('turno 1') || t.includes('manha') || t.includes('06h - 15h24') || t.includes('06h - 14h')) {
    return 'T1';
  }
  if (t.includes('turno 2') || t.includes('tarde') || t.includes('13h - 22h24') || t.includes('14h - 22h')) {
    return 'T2';
  }
  if (t.includes('turno 3') || t.includes('noite') || t.includes('22h - 07h24') || t.includes('22h - 06h')) {
    return 'T3_NOITE';
  }
  if (t.includes('adm') || t.includes('08h - 17h')) {
    return 'ADM';
  }
  if (t.includes('horista') || t.includes('09h - 18h24') || t.includes('09h - 18h') || t.includes('08h - 14h')) {
    return 'HORISTA';
  }
  return 'OUTRO';
}

/**
 * Ordem cronológica do turno dentro do mesmo dia calendário (00h -> 23h59).
 */
export function obterOrdemCronologicaTurno(turno: string): number {
  switch (normalizarTipoTurno(turno)) {
    case 'T3_P2':
      return 1;
    case 'T1':
      return 2;
    case 'ADM':
      return 3;
    case 'HORISTA':
      return 4;
    case 'T2':
      return 5;
    case 'T3_P1':
    case 'T3_NOITE':
      return 6;
    default:
      return 7;
  }
}

export interface ResultadoSequenciaFechamento {
  fechamento: FechamentoCaixa | null;
  segueSequenciaExata: boolean;
  motivo: string;
}

function selecionarMelhorCandidatoFechamento(
  candidatos: FechamentoCaixa[],
  caixaIdAtual?: string
): FechamentoCaixa | null {
  if (candidatos.length === 0) return null;

  const caixaNorm = String(caixaIdAtual || '').trim().toLowerCase();
  const filtradosPorCaixa = caixaNorm
    ? candidatos.filter((c) => String(c.caixaId || '').trim().toLowerCase() === caixaNorm)
    : [];
  const lista = filtradosPorCaixa.length > 0 ? filtradosPorCaixa : candidatos;

  return [...lista].sort((a, b) => {
    const dataCmp = String(b.data || '').localeCompare(String(a.data || ''));
    if (dataCmp !== 0) return dataCmp;
    const ordemCmp = obterOrdemCronologicaTurno(b.turno) - obterOrdemCronologicaTurno(a.turno);
    if (ordemCmp !== 0) return ordemCmp;
    const atualCmp = String(b.atualizadoEm || b.criadoEm || '').localeCompare(
      String(a.atualizadoEm || a.criadoEm || '')
    );
    if (atualCmp !== 0) return atualCmp;
    return String(b.id || '').localeCompare(String(a.id || ''));
  })[0];
}

/**
 * Localiza o fechamento anterior correspondente à data e turno atuais e informa se há
 * continuidade direta na sequência dos turnos (T1 -> T2 -> T3 Parte 1 -> T3 Parte 2 -> T1).
 */
export function encontrarFechamentoAnteriorSequencia(params: {
  fechamentos: FechamentoCaixa[];
  dataAtual: string;
  turnoAtual: string;
  caixaIdAtual?: string;
  excluirFechamentoId?: string;
}): ResultadoSequenciaFechamento {
  const { fechamentos, dataAtual, turnoAtual, caixaIdAtual, excluirFechamentoId } = params;

  const candidatos = (fechamentos || []).filter(
    (f) =>
      f.id !== excluirFechamentoId &&
      Boolean(f.data) &&
      Array.isArray(f.encerrantesBicos) &&
      f.encerrantesBicos.length > 0
  );

  if (candidatos.length === 0) {
    return {
      fechamento: null,
      segueSequenciaExata: false,
      motivo: 'Nenhum fechamento anterior registrado com leitura de encerrantes.',
    };
  }

  const tipoAtual = normalizarTipoTurno(turnoAtual);
  const diaAnterior = subtrairDiasISO(dataAtual, 1);
  const postoUsaTurno3 = candidatos.some((f) => {
    const tipo = normalizarTipoTurno(f.turno);
    return tipo === 'T3_P1' || tipo === 'T3_P2' || tipo === 'T3_NOITE';
  });

  const buscarExato = (predicado: (f: FechamentoCaixa, tipo: TipoTurnoSequencia) => boolean) =>
    selecionarMelhorCandidatoFechamento(
      candidatos.filter((f) => predicado(f, normalizarTipoTurno(f.turno))),
      caixaIdAtual
    );

  if (tipoAtual === 'T3_P2') {
    const deOntemP1 = diaAnterior
      ? buscarExato((f, tipo) => f.data === diaAnterior && tipo === 'T3_P1')
      : null;
    if (deOntemP1) {
      return {
        fechamento: deOntemP1,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta do Turno 3 - Parte 1 (22h - 00h) do dia anterior.',
      };
    }
    const deHojeP1 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T3_P1');
    if (deHojeP1) {
      return {
        fechamento: deHojeP1,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta do Turno 3 - Parte 1 (22h - 00h).',
      };
    }
  } else if (tipoAtual === 'T1') {
    const deHojeP2 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T3_P2');
    if (deHojeP2) {
      return {
        fechamento: deHojeP2,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta do Turno 3 - Parte 2 (00h - 06h).',
      };
    }
    const deOntemNoite = diaAnterior
      ? buscarExato(
          (f, tipo) => f.data === diaAnterior && (tipo === 'T3_P2' || tipo === 'T3_NOITE')
        )
      : null;
    if (deOntemNoite) {
      return {
        fechamento: deOntemNoite,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta do fechamento da madrugada/noite anterior.',
      };
    }
    if (!postoUsaTurno3 && diaAnterior) {
      const deOntemT2 = buscarExato((f, tipo) => f.data === diaAnterior && tipo === 'T2');
      if (deOntemT2) {
        return {
          fechamento: deOntemT2,
          segueSequenciaExata: true,
          motivo: 'Segue sequência direta do Turno 2 - Tarde do dia anterior.',
        };
      }
    }
  } else if (tipoAtual === 'T2') {
    const deHojeT1 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T1');
    if (deHojeT1) {
      return {
        fechamento: deHojeT1,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta do Turno 1 - Manhã (06h - 15h24).',
      };
    }
  } else if (tipoAtual === 'T3_P1' || tipoAtual === 'T3_NOITE') {
    const deHojeT2 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T2');
    if (deHojeT2) {
      return {
        fechamento: deHojeT2,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta do Turno 2 - Tarde (13h - 22h24).',
      };
    }
  }

  // Fallback: busca o fechamento cronologicamente anterior mais recente (sem sequência exata)
  const ordemAtual = obterOrdemCronologicaTurno(turnoAtual);
  const anterioresCronologicos = candidatos.filter((f) => {
    if (f.data < dataAtual) return true;
    if (f.data === dataAtual) {
      return obterOrdemCronologicaTurno(f.turno) < ordemAtual;
    }
    return false;
  });

  const ultimoAnterior = selecionarMelhorCandidatoFechamento(
    anterioresCronologicos,
    caixaIdAtual
  );

  if (ultimoAnterior) {
    return {
      fechamento: ultimoAnterior,
      segueSequenciaExata: false,
      motivo:
        'O fechamento imediatamente anterior na sequência não foi localizado. Há um fechamento mais antigo disponível.',
    };
  }

  return {
    fechamento: null,
    segueSequenciaExata: false,
    motivo: 'Nenhum fechamento anterior localizado antes desta data e turno.',
  };
}

function selecionarProximoCandidatoFechamento(
  candidatos: FechamentoCaixa[],
  caixaIdAtual?: string
): FechamentoCaixa | null {
  if (candidatos.length === 0) return null;

  const caixaNorm = String(caixaIdAtual || '').trim().toLowerCase();
  const filtradosPorCaixa = caixaNorm
    ? candidatos.filter((c) => String(c.caixaId || '').trim().toLowerCase() === caixaNorm)
    : [];
  const lista = filtradosPorCaixa.length > 0 ? filtradosPorCaixa : candidatos;

  // O seguinte é o cronologicamente mais próximo depois do atual.
  return [...lista].sort((a, b) => {
    const dataCmp = String(a.data || '').localeCompare(String(b.data || ''));
    if (dataCmp !== 0) return dataCmp;
    const ordemCmp = obterOrdemCronologicaTurno(a.turno) - obterOrdemCronologicaTurno(b.turno);
    if (ordemCmp !== 0) return ordemCmp;
    const atualCmp = String(b.atualizadoEm || b.criadoEm || '').localeCompare(
      String(a.atualizadoEm || a.criadoEm || '')
    );
    if (atualCmp !== 0) return atualCmp;
    return String(b.id || '').localeCompare(String(a.id || ''));
  })[0];
}

/**
 * Localiza o fechamento seguinte correspondente à data e turno atuais e informa se há
 * continuidade direta na sequência dos turnos (T1 -> T2 -> T3 Parte 1 -> T3 Parte 2 -> T1).
 * Usado no fechamento retroativo: o encerrante inicial já registrado no fechamento
 * seguinte vira o encerrante final do fechamento que está sendo feito.
 */
export function encontrarFechamentoSeguinteSequencia(params: {
  fechamentos: FechamentoCaixa[];
  dataAtual: string;
  turnoAtual: string;
  caixaIdAtual?: string;
  excluirFechamentoId?: string;
}): ResultadoSequenciaFechamento {
  const { fechamentos, dataAtual, turnoAtual, caixaIdAtual, excluirFechamentoId } = params;

  const candidatos = (fechamentos || []).filter(
    (f) =>
      f.id !== excluirFechamentoId &&
      Boolean(f.data) &&
      Array.isArray(f.encerrantesBicos) &&
      f.encerrantesBicos.length > 0
  );

  if (candidatos.length === 0) {
    return {
      fechamento: null,
      segueSequenciaExata: false,
      motivo: 'Nenhum fechamento seguinte registrado com leitura de encerrantes.',
    };
  }

  const tipoAtual = normalizarTipoTurno(turnoAtual);
  const diaSeguinte = somarDiasISO(dataAtual, 1);
  const postoUsaTurno3 = candidatos.some((f) => {
    const tipo = normalizarTipoTurno(f.turno);
    return tipo === 'T3_P1' || tipo === 'T3_P2' || tipo === 'T3_NOITE';
  });

  const buscarExato = (predicado: (f: FechamentoCaixa, tipo: TipoTurnoSequencia) => boolean) =>
    selecionarProximoCandidatoFechamento(
      candidatos.filter((f) => predicado(f, normalizarTipoTurno(f.turno))),
      caixaIdAtual
    );

  if (tipoAtual === 'T3_P1') {
    const deAmanhaP2 = diaSeguinte
      ? buscarExato((f, tipo) => f.data === diaSeguinte && tipo === 'T3_P2')
      : null;
    if (deAmanhaP2) {
      return {
        fechamento: deAmanhaP2,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o Turno 3 - Parte 2 (00h - 06h) do dia seguinte.',
      };
    }
    const deHojeP2 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T3_P2');
    if (deHojeP2) {
      return {
        fechamento: deHojeP2,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o Turno 3 - Parte 2 (00h - 06h).',
      };
    }
  } else if (tipoAtual === 'T3_NOITE') {
    const deAmanhaP2 = diaSeguinte
      ? buscarExato((f, tipo) => f.data === diaSeguinte && tipo === 'T3_P2')
      : null;
    if (deAmanhaP2) {
      return {
        fechamento: deAmanhaP2,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o fechamento da madrugada do dia seguinte.',
      };
    }
    const deAmanhaT1 = diaSeguinte
      ? buscarExato((f, tipo) => f.data === diaSeguinte && tipo === 'T1')
      : null;
    if (deAmanhaT1) {
      return {
        fechamento: deAmanhaT1,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o Turno 1 - Manhã (06h - 15h24) do dia seguinte.',
      };
    }
  } else if (tipoAtual === 'T3_P2') {
    const deHojeT1 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T1');
    if (deHojeT1) {
      return {
        fechamento: deHojeT1,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o Turno 1 - Manhã (06h - 15h24).',
      };
    }
  } else if (tipoAtual === 'T1') {
    const deHojeT2 = buscarExato((f, tipo) => f.data === dataAtual && tipo === 'T2');
    if (deHojeT2) {
      return {
        fechamento: deHojeT2,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o Turno 2 - Tarde (13h - 22h24).',
      };
    }
  } else if (tipoAtual === 'T2') {
    const deHojeT3 = buscarExato(
      (f, tipo) => f.data === dataAtual && (tipo === 'T3_P1' || tipo === 'T3_NOITE')
    );
    if (deHojeT3) {
      return {
        fechamento: deHojeT3,
        segueSequenciaExata: true,
        motivo: 'Segue sequência direta para o Turno 3 - Noite (22h - 07h24).',
      };
    }
    if (!postoUsaTurno3 && diaSeguinte) {
      const deAmanhaT1 = buscarExato((f, tipo) => f.data === diaSeguinte && tipo === 'T1');
      if (deAmanhaT1) {
        return {
          fechamento: deAmanhaT1,
          segueSequenciaExata: true,
          motivo: 'Segue sequência direta para o Turno 1 - Manhã do dia seguinte.',
        };
      }
    }
  }

  // Fallback: busca o fechamento cronologicamente seguinte mais próximo (sem sequência exata)
  const ordemAtual = obterOrdemCronologicaTurno(turnoAtual);
  const seguintesCronologicos = candidatos.filter((f) => {
    if (f.data > dataAtual) return true;
    if (f.data === dataAtual) {
      return obterOrdemCronologicaTurno(f.turno) > ordemAtual;
    }
    return false;
  });

  const proximoSeguinte = selecionarProximoCandidatoFechamento(
    seguintesCronologicos,
    caixaIdAtual
  );

  if (proximoSeguinte) {
    return {
      fechamento: proximoSeguinte,
      segueSequenciaExata: false,
      motivo:
        'O fechamento imediatamente seguinte na sequência não foi localizado. Há um fechamento mais adiante disponível.',
    };
  }

  return {
    fechamento: null,
    segueSequenciaExata: false,
    motivo: 'Nenhum fechamento seguinte localizado depois desta data e turno.',
  };
}

/**
 * Obtém o encerrante final de um bico específico a partir de um fechamento informado.
 */
export function obterEncerranteDeFechamento(
  bico: Bico,
  fechamento: FechamentoCaixa | null | undefined
): number {
  if (!fechamento?.encerrantesBicos) return 0;
  const encontrado = fechamento.encerrantesBicos.find(
    (it) => it.bicoId === bico.id || Number(it.numeroBico) === Number(bico.numero)
  );
  return encontrado && Number(encontrado.encerranteFinal) > 0
    ? Number(encontrado.encerranteFinal)
    : 0;
}

/**
 * Obtém o encerrante inicial de um bico específico a partir de um fechamento informado.
 * No fechamento retroativo, esse valor vira o encerrante final do turno anterior.
 */
export function obterEncerranteInicialDeFechamento(
  bico: Bico,
  fechamento: FechamentoCaixa | null | undefined
): number {
  if (!fechamento?.encerrantesBicos) return 0;
  const encontrado = fechamento.encerrantesBicos.find(
    (it) => it.bicoId === bico.id || Number(it.numeroBico) === Number(bico.numero)
  );
  return encontrado && Number(encontrado.encerranteInicial) > 0
    ? Number(encontrado.encerranteInicial)
    : 0;
}

/**
 * Determina o encerrante inicial mais recente para o bico, considerando
 * o campo `ultimoEncerrante` do cadastro e o histórico ordenado dos fechamentos.
 */
export function obterEncerranteInicialBico(
  bico: Bico,
  fechamentosOrdenados: FechamentoCaixa[],
  excluirFechamentoId?: string
): number {
  let encerranteHistorico = 0;

  for (const fechamento of fechamentosOrdenados) {
    if (excluirFechamentoId && fechamento.id === excluirFechamentoId) continue;
    const encontrado = fechamento.encerrantesBicos?.find(
      (it) => it.bicoId === bico.id || Number(it.numeroBico) === Number(bico.numero)
    );
    if (encontrado && Number(encontrado.encerranteFinal) > 0) {
      encerranteHistorico = Number(encontrado.encerranteFinal);
      break;
    }
  }

  const cadastrado = Number(bico.ultimoEncerrante) || 0;
  if (cadastrado > 0) {
    return Math.max(cadastrado, encerranteHistorico);
  }
  return encerranteHistorico;
}

/**
 * Constrói um ItemEncerranteBico a partir de um Bico cadastrado, aplicando preço efetivo e encerrante inicial.
 */
export function criarItemEncerranteDeBico(
  bico: Bico,
  fechamentosOrdenados: FechamentoCaixa[],
  excluirFechamentoId?: string,
  encerranteInicialOverride?: number
): ItemEncerranteBico {
  const inicial =
    encerranteInicialOverride !== undefined
      ? Math.max(0, encerranteInicialOverride)
      : obterEncerranteInicialBico(bico, fechamentosOrdenados, excluirFechamentoId);
  const calculoPreco = calcularPrecoEfetivoBico(bico);

  return {
    bicoId: bico.id,
    numeroBico: Number(bico.numero) || 0,
    bomba: bico.bomba || 'Bomba',
    produto: bico.produto,
    lado: bico.lado || 'A',
    encerranteInicial: inicial,
    encerranteFinal: inicial,
    afericaoLitros: 0,
    litrosVendidos: 0,
    precoLitro: calculoPreco.precoFinal,
    valorTotal: 0,
    precoBase: calculoPreco.precoBase,
    temDesconto: calculoPreco.temDesconto,
    tipoDesconto: bico.tipoDesconto,
    valorDesconto: bico.valorDesconto,
    motivoDesconto: bico.motivoDesconto,
  };
}

export type CamposEditadosBicoMap = Record<
  string,
  Partial<Record<'encerranteInicial' | 'encerranteFinal' | 'afericaoLitros' | 'precoLitro', boolean>>
>;

/**
 * Sincroniza dinamicamente a lista de encerrantes quando os bicos ou fechamentos na nuvem
 * mudam em tempo real, preservando os valores já digitados pelo usuário e mantendo
 * a lista estritamente ordenada em ordem crescente pelo número do bico.
 */
export function sincronizarItensBicosDinamicamente(params: {
  itensAtuais: ItemEncerranteBico[];
  bicosAtuais: Bico[];
  fechamentos: FechamentoCaixa[];
  camposEditados: CamposEditadosBicoMap;
  modoEdicao: boolean;
  fechamentoAnterior?: FechamentoCaixa | null;
  usarEncerrantesAnteriores?: boolean;
  fechamentoSeguinte?: FechamentoCaixa | null;
  usarEncerrantesSeguintes?: boolean;
  usarCadastroComoFallback?: boolean;
}): ItemEncerranteBico[] {
  const {
    itensAtuais,
    bicosAtuais,
    fechamentos,
    camposEditados,
    modoEdicao,
    fechamentoAnterior,
    usarEncerrantesAnteriores,
    fechamentoSeguinte,
    usarEncerrantesSeguintes,
    usarCadastroComoFallback = false,
  } = params;
  const fechamentosOrdenados = ordenarFechamentosMaisRecentes(fechamentos);
  const bicosOrdenados = ordenarBicosCrescente(
    bicosAtuais.filter((b) => b.status !== 'INATIVO')
  );

  // Caso todos os bicos estejam marcados como INATIVO, ainda considera todos para não ocultar bicos
  const fonteBicos = bicosOrdenados.length > 0 ? bicosOrdenados : ordenarBicosCrescente(bicosAtuais);
  const bicoPorId = new Map(fonteBicos.map((b) => [b.id, b]));
  const atualPorId = new Map(itensAtuais.map((it) => [it.bicoId, it]));

  if (modoEdicao) {
    // Em edição de fechamento existente, atualiza metadados (número, bomba, produto) e mantém ordenado crescente
    const atualizados = itensAtuais.map((item) => {
      const bicoAtual = bicoPorId.get(item.bicoId);
      if (!bicoAtual) return item;
      return {
        ...item,
        numeroBico: Number(bicoAtual.numero) || item.numeroBico,
        bomba: bicoAtual.bomba || item.bomba,
        produto: bicoAtual.produto || item.produto,
        lado: bicoAtual.lado || item.lado,
      };
    });
    return ordenarEncerrantesBicosCrescente(atualizados);
  }

  const resultado: ItemEncerranteBico[] = fonteBicos.map((bico) => {
    const existente = atualPorId.get(bico.id);

    let inicialOverride: number | undefined;
    if (usarEncerrantesAnteriores === true) {
      if (fechamentoAnterior) {
        const doAnterior = obterEncerranteDeFechamento(bico, fechamentoAnterior);
        inicialOverride = doAnterior > 0 ? doAnterior : Number(bico.ultimoEncerrante) || 0;
      } else if (usarCadastroComoFallback) {
        inicialOverride = Number(bico.ultimoEncerrante) || 0;
      } else {
        inicialOverride = 0;
      }
    } else if (usarEncerrantesAnteriores === false) {
      inicialOverride = usarCadastroComoFallback ? Number(bico.ultimoEncerrante) || 0 : 0;
    }

    const baseItem = criarItemEncerranteDeBico(
      bico,
      fechamentosOrdenados,
      undefined,
      inicialOverride
    );

    // Sentido inverso (fechamento retroativo): o encerrante inicial já registrado
    // no fechamento seguinte vira o encerrante final deste fechamento.
    const finalDoSeguinte =
      usarEncerrantesSeguintes === true && fechamentoSeguinte
        ? obterEncerranteInicialDeFechamento(bico, fechamentoSeguinte)
        : 0;

    if (!existente) {
      return finalDoSeguinte > 0
        ? recalcularItemEncerrante({ ...baseItem, encerranteFinal: finalDoSeguinte })
        : baseItem;
    }

    const editado = camposEditados[bico.id] || {};
    const inicialAtualizado = editado.encerranteInicial
      ? existente.encerranteInicial
      : baseItem.encerranteInicial;
    const finalAtualizado = editado.encerranteFinal
      ? existente.encerranteFinal
      : finalDoSeguinte > 0
      ? finalDoSeguinte
      : inicialAtualizado;
    const afericaoAtualizada = editado.afericaoLitros ? existente.afericaoLitros || 0 : 0;
    const precoAtualizado = editado.precoLitro ? existente.precoLitro : baseItem.precoLitro;

    return recalcularItemEncerrante({
      ...baseItem,
      encerranteInicial: inicialAtualizado,
      encerranteFinal: finalAtualizado,
      afericaoLitros: afericaoAtualizada,
      precoLitro: precoAtualizado,
    });
  });

  // Preserva bico caso tenha sido editado pelo usuário antes de ser removido no cadastro
  for (const item of itensAtuais) {
    if (!bicoPorId.has(item.bicoId)) {
      const editado = camposEditados[item.bicoId];
      if (editado && Object.values(editado).some(Boolean)) {
        resultado.push(item);
      }
    }
  }

  return ordenarEncerrantesBicosCrescente(resultado);
}
