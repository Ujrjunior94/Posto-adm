import type { Afericao, Bico } from '../types';
import { ordenarBicosCrescente } from './fechamentoBicos';

export interface GrupoBicosAfericao {
  bomba: string;
  lado: string;
  bicos: Bico[];
}

export function combustiveisComBicos(bicos: Bico[]): string[] {
  return Array.from(new Set(bicos.map((b) => b.produto).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
}

export function bicosDoCombustivel(bicos: Bico[], combustivel: string): Bico[] {
  return ordenarBicosCrescente(bicos.filter((b) => b.produto === combustivel));
}

/** Agrupa os bicos de um combustível por bomba e lado, em ordem crescente. */
export function agruparBicosAfericao(bicos: Bico[], combustivel: string): GrupoBicosAfericao[] {
  const grupos = new Map<string, GrupoBicosAfericao>();
  for (const bico of bicosDoCombustivel(bicos, combustivel)) {
    const chave = `${bico.bomba}||${bico.lado}`;
    const grupo = grupos.get(chave) || { bomba: bico.bomba, lado: bico.lado, bicos: [] };
    grupo.bicos.push(bico);
    grupos.set(chave, grupo);
  }
  return Array.from(grupos.values());
}

export interface ResumoValorAfericao {
  volumeNominal: number;
  precoLitro: number;
  valorTotalNominal: number;
  valorTotalAferido: number;
  valorDesvio: number;
}

/** Valores da aferição de 20L: total nominal, total pelo volume lido e valor do desvio. */
export function resumoValorAfericao(
  precoLitro: number,
  volumeAferido: number,
  volumeNominal = 20
): ResumoValorAfericao {
  const preco = Number(precoLitro) || 0;
  const nominal = Number(volumeNominal) || 20;
  const aferido = Number(volumeAferido) || 0;
  const arredondar = (v: number) => Math.round(v * 100) / 100;
  return {
    volumeNominal: nominal,
    precoLitro: preco,
    valorTotalNominal: arredondar(nominal * preco),
    valorTotalAferido: arredondar(aferido * preco),
    valorDesvio: arredondar((aferido - nominal) * preco),
  };
}


/** Visões do relatório simplificado de aferições. */
export type VisaoRelatorioAfericao = 'COMBUSTIVEL' | 'BICO_CRESCENTE';

export interface DesvioAfericao {
  ml: number;
  percentual: number;
  conforme: boolean;
}

/** Desvio em ml e % sobre o volume nominal, e se está dentro da tolerância. */
export function desvioAfericao(
  a: Pick<Afericao, 'diferenca' | 'volumeNominal' | 'toleranciaConfigurada'>
): DesvioAfericao {
  const ml = Math.round((Number(a.diferenca) || 0) * 1000);
  const nominal = Number(a.volumeNominal) || 20;
  const percentual = nominal > 0 ? (ml / (nominal * 1000)) * 100 : 0;
  const tolMl = Math.round((Number(a.toleranciaConfigurada) || 0.1) * 1000);
  return { ml, percentual, conforme: Math.abs(ml) <= tolMl };
}

export interface ResumoAfericoes {
  total: number;
  conformes: number;
  foraDoLimite: number;
  desvioMedioMl: number;
}

/** Resumo enxuto de um conjunto de aferições (dia, período ou combustível). */
export function resumoAfericoes(
  lista: Pick<Afericao, 'diferenca' | 'volumeNominal' | 'toleranciaConfigurada'>[]
): ResumoAfericoes {
  const total = lista.length;
  const conformes = lista.filter((a) => desvioAfericao(a).conforme).length;
  const desvioMedioMl =
    total > 0
      ? Math.round(lista.reduce((acc, a) => acc + desvioAfericao(a).ml, 0) / total)
      : 0;
  return { total, conformes, foraDoLimite: total - conformes, desvioMedioMl };
}

export function numeroBicoAfericao(a: Pick<Afericao, 'bicoNumero' | 'bicoId'>): number {
  if (typeof a.bicoNumero === 'number' && a.bicoNumero > 0) return a.bicoNumero;
  const extraido = parseInt(String(a.bicoId || '').replace(/\D/g, ''), 10);
  return Number.isFinite(extraido) && extraido > 0 ? extraido : Number.MAX_SAFE_INTEGER;
}

/** Ordem crescente de bico (1, 2, 10...), desempatando por data/hora mais recente. */
export function ordenarAfericoesPorBico<T extends Pick<Afericao, 'bicoNumero' | 'bicoId' | 'data' | 'hora'>>(
  lista: T[]
): T[] {
  return [...lista].sort((x, y) => {
    const diff = numeroBicoAfericao(x) - numeroBicoAfericao(y);
    if (diff !== 0) return diff;
    return `${y.data}T${y.hora}`.localeCompare(`${x.data}T${x.hora}`);
  });
}

export interface GrupoAfericoesCombustivel<T> {
  produto: string;
  lista: T[];
  resumo: ResumoAfericoes;
}

/** Agrupa por combustível; dentro do grupo, bicos em ordem crescente. */
export function agruparAfericoesPorCombustivel<
  T extends Pick<Afericao, 'produto' | 'bicoNumero' | 'bicoId' | 'data' | 'hora' | 'diferenca' | 'volumeNominal' | 'toleranciaConfigurada'>
>(lista: T[]): GrupoAfericoesCombustivel<T>[] {
  const mapa = new Map<string, T[]>();
  for (const a of lista) {
    const produto = a.produto || 'Combustível';
    const grupo = mapa.get(produto) || [];
    grupo.push(a);
    mapa.set(produto, grupo);
  }
  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([produto, itens]) => {
      const ordenados = ordenarAfericoesPorBico(itens);
      return { produto, lista: ordenados, resumo: resumoAfericoes(ordenados) };
    });
}
