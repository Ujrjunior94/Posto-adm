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
  excluirFechamentoId?: string
): ItemEncerranteBico {
  const inicial = obterEncerranteInicialBico(bico, fechamentosOrdenados, excluirFechamentoId);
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
}): ItemEncerranteBico[] {
  const { itensAtuais, bicosAtuais, fechamentos, camposEditados, modoEdicao } = params;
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
    const baseItem = criarItemEncerranteDeBico(bico, fechamentosOrdenados);
    if (!existente) {
      return baseItem;
    }

    const editado = camposEditados[bico.id] || {};
    const inicialAtualizado = editado.encerranteInicial
      ? existente.encerranteInicial
      : baseItem.encerranteInicial;
    const finalAtualizado = editado.encerranteFinal
      ? existente.encerranteFinal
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
