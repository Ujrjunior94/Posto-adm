import {
  FechamentoCaixa,
  ItemEncerranteBico,
  TipoDiferenca,
  ValoresRecolhimentoCaixa,
} from '../types';
import { obterOrdemCronologicaTurno } from './fechamentoBicos';

/**
 * Junção (visão combinada) de dois ou mais fechamentos de caixa já lançados.
 *
 * Não apaga nem altera os fechamentos originais: só soma os valores para
 * descobrir a sobra/falta do conjunto (ex.: T1 + T2 do mesmo dia, com
 * alteração de preço entre eles).
 *
 * Convenção de sinal — a mesma do app (ModalNovoFechamento):
 *   diferenca = totalInformado (recolhido) - totalConferido (esperado)
 *   diferenca < 0 => FALTA | diferenca > 0 => SOBRA | ~0 => SEM_DIFERENCA
 */

export interface TrechoBicoJuntado {
  fechamentoId: string;
  data: string;
  turno: string;
  encerranteInicial: number;
  encerranteFinal: number;
  litrosVendidos: number;
  precoLitro: number;
  valorTotal: number;
}

export interface DivergenciaContinuidadeBico {
  /** Rótulo do fechamento anterior na sequência (data + turno). */
  deRotulo: string;
  /** Rótulo do fechamento seguinte na sequência (data + turno). */
  paraRotulo: string;
  /** Encerrante final registrado no fechamento anterior. */
  encerranteFinalAnterior: number;
  /** Encerrante inicial registrado no fechamento seguinte. */
  encerranteInicialSeguinte: number;
  /** inicialSeguinte - finalAnterior, em litros. */
  diferencaLitros: number;
}

export interface BicoJuntado {
  bicoId: string;
  numeroBico: number;
  bomba: string;
  produto: string;
  lado: string;
  /** Encerrante inicial do primeiro fechamento da sequência em que o bico aparece. */
  encerranteInicial: number;
  /** Encerrante final do último fechamento da sequência em que o bico aparece. */
  encerranteFinal: number;
  litrosVendidos: number;
  valorTotal: number;
  /** Um trecho por fechamento, na ordem da sequência, cada um com seu preço. */
  trechos: TrechoBicoJuntado[];
  /** Preços distintos encontrados nos trechos (ordenados). */
  precos: number[];
  precosDiferentes: boolean;
  divergenciasContinuidade: DivergenciaContinuidadeBico[];
  /** Em quantos dos fechamentos juntados este bico aparece. */
  presenteEm: number;
}

export interface TrechoCombustivel {
  fechamentoId: string;
  data: string;
  turno: string;
  litrosVendidos: number;
  valorTotal: number;
  /** Preços praticados neste fechamento para o combustível. */
  precos: number[];
}

export interface ResumoCombustivel {
  produto: string;
  /** Litragem vendida somada. */
  litrosVendidos: number;
  valorTotal: number;
  /** Números dos bicos deste combustível, em ordem crescente. */
  numerosBicos: number[];
  precos: number[];
  precosDiferentes: boolean;
  trechos: TrechoCombustivel[];
}

export interface FechamentosJuntados {
  /** Fechamentos na ordem da sequência (data, turno, criação). */
  fechamentos: FechamentoCaixa[];
  bicos: BicoJuntado[];
  /** Litragem e valor vendido por combustível, somando os fechamentos. */
  combustiveis: ResumoCombustivel[];
  totalInformado: number;
  totalConferido: number;
  /** totalInformado - totalConferido (mesma convenção do app). */
  diferenca: number;
  tipoDiferenca: TipoDiferenca;
  /** Soma das diferenças já gravadas em cada fechamento, para conferência. */
  somaDiferencas: number;
  totalLitrosBicos: number;
  totalVendasBicos: number;
  outrasVendasPista: number;
  recolhimento: ValoresRecolhimentoCaixa;
  avisos: string[];
}

const TOLERANCIA_LITROS = 0.01;

function arredondar2(valor: number): number {
  return Math.round((Number.isFinite(valor) ? valor : 0) * 100) / 100;
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function rotuloFechamento(f: FechamentoCaixa): string {
  const data = String(f.data || '').split('-').reverse().join('/');
  return `${data} • ${f.turno}`;
}

/** Ordena fechamentos na sequência em que aconteceram (mais antigo primeiro). */
export function ordenarFechamentosSequencia(
  fechamentos: FechamentoCaixa[]
): FechamentoCaixa[] {
  return [...(fechamentos || [])].sort((a, b) => {
    const dataCmp = String(a.data || '').localeCompare(String(b.data || ''));
    if (dataCmp !== 0) return dataCmp;
    const ordemCmp = obterOrdemCronologicaTurno(a.turno) - obterOrdemCronologicaTurno(b.turno);
    if (ordemCmp !== 0) return ordemCmp;
    const criadoCmp = String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''));
    if (criadoCmp !== 0) return criadoCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function chaveBico(item: ItemEncerranteBico): string {
  if (item.bicoId) return `id:${item.bicoId}`;
  return `num:${item.numeroBico}|${item.produto || ''}|${item.lado || ''}`;
}

/**
 * Litragem e valor vendido por combustível, somando um ou mais fechamentos.
 * Respeita o preço de cada período: o valor é a soma dos trechos, nunca
 * recalculado por um preço só. Serve para o detalhe de um fechamento
 * individual e para a visão de fechamentos juntados.
 */
export function resumirPorCombustivel(
  fechamentos: FechamentoCaixa[]
): ResumoCombustivel[] {
  const ordenados = ordenarFechamentosSequencia(fechamentos);
  const mapa = new Map<string, ResumoCombustivel>();

  ordenados.forEach((fechamento) => {
    const porProdutoNoFechamento = new Map<string, TrechoCombustivel>();

    (fechamento.encerrantesBicos || []).forEach((item) => {
      const produto = (item.produto || '').trim() || 'Sem produto';
      let resumo = mapa.get(produto);
      if (!resumo) {
        resumo = {
          produto,
          litrosVendidos: 0,
          valorTotal: 0,
          numerosBicos: [],
          precos: [],
          precosDiferentes: false,
          trechos: [],
        };
        mapa.set(produto, resumo);
      }

      resumo.litrosVendidos = arredondar2(resumo.litrosVendidos + numero(item.litrosVendidos));
      resumo.valorTotal = arredondar2(resumo.valorTotal + numero(item.valorTotal));
      if (!resumo.numerosBicos.includes(numero(item.numeroBico))) {
        resumo.numerosBicos.push(numero(item.numeroBico));
      }
      if (!resumo.precos.some((p) => Math.abs(p - numero(item.precoLitro)) < 0.0005)) {
        resumo.precos.push(numero(item.precoLitro));
      }

      let trecho = porProdutoNoFechamento.get(produto);
      if (!trecho) {
        trecho = {
          fechamentoId: fechamento.id,
          data: fechamento.data,
          turno: fechamento.turno,
          litrosVendidos: 0,
          valorTotal: 0,
          precos: [],
        };
        porProdutoNoFechamento.set(produto, trecho);
        resumo.trechos.push(trecho);
      }
      trecho.litrosVendidos = arredondar2(trecho.litrosVendidos + numero(item.litrosVendidos));
      trecho.valorTotal = arredondar2(trecho.valorTotal + numero(item.valorTotal));
      if (!trecho.precos.some((p) => Math.abs(p - numero(item.precoLitro)) < 0.0005)) {
        trecho.precos.push(numero(item.precoLitro));
      }
    });
  });

  return [...mapa.values()]
    .map((resumo) => ({
      ...resumo,
      numerosBicos: [...resumo.numerosBicos].sort((a, b) => a - b),
      precos: [...resumo.precos].sort((a, b) => a - b),
      precosDiferentes: resumo.precos.length > 1,
      trechos: resumo.trechos.map((trecho) => ({
        ...trecho,
        precos: [...trecho.precos].sort((a, b) => a - b),
      })),
    }))
    .sort((a, b) => a.produto.localeCompare(b.produto, 'pt-BR'));
}

export function juntarFechamentos(fechamentos: FechamentoCaixa[]): FechamentosJuntados {
  const ordenados = ordenarFechamentosSequencia(fechamentos);
  const avisos: string[] = [];

  if (ordenados.length < 2) {
    avisos.push('Selecione pelo menos 2 fechamentos para juntar.');
  }

  // ---- Bicos: um combinado por bico, trechos na ordem da sequência ----
  const mapaBicos = new Map<string, BicoJuntado>();

  ordenados.forEach((fechamento) => {
    const itens = fechamento.encerrantesBicos || [];
    if (itens.length === 0) {
      avisos.push(
        `Fechamento de ${rotuloFechamento(fechamento)} não tem encerrantes de bicos lançados; entrou só nos totais.`
      );
    }
    if (!fechamento.recolhimento) {
      avisos.push(
        `Fechamento de ${rotuloFechamento(fechamento)} não tem recolhimento detalhado; entrou só nos totais.`
      );
    }

    itens.forEach((item) => {
      const chave = chaveBico(item);
      let bico = mapaBicos.get(chave);
      if (!bico) {
        bico = {
          bicoId: item.bicoId || chave,
          numeroBico: numero(item.numeroBico),
          bomba: item.bomba || '',
          produto: item.produto || '',
          lado: item.lado || '',
          encerranteInicial: numero(item.encerranteInicial),
          encerranteFinal: numero(item.encerranteFinal),
          litrosVendidos: 0,
          valorTotal: 0,
          trechos: [],
          precos: [],
          precosDiferentes: false,
          divergenciasContinuidade: [],
          presenteEm: 0,
        };
        mapaBicos.set(chave, bico);
      }

      const trechoAnterior = bico.trechos[bico.trechos.length - 1];
      if (trechoAnterior) {
        const diferencaLitros = arredondar2(
          numero(item.encerranteInicial) - trechoAnterior.encerranteFinal
        );
        if (Math.abs(diferencaLitros) > TOLERANCIA_LITROS) {
          bico.divergenciasContinuidade.push({
            deRotulo: `${trechoAnterior.data.split('-').reverse().join('/')} • ${trechoAnterior.turno}`,
            paraRotulo: rotuloFechamento(fechamento),
            encerranteFinalAnterior: trechoAnterior.encerranteFinal,
            encerranteInicialSeguinte: numero(item.encerranteInicial),
            diferencaLitros,
          });
        }
      }

      bico.trechos.push({
        fechamentoId: fechamento.id,
        data: fechamento.data,
        turno: fechamento.turno,
        encerranteInicial: numero(item.encerranteInicial),
        encerranteFinal: numero(item.encerranteFinal),
        litrosVendidos: numero(item.litrosVendidos),
        precoLitro: numero(item.precoLitro),
        valorTotal: numero(item.valorTotal),
      });
      // Inicial é o do primeiro trecho; final acompanha o último trecho.
      bico.encerranteFinal = numero(item.encerranteFinal);
      bico.litrosVendidos = arredondar2(bico.litrosVendidos + numero(item.litrosVendidos));
      bico.valorTotal = arredondar2(bico.valorTotal + numero(item.valorTotal));
      bico.presenteEm += 1;
      if (!bico.precos.some((p) => Math.abs(p - numero(item.precoLitro)) < 0.0005)) {
        bico.precos.push(numero(item.precoLitro));
      }
    });
  });

  const bicos = [...mapaBicos.values()]
    .map((bico) => ({
      ...bico,
      precos: [...bico.precos].sort((a, b) => a - b),
      precosDiferentes: bico.precos.length > 1,
    }))
    .sort((a, b) => {
      if (a.numeroBico !== b.numeroBico) return a.numeroBico - b.numeroBico;
      const bombaCmp = a.bomba.localeCompare(b.bomba, 'pt-BR', { numeric: true });
      if (bombaCmp !== 0) return bombaCmp;
      return a.lado.localeCompare(b.lado, 'pt-BR');
    });

  bicos.forEach((bico) => {
    if (ordenados.length >= 2 && bico.presenteEm < ordenados.length) {
      avisos.push(
        `Bico ${bico.numeroBico} aparece em ${bico.presenteEm} de ${ordenados.length} fechamentos juntados.`
      );
    }
  });

  // ---- Totais combinados ----
  const totalInformado = arredondar2(
    ordenados.reduce((acc, f) => acc + numero(f.totalInformado), 0)
  );
  const totalConferido = arredondar2(
    ordenados.reduce((acc, f) => acc + numero(f.totalConferido), 0)
  );
  const diferenca = arredondar2(totalInformado - totalConferido);
  const tipoDiferenca: TipoDiferenca =
    Math.abs(diferenca) < 0.01 ? 'SEM_DIFERENCA' : diferenca < 0 ? 'FALTA' : 'SOBRA';
  const somaDiferencas = arredondar2(
    ordenados.reduce((acc, f) => acc + numero(f.diferenca), 0)
  );

  const recolhimento: ValoresRecolhimentoCaixa = {
    pix: 0,
    cartao: 0,
    nota: 0,
    deposito: 0,
    pixCnpj: 0,
    despesa: 0,
    outros: 0,
    totalRecolhido: 0,
  };
  const descricoesDespesa = new Set<string>();
  const descricoesOutros = new Set<string>();
  ordenados.forEach((f) => {
    const rec = f.recolhimento;
    if (!rec) return;
    recolhimento.pix = arredondar2(recolhimento.pix + numero(rec.pix));
    recolhimento.cartao = arredondar2(recolhimento.cartao + numero(rec.cartao));
    recolhimento.nota = arredondar2(recolhimento.nota + numero(rec.nota));
    recolhimento.deposito = arredondar2(recolhimento.deposito + numero(rec.deposito));
    recolhimento.pixCnpj = arredondar2(recolhimento.pixCnpj + numero(rec.pixCnpj));
    recolhimento.despesa = arredondar2(recolhimento.despesa + numero(rec.despesa));
    recolhimento.outros = arredondar2(recolhimento.outros + numero(rec.outros));
    if (rec.despesaDescricao?.trim()) descricoesDespesa.add(rec.despesaDescricao.trim());
    if (rec.outrosDescricao?.trim()) descricoesOutros.add(rec.outrosDescricao.trim());
  });
  recolhimento.totalRecolhido = arredondar2(
    recolhimento.pix +
      recolhimento.cartao +
      recolhimento.nota +
      recolhimento.deposito +
      recolhimento.pixCnpj +
      recolhimento.despesa +
      recolhimento.outros
  );
  if (descricoesDespesa.size > 0) {
    recolhimento.despesaDescricao = [...descricoesDespesa].join('; ');
  }
  if (descricoesOutros.size > 0) {
    recolhimento.outrosDescricao = [...descricoesOutros].join('; ');
  }

  return {
    fechamentos: ordenados,
    bicos,
    combustiveis: resumirPorCombustivel(ordenados),
    totalInformado,
    totalConferido,
    diferenca,
    tipoDiferenca,
    somaDiferencas,
    totalLitrosBicos: arredondar2(
      ordenados.reduce((acc, f) => acc + numero(f.totalLitrosBicos), 0)
    ),
    totalVendasBicos: arredondar2(
      ordenados.reduce((acc, f) => acc + numero(f.totalVendasBicos), 0)
    ),
    outrasVendasPista: arredondar2(
      ordenados.reduce((acc, f) => acc + numero(f.outrasVendasPista), 0)
    ),
    recolhimento,
    avisos,
  };
}
