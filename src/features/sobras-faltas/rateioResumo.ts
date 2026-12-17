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

const normalizar = (valor?: string) =>
  (valor || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Número do turno pelo nome; horário só como último recurso, pela hora de início. */
export function numeroDoTurno(turno?: string): 1 | 2 | 3 | null {
  const valor = normalizar(turno).trim();
  if (ehTurnoHorista(valor)) return null;
  if (/(turno\s*3|\b3t\b|\bt3\b|noite|madrugada)/.test(valor)) return 3;
  if (/(turno\s*2|\b2t\b|\bt2\b|tarde)/.test(valor)) return 2;
  if (/(turno\s*1|\b1t\b|\bt1\b|manha)/.test(valor)) return 1;
  const inicio = valor.match(/(\d{1,2})h/);
  if (!inicio) return null;
  const hora = Number(inicio[1]);
  if (hora === 6) return 1;
  if (hora === 13 || hora === 14) return 2;
  if (hora === 22 || hora === 0) return 3;
  return null;
}

export function turnoDaEscalaCorresponde(turnoSelecionado: string, turnoEscala?: string): boolean {
  if (ehTurnoHorista(turnoEscala)) return false;
  const selecionado = numeroDoTurno(turnoSelecionado);
  if (selecionado === null) return normalizar(turnoEscala) === normalizar(turnoSelecionado);
  return numeroDoTurno(turnoEscala) === selecionado;
}

/** Parte 2 do T3 é a madrugada do T3 iniciado na noite anterior. */
export function dataDaEscalaParaRateio(dataSelecionada: string, turnoSelecionado: string): string {
  if (!/parte\s*2/.test(normalizar(turnoSelecionado))) return dataSelecionada;
  const data = new Date(`${dataSelecionada}T12:00:00`);
  data.setDate(data.getDate() - 1);
  return data.toISOString().split('T')[0];
}
