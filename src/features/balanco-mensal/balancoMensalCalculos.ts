import {
  BalancoMensal,
  COMBUSTIVEIS_PRINCIPAIS_LIST,
  FechamentoCaixa,
  LancamentoDiarioBalancoMensal,
  LMCRegistro,
  Tanque,
} from '../../types';
import { resumirPorCombustivel } from '../../utils/juntarFechamentos';

/**
 * Lógica pura do Balanço Mensal (sem React/Firebase, testável em script).
 *
 * Como funciona:
 * - Cada balanço é uma MEDIÇÃO de estoque físico por combustível na data
 *   do balanço da empresa. O período vai de um balanço até o próximo;
 *   o último balanço abre o período atual (em aberto, até hoje).
 * - Regra do intervalo: compras e vendas contam quando a data é DEPOIS
 *   da data do balanço inicial e ATÉ a data do balanço final (ou hoje),
 *   inclusive. Ou seja: (início, fim]. O dia do balanço inicial não entra
 *   (o estoque medido já é o resultado daquele dia) e o dia do balanço
 *   final entra (a medição final fecha o período).
 * - Compras e vendas: lançadas MANUALMENTE dia a dia pelo Junior
 *   (LancamentoDiarioBalancoMensal), como ele pediu — o cálculo NÃO
 *   puxa automático do LMC/fechamentos. Dia sem lançamento manual
 *   entra como zero e gera aviso. O automático (LMC/fechamentos) só
 *   existe como sugestão opcional de preenchimento na tela.
 * - Estoque esperado = inicial + compras − vendas.
 * - Diferença = estoque atual − estoque esperado (+ sobra, − falta).
 *   No período fechado, o estoque atual é o do balanço seguinte. No
 *   período em aberto, é o estoque medido informado na tela (pré-
 *   preenchido pela soma do nível dos tanques), só para conferência.
 */

/**
 * Combustíveis do Balanço Mensal: os principais SEM o Diesel S500,
 * retirado a pedido do Junior (17/12/2026). O S500 continua existindo
 * nos outros módulos (LMC, tanques, bicos); aqui ele só não aparece
 * para lançar nem entra na conta. Dados antigos de S500 já salvos no
 * balanço são preservados, apenas ignorados na exibição/cálculo.
 */
export const COMBUSTIVEIS_CANONICOS: string[] = COMBUSTIVEIS_PRINCIPAIS_LIST.filter(
  (produto) => produto !== 'Diesel S500'
);

/** O nome é Diesel S500 (em qualquer grafia)? Fora do Balanço Mensal. */
export function ehDieselS500(nome: string): boolean {
  const n = (nome || '').toLowerCase();
  return n.includes('s500') || n.includes('s-500');
}

export function ehCombustivelCanonico(produto: string): boolean {
  return COMBUSTIVEIS_CANONICOS.includes(produto);
}

/**
 * Normaliza o nome do combustível para um dos canônicos do balanço.
 * Mesma ideia do normalizarCombustivel do gráfico de vendas diárias
 * (Etanol Hidratado -> Etanol), com a ordem ajustada para "Diesel S10
 * Aditivado" não cair em Gasolina Aditivada. Nome desconhecido volta
 * como veio (aparado) para ser sinalizado como fora dos canônicos.
 */
export function normalizarCombustivelBalanco(nome: string): string {
  if (!nome || !nome.trim()) return 'Sem produto';
  const n = nome.toLowerCase().trim();
  if (n.includes('etanol') || n.includes('álcool') || n.includes('alcool')) return 'Etanol';
  if (n.includes('s500') || n.includes('s-500')) return 'Diesel S500';
  if (n.includes('s10') || n.includes('s-10')) return 'Diesel S10';
  if (n.includes('aditivada')) return 'Gasolina Aditivada';
  if (n.includes('gasolina') || n.includes('grid')) return 'Gasolina Comum';
  if (n.includes('gnv')) return 'GNV';
  return nome.trim();
}

function arredondar2(valor: number): number {
  return Math.round((Number.isFinite(valor) ? valor : 0) * 100) / 100;
}

function numero(valor: unknown): number {
  if (typeof valor === 'string') {
    const parsed = parseNumeroTextoBalanco(valor);
    return parsed === null ? 0 : parsed;
  }
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Lê número digitado em pt-BR: "12345,67", "12.345,67", "12345.67" e
 * também o total AGRUPADO com ponto de milhar sem vírgula — "51.899"
 * são cinquenta e um mil litros, não 51,899. Ponto seguido de
 * exatamente 3 dígitos (e nada depois) é separador de milhar; ponto
 * com 1–2 dígitos depois é decimal. Vazio/inválido = null.
 */
export function parseNumeroTextoBalanco(texto: string): number | null {
  const limpo = (texto || '').trim().replace(/\s/g, '');
  if (!limpo) return null;
  let normalizado: string;
  if (limpo.includes(',')) {
    normalizado = limpo.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(limpo)) {
    // Só pontos de milhar: 51.899 / 1.234.567
    normalizado = limpo.replace(/\./g, '');
  } else {
    normalizado = limpo;
  }
  const valor = Number(normalizado);
  return Number.isFinite(valor) ? valor : null;
}

/**
 * Normaliza a data de um lançamento/balanço para YYYY-MM-DD, aceitando
 * ISO com hora ("2026-12-17T12:00:00Z") e formato brasileiro
 * ("17/12/2026"). Sem isso, um lançamento gravado nesses formatos
 * caía fora da comparação de strings do período e sumia da soma.
 * Data irreconhecível volta como veio (aparada).
 */
export function normalizarDataIsoBalanco(data: string): string {
  const limpa = (data || '').trim();
  const iso = limpa.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const br = limpa.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return limpa;
}

/** Itens de um lançamento como lista, mesmo se gravados como objeto. */
function itensDoLancamento(
  lancamento: LancamentoDiarioBalancoMensal
): LancamentoDiarioBalancoMensal['itens'] {
  const itens = lancamento?.itens as unknown;
  if (Array.isArray(itens)) return itens;
  if (itens && typeof itens === 'object') {
    return Object.values(itens as Record<string, unknown>).filter(
      (item): item is LancamentoDiarioBalancoMensal['itens'][number] =>
        Boolean(item) && typeof item === 'object'
    );
  }
  return [];
}

/** Data válida no formato YYYY-MM-DD (e que existe no calendário). */
export function ehDataIsoValida(data: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return false;
  const [ano, mes, dia] = data.split('-').map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
  );
}

/** Soma dias a uma data YYYY-MM-DD (UTC, sem efeito de fuso). */
export function somarDiasIso(dataIso: string, dias: number): string {
  const [ano, mes, dia] = dataIso.split('-').map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

/**
 * Datas do intervalo (inicioExclusivo, fimInclusivo], em ordem crescente.
 * Teto de segurança de ~10 anos para não travar com balanço muito antigo.
 */
export function listarDatasDoPeriodo(
  inicioExclusivo: string,
  fimInclusivo: string
): string[] {
  if (!ehDataIsoValida(inicioExclusivo) || !ehDataIsoValida(fimInclusivo)) return [];
  const datas: string[] = [];
  let atual = somarDiasIso(inicioExclusivo, 1);
  while (atual <= fimInclusivo && datas.length < 3660) {
    datas.push(atual);
    atual = somarDiasIso(atual, 1);
  }
  return datas;
}

/** A data cai no intervalo do período? (início, fim] — ver regra no topo. */
export function dataNoPeriodo(
  data: string,
  inicioExclusivo: string,
  fimInclusivo: string
): boolean {
  const normalizada = normalizarDataIsoBalanco(data);
  return (
    Boolean(normalizada) &&
    normalizada > normalizarDataIsoBalanco(inicioExclusivo) &&
    normalizada <= normalizarDataIsoBalanco(fimInclusivo)
  );
}

/** Estoques de um balanço indexados pelo combustível canônico. */
export function estoquesDoBalanco(
  balanco: BalancoMensal | null | undefined
): Record<string, number | null> {
  const mapa: Record<string, number | null> = {};
  COMBUSTIVEIS_CANONICOS.forEach((produto) => {
    mapa[produto] = null;
  });
  (balanco?.estoques || []).forEach((estoque) => {
    const produto = normalizarCombustivelBalanco(estoque.produto);
    if (!ehCombustivelCanonico(produto)) return;
    const litros = Number(estoque.litros);
    mapa[produto] = Number.isFinite(litros)
      ? arredondar2((mapa[produto] || 0) + litros)
      : mapa[produto];
  });
  return mapa;
}

export interface EstoqueTanquesResultado {
  /** Soma do nível atual por combustível; null = sem medição completa. */
  porProduto: Record<string, number | null>;
  /** Rótulos dos tanques ativos sem nível informado. */
  tanquesSemNivel: string[];
  /** Produtos de tanques fora dos canônicos do balanço (S500 não entra). */
  produtosForaCanonicos: string[];
}

/**
 * Estoque atual a partir dos tanques: soma de nivelAtualLitros por
 * combustível normalizado. Se algum tanque ativo do combustível está
 * sem nível, o resultado é null ("sem medição") — nunca usa capacidade
 * como estimativa. Tanque inativo não entra.
 */
export function somarEstoqueTanques(tanques: Tanque[]): EstoqueTanquesResultado {
  const porProduto: Record<string, number | null> = {};
  const incompleto = new Set<string>();
  const tanquesSemNivel: string[] = [];
  const produtosForaCanonicos = new Set<string>();

  COMBUSTIVEIS_CANONICOS.forEach((produto) => {
    porProduto[produto] = null;
  });

  (tanques || [])
    .filter((tanque) => tanque.ativo !== false)
    .forEach((tanque) => {
      // Diesel S500 fora do Balanço Mensal: ignora sem gerar aviso.
      if (ehDieselS500(tanque.produto)) return;
      const produto = normalizarCombustivelBalanco(tanque.produto);
      if (!ehCombustivelCanonico(produto)) {
        produtosForaCanonicos.add(tanque.produto || produto);
        return;
      }
      const nivel = tanque.nivelAtualLitros;
      if (nivel === undefined || nivel === null || !Number.isFinite(Number(nivel))) {
        incompleto.add(produto);
        tanquesSemNivel.push(
          `${tanque.codigo || 'Tanque'} (${tanque.produto || produto})`
        );
        return;
      }
      porProduto[produto] = arredondar2((porProduto[produto] || 0) + Number(nivel));
    });

  incompleto.forEach((produto) => {
    porProduto[produto] = null;
  });

  return {
    porProduto,
    tanquesSemNivel,
    produtosForaCanonicos: [...produtosForaCanonicos],
  };
}

export interface PeriodoBalanco {
  /** ID do período = ID do balanço inicial. */
  id: string;
  balancoInicial: BalancoMensal;
  /** Balanço seguinte; null quando é o período atual (em aberto). */
  balancoFinal: BalancoMensal | null;
  /** Data do balanço inicial (YYYY-MM-DD). */
  inicio: string;
  /** Data do balanço final, ou hoje quando em aberto. */
  fim: string;
  fechado: boolean;
}

/** Ordena os balanços por data e monta os períodos entre eles. */
export function montarPeriodosBalanco(
  balancos: BalancoMensal[],
  hojeIso: string
): PeriodoBalanco[] {
  const ordenados = [...(balancos || [])]
    .filter((balanco) => ehDataIsoValida(balanco.data))
    .sort((a, b) => {
      const dataCmp = a.data.localeCompare(b.data);
      if (dataCmp !== 0) return dataCmp;
      const criadoCmp = String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''));
      if (criadoCmp !== 0) return criadoCmp;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  return ordenados.map((balancoInicial, indice) => {
    const balancoFinal = ordenados[indice + 1] || null;
    return {
      id: balancoInicial.id,
      balancoInicial,
      balancoFinal,
      inicio: balancoInicial.data,
      fim: balancoFinal ? balancoFinal.data : hojeIso,
      fechado: Boolean(balancoFinal),
    };
  });
}

export type SituacaoDiferencaBalanco =
  | 'SOBRA'
  | 'FALTA'
  | 'SEM_DIFERENCA'
  | 'SEM_MEDICAO';

export interface LinhaBalanco {
  produto: string;
  estoqueInicial: number | null;
  compras: number;
  vendas: number;
  estoqueEsperado: number | null;
  estoqueAtual: number | null;
  /** atual − esperado (+ sobra, − falta); null sem medição atual. */
  diferenca: number | null;
  /** Diferença em % sobre as vendas do período; null sem venda/medição. */
  percentualSobreVendas: number | null;
  situacao: SituacaoDiferencaBalanco;
}

function montarLinha(
  produto: string,
  estoqueInicial: number | null,
  compras: number,
  vendas: number,
  estoqueAtual: number | null
): LinhaBalanco {
  const estoqueEsperado =
    estoqueInicial === null
      ? null
      : arredondar2(estoqueInicial + compras - vendas);
  const diferenca =
    estoqueAtual === null || estoqueEsperado === null
      ? null
      : arredondar2(estoqueAtual - estoqueEsperado);
  const percentualSobreVendas =
    diferenca === null || vendas <= 0
      ? null
      : Math.round((diferenca / vendas) * 10000) / 100;
  const situacao: SituacaoDiferencaBalanco =
    diferenca === null
      ? 'SEM_MEDICAO'
      : diferenca > 0.01
      ? 'SOBRA'
      : diferenca < -0.01
      ? 'FALTA'
      : 'SEM_DIFERENCA';
  return {
    produto,
    estoqueInicial,
    compras: arredondar2(compras),
    vendas: arredondar2(vendas),
    estoqueEsperado,
    estoqueAtual,
    diferenca,
    percentualSobreVendas,
    situacao,
  };
}

/**
 * Linha de total: compras/vendas somam sempre; inicial/esperado/atual/
 * diferença só fecham quando TODOS os combustíveis têm o valor (somar
 * parcial daria uma diferença falsa).
 */
function montarTotal(linhas: LinhaBalanco[]): LinhaBalanco {
  const somarSeCompleto = (
    pegar: (linha: LinhaBalanco) => number | null
  ): number | null => {
    if (linhas.some((linha) => pegar(linha) === null)) return null;
    return arredondar2(
      linhas.reduce((acc, linha) => acc + (pegar(linha) as number), 0)
    );
  };
  const compras = arredondar2(linhas.reduce((acc, l) => acc + l.compras, 0));
  const vendas = arredondar2(linhas.reduce((acc, l) => acc + l.vendas, 0));
  const inicial = somarSeCompleto((l) => l.estoqueInicial);
  const atual = somarSeCompleto((l) => l.estoqueAtual);
  const total = montarLinha('Total', inicial, compras, vendas, atual);
  // Esperado do total pela soma das linhas (igual a inicial+compras−vendas
  // quando completo); mantém null se alguma linha não tem inicial.
  total.estoqueEsperado = somarSeCompleto((l) => l.estoqueEsperado);
  total.diferenca =
    total.estoqueAtual === null || total.estoqueEsperado === null
      ? null
      : arredondar2(total.estoqueAtual - total.estoqueEsperado);
  total.percentualSobreVendas =
    total.diferenca === null || total.vendas <= 0
      ? null
      : Math.round((total.diferenca / total.vendas) * 10000) / 100;
  total.situacao =
    total.diferenca === null
      ? 'SEM_MEDICAO'
      : total.diferenca > 0.01
      ? 'SOBRA'
      : total.diferenca < -0.01
      ? 'FALTA'
      : 'SEM_DIFERENCA';
  return total;
}

interface MovimentacaoPeriodo {
  comprasPorProduto: Record<string, number>;
  vendasPorProduto: Record<string, number>;
  diasSemLMC: string[];
  fechamentosSemEncerrantes: number;
  produtosForaCanonicos: string[];
}

/** Compras (LMC) e vendas (fechamentos) no intervalo (início, fim]. */
function movimentacaoNoIntervalo(
  inicioExclusivo: string,
  fimInclusivo: string,
  registrosLMC: LMCRegistro[],
  fechamentos: FechamentoCaixa[]
): MovimentacaoPeriodo {
  const comprasPorProduto: Record<string, number> = {};
  const vendasPorProduto: Record<string, number> = {};
  COMBUSTIVEIS_CANONICOS.forEach((produto) => {
    comprasPorProduto[produto] = 0;
    vendasPorProduto[produto] = 0;
  });
  const foraCanonicos = new Set<string>();

  const lmcDoPeriodo = (registrosLMC || []).filter((registro) =>
    dataNoPeriodo(registro.data, inicioExclusivo, fimInclusivo)
  );
  lmcDoPeriodo.forEach((registro) => {
    if (ehDieselS500(registro.produto)) return;
    const produto = normalizarCombustivelBalanco(registro.produto);
    if (!ehCombustivelCanonico(produto)) {
      if (numero(registro.entradas) !== 0) foraCanonicos.add(registro.produto || produto);
      return;
    }
    comprasPorProduto[produto] = arredondar2(
      comprasPorProduto[produto] + numero(registro.entradas)
    );
  });

  const datasComLMC = new Set(lmcDoPeriodo.map((registro) => registro.data));
  const diasSemLMC = listarDatasDoPeriodo(inicioExclusivo, fimInclusivo).filter(
    (data) => !datasComLMC.has(data)
  );

  const fechamentosDoPeriodo = (fechamentos || []).filter((fechamento) =>
    dataNoPeriodo(fechamento.data, inicioExclusivo, fimInclusivo)
  );
  const fechamentosSemEncerrantes = fechamentosDoPeriodo.filter(
    (fechamento) => !fechamento.encerrantesBicos?.length
  ).length;

  // Vendas pelos encerrantes, já líquidas de aferição. O resumo agrupa
  // pela string crua do produto; aqui reagrupamos pelo nome canônico
  // (ex.: "Etanol Hidratado" e "Etanol" somam juntos).
  resumirPorCombustivel(fechamentosDoPeriodo).forEach((resumo) => {
    if (ehDieselS500(resumo.produto)) return;
    const produto = normalizarCombustivelBalanco(resumo.produto);
    if (!ehCombustivelCanonico(produto)) {
      if (resumo.litrosVendidos !== 0) foraCanonicos.add(resumo.produto);
      return;
    }
    vendasPorProduto[produto] = arredondar2(
      vendasPorProduto[produto] + resumo.litrosVendidos
    );
  });

  return {
    comprasPorProduto,
    vendasPorProduto,
    diasSemLMC,
    fechamentosSemEncerrantes,
    produtosForaCanonicos: [...foraCanonicos],
  };
}


export interface MovimentacaoManual {
  comprasPorProduto: Record<string, number>;
  vendasPorProduto: Record<string, number>;
  /** Dias do intervalo sem lançamento manual (entram como zero). */
  diasSemLancamento: string[];
  produtosForaCanonicos: string[];
}

/**
 * Compras/vendas MANUAIS no intervalo (início, fim]: soma os lançamentos
 * diários lançados pelo Junior. É esta a fonte do cálculo do balanço.
 */
export function movimentacaoManualNoIntervalo(
  inicioExclusivo: string,
  fimInclusivo: string,
  lancamentos: LancamentoDiarioBalancoMensal[]
): MovimentacaoManual {
  const comprasPorProduto: Record<string, number> = {};
  const vendasPorProduto: Record<string, number> = {};
  COMBUSTIVEIS_CANONICOS.forEach((produto) => {
    comprasPorProduto[produto] = 0;
    vendasPorProduto[produto] = 0;
  });
  const foraCanonicos = new Set<string>();
  // TODOS os lançamentos do intervalo entram na soma, um a um —
  // inclusive mais de um lançamento na mesma data (vendas agrupadas
  // em partes) e fora de ordem. Nada é sobrescrito pelo último dia.
  const doPeriodo = (lancamentos || []).filter((lancamento) =>
    dataNoPeriodo(lancamento.data, inicioExclusivo, fimInclusivo)
  );
  doPeriodo.forEach((lancamento) => {
    itensDoLancamento(lancamento).forEach((item) => {
      // Item antigo de S500: preservado no registro, fora da conta.
      if (ehDieselS500(item.produto)) return;
      const produto = normalizarCombustivelBalanco(item.produto);
      if (!ehCombustivelCanonico(produto)) {
        if (numero(item.comprasLitros) !== 0 || numero(item.vendasLitros) !== 0) {
          foraCanonicos.add(item.produto || produto);
        }
        return;
      }
      comprasPorProduto[produto] = arredondar2(
        comprasPorProduto[produto] + numero(item.comprasLitros)
      );
      vendasPorProduto[produto] = arredondar2(
        vendasPorProduto[produto] + numero(item.vendasLitros)
      );
    });
  });
  const datasLancadas = new Set(
    doPeriodo.map((l) => normalizarDataIsoBalanco(l.data))
  );
  const diasSemLancamento = listarDatasDoPeriodo(
    inicioExclusivo,
    fimInclusivo
  ).filter((data) => !datasLancadas.has(data));
  return {
    comprasPorProduto,
    vendasPorProduto,
    diasSemLancamento,
    produtosForaCanonicos: [...foraCanonicos],
  };
}

export interface SugestaoAutomaticaDia {
  comprasPorProduto: Record<string, number>;
  vendasPorProduto: Record<string, number>;
}

/**
 * Sugestão AUTOMÁTICA de um dia (compras = entradas do LMC, vendas =
 * fechamentos), só para o botão opcional "preencher com automático" na
 * tela. Não entra no cálculo sem o Junior confirmar e salvar manual.
 */
export function sugestaoAutomaticaDoDia(
  dataDia: string,
  registrosLMC: LMCRegistro[],
  fechamentos: FechamentoCaixa[]
): SugestaoAutomaticaDia {
  const mov = movimentacaoNoIntervalo(
    somarDiasIso(dataDia, -1),
    dataDia,
    registrosLMC,
    fechamentos
  );
  return {
    comprasPorProduto: mov.comprasPorProduto,
    vendasPorProduto: mov.vendasPorProduto,
  };
}

/** Valida um lançamento diário manual. Retorna erros (vazia = ok). */
export function validarLancamentoDiarioBalanco(
  candidato: {
    data: string;
    itens: { produto: string; comprasLitros: number; vendasLitros: number }[];
  },
  periodo: PeriodoBalanco,
  hojeIso: string
): string[] {
  const erros: string[] = [];
  if (!ehDataIsoValida(candidato.data)) {
    erros.push('Informe a data do lançamento.');
    return erros;
  }
  if (candidato.data > hojeIso) {
    erros.push('A data do lançamento não pode ser no futuro.');
  }
  if (!dataNoPeriodo(candidato.data, periodo.inicio, periodo.fim)) {
    erros.push(
      'A data precisa estar dentro do período: depois do balanço inicial e até o fim do período.'
    );
  }
  COMBUSTIVEIS_CANONICOS.forEach((produto) => {
    const item = (candidato.itens || []).find(
      (i) => normalizarCombustivelBalanco(i.produto) === produto
    );
    if (!item) {
      erros.push(`Informe compras e vendas de ${produto} (pode ser 0).`);
      return;
    }
    if (!Number.isFinite(Number(item.comprasLitros)) || Number(item.comprasLitros) < 0) {
      erros.push(`Compras de ${produto} não podem ser negativas.`);
    }
    if (!Number.isFinite(Number(item.vendasLitros)) || Number(item.vendasLitros) < 0) {
      erros.push(`Vendas de ${produto} não podem ser negativas.`);
    }
  });
  return erros;
}

export interface ResultadoPeriodoBalanco {
  periodo: PeriodoBalanco;
  linhas: LinhaBalanco[];
  total: LinhaBalanco;
  avisos: string[];
  diasSemLancamento: string[];
}

export interface OpcoesCalculoPeriodo {
  /**
   * Estoque atual medido informado na tela (só período em aberto).
   * Produto ausente ou null = sem medição (diferença não calculada).
   */
  estoquesAtuaisInformados?: Record<string, number | null | undefined>;
  /** Tanques para avisos de qualidade (nível faltando / fora do padrão). */
  tanques?: Tanque[];
}

/** Calcula a tabela completa de um período do balanço. */
export function calcularPeriodoBalanco(
  periodo: PeriodoBalanco,
  lancamentos: LancamentoDiarioBalancoMensal[],
  opcoes: OpcoesCalculoPeriodo = {}
): ResultadoPeriodoBalanco {
  const iniciais = estoquesDoBalanco(periodo.balancoInicial);
  const atuaisFechado = periodo.fechado
    ? estoquesDoBalanco(periodo.balancoFinal)
    : null;

  const movimentacao = movimentacaoManualNoIntervalo(
    periodo.inicio,
    periodo.fim,
    lancamentos
  );

  const linhas = COMBUSTIVEIS_CANONICOS.map((produto) => {
    let estoqueAtual: number | null;
    if (atuaisFechado) {
      estoqueAtual = atuaisFechado[produto];
    } else {
      const informado = opcoes.estoquesAtuaisInformados?.[produto];
      estoqueAtual =
        informado === undefined || informado === null || !Number.isFinite(Number(informado))
          ? null
          : arredondar2(Number(informado));
    }
    return montarLinha(
      produto,
      iniciais[produto],
      movimentacao.comprasPorProduto[produto] || 0,
      movimentacao.vendasPorProduto[produto] || 0,
      estoqueAtual
    );
  });

  const avisos: string[] = [];

  const semInicial = linhas
    .filter((linha) => linha.estoqueInicial === null)
    .map((linha) => linha.produto);
  if (semInicial.length > 0) {
    avisos.push(
      `Balanço inicial sem estoque medido para: ${semInicial.join(', ')}. ` +
        'Desbloqueie o balanço para corrigir e completar a medição.'
    );
  }

  if (movimentacao.diasSemLancamento.length > 0) {
    avisos.push(
      `${movimentacao.diasSemLancamento.length} dia(s) do período sem lançamento manual de compras/vendas. ` +
        'Esses dias entram como zero na conta: lance compras e vendas de cada dia.'
    );
  }

  const foraCanonicos = new Set<string>(movimentacao.produtosForaCanonicos);

  if (!periodo.fechado && opcoes.tanques) {
    const estoqueTanques = somarEstoqueTanques(opcoes.tanques);
    if (estoqueTanques.tanquesSemNivel.length > 0) {
      avisos.push(
        `Tanque(s) sem nível atual informado: ${estoqueTanques.tanquesSemNivel.join(', ')}. ` +
          'Informe o estoque atual medido na tela para conferir a diferença.'
      );
    }
    estoqueTanques.produtosForaCanonicos.forEach((produto) =>
      foraCanonicos.add(produto)
    );
    const semTanque = COMBUSTIVEIS_CANONICOS.filter(
      (produto) =>
        estoqueTanques.porProduto[produto] === null &&
        !estoqueTanques.tanquesSemNivel.some((rotulo) =>
          rotulo.toLowerCase().includes(produto.toLowerCase().split(' ')[0])
        )
    );
    if (semTanque.length > 0 && linhas.some((l) => l.estoqueAtual === null)) {
      avisos.push(
        `Sem medição de estoque atual para: ${semTanque.join(', ')} ` +
          '(sem tanque com nível ou campo em branco na conferência).'
      );
    }
  }

  if (foraCanonicos.size > 0) {
    avisos.push(
      `Combustível fora dos padrões do balanço, fora da conta: ${[...foraCanonicos].join(', ')}. ` +
        'Confira o lançamento manual desse combustível.'
    );
  }

  return {
    periodo,
    linhas,
    total: montarTotal(linhas),
    avisos,
    diasSemLancamento: movimentacao.diasSemLancamento,
  };
}

export interface LinhaDiaBalanco {
  produto: string;
  comprasDia: number;
  vendasDia: number;
  estoqueInicial: number | null;
  comprasAcumuladas: number;
  vendasAcumuladas: number;
  /** inicial + compras acumuladas − vendas acumuladas, até o dia. */
  estoqueEsperado: number | null;
  estoqueAtual: number | null;
  diferenca: number | null;
  percentualSobreVendas: number | null;
  situacao: SituacaoDiferencaBalanco;
}

export interface ResultadoDiaBalanco {
  data: string;
  linhas: LinhaDiaBalanco[];
  total: LinhaDiaBalanco;
}

/**
 * Resumo de um dia dentro do período (relatório diário): compras/vendas
 * do dia + acumulado do período até esse dia. O estoque atual/diferença
 * só aparece quando informado (na tela, só no último dia do período,
 * que é quando existe medição).
 */
export function calcularDiaBalanco(
  periodo: PeriodoBalanco,
  dataDia: string,
  lancamentos: LancamentoDiarioBalancoMensal[],
  estoquesAtuaisInformados?: Record<string, number | null | undefined>
): ResultadoDiaBalanco {
  const iniciais = estoquesDoBalanco(periodo.balancoInicial);
  const doDia = movimentacaoManualNoIntervalo(
    somarDiasIso(dataDia, -1),
    dataDia,
    lancamentos
  );
  const acumulado = movimentacaoManualNoIntervalo(
    periodo.inicio,
    dataDia,
    lancamentos
  );

  const linhas: LinhaDiaBalanco[] = COMBUSTIVEIS_CANONICOS.map((produto) => {
    const informado = estoquesAtuaisInformados?.[produto];
    const estoqueAtual =
      informado === undefined || informado === null || !Number.isFinite(Number(informado))
        ? null
        : arredondar2(Number(informado));
    const base = montarLinha(
      produto,
      iniciais[produto],
      acumulado.comprasPorProduto[produto] || 0,
      acumulado.vendasPorProduto[produto] || 0,
      estoqueAtual
    );
    return {
      produto,
      comprasDia: doDia.comprasPorProduto[produto] || 0,
      vendasDia: doDia.vendasPorProduto[produto] || 0,
      estoqueInicial: base.estoqueInicial,
      comprasAcumuladas: base.compras,
      vendasAcumuladas: base.vendas,
      estoqueEsperado: base.estoqueEsperado,
      estoqueAtual: base.estoqueAtual,
      diferenca: base.diferenca,
      percentualSobreVendas: base.percentualSobreVendas,
      situacao: base.situacao,
    };
  });

  const totalBase = montarTotal(
    linhas.map((linha) =>
      montarLinha(
        linha.produto,
        linha.estoqueInicial,
        linha.comprasAcumuladas,
        linha.vendasAcumuladas,
        linha.estoqueAtual
      )
    )
  );
  const total: LinhaDiaBalanco = {
    produto: 'Total',
    comprasDia: arredondar2(linhas.reduce((acc, l) => acc + l.comprasDia, 0)),
    vendasDia: arredondar2(linhas.reduce((acc, l) => acc + l.vendasDia, 0)),
    estoqueInicial: totalBase.estoqueInicial,
    comprasAcumuladas: totalBase.compras,
    vendasAcumuladas: totalBase.vendas,
    estoqueEsperado: totalBase.estoqueEsperado,
    estoqueAtual: totalBase.estoqueAtual,
    diferenca: totalBase.diferenca,
    percentualSobreVendas: totalBase.percentualSobreVendas,
    situacao: totalBase.situacao,
  };

  return { data: dataDia, linhas, total };
}

/**
 * Valida um balanço antes de salvar. Retorna lista de erros (vazia = ok).
 * `balancosExistentes` serve para barrar duas medições na mesma data
 * (o período entre elas teria zero dias).
 */
export function validarBalancoMensal(
  candidato: { id?: string; data: string; estoques: { produto: string; litros: number }[] },
  balancosExistentes: BalancoMensal[],
  hojeIso: string
): string[] {
  const erros: string[] = [];
  if (!ehDataIsoValida(candidato.data)) {
    erros.push('Informe a data do balanço.');
    return erros;
  }
  if (candidato.data > hojeIso) {
    erros.push('A data do balanço não pode ser no futuro.');
  }
  const duplicado = (balancosExistentes || []).some(
    (balanco) => balanco.data === candidato.data && balanco.id !== candidato.id
  );
  if (duplicado) {
    erros.push(
      'Já existe um balanço nessa data. Corrija o balanço existente (desbloquear) em vez de criar outro.'
    );
  }
  COMBUSTIVEIS_CANONICOS.forEach((produto) => {
    const estoque = (candidato.estoques || []).find(
      (item) => normalizarCombustivelBalanco(item.produto) === produto
    );
    if (!estoque || !Number.isFinite(Number(estoque.litros))) {
      erros.push(`Informe o estoque medido de ${produto} (pode ser 0).`);
    } else if (Number(estoque.litros) < 0) {
      erros.push(`O estoque de ${produto} não pode ser negativo.`);
    }
  });
  return erros;
}

/**
 * Próximo dia para lançar depois de salvar (lançamento em sequência):
 * o dia seguinte, se ainda estiver dentro do período e não for futuro.
 * Null = não há próximo dia (fim do período ou hoje já é o último).
 */
export function proximoDiaLancamentoBalanco(
  dataSalva: string,
  periodo: PeriodoBalanco,
  hojeIso: string
): string | null {
  if (!ehDataIsoValida(dataSalva)) return null;
  const proximo = somarDiasIso(dataSalva, 1);
  if (proximo > periodo.fim || proximo > hojeIso) return null;
  return proximo;
}

/**
 * Itens antigos fora da tela do balanço (ex.: Diesel S500 já lançado)
 * que devem ser PRESERVADOS ao salvar de novo o mesmo dia, para a
 * retirada do S500 da tela não apagar dado já gravado.
 */
export function itensPreservadosLancamentoBalanco(
  existente: LancamentoDiarioBalancoMensal | null | undefined
): LancamentoDiarioBalancoMensal['itens'] {
  return itensDoLancamento(
    existente as LancamentoDiarioBalancoMensal
  ).filter(
    (item) => !ehCombustivelCanonico(normalizarCombustivelBalanco(item.produto))
  );
}

/** Estoques antigos fora da tela (ex.: S500) preservados ao corrigir. */
export function estoquesPreservadosBalanco(
  existente: BalancoMensal | null | undefined
): BalancoMensal['estoques'] {
  return (existente?.estoques || []).filter(
    (estoque) =>
      !ehCombustivelCanonico(normalizarCombustivelBalanco(estoque.produto))
  );
}
