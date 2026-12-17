import type { Bico } from '../types';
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
