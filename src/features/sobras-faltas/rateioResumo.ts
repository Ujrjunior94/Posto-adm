import type { RateioTurno } from '../../types';

export interface ResumoColaboradorRateio {
  funcionarioId: string;
  funcionarioNome: string;
  totalFaltas: number;
  totalSobras: number;
  /** Saldo a dever: faltas menos sobras (nunca negativo na exibição da dívida). */
  divida: number;
  /** Saldo ainda não pago/dispensado: faltas pendentes menos sobras pendentes. */
  dividaPendente: number;
  quantidadeRateios: number;
}

export function ehTurnoHorista(turno?: string): boolean {
  const valor = (turno || '').toLowerCase();
  return valor.includes('horista') || valor === 'hor' || valor === 'hor.';
}

const arredondar = (valor: number) => Math.round(valor * 100) / 100;

/**
 * Soma sobras e faltas por colaborador a partir dos rateios salvos.
 * Rateios do turno horista ficam fora, conforme regra do posto.
 * Só entra quem estava presente e recebeu cota no rateio.
 */
export function resumirSobrasFaltasPorColaborador(rateios: RateioTurno[]): ResumoColaboradorRateio[] {
  const mapa = new Map<string, ResumoColaboradorRateio>();

  for (const rateio of rateios) {
    if (ehTurnoHorista(rateio.turno)) continue;
    for (const integrante of rateio.integrantes || []) {
      if (!integrante.presente || !integrante.valorIndividual) continue;
      const atual = mapa.get(integrante.funcionarioId) || {
        funcionarioId: integrante.funcionarioId,
        funcionarioNome: integrante.funcionarioNome,
        totalFaltas: 0,
        totalSobras: 0,
        divida: 0,
        dividaPendente: 0,
        quantidadeRateios: 0,
      };
      atual.funcionarioNome = integrante.funcionarioNome || atual.funcionarioNome;
      atual.quantidadeRateios += 1;
      const pendente = !integrante.pago && integrante.formaPagamento !== 'DISPENSADO';
      if (rateio.tipo === 'FALTA') {
        atual.totalFaltas += integrante.valorIndividual;
        if (pendente) atual.dividaPendente += integrante.valorIndividual;
      } else if (rateio.tipo === 'SOBRA') {
        atual.totalSobras += integrante.valorIndividual;
        if (pendente) atual.dividaPendente -= integrante.valorIndividual;
      }
      mapa.set(integrante.funcionarioId, atual);
    }
  }

  return [...mapa.values()]
    .map((item) => ({
      ...item,
      totalFaltas: arredondar(item.totalFaltas),
      totalSobras: arredondar(item.totalSobras),
      divida: arredondar(Math.max(0, item.totalFaltas - item.totalSobras)),
      dividaPendente: arredondar(Math.max(0, item.dividaPendente)),
    }))
    .sort((a, b) => b.dividaPendente - a.dividaPendente || b.divida - a.divida || a.funcionarioNome.localeCompare(b.funcionarioNome));
}
